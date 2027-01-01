# Tasks: Rhyme Match (011-rhyme-match)

- [x] Create branch `011-rhyme-match` from `main`
- [x] Write `spec.md` (stories, FRs, data model, edge cases)
- [x] Write `plan.md` (approach, file map, test plan)
- [x] `app/www/js/rhyme/words.js` — 16 families, `newRound()` generation
- [x] `app/www/rhyme/index.html` — header, difficulty bar, target card, choices, dots, celebration
- [x] `app/www/css/rhyme.css` — theme, cards, pop/shake animations
- [x] `app/www/js/rhyme/rhyme.js` — game flow, TTS, difficulty persistence, `_debug()`
- [x] Register in `registry.js` (replace `coming-soon-2`)
- [x] Node unit tests: data integrity + 1,000× round-generation invariants
- [x] Browser tests: wrong/correct flow, set completion + celebration, Hard mode, rapid-tap adversarial, screenshots
- [x] `cap sync` + `assembleDebug`, wormhole APK to user for device QA
- [x] Commit + push branch
- [x] On-device QA by user (install APK, play, listen for TTS overlap) — passed; follow-ups: wait-for-speech advance, replay speaks just the word
- [x] Staged reveal: choices pop in one at a time, named aloud, input locked until all shown ( Feelings-parity, branch 013)
