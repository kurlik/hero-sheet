// Экран «Герой»: блоки (шапка, характеристики, шкалы, состояния, снаряжение, заметки) и их шторки.
import { html, useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from './vendor/preact-htm.js';
import { S, hero, change, openSheet, pushPage, backPage, closeSheet, buzz, toast, snapshot, offerUndo, settings, whenClosed, toggleEdit, backupStale, undo, redo, undoInfo, quiet, emit } from './store.js';
import {
  Icon, Frame, Field, AutoText, Segmented, Stepper, HoldBtn, Keypad, Empty, Grip, Toggle, ColorPick, moveIn, registerSheet, primeKeyboard, useAutoFocus,
  remPx, useWidth, tileCols, scrollParent,
} from './ui.js';
import {
  uid, BLOCK_TYPES, TRACK_KINDS, newBlock, newTrack, newStat, stepValue, hasPlus, nextPlus, pretty, dndMod, hasNumber, applyTrack,
  RACES, CLASSES, portraitSrc, portraitUrl, GRID, clampW, clampH, levelField, statView, BLOCK_VIEWS, headBlock, headInner, tn,
} from './model.js';
import { GearBody, addSlot } from './gear.js';
import { nameIdeas, NAME_STYLES, guessStyle, guessSex } from './names.js';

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
const resetLayout = () => change(hh => hh.blocks.forEach(b => { b.w = GRID.cols; b.h = 0; b.view = 'auto'; if (b.type !== 'head') b.bare = false; b.fold = false; delete b.x; delete b.y; }), 'Раскладка сброшена: все блоки во всю ширину');
// Прокрутить к блоку, когда шторка закроется (с открытой клавиатурой прокрутка сдвигает шторку)
export const scrollToBlock = bid => whenClosed(() => {
  const el = document.querySelector(`[data-bid="${bid}"]`);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
// Блоки в сетке: всё, кроме того, что живёт внутри шапки
export const gridBlocks = h => { const inn = headInner(h); return inn ? h.blocks.filter(b => b !== inn) : h.blocks; };
export function HeroPane() {
  const h = hero();
  const edit = S.ui.edit;
  const content = h.blocks.some(b => b.type !== 'head');
  const list = gridBlocks(h);
  const free = !!settings().free;
  const boxRef = useRef(null);
  // высоты блоков (в рядах CSS): каждый блок меряет себя сам и сообщает сюда — свободной расстановке они нужны все
  const rowsRef = useRef({});
  const [, bump] = useState(0);
  const freeRef = useRef(free);
  freeRef.current = free;
  const onRows = useCallback((id, n) => { if (rowsRef.current[id] !== n) { rowsRef.current[id] = n; if (freeRef.current) bump(x => x + 1); } }, []);
  // свободная расстановка, но мест ещё нет (только включили, старый герой, файл): сначала стоят как раньше, потом запоминаем
  const adopt = free && list.length > 0 && !list.some(hasPos);
  const lay = free && !adopt ? freeLayout(list, rowsRef.current) : null;
  const layRef = useRef(lay);
  layRef.current = lay;
  const missing = !!lay && list.some(b => !hasPos(b));
  useLayoutEffect(() => {
    if (!adopt && !missing) return;
    // ждём шрифты и два кадра: до них подписи выше, и места запомнились бы с лишними щелями
    let raf = 0, off = false;
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fonts.then(() => { if (!off) raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => {
      const box = boxRef.current;
      if (adopt) {
        if (!box) return;
        const g = box.getBoundingClientRect(), colW = g.width / GRID.cols, sub = remPx() * CSS_ROW;
        const at = {};
        box.querySelectorAll(':scope > .blk-cell').forEach(c => {
          const r = c.getBoundingClientRect();
          at[c.dataset.bid] = { x: Math.round((r.left - g.left) / colW), y: Math.max(0, Math.round((r.top - g.top) / sub)) };
        });
        quiet(hh => gridBlocks(hh).forEach(b => { const p = at[b.id]; if (p) { b.x = Math.min(p.x, GRID.cols - b.w); b.y = p.y; } }));
      } else if (layRef.current) {
        const L = layRef.current;
        quiet(hh => gridBlocks(hh).forEach(b => { const p = L.get(b.id); if (p && !hasPos(b)) { b.x = p.x; b.y = p.r; } }));
      }
    }); }); });
    return () => { off = true; cancelAnimationFrame(raf); };
  }, [adopt, missing, h.id]);
  // на экране и для чтения с экрана — сверху вниз, слева направо
  const shown = lay ? list.slice().sort((a, b) => lay.get(a.id).r - lay.get(b.id).r || lay.get(a.id).x - lay.get(b.id).x) : list;
  return html`
    <div class="pane-in hero-pane">
      ${edit && settings().editOne && list.length && !list.some(b => b.id === S.ui.selBlk) ? html`
        <div class="edit-hint"><${Icon} n="hand" /> Коснись блока, чтобы двигать, менять размер и удалять в нём</div>` : null}
      ${list.length ? html`
        <div class=${'blocks' + (lay ? ' free' : settings().dense ? ' dense' : '')} ref=${boxRef}>
          ${shown.map((b, i) => html`<${Block} key=${b.id} b=${b} first=${i === 0} edit=${edit} pos=${lay ? lay.get(b.id) : null} onRows=${onRows} getLay=${() => layRef.current} />`)}
        </div>` : null}
      ${!content ? html`
        <${Empty} icon="layers" title="Лист пока пуст"
          text="Собери его под своего героя: добавь блоки, а в них — свои характеристики, шкалы и заметки. Всё можно переименовать, переставить и удалить." >
          <button class="btn primary" onClick=${() => openSheet('block-add')}><${Icon} n="plus" /> Добавить блок</button>
        <//>` : html`
        ${edit ? html`
        <button class="add-block" onClick=${() => openSheet('block-add')}><${Icon} n="plus" /> Добавить блок</button>
        <${ResetLayout} />` : null}`}
    </div>`;
}
// Г10 (1.7.0): сброс раскладки стирает ширины, виды и места — сначала спрашиваем
function ResetLayout() {
  const [sure, setSure] = useState(false);
  if (!sure) return html`<button class="reset-layout" onClick=${() => setSure(true)}><${Icon} n="rotate-ccw" /> Сбросить раскладку</button>`;
  return html`
    <div class="confirm reset-confirm">
      <div>Все блоки встанут во всю ширину, виды и свёрнутость сбросятся. Сбросить?</div>
      <div class="confirm-b">
        <button class="btn" onClick=${() => setSure(false)}>Оставить</button>
        <button class="btn danger-fill" onClick=${() => { setSure(false); resetLayout(); }}><${Icon} n="rotate-ccw" /> Сбросить</button>
      </div>
    </div>`;
}

