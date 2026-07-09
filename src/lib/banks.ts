// Content banks for MemorySpark V2 mini-games.
// Standalone module: no dependencies on other app code.
// Tone: warm, familiar, era-appropriate (1950s-70s adulthood), nothing negative or morbid.

export interface Saying {
  id: string;
  prompt: string;
  answer: string;
  distractors: string[];
}

export interface TotPair {
  id: string;
  question: string;
  a: { label: string; emoji: string };
  b: { label: string; emoji: string };
}

export interface MiniCrossword {
  id: string;
  clue: string; // spoken + shown for the missing word
  answer: string; // the missing word (fills the empty slot)
  choices: string[]; // 3 options incl. answer
  gridWords: string[]; // 2-3 pre-filled intersecting words for display
}

export interface SeasonCard {
  season: "spring" | "summer" | "autumn" | "winter";
  label: string;
  emoji: string;
}

export const SAYINGS: Saying[] = [
  { id: "say-1", prompt: "A stitch in time saves ___", answer: "nine", distractors: ["seven", "time"] },
  { id: "say-2", prompt: "Home is where the ___ is", answer: "heart", distractors: ["dog", "kitchen"] },
  { id: "say-3", prompt: "An apple a day keeps the ___ away", answer: "doctor", distractors: ["neighbor", "rain"] },
  { id: "say-4", prompt: "Birds of a feather flock ___", answer: "together", distractors: ["home", "south"] },
  { id: "say-5", prompt: "You can't judge a book by its ___", answer: "cover", distractors: ["title", "pages"] },
  { id: "say-6", prompt: "The early bird catches the ___", answer: "worm", distractors: ["bus", "sun"] },
  { id: "say-7", prompt: "Actions speak louder than ___", answer: "words", distractors: ["music", "thoughts"] },
  { id: "say-8", prompt: "Practice makes ___", answer: "perfect", distractors: ["tired", "friends"] },
  { id: "say-9", prompt: "Better late than ___", answer: "never", distractors: ["early", "sorry"] },
  { id: "say-10", prompt: "Every cloud has a silver ___", answer: "lining", distractors: ["dollar", "spoon"] },
  { id: "say-11", prompt: "When in Rome, do as the ___ do", answer: "Romans", distractors: ["locals", "tourists"] },
  { id: "say-12", prompt: "A penny saved is a penny ___", answer: "earned", distractors: ["spent", "lost"] },
  { id: "say-13", prompt: "Where there's a will, there's a ___", answer: "way", distractors: ["road", "wish"] },
  { id: "say-14", prompt: "Absence makes the heart grow ___", answer: "fonder", distractors: ["colder", "quieter"] },
  { id: "say-15", prompt: "Don't count your chickens before they ___", answer: "hatch", distractors: ["fly", "grow"] },
  { id: "say-16", prompt: "Too many cooks spoil the ___", answer: "broth", distractors: ["stew", "kitchen"] },
  { id: "say-17", prompt: "The grass is always greener on the other ___", answer: "side", distractors: ["hill", "fence"] },
  { id: "say-18", prompt: "Look before you ___", answer: "leap", distractors: ["run", "jump"] },
  { id: "say-19", prompt: "Two heads are better than ___", answer: "one", distractors: ["three", "none"] },
  { id: "say-20", prompt: "A picture is worth a thousand ___", answer: "words", distractors: ["dollars", "memories"] },
  { id: "say-21", prompt: "All that glitters is not ___", answer: "gold", distractors: ["silver", "real"] },
  { id: "say-22", prompt: "Honesty is the best ___", answer: "policy", distractors: ["choice", "virtue"] },
  { id: "say-23", prompt: "Rome wasn't built in a ___", answer: "day", distractors: ["year", "week"] },
  { id: "say-24", prompt: "The pen is mightier than the ___", answer: "sword", distractors: ["fist", "voice"] },
  { id: "say-25", prompt: "Slow and steady wins the ___", answer: "race", distractors: ["game", "day"] },
  { id: "say-26", prompt: "Curiosity killed the ___", answer: "cat", distractors: ["dog", "mouse"] },
  { id: "say-27", prompt: "Don't cry over spilled ___", answer: "milk", distractors: ["water", "juice"] },
  { id: "say-28", prompt: "A watched pot never ___", answer: "boils", distractors: ["cools", "whistles"] },
  { id: "say-29", prompt: "Many hands make light ___", answer: "work", distractors: ["loads", "chores"] },
  { id: "say-30", prompt: "Out of sight, out of ___", answer: "mind", distractors: ["reach", "town"] },
  { id: "say-31", prompt: "It takes two to ___", answer: "tango", distractors: ["waltz", "argue"] },
  { id: "say-32", prompt: "Old habits die ___", answer: "hard", distractors: ["slow", "young"] },
  { id: "say-33", prompt: "Beauty is in the eye of the ___", answer: "beholder", distractors: ["painter", "viewer"] },
];

