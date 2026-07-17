const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
require('./gen-readme-ascii.js');

const fragments = JSON.parse(fs.readFileSync(path.join(root, 'readme-ascii-fragments.json'), 'utf8'));
Object.keys(fragments).forEach((k) => {
    fragments[k] = fragments[k].replace(/\r\n/g, '\n');
});

let readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n');

const heroStart = '<!-- DEUS_ASCII_HERO -->';
const heroEnd = '<!-- /DEUS_ASCII_HERO -->';
const gridStart = '<!-- DEUS_ASCII_GRID -->';
const gridEnd = '<!-- /DEUS_ASCII_GRID -->';
const galleryStart = '<!-- DEUS_ASCII_GALLERY -->';
const galleryEnd = '<!-- /DEUS_ASCII_GALLERY -->';
const footerStart = '<!-- DEUS_ASCII_FOOTER -->';
const footerEnd = '<!-- /DEUS_ASCII_FOOTER -->';

function replaceBlock(text, start, end, inner) {
    const re = new RegExp(`${start}[\\s\\S]*?${end}`);
    if (!re.test(text)) {
        throw new Error(`Missing block markers: ${start}`);
    }
    return text.replace(re, `${start}\n${inner}\n${end}`);
}

if (!readme.includes(heroStart)) {
    readme = readme.replace(
        /<br\/>\n\n```text[\s\S]*?<\/sub>\n\n<br\/><br\/>/,
        `<br/>\n\n${heroStart}\nPLACEHOLDER\n${heroEnd}\n\n<br/><br/>`
    );
}
if (!readme.includes(gridStart)) {
    readme = readme.replace(
        /<!-- ascii wallpaper strip -->[\s\S]*?\n\n<\/div>\n\n---/,
        `<!-- ascii wallpaper strip -->\n${gridStart}\nPLACEHOLDER\n${gridEnd}\n\n</div>\n\n---`
    );
}
if (!readme.includes(galleryStart)) {
    readme = readme.replace(
        /<details>[\s\S]*?<\/details>/,
        `<details>\n<summary>🎨 <b>peek the ASCII wallpaper</b> <code>(all 5 patterns from Chat_Fonts.txt)</code></summary>\n\n<br/>\n${galleryStart}\nPLACEHOLDER\n${galleryEnd}\n<sub>same file as chat <code>#chatPatternBg</code> · 6×5 grid · low opacity · random rotation</sub>\n\n</details>`
    );
}
if (!readme.includes(footerStart)) {
    readme = readme.replace(
        /<br\/>\n\n```text[\s\S]*?\n```\n\n\*\*👁 built for agents/,
        `<br/>\n\n${footerStart}\nPLACEHOLDER\n${footerEnd}\n\n**👁 built for agents`
    );
}

readme = replaceBlock(readme, heroStart, heroEnd, fragments.hero);
readme = replaceBlock(readme, gridStart, gridEnd, fragments.grid);
readme = replaceBlock(readme, galleryStart, galleryEnd, fragments.gallery.trim());
readme = replaceBlock(readme, footerStart, footerEnd, fragments.footer);

fs.writeFileSync(path.join(root, 'README.md'), readme, 'utf8');
try {
    fs.unlinkSync(path.join(root, 'readme-ascii-fragments.json'));
} catch (_) {}
console.log('README ASCII blocks updated from Chat_Fonts.txt');
