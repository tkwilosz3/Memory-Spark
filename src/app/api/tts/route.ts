import { createHash } from "node:crypto";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getSupertonicWorker } from "@/lib/tts/worker";

export const runtime = "nodejs";

const CACHE_DIR = path.join(process.cwd(), ".tts-cache");
const MAX_TEXT_LENGTH = 300;

// De-duplicate concurrent synthesis for the same text hash. Without this, two
// simultaneous requests both miss the cache and both drive the worker to write
// the same file, racing on the WAV.
const inflight = new Map<string, Promise<void>>();

export async function GET(request: NextRequest): Promise<NextResponse> {
  const text = request.nextUrl.searchParams.get("text")?.trim() ?? "";

  if (!text || text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      { error: "text must be non-empty and at most 300 characters" },
      { status: 400 },
    );
  }

  const voice = process.env.SUPERTONIC_VOICE ?? "M5";
  const hash = createHash("sha1").update(`${voice}|${text}`).digest("hex");
  const cachePath = path.join(CACHE_DIR, `${hash}.wav`);

  try {
    await mkdir(CACHE_DIR, { recursive: true });

    const cached = await stat(cachePath).catch(() => null);
    if (!cached) {
      let promise = inflight.get(hash);
      if (!promise) {
        const worker = getSupertonicWorker();
        promise = worker.synthesize(text, voice, cachePath).finally(() => {
          inflight.delete(hash);
        });
        inflight.set(hash, promise);
      }
      await promise;
    }

    const wav = await readFile(cachePath);
    return new NextResponse(new Uint8Array(wav), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "TTS worker failed", detail: err instanceof Error ? err.message : String(err) },
      { status: 503 },
    );
  }
}