// ---------- свободная расстановка (1.4.0, ☰ → «Свободная расстановка») ----------
// У блока колонка x и строка y (ряды CSS по 0,125rem). Пустые места остаются, вверх ничего не прижимается.
// Если блок вырос (или экран уже и текст переносится), он сдвигает тех, кто под ним, вниз — только на экране,
// их место в данных то же: блок снова стал ниже — соседи вернулись. Поэтому наложений не бывает ни на какой ширине.
const hasPos = b => b.y >= 0;
const spanW = b => Math.min(b.w || GRID.cols, GRID.cols);
const hit = (a, x, w, r, n) => a.x < x + w && x < a.x + a.w && a.r < r + n && r < a.r + a.rows;
const fallRows = b => (b.h > 0 ? b.h * SUB : 12 * SUB);
// Ставит блоки по порядку строк: каждый на своё место или ниже первого, кого задел. Без места — под всеми.
export function freeLayout(list, rowsOf) {
  const out = new Map(), placed = [];
  const order = list.map((b, i) => ({ b, i })).sort((A, B) => {
    const a = hasPos(A.b), c = hasPos(B.b);
    if (a !== c) return a ? -1 : 1;
    return a ? A.b.y - B.b.y || A.b.x - B.b.x || A.i - B.i : A.i - B.i;
  });
  for (const { b } of order) {
    const w = spanW(b), n = rowsOf[b.id] || fallRows(b);
    let x = 0, r = 0;
    if (hasPos(b)) { x = Math.min(b.x, GRID.cols - w); r = b.y; }
    else r = placed.reduce((m, p) => Math.max(m, p.r + p.rows), 0);
    for (let moved = true, k = 0; moved && k < 500; k++) {
      moved = false;
      for (const p of placed) if (hit(p, x, w, r, n)) { r = p.r + p.rows; moved = true; }
    }
    const it = { id: b.id, x, w, r, rows: n };
    placed.push(it);
    out.set(b.id, it);
  }
  return out;
}
// Куда встанет блок, отпущенный в строке r: залез на верхнюю половину соседа — встаёт на его место (сосед уедет вниз),
// на нижнюю — под него
function settle(others, x, w, r, n) {
  for (const p of others) if (p.x < x + w && x < p.x + p.w && p.r < r && r < p.r + p.rows && r - p.r < p.rows / 2) { r = p.r; break; }
  for (let moved = true, k = 0; moved && k < 500; k++) {
    moved = false;
    for (const p of others) if (p.x < x + w && x < p.x + p.w && p.r < r && r < p.r + p.rows) { r = p.r + p.rows; moved = true; }
  }
  return r;
}
// Перетаскивание в свободной расстановке: блок идёт за пальцем, рамка показывает клетку, куда он встанет.
// Отпустил — блок там; кого он задел, уезжают вниз (вместе с теми, кого задели они). Остальные не двигаются.
function freeDragStart(e, bid, getLay) {
  if (e.button > 0) return;
  const handle = e.currentTarget;
  const item = handle.closest('.blk-cell');
  const box = item && item.parentElement;
  const lay = getLay();
  const me = lay && lay.get(bid);
  if (!box || !me) return;
  e.preventDefault();
  e.stopPropagation();
  try { handle.setPointerCapture(e.pointerId); } catch (x) { /* ничего */ }
  const g = box.getBoundingClientRect(), colW = g.width / GRID.cols, sub = remPx() * CSS_ROW;
  const others = [...lay.values()].filter(p => p.id !== bid);
  const floor = others.reduce((m, p) => Math.max(m, p.r + p.rows), 0) + 24 * SUB;   // ниже всех — ещё на 12rem
  const ghost = document.createElement('div');
  ghost.className = 'free-ghost';
  box.appendChild(ghost);
  const sc = scrollParent(box);   // на планшете листается колонка, на телефоне — страница
  const getScroll = () => (sc ? sc.scrollTop : window.scrollY);
  const x0 = e.clientX, y0 = e.clientY, s0 = getScroll();
  let lx = x0, ly = y0, live = true, raf = 0, tx = me.x, tr = me.r;
  const place = () => { ghost.style.gridArea = `${tr + 1} / ${tx + 1} / span ${me.rows} / span ${me.w}`; };
  place();
  item.classList.add('dragging');
  box.classList.add('drag-on');
  buzz(12);
  const update = () => {
    const dx = lx - x0, dy = ly - y0 + (getScroll() - s0);
    item.style.transform = `translate(${dx}px,${dy}px) scale(1.03)`;
    const x = Math.max(0, Math.min(GRID.cols - me.w, Math.round(me.x + dx / colW)));
    const r0 = Math.max(0, Math.min(floor, Math.round((me.r + dy / sub) / SUB) * SUB));   // шаг 0,5rem
    const r = settle(others, x, me.w, r0, me.rows);
    if (x !== tx || r !== tr) { tx = x; tr = r; place(); buzz(4); }
  };
  const loop = () => {
    if (!live) return;
    const top = sc ? sc.getBoundingClientRect().top : 40, bottom = sc ? sc.getBoundingClientRect().bottom : window.innerHeight;
    const edge = 70;
    let v = 0;
    if (ly < top + edge) v = -Math.ceil((top + edge - ly) / 6);
    else if (ly > bottom - edge) v = Math.ceil((ly - bottom + edge) / 6);
    if (v) { if (sc) sc.scrollTop += v; else window.scrollBy(0, v); update(); }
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
    const was = item.getBoundingClientRect();
    ghost.remove();
    box.classList.remove('drag-on');
    item.classList.remove('dragging');
    item.style.transform = '';
    if (ev.type === 'pointercancel' || (tx === me.x && tr === me.r)) return;
    buzz(10);
    // запоминаем, где все стоят сейчас: перетащенный — на новом месте, задетые — ниже (каскадом), остальные как были
    const placed = [{ x: tx, w: me.w, r: tr, rows: me.rows }];
    const at = {};
    others.slice().sort((a, c) => a.r - c.r || a.x - c.x).forEach(p => {
      let r = p.r;
      for (let moved = true, k = 0; moved && k < 500; k++) {
        moved = false;
        for (const q of placed) if (hit(q, p.x, p.w, r, p.rows)) { r = q.r + q.rows; moved = true; }
      }
      placed.push({ x: p.x, w: p.w, r, rows: p.rows });
      at[p.id] = { x: p.x, y: r };
    });
    change(hh => gridBlocks(hh).forEach(b => {
      if (b.id === bid) { b.x = tx; b.y = tr; return; }
      const p = at[b.id];
      if (p) { b.x = p.x; b.y = p.y; }
    }), 'Блок перемещён');
    requestAnimationFrame(() => {
      if (!item.isConnected) return;
      const now = item.getBoundingClientRect();
      const fx = was.left - now.left, fy = was.top - now.top;
      if (Math.abs(fx) < 2 && Math.abs(fy) < 2) return;
      item.style.transition = 'none';
      item.style.transform = `translate(${fx}px,${fy}px)`;
      item.getBoundingClientRect();
      item.style.transition = 'transform .2s cubic-bezier(.2, .8, .2, 1)';
      item.style.transform = '';
      setTimeout(() => { item.style.transition = ''; }, 240);
    });
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

// ↶ ↷ (по желанию, ☰ → «Настройки» → «Кнопки отмены»): в шапке и в тонкой строке
export function UndoBtns() {
  const ui = undoInfo();
  return html`
    <button class="icon-btn tb-undo" aria-label=${ui.undo ? 'Отменить: ' + ui.undo : 'Отменять нечего'} disabled=${!ui.undo} onClick=${undo}><${Icon} n="undo-2" /></button>
    <button class="icon-btn tb-undo" aria-label=${ui.redo ? 'Вернуть: ' + ui.redo : 'Возвращать нечего'} disabled=${!ui.redo} onClick=${redo}><${Icon} n="redo-2" /></button>`;
}

// ✎ и ☰ (в правке — «Готово» и ☰): в шапке, а когда шапка ушла за край — в тонкой строке сверху (1.2.0)
// head: в шапке «Готово» — круглая золотая галочка на месте ✎ (шапка не перестраивается при входе в правку)
export function BarBtns({ head } = {}) {
  const h = hero();
  const stale = backupStale(h);
  return html`
    ${S.ui.edit ? head ? html`
      <button class="icon-btn edit-done round" aria-label="Готово: выйти из правки" onClick=${toggleEdit}><${Icon} n="check" /></button>` : html`
      <button class="btn primary sm edit-done" onClick=${toggleEdit}><${Icon} n="check" /> Готово</button>` : html`
      <button class="icon-btn" aria-label="Правка листа: порядок, названия, удаление" onClick=${toggleEdit}><${Icon} n="pencil" /></button>`}
    <button class=${'icon-btn' + (stale ? ' has-dot' : '')} aria-label=${stale ? 'Меню (пора сохранить копию героя)' : 'Меню'} onClick=${() => openSheet('menu')}><${Icon} n="menu" /></button>`;
}

// Шапка героя — тоже блок: ширина, вид, рядом можно поставить любой блок (или ничего).
// С 1.2.0 в ней же ✎ и ☰ (верхней строки над шапкой нет) и, по желанию, «Состояния» внутри.
// Касание шапки (мимо кнопок и меток) — профиль: под всем лежит одна большая кнопка.
function HeadBody({ b }) {
  const h = hero();
  const ref = useRef(null);
  const view = useView(b, ref);
  const lvl = levelField(h);
  const small = view === 'compact';
  const inner = headInner(h);
  const und = settings().undoBar && !S.ui.edit;   // 1.2.1: ↶ ↷ живут в шапке рядом с ✎ ☰, строка сверху по-прежнему выезжает
  return html`
    <div class="vw" ref=${ref}>
      <div class=${'hero-head with-act' + (small ? ' compact' : '') + (inner ? ' with-conds' : '')}>
        <button class="hh-cover" onClick=${() => openSheet('profile')} aria-label=${'Профиль героя: ' + (h.name || 'без имени')}></button>
        <span class="pt-wrap">
          <${Portrait} h=${h} size=${small ? 'm' : 'l'} />
          ${lvl ? html`<span class="pt-lvl" aria-label=${'Уровень ' + lvl.v.trim()}>${lvl.v.trim()}</span>` : null}
        </span>
        <div class="hh-main">
          <div class=${'hh-act' + (und ? ' undo' : '')}><${BarBtns} head=${true} />${und ? html`<${UndoBtns} />` : null}</div>
          <div class=${'hero-name' + (h.name ? '' : ' ph')}>${h.name || 'Безымянный герой'}</div>
          <div class="hero-sub">${subtitle(h) || 'Коснись, чтобы вписать расу, класс, уровень…'}</div>
          ${inner ? html`<${CondChips} b=${inner} head=${true} />` : null}
        </div>
      </div>
    </div>`;
}

const ROW_REM = 0.5, PAD_REM = .875;   // ряд высоты блока (b.h) и зазор под блоком (входит в его высоту)
const SUB = GRID.sub, CSS_ROW = ROW_REM / SUB;   // в CSS ряд мельче: зазоры между блоками ровные
// подсказка у пальца без дробей (решение Андрея 03.12): ширину и так видно
const sizeText = b => (b.w >= GRID.cols ? 'Во всю ширину · ' : '') + (b.h > 0 ? 'своя высота' : 'высота по содержимому');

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
  const head = b0.type === 'head';   // шапка всегда по содержимому: тянется только вбок
  const x0 = e.clientX, y0 = e.clientY, s0 = window.scrollY;
  const snap = snapshot();
  let lx = x0, ly = y0, live = true, raf = 0;
  buzz(10);
  setRs(sizeText(b0));
  const update = () => {
    const dx = lx - x0, dy = ly - y0 + (window.scrollY - s0);
    const w = Math.max(head ? 4 : 0, clampW((r.width + dx) / colW));   // шапка не уже ⅓
    // высота становится своей, только если явно потянули вниз или вверх
    const h = head ? 0 : h0 > 0 || Math.abs(dy) > row * 3 ? clampH(Math.max(GRID.minH, (r.height + dy) / row)) : 0;   // вверх до упора — самая низкая, а не «по содержимому»
    const bb = findBlock(hero(), bid);
    if (!bb) return;
    if (bb.w !== w || bb.h !== h) { change(hh => { const x = findBlock(hh, bid); x.w = w; x.h = h; if (x.y >= 0) x.x = Math.min(x.x, GRID.cols - w); }); buzz(4); }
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
    offerUndo(snap, 'Размер блока изменён');
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

// Блок. Режим правки ничего не сдвигает: рамка, ручка и кнопки лежат поверх, размер тот же, что без правки.
function Block({ b, edit, pos, onRows, getLay, first }) {
  const T = BLOCK_TYPES[b.type];
  const secRef = useRef(null);
  const [autoRows, setAutoRows] = useState(0);
  const [rs, setRs] = useState(null);
  const isHead = b.type === 'head';
  const bare = isHead || b.bare;
  const folded = b.fold && !bare;
  const fixed = b.h > 0 && !folded && !isHead;   // своя высота — «не ниже»: что не влезло, блок растёт, внутри не листается
  // Высота по содержимому: меряем блок и занимаем столько рядов сетки, сколько нужно (у своей высоты — не меньше её)
  useLayoutEffect(() => {
    const el = secRef.current;
    if (!el) return;
    const measure = () => {
      const rem = remPx();
      const pad = parseFloat(getComputedStyle(el.parentElement).paddingBottom) || rem * PAD_REM;   // «Компактно» — отступ меньше
      // блок растянут до низа клетки (min-height) — меряем его без растяжки, вместе с полями:
      // у карточек с заголовком на кромке поле сверху, без него карточка вылезала на соседа снизу (1.2.1)
      const was = el.style.minHeight;
      el.style.minHeight = '0px';
      const cs = getComputedStyle(el);
      const ht = el.offsetHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
      el.style.minHeight = was;
      const n = Math.max(1, Math.ceil((ht + pad) / (rem * CSS_ROW) - 0.01));
      setAutoRows(a => (a === n ? a : n));
    };
    measure();
    if (!window.ResizeObserver) return;
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); });
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [fixed, folded, settings().compact, first]);   // первая в сетке шапка выше на 10 px (кольцо над краем) — перемерить
  const title = b.title || T.title;
  // места считаются по блокам в сетке: блок внутри шапки в ней не стоит
  // порядок поменялся — места свободной расстановки устарели: включишь её, блоки встанут как сейчас
  const onDropBlock = (from, to) => change(hh => { const vis = gridBlocks(hh); moveIn(hh.blocks, hh.blocks.indexOf(vis[from]), hh.blocks.indexOf(vis[to])); hh.blocks.forEach(x => { delete x.x; delete x.y; }); }, 'Блок перемещён');
  const del = () => change(hh => { hh.blocks = hh.blocks.filter(x => x.id !== b.id); }, isHead ? 'Шапка убрана. Вернуть: «Добавить блок» → «Шапка»' : `Блок «${title}» удалён`);
  const fold = () => { buzz(); change(hh => { const x = findBlock(hh, b.id); x.fold = !x.fold; }); };
  let action = null;
  if (b.type === 'stats') action = html`<button class="blk-act" aria-label="Добавить характеристику" onClick=${() => addStat(b.id)}><${Icon} n="plus" /></button>`;
  if (b.type === 'tracks') action = html`<button class="blk-act" aria-label="Добавить шкалу" onClick=${() => addTrack(b.id)}><${Icon} n="plus" /></button>`;
  if (b.type === 'conds') action = html`<button class="blk-act" aria-label="Добавить состояние" onClick=${() => openSheet('cond-add', { bid: b.id })}><${Icon} n="plus" /></button>`;
  if (b.type === 'gear') action = html`<button class="blk-act" aria-label="Добавить слот" onClick=${() => addSlot(b.id)}><${Icon} n="plus" /></button>`;
  if (b.type === 'note') action = html`<button class="blk-act" aria-label="Изменить заметку" onClick=${() => { primeKeyboard(); openSheet('note-block', { bid: b.id }); }}><${Icon} n="pencil" /></button>`;
  const n = b.items ? b.items.length : 0;
  // 1.7.0 «Правка по одному блоку»: ручки и крестики только у выбранного, выбирает любое касание блока
  const one = edit && settings().editOne;
  const sel = one && S.ui.selBlk === b.id;
  // кнопки ✎ ☰ в шапке — не выбор блока (касание ✎ всплывает сюда уже в правке)
  const pick = one && !sel ? e => { if (e.target.closest('.hh-act')) return; S.ui.selBlk = b.id; emit(); } : undefined;
  const rows = fixed ? Math.max(b.h * SUB, autoRows || 0) : autoRows || 12 * SUB;
  useLayoutEffect(() => { if (onRows) onRows(b.id, rows); }, [rows]);
  return html`
    <div class=${'blk-cell' + (fixed ? ' fixed' : '') + (rs ? ' resizing' : '') + (folded ? ' folded' : '') + (sel ? ' sel' : '')} data-dg data-bid=${b.id} onClick=${pick}
      style=${pos ? `grid-column:${pos.x + 1} / span ${pos.w};grid-row:${pos.r + 1} / span ${rows}` : `grid-column:span ${Math.min(b.w || GRID.cols, GRID.cols)};grid-row:span ${rows}`}>
      <section class=${'blk blk-' + b.type + (bare ? ' bare' : '') + tn(b.color)} ref=${secRef}>
        ${bare ? null : html`
        <header class="blk-h">
          <h3 class="blk-t">
            <button class="blk-tb" aria-expanded=${folded ? 'false' : 'true'} onClick=${edit ? () => openSheet('block-cfg', { bid: b.id, focus: 'title' }) : fold}
              aria-label=${edit ? `Название блока «${title}»: изменить` : folded ? `Развернуть «${title}»` : `Свернуть «${title}»`}><span class="blk-tt">${title}</span></button>
          </h3>
          ${folded && n ? html`<span class="blk-n">${n}</span>` : null}
          <span class="blk-line"></span>
          ${folded ? html`<button class="blk-act" aria-label=${'Развернуть «' + title + '»'} onClick=${fold}><${Icon} n="chevron-down" /></button>` : action}
        </header>`}
        ${folded ? null : html`
        <div class="blk-b">
          ${isHead ? html`<${HeadBody} b=${b} />` : null}
          ${b.type === 'stats' ? html`<${StatsBody} b=${b} edit=${edit} />` : null}
          ${b.type === 'tracks' ? html`<${TracksBody} b=${b} edit=${edit} />` : null}
          ${b.type === 'conds' ? html`<${CondsBody} b=${b} edit=${edit} />` : null}
          ${b.type === 'gear' ? html`<${GearBody} b=${b} edit=${edit} />` : null}
          ${b.type === 'note' ? html`<${NoteBody} b=${b} />` : null}
        </div>`}
      </section>
      ${edit ? html`
        <div class="blk-tools">
          ${pos ? html`<button class="grip" aria-label="Перетащить блок" onPointerDown=${e => freeDragStart(e, b.id, getLay)}
            onClick=${e => e.stopPropagation()} onContextMenu=${e => e.preventDefault()}><${Icon} n="grip-vertical" /></button>` : html`
          <${Grip} onDrop=${onDropBlock} grid=${true} label="Перетащить блок" />`}
          <button class="icon-btn sm" aria-label="Настроить блок" onClick=${() => openSheet('block-cfg', { bid: b.id })}><${Icon} n="settings" /></button>
          ${one ? null : html`<button class="icon-btn sm danger" aria-label=${isHead ? 'Убрать шапку' : 'Удалить блок'} onClick=${del}><${Icon} n="trash-2" /></button>`}
        </div>
        <button class="blk-rs" aria-label="Изменить размер блока" onPointerDown=${e => resizeStart(e, b.id, setRs)}
          onClick=${e => e.stopPropagation()} onContextMenu=${e => e.preventDefault()}><${Icon} n="move-diagonal-2" /></button>` : null}
      ${rs ? html`<div class="blk-size">${rs}</div>` : null}
    </div>`;
}

// ---------- настройка блока (режим правки → шестерёнка) ----------
function BlockCfg({ bid, focus, depth }) {
  const h = hero();
  const b = h && findBlock(h, bid);
  const titleRef = useRef(null);
  const [sure, setSure] = useState(false);
  useAutoFocus(titleRef, focus === 'title');
  if (!b) return html`<${Frame} title="Блок" depth=${depth}><${Empty} title="Блок удалён" /><//>`;
  const T = BLOCK_TYPES[b.type];
  const isHead = b.type === 'head';
  const set = (k, v) => change(hh => { findBlock(hh, bid)[k] = v; });
  const views = BLOCK_VIEWS[b.type];
  const rowsNow = () => {
    const el = document.querySelector(`[data-bid="${bid}"]`);
    return el ? Math.round(el.getBoundingClientRect().height / (remPx() * ROW_REM)) : 24;
  };
  const del = () => { change(hh => { hh.blocks = hh.blocks.filter(x => x.id !== bid); }, isHead ? 'Шапка убрана. Вернуть: «Добавить блок» → «Шапка»' : `Блок «${b.title || T.title}» удалён`); closeSheet(); };
  // Г7 (1.7.0): при «Правке по одному блоку» удаление только отсюда и с вопросом
  const ask = !!settings().editOne;
  const foot = sure ? html`
    <span class="foot-q">${isHead ? 'Убрать шапку?' : 'Удалить блок со всем, что в нём?'}</span>
    <button class="btn" onClick=${() => setSure(false)}>Оставить</button>
    <button class="btn danger-fill" onClick=${del}><${Icon} n="trash-2" /> ${isHead ? 'Убрать' : 'Удалить'}</button>` : html`
    <button class="btn ghost danger" onClick=${ask ? () => setSure(true) : del}><${Icon} n="trash-2" /> ${isHead ? 'Убрать' : 'Удалить'}</button><button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`;
  return html`
    <${Frame} title=${isHead ? 'Шапка' : (b.title || T.title)} sub="Настройка блока" depth=${depth}
      foot=${foot}>
      ${isHead ? null : html`
        <${Field} label="Название">
          <input ref=${titleRef} class="inp" value=${b.title} placeholder=${T.title} maxLength="60" enterkeyhint="done"
            onInput=${e => set('title', e.currentTarget.value)} onKeyDown=${e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <//>`}
      ${views ? html`
        <div class="field"><span class="field-l">Вид</span>
          <${Segmented} cls="seg-view" value=${b.view} options=${views} onChange=${v => set('view', v)} />
          <p class="field-note">${b.view === 'auto' ? 'Сам меняется от размера: в широком блоке подробно, в узком компактно.' : 'Закреплён и не меняется от размера блока.'}</p>
        </div>` : null}
      <${ColorPick} label=${isHead ? 'Цвет шапки' : 'Цвет блока'} value=${b.color} onChange=${v => set('color', v)}
        hint=${isHead ? 'Кольцо портрета и кружок уровня.' : 'Заголовок и карточки блока. У плитки, метки или слота может быть свой цвет.'} />
      ${isHead ? html`<${HeadSide} b=${b} /><${HeadInside} b=${b} />` : html`
        <div class="field"><span class="field-l">Высота</span>
          <${Segmented} value=${b.h > 0 ? 'fixed' : 'auto'} options=${[['auto', 'По содержимому'], ['fixed', 'Своя']]}
            onChange=${v => set('h', v === 'auto' ? 0 : clampH(b.h || rowsNow()))} />
          <p class="field-note">Ширину и высоту удобно тянуть за уголок блока. Своя высота — блок не ниже заданного, всё содержимое всегда видно.</p>
        </div>
        <${Toggle} on=${!b.bare} label="Показывать заголовок" hint="Без заголовка блок выглядит как чистый виджет" onChange=${v => set('bare', !v)} />
        ${b.bare ? null : html`<${Toggle} on=${!!b.fold} label="Свёрнут" hint="Видно только заголовок. Свернуть и развернуть можно касанием заголовка" onChange=${v => set('fold', v)} />`}
        ${b.type === 'conds' && headBlock(h) ? html`<${Toggle} on=${headInner(h) === b} label="В шапке" hint="Метки под именем героя, отдельный блок из листа уходит" onChange=${v => putInHead(b.id, v)} />` : null}
        ${b.type === 'conds' ? html`<${Toggle} on=${b.tap === 'open'} label="Касание метки открывает её"
          hint=${b.tap === 'open' ? 'Можно поставить число (Истощение 2) и заметку. Снять — там же' : 'Сейчас касание сразу снимает метку'} onChange=${v => set('tap', v ? 'open' : '')} />` : null}`}
    <//>`;
}
// Что стоит рядом с шапкой: любой блок (переезжает вплотную) или ничего (шапка во всю ширину)
function HeadSide({ b }) {
  const h = hero();
  const vis = gridBlocks(h);
  const i = vis.indexOf(findBlock(h, b.id));
  const next = vis[i + 1];
  const free = settings().free && hasPos(b);
  // в свободной расстановке «рядом» — та же строка, вплотную справа
  const side = free ? vis.find(x => x !== b && hasPos(x) && x.y === b.y && x.x === b.x + b.w) : null;
  const cur = free ? (side ? side.id : '') : b.w < GRID.cols && next && next.w <= GRID.cols - b.w ? next.id : '';
  const others = vis.filter(x => x.type !== 'head');
  const pick = id => {
    buzz();
    change(hh => {
      const hd = findBlock(hh, b.id);
      if (!id) { hd.w = GRID.cols; if (free) hd.x = 0; return; }
      if (hd.w >= GRID.cols) hd.w = 8;
      const x = findBlock(hh, id);
      if (free) { hd.x = 0; x.x = hd.w; x.y = hd.y; x.w = GRID.cols - hd.w; return; }
      hh.blocks = hh.blocks.filter(z => z !== x);
      hh.blocks.splice(hh.blocks.indexOf(hd) + 1, 0, x);
      x.w = GRID.cols - hd.w;
    }, id ? 'Блок встал рядом с шапкой' : 'Шапка во всю ширину');
  };
  return html`
    <div class="field"><span class="field-l">Рядом с шапкой</span>
      <div class="chips mt0">
        <button class=${'chip' + (cur ? '' : ' on')} onClick=${() => pick('')}>Ничего</button>
        ${others.map(x => html`<button key=${x.id} class=${'chip' + (cur === x.id ? ' on' : '')} onClick=${() => pick(x.id)}>${x.title || BLOCK_TYPES[x.type].title}</button>`)}
      </div>
      <p class="field-note">${others.length ? 'Выбранный блок встанет справа от шапки. Например, «Шкалы»: в узком месте они сами станут кольцами.' : 'Добавь блок, и его можно будет поставить рядом с шапкой.'}</p>
    </div>`;
}
// Что внутри шапки (1.2.0): «Состояния» метками под именем — или ничего
const putInHead = (bid, on) => change(hh => { const hd = headBlock(hh); if (hd) hd.inner = on ? bid : ''; },
  on ? 'Состояния теперь в шапке' : 'Состояния снова отдельным блоком');
function HeadInside({ b }) {
  const h = hero();
  const conds = h.blocks.filter(x => x.type === 'conds');
  const inn = headInner(h);
  const cur = inn ? inn.id : '';
  const pick = id => {
    buzz();
    if (id !== 'new') { putInHead(id, !!id); return; }
    const nb = newBlock('conds');
    change(hh => { hh.blocks.push(nb); headBlock(hh).inner = nb.id; }, 'Состояния теперь в шапке');
  };
  return html`
    <div class="field head-inside"><span class="field-l">В шапке</span>
      <div class="chips mt0">
        <button class=${'chip' + (cur ? '' : ' on')} onClick=${() => pick('')}>Ничего</button>
        ${conds.length ? conds.map(x => html`<button key=${x.id} class=${'chip' + (cur === x.id ? ' on' : '')} onClick=${() => pick(x.id)}>${x.title || 'Состояния'}</button>`)
          : html`<button class="chip" onClick=${() => pick('new')}><${Icon} n="plus" />Состояния</button>`}
      </div>
      <p class="field-note">Состояния встанут метками под именем: «Отравлен», «Концентрация». Блок со всеми метками и настройками никуда не денется: выбери «Ничего», и он вернётся в лист.</p>
    </div>
    ${inn ? html`<${Toggle} on=${inn.tap === 'open'} label="Касание метки открывает её"
      hint=${inn.tap === 'open' ? 'Можно поставить число (Истощение 2) и заметку. Снять — там же' : 'Сейчас касание сразу снимает метку'}
      onChange=${v => change(hh => { findBlock(hh, inn.id).tap = v ? 'open' : ''; })} />` : null}`;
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
    scrollToBlock(nb);
    closeSheet();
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
// Вид блока «Авто»: от ширины (n — сколько записей)
const AUTO_VIEW = {
  tracks: (w, r) => (w < r * 10.5 ? 'ring' : w < r * 17 ? 'slim' : 'full'),
  stats: (w, r, n) => (n > 1 && w < r * 9.5 ? 'rows' : 'tiles'),
  conds: (w, r) => (w < r * 9 ? 'count' : 'chips'),
  head: (w, r) => (w < r * 19 ? 'compact' : 'full'),
};
function useView(b, ref) {
  const w = useWidth(ref);
  if (b.view && b.view !== 'auto') return b.view;
  return AUTO_VIEW[b.type](w || 600, remPx(), b.items ? b.items.length : 0);
}

export { tileCols };
function addStat(bid) {
  const s = newStat();
  change(hh => findBlock(hh, bid).items.push(s));
  primeKeyboard();
  openSheet('stat', { bid, sid: s.id, isNew: true });
}
// Подписи плиток без «…»: не влезла — шрифт мельче, потом «коротко» (если задано), потом в две строки
// Подпись плитки целиком: чуть мельче → своё «коротко» (если задано) → в две строки с переносом
function fitLabels(root) {
  if (!root) return;
  const full = !!settings().fullLabels;   // 1.7.0 «Подписи целиком»: переносим по словам, длинное слово чуть мельче, рвём только его и с дефисом
  root.querySelectorAll('.tile-l').forEach(el => {
    el.classList.remove('fit', 'use-short', 'wrap', 'brk');
    const over = () => el.scrollWidth > el.clientWidth + 1;
    if (!over()) return;
    if (full) { el.classList.add('fit'); if (over()) el.classList.add('brk'); return; }
    el.classList.add('fit');
    if (!over()) return;
    if (el.querySelector('.l-short')) { el.classList.remove('fit'); el.classList.add('use-short'); if (over()) el.classList.add('fit'); return; }
    el.classList.add('wrap');
  });
}
export function StatsBody({ b, edit }) {
  const ref = useRef(null);
  const w = useWidth(ref);
  const n = b.items.length;
  const cols = tileCols(w || 320, remPx());
  const view = b.view && b.view !== 'auto' ? b.view : AUTO_VIEW.stats(w || 600, remPx(), n);
  useLayoutEffect(() => { if (view !== 'rows') fitLabels(ref.current); });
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
            <button class=${'srow' + tn(s.color)} onClick=${() => openSheet('stat', { bid: b.id, sid: s.id })}>
              <span class="srow-n">${(settings().fullLabels ? s.name : (w < remPx() * 8 && s.short) || (w < remPx() * 5.5 && s.name.length > 3 ? s.name.slice(0, 3) : s.name)) || 'Без названия'}</span>
              <span class="srow-v">${sv.big}${sv.small ? html`<small class="srow-p">${sv.sum ? sv.small : ' ' + sv.small}</small>` : null}</span>
            </button>
            ${edit ? html`<div class="tile-edit row-edit"><${Grip} onDrop=${onDrop} /><button class="icon-btn danger sm" aria-label="Удалить" onClick=${() => rm(s)}><${Icon} n="x" /></button></div>` : null}
          </div>`;
        })}
      </div>` : html`
      <div class="tiles" style=${'--cols:' + cols}>
        ${b.items.map(s => {
          const sv = statView(s), v = sv.big;
          const sz = v.length <= 3 ? '' : v.length <= 5 ? ' mid' : ' small';
          const name = s.name || 'Без названия';
          return html`
          <div class="tile-cell" data-dg key=${s.id}>
            <button class=${'tile' + tn(s.color)} onClick=${() => openSheet('stat', { bid: b.id, sid: s.id })} aria-label=${name + ': ' + v}>
              <span class="tile-l" title=${name}><span class="l-full">${name}</span>${s.short ? html`<span class="l-short">${s.short}</span>` : null}</span>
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
  const plusRef = useRef(null);   // «+» у значения: помним, каким оно было, пока шагаем через ноль
  if (s && plusRef.current === null) plusRef.current = hasPlus(s.value);
  useAutoFocus(nameRef, !!isNew);
  useEffect(() => () => {
    // новая плитка без имени и без изменений — не оставляем мусор
    if (!isNew) return;
    const hh = hero(); const ss = hh && findIn(hh, bid, sid);
    if (ss && !ss.name.trim() && ss.value === '10' && !ss.sub && !ss.note && !ss.short) change(x => { const bb = findBlock(x, bid); if (bb) bb.items = bb.items.filter(i => i.id !== sid); });
  }, []);
  if (!s) return html`<${Frame} title="Характеристика" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { findIn(hh, bid, sid)[k] = v; });
  const hint = dndMod(s.value);
  const sv = statView(s);
  const del = () => { change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== sid); }, `«${s.name || 'Характеристика'}» удалена`); closeSheet(); };
  return html`
    <${Frame} title=${isNew ? 'Новая характеристика' : (s.name || 'Характеристика')} depth=${depth}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>` : html`<button class="btn ghost" onClick=${() => addStat(bid)} disabled=${!s.name.trim()}><${Icon} n="plus" /> Ещё одну</button>`}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <div class="inp-row">
          <input ref=${nameRef} class="inp" value=${s.name} maxLength="40" placeholder="Например, Сила или КД" enterkeyhint="next" onInput=${e => set('name', e.currentTarget.value)} />
          <input class="inp inp-short" value=${s.short} maxLength="12" placeholder="Коротко" aria-label="Коротко: для узкой плитки" title="Коротко: показывается, когда полное не влезает" onInput=${e => set('short', e.currentTarget.value)} />
        </div>
      <//>
      <div class="field"><span class="field-l">Значение</span>
        <${Stepper} big value=${s.value} onStep=${d => set('value', stepValue(findIn(hero(), bid, sid).value, d, plusRef.current))}>
          <input class="inp step-in" value=${s.value} maxLength="20" inputmode="text" aria-label="Значение"
            onInput=${e => { plusRef.current = nextPlus(plusRef.current, e.currentTarget.value); set('value', e.currentTarget.value); }} />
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
      <${ColorPick} label="Цвет плитки" value=${s.color} none="Как у блока" onChange=${v => set('color', v)} />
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

export function TracksBody({ b, edit }) {
  const ref = useRef(null);
  const view = useView(b, ref);
  const onDrop = (from, to) => change(hh => moveIn(findBlock(hh, b.id).items, from, to));
  let inner;
  if (!b.items.length) inner = html`<button class="blk-empty" onClick=${() => addTrack(b.id)}><${Icon} n="plus" /> Добавить шкалу</button>`;
  else if (view === 'ring' || view === 'num') {
    inner = html`<div class=${'minis ' + view}>${b.items.map(t => html`<${TrackMini} key=${t.id} t=${t} bid=${b.id} edit=${edit} ring=${view === 'ring'} onDrop=${onDrop} />`)}</div>`;
  } else {
    const spent = view === 'full' && b.items.some(t => t.max > 0 && t.kind !== 'counter' && (t.cur < t.max || t.temp));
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
const delTrack = (bid, t) => change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== t.id); }, `Шкала «${tName(t)}» удалена`);
// Значки правки поверх угла: ручка и крестик (ничего не сдвигают)
const EditBadges = ({ onDrop, grid, onDel, label, row }) => html`
  <div class=${'tile-edit' + (row ? ' row-edit' : '')}><${Grip} onDrop=${onDrop} grid=${grid} /><button class="icon-btn danger sm" aria-label=${label || 'Удалить'} onClick=${onDel}><${Icon} n="x" /></button></div>`;
// Шаг на 1 кнопками по краям полосы: «−» — урон (сначала временные) или отнять, «+» — лечение или добавить
function stepTrack(bid, tid, d) {
  change(hh => {
    const x = findIn(hh, bid, tid);
    if (!x) return;
    if (x.kind === 'counter') { x.cur = x.neg ? x.cur + d : Math.max(0, x.cur + d); return; }
    applyTrack(x, d < 0 ? (x.kind === 'health' ? 'dmg' : 'sub') : (x.kind === 'health' ? 'heal' : 'add'), 1);
  });
}
function TrackMini({ t, bid, edit, ring, onDrop }) {
  const mode = t.kind === 'health' ? 'dmg' : t.kind === 'counter' ? 'add' : 'sub';
  const open = () => openSheet(edit ? 'track-edit' : 'track', { bid, tid: t.id, mode });
  const low = t.max > 0 && t.kind !== 'counter' && t.cur / t.max <= 0.25;
  const len = String(t.cur).length;
  const num = html`<span class="mini-c"><b class=${len >= 5 ? 'xs' : len >= 4 ? 'sm' : ''}>${t.cur}</b>${t.max > 0 && t.kind !== 'counter' ? html`<small>/${t.max}</small>` : null}${t.temp > 0 ? html`<span class="mini-temp"><${Icon} n="shield" />${t.temp}</span>` : null}</span>`;
  return html`
    <div class="mini-cell" data-dg data-tid=${t.id}>
      <button class=${`mini c-${t.color}` + (t.kind === 'health' ? ' trk-health' : '') + (low ? ' low' : '') + (t.cur === 0 && t.max > 0 ? ' zero' : '')} onClick=${open}
        aria-label=${`${tName(t)}: ${t.cur}${t.max > 0 && t.kind !== 'counter' ? ' из ' + t.max : ''}`}>
        ${ring ? html`<span class="ring-box"><svg class="ring-svg" viewBox="0 0 100 100" aria-hidden="true"><${RingArcs} t=${t} /></svg>${num}</span>` : null}
        <span class="mini-n">${tName(t)}</span>
        ${ring ? null : num}
      </button>
      ${edit ? html`<${EditBadges} onDrop=${onDrop} grid=${true} onDel=${() => delTrack(bid, t)} label="Удалить шкалу" />` : null}
    </div>`;
}

function Track({ t, bid, edit, onDrop, slim }) {
  const prev = useRef(t.cur);
  const bumped = prev.current !== t.cur;
  useEffect(() => { prev.current = t.cur; });
  const open = mode => openSheet('track', { bid, tid: t.id, mode });
  const badges = edit ? html`<${EditBadges} onDrop=${onDrop} onDel=${() => delTrack(bid, t)} label="Удалить шкалу" row=${true} />` : null;
  const low = t.max > 0 && t.cur / t.max <= 0.25;
  if (t.kind === 'health' || t.kind === 'bar') {
    const big = t.kind === 'health';
    const pm = t.pm !== false;
    const tempW = big && t.temp > 0 ? Math.min(100 - pct(t.cur, t.max), pct(t.temp, t.max)) : 0;
    const what = tName(t);
    return html`
      <div class=${`trk trk-${t.kind} c-${t.color}` + (low ? ' low' : '') + (t.cur === 0 && t.max > 0 ? ' zero' : '') + (pm ? ' pm' : '')} data-dg data-tid=${t.id}>
        <div class="trk-row">
          ${pm ? html`<${HoldBtn} cls="trk-pm" icon="minus" label=${(big ? 'Урон 1: ' : 'Минус 1: ') + what} onStep=${() => stepTrack(bid, t.id, -1)} />` : null}
          <button class="trk-main" onClick=${() => (edit ? openSheet('track-edit', { bid, tid: t.id }) : open(big ? 'dmg' : 'sub'))}
            aria-label=${`${what}: ${t.cur}${t.max > 0 ? ' из ' + t.max : ''}. Ввести число`}>
            <span class="trk-top">
              <span class="trk-name">${big ? html`<${Icon} n="heart" cls="trk-ic" />` : null}<span class="trk-nm">${what}</span></span>
              <span class="trk-num"><b class=${'num' + (bumped ? ' bump' : '')} key=${t.cur}>${t.cur}</b>${t.max > 0 ? html`<span class="trk-max">/${t.max}</span>` : null}
                ${t.temp > 0 ? html`<span class="trk-temp"><${Icon} n="shield" />${t.temp}</span>` : null}</span>
            </span>
            <span class="bar" role="progressbar" aria-valuenow=${t.cur} aria-valuemin="0" aria-valuemax=${t.max}>
              <i class="bar-f" style=${'width:' + pct(t.cur, t.max) + '%'}></i>
              ${tempW ? html`<i class="bar-t" style=${`left:${pct(t.cur, t.max)}%;width:${tempW}%`}></i>` : null}
            </span>
          </button>
          ${pm ? html`<${HoldBtn} cls="trk-pm" icon="plus" label=${(big ? 'Лечение 1: ' : 'Плюс 1: ') + what} onStep=${() => stepTrack(bid, t.id, 1)} />` : null}
        </div>
        ${badges}
      </div>`;
  }
  if (t.kind === 'pips') {
    const tap = i => {
      buzz();
      change(hh => { const x = findIn(hh, bid, t.id); x.cur = x.cur >= i ? i - 1 : i; });
    };
    return html`
      <div class=${`trk trk-pips c-${t.color}`} data-dg data-tid=${t.id}>
        <div class="trk-row">
          <button class="trk-label" onClick=${() => openSheet(edit ? 'track-edit' : 'track', { bid, tid: t.id, mode: 'sub' })}>
            <span class="trk-name">${tName(t)}</span><span class="trk-count">${t.cur}/${t.max}</span>
          </button>
          <div class="pips" role="group" aria-label=${tName(t)}>
            ${Array.from({ length: Math.min(t.max, 30) }, (_, k) => html`
              <button key=${k} class=${'pip' + (k < t.cur ? ' on' : '')} aria-label=${`${k + 1} из ${t.max}`} aria-pressed=${k < t.cur ? 'true' : 'false'}
                onClick=${() => tap(k + 1)}><i></i></button>`)}
          </div>
        </div>
        ${badges}
      </div>`;
  }
  // счётчик
  return html`
    <div class=${`trk trk-counter c-${t.color}`} data-dg data-tid=${t.id}>
      <div class="trk-row">
        <button class="trk-label" onClick=${() => openSheet(edit ? 'track-edit' : 'track', { bid, tid: t.id, mode: 'add' })}>
          <span class="trk-name">${tName(t)}</span>
        </button>
        <${Stepper} value=${t.cur} label=${tName(t)} onStep=${d => stepTrack(bid, t.id, d)}>
          <button class="step-num" onClick=${() => openSheet('track', { bid, tid: t.id, mode: 'add' })}>${pretty(String(t.cur))}</button>
        <//>
      </div>
      ${badges}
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
  const typed = useRef(false);   // Г11 (1.7.0): набранное своё — смена режима его не стирает
  if (!t) return html`<${Frame} title="Шкала" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  // «7+5» — сумма нескольких чисел (кнопка «+» на панели включается в ☰ → Настройки)
  const parts = val.split('+').filter(Boolean);
  const a = parts.reduce((x, p) => x + parseInt(p, 10), 0);
  const preview = { ...t };
  applyTrack(preview, mode, a);
  const cur = `${t.cur}${t.max > 0 ? ' / ' + t.max : ''}${t.temp > 0 ? ` · врем. ${t.temp}` : ''}`;
  const next = mode === 'temp' ? `врем. ${t.temp} → ${preview.temp}` : `${t.cur} → ${preview.cur}`;
  const verb = {
    dmg: a ? `Нанести ${a} урона` : 'Нанести урон', heal: `Вылечить ${a || ''}`, temp: `Временные: ${a || 0}`, set: `Задать ${a || 0}`,
    sub: `Отнять ${a || ''}`, add: `Добавить ${a || ''}`,
  }[mode].replace(/\s+/g, ' ').trim();
  const can = parts.length > 0 && (mode === 'set' || mode === 'temp' || a > 0);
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
      <${Segmented} value=${mode} options=${modes} onChange=${m => { setMode(m); if (typed.current) return; if (m === 'set') setVal(String(t.cur)); else if (m === 'temp') setVal(t.temp ? String(t.temp) : ''); else if (mode === 'set' || mode === 'temp') setVal(''); }} />
      <div class=${'kp-display tone-' + tone}>
        <span class="kp-num num">${val ? val.replace(/\+/g, ' + ') + (parts.length > 1 ? ' = ' + a : '') : '0'}</span>
        <span class="kp-prev">${val ? next : 'Введи число'}</span>
      </div>
      <${Keypad} value=${val} onChange=${v => { typed.current = v !== ''; setVal(v); }} onEnter=${apply} plus=${settings().kpPlus && mode !== 'set'} />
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
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>` : html`<button class="btn ghost" onClick=${() => addTrack(bid)} disabled=${!t.name.trim()}><${Icon} n="plus" /> Ещё одну</button>`}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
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
      <${ColorPick} label="Цвет шкалы" value=${t.color} none=${null} onChange=${v => set('color', v)} />
      ${t.kind === 'health' || t.kind === 'bar' ? html`<${Toggle} on=${t.pm !== false} label="Кнопки «−» и «+» по краям"
        hint="Шаг 1, держишь — бежит. Касание числа — ввести вручную" onChange=${v => set('pm', v)} />` : null}
      ${t.kind === 'counter' ? html`<${Toggle} on=${!!t.neg} label="Может уходить в минус" hint="Например, долг или штраф" onChange=${v => change(hh => { const x = findIn(hh, bid, tid); x.neg = v; if (!v && x.cur < 0) x.cur = 0; })} />` : null}
      <${Toggle} on=${topOn(h, t)} label="В верхней строке"
        hint=${topOn(h, t) ? 'Видна сверху, когда сама шкала за краем экрана или на другой вкладке' : 'До двух шкал. Без выбора там первое «Здоровье»'} onChange=${v => setTop(bid, tid, v)} />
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
export const condLabel = c => (c.n > 0 ? `${c.name} ${c.n}` : c.name);
export function CondsBody({ b }) {
  const ref = useRef(null);
  const view = useView(b, ref);
  const n = b.items.length;
  return html`
    <div class="vw" ref=${ref}>
      ${view === 'count' ? html`
        <button class=${'cond-count' + (n ? '' : ' none')} onClick=${() => openSheet('cond-add', { bid: b.id, list: true })}>
          <b>${n}</b><span>${n ? b.items.map(condLabel).join(', ') : 'Нет состояний'}</span>
        </button>` : html`<${CondChips} b=${b} />`}
    </div>`;
}
// Метки состояний: в блоке и внутри шапки (там «+» маленький, без слова, когда метки уже есть)
function CondChips({ b, head }) {
  const rm = c => { buzz(); change(hh => { const bb = findBlock(hh, b.id); bb.items = bb.items.filter(x => x.id !== c.id); }, `Снято: ${condLabel(c)}`); };
  const tap = c => (b.tap === 'open' || S.ui.edit ? openSheet('cond', { bid: b.id, cid: c.id }) : rm(c));   // в правке касание открывает метку (имя, число, цвет)
  const add = () => openSheet('cond-add', { bid: b.id });
  const n = b.items.length;
  return html`
    <div class=${'conds' + (head ? ' hh-conds' + tn(b.color) : '')}>
      ${b.items.map(c => html`<button key=${c.id} class=${'cond' + (b.tap === 'open' ? ' open' : '') + tn(c.color)} onClick=${() => tap(c)}
        aria-label=${(b.tap === 'open' ? 'Открыть: ' : 'Снять: ') + condLabel(c)}>${c.name}${c.n > 0 ? html`<b class="cond-n">${c.n}</b>` : null}${c.note ? html`<i class="cond-dot"></i>` : null}<${Icon} n=${b.tap === 'open' ? 'chevron-right' : 'x'} /></button>`)}
      ${head ? html`<button class=${'cond add' + (n ? ' round' : '')} aria-label="Добавить состояние" onClick=${add}><${Icon} n="plus" />${n ? null : 'Состояние'}</button>`
        : html`<button class="cond add" onClick=${add}><${Icon} n="plus" /> ${n ? 'Ещё' : 'Добавить состояние'}</button>`}
    </div>`;
}
const COND_SUGGEST = ['Отравлен', 'Концентрация', 'Ослеплён', 'Оглушён', 'Испуган', 'Схвачен', 'Опутан', 'Сбит с ног', 'Невидим', 'Очарован', 'Истощение', 'Без сознания', 'Благословлён', 'Ярость'];
// Своё вписанное запоминается и потом стоит в подсказках первым
const rememberCond = (hh, name) => {
  const seen = hh.seen || (hh.seen = { conds: [] });
  const low = name.toLowerCase();
  if (COND_SUGGEST.some(x => x.toLowerCase() === low)) return;
  seen.conds = [name, ...seen.conds.filter(x => x.toLowerCase() !== low)].slice(0, 40);
};
function CondAdd({ bid, depth, list }) {
  const [v, setV] = useState('');
  const ref = useRef(null);
  const h = hero();
  const b = h && findBlock(h, bid);
  // Г8 (1.7.0): клавиатура сама — только когда выбрать не из чего; иначе она закрывает «Твои» и «Частые»
  const taken = new Set(b ? b.items.map(x => x.name.toLowerCase()) : []);
  const anyChip = [...((h && h.seen && h.seen.conds) || []), ...COND_SUGGEST].some(x => !taken.has(x.toLowerCase()));
  useAutoFocus(ref, !list && !anyChip);
  if (!b) return html`<${Frame} title="Состояние" depth=${depth}><${Empty} title="Блок удалён" /><//>`;
  const add = name => {
    name = name.trim().slice(0, 40);
    if (!name) return;
    buzz();
    change(hh => { findBlock(hh, bid).items.push({ id: uid(), name, n: 0, note: '' }); rememberCond(hh, name); });
    if (list) setV(''); else closeSheet();
  };
  const rm = c => { buzz(); change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== c.id); }, `Снято: ${condLabel(c)}`); };
  const forget = name => change(hh => { hh.seen.conds = hh.seen.conds.filter(x => x !== name); });
  const used = new Set(b.items.map(x => x.name.toLowerCase()));
  const q = v.trim().toLowerCase();
  const fits = x => !used.has(x.toLowerCase()) && (!q || x.toLowerCase().startsWith(q));
  const mine = ((h.seen && h.seen.conds) || []).filter(fits);
  const sugg = COND_SUGGEST.filter(fits);
  return html`
    <${Frame} title=${list ? (b.title || 'Состояния') : 'Новое состояние'} depth=${depth}
      foot=${list && !v.trim() ? html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>` : html`<button class="btn primary grow" disabled=${!v.trim()} onClick=${() => add(v)}>Добавить</button>`}>
      ${list ? html`<div class=${'conds mb' + tn(b.color)}>
        ${b.items.length ? b.items.map(c => html`<button key=${c.id} class=${'cond' + tn(c.color)} onClick=${() => (b.tap === 'open' ? pushPage('cond', { bid, cid: c.id }) : rm(c))} aria-label=${'Снять: ' + condLabel(c)}>${c.name}${c.n > 0 ? html`<b class="cond-n">${c.n}</b>` : null}<${Icon} n=${b.tap === 'open' ? 'chevron-right' : 'x'} /></button>`) : html`<span class="hint">Сейчас ничего не наложено.</span>`}
      </div>` : null}
      <form onSubmit=${e => { e.preventDefault(); add(v); }}>
        <input ref=${ref} class="inp" value=${v} maxLength="40" placeholder="Например, Отравлен" enterkeyhint="done" onInput=${e => setV(e.currentTarget.value)} />
      </form>
      ${mine.length ? html`<div class="field-l mt">Твои</div><div class="chips">${mine.map(x => html`
        <span key=${x} class="chip-pair"><button class="chip mine" onClick=${() => add(x)}>${x}</button><button class="chip-x" aria-label=${'Забыть: ' + x} onClick=${() => forget(x)}><${Icon} n="x" /></button></span>`)}</div>` : null}
      ${sugg.length ? html`<div class="field-l mt">Частые</div><div class="chips">${sugg.map(x => html`<button key=${x} class="chip" onClick=${() => add(x)}>${x}</button>`)}</div>` : null}
    <//>`;
}
registerSheet('cond-add', CondAdd);

