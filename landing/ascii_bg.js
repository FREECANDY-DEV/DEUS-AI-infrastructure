const FALLBACK_PATTERNS = [
`⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢸⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣾⣆⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⢀⠀⠀⠀⠀⠀⠀⠀⠀⣼⣿⣿⡀⠀⠀⠀⠀⠀⠀⢀⠂⠀⠀⠀
⠀⠈⣷⡀⠀⠀⠀⠀⠀⢀⣿⣿⣿⡇⠀⠀⠀⠀⠀⣴⣏⠀⠀⠀⠀
⠀⠀⢹⣿⣦⠀⠀⠀⠀⢨⣿⣿⣿⡥⠀⠀⠀⢠⣾⣿⠃⠀⠀⠀⠀
⠀⠀⠈⣿⣿⣿⣄⠀⠀⢰⣿⣿⣿⡗⠀⠀⣴⣿⣿⡟⠀⠀⠀⠀⠀
⠀⠀⠀⠘⣿⣿⣿⣧⠀⠨⣿⣿⣿⡇⠀⣼⣿⣿⡿⠁⠀⠀⠀⢀⡀
⠠⣀⠀⠀⠘⢿⣿⣿⣧⠐⣿⣿⡿⠅⣼⣿⣿⡿⠁⠀⢀⣤⡶⠃⠀
⠀⠘⣿⣶⣄⡀⢻⡿⣿⣱⢶⡹⣿⡎⣿⣗⠿⣁⣴⣾⣿⠟⠀⠀⠀
⠀⠀⠈⠻⣿⣿⣶⣝⢏⢷⢎⣽⣲⡽⣳⡻⣾⣿⡿⠟⠁⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠙⠻⢿⣷⣭⡳⠹⡰⣫⣿⡾⠟⠋⠁⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⢀⠤⠴⠾⠗⠳⠚⠻⠿⠛⠋⠒⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢸⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀`,
];

const GRID = { cols: 12, rows: 9, padX: 4, padY: 4, cellInset: 0.14 };
const COMPACT_GRID_LIMITS = { minCols: 3, maxCols: 6, minRows: 2, maxRows: 4, colPx: 72, rowPx: 56 };
const MOBILE_BREAKPOINT = 768;
const SMALL_MOBILE_BREAKPOINT = 480;
const CHAR_WIDTH_EM = 0.62;
const LINE_HEIGHT_EM = 1.0;
const MAX_FILL = 0.72;
const ASCII_COLOR = 'rgba(255, 255, 255, 0.16)';

const STELLAR_COLORS = {
    blue: { core: [186, 210, 255], glow: [110, 155, 255] },
    white: { core: [244, 247, 255], glow: [190, 205, 255] },
    yellow: { core: [255, 244, 214], glow: [255, 215, 140] },
    orange: { core: [255, 198, 152], glow: [255, 145, 85] },
    red: { core: [255, 168, 138], glow: [255, 105, 70] },
};

const FONT_STACK = '"Courier New", Courier, monospace';

let starsAnimId = null;
let cachedPatterns = null;

const fullLayer = {
    container: null,
    starsCanvas: null,
    starsCtx: null,
    asciiCanvas: null,
    asciiCtx: null,
    width: 0,
    height: 0,
    stars: [],
};

const COMPACT_SIZE_THRESHOLD = 14;

const compactLayer = {
    container: null,
    starsCanvas: null,
    starsCtx: null,
    asciiCanvas: null,
    asciiCtx: null,
    width: 0,
    height: 0,
    gridKey: '',
    stars: [],
};

function compactDimensionsChanged(prevW, prevH, nextW, nextH) {
    if (!prevW || !prevH) return true;
    return Math.abs(prevW - nextW) >= COMPACT_SIZE_THRESHOLD
        || Math.abs(prevH - nextH) >= COMPACT_SIZE_THRESHOLD;
}

function layoutGridKey(width, height, compact = false) {
    const grid = getAdaptiveGrid(width, height, compact);
    return `${grid.cols}x${grid.rows}@${Math.round(width)}x${Math.round(height)}`;
}

