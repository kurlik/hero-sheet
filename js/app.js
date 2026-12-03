// Оболочка: верхняя строка, вкладки, раскладка телефона и планшета, первый запуск.
import { html, useEffect, useLayoutEffect } from './vendor/preact-htm.js';
import { S, hero, useStore, openSheet, setTab, emit, buzz, settings, undoInfo } from './store.js';
import { Icon, SheetHost, ToastHost } from './ui.js';
import { HeroPane, Portrait, topTracks, BarBtns, UndoBtns, condLabel } from './hero.js';
import { SkillsPane, BagPane, NotesPane, ListPane } from './lists.js';
import { newHeroFlow, pickHeroFile } from './menu.js';
import { Glance } from './extras.js';
import { heroTabs, headBlock, headInner, tn } from './model.js';

const PANES = { hero: HeroPane, skills: SkillsPane, bag: BagPane, notes: NotesPane };
// Содержимое вкладки (свой список — один компонент с kind, чтобы поле поиска не пересоздавалось)
const paneEl = k => (PANES[k] ? html`<${PANES[k]} key=${k} />` : html`<${ListPane} kind=${k} key=${k} />`);

// Видна ли шкала на экране (иначе показываем её числа в верхней строке)
const seen = new Map();   // id шкалы → видна ли
let io = null, watchedKey = '';
const barH = () => { const el = document.querySelector('.topbar'); return el ? el.offsetHeight : 48; };
function watchTracks(ids) {
  const els = ids.map(id => document.querySelector(`[data-tid="${id}"]`));
  const key = ids.join(',') + '|' + els.map(e => (e ? 1 : 0)).join('');
  if (key === watchedKey && els.every(e => !e || e.isConnected)) return;
  watchedKey = key;
  if (io) io.disconnect();
  seen.clear();
  if (!window.IntersectionObserver) return;
  io = new IntersectionObserver(es => {
    let ch = false;
    es.forEach(e => { const id = e.target.getAttribute('data-tid'); if (seen.get(id) !== e.isIntersecting) { seen.set(id, e.isIntersecting); ch = true; } });
    if (ch) emit();
  }, { rootMargin: `-${barH()}px 0px 0px 0px` });
  els.forEach(el => { if (el) io.observe(el); });
}

// Видно ли имя в шапке (1.2.0). Пока видно — тонкая строка сверху спрятана, ✎ ☰ в самой шапке;
// имя ушло под край — строка выезжает. Первое значение считаем сразу, до отрисовки, чтобы строка не мигала.
let hio = null, hEl = null;
function watchHead() {
  const el = document.querySelector('.hero-head .hero-name');
  if (!el || (el === hEl && el.isConnected)) return;   // шапки нет (другая вкладка) — прежнее значение не трогаем
  hEl = el;
  if (hio) { hio.disconnect(); hio = null; }
  // край — низ статусной строки телефона, а не низ тонкой строки: у самого верха листа имя может стоять под ней,
  // и строка выезжала бы над нетронутой шапкой
  const top = Math.max(0, barH() - 48);
  const r = el.getBoundingClientRect();
  const now = r.bottom > top && r.top < window.innerHeight;
  if (S.ui.headSeen !== now) { S.ui.headSeen = now; emit(); }
  if (!window.IntersectionObserver) return;
  hio = new IntersectionObserver(es => {
    const v = es[es.length - 1].isIntersecting;
    if (S.ui.headSeen !== v) { S.ui.headSeen = v; emit(); }
  }, { rootMargin: `-${top}px 0px 0px 0px` });
  hio.observe(el);
}

// Режим тонкой строки: над шапкой её нет. Закреплена (видна всегда) на других вкладках и без шапки;
// иначе выезжает, только когда имя в шапке ушло за край. Кнопки ↶ ↷ её не закрепляют — они и в шапке (1.2.1).
export function barMode(h) {
  const heroHere = S.ui.wide || S.ui.tab === 'hero';
  const hasHead = !!headBlock(h);
  const pinned = !heroHere || !hasHead;
  return { heroHere, hasHead, pinned, show: pinned || !S.ui.headSeen };
}

