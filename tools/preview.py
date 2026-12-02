"""Собирает одну страницу-превью (всё внутри: код, стили, шрифты, портреты 128 px) — для показа без сайта.
Запуск: ESBUILD=<путь к esbuild> python3 tools/preview.py <куда.html> [--artifact]
--artifact: без обёртки doctype/html/head/body (артефакт claude.ai добавляет её сам).
Нужны esbuild (npm i esbuild) и Pillow. В само приложение не входит.
"""
import base64, io, json, os, pathlib, re, subprocess, sys
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith('--')]
artifact = '--artifact' in sys.argv
out = pathlib.Path(args[0] if args else 'preview.html')
esbuild = os.environ.get('ESBUILD', 'esbuild')

js = subprocess.run([esbuild, str(ROOT / 'js/main.js'), '--bundle', '--format=esm', '--minify', '--target=es2020', '--charset=utf8'],
                    check=True, capture_output=True, text=True).stdout
b64 = lambda data: base64.b64encode(data).decode()
emblem = 'data:image/svg+xml;base64,' + b64((ROOT / 'icons/emblem.svg').read_bytes())
js = js.replace('icons/emblem.svg', emblem).replace('</script', '<\\/script')

css = (ROOT / 'css/app.css').read_text()
css = re.sub(r'url\(\.\./fonts/([\w-]+\.woff2)\)', lambda m: f"url(data:font/woff2;base64,{b64((ROOT / 'fonts' / m.group(1)).read_bytes())})", css)

portraits = {}
for f in sorted((ROOT / 'portraits').glob('*.webp')):
    im = Image.open(f).convert('RGB').resize((128, 128), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=72)
    portraits[f.stem] = 'data:image/webp;base64,' + b64(buf.getvalue())

html = f"""<!doctype html>
<html lang="ru" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>Лист героя</title>
<meta name="theme-color" content="#0b0f17">
<meta name="color-scheme" content="dark light">
<style>{css}</style>
<script>
try {{ var ix = JSON.parse(localStorage.getItem('lh:index') || 'null'), st = ix && ix.settings || {{}};
  var th = st.theme === 'light' ? 'light' : st.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : 'dark';
  document.documentElement.dataset.theme = th; if (st.scale) document.documentElement.style.fontSize = (st.scale * 100) + '%'; }} catch (e) {{}}
window.LH_PREVIEW = 1;
window.LH_PORTRAITS = {json.dumps(portraits)};
</script>
</head>
<body>
<div id="app"><div class="boot"><img src="{emblem}" alt="" width="72" height="72"></div></div>
<script type="module">{js}</script>
</body>
</html>
"""
if artifact:  # артефакт сам оборачивает страницу: оставляем заголовок, стили, скрипты и тело
    html = html.replace('<!doctype html>\n<html lang="ru" data-theme="dark">\n<head>\n<meta charset="utf-8">\n', '')
    html = re.sub(r'<meta name="viewport"[^>]*>\n', '', html)
    for t in ('</head>\n', '<body>\n', '</body>\n', '</html>\n'):
        html = html.replace(t, '')
out.write_text(html)
print(out, round(len(html) / 1024), 'КБ')
