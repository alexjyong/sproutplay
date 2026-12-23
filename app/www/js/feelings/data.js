/**
 * SproutPlay - Feelings data + round generation.
 *
 * Five feeling faces and 23 everyday scenarios about Sam. Correctness is
 * data-driven: each scenario declares the feeling it evokes, and a round's
 * choices are faces sampled from the active difficulty's feeling pool.
 * Scenario emojis depict the EVENT, never the answer face, so the picture
 * alone can't give the answer away. See specs/012-feelings/spec.md.
 */

const FeelingsData = (function () {

    var FACES = [
        { id: 'happy',     label: 'happy',     emoji: '😊' },
        { id: 'sad',       label: 'sad',       emoji: '😢' },
        { id: 'angry',     label: 'angry',     emoji: '😠' },
        { id: 'scared',    label: 'scared',    emoji: '😨' },
        { id: 'surprised', label: 'surprised', emoji: '😲' }
    ];

    var SCENARIOS = [
        // happy
        { text: "Sam got a birthday cake!",        emoji: '🎂', feeling: 'happy' },
        { text: "Sam is playing with friends.",    emoji: '⚽', feeling: 'happy' },
        { text: "A kitten purrs on Sam's lap.",    emoji: '🐱', feeling: 'happy' },
        { text: "Sam found a shiny feather!",      emoji: '🪶', feeling: 'happy' },
        { text: "Sam is splashing in puddles!",    emoji: '💦', feeling: 'happy' },
        { text: "Sam built a tall tower!",        emoji: '🧱', feeling: 'happy' },
        { text: "Sam is splashing in the bath!",   emoji: '🛁', feeling: 'happy' },
        { text: "Sam's friend shared a cookie.",   emoji: '🍪', feeling: 'happy' },
        { text: "Sam rode a scooter fast!",        emoji: '🛴', feeling: 'happy' },
        { text: "Sam heard a funny song!",         emoji: '🎵', feeling: 'happy' },
        // sad
        { text: "Sam dropped the ice cream!",      emoji: '🍦', feeling: 'sad' },
        { text: "The balloon flew away.",          emoji: '🎈', feeling: 'sad' },
        { text: "Sam cannot find Teddy.",          emoji: '🧸', feeling: 'sad' },
        { text: "Rain spoiled the picnic.",        emoji: '🌧️', feeling: 'sad' },
        { text: "Sam missed the bus and cannot go to the park today.", emoji: '🚌', feeling: 'sad', also: ['angry'] },
        { text: "Sam's picture fell in a puddle.", emoji: '🖼️', feeling: 'sad' },
        { text: "Sam's plant drooped and died.",  emoji: '🥀', feeling: 'sad' },
        { text: "Sam waved goodbye to Grandma.",  emoji: '👋', feeling: 'sad' },
        { text: "Sam's cupcake fell on the floor!", emoji: '🧁', feeling: 'sad' },
        { text: "Sam feels left out of the game.", emoji: '🧍', feeling: 'sad' },
        // angry
        { text: "Crash! Someone knocked over the tower!", emoji: '💥', feeling: 'angry' },
        { text: "Sam's crayon broke.",             emoji: '🖍️', feeling: 'angry', also: ['sad'] },
        { text: "Someone grabbed the apple!",      emoji: '🍎', feeling: 'angry' },
        { text: "Sam waited a long time, then someone cut in line!", emoji: '⏰', feeling: 'angry' },
        { text: "Someone hid Sam's shoes!",        emoji: '👟', feeling: 'angry' },
        { text: "Someone tore Sam's drawing!",     emoji: '🎨', feeling: 'angry' },
        { text: "Someone spilled Sam's juice!",    emoji: '🧃', feeling: 'angry', also: ['sad'] },
        { text: "Sam's turn was skipped!",         emoji: '🎲', feeling: 'angry' },
        { text: "Sam's kite got tangled!",         emoji: '🪁', feeling: 'angry' },
        // scared
        { text: "Thunder rumbled loudly!",         emoji: '⛈️', feeling: 'scared' },
        { text: "The room is very dark.",          emoji: '🌙', feeling: 'scared' },
        { text: "A spider is on Sam's shoe!",      emoji: '🕷️', feeling: 'scared' },
        { text: "A loud bang shook the house! Sam trembled.", emoji: '🔊', feeling: 'scared' },
        { text: "A big dog growled at Sam!",       emoji: '🐶', feeling: 'scared' },
        { text: "Sam heard footsteps behind them!", emoji: '👣', feeling: 'scared' },
        { text: "Sam saw glowing eyes in the dark!", emoji: '👀', feeling: 'scared' },
        { text: "A snake slithered by!",           emoji: '🐍', feeling: 'scared' },
        { text: "The house creaked at night!",     emoji: '🏠', feeling: 'scared' },
        // surprised
        { text: "A present appeared!",             emoji: '🎁', feeling: 'surprised' },
        { text: "A bunny jumped out of the hat!",  emoji: '🎩', feeling: 'surprised' },
        { text: "Friends jumped out and cheered!", emoji: '🎉', feeling: 'surprised' },
        { text: "An egg hatched!",                 emoji: '🐣', feeling: 'surprised' },
        { text: "A rainbow appeared in the sky!",  emoji: '🌈', feeling: 'surprised', also: ['happy'] },
        { text: "Snow fell in the summer!",        emoji: '❄️', feeling: 'surprised' },
        { text: "A frog jumped out of the pond!",  emoji: '🐸', feeling: 'surprised' },
        { text: "Confetti rained from above!",     emoji: '🎊', feeling: 'surprised' },
        { text: "A ladybug landed on Sam!",        emoji: '🐞', feeling: 'surprised' }
    ];

    function shuffled(arr) {
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
    }

    function getFaces() {
        return FACES;
    }

    function getScenarios() {
        return SCENARIOS;
    }

    /**
     * Generate one round.
     * faceCount: total face cards including the correct one.
     * feelingPool: feeling ids allowed this round (difficulty-driven);
     *   the correct face always comes from the scenario's feeling, which
     *   is guaranteed to be in the pool by construction.
     * excludeTexts: scenario texts already used this set (ignored if
     *   that would empty the pool).
     */
    function newRound(faceCount, feelingPool, excludeTexts) {
        var excluded = {};
        (excludeTexts || []).forEach(function (t) { excluded[t] = true; });

        var pool = SCENARIOS.filter(function (s) { return feelingPool.indexOf(s.feeling) > -1; });
        var avail = pool.filter(function (s) { return !excluded[s.text]; });
        if (avail.length < 1) avail = pool;
        var scenario = avail[Math.floor(Math.random() * avail.length)];

        var correct = null;
        FACES.forEach(function (f) { if (f.id === scenario.feeling) correct = f; });

        var distractorPool = FACES.filter(function (f) {
            return f.id !== correct.id && feelingPool.indexOf(f.id) > -1;
        });
        var distractors = shuffled(distractorPool).slice(0, faceCount - 1);

        return {
            scenario: scenario,
            correct: correct,
            choices: shuffled([correct].concat(distractors))
        };
    }

    return {
        getFaces: getFaces,
        getScenarios: getScenarios,
        newRound: newRound
    };

})();
