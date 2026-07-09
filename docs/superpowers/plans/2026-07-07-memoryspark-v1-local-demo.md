# MemorySpark V1 Local-First Demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the MemorySpark V1 local-first demo: patient game sessions (`/play`), caregiver dashboard (`/care`), and no-loss gamification, all state local (localStorage + IndexedDB), no external services.

**Architecture:** Single Next.js 15 App Router app. Pure logic (types, storage, pack generation, adaptive difficulty, progress) lives in `src/lib/` and is unit-tested with Vitest. UI is client components under `src/app/play` and `src/app/care`. A bundled sample family (SVG portraits) guarantees a playable session before any upload.

**Tech Stack:** Next.js 15, React 18, TypeScript, Tailwind 3, `idb` (IndexedDB), Vitest. Web Speech API `speechSynthesis` for voice.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-07-memoryspark-v1-local-demo-design.md` — read the "Positioning & Demo Narrative" section; all patient/caregiver copy must serve it.
- Always-win: no scores, losses, penalties, or error states in the patient UI, ever. Stars and tree are monotonic (never decrease).
- Patient UX: touch targets ≥ 44px (use much larger), 7:1 contrast (dark text `#1a1a1a`-class on light backgrounds), no typing in patient flow, 1–2 taps/drag per interaction, audio via `speechSynthesis` with silent degradation.
- Fatigue: 2 timeouts (20s each) in a session → wind-down screen; session still credited.
- Adaptive: start 2 options; +1 option (max 4) after 2 consecutive correct; −1 (min 2) after a miss; never surfaced to the patient.
- Sparks/streaks are caregiver-visible only.
- Only new runtime dependency allowed: `idb`. Dev: `vitest`.
- New UI components are client components (`"use client"`); guard all `localStorage`/`indexedDB` access behind `typeof window !== "undefined"` or run in effects.
- Commit after every task with the shown message; end commits with `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Tooling + types

**Files:**
- Modify: `package.json` (add deps + `test` script)
- Create: `vitest.config.ts`
- Create: `src/lib/types.ts`
- Test: none (types compile via later tests)

**Interfaces:**
- Produces: all shared types below; later tasks import from `@/lib/types`.

- [ ] **Step 1: Install dependencies**

```bash
npm install idb && npm install -D vitest
```

- [ ] **Step 2: Add test script**

In `package.json` scripts add: `"test": "vitest run"`.

- [ ] **Step 3: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: { include: ["src/**/*.test.ts"] },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
```

- [ ] **Step 4: Create `src/lib/types.ts`**

```ts
export type MediaKind = "photo" | "audio";

export interface MediaItem {
  id: string;
  kind: MediaKind;
  /** IndexedDB key for uploaded blobs, or a /public URL for sample media */
  blobRef: string;
  isSample: boolean;
  personName: string;
  relation: string;
  era: string;
  uploadedAt: string; // ISO
}

export type GameType = "photo-quiz" | "name-drag" | "picture-puzzle" | "song-match";

export interface GameSpec {
  gameType: GameType;
  /** media ids involved; first entry is the target */
  mediaIds: string[];
}

export interface GamePack {
  id: string;
  createdAt: string;
  games: GameSpec[];
}

export interface GameResult {
  gameType: GameType;
  correctFirstTry: boolean;
  durationMs: number;
  timeouts: number;
}

export interface SessionResult {
  sessionId: string;
  startedAt: string;
  endedAt: string;
  endedEarly: boolean; // fatigue wind-down
  games: GameResult[];
}

export interface Progress {
  starsTotal: number;
  treeMilestones: number; // leaves/branches earned; monotonic
  sparkDates: string[]; // ISO dates (YYYY-MM-DD) with ≥1 session
}

export const EMPTY_PROGRESS: Progress = { starsTotal: 0, treeMilestones: 0, sparkDates: [] };
```

- [ ] **Step 5: Verify build & commit**

Run: `npx tsc --noEmit` → Expected: no errors.

```bash
git add package.json package-lock.json vitest.config.ts src/lib/types.ts
git commit -m "feat: add tooling (vitest, idb) and core types"
```

---

### Task 2: Storage layer (metadata + progress in localStorage)

**Files:**
- Create: `src/lib/store/local.ts`
- Test: `src/lib/store/local.test.ts`

**Interfaces:**
- Consumes: types from Task 1.
- Produces:
  - `loadState(): AppState`, `saveState(s: AppState): void`
  - `AppState = { media: MediaItem[]; packs: GamePack[]; sessions: SessionResult[]; progress: Progress }`
  - `addMedia(item: MediaItem): AppState`, `addPack(p: GamePack): AppState`, `recordSession(r: SessionResult, starsEarned: number, treeDelta: number): AppState`
  - In-memory fallback when localStorage is unavailable (spec error-handling requirement).

- [ ] **Step 1: Write the failing test** — `src/lib/store/local.test.ts`

