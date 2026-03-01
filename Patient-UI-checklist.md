You can think of this as two coordinated products: a “calm, one‑tap” experience for the person with dementia, and a “frictionless, light‑emotional‑load CMS” for the family. Below is a checklist plus wireframe‑level patterns you can translate directly into Next.js.

---

## **Patient UI checklist**

Design for minimal cognitive load, large touch targets, and very explicit “where am I / what happens next?”. Simplicity and personalization are consistently highlighted as core usability attributes for people living with dementia.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

* Typography and contrast

  * Use a single sans‑serif font, avoid mixed typefaces, and keep text short and literal (“Play”, “Stop”, “Home”).\[[alzheimers.org](https://www.alzheimers.org.uk/blog/how-design-website-someone-affected-dementia)\]​

  * Default to large text (roughly 16–20 px body, 24–32 px primary actions) and support zoom up to 200% without layout breaking, mapping to WCAG 1.4.4 Resize Text.abilitynet+1

  * Use high contrast text and UI elements: at least 4.5:1 for normal text and 3:1 for large text (WCAG 1.4.3 and 1.4.11), with plain, non‑patterned backgrounds.smashingmagazine+2

  * Avoid blue for critical state cues or controls (many dementia design guides note blue can be hard to perceive for focus/selection).alzheimers+1

* Layout and navigation

  * Always show a clear “Home” button; do not rely on logo taps, hamburger menus, or hidden navigation.smashingmagazine+1

  * Keep screens shallow: 1–2 primary actions per screen, with clear section breaks and strong headings/borders between groups.alzheimers+1

  * Avoid flows that require remembering earlier steps (no multi‑page wizards that depend on short‑term memory).smashingmagazine+1

* Interaction and feedback

  * Use large tap targets (at least 44×44 px), strong pressed states, and simple one‑tap choices or swipe‑to‑advance where possible.pmc.ncbi.nlm.nih+1

  * Provide immediate, positive feedback: short animations, reassuring phrases (“Nice job\!”, “Let’s try another”) rather than failure language.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  * Support audio prompts and confirmations, as audio assistance is repeatedly valued by people with dementia and caregivers.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

* Error handling and timeouts

  * Avoid destructive actions; when needed, make them reversible with easy “Undo” and no complex confirmation dialogs.pmc.ncbi.nlm.nih+1

  * Do not use hard countdown timers; if you must time out a session, follow WCAG 2.2.1 Timing Adjustable by allowing extension/disable and warning before timeout.boia+2

  * Never clear progress without a clear, simple explanation and a way back to Home.

* Voice and audio

  * Offer optional text‑to‑speech for instructions and content, and keep phrases short and concrete.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  * Support simple voice triggers that map to a single safe action (“Start game”, “Home”), not open‑ended voice search.

  * Ensure audio prompts and alerts are also presented visually for users with hearing loss (WCAG “perceivable” principle).\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

---

## **Caregiver UI checklist**

Caregivers are busy, stressed, and often digitally competent but time‑poor. Sustainable contribution comes from very low friction, visible impact on the patient, and shared ownership across the family.aging.jmir+2

* General UX

  * Optimize for speed: minimal steps per task, strong defaults, auto‑saving, and no long forms.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  * Keep IA simple: “Home, Upload, Library, Sessions, Settings” is often enough; avoid deep nesting.

  * Make “what helps them today?” visible (e.g., “Photos they smiled at most this week”) to reward contributions.pmc.ncbi.nlm.nih+1

* Upload and curation

  * Enable bulk upload from camera roll / desktop drag‑and‑drop, not one‑file‑at‑a‑time.aging.jmir+1

  * Auto‑extract metadata (date, location, faces) and propose smart tags the caregiver can accept with one tap.\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

  * Allow quick, optional notes (“Mom’s 70th birthday”) in one short field instead of complex tagging schemes.pmc.ncbi.nlm.nih+1

* Collaboration and emotional load

  * Show who contributed what and when (“Added by Alex, 2 days ago”) to support shared caregiving and recognition.\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

  * Provide gentle, non‑guilt reminders (“Add 3 new photos for Sunday’s game?”) rather than alarmist language.aging.jmir+1

  * Give simple privacy controls per item (“Visible to patient only / All family”) to reduce anxiety about sharing sensitive content.pmc.ncbi.nlm.nih+1

---

## **Caregiver curator lessons (what sticks vs. gets abandoned)**

Digital reminiscence apps co‑created with people living with dementia and carers show higher engagement when content is personal and the system is easy to adapt over time. Studies of apps like InspireD and GoodTimes highlight that photo/audio libraries curated by families can support relationships and reminiscence, but ongoing use hinges on a few design choices.pmc.ncbi.nlm.nih+2

* What supports sustained contribution

  * Co‑creation and personalization: carers and people with dementia select, store and annotate images, video and audio together; this increases perceived usefulness and emotional value.pmc.ncbi.nlm.nih+1

  * Ease of use over feature richness: simple upload, restore deleted media, automatic backups to cloud services make caregivers more willing to invest time.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC8369094/)\]​

  * Visible social/emotional payoff: family involvement in uploading, sharing and explaining photos fosters collaboration and fun, which motivates continued use.\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

  * Flexible access: carers having their own access to the app to help when the person with dementia has issues increases reliability and reduces abandonment.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC8369094/)\]​

