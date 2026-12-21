/* global RhymeWords, Sound */
/**
 * SproutPlay - Rhyme Match
 * Listening game: hear a word, tap the picture card that rhymes with it.
 * Wrong taps are safe teaching moments (name the tapped word, repeat the
 * target); there is no fail state. See specs/011-rhyme-match/spec.md.
 */

const RhymeMatch = (function () {

    var targetCardEl, targetEmojiEl, targetWordEl, promptTextEl;
    var choicesEl, progressDotsEl;
    var celebrationEl, celebrationTitle, celebrationMsg;
    var playAgainBtn, celebrationBack;

    var currentDifficulty = 'easy';
    var currentRound = null;      // { familyId, target, correct, choices }
    var correctCount = 0;
    var usedTargets = [];
    var locked = false;
    var celebrating = false;
    var announceTimer = null;
    var pauseTimer = null;
    var celebrationTimer = null;

    var DIFFICULTY_CONFIG = {
        'easy':   { choices: 3, setSize: 3 },
        'medium': { choices: 3, setSize: 5 },
        'hard':   { choices: 4, setSize: 5 }
    };

    var PRAISE_PHRASES = [
        'Great rhyming!',
        'Super listening!',
        'You did it!',
        'Wonderful!',
        'Awesome sounds!',
        'Fantastic!',
        'Well done!'
    ];

    function getConfig() {
        return DIFFICULTY_CONFIG[currentDifficulty] || DIFFICULTY_CONFIG['easy'];
    }

    function capitalize(w) {
        return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    }

    // Spoken prompts are scheduled ahead; keep at most one pending so a
    // difficulty switch or fast completion can't speak a stale prompt.
    function scheduleAnnounce(fn, delay) {
        if (announceTimer) clearTimeout(announceTimer);
        announceTimer = setTimeout(fn, delay);
    }

    function clearTimers() {
        if (announceTimer) { clearTimeout(announceTimer); announceTimer = null; }
        if (pauseTimer) { clearTimeout(pauseTimer); pauseTimer = null; }
        if (celebrationTimer) { clearTimeout(celebrationTimer); celebrationTimer = null; }
    }

    function speakText(text) {
        if (typeof Sound === 'undefined') return;
        Sound.init();
        Sound.speak(text, 0.85);
    }

    function speakPrompt(isReplay) {
        if (!currentRound) return;
        var w = currentRound.target.word;
        if (isReplay) {
            // Replay = just the word; the on-screen prompt says the rest.
            speakText(capitalize(w) + '!');
        } else {
            speakText(capitalize(w) + '! Find the word that rhymes with ' + w + '!');
        }
    }

    function init() {
        targetCardEl = document.getElementById('target-card');
        targetEmojiEl = document.getElementById('target-emoji');
        targetWordEl = document.getElementById('target-word');
        promptTextEl = document.getElementById('prompt-text');
        choicesEl = document.getElementById('choices');
        progressDotsEl = document.getElementById('progress-dots');
        celebrationEl = document.getElementById('celebration');
        celebrationTitle = document.getElementById('celebration-title');
        celebrationMsg = document.getElementById('celebration-msg');
        playAgainBtn = document.getElementById('play-again-btn');
        celebrationBack = document.getElementById('celebration-back');

        var backBtn = document.getElementById('rhyme-back');
        if (backBtn) backBtn.addEventListener('click', goToHub);
        if (celebrationBack) celebrationBack.addEventListener('click', goToHub);
        if (playAgainBtn) playAgainBtn.addEventListener('click', playAgain);
        if (targetCardEl) {
            targetCardEl.addEventListener('click', function () {
                if (celebrating || !currentRound) return;
                if (announceTimer) { clearTimeout(announceTimer); announceTimer = null; }
                speakPrompt(true);
            });
        }

        wireDifficultyButtons();
        loadSettings();
        startSet();
    }

    function wireDifficultyButtons() {
        var btns = document.querySelectorAll('.diff-btn');
        for (var i = 0; i < btns.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    currentDifficulty = btn.getAttribute('data-difficulty');
                    saveSettings();
                    syncDifficultyButtons();
                    startSet();
                });
            })(btns[i]);
        }
    }

    function syncDifficultyButtons() {
        var btns = document.querySelectorAll('.diff-btn');
        for (var i = 0; i < btns.length; i++) {
            if (btns[i].getAttribute('data-difficulty') === currentDifficulty) {
                btns[i].classList.add('active');
            } else {
                btns[i].classList.remove('active');
            }
        }
    }

    function loadSettings() {
        try {
            var stored = localStorage.getItem('sproutplay_settings');
            if (stored) {
                var parsed = JSON.parse(stored);
                if (parsed.rhyme_difficulty && DIFFICULTY_CONFIG[parsed.rhyme_difficulty]) {
                    currentDifficulty = parsed.rhyme_difficulty;
                }
            }
        } catch (e) {
            console.warn('RhymeMatch: Failed to load settings', e);
        }
        syncDifficultyButtons();
    }

    function saveSettings() {
        try {
            var stored = localStorage.getItem('sproutplay_settings');
            var settings = stored ? JSON.parse(stored) : {};
            settings.rhyme_difficulty = currentDifficulty;
            localStorage.setItem('sproutplay_settings', JSON.stringify(settings));
        } catch (e) {
            console.warn('RhymeMatch: Failed to save settings', e);
        }
    }

    function startSet() {
        clearTimers();
        hideCelebration();
        celebrating = false;
        locked = false;
        correctCount = 0;
        usedTargets = [];
        renderProgressDots();
        nextRound();
    }

    function nextRound() {
        var config = getConfig();
        currentRound = RhymeWords.newRound(config.choices, usedTargets);
        usedTargets.push(currentRound.target.word);
        locked = false;
        renderTarget();
        renderChoices();
        scheduleAnnounce(function () { speakPrompt(false); }, 350);
    }

    function renderTarget() {
        if (!currentRound) return;
        targetEmojiEl.textContent = currentRound.target.emoji;
        targetWordEl.textContent = currentRound.target.word;
        promptTextEl.textContent = 'Find the word that rhymes with ' + currentRound.target.word + '!';
        targetCardEl.setAttribute('aria-label', 'Hear the word ' + currentRound.target.word + ' again');
    }

    function renderChoices() {
        choicesEl.innerHTML = '';
        choicesEl.classList.toggle('choices-4', currentRound.choices.length === 4);
        choicesEl.classList.remove('locked');

        currentRound.choices.forEach(function (choice) {
            var btn = document.createElement('button');
            btn.className = 'choice-card';
            btn.setAttribute('aria-label', choice.word);

            var emojiSpan = document.createElement('span');
            emojiSpan.className = 'choice-emoji';
            emojiSpan.textContent = choice.emoji;

            var wordSpan = document.createElement('span');
            wordSpan.className = 'choice-word';
            wordSpan.textContent = choice.word;

            btn.appendChild(emojiSpan);
            btn.appendChild(wordSpan);
            btn.addEventListener('click', function () { handleChoiceTap(choice, btn); });
            choicesEl.appendChild(btn);
        });
    }

    function renderProgressDots() {
        progressDotsEl.innerHTML = '';
        var setSize = getConfig().setSize;
        for (var i = 0; i < setSize; i++) {
            var dot = document.createElement('span');
            dot.className = i < correctCount ? 'dot filled' : 'dot';
            progressDotsEl.appendChild(dot);
        }
    }

    function handleChoiceTap(choice, btn) {
        if (locked || celebrating || !currentRound) return;
        // A tap supersedes the pending round prompt (it may not have
        // fired yet on a fast tap); cancel it so it can't speak stale.
        if (announceTimer) { clearTimeout(announceTimer); announceTimer = null; }
        if (typeof Sound !== 'undefined') {
            Sound.init();
            Sound.flip();
        }

        if (choice.word === currentRound.correct.word) {
            locked = true;
            choicesEl.classList.add('locked');
            btn.classList.add('correct');
            correctCount++;
            renderProgressDots();
            var roundRef = currentRound;
            var tapAt = Date.now();
            var speechDone = Promise.resolve();
            if (typeof Sound !== 'undefined') {
                Sound.match();
                speechDone = Sound.speak('Yes! ' + capitalize(currentRound.target.word) +
                    ' rhymes with ' + capitalize(currentRound.correct.word) + '!', 0.85) || speechDone;
            }
            // Advance only once the praise has finished speaking (the
            // previous fixed 1s pause cut long utterances off mid-word),
            // subject to a minimum beat and a hard cap if TTS never
            // resolves. The roundRef guard makes a pending advance a
            // no-op if the round was replaced meanwhile (difficulty switch).
            var advanced = false;
            var advance = function () {
                if (advanced || currentRound !== roundRef) return;
                advanced = true;
                if (pauseTimer) { clearTimeout(pauseTimer); pauseTimer = null; }
                if (correctCount >= getConfig().setSize) {
                    showCelebration();
                } else {
                    nextRound();
                }
            };
            pauseTimer = setTimeout(advance, 4000);
            Promise.resolve(speechDone).then(function () {
                if (advanced) return;
                var remaining = 1000 - (Date.now() - tapAt);
                if (remaining <= 0) {
                    advance();
                } else {
                    if (pauseTimer) clearTimeout(pauseTimer);
                    pauseTimer = setTimeout(advance, remaining);
                }
            }).catch(function () {});
        } else {
            btn.classList.remove('wrong');
            void btn.offsetWidth; // restart shake animation on repeat taps
            btn.classList.add('wrong');
            setTimeout(function () { btn.classList.remove('wrong'); }, 450);
            if (typeof Sound !== 'undefined') {
                Sound.tone(300, 120, 'sine', 0.15);
                Sound.speak(capitalize(choice.word) + '. Listen again: ' +
                    currentRound.target.word + '. Try again!', 0.85);
            }
        }
    }

    function showCelebration() {
        if (!celebrationEl || celebrating) return;
        celebrating = true;

        var phrase = PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
        celebrationTitle.textContent = phrase;
        var msg = 'You found ' + correctCount + (correctCount === 1 ? ' rhyme!' : ' rhymes!');
        celebrationMsg.textContent = msg;
        celebrationEl.style.display = 'flex';

        if (typeof Sound !== 'undefined') {
            Sound.celebrate();
            Sound.speak(phrase + ' ' + msg, 0.85);
        }
    }

    function hideCelebration() {
        if (celebrationEl) celebrationEl.style.display = 'none';
    }

    function playAgain() {
        startSet();
    }

    function goToHub() {
        clearTimers();
        saveSettings();
        window.location.href = '../index.html';
    }

    return {
        init: init,
        _debug: function () {
            return {
                targetWord: currentRound ? currentRound.target.word : null,
                correctWord: currentRound ? currentRound.correct.word : null,
                choices: currentRound ? currentRound.choices.map(function (c) { return c.word; }) : [],
                familyId: currentRound ? currentRound.familyId : null,
                correctCount: correctCount,
                setSize: getConfig().setSize,
                difficulty: currentDifficulty,
                locked: locked,
                celebrating: celebrating
            };
        }
    };

})();

document.addEventListener('DOMContentLoaded', RhymeMatch.init);
