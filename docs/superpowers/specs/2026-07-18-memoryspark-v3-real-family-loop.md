# MemorySpark V3 — The Real Family Loop (Case Study Build)

Date: 2026-07-18
Status: Draft — pending operator approval (hard gate: no implementation before approval)
Builds on: V1 local-first demo, V2 memory loop (main @ edc8948, 49/49 tests green)
Grounding: two-pass adversarial audit (2026-07-18, this lane), CST-and-iCST-protocols.md, Patient-UI-checklist.md, gamification/RCT evidence docs, MemorySpark PRD.

## Why V3 (one sentence)

V1/V2 proved the patient loop against a sample family; V3 makes the app real for **one real family** — the operator's mother-in-law (early-onset dementia), her primary caregiver, and her wider family — because the blue ocean (personal media + adaptive dignity + two-way memory loop) is only validated by a family actually living in it.

**This is a case study build, not a mockup.** Every scope decision answers: *does this change her Tuesday?* The PRD's own success metrics apply for the first time: 3+ sessions/week, 1+ family contribution/week, measured, not assumed.

## Binding decisions (recorded with rationale)

1. **Real-family-first.** The app is configured for one named family via a private Family Profile (see below). Once a real profile exists, the bundled sample family is never shown anywhere — dev/test fallback only. Rationale: nobody's mother lights up at a colored circle named Rose.
2. **Privacy architecture: sacred device, locked mailbox.** Her device stays local-first (localStorage + IndexedDB, works offline). Family contribution happens through a **private relay**: a passcode-gated family page on the existing Vercel deployment, media held in a private store, caregiver approves each item before it syncs down to her device. No user accounts, no Clerk, no HIPAA stack — that is company infrastructure; this is a family. Personal data (names, photos, audio, profile) never enters the git repo and is never rendered on any unauthenticated page.
3. **Decline is never displayed to the family.** Dashboard trends show mood, engagement, and "what still sparks" only. The complete observational record is exportable (CSV) for a clinician if the family ever chooses. This preserves the PRD red line ("no performance decline shown") and the honesty constraint: no cognitive claims, no trajectory charts.
4. **Challenge inside the dignity envelope.** Target 70–90% first-try success (per serious-games evidence), achieved with shuffled, position-balanced answers and per-person adaptive difficulty that persists across sessions. The no-failure floor is untouched and inviolable: every path still ends in praise and a star. Signal integrity: every game result is tagged `signalBearing: boolean` — only shuffled recognition games with a wrong-answer possibility count toward recognition insight; always-win narrative games (story-moment, this-or-that) never masquerade as recognition again.
5. **Family voice is the personal voice layer.** Family-recorded clips (praise, photo intros, prompts) replace synthetic TTS for everything personal — this also permanently fixes the production TTS gap (serverless cannot run the local worker; her family's names are currently never spoken on the deployed app). Pre-rendered Supertonic M5 clips remain for generic lines. Personal-name clips, if any are still wanted, are generated on the operator's machine by script and loaded into the private store — never committed.
6. **Era derives from her birth year.** Content banks, era prompts, and music-era defaults are computed from the profile's birth year. Early-onset means her youth is likely the 1970s–90s, not the 1950s; the current banks' hardcoded "1950s–70s adulthood" tuning is replaced by era-parameterized content.

## Family Profile (the intake that makes it hers)

A single JSON seed, filled by the operator, stored gitignored locally and imported on her device during setup (never committed, never fetched from a public URL):

- `patient`: preferred name, birth year, locale.
- `people[]`: name, relation, optional pronunciation note, optional `sensitive` flag (e.g., deceased — soft-blocked from prompts unless explicitly enabled).
- `musicAnchors[]`: favorite artists/songs/genres and era.
- `avoidTopics[]`: caregiver-maintained blacklist.
- `caregiver`: name (for dashboard framing), device type (tablet target).
- `familyPasscode`: shared secret for the contribution page.

The `/care` dashboard gains a guided first-run: import profile → bulk-add her first photos (multi-select) → record one family voice note → preview as patient. Under ten minutes to a real first session.

## Workstream A — Trust repairs (ship first; the app must be safe to hand to her even before the loop lands)

1. **A way out, always.** Persistent, calm Home/"All done" affordance on every patient screen; tapping it ends warmly (praise + stars for whatever was completed). No dead ends (own checklist, WCAG 2.2.1).
2. **Patience rework.** Replace the session-cumulative 2×20s ceiling with per-activity grace: gentle re-prompt, then a soft "Shall we look at another?" — wind-down only on repeated disengagement across activities, never from two ordinary pauses. Inactivity fades to a large "Continue" per the checklist pattern; never hard-terminates.
3. **Shuffle + position balance** for all recognition choices (deterministic from sessionCount + gameIndex — testable, no Math.random).
4. **Faces never cropped.** `object-contain` (or smart aspect handling) in every game surface; PicturePuzzle quadrants derive from the actual image box.
5. **Upload integrity.** MIME/type validation on both picker and drag-drop paths; person selection via picker (typed names no longer silently fork identities); clear inline error for unsupported files. Video accepted (Workstream B), not mangled into `kind:"photo"`.
6. **Consent honesty.** Turning story consent off keeps existing moments visible in a review-and-delete state ("Recording is off. Her saved stories:") — the consent screen's "delete anytime" promise becomes true.
7. **Copy of care.** Welcome-back-after-gap lines, early-stop dignity lines, and choice-offering lines from the gamification doc's library; greeting varies with time-since-last-session. Replace the 🔥 streak with "played on N days this week" phrasing (own ethics doc).
8. **Debt riding along:** wire memory-pairs into the rotator, drop dead `monthIndex`, locale-aware dates, clear stray timers.

## Workstream B — The Family Loop (the blue-ocean core)

1. **Contribution page** (`/family`): passcode-gated, phone-first, zero-account. Three big actions, each under a minute: send a photo (multi-select), send a short video (≤30s, auto-thumbnail), send a voice note (guided 10–20s: "Say hi, or tell her what this photo is"). Contributor picks their name from the roster ("From Anna").
2. **Private relay.** Contributions land in a private store (server-side, passcode-session-gated API routes; media never publicly addressable). The caregiver's `/care` gains an **approval queue**: approve → item syncs to her device (IndexedDB) on next open; decline → deleted from relay. Her device never trusts unapproved content.
3. **Voice notes triple-dip.** Approved voice clips become: (a) personal praise/intros in sessions ("From Anna: 'Hi Mom! This was our lake trip!'"), (b) story-moment lead-ins, (c) a new **Whose Voice Is This?** recognition game (tap the speaker's photo — the mechanic the RCT evidence explicitly recommends), replacing song-match's fragile exact-string tagging as the primary audio game. Song-match remains for uploaded music via the person picker.
4. **Arrival moments.** New approved media surfaces in her next session with warm framing ("Anna sent you something new") — anticipation, the missing return-loop ingredient.
5. **Caregiver payoff.** After approval: "Will appear in tomorrow's session" + **Preview as patient** (renders the actual game tile with that photo). Contributors see a simple delivered state ("She'll see this soon 💚") — no session detail leaked, no metrics guilt.
6. **Video first-class.** Approved clips play full-frame `object-contain` in: a lean-back **Watch Together** moment (zero-tap), and story-moments over video. No complex video games in V3.

## Workstream C — The Return Loop (why she comes back)

1. **Choice at the door.** Two big cards to start: e.g., "Music Time" / "Photo Time" (person-centredness; cheapest autonomy feature in the corpus).
2. **Episode packs.** Media clusters into themed packs (caregiver assigns theme at approval: "The Lake House," "Grandkids") replacing first-4-by-id selection; home screen previews tonight's pack; new packs introduced with a one-line spoken framing.
3. **Era on-ramp content**, birth-year derived: era music moments (from `musicAnchors` + uploaded songs), era-flavored banks; early sessions blend era-generic warm-ups with family media per CST guidance (never cold-dropping the most emotionally charged content first).
4. **Lean-back moment.** Song + slow photo drift (RFMT pattern: music as anchor, associative images), usable on low-energy days; also the **comfort closer** — every session ends with a favorite song over gentle photos.
5. **Personalized crossword** (stretch, keep if timeline holds): grids built from roster names, her places, era words — the strongest task-type evidence in the corpus (semantically rich, personally meaningful language tasks) pointed at actual personal content.

## Workstream D — Honest Signal (small, never grand)

1. **Mood taps.** Optional 3-face pre/post check (caregiver- or patient-tapped, skippable, never blocking). The most defensible longitudinal chart the evidence permits: "sessions usually leave her better than they found her."
2. **Event integrity.** `signalBearing` tagging per decision 4; per-person adaptive state persisted; response latency recorded on recognition taps.
3. **Narrative output.** Story-moment duration, initiative (spoke before prompt ended), skip rate — the signal no tap-position artifact can fake.
4. **"Her month" view** on `/care`: week-by-week mood, engagement, narrative activity, and "what still sparks" (people/songs/photos ranked by positive response) — celebratory framing, no decline display, plain language, no clinical vocabulary.
5. **Distress guardrails.** "Something else, please" always available in-session (swaps to neutral/comfort content and soft-logs the skip); `sensitive` flags respected; repeated skips down-rank similar items.
6. **Export.** One-tap CSV of the observational record (sessions, mood taps, engagement events), explicitly labeled observational — for the family to bring to an appointment, never to interpret.

## Data model & storage (delta)

- `FamilyProfile` (new, device + relay, never repo): as intake above.
- `MediaItem` += `kind: "video"`, `contributorName?`, `packTheme?`, `sensitive?`, `source: "local" | "relay"`.
- `VoiceClip` (new): contributor, purpose (praise | intro | voice-game), mediaRef?, blobRef.
- `GameResult` += `signalBearing`, `latencyMs?`; `SessionResult` += `moodBefore?`, `moodAfter?`.
- `AdaptiveState` becomes per-person and persisted (`adaptiveByPerson`).
- Relay store (server): pending/approved items + passcode session; store choice made in the plan (private blob store behind API routes; media never publicly addressable is the requirement, the vendor is an implementation detail).
- Migration: `memoryspark.v1` key migrates in place (fill-missing pattern as V2).

## Verification bar (binding, from the audit's root-cause lesson)

Every E2E pass uses **messy real-world inputs**: portrait 3:4/9:16 photos, a name spelled two ways, a wrong-file drag, a hesitant user (30s+ pauses), consent toggled mid-lifecycle, a real phone driving `/family`. The sample family proves nothing; it is banned from acceptance testing. Real-mic recording verified on the actual target tablet before the case study starts.

## Case-study definition of done (two weeks from her first session)

1. Family members (≥2 besides the operator) have sent photos/voice notes through `/family` unprompted after a single group-chat link share.
2. She has played ≥3 sessions in one week, at least one started by her request or unprompted return.
3. At least one arrival moment landed ("Anna sent you something new") and at least one family voice clip played in-session.
4. Zero sessions ended by the app against her will (no forced wind-downs from ordinary pauses; exit always available).
5. The caregiver can answer "what still sparks her?" from the dashboard without interpretation help.

If these fail, V3 failed — regardless of tests passing.

## Non-goals (V3)

- Live/synchronous Game Night (deck + remote control) — grafts onto the relay later.
- Facial/affect analysis (PRD ethics posture unchanged: off by default, not in V3 at all).
- Spaced-repetition scheduling engine; era public-domain content packs beyond what `musicAnchors` + uploads provide.
- Clinician-facing report polish (CSV only), multi-patient, accounts/auth infrastructure, monetization, HIPAA compliance work, native wrappers.
- Cloud AI of any kind on her media (no auto-tagging, no transcription in V3).

## Testing

- Unit: shuffle determinism + position balance; signal-tagging rules; per-person adaptive persistence + migration; relay approval state machine; profile-driven era derivation; pack theming; monotonic progress regression suite stays green.
- E2E (per verification bar): full family loop phone→relay→approval→device→session arrival; exit-anytime from every game; patience rework under real hesitation; video watch-together; consent review flow; voice-note triple-use; mood taps → "her month" view.
- Standing rule: any guarantee claimed in this spec gets verified with real media on the target device class before the case study begins.