// Метка открытой: число (Истощение 2), заметка, снять
function CondSheet({ bid, cid, depth }) {
  const h = hero();
  const c = h && findIn(h, bid, cid);
  if (!c) return html`<${Frame} title="Состояние" depth=${depth}><${Empty} title="Уже снято" /><//>`;
  const set = (k, v) => change(hh => { findIn(hh, bid, cid)[k] = v; });
  const rm = () => { change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== cid); }, `Снято: ${condLabel(c)}`); closeSheet(); };
  return html`
    <${Frame} title=${condLabel(c)} sub="Состояние" depth=${depth}
      foot=${html`<button class="btn ghost danger" onClick=${rm}><${Icon} n="x" /> Снять</button><button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <input class="inp" value=${c.name} maxLength="40" onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <div class="field"><span class="field-l">Число (степень, раунды, заряды)</span>
        <${Stepper} big value=${c.n} onStep=${d => change(hh => { const x = findIn(hh, bid, cid); if (x) x.n = Math.max(0, Math.min(99, x.n + d)); })}>
          <span class="step-big num">${c.n || '—'}</span>
        <//>
      </div>
      <${Field} label="Заметка">
        <${AutoText} value=${c.note} placeholder="Что даёт, до какого момента…" onInput=${v => set('note', v)} />
      <//>
      <${ColorPick} label="Цвет метки" value=${c.color} none="Как у блока" onChange=${v => set('color', v)} />
    <//>`;
}
registerSheet('cond', CondSheet);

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
// Всегда новый отдельный блок. Добавить в уже существующий — его «+» в заголовке.
function BlockAdd({ depth }) {
  const h = hero();
  const add = type => {
    const b = newBlock(type);
    const bid = b.id;
    if (type === 'gear') b.title = '';
    change(hh => { if (type === 'head') hh.blocks.unshift(b); else hh.blocks.push(b); });
    scrollToBlock(bid);
    // сразу первая запись — на один шаг меньше
    if (type === 'stats') addStat(bid);
    else if (type === 'tracks') { const t = newTrack('health'); t.name = ''; change(hh => findBlock(hh, bid).items.push(t)); primeKeyboard(); openSheet('track-edit', { bid, tid: t.id, isNew: true }); }
    else if (type === 'conds') openSheet('cond-add', { bid });
    else if (type === 'note') { primeKeyboard(); openSheet('note-block', { bid }); }
    else if (type === 'gear') { primeKeyboard(); openSheet('gear-setup', { bid, isNew: true }); }
    else closeSheet();
  };
  const hasHead = h && h.blocks.some(b => b.type === 'head');
  return html`
    <${Frame} title="Добавить блок" depth=${depth}>
      <div class="type-list">
        ${Object.entries(BLOCK_TYPES).filter(([k]) => !(k === 'head' && hasHead)).map(([k, T]) => html`
          <button key=${k} class="type-row" onClick=${() => { buzz(); add(k); }}>
            <span class="type-ic"><${Icon} n=${T.icon} /></span>
            <span class="type-tx"><span class="type-t">${T.title}</span><span class="type-h">${T.hint}</span></span>
            <${Icon} n="plus" cls="type-go" />
          </button>`)}
      </div>
      <p class="hint">Каждый раз появляется новый отдельный блок. Добавить в уже готовый блок — «+» в его заголовке. Место и размер меняются здесь же, в правке: тяни за ручку, чтобы переставить, и за уголок, чтобы растянуть.</p>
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
        <div class="inp-row">
          <input ref=${nameRef} class="inp inp-name" value=${h.name} maxLength="120" placeholder="Как зовут героя?" onInput=${e => change(hh => { hh.name = e.currentTarget.value; })} />
          <button class="icon-btn name-gen" aria-label="Придумать имя" title="Придумать имя" onClick=${() => pushPage('names')}><${Icon} n="wand-sparkles" /></button>
        </div>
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
          </div>` : html`<div class="hint-note">Раса, класс, уровень, предыстория — любые поля. Они видны под именем.</div>`}
        <div class="chips">
          ${sugg.map(s => html`<button key=${s} class="chip" onClick=${() => addF(s)}><${Icon} n="plus" />${s}</button>`)}
          <button class="chip accent" onClick=${() => addF('')}><${Icon} n="plus" />Своё поле</button>
        </div>
      </div>
      <${ColorPick} label="Цвет героя" value=${h.accent || 'gold'} none=${null} onChange=${c => change(hh => { hh.accent = c === 'gold' ? '' : c; })}
        hint="Заголовки и кнопки всего листа. Свой цвет у блока, плитки, метки или записи — в их настройке." />
    <//>`;
}
registerSheet('profile', ProfileSheet);

