# Feature Specification: Rhyme Match

**Feature Branch**: `011-rhyme-match`
**Created**: 2026-12-19
**Status**: Implemented (this branch)
**Input**: "Do rhyme match then. Make a branch, spec it out in detail, build, test."

## Overview

Rhyme Match is a listening-first mini-app for ages 3–5 that teaches **rhyming** —
the ability to hear that two words sound alike at the end (`cat` / `hat`).
Phonological awareness (rhyme detection in particular) is one of the strongest
known predictors of later reading success, and it is the one pre-literacy skill
SproutPlay does not yet cover: ABC teaches letter names/sounds and word
meanings, Tracer teaches letter/number forms, but nothing trains *listening*
to word endings.

The child does not need to read: every word is spoken aloud by TTS and shown
as a picture (emoji) with its written label underneath for emergent readers
and supervising adults. The core loop is one tap per decision.

## Core mechanic

1. A **target word** is presented: big picture card + written word. TTS says
   it, then prompts: *"Find the word that rhymes with cat!"*
2. The child sees **3 choice cards** (4 on Hard): big emoji + written word.
   Exactly one rhymes with the target.
3. **Correct tap**: card pops green, happy chime (`Sound.match()`), TTS:
   *"Yes! Cat rhymes with hat!"* Input locks ~0.9s, next round begins.
4. **Wrong tap**: card shakes gently, soft boop (no harsh fail sound), TTS:
   *"Dog. Listen again: cat… try again!"* The round does not advance;
   unlimited retries, no lives, no score penalty, streak never broken.
5. Tapping the **target card** at any time replays the word + prompt.
6. After a set of rounds (3 Easy / 5 Medium / 5 Hard correct answers) the
   standard celebration overlay appears with TTS praise and a count
   ("You found 3 rhymes!"). Play Again starts a fresh set.

## User Stories

### US1 — Hear it and tap the rhyme (P1, MVP)
A 3-year-old hears "cat", sees cat/hat/dog picture cards, taps **hat**.
Success is immediate, spoken, and celebrated per-round (chime + praise line
naming both words). *Independently testable: load app, tap the correct card
(harness reads it from `_debug`), round advances, chime + praise occur.*

### US2 — Wrong taps are safe and teach (P1)
A child taps a non-rhyming card. The game names what they tapped, repeats
the target ("Listen again: cat"), and invites another try. No buzzer, no
progress loss, no round reset. *Testable: tap a wrong card, assert same
target/round, progress dots unchanged, no celebration.*

