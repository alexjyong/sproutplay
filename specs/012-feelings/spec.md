# Feature Specification: Feelings

**Feature Branch**: `012-feelings`
**Created**: 2026-12-21
**Status**: Implemented (this branch)
**Input**: "Feelings for one [slot]. take another look at gcompris, what else
could we do? i want this to be educational" — Feelings chosen for the slot;
this spec covers it. GCompris research for the following slot is summarised
in the final implementation report / branch discussions.

## Overview

Feelings is a social-emotional learning (SEL) mini-app for ages 3–6: the
child hears a short everyday situation about a character ("Sam…"), then
taps the face that shows how Sam feels. Nothing else in SproutPlay covers
emotion recognition — ABC covers letters/words, Rhyme Match covers sounds,
Tracer covers forms. Naming feelings in yourself and others is a
foundational preschool SEL skill and a prerequisite for empathy and
conflict resolution.

Listening-first, like Rhyme Match: scenarios are spoken by TTS and shown
as a picture + short written text for emergent readers/adults. One tap per
decision, no reading required, no fail state.

## Core mechanic

1. A **scenario card** is presented (big emoji + short text). TTS speaks
   the scenario, then asks: *"How does Sam feel?"*
2. The child sees **face cards** (3 on Easy, 4 on Medium/Hard): big emoji
   face + feeling word label. Exactly one matches the scenario.
3. **Correct tap**: card pops, happy chime, TTS: *"Yes! Sam feels sad."*
   The round advances **only after the praise finishes speaking**
   (minimum 1s beat, 4s cap — the Rhyme Match wait-for-speech pattern).
4. **Wrong tap**: gentle shake, soft tone, TTS names the tapped face and
   repeats the scenario + question. Unlimited retries, no penalty.
5. Tapping the **scenario card** replays just the scenario text.
6. A set of correct answers (3 Easy / 5 Medium / 5 Hard) triggers the
   standard celebration overlay with a spoken count.

## User Stories

### US1 — Match the feeling (P1, MVP)
Hear "Sam dropped the ice cream. How does Sam feel?", tap 😢 **sad**.
Praise names the feeling. *Testable via `_debug()` + fake-TTS capture.*

### US2 — Wrong taps teach, never punish (P1)
Tap 😊 on a sad scenario → shake, *"Happy. Listen again: Sam dropped the
ice cream. How does Sam feel?"* Round unchanged, progress kept.

### US3 — Growing feeling vocabulary (P2)
Easy: happy/sad/angry. Medium: + scared. Hard: + surprised, with the
correct answer sometimes being surprised (so children can't just cycle
the first three). Difficulty persists in `localStorage`
(`feelings_difficulty`), big-button bar, mid-set switch resets the set.

## Functional Requirements

- **FR-001**: Each round presents one scenario (emoji + text + TTS) and
  3–4 face cards; exactly one face is correct.
- **FR-002**: Correctness is data-driven: each scenario declares its
  primary `feeling`; faces are a fixed vocabulary (happy/sad/angry/
  scared/surprised) with emoji + label. Scenarios may also declare
  `also` — secondary feelings that are equally acceptable (e.g. missing
  the bus can be sad *or* angry) — and taps on any acceptable feeling
  count correct, with praise naming the tapped feeling. Emotions are
  subjective; the game must never mark a defensible feeling wrong.