function TopBar() {
  const h = hero();
  const m = barMode(h);
  const tops = S.ui.edit || !m.show ? [] : topTracks(h).filter(({ t }) => !(m.heroHere && seen.get(t.id) !== false && document.querySelector(`[data-tid="${t.id}"]`)));
  const st = settings();
  const ui = st.undoBar && !S.ui.edit ? undoInfo() : null;
  // состояния из шапки — числом, пока шапка за краем
  const inn = !S.ui.edit && m.show && m.heroHere && !S.ui.headSeen ? headInner(h) : null;
  const conds = inn && inn.items.length ? inn : null;
  const named = !m.heroHere || !m.hasHead || !S.ui.headSeen || S.ui.edit;   // имя видно в шапке — здесь не дублируем
  const n = tops.length + (conds ? 1 : 0);
  return html`
    <header class=${'topbar' + (m.pinned ? ' pinned' : ' auto') + (m.show ? ' show' : '') + (S.ui.edit ? ' editing' : '') + (n ? ' with-hp' : '') + (n > 1 ? ' two' : '') + (ui ? ' undo' : '')}
      inert=${!m.show} aria-hidden=${m.show ? null : 'true'}>
      <button class=${'tb-hero' + (named ? '' : ' quiet')} onClick=${() => openSheet('heroes')} aria-label="Герои" tabindex=${named ? null : '-1'}>
        <${Portrait} h=${h} size="s" />
        <span class="tb-name">${S.ui.edit ? 'Правка листа' : (h.name || 'Безымянный герой')}</span>
        ${S.ui.edit ? null : html`<${Icon} n="chevron-down" cls="tb-chev" />`}
      </button>
      ${tops.map(({ b, t }) => html`
        <button key=${t.id} class=${'tb-hp c-' + t.color + (t.kind === 'health' ? '' : ' other') + (t.max > 0 && t.kind !== 'counter' && t.cur / t.max <= 0.25 ? ' low' : '')}
          onClick=${() => openSheet('track', { bid: b.id, tid: t.id, mode: t.kind === 'health' ? 'dmg' : t.kind === 'counter' ? 'add' : 'sub' })}
          aria-label=${`${t.name || 'Шкала'} ${t.cur}${t.max > 0 && t.kind !== 'counter' ? ' из ' + t.max : ''}`}>
          ${t.kind === 'health' ? html`<${Icon} n="heart" />` : html`<i class="tb-dot"></i>`}<b class="num">${t.cur}</b>${t.max > 0 && t.kind !== 'counter' ? html`<span>/${t.max}</span>` : null}${t.temp ? html`<i class="num">+${t.temp}</i>` : null}
        </button>`)}
      ${conds ? html`
        <button class="tb-hp tb-cond" onClick=${() => openSheet('cond-add', { bid: conds.id, list: true })} aria-label=${'Состояния: ' + conds.items.map(condLabel).join(', ')}>
          <${Icon} n="tag" /><b class="num">${conds.items.length}</b>
        </button>` : null}
      ${ui ? html`<${UndoBtns} />` : null}
      <${BarBtns} />
    </header>`;
}

const scrollMemo = {};
function goTab(t) {
  if (t === S.ui.tab) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  scrollMemo[S.ui.tab] = window.scrollY;
  buzz(6);
  setTab(t);
}

