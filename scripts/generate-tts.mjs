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
const SAMPLE_FAMILY = [
  { name: "Rose", era: "1960s" },
  { name: "Joe", era: "1970s" },
  { name: "Anna", era: "1980s" },
  { name: "Michael", era: "1980s" },
  { name: "Lily", era: "2010s" },
  { name: "Sam", era: "2010s" },
];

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

  // --- V2 statics ---
  "Let's find the matching pairs. Tap a card to turn it over.",
  "Take your time. Tap a card to turn it over.",
  "Take your time. Which word fits?",
  "Take your time. Any one you like.",
  "That's a lovely season too!",
  "Take your time. Which one do you like?",
  "Lovely choice!",
  "No rush. Or we can just look together.",
  "That's alright. Just looking together is lovely.",
  "Thank you for sharing that.",
  "You found them!",
  // Name-free story generics (templates without {name}/{era})
  "What do you love about this person?",
  "What would you like to tell them right now?",
  // Era-free fallback for custom/blank eras (avoids speaking a wrong decade).
  "Does this bring back memories? What was that time like?",

  // --- V3 Workstream A statics ---
  "Welcome back! It's so good to see you. Let's look at some wonderful memories together.",
  "Shall we look at another one?",
  "Yes, another",
  "All done",
];

const perName = (name) => [
  `Who is this? Tap ${name}'s photo.`,
  `Take your time. Can you find ${name}?`,
  `Yes, that's ${name}.`,
  `Let's put ${name}'s picture together. Tap two pieces to swap them.`,
  name,
  `You found ${name}!`,
];

// --- V2 content banks (duplicated from src/lib/banks.ts — .mjs can't import TS) ---
const SAYINGS = [
  { prompt: "A stitch in time saves ___", answer: "nine" },
  { prompt: "Home is where the ___ is", answer: "heart" },
  { prompt: "An apple a day keeps the ___ away", answer: "doctor" },
  { prompt: "Birds of a feather flock ___", answer: "together" },
  { prompt: "You can't judge a book by its ___", answer: "cover" },
  { prompt: "The early bird catches the ___", answer: "worm" },
  { prompt: "Actions speak louder than ___", answer: "words" },
  { prompt: "Practice makes ___", answer: "perfect" },
  { prompt: "Better late than ___", answer: "never" },
  { prompt: "Every cloud has a silver ___", answer: "lining" },
  { prompt: "When in Rome, do as the ___ do", answer: "Romans" },
  { prompt: "A penny saved is a penny ___", answer: "earned" },
  { prompt: "Where there's a will, there's a ___", answer: "way" },
  { prompt: "Absence makes the heart grow ___", answer: "fonder" },
  { prompt: "Don't count your chickens before they ___", answer: "hatch" },
  { prompt: "Too many cooks spoil the ___", answer: "broth" },
  { prompt: "The grass is always greener on the other ___", answer: "side" },
  { prompt: "Look before you ___", answer: "leap" },
  { prompt: "Two heads are better than ___", answer: "one" },
  { prompt: "A picture is worth a thousand ___", answer: "words" },
  { prompt: "All that glitters is not ___", answer: "gold" },
  { prompt: "Honesty is the best ___", answer: "policy" },
  { prompt: "Rome wasn't built in a ___", answer: "day" },
  { prompt: "The pen is mightier than the ___", answer: "sword" },
  { prompt: "Slow and steady wins the ___", answer: "race" },
  { prompt: "The cat's out of the ___", answer: "bag" },
  { prompt: "Don't cry over spilled ___", answer: "milk" },
  { prompt: "A watched pot never ___", answer: "boils" },
  { prompt: "Many hands make light ___", answer: "work" },
  { prompt: "Out of sight, out of ___", answer: "mind" },
  { prompt: "It takes two to ___", answer: "tango" },
  { prompt: "Old habits die ___", answer: "hard" },
  { prompt: "Beauty is in the eye of the ___", answer: "beholder" },
];

