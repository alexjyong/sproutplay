# Tasks: Feelings (012-feelings)

- [x] Create branch `012-feelings` from `main`
- [x] Research GCompris catalogue for future educational slots
- [x] Write `spec.md` (stories, FRs, data model, edge cases, plan)
- [x] `app/www/js/feelings/data.js` — 5 faces, 47 scenarios, `newRound()`
- [x] `app/www/feelings/index.html` — header, difficulty bar, scenario card, choices, dots, celebration
- [x] `app/www/css/feelings.css` — theme, face cards, pop/shake animations
- [x] `app/www/js/feelings/feelings.js` — game flow, TTS (wait-for-speech advance), difficulty persistence, `_debug()`
- [x] Register in `registry.js` (replace `coming-soon-3`)
- [x] Node unit tests: data integrity + 1,000× round-generation invariants
- [x] Browser tests: wrong/correct flow, delayed-speech wait, set completion + celebration, Hard mode, rapid-tap adversarial, screenshots
- [x] `cap sync` + `assembleDebug`, wormhole APK to user for device QA
- [x] Commit + push branch
- [x] Dual-valence `also` answers + sharpened ambiguous scenarios (device feedback)
- [x] Staged reveal: answers pop in one at a time, named aloud, input locked until all shown (device feedback)
- [x] Deck-based random story order: no repeats until pool exhausted, no immediate repeat across reshuffle (device feedback)
- [ ] On-device QA by user
