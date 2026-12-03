// Запуск: данные, отрисовка, офлайн-режим, установка, экран без сна.
import { html, render } from './vendor/preact-htm.js';
import { S, load, emit, settings, flush, hero } from './store.js';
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

// Ярлыки значка (долгое нажатие на иконку): ?tab=bag, ?open=glance
try {
  const q = new URLSearchParams(location.search);
  const t = q.get('tab');
  if (t && /^(hero|skills|bag|notes)$/.test(t) && hero()) S.ui.tab = t;
  if (q.get('open') === 'glance' && hero()) S.ui.glance = true;
  if (t || q.get('open')) history.replaceState(null, '', location.pathname);
} catch (e) { /* ничего */ }

render(html`<${App} />`, document.getElementById('app'));
document.documentElement.classList.add('ready');

// Клавиатура: шторка встаёт над ней, поле с курсором не уходит под неё.
// iPhone: клавиатура не меняет страницу, сдвигаем шторку на её высоту (--kb).
// Android (interactive-widget=resizes-content): страница сама ужимается, отмечаем только «клавиатура открыта».
const vv = window.visualViewport;
const root = document.documentElement;
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && !a.classList.contains('kb-primer') && a.type !== 'range'; };
let tall = 0, tallW = 0, pullUntil = 0;   // поле подтягиваем в вид только сразу после открытия клавиатуры или смены поля
function keepInView() {
  const a = document.activeElement;
  if (!typing() || !a.closest('.sheet')) return;
  const box = a.closest('.sheet-b');
  if (!box) return;
  const r = a.getBoundingClientRect(), b = box.getBoundingClientRect();
  const pad = 12;
  if (r.bottom > b.bottom - pad) box.scrollTop += r.bottom - b.bottom + pad;
  else if (r.top < b.top + pad) box.scrollTop -= b.top + pad - r.top;
}
if (vv) {
  let t = 0, wasOpen = false;
  const kb = focus => {
    if (window.innerWidth !== tallW) { tallW = window.innerWidth; tall = 0; }
    tall = Math.max(tall, window.innerHeight);
    const gap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    const open = gap > 60 || (typing() && tall - vv.height > 120);
    root.style.setProperty('--kb', (gap > 60 ? gap : 0) + 'px');
    root.style.setProperty('--vvh', vv.height + 'px');
    root.style.setProperty('--vvt', vv.offsetTop + 'px');
    root.classList.toggle('kb-open', open);
    if (open && (!wasOpen || focus === true)) pullUntil = Date.now() + 900;   // клавиатура выезжает с анимацией — несколько событий подряд
    wasOpen = open;
    clearTimeout(t);
    if (open && Date.now() < pullUntil) t = setTimeout(keepInView, 60);
  };
  vv.addEventListener('resize', () => kb());
  vv.addEventListener('scroll', () => kb());
  document.addEventListener('focusin', () => setTimeout(() => kb(true), 30));
  document.addEventListener('focusout', () => setTimeout(() => kb(), 30));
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
