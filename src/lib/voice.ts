import { MediaItem, VoiceClip } from "./types";

// Family voice, three ways (V3 decision 5): approved clips become personal
// praise, photo intros, and the Whose Voice game. Selection is deterministic
// — same state, same clip — matching the no-Math.random house rule.

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** A personal praise clip for this session, rotating through what exists. */
export function praiseClip(clips: VoiceClip[], sessionCount: number): VoiceClip | undefined {
  const praise = clips.filter((c) => c.purpose === "praise");
  return praise.length > 0 ? praise[sessionCount % praise.length] : undefined;
}

/** The intro a family member recorded about this exact photo, if any. */
export function introClipFor(clips: VoiceClip[], mediaId: string): VoiceClip | undefined {
  return clips.find((c) => c.purpose === "intro" && c.mediaId === mediaId);
}

/** The speaker's photo — the correct answer in Whose Voice. */
export function speakerPhotoFor(clip: VoiceClip, media: MediaItem[]): MediaItem | undefined {
  return media.find(
    (m) => m.kind === "photo" && norm(m.personName) === norm(clip.contributorName)
  );
}
