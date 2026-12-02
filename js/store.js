// Состояние приложения, сохранение на устройстве, отмена, файлы героев.
import { useState, useEffect } from './vendor/preact-htm.js';
import { uid, newHero, normalizeHero, TRACK_KINDS, statView } from './model.js';

const K_INDEX = 'lh:index';
const K_HERO = 'lh:hero:';
const FILE_APP = 'hero-sheet';

const DEFAULT_SETTINGS = { theme: 'dark', scale: 1, wake: false, vib: true };

export const S = {
  index: { v: 1, order: [], active: null, settings: { ...DEFAULT_SETTINGS }, backup: 0, persist: null },
  heroes: {},
  ui: {
    tab: 'hero', edit: false, sheet: null, toast: null, search: { skills: '', bag: '' },
    storageError: false, wide: false, xwide: false, standalone: false, installEvt: null, update: null,
  },
};

// ---------- подписка ----------
const subs = new Set();
let ver = 0, scheduled = false;
export function emit() {
  ver++;
  if (scheduled) return;
  scheduled = true;
  Promise.resolve().then(() => { scheduled = false; subs.forEach(f => f(ver)); });
}
export function useStore() {
  const [, set] = useState(0);
  useEffect(() => { subs.add(set); return () => subs.delete(set); }, []);
  return S;
}

// ---------- чтение и запись ----------
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) {
  try { localStorage.setItem(k, v); return true; }
  catch (e) { S.ui.storageError = true; return false; }
}
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* ничего */ } }

export function load() {
  let idx = null;
  try { idx = JSON.parse(lsGet(K_INDEX) || 'null'); } catch (e) { idx = null; }
  if (idx && Array.isArray(idx.order)) {
    S.index = { ...S.index, ...idx, settings: { ...DEFAULT_SETTINGS, ...(idx.settings || {}) } };
  }
  const order = [];
  for (const id of S.index.order) {
    let h = null;
    try { h = JSON.parse(lsGet(K_HERO + id) || 'null'); } catch (e) { h = null; }
    if (h) { S.heroes[id] = normalizeHero(h); order.push(id); }
  }
  S.index.order = order;
  if (!S.heroes[S.index.active]) S.index.active = order[0] || null;
  S.ui.tab = S.index.tab || 'hero';
}

const dirty = new Set();
let indexDirty = false, saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}
export function flush() {
  clearTimeout(saveTimer);
  let ok = true;
  for (const id of dirty) {
    const h = S.heroes[id];
    if (h) ok = lsSet(K_HERO + id, JSON.stringify(h)) && ok;
    else lsDel(K_HERO + id);
  }
  dirty.clear();
  if (indexDirty) { ok = lsSet(K_INDEX, JSON.stringify(S.index)) && ok; indexDirty = false; }
  if (ok && S.ui.storageError) { S.ui.storageError = false; emit(); }
  else if (!ok) emit();
}
export function touchIndex() { indexDirty = true; scheduleSave(); emit(); }

export const hero = () => S.heroes[S.index.active] || null;
export const settings = () => S.index.settings;

// Любая правка героя идёт через change(): сохраняет, перерисовывает и по желанию даёт «Отменить».
let lastSnap = null;
export function change(fn, undoText) {
  const h = hero();
  if (!h) return;
  const snap = undoText ? JSON.stringify(h) : null;
  const before = watch(h);
  fn(h);
  journal(h, before, watch(h));
  h.updated = Date.now();
  dirty.add(h.id);
  scheduleSave();
  if (undoText) {
    lastSnap = { id: h.id, json: snap };
    toast(undoText, 'Отменить', () => undoLast());
  }
  emit();
  askPersist();
}
// Снимок для «Отменить» у долгих действий (перетаскивание уголка): снять до, предложить после
export const snapshot = () => { const h = hero(); return h ? { id: h.id, json: JSON.stringify(h) } : null; };
export function offerUndo(snap, text) {
  if (!snap) return;
  lastSnap = snap;
  toast(text, 'Отменить', () => undoLast());
}

