# MemorySpark V2 — Memory Loop + Session Variety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the two-way memory loop (story moments with voice capture → Memory Moments feed) and double the game roster (6 new types) with a deterministic session rotator, per `docs/superpowers/specs/2026-07-09-memoryspark-v2-memory-loop-design.md`.

**Architecture:** Everything rides V1's proven pipeline: content banks + pack → session rotator → game components sharing the V1 game shell (timer/praise/redirect/star/fatigue-cap) → results recorded via the monotonic store. Voice: MediaRecorder → IndexedDB blobs; playback in /care. Bank-based games render emoji/text cards in-component (no new static assets). All new patient lines pre-rendered via `scripts/generate-tts.mjs`.

**Tech Stack:** Existing only — Next.js 15, React 18, TS, Tailwind, `idb`, Vitest. No new dependencies.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-09-memoryspark-v2-memory-loop-design.md` — binding for all tasks.
- Always-win absolute: skip, silence, and misses all end in praise + star; no scores/losses/errors in patient UI, ever. Stars/tree monotonic.
- Patient UX: no typing, 1–2 taps, ≥96px tappables, patient text ≥ text-3xl, bg-amber-50 / text-stone-900 / bg-emerald-700 palette.
- Fatigue: session budget stays 2×20s timeouts across games (V1 `priorTimeouts` pattern) — every new game implements it.
- Mix ratio: 60–70% recognition, 30–40% narrative/opinion (story-moment, this-or-that count as narrative/opinion).
- Determinism: no Math.random/Date.now in lib logic; rotation is a pure function of (inputs, sessionCount). Components may use Date.now for durations (established V1 pattern).
- Story moments only when `settings.storyMomentsConsented === true` AND mic available; otherwise silently absent.
- Storage key stays `memoryspark.v1`; loadState defaults missing new fields (in-place migration).
- Voice: Supertonic pre-rendered clips only (name-free fallbacks for custom names); never browser speechSynthesis.
- Commits end with: `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Types, storage migration, moments/preferences/consent

**Files:**
- Modify: `src/lib/types.ts`
- Modify: `src/lib/store/local.ts`
- Test: `src/lib/store/local.test.ts` (extend)

**Interfaces:**
- Produces (types): `GameType` union gains `"this-or-that" | "memory-pairs" | "finish-saying" | "season-sense" | "crossword-lite" | "word-search" | "story-moment"`. `GameSpec` gains optional `contentId?: string` (bank/prompt id for non-media games; mediaIds stays, may be empty for bank games).
  ```ts
  export interface Moment {
    id: string;
    sessionId: string;
    mediaId: string;
    promptText: string;
    audioRef: string; // IndexedDB key in the existing blob store
    durationMs: number;
    createdAt: string; // ISO
  }
  export interface PreferenceTap { pairId: string; choice: "a" | "b"; at: string }
  export interface Settings { storyMomentsConsented: boolean }
  ```
- Produces (store): `AppState` gains `moments: Moment[]`, `preferences: PreferenceTap[]`, `settings: Settings`. New functions, each returning the new `AppState`: `addMoment(m: Moment)`, `deleteMoment(id: string)` (caller deletes the blob), `addPreference(p: PreferenceTap)`, `setStoryConsent(v: boolean)`.
- Migration: `loadState()` fills missing fields: `moments: []`, `preferences: []`, `settings: { storyMomentsConsented: false }`.

- [ ] **Step 1: Write failing tests** — append to `src/lib/store/local.test.ts`:

