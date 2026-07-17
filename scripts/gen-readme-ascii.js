const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const assetsDir = path.join(root, 'readme-assets');

const fontsPath = fs.existsSync(path.join(root, 'landing', 'Chat_Fonts.txt'))
    ? path.join(root, 'landing', 'Chat_Fonts.txt')
    : path.join(root, 'Chat_Fonts.txt');
const text = fs.readFileSync(fontsPath, 'utf8');
const patterns = text.split(/\n\s*\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const names = ['eye', 'wave', 'figure', 'portrait', 'orb'];
const labels = ['Eye', 'Wave', 'Figure', 'Portrait', 'Orb'];
const emojis = ['👁', '🌊', '🎭', '🖼', '🌑'];

function escapeXml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function artToSvg(art, options = {}) {
    const {
        fontSize = 5.5,
        lineHeight = 1.05,
        fill = '#94a3b8',
        padding = 6,
    } = options;

    const lines = art
        .split(/\r?\n/)
        .map((line) => line.trimEnd())
        .filter((line) => line.length > 0);
    const maxLen = Math.max(...lines.map((line) => line.length), 1);
    const charWidth = fontSize * 0.62;
    const width = Math.ceil(maxLen * charWidth + padding * 2);
    const height = Math.ceil(lines.length * fontSize * lineHeight + padding * 2);

    const textNodes = lines
        .map((line, index) => {
            const y = padding + (index + 1) * fontSize * lineHeight;
            const x = width / 2;
            return `<text x="${x}" y="${y}" text-anchor="middle" font-family="'Courier New', Courier, monospace" font-size="${fontSize}" fill="${fill}">${escapeXml(line)}</text>`;
        })
        .join('\n');

    return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img">`,
        textNodes,
        '</svg>',
    ].join('\n');
}

function imgBlock(src, alt, width) {
    let html = '<div align="center">\n\n';
    html += `<img width="${width}" alt="${escapeXml(alt)}" src="${src}"/>\n\n`;
    html += '</div>';
    return html;
}

if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
}

const svgFiles = patterns.map((pattern, index) => {
    const fileName = `pattern-${index + 1}-${names[index]}.svg`;
    const filePath = path.join(assetsDir, fileName);
    fs.writeFileSync(filePath, artToSvg(pattern), 'utf8');
    return fileName;
});

const hero = [
    '<div align="center">',
    '',
    `<img width="280" alt="DEUS eye ASCII from Chat_Fonts.txt" src="readme-assets/${svgFiles[0]}"/>`,
    '',
    '<sub>👁 <b>Chat_Fonts.txt</b> · pattern 1 · full art · scales to screen</sub>',
    '',
    '</div>',
].join('\n');

let grid = '<div align="center">\n\n<table>\n<tr>\n';
patterns.forEach((_, index) => {
    grid += `<td align="center" width="20%"><img width="100%" alt="${labels[index]}" src="readme-assets/${svgFiles[index]}"/></td>\n`;
});
grid += '</tr>\n</table>\n\n';
grid += '<sub>chat wallpaper · all 5 patterns · <code>landing/Chat_Fonts.txt</code></sub>\n\n';
grid += '</div>';

let gallery = '';
patterns.forEach((_, index) => {
    gallery += `\n**${emojis[index]} ${labels[index]}** · pattern ${index + 1}\n\n`;
    gallery += imgBlock(`readme-assets/${svgFiles[index]}`, `${labels[index]} ASCII`, '320') + '\n';
});

const footer = imgBlock(`readme-assets/${svgFiles[0]}`, 'DEUS eye ASCII footer', '220');

const out = { hero, grid, gallery, footer };
fs.writeFileSync(path.join(root, 'readme-ascii-fragments.json'), JSON.stringify(out, null, 2));
console.log('OK', svgFiles.join(', '));
