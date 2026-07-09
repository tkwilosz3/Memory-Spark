import { GamePack, GameSpec, MediaItem } from "./types";
import { SAYINGS, TOT_PAIRS, CROSSWORDS, SEARCH_WORDS } from "./banks";
import { storyPromptFor } from "./prompts";

export interface RotatorOptions {
  storyEnabled: boolean;
  monthIndex: number;
}

function bankGamesFor(sessionCount: number): GameSpec[] {
  return [
    { gameType: "this-or-that", mediaIds: [], contentId: TOT_PAIRS[sessionCount % TOT_PAIRS.length].id },
    { gameType: "finish-saying", mediaIds: [], contentId: SAYINGS[sessionCount % SAYINGS.length].id },
    { gameType: "season-sense", mediaIds: [], contentId: "season" },
    { gameType: "crossword-lite", mediaIds: [], contentId: CROSSWORDS[sessionCount % CROSSWORDS.length].id },
    { gameType: "word-search", mediaIds: [], contentId: SEARCH_WORDS[sessionCount % SEARCH_WORDS.length] },
  ];
}

export function buildSession(
  pack: GamePack,
  media: MediaItem[],
  sessionCount: number,
  opts: RotatorOptions
): GameSpec[] {
  const mediaGames = pack.games;
  const bankGames = bankGamesFor(sessionCount);

  const first = mediaGames[sessionCount % mediaGames.length];
  const second = bankGames[sessionCount % bankGames.length];

  const thirdCandidate = mediaGames[(sessionCount + 1) % mediaGames.length];
  const third =
    thirdCandidate.gameType !== first.gameType
      ? thirdCandidate
      : bankGames[(sessionCount + 2) % bankGames.length];

  const games: GameSpec[] = [first, second, third];

  if (opts.storyEnabled) {
    // Target the person's PHOTO, not the first media id. For song-match the
    // spec is [audioClip, matchingPhoto, ...], so mediaIds[0] is audio — a
    // story built on it would render the audio blob as a photo and save the
    // moment against the clip. Pick the first photo in the game's media.
    const firstMedia = first.mediaIds.map((id) => media.find((m) => m.id === id));
    const targetMedia = firstMedia.find((m) => m?.kind === "photo") ?? firstMedia[0];
    if (targetMedia) {
      const prompt = storyPromptFor(targetMedia, sessionCount);
      const storySpec: GameSpec = {
        gameType: "story-moment",
        mediaIds: [targetMedia.id],
        contentId: prompt.id,
      };
      games.splice(1, 0, storySpec);
    }
  }

  return games;
}
