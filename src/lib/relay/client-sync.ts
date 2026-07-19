"use client";
// Her device's quiet mailbox check. Runs in the background at app open;
// offline or unconnected it resolves to nothing — she never sees machinery.

import { addArrivals, addMedia, addVoiceClip, loadState } from "../store/local";
import { putBlob } from "../store/media";
import { ingestPlan } from "./ingest";
import { RelayItem } from "./types";

export interface SyncResult {
  arrivedMediaIds: string[];
}

const NOTHING: SyncResult = { arrivedMediaIds: [] };

export async function syncFromRelay(): Promise<SyncResult> {
  try {
    const res = await fetch("/api/family/sync");
    if (!res.ok) return NOTHING; // not connected to family sharing — fine
    const { items } = (await res.json()) as { items: RelayItem[] };
    // Delivery is at-least-once (ack can fail after storing); dedupe by id.
    const known = new Set([
      ...loadState().media.map((m) => m.id),
      ...loadState().voiceClips.map((c) => c.id),
    ]);
    const fresh = items.filter((i) => !known.has(i.id));
    if (fresh.length === 0) {
      if (items.length > 0) await ack(items.map((i) => i.id));
      return NOTHING;
    }

    const stored: RelayItem[] = [];
    for (const item of fresh) {
      const media = await fetch(`/api/family/media/${item.id}`);
      if (!media.ok) continue; // try again next open
      await putBlob(item.id, await media.blob());
      stored.push(item);
    }
    const plan = ingestPlan(stored);
    for (const m of plan.media) addMedia(m);
    for (const c of plan.clips) addVoiceClip(c);
    if (plan.arrivals.length > 0) addArrivals(plan.arrivals);
    await ack(stored.map((i) => i.id));
    return { arrivedMediaIds: plan.arrivals };
  } catch {
    return NOTHING; // offline is a normal day, not an error
  }
}

async function ack(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await fetch("/api/family/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids }),
    });
  } catch {
    /* re-acked on a later open; ingest dedupes */
  }
}
