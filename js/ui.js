// Общие детали интерфейса: значки, шторка, всплывашка, поля, степпер, цифровая панель, перетаскивание.
import { html, useState, useEffect, useRef, useLayoutEffect } from './vendor/preact-htm.js';
import { S, closeSheet, backPage, sheetTop, hideToast, buzz } from './store.js';
import { pretty, COLORS, COLOR_NAMES } from './model.js';

export const Icon = ({ n, cls = '' }) => html`<svg class=${'ic ' + cls} aria-hidden="true"><use href=${'#i-' + n} /></svg>`;

// ---------- клавиатура iPhone ----------
// iOS открывает клавиатуру только при фокусе прямо в обработчике касания.
// Перед открытием шторки с полем фокусируем скрытое поле, а после отрисовки переводим фокус в нужное.
let primer = null;
export function primeKeyboard() {
  if (!primer) {
    primer = document.createElement('input');
    primer.setAttribute('aria-hidden', 'true');
    primer.tabIndex = -1;
    primer.className = 'kb-primer';
    document.body.appendChild(primer);
  }
  try { primer.focus({ preventScroll: true }); } catch (e) { /* ничего */ }
}
export function useAutoFocus(ref, on = true) {
  useEffect(() => {
    if (!on || !ref.current) return;
    const el = ref.current;
    const t = setTimeout(() => { try { el.focus({ preventScroll: true }); if (el.select && !el.value) el.select(); } catch (e) { /* ничего */ } }, 30);
    return () => clearTimeout(t);
  }, []);
}

// ---------- размеры ----------
export const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
// Ширина элемента (следит за изменениями)
export function useWidth(ref) {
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
// Сколько плиток в ряд: плитка не уже 5,75rem (на телефоне выходит 3), не больше 6; в узком блоке хотя бы 2, если влезают
export function tileCols(w, rem = 16) {
  const c = Math.floor((w + 8) / (rem * 5.75 + 8));
  return Math.max(c < 2 && w >= rem * 9.5 ? 2 : 1, Math.min(6, c));
}

// ---------- шторка ----------
const SHEETS = {};
export function registerSheet(kind, comp) { SHEETS[kind] = comp; }

export function SheetHost() {
  const top = sheetTop();
  const [shown, setShown] = useState(null);     // что рисуем (держим при закрытии ради анимации)
  const [phase, setPhase] = useState('');
  const panel = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    if (top) {
      if (!shown) { setShown(top); setPhase(''); requestAnimationFrame(() => requestAnimationFrame(() => setPhase('in'))); }
      else setShown(top);
    } else if (shown) {
      setPhase('out');
      const t = setTimeout(() => { setShown(null); setPhase(''); }, 220);
      return () => clearTimeout(t);
    }
  }, [top && top.key, !!top]);

  useEffect(() => {
    if (!top) return;
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); closeSheet(); } };
    document.addEventListener('keydown', onKey);
    document.documentElement.classList.add('sheet-open');
    return () => { document.removeEventListener('keydown', onKey); document.documentElement.classList.remove('sheet-open'); };
  }, [!!top]);

  if (!shown) return null;
  const Comp = SHEETS[shown.kind];
  const depth = S.ui.sheet ? S.ui.sheet.stack.length : 1;

  // Свайп вниз за ручку или заголовок закрывает шторку
  const onDown = e => {
    if (!e.target.closest('[data-grab]') || e.target.closest('button,input,textarea,select,a')) return;
    const el = panel.current;
    drag.current = { y0: e.clientY, t0: performance.now(), dy: 0, id: e.pointerId };
    try { e.target.setPointerCapture(e.pointerId); } catch (x) { /* ничего */ }
    el.style.transition = 'none';
  };
  const onMove = e => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    panel.current.style.transform = `translateY(${d.dy}px)`;
  };
  const onUp = e => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const el = panel.current;
    el.style.transition = '';
    const v = d.dy / Math.max(1, performance.now() - d.t0);
    if (d.dy > 110 || (v > 0.6 && d.dy > 30)) { el.style.transform = ''; closeSheet(); }
    else el.style.transform = '';
  };

  return html`
    <div class=${'sheet-wrap ' + phase} key="sheet">
      <div class="sheet-backdrop" onClick=${() => closeSheet()}></div>
      <div class=${'sheet' + (Comp && Comp.wide ? ' sheet-wide' : '') + (Comp && Comp.tall ? ' sheet-tall' : '')} ref=${panel} role="dialog" aria-modal="true"
        onPointerDown=${onDown} onPointerMove=${onMove} onPointerUp=${onUp} onPointerCancel=${onUp}>
        <div class="sheet-grab" data-grab><span></span></div>
        ${Comp ? html`<${Comp} key=${shown.key} ...${shown.props} depth=${depth} />` : null}
      </div>
    </div>`;
}

