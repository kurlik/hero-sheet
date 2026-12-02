// Оболочка: верхняя строка, вкладки, раскладка телефона и планшета, первый запуск.
import { html, useEffect, useLayoutEffect, useRef } from './vendor/preact-htm.js';
import { S, hero, useStore, openSheet, setTab, emit, buzz, settings } from './store.js';
import { Icon, SheetHost, ToastHost } from './ui.js';
import { HeroPane, Portrait, firstHealth } from './hero.js';
import { SkillsPane, BagPane, NotesPane } from './lists.js';
import { newHeroFlow, pickHeroFile } from './menu.js';

const TABS = [
  ['hero', 'Герой', 'user-round'],
  ['skills', 'Навыки', 'sparkles'],
  ['bag', 'Сумка', 'backpack'],
  ['notes', 'Записи', 'notebook-pen'],
];
const PANES = { hero: HeroPane, skills: SkillsPane, bag: BagPane, notes: NotesPane };

// Виден ли блок здоровья (иначе показываем его числа в верхней строке)
let hpVisible = true, io = null, watched = null;
function watchHealth() {
  const el = document.querySelector('.trk-health');
  if (el === watched) return;
  if (io) io.disconnect();
  watched = el;
  if (!el || !window.IntersectionObserver) { if (!hpVisible) { hpVisible = true; emit(); } return; }
  io = new IntersectionObserver(es => {
    const v = es[es.length - 1].isIntersecting;
    if (v !== hpVisible) { hpVisible = v; emit(); }
  }, { rootMargin: '-56px 0px 0px 0px' });
  io.observe(el);
}

function toggleEdit() {
  buzz();
  if (!S.ui.edit) {
    S.ui.edit = true;
    try { history.pushState({ lhEdit: 1 }, ''); } catch (e) { /* ничего */ }
    emit();
  } else {
    try { history.back(); } catch (e) { S.ui.edit = false; emit(); }
  }
}

function TopBar() {
  const h = hero();
  const fh = firstHealth(h);
  const heroTabVisible = S.ui.wide || S.ui.tab === 'hero';
  const showHp = fh && !(heroTabVisible && hpVisible) && !S.ui.edit;
  const t = fh && fh.t;
  return html`
    <header class=${'topbar' + (S.ui.edit ? ' editing' : '') + (showHp ? ' with-hp' : '')}>
      <button class="tb-hero" onClick=${() => openSheet('heroes')} aria-label="Герои">
        <${Portrait} h=${h} size="s" />
        <span class="tb-name">${S.ui.edit ? 'Правка листа' : (h.name || 'Безымянный герой')}</span>
        ${S.ui.edit ? null : html`<${Icon} n="chevron-down" cls="tb-chev" />`}
      </button>
      ${showHp ? html`
        <button class=${'tb-hp c-' + t.color + (t.max > 0 && t.cur / t.max <= 0.25 ? ' low' : '')} onClick=${() => openSheet('track', { bid: fh.b.id, tid: t.id, mode: 'dmg' })} aria-label=${'Здоровье ' + t.cur + ' из ' + t.max}>
          <${Icon} n="heart" /><b class="num">${t.cur}</b><span>/${t.max}</span>${t.temp ? html`<i class="num">+${t.temp}</i>` : null}
        </button>` : null}
      ${S.ui.edit ? html`
        <button class="btn primary sm" onClick=${toggleEdit}><${Icon} n="check" /> Готово</button>` : html`
        <button class="icon-btn" aria-label="Правка листа: порядок, названия, удаление" onClick=${toggleEdit}><${Icon} n="pencil" /></button>`}
      <button class=${'icon-btn' + (backupStale(h) ? ' has-dot' : '')} aria-label=${backupStale(h) ? 'Меню (пора сохранить копию героя)' : 'Меню'} onClick=${() => openSheet('menu')}><${Icon} n="menu" /></button>
    </header>`;
}

// Две недели без копии, а лист менялся — мягко напоминаем точкой на ☰
export function backupStale(h) {
  if (!h) return false;
  const t = S.index.backup || 0;
  return Date.now() - Math.max(t, h.created) > 14 * 864e5 && h.updated > t;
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

function TabBar() {
  return html`
    <nav class="tabbar" aria-label="Разделы">
      ${TABS.map(([k, l, ic]) => html`
        <button key=${k} class=${'tab' + (S.ui.tab === k ? ' on' : '')} aria-current=${S.ui.tab === k ? 'page' : null} onClick=${() => goTab(k)}>
          <${Icon} n=${ic} /><span>${l}</span>
        </button>`)}
    </nav>`;
}

function SideTabs({ tabs }) {
  return html`
    <div class="side-tabs" role="tablist">
      ${tabs.map(([k, l, ic]) => html`
        <button key=${k} role="tab" aria-selected=${S.ui.tab === k ? 'true' : 'false'} class=${S.ui.tab === k ? 'on' : ''} onClick=${() => { buzz(6); setTab(k); }}>
          <${Icon} n=${ic} />${l}</button>`)}
    </div>`;
}

function Panes() {
  const tab = S.ui.tab;
  if (S.ui.xwide) {
    const side = tab === 'notes' ? 'notes' : 'bag';
    const Side = PANES[side];
    return html`
      <main class="panes three">
        <section class="pane pane-hero" key="h"><${HeroPane} /></section>
        <section class="pane" key="s"><div class="pane-cap"><${Icon} n="sparkles" />Навыки</div><${SkillsPane} /></section>
        <section class="pane" key="b"><${SideTabs} tabs=${TABS.slice(2)} /><${Side} /></section>
      </main>`;
  }
  if (S.ui.wide) {
    const side = tab === 'hero' ? 'skills' : tab;
    const Side = PANES[side];
    return html`
      <main class="panes two">
        <section class="pane pane-hero" key="h"><${HeroPane} /></section>
        <section class="pane" key="s"><${SideTabs} tabs=${TABS.slice(1)} /><${Side} key=${side} /></section>
      </main>`;
  }
  const P = PANES[tab] || HeroPane;
  return html`<main class="panes one"><section class="pane" key=${tab}><${P} /></section></main>`;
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
        <p class="welcome-note">Данные хранятся только на этом устройстве.${S.ui.standalone ? '' : ' Чтобы браузер их не стёр, установи лист на главный экран: ☰ → «Установить на телефон».'}</p>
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

  useEffect(() => { watchHealth(); });
  useLayoutEffect(() => {
    if (!S.ui.wide && !S.ui.xwide) window.scrollTo(0, scrollMemo[tab] || 0);
  }, [tab, h && h.id]);
  useEffect(() => {
    document.documentElement.classList.toggle('editing', !!S.ui.edit);
  }, [S.ui.edit]);
  useEffect(() => { applyLook(st); }, [st.theme, st.scale]);

  return html`
    <div class=${'app' + (h ? '' : ' no-hero')}>
      ${h ? html`
        <${TopBar} />
        <${Panes} />
        ${!S.ui.wide ? html`<${TabBar} />` : null}` : html`<${Welcome} />`}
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
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f3ede1' : '#0b0f17');
}
darkMQ.addEventListener && darkMQ.addEventListener('change', () => applyLook(settings()));