// ---------- генератор имён ----------
function NameSheet({ depth }) {
  const h = hero();
  const [style, setStyle] = useState(() => (h ? guessStyle(h) : 'human'));
  const [sex, setSex] = useState(() => (h ? guessSex(h) : 'm'));
  const [ep, setEp] = useState(false);
  const [seed, setSeed] = useState(0);
  const ideas = useMemo(() => nameIdeas({ style, sex, withEpithet: ep, n: 8 }), [style, sex, ep, seed]);
  if (!h) return null;
  const take = n => { buzz(); change(hh => { hh.name = n; }, `Имя: ${n}`); backPage(); };
  return html`
    <${Frame} title="Придумать имя" sub="Коснись имени, чтобы взять его" depth=${depth}>
      <div class="chips scroll-x mt0" role="radiogroup" aria-label="Народ">
        ${NAME_STYLES.map(([k, l]) => html`<button key=${k} class=${'chip' + (style === k ? ' on' : '')} role="radio" aria-checked=${style === k ? 'true' : 'false'} onClick=${() => { buzz(); setStyle(k); }}>${l}</button>`)}
      </div>
      <${Segmented} value=${sex} options=${[['m', 'Мужское'], ['f', 'Женское']]} onChange=${setSex} cls="mt-s" />
      <${Toggle} on=${ep} label="С прозвищем" hint="Например, «Тёмная Ветвь» или «Железный Кулак»" onChange=${setEp} />
      <div class="name-grid">
        ${ideas.map(n => html`<button key=${n} class="name-pick" onClick=${() => take(n)}>${n}</button>`)}
      </div>
      <button class="btn grow wide-btn" onClick=${() => { buzz(); setSeed(x => x + 1); }}><${Icon} n="refresh-cw" /> Ещё варианты</button>
    <//>`;
}
registerSheet('names', NameSheet);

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
  // своё фото: сначала кадр (двигаешь и приближаешь), потом квадрат 320 px
  const onFile = e => {
    const f = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type || 'image/')) { toast('Это не картинка'); return; }
    pushPage('crop', { url: URL.createObjectURL(f) });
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

