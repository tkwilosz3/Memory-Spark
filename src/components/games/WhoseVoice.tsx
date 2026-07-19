"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";

export interface WhoseVoiceProps {
  gameIndex: number;
  /** The speaker's photo — the correct answer. */
  target: MediaItem;
  /** Shuffled choices, including the target. */
  choices: MediaItem[];
  /** Blob ref of the family voice clip, resolved like any other media. */
  clipRef: string;
  resolveUrl: (ref: string) => Promise<string>;
  onDone: (r: GameResult) => void;
}

/**
 * Whose Voice Is This? — hear a family clip, tap the speaker's photo. The
 * recognition mechanic the RCT evidence recommends, powered by real family
 * voices. Signal-bearing: shuffled choices, a wrong answer is possible.
 */
export default function WhoseVoice({
  gameIndex,
  target,
  choices,
  clipRef,
  resolveUrl,
  onDone,
}: WhoseVoiceProps) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const clipUrlRef = useRef("");

  function playClip() {
    if (!clipUrlRef.current) return; // still resolving; replay button remains
    audio.current?.pause();
    const a = new Audio(clipUrlRef.current);
    audio.current = a;
    a.play().catch(() => {
      // silent degradation — the replay button remains
    });
  }

  useEffect(() => {
    let live = true;
    resolveUrl(clipRef).then((u) => {
      if (live) clipUrlRef.current = u;
    });
    Promise.all(choices.map(async (c) => [c.id, await resolveUrl(c.blobRef)] as const)).then(
      (pairs) => {
        if (live) setUrls(Object.fromEntries(pairs));
      }
    );
    speak("Listen! Whose voice is this?");
    // Let the prompt land before the clip begins.
    const introTimer = setTimeout(() => {
      if (live) playClip();
    }, 2600);
    armTimer();
    return () => {
      live = false;
      clearTimeout(introTimer);
      clearTimeout(timer.current);
      audio.current?.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function armTimer(resetCount = true) {
    if (resetCount) timeouts.current = 0;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timeouts.current += 1;
      if (timeouts.current >= MAX_TIMEOUTS) {
        finish(false);
        return;
      }
      speak("Take your time. Whose voice was that?");
      playClip();
      armTimer(false);
    }, FATIGUE_TIMEOUT_MS);
  }

  function finish(correctFirstTry: boolean) {
    if (wonRef.current) return;
    wonRef.current = true;
    setWon(true);
    clearTimeout(timer.current);
    audio.current?.pause();
    speak(praiseFor(gameIndex));
    setTimeout(
      () =>
        onDone({
          gameType: "whose-voice",
          targetPerson: target.personName,
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
          signalBearing: true,
        }),
      2500
    );
  }

  function tap(item: MediaItem) {
    if (wonRef.current) return;
    armTimer();
    if (item.id === target.id || attempt >= 2) return finish(attempt === 0);
    setAttempt(attempt + 1);
    speak(redirectFor(attempt));
  }

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">Whose voice is this?</h2>
      <button
        onClick={playClip}
        className="rounded-3xl bg-amber-500 hover:bg-amber-600 text-white text-3xl font-bold px-10 py-5 min-h-[80px] shadow-lg transition-all active:scale-[0.98]"
      >
        🔊 Hear it again
      </button>
      <div className="grid grid-cols-2 gap-6">
        {choices.map((c) => (
          <button
            key={c.id}
            onClick={() => tap(c)}
            className={`rounded-3xl overflow-hidden shadow-lg border-8 min-h-[180px] min-w-[160px] bg-white transition-all duration-300 ${
              won && c.id === target.id
                ? "border-emerald-600 scale-105"
                : attempt >= 2 && c.id === target.id
                  ? "border-amber-400 animate-pulse"
                  : "border-transparent"
            }`}
          >
            {urls[c.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urls[c.id]} alt={c.personName} className="w-full h-48 object-contain bg-amber-50" />
            ) : (
              <div className="w-full h-48 bg-amber-100" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
