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
    const targetId = first.mediaIds[0];
    const targetMedia = media.find((m) => m.id === targetId);
    if (targetMedia) {
      const prompt = storyPromptFor(targetMedia, sessionCount);
      const storySpec: GameSpec = {
        gameType: "story-moment",
        mediaIds: [targetId],
        contentId: prompt.id,
      };
      games.splice(1, 0, storySpec);
    }
  }

  return games;
}
