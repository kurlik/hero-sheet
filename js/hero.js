// Экран «Герой»: шапка, блоки (характеристики, шкалы, состояния, под рукой, заметки) и их шторки.
import { html, useState, useRef, useEffect, useLayoutEffect } from './vendor/preact-htm.js';
import { S, hero, change, openSheet, pushPage, closeSheet, buzz, toast, snapshot, offerUndo } from './store.js';
import {
  Icon, Frame, Field, AutoText, Segmented, Stepper, Keypad, Empty, Grip, Toggle, moveIn, registerSheet, primeKeyboard, useAutoFocus,
} from './ui.js';
import {
  uid, BLOCK_TYPES, TRACK_KINDS, COLORS, newBlock, newTrack, newStat, stepValue, pretty, dndMod, hasNumber, applyTrack,
  RACES, CLASSES, portraitSrc, portraitUrl, GRID, clampW, clampH, levelField, statView, BLOCK_VIEWS,
} from './model.js';

const findBlock = (h, bid) => h.blocks.find(b => b.id === bid);
const findIn = (h, bid, iid) => { const b = findBlock(h, bid); return b && b.items ? b.items.find(x => x.id === iid) : null; };

// Подпись под именем: значения строк профиля; число идёт с названием («Опыт 90»), уровень — кружком на портрете
export function subtitle(h, skipLevel = true) {
  const lvl = skipLevel ? levelField(h) : null;
  return h.info.filter(f => f.v.trim() && f !== lvl)
    .map(f => (/^\d+$/.test(f.v.trim()) && f.k ? `${f.k.trim()}\u00a0${f.v.trim()}` : f.v.trim())).join(' · ');
}

export function Portrait({ h, size = 'm', onClick }) {
  const src = portraitSrc(h.portrait);
  const letter = (h.name || '?').trim().charAt(0).toUpperCase() || '?';
  const inner = src
    ? html`<img src=${src} alt="" draggable="false" loading="lazy" />`
    : html`<span class="pt-letter">${letter}</span>`;
  return onClick
    ? html`<button class=${'portrait pt-' + size} aria-label="Портрет" onClick=${onClick}>${inner}</button>`
    : html`<span class=${'portrait pt-' + size}>${inner}</span>`;
}

// ---------- экран ----------
const resetLayout = () => change(hh => hh.blocks.forEach(b => { b.w = GRID.cols; b.h = 0; b.view = 'auto'; b.bare = false; }), 'Раскладка сброшена: все блоки во всю ширину');
export function HeroPane() {
  const h = hero();
  const edit = S.ui.edit;
  const openProfile = () => openSheet('profile');
  const lvl = levelField(h);
  return html`
    <div class="pane-in hero-pane">
      <button class="hero-head" onClick=${openProfile} aria-label="Профиль героя">
        <span class="pt-wrap">
          <${Portrait} h=${h} size="l" />
          ${lvl ? html`<span class="pt-lvl" aria-label=${'Уровень ' + lvl.v.trim()}>${lvl.v.trim()}</span>` : null}
        </span>
        <div class="hero-id">
          <div class=${'hero-name' + (h.name ? '' : ' ph')}>${h.name || 'Безымянный герой'}</div>
          <div class="hero-sub">${subtitle(h) || 'Коснись, чтобы вписать расу, класс, уровень…'}</div>
        </div>
        <${Icon} n="chevron-right" cls="hero-go" />
      </button>
      ${h.blocks.length === 0 ? html`
        <${Empty} icon="layers" title="Лист пока пуст"
          text="Собери его под своего героя: добавь блоки, а в них — свои характеристики, шкалы и заметки. Всё можно переименовать, переставить и удалить." >
          <button class="btn primary" onClick=${() => openSheet('block-add')}><${Icon} n="plus" /> Добавить блок</button>
        <//>` : html`
        <div class="blocks">
          ${h.blocks.map((b, i) => html`<${Block} key=${b.id} b=${b} i=${i} edit=${edit} />`)}
        </div>
        <button class="add-block" onClick=${() => openSheet('block-add')}><${Icon} n="plus" /> Добавить блок</button>
        ${edit ? html`<button class="reset-layout" onClick=${resetLayout}><${Icon} n="rotate-ccw" /> Сбросить раскладку</button>` : null}`}
    </div>`;
}

const ROW_REM = 0.5, PAD_REM = 1.25;   // ряд сетки и отступ под блоком (входит в его высоту)
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const WIDTH_NAME = { 12: 'Вся ширина', 9: '¾ ширины', 8: '⅔ ширины', 6: '½ ширины', 4: '⅓ ширины' };
const sizeText = b => `${WIDTH_NAME[b.w] || b.w + '/12 ширины'} · ${b.h > 0 ? 'своя высота' : 'высота по содержимому'}`;

