"use client";
import { useEffect, useRef, useState } from "react";
import { GamePack, GameResult, GameSpec, MediaItem, SessionResult, VoiceClip } from "@/lib/types";
import { addPack, consumeArrival, loadState, recordSession } from "@/lib/store/local";
import { syncFromRelay } from "@/lib/relay/client-sync";
import { introClipFor, praiseClip } from "@/lib/voice";
import { getBlobUrl } from "@/lib/store/media";
import { generatePack } from "@/lib/packgen";
import { SAMPLE_FAMILY } from "@/lib/sample-family";
import { initialAdaptive, nextAdaptive, AdaptiveState } from "@/lib/adaptive";
import {
  starsForSession,
  treeDeltaForSession,
  shouldWindDown,
  wasIdle,
  greetingFor,
  CHECKIN_PROMPT,
} from "@/lib/session";
import { seededShuffle, shuffleSeed } from "@/lib/choices";
import { buildSession } from "@/lib/rotator";
import { storyPromptFor } from "@/lib/prompts";
import { micAvailable } from "@/lib/recorder";
import { speak } from "@/lib/speech";
import BigButton from "@/components/BigButton";
import ArrivalMoment from "@/components/ArrivalMoment";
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
import WhoseVoice from "@/components/games/WhoseVoice";
import WatchTogether from "@/components/games/WatchTogether";

type Phase = "home" | "arrival" | "warmup" | "game" | "checkin" | "cooldown" | "winddown";

