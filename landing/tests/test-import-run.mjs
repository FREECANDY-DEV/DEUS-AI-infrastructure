import puppeteer from 'puppeteer';
import { fileURLToPath } from 'url';
import path from 'path';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8766/docs.html?test=1';
const assetUrl = process.argv[3] || '/test-data/sample-persons.tsv';

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
page.on('pageerror', (err) => console.error('PAGE ERROR:', err.message));
page.on('console', (msg) => {
    const t = msg.text();
    if (/error|fail|crash/i.test(t)) console.log('CONSOLE:', t);
});

console.log('Loading', baseUrl);
await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 120000 });
await page.waitForFunction(() => typeof window.__deusTestDirectImport === 'function', { timeout: 120000 });

console.log('Running direct import for', assetUrl);
const result = await page.evaluate(async (url) => window.__deusTestDirectImport(url), assetUrl);
console.log('Import result:', JSON.stringify(result, null, 2));

const cardCheck = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.dossier-card:not(.new-card):not(.dossier-card-skeleton)')];
    const sample = cards.slice(0, 3).map(card => ({
        name: card.querySelector('.name')?.textContent?.trim() || '',
        gender: card.querySelector('.card-gender')?.textContent?.trim() || '',
        subtitle: card.querySelector('.card-subtitle')?.textContent?.trim() || ''
    }));
    return { cardCount: cards.length, sample };
});
console.log('Grid cards:', JSON.stringify(cardCheck, null, 2));

if (result.phase !== 'done' || result.created < 1) {
    console.error('TEST FAILED: import did not complete successfully');
    process.exitCode = 1;
} else if (!cardCheck.sample.some(c => c.name && c.gender)) {
    console.error('TEST FAILED: cards missing name/gender under avatar');
    process.exitCode = 1;
} else {
    console.log('TEST PASSED');
}

await browser.close();