// Уголок в режиме правки: тянешь вбок — ширина по 12 колонкам, вниз-вверх — своя высота по рядам 0,5rem
function resizeStart(e, bid, setRs) {
  if (e.button > 0) return;
  e.preventDefault();
  e.stopPropagation();
  const handle = e.currentTarget;
  const cell = handle.closest('.blk-cell');
  if (!cell) return;
  try { handle.setPointerCapture(e.pointerId); } catch (x) { /* ничего */ }
  const r = cell.getBoundingClientRect();
  const colW = cell.parentElement.getBoundingClientRect().width / GRID.cols;
  const row = remPx() * ROW_REM;
  const b0 = findBlock(hero(), bid);
  const h0 = b0.h;
  const x0 = e.clientX, y0 = e.clientY, s0 = window.scrollY;
  const snap = snapshot(), was = b0.w + ':' + b0.h;
  let lx = x0, ly = y0, live = true, raf = 0;
  buzz(10);
  setRs(sizeText(b0));
  const update = () => {
    const dx = lx - x0, dy = ly - y0 + (window.scrollY - s0);
    const w = clampW((r.width + dx) / colW);
    // высота становится своей, только если явно потянули вниз или вверх
    const h = h0 > 0 || Math.abs(dy) > row * 3 ? clampH((r.height + dy) / row) : 0;
    const bb = findBlock(hero(), bid);
    if (!bb) return;
    if (bb.w !== w || bb.h !== h) { change(hh => { const x = findBlock(hh, bid); x.w = w; x.h = h; }); buzz(4); }
    setRs(sizeText(findBlock(hero(), bid)));
  };
  const loop = () => {
    if (!live) return;
    const edge = 64;
    let v = 0;
    if (ly > window.innerHeight - edge) v = Math.ceil((ly - window.innerHeight + edge) / 6);
    else if (ly < edge + 56) v = -Math.ceil((edge + 56 - ly) / 6);
    if (v) { window.scrollBy(0, v); update(); }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const move = ev => { if (ev.pointerId !== e.pointerId) return; lx = ev.clientX; ly = ev.clientY; update(); };
  const end = ev => {
    if (ev.pointerId !== e.pointerId) return;
    live = false;
    cancelAnimationFrame(raf);
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', end);
    handle.removeEventListener('pointercancel', end);
    setRs(null);
    const bb = findBlock(hero(), bid);
    if (bb && bb.w + ':' + bb.h !== was) offerUndo(snap, 'Размер блока изменён');
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

function Block({ b, edit }) {
  const h = hero();
  const T = BLOCK_TYPES[b.type];
  const secRef = useRef(null);
  const bodyRef = useRef(null);
  const [autoRows, setAutoRows] = useState(0);
  const [rs, setRs] = useState(null);
  const fixed = b.h > 0;
  // Высота по содержимому: меряем блок и занимаем столько рядов сетки, сколько нужно
  useLayoutEffect(() => {
    const el = secRef.current;
    if (!el || fixed) return;
    const measure = () => {
      const rem = remPx();
      const n = Math.max(1, Math.ceil((el.offsetHeight + rem * PAD_REM) / (rem * ROW_REM) - 0.01));
      setAutoRows(a => (a === n ? a : n));
    };
    measure();
    if (!window.ResizeObserver) return;
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); });
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [fixed, edit]);
  // Своя высота: что не влезло, листается внутри; снизу тень, пока есть что листать
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el || !fixed) return;
    const upd = () => {
      el.classList.toggle('ovf', el.scrollHeight > el.clientHeight + 2);
      el.classList.toggle('end', el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
    };
    upd();
    el.addEventListener('scroll', upd, { passive: true });
    let raf = 0;
    const ro = window.ResizeObserver ? new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(upd); }) : null;
    if (ro) { ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild); }
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', upd); if (ro) ro.disconnect(); };
  });
  const onDropBlock = (from, to) => change(hh => moveIn(hh.blocks, from, to), 'Блок перемещён');
  const del = () => change(hh => { hh.blocks = hh.blocks.filter(x => x.id !== b.id); }, `Блок «${b.title || T.title}» удалён`);
  let action = null;
  if (!edit) {
    if (b.type === 'stats') action = html`<button class="blk-act" aria-label="Добавить характеристику" onClick=${() => addStat(b.id)}><${Icon} n="plus" /></button>`;
    if (b.type === 'tracks') action = html`<button class="blk-act" aria-label="Добавить шкалу" onClick=${() => addTrack(b.id)}><${Icon} n="plus" /></button>`;
    if (b.type === 'conds') action = html`<button class="blk-act" aria-label="Добавить состояние" onClick=${() => { primeKeyboard(); openSheet('cond-add', { bid: b.id }); }}><${Icon} n="plus" /></button>`;
    if (b.type === 'note') action = html`<button class="blk-act" aria-label="Изменить заметку" onClick=${() => { primeKeyboard(); openSheet('note-block', { bid: b.id }); }}><${Icon} n="pencil" /></button>`;
  }
  // «Под рукой» без предметов вне правки не показываем
  const pinned = b.type === 'pinned' ? pinnedItems(h) : null;
  if (b.type === 'pinned' && !edit && pinned.length === 0) return html`<div data-dg class="blk-hidden"></div>`;
  const rows = fixed ? b.h : autoRows || 12;
  return html`
    <div class=${'blk-cell' + (fixed ? ' fixed' : '') + (rs ? ' resizing' : '')} data-dg data-bid=${b.id}
      style=${`grid-column:span ${Math.min(b.w || GRID.cols, GRID.cols)};grid-row:span ${rows}`}>
      <section class=${'blk blk-' + b.type + (b.bare && !edit ? ' bare' : '')} ref=${secRef}>
        ${b.bare && !edit ? null : html`<header class=${'blk-h' + (edit ? ' ed' : '')}>
          ${edit ? html`
            <${Grip} onDrop=${onDropBlock} grid=${true} label="Перетащить блок" />
            <input class="inp blk-title-in" value=${b.title} placeholder=${T.title} maxLength="60" aria-label="Название блока"
              onInput=${e => change(hh => { findBlock(hh, b.id).title = e.currentTarget.value; })} />
            <span class="blk-sp"></span>
            <button class="icon-btn" aria-label="Настроить блок" onClick=${() => openSheet('block-cfg', { bid: b.id })}><${Icon} n="settings" /></button>
            <button class="icon-btn danger" aria-label="Удалить блок" onClick=${del}><${Icon} n="trash-2" /></button>` : html`
            <h3 class="blk-t">${b.title || T.title}</h3>
            <span class="blk-line"></span>
            ${action}`}
        </header>`}
        <div class="blk-b" ref=${bodyRef}>
          ${b.type === 'stats' ? html`<${StatsBody} b=${b} edit=${edit} />` : null}
          ${b.type === 'tracks' ? html`<${TracksBody} b=${b} edit=${edit} />` : null}
          ${b.type === 'conds' ? html`<${CondsBody} b=${b} edit=${edit} />` : null}
          ${b.type === 'pinned' ? html`<${PinnedBody} b=${b} items=${pinned} edit=${edit} />` : null}
          ${b.type === 'note' ? html`<${NoteBody} b=${b} />` : null}
        </div>
      </section>
      ${edit ? html`<button class="blk-rs" aria-label="Изменить размер блока" onPointerDown=${e => resizeStart(e, b.id, setRs)}
        onClick=${e => e.stopPropagation()} onContextMenu=${e => e.preventDefault()}><${Icon} n="move-diagonal-2" /></button>` : null}
      ${rs ? html`<div class="blk-size">${rs}</div>` : null}
    </div>`;
}

// ---------- настройка блока (режим правки → шестерёнка) ----------
const WIDTHS = [['4', '⅓'], ['6', '½'], ['8', '⅔'], ['12', 'Вся']];
function BlockCfg({ bid, depth }) {
  const h = hero();
  const b = h && findBlock(h, bid);
  if (!b) return html`<${Frame} title="Блок" depth=${depth}><${Empty} title="Блок удалён" /><//>`;
  const T = BLOCK_TYPES[b.type];
  const set = (k, v) => change(hh => { findBlock(hh, bid)[k] = v; });
  const views = BLOCK_VIEWS[b.type];
  const rowsNow = () => {
    const el = document.querySelector(`[data-bid="${bid}"]`);
    return el ? Math.round(el.getBoundingClientRect().height / (remPx() * ROW_REM)) : 24;
  };
  const del = () => { change(hh => { hh.blocks = hh.blocks.filter(x => x.id !== bid); }, `Блок «${b.title || T.title}» удалён`); closeSheet(); };
  return html`
    <${Frame} title=${b.title || T.title} sub="Настройка блока" depth=${depth}
      foot=${html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button><button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      ${views ? html`
        <div class="field"><span class="field-l">Вид</span>
          <${Segmented} cls="seg-view" value=${b.view} options=${views} onChange=${v => set('view', v)} />
          <p class="field-note">${b.view === 'auto' ? 'Сам меняется от размера: в широком блоке подробно, в узком компактно.' : 'Закреплён и не меняется от размера блока.'}</p>
        </div>` : null}
      <div class="field"><span class="field-l">Ширина</span>
        <${Segmented} value=${String(b.w)} options=${WIDTHS} onChange=${v => set('w', +v)} />
        ${WIDTHS.some(([v]) => +v === b.w) ? null : html`<p class="field-note">Сейчас ${b.w} из 12 долей.</p>`}
      </div>
      <div class="field"><span class="field-l">Высота</span>
        <${Segmented} value=${b.h > 0 ? 'fixed' : 'auto'} options=${[['auto', 'По содержимому'], ['fixed', 'Своя']]}
          onChange=${v => set('h', v === 'auto' ? 0 : clampH(b.h || rowsNow()))} />
        <p class="field-note">Ширину и высоту удобно тянуть за уголок блока. Своя высота: что не влезло, листается внутри.</p>
      </div>
      <${Toggle} on=${!b.bare} label="Показывать заголовок" hint="Без заголовка блок выглядит как чистый виджет" onChange=${v => set('bare', !v)} />
    <//>`;
}
registerSheet('block-cfg', BlockCfg);

