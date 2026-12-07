# Builds the app's quote list (www/js/quotes.js) from scripts/quotes.json.
# Run after editing the quotes:  python3 scripts/make-quotes.py
import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
quotes = json.load(open(os.path.join(root, 'scripts', 'quotes.json')))

js = '// Made by scripts/make-quotes.py from scripts/quotes.json. Edit that file, not this one.\n'
js += 'export const QUOTES = ' + json.dumps([{'text': t, 'author': a} for t, a in quotes], ensure_ascii=False, indent=2) + ';\n\n'
js += 'export const randomQuote = (random = Math.random) => QUOTES[Math.floor(random() * QUOTES.length)];\n'
open(os.path.join(root, 'www', 'js', 'quotes.js'), 'w').write(js)

print(len(quotes), 'quotes written')
