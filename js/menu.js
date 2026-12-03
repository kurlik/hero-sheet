// Меню ☰: герои, файлы, вид, настройки игры, установка и сведения о данных.
import { html, useState, useRef } from './vendor/preact-htm.js';
import {
  S, hero, settings, setSetting, setFree, openSheet, pushPage, closeSheet, backPage, createHero, switchHero, duplicateHero, deleteHero, dropHero, whenClosed,
  moveHero, heroFileText, fileName, parseHeroFile, importHeroes, markBackup, toast, buzz, change, undo, redo, undoInfo,
} from './store.js';
import { openGlance, newFromTemplate } from './extras.js';
import { Icon, Frame, Segmented, Toggle, Grip, registerSheet, primeKeyboard } from './ui.js';
import { Portrait, subtitle } from './hero.js';
import { fmtDate } from './lists.js';
import { plural } from './model.js';
import { APP_VERSION } from './version.js';

// ---------- файлы ----------
export function downloadHeroes(list) {
  const blob = new Blob([heroFileText(list)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName(list);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  markBackup();
  toast(list.length === 1 ? 'Файл героя сохранён в загрузки' : 'Файл со всеми героями сохранён');
}
function canShareFiles() {
  try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] })); }
  catch (e) { return false; }
}
async function shareHeroes(list) {
  const file = new File([heroFileText(list)], fileName(list), { type: 'application/json' });
  try {
    await navigator.share({ files: [file], title: list.length === 1 ? (list[0].name || 'Герой') : 'Герои' });
    markBackup();
  } catch (e) {
    if (e && e.name !== 'AbortError') downloadHeroes(list);
  }
}
export function pickHeroFile() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json,text/plain';
  inp.className = 'hidden-file';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    inp.remove();
    if (!f) return;
    try {
      const list = parseHeroFile(await f.text());
      const n = importHeroes(list);
      closeSheet();
      S.ui.tab = 'hero';
      toast(n === 1 ? `Загружен герой «${list[0].name || 'Без имени'}»` : `Загружено ${n} ${plural(n, 'герой', 'героя', 'героев')}`);
    } catch (e) {
      toast(e.message || 'Не получилось прочитать файл');
    }
  };
  document.body.appendChild(inp);
  inp.click();
}

export function newHeroFlow() {
  const prev = S.index.active;
  const h = createHero('');
  const fresh = JSON.stringify({ ...h, updated: 0 });
  S.ui.tab = 'hero';
  S.ui.edit = false;
  primeKeyboard();
  openSheet('profile');
  // М4 (1.7.0): передумал и закрыл, ничего не вписав, — героя не остаётся, открыт прежний
  if (prev && S.heroes[prev]) whenClosed(() => {
    const now = S.heroes[h.id];
    if (!now || JSON.stringify({ ...now, updated: 0 }) !== fresh) return;
    dropHero(h.id, prev);
  });
}

// ---------- меню ----------
const Row = ({ icon, label, hint, onClick, danger, go }) => html`
  <button class=${'menu-row' + (danger ? ' danger' : '')} onClick=${onClick}>
    <span class="menu-ic"><${Icon} n=${icon} /></span>
    <span class="menu-tx"><span class="menu-l">${label}</span>${hint ? html`<span class="menu-h">${hint}</span>` : null}</span>
    ${go ? html`<${Icon} n="chevron-right" cls="menu-go" />` : null}
  </button>`;

function backupHint(short) {
  const t = S.index.backup;
  if (!t) return 'Копии ещё не было';
  if (Date.now() - t > 14 * 864e5) return 'Давно не было копии: ' + fmtDate(t);
  return (short ? 'Копия: ' : 'Последняя копия: ') + fmtDate(t);
}

