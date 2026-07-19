"use client";
import { useEffect, useRef, useState } from "react";
import { micAvailable, startRecording, RecordingHandle } from "@/lib/recorder";

// The family's door: passcode-gated, phone-first, zero accounts. Three big
// actions, each under a minute. Contributors see "received" and nothing else
// — no approval states, no session details, no metrics guilt.

type View = "gate" | "menu" | "photos" | "video" | "voice" | "sent";

const MAX_VIDEO_SECONDS = 31; // spec says ≤30s; one second of grace
const MAX_VOICE_MS = 20000; // guided 10–20s

async function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(v.duration);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0); // unreadable: let the server's size cap be the backstop
    };
    v.src = url;
  });
}

export default function Family() {
  const [view, setView] = useState<View>("gate");
  const [checking, setChecking] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [roster, setRoster] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [customName, setCustomName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [personName, setPersonName] = useState("");
  const [lastPhotoId, setLastPhotoId] = useState("");
  const [recording, setRecording] = useState(false);
  const [voiceAbout, setVoiceAbout] = useState(""); // photo id a note attaches to
  const recorder = useRef<RecordingHandle | null>(null);
  const voiceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const contributorName = (name === "__other__" ? customName : name).trim();

  useEffect(() => {
    let live = true;
    fetch("/api/family/session")
      .then((r) => r.json())
      .then((d: { authed: boolean; roster: string[] }) => {
        if (live && d.authed) {
          setRoster(d.roster);
          setView("menu");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (live) setChecking(false);
      });
    return () => {
      live = false;
      clearTimeout(voiceTimer.current);
      recorder.current?.cancel();
    };
  }, []);

  async function unlock() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/family/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (!res.ok) {
        setError("That passcode didn't match — ask the family for the current one.");
        return;
      }
      const d = (await res.json()) as { roster: string[] };
      setRoster(d.roster);
      setView("menu");
    } catch {
      setError("Couldn't reach the mailbox. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function send(file: File | Blob, fileName: string, extra: Record<string, string> = {}) {
    const form = new FormData();
    form.append("file", new File([file], fileName, { type: file.type }));
    form.append("contributorName", contributorName);
    for (const [k, v] of Object.entries(extra)) if (v) form.append(k, v);
    const res = await fetch("/api/family/contribute", { method: "POST", body: form });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(d.error ?? "That didn't go through. Please try again.");
    }
    return ((await res.json()) as { id: string }).id;
  }

  async function sendPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const bad = [...files].find((f) => !f.type.startsWith("image/"));
      if (bad) throw new Error(`"${bad.name}" isn't a photo — photos work best here.`);
      // Parallel: sequential uploads crawl on mobile connections.
      const ids = await Promise.all([...files].map((f) => send(f, f.name, { personName })));
      setLastPhotoId(ids[ids.length - 1] ?? "");
      setView("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendVideo(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      if (!f.type.startsWith("video/")) throw new Error(`"${f.name}" isn't a video.`);
      const seconds = await videoDuration(f);
      if (seconds > MAX_VIDEO_SECONDS) {
        throw new Error(
          `That video is ${Math.round(seconds)} seconds — short ones (up to 30s) land best. Try trimming it.`
        );
      }
      await send(f, f.name, { personName });
      setLastPhotoId("");
      setView("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function beginVoice(aboutPhotoId: string) {
    setError("");
    setVoiceAbout(aboutPhotoId);
    try {
      recorder.current = await startRecording();
      setRecording(true);
      setView("voice");
      voiceTimer.current = setTimeout(() => void finishVoice(), MAX_VOICE_MS);
    } catch {
      setError("Couldn't use the microphone — check your browser's permission.");
    }
  }

  async function finishVoice() {
    const rec = recorder.current;
    if (!rec) return;
    recorder.current = null;
    clearTimeout(voiceTimer.current);
    setRecording(false);
    setBusy(true);
    try {
      const blob = await rec.stop();
      if (blob.size === 0) throw new Error("Nothing was recorded — give it another go.");
      await send(blob, "voice-note.webm", { attachedTo: voiceAbout });
      setLastPhotoId("");
      setView("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through. Please try again.");
      setView("menu");
    } finally {
      setBusy(false);
      setVoiceAbout("");
    }
  }

  function cancelVoice() {
    recorder.current?.cancel();
    recorder.current = null;
    clearTimeout(voiceTimer.current);
    setRecording(false);
    setVoiceAbout("");
    setView("menu");
  }

  const bigAction =
    "w-full rounded-3xl bg-white shadow-md border-2 border-stone-200 px-6 py-6 text-left text-2xl font-semibold text-stone-900 transition-all hover:border-emerald-400 active:scale-[0.99]";

  if (checking) return <main className="min-h-screen bg-amber-50" />;

  if (view === "gate") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-6 p-6">
        <h1 className="text-4xl font-bold text-stone-900 text-center">Send her a memory 💚</h1>
        <p className="text-lg text-stone-700 text-center max-w-sm">
          Enter the family passcode to open the mailbox.
        </p>
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && passcode && void unlock()}
          placeholder="Family passcode"
          className="w-full max-w-sm border-2 border-stone-300 rounded-2xl p-4 text-2xl text-center bg-white text-stone-900"
        />
        {error && <p className="text-amber-800 bg-amber-100 rounded-xl p-3 max-w-sm text-center">{error}</p>}
        <button
          onClick={() => void unlock()}
          disabled={!passcode || busy}
          className="w-full max-w-sm rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-2xl font-bold py-4 disabled:opacity-40 transition-colors"
        >
          {busy ? "Opening…" : "Open"}
        </button>
      </main>
    );
  }

  if (view === "sent") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-6 p-6 text-center">
        <div className="text-7xl">💚</div>
        <h1 className="text-4xl font-bold text-stone-900">She&apos;ll see this soon</h1>
        <p className="text-lg text-stone-700 max-w-sm">Thank you, {contributorName || "you"}. It means more than you know.</p>
        {lastPhotoId && micAvailable() && (
          <button onClick={() => void beginVoice(lastPhotoId)} className={`${bigAction} max-w-sm text-center`}>
            🎙️ Add a voice note about it
            <span className="block text-base font-normal text-stone-600 mt-1">
              &ldquo;Say hi, or tell her what this photo is&rdquo;
            </span>
          </button>
        )}
        <button
          onClick={() => {
            setLastPhotoId("");
            setView("menu");
          }}
          className="text-lg text-stone-600 underline"
        >
          Send something else
        </button>
      </main>
    );
  }

  if (view === "voice") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-8 p-6 text-center">
        <h1 className="text-3xl font-bold text-stone-900">
          {recording ? "Recording…" : "Sending…"}
        </h1>
        <p className="text-xl text-stone-700 max-w-sm">
          Say hi, or tell her what this photo is. Ten to twenty seconds is perfect.
        </p>
        {recording && (
          <span className="relative flex h-6 w-6" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-300 opacity-75" />
            <span className="relative inline-flex rounded-full h-6 w-6 bg-rose-400" />
          </span>
        )}
        {recording ? (
          <div className="flex flex-col gap-4 w-full max-w-sm">
            <button
              onClick={() => void finishVoice()}
              className="rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-2xl font-bold py-5 transition-colors"
            >
              Done — send it
            </button>
            <button onClick={cancelVoice} className="text-lg text-stone-600 underline">
              Cancel
            </button>
          </div>
        ) : (
          <p className="text-stone-600">One moment…</p>
        )}
      </main>
    );
  }

  // menu / photos / video
  return (
    <main className="min-h-screen bg-amber-50 p-6">
      <div className="max-w-md mx-auto space-y-6">
        <header className="text-center pt-4">
          <h1 className="text-4xl font-bold text-stone-900">Send her a memory 💚</h1>
        </header>

        <section className="space-y-2">
          <p className="text-lg font-semibold text-stone-800">Who&apos;s sending this?</p>
          <div className="flex flex-wrap gap-2">
            {roster.map((n) => (
              <button
                key={n}
                onClick={() => setName(n)}
                className={`rounded-full px-5 py-3 text-lg font-semibold border-2 transition-colors ${
                  name === n
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white text-stone-800 border-stone-300"
                }`}
              >
                {n}
              </button>
            ))}
            <button
              onClick={() => setName("__other__")}
              className={`rounded-full px-5 py-3 text-lg font-semibold border-2 transition-colors ${
                name === "__other__"
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-stone-800 border-stone-300"
              }`}
            >
              Someone else
            </button>
          </div>
          {name === "__other__" && (
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Your name"
              className="w-full border-2 border-stone-300 rounded-2xl p-3 text-xl bg-white text-stone-900"
            />
          )}
        </section>

        {error && <p className="text-amber-800 bg-amber-100 rounded-xl p-3">{error}</p>}

        <section className="space-y-4">
          <label className={`${bigAction} block ${!contributorName || busy ? "opacity-40 pointer-events-none" : "cursor-pointer"}`}>
            📷 Send photos
            <span className="block text-base font-normal text-stone-600 mt-1">Pick a few at once — that&apos;s fine</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void sendPhotos(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <div className="space-y-1">
            <label className={`${bigAction} block ${!contributorName || busy ? "opacity-40 pointer-events-none" : "cursor-pointer"}`}>
              🎬 Send a short video
              <span className="block text-base font-normal text-stone-600 mt-1">Up to 30 seconds</span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  void sendVideo(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {micAvailable() && (
            <button onClick={() => void beginVoice("")} disabled={!contributorName || busy} className={`${bigAction} ${!contributorName || busy ? "opacity-40" : ""}`}>
              🎙️ Send a voice note
              <span className="block text-base font-normal text-stone-600 mt-1">
                &ldquo;Say hi, or tell her about your day&rdquo;
              </span>
            </button>
          )}
        </section>

        <section className="space-y-1">
          <p className="text-base text-stone-600">
            Who&apos;s in the photo or video? <span className="text-stone-500">(optional)</span>
          </p>
          <input
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            placeholder="e.g. Mom, or leave blank"
            className="w-full border-2 border-stone-300 rounded-2xl p-3 text-lg bg-white text-stone-900"
          />
        </section>

        {busy && <p className="text-center text-stone-600 text-lg">Sending…</p>}
        {!contributorName && (
          <p className="text-center text-stone-500">Pick your name first, so she knows who it&apos;s from.</p>
        )}
      </div>
    </main>
  );
}