// Рамка содержимого шторки: заголовок, кнопка «назад» на подстранице, ✕.
export function Frame({ title, sub, depth, children, foot, head, cls = '' }) {
  return html`
    <header class="sheet-h" data-grab>
      ${depth > 1 ? html`<button class="icon-btn" aria-label="Назад" onClick=${() => backPage()}><${Icon} n="chevron-left" /></button>` : null}
      <div class="sheet-ht" data-grab>
        <h2 data-grab>${title}</h2>
        ${sub ? html`<div class="sheet-sub" data-grab>${sub}</div>` : null}
      </div>
      ${head || null}
      <button class="icon-btn" aria-label="Закрыть" onClick=${() => closeSheet()}><${Icon} n="x" /></button>
    </header>
    <div class=${'sheet-b ' + cls}>${children}</div>
    ${foot ? html`<footer class="sheet-f">${foot}</footer>` : null}`;
}

// ---------- всплывашка ----------
export function ToastHost() {
  const t = S.ui.toast;
  if (!t) return null;
  return html`
    <div class="toast" key=${t.key} role="status">
      <span class="toast-t">${t.text}</span>
      ${t.actionText ? html`<button class="toast-a" onClick=${() => { const a = t.action; hideToast(); a && a(); }}>${t.actionText}</button>` : null}
    </div>`;
}

// ---------- поля ----------
export function Field({ label, children, cls = '' }) {
  return html`<label class=${'field ' + cls}><span class="field-l">${label}</span>${children}</label>`;
}

// Многострочное поле, растёт по тексту.
export function AutoText({ value, onInput, placeholder, cls = '', inRef, rows = 2, maxLength = 20000 }) {
  const own = useRef(null);
  const ref = inRef || own;
  const fit = () => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };
  useLayoutEffect(fit, [value]);
  useEffect(() => { const r = () => fit(); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);
  return html`<textarea ref=${ref} class=${'inp area ' + cls} rows=${rows} value=${value} placeholder=${placeholder} maxLength=${maxLength}
    onInput=${e => { onInput(e.currentTarget.value); fit(); }}></textarea>`;
}

// Переключатель
export function Toggle({ on, onChange, label, hint }) {
  return html`
    <button class=${'toggle-row' + (on ? ' on' : '')} role="switch" aria-checked=${on ? 'true' : 'false'} onClick=${() => { buzz(); onChange(!on); }}>
      <span class="toggle-tx"><span class="toggle-l">${label}</span>${hint ? html`<span class="toggle-h">${hint}</span>` : null}</span>
      <span class="switch"><span></span></span>
    </button>`;
}

// Выбор цвета (1.3.0): «без цвета» (или «как у блока») и 12 цветов палитры. Цвета заданы парами для двух тем —
// текст на подкрашенном читается всегда. none: подпись пустого кружка; null — пустого нет (у шкалы цвет есть всегда).
export function ColorPick({ value, onChange, label = 'Цвет', none = 'Без цвета', hint, fold = false }) {
  const [open, setOpen] = useState(!fold);
  const pick = c => () => { buzz(); onChange(c); };
  // С7 (1.7.0): в шторках навыка и предмета палитра свёрнута в одну строку, кружки — по касанию
  if (!open) return html`
    <button class="field cp-fold" aria-expanded="false" onClick=${() => setOpen(true)}>
      <span class="field-l">${label}</span>
      <span class=${'cp-cur' + (value ? ' c-' + value : '')}><i></i>${value ? COLOR_NAMES[value] || value : none}</span>
      <${Icon} n="chevron-right" />
    </button>`;
  return html`
    <div class="field color-pick"><span class="field-l">${label}<span class="cp-now"> · ${value ? COLOR_NAMES[value] || value : none}</span></span>
      <div class="swatches" role="group" aria-label=${label}>
        ${none ? html`<button class=${'sw none' + (!value ? ' on' : '')} aria-label=${none} aria-pressed=${!value ? 'true' : 'false'} onClick=${pick('')}><i></i></button>` : null}
        ${COLORS.map(c => html`<button key=${c} class=${'sw c-' + c + (value === c ? ' on' : '')} aria-label=${COLOR_NAMES[c]} aria-pressed=${value === c ? 'true' : 'false'} onClick=${pick(c)}><i></i></button>`)}
      </div>
      ${hint ? html`<p class="field-note">${hint}</p>` : null}
    </div>`;
}

