import re

# 1. Create spacer.svg
spacer_svg = '<svg width="10" height="10" xmlns="http://www.w3.org/2000/svg"></svg>'
with open('readme-assets/spacer.svg', 'w') as f:
    f.write(spacer_svg)

# 2. Update README.md
with open('README.md', 'r', encoding='utf-8') as f:
    text = f.read()

spacer = '<img width="1%" src="readme-assets/spacer.svg"/>'
patterns = [
    '<img width="3.8%" alt="Eye" src="readme-assets/pattern-1-eye.svg"/>',
    '<img width="3.8%" alt="Wave" src="readme-assets/pattern-2-wave.svg"/>',
    '<img width="3.8%" alt="Figure" src="readme-assets/pattern-3-figure.svg"/>',
    '<img width="3.8%" alt="Portrait" src="readme-assets/pattern-4-portrait.svg"/>',
    '<img width="3.8%" alt="Orb" src="readme-assets/pattern-5-orb.svg"/>'
]

icons = patterns * 4
replacement_html = '<p align="center"><nobr>' + spacer.join(icons) + '</nobr></p>'

# The old text is between <p align="center"> and </p>
new_text = re.sub(r'<p align="center">\n.*?\n</p>', replacement_html, text, flags=re.DOTALL)

with open('README.md', 'w', encoding='utf-8') as f:
    f.write(new_text)

print('Updated ASCII grid to use fluid spacers and nobr.')
