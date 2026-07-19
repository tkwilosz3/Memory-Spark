import { describe, expect, it } from "vitest";
import { introClipFor, praiseClip, speakerPhotoFor } from "./voice";
import { generatePack } from "./packgen";
import { MediaItem, VoiceClip } from "./types";

const photo = (id: string, personName: string): MediaItem => ({
  id,
  kind: "photo",
  blobRef: id,
  isSample: false,
  personName,
  relation: "",
  era: "",
  uploadedAt: "2026-07-19T10:00:00Z",
});

const video = (id: string): MediaItem => ({ ...photo(id, "Anna"), kind: "video" });

const clip = (id: string, purpose: VoiceClip["purpose"], over: Partial<VoiceClip> = {}): VoiceClip => ({
  id,
  contributorName: "Anna",
  purpose,
  blobRef: id,
  createdAt: "2026-07-19T10:00:00Z",
  ...over,
});

describe("voice clip selection", () => {
  it("praise clips rotate deterministically by session count", () => {
    const clips = [clip("c1", "praise"), clip("c2", "praise"), clip("c3", "intro")];
    expect(praiseClip(clips, 0)?.id).toBe("c1");
    expect(praiseClip(clips, 1)?.id).toBe("c2");
    expect(praiseClip(clips, 2)?.id).toBe("c1");
    expect(praiseClip([clip("c3", "intro")], 0)).toBeUndefined();
  });

  it("intro clips match their exact photo only", () => {
    const clips = [clip("c1", "intro", { mediaId: "p1" })];
    expect(introClipFor(clips, "p1")?.id).toBe("c1");
    expect(introClipFor(clips, "p2")).toBeUndefined();
  });

  it("speaker photos match by name, forgiving case and spacing", () => {
    const media = [photo("p1", "Mom"), photo("p2", " anna ")];
    expect(speakerPhotoFor(clip("c1", "voice-game"), media)?.id).toBe("p2");
    expect(speakerPhotoFor(clip("c2", "voice-game", { contributorName: "Ben" }), media)).toBeUndefined();
  });
});

describe("packgen with family media", () => {
  const people = [photo("p1", "Anna"), photo("p2", "Ben"), photo("p3", "Mom")];

  it("adds Whose Voice when a voice-game clip has a speaker photo", () => {
    const pack = generatePack(people, "pack", "2026-07-19T10:00:00Z", [clip("c1", "voice-game")]);
    const game = pack.games.find((g) => g.gameType === "whose-voice");
    expect(game).toBeDefined();
    expect(game!.contentId).toBe("c1");
    expect(game!.mediaIds[0]).toBe("p1"); // speaker's photo first = the answer
    expect(game!.mediaIds.length).toBeGreaterThanOrEqual(2);
  });

  it("no speaker photo or no distractor people → no voice game", () => {
    const noPhoto = generatePack(people, "pack", "2026-07-19T10:00:00Z", [
      clip("c1", "voice-game", { contributorName: "Stranger" }),
    ]);
    expect(noPhoto.games.find((g) => g.gameType === "whose-voice")).toBeUndefined();
    const onlySpeaker = generatePack([photo("p1", "Anna")], "pack", "2026-07-19T10:00:00Z", [
      clip("c1", "voice-game"),
    ]);
    expect(onlySpeaker.games.find((g) => g.gameType === "whose-voice")).toBeUndefined();
  });

  it("adds Watch Together for the newest video", () => {
    const pack = generatePack([...people, video("v1"), video("v2")], "pack", "2026-07-19T10:00:00Z");
    const game = pack.games.find((g) => g.gameType === "watch-together");
    expect(game?.mediaIds).toEqual(["v2"]);
  });

  it("packs without clips or videos are unchanged in shape", () => {
    const pack = generatePack(people, "pack", "2026-07-19T10:00:00Z");
    expect(pack.games.every((g) => g.gameType !== "whose-voice" && g.gameType !== "watch-together")).toBe(true);
  });
});