// Свайп влево/вправо в любом месте экрана листает вкладки по кругу (только телефон)
const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
const SW = { on: false, sx: 0, sy: 0, dx: 0, t0: 0, axis: '', el: null };
let swipeIn = 0, swallowUntil = 0;
function swipeOk(tg) {
  if (S.ui.wide || S.ui.edit || S.ui.sheet || !hero()) return false;
  if (!tg || !tg.closest) return false;
  // пустое место под коротким списком — тоже экран (касание приходит в body)
  if (!tg.closest('.panes.one') && tg !== document.body && tg !== document.documentElement) return false;
  if (tg.closest('input, textarea, select, [contenteditable="true"], .no-swipe, .stepper, .grip, .blk-rs')) return false;
  if (window.getSelection && String(window.getSelection())) return false;
  for (let q = tg; q && !q.classList.contains('panes'); q = q.parentElement) {
    const o = getComputedStyle(q).overflowX;
    if ((o === 'auto' || o === 'scroll') && q.scrollWidth > q.clientWidth + 1) return false;
  }
  return true;
}
function swipePlace(dx, anim) {
  const el = SW.el; if (!el) return;
  if (reduceMQ.matches) dx = 0;
  el.style.transition = anim ? 'transform .18s ease-out, opacity .18s ease-out' : 'none';
  el.style.transform = dx ? `translateX(${dx}px)` : '';
  el.style.opacity = dx ? String(Math.max(.55, 1 - Math.abs(dx) / (innerWidth * 1.4))) : '';
}
function initSwipe() {
  document.addEventListener('touchstart', e => {
    if (SW.on && SW.axis === 'x') swipePlace(0, true);   // второй палец посреди свайпа — экран на место
    SW.on = false;
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (t.clientX < 20 || t.clientX > innerWidth - 20 || !swipeOk(e.target)) return;   // края — жест «Назад» системы
    Object.assign(SW, { on: true, sx: t.clientX, sy: t.clientY, dx: 0, t0: Date.now(), axis: '', el: document.querySelector('.panes.one > .pane') });
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!SW.on) return;
    if (e.touches.length > 1) { SW.on = false; swipePlace(0, true); return; }
    const t = e.touches[0], mx = t.clientX - SW.sx, my = t.clientY - SW.sy;
    if (!SW.axis) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      SW.axis = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y';
      if (SW.axis !== 'x') { SW.on = false; return; }
    }
    if (e.cancelable) e.preventDefault();
    SW.dx = mx; swipePlace(mx * .6, false);
  }, { passive: false });
  const end = () => {
    if (!SW.on) return; SW.on = false;
    if (SW.axis !== 'x') return;
    const dx = SW.dx, v = Math.abs(dx) / Math.max(1, Date.now() - SW.t0);
    swallowUntil = Date.now() + 400;
    if (!(Math.abs(dx) > 30 && (Math.abs(dx) > innerWidth * .22 || v > .5))) { swipePlace(0, true); return; }
    swipePlace(0, false);
    const keys = heroTabs(hero()).map(t => t[0]), i = Math.max(0, keys.indexOf(S.ui.tab)), dir = dx < 0 ? 1 : -1;
    swipeIn = dir;
    goTab(keys[(i + dir + keys.length) % keys.length]);
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
  // касание, ставшее свайпом, не нажимает кнопку под пальцем
  document.addEventListener('click', e => { if (Date.now() < swallowUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
}
initSwipe();

// цвет вкладки (1.3.0): ☰ → «Настройки» → «Вкладки» → касание значка
const tabTone = k => { const h = hero(); return tn(h && h.tabs.colors && h.tabs.colors[k]); };
function TabBar({ tabs }) {
  return html`
    <nav class=${'tabbar' + (tabs.length > 4 ? ' many' : '')} aria-label="Разделы">
      ${tabs.map(([k, l, ic]) => html`
        <button key=${k} class=${'tab' + (S.ui.tab === k ? ' on' : '') + tabTone(k)} aria-current=${S.ui.tab === k ? 'page' : null} onClick=${() => goTab(k)}>
          <${Icon} n=${ic} /><span>${l}</span>
        </button>`)}
    </nav>`;
}

function SideTabs({ tabs }) {
  return html`
    <div class="side-tabs" role="tablist">
      ${tabs.map(([k, l, ic]) => html`
        <button key=${k} role="tab" aria-selected=${S.ui.tab === k ? 'true' : 'false'} class=${(S.ui.tab === k ? 'on' : '') + tabTone(k)} onClick=${() => { buzz(6); setTab(k); }}>
          <${Icon} n=${ic} />${l}</button>`)}
    </div>`;
}

function Panes({ tabs }) {
  const tab = S.ui.tab;
  const rest = tabs.filter(t => t[0] !== 'hero');
  if (S.ui.xwide && rest.length > 1) {
    const mid = rest[0], others = rest.slice(1);
    const side = others.some(t => t[0] === tab) ? tab : others[0][0];
    return html`
      <main class="panes three">
        <div class="pane-wrap" key="h"><section class="pane pane-hero"><${HeroPane} /></section><${TopBar} /></div>
        <section class="pane" key="s"><div class="pane-cap"><${Icon} n=${mid[2]} />${mid[1]}</div>${paneEl(mid[0])}</section>
        <section class="pane" key="b">${others.length > 1 ? html`<${SideTabs} tabs=${others} />` : html`<div class="pane-cap"><${Icon} n=${others[0][2]} />${others[0][1]}</div>`}${paneEl(side)}</section>
      </main>`;
  }
  if ((S.ui.wide || S.ui.xwide) && rest.length) {
    const side = rest.some(t => t[0] === tab) ? tab : rest[0][0];
    return html`
      <main class="panes two">
        <div class="pane-wrap" key="h"><section class="pane pane-hero"><${HeroPane} /></section><${TopBar} /></div>
        <section class="pane" key="s"><${SideTabs} tabs=${rest} />${paneEl(side)}</section>
      </main>`;
  }
  const k = tabs.some(t => t[0] === tab) ? tab : 'hero';
  // строка сверху — после листа: кнопки шапки идут в порядке чтения первыми, а строка лежит поверх (fixed)
  return html`<main class="panes one"><section class="pane" key=${k}>${paneEl(k)}</section></main><${TopBar} />`;
}

function Welcome() {
  return html`
    <div class="welcome">
      <div class="welcome-in">
        <img class="emblem" src="icons/emblem.svg" alt="" width="112" height="112" />
        <h1>Лист героя</h1>
        <p>Твой персонаж в телефоне: характеристики, шкалы, навыки, сумка и записи. Заполняешь как хочешь, работает без интернета.</p>
        <div class="welcome-b">
          <button class="btn primary big" onClick=${newHeroFlow}><${Icon} n="user-plus" /> Создать героя</button>
          <button class="btn big" onClick=${pickHeroFile}><${Icon} n="upload" /> Открыть файл героя</button>
        </div>
        <p class="welcome-note">Данные хранятся только на этом устройстве.${S.ui.standalone ? '' : ' Чтобы браузер их не стёр, установи лист на главный экран: ☰ → «Настройки» → «Установить на телефон».'}</p>
      </div>
    </div>`;
}

function UpdateBar() {
  if (!S.ui.update) return null;
  return html`
    <button class="update-bar" onClick=${() => { const w = S.ui.update; S.ui.update = null; emit(); w.postMessage('skip'); }}>
      <${Icon} n="refresh-cw" /> Есть новая версия — <b>обновить</b>
    </button>`;
}

export function App() {
  useStore();
  const h = hero();
  const st = settings();
  const tab = S.ui.tab;

  useEffect(() => { if (h) watchTracks(topTracks(h).map(x => x.t.id)); });
  // свой цвет героя
  useEffect(() => { document.documentElement.dataset.accent = (h && h.accent) || ''; }, [h && h.accent]);
  useLayoutEffect(() => {
    if (!S.ui.wide && !S.ui.xwide) window.scrollTo(0, scrollMemo[tab] || 0);
    const el = swipeIn && document.querySelector('.panes.one > .pane');
    if (el) {   // новая вкладка въезжает с той стороны, откуда листали
      el.classList.add(swipeIn > 0 ? 'sw-r' : 'sw-l');
      setTimeout(() => {
        // снятие класса возвращало обычную анимацию появления, и она шла заново: страница моргала (1.2.0)
        const inn = el.querySelector('.pane-in');
        if (inn) inn.style.animation = 'none';
        el.classList.remove('sw-r', 'sw-l');
      }, 320);
    }
    swipeIn = 0;
  }, [tab, h && h.id]);
  useLayoutEffect(() => { if (h) watchHead(); });   // после прокрутки вкладки на её место
  useEffect(() => {
    document.documentElement.classList.toggle('editing', !!S.ui.edit);
  }, [S.ui.edit]);
  useEffect(() => { applyLook(st); }, [st.theme, st.scale, st.compact, st.editOne, st.fullLabels]);
  const tabs = heroTabs(h);

  return html`
    <div class=${'app' + (h ? (barMode(h).pinned ? ' tb-pinned' : ' tb-auto') : ' no-hero')}>
      ${h ? html`
        <${Panes} tabs=${tabs} />
        ${!S.ui.wide && tabs.length > 1 ? html`<${TabBar} tabs=${tabs} />` : null}` : html`<${Welcome} />`}
      ${h && S.ui.glance ? html`<${Glance} />` : null}
      <${UpdateBar} />
      ${S.ui.storageError ? html`<div class="storage-err" role="alert"><${Icon} n="hard-drive" /> Не получилось сохранить: на устройстве не хватает места. Сохрани героя в файл через ☰.</div>` : null}
      <${ToastHost} />
      <${SheetHost} />
    </div>`;
}

const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
export function applyLook(st) {
  const theme = st.theme === 'auto' ? (darkMQ.matches ? 'dark' : 'light') : st.theme;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.fontSize = (Number(st.scale) || 1) * 100 + '%';
  root.classList.toggle('compact', !!st.compact);
  root.classList.toggle('edit-one', !!st.editOne);
  root.classList.toggle('full-labels', !!st.fullLabels);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f3ede1' : '#0b0f17');
}
darkMQ.addEventListener && darkMQ.addEventListener('change', () => applyLook(settings()));
