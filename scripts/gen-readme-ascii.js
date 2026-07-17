const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

const fontsPath = fs.existsSync(path.join(root, 'landing', 'Chat_Fonts.txt'))
    ? path.join(root, 'landing', 'Chat_Fonts.txt')
    : path.join(root, 'Chat_Fonts.txt');
const text = fs.readFileSync(fontsPath, 'utf8');
const patterns = text.split(/\n\s*\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const names = ['Eye', 'Wave', 'Figure', 'Portrait', 'Orb'];
const emojis = ['👁', '🌊', '🎭', '🖼', '🌑'];

function toOneLine(art) {
    return art
        .split(/\r?\n/)
        .map((l) => l.trimEnd())
        .filter((l) => l.length > 0)
        .join('');
}

function compactLineBlock(oneLine, caption) {
    let html = '<div align="center">\n\n';
    html += '<sub>\n\n';
    html += `<pre>${oneLine}</pre>\n\n`;
    html += '</sub>\n\n';
    if (caption) html += caption + '\n\n';
    html += '</div>';
    return html;
}

function scrollStripBlock(lines, caption) {
    const body = lines.join('\n');
    let html = '<div align="center">\n\n';
    html += '<sub>\n\n';
    html += `<pre>${body}</pre>\n\n`;
    html += '</sub>\n\n';
    if (caption) html += caption + '\n\n';
    html += '</div>';
    return html;
}

const oneLines = patterns.map(toOneLine);

const hero = compactLineBlock(
    oneLines[0],
    '<sub>👁 <b>Chat_Fonts.txt</b> · pattern 1 · one-line · same glyphs as chat background</sub>'
);

const grid = scrollStripBlock(
    [oneLines.join('  ')],
    '<sub>chat wallpaper · all 5 patterns · one scrollable line · <code>landing/Chat_Fonts.txt</code></sub>'
);

let gallery = '';
patterns.forEach((p, i) => {
    gallery += `\n**${emojis[i]} ${names[i]}** · pattern ${i + 1}\n\n`;
    gallery += compactLineBlock(oneLines[i], '') + '\n';
});

const footer = compactLineBlock(oneLines[0], '');

const out = { hero, grid, gallery, footer };
fs.writeFileSync(path.join(root, 'readme-ascii-fragments.json'), JSON.stringify(out, null, 2));
console.log('OK', Object.keys(out), 'max line chars:', Math.max(...oneLines.map((l) => l.length)));
