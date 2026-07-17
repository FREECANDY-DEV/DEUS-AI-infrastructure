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

const GRID = { cols: 6, rows: 5, padX: 10, padY: 12, jitter: 0.08 };

async function loadChatFontPatterns() {
    try {
        const res = await fetch('Chat_Fonts.txt', { cache: 'no-store' });
        if (res.ok) {
            const text = await res.text();
            const patterns = text.split(/\n\s*\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 0);
            if (patterns.length) return patterns;
        }
    } catch (e) {
        console.error('Failed to load Chat_Fonts.txt for ASCII background', e);
    }
    return FALLBACK_PATTERNS.slice();
}

function populatePatternGrid(container, patterns, itemClass) {
    container.innerHTML = '';

    const { cols, rows, padX, padY, jitter } = GRID;
    const total = cols * rows;
    const innerW = 100 - padX * 2;
    const innerH = 100 - padY * 2;
    const cellW = innerW / cols;
    const cellH = innerH / rows;
    const vw = Math.max(window.innerWidth || 1200, 320);
    const baseFont = Math.max(5.2, Math.min(7.5, vw * 0.0055));

    for (let i = 0; i < total; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const jitterX = (Math.random() - 0.5) * cellW * jitter;
        const jitterY = (Math.random() - 0.5) * cellH * jitter;
        const left = padX + cellW * col + cellW * 0.5 + jitterX;
        const top = padY + cellH * row + cellH * 0.5 + jitterY;

        const el = document.createElement('div');
        el.className = itemClass;
        el.textContent = patterns[Math.floor(Math.random() * patterns.length)];

        const fontSize = (baseFont + Math.random() * 1.4).toFixed(2);
        const scale = (0.52 + Math.random() * 0.16).toFixed(2);
        const rot = ((Math.random() - 0.5) * 14).toFixed(1);
        el.style.left = `${left}%`;
        el.style.top = `${top}%`;
        el.style.fontSize = `${fontSize}px`;
        el.style.transform = `translate(-50%, -50%) scale(${scale}) rotate(${rot}deg)`;

        container.appendChild(el);
    }
}

async function initDeusAsciiBackgrounds() {
    const patterns = await loadChatFontPatterns();
    const full = document.getElementById('asciiBackgroundPattern');
    if (full) {
        populatePatternGrid(full, patterns, 'ascii-bg-art');
    }
}

window.deusInitAsciiBackgrounds = initDeusAsciiBackgrounds;
window.deusReloadAsciiBackground = initDeusAsciiBackgrounds;

document.addEventListener('DOMContentLoaded', initDeusAsciiBackgrounds);
if (document.readyState === 'complete' || document.readyState === 'interactive') {
    initDeusAsciiBackgrounds();
}

let resizeTimer;
window.addEventListener('resize', () => {
    if (!document.body.classList.contains('chat-scrolled-down')) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(initDeusAsciiBackgrounds, 150);
});

const chatModeObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
        if (mutation.attributeName === 'class' && document.body.classList.contains('chat-scrolled-down')) {
            initDeusAsciiBackgrounds();
            break;
        }
    }
});
chatModeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