function needsCompactRerender(layer, width, height) {
    if (!layer?.asciiCtx || !layer.compact || !layer.width || !layer.height) return true;
    if (layoutGridKey(width, height, true) !== layer.gridKey) return true;
    return compactDimensionsChanged(layer.width, layer.height, width, height);
}

function isCompactChatVisible() {
    return !document.body.classList.contains('intro-mode-active')
        && !document.body.classList.contains('chat-scrolled-down')
        && !document.body.classList.contains('chat-expand-flip')
        && !document.body.classList.contains('chat-collapse-flip')
        && !document.body.classList.contains('chat-collapse-settling');
}

function isCompactChatLayerActive() {
    return isCompactChatVisible()
        || document.body.classList.contains('chat-small-view-locked')
        || document.body.classList.contains('chat-small-bg-reveal');
}

function isFullscreenChatVisible() {
    return document.body.classList.contains('chat-scrolled-down')
        || document.body.classList.contains('chat-expand-flip');
}

function shouldDeferAsciiBackgroundSync() {
    return document.body.classList.contains('chat-layout-measure')
        || document.body.classList.contains('chat-expand-flip')
        || document.body.classList.contains('chat-collapse-flip')
        || document.body.classList.contains('chat-collapse-settling')
        || document.body.classList.contains('chat-small-view-locked')
        || document.body.classList.contains('chat-small-bg-reveal');
}

function shouldPreserveCompactLayer() {
    return document.body.classList.contains('chat-scrolled-down')
        || document.body.classList.contains('chat-expand-flip')
        || document.body.classList.contains('chat-collapse-flip')
        || document.body.classList.contains('chat-collapse-settling')
        || document.body.classList.contains('chat-small-view-locked')
        || document.body.classList.contains('chat-small-bg-reveal');
}

function normalizeChatFontText(text) {
    return String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function compactAsciiBlock(block) {
    const lines = block.split('\n').map((line) => line.replace(/[ \t]+$/g, ''));

    let start = 0;
    let end = lines.length;
    while (start < end && lines[start].length === 0) start += 1;
    while (end > start && lines[end - 1].length === 0) end -= 1;

    return lines.slice(start, end).join('\n');
}

function formatAsciiBlock(block) {
    const compact = compactAsciiBlock(block);
    if (!compact) return '';

    const lines = compact.split('\n');
    const leadingCounts = lines.map((line) => {
        let i = 0;
        while (i < line.length && (line[i] === '⠀' || line[i] === ' ')) i += 1;
        return i;
    });
    const trimLeft = Math.min(...leadingCounts);

    const trimmed = lines.map((line) => line.slice(trimLeft).replace(/[ \t]+$/g, ''));
    const maxLen = Math.max(...trimmed.map((line) => line.length), 1);
    return trimmed.map((line) => line.padEnd(maxLen, ' ')).join('\n');
}

function parseChatFontPatterns(text) {
    const normalized = normalizeChatFontText(text).trim();
    if (!normalized) return [];

    return normalized
        .split(/\n(?:[ \t]*\n){2,}/)
        .map(formatAsciiBlock)
        .filter((block) => block.length > 0);
}

async function loadChatFontPatterns() {
    try {
        const res = await fetch('Chat_Fonts.txt', { cache: 'no-store' });
        if (res.ok) {
            const patterns = parseChatFontPatterns(await res.text());
            if (patterns.length) return patterns;
        }
    } catch (e) {
        console.error('Failed to load Chat_Fonts.txt for ASCII background', e);
    }
    return FALLBACK_PATTERNS.map(formatAsciiBlock);
}

function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function assignPatternIndicesNoAdjacent(cols, rows, patternCount) {
    const total = cols * rows;
    const indices = new Array(total).fill(-1);

    if (patternCount <= 1) {
        indices.fill(0);
        return indices;
    }

    function conflicts(idx, patternIdx) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        if (col > 0 && indices[idx - 1] === patternIdx) return true;
        if (row > 0 && indices[idx - cols] === patternIdx) return true;
        return false;
    }

    function fill(idx) {
        if (idx >= total) return true;
        const choices = shuffleInPlace([...Array(patternCount).keys()]);
        for (const patternIdx of choices) {
            if (conflicts(idx, patternIdx)) continue;
            indices[idx] = patternIdx;
            if (fill(idx + 1)) return true;
            indices[idx] = -1;
        }
        return false;
    }

    for (let attempt = 0; attempt < 32; attempt++) {
        indices.fill(-1);
        if (fill(0)) return indices;
    }

    const offset = Math.floor(Math.random() * patternCount);
    for (let i = 0; i < total; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        indices[i] = (row + col + offset) % patternCount;
    }
    return indices;
}