// ---------- перенос записи в другой блок того же вида ----------
function moveItem(fromBid, iid, toBid) {
  let target = toBid;
  change(hh => {
    const from = findBlock(hh, fromBid);
    const it = from && from.items.find(x => x.id === iid);
    if (!it) return;
    from.items = from.items.filter(x => x.id !== iid);
    let to = toBid && findBlock(hh, toBid);
    if (!to) {
      // отдельный блок: маленький виджет без заголовка сразу после исходного
      to = newBlock(from.type);
      to.title = it.name || BLOCK_TYPES[from.type].title;
      to.w = 4; to.bare = true;
      target = to.id;
      hh.blocks.splice(hh.blocks.indexOf(from) + 1, 0, to);
    }
    to.items.push(it);
    if (!from.items.length) hh.blocks = hh.blocks.filter(x => x !== from);
  }, toBid ? 'Перенесено в другой блок' : 'Вынесено в отдельный блок');
  return target;
}
function BlockPick({ bid, iid }) {
  const h = hero();
  const cur = findBlock(h, bid);
  if (!cur) return null;
  const same = h.blocks.filter(b => b.type === cur.type);
  const go = to => {
    buzz();
    const nb = moveItem(bid, iid, to);
    closeSheet();
    setTimeout(() => { const el = document.querySelector(`[data-bid="${nb}"]`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 320);
  };
  const T = BLOCK_TYPES[cur.type];
  return html`
    <div class="field"><span class="field-l">Блок</span>
      <div class="chips mt0">
        ${same.map(b => html`<button key=${b.id} class=${'chip' + (b.id === bid ? ' on' : '')} disabled=${b.id === bid} onClick=${() => go(b.id)}>${b.title || T.title}</button>`)}
        ${cur.items.length > 1 ? html`<button class="chip accent" onClick=${() => go(null)}><${Icon} n="plus" /> Отдельный блок</button>` : null}
      </div>
      ${cur.items.length > 1 ? html`<p class="field-note">Отдельный блок — маленький виджет без заголовка, его можно поставить и растянуть как угодно.</p>` : null}
    </div>`;
}

// ---------- характеристики ----------
function useWidth(ref) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    if (!window.ResizeObserver) return;
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setW(el.clientWidth)); });
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return w;
}
// Вид блока «Авто»: от ширины (n — сколько записей)
const AUTO_VIEW = {
  tracks: (w, r) => (w < r * 10.5 ? 'ring' : w < r * 17 ? 'slim' : 'full'),
  stats: (w, r, n) => (n > 1 && w < r * 9.5 ? 'rows' : 'tiles'),
  conds: (w, r) => (w < r * 9 ? 'count' : 'chips'),
  pinned: (w, r) => (w < r * 15 ? 'short' : 'full'),
};
function useView(b, ref) {
  const w = useWidth(ref);
  if (b.view && b.view !== 'auto') return b.view;
  return AUTO_VIEW[b.type](w || 600, remPx(), b.items ? b.items.length : 0);
}

// Сколько плиток в ряд: плитка не уже 5,75rem (на телефоне выходит 3), не больше 6; в узком блоке хотя бы 2, если влезают
export function tileCols(w, rem = 16) {
  const c = Math.floor((w + 8) / (rem * 5.75 + 8));
  return Math.max(c < 2 && w >= rem * 9.5 ? 2 : 1, Math.min(6, c));
}
function addStat(bid) {
  const s = newStat();
  change(hh => findBlock(hh, bid).items.push(s));
  primeKeyboard();
  openSheet('stat', { bid, sid: s.id, isNew: true });
}
function StatsBody({ b, edit }) {
  const ref = useRef(null);
  const w = useWidth(ref);
  const n = b.items.length;
  const cols = tileCols(w || 320, remPx());
  const view = b.view && b.view !== 'auto' ? b.view : AUTO_VIEW.stats(w || 600, remPx(), n);
  const onDrop = (from, to) => change(hh => moveIn(findBlock(hh, b.id).items, from, to));
  const rm = s => change(hh => { const bb = findBlock(hh, b.id); bb.items = bb.items.filter(x => x.id !== s.id); }, `«${s.name || 'Характеристика'}» удалена`);
  return html`
    <div class="tiles-wrap" ref=${ref}>
      ${n === 0 ? html`<button class="blk-empty" onClick=${() => addStat(b.id)}><${Icon} n="plus" /> Добавить характеристику</button>` : view === 'rows' ? html`
      <div class="srows">
        ${b.items.map(s => {
          const sv = statView(s);
          return html`
          <div class="srow-cell" data-dg key=${s.id}>
            ${edit ? html`<${Grip} onDrop=${onDrop} />` : null}
            <button class="srow" onClick=${() => openSheet('stat', { bid: b.id, sid: s.id })}>
              <span class="srow-n">${s.name || 'Без названия'}</span>
              <span class="srow-v">${sv.big}${sv.small ? html`<small class="srow-p">${sv.sum ? sv.small : ' ' + sv.small}</small>` : null}</span>
            </button>
            ${edit ? html`<button class="icon-btn danger sm" aria-label="Удалить" onClick=${() => rm(s)}><${Icon} n="x" /></button>` : null}
          </div>`;
        })}
      </div>` : html`
      <div class="tiles" style=${'--cols:' + cols}>
        ${b.items.map(s => {
          const sv = statView(s), v = sv.big;
          const sz = v.length <= 3 ? '' : v.length <= 5 ? ' mid' : ' small';
          return html`
          <div class="tile-cell" data-dg key=${s.id}>
            <button class="tile" onClick=${() => openSheet('stat', { bid: b.id, sid: s.id })}>
              <span class=${'tile-l' + ((s.name || '').length > 9 ? ' long' : '')}>${s.name || 'Без названия'}</span>
              <span class=${'tile-v' + sz}>${v}</span>
              ${sv.small ? html`<span class=${'tile-s' + (sv.sum ? ' sum' : '')}>${sv.small}</span>` : null}
            </button>
            ${edit ? html`<div class="tile-edit"><${Grip} onDrop=${onDrop} grid=${true} /><button class="icon-btn danger sm" aria-label="Удалить"
              onClick=${() => rm(s)}><${Icon} n="x" /></button></div>` : null}
          </div>`;
        })}
      </div>`}
    </div>`;
}