// 1.6.0 (аудит М1): меню в один экран — отмена, герой, герои и строка «Настройки»; все переключатели — на странице «Настройки»
function MenuSheet({ depth }) {
  const h = hero();
  const ui = undoInfo();
  const n = S.index.order.length;
  const share = canShareFiles();
  return html`
    <${Frame} title="Меню" depth=${depth} cls="menu-main">
      ${h && (ui.undo || ui.redo) ? html`
        <div class="menu-sec undo-sec">
          <button class="menu-row" disabled=${!ui.undo} onClick=${() => { closeSheet(); setTimeout(undo, 60); }}>
            <span class="menu-ic"><${Icon} n="undo-2" /></span>
            <span class="menu-tx"><span class="menu-l">Отменить</span><span class="menu-h">${ui.undo || 'Нечего отменять'}</span></span>
          </button>
          <button class="menu-row" disabled=${!ui.redo} onClick=${() => { closeSheet(); setTimeout(redo, 60); }}>
            <span class="menu-ic"><${Icon} n="redo-2" /></span>
            <span class="menu-tx"><span class="menu-l">Вернуть</span><span class="menu-h">${ui.redo || 'Нечего возвращать'}</span></span>
          </button>
        </div>` : null}
      ${h ? html`
        <div class="menu-sec">
          <div class="menu-cap">Герой «${h.name || 'Без имени'}»</div>
          <${Row} icon="user-round" label="Профиль героя" hint="Имя, портрет, раса, цвет героя" go onClick=${() => pushPage('profile')} />
          <${Row} icon="scan-eye" label="За столом" hint="Шкалы, состояния и числа крупно" onClick=${() => { closeSheet(); setTimeout(openGlance, 240); }} />
          <div class="menu-split">
            <${Row} icon="download" label="Сохранить в файл" hint=${backupHint(true)} onClick=${() => downloadHeroes([h])} />
            ${share ? html`<button class="icon-btn menu-share" aria-label="Отправить файлом" title="Отправить файлом" onClick=${() => shareHeroes([h])}><${Icon} n="share-2" /></button>` : null}
          </div>
          <${Row} icon="clipboard-copy" label="Лист текстом" hint="Для чата или мастера" go onClick=${() => pushPage('as-text')} />
          <${Row} icon="clipboard-paste" label="Вставить списком" hint="Много строк разом: навыки, вещи" go onClick=${() => { primeKeyboard(); pushPage('paste'); }} />
        </div>` : null}
      <div class="menu-sec">
        <div class="menu-cap">Герои</div>
        <${Row} icon="users" label="Мои герои" hint=${n + ' ' + plural(n, 'герой', 'героя', 'героев')} go onClick=${() => pushPage('heroes')} />
        <${Row} icon="user-plus" label="Новый герой" hint="Чистый лист" onClick=${() => { closeSheet(); setTimeout(newHeroFlow, 240); }} />
        <${Row} icon="upload" label="Открыть файл героя" hint="С другого телефона или из копии" onClick=${pickHeroFile} />
      </div>
      <div class="menu-sec">
        <${Row} icon="settings" label="Настройки" hint="Тема, экран, раскладка, журнал" go onClick=${() => pushPage('settings')} />
      </div>
    <//>`;
}
registerSheet('menu', MenuSheet);

// ---------- настройки (1.6.0): всё, что раньше лежало в меню ниже края, одной страницей ----------
function SettingsSheet({ depth }) {
  const h = hero();
  const st = settings();
  return html`
    <${Frame} title="Настройки" depth=${depth}>
      <div class="menu-sec">
        <div class="menu-cap">Вид</div>
        <div class="menu-field"><span>Тема</span>
          <${Segmented} value=${st.theme} options=${[['dark', 'Тёмная'], ['light', 'Светлая'], ['auto', 'Как в системе']]} onChange=${v => setSetting('theme', v)} />
        </div>
        <div class="menu-field"><span>Размер текста</span>
          <${Segmented} value=${st.scale} options=${[[1, 'Обычный'], [1.125, 'Крупнее'], [1.25, 'Крупный']]} onChange=${v => setSetting('scale', v)} />
        </div>
      </div>
      <div class="menu-sec">
        <div class="menu-cap">Во время игры</div>
        <${Toggle} on=${st.wake} label="Не гасить экран" hint=${'wakeLock' in navigator ? 'Пока приложение открыто' : 'Этот браузер не умеет держать экран'} onChange=${v => setSetting('wake', v)} />
        <${Toggle} on=${st.vib} label="Вибрация" hint="Лёгкий отклик на касания (Android)" onChange=${v => setSetting('vib', v)} />
        <${Toggle} on=${st.kpPlus} label="«+» на цифровой панели" hint="Сложить несколько чисел: 7 + 5 урона" onChange=${v => setSetting('kpPlus', v)} />
      </div>
      <div class="menu-sec">
        <div class="menu-cap">Лист</div>
        ${h ? html`<${Row} icon="list" label="Вкладки" hint="Порядок, названия, свои списки" go onClick=${() => pushPage('tabs')} />` : null}
        <${Toggle} on=${st.undoBar} label="Кнопки отмены ↶ ↷" hint="В шапке рядом с ✎ ☰ и в строке, когда она выезжает" onChange=${v => setSetting('undoBar', v)} />
        <${Toggle} on=${!!st.free} label="Свободная расстановка" hint="Блок стоит, где поставишь в правке ✎: с пустым местом вокруг, хоть посередине экрана" onChange=${v => setFree(v)} />
        ${st.free ? null : html`<${Toggle} on=${st.dense} label="Плотная укладка блоков" hint="Узкие блоки заполняют пустоты, порядок может сдвинуться" onChange=${v => setSetting('dense', v)} />`}
        <${Toggle} on=${st.compact} label="Компактно" hint="Меньше отступов, больше влезает на экран" onChange=${v => setSetting('compact', v)} />
        <${Toggle} on=${!!st.editOne} label="Правка по одному блоку" hint="В правке ✎ ручки и крестики только у блока, которого коснулся; удалить блок — с вопросом" onChange=${v => setSetting('editOne', v)} />
        <${Toggle} on=${!!st.fullLabels} label="Подписи целиком" hint="Названия плиток и шкал обычными буквами, переносом, без «…»" onChange=${v => setSetting('fullLabels', v)} />
      </div>
      <div class="menu-sec">
        <div class="menu-cap">Приложение</div>
        ${!S.ui.standalone ? html`<${Row} icon="smartphone" label="Установить на телефон" hint="Значок на главном экране, работа без интернета" go onClick=${() => pushPage('install')} />` : null}
        <${Row} icon="info" label="Где хранятся данные" hint=${S.index.persist ? 'На этом устройстве, хранилище надёжное' : 'Только на этом устройстве'} go onClick=${() => pushPage('about')} />
        ${h ? html`<${Row} icon="clock" label="Журнал изменений" hint="Что и когда менялось у героя" go onClick=${() => pushPage('journal')} />` : null}
      </div>
    <//>`;
}
registerSheet('settings', SettingsSheet);

