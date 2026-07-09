// Pre-renders every patient-facing prompt with the local Supertonic 3 worker
// (voice M5, speed 1.5) into static mp3 clips under public/tts/, and writes a
// bundled manifest (src/lib/tts/clips.ts) mapping text -> clip hash. This is
// what lets the Vercel-hosted demo speak in the real Supertonic voice with no
// server: speak() plays the matching static clip.
//
// Run locally (worker + model must be present): node scripts/generate-tts.mjs

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public", "tts");
const MANIFEST_TS = path.join(ROOT, "src", "lib", "tts", "clips.ts");
const SPEED = 1.5;
const FFMPEG = "/opt/homebrew/bin/ffmpeg";

// --- env from .env.local ------------------------------------------------------
const env = Object.fromEntries(
  (await readFile(path.join(ROOT, ".env.local"), "utf8"))
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1)];
    })
);
const PYTHON = env.SUPERTONIC_PYTHON;
const WORKER = env.SUPERTONIC_WORKER;
const MODEL_DIR = env.SUPERTONIC_MODEL_DIR;
const VOICE = env.SUPERTONIC_VOICE || "M5";

// --- phrase set ---------------------------------------------------------------
const SAMPLE_NAMES = ["Rose", "Joe", "Anna", "Michael", "Lily", "Sam"];

const PRAISE = [
  "Great memory!",
  "Wonderful! You found them!",
  "Beautiful! That's exactly right!",
  "You remembered! How lovely!",
];
const REDIRECT = [
  "Let's look again together.",
  "Take your time. Here they are.",
  "Almost! Let's try once more, together.",
];

const FIXED = [
  "Hello! Let's look at some wonderful memories together.",
  "That was lovely. Let's rest now. You did beautifully.",
  "What a wonderful visit with your memories. See you soon!",
  "Play Now",
  "Done",
  "Take your time. Which name goes with which photo?",
  "Let's match each name to the right photo. Drag a name, or tap a name and then a photo.",
  "Take your time. Tap two pieces to swap them.",
  "Let's listen to a song together. Whose song is this?",
  "Take your time. Whose song do you think it is?",
  // Name-free generics — spoken for caregiver-uploaded names that have no
  // pre-rendered clip, so the hosted demo degrades to a still-premium prompt
  // instead of the browser's synthetic voice.
  "Who is this?",
  "Take your time.",
  "Yes, that's right.",
  "Let's put this picture together. Tap two pieces to swap them.",
];

const perName = (name) => [
  `Who is this? Tap ${name}'s photo.`,
  `Take your time. Can you find ${name}?`,
  `Yes, that's ${name}.`,
  `Let's put ${name}'s picture together. Tap two pieces to swap them.`,
  name,
];

const phrases = [
  ...new Set([
    ...FIXED,
    ...PRAISE,
    ...REDIRECT,
    ...SAMPLE_NAMES.flatMap(perName),
  ]),
];

const hashOf = (text) => createHash("sha1").update(text).digest("hex");

// --- worker driver ------------------------------------------------------------
async function run() {
  if (!PYTHON || !WORKER || !MODEL_DIR) {
    throw new Error("Supertonic env vars missing in .env.local");
  }
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });

  const proc = spawn(PYTHON, [WORKER], {
    env: {
      ...process.env,
      TRES_READER_SUPERTONIC_MODEL_DIR: MODEL_DIR,
      TRES_READER_SUPERTONIC_VOICE: VOICE,
    },
    stdio: ["pipe", "pipe", "pipe"],
  });
  proc.stderr.on("data", (d) => process.stderr.write(`[worker] ${d}`));

  const rl = createInterface({ input: proc.stdout });
  const pending = new Map();
  let onReady;
  const ready = new Promise((r) => (onReady = r));

  rl.on("line", (line) => {
    const t = line.trim();
    if (!t) return;
    let msg;
    try {
      msg = JSON.parse(t);
    } catch {
      return;
    }
    if (msg.type === "ready") return onReady();
    if (msg.type === "result") {
      const p = pending.get(msg.id);
      if (p) {
        pending.delete(msg.id);
        msg.ok ? p.resolve(msg) : p.reject(new Error(msg.error || "synth failed"));
      }
    }
  });

  await ready;
  console.log(`Worker ready. Rendering ${phrases.length} clips at speed ${SPEED}...`);

  const manifest = {};
  let id = 0;
  for (const text of phrases) {
    const hash = hashOf(text);
    const wavPath = path.join(os.tmpdir(), `ms-tts-${hash}.wav`);
    const reqId = String(id++);
    const done = new Promise((resolve, reject) => pending.set(reqId, { resolve, reject }));
    proc.stdin.write(
      JSON.stringify({ id: reqId, text, output: wavPath, voice: VOICE, speed: SPEED }) + "\n"
    );
    await done;
    // encode wav -> mp3 (small, browser-native, ~10x smaller than WAV)
    const mp3Path = path.join(OUT_DIR, `${hash}.mp3`);
    await encodeMp3(wavPath, mp3Path);
    await rm(wavPath, { force: true });
    manifest[text] = hash;
    process.stdout.write(".");
  }
  console.log("\nAll clips rendered.");

  proc.stdin.write("__quit__\n");
  proc.stdin.end();

  const ts =
    "// AUTO-GENERATED by scripts/generate-tts.mjs — do not edit by hand.\n" +
    "// Maps each pre-rendered prompt to its clip hash under /public/tts/<hash>.mp3.\n" +
    `export const CLIP_EXT = "mp3";\n` +
    `export const CLIPS: Record<string, string> = ${JSON.stringify(manifest, null, 2)};\n`;
  await writeFile(MANIFEST_TS, ts);
  console.log(`Wrote ${MANIFEST_TS} (${Object.keys(manifest).length} entries).`);
}

function encodeMp3(wav, mp3) {
  return new Promise((resolve, reject) => {
    if (!existsSync(FFMPEG)) return reject(new Error("ffmpeg not found at " + FFMPEG));
    const ff = spawn(FFMPEG, [
      "-y", "-hide_banner", "-loglevel", "error",
      "-i", wav,
      "-codec:a", "libmp3lame", "-qscale:a", "3",
      mp3,
    ]);
    ff.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("ffmpeg exit " + code))));
    ff.on("error", reject);
  });
}

run().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