interface Arrival {
  media: MediaItem;
  url: string;
  introUrl?: string;
}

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
  const [voiceClips, setVoiceClips] = useState<VoiceClip[]>([]);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  // Once a session has been recorded, late game-timer callbacks must be inert
  // (e.g. a game's 2.5s finish timer firing after the "All done" exit).
  const endedRef = useRef(false);
  const praiseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const praiseAudio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let live = true;
    const refresh = () => {
      if (!live) return;
      const s = loadState();
      const all = [...SAMPLE_FAMILY, ...s.media];
      setMedia(all);
      setVoiceClips(s.voiceClips);
      const latest = s.packs[s.packs.length - 1];
      setPack(latest ?? generatePack(all, "sample-pack", new Date().toISOString(), s.voiceClips));
    };
    refresh();
    // Quiet mailbox check: new approved family media syncs down in the
    // background. Offline or unconnected, this resolves to nothing.
    syncFromRelay().then((r) => {
      if (!live || r.arrivedMediaIds.length === 0) return;
      // New family media must reach her GAMES, not just the arrival screen —
      // rebuild the active pack from everything now on the device.
      const s = loadState();
      const all = [...SAMPLE_FAMILY, ...s.media];
      addPack(generatePack(all, `pack-${Date.now()}`, new Date().toISOString(), s.voiceClips));
      refresh();
    });
    return () => {
      live = false;
      clearTimeout(praiseTimer.current);
      praiseAudio.current?.pause();
    };
  }, []);

  // Media referenced by a pack can vanish (deleted after pack creation).
  // Games render only from items that still resolve; a media game whose
  // items are all gone is skipped quietly (effect below), never crashed on.
  const spec = phase === "game" ? plan[gameIndex] : undefined;
  const items = (spec?.mediaIds ?? [])
    .map((id) => media.find((m) => m.id === id))
    .filter((m): m is MediaItem => m !== undefined);
  const gameUnplayable = !!spec && spec.mediaIds.length > 0 && items.length === 0;
  useEffect(() => {
    if (phase !== "game" || !gameUnplayable || endedRef.current) return;
    if (gameIndex + 1 < plan.length) setGameIndex(gameIndex + 1);
    else endSession(results, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, gameIndex, gameUnplayable]);

  function startSession() {
    if (!pack) return;
    // Snapshot the session plan once at start: which games appear, and whether
    // a story moment joins them, must not shift mid-session as state changes.
    const s = loadState();
    const count = s.sessions.length;
    const storyEnabled = s.settings.storyMomentsConsented && micAvailable();
    setPlan(buildSession(pack, media, count, { storyEnabled }));
    setSessionCount(count);
    setSessionId(`s-${Date.now()}`);
    setResults([]);
    setGameIndex(0);
    setAdaptive(initialAdaptive());
    setStartedAt(new Date().toISOString());
    endedRef.current = false;

    // Arrival moment: something new from the family gets its own warm
    // hello before the visit begins — anticipation, like mail from someone
    // who loves her. One arrival per session at most.
    const all = [...SAMPLE_FAMILY, ...s.media];
    const arrived = s.arrivals
      .map((id) => all.find((m) => m.id === id))
      .find((m): m is MediaItem => !!m);
    if (arrived) {
      const intro = introClipFor(s.voiceClips, arrived.id);
      Promise.all([
        getBlobUrl(arrived.blobRef),
        intro ? getBlobUrl(intro.blobRef) : Promise.resolve(undefined),
      ]).then(([url, introUrl]) => {
        if (endedRef.current) return;
        setArrival({ media: arrived, url, introUrl });
        setPhase("arrival");
        speak(
          arrived.contributorName
            ? `${arrived.contributorName} sent you something new!`
            : "Someone sent you something new!"
        );
        if (introUrl) setTimeout(() => new Audio(introUrl).play().catch(() => {}), 3000);
      });
      return;
    }
    beginWarmup(s.sessions);
  }

  function beginWarmup(sessions: SessionResult[]) {
    setPhase("warmup");
    const last = sessions[sessions.length - 1];
    const daysSince = last
      ? Math.floor((Date.now() - new Date(last.startedAt).getTime()) / 86400e3)
      : null;
    speak(greetingFor(daysSince));
    setTimeout(() => {
      // Inert if she tapped "All done" during the warm-up.
      if (!endedRef.current) setPhase("game");
    }, 4000);
  }

  function continueFromArrival() {
    if (arrival) consumeArrival(arrival.media.id);
    setArrival(null);
    beginWarmup(loadState().sessions);
  }

  function onGameDone(r: GameResult) {
    if (endedRef.current) return;
    const next = [...results, r];
    setResults(next);
    setAdaptive(nextAdaptive(adaptive, r.correctFirstTry));
    if (shouldWindDown(next)) return endSession(next, true);
    if (gameIndex + 1 >= plan.length) return endSession(next, false);
    if (wasIdle(r)) {
      // One quiet game: check in rather than assume — she stays in control.
      setPhase("checkin");
      speak(CHECKIN_PROMPT);
      return;
    }
    setGameIndex(gameIndex + 1);
  }

  function endSession(games: GameResult[], early: boolean) {
    if (endedRef.current) return;
    endedRef.current = true;
    if (games.length === 0) {
      // Nothing was played (e.g. "All done" during warm-up): return home
      // quietly — no empty session on the dashboard, no ceremony for nothing.
      setPhase("home");
      return;
    }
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
    // Personal praise: a real family voice closes the visit when one exists.
    const clip = praiseClip(voiceClips, sessionCount);
    if (clip) {
      clearTimeout(praiseTimer.current);
      praiseTimer.current = setTimeout(() => {
        getBlobUrl(clip.blobRef).then((u) => {
          if (!u) return;
          praiseAudio.current?.pause();
          praiseAudio.current = new Audio(u);
          praiseAudio.current.play().catch(() => {});
        });
      }, 4000);
    }
  }

  if (phase === "home") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-10">
        <h1 className="text-6xl font-bold text-stone-900">MemorySpark</h1>
        <BigButton label="Play Now" onPress={startSession} className="text-5xl px-16 min-h-[140px]" />
      </main>
    );
  }

  if (phase === "arrival" && arrival) {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-8 p-8">
        <ArrivalMoment
          kind={arrival.media.kind}
          url={arrival.url}
          contributorName={arrival.media.contributorName}
          personName={arrival.media.personName}
        />
        <BigButton label="Let's look!" onPress={continueFromArrival} />
        <button
          onClick={() => endSession(results, false)}
          className="fixed bottom-5 right-5 rounded-2xl bg-white/95 border-2 border-stone-300 text-stone-700 text-2xl font-semibold px-6 py-4 min-h-[64px] shadow-md transition-colors hover:bg-stone-100 active:scale-[0.98]"
        >
          All done
        </button>
      </main>
    );
  }

  if (phase === "warmup") {
    return (
      <main className="min-h-screen bg-amber-50 flex items-center justify-center">
        <p className="text-5xl font-bold text-stone-900 text-center p-10 leading-snug">
          Let&apos;s look at some wonderful memories together 🌼
        </p>
        {/* A way out, always — even before the first game. */}
        <button
          onClick={() => endSession(results, false)}
          className="fixed bottom-5 right-5 rounded-2xl bg-white/95 border-2 border-stone-300 text-stone-700 text-2xl font-semibold px-6 py-4 min-h-[64px] shadow-md transition-colors hover:bg-stone-100 active:scale-[0.98]"
        >
          All done
        </button>
      </main>
    );
  }

  if (phase === "checkin") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-10 p-10 text-center">
        <p className="text-5xl font-bold text-stone-900 leading-snug">Shall we look at another one?</p>
        <div className="flex flex-col sm:flex-row gap-6">
          <BigButton
            label="Yes, another"
            onPress={() => {
              setGameIndex(gameIndex + 1);
              setPhase("game");
            }}
          />
          <BigButton
            label="All done"
            onPress={() => endSession(results, false)}
            className="bg-stone-500 hover:bg-stone-600"
          />
        </div>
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

  if (!spec || gameUnplayable) {
    // Skip effect above is advancing; show the calm backdrop for the beat.
    return <main className="min-h-screen bg-amber-50" />;
  }
  const common = { gameIndex, resolveUrl: getBlobUrl, onDone: onGameDone };
  const bankCommon = { gameIndex, onDone: onGameDone };
  // Adaptive difficulty caps the number of choices (target is index 0 in pack
  // order, so slicing never drops it) — then a deterministic seeded shuffle
  // varies the correct answer's position. Correctness is by id, never index.
  const seed = shuffleSeed(sessionCount, gameIndex);
  const quizChoices = seededShuffle(items.slice(0, Math.max(2, adaptive.optionCount)), seed);
  const songChoices = seededShuffle(
    items.slice(1).slice(0, Math.max(2, adaptive.optionCount)),
    seed
  );
  const dragChoices = seededShuffle(items, seed);

  return (
    <main className="min-h-screen bg-amber-50 flex items-center justify-center">
      {spec.gameType === "whose-voice" && spec.contentId && (
        <WhoseVoice
          key={gameIndex}
          {...common}
          target={items[0]}
          choices={quizChoices}
          clipRef={voiceClips.find((c) => c.id === spec.contentId)?.blobRef ?? spec.contentId}
        />
      )}
      {spec.gameType === "watch-together" && (
        <WatchTogether key={gameIndex} {...common} target={items[0]} />
      )}
      {spec.gameType === "photo-quiz" && (
        <PhotoQuiz key={gameIndex} {...common} target={items[0]} choices={quizChoices} />
      )}
      {spec.gameType === "name-drag" && (
        <NameDrag key={gameIndex} {...common} target={items[0]} choices={dragChoices} />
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
        // 4 cards until adaptive difficulty is high, then the 6-card layout.
        <MemoryPairs
          key={gameIndex}
          {...common}
          media={items.slice(0, adaptive.optionCount >= 4 ? 3 : 2)}
        />
      )}
      {spec.gameType === "story-moment" && (
        <StoryMoment
          key={gameIndex}
          {...common}
          target={items[0]}
          promptText={storyPromptFor(items[0], sessionCount).text}
          sessionId={sessionId}
          introRef={introClipFor(voiceClips, items[0].id)?.blobRef}
        />
      )}
      {/* A way out, always: ending early is a complete, celebrated visit. */}
      <button
        onClick={() => endSession(results, false)}
        className="fixed bottom-5 right-5 rounded-2xl bg-white/95 border-2 border-stone-300 text-stone-700 text-2xl font-semibold px-6 py-4 min-h-[64px] shadow-md transition-colors hover:bg-stone-100 active:scale-[0.98]"
      >
        All done
      </button>
    </main>
  );
}
