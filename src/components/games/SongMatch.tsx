"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";
import type { GameProps } from "./PhotoQuiz";
import { correctChoiceId } from "@/lib/choices";

/** `target` is the audio item; the correct photo is found by person identity, shuffle-safe. */
export default function SongMatch({ gameIndex, target, choices, resolveUrl, onDone }: GameProps) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [won, setWon] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);

  const correctId = correctChoiceId(target, choices);
  const correct = choices.find((c) => c.id === correctId) ?? choices[0];

  useEffect(() => {
    Promise.all(choices.map(async (c) => [c.id, await resolveUrl(c.blobRef)] as const)).then(
      (pairs) => setUrls(Object.fromEntries(pairs))
    );
    resolveUrl(target.blobRef).then((src) => {
      const a = new Audio(src);
      a.onended = () => setPlaying(false);
      audioRef.current = a;
    });
    speak("Let's listen to a song together. Whose song is this?");
    armTimer();
    return () => {
      clearTimeout(timer.current);
      audioRef.current?.pause();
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
        // Gently wind down: end with praise instead of re-prompting forever.
        finish(false);
        return;
      }
      speak("Take your time. Whose song do you think it is?");
      armTimer(false);
    }, FATIGUE_TIMEOUT_MS);
  }

  function playSong() {
    armTimer();
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = 0;
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }

  function finish(correctFirstTry: boolean) {
    if (wonRef.current) return;
    wonRef.current = true;
    setWon(true);
    clearTimeout(timer.current);
    audioRef.current?.pause();
    speak(praiseFor(gameIndex));
    setTimeout(
      () =>
        onDone({
          gameType: "song-match",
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
    if (item.id === correct.id || attempt >= 2) return finish(attempt === 0);
    setAttempt(attempt + 1);
    speak(redirectFor(attempt));
  }

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">Whose song is this?</h2>
      <button
        onClick={playSong}
        className="min-h-[96px] px-10 rounded-3xl bg-emerald-700 text-white text-4xl font-bold shadow-lg transition-transform duration-150 active:scale-95"
      >
        {playing ? "🎵 Playing…" : "▶ Play the song"}
      </button>
      <div className="grid grid-cols-2 gap-6">
        {choices.map((c) => (
          <button
            key={c.id}
            onClick={() => tap(c)}
            className={`rounded-3xl overflow-hidden shadow-lg border-8 min-h-[180px] min-w-[160px] bg-white transition-all duration-300 ${
              won && c.id === correct.id
                ? "border-emerald-600 scale-105"
                : attempt >= 2 && c.id === correct.id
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