```ts
describe("v2 fields and migration", () => {
  beforeEach(() => _resetForTests());

  it("defaults v2 fields on fresh state", () => {
    const s = loadState();
    expect(s.moments).toEqual([]);
    expect(s.preferences).toEqual([]);
    expect(s.settings).toEqual({ storyMomentsConsented: false });
  });

  it("migrates pre-v2 stored state in place", () => {
    // simulate a stored V1 blob without the new fields
    saveState({ media: [], packs: [], sessions: [], progress: { starsTotal: 2, treeMilestones: 1, sparkDates: [] } } as unknown as AppState);
    const s = loadState();
    expect(s.moments).toEqual([]);
    expect(s.settings.storyMomentsConsented).toBe(false);
    expect(s.progress.starsTotal).toBe(2); // untouched
  });

  it("adds, keeps, and deletes moments", () => {
    const m: Moment = { id: "mo1", sessionId: "s1", mediaId: "sample-1", promptText: "What do you love about Rose?", audioRef: "mo1", durationMs: 4000, createdAt: "2026-07-09T00:00:00Z" };
    addMoment(m);
    expect(loadState().moments).toHaveLength(1);
    deleteMoment("mo1");
    expect(loadState().moments).toHaveLength(0);
  });

  it("records preference taps and story consent", () => {
    addPreference({ pairId: "tot-1", choice: "a", at: "2026-07-09T00:00:00Z" });
    setStoryConsent(true);
    const s = loadState();
    expect(s.preferences).toHaveLength(1);
    expect(s.settings.storyMomentsConsented).toBe(true);
  });
});
```

Add imports: `saveState, addMoment, deleteMoment, addPreference, setStoryConsent, AppState` from `./local`; `Moment` from `../types`.

- [ ] **Step 2: Run to verify failure** — `npx vitest run src/lib/store/local.test.ts` → FAIL (missing exports).

- [ ] **Step 3: Implement.** In `types.ts` extend `GameType`, add `contentId?: string` to `GameSpec`, add `Moment`, `PreferenceTap`, `Settings` as above. In `local.ts`:

```ts
// AppState gains:
//   moments: Moment[]; preferences: PreferenceTap[]; settings: Settings;
const empty = (): AppState => ({
  media: [], packs: [], sessions: [],
  progress: { ...EMPTY_PROGRESS },
  moments: [], preferences: [],
  settings: { storyMomentsConsented: false },
});

function withDefaults(s: AppState): AppState {
  return {
    ...s,
    moments: s.moments ?? [],
    preferences: s.preferences ?? [],
    settings: s.settings ?? { storyMomentsConsented: false },
  };
}
// loadState(): wrap every successful return in withDefaults(...)

export function addMoment(m: Moment): AppState {
  const s = loadState();
  const next = { ...s, moments: [...s.moments, m] };
  saveState(next);
  return next;
}
export function deleteMoment(id: string): AppState {
  const s = loadState();
  const next = { ...s, moments: s.moments.filter((m) => m.id !== id) };
  saveState(next);
  return next;
}
export function addPreference(p: PreferenceTap): AppState {
  const s = loadState();
  const next = { ...s, preferences: [...s.preferences, p] };
  saveState(next);
  return next;
}
export function setStoryConsent(v: boolean): AppState {
  const s = loadState();
  const next = { ...s, settings: { ...s.settings, storyMomentsConsented: v } };
  saveState(next);
  return next;
}
```

- [ ] **Step 4: Verify** — `npx vitest run src/lib/store/local.test.ts` → PASS; `npx tsc --noEmit` clean.
- [ ] **Step 5: Commit** — `feat: v2 data model — moments, preferences, consent, migration`

---

### Task 2: Content banks (proverbs, crosswords, word search, this-or-that, seasons)

**Files:**
- Create: `src/lib/banks.ts`
- Test: `src/lib/banks.test.ts`

**Interfaces (produces — exact shapes consumed by rotator and games):**

```ts
export interface Saying { id: string; prompt: string; answer: string; distractors: string[] }
export interface TotPair { id: string; question: string; a: { label: string; emoji: string }; b: { label: string; emoji: string } }
export interface MiniCrossword {
  id: string;
  clue: string;            // spoken + shown for the missing word
  answer: string;          // the missing word (fills the empty slot)
  choices: string[];       // 3 options incl. answer
  gridWords: string[];     // 2-3 pre-filled intersecting words for display
}
export interface SeasonCard { season: "spring" | "summer" | "autumn" | "winter"; label: string; emoji: string }
export const SAYINGS: Saying[];        // ≥ 30
export const TOT_PAIRS: TotPair[];     // ≥ 12
export const CROSSWORDS: MiniCrossword[]; // ≥ 15
export const SEARCH_WORDS: string[];   // ≥ 20 era-familiar nouns, all 3-6 letters, uppercase
export const SEASONS: SeasonCard[];    // exactly 4
export function seasonForMonth(month: number): SeasonCard; // 0-11
```

