import { GamePack, GameSpec, MediaItem } from "./types";

/** First photo per distinct person, in id order. Recognition games need one
 *  face per person: real families upload many photos of the same person, and
 *  two "Debra" tiles would make "Tap Debra" unanswerable (and NameDrag would
 *  mint duplicate name chips). */
function onePerPerson(photos: MediaItem[]): MediaItem[] {
  const seen = new Set<string>();
  return photos.filter((p) => {
    const key = p.personName.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Deterministic pack: photos sorted by id drive game selection; no randomness. */
export function generatePack(media: MediaItem[], packId: string, createdAt: string): GamePack {
  const photos = media.filter((m) => m.kind === "photo").sort((a, b) => a.id.localeCompare(b.id));
  const audio = media.filter((m) => m.kind === "audio").sort((a, b) => a.id.localeCompare(b.id));
  const people = onePerPerson(photos);
  const games: GameSpec[] = [];

  if (people.length >= 2) {
    // photo-quiz: target = first photo; distractors are other PEOPLE's photos.
    games.push({ gameType: "photo-quiz", mediaIds: people.slice(0, 4).map((m) => m.id) });
  }
  if (people.length >= 3) {
    games.push({ gameType: "name-drag", mediaIds: people.slice(0, 3).map((m) => m.id) });
  }
  if (photos.length >= 1) {
    games.push({ gameType: "picture-puzzle", mediaIds: [photos[photos.length - 1].id] });
  }
  if (audio.length >= 1 && people.length >= 2) {
    // SongMatch's correct answer is the photo tagged with the audio's person —
    // matched by identity at render time; distractors are other people.
    const clip = audio[0];
    const match = people.find((p) => p.personName === clip.personName);
    if (match) {
      const distractors = people.filter((p) => p.id !== match.id).slice(0, 2);
      games.push({
        gameType: "song-match",
        mediaIds: [clip.id, match.id, ...distractors.map((m) => m.id)],
      });
    }
    // No photo of the audio's person → no valid recognition game; skip it.
  }
  if (photos.length >= 2) {
    // memory-pairs: 2-3 photos (4 or 6 cards), duplicated into pairs by the
    // component; the play page trims to 2 until adaptive difficulty is high.
    // Same-person photos are fine here — matching is by card, not by name.
    games.push({ gameType: "memory-pairs", mediaIds: photos.slice(0, 3).map((m) => m.id) });
  }

  return { id: packId, createdAt, games: games.slice(0, 5) };
}