function getAsciiMetrics(pattern) {
    const lines = pattern.split('\n');
    const lineCount = Math.max(lines.length, 1);
    const maxLen = Math.max(...lines.map((line) => line.length), 1);
    return { lineCount, maxLen };
}

function getAdaptiveGrid(width, height, compact = false) {
    const w = Math.max(width, 1);
    const h = Math.max(height, 1);
    const isMobile = w < MOBILE_BREAKPOINT;
    const isSmall = w < SMALL_MOBILE_BREAKPOINT;

    if (compact) {
        const { minCols, maxCols, minRows, maxRows, colPx, rowPx } = COMPACT_GRID_LIMITS;
        const colPxAdj = isSmall ? 58 : isMobile ? 64 : colPx;
        const rowPxAdj = h < 150 ? 38 : h < 210 ? 44 : isMobile ? 48 : rowPx;
        const cols = Math.max(minCols, Math.min(maxCols, Math.round(w / colPxAdj)));
        const rows = Math.max(minRows, Math.min(maxRows, Math.round(h / rowPxAdj)));

        return {
            cols,
            rows,
            padX: isSmall ? 9 : isMobile ? 7 : w < 360 ? 6 : 5,
            padY: h < 150 ? 9 : isSmall ? 8 : isMobile ? 6 : 5,
            cellInset: isSmall ? 0.18 : isMobile ? 0.15 : 0.12,
        };
    }

    if (!isMobile) return { ...GRID };

    const cols = isSmall
        ? Math.max(4, Math.min(6, Math.round(w / 54)))
        : Math.max(5, Math.min(8, Math.round(w / 62)));
    const rows = isSmall
        ? Math.max(4, Math.min(6, Math.round(h / 50)))
        : Math.max(5, Math.min(7, Math.round(h / 56)));

    return {
        cols,
        rows,
        padX: isSmall ? 8 : 6,
        padY: isSmall ? 8 : 6,
        cellInset: isSmall ? 0.17 : 0.15,
    };
}

function randomAsciiFontSize(pattern, cellPxW, cellPxH, refSize, compact = false) {
    const { lineCount, maxLen } = getAsciiMetrics(pattern);
    const byWidth = (cellPxW * MAX_FILL) / (maxLen * CHAR_WIDTH_EM);
    const byHeight = (cellPxH * MAX_FILL) / (lineCount * LINE_HEIGHT_EM);
    const maxFit = Math.min(byWidth, byHeight);

    const ref = Math.max(refSize, 1);
    const hardMin = compact
        ? Math.max(1.1, Math.min(ref * 0.0025, maxFit * 0.3))
        : Math.max(1.6, ref * 0.0012);
    const hardMax = compact
        ? Math.min(maxFit * 0.88, Math.max(ref * 0.018, 4))
        : Math.min(maxFit * 0.88, Math.max(ref * 0.014, 11));
    const span = Math.max(hardMax - hardMin, 0.2);

    const bandMin = hardMin + Math.random() * span * 0.55;
    const bandMax = bandMin + (0.15 + Math.random() * 0.85) * (hardMax - bandMin);
    return bandMin + Math.random() * Math.max(bandMax - bandMin, 0.15);
}

function setupCanvas(canvas, width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
}