// ---------- журнал: в «Настройках», чтобы не мешал за столом ----------
const hm = t => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
function dayLabel(t) {
  const d = new Date(t), now = new Date(), y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Сегодня';
  if (d.toDateString() === y.toDateString()) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
function JournalSheet({ depth }) {
  const h = hero();
  const log = (h && h.log) || [];
  const days = [];
  [...log].reverse().forEach(e => {
    const d = dayLabel(e.t);
    if (!days.length || days[days.length - 1][0] !== d) days.push([d, []]);
    days[days.length - 1][1].push(e);
  });
  return html`
    <${Frame} title="Журнал изменений" sub=${h ? h.name || 'Без имени' : ''} depth=${depth}
      foot=${html`${log.length ? html`<button class="btn ghost danger" onClick=${() => change(hh => { hh.log = []; }, 'Журнал очищен')}><${Icon} n="trash-2" /> Очистить</button>` : null}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      ${!days.length ? html`<p class="hint">Пока пусто. Сюда попадают изменения шкал, чисел на плитках, денег, количества вещей и состояний.</p>` : days.map(([d, list]) => html`
        <div class="jr-day" key=${d}>${d}</div>
        <div class="list-card jr">
          ${list.map((e, i) => html`
            <div class="jr-row" key=${e.t + ':' + i}>
              <span class="jr-t">${hm(e.t)}</span>
              <span class="jr-x">${e.x}${e.a || e.b ? html`<span class="jr-v"> ${e.a} → <b>${e.b}</b></span>` : null}</span>
            </div>`)}
        </div>`)}
    <//>`;
}
registerSheet('journal', JournalSheet);

// ---------- герои ----------
function HeroesSheet({ depth }) {
  const ids = S.index.order;
  const onDrop = (from, to) => moveHero(from, to);
  return html`
    <${Frame} title="Мои герои" depth=${depth}
      foot=${html`<button class="btn" onClick=${pickHeroFile}><${Icon} n="upload" /> Из файла</button><button class="btn primary grow" onClick=${() => { closeSheet(); setTimeout(newHeroFlow, 240); }}><${Icon} n="user-plus" /> Новый герой</button>`}>
      <div class="heroes">
        ${ids.map(id => {
          const h = S.heroes[id];
          const on = id === S.index.active;
          return html`
            <div class=${'hero-row' + (on ? ' on' : '')} data-dg key=${id}>
              ${ids.length > 1 ? html`<${Grip} onDrop=${onDrop} label="Перетащить героя" />` : null}
              <button class="hero-pick" onClick=${() => { buzz(); switchHero(id); closeSheet(); }}>
                <${Portrait} h=${h} size="m" />
                <span class="hero-row-tx"><span class="hero-row-n">${h.name || 'Безымянный герой'}</span>
                  <span class="hero-row-s">${subtitle(h) || 'Изменён ' + fmtDate(h.updated)}</span></span>
                ${on ? html`<span class="badge on">Открыт</span>` : null}
              </button>
              <button class="icon-btn" aria-label=${'Действия: ' + (h.name || 'герой')} onClick=${() => pushPage('hero-actions', { id })}><${Icon} n="ellipsis-vertical" /></button>
            </div>`;
        })}
      </div>
      ${ids.length > 1 ? html`<div class="menu-sec heroes-all"><${Row} icon="hard-drive" label="Сохранить всех в один файл" hint=${ids.length + ' ' + plural(ids.length, 'герой', 'героя', 'героев')} onClick=${() => downloadHeroes(ids.map(id => S.heroes[id]))} /></div>` : null}
    <//>`;
}
registerSheet('heroes', HeroesSheet);

function HeroActions({ id, depth }) {
  const h = S.heroes[id];
  const [sure, setSure] = useState(false);
  if (!h) return html`<${Frame} title="Герой" depth=${depth}><div class="hint-note">Герой удалён.</div><//>`;
  return html`
    <${Frame} title=${h.name || 'Безымянный герой'} sub=${subtitle(h)} depth=${depth}>
      <div class="menu-sec">
        ${id !== S.index.active ? html`<${Row} icon="user-round" label="Открыть" onClick=${() => { switchHero(id); closeSheet(); }} />` : null}
        <${Row} icon="copy" label="Сделать копию" hint="Например, перед повышением уровня" onClick=${() => { duplicateHero(id); toast('Копия создана'); backPage(); }} />
        <${Row} icon="layers" label="Новый герой по образцу" hint="Та же раскладка и названия, значения пустые" onClick=${() => newFromTemplate(id)} />
        <${Row} icon="download" label="Сохранить в файл" onClick=${() => downloadHeroes([h])} />
        ${canShareFiles() ? html`<${Row} icon="share-2" label="Отправить файлом" onClick=${() => shareHeroes([h])} />` : null}
        ${sure ? html`
          <div class="confirm">
            <div>Удалить «${h.name || 'Безымянный герой'}» со всеми навыками, вещами и записями?</div>
            <div class="confirm-b">
              <button class="btn" onClick=${() => setSure(false)}>Оставить</button>
              <button class="btn danger-fill" onClick=${() => { deleteHero(id); backPage(); }}><${Icon} n="trash-2" /> Удалить</button>
            </div>
          </div>` : html`<${Row} icon="trash-2" label="Удалить героя" danger onClick=${() => setSure(true)} />`}
      </div>
    <//>`;
}
registerSheet('hero-actions', HeroActions);

// ---------- установка ----------
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function InstallSheet({ depth }) {
  const evt = S.ui.installEvt;
  const ios = isIOS();
  return html`
    <${Frame} title="Установить на телефон" depth=${depth}>
      <p class="lead">Значок появится на главном экране, лист будет открываться без адресной строки и работать без интернета. На iPhone это ещё и защищает данные: Safari чистит сайты, которые не открывали неделю, а установленные приложения не трогает.</p>
      ${evt ? html`<button class="btn primary grow" onClick=${async () => { evt.prompt(); try { await evt.userChoice; } catch (e) { /* ничего */ } S.ui.installEvt = null; closeSheet(); }}><${Icon} n="smartphone" /> Установить</button>` : ios ? html`
        <ol class="steps">
          <li>Открой эту страницу в <b>Safari</b>.</li>
          <li>Нажми <b>«Поделиться»</b> <span class="kbd"><${Icon} n="share-2" /></span> внизу экрана.</li>
          <li>Выбери <b>«На экран „Домой“»</b> и нажми «Добавить».</li>
        </ol>` : html`
        <ol class="steps">
          <li>Открой меню браузера <span class="kbd"><${Icon} n="ellipsis-vertical" /></span>.</li>
          <li>Выбери <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b>.</li>
        </ol>`}
    <//>`;
}
registerSheet('install', InstallSheet);

function AboutSheet({ depth }) {
  const n = S.index.order.length;
  return html`
    <${Frame} title="Где хранятся данные" depth=${depth}>
      <p class="lead">Лист живёт только на этом устройстве: без входа, без сервера, без интернета. Никто, кроме тебя, его не видит.</p>
      <ul class="facts">
        <li><${Icon} n="hard-drive" /><span>${S.index.persist ? 'Браузер обещал не стирать данные сам.' : 'Браузер может стереть данные, если на телефоне кончится место или сайт долго не открывали.'}</span></li>
        <li><${Icon} n="download" /><span>Сохраняй героя в файл (☰ → «Сохранить в файл»): это и копия на всякий случай, и способ перенести героя на другой телефон.</span></li>
        <li><${Icon} n="clock" /><span>${backupHint()}.</span></li>
      </ul>
      ${n ? html`<button class="btn grow" onClick=${() => downloadHeroes(S.index.order.map(id => S.heroes[id]))}><${Icon} n="download" /> Сохранить ${n > 1 ? 'всех героев' : 'героя'} в файл</button>` : null}
      <p class="ver">Лист героя ${APP_VERSION}</p>
    <//>`;
}
registerSheet('about', AboutSheet);
