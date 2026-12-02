// Общие детали интерфейса: значки, шторка, всплывашка, поля, степпер, цифровая панель, перетаскивание.
import { html, useState, useEffect, useRef, useLayoutEffect } from './vendor/preact-htm.js';
import { S, closeSheet, backPage, sheetTop, hideToast, buzz } from './store.js';
import { pretty } from './model.js';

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

// Выбор из нескольких
export function Segmented({ value, options, onChange, cls = '' }) {
  return html`
    <div class=${'seg ' + cls} role="radiogroup">
      ${options.map(([v, l]) => html`
        <button key=${v} role="radio" aria-checked=${v === value ? 'true' : 'false'} class=${v === value ? 'on' : ''}
          onClick=${() => { buzz(); onChange(v); }}>${l}</button>`)}
    </div>`;
}

// Степпер: − значение +. Держишь кнопку — значение бежит.
export function Stepper({ value, onStep, big = false, label, children }) {
  const hold = useRef(null);
  const start = (d, e) => {
    e.preventDefault();
    onStep(d); buzz();
    let n = 0;
    const tick = () => { n++; onStep(d); hold.current = setTimeout(tick, n > 8 ? 60 : 110); };
    hold.current = setTimeout(tick, 420);
  };
  const stop = () => { clearTimeout(hold.current); hold.current = null; };
  useEffect(() => stop, []);
  const btn = (d, n, lbl) => html`<button class="step-b" aria-label=${lbl}
      onPointerDown=${e => start(d, e)} onPointerUp=${stop} onPointerLeave=${stop} onPointerCancel=${stop}
      onKeyDown=${e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStep(d); } }}
      onContextMenu=${e => e.preventDefault()}><${Icon} n=${n} /></button>`;
  return html`
    <div class=${'stepper' + (big ? ' big' : '')} aria-label=${label}>
      ${btn(-1, 'minus', 'Меньше')}
      <div class="step-v">${children || pretty(value)}</div>
      ${btn(1, 'plus', 'Больше')}
    </div>`;
}

// Цифровая панель (без системной клавиатуры)
export function Keypad({ value, onChange, onEnter }) {
  const press = k => {
    buzz(6);
    if (k === 'C') onChange('');
    else if (k === '<') onChange(value.slice(0, -1));
    else if (value.length < 5) onChange(value === '0' ? k : value + k);
  };
  useEffect(() => {
    const onKey = e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); press('<'); }
      else if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '<'];
  return html`
    <div class="keypad">
      ${keys.map(k => html`<button key=${k} class=${'kp' + (k === 'C' || k === '<' ? ' kp-fn' : '')}
        aria-label=${k === '<' ? 'Стереть' : k === 'C' ? 'Очистить' : k} onClick=${() => press(k)}>
        ${k === '<' ? html`<${Icon} n="chevron-left" />` : k}</button>`)}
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
function scrollParent(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const st = getComputedStyle(p);
    if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}
export function dragStart(e, onDrop, grid = false) {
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
  const gap = items.length > 1 && !grid ? Math.max(0, rects[1].top - rects[0].bottom) : 0;
  const s0 = getScroll();
  const x0 = e.clientX, y0 = e.clientY;
  let lx = x0, ly = y0, to = from, raf = 0, live = true;
  item.classList.add('dragging');
  box.classList.add('drag-on');
  buzz(12);

  const update = () => {
    const ds = getScroll() - s0;
    const dy = ly - y0 + ds, dx = lx - x0;
    const r = rects[from];
    item.style.transform = grid ? `translate(${dx}px,${dy}px) scale(1.04)` : `translateY(${dy}px) scale(1.02)`;
    if (!grid) {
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
    } else {
      const cx = r.left + r.width / 2 + dx, cy = r.top + r.height / 2 + dy;
      let best = from, bd = Infinity;
      rects.forEach((q, i) => {
        const d = (q.left + q.width / 2 - cx) ** 2 + (q.top + q.height / 2 - cy) ** 2;
        if (d < bd) { bd = d; best = i; }
      });
      to = best;
      items.forEach((el, i) => el.classList.toggle('drop-target', i === to && i !== from));
    }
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
    items.forEach(el => { el.style.transform = ''; el.classList.remove('drop-target'); });
    item.classList.remove('dragging');
    box.classList.remove('drag-on');
    if (to !== from) { buzz(10); onDrop(from, to); }
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
export function moveIn(list, from, to) {
  const [x] = list.splice(from, 1);
  list.splice(to, 0, x);
}
export const Grip = ({ onDrop, grid = false, label = 'Перетащить' }) => html`
  <button class="grip" aria-label=${label} onPointerDown=${e => dragStart(e, onDrop, grid)}
    onClick=${e => e.stopPropagation()} onContextMenu=${e => e.preventDefault()}><${Icon} n="grip-vertical" /></button>`;
