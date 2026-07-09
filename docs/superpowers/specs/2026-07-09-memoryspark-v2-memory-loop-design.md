# MemorySpark V2 — The Two-Way Memory Loop + Session Variety

Date: 2026-07-09
Status: Approved design pending user spec review
Builds on: V1 local-first demo (deployed, https://memory-spark.vercel.app). Same local-first posture: no cloud, no keys; audio/photos in IndexedDB, metadata in localStorage.

## Why V2 (the substance gap)

V1 shipped the mechanics of the positioning but not the experience: four recognition games, adaptive option counts, kind copy. It is hollow in four measurable ways, each named by the project's own CST/reminiscence research (CST-and-iCST-protocols.md):

1. **100% quiz, 0% story.** Research prescribes 60–70% recognition / 30–40% narrative-opinion interactions; narrative drives the strongest effects (mood, identity, connection). V1 has zero narrative.
2. **Memory flows one way.** Family uploads → patient consumes. Nothing flows back, so "guilt relief with evidence" is only counts, never moments.
3. **No session structure.** CST sessions are themed arcs (orientation → warm-up → main activities → closing reflection). V1 plays the same 3 games in the same order every session.
4. **Too few activities.** Four game types (one gated on audio) — users tire immediately. CST varies activity types across sessions: word games, orientation, opinion prompts, music, reminiscence.

**The blue-ocean spine of V2:** the two-way memory loop. Story prompts inside always-win play capture the patient's voice; her recorded stories flow back to the family as Memory Moments. No competitor can copy this: Lumosity has no personal content, GreyMatters has no interaction to harvest, Joygage has generic content.

## 1. Story Moments (patient side)

A new `story-moment` activity type flowing through the existing pack → session plan → component pipeline.

- **Placement:** a story moment always follows a recognition game featuring the same person (research's "on-ramp": recognition scaffolds narrative). Never first in a session.
- **Prompts are opinions, never recall tests.** Deterministic templates from media tags:
  - "What do you love about {name}?"
  - "This looks like a happy day. What do you think was happening?"
  - "What would you like to tell {name} right now?"
  - Era-flavored: "Does this remind you of the {era}? What was that time like?"
- **UI:** her photo fills the screen; the Supertonic voice speaks the prompt; one giant "Tell me" button starts recording (MediaRecorder → IndexedDB), with a warm pulsing recording indicator and a big "Done" button.
- **Always-win, absolutely:** a "Let's do something else" skip and plain silence both end in praise and a star. Auto-wrap after ~45s of recording or ~20s of pre-record inaction: "That's alright. Just looking together is lovely." Silence is never failure.
- **Mic unavailable/denied/consent off:** story moments silently drop from the session plan. Never an error, never a prompt to fix settings in the patient UI.

## 2. Memory Moments (caregiver side)

- Dashboard gains a **Moments feed**: photo thumbnail, prompt text, date, audio player — her voice telling the story. Copy is celebratory: "She told a story about Rose on Tuesday — listen."
- Moments are **deletable** (trash affordance per moment; deletion also removes the IndexedDB blob).
- **Consent gate:** recording requires a one-time caregiver consent screen (same opt-in ethics as the facial-analysis rule in the V1 ethics docs): voice stored only on this device, deletable anytime, framed with patient assent ("Tell your loved one their stories are being saved for the family"). Until consented, no story moments appear in sessions. Toggleable off later in /care.

## 3. New game types (variety)

All recognition-only, no typing, 1–2 taps, always-win by construction, buildable local-first, following the established game-shell pattern (timer/praise/redirect/star/fatigue-cap/GameProps).

| Game | Mechanic | Always-win path | Content source |
| --- | --- | --- | --- |
| **This or That** | Two big images, "Which do you like better?" | No wrong answer exists — every tap praised | Bundled illustrated SVG pairs (~12 pairs: foods, places, activities), same style as sample-family portraits |
| **Memory Pairs** | Flip-match, 4 cards (6 at adaptive high) | Auto-settle reveals all matches after 8 flips without completion | Family photos (duplicated pairs) |
| **Finish the Saying** | Proverb/lyric with tap-to-complete (2–3 options) | 2-miss redirect → highlight → next tap wins | Bundled bank (~30 era-appropriate proverbs/sayings) |
| **Season Sense** | "It's {month}. Which of these feels like {season} to you?" — 4 seasonal images | Framed as opinion — any tap praised, seasonal image confirmed warmly | Bundled seasonal SVGs; current date from device |
| **Crossword Lite** | Small crossword grid (3–4 intersecting words, all pre-filled except one slot); clue spoken + shown; tap one of 2–3 word choices to fill it | 2-miss redirect → highlight correct choice → next tap wins | Bundled bank (~15 mini-puzzles from era words: kitchen, garden, music, family terms) |
| **Word Search Lite** | 6×6 letter grid; one familiar word at a time, shown + spoken; tap anywhere on the hidden word's placement to reveal it | Single generous tap target (whole word span); after 2 misses the word shimmers; next tap wins | Bundled word list (era-familiar nouns) + family first names |

Preference taps from This or That are logged (`{pairId, choice, at}`) and surfaced on the dashboard as gentle insights ("She picked the beach every time 🌊").

## 4. Session rotator (anti-repetition)

- `buildSessionPlan(pack, sessionCount, options)` becomes a deterministic **rotator**: seeded by `sessionCount` (number of sessions already recorded), it draws a varied lineup so consecutive sessions never share the same game sequence.
- **Session shape (CST arc):** warm-up greeting → 3–4 activities (≥1 from the new roster, mixed with V1 games) → story moment placed after a recognition game of the same person (when consented + mic available) → closing reflection ("What a lovely visit…") .
- **Mix ratio:** 60–70% recognition, 30–40% narrative/opinion (story moment + This or That count as narrative/opinion).
- Rotation, not randomness: pure function of (pack, sessionCount) — testable, reproducible, no Math.random.
- Adaptive difficulty continues to apply per-game (option counts, pair counts).

## 5. Data model changes

- `GameType` union += `"this-or-that" | "memory-pairs" | "finish-saying" | "season-sense" | "crossword-lite" | "word-search" | "story-moment"`.
- New `Moment { id, sessionId, mediaId, promptText, audioRef, durationMs, createdAt }`; `AppState.moments: Moment[]`.
- New `PreferenceTap { pairId, choice, at }`; `AppState.preferences: PreferenceTap[]`.
- `AppState.settings: { storyMomentsConsented: boolean }` (default false).
- Monotonic progress guarantees untouched: stars/tree only ever increase; story moments and preference taps never subtract anything.
- Storage versioning: existing `memoryspark.v1` key migrates in place by defaulting new arrays/settings when absent (loadState fills missing fields).

## 6. Voice (TTS)

- All new patient-facing lines (prompts for new games, story-moment templates for sample-family names, recording flow lines, closing reflection) are added to `scripts/generate-tts.mjs` and pre-rendered at 1.5× in Supertonic M5.
- Caregiver-uploaded custom names keep the established name-free fallback pattern ("What do you love about this person?" etc.). Never the browser's synthetic voice.

## 7. Error handling

- Mic permission denied / MediaRecorder unsupported → story moments dropped from plan silently.
- Recording blob save failure → moment discarded, praise still given (patient never sees storage errors).
- IndexedDB quota → same in-memory session fallback posture as V1.
- Missing bundled content (proverb bank, season SVGs) is impossible-by-construction: bundled at build time and unit-tested present.

## 8. Testing

- **Unit (Vitest):** rotator determinism + non-repetition across consecutive sessionCounts + mix-ratio bounds + story-after-recognition ordering + mic-absent/consent-off fallback; moment/preference storage round-trip and deletion; migration of pre-V2 stored state; proverb/pair bank integrity; monotonicity regression suite still green.
- **Browser E2E:** record → moment appears in dashboard → plays back → survives reload → delete removes it; skip and silence paths end in praise + star; consent-off session contains no story prompts; two consecutive sessions show different game lineups.

## Non-goals (V2)

- Cloud transcription/AI summaries of moments (future option, breaks local-first).
- Family co-play mode, recorded family voices as praise (phase 3 candidate).
- Licensed era music for Song Match (still user-uploaded audio only).
- Sharing/exporting moments off-device.
