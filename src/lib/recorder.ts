// Voice capture: thin MediaRecorder wrapper for story capture.
// Browser-only; SSR-safe via micAvailable() feature check.

export function micAvailable(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"
  );
}

export interface RecordingHandle {
  stop(): Promise<Blob>;
  cancel(): void;
}

export async function startRecording(): Promise<RecordingHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const chunks: BlobPart[] = [];

  const releaseTracks = () => {
    stream.getTracks().forEach((t) => t.stop());
  };

  let stopPromise: Promise<Blob> | null = null;
  let resolveStop: ((blob: Blob) => void) | null = null;
  let rejectStop: ((err: unknown) => void) | null = null;

  const makeBlob = () => new Blob(chunks, { type: recorder.mimeType });

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });

  recorder.addEventListener("stop", () => {
    releaseTracks();
    if (resolveStop) {
      resolveStop(makeBlob());
      resolveStop = null;
      rejectStop = null;
    }
  });

  recorder.addEventListener("error", (event) => {
    releaseTracks();
    const err =
      (event as unknown as { error?: unknown }).error ??
      new Error("MediaRecorder error");
    if (rejectStop) {
      rejectStop(err);
      resolveStop = null;
      rejectStop = null;
    }
  });

  recorder.start();

  return {
    stop(): Promise<Blob> {
      if (stopPromise) return stopPromise;

      if (recorder.state === "inactive") {
        stopPromise = Promise.resolve(makeBlob());
        return stopPromise;
      }

      stopPromise = new Promise<Blob>((resolve, reject) => {
        resolveStop = resolve;
        rejectStop = reject;
        recorder.stop();
      });
      return stopPromise;
    },
    cancel(): void {
      chunks.length = 0;
      if (recorder.state !== "inactive") recorder.stop();
      releaseTracks();
      if (resolveStop) {
        resolveStop(new Blob([], { type: recorder.mimeType }));
        resolveStop = null;
        rejectStop = null;
      } else if (!stopPromise) {
        // No pending stop() was ever called; nothing further to resolve.
      }
    },
  };
}