// Выбор из нескольких
export function Segmented({ value, options, onChange, cls = '' }) {
  return html`
    <div class=${'seg ' + cls} role="radiogroup">
      ${options.map(([v, l]) => html`
        <button key=${v} role="radio" aria-checked=${v === value ? 'true' : 'false'} class=${v === value ? 'on' : ''}
          onClick=${() => { buzz(); onChange(v); }}>${l}</button>`)}
    </div>`;
}

// Кнопка с повтором: касание — один шаг, держишь — шаги бегут всё быстрее.
export function HoldBtn({ onStep, icon, label, cls = 'step-b', disabled = false }) {
  const hold = useRef(null);
  const fn = useRef(onStep);
  fn.current = onStep;   // повтор зовёт свежий обработчик, а не тот, что был при касании
  const stop = () => { clearTimeout(hold.current); hold.current = null; };
  const start = e => {
    if (e.button > 0) return;
    e.preventDefault();
    // курсор в другом поле (например, в названии) убираем: иначе подстройка под клавиатуру тянет шторку обратно к нему
    const a = document.activeElement, own = e.currentTarget.parentElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && !(own && own.contains(a))) a.blur();
    stop();
    fn.current(); buzz();
    let n = 0;
    const tick = () => { n++; fn.current(); if (n % 5 === 0) buzz(4); hold.current = setTimeout(tick, n > 8 ? 60 : 110); };
    hold.current = setTimeout(tick, 420);
  };
  useEffect(() => stop, []);
  return html`<button class=${cls} aria-label=${label} disabled=${disabled}
      onPointerDown=${start} onPointerUp=${stop} onPointerLeave=${stop} onPointerCancel=${stop}
      onClick=${e => { if (e.detail === 0) fn.current(); }}
      onContextMenu=${e => e.preventDefault()}><${Icon} n=${icon} /></button>`;
}

// Степпер: − значение +. Держишь кнопку — значение бежит.
export function Stepper({ value, onStep, big = false, label, children }) {
  return html`
    <div class=${'stepper' + (big ? ' big' : '')} aria-label=${label}>
      <${HoldBtn} icon="minus" label="Меньше" onStep=${() => onStep(-1)} />
      <div class="step-v">${children || pretty(value)}</div>
      <${HoldBtn} icon="plus" label="Больше" onStep=${() => onStep(1)} />
    </div>`;
}

// Цифровая панель (без системной клавиатуры). plus — строка «+»: сложить несколько чисел (7 + 5)
export function Keypad({ value, onChange, onEnter, plus = false }) {
  const press = k => {
    buzz(6);
    const term = value.split('+').pop();
    if (k === 'C') onChange('');
    else if (k === '<') onChange(value.slice(0, -1));
    else if (k === '+') { if (plus && value && !value.endsWith('+') && value.split('+').length < 9) onChange(value + '+'); }
    else if (term.length < 5) onChange(term === '0' ? value.slice(0, -1) + k : value + k);
  };
  useEffect(() => {
    const onKey = e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === '+' && plus) { e.preventDefault(); press('+'); }
      else if (e.key === 'Backspace') { e.preventDefault(); press('<'); }
      else if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '<'];
  return html`
    <div class=${'keypad' + (plus ? ' with-plus' : '')}>
      ${keys.map(k => html`<button key=${k} class=${'kp' + (k === 'C' || k === '<' ? ' kp-fn' : '')}
        aria-label=${k === '<' ? 'Стереть' : k === 'C' ? 'Очистить' : k} onClick=${() => press(k)}>
        ${k === '<' ? html`<${Icon} n="chevron-left" />` : k}</button>`)}
      ${plus ? html`<button class="kp kp-fn kp-plus" aria-label="Плюс: сложить ещё число" onClick=${() => press('+')}><${Icon} n="plus" /> ещё число</button>` : null}
    </div>`;
}

