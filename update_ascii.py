import re

with open('README.md', 'r', encoding='utf-8') as f:
    text = f.read()

patterns = [
    '<img width="4.5%" alt="Eye" src="readme-assets/pattern-1-eye.svg"/>',
    '<img width="4.5%" alt="Wave" src="readme-assets/pattern-2-wave.svg"/>',
    '<img width="4.5%" alt="Figure" src="readme-assets/pattern-3-figure.svg"/>',
    '<img width="4.5%" alt="Portrait" src="readme-assets/pattern-4-portrait.svg"/>',
    '<img width="4.5%" alt="Orb" src="readme-assets/pattern-5-orb.svg"/>'
]

icons = patterns * 4
replacement_html = '<p align="center">\n' + '&nbsp;&nbsp;'.join(icons) + '\n</p>'

# The old text is between <p align="center"> and </p> under <!-- DEUS_ASCII_GRID -->
new_text = re.sub(r'<p align="center">.*?pattern-5-orb\.svg\"/>\n</p>', replacement_html, text, flags=re.DOTALL)

with open('README.md', 'w', encoding='utf-8') as f:
    f.write(new_text)

print('Updated ASCII grid size and spacing.')
