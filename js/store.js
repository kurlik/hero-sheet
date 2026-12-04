// Состояние приложения, сохранение на устройстве, отмена, файлы героев.
import { useState, useEffect } from './vendor/preact-htm.js';
import { uid, newHero, normalizeHero, TRACK_KINDS, statView } from './model.js';

const K_INDEX = 'lh:index';
const K_HERO = 'lh:hero:';
const FILE_APP = 'hero-sheet';

// undoBar — ↶ ↷ в верхней строке; dense — плотная укладка блоков; compact — плотнее отступы; kpPlus — «+» на цифровой панели; free — свободная расстановка (1.4.0)
// 1.7.0: editOne — в правке ручки и крестики только у блока, которого коснулся, удаление блока с вопросом; fullLabels — подписи целиком, без капители и «…»
const DEFAULT_SETTINGS = { theme: 'dark', scale: 1, wake: false, vib: true, undoBar: false, dense: false, compact: false, kpPlus: false, free: false, editOne: false, fullLabels: false };

export const S = {
  index: { v: 1, order: [], active: null, settings: { ...DEFAULT_SETTINGS }, backup: 0, persist: null },
  heroes: {},
  ui: {
    tab: 'hero', edit: false, sheet: null, toast: null, search: { skills: '', bag: '', notes: '' },
    tagf: {}, opened: {}, showHidden: {},   // 1.5.0: фильтр по метке, развёрнутые строки, показ скрытых — по вкладкам, не сохраняются
    storageError: false, wide: false, xwide: false, standalone: false, installEvt: null, update: null, glance: false,
    headSeen: true,   // имя в шапке видно — тонкая строка сверху спрятана (1.2.0)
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

// Любая правка героя идёт через change(): сохраняет, перерисовывает и пишет шаг для «Отменить».
// undoText — правка заметная (удаление, урон): сразу всплывашка с «Отменить».
export function change(fn, undoText) {
  const h = hero();
  if (!h) return;
  const json = held ? null : JSON.stringify(h);
  const before = watch(h);
  fn(h);
  const after = watch(h);
  journal(h, before, after);
  if (json !== null) record(h, json, undoText || describe(before, after), !!undoText);
  h.updated = Date.now();
  dirty.add(h.id);
  scheduleSave();
  if (undoText) toast(undoText, 'Отменить', () => undo());
  emit();
  askPersist();
}

// ---------- отмена и возврат ----------
// У каждого героя свои шаги: past — снимки «до», future — для «Вернуть». Живут, пока открыто приложение.
// Мелкие правки подряд сливаются в один шаг: буквы в одном поле, нажатия чаще чем раз в 0,9 с.
const HIST_MAX = 50, MERGE_MS = 900;
const hist = {};
let lastRec = null;   // { id, t, el, named } — последняя записанная правка
let held = null;      // снимок долгого действия (уголок блока): правки внутри него одним шагом
const steps = id => hist[id] || (hist[id] = { past: [], future: [] });
function record(h, json, text, named) {
  if (JSON.stringify(h) === json) return;
  const st = steps(h.id), now = Date.now();
  const el = document.activeElement;
  const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && !el.classList.contains('kb-primer');
  const prev = st.past[st.past.length - 1];
  const merge = !named && prev && lastRec && lastRec.id === h.id && !lastRec.named
    && (typing ? lastRec.el === el : !lastRec.el && now - lastRec.t < MERGE_MS);
  if (merge) { if (text) prev.text = prev.text && prev.text.split(': ')[0] === text.split(': ')[0] ? mergeText(prev.text, text) : prev.text || text; }
  else {
    st.past.push({ json, text, t: now });
    if (st.past.length > HIST_MAX) st.past.shift();
  }
  st.future = [];
  lastRec = { id: h.id, t: now, el: typing ? el : null, named };
}
// «Здоровье: 30 → 29» и «Здоровье: 29 → 27» → «Здоровье: 30 → 27»
function mergeText(a, b) {
  const ma = a.match(/^(.*): (.*) → (.*)$/), mb = b.match(/^(.*): (.*) → (.*)$/);
  return ma && mb && ma[1] === mb[1] ? `${ma[1]}: ${ma[2]} → ${mb[3]}` : b;
}
function describe(a, b) {
  for (const [k, [x, v]] of b) {
    const o = a.get(k);
    if (o && v !== null && o[1] !== v) return `${x}: ${o[1]} → ${v}`;
  }
  return '';
}
function restore(id, json) {
  S.heroes[id] = normalizeHero(JSON.parse(json));
  dirty.add(id);
  scheduleSave();
  lastRec = null;
  emit();
}
export function undo() {
  const h = hero();
  const st = h && hist[h.id];
  const step = st && st.past.pop();
  if (!step) return;
  st.future.push({ json: JSON.stringify(h), text: step.text, t: Date.now() });
  restore(h.id, step.json);
  buzz(10);
  toast(step.text ? `Отменено: ${step.text}` : 'Отменено', 'Вернуть', () => redo());
}
export function redo() {
  const h = hero();
  const st = h && hist[h.id];
  const step = st && st.future.pop();
  if (!step) return;
  st.past.push({ json: JSON.stringify(h), text: step.text, t: Date.now() });
  restore(h.id, step.json);
  buzz(10);
  toast(step.text ? `Возвращено: ${step.text}` : 'Возвращено', 'Отменить', () => undo());
}
// Что отменится и что вернётся (для ☰ и верхней строки)
export function undoInfo() {
  const h = hero();
  const st = h && hist[h.id];
  const p = st && st.past[st.past.length - 1], f = st && st.future[st.future.length - 1];
  return { undo: p ? p.text || 'последняя правка' : null, redo: f ? f.text || 'отменённое' : null, n: st ? st.past.length : 0 };
}
// Долгое действие (тянешь уголок): снять до, записать одним шагом после
export const snapshot = () => { const h = hero(); if (!h) return null; held = { id: h.id, json: JSON.stringify(h) }; return held; };
export function offerUndo(snap, text) {
  if (held === snap) held = null;
  const h = snap && S.heroes[snap.id];
  if (!h || JSON.stringify(h) === snap.json) return;
  const st = steps(snap.id);
  st.past.push({ json: snap.json, text, t: Date.now() });
  if (st.past.length > HIST_MAX) st.past.shift();
  st.future = [];
  lastRec = { id: snap.id, t: Date.now(), el: null, named: true };
  toast(text, 'Отменить', () => undo());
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
    if (b.type === 'gear') b.items.forEach(x => m.set('g' + x.id, [x.name || 'Слот', x.value.trim() || '—']));
  });
  h.bag.money.forEach(x => m.set('m' + x.id, [x.name || 'Деньги', String(x.value)]));
  h.bag.groups.forEach(g => g.items.forEach(it => {
    m.set('i' + it.id, [it.name || 'Предмет', '×' + it.qty]);
    if (it.ch) m.set('u' + it.id, [(it.name || 'Предмет') + ', заряды', it.ch.cur + (it.ch.max ? '/' + it.ch.max : '')]);
  }));
  // заряды навыков и записей своих списков (1.5.0)
  [...h.skills, ...(h.lists || []).flatMap(l => l.groups)].forEach(g => g.items.forEach(it => {
    if (it.uses) m.set('u' + it.id, [(it.name || 'Навык') + ', заряды', it.uses.cur + (it.uses.max ? '/' + it.uses.max : '')]);
  }));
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

// Свободная расстановка: выключая, ставим блоки по порядку так, как они стояли (сверху вниз, слева направо);
// x и y остаются — включишь снова, всё встанет как было
export function setFree(v) {
  if (!v) for (const h of Object.values(S.heroes)) {
    if (!h || !h.blocks.some(b => b.y >= 0)) continue;
    const key = b => (b.y >= 0 ? b.y * 16 + b.x : Infinity);
    const was = h.blocks.map(b => b.id).join();
    h.blocks = h.blocks.map((b, i) => [b, i]).sort((a, c) => key(a[0]) - key(c[0]) || a[1] - c[1]).map(a => a[0]);
    if (h.blocks.map(b => b.id).join() !== was) { dirty.add(h.id); scheduleSave(); }
  }
  setSetting('free', !!v);
}
// Правка без шага отмены: свободная расстановка запоминает, где блоки стоят сейчас
export function quiet(fn) {
  const h = hero();
  if (!h) return;
  fn(h);
  dirty.add(h.id);
  scheduleSave();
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
// М4 (1.7.0): пустой новый герой, которого закрыли не тронув, — убрать молча и вернуться к прежнему
export function dropHero(id, back) {
  if (!S.heroes[id]) return;
  delete S.heroes[id];
  const pos = S.index.order.indexOf(id);
  if (pos >= 0) S.index.order.splice(pos, 1);
  S.index.active = back && S.heroes[back] ? back : S.index.order[0] || null;
  dirty.add(id);
  touchIndex();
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
  closedNow();
  emit();
  try { history.go(-n); } catch (e) { closing = false; }
}
function popLocal() {
  const sh = S.ui.sheet;
  if (!sh) return;
  if (sh.stack.length > 1) sh.stack.pop(); else { S.ui.sheet = null; closedNow(); }
  emit();
}
// Сделать после того, как шторка закроется (например, прокрутить к новому блоку:
// пока открыта клавиатура, прокрутка страницы сдвигает шторку под неё)
let onClosed = [];
export function whenClosed(fn) {
  if (!S.ui.sheet) { setTimeout(fn, 0); return; }
  onClosed.push(fn);
}
function closedNow() {
  const q = onClosed;
  onClosed = [];
  if (q.length) setTimeout(() => q.forEach(f => { try { f(); } catch (e) { /* ничего */ } }), 280);
}
window.addEventListener('popstate', () => {
  if (closing) { closing = false; return; }
  if (S.ui.sheet) { popLocal(); return; }
  if (S.ui.glance) { S.ui.glance = false; emit(); return; }
  if (S.ui.edit) { S.ui.edit = false; emit(); }
});
export function sheetTop() { const sh = S.ui.sheet; return sh ? sh.stack[sh.stack.length - 1] : null; }

// Правка листа (✎): своя запись в истории, «Назад» телефона из неё выходит
export function toggleEdit() {
  buzz();
  if (!S.ui.edit) {
    S.ui.edit = true;
    try { history.pushState({ lhEdit: 1 }, ''); } catch (e) { /* ничего */ }
    emit();
  } else {
    try { history.back(); } catch (e) { S.ui.edit = false; emit(); }
  }
}
// Две недели без копии, а лист менялся — мягко напоминаем точкой на ☰
export function backupStale(h) {
  if (!h) return false;
  const t = S.index.backup || 0;
  return Date.now() - Math.max(t, h.created) > 14 * 864e5 && h.updated > t;
}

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
