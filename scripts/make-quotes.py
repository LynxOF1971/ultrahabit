# Builds the quote lists for the app and the Android widget from scripts/quotes.json.
# Run after editing the quotes:  python3 scripts/make-quotes.py
import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
quotes = json.load(open(os.path.join(root, 'scripts', 'quotes.json')))

js = '// Made by scripts/make-quotes.py from scripts/quotes.json. Edit that file, not this one.\n'
js += 'export const QUOTES = ' + json.dumps([{'text': t, 'author': a} for t, a in quotes], ensure_ascii=False, indent=2) + ';\n\n'
js += 'export const randomQuote = (random = Math.random) => QUOTES[Math.floor(random() * QUOTES.length)];\n'
open(os.path.join(root, 'www', 'js', 'quotes.js'), 'w').write(js)

def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace("'", "\\'").replace('"', '\\"')
xml = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Made by scripts/make-quotes.py from scripts/quotes.json. Edit that file, not this one. -->\n<resources>\n'
for name, idx in (('quote_text', 0), ('quote_author', 1)):
    xml += f'    <string-array name="{name}">\n' + ''.join(f'        <item>{esc(q[idx])}</item>\n' for q in quotes) + '    </string-array>\n'
xml += '</resources>\n'
open(os.path.join(root, 'android', 'app', 'src', 'main', 'res', 'values', 'quotes.xml'), 'w').write(xml)
print(len(quotes), 'quotes written')