function drawAsciiArt(ctx, pattern, cx, cy, fontSize) {
    const lines = pattern.split('\n');
    const lineHeight = fontSize * LINE_HEIGHT_EM;
    const maxLen = Math.max(...lines.map((line) => line.length), 1);
    const blockW = maxLen * fontSize * CHAR_WIDTH_EM;
    const blockH = lines.length * lineHeight;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.font = `${fontSize}px ${FONT_STACK}`;
    ctx.fillStyle = ASCII_COLOR;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const startX = -blockW / 2;
    const startY = -blockH / 2;
    for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], startX, startY + i * lineHeight);
    }
    ctx.restore();
}

function renderAsciiLayer(ctx, width, height, patterns, grid = GRID, compact = false) {
    const { cols, rows, padX, padY, cellInset } = grid;
    const total = cols * rows;
    const innerW = 100 - padX * 2;
    const innerH = 100 - padY * 2;
    const cellW = innerW / cols;
    const cellH = innerH / rows;
    const patternIndices = assignPatternIndicesNoAdjacent(cols, rows, patterns.length);
    const refSize = Math.max(width, height);

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < total; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const left = padX + cellW * col;
        const top = padY + cellH * row;

        const pattern = patterns[patternIndices[i]];
        const cellLeft = left + cellW * cellInset;
        const cellTop = top + cellH * cellInset;
        const cellWidth = cellW * (1 - cellInset * 2);
        const cellHeight = cellH * (1 - cellInset * 2);
        const usableW = (cellWidth / 100) * width;
        const usableH = (cellHeight / 100) * height;
        const fontSize = randomAsciiFontSize(pattern, usableW, usableH, refSize, compact);

        const cx = ((cellLeft + cellWidth / 2) / 100) * width;
        const cy = ((cellTop + cellHeight / 2) / 100) * height;
        drawAsciiArt(ctx, pattern, cx, cy, fontSize);
    }
}

function pickSpectralClass(brightness) {
    const r = Math.random();
    if (brightness > 0.78) {
        if (r < 0.42) return 'blue';
        if (r < 0.88) return 'white';
        return 'yellow';
    }
    if (brightness > 0.42) {
        if (r < 0.52) return 'white';
        if (r < 0.82) return 'yellow';
        return 'orange';
    }
    if (r < 0.38) return 'red';
    if (r < 0.72) return 'orange';
    return 'white';
}

function initStarField(width, height) {
    const field = [];
    const count = Math.min(480, Math.max(120, Math.floor(width * height * 0.00014)));

    for (let i = 0; i < count; i++) {
        const brightness = Math.pow(Math.random(), 2.6);
        field.push({
            x: Math.random() * width,
            y: Math.random() * height,
            brightness,
            spectral: pickSpectralClass(brightness),
            phase1: Math.random() * Math.PI * 2,
            phase2: Math.random() * Math.PI * 2,
            phase3: Math.random() * Math.PI * 2,
            freq1: 0.6 + Math.random() * 1.8,
            freq2: 1.2 + Math.random() * 3.2,
            freq3: 2.4 + Math.random() * 5.5,
            glowRadius: 4 + brightness * 14 + Math.random() * 6,
            hasBrightGlow: brightness > 0.8 && Math.random() < 0.62,
        });
    }

    field.sort((a, b) => a.brightness - b.brightness);
    return field;
}

function starTwinkle(star, timeMs) {
    const t = timeMs * 0.001;
    const wave =
        0.5 * Math.sin(t * star.freq1 + star.phase1) +
        0.32 * Math.sin(t * star.freq2 + star.phase2) +
        0.18 * Math.sin(t * star.freq3 + star.phase3);
    return Math.max(0.08, Math.min(1, star.brightness * (0.78 + wave * 0.22)));
}