// ---------- журнал ----------
// Что следим: шкалы (и временные), числа плиток, деньги, количество вещей, состояния.
// Создание и удаление записей не пишем, только смену значения; повтор за минуту сливается в одну строку.
function watch(h) {
  const m = new Map();
  h.blocks.forEach(b => {
    if (b.type === 'tracks') b.items.forEach(t => {
      const n = t.name || TRACK_KINDS[t.kind].label;
      m.set('t' + t.id, [n, String(t.cur)]);
      if (t.kind === 'health') m.set('tt' + t.id, [n + ', временные', String(t.temp || 0)]);
    });
    if (b.type === 'stats') b.items.forEach(x => m.set('s' + x.id, [x.name || 'Характеристика', statView(x).big]));
    if (b.type === 'conds') b.items.forEach(c => m.set('c' + c.id, [c.name, null]));
  });
  h.bag.money.forEach(x => m.set('m' + x.id, [x.name || 'Деньги', String(x.value)]));
  h.bag.groups.forEach(g => g.items.forEach(it => m.set('i' + it.id, [it.name || 'Предмет', '×' + it.qty])));
  return m;
}
function journal(h, a, b) {
  const log = h.log || (h.log = []);
  const now = Date.now();
  const put = (k, x, from, to) => {
    const last = log[log.length - 1];
    if (last && last.k === k && now - last.t < 60000) {
      if (from === null) { log.pop(); return; }   // состояние наложили и сняли — как не было
      last.b = to; last.t = now; last.x = x;
      if (last.a === last.b) log.pop();
      return;
    }
    if (from === null) log.push({ t: now, k, x, a: '', b: '' });
    else if (from !== to) log.push({ t: now, k, x, a: from, b: to });
  };
  b.forEach(([x, v], k) => {
    const old = a.get(k);
    if (v === null) { if (!old) put(k, 'Наложено: ' + x, null, null); return; }
    if (old && old[1] !== v) put(k, x, old[1], v);
  });
  a.forEach(([x, v], k) => { if (v === null && !b.has(k)) put(k, 'Снято: ' + x, null, null); });
  if (log.length > 300) log.splice(0, log.length - 300);
}

function undoLast() {
  if (!lastSnap || !S.heroes[lastSnap.id]) return;
  S.heroes[lastSnap.id] = normalizeHero(JSON.parse(lastSnap.json));
  dirty.add(lastSnap.id);
  lastSnap = null;
  scheduleSave();
  hideToast();
  emit();
}

export function setSetting(k, v) { S.index.settings[k] = v; touchIndex(); window.dispatchEvent(new Event('lh-settings')); }
export function setTab(t) { S.ui.tab = t; S.index.tab = t; touchIndex(); }

// ---------- герои ----------
export function addHero(h, activate = true) {
  h = normalizeHero(h);
  if (S.heroes[h.id]) h.id = uid();
  S.heroes[h.id] = h;
  S.index.order.push(h.id);
  if (activate) S.index.active = h.id;
  dirty.add(h.id);
  touchIndex();
  askPersist();
  return h;
}
export function createHero(name) { return addHero(newHero(name)); }
export function switchHero(id) {
  if (!S.heroes[id]) return;
  S.index.active = id;
  S.ui.edit = false;
  touchIndex();
}
export function duplicateHero(id) {
  const src = S.heroes[id];
  if (!src) return null;
  const copy = JSON.parse(JSON.stringify(src));
  copy.id = uid();
  copy.name = (src.name || 'Герой') + ' (копия)';
  copy.created = copy.updated = Date.now();
  const h = addHero(copy, false);
  const at = S.index.order.indexOf(id);
  S.index.order.splice(S.index.order.indexOf(h.id), 1);
  S.index.order.splice(at + 1, 0, h.id);
  touchIndex();
  return h;
}
let lastDeleted = null;
export function deleteHero(id) {
  const h = S.heroes[id];
  if (!h) return;
  const pos = S.index.order.indexOf(id);
  lastDeleted = { hero: h, pos, wasActive: S.index.active === id };
  delete S.heroes[id];
  S.index.order.splice(pos, 1);
  if (S.index.active === id) S.index.active = S.index.order[0] || null;
  dirty.add(id);
  touchIndex();
  toast(`Герой «${h.name || 'Без имени'}» удалён`, 'Вернуть', () => {
    if (!lastDeleted) return;
    const { hero: hh, pos: p, wasActive } = lastDeleted;
    S.heroes[hh.id] = hh;
    S.index.order.splice(Math.min(p, S.index.order.length), 0, hh.id);
    if (wasActive || !S.index.active) S.index.active = hh.id;
    dirty.add(hh.id);
    lastDeleted = null;
    hideToast();
    touchIndex();
  });
}
export function moveHero(from, to) {
  const o = S.index.order;
  const [x] = o.splice(from, 1);
  o.splice(to, 0, x);
  touchIndex();
}