function StatSheet({ bid, sid, isNew, depth }) {
  const h = hero();
  const s = h && findIn(h, bid, sid);
  const nameRef = useRef(null);
  useAutoFocus(nameRef, !!isNew);
  useEffect(() => () => {
    // новая плитка без имени и без изменений — не оставляем мусор
    if (!isNew) return;
    const hh = hero(); const ss = hh && findIn(hh, bid, sid);
    if (ss && !ss.name.trim() && ss.value === '10' && !ss.sub && !ss.note) change(x => { const bb = findBlock(x, bid); if (bb) bb.items = bb.items.filter(i => i.id !== sid); });
  }, []);
  if (!s) return html`<${Frame} title="Характеристика" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { findIn(hh, bid, sid)[k] = v; });
  const hint = dndMod(s.value);
  const sv = statView(s);
  const del = () => { change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== sid); }, `«${s.name || 'Характеристика'}» удалена`); closeSheet(); };
  return html`
    <${Frame} title=${isNew ? 'Новая характеристика' : (s.name || 'Характеристика')} depth=${depth}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>` : null}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <input ref=${nameRef} class="inp" value=${s.name} maxLength="40" placeholder="Например, Сила или КД" onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <div class="field"><span class="field-l">Значение</span>
        <${Stepper} big value=${s.value} onStep=${d => set('value', stepValue(s.value, d))}>
          <input class="inp step-in" value=${s.value} maxLength="20" inputmode="text" aria-label="Значение" onInput=${e => set('value', e.currentTarget.value)} />
        <//>
      </div>
      <${Field} label=${s.plus !== false ? 'Прибавка (раса, предмет, бонус)' : 'Пометка (модификатор, примечание)'}>
        <div class="inp-row">
          <input class="inp" value=${s.sub} maxLength="20" placeholder=${s.plus !== false ? 'Например, +2' : 'Например, +4'} onInput=${e => set('sub', e.currentTarget.value)} />
          ${hint && hint !== s.sub ? html`<button class="chip" onClick=${() => { buzz(); change(hh => { const x = findIn(hh, bid, sid); x.sub = hint; x.plus = false; }); }} title="Модификатор по правилам D&D, ставится пометкой">${pretty(hint)} по D&D</button>` : null}
        </div>
        <${Segmented} cls="seg-sm" value=${s.plus !== false ? 'plus' : 'mark'} options=${[['plus', 'Складывать'], ['mark', 'Только показать']]}
          onChange=${v => set('plus', v === 'plus')} />
        ${sv.sum ? html`<p class="field-note">На плитке: <b>${sv.big}</b> (${sv.small})</p>` : null}
      <//>
      <${Field} label="Заметка">
        <${AutoText} value=${s.note} placeholder="Пояснение, откуда число, спасбросок…" onInput=${v => set('note', v)} />
      <//>
      ${isNew ? null : html`<${BlockPick} bid=${bid} iid=${sid} />`}
    <//>`;
}
registerSheet('stat', StatSheet);

// ---------- шкалы ----------
function addTrack(bid) {
  const t = newTrack('bar');
  t.name = '';
  change(hh => findBlock(hh, bid).items.push(t));
  primeKeyboard();
  openSheet('track-edit', { bid, tid: t.id, isNew: true });
}
function restoreAll(bid) {
  change(hh => findBlock(hh, bid).items.forEach(t => { if (t.max > 0 && t.kind !== 'counter') { t.cur = t.max; t.temp = 0; } }), 'Шкалы восстановлены');
}
const pct = (a, m) => (m > 0 ? Math.max(0, Math.min(100, (a / m) * 100)) : 0);
const tName = t => t.name || TRACK_KINDS[t.kind].label;

function TracksBody({ b, edit }) {
  const ref = useRef(null);
  const view = useView(b, ref);
  const onDrop = (from, to) => change(hh => moveIn(findBlock(hh, b.id).items, from, to));
  let inner;
  if (!b.items.length) inner = html`<button class="blk-empty" onClick=${() => addTrack(b.id)}><${Icon} n="plus" /> Добавить шкалу</button>`;
  else if (view === 'ring' || view === 'num') {
    inner = html`<div class=${'minis ' + view}>${b.items.map(t => html`<${TrackMini} key=${t.id} t=${t} bid=${b.id} edit=${edit} ring=${view === 'ring'} />`)}</div>`;
  } else {
    const spent = !edit && view === 'full' && b.items.some(t => t.max > 0 && t.kind !== 'counter' && (t.cur < t.max || t.temp));
    inner = html`
      <div class=${'tracks' + (view === 'slim' ? ' slim' : '')}>
        ${b.items.map(t => html`<${Track} key=${t.id} t=${t} bid=${b.id} edit=${edit} onDrop=${onDrop} slim=${view === 'slim'} />`)}
      </div>
      ${spent ? html`<button class="restore" onClick=${() => restoreAll(b.id)}><${Icon} n="rotate-ccw" /> Восстановить всё до максимума</button>` : null}`;
  }
  return html`<div class="vw" ref=${ref}>${inner}</div>`;
}

// Кольцо: доля заполнена цветом шкалы, временные — бирюзой следом; кружки — дольками
const RR = 42, RC = 2 * Math.PI * RR;
function RingArcs({ t }) {
  const circ = (cls, dash, off = 0) => html`<circle class=${cls} cx="50" cy="50" r=${RR} stroke-dasharray=${dash} stroke-dashoffset=${off} transform="rotate(-90 50 50)" />`;
  if (t.kind === 'pips' && t.max > 0) {
    const n = t.max, seg = RC / n, gap = Math.min(5, seg * 0.28), dash = seg - gap;
    const on = [];
    for (let i = 0; i < n; i++) on.push(i < t.cur ? `${dash} ${gap}` : `0 ${seg}`);
    return html`${circ('ring-bg', `${dash} ${gap}`, -gap / 2)}${t.cur > 0 ? circ('ring-f', on.join(' '), -gap / 2) : null}`;
  }
  if (t.kind === 'counter' || !(t.max > 0)) return circ('ring-bg c-soft', `${RC} 0`);
  const f = pct(t.cur, t.max) / 100;
  const tf = t.kind === 'health' && t.temp > 0 ? Math.min(1 - f, t.temp / t.max) : 0;
  return html`${circ('ring-bg', `${RC} 0`)}${f > 0 ? circ('ring-f', `${RC * f} ${RC}`) : null}${tf > 0 ? circ('ring-t', `0 ${RC * f} ${RC * tf} ${RC}`) : null}`;
}
function TrackMini({ t, bid, edit, ring }) {
  const mode = t.kind === 'health' ? 'dmg' : t.kind === 'counter' ? 'add' : 'sub';
  const open = () => openSheet(edit ? 'track-edit' : 'track', { bid, tid: t.id, mode });
  const low = t.max > 0 && t.kind !== 'counter' && t.cur / t.max <= 0.25;
  const len = String(t.cur).length;
  const num = html`<span class="mini-c"><b class=${len >= 5 ? 'xs' : len >= 4 ? 'sm' : ''}>${t.cur}</b>${t.max > 0 && t.kind !== 'counter' ? html`<small>/${t.max}</small>` : null}${t.temp > 0 ? html`<span class="mini-temp"><${Icon} n="shield" />${t.temp}</span>` : null}</span>`;
  return html`
    <button class=${`mini c-${t.color}` + (t.kind === 'health' ? ' trk-health' : '') + (low ? ' low' : '') + (t.cur === 0 && t.max > 0 ? ' zero' : '')} data-dg onClick=${open}
      aria-label=${`${tName(t)}: ${t.cur}${t.max > 0 && t.kind !== 'counter' ? ' из ' + t.max : ''}`}>
      ${ring ? html`<span class="ring-box"><svg class="ring-svg" viewBox="0 0 100 100" aria-hidden="true"><${RingArcs} t=${t} /></svg>${num}</span>` : null}
      <span class="mini-n">${tName(t)}</span>
      ${ring ? null : num}
    </button>`;
}