function drawStarGlowLayers(ctx, x, y, alpha, glowRadius, rgb) {
    const [r, g, b] = rgb;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const outerR = glowRadius * 1.35;
    const outer = ctx.createRadialGradient(x, y, 0, x, y, outerR);
    outer.addColorStop(0, `rgba(255,255,255,${alpha * 0.18})`);
    outer.addColorStop(0.22, `rgba(${r},${g},${b},${alpha * 0.1})`);
    outer.addColorStop(0.55, `rgba(${r},${g},${b},${alpha * 0.03})`);
    outer.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(x, y, outerR, 0, Math.PI * 2);
    ctx.fill();

    const midR = glowRadius * 0.62;
    const mid = ctx.createRadialGradient(x, y, 0, x, y, midR);
    mid.addColorStop(0, `rgba(255,255,255,${alpha * 0.32})`);
    mid.addColorStop(0.4, `rgba(${r},${g},${b},${alpha * 0.14})`);
    mid.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.arc(x, y, midR, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
}

function drawSingleStar(ctx, star, intensity) {
    if (intensity < 0.035) return;

    const colors = STELLAR_COLORS[star.spectral];
    const [cr, cg, cb] = colors.core;
    const [gr, gg, gb] = colors.glow;
    const coreR = 0.22 + star.brightness * 0.95;
    const alpha = 0.18 + intensity * 0.82;

    if (star.brightness > 0.28) {
        const glowR = coreR * (1.2 + star.brightness * 3.2);
        const grad = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, glowR);
        grad.addColorStop(0, `rgba(${gr},${gg},${gb},${alpha * 0.11})`);
        grad.addColorStop(0.45, `rgba(${gr},${gg},${gb},${alpha * 0.04})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(star.x, star.y, glowR, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.fillStyle = `rgba(${cr},${cg},${cb},${Math.min(1, alpha)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, Math.max(0.35, coreR * 0.42), 0, Math.PI * 2);
    ctx.fill();

    if (star.hasBrightGlow && intensity > 0.55) {
        const glowAlpha = alpha * 0.34 * intensity;
        const glowRadius = star.glowRadius * (0.85 + intensity * 0.2);
        drawStarGlowLayers(ctx, star.x, star.y, glowAlpha, glowRadius, colors.core);
    }
}

function drawStarsFrame(ctx, width, height, timeMs, starField) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, 'rgba(6, 10, 24, 0.42)');
    sky.addColorStop(0.45, 'rgba(3, 5, 14, 0.18)');
    sky.addColorStop(1, 'rgba(5, 8, 20, 0.36)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    for (const star of starField) {
        drawSingleStar(ctx, star, starTwinkle(star, timeMs));
    }
}

function stopStarsLoop() {
    if (starsAnimId) cancelAnimationFrame(starsAnimId);
    starsAnimId = null;
}

function startStarsLoop() {
    stopStarsLoop();

    const tick = (timeMs) => {
        const drawFull = isFullscreenChatVisible() && fullLayer.starsCtx && fullLayer.stars.length;
        const drawCompact = isCompactChatVisible() && compactLayer.starsCtx && compactLayer.stars.length;

        if (!drawFull && !drawCompact) {
            stopStarsLoop();
            return;
        }

        if (drawFull) {
            drawStarsFrame(fullLayer.starsCtx, fullLayer.width, fullLayer.height, timeMs, fullLayer.stars);
        }
        if (drawCompact) {
            drawStarsFrame(compactLayer.starsCtx, compactLayer.width, compactLayer.height, timeMs, compactLayer.stars);
        }

        starsAnimId = requestAnimationFrame(tick);
    };

    starsAnimId = requestAnimationFrame(tick);
}

function ensureBackgroundLayers(container) {
    let starsCanvas = container.querySelector('.ascii-bg-stars-canvas');
    let asciiCanvas = container.querySelector('.ascii-bg-static-canvas');

    if (!starsCanvas) {
        starsCanvas = document.createElement('canvas');
        starsCanvas.className = 'ascii-bg-stars-canvas';
        starsCanvas.setAttribute('aria-hidden', 'true');
        container.appendChild(starsCanvas);
    }

    if (!asciiCanvas) {
        asciiCanvas = document.createElement('canvas');
        asciiCanvas.className = 'ascii-bg-static-canvas';
        asciiCanvas.setAttribute('aria-hidden', 'true');
        container.appendChild(asciiCanvas);
    }

    return { starsCanvas, asciiCanvas };
}

function renderLayer(layer, patterns, width, height, { compact = false } = {}) {
    if (!layer.container || width < 1 || height < 1) return;

    const { starsCanvas, asciiCanvas } = ensureBackgroundLayers(layer.container);
    layer.starsCanvas = starsCanvas;
    layer.asciiCanvas = asciiCanvas;
    layer.starsCtx = setupCanvas(starsCanvas, width, height);
    layer.asciiCtx = setupCanvas(asciiCanvas, width, height);
    layer.width = width;
    layer.height = height;
    layer.compact = compact;
    layer.gridKey = layoutGridKey(width, height, compact);
    layer.stars = initStarField(width, height);
    const grid = getAdaptiveGrid(width, height, compact);
    renderAsciiLayer(layer.asciiCtx, width, height, patterns, grid, compact);
    drawStarsFrame(layer.starsCtx, width, height, performance.now(), layer.stars);
}

function syncFullscreenLayer(patterns) {
    fullLayer.container = document.getElementById('asciiBackgroundPattern');
    if (!fullLayer.container) return;

    if (!isFullscreenChatVisible() && fullLayer.asciiCtx && fullLayer.width > 0) {
        return;
    }

    const width = Math.max(window.innerWidth || 1200, 320);
    const height = Math.max(window.innerHeight || 800, 480);

    if (
        width === fullLayer.width
        && height === fullLayer.height
        && fullLayer.asciiCtx
        && fullLayer.compact === false
    ) {
        return;
    }

    renderLayer(fullLayer, patterns, width, height);
}

function getCompactHostSize(container) {
    const host = container?.closest('.chat-body') || container;
    const rect = host?.getBoundingClientRect?.() || { width: 0, height: 0 };
    return {
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height)),
    };
}