// Пустое место с подсказкой
export function Empty({ icon, title, text, children }) {
  return html`
    <div class="empty">
      ${icon ? html`<div class="empty-i"><${Icon} n=${icon} /></div>` : null}
      <div class="empty-t">${title}</div>
      ${text ? html`<div class="empty-x">${text}</div>` : null}
      ${children ? html`<div class="empty-a">${children}</div>` : null}
    </div>`;
}

// ---------- перетаскивание ----------
// Ручка с onPointerDown=${e => dragStart(e, (from, to) => …)}; строки списка помечены data-dg.
export function scrollParent(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const st = getComputedStyle(p);
    if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}
// Сетка (блоки, плитки): соседи сразу отъезжают туда, где окажутся, если отпустить сейчас.
// Раскладку «после» меряем на невидимой копии сетки с пустышками тех же размеров.
function gridLayout(box, items, rects, order) {
  const br = box.getBoundingClientRect();
  const ghost = box.cloneNode(false);
  ghost.removeAttribute('data-dg');
  ghost.classList.remove('drag-on');
  ghost.style.position = 'absolute';
  ghost.style.visibility = 'hidden';
  ghost.style.pointerEvents = 'none';
  ghost.style.left = '0px';
  ghost.style.top = '0px';
  ghost.style.width = br.width + 'px';
  ghost.style.margin = '0';
  ghost.setAttribute('aria-hidden', 'true');
  order.forEach(i => {
    const el = items[i], d = document.createElement('div');
    const cs = getComputedStyle(el);
    d.style.gridColumn = el.style.gridColumn || cs.gridColumnStart + ' / ' + cs.gridColumnEnd;
    d.style.gridRow = el.style.gridRow || 'auto';
    d.style.height = rects[i].height + 'px';
    d.style.minWidth = '0';
    if (cs.display === 'none') d.style.display = 'none';
    ghost.appendChild(d);
  });
  box.parentElement.appendChild(ghost);
  const gr = ghost.getBoundingClientRect();
  const pos = [];
  [...ghost.children].forEach((d, k) => { const r = d.getBoundingClientRect(); pos[order[k]] = { x: r.left - gr.left, y: r.top - gr.top }; });
  ghost.remove();
  return pos;
}
// cross (1.5.0): строку можно бросить в другую группу — cross([id группы, место]) вместо onDrop.
// Группа-приёмник помечена data-drop; своя группа — та, где строка лежит.
export function dragStart(e, onDrop, grid = false, cross = null) {
  if (e.button > 0) return;
  const handle = e.currentTarget;
  const item = handle.closest('[data-dg]');
  if (!item) return;
  const box = item.parentElement;
  const items = [...box.children].filter(x => x.hasAttribute('data-dg'));
  const from = items.indexOf(item);
  if (from < 0) return;
  e.preventDefault();
  e.stopPropagation();
  try { handle.setPointerCapture(e.pointerId); } catch (x) { /* ничего */ }
  const sc = scrollParent(box);
  const getScroll = () => (sc ? sc.scrollTop : window.scrollY);
  const rects = items.map(el => el.getBoundingClientRect());
  const box0 = box.getBoundingClientRect();
  const home = rects.map(r => ({ x: r.left - box0.left, y: r.top - box0.top }));   // места в сетке до перетаскивания
  const gap = items.length > 1 && !grid ? Math.max(0, rects[1].top - rects[0].bottom) : 0;
  const s0 = getScroll();
  const x0 = e.clientX, y0 = e.clientY;
  let lx = x0, ly = y0, to = from, shown = from, raf = 0, live = true, slots = home;
  const own = cross ? item.closest('[data-drop]') : null;
  let into = null;   // чужая группа под пальцем
  const dropAt = () => {
    if (!cross) return null;
    for (const el of document.elementsFromPoint(lx, ly)) {
      if (item.contains(el)) continue;
      const d = el.closest('[data-drop]');
      return d && d !== own ? d : null;
    }
    return null;
  };
  item.classList.add('dragging');
  box.classList.add('drag-on');
  buzz(12);

  const update = () => {
    const ds = getScroll() - s0;
    const dy = ly - y0 + ds, dx = lx - x0;
    const r = rects[from];
    if (cross) {
      const d = dropAt();
      if (d !== into) { if (into) into.classList.remove('drop-into'); into = d; if (into) { into.classList.add('drop-into'); buzz(4); } }
      if (into) {
        item.style.transform = `translate(${dx}px,${dy}px) scale(1.02)`;
        to = from;
        items.forEach((el, i) => { if (i !== from) el.style.transform = ''; });
        return;
      }
    }
    if (!grid) {
      item.style.transform = `translateY(${dy}px) scale(1.02)`;
      const c = r.top + r.height / 2 + dy;
      to = from;
      for (let i = from + 1; i < rects.length; i++) if (c > rects[i].top + rects[i].height / 2) to = i;
      for (let i = from - 1; i >= 0; i--) if (c < rects[i].top + rects[i].height / 2) to = i;
      const h = r.height + gap;
      items.forEach((el, i) => {
        if (i === from) return;
        let s = 0;
        if (from < to && i > from && i <= to) s = -h;
        if (from > to && i < from && i >= to) s = h;
        el.style.transform = s ? `translateY(${s}px)` : '';
      });
      return;
    }
    // куда встанет: место (в исходной сетке), чей центр ближе к центру тащимого
    const cx = r.left + r.width / 2 + dx, cy = r.top + r.height / 2 + dy;
    let best = from, bd = Infinity;
    rects.forEach((q, i) => {
      if (!q.width) return;
      const d = (q.left + q.width / 2 - cx) ** 2 + (q.top + q.height / 2 - cy) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    to = best;
    if (to !== shown) {
      shown = to;
      const order = items.map((_, i) => i);
      order.splice(from, 1);
      order.splice(to, 0, from);
      slots = to === from ? home : gridLayout(box, items, rects, order);
      items.forEach((el, i) => {
        if (i === from) return;
        const mx = slots[i].x - home[i].x, my = slots[i].y - home[i].y;
        el.style.transform = mx || my ? `translate(${mx}px,${my}px)` : '';
      });
      buzz(4);
    }
    item.style.transform = `translate(${dx}px,${dy}px) scale(1.04)`;
  };
  const loop = () => {
    if (!live) return;
    const top = sc ? sc.getBoundingClientRect().top : 0;
    const bottom = sc ? sc.getBoundingClientRect().bottom : window.innerHeight;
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
    const moved = to !== from && ev.type !== 'pointercancel';
    const target = into && ev.type !== 'pointercancel' ? into : null;
    if (into) into.classList.remove('drop-into');
    if (target) {
      // место в чужой группе: перед первой строкой, чей центр ниже пальца
      const rows = [...target.querySelectorAll('.list-card > [data-dg]')];
      let at = rows.length;
      for (let i = 0; i < rows.length; i++) { const q = rows[i].getBoundingClientRect(); if (ly < q.top + q.height / 2) { at = i; break; } }
      box.classList.remove('drag-on');
      items.forEach(el => { el.style.transform = ''; });
      item.classList.remove('dragging');
      buzz(10);
      cross([target.getAttribute('data-drop'), at]);
      return;
    }
    // где тащимое сейчас — чтобы мягко довести его до места (соседи уже стоят где надо)
    const was = item.getBoundingClientRect();
    box.classList.remove('drag-on');
    items.forEach(el => { el.style.transform = ''; el.classList.remove('drop-target'); });
    item.classList.remove('dragging');
    if (moved) { buzz(10); onDrop(from, to); }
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
export function moveIn(list, from, to) {
  const [x] = list.splice(from, 1);
  list.splice(to, 0, x);
}
export const Grip = ({ onDrop, grid = false, label = 'Перетащить', cross = null }) => html`
  <button class="grip" aria-label=${label} onPointerDown=${e => dragStart(e, onDrop, grid, cross)}
    onClick=${e => e.stopPropagation()} onContextMenu=${e => e.preventDefault()}><${Icon} n="grip-vertical" /></button>`;
