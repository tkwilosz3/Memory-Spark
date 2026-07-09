"use client";
import { useEffect, useState } from "react";
import { GamePack, GameResult, GameSpec, MediaItem, SessionResult } from "@/lib/types";
import { loadState, recordSession } from "@/lib/store/local";
import { getBlobUrl } from "@/lib/store/media";
import { generatePack } from "@/lib/packgen";
import { SAMPLE_FAMILY } from "@/lib/sample-family";
import { initialAdaptive, nextAdaptive, AdaptiveState } from "@/lib/adaptive";
import { starsForSession, treeDeltaForSession, MAX_TIMEOUTS } from "@/lib/session";
import { buildSession } from "@/lib/rotator";
import { storyPromptFor } from "@/lib/prompts";
import { micAvailable } from "@/lib/recorder";
import { speak } from "@/lib/speech";
import BigButton from "@/components/BigButton";
import PhotoQuiz from "@/components/games/PhotoQuiz";
import NameDrag from "@/components/games/NameDrag";
import PicturePuzzle from "@/components/games/PicturePuzzle";
import SongMatch from "@/components/games/SongMatch";
import ThisOrThat from "@/components/games/ThisOrThat";
import MemoryPairs from "@/components/games/MemoryPairs";
import FinishSaying from "@/components/games/FinishSaying";
import SeasonSense from "@/components/games/SeasonSense";
import CrosswordLite from "@/components/games/CrosswordLite";
import WordSearch from "@/components/games/WordSearch";
import StoryMoment from "@/components/games/StoryMoment";

type Phase = "home" | "warmup" | "game" | "cooldown" | "winddown";