- [ ] **Step 1: Failing test** — `src/lib/banks.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { SAYINGS, TOT_PAIRS, CROSSWORDS, SEARCH_WORDS, SEASONS, seasonForMonth } from "./banks";

describe("content banks", () => {
  it("meets minimum sizes", () => {
    expect(SAYINGS.length).toBeGreaterThanOrEqual(30);
    expect(TOT_PAIRS.length).toBeGreaterThanOrEqual(12);
    expect(CROSSWORDS.length).toBeGreaterThanOrEqual(15);
    expect(SEARCH_WORDS.length).toBeGreaterThanOrEqual(20);
    expect(SEASONS).toHaveLength(4);
  });
  it("sayings are well-formed: answer not in distractors, 2 distractors", () => {
    for (const s of SAYINGS) {
      expect(s.distractors).toHaveLength(2);
      expect(s.distractors).not.toContain(s.answer);
      expect(s.prompt).toContain("___");
    }
  });
  it("crosswords: choices contain the answer plus 2 others; ids unique", () => {
    const ids = new Set(CROSSWORDS.map((c) => c.id));
    expect(ids.size).toBe(CROSSWORDS.length);
    for (const c of CROSSWORDS) {
      expect(c.choices).toContain(c.answer);
      expect(c.choices).toHaveLength(3);
      expect(c.gridWords.length).toBeGreaterThanOrEqual(2);
    }
  });
  it("search words are 3-6 letters uppercase", () => {
    for (const w of SEARCH_WORDS) expect(w).toMatch(/^[A-Z]{3,6}$/);
  });
  it("seasonForMonth maps correctly", () => {
    expect(seasonForMonth(6).season).toBe("summer");
    expect(seasonForMonth(11).season).toBe("winter");
    expect(seasonForMonth(3).season).toBe("spring");
    expect(seasonForMonth(9).season).toBe("autumn");
  });
});
```

- [ ] **Step 2: Run to verify failure** — module not found.
- [ ] **Step 3: Implement `src/lib/banks.ts`.** Write the full literal banks. Content requirements (implementer writes all entries; these are the content rules, with starter examples to extend in the same register):
  - **SAYINGS (30+):** era-familiar proverbs/idioms with a `___` blank, warm and common. Examples to include and extend from: "A stitch in time saves ___" → "nine" (distractors "seven", "time"); "Home is where the ___ is" → "heart"; "An apple a day keeps the ___ away" → "doctor"; "Birds of a feather flock ___" → "together"; "You can't judge a book by its ___" → "cover". Distractors plausible but clearly distinct; nothing negative or morbid.
  - **TOT_PAIRS (12+):** everyday opinion pairs with emoji: `{ id: "tot-1", question: "Which sounds nicer today?", a: { label: "A day at the beach", emoji: "🏖️" }, b: { label: "A walk in the garden", emoji: "🌷" } }` — cover food (pancakes/eggs, tea/coffee, soup/sandwich), places (beach/garden, mountains/lake), activities (dancing/reading, baking/gardening, music/movies), comfort (sunrise/sunset, spring/autumn, cats/dogs, picnic/dinner-table).
  - **CROSSWORDS (15+):** kitchen/garden/music/family-themed. Example: `{ id: "cw-1", clue: "You drink tea from it", answer: "CUP", choices: ["CUP","HAT","MAP"], gridWords: ["SPOON","PLATE"] }`. Answers 3-6 letters uppercase.
  - **SEARCH_WORDS (20+):** ROSE, GARDEN, PIANO, BREAD, HOME, SUNDAY, DANCE, APPLE, RADIO, LETTER, SPRING, FAMILY-register nouns, all `/^[A-Z]{3,6}$/` (e.g. GARDEN is 6).
  - **SEASONS:** spring 🌷 "Fresh flowers", summer ☀️ "Warm sunshine", autumn 🍂 "Golden leaves", winter ❄️ "Cozy fireside". `seasonForMonth`: Dec-Feb winter, Mar-May spring, Jun-Aug summer, Sep-Nov autumn.