export const TOT_PAIRS: TotPair[] = [
  { id: "tot-1", question: "Which sounds nicer today?", a: { label: "A day at the beach", emoji: "🏖️" }, b: { label: "A walk in the garden", emoji: "🌷" } },
  { id: "tot-2", question: "Which would you rather have for breakfast?", a: { label: "Pancakes", emoji: "🥞" }, b: { label: "Scrambled eggs", emoji: "🍳" } },
  { id: "tot-3", question: "Which do you prefer?", a: { label: "A cup of tea", emoji: "🍵" }, b: { label: "A cup of coffee", emoji: "☕" } },
  { id: "tot-4", question: "Which sounds better for lunch?", a: { label: "Soup", emoji: "🍲" }, b: { label: "A sandwich", emoji: "🥪" } },
  { id: "tot-5", question: "Where would you rather relax?", a: { label: "The mountains", emoji: "⛰️" }, b: { label: "By the lake", emoji: "🏞️" } },
  { id: "tot-6", question: "Which activity sounds fun today?", a: { label: "Dancing", emoji: "💃" }, b: { label: "Reading a good book", emoji: "📖" } },
  { id: "tot-7", question: "Which would you enjoy more?", a: { label: "Baking something sweet", emoji: "🍪" }, b: { label: "Working in the garden", emoji: "🌻" } },
  { id: "tot-8", question: "Which would you rather do this evening?", a: { label: "Listen to music", emoji: "🎵" }, b: { label: "Watch a movie", emoji: "🎬" } },
  { id: "tot-9", question: "Which do you like watching more?", a: { label: "A sunrise", emoji: "🌅" }, b: { label: "A sunset", emoji: "🌇" } },
  { id: "tot-10", question: "Which season do you love more?", a: { label: "Spring", emoji: "🌸" }, b: { label: "Autumn", emoji: "🍂" } },
  { id: "tot-11", question: "Which pet would you rather have?", a: { label: "A cat", emoji: "🐱" }, b: { label: "A dog", emoji: "🐶" } },
  { id: "tot-12", question: "Which meal setting sounds nicer?", a: { label: "A picnic outside", emoji: "🧺" }, b: { label: "Dinner at the table", emoji: "🍽️" } },
  { id: "tot-13", question: "Which dessert would you pick?", a: { label: "Apple pie", emoji: "🥧" }, b: { label: "Vanilla ice cream", emoji: "🍦" } },
  { id: "tot-14", question: "Which would you rather listen to?", a: { label: "The radio", emoji: "📻" }, b: { label: "A record player", emoji: "🎶" } },
  { id: "tot-15", question: "Which sounds cozier?", a: { label: "A warm fireplace", emoji: "🔥" }, b: { label: "A soft blanket", emoji: "🧶" } },
];

