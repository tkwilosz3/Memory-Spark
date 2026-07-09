let currentAudio: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let currentController: AbortController | null = null;

export function speak(text: string): void {
  try {
    if (typeof window === "undefined") return;

    // Cancel any in-flight fetch and stop/reset current playback. Revoke the
    // interrupted clip's object URL — the "ended" listener never fires when a
    // rapid re-prompt cuts playback off, so without this each blob leaks for
    // the life of the page.
    if (currentController) {
      currentController.abort();
      currentController = null;
    }
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if (currentUrl) {
      URL.revokeObjectURL(currentUrl);
      currentUrl = null;
    }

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
