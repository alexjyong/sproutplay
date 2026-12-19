/* global Paths, Sound */
const Tracer = (function () {

    var canvas, ctx;
    var celebrationEl, celebrationTitle, celebrationMsg, celebrationMeaning;
    var playAgainBtn, celebrationBack;
    var promptBanner;
    var streakBadge, streakCountEl;
    var confettiParts = [];
    var confettiCanvas = null;

    var currentMode = "numbers";
    var currentDifficulty = "easy";
    var currentCharacter = null;
    var currentWordEntry = null;
    var renderChars = [];
    var activeCharIndex = 0;
    var isTracing = false;
    var tracePoints = [];
    var successCount = 0;
    var charactersTraced = [];
    var charactersPerSet = 3;
    var radiusFactor = 1.15;
    var showStrokeHints = true;
    var renderLoopId = null;
    var progressFraction = 0;
    var strokeTrackers = [];
    var currentStrokeIndex = 0;
    var streakCount = 0;
    var charTransition = null;
    var cachedLayout = null;
    var cachedLayoutKey = '';
    var announceTimer = null;
    var celebrationTimer = null;

    var BASE_CHAR_SIZE = 100;
    var CHAR_GAP = 15;
    // Waypoint (connect-the-dots) model, following GCompris drawletters:
    // sparse points along the path, each with a generous hit radius.
    // Spacing is in 100-unit path space; consecutive hit circles overlap,
    // so a finger travelling roughly along the path enters them in order.
    var WAYPOINT_SPACING = 10;
    var WAYPOINT_LOOKAHEAD = 3;
    var MIN_RADIUS_PX = 24;
    var MAX_RADIUS_PX = 44;

    var DIFFICULTY_CONFIG = {
        "easy":   { radiusFactor: 1.15, setSize: 3, showHints: true,  maxWordLength: 3 },
        "medium": { radiusFactor: 0.9,  setSize: 5, showHints: false, maxWordLength: 5 },
        "hard":   { radiusFactor: 0.7,  setSize: 8, showHints: false, maxWordLength: 99 }
    };

    var PRAISE_PHRASES = [
        "Great job!",
        "Amazing tracing!",
        "You did it!",
        "Wonderful!",
        "Awesome!",
        "Fantastic!",
        "Super star!",
        "Well done!"
    ];

    function init() {
        canvas = document.getElementById('tracer-canvas');
        celebrationEl = document.getElementById('celebration');
        celebrationTitle = document.getElementById('celebration-title');
        celebrationMsg = document.getElementById('celebration-msg');
        celebrationMeaning = document.getElementById('celebration-meaning');
        playAgainBtn = document.getElementById('play-again-btn');
        celebrationBack = document.getElementById('celebration-back');
        promptBanner = document.getElementById('prompt-banner');
        streakBadge = document.getElementById('streak-badge');
        streakCountEl = document.getElementById('streak-count');

        if (canvas) {
            ctx = canvas.getContext('2d');
        }

        var backBtn = document.getElementById('tracer-back');
        if (backBtn) backBtn.addEventListener('click', goToHub);
        if (celebrationBack) celebrationBack.addEventListener('click', goToHub);
        if (playAgainBtn) playAgainBtn.addEventListener('click', playAgain);

        wireModeButtons();
        wireDifficultyButtons();

        if (canvas) {
            canvas.addEventListener('pointerdown', handlePointerDown);
            canvas.addEventListener('pointermove', handlePointerMove);
            canvas.addEventListener('pointerup', handlePointerEnd);
            canvas.addEventListener('pointercancel', handlePointerEnd);
        }

        window.addEventListener('resize', debounceResize);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        loadSettings();
        resizeCanvas();
        startRenderLoop();
        setTimeout(loadNewCharacter, 100);
    }

    function wireModeButtons() {
        var btns = document.querySelectorAll('.mode-btn');
        for (var i = 0; i < btns.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    for (var j = 0; j < btns.length; j++) btns[j].classList.remove('active');
                    btn.classList.add('active');
                    currentMode = btn.getAttribute('data-mode');
                    saveSettings();
                    resetSession();
                    loadNewCharacter();
                });
            })(btns[i]);
        }
    }

    function wireDifficultyButtons() {
        var btns = document.querySelectorAll('.diff-btn');
        for (var i = 0; i < btns.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    for (var j = 0; j < btns.length; j++) btns[j].classList.remove('active');
                    btn.classList.add('active');
                    currentDifficulty = btn.getAttribute('data-difficulty');
                    saveSettings();
                    applyDifficultyConfig();
                    resetSession();
                    loadNewCharacter();
                });
            })(btns[i]);
        }
    }

    var _resizeTimer = null;
    function debounceResize() {
        clearTimeout(_resizeTimer);
        _resizeTimer = setTimeout(resizeCanvas, 150);
    }

    function loadSettings() {
        try {
            var stored = localStorage.getItem('sproutplay_settings');
            if (stored) {
                var parsed = JSON.parse(stored);
                if (parsed.tracer_mode) currentMode = parsed.tracer_mode;
                if (parsed.tracer_difficulty) currentDifficulty = parsed.tracer_difficulty;
            }
        } catch (e) {
            console.warn('Tracer: Failed to load settings', e);
        }
        applyDifficultyConfig();
        syncButtonStates();
    }

    function saveSettings() {
        try {
            var stored = localStorage.getItem('sproutplay_settings');
            var settings = stored ? JSON.parse(stored) : {};
            settings.tracer_mode = currentMode;
            settings.tracer_difficulty = currentDifficulty;
            localStorage.setItem('sproutplay_settings', JSON.stringify(settings));
        } catch (e) {
            console.warn('Tracer: Failed to save settings', e);
        }
    }

    function applyDifficultyConfig() {
        var config = DIFFICULTY_CONFIG[currentDifficulty] || DIFFICULTY_CONFIG["easy"];
        radiusFactor = config.radiusFactor;
        charactersPerSet = config.setSize;
        showStrokeHints = config.showHints;
    }

    function syncButtonStates() {
        var modeBtns = document.querySelectorAll('.mode-btn');
        for (var i = 0; i < modeBtns.length; i++) {
            if (modeBtns[i].getAttribute('data-mode') === currentMode) {
                modeBtns[i].classList.add('active');
            } else {
                modeBtns[i].classList.remove('active');
            }
        }
        var diffBtns = document.querySelectorAll('.diff-btn');
        for (var j = 0; j < diffBtns.length; j++) {
            if (diffBtns[j].getAttribute('data-difficulty') === currentDifficulty) {
                diffBtns[j].classList.add('active');
            } else {
                diffBtns[j].classList.remove('active');
            }
        }
    }

    function resetSession(alsoResetStreak) {
        successCount = 0;
        charactersTraced = [];
        progressFraction = 0;
        // Streak survives "Play Again" (that's the motivation); only a
        // failure or a mode/difficulty switch breaks it.
        if (alsoResetStreak !== false) {
            streakCount = 0;
            updateStreakBadge();
        }
    }

    function resizeCanvas() {
        if (!canvas) return;
        var rect = canvas.getBoundingClientRect();
        var w = Math.floor(rect.width);
        var h = Math.floor(rect.height);
        if (w > 0 && h > 0) {
            canvas.width = w;
            canvas.height = h;
            cachedLayout = null;
            buildStrokeTrackers(true);
        }
    }

    function startRenderLoop() {
        if (renderLoopId !== null) return;
        function frame() {
            render();
            renderLoopId = requestAnimationFrame(frame);
        }
        renderLoopId = requestAnimationFrame(frame);
    }

    function stopRenderLoop() {
        if (renderLoopId !== null) {
            cancelAnimationFrame(renderLoopId);
            renderLoopId = null;
        }
    }

    function handleVisibilityChange() {
        if (document.hidden) {
            stopRenderLoop();
        } else {
            // Canvas may have been resized while hidden; force a clean frame.
            resizeCanvas();
            startRenderLoop();
        }
    }

    function render() {
        if (!ctx || !canvas) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (renderChars.length > 0) {
            drawAllCharacters();
            drawTracedPrefix();
            drawWaypointDots();
            drawActiveCharStrokeHints();
            drawGlowTrail();
            drawTracePoints();
            updateProgressFraction();
        }

        drawProgressBar();
        updatePromptBannerOpacity();
        renderConfetti();
    }

    function getCharLayout() {
        var n = renderChars.length;
        if (n === 0) return [];

        // Layout only depends on canvas size + characters; cache it instead
        // of recomputing (and reading layout) several times per frame.
        var layoutKey = canvas.width + 'x' + canvas.height + ':' + renderChars.join('');
        if (cachedLayout && cachedLayoutKey === layoutKey) return cachedLayout;

        var scale = getScaleFactor(n);
        var gap = CHAR_GAP * scale;
        var totalWidth = 0;
        var charWidths = [];

        for (var i = 0; i < n; i++) {
            var pd = Paths.getPath(renderChars[i]);
            var w = pd ? pd.boundingBox.width * scale : BASE_CHAR_SIZE * scale;
            charWidths.push(w);
            totalWidth += w;
        }
        totalWidth += gap * (n - 1);

        var startX = (canvas.width - totalWidth) / 2;
        var layouts = [];
        var cx = startX;

        for (var j = 0; j < n; j++) {
            var pd2 = Paths.getPath(renderChars[j]);
            var cw = charWidths[j];
            var ch = pd2 ? pd2.boundingBox.height * scale : BASE_CHAR_SIZE * scale;
            var ox = pd2 ? (cx - pd2.boundingBox.x * scale) : cx;
            var oy = pd2 ? ((canvas.height - ch) / 2 - pd2.boundingBox.y * scale) : (canvas.height - ch) / 2;

            layouts.push({
                char: renderChars[j],
                pathData: pd2,
                scale: scale,
                offsetX: ox,
                offsetY: oy,
                width: cw,
                x: cx
            });
            cx += cw + gap;
        }

        cachedLayout = layouts;
        cachedLayoutKey = layoutKey;
        return layouts;
    }

    function drawAllCharacters() {
        var layouts = getCharLayout();

        // New-character pop-in: brief scale+fade so the swap doesn't feel instant.
        var animActive = false;
        if (charTransition) {
            var t = (performance.now() - charTransition.startTime) / charTransition.duration;
            if (t >= 1) {
                charTransition = null;
            } else {
                animActive = true;
                var eased = easeOutBack(t);
                ctx.save();
                ctx.globalAlpha = Math.min(1, t * 2); // fade leads the scale
                ctx.translate(canvas.width / 2, canvas.height / 2);
                ctx.scale(eased, eased);
                ctx.translate(-canvas.width / 2, -canvas.height / 2);
            }
        }

        for (var i = 0; i < layouts.length; i++) {
            var L = layouts[i];
            if (!L.pathData) continue;

            var isActive = (i === activeCharIndex);
            var isComplete = (i < activeCharIndex);

            ctx.save();
            ctx.translate(L.offsetX, L.offsetY);
            ctx.scale(L.scale, L.scale);

            for (var s = 0; s < L.pathData.paths.length; s++) {
                ctx.beginPath();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                if (isComplete) {
                    ctx.setLineDash([]);
                    ctx.strokeStyle = '#4ECDC4';
                    ctx.lineWidth = 8;
                } else if (isActive) {
                    var tracker = strokeTrackers[s];
                    if (tracker && tracker.done) {
                        ctx.setLineDash([]);
                        ctx.strokeStyle = '#4ECDC4';
                        ctx.lineWidth = 8;
                    } else if (s === currentStrokeIndex) {
                        // Constant faint guide: only the traced prefix
                        // (drawTracedPrefix) fills in behind the finger.
                        ctx.setLineDash([8, 4]);
                        ctx.strokeStyle = 'rgba(78, 205, 196, 0.5)';
                        ctx.lineWidth = 3;
                    } else {
                        ctx.setLineDash([8, 4]);
                        ctx.strokeStyle = 'rgba(150, 150, 180, 0.5)';
                        ctx.lineWidth = 3;
                    }
                } else {
                    ctx.setLineDash([8, 4]);
                    ctx.strokeStyle = 'rgba(150, 150, 180, 0.35)';
                    ctx.lineWidth = 3;
                }

                parseAndDrawPath(L.pathData.paths[s]);
                ctx.stroke();
            }

            ctx.restore();
        }

        if (animActive) ctx.restore();
    }

    // Overshoot ease: grows past 1 then settles — playful "pop".
    function easeOutBack(t) {
        var c1 = 1.70158;
        var c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }

    function drawTracedPrefix() {
        if (activeCharIndex >= renderChars.length) return;
        var tracker = strokeTrackers[currentStrokeIndex];
        if (!tracker || tracker.done || tracker.progressIdx < 1) return;

        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#4ECDC4';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(tracker.points[0].x, tracker.points[0].y);
        for (var i = 1; i <= tracker.progressIdx; i++) {
            ctx.lineTo(tracker.points[i].x, tracker.points[i].y);
        }
        ctx.stroke();
        ctx.restore();
    }

    function drawActiveCharStrokeHints() {
        if (!showStrokeHints || renderChars.length === 0) return;
        if (activeCharIndex >= renderChars.length) return;

        var layouts = getCharLayout();
        var L = layouts[activeCharIndex];
        if (!L || !L.pathData) return;

        ctx.save();
        ctx.translate(L.offsetX, L.offsetY);
        ctx.scale(L.scale, L.scale);

        var seenStarts = [];
        for (var i = 0; i < L.pathData.paths.length; i++) {
            var strokeNum = L.pathData.strokeOrder[i] || (i + 1);
            var firstCmd = L.pathData.paths[i].match(/M\s*([0-9.]+)\s*([0-9.]+)/);
            if (!firstCmd) continue;

            var sx = parseFloat(firstCmd[1]);
            var sy = parseFloat(firstCmd[2]);

            // Strokes can share a start point (A's apex, B/D top-left):
            // later badges would paint over earlier ones, hiding "1".
            var duplicate = false;
            for (var j = 0; j < seenStarts.length; j++) {
                if (Math.abs(seenStarts[j].x - sx) < 1 && Math.abs(seenStarts[j].y - sy) < 1) { duplicate = true; break; }
            }
            if (duplicate) continue;
            seenStarts.push({ x: sx, y: sy });

            ctx.beginPath();
            ctx.arc(sx, sy, 6, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(93, 173, 226, 0.8)';
            ctx.fill();

            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 8px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(strokeNum.toString(), sx, sy);
        }

        ctx.restore();
    }

    function getScaleFactor(numChars) {
        var n = numChars || renderChars.length || 1;
        var availWidth = canvas.width * 0.85;
        var availHeight = canvas.height * 0.75;
        var singleCharSize = Math.min(availWidth / n, availHeight);
        return Math.max(0.5, Math.min(3.0, singleCharSize / BASE_CHAR_SIZE));
    }

    function getCharacterColor(character) {
        var colors = [
            '#FF6B6B', '#FFE66D', '#4ECDC4', '#95E1D3',
            '#F38181', '#AA96DA', '#FCBAD3', '#B8E986',
            '#38C7C7', '#ECC94B'
        ];
        var hash = 0;
        var chars = character.toUpperCase().split('');
        for (var i = 0; i < chars.length; i++) {
            hash = ((hash << 5) - hash) + chars[i].charCodeAt(0);
            hash = hash & hash;
        }
        return colors[Math.abs(hash) % colors.length];
    }

    function drawGlowTrail() {
        if (tracePoints.length < 2) return;

        ctx.save();
        ctx.strokeStyle = 'rgba(78, 205, 196, 0.9)';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.moveTo(tracePoints[0].x, tracePoints[0].y);
        for (var i = 1; i < tracePoints.length; i++) {
            ctx.lineTo(tracePoints[i].x, tracePoints[i].y);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(78, 205, 196, 1.0)';
        ctx.lineWidth = 4;

        ctx.beginPath();
        ctx.moveTo(tracePoints[0].x, tracePoints[0].y);
        for (var j = 1; j < tracePoints.length; j++) {
            ctx.lineTo(tracePoints[j].x, tracePoints[j].y);
        }
        ctx.stroke();
        ctx.restore();
    }

    // Visible targets for the active character, GCompris-style: small dots on
    // every not-yet-reached waypoint, with the next one big and pulsing, so
    // the child aims at a dot instead of following an invisible corridor.
    function drawWaypointDots() {
        if (activeCharIndex >= renderChars.length || strokeTrackers.length === 0) return;
        var pulse = 1 + 0.25 * Math.sin(performance.now() / 180);
        ctx.save();
        for (var s = 0; s < strokeTrackers.length; s++) {
            var tracker = strokeTrackers[s];
            if (tracker.done) continue;
            var isCurrent = (s === currentStrokeIndex);
            for (var i = Math.max(0, tracker.progressIdx + 1); i < tracker.points.length; i++) {
                var pt = tracker.points[i];
                var isNext = isCurrent && i === tracker.progressIdx + 1;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, isNext ? 11 * pulse : 5, 0, Math.PI * 2);
                ctx.fillStyle = isNext ? '#5DADE2' :
                    (isCurrent ? 'rgba(78,205,196,0.65)' : 'rgba(150,150,180,0.45)');
                ctx.fill();
                if (isNext) {
                    ctx.lineWidth = 3;
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.stroke();
                }
            }
        }
        ctx.restore();
    }

    function drawTracePoints() {
        if (tracePoints.length === 0) return;
        ctx.save();
        for (var i = 0; i < tracePoints.length; i++) {
            var pt = tracePoints[i];
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(78, 205, 196, 0.5)';
            ctx.fill();
        }
        ctx.restore();
    }

    function samplePathDense(pathString) {
        var commands = pathString.match(/[MLCZ]|[+-]?\d*\.?\d+/g);
        if (!commands) return [];

        var pts = [];
        var x = 0, y = 0, prevX = 0, prevY = 0;
        for (var j = 0; j < commands.length; j++) {
            var cmd = commands[j];
            if (cmd === 'M' || cmd === 'm') {
                j++; x = parseFloat(commands[j]);
                j++; y = parseFloat(commands[j]);
                prevX = x; prevY = y;
                pts.push({ x: x, y: y });
            } else if (cmd === 'L' || cmd === 'l') {
                j++; x = parseFloat(commands[j]);
                j++; y = parseFloat(commands[j]);
                pts = pts.concat(lineSegs(prevX, prevY, x, y, 24));
                prevX = x; prevY = y;
            } else if (cmd === 'C' || cmd === 'c') {
                j++; var cx1 = parseFloat(commands[j]);
                j++; var cy1 = parseFloat(commands[j]);
                j++; var cx2 = parseFloat(commands[j]);
                j++; var cy2 = parseFloat(commands[j]);
                j++; var ex = parseFloat(commands[j]);
                j++; var ey = parseFloat(commands[j]);
                pts = pts.concat(bezSegs(prevX, prevY, cx1, cy1, cx2, cy2, ex, ey, 32));
                prevX = ex; prevY = ey;
            }
        }
        return pts;
    }

    function resampleByArcLength(pts, spacing) {
        if (pts.length < 2) return pts.slice();

        var out = [{ x: pts[0].x, y: pts[0].y }];
        var prev = pts[0];
        var remaining = spacing;

        for (var i = 1; i < pts.length; i++) {
            var cur = pts[i];
            var dx = cur.x - prev.x;
            var dy = cur.y - prev.y;
            var d = Math.sqrt(dx * dx + dy * dy);
            while (d >= remaining) {
                var t = remaining / d;
                var nx = prev.x + dx * t;
                var ny = prev.y + dy * t;
                out.push({ x: nx, y: ny });
                prev = { x: nx, y: ny };
                dx = cur.x - prev.x;
                dy = cur.y - prev.y;
                d = Math.sqrt(dx * dx + dy * dy);
                remaining = spacing;
            }
            remaining -= d;
            prev = cur;
        }

        var last = pts[pts.length - 1];
        var tail = out[out.length - 1];
        if (Math.abs(last.x - tail.x) > 0.01 || Math.abs(last.y - tail.y) > 0.01) {
            out.push({ x: last.x, y: last.y });
        }
        return out;
    }

    function buildStrokeTrackers(preserveProgress) {
        var old = preserveProgress ? strokeTrackers : null;
        strokeTrackers = [];
        if (!preserveProgress) {
            currentStrokeIndex = 0;
        }
        if (activeCharIndex >= renderChars.length) return;

        var pathData = Paths.getPath(renderChars[activeCharIndex]);
        if (!pathData) return;

        var layouts = getCharLayout();
        var L = layouts[activeCharIndex];
        if (!L) return;

        for (var i = 0; i < pathData.paths.length; i++) {
            var base = resampleByArcLength(samplePathDense(pathData.paths[i]), WAYPOINT_SPACING);
            var points = [];
            for (var p = 0; p < base.length; p++) {
                points.push({
                    x: base[p].x * L.scale + L.offsetX,
                    y: base[p].y * L.scale + L.offsetY
                });
            }

            var tracker = { points: points, progressIdx: -1, done: false };
            if (old && old[i]) {
                tracker.done = old[i].done;
                tracker.progressIdx = Math.max(-1, Math.min(old[i].progressIdx, points.length - 1));
            }
            strokeTrackers.push(tracker);
        }

        if (currentStrokeIndex >= strokeTrackers.length) {
            currentStrokeIndex = Math.max(0, strokeTrackers.length - 1);
        }
    }

    function dist(a, b) {
        var dx = a.x - b.x;
        var dy = a.y - b.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    // Hit radius for the next waypoint. Sized from the waypoint spacing so
    // neighbouring hit circles overlap along the path at any screen size.
    function getWaypointRadiusPx() {
        var layouts = getCharLayout();
        var L = layouts[activeCharIndex];
        var scale = L ? L.scale : 1;
        var radius = WAYPOINT_SPACING * scale * radiusFactor;
        return Math.max(MIN_RADIUS_PX, Math.min(MAX_RADIUS_PX, radius));
    }

    // Advance to the farthest waypoint within radius among the next few.
    // Order is enforced (no backward/teleport progress), but a finger
    // cutting a curve's corner — passing within radius of p+2/p+3 while
    // missing p+1 — counts those as passed instead of stalling until the
    // child goes back and re-touches p+1. Wandering off-path is never
    // penalised.
    function advanceWaypoints(pt) {
        var tracker = strokeTrackers[currentStrokeIndex];
        if (!tracker || tracker.done || tracker.points.length === 0) return false;
        var radius = getWaypointRadiusPx();
        var farthest = -1;
        var limit = Math.min(tracker.progressIdx + WAYPOINT_LOOKAHEAD, tracker.points.length - 1);
        for (var i = tracker.progressIdx + 1; i <= limit; i++) {
            if (dist(pt, tracker.points[i]) <= radius) farthest = i;
        }
        if (farthest < 0) return false;
        tracker.progressIdx = farthest;
        if (farthest >= tracker.points.length - 1) completeStroke(tracker);
        return true;
    }

    function processPoint(coords) {
        var last = tracePoints.length > 0 ? tracePoints[tracePoints.length - 1] : null;
        tracePoints.push(coords);

        if (strokeTrackers.length === 0) buildStrokeTrackers(false);
        var tracker = strokeTrackers[currentStrokeIndex];
        if (!tracker || tracker.done || tracker.points.length === 0) return;

        // Feed intermediate positions so a fast flick can't jump over a
        // waypoint between touch events. If a stroke (or letter) completes
        // mid-segment, keep feeding the rest of the segment into the next
        // tracker instead of dropping it — the finger is already there.
        if (last) {
            var radius = getWaypointRadiusPx();
            var gap = dist(last, coords);
            var step = radius / 2;
            if (gap > step) {
                var n = Math.ceil(gap / step);
                for (var i = 1; i < n; i++) {
                    var mid = {
                        x: last.x + (coords.x - last.x) * i / n,
                        y: last.y + (coords.y - last.y) * i / n
                    };
                    advanceWaypoints(mid);
                    if (strokeTrackers[currentStrokeIndex] !== tracker) {
                        tracker = strokeTrackers[currentStrokeIndex];
                        if (!tracker || tracker.done) return;
                    }
                }
            }
        }
        advanceWaypoints(coords);
    }

    function completeStroke(tracker) {
        tracker.done = true;
        tracker.progressIdx = tracker.points.length - 1;

        if (currentStrokeIndex < strokeTrackers.length - 1) {
            // Keep the gesture alive: they may drag straight to the next
            // stroke (R, E...) or lift and reposition (4) — both work.
            // The trail is kept so interpolation continues seamlessly
            // across the boundary instead of leaving a skipped gap.
            currentStrokeIndex++;
            if (typeof Sound !== 'undefined') {
                Sound.init();
                Sound.match();
            }
        } else {
            onSubCharSuccess();
            // Keep dragging into the next letter (Words/Multi): the next
            // processPoint call picks up the new letter's tracker. Only a
            // finished character ends the gesture.
            if (activeCharIndex >= renderChars.length) isTracing = false;
        }
    }

    function endTrace() {
        isTracing = false;
        tracePoints = [];
        // Lifting the finger mid-letter is normal for kids and is never a
        // failure: reached waypoints stay reached, exactly as in GCompris.
    }

    function updateProgressFraction() {
        if (activeCharIndex >= renderChars.length) { progressFraction = 1; return; }
        if (strokeTrackers.length === 0) { progressFraction = 0; return; }

        var total = 0;
        var advanced = 0;
        for (var i = 0; i < strokeTrackers.length; i++) {
            var t = strokeTrackers[i];
            total += t.points.length;
            advanced += t.done ? t.points.length : Math.max(0, t.progressIdx);
        }
        progressFraction = total > 0 ? advanced / total : 0;
    }

    function lineSegs(x1, y1, x2, y2, n) {
        var pts = [];
        for (var i = 0; i <= n; i++) {
            var t = i / n;
            pts.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
        }
        return pts;
    }

    function bezSegs(x1, y1, cx1, cy1, cx2, cy2, x2, y2, n) {
        var pts = [];
        for (var i = 0; i <= n; i++) {
            var t = i / n;
            var mt = 1 - t;
            pts.push({
                x: mt*mt*mt*x1 + 3*mt*mt*t*cx1 + 3*mt*t*t*cx2 + t*t*t*x2,
                y: mt*mt*mt*y1 + 3*mt*mt*t*cy1 + 3*mt*t*t*cy2 + t*t*t*y2
            });
        }
        return pts;
    }

    function parseAndDrawPath(pathString) {
        var commands = pathString.match(/[MLCZ]|[+-]?\d*\.?\d+/g);
        if (!commands) return;

        var x = 0, y = 0;
        for (var i = 0; i < commands.length; i++) {
            var cmd = commands[i];
            if (cmd === 'M' || cmd === 'm') {
                i++; x = parseFloat(commands[i]);
                i++; y = parseFloat(commands[i]);
                ctx.moveTo(x, y);
            } else if (cmd === 'L' || cmd === 'l') {
                i++; x = parseFloat(commands[i]);
                i++; y = parseFloat(commands[i]);
                ctx.lineTo(x, y);
            } else if (cmd === 'C' || cmd === 'c') {
                i++; var cx1 = parseFloat(commands[i]);
                i++; var cy1 = parseFloat(commands[i]);
                i++; var cx2 = parseFloat(commands[i]);
                i++; var cy2 = parseFloat(commands[i]);
                i++; var ex = parseFloat(commands[i]);
                i++; var ey = parseFloat(commands[i]);
                ctx.bezierCurveTo(cx1, cy1, cx2, cy2, ex, ey);
            } else if (cmd === 'Z' || cmd === 'z') {
                ctx.closePath();
            }
        }
    }

    function drawProgressBar() {
        var barWidth = canvas.width * 0.6;
        var barHeight = 8;
        var x = (canvas.width - barWidth) / 2;
        var y = canvas.height - 20;
        var radius = 4;

        ctx.save();
        ctx.fillStyle = 'rgba(200, 200, 200, 0.4)';
        fillRoundRect(ctx, x, y, barWidth, barHeight, radius);

        var fillWidth = Math.max(0, barWidth * progressFraction);
        if (fillWidth > 0) {
            var gradient = ctx.createLinearGradient(x, y, x + fillWidth, y);
            gradient.addColorStop(0, '#5DADE2');
            gradient.addColorStop(1, '#4ECDC4');
            ctx.fillStyle = gradient;
            fillRoundRect(ctx, x, y, fillWidth, barHeight, radius);
        }

        var dotSize = 8;
        var dotGap = 16;
        var totalDotWidth = charactersTraced.length * (dotSize + dotGap) - dotGap;
        var dotStartX = (canvas.width - totalDotWidth) / 2;
        var dotY = y - 16;

        for (var i = 0; i < charactersTraced.length; i++) {
            var dotX = dotStartX + i * (dotSize + dotGap);
            ctx.beginPath();
            ctx.arc(dotX + dotSize / 2, dotY, dotSize / 2, 0, Math.PI * 2);
            ctx.fillStyle = charactersTraced[i].success ? getCharacterColor(charactersTraced[i].character) : 'rgba(200, 200, 200, 0.5)';
            ctx.fill();
        }

        ctx.restore();
    }

    function fillRoundRect(context, x, y, w, h, r) {
        context.beginPath();
        context.moveTo(x + r, y);
        context.lineTo(x + w - r, y);
        context.quadraticCurveTo(x + w, y, x + w, y + r);
        context.lineTo(x + w, y + h - r);
        context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        context.lineTo(x + r, y + h);
        context.quadraticCurveTo(x, y + h, x, y + h - r);
        context.lineTo(x, y + r);
        context.quadraticCurveTo(x, y, x + r, y);
        context.closePath();
        context.fill();
    }

    function updatePromptBannerOpacity() {
        if (!promptBanner) return;
        if (renderChars.length > 0 && !isTracing && tracePoints.length === 0) {
            promptBanner.style.opacity = '1';
        } else if (isTracing) {
            promptBanner.style.opacity = '0.4';
        }
    }

    function getCanvasCoordinates(touchEvent) {
        var rect = canvas.getBoundingClientRect();
        var scaleX = canvas.width / rect.width;
        var scaleY = canvas.height / rect.height;
        var clientX = touchEvent.clientX;
        var clientY = touchEvent.clientY;

        if (touchEvent.touches && touchEvent.touches.length > 0) {
            clientX = touchEvent.touches[0].clientX;
            clientY = touchEvent.touches[0].clientY;
        }

        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    }

    // Pointer Events unify touch + mouse, and getCoalescedEvents gives every
    // intermediate position the browser dispatched, so fast flicks along a
    // curve are not lost between sparse touchmove events. A touch anywhere
    // on the canvas is accepted; only the next waypoint's radius matters.
    function expandEventPoints(e) {
        if (e.getCoalescedEvents) {
            var coalesced = e.getCoalescedEvents();
            if (coalesced && coalesced.length > 0) return coalesced;
        }
        return [e];
    }

    function handlePointerDown(e) {
        e.preventDefault();
        if (e.button !== undefined && e.button > 0) return;
        if (activeCharIndex >= renderChars.length) return;
        if (canvas.setPointerCapture && e.pointerId !== undefined) {
            try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* already released */ }
        }
        isTracing = true;
        tracePoints = [];
        var pts = expandEventPoints(e);
        for (var i = 0; i < pts.length && isTracing; i++) {
            processPoint(getCanvasCoordinates(pts[i]));
        }
    }

    function handlePointerMove(e) {
        if (!isTracing) return;
        e.preventDefault();
        var pts = expandEventPoints(e);
        for (var i = 0; i < pts.length && isTracing; i++) {
            processPoint(getCanvasCoordinates(pts[i]));
        }
    }

    function handlePointerEnd(e) {
        e.preventDefault();
        if (!isTracing) return;
        endTrace();
    }

    function onSubCharSuccess() {
        var ch = renderChars[activeCharIndex];

        if (typeof Sound !== 'undefined') {
            Sound.init();
            Sound.match();
            speakCharSuccess(ch);
        }

        activeCharIndex++;
        tracePoints = [];
        progressFraction = 0;
        buildStrokeTrackers(false);

        if (activeCharIndex >= renderChars.length) {
            onFullCharacterSuccess();
        } else {
            showStrokeHints = DIFFICULTY_CONFIG[currentDifficulty].showHints;
            updatePromptBanner();
            if (typeof Sound !== 'undefined') {
                scheduleAnnounce(announceSubChar, 400);
            }
        }
    }

    function onFullCharacterSuccess() {
        successCount++;
        streakCount++;
        charactersTraced.push({
            character: currentCharacter,
            success: true,
            timestamp: Date.now()
        });

        updateStreakBadge(true);

        if (typeof Sound !== 'undefined') {
            Sound.celebrate();
            speakFullSuccess();
        }

        // Milestone: every 5th consecutive success gets its own mini-party.
        var isMilestone = (streakCount > 0 && streakCount % 5 === 0);
        if (isMilestone) {
            spawnConfetti();
            if (typeof Sound !== 'undefined') {
                scheduleAnnounce(function () {
                    Sound.speak(streakCount + " in a row! You're on fire!");
                }, 1200);
            }
        }

        if (charactersTraced.length >= charactersPerSet) {
            celebrationTimer = setTimeout(showCelebration, 500);
        } else {
            setTimeout(loadNewCharacter, isMilestone ? 1600 : 800);
        }
    }

    function updateStreakBadge(pop) {
        if (!streakBadge || !streakCountEl) return;
        if (streakCount >= 2) {
            streakCountEl.textContent = streakCount;
            streakBadge.style.display = 'flex';
            if (pop) {
                // Restart the pop animation on each new success.
                streakBadge.classList.remove('streak-pop');
                void streakBadge.offsetWidth; // force reflow
                streakBadge.classList.add('streak-pop');
            }
        } else {
            streakBadge.style.display = 'none';
        }
    }

    function speakCharSuccess(ch) {
        if (typeof Sound === 'undefined') return;
        if (currentMode === "letters") {
            var pd = Paths.getPath(ch);
            if (pd && pd.exampleWord) {
                Sound.speak(ch + " is for " + pd.exampleWord + "!");
            } else {
                Sound.speak("Great! " + ch);
            }
        } else if (currentMode === "numbers") {
            Sound.speak(numberToWords(parseInt(ch)));
        } else if (currentMode === "multi-digit") {
            Sound.speak(numberToWords(parseInt(ch)));
        } else if (currentMode === "words" && currentWordEntry) {
            Sound.speak(ch);
        }
    }

    function speakFullSuccess() {
        if (typeof Sound === 'undefined') return;
        if (currentMode === "words" && currentWordEntry) {
            var letters = currentWordEntry.letters.join(", ");
            Sound.speak(letters + "! " + currentWordEntry.word.toLowerCase() + "!");
        } else if (currentMode === "multi-digit") {
            Sound.speak(numberToWords(parseInt(currentCharacter)));
        }
    }

    function announceSubChar() {
        if (typeof Sound === 'undefined') return;
        if (activeCharIndex >= renderChars.length) return;
        var ch = renderChars[activeCharIndex];

        if (currentMode === "numbers") {
            Sound.speak("Trace the number " + numberToWords(parseInt(ch)));
        } else if (currentMode === "letters") {
            Sound.speak("Trace the letter " + ch);
        } else if (currentMode === "multi-digit") {
            Sound.speak("Now trace " + numberToWords(parseInt(ch)));
        } else if (currentMode === "words" && currentWordEntry) {
            Sound.speak("Trace the letter " + ch);
        }
    }

    function numberToWords(num) {
        if (isNaN(num) || num < 0 || num > 999) return (num || 0).toString();
        var ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
                     "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
                     "seventeen", "eighteen", "nineteen"];
        var tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
        if (num <= 19) return ones[num];
        if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 ? " " + ones[num % 10] : "");
        return numberToWords(Math.floor(num / 100)) + " hundred" + (num % 100 ? " " + numberToWords(num % 100) : "");
    }

    // Spoken prompts are scheduled ahead (300-1200ms). Keep at most one
    // pending so a mode switch or fast completion can't speak a stale one.
    function scheduleAnnounce(fn, delay) {
        if (announceTimer) clearTimeout(announceTimer);
        announceTimer = setTimeout(fn, delay);
    }

    function loadNewCharacter() {
        if (announceTimer) { clearTimeout(announceTimer); announceTimer = null; }
        if (celebrationTimer) { clearTimeout(celebrationTimer); celebrationTimer = null; }
        hideCelebration();
        tracePoints = [];
        progressFraction = 0;
        strokeTrackers = [];
        currentStrokeIndex = 0;
        showStrokeHints = DIFFICULTY_CONFIG[currentDifficulty].showHints;

        var tracedSet = {};
        for (var t = 0; t < charactersTraced.length; t++) {
            tracedSet[charactersTraced[t].character] = true;
        }

        currentWordEntry = null;
        renderChars = [];
        activeCharIndex = 0;

        switch (currentMode) {
            case "numbers":
                var nums = Paths.getCharactersForMode("numbers");
                var availNum = nums.filter(function (c) { return !tracedSet[c]; });
                if (availNum.length === 0) availNum = nums;
                currentCharacter = availNum[Math.floor(Math.random() * availNum.length)];
                renderChars = [currentCharacter];
                break;

            case "letters":
                var lets = Paths.getCharactersForMode("letters");
                var availLet = lets.filter(function (c) { return !tracedSet[c]; });
                if (availLet.length === 0) availLet = lets;
                currentCharacter = availLet[Math.floor(Math.random() * availLet.length)];
                renderChars = [currentCharacter];
                break;

            case "multi-digit":
                var numDigits = Math.random() < 0.3 ? 3 : 2;
                var minNum = numDigits === 3 ? 100 : 10;
                var maxNum = numDigits === 3 ? 999 : 99;
                var num = Math.floor(Math.random() * (maxNum - minNum + 1)) + minNum;
                currentCharacter = num.toString();
                renderChars = currentCharacter.split('');
                break;

            case "words":
                var words = Paths.getWordEntries();
                var maxLen = (DIFFICULTY_CONFIG[currentDifficulty] || DIFFICULTY_CONFIG["easy"]).maxWordLength;
                var availWords = words.filter(function (w) { return w.letters.length <= maxLen; });
                if (availWords.length === 0) availWords = words;
                currentWordEntry = availWords[Math.floor(Math.random() * availWords.length)];
                currentCharacter = currentWordEntry.word;
                renderChars = currentWordEntry.letters.slice();
                break;
        }

        buildStrokeTrackers(false);
        updatePromptBanner();
        charTransition = { startTime: performance.now(), duration: 350 };

        if (typeof Sound !== 'undefined') {
            scheduleAnnounce(announceCharacter, 300);
        }
    }

    function updatePromptBanner() {
        if (!promptBanner) return;
        var ch = activeCharIndex < renderChars.length ? renderChars[activeCharIndex] : '';

        if (currentMode === "numbers") {
            promptBanner.textContent = "Trace the number " + (renderChars.length > 1 ? currentCharacter : ch) + "!";
        } else if (currentMode === "letters") {
            promptBanner.textContent = "Trace the letter " + ch + "!";
        } else if (currentMode === "multi-digit") {
            promptBanner.textContent = "Trace " + currentCharacter + "! Letter " + (activeCharIndex + 1) + " of " + renderChars.length;
        } else if (currentMode === "words" && currentWordEntry) {
            promptBanner.textContent = "Trace " + currentWordEntry.word + "! Letter " + (activeCharIndex + 1) + " of " + renderChars.length;
        }
    }

    function announceCharacter() {
        if (typeof Sound === 'undefined') return;
        if (currentMode === "numbers") {
            Sound.speak("Trace the number " + numberToWords(parseInt(currentCharacter)));
        } else if (currentMode === "letters") {
            Sound.speak("Trace the letter " + currentCharacter);
        } else if (currentMode === "multi-digit") {
            Sound.speak("Trace the number " + numberToWords(parseInt(currentCharacter)));
        } else if (currentMode === "words" && currentWordEntry) {
            Sound.speak("Trace the word " + currentWordEntry.word.toLowerCase());
        }
    }

    function showCelebration() {
        if (!celebrationEl) return;

        spawnConfetti();

        var phrase = PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
        celebrationTitle.textContent = phrase;

        var msg = "";
        if (currentMode === "numbers") {
            msg = "You traced " + successCount + " number" + (successCount !== 1 ? "s" : "") + "!";
        } else if (currentMode === "letters") {
            msg = "You traced " + successCount + " letter" + (successCount !== 1 ? "s" : "") + "!";
        } else if (currentMode === "multi-digit") {
            msg = "You traced " + successCount + " number" + (successCount !== 1 ? "s" : "") + "!";
        } else {
            msg = "You traced " + successCount + " word" + (successCount !== 1 ? "s" : "") + "!";
        }
        celebrationMsg.textContent = msg;

        if (currentMode === "words" && currentWordEntry && currentWordEntry.meaning) {
            celebrationMeaning.textContent = currentWordEntry.meaning;
            celebrationMeaning.style.display = 'block';
        } else if (currentMode === "letters") {
            var pathData = Paths.getPath(currentCharacter);
            if (pathData && pathData.exampleWord) {
                celebrationMeaning.textContent = currentCharacter + " is for " + pathData.exampleWord + "!";
                celebrationMeaning.style.display = 'block';
            } else {
                celebrationMeaning.style.display = 'none';
            }
        } else {
            celebrationMeaning.style.display = 'none';
        }

        celebrationEl.style.display = 'flex';

        if (typeof Sound !== 'undefined') {
            Sound.celebrate();
            Sound.speak(phrase + " " + msg);
        }
    }

    function hideCelebration() {
        if (celebrationEl) celebrationEl.style.display = 'none';
    }

    function spawnConfetti() {
        confettiParts = [];
        var colors = ['#FF6B6B', '#FFE66D', '#4ECDC4', '#AA96DA', '#F38181', '#95E1D3', '#FCBAD3', '#B8E986'];
        for (var i = 0; i < 60; i++) {
            confettiParts.push({
                x: canvas.width / 2 + (Math.random() - 0.5) * canvas.width * 0.5,
                y: canvas.height / 2,
                vx: (Math.random() - 0.5) * 8,
                vy: -Math.random() * 10 - 4,
                w: Math.random() * 10 + 4,
                h: Math.random() * 6 + 3,
                color: colors[Math.floor(Math.random() * colors.length)],
                rotation: Math.random() * 360,
                rotSpeed: (Math.random() - 0.5) * 12,
                life: 1
            });
        }
    }

    function renderConfetti() {
        if (confettiParts.length === 0) return;
        var gravity = 0.25;
        var alive = [];

        ctx.save();
        for (var i = 0; i < confettiParts.length; i++) {
            var p = confettiParts[i];
            p.vy += gravity;
            p.x += p.vx;
            p.y += p.vy;
            p.rotation += p.rotSpeed;
            p.life -= 0.008;

            if (p.life <= 0 || p.y > canvas.height + 50) continue;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation * Math.PI / 180);
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();

            alive.push(p);
        }
        ctx.restore();
        confettiParts = alive;
    }

    function playAgain() {
        hideCelebration();
        confettiParts = [];
        resetSession(false); // keep the streak alive across sets
        loadNewCharacter();
    }

    function goToHub() {
        try {
            var stored = localStorage.getItem('sproutplay_settings');
            var settings = stored ? JSON.parse(stored) : {};
            settings.tracer_session = {
                successCount: successCount,
                charactersTraced: charactersTraced,
                lastSaved: Date.now()
            };
            localStorage.setItem('sproutplay_settings', JSON.stringify(settings));
        } catch (e) {
            console.warn('Tracer: Failed to save session', e);
        }
        window.location.href = '../index.html';
    }

    return { init: init, _debug: function () {
        return {
            isTracing: isTracing,
            activeCharIndex: activeCharIndex,
            activeChar: renderChars[activeCharIndex] || null,
            renderChars: renderChars.slice(),
            streakCount: streakCount,
            transitionActive: charTransition !== null,
            currentStrokeIndex: currentStrokeIndex,
            radius: getWaypointRadiusPx(),
            spacing: WAYPOINT_SPACING,
            trackers: strokeTrackers.map(function (t) {
                return { n: t.points.length, p: t.progressIdx, done: t.done, points: t.points };
            })
        };
    } };

})();

document.addEventListener('DOMContentLoaded', Tracer.init);
