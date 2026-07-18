"use client";
import { useEffect, useRef, useState } from "react";
import { GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import { SAYINGS } from "@/lib/banks";
import type { BankGameProps } from "./ThisOrThat";

/** Completes the sentence: "A stitch in time saves ___" → "A stitch in time saves nine." */
function completedSaying(prompt: string, answer: string): string {
  const full = prompt.replace("___", answer);
  return /[.!?]$/.test(full) ? full : `${full}.`;
}

export default function FinishSaying({ contentId, onDone }: BankGameProps) {
  const saying = SAYINGS.find((s) => s.id === contentId);
  const chips = saying ? [saying.answer, ...saying.distractors].sort((a, b) => a.localeCompare(b)) : [];
  const [attempt, setAttempt] = useState(0);
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);

  useEffect(() => {
    if (!saying) {
      // Programmer-error lookup miss: never show an error screen; move on kindly.
      onDone({ gameType: "finish-saying", targetPerson: "", correctFirstTry: true, durationMs: 0, timeouts: 0 });
      return;
    }
    speak(`Finish the saying. ${saying.prompt.replace("___", "blank")}.`);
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
        finish(false);
        return;
      }
      speak("Take your time. Which word fits?");
      armTimer(false);
    }, FATIGUE_TIMEOUT_MS);
  }

  function finish(correctFirstTry: boolean) {
    if (wonRef.current || !saying) return;
    wonRef.current = true;
    setWon(true);
    clearTimeout(timer.current);
    speak(completedSaying(saying.prompt, saying.answer));
    setTimeout(
      () =>
        onDone({
          gameType: "finish-saying",
          targetPerson: "",
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function tap(word: string) {
    if (wonRef.current || !saying) return;
    armTimer();
    if (word === saying.answer || attempt >= 2) return finish(attempt === 0);
    setAttempt(attempt + 1);
    speak(redirectFor(attempt));
  }

  if (!saying) return null;

  return (
    <div className="flex flex-col items-center gap-10 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center leading-snug">
        {won ? completedSaying(saying.prompt, saying.answer) : saying.prompt.replace("___", "_____")}
      </h2>
      <div className="flex flex-wrap justify-center gap-6">
        {chips.map((word) => (
          <button
            key={word}
            onClick={() => tap(word)}
            className={`rounded-3xl shadow-lg border-8 bg-white min-h-[96px] px-10 py-6 text-3xl font-semibold text-stone-900 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] ${
              won && word === saying.answer
                ? "border-emerald-600 scale-105"
                : attempt >= 2 && word === saying.answer
                  ? "border-amber-400 animate-pulse"
                  : "border-transparent"
            }`}
          >
            {word}
          </button>
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
