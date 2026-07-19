"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";

export interface WatchTogetherProps {
  gameIndex: number;
  target: MediaItem; // an approved family video
  resolveUrl: (ref: string) => Promise<string>;
  onDone: (r: GameResult) => void;
}

/**
 * Watch Together: a lean-back moment. The video plays full-frame, letterboxed
 * (faces never cropped), with zero taps required — it simply ends and the
 * session moves on warmly. Always-win: watching IS the activity.
 */
export default function WatchTogether({ gameIndex, target, resolveUrl, onDone }: WatchTogetherProps) {
  const [url, setUrl] = useState("");
  const [done, setDone] = useState(false);
  const start = useRef(Date.now());
  const doneRef = useRef(false);

  const from = target.contributorName;

  useEffect(() => {
    let live = true;
    resolveUrl(target.blobRef).then((u) => live && setUrl(u));
    speak(from ? `${from} sent you this. Let's watch together!` : "Let's watch together!");
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    setDone(true);
    speak("Wasn't that lovely?");
    setTimeout(
      () =>
        onDone({
          gameType: "watch-together",
          targetPerson: target.personName,
          correctFirstTry: true,
          durationMs: Date.now() - start.current,
          timeouts: 0,
        }),
      2500
    );
  }

  return (
    <div className="flex flex-col items-center gap-6 p-6 w-full max-w-4xl">
      <h2 className="text-4xl font-bold text-stone-900 text-center">
        {from ? `From ${from} 💚` : "Watch together"}
      </h2>
      <div className="rounded-3xl overflow-hidden shadow-xl bg-stone-900 w-full">
        {url ? (
          <video
            src={url}
            autoPlay
            playsInline
            onEnded={finish}
            className="w-full max-h-[60vh] object-contain"
          />
        ) : (
          <div className="w-full h-[40vh] bg-stone-800" aria-hidden="true" />
        )}
      </div>
      {!done && (
        <button
          onClick={finish}
          className="rounded-2xl bg-stone-300 text-stone-800 text-2xl font-semibold px-10 py-4 min-h-[64px] shadow transition-all hover:bg-stone-400 active:scale-[0.98]"
        >
          Done watching
        </button>
      )}
      {done && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