* What drives abandonment

  * Overly generic content or templates that do not feel personal enough to the family or life story.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  * Complex tagging/organization work that feels like extra admin rather than something that immediately benefits the person.aging.jmir+1

  * Rigid flows that do not adapt as dementia progresses, ignoring the need for changing support and simpler interaction over time.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

---

## **Patient home screen pattern**

A good mental model is “single‑purpose remote” rather than “app menu”: big buttons, no hidden layers, and a clear escape to Home.alzheimers+1

* Structure (wireframe‑level)

  1. Top: Large, persistent “Home” label and icon, left‑aligned, with no other global navigation or hamburger.smashingmagazine+1

  2. Center: 2–3 oversized cards (e.g., “Today’s Game”, “Photos”, “Music”), each full‑width with an icon, 2–3 word label, and a simple one‑line description.

  3. Bottom: Fixed footer with two buttons: “Help” (for caregiver/guide) and “End session”, both high contrast and clearly labeled.alzheimers+1

* Behavior and states

  1. Tapping a primary card moves into a single focused activity screen with a large “Back to Home” button always visible in the top left.smashingmagazine+1

  2. No modals for navigation; use full‑screen transitions to keep a strong sense of place.

  3. After inactivity (e.g., 2–3 minutes), gently fade non‑essential UI and show a large “Continue” or auto‑return to Home, avoiding abrupt timeouts.silktide+1

* Session flow

  1. Home shows “Today’s game” highlighted with a subtle halo or “Start here” badge.

  2. Tap “Today’s game” → full‑screen game, first screen is a very short explanation (one sentence \+ optional audio read‑out) and a big “Start” button.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  3. Each step in the game has at most one explicit choice or a simple 2–3 option selection with large tiles.

  4. After a small number of interactions (e.g., 5–7), show a positive end state (“Great session\!”) and two options: “Play again” and “Back to Home”.

  5. At any point, “Home” returns immediately with no “Are you sure?” dialog unless data loss would occur (ideally you auto‑save progress).pmc.ncbi.nlm.nih+1

---

## **Caregiver upload flow pattern**

Treat this like a very lightweight publishing flow: “Select → Tidy → Attach to sessions → Done,” with strong auto‑defaults and minimal required fields.aging.jmir+2

* Flow (wireframe‑level)

  * Entry points: “+ Add media” button on Home and on Library screen; supports camera roll import, camera capture, or drag‑and‑drop on web.

  * Select step: grid of thumbnails with multi‑select; show “Selected N items” and a primary “Next” button.

  * Tidy step:

    * For the batch: one optional text field (“What is this about?”) and one simple mood tag (“Happy / Calm / Family / Places”) using large chips.\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

    * Auto‑populate date/location from EXIF; show them read‑only unless the caregiver wants to edit.\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

  * Attach step: radio or checklist for “Where should this show up?”

    * e.g., “Anytime”, “Only in ‘Family’ games”, “Only in evenings”. Keep this to 2–3 presets, not a rule builder.

  * Confirm step: small summary list with thumbnails and “Will appear in: Daily Photos game, Music & Memories”, plus a big “Save” button.

* UX details

  * Auto‑save drafts so closing the app or receiving a call does not lose progress.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  * Show an immediate payoff: “Added to Sunday’s session” with a “Preview as patient” button that launches the patient‑view carousel for those items.

  * Provide a simple way to fix mistakes later (Library item screen with “Edit notes / Hide from patient / Delete”), including ability to restore deleted media, as seen in InspireD.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC8369094/)\]​

---

## **Remote play / game‑night pattern**

Goal: let remote family actively “be in the room” without overwhelming the person with dementia. Think of it as orchestrated prompts from family, rendered as ultra‑simple interactions for the patient.pmc.ncbi.nlm.nih+2