function Track({ t, bid, edit, onDrop, slim }) {
  const prev = useRef(t.cur);
  const bumped = prev.current !== t.cur;
  useEffect(() => { prev.current = t.cur; });
  const open = mode => openSheet('track', { bid, tid: t.id, mode });
  const del = () => change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== t.id); }, `Шкала «${tName(t)}» удалена`);
  const editBits = edit ? html`<${Grip} onDrop=${onDrop} />` : null;
  const delBtn = edit ? html`<button class="icon-btn danger sm" aria-label="Удалить шкалу" onClick=${del}><${Icon} n="x" /></button>` : null;
  const low = t.max > 0 && t.cur / t.max <= 0.25;
  if (t.kind === 'health' || t.kind === 'bar') {
    const big = t.kind === 'health';
    const tempW = big && t.temp > 0 ? Math.min(100 - pct(t.cur, t.max), pct(t.temp, t.max)) : 0;
    return html`
      <div class=${`trk trk-${t.kind} c-${t.color}` + (low ? ' low' : '') + (t.cur === 0 && t.max > 0 ? ' zero' : '')} data-dg>
        <div class="trk-row">
          ${editBits}
          <button class="trk-main" onClick=${() => (edit ? openSheet('track-edit', { bid, tid: t.id }) : open(big ? 'dmg' : 'sub'))}>
            <span class="trk-top">
              <span class="trk-name">${big ? html`<${Icon} n="heart" cls="trk-ic" />` : null}${tName(t)}</span>
              <span class="trk-num"><b class=${'num' + (bumped ? ' bump' : '')} key=${t.cur}>${t.cur}</b>${t.max > 0 ? html`<span class="trk-max">/${t.max}</span>` : null}
                ${t.temp > 0 ? html`<span class="trk-temp"><${Icon} n="shield" />${t.temp}</span>` : null}</span>
            </span>
            <span class="bar" role="progressbar" aria-valuenow=${t.cur} aria-valuemin="0" aria-valuemax=${t.max}>
              <i class="bar-f" style=${'width:' + pct(t.cur, t.max) + '%'}></i>
              ${tempW ? html`<i class="bar-t" style=${`left:${pct(t.cur, t.max)}%;width:${tempW}%`}></i>` : null}
            </span>
          </button>
          ${delBtn}
        </div>
        ${big && !edit && !slim ? html`
          <div class="trk-acts">
            <button class="btn dmg" onClick=${() => open('dmg')}><${Icon} n="minus" /> Урон</button>
            <button class="btn heal" onClick=${() => open('heal')}><${Icon} n="plus" /> Лечение</button>
          </div>` : null}
      </div>`;
  }
  if (t.kind === 'pips') {
    const tap = i => {
      buzz();
      change(hh => { const x = findIn(hh, bid, t.id); x.cur = x.cur >= i ? i - 1 : i; });
    };
    return html`
      <div class=${`trk trk-pips c-${t.color}`} data-dg>
        <div class="trk-row">
          ${editBits}
          <button class="trk-label" onClick=${() => openSheet(edit ? 'track-edit' : 'track', { bid, tid: t.id, mode: 'sub' })}>
            <span class="trk-name">${tName(t)}</span><span class="trk-count">${t.cur}/${t.max}</span>
          </button>
          ${edit ? null : html`<div class="pips" role="group" aria-label=${tName(t)}>
            ${Array.from({ length: Math.min(t.max, 30) }, (_, k) => html`
              <button key=${k} class=${'pip' + (k < t.cur ? ' on' : '')} aria-label=${`${k + 1} из ${t.max}`} aria-pressed=${k < t.cur ? 'true' : 'false'}
                onClick=${() => tap(k + 1)}><i></i></button>`)}
          </div>`}
          ${delBtn}
        </div>
      </div>`;
  }
  // счётчик
  return html`
    <div class=${`trk trk-counter c-${t.color}`} data-dg>
      <div class="trk-row">
        ${editBits}
        <button class="trk-label" onClick=${() => openSheet(edit ? 'track-edit' : 'track', { bid, tid: t.id, mode: 'add' })}>
          <span class="trk-name">${tName(t)}</span>
        </button>
        <${Stepper} value=${t.cur} label=${tName(t)} onStep=${d => change(hh => { const x = findIn(hh, bid, t.id); x.cur = Math.max(0, x.cur + d); })}>
          <button class="step-num" onClick=${() => openSheet('track', { bid, tid: t.id, mode: 'add' })}>${t.cur}</button>
        <//>
        ${delBtn}
      </div>
    </div>`;
}

const MODES = {
  health: [['dmg', 'Урон'], ['heal', 'Лечение'], ['temp', 'Временные'], ['set', 'Задать']],
  bar: [['sub', 'Отнять'], ['add', 'Добавить'], ['set', 'Задать']],
  pips: [['sub', 'Отнять'], ['add', 'Добавить'], ['set', 'Задать']],
  counter: [['sub', 'Отнять'], ['add', 'Добавить'], ['set', 'Задать']],
};
function TrackSheet({ bid, tid, mode: mode0, depth }) {
  const h = hero();
  const t = h && findIn(h, bid, tid);
  const modes = t ? MODES[t.kind] : MODES.bar;
  const [mode, setMode] = useState(modes.some(m => m[0] === mode0) ? mode0 : modes[0][0]);
  const [val, setVal] = useState('');
  if (!t) return html`<${Frame} title="Шкала" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const a = parseInt(val || '0', 10);
  const preview = { ...t };
  applyTrack(preview, mode, a);
  const cur = `${t.cur}${t.max > 0 ? ' / ' + t.max : ''}${t.temp > 0 ? ` · врем. ${t.temp}` : ''}`;
  const next = mode === 'temp' ? `врем. ${t.temp} → ${preview.temp}` : `${t.cur} → ${preview.cur}`;
  const verb = {
    dmg: `Нанести ${a || ''} урона`, heal: `Вылечить ${a || ''}`, temp: `Временные: ${a || 0}`, set: `Задать ${a || 0}`,
    sub: `Отнять ${a || ''}`, add: `Добавить ${a || ''}`,
  }[mode].replace(/\s+/g, ' ').trim();
  const can = val !== '' && (mode === 'set' || mode === 'temp' || a > 0);
  const apply = () => {
    if (!can) return;
    const before = t.cur, tb = t.temp;
    change(hh => applyTrack(findIn(hh, bid, tid), mode, a), mode === 'temp' ? `${tName(t)}: временные ${tb} → ${preview.temp}` : `${tName(t)}: ${before} → ${preview.cur}`);
    buzz(14);
    closeSheet();
  };
  const full = () => { change(hh => { const x = findIn(hh, bid, tid); x.cur = x.max; x.temp = 0; }, `${tName(t)}: до максимума`); closeSheet(); };
  const tone = mode === 'dmg' || mode === 'sub' ? 'dmg' : mode === 'heal' || mode === 'add' ? 'heal' : 'neutral';
  return html`
    <${Frame} title=${tName(t)} sub=${cur} depth=${depth} cls="track-sheet">
      <${Segmented} value=${mode} options=${modes} onChange=${m => { setMode(m); if (m === 'set') setVal(String(t.cur)); else if (m === 'temp') setVal(t.temp ? String(t.temp) : ''); else if (mode === 'set' || mode === 'temp') setVal(''); }} />
      <div class=${'kp-display tone-' + tone}>
        <span class="kp-num num">${val || '0'}</span>
        <span class="kp-prev">${val ? next : 'Введи число'}</span>
      </div>
      <${Keypad} value=${val} onChange=${setVal} onEnter=${apply} />
      <button class=${'btn big grow tone-' + tone} disabled=${!can} onClick=${apply}>${verb}</button>
      <div class="sheet-links">
        ${t.max > 0 && t.kind !== 'counter' && (t.cur < t.max || t.temp) ? html`<button class="btn ghost" onClick=${full}><${Icon} n="rotate-ccw" /> До максимума</button>` : null}
        <button class="btn ghost" onClick=${() => pushPage('track-edit', { bid, tid })}><${Icon} n="settings" /> Настроить шкалу</button>
      </div>
    <//>`;
}
registerSheet('track', TrackSheet);

