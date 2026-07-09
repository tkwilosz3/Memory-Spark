# MemorySpark V1 Local-First Demo — Design Spec

Date: 2026-07-07
Status: Approved design pending user spec review
Scope: Patient game sessions, caregiver dashboard, gamification layer. Local-first (no external services). Admin/PDF export and PWA service worker deferred.

## Positioning & Demo Narrative

**Blue ocean:** MemorySpark occupies the intersection no competitor holds — *personal media as game content* + *clinical-grade adaptivity* + *a hard no-failure guarantee*. Brain-training apps (Lumosity, CogniFit) use generic content and visible scoring that punishes people with dementia. Reminiscence apps (GreyMatters, photo books) use personal content but are passive: nothing adapts, nothing is measured. Joygage, the closest competitor, still uses generic content. The intersection is defensible because it is an ethics-and-design stance (always-win, recognition-only, cumulative-only progress, CST-backed) that scoring-based competitors cannot bolt on without contradicting their own mechanics.

**The unaware need (the buyer is the adult child, not the patient):**

1. **A good visit.** The cruelest part of dementia is running out of ways to connect. A session is a shared win — Mom recognizing her grandson's face and hearing "Great memory!" — that the whole family co-creates by uploading photos.
2. **Guilt relief with evidence.** The dashboard's real product is permission to feel okay: "3 sessions this week; she recognized Uncle Joe 9 times." Copy celebrates the family, never scolds.
3. **A dignity guarantee.** The unspoken fear is "I gave Dad a brain game and watched him fail." MemorySpark structurally cannot let him lose. "The game your loved one can never fail" is true by construction.

**One-liner:** *Other apps test your mother with strangers' puzzles and keep score. MemorySpark turns her own life into games she always wins — and shows you it's working.*

**Demo narrative requirement:** the build must make three moments land:

- The **recognition moment** in the patient flow (a loved one's face, warm voice praise).
- The **can't-fail feel** — wrong taps get a gentle redirect and the session still ends in stars and tree growth.
- The **guilt-relief dashboard** — metrics framed as celebration and invitation ("Add a photo of the lake house?"), never as deficit.

Sample-family content and all UI copy are written to serve this narrative, not neutral analytics.

## Architecture

Single Next.js 15 App Router app (existing scaffold), two persona routes:

- `/play` — patient experience (tablet-first).
- `/care` — caregiver dashboard.

All state local, behind a storage interface in `src/lib/store/` so Firestore can replace it later without UI changes:

- Metadata, progress, session results → localStorage (JSON, versioned key).
- Media blobs (photos/audio) → IndexedDB (via `idb` or `dexie`, the only new runtime dependency).

Ships with a bundled sample family (public-domain/openly-licensed photos + names in `public/sample-family/`) so the patient flow works before any upload.

## Data Model (`src/lib/types.ts`)

- `MediaItem` — id, kind (photo|audio), blobRef, personName, relation, era, uploadedAt.
- `GamePack` — id, generated deterministically from tagged media; list of game specs.
- `SessionResult` — sessionId, startedAt, per-game entries {gameType, accuracy, durationMs, timeouts}.
- `Progress` — starsTotal (monotonic), treeMilestones (monotonic), sparksChain (caregiver-visible only).

## Patient Flow (`/play`)

- Home: single large "Play Now" button (audio label on focus/tap).
- Session engine: warm-up → 2–4 mini-games → cool-down (5–8 min budget).
- Games:
  - **Photo Quiz** — tap the correct name for a face (2–4 options).
  - **Name Drag** — drag names onto faces.
  - **Picture Puzzle** — 4-piece drag-and-drop.
  - **Song Match** — tap photo matching a 10-sec clip (only when audio media exists).
- **Adaptive difficulty:** start at 2 options; widen after 2 consecutive correct, narrow on misses; never announced to the patient.
- **Always-win mechanics:** every path ends in praise. Wrong taps → gentle redirect ("Let's look again together"); star awarded per completed game regardless of accuracy. No scores, losses, or penalties anywhere in the patient UI.
- **Voice-first:** Supertonic 3 (Supertone on-device ONNX TTS, voice M5) — the same engine as Tres Reader/OpenMontage, via the existing local Python worker (`supertonic3-eval/prototype/supertonic_worker.py`). A Next.js API route (`/api/tts`) keeps a singleton worker process, caches WAVs by text hash in a gitignored `.tts-cache/`, and `speak()` fetches and plays the audio. Supertonic only — no speechSynthesis fallback; on any TTS failure, silent degradation (visuals carry the interaction). Still local-first: no cloud calls. Amended 2026-07-09 per Tres.
- **Fatigue detection:** 2 timeouts (~20s each) → graceful wind-down screen with soothing exit; session still credited.
- **UX rules (hard constraints):** touch targets well above 44px; 7:1 contrast palette (WCAG 2.1 AAA); no typing; 1–2 taps/drag max per interaction.

## Caregiver Dashboard (`/care`)

- Drag-drop upload of photos/audio → tagging form (person name, relation, era) → "Create game pack" (deterministic generation, no AI).
- Metrics from `SessionResult`: sessions this week vs. 3/wk target, stars earned, most-recognized memories.
- Invitational nudge card after new sessions ("Would you like to add more photos?"). All copy celebratory per positioning section.

## Gamification

- **Stars:** cumulative counter, never decremented.
- **Memory Tree:** SVG that gains leaves/branches at milestones; never regresses.
- **Sparks:** daily chain shown only on the caregiver side (no streak pressure on the patient, per ethics doc).

## Error Handling

- Storage unavailable/quota exceeded → in-memory fallback for the session + caregiver-side notice; patient UI never shows errors.
- Missing/untagged media → sample family fills game packs so a session is always playable.
- speechSynthesis unavailable → silent degradation; visuals carry the interaction.

## Testing

- Vitest unit tests: storage layer, adaptive-difficulty logic, deterministic pack generation, progress monotonicity (stars/tree can never decrease — regression test on the ethics guarantee).
- Manual browser verification of both flows via dev server (patient session end-to-end; upload → new pack → dashboard updates).

## Non-Goals (this build)

- Firestore/Clerk/Gemini integration (interfaces left ready).
- PWA service worker (local-first storage already covers the offline demo need).
- Admin comfort settings, PDF export, facial analysis, multi-patient.