// ---------- файлы ----------
export function heroFileText(list) {
  const one = list.length === 1;
  return JSON.stringify(one
    ? { app: FILE_APP, format: 1, saved: new Date().toISOString(), hero: list[0] }
    : { app: FILE_APP, format: 1, saved: new Date().toISOString(), heroes: list });
}
export function fileName(list) {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const base = list.length === 1 ? (list[0].name || 'герой') : 'все-герои';
  return `${base.replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 40) || 'герой'} ${stamp}.hero.json`;
}
export function markBackup() { S.index.backup = Date.now(); touchIndex(); }

export function parseHeroFile(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('Это не файл героя: не читается как JSON.'); }
  let list = [];
  if (data && Array.isArray(data.heroes)) list = data.heroes;
  else if (data && data.hero) list = [data.hero];
  else if (data && data.blocks && data.id) list = [data];
  if (!list.length) throw new Error('В файле нет героя.');
  return list.map(normalizeHero);
}
export function importHeroes(list) {
  let last = null;
  for (const h of list) {
    const copy = { ...h };
    if (S.heroes[copy.id]) { copy.id = uid(); copy.name = (copy.name || 'Герой') + ' (из файла)'; }
    last = addHero(copy, false);
  }
  if (last) S.index.active = last.id;
  touchIndex();
  return list.length;
}

// ---------- постоянное хранилище ----------
let persistAsked = false;
export function askPersist() {
  if (persistAsked || !navigator.storage || !navigator.storage.persist) return;
  persistAsked = true;
  navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => {
    S.index.persist = !!p; indexDirty = true; scheduleSave(); emit();
  }).catch(() => {});
}

// ---------- шторка ----------
// Шторка одна; внутри неё можно открыть подстраницу (стрелка «назад»). Кнопка «Назад» телефона закрывает.
let closing = false;
export function openSheet(kind, props = {}) {
  if (!S.ui.sheet) {
    S.ui.sheet = { stack: [{ kind, props, key: uid() }] };
    try { history.pushState({ lhSheet: 1 }, ''); } catch (e) { /* ничего */ }
  } else {
    S.ui.sheet.stack.splice(S.ui.sheet.stack.length - 1, 1, { kind, props, key: uid() });
  }
  emit();
}
export function pushPage(kind, props = {}) {
  if (!S.ui.sheet) return openSheet(kind, props);
  S.ui.sheet.stack.push({ kind, props, key: uid() });
  try { history.pushState({ lhSheet: S.ui.sheet.stack.length }, ''); } catch (e) { /* ничего */ }
  emit();
}
export function backPage() { try { history.back(); } catch (e) { popLocal(); } }
export function closeSheet() {
  if (!S.ui.sheet) return;
  const n = S.ui.sheet.stack.length;
  closing = true;
  S.ui.sheet = null;
  emit();
  try { history.go(-n); } catch (e) { closing = false; }
}
function popLocal() {
  const sh = S.ui.sheet;
  if (!sh) return;
  if (sh.stack.length > 1) sh.stack.pop(); else S.ui.sheet = null;
  emit();
}
window.addEventListener('popstate', () => {
  if (closing) { closing = false; return; }
  if (S.ui.sheet) { popLocal(); return; }
  if (S.ui.edit) { S.ui.edit = false; emit(); }
});
export function sheetTop() { const sh = S.ui.sheet; return sh ? sh.stack[sh.stack.length - 1] : null; }

// ---------- всплывашка ----------
let toastTimer = 0;
export function toast(text, actionText, action, ms = 5000) {
  clearTimeout(toastTimer);
  S.ui.toast = { text, actionText, action, key: uid() };
  toastTimer = setTimeout(hideToast, ms);
  emit();
}
export function hideToast() { clearTimeout(toastTimer); S.ui.toast = null; emit(); }

// ---------- отклик ----------
export function buzz(ms = 8) {
  if (!S.index.settings.vib) return;
  try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* ничего */ }
}

window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