function fitCompactLayerToHost() {
    compactLayer.container = document.getElementById('chatPatternBg');
    if (!compactLayer.container || !compactLayer.starsCanvas || !compactLayer.asciiCanvas) return;

    const { width, height } = getCompactHostSize(compactLayer.container);
    compactLayer.hostWidth = width;
    compactLayer.hostHeight = height;

    if (cachedPatterns && needsCompactRerender(compactLayer, width, height)) {
        renderLayer(compactLayer, cachedPatterns, width, height, { compact: true });
    }

    [compactLayer.starsCanvas, compactLayer.asciiCanvas].forEach((canvas) => {
        canvas.style.width = '100%';
        canvas.style.height = '100%';
    });
}

function syncCompactLayer(patterns, { force = false } = {}) {
    compactLayer.container = document.getElementById('chatPatternBg');
    if (!compactLayer.container || !isCompactChatLayerActive()) {
        if (shouldPreserveCompactLayer()) return;
        if (!compactLayer.asciiCtx) {
            compactLayer.stars = [];
            compactLayer.width = 0;
            compactLayer.height = 0;
            compactLayer.hostWidth = 0;
            compactLayer.hostHeight = 0;
            compactLayer.compact = false;
        }
        return;
    }

    if (!force && compactLayer.asciiCtx && compactLayer.compact && compactLayer.width > 0) {
        const { width, height } = getCompactHostSize(compactLayer.container);
        if (needsCompactRerender(compactLayer, width, height)) {
            renderLayer(compactLayer, patterns, width, height, { compact: true });
            compactLayer.hostWidth = width;
            compactLayer.hostHeight = height;
            [compactLayer.starsCanvas, compactLayer.asciiCanvas].forEach((canvas) => {
                if (!canvas) return;
                canvas.style.width = '100%';
                canvas.style.height = '100%';
            });
            return;
        }
        fitCompactLayerToHost();
        return;
    }

    const { width, height } = getCompactHostSize(compactLayer.container);

    if (
        !force
        && width === compactLayer.width
        && height === compactLayer.height
        && compactLayer.compact
        && compactLayer.asciiCtx
    ) {
        fitCompactLayerToHost();
        return;
    }

    renderLayer(compactLayer, patterns, width, height, { compact: true });
    compactLayer.hostWidth = width;
    compactLayer.hostHeight = height;
    [compactLayer.starsCanvas, compactLayer.asciiCanvas].forEach((canvas) => {
        if (!canvas) return;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
    });
}

