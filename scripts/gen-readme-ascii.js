const fs = require('fs');
const path = require('path');

const fontsPath = fs.existsSync(path.join(__dirname, '..', 'landing', 'Chat_Fonts.txt'))
    ? path.join(__dirname, '..', 'landing', 'Chat_Fonts.txt')
    : path.join(__dirname, '..', 'Chat_Fonts.txt');
const text = fs.readFileSync(fontsPath, 'utf8');
const patterns = text.split(/\n\s*\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const names = ['Eye', 'Wave', 'Figure', 'Portrait', 'Orb'];
const emojis = ['👁', '🌊', '🎭', '🖼', '🌑'];

function centerArt(art) {
    const lines = art.split(/\r?\n/);
    const maxLen = Math.max(...lines.map((l) => l.length));
    return lines
        .map((l) => ' '.repeat(Math.max(0, Math.floor((maxLen - l.length) / 2))) + l)
        .join('\n');
}

function preBlock(art, caption) {
    let html = '<div align="center">\n\n<pre align="center">\n';
    html += centerArt(art);
    html += '\n</pre>\n\n';
    if (caption) html += caption + '\n\n';
    html += '</div>';
    return html;
}

let hero = preBlock(
    patterns[0],
    '<sub>👁 <b>Chat_Fonts.txt</b> · pattern 1 · same intro eye as the landing chat</sub>'
);

let grid = '<div align="center">\n\n<table>\n';
for (let i = 0; i < 6; i++) {
    if (i % 3 === 0) grid += '<tr>\n';
    const p = patterns[i % patterns.length];
    grid += `<td valign="top" align="center"><pre align="center">\n${centerArt(p)}\n</pre></td>\n`;
    if (i % 3 === 2) grid += '</tr>\n';
}
grid += '</table>\n\n';
grid += '<sub>chat background · 6×5 tile grid · loaded from <code>landing/Chat_Fonts.txt</code></sub>\n\n';
grid += '</div>';

let gallery = '';
patterns.forEach((p, i) => {
    gallery += `\n**${emojis[i]} ${names[i]}** · Chat_Fonts pattern ${i + 1}\n\n`;
    gallery += preBlock(p, '') + '\n';
});

let footer = preBlock(patterns[0], '');

const out = { hero, grid, gallery, footer };
fs.writeFileSync(path.join(__dirname, '..', 'readme-ascii-fragments.json'), JSON.stringify(out, null, 2));
console.log('OK', Object.keys(out));