export default function Play() {
  const [phase, setPhase] = useState<Phase>("home");
  const [media, setMedia] = useState<MediaItem[]>(SAMPLE_FAMILY);
  const [pack, setPack] = useState<GamePack | null>(null);
  const [plan, setPlan] = useState<GameSpec[]>([]);
  const [sessionCount, setSessionCount] = useState(0);
  const [sessionId, setSessionId] = useState("");
  const [gameIndex, setGameIndex] = useState(0);
  const [results, setResults] = useState<GameResult[]>([]);
  const [adaptive, setAdaptive] = useState<AdaptiveState>(initialAdaptive());
  const [startedAt, setStartedAt] = useState("");

  useEffect(() => {
    const s = loadState();
    const all = [...SAMPLE_FAMILY, ...s.media];
    setMedia(all);
    const latest = s.packs[s.packs.length - 1];
    setPack(latest ?? generatePack(all, "sample-pack", new Date().toISOString()));
  }, []);

  const byId = (id: string) => media.find((m) => m.id === id)!;

  function startSession() {
    if (!pack) return;
    // Snapshot the session plan once at start: which games appear, and whether
    // a story moment joins them, must not shift mid-session as state changes.
    const s = loadState();
    const count = s.sessions.length;
    const storyEnabled = s.settings.storyMomentsConsented && micAvailable();
    setPlan(buildSession(pack, media, count, { storyEnabled, monthIndex: new Date().getMonth() }));
    setSessionCount(count);
    setSessionId(`s-${Date.now()}`);
    setResults([]);
    setGameIndex(0);
    setAdaptive(initialAdaptive());
    setStartedAt(new Date().toISOString());
    setPhase("warmup");
    speak("Hello! Let's look at some wonderful memories together.");
    setTimeout(() => setPhase("game"), 4000);
  }

  function onGameDone(r: GameResult) {
    const next = [...results, r];
    setResults(next);
    setAdaptive(nextAdaptive(adaptive, r.correctFirstTry));
    const totalTimeouts = next.reduce((t, g) => t + g.timeouts, 0);
    if (totalTimeouts >= MAX_TIMEOUTS) return endSession(next, true);
    if (gameIndex + 1 < plan.length) {
      setGameIndex(gameIndex + 1);
    } else {
      endSession(next, false);
    }
  }

  function endSession(games: GameResult[], early: boolean) {
    const session: SessionResult = {
      sessionId,
      startedAt,
      endedAt: new Date().toISOString(),
      endedEarly: early,
      games,
    };
    recordSession(session, starsForSession(games), treeDeltaForSession(games));
    setPhase(early ? "winddown" : "cooldown");
    speak(
      early
        ? "That was lovely. Let's rest now. You did beautifully."
        : "What a wonderful visit with your memories. See you soon!"
    );
  }

  if (phase === "home") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-10">
        <h1 className="text-6xl font-bold text-stone-900">MemorySpark</h1>
        <BigButton label="Play Now" onPress={startSession} className="text-5xl px-16 min-h-[140px]" />
      </main>
    );
  }

  if (phase === "warmup") {
    return (
      <main className="min-h-screen bg-amber-50 flex items-center justify-center">
        <p className="text-5xl font-bold text-stone-900 text-center p-10 leading-snug">
          Let&apos;s look at some wonderful memories together 🌼
        </p>
      </main>
    );
  }

  if (phase === "cooldown" || phase === "winddown") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-8 p-10 text-center">
        <div className="text-8xl">{"⭐".repeat(Math.max(1, results.length))}</div>
        <p className="text-5xl font-bold text-stone-900">
          {phase === "winddown" ? "That was lovely. Time to rest. 🎵" : "What a great memory day!"}
        </p>
        <BigButton label="Done" onPress={() => setPhase("home")} />
      </main>
    );
  }

  const spec = plan[gameIndex];
  const items = spec.mediaIds.map(byId);
  // Timeouts accrued in earlier games this session, so a game can wind the
  // session down the moment the running total reaches the fatigue budget.
  const priorTimeouts = results.reduce((t, g) => t + g.timeouts, 0);
  const common = { gameIndex, priorTimeouts, resolveUrl: getBlobUrl, onDone: onGameDone };
  const bankCommon = { gameIndex, priorTimeouts, onDone: onGameDone };
  // Adaptive difficulty: cap the number of choices shown. The target is
  // always index 0 in pack order, so slicing never drops it.
  const quizChoices = items.slice(0, Math.max(2, adaptive.optionCount));
  const songChoices = items.slice(1).slice(0, Math.max(2, adaptive.optionCount));

  return (
    <main className="min-h-screen bg-amber-50 flex items-center justify-center">
      {spec.gameType === "photo-quiz" && (
        <PhotoQuiz key={gameIndex} {...common} target={items[0]} choices={quizChoices} />
      )}
      {spec.gameType === "name-drag" && (
        <NameDrag key={gameIndex} {...common} target={items[0]} choices={items} />
      )}
      {spec.gameType === "picture-puzzle" && (
        <PicturePuzzle key={gameIndex} {...common} target={items[0]} />
      )}
      {spec.gameType === "song-match" && (
        <SongMatch key={gameIndex} {...common} target={items[0]} choices={songChoices} />
      )}
      {spec.gameType === "this-or-that" && (
        <ThisOrThat key={gameIndex} {...bankCommon} contentId={spec.contentId!} />
      )}
      {spec.gameType === "finish-saying" && (
        <FinishSaying key={gameIndex} {...bankCommon} contentId={spec.contentId!} />
      )}
      {spec.gameType === "season-sense" && (
        <SeasonSense key={gameIndex} {...bankCommon} contentId={spec.contentId!} />
      )}
      {spec.gameType === "crossword-lite" && (
        <CrosswordLite key={gameIndex} {...bankCommon} contentId={spec.contentId!} />
      )}
      {spec.gameType === "word-search" && (
        <WordSearch key={gameIndex} {...bankCommon} contentId={spec.contentId!} />
      )}
      {spec.gameType === "memory-pairs" && (
        <MemoryPairs key={gameIndex} {...common} media={items} />
      )}
      {spec.gameType === "story-moment" && (
        <StoryMoment
          key={gameIndex}
          {...common}
          target={items[0]}
          promptText={storyPromptFor(items[0], sessionCount).text}
          sessionId={sessionId}
        />
      )}
    </main>
  );
}
