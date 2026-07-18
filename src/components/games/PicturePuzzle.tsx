"use client";
import { useEffect, useRef, useState } from "react";
import { GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import { normalizeSquare } from "@/lib/image";
import type { GameProps } from "./PhotoQuiz";

type PuzzleProps = Omit<GameProps, "choices">;

const SHUFFLED: number[] = [2, 0, 3, 1];
const SOLVED: number[] = [0, 1, 2, 3];

// background-position for each quadrant of a 200%-sized image
const QUADRANT_POS = ["0% 0%", "100% 0%", "0% 100%", "100% 100%"];

export default function PicturePuzzle({ gameIndex, target, resolveUrl, onDone }: PuzzleProps) {
  const [url, setUrl] = useState("");
  const [tiles, setTiles] = useState<number[]>(SHUFFLED);
  const [selected, setSelected] = useState<number | null>(null);
  const [won, setWon] = useState(false);
  const swaps = useRef(0);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const wonRef = useRef(false);

  useEffect(() => {
    let live = true;
    // Letterbox onto a square first: portrait photos keep their faces.
    resolveUrl(target.blobRef)
      .then(normalizeSquare)
      .then((u) => {
        if (live) setUrl(u);
      });
    speak(`Let's put ${target.personName}'s picture together. Tap two pieces to swap them.`);
    armTimer();
    return () => {
      live = false;
      clearTimeout(timer.current);
      settleTimers.current.forEach(clearTimeout);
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
        // Gently wind down: settle the picture and end with praise.
        setTiles(SOLVED);
        finish(false);
        return;
      }
      speak("Take your time. Tap two pieces to swap them.");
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
          gameType: "picture-puzzle",
          targetPerson: target.personName,
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function tapTile(i: number) {
    // Once the 6-swap auto-solve is scheduled, ignore taps during its 900ms
    // settle so no extra swap or second finish() slips in.
    if (wonRef.current || swaps.current >= 6) return;
    armTimer();
    if (selected === null) {
      setSelected(i);
      return;
    }
    if (selected === i) {
      setSelected(null);
      return;
    }
    const next = [...tiles];
    [next[selected], next[i]] = [next[i], next[selected]];
    setSelected(null);
    setTiles(next);
    swaps.current += 1;
    if (next.every((t, idx) => t === idx)) {
      finish(true);
    } else if (swaps.current >= 6) {
      // Always-win: gently settle the picture into place.
      speak(redirectFor(0));
      settleTimers.current.push(
        setTimeout(() => {
          setTiles(SOLVED);
          finish(false);
        }, 900)
      );
    }
  }

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">
        Put {target.personName}&apos;s picture together
      </h2>
      <div className="grid grid-cols-2 gap-3 p-4 bg-white rounded-3xl shadow-lg">
        {tiles.map((quadrant, i) => (
          <button
            key={i}
            onClick={() => tapTile(i)}
            aria-label={`Puzzle piece ${i + 1}`}
            className={`w-40 h-40 sm:w-48 sm:h-48 rounded-2xl border-8 transition-all duration-500 ${
              selected === i ? "border-emerald-600 scale-105" : "border-transparent"
            }`}
            style={{
              backgroundImage: url ? `url("${url}")` : undefined,
              backgroundSize: "200% 200%",
              backgroundPosition: QUADRANT_POS[quadrant],
              backgroundColor: "#fef3c7",
            }}
          />
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
