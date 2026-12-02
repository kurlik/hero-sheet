"""Собирает js/icons.js из SVG Lucide (ISC). Запуск: python3 tools/gen_icons.py <папка с lucide svg>"""
import re, sys, pathlib
src = pathlib.Path(sys.argv[1])
out = pathlib.Path(__file__).resolve().parent.parent / 'js' / 'icons.js'
syms = []
for f in sorted(src.glob('*.svg')):
    body = f.read_text()
    inner = re.search(r'<svg[^>]*>(.*)</svg>', body, re.S).group(1)
    inner = re.sub(r'\s+', ' ', inner).replace(' />', '/>').strip()
    syms.append(f'<symbol id="i-{f.stem}" viewBox="0 0 24 24">{inner}</symbol>')
js = ('// Иконки: Lucide (https://lucide.dev), лицензия ISC. Файл собран tools/gen_icons.py.\n'
      'export const SPRITE = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">'
      + ''.join(syms) + '</svg>`;\n')
out.write_text(js)
print(len(syms), 'icons ->', out, out.stat().st_size, 'bytes')
