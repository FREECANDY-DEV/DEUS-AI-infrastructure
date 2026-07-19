import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const landingDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8765;

function startServer() {
    return new Promise((resolve) => {
        const server = spawn('python', ['-m', 'http.server', String(PORT)], {
            cwd: landingDir,
            stdio: 'ignore',
        });
        setTimeout(() => resolve(server), 800);
    });
}

async function runAnimationSyncCheck(page, direction) {
    const triggerPromise = direction === 'expand'
        ? page.evaluate(() => window.deusExpandChatToFullscreen({ animate: true, fast: true }))
        : page.evaluate(() => window.deusCollapseChatFromFullscreen({ animate: true, fast: true }));

    await triggerPromise;

    const checkpoints = [];
    for (let i = 0; i < 14; i += 1) {
        await page.waitForTimeout(40);
        checkpoints.push(await page.evaluate(() => {
            const container = document.querySelector('.container');
            const ascii = document.getElementById('asciiBackgroundPattern');
            return {
                animating: document.body.classList.contains('chat-expand-flip')
                    || document.body.classList.contains('chat-collapse-flip'),
                containerTransform: container ? getComputedStyle(container).transform : 'none',
                asciiTransform: ascii ? getComputedStyle(ascii).transform : 'none',
                asciiOpacity: ascii ? parseFloat(getComputedStyle(ascii).opacity) : 0,
            };
        }));
    }

    const animatingSamples = checkpoints.filter((s) => s.animating);
    const parseScale = (transform) => {
        if (!transform || transform === 'none') return null;
        const match = transform.match(/matrix\(([^)]+)\)/);
        if (!match) return null;
        const parts = match[1].split(',').map((v) => parseFloat(v.trim()));
        if (parts.length < 4) return null;
        return { sx: parts[0], sy: parts[3] };
    };
    const scaleDelta = (a, b) => {
        if (!a || !b) return 0;
        return Math.max(Math.abs(a.sx - b.sx), Math.abs(a.sy - b.sy));
    };

    let maxScaleDrift = 0;
    let matchedFrames = 0;
    let opacityIssues = 0;
    for (const sample of animatingSamples) {
        const cScale = parseScale(sample.containerTransform);
        const aScale = parseScale(sample.asciiTransform);
        if (cScale && aScale) {
            matchedFrames += 1;
            maxScaleDrift = Math.max(maxScaleDrift, scaleDelta(cScale, aScale));
        }
        if (sample.asciiOpacity < 0.99) opacityIssues += 1;
    }

    return {
        label: direction,
        animatingFrames: animatingSamples.length,
        matchedFrames,
        maxScaleDrift,
        opacityIssues,
        pass: animatingSamples.length >= 4
            && matchedFrames >= 4
            && maxScaleDrift < 0.02
            && opacityIssues === 0,
    };
}

const server = await startServer();
let exitCode = 0;

try {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.deusExpandChatToFullscreen === 'function');

    await page.evaluate(() => {
        document.body.classList.remove('intro-mode-active');
        document.querySelector('.container')?.classList.remove('intro-mode');
    });
    await page.waitForTimeout(300);

    const expandResult = await runAnimationSyncCheck(page, 'expand');
    await page.waitForTimeout(250);
    const collapseResult = await runAnimationSyncCheck(page, 'collapse');

    const results = [expandResult, collapseResult];
    for (const result of results) {
        console.log(JSON.stringify(result));
        if (!result.pass) exitCode = 1;
    }

    await browser.close();
} catch (error) {
    console.error(error);
    exitCode = 1;
} finally {
    server.kill();
    process.exit(exitCode);
}