- [ ] **Step 4: Verify** — bank tests pass; full suite green.
- [ ] **Step 5: Commit** — `feat: bundled content banks for v2 games`

---

### Task 3: Story prompt templates + session rotator

**Files:**
- Create: `src/lib/prompts.ts`
- Create: `src/lib/rotator.ts`
- Test: `src/lib/prompts.test.ts`, `src/lib/rotator.test.ts`

**Interfaces:**
- Consumes: banks (Task 2), types (Task 1), `MediaItem`, `GamePack`, `GameSpec`.
- Produces:
  ```ts
  // prompts.ts
  export interface StoryPrompt { id: string; text: string } // text has {name}/{era} resolved
  export function storyPromptFor(media: MediaItem, sessionCount: number): StoryPrompt;
  // deterministic: template index = sessionCount % TEMPLATES.length
  export const STORY_TEMPLATES: string[]; // exactly these 4:
  // "What do you love about {name}?"
  // "This looks like a happy day. What do you think was happening?"
  // "What would you like to tell {name} right now?"
  // "Does this remind you of the {era}? What was that time like?"

  // rotator.ts
  export interface RotatorOptions { storyEnabled: boolean; monthIndex: number } // monthIndex 0-11, passed in (no Date.now in lib)
  export function buildSession(pack: GamePack, media: MediaItem[], sessionCount: number, opts: RotatorOptions): GameSpec[];
  ```
- **Rotator rules (all unit-tested):**
  1. Plan length: 4 activities when `storyEnabled` (3 games + 1 story-moment) else 3-4 games.
  2. Pools: `mediaGames` = pack.games (photo-quiz, name-drag, picture-puzzle, song-match as available); `bankGames` = one GameSpec each for this-or-that (`contentId: TOT_PAIRS[sessionCount % len].id`), finish-saying (`SAYINGS[sessionCount % len].id`), season-sense (`contentId: "season"`), crossword-lite (`CROSSWORDS[sessionCount % len].id`), word-search (`contentId: SEARCH_WORDS[sessionCount % len]`).
  3. Selection is index rotation, not PRNG: first game = `mediaGames[sessionCount % mediaGames.length]` (always a recognition game first); second = `bankGames[sessionCount % bankGames.length]`; third = `mediaGames[(sessionCount + 1) % mediaGames.length]` if different from first, else `bankGames[(sessionCount + 2) % bankGames.length]`.
  4. Story moment (when enabled): inserted immediately AFTER the first media game, `{ gameType: "story-moment", mediaIds: [<target of first game>], contentId: storyPromptFor(targetMedia, sessionCount).id }`.
  5. Non-repetition: `buildSession(pack, media, n, o)` and `buildSession(pack, media, n+1, o)` must differ in their gameType lineup (guaranteed by rules above given ≥3 media games and 5 bank games; test asserts it for n=0..5).
  6. Mix ratio: narrative/opinion slots (story-moment, this-or-that) ≤ 2 of 4 and ≥ 1 when storyEnabled.
  7. `storyEnabled: false` → no story-moment specs at all.