function TrackEdit({ bid, tid, isNew, depth }) {
  const h = hero();
  const t = h && findIn(h, bid, tid);
  const nameRef = useRef(null);
  useAutoFocus(nameRef, !!isNew);
  useEffect(() => () => {
    if (!isNew) return;
    const hh = hero(); const x = hh && findIn(hh, bid, tid);
    if (x && !x.name.trim()) change(z => { findIn(z, bid, tid).name = TRACK_KINDS[x.kind].label; });
  }, []);
  if (!t) return html`<${Frame} title="Шкала" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { findIn(hh, bid, tid)[k] = v; });
  const setKind = k => change(hh => {
    const x = findIn(hh, bid, tid);
    if (isNew) { const d = newTrack(k); x.kind = k; x.cur = d.cur; x.max = d.max; x.temp = 0; x.color = d.color; return; }
    x.kind = k;
    if (k === 'health' && x.color === 'blue') x.color = 'red';
    if (k === 'pips' && x.max > 30) x.max = 30;
    if (k !== 'counter' && x.max > 0 && x.cur > x.max) x.cur = x.max;
    if (k !== 'health') x.temp = 0;
  });
  const del = () => { change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== tid); }, `Шкала «${tName(t)}» удалена`); closeSheet(); };
  const maxCap = t.kind === 'pips' ? 30 : 99999;
  return html`
    <${Frame} title=${isNew ? 'Новая шкала' : 'Настройка шкалы'} depth=${depth}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>` : null}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <input ref=${nameRef} class="inp" value=${t.name} maxLength="40" placeholder=${TRACK_KINDS[t.kind].label} onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <div class="field"><span class="field-l">Вид</span>
        <div class="kind-grid">
          ${Object.entries(TRACK_KINDS).map(([k, K]) => html`
            <button key=${k} class=${'kind' + (t.kind === k ? ' on' : '')} aria-pressed=${t.kind === k ? 'true' : 'false'} onClick=${() => { buzz(); setKind(k); }}>
              <${KindPreview} k=${k} />
              <span class="kind-l">${K.label}</span><span class="kind-h">${K.hint}</span>
            </button>`)}
        </div>
      </div>
      ${t.kind !== 'counter' ? html`
        <div class="field"><span class="field-l">Максимум</span>
          <${Stepper} big value=${t.max} onStep=${d => change(hh => { const x = findIn(hh, bid, tid); const was = x.max; x.max = Math.min(maxCap, Math.max(0, x.max + d)); if (x.cur === was || x.cur > x.max) x.cur = x.max; })}>
            <input class="inp step-in num" inputmode="numeric" value=${t.max} aria-label="Максимум"
              onInput=${e => { const v = Math.min(maxCap, Math.max(0, parseInt(e.currentTarget.value.replace(/\D/g, '') || '0', 10))); change(hh => { const x = findIn(hh, bid, tid); const was = x.max; x.max = v; if (x.cur === was || x.cur > v) x.cur = v; }); }} />
          <//>
        </div>` : null}
      <div class="field"><span class="field-l">Сейчас</span>
        <${Stepper} big value=${t.cur} onStep=${d => change(hh => { const x = findIn(hh, bid, tid); x.cur = Math.max(0, x.cur + d); if (x.max > 0 && x.kind !== 'counter') x.cur = Math.min(x.max, x.cur); })}>
          <input class="inp step-in num" inputmode="numeric" value=${t.cur} aria-label="Сейчас"
            onInput=${e => { const v = Math.max(0, parseInt(e.currentTarget.value.replace(/\D/g, '') || '0', 10)); change(hh => { const x = findIn(hh, bid, tid); x.cur = x.max > 0 && x.kind !== 'counter' ? Math.min(x.max, v) : v; }); }} />
        <//>
      </div>
      <div class="field"><span class="field-l">Цвет</span>
        <div class="swatches">
          ${COLORS.map(c => html`<button key=${c} class=${'sw c-' + c + (t.color === c ? ' on' : '')} aria-label=${'Цвет ' + c} aria-pressed=${t.color === c ? 'true' : 'false'} onClick=${() => { buzz(); set('color', c); }}><i></i></button>`)}
        </div>
      </div>
      ${isNew ? null : html`<${BlockPick} bid=${bid} iid=${tid} />`}
    <//>`;
}
registerSheet('track-edit', TrackEdit);

function KindPreview({ k }) {
  if (k === 'health') return html`<span class="kp-prev-ic"><span class="mini-bar red"><i style="width:70%"></i></span></span>`;
  if (k === 'bar') return html`<span class="kp-prev-ic"><span class="mini-bar blue"><i style="width:45%"></i></span></span>`;
  if (k === 'pips') return html`<span class="kp-prev-ic pips-mini"><i class="on"></i><i class="on"></i><i></i></span>`;
  return html`<span class="kp-prev-ic num-mini">12</span>`;
}

