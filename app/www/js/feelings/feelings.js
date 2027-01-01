/* global FeelingsData, Sound */
/**
 * SproutPlay - Feelings
 * SEL listening game: hear a short situation about Sam, tap the face that
 * shows how Sam feels. Wrong taps teach (name the face, repeat the story);
 * there is no fail state. Round advances only after praise speech ends.
 * See specs/012-feelings/spec.md.
 */

const FeelingsGame = (function () {

    var scenarioCardEl, scenarioEmojiEl, scenarioTextEl, promptTextEl;
    var choicesEl, progressDotsEl;
    var celebrationEl, celebrationTitle, celebrationMsg;
    var playAgainBtn, celebrationBack;

    var currentDifficulty = 'easy';
    var currentRound = null;      // { scenario, correct, choices }
    var correctCount = 0;
    var locked = false;
    var celebrating = false;
    var pauseTimer = null;
    var celebrationTimer = null;

    var DIFFICULTY_CONFIG = {
        'easy':   { faces: 3, pool: ['happy', 'sad', 'angry'], setSize: 3 },
        'medium': { faces: 4, pool: ['happy', 'sad', 'angry', 'scared'], setSize: 5 },
        'hard':   { faces: 4, pool: ['happy', 'sad', 'angry', 'scared', 'surprised'], setSize: 5 }
    };

    var PRAISE_PHRASES = [
        'Great feeling detective!',
        'Super listening!',
        'You did it!',
        'Wonderful!',
        'Awesome!',
        'Fantastic!',
        'Well done!'
    ];

    function getConfig() {
        return DIFFICULTY_CONFIG[currentDifficulty] || DIFFICULTY_CONFIG['easy'];
    }

    function capitalize(w) {
        return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    }

    function clearTimers() {
        if (pauseTimer) { clearTimeout(pauseTimer); pauseTimer = null; }
        if (celebrationTimer) { clearTimeout(celebrationTimer); celebrationTimer = null; }
    }

    function speakText(text) {
        if (typeof Sound === 'undefined') return Promise.resolve();
        Sound.init();
        return Sound.speak(text, 0.85) || Promise.resolve();
    }

    function speakPrompt() {
        if (!currentRound) return Promise.resolve();
        return speakText(currentRound.scenario.text + ' How does Sam feel?');
    }

    function sleep(ms) {
        return new Promise(function (res) { setTimeout(res, ms); });
    }

    // Await speech, but never longer than capMs (a hung TTS utterance
    // must not stall the staged reveal).
    function awaitSpeech(promise, capMs) {
        return Promise.race([Promise.resolve(promise), sleep(capMs)]);
    }

    function init() {
        scenarioCardEl = document.getElementById('scenario-card');
        scenarioEmojiEl = document.getElementById('scenario-emoji');
        scenarioTextEl = document.getElementById('scenario-text');
        promptTextEl = document.getElementById('prompt-text');
        choicesEl = document.getElementById('choices');
        progressDotsEl = document.getElementById('progress-dots');
        celebrationEl = document.getElementById('celebration');
        celebrationTitle = document.getElementById('celebration-title');
        celebrationMsg = document.getElementById('celebration-msg');
        playAgainBtn = document.getElementById('play-again-btn');
        celebrationBack = document.getElementById('celebration-back');

        var backBtn = document.getElementById('feelings-back');
        if (backBtn) backBtn.addEventListener('click', goToHub);
        if (celebrationBack) celebrationBack.addEventListener('click', goToHub);
        if (playAgainBtn) playAgainBtn.addEventListener('click', playAgain);
        if (scenarioCardEl) {
            scenarioCardEl.addEventListener('click', function () {
                if (celebrating || !currentRound) return;
                // Replay = just the story; the question is on screen.
                speakText(currentRound.scenario.text);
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
                if (parsed.feelings_difficulty && DIFFICULTY_CONFIG[parsed.feelings_difficulty]) {
                    currentDifficulty = parsed.feelings_difficulty;
                }
            }
        } catch (e) {
            console.warn('Feelings: Failed to load settings', e);
        }
        syncDifficultyButtons();
    }

    function saveSettings() {
        try {
            var stored = localStorage.getItem('sproutplay_settings');
            var settings = stored ? JSON.parse(stored) : {};
            settings.feelings_difficulty = currentDifficulty;
            localStorage.setItem('sproutplay_settings', JSON.stringify(settings));
        } catch (e) {
            console.warn('Feelings: Failed to save settings', e);
        }
    }

    function startSet() {
        clearTimers();
        hideCelebration();
        celebrating = false;
        locked = false;
        correctCount = 0;
        renderProgressDots();
        nextRound();
    }

    function nextRound() {
        var config = getConfig();
        // Deck draw: stories appear in shuffled order with no repeats
        // until the pool is exhausted (see FeelingsData.drawScenario).
        var scenario = FeelingsData.drawScenario(config.pool);
        currentRound = FeelingsData.makeRound(scenario, config.faces, config.pool);
        locked = true;
        renderScenario();
        choicesEl.innerHTML = '';
        choicesEl.classList.toggle('choices-4', currentRound.choices.length === 4);
        choicesEl.classList.add('locked');
        playRound(currentRound);
    }

    // Staged reveal: story first, then each answer pops up one at a time
    // and is named aloud, so children take the story in before choosing
    // (rapid tapping can't skip the listening). Input stays locked
    // until every answer has appeared.
    async function playRound(roundRef) {
        await sleep(350);
        if (currentRound !== roundRef) return;
        await awaitSpeech(speakPrompt(), 6000);
        if (currentRound !== roundRef) return;
        for (var i = 0; i < roundRef.choices.length; i++) {
            if (currentRound !== roundRef) return;
            appendChoiceCard(roundRef.choices[i]);
            if (typeof Sound !== 'undefined') Sound.flip();
            await awaitSpeech(speakText(capitalize(roundRef.choices[i].label) + '!'), 1800);
            if (currentRound !== roundRef) return;
            await sleep(300);
        }
        locked = false;
        choicesEl.classList.remove('locked');
    }

    function renderScenario() {
        if (!currentRound) return;
        scenarioEmojiEl.textContent = currentRound.scenario.emoji;
        scenarioTextEl.textContent = currentRound.scenario.text;
        promptTextEl.textContent = 'How does Sam feel?';
        scenarioCardEl.setAttribute('aria-label', 'Hear the story again: ' + currentRound.scenario.text);
    }

    function appendChoiceCard(choice) {
        var btn = document.createElement('button');
        btn.className = 'choice-card';
        btn.setAttribute('aria-label', choice.label);

        var emojiSpan = document.createElement('span');
        emojiSpan.className = 'choice-emoji';
        emojiSpan.textContent = choice.emoji;

        var wordSpan = document.createElement('span');
        wordSpan.className = 'choice-word';
        wordSpan.textContent = choice.label;

        btn.appendChild(emojiSpan);
        btn.appendChild(wordSpan);
        btn.addEventListener('click', function () { handleChoiceTap(choice, btn); });
        choicesEl.appendChild(btn);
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
        if (typeof Sound !== 'undefined') {
            Sound.init();
            Sound.flip();
        }

        // Some scenarios are genuinely dual-valence (missed bus = sad or
        // angry): secondary acceptable feelings are declared in the data.
        var acceptable = choice.id === currentRound.correct.id ||
            (currentRound.scenario.also && currentRound.scenario.also.indexOf(choice.id) > -1);
        if (acceptable) {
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
                speechDone = Sound.speak('Yes! Sam feels ' + choice.label + '!', 0.85) || speechDone;
            }
            // Advance only once the praise has finished speaking (minimum
            // beat, hard cap if TTS never resolves). The roundRef guard
            // makes a pending advance a no-op if the round was replaced
            // meanwhile (difficulty switch).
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
                Sound.speak(capitalize(choice.label) + '. Listen again: ' +
                    currentRound.scenario.text + ' How does Sam feel?', 0.85);
            }
        }
    }

    function showCelebration() {
        if (!celebrationEl || celebrating) return;
        celebrating = true;

        var phrase = PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
        celebrationTitle.textContent = phrase;
        var msg = 'You found ' + correctCount + (correctCount === 1 ? ' feeling!' : ' feelings!');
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
                scenarioText: currentRound ? currentRound.scenario.text : null,
                correctFeeling: currentRound ? currentRound.correct.id : null,
                choices: currentRound ? currentRound.choices.map(function (c) { return c.id; }) : [],
                correctCount: correctCount,
                setSize: getConfig().setSize,
                difficulty: currentDifficulty,
                locked: locked,
                celebrating: celebrating,
                deckRemaining: FeelingsData.deckRemaining()
            };
        }
    };

})();

document.addEventListener('DOMContentLoaded', FeelingsGame.init);
