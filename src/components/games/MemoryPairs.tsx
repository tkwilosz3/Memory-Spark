"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS, MAX_TIMEOUTS } from "@/lib/session";

export interface MemoryPairsProps {
  gameIndex: number;
  /** 2 people → 4 cards, 3 people → 6 cards. */
  media: MediaItem[];
  resolveUrl: (ref: string) => Promise<string>;
  onDone: (r: GameResult) => void;
}

// Deterministic layouts: cards ordered by duplicated-then-sorted media ids,
// then positions shuffled with a fixed permutation — same board every time.
const PERM_4 = [2, 0, 3, 1];
const PERM_6 = [4, 1, 5, 2, 0, 3];
const MAX_FLIPS = 8;

export default function MemoryPairs({ gameIndex, media: rawMedia, resolveUrl, onDone }: MemoryPairsProps) {
  // Clamp to the supported 2-or-3 pairs (4/6 cards). More than 3 would render a
  // 4-card board while the win check still expects every id matched — an
  // unwinnable game. The layout/win logic all keys off this clamped list.
  const media = rawMedia.slice(0, 3);
  const cards = layout(media);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [flipped, setFlipped] = useState<number[]>([]); // positions currently face-up, unmatched
  const [matched, setMatched] = useState<string[]>([]); // media ids locked face-up
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mismatchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wonRef = useRef(false);
  const flips = useRef(0);
  const mismatches = useRef(0);
  const locked = useRef(false); // during the 900ms mismatch flip-back

  useEffect(() => {
    if (media.length < 2) {
      // Programmer-error wiring miss: never show an error screen; move on kindly.
      onDone({ gameType: "memory-pairs", targetPerson: "", correctFirstTry: true, durationMs: 0, timeouts: 0 });
      return;
    }
    let live = true;
    Promise.all(media.map(async (m) => [m.id, await resolveUrl(m.blobRef)] as const)).then((pairs) => {
      if (live) setUrls(Object.fromEntries(pairs));
    });
    speak("Let's find the matching pairs. Tap a card to turn it over.");
    armTimer();
    return () => {
      live = false;
      clearTimeout(timer.current);
      clearTimeout(mismatchTimer.current);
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
        // Gently wind down: settle every card face-up matched and end with praise.
        settleAll();
        finish(false);
        return;
      }
      speak("Take your time. Tap a card to turn it over.");
      armTimer(false);
    }, FATIGUE_TIMEOUT_MS);
  }

  function settleAll() {
    setFlipped([]);
    setMatched(media.map((m) => m.id));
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
          gameType: "memory-pairs",
          targetPerson: "",
          correctFirstTry,
          durationMs: Date.now() - start.current,
          timeouts: timeouts.current,
        }),
      2500
    );
  }

  function tap(pos: number) {
    if (wonRef.current || locked.current) return;
    const card = cards[pos];
    if (matched.includes(card.id) || flipped.includes(pos)) return;
    armTimer();
    flips.current += 1;
    const nowFlipped = [...flipped, pos];

    if (nowFlipped.length < 2) {
      setFlipped(nowFlipped);
      budgetCheck();
      return;
    }

    const [a, b] = nowFlipped;
    if (cards[a].id === cards[b].id) {
      const nextMatched = [...matched, card.id];
      setMatched(nextMatched);
      setFlipped([]);
      if (nextMatched.length === media.length) {
        finish(mismatches.current === 0);
        return;
      }
      speak(`You found ${card.personName}!`);
      budgetCheck();
    } else {
      // No match: show both briefly, then flip back with a gentle redirect.
      setFlipped(nowFlipped);
      speak(redirectFor(mismatches.current));
      mismatches.current += 1;
      locked.current = true;
      mismatchTimer.current = setTimeout(() => {
        locked.current = false;
        setFlipped([]);
        budgetCheck();
      }, 900);
    }
  }

  /** Always-win: after 8 total flips without completion, settle the board. */
  function budgetCheck() {
    if (wonRef.current || flips.current < MAX_FLIPS) return;
    locked.current = true;
    settleAll();
    finish(false);
  }

  if (media.length < 2) return null;

  const faceUp = (pos: number) => won || matched.includes(cards[pos].id) || flipped.includes(pos);

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900 text-center">Find the matching pairs</h2>
      <div className={`grid gap-6 ${cards.length === 6 ? "grid-cols-3" : "grid-cols-2"}`}>
        {cards.map((card, pos) => (
          <button
            key={pos}
            onClick={() => tap(pos)}
            aria-label={faceUp(pos) ? card.personName : `Card ${pos + 1}, face down`}
            className="w-40 h-40 [perspective:800px]"
          >
            <div
              className={`relative w-full h-full transition-transform duration-500 [transform-style:preserve-3d] ${
                faceUp(pos) ? "[transform:rotateY(180deg)]" : ""
              }`}
            >
              <div className="absolute inset-0 rounded-3xl bg-amber-300 shadow-lg border-8 border-amber-200 flex items-center justify-center text-6xl [backface-visibility:hidden]">
                <span aria-hidden="true">✨</span>
              </div>
              <div
                className={`absolute inset-0 rounded-3xl overflow-hidden shadow-lg border-8 bg-white [backface-visibility:hidden] [transform:rotateY(180deg)] transition-colors duration-300 ${
                  matched.includes(card.id) || won ? "border-emerald-600" : "border-transparent"
                }`}
              >
                {urls[card.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[card.id]} alt={card.personName} className="w-full h-full object-contain bg-amber-50" />
                ) : (
                  <div className="w-full h-full bg-amber-100" aria-hidden="true" />
                )}
              </div>
            </div>
          </button>
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}

function layout(media: MediaItem[]): MediaItem[] {
  const ordered = media
    .flatMap((m) => [m, m])
    .sort((a, b) => a.id.localeCompare(b.id));
  const perm = ordered.length === 6 ? PERM_6 : PERM_4;
  return perm.map((i) => ordered[i]);
}