// Шапка «Здоровье» сверху: первая шкала здоровья
export function firstHealth(h) {
  for (const b of h.blocks) if (b.type === 'tracks') for (const t of b.items) if (t.kind === 'health') return { b, t };
  return null;
}
// Шкалы в верхней строке: выбранные игроком (до двух), а без выбора — первое «Здоровье», если его не выключили
export function topTracks(h) {
  const all = [];
  h.blocks.forEach(b => { if (b.type === 'tracks') b.items.forEach(t => all.push({ b, t })); });
  const picked = all.filter(x => x.t.top === true).slice(0, 2);
  if (picked.length) return picked;
  const fh = all.find(x => x.t.kind === 'health');
  return fh && fh.t.top !== false ? [fh] : [];
}
const topOn = (h, t) => topTracks(h).some(x => x.t.id === t.id);
function setTop(bid, tid, on) {
  change(hh => {
    const x = findIn(hh, bid, tid);
    if (!on) { x.top = false; return; }
    const cur = topTracks(hh).map(y => y.t);
    // было «само» (первое здоровье) — закрепляем его, чтобы выбор игрока добавлялся, а не заменял
    cur.forEach(y => { if (y.top !== true) y.top = true; });
    x.top = true;
    const picked = [];
    hh.blocks.forEach(b => { if (b.type === 'tracks') b.items.forEach(y => { if (y.top === true) picked.push(y); }); });
    // больше двух — снимаем самую раннюю, кроме этой
    while (picked.length > 2) { const y = picked.find(z => z !== x); y.top = false; picked.splice(picked.indexOf(y), 1); }
  });
}
export { hasNumber };
