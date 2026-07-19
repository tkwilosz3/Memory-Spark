import { describe, expect, it } from "vitest";
import { ingestPlan } from "./ingest";
import { RelayItem } from "./types";

const approved = (over: Partial<RelayItem>): RelayItem => ({
  id: "r-1",
  kind: "photo",
  contributorName: "Anna",
  mimeType: "image/jpeg",
  createdAt: "2026-07-19T10:00:00Z",
  status: "approved",
  approvedAt: "2026-07-19T11:00:00Z",
  ...over,
});

describe("ingestPlan", () => {
  it("photos and videos become relay-sourced media, and each gets an arrival", () => {
    const plan = ingestPlan([
      approved({ id: "p1", personName: "Mom", packTheme: "The Lake House" }),
      approved({ id: "v1", kind: "video", mimeType: "video/mp4" }),
    ]);
    expect(plan.media).toHaveLength(2);
    expect(plan.media[0]).toMatchObject({
      id: "p1",
      kind: "photo",
      blobRef: "p1",
      isSample: false,
      personName: "Mom",
      source: "relay",
      contributorName: "Anna",
      packTheme: "The Lake House",
      uploadedAt: "2026-07-19T11:00:00Z",
    });
    // An unnamed video still credits its sender as the person.
    expect(plan.media[1]).toMatchObject({ kind: "video", personName: "Anna" });
    expect(plan.arrivals).toEqual(["p1", "v1"]);
  });

  it("voice notes become clips, not media, and never trigger arrivals", () => {
    const plan = ingestPlan([
      approved({ id: "n1", kind: "voice", mimeType: "audio/webm", voicePurpose: "intro", attachedTo: "p1" }),
      approved({ id: "n2", kind: "voice", mimeType: "audio/webm" }),
    ]);
    expect(plan.media).toEqual([]);
    expect(plan.arrivals).toEqual([]);
    expect(plan.clips[0]).toMatchObject({ id: "n1", purpose: "intro", mediaId: "p1", blobRef: "n1" });
    expect(plan.clips[1].purpose).toBe("praise"); // default purpose
  });
});