### US3 — Difficulty growth (P2)
Easy: 3 choices, everyday CVC families (`-at`, `-og`, `-un`…), set of 3.
Medium: 3 choices, set of 5, wider family pool.
Hard: 4 choices, set of 5, and at least one *near-miss* distractor when
available (shares the target's first letter, keeping the listening honest).
Difficulty is chosen with the standard big-button bar, persists in
`localStorage` (`rhyme_difficulty` in `sproutplay_settings`), and switching
mid-set resets the set (same pattern as Tracer mode switches).

### US4 — Hear it again (P2)
Pre-readers who missed the prompt (or tapped a wrong card) can re-hear the
target by tapping the big target card, or by tapping any choice card
(wrong-tap feedback repeats the target). Audio is the interface; there is
no way to get stuck without audio.

## Functional Requirements

- **FR-001**: Each round presents one target word (picture + label + TTS)
  and N choice cards (picture + label), exactly one of which rhymes.
- **FR-002**: Correctness is defined by word **family** (shared rime), never
  by string suffix matching at runtime — the data model groups words into
  rhyme families explicitly.
- **FR-003**: Correct tap → `Sound.match()` + single TTS utterance naming
  both words ("Yes! Cat rhymes with hat!"), input locks briefly, then the
  next round. Round targets do not repeat within a set.
- **FR-004**: Wrong tap → gentle shake + soft sound + single TTS utterance
  naming the tapped word and repeating the target. Unlimited retries.
- **FR-005**: Tapping the target card replays `<word>` + the prompt.
  All TTS goes through the shared `Sound.speak()` (which now interrupts,
  dedupes, and never overlaps — see sound.js guards).
- **FR-006**: Pending spoken prompts are cancellable: a single
  `scheduleAnnounce` timer (Tracer pattern) is cleared on new round /
  difficulty switch, so stale prompts never speak.
- **FR-007**: Difficulty (Easy/Medium/Hard) controls choice count and set
  size; persisted across sessions via `sproutplay_settings`.
- **FR-008**: Set completion shows the standard celebration overlay
  (emoji, praise phrase, dynamic count message, Play Again + Back to Hub)
  with `Sound.celebrate()` + TTS praise.
- **FR-009**: No reading required to play: every meaningful word is spoken;
  written labels are supplementary. All interactive elements are real
  `<button>`s with ≥48dp targets and spoken-word `aria-label`s.
- **FR-010**: Header is **in-flow** (static flex, template pattern) with
  safe-area top padding — never `position:fixed` with a magic margin
  (the overlap bug fixed in Tracer must not be reintroduced).
- **FR-011**: Hardware/Android back and the header back button return to
  the hub (`mini-app-back.js` + `rhyme-back`).
- **FR-012**: Staged reveal — after the spoken target prompt, choice
  cards appear one at a time, each named aloud as it pops in; input
  stays locked until all have appeared, so tapping can't skip the
  listening. (Same pattern added to Feelings after device play.)

## Data model

`app/www/js/rhyme/words.js` exposes `RhymeWords`:

- **Family**: `{ id: 'at', words: [{ word: 'cat', emoji: '🐱' }, …] }` —
  words in a family rhyme with each other (perfect rhymes preferred;
  a family's words share the rime sound).
- **Round** (generated by `RhymeWords.newRound(choiceCount, excludeTargets)`):
  `{ target, correct, choices[] }` where `correct` is a *different* member
  of the target's family, `choices` = correct + (choiceCount−1)
  distractors from *other* families, shuffled. Excluded targets are not
  chosen as `target` (set-level no-repeat).
- Content: 16 families, ~50 words, concrete preschool vocabulary:
  at, og, un, ake, ee, ay, ig, op, ox, ed, am, en, ight, oon, eam, ail.
  Every word is unique across families, lowercase a–z, and has an emoji
  that evokes it; the written label under each picture is the spoken word,
  so minor picture ambiguity (mop/broom) is covered by the label + adult.
- **Difficulty config** (in rhyme.js):
  `easy {choices:3, setSize:3}`, `medium {choices:3, setSize:5}`,
  `hard {choices:4, setSize:5}`.

## Edge cases

- **Rapid taps**: input locks during the correct-answer celebration pause;
  wrong-card shakes are CSS-only and re-tappable; `Sound` guards prevent
  audio stacking. Difficulty switch mid-round cancels pending prompts
  and starts a fresh set.
- **TTS unavailable** (desktop browser / plugin missing): game remains
  fully playable visually; `Sound.speak` no-ops with a warning, matching
  every other mini-app.
- **Sound disabled in Settings**: `Sound.isEnabled()` gates all audio via
  the shared module; gameplay unaffected.
- **Pool exhaustion**: targets repeat only after the used-set resets on
  Play Again / difficulty change; `newRound` ignores excludes if the pool
  would empty.
- **Duplicate emoji across families** would confuse picture matching, so
  the data test asserts emoji uniqueness per word meaning where the same
  glyph would name two different spoken words in one round's choices —
  generation samples distractors from other families, and content avoids
  reusing an emoji for two different words entirely.

## Success criteria

- **SC-001**: A child (or harness) can complete a full Easy set in-app with
  no dead ends: every round is winnable by exactly one card.
- **SC-002**: Wrong-first play still completes the round eventually —
  unlimited retries, target repeatable on demand.
- **SC-003**: No console errors; no overlapping/stale speech (verified with
  fake-TTS call capture in browser tests).
- **SC-004**: Round generation invariants hold over ≥1,000 samples
  (unit-tested in Node): choice counts, uniqueness, correct-in-family,
  distractors out-of-family, exclude-list honored.
- **SC-005**: Loads and is playable within ~1s of hub tap on device-class
  hardware (static files, no network, no build step beyond `cap sync`).

## Assumptions

- Ages 3–5 (primary), extendable to 2 (Easy + adult) and 6 (Hard).
- TTS accent en-US via shared Sound module; rhyme families chosen for
  en-US pronunciation.
- Emoji rendering available in Android WebView (system emoji font);
  labels carry the word itself regardless.
- No accounts, no server, no analytics; progress lives only in the
  session + persisted difficulty preference.

## File map

| File | Purpose |
|---|---|
| `app/www/rhyme/index.html` | Page: in-flow header, difficulty bar, target card, choices grid, progress dots, celebration overlay |
| `app/www/css/rhyme.css` | Theme (purple), cards, shake/pop animations, celebration (template base) |
| `app/www/js/rhyme/words.js` | `RhymeWords` data + pure round generation |
| `app/www/js/rhyme/rhyme.js` | `RhymeMatch` game logic, TTS flow, `_debug()` for tests |
| `app/www/js/registry.js` | Replaces `coming-soon-2` placeholder with the real app |
| `specs/011-rhyme-match/` | This spec, `plan.md`, `tasks.md` |
