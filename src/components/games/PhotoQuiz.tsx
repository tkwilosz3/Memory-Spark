"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";

export interface GameProps {
  gameIndex: number;
  /** Timeouts already accrued earlier in this session; the game winds down as
   *  soon as priorTimeouts + its own timeouts reaches the session budget. */
  priorTimeouts: number;
  target: MediaItem;
  choices: MediaItem[]; // includes target
  resolveUrl: (ref: string) => Promise<string>;
  onDone: (r: GameResult) => void;
}

export default function PhotoQuiz({ gameIndex, priorTimeouts, target, choices, resolveUrl, onDone }: GameProps) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);

  useEffect(() => {
    Promise.all(choices.map(async (c) => [c.id, await resolveUrl(c.blobRef)] as const)).then(
      (pairs) => setUrls(Object.fromEntries(pairs))
    );
    speak(`Who is this? Tap ${target.personName}'s photo.`);
    armTimer();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function armTimer() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timeouts.current += 1;
      if (priorTimeouts + timeouts.current >= MAX_TIMEOUTS) {
        // Gently wind down: end with praise instead of re-prompting forever.
        // Counts the whole session's timeouts so the 2-timeout fatigue exit
        // holds even when the idling spans two games.
        finish(false);
        return;
      }
      speak(`Take your time. Can you find ${target.personName}?`);
      armTimer();
    }, FATIGUE_TIMEOUT_MS);
  }

  function finish(correctFirstTry: boolean) {
    if (wonRef.current) return;
    wonRef.current = true;
    setWon(true);
    clearTimeout(timer.current);
    speak(praiseFor(gameIndex));
    setTimeout(
      () =>
        onDone({
          gameType: "photo-quiz",
          targetPerson: target.personName,
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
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
      <h2 className="text-4xl font-bold text-stone-900">Tap {target.personName}</h2>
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
              <img src={urls[c.id]} alt={c.personName} className="w-full h-48 object-cover" />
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
