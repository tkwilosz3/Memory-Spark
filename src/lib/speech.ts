import { CLIPS, CLIP_EXT } from "./tts/clips";

let currentAudio: HTMLAudioElement | null = null;
let currentUrl: string | null = null; // object URL from the /api/tts fallback only
let currentController: AbortController | null = null;

// Caregiver-uploaded names have no pre-rendered clip. Rather than drop to the
// browser's synthetic voice, fall back to a name-free but still-Supertonic
// prompt so the hosted demo stays premium. Bare names (e.g. a name chip) have
// no name-free form and simply stay silent.
const NAME_FREE_FALLBACKS: Array<[RegExp, string]> = [
  [/^Who is this\? Tap .+'s photo\.$/, "Who is this?"],
  [/^Take your time\. Can you find .+\?$/, "Take your time."],
  [/^Yes, that's .+\.$/, "Yes, that's right."],
  [
    /^Let's put .+'s picture together\. Tap two pieces to swap them\.$/,
    "Let's put this picture together. Tap two pieces to swap them.",
  ],
  [/^You found .+!$/, "You found them!"],
  [/^What do you love about .+\?$/, "What do you love about this person?"],
  [/^What would you like to tell .+ right now\?$/, "What would you like to tell them right now?"],
  // Custom/blank eras have no pre-rendered clip. Fall back to an era-free
  // prompt rather than speaking a specific (wrong) decade to the patient.
  [
    /^Does this remind you of the .+\? What was that time like\?$/,
    "Does this bring back memories? What was that time like?",
  ],
];

/** The generic clip each fallback points at — asserted present in CLIPS by tests. */
export const NAME_FREE_FALLBACK_TARGETS = NAME_FREE_FALLBACKS.map(([, generic]) => generic);

/** Resolve text to a pre-rendered static clip URL, applying name-free fallbacks. */
function resolveClipUrl(text: string): string | null {
  const direct = CLIPS[text];
  if (direct) return `/tts/${direct}.${CLIP_EXT}`;
  for (const [pattern, generic] of NAME_FREE_FALLBACKS) {
    if (pattern.test(text)) {
      const hash = CLIPS[generic];
      if (hash) return `/tts/${hash}.${CLIP_EXT}`;
    }
  }
  return null;
}

function stopCurrent(): void {
  if (currentController) {
    currentController.abort();
    currentController = null;
  }
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  // Revoke the interrupted fallback clip's object URL — its "ended" listener
  // never fires when a rapid re-prompt cuts playback off, so without this each
  // blob would leak for the life of the page.
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
}

export function speak(text: string): void {
  try {
    if (typeof window === "undefined") return;

    stopCurrent();

    // Primary path: play the pre-rendered Supertonic clip. Works everywhere
    // (including static Vercel hosting) with no server and instant playback.
    const clipUrl = resolveClipUrl(text);
    if (clipUrl) {
      const audio = new Audio(clipUrl);
      currentAudio = audio;
      audio.play().catch(() => {
        // silent degradation — visuals carry the interaction
      });
      return;
    }

    // Fallback: live synthesis via the local Supertonic worker. Only reachable
    // in local dev; on Vercel this 503s and we degrade to silence for the rare
    // uncovered line rather than using a low-quality voice.
    const controller = new AbortController();
    currentController = controller;

    fetch(`/api/tts?text=${encodeURIComponent(text)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("tts request failed");
        return res.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        currentUrl = url;
        const audio = new Audio(url);
        currentAudio = audio;
        audio.addEventListener("ended", () => {
          URL.revokeObjectURL(url);
          if (currentAudio === audio) currentAudio = null;
          if (currentUrl === url) currentUrl = null;
        });
        audio.play().catch(() => {
          // silent degradation — visuals carry the interaction
        });
      })
      .catch(() => {
        // silent degradation — swallow abort/network/errors
      });
  } catch {
    // silent degradation — visuals carry the interaction
  }
}