// ---------- состояния ----------
function CondsBody({ b }) {
  const ref = useRef(null);
  const view = useView(b, ref);
  const rm = c => { buzz(); change(hh => { const bb = findBlock(hh, b.id); bb.items = bb.items.filter(x => x.id !== c.id); }, `Снято: ${c.name}`); };
  const n = b.items.length;
  return html`
    <div class="vw" ref=${ref}>
      ${view === 'count' ? html`
        <button class=${'cond-count' + (n ? '' : ' none')} onClick=${() => openSheet('cond-add', { bid: b.id, list: true })}>
          <b>${n}</b><span>${n ? b.items.map(c => c.name).join(', ') : 'Нет состояний'}</span>
        </button>` : html`
        <div class="conds">
          ${b.items.map(c => html`<button key=${c.id} class="cond" onClick=${() => rm(c)} aria-label=${'Снять: ' + c.name}>${c.name}<${Icon} n="x" /></button>`)}
          <button class="cond add" onClick=${() => { primeKeyboard(); openSheet('cond-add', { bid: b.id }); }}><${Icon} n="plus" /> ${n ? 'Ещё' : 'Добавить состояние'}</button>
        </div>`}
    </div>`;
}
const COND_SUGGEST = ['Отравлен', 'Концентрация', 'Ослеплён', 'Оглушён', 'Испуган', 'Схвачен', 'Опутан', 'Сбит с ног', 'Невидим', 'Очарован', 'Истощение', 'Без сознания', 'Благословлён', 'Ярость'];
function CondAdd({ bid, depth, list }) {
  const [v, setV] = useState('');
  const ref = useRef(null);
  useAutoFocus(ref, !list);
  const h = hero();
  const b = h && findBlock(h, bid);
  if (!b) return html`<${Frame} title="Состояние" depth=${depth}><${Empty} title="Блок удалён" /><//>`;
  const add = name => {
    name = name.trim();
    if (!name) return;
    buzz();
    change(hh => findBlock(hh, bid).items.push({ id: uid(), name: name.slice(0, 40) }));
    if (list) setV(''); else closeSheet();
  };
  const rm = c => { buzz(); change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== c.id); }, `Снято: ${c.name}`); };
  const used = new Set(b.items.map(x => x.name.toLowerCase()));
  const sugg = COND_SUGGEST.filter(s => !used.has(s.toLowerCase()) && (!v || s.toLowerCase().startsWith(v.trim().toLowerCase())));
  return html`
    <${Frame} title=${list ? (b.title || 'Состояния') : 'Новое состояние'} depth=${depth}
      foot=${list && !v.trim() ? html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>` : html`<button class="btn primary grow" disabled=${!v.trim()} onClick=${() => add(v)}>Добавить</button>`}>
      ${list ? html`<div class="conds mb">
        ${b.items.length ? b.items.map(c => html`<button key=${c.id} class="cond" onClick=${() => rm(c)} aria-label=${'Снять: ' + c.name}>${c.name}<${Icon} n="x" /></button>`) : html`<span class="hint">Сейчас ничего не наложено.</span>`}
      </div>` : null}
      <form onSubmit=${e => { e.preventDefault(); add(v); }}>
        <input ref=${ref} class="inp" value=${v} maxLength="40" placeholder="Например, Отравлен" enterkeyhint="done" onInput=${e => setV(e.currentTarget.value)} />
      </form>
      ${sugg.length ? html`<div class="field-l mt">Частые</div><div class="chips">${sugg.map(s => html`<button key=${s} class="chip" onClick=${() => add(s)}>${s}</button>`)}</div>` : null}
    <//>`;
}
registerSheet('cond-add', CondAdd);

// ---------- под рукой ----------
function pinnedItems(h) {
  const out = [];
  h.bag.groups.forEach(g => g.items.forEach(it => { if (it.pin) out.push({ g, it }); }));
  return out;
}
function PinnedBody({ b, items, edit }) {
  const ref = useRef(null);
  const view = useView(b, ref);
  return html`<div class="vw" ref=${ref}>${pinnedInner(view, items, edit)}</div>`;
}
function pinnedInner(view, items, edit) {
  if (!items.length) return html`<div class="blk-note">Здесь появятся предметы из сумки с отметкой «Под рукой»: зелья, стрелы, свитки.</div>`;
  if (view === 'short') return html`
    <div class="list-card short">
      ${items.map(({ g, it }) => html`
        <button class="row pinned-short" key=${it.id} onClick=${() => openSheet('item', { gid: g.id, iid: it.id })}>
          <span class="row-t">${it.name || 'Без названия'}</span><span class="qty">×${it.qty}</span>
        </button>`)}
    </div>`;
  return html`
    <div class="list-card">
      ${items.map(({ g, it }) => html`
        <div class="row pinned-row" key=${it.id}>
          <button class="row-main" onClick=${() => openSheet('item', { gid: g.id, iid: it.id })}>
            <span class="row-tx">
              <span class="row-t">${it.name || 'Без названия'}</span>
              ${it.note ? html`<span class="row-s">${it.note.split('\n')[0]}</span>` : null}
            </span>
          </button>
          ${edit ? null : html`<${Stepper} value=${it.qty} label=${it.name} onStep=${d => change(hh => {
            const gg = hh.bag.groups.find(x => x.id === g.id); const ii = gg && gg.items.find(x => x.id === it.id);
            if (ii) ii.qty = Math.max(0, ii.qty + d);
          })} />`}
        </div>`)}
    </div>`;
}

// ---------- заметка ----------
function NoteBody({ b }) {
  return html`
    <button class=${'note-blk' + (b.text.trim() ? '' : ' ph')} onClick=${() => { primeKeyboard(); openSheet('note-block', { bid: b.id }); }}>
      ${b.text.trim() || 'Пусто. Коснись, чтобы написать.'}
    </button>`;
}
function NoteBlockSheet({ bid, depth }) {
  const h = hero();
  const b = h && findBlock(h, bid);
  const ref = useRef(null);
  useAutoFocus(ref, b && !b.text);
  if (!b) return html`<${Frame} title="Заметка" depth=${depth}><${Empty} title="Блок удалён" /><//>`;
  return html`
    <${Frame} title=${b.title || 'Заметка'} depth=${depth} foot=${html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${AutoText} inRef=${ref} value=${b.text} rows="6" cls="area-big" placeholder="Языки, владения, черты характера…"
        onInput=${v => change(hh => { findBlock(hh, bid).text = v; })} />
    <//>`;
}
registerSheet('note-block', NoteBlockSheet);

