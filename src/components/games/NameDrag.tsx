"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import type { GameProps } from "./PhotoQuiz";

export default function NameDrag({ gameIndex, target, choices, resolveUrl, onDone }: GameProps) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [locked, setLocked] = useState<Record<string, boolean>>({}); // photoId -> matched
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [bouncingName, setBouncingName] = useState<string | null>(null);
  const [highlightName, setHighlightName] = useState<string | null>(null);
  const [won, setWon] = useState(false);
  const missesPerPhoto = useRef<Record<string, number>>({});
  const anyMiss = useRef(false);
  const missCount = useRef(0);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const wonRef = useRef(false);

  // Deterministic chip order that differs from the photo order.
  const names = [...choices.map((c) => c.personName)].reverse();

  useEffect(() => {
    Promise.all(choices.map(async (c) => [c.id, await resolveUrl(c.blobRef)] as const)).then(
      (pairs) => setUrls(Object.fromEntries(pairs))
    );
    speak("Let's match each name to the right photo. Drag a name, or tap a name and then a photo.");
    armTimer();
    return () => {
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
        // Gently wind down: place the remaining names and end with praise.
        autoComplete();
        return;
      }
      speak("Take your time. Which name goes with which photo?");
      armTimer(false);
    }, FATIGUE_TIMEOUT_MS);
  }

  function finish() {
    if (wonRef.current) return;
    wonRef.current = true;
    setWon(true);
    clearTimeout(timer.current);
    speak(praiseFor(gameIndex));
    setTimeout(
      () =>
        onDone({
          gameType: "name-drag",
          targetPerson: target.personName,
          correctFirstTry: !anyMiss.current,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function autoComplete() {
    if (wonRef.current) return;
    // Always-win: gently place every remaining name with the same green lock-in.
    anyMiss.current = true;
    setLocked(Object.fromEntries(choices.map((c) => [c.id, true])));
    setSelectedName(null);
    setHighlightName(null);
    finish();
  }

  function place(name: string, photo: MediaItem) {
    // Once the 4-miss auto-complete is scheduled, ignore placements during its
    // 900ms settle so no extra state update or second finish() slips in.
    if (wonRef.current || locked[photo.id] || missCount.current >= 4) return;
    armTimer();
    setSelectedName(null);
    if (name === photo.personName) {
      const next = { ...locked, [photo.id]: true };
      setLocked(next);
      if (highlightName === name) setHighlightName(null);
      if (choices.every((c) => next[c.id])) {
        finish();
      } else {
        speak(`Yes, that's ${name}.`);
      }
    } else {
      // Gentle bounce back — never locks, never scolds.
      anyMiss.current = true;
      const misses = (missesPerPhoto.current[photo.id] ?? 0) + 1;
      missesPerPhoto.current[photo.id] = misses;
      speak(redirectFor(missCount.current));
      missCount.current += 1;
      setBouncingName(name);
      settleTimers.current.push(setTimeout(() => setBouncingName(null), 700));
      if (misses >= 2) setHighlightName(photo.personName);
      if (missCount.current >= 4) {
        // Always-win: after a few tries, gently settle the names into place.
        settleTimers.current.push(setTimeout(autoComplete, 900));
      }
    }
  }

  function tapChip(name: string) {
    if (wonRef.current || missCount.current >= 4) return;
    armTimer();
    if (choices.some((c) => c.personName === name && locked[c.id])) return; // already placed
    setSelectedName(selectedName === name ? null : name);
    if (selectedName !== name) speak(name);
  }

  const nameIsPlaced = (name: string) =>
    choices.some((c) => c.personName === name && locked[c.id]);

  return (
    <div className="flex flex-col items-center gap-10 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">Match each name to a photo</h2>
      <div className="flex flex-wrap justify-center gap-6">
        {choices.map((c) => (
          <button
            key={c.id}
            onClick={() => selectedName && place(selectedName, c)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const name = e.dataTransfer.getData("text/plain");
              if (name) place(name, c);
            }}
            className={`relative rounded-3xl overflow-hidden shadow-lg border-8 min-h-[180px] min-w-[160px] bg-white transition-all duration-300 ${
              locked[c.id] ? "border-emerald-600" : "border-transparent"
            }`}
          >
            {urls[c.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urls[c.id]} alt="A family photo" className="w-44 h-48 object-contain bg-amber-50" />
            ) : (
              <div className="w-44 h-48 bg-amber-100" aria-hidden="true" />
            )}
            {locked[c.id] && (
              <span className="absolute bottom-0 inset-x-0 bg-emerald-700 text-white text-3xl font-bold py-2">
                {c.personName}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-6">
        {names.map((name) => (
          <button
            key={name}
            draggable={!nameIsPlaced(name) && !won}
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", name);
              armTimer();
            }}
            onClick={() => tapChip(name)}
            className={`min-h-[96px] px-10 rounded-3xl text-4xl font-bold shadow-lg transition-all duration-300 ${
              nameIsPlaced(name)
                ? "bg-stone-200 text-stone-400"
                : selectedName === name
                  ? "bg-emerald-700 text-white scale-105"
                  : highlightName === name
                    ? "bg-amber-300 text-stone-900 animate-pulse"
                    : "bg-white text-stone-900"
            } ${bouncingName === name ? "animate-bounce" : ""}`}
          >
            {name}
          </button>
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
