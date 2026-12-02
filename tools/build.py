"""Пишет sw.js: список файлов для офлайна и версию кэша по содержимому.
Запускать после любой правки файлов приложения:  python3 tools/build.py
Проверка без записи (для тестов):              python3 tools/build.py --check
"""
import hashlib, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CORE = ['index.html', 'manifest.webmanifest', 'css/app.css', 'icons/emblem.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png']
CORE += sorted(str(p.relative_to(ROOT)) for p in (ROOT / 'js').rglob('*.js'))
CORE += sorted(str(p.relative_to(ROOT)) for p in (ROOT / 'fonts').glob('*.woff2'))

def version():
    app = re.search(r"APP_VERSION = '([^']+)'", (ROOT / 'js/version.js').read_text()).group(1)
    h = hashlib.sha256()
    for f in CORE:
        h.update(f.encode()); h.update((ROOT / f).read_bytes())
    return f'{app}-{h.hexdigest()[:10]}'

def sw_text():
    files = ',\n  '.join(f"'./{f}'" for f in CORE)
    return f"""/* Лист героя: офлайн и обновления. Файл собирает tools/build.py — руками не править. */
const VERSION = 'lh-{version()}';
const PORTRAITS = 'lh-portraits-1';
const CORE = [
  './',
  {files}
];

self.addEventListener('install', e => {{
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, {{ cache: 'reload' }})))));
}});

self.addEventListener('activate', e => {{
  e.waitUntil((async () => {{
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION && k !== PORTRAITS).map(k => caches.delete(k)));
    await self.clients.claim();
  }})());
}});

self.addEventListener('message', e => {{ if (e.data === 'skip') self.skipWaiting(); }});

self.addEventListener('fetch', e => {{
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!u.pathname.startsWith(scope.pathname)) return;
  if (u.pathname.endsWith('/sw.js')) return;
  // портреты: берём из кэша, недостающие докачиваем и кладём в свой кэш
  if (u.pathname.includes('/portraits/')) {{
    e.respondWith(caches.open(PORTRAITS).then(async c => {{
      const hit = await c.match(r);
      if (hit) return hit;
      const res = await fetch(r);
      if (res.ok) c.put(r, res.clone());
      return res;
    }}));
    return;
  }}
  // страница и файлы приложения: из кэша этой версии, иначе из сети
  if (r.mode === 'navigate') {{
    e.respondWith(caches.match('./index.html', {{ cacheName: VERSION }}).then(m => m || fetch(r)));
    return;
  }}
  e.respondWith(caches.match(r, {{ cacheName: VERSION, ignoreSearch: true }}).then(m => m || fetch(r)));
}});
"""

if __name__ == '__main__':
    txt = sw_text()
    p = ROOT / 'sw.js'
    if '--check' in sys.argv:
        ok = p.exists() and p.read_text() == txt
        print('sw.js актуален' if ok else 'sw.js устарел: запусти python3 tools/build.py')
        sys.exit(0 if ok else 1)
    p.write_text(txt)
    print('sw.js:', version(), len(CORE), 'файлов')
