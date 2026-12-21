# Plan: Rhyme Match (011-rhyme-match)

## Approach

Mirror the shipped Tracer mini-app's proven patterns, minus canvas:

- **Template-first**: page structure from `app/www/_template/`
  (header flex + static back button override, celebration overlay,
  script order sound.js → mini-app-back.js → app JS).
- **Header in-flow**: `position: static` flex header from day one —
  the fixed-header/safe-area overlap bug (fixed in Tracer) must not
  recur. Safe-area padding stays on the header itself.
- **Data/logic split**: pure content + round generation in `words.js`
  (`RhymeWords`, Node-testable), DOM/TTS/state in `rhyme.js`
  (`RhymeMatch`), following `paths.js`/`tracer.js`.
- **Single cancellable prompt timer** (`scheduleAnnounce`, Tracer's
  post-fix pattern) for every delayed utterance.
- **Shared `Sound`** for everything audio: `speak` (interrupt/dedupe
  guards already in), `flip` on card tap, `match` on correct,
  `celebrate` on set completion. Wrong answers get a soft `tone()`,
  never `noMatch()`.

## Implementation steps

1. `words.js` — 16 rhyme families (~50 words), `newRound()` with
   exclude-list and Hard-mode near-miss preference.
2. `rhyme/index.html` — difficulty bar, target card (replay button),
   choices grid container, progress dots, celebration overlay.
3. `css/rhyme.css` — purple theme gardened from `_template.css` +
   Tracer difficulty bar; card sizes ≥48dp (in practice ~110px),
   `.correct` pop + `.wrong` shake keyframes, 2×2 grid variant for
   4 choices.
4. `rhyme.js` — state machine: idle → round (awaiting tap) → locked
   (correct pause 900ms) → next round or celebration. Difficulty
   load/save (`rhyme_difficulty`), button sync, `_debug()` export.
5. `registry.js` — replace `coming-soon-2` with the real entry
   (keep its `color-3` slot color), `placeholder: false`.

## Test plan

- **Unit (Node)**: load `words.js`; assert family sizes ≥3, word/emoji
  uniqueness, and 1,000× `newRound(3|4)` invariants (choice count,
  unique choices, exactly one correct, correct shares target's family,
  distractors don't, excludes honored).
- **Browser (Chrome, mobile emulation + fake TTS)**:
  - Initial round screenshot; target spoken once.
  - Wrong tap → same round, shake class, single corrective utterance.
  - Correct taps × set size → celebration overlay + screenshot.
  - Hard (4 choices) screenshot; difficulty persists after reload.
  - Adversarial: rapid-fire taps on all cards + mid-round difficulty
    switch → no exceptions, no stale speech after switch, game still
    completable.
- **Build**: `cap sync` + `assembleDebug`; install-test APK via wormhole
  (user device is the final QA, as with Tracer).

## Risks / decisions

- Emoji ambiguity (e.g. mop 🧹): mitigated by the always-visible written
  label, which is also the spoken word.
- TTS pronunciation of family rhymes is en-US-centric; same assumption
  as every other mini-app.
- No streak flame / confetti canvas: progress dots + standard overlay
  are enough; keep scope tight.
