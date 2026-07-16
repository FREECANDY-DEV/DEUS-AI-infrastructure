const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, 'index.html');
const mainJsPath = path.join(__dirname, 'main.js');

let html = fs.readFileSync(indexPath, 'utf8');
const mainJs = fs.readFileSync(mainJsPath, 'utf8');

// The problem: the refactoring script matched a </script> inside a template literal
// and split the script in two. We need to:
// 1. Remove the broken <script type="module" src="main.js"></script> line
// 2. Re-inline main.js content right after the existing inline script fragment
// 3. Close the script tag properly
// 4. Then re-extract the FULL script properly

// Step 1: Remove the main.js reference
html = html.replace('<script type="module" src="main.js"></script>\n', '');

// Step 2: Find the opening <script> at the right place (line 209 area)
// We need to find the <script> that starts the main inline block
// It starts after the preview iframe section
const scriptOpenMatch = html.match(/    <script>\n        const noiseCanvas/);
if (!scriptOpenMatch) {
    console.error('Could not find the main script opening tag');
    process.exit(1);
}

const scriptStart = html.indexOf(scriptOpenMatch[0]);

// Find where the incomplete inline script currently ends (it should be right before the Live Preview comment)
// The inline script currently has no </script> because the refactor removed it
// It flows directly into the HTML for livePreviewPanel
// We need to find the boundary

// The inline portion ends at the line just before "<!-- Live Preview Modal -->"
const livePreviewComment = '    <!-- Live Preview Modal -->';
const livePreviewIdx = html.indexOf(livePreviewComment);

if (livePreviewIdx === -1) {
    console.error('Could not find Live Preview comment');
    process.exit(1);
}

// Get the content between <script> and the live preview comment
const beforeScript = html.substring(0, scriptStart);
const inlineScriptContent = html.substring(scriptStart + '    <script>\n'.length, livePreviewIdx);
const afterLivePreview = html.substring(livePreviewIdx);

// Step 3: Reconstruct the full script by concatenating the inline fragment + main.js content
const fullScript = inlineScriptContent.trimEnd() + '\n' + mainJs;

// Step 4: Write the full script to main.js
fs.writeFileSync(mainJsPath, fullScript);

// Step 5: Rebuild index.html with just the script src reference
const newHtml = beforeScript + '    <script src="main.js"></script>\n' + afterLivePreview;
fs.writeFileSync(indexPath, newHtml);

console.log(`Successfully reconstructed main.js (${fullScript.length} bytes)`);
console.log(`Updated index.html (${newHtml.length} bytes)`);