* Asynchronous “game‑night prep”

  * Caregivers and family join a shared “Upcoming Sessions” screen where they can select a date/time and add items to a “Game Night deck” (photos, songs, prompts).\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

  * Each contribution is one short card: media \+ 1–2 sentence prompt (“Dad, remember this trip to the lake?”), created in under 30 seconds.\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

  * The deck shows contributor avatars and count (“8 cards ready for Friday”), which helps motivate more contributions.\[[aging.jmir](https://aging.jmir.org/2024/1/e49415/)\]​

* Synchronous remote play (live session)

  * Caregiver starts “Game Night” on their device, optionally with integrated or parallel video call.

  * Patient device shows only the current card: one photo or song, giant “Next” and “Back” buttons, and a short prompt read aloud.pmc.ncbi.nlm.nih+1

  * Remote family controls progression (Next / Back / Pause) from their devices; patient only needs to tap “Next” if they want to, or answer very simple questions like “Thumbs up / Not sure”.

  * After the session, caregivers see a very light‑weight summary (“Smiled at 5 cards, reacted most to ‘Trip to lake’”), using simple signals rather than quantitative dashboards.

---

## **Accessibility features for V1**

These map directly onto WCAG 2.2 AA and dementia‑specific digital design guidance.

* Visual and layout

  * Contrast: enforce at least 4.5:1 for body text and 3:1 for large text and UI components (WCAG 1.4.3, 1.4.11), using plain backgrounds and avoiding color‑only state indication.getstark+2

  * Resize: allow text and UI to scale up to 200% without loss of content or functionality (WCAG 1.4.4); test zooming on small and large screens.silktide+2

  * Fonts: single sans‑serif family, generous line‑height and spacing, aligning with dementia‑friendly text recommendations.abilitynet+1

* Interaction behavior

  * Timing: avoid time limits entirely for patient flows; if sessions must time out, provide a clear warning and ability to extend or disable, per WCAG 2.2.1 Timing Adjustable.testparty+2

  * Keyboard and switch: ensure all interactive elements are focusable and operable from keyboard or switch access (WCAG 2.1.1), which benefits users with motor issues.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  * Predictability: keep navigation and component behavior consistent across screens (WCAG 3.2.x) and always show a clear path back to Home.alzheimers+1

* Screen readers and text‑to‑speech

  * Implement accessible labels and roles for all buttons and custom components, and provide meaningful alt text for images per WCAG requirements.abilitynet+1

  * Offer optional text‑to‑speech for instructions, game prompts, and photo captions, as audio support is especially valued in dementia tech usability studies.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

  * Mark non‑essential decorative imagery as hidden from assistive tech to reduce noise.

* Color/contrast presets and difficulty

  * Provide 2–3 visual presets (e.g., “Standard”, “High Contrast Warm”, “High Contrast Cool”) instead of a full color picker, following dementia guidance around high contrast and plain backgrounds.smashingmagazine+1

  * Expose a simple difficulty slider for caregivers (e.g., “Very easy / Easy / Medium”) that maps to fewer choices per screen, slower pacing, and simpler language, reflecting the need for adaptable, personalized support as dementia progresses.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

---

## **Things not to do (opinionated list)**

These are consistently flagged as problematic across dementia design guidance and WCAG‑aligned advice.

* Do not hide navigation in hamburgers, swipe‑only gestures, or logo‑taps; always show explicit Home and Back.alzheimers+1

* Do not split a single conceptual task across multiple screens that require remembering previous choices.smashingmagazine+1

* Do not overlay text on busy images, especially for core instructions; separate image and text on solid backgrounds.abilitynet+1

* Do not rely on color alone (especially blue) to indicate focus, selection, or links; combine color with shape, underlines, or icons.abilitynet+1

* Do not use countdown timers, sudden logouts, or auto‑advancing carousels in patient flows; if time‑based behavior is essential, make it user‑controlled and clearly signposted.boia+2

* Do not present dense dashboards or charts to patients; keep any analytics strictly on the caregiver side, and even there, prefer simple summaries to complex visualizations.\[[pmc.ncbi.nlm.nih](https://pmc.ncbi.nlm.nih.gov/articles/PMC11255540/)\]​

---

If you share a bit about your tech stack and whether sessions are tablet‑first or also TV/web, patterns like the patient home screen and remote play flow can be tightened into component‑level specs (e.g., exact button sizes, breakpoints, ARIA patterns) ready for Next.js.