```ts
import { beforeEach, describe, expect, it } from "vitest";
import { loadState, addMedia, recordSession, _resetForTests } from "./local";
import { MediaItem, SessionResult } from "../types";

const media = (id: string): MediaItem => ({
  id, kind: "photo", blobRef: `/x/${id}.svg`, isSample: false,
  personName: "Joe", relation: "Uncle", era: "1970s", uploadedAt: "2026-07-07T00:00:00Z",
});
const session = (id: string): SessionResult => ({
  sessionId: id, startedAt: "2026-07-07T10:00:00Z", endedAt: "2026-07-07T10:06:00Z",
  endedEarly: false,
  games: [{ gameType: "photo-quiz", correctFirstTry: true, durationMs: 9000, timeouts: 0 }],
});

describe("local store", () => {
  beforeEach(() => _resetForTests());

  it("starts empty", () => {
    const s = loadState();
    expect(s.media).toEqual([]);
    expect(s.progress.starsTotal).toBe(0);
  });

  it("persists media across loads (in-memory fallback in node)", () => {
    addMedia(media("m1"));
    expect(loadState().media.map((m) => m.id)).toEqual(["m1"]);
  });

  it("recordSession accumulates stars monotonically and adds spark date", () => {
    recordSession(session("s1"), 3, 1);
    const s = recordSession(session("s2"), 2, 1);
    expect(s.progress.starsTotal).toBe(5);
    expect(s.progress.treeMilestones).toBe(2);
    expect(s.progress.sparkDates).toEqual(["2026-07-07"]); // deduped
    expect(s.sessions).toHaveLength(2);
  });

  it("never decreases progress even with negative deltas", () => {
    recordSession(session("s1"), 3, 1);
    const s = recordSession(session("s2"), -5 as number, -2 as number);
    expect(s.progress.starsTotal).toBe(3);
    expect(s.progress.treeMilestones).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/store/local.test.ts` → Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/store/local.ts`**

```ts
import { EMPTY_PROGRESS, GamePack, MediaItem, Progress, SessionResult } from "../types";

export interface AppState {
  media: MediaItem[];
  packs: GamePack[];
  sessions: SessionResult[];
  progress: Progress;
}

const KEY = "memoryspark.v1";
const empty = (): AppState => ({ media: [], packs: [], sessions: [], progress: { ...EMPTY_PROGRESS } });

let memoryFallback: AppState | null = null;

function storageAvailable(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem("__ms_probe", "1");
    window.localStorage.removeItem("__ms_probe");
    return true;
  } catch {
    return false;
  }
}

export function loadState(): AppState {
  if (!storageAvailable()) return memoryFallback ?? (memoryFallback = empty());
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AppState) : empty();
  } catch {
    return memoryFallback ?? (memoryFallback = empty());
  }
}

export function saveState(s: AppState): void {
  if (!storageAvailable()) { memoryFallback = s; return; }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    memoryFallback = s; // quota exceeded → keep session working in memory
  }
}

export function addMedia(item: MediaItem): AppState {
  const s = loadState();
  const next = { ...s, media: [...s.media, item] };
  saveState(next);
  return next;
}

export function addPack(p: GamePack): AppState {
  const s = loadState();
  const next = { ...s, packs: [...s.packs, p] };
  saveState(next);
  return next;
}

export function recordSession(r: SessionResult, starsEarned: number, treeDelta: number): AppState {
  const s = loadState();
  const day = r.startedAt.slice(0, 10);
  const next: AppState = {
    ...s,
    sessions: [...s.sessions, r],
    progress: {
      starsTotal: s.progress.starsTotal + Math.max(0, starsEarned),
      treeMilestones: s.progress.treeMilestones + Math.max(0, treeDelta),
      sparkDates: s.progress.sparkDates.includes(day)
        ? s.progress.sparkDates
        : [...s.progress.sparkDates, day],
    },
  };
  saveState(next);
  return next;
}