export const CROSSWORDS: MiniCrossword[] = [
  { id: "cw-1", clue: "You drink tea from it", answer: "CUP", choices: ["CUP", "HAT", "MAP"], gridWords: ["SPOON", "PLATE"] },
  { id: "cw-2", clue: "You sleep in it at night", answer: "BED", choices: ["BED", "RUG", "OVEN"], gridWords: ["PILLOW", "SHEET"] },
  { id: "cw-3", clue: "You play music on this instrument with black and white keys", answer: "PIANO", choices: ["PIANO", "DRUM", "BANJO"], gridWords: ["MUSIC", "NOTES"] },
  { id: "cw-4", clue: "You water these flowers in the yard", answer: "GARDEN", choices: ["GARDEN", "KITCHEN", "PORCH"], gridWords: ["ROSE", "SOIL"] },
  { id: "cw-5", clue: "You bake this in the oven with flour", answer: "BREAD", choices: ["BREAD", "SALAD", "SODA"], gridWords: ["OVEN", "FLOUR"] },
  { id: "cw-6", clue: "You cook eggs in this pan", answer: "SKILLET", choices: ["SKILLET", "KETTLE", "TOASTER"], gridWords: ["STOVE", "EGGS"] },
  { id: "cw-7", clue: "You wear this on your feet", answer: "SHOES", choices: ["SHOES", "GLOVES", "SCARF"], gridWords: ["SOCKS", "LACES"] },
  { id: "cw-8", clue: "Grandchildren call you this", answer: "GRANDMA", choices: ["GRANDMA", "SISTER", "AUNTIE"], gridWords: ["FAMILY", "HUGS"] },
  { id: "cw-9", clue: "You mail this with a stamp", answer: "LETTER", choices: ["LETTER", "PACKAGE", "TICKET"], gridWords: ["STAMP", "MAILBOX"] },
  { id: "cw-10", clue: "This bird sings sweetly in the morning", answer: "ROBIN", choices: ["ROBIN", "EAGLE", "GOOSE"], gridWords: ["NEST", "SONG"] },
  { id: "cw-11", clue: "You keep flowers in this on the table", answer: "VASE", choices: ["VASE", "BOWL", "TRAY"], gridWords: ["TABLE", "PETAL"] },
  { id: "cw-12", clue: "This warms the porch on a cold evening", answer: "BLANKET", choices: ["BLANKET", "LANTERN", "PILLOW"], gridWords: ["PORCH", "COZY"] },
  { id: "cw-13", clue: "You listen to news and music on this", answer: "RADIO", choices: ["RADIO", "PHONE", "CLOCK"], gridWords: ["DIAL", "TUNE"] },
  { id: "cw-14", clue: "You bring this basket on a picnic", answer: "BASKET", choices: ["BASKET", "COOLER", "CRATE"], gridWords: ["PICNIC", "BLANKET"] },
  { id: "cw-15", clue: "You knit this to keep warm", answer: "SWEATER", choices: ["SWEATER", "APRON", "MITTEN"], gridWords: ["YARN", "NEEDLE"] },
  { id: "cw-16", clue: "You bake this fruit into a pie", answer: "APPLE", choices: ["APPLE", "PEACH", "LEMON"], gridWords: ["PIE", "ORCHARD"] },
  { id: "cw-17", clue: "You dance to this at a wedding", answer: "WALTZ", choices: ["WALTZ", "POLKA", "TANGO"], gridWords: ["MUSIC", "DANCE"] },
  { id: "cw-18", clue: "You sit on this in the living room", answer: "SOFA", choices: ["SOFA", "STOOL", "DESK"], gridWords: ["LIVING", "CUSHION"] },
];

export const SEARCH_WORDS: string[] = [
  "ROSE",
  "GARDEN",
  "PIANO",
  "BREAD",
  "HOME",
  "SUNDAY",
  "DANCE",
  "APPLE",
  "RADIO",
  "LETTER",
  "SPRING",
  "FAMILY",
  "PORCH",
  "QUILT",
  "SUNSET",
  "KITTEN",
  "MAPLE",
  "CHURCH",
  "COFFEE",
  "PICNIC",
  "SUMMER",
  "WINTER",
  "AUTUMN",
];

export const SEASONS: SeasonCard[] = [
  { season: "spring", label: "Fresh flowers", emoji: "🌷" },
  { season: "summer", label: "Warm sunshine", emoji: "☀️" },
  { season: "autumn", label: "Golden leaves", emoji: "🍂" },
  { season: "winter", label: "Cozy fireside", emoji: "❄️" },
];

export function seasonForMonth(month: number): SeasonCard {
  if (month === 11 || month === 0 || month === 1) return SEASONS[3];
  if (month >= 2 && month <= 4) return SEASONS[0];
  if (month >= 5 && month <= 7) return SEASONS[1];
  return SEASONS[2];
}
