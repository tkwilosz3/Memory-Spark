"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import { startRecording, RecordingHandle } from "@/lib/recorder";
import { putBlob } from "@/lib/store/media";
import { addMoment } from "@/lib/store/local";

export interface StoryMomentProps {
  gameIndex: number;
  target: MediaItem;
  promptText: string;
  sessionId: string;
  /** A family member's recorded intro for this photo — plays before the prompt. */
  introRef?: string;
  resolveUrl: (ref: string) => Promise<string>;
  onDone: (r: GameResult) => void;
}

/** Cap a single recording so a wandering moment still wraps up gently. */
const MAX_RECORDING_MS = 45000;

/**
 * A story moment: the person's photo fills the screen, a warm prompt invites
 * a spoken memory, and whatever happens next — a story, a skip, or quiet
 * looking — ends in praise and a star. There is no failure path.
 */
export default function StoryMoment({
  gameIndex,
  target,
  promptText,
  sessionId,
  introRef,
  resolveUrl,
  onDone,
}: StoryMomentProps) {
  const [photoUrl, setPhotoUrl] = useState("");
  const [recording, setRecording] = useState(false);
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const recordStart = useRef(0);
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const handle = useRef<RecordingHandle | null>(null);
  const wonRef = useRef(false);

  const momentId = `moment-${sessionId}-${gameIndex}`;

  useEffect(() => {
    let live = true;
    resolveUrl(target.blobRef).then((url) => {
      if (live) setPhotoUrl(url);
    });
    // Family lead-in: their voice invites the memory out, then the prompt.
    let introAudio: HTMLAudioElement | null = null;
    const promptNow = () => live && speak(promptText);
    if (introRef) {
      resolveUrl(introRef).then((url) => {
        if (!live || !url) return promptNow();
        introAudio = new Audio(url);
        introAudio.addEventListener("ended", promptNow);
        introAudio.play().catch(promptNow);
      });
    } else {
      promptNow();
    }
    armSilenceTimer();
    return () => {
      live = false;
      introAudio?.pause();
      clearTimeout(timer.current);
      // Unmount mid-recording (session wind-down): release the mic quietly.
      handle.current?.cancel();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Pre-recording silence: one soft re-prompt, then a warm auto-wrap.
   *  Each re-prompt counts as a session timeout so the cross-game fatigue
   *  cap holds even when the quiet spans two games. */
  function armSilenceTimer() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timeouts.current += 1;
      if (timeouts.current >= MAX_TIMEOUTS) {
        // Just looking together is a complete visit — wrap with warmth.
        finish("That's alright. Just looking together is lovely.");
        return;
      }
      speak("No rush. Or we can just look together.");
      armSilenceTimer();
    }, FATIGUE_TIMEOUT_MS);
  }

  async function beginRecording() {
    if (wonRef.current || recording) return;
    clearTimeout(timer.current);
    try {
      handle.current = await startRecording();
    } catch {
      // Mic denied or unavailable mid-session: treat exactly like the skip
      // path — praise and move on. Never an error in front of the patient.
      finish(praiseFor(gameIndex));
      return;
    }
    if (wonRef.current) {
      // Skip was tapped while the permission prompt was up.
      handle.current.cancel();
      handle.current = null;
      return;
    }
    recordStart.current = Date.now();
    setRecording(true);
    // Long stories wrap themselves: a gentle auto-Done, saved like any other.
    timer.current = setTimeout(() => void finishRecording(), MAX_RECORDING_MS);
  }

  async function finishRecording() {
    if (wonRef.current || !handle.current) return;
    const rec = handle.current;
    handle.current = null;
    const durationMs = Date.now() - recordStart.current;
    // Praise first — saving happens quietly in the background.
    finish("Thank you for sharing that.");
    try {
      const blob = await rec.stop();
      if (blob.size === 0) return; // nothing captured; nothing to keep
      await putBlob(momentId, blob);
      addMoment({
        id: momentId,
        sessionId,
        mediaId: target.id,
        promptText,
        audioRef: momentId,
        durationMs,
        createdAt: new Date().toISOString(),
      });
    } catch {
      // Save failed: discard silently. The praise already happened, and the
      // shared moment itself was real even if the file is not.
    }
  }

  /** Every path out is a good ending: praise, a star, then onDone. */
  function finish(spokenLine: string) {
    if (wonRef.current) return;
    wonRef.current = true;
    setWon(true);
    setRecording(false);
    clearTimeout(timer.current);
    if (handle.current) {
      handle.current.cancel();
      handle.current = null;
    }
    speak(spokenLine);
    setTimeout(
      () =>
        onDone({
          gameType: "story-moment",
          targetPerson: target.personName,
          correctFirstTry: true,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function skip() {
    // "Let's do something else" carries the same dignity as telling a story.
    finish(praiseFor(gameIndex));
  }

  return (
    <div className="flex flex-col items-center gap-6 p-8 w-full max-w-3xl">
      <div className="rounded-3xl overflow-hidden shadow-xl bg-white">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt={target.personName}
            className="h-[50vh] max-h-[55vh] w-auto max-w-full object-contain"
          />
        ) : (
          <div className="h-[40vh] w-[60vw] max-w-xl bg-amber-100" aria-hidden="true" />
        )}
      </div>

      <p className="text-3xl font-bold text-stone-900 text-center leading-snug">{promptText}</p>

      {recording && !won && (
        <div className="flex items-center gap-3" role="status">
          <span className="relative flex h-5 w-5" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-300 opacity-75" />
            <span className="relative inline-flex rounded-full h-5 w-5 bg-rose-400" />
          </span>
          <span className="text-2xl text-stone-700 italic">I&apos;m listening…</span>
        </div>
      )}

      {!won && (
        <div className="flex flex-col items-center gap-4 w-full">
          {recording ? (
            <button
              onClick={() => void finishRecording()}
              className="rounded-3xl bg-emerald-600 text-white text-4xl font-bold px-16 py-6 min-h-[100px] shadow-lg transition-all duration-300 hover:bg-emerald-700 active:scale-[0.98] w-full max-w-md"
            >
              Done
            </button>
          ) : (
            <button
              onClick={() => void beginRecording()}
              className="rounded-3xl bg-amber-500 text-white text-4xl font-bold px-16 py-6 min-h-[100px] shadow-lg transition-all duration-300 hover:bg-amber-600 active:scale-[0.98] w-full max-w-md"
            >
              🎙️ Tell me
            </button>
          )}
          <button
            onClick={skip}
            className="rounded-2xl bg-stone-300 text-stone-800 text-2xl font-semibold px-10 py-4 min-h-[64px] shadow transition-all duration-300 hover:bg-stone-400 active:scale-[0.98]"
          >
            Let&apos;s do something else
          </button>
        </div>
      )}

      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
