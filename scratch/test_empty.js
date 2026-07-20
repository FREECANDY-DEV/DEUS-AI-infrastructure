const puppeteer = require('puppeteer');

(async () => {
    const browser = await puppeteer.launch({ headless: 'new' });
    const page = await browser.newPage();
    
    await page.goto('http://localhost:3001/docs/?reset=1', { waitUntil: 'networkidle2' });
    
    await new Promise(r => setTimeout(r, 5000));
    
    const elements = await page.evaluate(() => {
        const info = document.querySelector('.docs-pagination-status');
        return {
            pagination: info ? info.innerText : null
        };
    });
    
    console.log(elements);
    
    await browser.close();
})();
