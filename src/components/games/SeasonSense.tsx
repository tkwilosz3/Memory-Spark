"use client";
import { useEffect, useRef, useState } from "react";
import { GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import { SEASONS, seasonForMonth } from "@/lib/banks";
import type { BankGameProps } from "./ThisOrThat";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Every tap is a valid opinion; the current season gets an extra celebration. */
export default function SeasonSense({ gameIndex, onDone }: BankGameProps) {
  const current = useRef(seasonForMonth(new Date().getMonth()));
  const [taps, setTaps] = useState(0);
  const [won, setWon] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const firstTapCorrect = useRef(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);

  useEffect(() => {
    const monthName = MONTH_NAMES[new Date().getMonth()];
    speak(`It's ${monthName}. Which of these feels like ${current.current.season} to you?`);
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
        finish(firstTapCorrect.current);
        return;
      }
      speak("Take your time. Any one you like.");
      armTimer(false);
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
          gameType: "season-sense",
          targetPerson: "",
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function tap(season: string) {
    if (wonRef.current) return;
    armTimer();
    if (taps === 0) {
      const correct = season === current.current.season;
      firstTapCorrect.current = correct;
      if (correct) {
        speak(`Yes! Beautiful ${current.current.season} weather.`);
      } else {
        speak("That's a lovely season too!");
        setShowHint(true);
      }
      setTaps(1);
      return;
    }
    finish(firstTapCorrect.current);
  }

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">
        Which of these feels like {current.current.season} to you?
      </h2>
      <div className="grid grid-cols-2 gap-6 w-full max-w-3xl">
        {SEASONS.map((s) => (
          <button
            key={s.season}
            onClick={() => tap(s.season)}
            className={`flex flex-col items-center justify-center gap-4 rounded-3xl shadow-lg border-8 bg-white min-h-[220px] p-6 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] ${
              won && s.season === current.current.season
                ? "border-emerald-600 scale-105"
                : showHint && s.season === current.current.season
                  ? "border-amber-400 animate-pulse"
                  : "border-transparent"
            }`}
          >
            <span className="text-8xl" aria-hidden="true">{s.emoji}</span>
            <span className="text-3xl font-semibold text-stone-900 text-center">{s.label}</span>
          </button>
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