- [ ] **Step 1: Failing tests** — `rotator.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildSession } from "./rotator";
import { generatePack } from "./packgen";
import { SAMPLE_FAMILY } from "./sample-family";

const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-09T00:00:00Z");
const opts = { storyEnabled: true, monthIndex: 6 };

describe("session rotator", () => {
  it("consecutive sessions have different lineups (n=0..5)", () => {
    for (let n = 0; n < 5; n++) {
      const a = buildSession(pack, SAMPLE_FAMILY, n, opts).map((g) => g.gameType).join(",");
      const b = buildSession(pack, SAMPLE_FAMILY, n + 1, opts).map((g) => g.gameType).join(",");
      expect(a).not.toBe(b);
    }
  });
  it("starts with a recognition media game; story follows it targeting the same person", () => {
    const plan = buildSession(pack, SAMPLE_FAMILY, 0, opts);
    expect(["photo-quiz", "name-drag", "picture-puzzle", "song-match"]).toContain(plan[0].gameType);
    expect(plan[1].gameType).toBe("story-moment");
    expect(plan[1].mediaIds[0]).toBe(plan[0].mediaIds[0]);
  });
  it("respects mix ratio: 1-2 narrative slots of 4 when story enabled", () => {
    for (let n = 0; n < 8; n++) {
      const plan = buildSession(pack, SAMPLE_FAMILY, n, opts);
      const narrative = plan.filter((g) => g.gameType === "story-moment" || g.gameType === "this-or-that").length;
      expect(narrative).toBeGreaterThanOrEqual(1);
      expect(narrative).toBeLessThanOrEqual(2);
      expect(plan.length).toBe(4);
    }
  });
  it("no story-moment when disabled", () => {
    for (let n = 0; n < 8; n++) {
      const plan = buildSession(pack, SAMPLE_FAMILY, n, { storyEnabled: false, monthIndex: 6 });
      expect(plan.some((g) => g.gameType === "story-moment")).toBe(false);
    }
  });
  it("is deterministic", () => {
    expect(buildSession(pack, SAMPLE_FAMILY, 3, opts)).toEqual(buildSession(pack, SAMPLE_FAMILY, 3, opts));
  });
});
```

`prompts.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { storyPromptFor, STORY_TEMPLATES } from "./prompts";
import { SAMPLE_FAMILY } from "./sample-family";

describe("story prompts", () => {
  it("has exactly the 4 spec templates", () => {
    expect(STORY_TEMPLATES).toHaveLength(4);
  });
  it("resolves {name} and {era} and rotates by sessionCount", () => {
    const rose = SAMPLE_FAMILY[0];
    const p0 = storyPromptFor(rose, 0);
    const p1 = storyPromptFor(rose, 1);
    expect(p0.text).not.toBe(p1.text);
    expect(p0.text).not.toContain("{name}");
    expect(storyPromptFor(rose, 3).text).toContain(rose.era);
  });
  it("is deterministic", () => {
    expect(storyPromptFor(SAMPLE_FAMILY[1], 2)).toEqual(storyPromptFor(SAMPLE_FAMILY[1], 2));
  });
});
```

- [ ] **Step 2: Verify failure**, **Step 3: Implement** `prompts.ts` and `rotator.ts` per the interface + rules above (rotator composes GameSpecs; bank specs carry `mediaIds: []` except word-search/finish-saying which are pure `contentId` games; story spec built via rule 4). `storyPromptFor` returns `{ id: "sp-" + (sessionCount % 4), text: template.replaceAll("{name}", media.personName).replaceAll("{era}", media.era) }`.
- [ ] **Step 4: All tests pass; tsc clean.**
- [ ] **Step 5: Commit** — `feat: story prompt templates and deterministic session rotator`

---

### Task 4: Voice capture lib (MediaRecorder wrapper)

**Files:**
- Create: `src/lib/recorder.ts`
- Test: none (thin browser wrapper; verified in Task 9 E2E)

**Interfaces (produces):**

```ts
export function micAvailable(): boolean; // typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined"
export interface RecordingHandle { stop(): Promise<Blob>; cancel(): void }
export async function startRecording(): Promise<RecordingHandle>; // getUserMedia({audio:true}) → MediaRecorder (default mime), collects chunks; stop() resolves the Blob and releases the stream tracks; cancel() discards and releases. Throws if permission denied — CALLERS treat any throw as "skip story silently".
```

- [ ] **Step 1: Implement exactly that** (~50 lines; release tracks in both stop and cancel via `stream.getTracks().forEach(t => t.stop())`).
- [ ] **Step 2: Verify** — `npx tsc --noEmit` clean; suite still green.
- [ ] **Step 3: Commit** — `feat: MediaRecorder wrapper for story capture`