// ---------- добавить блок ----------
// Новое попадает в уже существующий блок того же вида (кроме заметок: каждая заметка — свой блок)
const intoExisting = (h, type) => (type === 'note' ? null : h.blocks.find(b => b.type === type) || null);
function BlockAdd({ depth }) {
  const h = hero();
  const add = type => {
    const ex = intoExisting(hero(), type);
    let bid = ex && ex.id;
    if (!ex) {
      const b = newBlock(type);
      bid = b.id;
      change(hh => hh.blocks.push(b));
    }
    // сразу первая запись — на один шаг меньше
    if (type === 'stats') addStat(bid);
    else if (type === 'tracks') {
      if (ex) addTrack(bid);
      else { const t = newTrack('health'); t.name = ''; change(hh => findBlock(hh, bid).items.push(t)); primeKeyboard(); openSheet('track-edit', { bid, tid: t.id, isNew: true }); }
    }
    else if (type === 'conds') { primeKeyboard(); openSheet('cond-add', { bid }); }
    else if (type === 'note') { primeKeyboard(); openSheet('note-block', { bid }); }
    else { closeSheet(); toast('Отметь предмет в сумке «Под рукой» — он появится в этом блоке'); }
    setTimeout(() => {
      const el = document.querySelector(`[data-bid="${bid}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
  };
  const hasPinned = h && h.blocks.some(b => b.type === 'pinned');
  return html`
    <${Frame} title="Добавить блок" depth=${depth}>
      <div class="type-list">
        ${Object.entries(BLOCK_TYPES).filter(([k]) => !(k === 'pinned' && hasPinned)).map(([k, T]) => {
          const ex = h && intoExisting(h, k);
          return html`
          <button key=${k} class="type-row" onClick=${() => { buzz(); add(k); }}>
            <span class="type-ic"><${Icon} n=${T.icon} /></span>
            <span class="type-tx"><span class="type-t">${T.title}</span>
              <span class=${'type-h' + (ex ? ' into' : '')}>${ex ? `В блок «${ex.title || T.title}»` : T.hint}</span></span>
            <${Icon} n="plus" cls="type-go" />
          </button>`;
        })}
      </div>
      <p class="hint">Если такой блок уже есть, новое попадёт в него. Место и размер блоков меняются в режиме правки (карандаш сверху): тяни за ручку, чтобы переставить, и за уголок, чтобы растянуть.</p>
    <//>`;
}
registerSheet('block-add', BlockAdd);

// ---------- профиль ----------
const INFO_SUGGEST = ['Раса', 'Класс', 'Уровень', 'Предыстория', 'Мировоззрение', 'Опыт', 'Возраст', 'Божество', 'Игрок'];
function ProfileSheet({ depth }) {
  const h = hero();
  const [focusId, setFocusId] = useState(null);
  const nameRef = useRef(null);
  useAutoFocus(nameRef, h && !h.name);
  useEffect(() => {
    if (!focusId) return;
    const el = document.querySelector(`[data-fid="${focusId}"]`);
    if (el) el.focus();
    setFocusId(null);
  }, [focusId]);
  if (!h) return null;
  const setF = (fid, k, v) => change(hh => { hh.info.find(f => f.id === fid)[k] = v; });
  const addF = k => {
    const f = { id: uid(), k, v: '' };
    change(hh => hh.info.push(f));
    setFocusId(f.id + (k ? '-v' : '-k'));
  };
  const onDrop = (from, to) => change(hh => moveIn(hh.info, from, to));
  const have = new Set(h.info.map(f => f.k.trim().toLowerCase()));
  const sugg = INFO_SUGGEST.filter(s => !have.has(s.toLowerCase()));
  return html`
    <${Frame} title="Профиль героя" depth=${depth} foot=${html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <div class="profile-top">
        <${Portrait} h=${h} size="xl" onClick=${() => pushPage('portrait')} />
        <button class="btn ghost" onClick=${() => pushPage('portrait')}><${Icon} n="image" /> ${h.portrait ? 'Сменить портрет' : 'Выбрать портрет'}</button>
      </div>
      <${Field} label="Имя">
        <input ref=${nameRef} class="inp inp-name" value=${h.name} maxLength="120" placeholder="Как зовут героя?" onInput=${e => change(hh => { hh.name = e.currentTarget.value; })} />
      <//>
      <div class="field">
        <span class="field-l">О герое</span>
        ${h.info.length ? html`
          <div class="info-list">
            ${h.info.map(f => html`
              <div class="info-row" data-dg key=${f.id}>
                <${Grip} onDrop=${onDrop} />
                <input class="inp info-k" data-fid=${f.id + '-k'} value=${f.k} maxLength="60" placeholder="Поле" aria-label="Название поля" onInput=${e => setF(f.id, 'k', e.currentTarget.value)} />
                <input class="inp info-v" data-fid=${f.id + '-v'} value=${f.v} maxLength="200" placeholder="Значение" aria-label=${'Значение: ' + (f.k || 'поле')} onInput=${e => setF(f.id, 'v', e.currentTarget.value)} />
                <button class="icon-btn danger sm" aria-label="Удалить поле" onClick=${() => change(hh => { hh.info = hh.info.filter(x => x.id !== f.id); }, `Поле «${f.k || 'без названия'}» удалено`)}><${Icon} n="x" /></button>
              </div>`)}
          </div>` : html`<div class="blk-note">Раса, класс, уровень, предыстория — любые поля. Они видны под именем.</div>`}
        <div class="chips">
          ${sugg.map(s => html`<button key=${s} class="chip" onClick=${() => addF(s)}><${Icon} n="plus" />${s}</button>`)}
          <button class="chip accent" onClick=${() => addF('')}><${Icon} n="plus" />Своё поле</button>
        </div>
      </div>
    <//>`;
}
registerSheet('profile', ProfileSheet);

// ---------- портрет ----------
function PortraitSheet({ depth }) {
  const h = hero();
  const g = h && h.portrait && h.portrait.g ? h.portrait.g.split('-') : null;
  const [race, setRace] = useState(g && g.length === 3 ? g[0] : 'human');
  const [sex, setSex] = useState(g && g.length === 3 ? g[1] : 'm');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  if (!h) return null;
  const pick = id => { buzz(); change(hh => { hh.portrait = { g: id }; }); };
  const onFile = async e => {
    const f = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const data = await photoToData(f);
      change(hh => { hh.portrait = { p: data }; });
    } catch (err) {
      toast('Не получилось открыть картинку');
    }
    setBusy(false);
  };
  const cur = h.portrait && h.portrait.g;
  return html`
    <${Frame} title="Портрет" depth=${depth}>
      <div class="pt-actions">
        <${Portrait} h=${h} size="l" />
        <div class="pt-btns">
          <button class="btn" onClick=${() => fileRef.current && fileRef.current.click()} disabled=${busy}><${Icon} n="camera" /> ${busy ? 'Обработка…' : 'Своё фото'}</button>
          ${h.portrait ? html`<button class="btn ghost" onClick=${() => change(hh => { hh.portrait = null; })}><${Icon} n="x" /> Убрать</button>` : null}
        </div>
        <input ref=${fileRef} type="file" accept="image/*" class="hidden-file" onChange=${onFile} />
      </div>
      <div class="field-l mt">Галерея</div>
      <div class="chips scroll-x" role="radiogroup" aria-label="Раса">
        ${RACES.map(([k, l]) => html`<button key=${k} class=${'chip' + (race === k ? ' on' : '')} role="radio" aria-checked=${race === k ? 'true' : 'false'} onClick=${() => setRace(k)}>${l}</button>`)}
      </div>
      <${Segmented} value=${sex} options=${[['m', 'Мужчина'], ['f', 'Женщина']]} onChange=${setSex} cls="mt-s" />
      <div class="pt-grid">
        ${CLASSES.map(([c, l]) => {
          const id = `${race}-${sex}-${c}`;
          return html`<button key=${id} class=${'pt-cell' + (cur === id ? ' on' : '')} onClick=${() => pick(id)} aria-pressed=${cur === id ? 'true' : 'false'}>
            <img src=${portraitUrl(id)} alt="" loading="lazy" draggable="false" /><span>${l}</span></button>`;
        })}
        <button class=${'pt-cell' + (cur === 'hood' ? ' on' : '')} onClick=${() => pick('hood')}><img src=${portraitUrl('hood')} alt="" loading="lazy" draggable="false" /><span>Незнакомец</span></button>
      </div>
    <//>`;
}
registerSheet('portrait', PortraitSheet);

// Фото → квадрат 320 px JPEG (чуть выше центра: там обычно лицо)
function photoToData(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) * 0.3;
        const c = document.createElement('canvas');
        c.width = c.height = 320;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, 320, 320);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.86));
      } catch (e) { reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}

// Шапка «Здоровье» сверху: первая шкала здоровья
export function firstHealth(h) {
  for (const b of h.blocks) if (b.type === 'tracks') for (const t of b.items) if (t.kind === 'health') return { b, t };
  return null;
}
export { hasNumber };