function syncDeusAsciiBackgrounds() {
    if (shouldDeferAsciiBackgroundSync()) return;
    if (!cachedPatterns) {
        initDeusAsciiBackgrounds();
        return;
    }
    syncFullscreenLayer(cachedPatterns);
    syncCompactLayer(cachedPatterns);
    startStarsLoop();
}

function prepareFullscreenAsciiBackground() {
    if (!cachedPatterns) {
        initDeusAsciiBackgrounds();
        return;
    }
    syncFullscreenLayer(cachedPatterns);
    startStarsLoop();
}

function releaseFullscreenAsciiLayerStyles() {
    const container = document.getElementById('asciiBackgroundPattern');
    if (!container) return;
    [
        'position', 'top', 'left', 'width', 'height', 'transform-origin', 'transform',
        'z-index', 'background-color', 'opacity', 'border-radius', 'overflow', 'transition',
    ].forEach((prop) => container.style.removeProperty(prop));
}

function resumeCompactAsciiBackground() {
    if (!cachedPatterns) return;
    if (compactLayer.asciiCtx && compactLayer.width > 0 && compactLayer.compact) {
        fitCompactLayerToHost();
        startStarsLoop();
        return;
    }
    syncCompactLayer(cachedPatterns);
    startStarsLoop();
}

function resumeSmallViewBackgrounds() {
    releaseFullscreenAsciiLayerStyles();
    resumeCompactAsciiBackground();
}

async function initDeusAsciiBackgrounds(force = false) {
    if (force || !cachedPatterns) {
        cachedPatterns = await loadChatFontPatterns();
    }
    if (force) {
        fullLayer.width = 0;
        fullLayer.height = 0;
        compactLayer.width = 0;
        compactLayer.height = 0;
        compactLayer.hostWidth = 0;
        compactLayer.hostHeight = 0;
        compactLayer.gridKey = '';
    }
    syncFullscreenLayer(cachedPatterns);
    syncCompactLayer(cachedPatterns, { force });
    startStarsLoop();
}

window.deusInitAsciiBackgrounds = () => initDeusAsciiBackgrounds(true);
window.deusReloadAsciiBackground = () => initDeusAsciiBackgrounds(true);
window.deusSyncAsciiBackgrounds = syncDeusAsciiBackgrounds;
window.deusPrepareFullscreenAsciiBackground = prepareFullscreenAsciiBackground;
window.deusResumeCompactAsciiBackground = resumeCompactAsciiBackground;
window.deusResumeSmallViewBackgrounds = resumeSmallViewBackgrounds;

let resizeTimer;
function scheduleCompactLayerSync() {
    if (shouldDeferAsciiBackgroundSync()) return;
    if (!isCompactChatVisible() && !document.body.classList.contains('chat-small-bg-reveal')) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (!cachedPatterns) return;
        syncCompactLayer(cachedPatterns);
        startStarsLoop();
    }, 220);
}

document.addEventListener('DOMContentLoaded', () => initDeusAsciiBackgrounds());
if (document.readyState === 'complete' || document.readyState === 'interactive') {
    initDeusAsciiBackgrounds();
}

window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        fullLayer.width = 0;
        fullLayer.height = 0;
        compactLayer.width = 0;
        compactLayer.height = 0;
        syncDeusAsciiBackgrounds();
    }, 150);
});

const chatModeObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
        if (mutation.attributeName !== 'class') continue;
        if (shouldDeferAsciiBackgroundSync()) return;
        if (!cachedPatterns) {
            initDeusAsciiBackgrounds();
            return;
        }
        syncFullscreenLayer(cachedPatterns);
        if (compactLayer.asciiCtx && compactLayer.compact) {
            syncCompactLayer(cachedPatterns);
            startStarsLoop();
            return;
        }
        syncCompactLayer(cachedPatterns);
        startStarsLoop();
        break;
    }
});
chatModeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

const compactHost = document.querySelector('.chat-body');
if (compactHost && typeof ResizeObserver !== 'undefined') {
    const compactResizeObserver = new ResizeObserver(scheduleCompactLayerSync);
    compactResizeObserver.observe(compactHost);
}