export function _resetForTests(): void {
  memoryFallback = null;
  if (storageAvailable()) window.localStorage.removeItem(KEY);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/store/local.test.ts` → Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/store/local.ts src/lib/store/local.test.ts
git commit -m "feat: local storage layer with monotonic progress guarantee"
```

---

### Task 3: Media blob store (IndexedDB)

**Files:**
- Create: `src/lib/store/media.ts`
- Test: none (thin browser wrapper; verified manually in Task 9)

**Interfaces:**
- Consumes: `idb`.
- Produces:
  - `putBlob(id: string, blob: Blob): Promise<void>`
  - `getBlobUrl(blobRef: string): Promise<string>` — returns `blobRef` unchanged if it starts with `/` (sample media served from /public), else an object URL from IndexedDB.

- [ ] **Step 1: Implement `src/lib/store/media.ts`**

```ts
import { openDB, IDBPDatabase } from "idb";

const DB = "memoryspark-media";
const STORE = "blobs";

let dbPromise: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB, 1, {
      upgrade(d) { d.createObjectStore(STORE); },
    });
  }
  return dbPromise;
}

export async function putBlob(id: string, blob: Blob): Promise<void> {
  await (await db()).put(STORE, blob, id);
}

const urlCache = new Map<string, string>();

export async function getBlobUrl(blobRef: string): Promise<string> {
  if (blobRef.startsWith("/")) return blobRef; // sample media in /public
  const cached = urlCache.get(blobRef);
  if (cached) return cached;
  const blob = (await (await db()).get(STORE, blobRef)) as Blob | undefined;
  if (!blob) return "";
  const url = URL.createObjectURL(blob);
  urlCache.set(blobRef, url);
  return url;
}
```

- [ ] **Step 2: Verify compile & commit**

Run: `npx tsc --noEmit` → Expected: no errors.

```bash
git add src/lib/store/media.ts
git commit -m "feat: IndexedDB media blob store"
```

---

### Task 4: Adaptive difficulty engine

**Files:**
- Create: `src/lib/adaptive.ts`
- Test: `src/lib/adaptive.test.ts`

**Interfaces:**
- Produces:
  - `AdaptiveState = { optionCount: number; consecutiveCorrect: number }`
  - `initialAdaptive(): AdaptiveState` → `{ optionCount: 2, consecutiveCorrect: 0 }`
  - `nextAdaptive(s: AdaptiveState, correctFirstTry: boolean): AdaptiveState`

- [ ] **Step 1: Write the failing test** — `src/lib/adaptive.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { initialAdaptive, nextAdaptive } from "./adaptive";

describe("adaptive difficulty", () => {
  it("starts at 2 options", () => {
    expect(initialAdaptive().optionCount).toBe(2);
  });

  it("widens to 3 after 2 consecutive correct, caps at 4", () => {
    let s = initialAdaptive();
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(2);
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(3);
    s = nextAdaptive(s, true);
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(4);
    s = nextAdaptive(s, true);
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(4); // cap
  });

  it("narrows on a miss, floors at 2, resets streak", () => {
    let s = { optionCount: 4, consecutiveCorrect: 1 };
    s = nextAdaptive(s, false);
    expect(s).toEqual({ optionCount: 3, consecutiveCorrect: 0 });
    s = nextAdaptive(s, false);
    s = nextAdaptive(s, false);
    expect(s.optionCount).toBe(2); // floor
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/adaptive.test.ts` → Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/adaptive.ts`**

```ts
export interface AdaptiveState {
  optionCount: number; // 2..4
  consecutiveCorrect: number;
}

export const initialAdaptive = (): AdaptiveState => ({ optionCount: 2, consecutiveCorrect: 0 });

export function nextAdaptive(s: AdaptiveState, correctFirstTry: boolean): AdaptiveState {
  if (!correctFirstTry) {
    return { optionCount: Math.max(2, s.optionCount - 1), consecutiveCorrect: 0 };
  }
  const streak = s.consecutiveCorrect + 1;
  if (streak >= 2) {
    return { optionCount: Math.min(4, s.optionCount + 1), consecutiveCorrect: 0 };
  }
  return { optionCount: s.optionCount, consecutiveCorrect: streak };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/adaptive.test.ts` → Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/adaptive.ts src/lib/adaptive.test.ts
git commit -m "feat: adaptive difficulty engine (2-4 options, silent)"
```

---

### Task 5: Deterministic game-pack generation + sample family

**Files:**
- Create: `src/lib/packgen.ts`
- Create: `src/lib/sample-family.ts`
- Create: `public/sample-family/` — 6 SVG portrait files (Step 4)
- Test: `src/lib/packgen.test.ts`

**Interfaces:**
- Consumes: types from Task 1.
- Produces:
  - `generatePack(media: MediaItem[], packId: string, createdAt: string): GamePack` — deterministic (no randomness; ordering derived from ids).
  - `SAMPLE_FAMILY: MediaItem[]` (6 photo items, `isSample: true`, `blobRef` = `/sample-family/<n>.svg`).

- [ ] **Step 1: Write the failing test** — `src/lib/packgen.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { generatePack } from "./packgen";
import { SAMPLE_FAMILY } from "./sample-family";
import { MediaItem } from "./types";

describe("generatePack", () => {
  it("is deterministic for the same input", () => {
    const a = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    const b = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    expect(a).toEqual(b);
  });

  it("builds 2-4 games from photos, no song-match without audio", () => {
    const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    expect(pack.games.length).toBeGreaterThanOrEqual(2);
    expect(pack.games.length).toBeLessThanOrEqual(4);
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(false);
    for (const g of pack.games) expect(g.mediaIds.length).toBeGreaterThan(0);
  });

  it("includes song-match when audio media exists", () => {
    const audio: MediaItem = {
      id: "a1", kind: "audio", blobRef: "a1", isSample: false,
      personName: "Rose", relation: "Wife", era: "1960s", uploadedAt: "2026-07-07T00:00:00Z",
    };
    const pack = generatePack([...SAMPLE_FAMILY, audio], "p2", "2026-07-07T00:00:00Z");
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(true);
  });

  it("sample family has 6 tagged photos", () => {
    expect(SAMPLE_FAMILY).toHaveLength(6);
    for (const m of SAMPLE_FAMILY) {
      expect(m.kind).toBe("photo");
      expect(m.isSample).toBe(true);
      expect(m.personName).not.toBe("");
      expect(m.blobRef.startsWith("/sample-family/")).toBe(true);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/packgen.test.ts` → Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/sample-family.ts` and `src/lib/packgen.ts`**

`src/lib/sample-family.ts`:

```ts
import { MediaItem } from "./types";

const P = (n: number, personName: string, relation: string, era: string): MediaItem => ({
  id: `sample-${n}`,
  kind: "photo",
  blobRef: `/sample-family/${n}.svg`,
  isSample: true,
  personName,
  relation,
  era,
  uploadedAt: "2026-01-01T00:00:00Z",
});

export const SAMPLE_FAMILY: MediaItem[] = [
  P(1, "Rose", "Wife", "1960s"),
  P(2, "Joe", "Brother", "1970s"),
  P(3, "Anna", "Daughter", "1980s"),
  P(4, "Michael", "Son", "1980s"),
  P(5, "Lily", "Granddaughter", "2010s"),
  P(6, "Sam", "Grandson", "2010s"),
];
```

`src/lib/packgen.ts`:

```ts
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
```

- [ ] **Step 4: Create 6 sample portrait SVGs**

Create `public/sample-family/1.svg` … `6.svg`. Each is a warm, high-contrast illustrated portrait card — same template, varied fill colors per person (1: `#b45309`, 2: `#1d4ed8`, 3: `#be185d`, 4: `#047857`, 5: `#7c3aed`, 6: `#b91c1c`). Template (replace `FILL`):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
  <rect width="200" height="240" rx="16" fill="#fef3c7"/>
  <circle cx="100" cy="90" r="48" fill="FILL"/>
  <circle cx="82" cy="82" r="7" fill="#fffbeb"/>
  <circle cx="118" cy="82" r="7" fill="#fffbeb"/>
  <path d="M78 108 Q100 128 122 108" stroke="#fffbeb" stroke-width="6" fill="none" stroke-linecap="round"/>
  <rect x="40" y="150" width="120" height="66" rx="14" fill="FILL" opacity="0.85"/>
</svg>
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/lib/packgen.test.ts` → Expected: PASS (4 tests).

- [ ] **Step 6: Commit**

```bash
git add src/lib/packgen.ts src/lib/sample-family.ts src/lib/packgen.test.ts public/sample-family
git commit -m "feat: deterministic game-pack generation and bundled sample family"
```

---

### Task 6: Speech helper + session engine logic

**Files:**
- Create: `src/lib/speech.ts`
- Create: `src/lib/session.ts`
- Test: `src/lib/session.test.ts`

**Interfaces:**
- Consumes: `AdaptiveState` (Task 4), types (Task 1).
- Produces:
  - `speak(text: string): void` — no-op when `speechSynthesis` missing (silent degradation).
  - `PRAISE: string[]`, `REDIRECT: string[]` — always-positive copy pools.
  - `praiseFor(gameIndex: number): string`, `redirectFor(attempt: number): string` — deterministic selection.
  - `buildSessionPlan(pack: GamePack): GameSpec[]` — the 2–4 games in pack order.
  - `starsForSession(games: GameResult[]): number` — 1 star per completed game, never less than 1 if any game ran.
  - `treeDeltaForSession(games: GameResult[]): number` — 1 milestone per session.
  - `FATIGUE_TIMEOUT_MS = 20000`, `MAX_TIMEOUTS = 2`.

- [ ] **Step 1: Write the failing test** — `src/lib/session.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { buildSessionPlan, starsForSession, treeDeltaForSession, praiseFor, redirectFor, MAX_TIMEOUTS, FATIGUE_TIMEOUT_MS } from "./session";
import { generatePack } from "./packgen";
import { SAMPLE_FAMILY } from "./sample-family";
import { GameResult } from "./types";

const g = (correct: boolean): GameResult => ({ gameType: "photo-quiz", correctFirstTry: correct, durationMs: 5000, timeouts: 0 });

describe("session engine logic", () => {
  it("plans the pack's games in order", () => {
    const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    expect(buildSessionPlan(pack)).toEqual(pack.games);
  });

  it("awards 1 star per completed game regardless of accuracy", () => {
    expect(starsForSession([g(true), g(false), g(false)])).toBe(3);
    expect(starsForSession([g(false)])).toBe(1);
    expect(starsForSession([])).toBe(0);
  });

  it("tree grows 1 per session with any games", () => {
    expect(treeDeltaForSession([g(false)])).toBe(1);
    expect(treeDeltaForSession([])).toBe(0);
  });

  it("praise and redirect copy are always non-empty and positive", () => {
    for (let i = 0; i < 8; i++) {
      expect(praiseFor(i).length).toBeGreaterThan(0);
      expect(redirectFor(i).toLowerCase()).not.toContain("wrong");
      expect(redirectFor(i).toLowerCase()).not.toContain("no");
    }
  });

  it("fatigue constants match spec", () => {
    expect(FATIGUE_TIMEOUT_MS).toBe(20000);
    expect(MAX_TIMEOUTS).toBe(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/session.test.ts` → Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

`src/lib/speech.ts`:

```ts
export function speak(text: string): void {
  try {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {
    // silent degradation — visuals carry the interaction
  }
}
```

`src/lib/session.ts`:

```ts
import { GamePack, GameResult, GameSpec } from "./types";

export const FATIGUE_TIMEOUT_MS = 20000;
export const MAX_TIMEOUTS = 2;

export const PRAISE = [
  "Great memory!",
  "Wonderful! You found them!",
  "Beautiful! That's exactly right!",
  "You remembered! How lovely!",
];

export const REDIRECT = [
  "Let's look again together.",
  "Take your time. Here they are.",
  "Almost! Let's try once more, together.",
];

export const praiseFor = (gameIndex: number): string => PRAISE[gameIndex % PRAISE.length];
export const redirectFor = (attempt: number): string => REDIRECT[attempt % REDIRECT.length];

export const buildSessionPlan = (pack: GamePack): GameSpec[] => pack.games;

export const starsForSession = (games: GameResult[]): number => games.length;

export const treeDeltaForSession = (games: GameResult[]): number => (games.length > 0 ? 1 : 0);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/session.test.ts` → Expected: PASS (5 tests).

- [ ] **Step 5: Run the whole suite + commit**

Run: `npm test` → Expected: all tests pass.

```bash
git add src/lib/speech.ts src/lib/session.ts src/lib/session.test.ts
git commit -m "feat: speech helper and session engine logic (always-win rules)"
```

---

### Task 7: Patient flow UI (`/play`)

**Files:**
- Create: `src/app/play/page.tsx` (home + session orchestration)
- Create: `src/components/games/PhotoQuiz.tsx`
- Create: `src/components/games/NameDrag.tsx`
- Create: `src/components/games/PicturePuzzle.tsx`
- Create: `src/components/games/SongMatch.tsx`
- Create: `src/components/BigButton.tsx`
- Test: manual (Task 9); logic already covered by Tasks 4/6 tests.

**Interfaces:**
- Consumes: `loadState/recordSession` (Task 2), `getBlobUrl` (Task 3), `initialAdaptive/nextAdaptive` (Task 4), `generatePack` + `SAMPLE_FAMILY` (Task 5), `speak`, session helpers + constants (Task 6).
- Produces: each game component takes `{ target: MediaItem; choices: MediaItem[]; resolveUrl: (ref: string) => Promise<string>; onDone: (r: GameResult) => void }` (PicturePuzzle takes only `target`; SongMatch's `target` is the audio item and `choices` are photos). Every game MUST call `onDone` eventually (always completes).

**Behavioral requirements (all games):**
- Wrong tap → `speak(redirectFor(attempt))`, gentle visual pulse on the correct answer after 2 misses, and on the next tap of anything, treat as success. No red, no X, no "incorrect".
- Correct/complete → `speak(praiseFor(i))`, big ⭐ animation, auto-advance after 2.5s.
- Per-game timeout timer of `FATIGUE_TIMEOUT_MS`; on fire, count a timeout and softly re-prompt via `speak`; the session page ends the session in wind-down mode when total timeouts reach `MAX_TIMEOUTS`.
- All tappables rendered ≥ 96px tall, text ≥ `text-3xl`, palette: `bg-amber-50` background, `text-stone-900` text, `bg-emerald-700 text-white` buttons (≥7:1).

- [ ] **Step 1: Create `src/components/BigButton.tsx`**

```tsx
"use client";
import { speak } from "@/lib/speech";

export default function BigButton(props: {
  label: string;
  onPress: () => void;
  className?: string;
}) {
  return (
    <button
      className={`min-h-[96px] px-10 rounded-3xl bg-emerald-700 text-white text-4xl font-bold shadow-lg active:scale-95 ${props.className ?? ""}`}
      onClick={() => { speak(props.label); props.onPress(); }}
    >
      {props.label}
    </button>
  );
}
```

- [ ] **Step 2: Create the four game components**

`src/components/games/PhotoQuiz.tsx` (reference implementation — NameDrag/SongMatch follow the same shell):

```tsx
"use client";
import { useEffect, useRef, useState } from "react";
import { MediaItem, GameResult } from "@/lib/types";
import { speak } from "@/lib/speech";
import { praiseFor, redirectFor, FATIGUE_TIMEOUT_MS } from "@/lib/session";

export interface GameProps {
  gameIndex: number;
  target: MediaItem;
  choices: MediaItem[]; // includes target
  resolveUrl: (ref: string) => Promise<string>;
  onDone: (r: GameResult) => void;
}

export default function PhotoQuiz({ gameIndex, target, choices, resolveUrl, onDone }: GameProps) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const [won, setWon] = useState(false);
  const start = useRef(Date.now());
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    Promise.all(choices.map(async (c) => [c.id, await resolveUrl(c.blobRef)] as const))
      .then((pairs) => setUrls(Object.fromEntries(pairs)));
    speak(`Who is this? Tap ${target.personName}'s photo.`);
    armTimer();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function armTimer() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timeouts.current += 1;
      speak(`Take your time. Can you find ${target.personName}?`);
      armTimer();
    }, FATIGUE_TIMEOUT_MS);
  }

  function finish(correctFirstTry: boolean) {
    if (won) return;
    setWon(true);
    clearTimeout(timer.current);
    speak(praiseFor(gameIndex));
    setTimeout(() => onDone({
      gameType: "photo-quiz",
      correctFirstTry,
      durationMs: Date.now() - start.current,
      timeouts: timeouts.current,
    }), 2500);
  }

  function tap(item: MediaItem) {
    armTimer();
    if (item.id === target.id || attempt >= 2) return finish(attempt === 0);
    setAttempt(attempt + 1);
    speak(redirectFor(attempt));
  }

  return (
    <div className="flex flex-col items-center gap-8 p-8">
      <h2 className="text-4xl font-bold text-stone-900">Tap {target.personName}</h2>
      <div className="grid grid-cols-2 gap-6">
        {choices.map((c) => (
          <button key={c.id} onClick={() => tap(c)}
            className={`rounded-3xl overflow-hidden shadow-lg border-8 min-h-[180px] min-w-[160px] bg-white ${won && c.id === target.id ? "border-emerald-600" : attempt >= 2 && c.id === target.id ? "border-amber-400 animate-pulse" : "border-transparent"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[c.id] ?? ""} alt={c.personName} className="w-full h-48 object-cover" />
          </button>
        ))}
      </div>
      {won && <div className="text-7xl animate-bounce">⭐</div>}
    </div>
  );
}
```

`NameDrag.tsx`: same shell (props `GameProps` with 3 choices). Render the 3 photos in a row and 3 large name chips below. Use HTML5 drag events (`draggable`, `onDragStart` storing the name in `dataTransfer`, `onDrop` on photos) AND tap-to-place fallback (tap a name chip → it highlights → tap a photo). A correct pairing locks that pair green; after all pairs placed (mismatched drops just gently bounce back with `speak(redirectFor(n))`, never lock), call `finish` as in PhotoQuiz with `gameType: "name-drag"`. After 2 mismatches on the same photo, auto-highlight the right chip.

`PicturePuzzle.tsx`: props `{ gameIndex, target, resolveUrl, onDone }`. Show the target image split into 4 quadrants via CSS (`background-image` with `background-position` per quadrant), shuffled deterministically (fixed order `[2,0,3,1]`). Tap-to-swap: tap two tiles to swap them. When quadrants are in order `[0,1,2,3]`, `finish(true)`. After 6 swaps without solving, animate remaining tiles into place and finish (always-win). Same timer/praise pattern; `gameType: "picture-puzzle"`.

`SongMatch.tsx`: props `GameProps` where `target` is the audio `MediaItem` and `choices` are photos; the "correct" photo is `choices[0]` by convention (pack spec order). Render a big "▶ Play the song" `BigButton` that plays the audio via an `<audio>` element (resolve URL via `resolveUrl(target.blobRef)`), then the photo grid identical to PhotoQuiz's, prompt copy "Whose song is this?"; `gameType: "song-match"`.

- [ ] **Step 3: Create `src/app/play/page.tsx`**

```tsx
"use client";
import { useEffect, useState } from "react";
import { GamePack, GameResult, MediaItem, SessionResult } from "@/lib/types";
import { loadState, recordSession } from "@/lib/store/local";
import { getBlobUrl } from "@/lib/store/media";
import { generatePack } from "@/lib/packgen";
import { SAMPLE_FAMILY } from "@/lib/sample-family";
import { starsForSession, treeDeltaForSession, MAX_TIMEOUTS } from "@/lib/session";
import { speak } from "@/lib/speech";
import BigButton from "@/components/BigButton";
import PhotoQuiz from "@/components/games/PhotoQuiz";
import NameDrag from "@/components/games/NameDrag";
import PicturePuzzle from "@/components/games/PicturePuzzle";
import SongMatch from "@/components/games/SongMatch";

type Phase = "home" | "warmup" | "game" | "cooldown" | "winddown";

export default function Play() {
  const [phase, setPhase] = useState<Phase>("home");
  const [media, setMedia] = useState<MediaItem[]>(SAMPLE_FAMILY);
  const [pack, setPack] = useState<GamePack | null>(null);
  const [gameIndex, setGameIndex] = useState(0);
  const [results, setResults] = useState<GameResult[]>([]);
  const [startedAt, setStartedAt] = useState("");

  useEffect(() => {
    const s = loadState();
    const all = [...SAMPLE_FAMILY, ...s.media];
    setMedia(all);
    const latest = s.packs[s.packs.length - 1];
    setPack(latest ?? generatePack(all, "sample-pack", new Date().toISOString()));
  }, []);

  const byId = (id: string) => media.find((m) => m.id === id)!;

  function startSession() {
    setResults([]);
    setGameIndex(0);
    setStartedAt(new Date().toISOString());
    setPhase("warmup");
    speak("Hello! Let's look at some wonderful memories together.");
    setTimeout(() => setPhase("game"), 4000);
  }

  function onGameDone(r: GameResult) {
    const next = [...results, r];
    setResults(next);
    const totalTimeouts = next.reduce((t, g) => t + g.timeouts, 0);
    if (totalTimeouts >= MAX_TIMEOUTS) return endSession(next, true);
    if (pack && gameIndex + 1 < pack.games.length) {
      setGameIndex(gameIndex + 1);
    } else {
      endSession(next, false);
    }
  }

  function endSession(games: GameResult[], early: boolean) {
    const session: SessionResult = {
      sessionId: `s-${Date.now()}`,
      startedAt,
      endedAt: new Date().toISOString(),
      endedEarly: early,
      games,
    };
    recordSession(session, starsForSession(games), treeDeltaForSession(games));
    setPhase(early ? "winddown" : "cooldown");
    speak(early ? "That was lovely. Let's rest now. You did beautifully." : "What a wonderful visit with your memories. See you soon!");
  }

  if (phase === "home") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-10">
        <h1 className="text-6xl font-bold text-stone-900">MemorySpark</h1>
        <BigButton label="Play Now" onPress={startSession} className="text-5xl px-16 min-h-[140px]" />
      </main>
    );
  }

  if (phase === "warmup") {
    return (
      <main className="min-h-screen bg-amber-50 flex items-center justify-center">
        <p className="text-5xl font-bold text-stone-900 text-center p-10">Let&apos;s look at some wonderful memories together 🌼</p>
      </main>
    );
  }

  if (phase === "cooldown" || phase === "winddown") {
    return (
      <main className="min-h-screen bg-amber-50 flex flex-col items-center justify-center gap-8 p-10 text-center">
        <div className="text-8xl">{"⭐".repeat(Math.max(1, results.length))}</div>
        <p className="text-5xl font-bold text-stone-900">
          {phase === "winddown" ? "That was lovely. Time to rest. 🎵" : "What a great memory day!"}
        </p>
        <BigButton label="Done" onPress={() => setPhase("home")} />
      </main>
    );
  }

  const spec = pack!.games[gameIndex];
  const items = spec.mediaIds.map(byId);
  const common = { gameIndex, resolveUrl: getBlobUrl, onDone: onGameDone };

  return (
    <main className="min-h-screen bg-amber-50 flex items-center justify-center">
      {spec.gameType === "photo-quiz" && <PhotoQuiz {...common} target={items[0]} choices={items} />}
      {spec.gameType === "name-drag" && <NameDrag {...common} target={items[0]} choices={items} />}
      {spec.gameType === "picture-puzzle" && <PicturePuzzle {...common} target={items[0]} />}
      {spec.gameType === "song-match" && <SongMatch {...common} target={items[0]} choices={items.slice(1)} />}
    </main>
  );
}
```

Note: PhotoQuiz receives all pack photos as `choices`; slice to the adaptive `optionCount` inside the page if wiring adaptivity across games — maintain an `AdaptiveState` in the page with `useState(initialAdaptive())`, update it in `onGameDone` via `nextAdaptive(state, r.correctFirstTry)`, and pass `choices={items.slice(0, adaptive.optionCount)}` (always keeping `items[0]`, the target, in the slice — if slicing would drop it, it's index 0 so it never does).

- [ ] **Step 4: Verify compile**

Run: `npx tsc --noEmit && npm run build` → Expected: build succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/app/play src/components
git commit -m "feat: patient flow — home, session engine, four always-win games"
```

---

### Task 8: Caregiver dashboard (`/care`) + Memory Tree + landing page links

**Files:**
- Create: `src/app/care/page.tsx`
- Create: `src/components/MemoryTree.tsx`
- Modify: `src/app/page.tsx` (link to /play and /care)

**Interfaces:**
- Consumes: `loadState/addMedia/addPack` (Task 2), `putBlob` (Task 3), `generatePack` (Task 5), `SAMPLE_FAMILY`.
- Produces: `MemoryTree({ milestones: number })` — SVG tree gaining one leaf per milestone; used on both /care and could be reused later.

- [ ] **Step 1: Create `src/components/MemoryTree.tsx`**

```tsx
export default function MemoryTree({ milestones }: { milestones: number }) {
  const leaves = Array.from({ length: Math.min(milestones, 24) }, (_, i) => {
    const angle = (i / 24) * Math.PI * 2;
    const r = 34 + (i % 3) * 12;
    return { x: 100 + Math.cos(angle) * r, y: 70 + Math.sin(angle) * (r * 0.6) };
  });
  return (
    <svg viewBox="0 0 200 200" className="w-64 h-64" role="img" aria-label={`Memory tree with ${milestones} leaves`}>
      <rect x="92" y="110" width="16" height="70" rx="6" fill="#78350f" />
      <circle cx="100" cy="80" r="52" fill="#065f46" />
      {leaves.map((l, i) => (
        <circle key={i} cx={l.x} cy={l.y} r="7" fill="#34d399" />
      ))}
    </svg>
  );
}
```

- [ ] **Step 2: Create `src/app/care/page.tsx`**

Client component. Sections (all copy celebratory per spec positioning — no deficit framing):

```tsx
"use client";
import { useEffect, useState } from "react";
import { AppState, loadState, addMedia, addPack } from "@/lib/store/local";
import { putBlob } from "@/lib/store/media";
import { generatePack } from "@/lib/packgen";
import { SAMPLE_FAMILY } from "@/lib/sample-family";
import { MediaItem } from "@/lib/types";
import MemoryTree from "@/components/MemoryTree";

export default function Care() {
  const [state, setState] = useState<AppState | null>(null);
  const [form, setForm] = useState({ personName: "", relation: "", era: "" });
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  useEffect(() => { setState(loadState()); }, []);
  if (!state) return null;

  const weekAgo = Date.now() - 7 * 86400e3;
  const sessionsThisWeek = state.sessions.filter((s) => new Date(s.startedAt).getTime() > weekAgo);
  const recognized = new Map<string, number>();
  // most-recognized memories: count correct-first-try games per target person
  for (const s of state.sessions) for (const g of s.games) if (g.correctFirstTry) {
    // target person resolution happens at record time in V2; approximate by pack order here
  }

  async function saveMedia() {
    if (!pendingFile || !form.personName) return;
    const id = `m-${Date.now()}`;
    await putBlob(id, pendingFile);
    const item: MediaItem = {
      id, kind: pendingFile.type.startsWith("audio") ? "audio" : "photo",
      blobRef: id, isSample: false, uploadedAt: new Date().toISOString(), ...form,
    };
    setState(addMedia(item));
    setPendingFile(null);
    setForm({ personName: "", relation: "", era: "" });
  }

  function createPack() {
    const all = [...SAMPLE_FAMILY, ...state!.media];
    setState(addPack(generatePack(all, `pack-${Date.now()}`, new Date().toISOString())));
  }

  return (
    <main className="min-h-screen bg-stone-50 p-8 max-w-4xl mx-auto space-y-8">
      <h1 className="text-3xl font-bold text-stone-900">Family Dashboard</h1>

      <section className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-semibold mb-2">This week together</h2>
        <p className="text-lg text-stone-800">
          {sessionsThisWeek.length >= 3
            ? `🎉 ${sessionsThisWeek.length} memory sessions this week — you're giving her wonderful visits.`
            : `${sessionsThisWeek.length} memory session${sessionsThisWeek.length === 1 ? "" : "s"} so far this week. Every one is a gift.`}
        </p>
        <p className="text-stone-700 mt-1">⭐ {state.progress.starsTotal} stars earned all-time · 🔥 {state.progress.sparkDates.length} days played</p>
      </section>

      <section className="bg-white rounded-xl shadow p-6 flex items-center gap-6">
        <MemoryTree milestones={state.progress.treeMilestones} />
        <div>
          <h2 className="text-xl font-semibold">The Memory Tree</h2>
          <p className="text-stone-700">It grows with every session — and it never loses a leaf.</p>
        </div>
      </section>

      <section className="bg-white rounded-xl shadow p-6 space-y-4">
        <h2 className="text-xl font-semibold">Add a memory</h2>
        <div
          className="border-4 border-dashed border-stone-300 rounded-xl p-8 text-center text-stone-600"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); setPendingFile(e.dataTransfer.files[0] ?? null); }}
        >
          {pendingFile ? `Ready: ${pendingFile.name}` : "Drag a photo or song here, or "}
          <label className="underline cursor-pointer">
            choose a file
            <input type="file" accept="image/*,audio/*" className="hidden"
              onChange={(e) => setPendingFile(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {(["personName", "relation", "era"] as const).map((f) => (
            <input key={f} value={form[f]} placeholder={f === "personName" ? "Who is this?" : f === "relation" ? "Relation (e.g. Daughter)" : "Era (e.g. 1970s)"}
              className="border rounded-lg p-3"
              onChange={(e) => setForm({ ...form, [f]: e.target.value })} />
          ))}
        </div>
        <div className="flex gap-3">
          <button onClick={saveMedia} disabled={!pendingFile || !form.personName}
            className="bg-emerald-700 text-white rounded-lg px-6 py-3 font-semibold disabled:opacity-40">Save memory</button>
          <button onClick={createPack} className="bg-stone-800 text-white rounded-lg px-6 py-3 font-semibold">Create new game pack</button>
        </div>
        <p className="text-stone-600">💡 Would you like to add a photo from a favorite trip? New memories make richer games.</p>
      </section>

      <section className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-semibold mb-2">Memories in the game</h2>
        <ul className="text-stone-800 space-y-1">
          {[...SAMPLE_FAMILY, ...state.media].map((m) => (
            <li key={m.id}>{m.kind === "audio" ? "🎵" : "📷"} {m.personName} — {m.relation}{m.isSample ? " (sample)" : ""}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
```

Delete the dead `recognized` loop above before committing if not implemented — or implement most-recognized by storing the target person name in `GameResult`. **Do the latter:** add `targetPerson: string` to `GameResult` in `types.ts`, set it in each game's `onDone` (`targetPerson: target.personName`), and render top-3 counts in this section ("She lit up most for: Rose (4), Lily (3)…"). Update Task 2/6 tests' `GameResult` literals with `targetPerson: "Joe"`.

- [ ] **Step 3: Update landing page**

Modify `src/app/page.tsx`: keep the hero, replace the "repository ready" card with two large links: `<a href="/play">▶ Patient: Play Now</a>` (emerald button styling) and `<a href="/care">Family Dashboard</a>` (stone button styling), plus the one-liner from the spec: *"Turns her own life into games she always wins — and shows you it's working."*

- [ ] **Step 4: Verify & commit**

Run: `npm test && npm run build` → Expected: all pass, build succeeds.

```bash
git add src/app src/components/MemoryTree.tsx src/lib/types.ts src/lib/store/local.test.ts src/lib/session.test.ts
git commit -m "feat: caregiver dashboard, memory tree, landing links, most-recognized memories"
```

---

### Task 9: Manual end-to-end verification

**Files:** none (verification only; fix any bugs found and commit fixes).

- [ ] **Step 1: Start dev server** — `npm run dev`, open http://localhost:3000.
- [ ] **Step 2: Patient happy path** — Landing → "Patient: Play Now" → Play Now → warm-up → complete all games (mix correct and wrong taps). Verify: wrong taps never show negative feedback; praise audio plays (if speechSynthesis available); stars screen shows; no scores anywhere.
- [ ] **Step 3: Fatigue path** — start a session and let two 20s timeouts elapse without tapping. Verify wind-down screen appears and session is still credited (check /care stars increased).
- [ ] **Step 4: Caregiver path** — /care: verify session count, stars, tree leaves increased after Step 2/3. Upload a photo, tag it, "Create new game pack", then run a new patient session and confirm the uploaded photo appears in a game.
- [ ] **Step 5: Persistence** — reload the browser; verify stars/tree/sessions survive.
- [ ] **Step 6: Commit any fixes**

```bash
git add -A && git commit -m "fix: issues found in end-to-end verification"
```

(Skip commit if nothing changed.)

---

### Task 10: Supertonic 3 TTS (amendment, 2026-07-09)

Replace Web Speech synthesis with Tres's local Supertonic 3 worker (voice M5). Supertonic only — no speechSynthesis fallback; silent degradation on failure.

**Files:**
- Create: `src/lib/tts/worker.ts` (server-only singleton child-process manager)
- Create: `src/app/api/tts/route.ts` (GET ?text= → WAV, disk cache)
- Modify: `src/lib/speech.ts` (speak() fetches /api/tts and plays; cancel-previous semantics)
- Create: `.env.example`; Modify: `.gitignore` (+ `.tts-cache/`, `.env.local`)

**Worker protocol (verified by smoke test):** spawn `$SUPERTONIC_PYTHON $SUPERTONIC_WORKER` with env `TRES_READER_SUPERTONIC_MODEL_DIR`, `TRES_READER_SUPERTONIC_VOICE`; stdout emits JSON lines — `{"type":"ready",...}` once, then per request `{"type":"result","id","ok",...}`; stdin takes `{"id","text","output","voice"}` lines; writes 16-bit mono 44.1kHz WAV to `output`. Send `__quit__` to exit.

**Env (in .env.local, gitignored; .env.example documents):**
SUPERTONIC_PYTHON=/Users/treskwilosz/Documents/Codex/2026-06-03/my-speechify-seems-to-be-broken/work/supertonic3-eval/.venv/bin/python
SUPERTONIC_WORKER=/Users/treskwilosz/Documents/Codex/2026-06-03/my-speechify-seems-to-be-broken/work/supertonic3-eval/prototype/supertonic_worker.py
SUPERTONIC_MODEL_DIR=/Users/treskwilosz/Documents/Codex/2026-06-03/my-speechify-seems-to-be-broken/work/supertonic3-eval/cache/supertonic3-model
SUPERTONIC_VOICE=M5

**Route behavior:** sha1(voice+"|"+text) → `.tts-cache/<hash>.wav`; serve if exists; else write via worker (request output = cache path), await matching result id, serve. 400 on missing/overlong (>300 chars) text; 503 JSON on worker failure. Content-Type audio/wav, Cache-Control immutable.

**speak() behavior:** module-level single Audio element; new speak() aborts in-flight fetch (AbortController) and pauses/resets current audio, then fetches `/api/tts?text=`, plays blob URL, revokes on ended. All errors swallowed (patient UI never sees them). SSR-safe (window guard). PRAISE/REDIRECT/etc. unchanged.

**Steps:** implement → `npx tsc --noEmit` && `npm run build` && `npm test` (19/19) → curl smoke: `curl -s -o /tmp/t.wav "localhost:3000/api/tts?text=Great%20memory"` returns RIFF WAV → commit "feat: Supertonic 3 TTS via local worker (voice M5)".