const TOT_QUESTIONS = [
  "Which sounds nicer today?",
  "Which would you rather have for breakfast?",
  "Which do you prefer?",
  "Which sounds better for lunch?",
  "Where would you rather relax?",
  "Which activity sounds fun today?",
  "Which would you enjoy more?",
  "Which would you rather do this evening?",
  "Which do you like watching more?",
  "Which season do you love more?",
  "Which pet would you rather have?",
  "Which meal setting sounds nicer?",
  "Which dessert would you pick?",
  "Which would you rather listen to?",
  "Which sounds cozier?",
];

const CROSSWORDS = [
  { clue: "You drink tea from it", answer: "CUP" },
  { clue: "You sleep in it at night", answer: "BED" },
  { clue: "You play music on this instrument with black and white keys", answer: "PIANO" },
  { clue: "You water these flowers in the yard", answer: "GARDEN" },
  { clue: "You bake this in the oven with flour", answer: "BREAD" },
  { clue: "You fry eggs in it", answer: "PAN" },
  { clue: "You wear this on your feet", answer: "SHOES" },
  { clue: "A loving name for grandmother", answer: "NANA" },
  { clue: "You mail this with a stamp", answer: "LETTER" },
  { clue: "This bird sings sweetly in the morning", answer: "ROBIN" },
  { clue: "You keep flowers in this on the table", answer: "VASE" },
  { clue: "You cuddle up under this on a cold evening", answer: "THROW" },
  { clue: "You listen to news and music on this", answer: "RADIO" },
  { clue: "You bring this basket on a picnic", answer: "BASKET" },
  { clue: "You knit this warm top", answer: "VEST" },
  { clue: "You bake this fruit into a pie", answer: "APPLE" },
  { clue: "You dance to this at a wedding", answer: "WALTZ" },
  { clue: "You sit on this in the living room", answer: "SOFA" },
];

const SEARCH_WORDS = [
  "ROSE", "GARDEN", "PIANO", "BREAD", "HOME", "SUNDAY", "DANCE", "APPLE",
  "RADIO", "LETTER", "SPRING", "FAMILY", "PORCH", "QUILT", "SUNSET",
  "KITTEN", "MAPLE", "CHURCH", "COFFEE", "PICNIC", "SUMMER", "WINTER", "AUTUMN",
];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const SEASON_BY_MONTH = (month) => {
  if (month === 11 || month === 0 || month === 1) return "winter";
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  return "autumn";
};

const STORY_TEMPLATES = [
  "What do you love about {name}?",
  "This looks like a happy day. What do you think was happening?",
  "What would you like to tell {name} right now?",
  "Does this remind you of the {era}? What was that time like?",
];

/** Mirrors FinishSaying.tsx's completedSaying(). */
function completedSaying(prompt, answer) {
  const full = prompt.replace("___", answer);
  return /[.!?]$/.test(full) ? full : `${full}.`;
}

const sayingPhrases = SAYINGS.flatMap((s) => [
  `Finish the saying. ${s.prompt.replace("___", "blank")}.`,
  completedSaying(s.prompt, s.answer),
]);

const crosswordPhrases = CROSSWORDS.flatMap((c) => [
  `Find the missing word. ${c.clue}.`,
  `That's it! ${c.answer}!`,
]);

const searchPhrases = SEARCH_WORDS.flatMap((w) => [
  `Can you find the word ${w}?`,
  `Take your time. Can you find the word ${w}?`,
]);

const seasonPhrases = MONTH_NAMES.map((monthName, i) => {
  const season = SEASON_BY_MONTH(i);
  return `It's ${monthName}. Which of these feels like ${season} to you?`;
});
const seasonWinPhrases = ["spring", "summer", "autumn", "winter"].map(
  (season) => `Yes! Beautiful ${season} weather.`
);

const storyPhrases = SAMPLE_FAMILY.flatMap(({ name, era }) =>
  STORY_TEMPLATES.map((t) => t.replaceAll("{name}", name).replaceAll("{era}", era))
);

const phrases = [
  ...new Set([
    ...FIXED,
    ...PRAISE,
    ...REDIRECT,
    ...SAMPLE_NAMES.flatMap(perName),
    ...TOT_QUESTIONS,
    ...sayingPhrases,
    ...crosswordPhrases,
    ...searchPhrases,
    ...seasonPhrases,
    ...seasonWinPhrases,
    ...storyPhrases,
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
