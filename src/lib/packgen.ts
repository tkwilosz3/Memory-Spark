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
    games.push({ gameType: "song-match", mediaIds: [audio[0].id, ...photos.slice(0, 3).map((m) => m.id)] });
  }

  return { id: packId, createdAt, games: games.slice(0, 4) };
}
