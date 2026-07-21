import sys

with open('C:\\Users\\emilt\\OneDrive\\Desktop\\DEUS-AI-infrastructure\\landing\\bounty\\index.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Let's fix the extra closing divs
target = """            </div>
        </div>

                    </div>
        </div>

        <div class="glass-box" style="margin-top: 20px;">"""

replacement = """            </div>
        </div>

        <div class="glass-box" style="margin-top: 20px;">"""

if target in html:
    html = html.replace(target, replacement)
    
    with open('C:\\Users\\emilt\\OneDrive\\Desktop\\DEUS-AI-infrastructure\\landing\\bounty\\index.html', 'w', encoding='utf-8') as f:
        f.write(html)
    print("Fixed extra closing divs!")
else:
    print("Target not found! Let's try a softer match.")
    target2 = """                    </div>
        </div>

        <div class="glass-box" style="margin-top: 20px;">"""
    if target2 in html:
        html = html.replace(target2, """        <div class="glass-box" style="margin-top: 20px;">""")
        with open('C:\\Users\\emilt\\OneDrive\\Desktop\\DEUS-AI-infrastructure\\landing\\bounty\\index.html', 'w', encoding='utf-8') as f:
            f.write(html)
        print("Fixed extra closing divs (soft match)!")
    else:
        print("Still not found.")