---

### Task 5: Games wave 1 — This or That, Season Sense, Finish the Saying

**Files:**
- Create: `src/components/games/ThisOrThat.tsx`, `src/components/games/SeasonSense.tsx`, `src/components/games/FinishSaying.tsx`

**Interfaces:**
- Consumes: `GameProps` from `PhotoQuiz` (gameIndex, priorTimeouts, resolveUrl, onDone — target/choices unused by bank games; see wiring note in Task 7), banks (Task 2), `addPreference` (Task 1), speak/praiseFor/redirectFor/FATIGUE_TIMEOUT_MS/MAX_TIMEOUTS (V1 session lib).
- Produces: each component takes `{ gameIndex: number; priorTimeouts: number; contentId: string; onDone: (r: GameResult) => void }` (bank games do NOT take target/choices/resolveUrl). Every game calls onDone eventually; implements the V1 shell contract verbatim: 20s timer per game re-armed on interaction, soft re-prompt below the session cap, `finish(false)` at `priorTimeouts + timeouts.current >= MAX_TIMEOUTS`, `wonRef` idempotent finish, praise + ⭐ + 2.5s auto-advance, palette/size rules.

**Behavioral contracts (follow PhotoQuiz.tsx as the reference shell — same refs, timer, finish shape):**
- **ThisOrThat:** looks up `TOT_PAIRS.find(p => p.id === contentId)`. Renders question (text-4xl) and two huge cards (emoji text-8xl + label text-3xl, min-h-[220px]). ANY tap: `addPreference({ pairId, choice, at: new Date().toISOString() })`, speak "Lovely choice!", finish(true) — correctFirstTry always true, targetPerson: "". No redirect path exists.
- **SeasonSense:** uses `seasonForMonth(new Date().getMonth())` for the "right" season; prompt spoken: "It's {monthName}. Which of these feels like {season} to you?" Renders 4 season cards. Any tap praised (opinion framing): tapping the current season → "Yes! Beautiful {season} weather."; any other → "That's a lovely season too!" then gentle pulse on current season; second tap anywhere finishes. correctFirstTry = (first tap was current season).
- **FinishSaying:** looks up `SAYINGS.find(s => s.id === contentId)`. Speaks + shows prompt with the blank; 3 word chips (answer + 2 distractors, ordered deterministically: sorted alphabetically). V1 quiz miss-flow verbatim: wrong tap → redirectFor, after 2 misses highlight answer chip (amber pulse), next tap wins. On win, speak the full completed saying.

- [ ] **Step 1: Implement all three following the shell.**
- [ ] **Step 2: Verify** — `npx tsc --noEmit`, `npm run build`, suite green.
- [ ] **Step 3: Commit** — `feat: This or That, Season Sense, Finish the Saying games`

---

### Task 6: Games wave 2 — Memory Pairs, Crossword Lite, Word Search Lite

**Files:**
- Create: `src/components/games/MemoryPairs.tsx`, `src/components/games/CrosswordLite.tsx`, `src/components/games/WordSearch.tsx`