- **FR-003**: Correct tap → `Sound.match()` + TTS naming the feeling;
  advance to next round **after speech resolves** (min 1s, cap 4s,
  stale-advance guard on round replace — identical pattern to Rhyme
  Match's post-fix logic).
- **FR-004**: Wrong tap → shake + soft tone + TTS naming the tapped face
  and repeating scenario + question. No lockout beyond the shake; the
  child may tap again immediately.
- **FR-005**: Scenario-card tap replays **only** the scenario text
  (the question is already on screen — same lesson as Rhyme replay).
- **FR-006**: All delayed speech goes through a single cancellable
  announce timer, cleared on new round / difficulty switch.
- **FR-007**: Difficulty controls face count, feeling pool, and set
  size; persisted via `sproutplay_settings.feelings_difficulty`.
- **FR-008**: Set completion → standard celebration overlay + spoken
  count ("You found 3 feelings!"), Play Again / Back to Hub.
- **FR-009**: No reading required; every face and scenario is spoken;
  buttons carry word `aria-label`s; targets ≥48dp.
- **FR-010**: In-flow flex header with safe-area padding (never fixed
  + magic margin — see Tracer header fix).
- **FR-011**: Back navigation via header button + `mini-app-back.js`.
- **FR-013**: Story order is a shuffled deck: every scenario in the
  difficulty pool appears exactly once in random order before any
  repeat, the deck persists across sets, reshuffles only when
  exhausted, and never deals the previous story first after a
  reshuffle. (Independent random picks caused back-to-back repeats
  across set boundaries during device play.)
- **FR-012**: Staged reveal — after the spoken story + question, face
  cards appear one at a time, each named aloud as it pops in; input
  stays locked until all have appeared, so tapping can't skip the
  listening. (Added after device playtest: children were tapping
  answers before taking the story in.)

## Data model

`app/www/js/feelings/data.js` exposes `FeelingsData`:

- **Face**: `{ id: 'happy', label: 'happy', emoji: '😊' }` — five faces:
  happy 😊, sad 😢, angry 😠, scared 😨, surprised 😲.
- **Scenario**: `{ text: 'Sam dropped the ice cream!', emoji: '🍦',
  feeling: 'sad' }` — 47 scenarios (happy 10, sad 10, angry 9, scared 9,
  surprised 9), each with a distinct *event* emoji (never the answer
  face itself, so the picture can't give the answer away by matching).
  Optional `also: ['angry']` lists secondary acceptable feelings for
  genuinely dual-valence scenarios.
- **Round**: scenario drawn from the shuffled deck
  (`drawScenario(feelingPool)` — see FR-013); `makeRound` builds the
  correct face + distractors from the pool, choices shuffled. Returns
  `{ scenario, correct, choices }`. (`newRound` remains as the
  stateless random-pick variant.)
- **Difficulty** (in feelings.js): easy `{faces:3, pool:[happy,sad,
  angry], set:3}`, medium `{faces:4, pool:+scared, set:5}`,
  hard `{faces:4, pool:all five, set:5}`.

## Edge cases

- Rapid taps: input locks during the correct-pause; wrong-tap shake is
  CSS-only and re-armable; shared `Sound` guards prevent audio stacking.
- Difficulty switch mid-round: pending announces/pauses cancelled
  (round-ref guard makes stale advances no-ops).
- TTS unavailable / sound off: fully playable visually (labels), same
  as every other mini-app.
- Scenario repeats: excluded within a set; pool resets on Play Again.

## Success criteria

- **SC-001**: Full Easy set completable in-app; exactly one correct face
  per round (generation invariants unit-tested, 1,000 samples).
- **SC-002**: Wrong-first play still completes; target replay available.
- **SC-003**: Praise speech always finishes before the next prompt
  (verified with delayed/hanging fake-TTS in browser tests).
- **SC-004**: No console errors; no stale speech after difficulty switch.

## Implementation notes (plan)

Mirror Rhyme Match's shipped shell: template page, in-flow header,
difficulty bar, scenario card, choice grid, progress dots, celebration;
pure data/generation in `data.js` (Node-testable), game/TTS in
`feelings.js`. Files: `app/www/feelings/index.html`,
`app/www/css/feelings.css`, `app/www/js/feelings/data.js`,
`app/www/js/feelings/feelings.js`, registry entry replacing
`coming-soon-3`, docs in `specs/012-feelings/`.
Test plan: Node invariants → browser fake-TTS flows (wrong/correct/set/
Hard/rapid-switch) + screenshots → `cap sync` + APK + wormhole.
