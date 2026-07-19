import { describe, it, expect } from "vitest";
import {
  submitItem,
  approveItem,
  syncEligible,
  markSynced,
  pendingItems,
} from "./approval";
import { declineAndDelete, MemoryRelayStore } from "./store";

const base = (id: string, kind: "photo" | "video" | "voice" = "photo") =>
  submitItem({
    id,
    kind,
    contributorName: "Anna",
    mimeType: kind === "photo" ? "image/jpeg" : kind === "video" ? "video/mp4" : "audio/webm",
    createdAt: `2026-07-19T10:00:0${id.length}Z`,
  });

describe("relay approval state machine", () => {
  it("submissions start pending", () => {
    expect(base("a").status).toBe("pending");
  });

  it("approve moves pending → approved with caregiver decisions", () => {
    const approved = approveItem(base("a"), {
      approvedAt: "2026-07-19T11:00:00Z",
      packTheme: "  The Lake House  ",
    });
    expect(approved.status).toBe("approved");
    expect(approved.approvedAt).toBe("2026-07-19T11:00:00Z");
    expect(approved.packTheme).toBe("The Lake House");
  });

  it("empty pack theme is dropped, not stored as empty string", () => {
    const approved = approveItem(base("a"), { approvedAt: "2026-07-19T11:00:00Z", packTheme: "  " });
    expect(approved.packTheme).toBeUndefined();
  });

  it("approving a non-pending item is a caller bug", () => {
    const approved = approveItem(base("a"), { approvedAt: "2026-07-19T11:00:00Z" });
    expect(() => approveItem(approved, { approvedAt: "2026-07-19T12:00:00Z" })).toThrow();
  });

  it("voice items get a purpose (defaulting to praise); non-voice never do", () => {
    const voice = approveItem(base("v", "voice"), { approvedAt: "2026-07-19T11:00:00Z" });
    expect(voice.voicePurpose).toBe("praise");
    const game = approveItem(base("w", "voice"), {
      approvedAt: "2026-07-19T11:00:00Z",
      voicePurpose: "voice-game",
    });
    expect(game.voicePurpose).toBe("voice-game");
    const photo = approveItem(base("p"), {
      approvedAt: "2026-07-19T11:00:00Z",
      voicePurpose: "voice-game",
    });
    expect(photo.voicePurpose).toBeUndefined();
  });

  it("syncEligible returns only approved-not-synced, oldest approval first", () => {
    const pending = base("p1");
    const synced = markSynced(
      approveItem(base("s1"), { approvedAt: "2026-07-19T11:00:00Z" }),
      "2026-07-19T12:00:00Z"
    );
    const later = approveItem(base("b2"), { approvedAt: "2026-07-19T11:30:00Z" });
    const earlier = approveItem(base("a2"), { approvedAt: "2026-07-19T11:10:00Z" });
    const eligible = syncEligible([pending, synced, later, earlier]);
    expect(eligible.map((i) => i.id)).toEqual(["a2", "b2"]);
  });

  it("pendingItems sorts by submission time", () => {
    const a = { ...base("a"), createdAt: "2026-07-19T10:05:00Z" };
    const b = { ...base("b"), createdAt: "2026-07-19T10:01:00Z" };
    expect(pendingItems([a, b]).map((i) => i.id)).toEqual(["b", "a"]);
  });
});

describe("decline", () => {
  it("removes both metadata and bytes — no residue anywhere", async () => {
    const store = new MemoryRelayStore();
    const item = base("gone");
    await store.putItem(item);
    await store.putBlob("gone", { bytes: new Uint8Array([1, 2, 3]), mimeType: "image/jpeg" });
    await declineAndDelete(store, "gone");
    expect(await store.getItem("gone")).toBeNull();
    expect(await store.getBlob("gone")).toBeNull();
    expect(await store.listItems()).toEqual([]);
  });
});
