"use client";
import { useEffect, useRef, useState } from "react";
import { GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import { CROSSWORDS } from "@/lib/banks";
import type { BankGameProps } from "./ThisOrThat";

/** Static display crossword: pre-filled grid words plus one empty answer slot
 *  filled by tapping the right word chip. No interactive grid navigation. */
export default function CrosswordLite({ contentId, onDone }: BankGameProps) {
  const cw = CROSSWORDS.find((c) => c.id === contentId);
  const chips = cw ? [...cw.choices].sort((a, b) => a.localeCompare(b)) : [];
  const [attempt, setAttempt] = useState(0);
  const [won, setWon] = useState(false);
  const [filledCount, setFilledCount] = useState(0); // letters revealed in the answer slot
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fillTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const wonRef = useRef(false);

  useEffect(() => {
    if (!cw) {
      // Programmer-error lookup miss: never show an error screen; move on kindly.
      onDone({ gameType: "crossword-lite", targetPerson: "", correctFirstTry: true, durationMs: 0, timeouts: 0 });
      return;
    }
    speak(`Find the missing word. ${cw.clue}.`);
    armTimer();
    return () => {
      clearTimeout(timer.current);
      fillTimers.current.forEach(clearTimeout);
    };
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
    if (wonRef.current || !cw) return;
    wonRef.current = true;
    setWon(true);
    clearTimeout(timer.current);
    speak(`That's it! ${cw.answer}!`);
    // Fill the answer slot letter by letter, 150ms stagger.
    cw.answer.split("").forEach((_, i) => {
      fillTimers.current.push(setTimeout(() => setFilledCount(i + 1), i * 150));
    });
    setTimeout(
      () =>
        onDone({
          gameType: "crossword-lite",
          targetPerson: "",
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function tap(word: string) {
    if (wonRef.current || !cw) return;
    armTimer();
    if (word === cw.answer || attempt >= 2) return finish(attempt === 0);
    setAttempt(attempt + 1);
    speak(redirectFor(attempt));
  }

  if (!cw) return null;

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center leading-snug">{cw.clue}</h2>
      <div className="flex flex-col items-center gap-3 p-6 bg-white rounded-3xl shadow-lg">
        {cw.gridWords.map((word) => (
          <div key={word} className="flex gap-2">
            {word.split("").map((letter, i) => (
              <div
                key={i}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-stone-200 flex items-center justify-center text-2xl font-bold text-stone-700"
              >
                {letter}
              </div>
            ))}
          </div>
        ))}
        <div className="flex gap-2 mt-2" aria-label="The missing word">
          {cw.answer.split("").map((letter, i) => (
            <div
              key={i}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-4 flex items-center justify-center text-3xl font-bold transition-all duration-300 ${
                i < filledCount
                  ? "bg-emerald-100 border-emerald-600 text-emerald-800 scale-105"
                  : "bg-amber-100 border-amber-300 text-transparent"
              }`}
            >
              {i < filledCount ? letter : ""}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-6">
        {chips.map((word) => (
          <button
            key={word}
            onClick={() => tap(word)}
            className={`rounded-3xl shadow-lg border-8 bg-white min-h-[96px] px-10 py-6 text-3xl font-semibold text-stone-900 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] ${
              won && word === cw.answer
                ? "border-emerald-600 scale-105"
                : attempt >= 2 && word === cw.answer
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
