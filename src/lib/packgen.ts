import { GamePack, GameSpec, MediaItem } from "./types";

/** Deterministic pack: photos sorted by id drive game selection; no randomness. */
export function generatePack(media: MediaItem[], packId: string, createdAt: string): GamePack {
  const photos = media.filter((m) => m.kind === "photo").sort((a, b) => a.id.localeCompare(b.id));
  const audio = media.filter((m) => m.kind === "audio").sort((a, b) => a.id.localeCompare(b.id));
  const games: GameSpec[] = [];

  if (photos.length >= 2) {
    // photo-quiz: target = first photo, distractor names come from the rest at render time
    games.push({ gameType: "photo-quiz", mediaIds: photos.slice(0, 4).map((m) => m.id) });
  }
  if (photos.length >= 3) {
    games.push({ gameType: "name-drag", mediaIds: photos.slice(0, 3).map((m) => m.id) });
  }
  if (photos.length >= 1) {
    games.push({ gameType: "picture-puzzle", mediaIds: [photos[photos.length - 1].id] });
  }
  if (audio.length >= 1 && photos.length >= 2) {
    // SongMatch's correct answer is the FIRST photo in mediaIds, so it must be
    // the photo tagged with the audio's person — otherwise the game marks the
    // wrong face correct while recording the audio person's name.
    const clip = audio[0];
    const match = photos.find((p) => p.personName === clip.personName);
    if (match) {
      const distractors = photos.filter((p) => p.id !== match.id).slice(0, 2);
      games.push({
        gameType: "song-match",
        mediaIds: [clip.id, match.id, ...distractors.map((m) => m.id)],
      });
    }
    // No photo of the audio's person → no valid recognition game; skip it.
  }
  if (photos.length >= 2) {
    // memory-pairs: two photos, duplicated into pairs by the component.
    games.push({ gameType: "memory-pairs", mediaIds: photos.slice(0, 2).map((m) => m.id) });
  }

  return { id: packId, createdAt, games: games.slice(0, 5) };
}
