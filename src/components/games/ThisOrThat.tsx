"use client";
import { useEffect, useRef, useState } from "react";
import { GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import { TOT_PAIRS } from "@/lib/banks";
import { addPreference } from "@/lib/store/local";

export interface BankGameProps {
  gameIndex: number;
  contentId: string;
  onDone: (r: GameResult) => void;
}

/** A no-wrong-answers preference game: any tap is a lovely choice. */
export default function ThisOrThat({ contentId, onDone }: BankGameProps) {
  const pair = TOT_PAIRS.find((p) => p.id === contentId);
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);

  useEffect(() => {
    if (!pair) {
      // Programmer-error lookup miss: never show an error screen; move on kindly.
      onDone({ gameType: "this-or-that", targetPerson: "", correctFirstTry: true, durationMs: 0, timeouts: 0 });
      return;
    }
    speak(pair.question);
    armTimer();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function armTimer(resetCount = true) {
    // Interaction resets the silence count: only CONSECUTIVE unanswered
    // re-prompts mark idleness, so a slow-but-engaged player is never idle.
    if (resetCount) timeouts.current = 0;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timeouts.current += 1;
      if (timeouts.current >= MAX_TIMEOUTS) {
        finish(true);
        return;
      }
      speak("Take your time. Which one do you like?");
      armTimer(false);
    }, FATIGUE_TIMEOUT_MS);
  }

  function finish(correctFirstTry: boolean) {
    if (wonRef.current) return;
    wonRef.current = true;
    setWon(true);
    clearTimeout(timer.current);
    setTimeout(
      () =>
        onDone({
          gameType: "this-or-that",
          targetPerson: "",
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function tap(choice: "a" | "b") {
    if (wonRef.current || !pair) return;
    addPreference({ pairId: pair.id, choice, at: new Date().toISOString() });
    speak("Lovely choice!");
    finish(true);
  }

  if (!pair) return null;

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">{pair.question}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-3xl">
        {(["a", "b"] as const).map((key) => (
          <button
            key={key}
            onClick={() => tap(key)}
            className="flex flex-col items-center justify-center gap-4 rounded-3xl shadow-lg border-8 border-transparent bg-white min-h-[220px] min-w-[220px] p-6 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]"
          >
            <span className="text-8xl" aria-hidden="true">{pair[key].emoji}</span>
            <span className="text-3xl font-semibold text-stone-900 text-center">{pair[key].label}</span>
          </button>
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
