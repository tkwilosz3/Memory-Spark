import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

type WorkerResultMessage = {
  type: "result";
  id: string;
  ok: boolean;
  error?: string;
};

type WorkerReadyMessage = {
  type: "ready";
};

type WorkerMessage = WorkerResultMessage | WorkerReadyMessage | { type: string; [k: string]: unknown };

type PendingRequest = {
  resolve: (msg: WorkerResultMessage) => void;
  reject: (err: Error) => void;
};

class SupertonicWorker {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private ready: Promise<void> | null = null;
  private pending = new Map<string, PendingRequest>();
  private nextId = 0;

  private ensureSpawned(): Promise<void> {
    if (this.ready) return this.ready;

    this.ready = new Promise<void>((resolveReady, rejectReady) => {
      const pythonBin = process.env.SUPERTONIC_PYTHON;
      const workerScript = process.env.SUPERTONIC_WORKER;
      const modelDir = process.env.SUPERTONIC_MODEL_DIR;
      const voice = process.env.SUPERTONIC_VOICE;

      if (!pythonBin || !workerScript || !modelDir || !voice) {
        rejectReady(new Error("Supertonic TTS environment variables are not fully configured"));
        return;
      }

      const proc = spawn(pythonBin, [workerScript], {
        env: {
          ...process.env,
          TRES_READER_SUPERTONIC_MODEL_DIR: modelDir,
          TRES_READER_SUPERTONIC_VOICE: voice,
        },
        stdio: ["pipe", "pipe", "pipe"],
      });

      this.proc = proc;

      // Writing to a dead worker's stdin emits EPIPE; without a listener that
      // throws and crashes the whole Next.js process. Swallow it here.
      proc.stdin.on("error", (err) => {
        console.error("Supertonic worker stdin error:", err);
      });
      // Drain stderr. stdio is fully piped, so if a chatty ML runtime fills the
      // ~64KB stderr pipe buffer with nothing reading it, the child blocks and
      // every subsequent synthesis request times out.
      proc.stderr.on("data", (data) => {
        console.error(`Supertonic worker stderr: ${String(data).trimEnd()}`);
      });

      let settled = false;

      const rl = createInterface({ input: proc.stdout });
      rl.on("line", (line: string) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        let msg: WorkerMessage;
        try {
          msg = JSON.parse(trimmed) as WorkerMessage;
        } catch {
          return;
        }

        if (msg.type === "ready") {
          if (!settled) {
            settled = true;
            resolveReady();
          }
          return;
        }

        if (msg.type === "result") {
          const result = msg as WorkerResultMessage;
          const pending = this.pending.get(result.id);
          if (pending) {
            this.pending.delete(result.id);
            pending.resolve(result);
          }
        }
      });

      proc.on("error", (err) => {
        if (!settled) {
          settled = true;
          rejectReady(err);
        }
        this.rejectAllPending(err);
        this.teardown();
      });

      proc.on("exit", () => {
        const err = new Error("Supertonic worker process exited");
        if (!settled) {
          settled = true;
          rejectReady(err);
        }
        this.rejectAllPending(err);
        this.teardown();
      });
    });

    return this.ready;
  }

  private rejectAllPending(err: Error): void {
    for (const [, pending] of this.pending) {
      pending.reject(err);
    }
    this.pending.clear();
  }

  private teardown(): void {
    this.proc = null;
    this.ready = null;
  }

  async synthesize(text: string, voice: string, outputPath: string, speed = 1.5): Promise<void> {
    await this.ensureSpawned();
    const proc = this.proc;
    if (!proc || proc.exitCode !== null || proc.killed) {
      throw new Error("Supertonic worker is not running");
    }

    const id = String(this.nextId++);

    const resultPromise = new Promise<WorkerResultMessage>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });

    try {
      const request = JSON.stringify({ id, text, output: outputPath, voice, speed }) + "\n";
      proc.stdin.write(request);
    } catch (err) {
      this.pending.delete(id);
      throw err instanceof Error ? err : new Error(String(err));
    }

    const timeoutMs = 30_000;
    let timeoutHandle: ReturnType<typeof setTimeout>;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Supertonic worker timed out after ${timeoutMs}ms waiting for synthesis result`));
      }, timeoutMs);
    });

    let result: WorkerResultMessage;
    try {
      result = await Promise.race([resultPromise, timeoutPromise]);
    } finally {
      clearTimeout(timeoutHandle!);
    }

    if (!result.ok) {
      throw new Error(result.error ?? "Supertonic worker reported failure");
    }
  }
}

let singleton: SupertonicWorker | null = null;

export function getSupertonicWorker(): SupertonicWorker {
  if (!singleton) {
    singleton = new SupertonicWorker();
  }
  return singleton;
}
