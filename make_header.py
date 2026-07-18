import base64

with open('frontend/public/eye.png', 'rb') as f:
    encoded_string = base64.b64encode(f.read()).decode('utf-8')

data_uri = f"data:image/png;base64,{encoded_string}"

with open('capsule.svg', 'r', encoding='utf-8') as f:
    svg = f.read()

# Position the eye further left to add space
image_tag = f'<image href="{data_uri}" x="30%" y="30" width="120" height="120" />'

# Push DEUS text right
svg = svg.replace('x="50%"', 'x="55%"')
# Push subtext right
svg = svg.replace('x="62%"', 'x="65%"')

# Insert before the first <text
svg = svg.replace('<text text-anchor="middle"', image_tag + '\n         <text text-anchor="middle"', 1)

with open('readme-assets/deus-header.svg', 'w', encoding='utf-8') as f:
    f.write(svg)

print("Done")
