"use client";
import { useEffect, useRef, useState } from "react";
import { GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import { SEARCH_WORDS } from "@/lib/banks";
import type { BankGameProps } from "./ThisOrThat";

const SIZE = 6;
const FILLER = "AEILNORSTU";

/** Deterministic 6×6 letter grid: the word sits horizontally on a fixed row,
 *  every other cell comes from a repeating filler string — no randomness. */
function buildGrid(word: string): { grid: string[][]; row: number; startCol: number } {
  const row = word.length % SIZE;
  const startCol = SIZE - word.length;
  const grid: string[][] = [];
  for (let r = 0; r < SIZE; r++) {
    const cells: string[] = [];
    for (let c = 0; c < SIZE; c++) {
      if (r === row && c >= startCol && c < startCol + word.length) {
        cells.push(word[c - startCol]);
      } else {
        cells.push(FILLER[(r * SIZE + c) % 10]);
      }
    }
    grid.push(cells);
  }
  return { grid, row, startCol };
}

export default function WordSearch({ gameIndex, contentId, onDone }: BankGameProps) {
  const word = SEARCH_WORDS.includes(contentId) ? contentId : null;
  const [attempt, setAttempt] = useState(0);
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);

  useEffect(() => {
    if (!word) {
      // Programmer-error lookup miss: never show an error screen; move on kindly.
      onDone({ gameType: "word-search", targetPerson: "", correctFirstTry: true, durationMs: 0, timeouts: 0 });
      return;
    }
    speak(`Can you find the word ${word}?`);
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
        // Gently wind down: reveal the word and end with praise.
        finish(false);
        return;
      }
      speak(`Take your time. Can you find the word ${word}?`);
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
          gameType: "word-search",
          targetPerson: "",
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  if (!word) return null;
  const { grid, row, startCol } = buildGrid(word);
  const inWord = (r: number, c: number) => r === row && c >= startCol && c < startCol + word.length;

  function tap(r: number, c: number) {
    if (wonRef.current) return;
    armTimer();
    // After two misses the row shimmers and any tap wins — always a good ending.
    if (inWord(r, c) || attempt >= 2) return finish(attempt === 0);
    setAttempt(attempt + 1);
    speak(redirectFor(attempt));
  }

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">
        Find the word <span className="text-emerald-700">{word}</span>
      </h2>
      <div className="grid grid-cols-6 gap-1.5 p-4 bg-white rounded-3xl shadow-lg">
        {grid.map((cells, r) =>
          cells.map((letter, c) => (
            <button
              key={`${r}-${c}`}
              onClick={() => tap(r, c)}
              aria-label={inWord(r, c) && won ? `${letter}, part of ${word}` : letter}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center text-2xl sm:text-3xl font-bold transition-all duration-300 ${
                won && inWord(r, c)
                  ? "bg-emerald-500 text-white scale-105 shadow-md"
                  : attempt >= 2 && r === row
                    ? "bg-amber-200 text-stone-800 animate-pulse"
                    : "bg-stone-100 text-stone-700"
              }`}
            >
              {letter}
            </button>
          ))
        )}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
