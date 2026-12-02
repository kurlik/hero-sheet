// Запуск: данные, отрисовка, офлайн-режим, установка, экран без сна.
import { html, render } from './vendor/preact-htm.js';
import { S, load, emit, settings, flush } from './store.js';
import { SPRITE } from './icons.js';
import { App, applyLook } from './app.js';

document.body.insertAdjacentHTML('afterbegin', SPRITE);
load();
applyLook(settings());

// Раскладка: телефон — одна колонка, планшет — две, широкий экран — три
const mqWide = window.matchMedia('(min-width: 720px)');
const mqX = window.matchMedia('(min-width: 1180px)');
const mqStandalone = window.matchMedia('(display-mode: standalone)');
function layout() {
  S.ui.wide = mqWide.matches;
  S.ui.xwide = mqX.matches;
  S.ui.standalone = mqStandalone.matches || navigator.standalone === true;
  document.documentElement.classList.toggle('wide', S.ui.wide);
  emit();
}
[mqWide, mqX, mqStandalone].forEach(m => m.addEventListener && m.addEventListener('change', layout));
layout();

render(html`<${App} />`, document.getElementById('app'));
document.documentElement.classList.add('ready');

// Клавиатура на iPhone: поднимаем шторку над ней
const vv = window.visualViewport;
if (vv) {
  const kb = () => {
    const gap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--kb', (gap > 60 ? gap : 0) + 'px');
    document.documentElement.classList.toggle('kb-open', gap > 60);
    document.documentElement.style.setProperty('--vvh', vv.height + 'px');
  };
  vv.addEventListener('resize', kb);
  vv.addEventListener('scroll', kb);
  kb();
}

// Установка (Android, компьютер)
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.ui.installEvt = e; emit(); });
window.addEventListener('appinstalled', () => { S.ui.installEvt = null; S.ui.standalone = true; emit(); });

// Не гасить экран
let lock = null;
async function wake() {
  const want = settings().wake && document.visibilityState === 'visible';
  try {
    if (want && !lock && 'wakeLock' in navigator) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } else if (!want && lock) { await lock.release(); lock = null; }
  } catch (e) { lock = null; }
}
document.addEventListener('visibilitychange', wake);
window.addEventListener('lh-settings', wake);
wake();

// Офлайн и обновления
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.LH_PREVIEW) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      // Обновление — только если рядом есть прежний работающий SW. Первая установка не в счёт
      // (в Safari событие «installed» может прийти, когда новый SW уже взял страницу).
      const offer = w => { if (w && navigator.serviceWorker.controller && reg.active && reg.active !== w) { S.ui.update = w; emit(); } };
      if (reg.waiting) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
      });
      // Первое открытие: новый SW берёт страницу под себя (clients.claim) — это не обновление, перезагружать не надо
      let reloading = false, ctrl = navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        const had = ctrl; ctrl = navigator.serviceWorker.controller;
        if (reloading || !had) return;
        reloading = true;
        flush();
        location.reload();
      });
      // проверять обновления, когда приложение снова открывают
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    } catch (e) { /* без офлайна тоже работает */ }
  });
}
