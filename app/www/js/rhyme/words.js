/**
 * SproutPlay - Rhyme Match word data + round generation.
 *
 * Words are grouped into RHYME FAMILIES: every word in a family rhymes
 * with the others (shared rime sound). A round picks a target word, a
 * correct answer from the same family, and distractors from OTHER
 * families — correctness is family membership, decided here in data,
 * never by runtime string matching (see spec FR-002).
 *
 * Every word is unique across families and carries an emoji that evokes
 * it. The spoken word always comes from the data (Sound.speak), and the
 * written label is shown under each picture, so a slightly loose picture
 * (mop 🧹) still teaches the right word.
 */

const RhymeWords = (function () {

    var FAMILIES = [
        { id: 'at',    words: [{ word: 'cat', emoji: '🐱' }, { word: 'hat', emoji: '🎩' }, { word: 'bat', emoji: '🦇' }, { word: 'rat', emoji: '🐀' }] },
        { id: 'og',    words: [{ word: 'dog', emoji: '🐶' }, { word: 'frog', emoji: '🐸' }, { word: 'log', emoji: '🪵' }, { word: 'fog', emoji: '🌫️' }] },
        { id: 'un',    words: [{ word: 'sun', emoji: '☀️' }, { word: 'bun', emoji: '🍞' }, { word: 'run', emoji: '🏃' }, { word: 'fun', emoji: '🎉' }] },
        { id: 'ake',   words: [{ word: 'cake', emoji: '🎂' }, { word: 'snake', emoji: '🐍' }, { word: 'lake', emoji: '🏞️' }, { word: 'bake', emoji: '🧑‍🍳' }] },
        { id: 'ee',    words: [{ word: 'bee', emoji: '🐝' }, { word: 'tree', emoji: '🌳' }, { word: 'sea', emoji: '🌊' }, { word: 'key', emoji: '🔑' }] },
        { id: 'ay',    words: [{ word: 'day', emoji: '📅' }, { word: 'hay', emoji: '🌾' }, { word: 'play', emoji: '🛝' }, { word: 'say', emoji: '💬' }] },
        { id: 'ig',    words: [{ word: 'pig', emoji: '🐷' }, { word: 'dig', emoji: '⛏️' }, { word: 'big', emoji: '🐘' }, { word: 'twig', emoji: '🌿' }] },
        { id: 'op',    words: [{ word: 'top', emoji: '🌀' }, { word: 'pop', emoji: '🍿' }, { word: 'hop', emoji: '🐰' }, { word: 'mop', emoji: '🧹' }] },
        { id: 'ox',    words: [{ word: 'fox', emoji: '🦊' }, { word: 'box', emoji: '📦' }, { word: 'ox', emoji: '🐂' }] },
        { id: 'ed',    words: [{ word: 'bed', emoji: '🛏️' }, { word: 'red', emoji: '🔴' }, { word: 'sled', emoji: '🛷' }] },
        { id: 'am',    words: [{ word: 'ham', emoji: '🍖' }, { word: 'jam', emoji: '🫙' }, { word: 'ram', emoji: '🐏' }, { word: 'clam', emoji: '🦪' }] },
        { id: 'en',    words: [{ word: 'hen', emoji: '🐔' }, { word: 'pen', emoji: '🖊️' }, { word: 'ten', emoji: '🔟' }, { word: 'men', emoji: '👨' }] },
        { id: 'ight',  words: [{ word: 'light', emoji: '💡' }, { word: 'kite', emoji: '🪁' }, { word: 'bright', emoji: '🔆' }] },
        { id: 'oon',   words: [{ word: 'moon', emoji: '🌙' }, { word: 'spoon', emoji: '🥄' }, { word: 'balloon', emoji: '🎈' }] },
        { id: 'eam',   words: [{ word: 'cream', emoji: '🍦' }, { word: 'dream', emoji: '💤' }, { word: 'team', emoji: '👥' }] },
        { id: 'ail',   words: [{ word: 'snail', emoji: '🐌' }, { word: 'whale', emoji: '🐳' }, { word: 'sail', emoji: '⛵' }] }
    ];

    function shuffled(arr) {
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
    }

    function getFamilies() {
        return FAMILIES;
    }

    /**
     * Generate one round.
     * choiceCount: total cards including the correct one (3 or 4).
     * excludeTargets: words that must not be chosen as the target
     * (already used this set); ignored if it would empty the pool.
     * Returns { familyId, target, correct, choices } where target and
     * correct are { word, emoji } and choices is a shuffled array of
     * entries containing correct exactly once.
     */
    function newRound(choiceCount, excludeTargets) {
        var excluded = {};
        (excludeTargets || []).forEach(function (w) { excluded[w] = true; });

        var pool = FAMILIES.filter(function (f) {
            return f.words.some(function (w) { return !excluded[w.word]; });
        });
        if (pool.length === 0) pool = FAMILIES.slice();

        var fam = pool[Math.floor(Math.random() * pool.length)];
        var avail = shuffled(fam.words.filter(function (w) { return !excluded[w.word]; }));
        if (avail.length < 2) avail = shuffled(fam.words);
        var target = avail[0];
        var correct = avail[1];

        var others = [];
        FAMILIES.forEach(function (f) {
            if (f.id === fam.id) return;
            f.words.forEach(function (w) { others.push(w); });
        });
        others = shuffled(others);
        var distractors = [];

        // Hard mode (4 choices): prefer one near-miss distractor that
        // shares the target's first letter, keeping the listening honest.
        if (choiceCount > 3) {
            for (var i = 0; i < others.length && distractors.length < 1; i++) {
                if (others[i].word.charAt(0) === target.word.charAt(0)) distractors.push(others[i]);
            }
        }
        for (var k = 0; k < others.length && distractors.length < choiceCount - 1; k++) {
            var w = others[k];
            var taken = distractors.some(function (d) { return d.word === w.word; });
            if (!taken) distractors.push(w);
        }

        return {
            familyId: fam.id,
            target: target,
            correct: correct,
            choices: shuffled([correct].concat(distractors))
        };
    }

    return {
        getFamilies: getFamilies,
        newRound: newRound
    };

})();