**Interfaces:**
- MemoryPairs takes `{ gameIndex, priorTimeouts, media: MediaItem[], resolveUrl, onDone }` (2 people → 4 cards; 3 people → 6 cards at adaptive optionCount ≥ 4 — wiring in Task 7 passes `media` from the spec's mediaIds). Crossword/WordSearch take `{ gameIndex, priorTimeouts, contentId, onDone }`.
- All three implement the full V1 shell contract (timer, session-budget cap → graceful auto-finish, wonRef, praise/star/2.5s).

**Behavioral contracts:**
- **MemoryPairs:** cards laid face-down (amber card backs, 2×2 or 2×3 grid, w-40 h-40). Tap flips (CSS transition). Two flipped: match → cards lock face-up with emerald border + "You found {name}!"; no match → both flip back after 900ms with gentle redirect. Deterministic layout: cards ordered by duplicated-then-sorted media ids, then positions shuffled with the fixed permutation `[2,0,3,1]` (4 cards) / `[4,1,5,2,0,3]` (6 cards). Always-win: after 8 total flips without completion, remaining cards settle face-up matched, praise, finish(false). All matched → finish(true if zero mismatched flips).
- **CrosswordLite:** looks up `CROSSWORDS.find(c => c.id === contentId)`. Renders a mini display grid: `gridWords` shown as pre-filled letter tiles (small, stone-200), the answer slot as empty amber tiles sized to the answer. Clue spoken + shown text-4xl. Three word chips (choices sorted alphabetically). V1 miss-flow: wrong → redirect; 2 misses → answer chip pulses; next tap fills the slot letter-by-letter (150ms stagger animation), speak "That's it! {answer}!", finish. (Static display grid — no interactive crossword navigation; one slot per game.)
- **WordSearch:** looks up word = contentId. Builds a deterministic 6×6 grid: word placed horizontally on row `word.length % 6`, starting at col `6 - word.length`; every other cell filled from the repeating string "AEILNORSTU" by `(row * 6 + col) % 10` (fixed filler, no randomness). Word shown large + spoken ("Can you find the word {word}?"). Tapping ANY cell of the word's placement reveals the whole word (emerald), praise, finish(true if first tap). Tapping elsewhere → gentle redirect; after 2 misses the word's row shimmers (amber pulse); next tap anywhere wins.

- [ ] **Step 1: Implement all three.** **Step 2: Verify** (tsc, build, tests). **Step 3: Commit** — `feat: Memory Pairs, Crossword Lite, Word Search games`

---

### Task 7: StoryMoment component + play page wiring

**Files:**
- Create: `src/components/games/StoryMoment.tsx`
- Modify: `src/app/play/page.tsx`

**Interfaces:**
- Consumes: recorder (Task 4), prompts (Task 3), `putBlob` (V1 media store), `addMoment` (Task 1), rotator (Task 3), all 6 new games, `loadState().settings/sessions`.
- StoryMoment props: `{ gameIndex, priorTimeouts, target: MediaItem, promptText: string, sessionId: string, resolveUrl, onDone }`.

**StoryMoment behavior:**
- Photo fills most of the screen (rounded-3xl, max-h-[55vh]); prompt spoken + shown text-3xl.
- One giant "🎙️ Tell me" BigButton → `startRecording()`; on grant: warm pulsing indicator (soft rose dot + "I'm listening…"), button becomes "Done". On Done → `stop()` → blob → `putBlob("moment-" + id, blob)` → `addMoment({...})` → praise ("Thank you for sharing that.") → star → onDone (correctFirstTry true, targetPerson target.personName).
- "Let's do something else" secondary button (stone-300) always visible: cancels recording if any, praise, star, onDone — never framed negatively.
- Silence handling: 20s pre-record inaction → ONE soft re-prompt ("No rush. Or we can just look together."), 20s more → auto-wrap: "That's alright. Just looking together is lovely." + praise + star + finish. Recording longer than 45s → gentle auto-Done (stop and save).
- `startRecording()` throws (permission denied mid-session) → silently behave as the skip path (praise + advance). Save failure → discard, praise anyway.
- Session fatigue budget applies (same timer pattern; the two silence prompts count as the game's timeouts so the cross-game cap holds).

**Play page wiring:**
- Replace `pack.games`-driven plan with `buildSession(pack, media, sessionCount, { storyEnabled, monthIndex })` where `sessionCount = loadState().sessions.length`, `storyEnabled = settings.storyMomentsConsented && micAvailable()`, `monthIndex = new Date().getMonth()`; compute once per session start, store plan in state.
- `sessionId` generated at session start and passed to StoryMoment.
- Render map extends to all 7 new types; bank games get `contentId={spec.contentId!}`; MemoryPairs gets `media={spec.mediaIds.map(byId)}` (rotator emits 2-3 ids per adaptive level); StoryMoment gets `target={byId(spec.mediaIds[0])}` + `promptText` resolved via `storyPromptFor(target, sessionCount).text`.
- `priorTimeouts`/adaptive/endSession logic unchanged.

- [ ] **Step 1: Implement.** **Step 2: Verify** (tsc, build, 30+ tests green). **Step 3: Commit** — `feat: story moments with voice capture; session plan via rotator`

---

### Task 8: Caregiver — Moments feed, consent screen, preference insights

**Files:**
- Modify: `src/app/care/page.tsx`

**Behavior (all copy celebratory per positioning; consumes Task 1 store fns + `getBlobUrl`):**
- **Consent card** (when `!settings.storyMomentsConsented`): "Save her stories?" — explains: her voice is recorded during play, stays only on this device, deletable anytime; asks caregiver to tell their loved one stories are being saved for the family. Button "Yes, save our stories" → `setStoryConsent(true)`. When consented: small toggle row to turn it off ("Story saving is on").
- **Memory Moments feed** (newest first): photo thumbnail (resolveUrl), prompt text, date ("Tuesday, July 8"), `<audio controls>` with the blob URL, delete button (🗑 with confirm) → `deleteMoment(id)` + best-effort blob delete. Header copy: "Memory Moments — her stories, in her voice." Empty state (consented, none yet): "After her next session, her stories will appear here."
- **Preference insights** (when ≥3 preference taps): "Little things she loves" — top choices by count, e.g. "🌊 She picks the beach every time (4 of 4)". Computed from `preferences` joined to `TOT_PAIRS` labels.
- [ ] **Step 1: Implement.** **Step 2: Verify** (tsc, build, tests). **Step 3: Commit** — `feat: memory moments feed, story consent, preference insights`

---

### Task 9: TTS pre-render for all new lines

**Files:**
- Modify: `scripts/generate-tts.mjs` (phrase list only)
- Modify: `src/lib/speech.ts` (extend NAME_FREE_FALLBACKS)
- Regenerate: `public/tts/*`, `src/lib/tts/clips.ts`

- [ ] **Step 1: Extend the phrase list.** Add to FIXED: all static lines used by Tasks 5-7 verbatim ("Lovely choice!", "That's a lovely season too!", the 4 season confirmations "Yes! Beautiful spring weather." etc., "I'm listening…" is visual-only — DO NOT record, "No rush. Or we can just look together.", "That's alright. Just looking together is lovely.", "Thank you for sharing that.", "Can you find the word {W}?" for each SEARCH_WORD, each SAYING's spoken prompt and completed saying, each CROSSWORD clue and "That's it! {answer}!", each TOT question, season prompt per month name). Add per-name story templates for SAMPLE_FAMILY names + name-free generics: "What do you love about this person?", "What would you like to tell them right now?".
- [ ] **Step 2: Extend NAME_FREE_FALLBACKS** in speech.ts with the two story-template patterns mapping to the generics.
- [ ] **Step 3: Run** `node scripts/generate-tts.mjs` → expect ~150-200 clips; verify size stays < 6 MB (`du -sh public/tts`).
- [ ] **Step 4: Verify** tsc/build/tests. **Step 5: Commit** — `feat: pre-rendered voice for v2 games and story moments`

---

### Task 10: Manual end-to-end verification

- [ ] Dev server; clear localStorage. Play 3 consecutive sessions: verify different game lineups each time; new games render and always end in praise + star; no negative copy anywhere.
- [ ] /care: accept story consent. Play a session: story moment appears after the first recognition game; record a story (grant mic); verify praise + star.
- [ ] /care: moment appears in feed with photo, prompt, date; audio plays back; delete removes it; reload — state persists.
- [ ] Deny mic in a fresh profile / toggle consent off: sessions contain no story prompts, no errors.
- [ ] Silence path: start a story moment, don't tap for ~40s → gentle auto-wrap with praise; session still credited. Fatigue: idle through two games → wind-down at 2 total timeouts.
- [ ] This or That taps → "Little things she loves" appears on /care after 3 taps.
- [ ] Fix anything found; commit fixes.
