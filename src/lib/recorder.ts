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

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });

  const releaseTracks = () => {
    stream.getTracks().forEach((t) => t.stop());
  };

  recorder.start();

  return {
    stop(): Promise<Blob> {
      return new Promise((resolve) => {
        recorder.addEventListener(
          "stop",
          () => {
            const blob = new Blob(chunks, { type: recorder.mimeType });
            releaseTracks();
            resolve(blob);
          },
          { once: true }
        );
        recorder.stop();
      });
    },
    cancel(): void {
      chunks.length = 0;
      if (recorder.state !== "inactive") recorder.stop();
      releaseTracks();
    },
  };
}
