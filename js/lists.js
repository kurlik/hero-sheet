// Экраны «Навыки», «Сумка», «Записи»: списки с группами, поиск, шторки правки.
import { html, useState, useRef, useEffect } from './vendor/preact-htm.js';
import { S, hero, change, openSheet, pushPage, closeSheet, buzz, toast, emit } from './store.js';
import { Icon, Frame, Field, AutoText, Segmented, Stepper, Keypad, Empty, Grip, ColorPick, moveIn, registerSheet, primeKeyboard, useAutoFocus } from './ui.js';
import { uid, newSkill, newItem, newGroup, newMoney, newNote, stepValue, hasPlus, nextPlus, pretty, plural, tn } from './model.js';

// Где лежат группы: навыки, сумка или свой список ('x:<id>' — своя вкладка, устроена как «Навыки»)
const listOf = (h, kind) => (kind && kind.startsWith('x:') ? (h.lists || []).find(l => 'x:' + l.id === kind) : null);
const groupsOf = (h, kind) => (kind === 'skills' ? h.skills : kind === 'bag' ? h.bag.groups : (listOf(h, kind) || { groups: [] }).groups);
const findG = (h, kind, gid) => groupsOf(h, kind).find(g => g.id === gid);
const findI = (h, kind, gid, iid) => { const g = findG(h, kind, gid); return g ? g.items.find(x => x.id === iid) : null; };
const TXT = {
  skills: { one: 'навык', few: 'навыка', many: 'навыков', add: 'Навык', newT: 'Новый навык', sheet: 'skill', groupPh: 'Например, Ловкость или Магия', find: 'Найти навык' },
  bag: { one: 'предмет', few: 'предмета', many: 'предметов', add: 'Предмет', newT: 'Новый предмет', sheet: 'item', groupPh: 'Например, Рюкзак или Зелья', find: 'Найти предмет' },
  list: { one: 'запись', few: 'записи', many: 'записей', add: 'Запись', newT: 'Новая запись', sheet: 'skill', groupPh: 'Например, Заговоры или Первый круг', find: 'Найти' },
};
const txt = kind => TXT[kind] || TXT.list;
const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е');

function addItemTo(kind, gid) {
  const h = hero();
  const it = kind === 'bag' ? newItem() : newSkill();
  let g = gid;
  change(hh => {
    const list = groupsOf(hh, kind);
    if (!g || !list.find(x => x.id === g)) {
      if (!list.length) list.push(newGroup(''));
      g = list[list.length - 1].id;
    }
    list.find(x => x.id === g).items.push(it);
    const gg = list.find(x => x.id === g); gg.open = true;
  });
  primeKeyboard();
  openSheet(txt(kind).sheet, { kind, gid: g, iid: it.id, isNew: true });
  return h;
}
function addGroup(kind) {
  const g = newGroup('');
  change(hh => groupsOf(hh, kind).push(g));
  primeKeyboard();
  openSheet('group', { kind, gid: g.id, isNew: true });
}

function matches(kind, it, q) {
  if (!q) return true;
  const hay = kind !== 'bag'
    ? [it.name, it.note, it.value]
    : [it.name, it.note, ...it.params.map(p => p.k + ' ' + p.v)];
  return hay.some(x => norm(x).includes(q));
}

function GroupedList({ kind, Row }) {
  const h = hero();
  const edit = S.ui.edit;
  const groups = groupsOf(h, kind);
  const qRaw = S.ui.search[kind] || '';
  const q = norm(qRaw.trim());
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const T = txt(kind);
  const onDropGroup = (from, to) => change(hh => moveIn(groupsOf(hh, kind), from, to));
  let found = 0;
  const shown = groups.map(g => {
    const items = q ? g.items.filter(it => matches(kind, it, q)) : g.items;
    found += items.length;
    return { g, items };
  });
  return html`
    ${total >= 6 || qRaw ? html`
      <div class="search">
        <${Icon} n="search" />
        <input class="inp" type="search" value=${qRaw} placeholder=${T.find} aria-label="Поиск"
          onInput=${e => { S.ui.search[kind] = e.currentTarget.value; emit(); }} />
        ${qRaw ? html`<button class="icon-btn sm" aria-label="Очистить поиск" onClick=${() => { S.ui.search[kind] = ''; emit(); }}><${Icon} n="x" /></button>` : null}
      </div>` : null}
    ${q && found === 0 ? html`<${Empty} icon="search" title="Ничего не нашлось" text=${`По запросу «${qRaw.trim()}» пусто.`} />` : null}
    <div class="groups">
      ${shown.map(({ g, items }) => {
        if (q && !items.length) return html`<div data-dg key=${g.id} class="blk-hidden"></div>`;
        const open = q ? true : g.open;
        const named = g.name.trim() !== '';
        const onDropItem = (from, to) => change(hh => moveIn(findG(hh, kind, g.id).items, from, to));
        const delG = () => change(hh => {
          const list = groupsOf(hh, kind);
          list.splice(list.findIndex(x => x.id === g.id), 1);
        }, `Группа «${g.name || 'без названия'}» удалена${g.items.length ? ` (${g.items.length} ${plural(g.items.length, T.one, T.few, T.many)})` : ''}`);
        return html`
          <section class=${'grp' + (open ? '' : ' closed') + tn(g.color)} data-dg key=${g.id}>
            ${edit ? html`
              <header class="grp-h edit">
                <${Grip} onDrop=${onDropGroup} label="Перетащить группу" />
                <input class="inp grp-in" value=${g.name} maxLength="60" placeholder="Группа без названия" aria-label="Название группы"
                  onInput=${e => change(hh => { findG(hh, kind, g.id).name = e.currentTarget.value; })} />
                <button class="icon-btn" aria-label="Настроить группу: цвет" onClick=${() => openSheet('group', { kind, gid: g.id })}><${Icon} n="settings" /></button>
                <button class="icon-btn danger" aria-label="Удалить группу" onClick=${delG}><${Icon} n="trash-2" /></button>
              </header>` : named ? html`
              <button class="grp-h" aria-expanded=${open ? 'true' : 'false'} onClick=${() => { if (!q) change(hh => { const x = findG(hh, kind, g.id); x.open = !x.open; }); }}>
                <span class="grp-t">${g.name}</span>
                <span class="grp-n">${g.items.length}</span>
                <span class="blk-line"></span>
                <${Icon} n="chevron-down" cls="grp-chev" />
              </button>` : null}
            ${open ? html`
              <div class="list-card">
                ${items.map(it => html`<${Row} key=${it.id} it=${it} g=${g} edit=${edit} onDrop=${onDropItem} kind=${kind} />`)}
                ${!q ? html`<button class="row add-row" onClick=${() => addItemTo(kind, g.id)}><${Icon} n="plus" /> ${T.add}</button>` : null}
              </div>` : null}
          </section>`;
      })}
    </div>
    ${!q && edit ? html`<button class="add-block" onClick=${() => addGroup(kind)}><${Icon} n="folder-plus" /> Группа</button>` : null}`;
}

function rowDel(kind, g, it, label) {
  return () => change(hh => { const gg = findG(hh, kind, g.id); gg.items = gg.items.filter(x => x.id !== it.id); }, `«${it.name || label}» удалён`);
}

// ---------- навыки ----------
export function SkillsPane() {
  const h = hero();
  if (!h.skills.length) {
    return html`<div class="pane-in"><${Empty} icon="sparkles" title="Навыков пока нет"
      text="Навыки, умения, заклинания — что угодно. Группы помогают держать порядок: «Ловкость», «Магия», «Бой».">
      <button class="btn primary" onClick=${() => addItemTo('skills')}><${Icon} n="plus" /> Навык</button>
      <button class="btn" onClick=${() => addGroup('skills')}><${Icon} n="folder-plus" /> Группа</button>
    <//></div>`;
  }
  return html`<div class="pane-in"><${GroupedList} kind="skills" Row=${SkillRow} /></div>`;
}
// Своя вкладка-список: как «Навыки» — группы, записи с числом, отметкой и описанием
export function ListPane({ kind }) {
  const h = hero();
  const l = listOf(h, kind);
  if (!l) return html`<div class="pane-in"><${Empty} icon="list" title="Списка больше нет" /></div>`;
  if (!l.groups.length) {
    return html`<div class="pane-in"><${Empty} icon=${l.icon || 'scroll-text'} title=${`«${l.name || 'Список'}» пока пуст`}
      text="Записи с числом, отметкой и описанием, как в «Навыках». Группы помогают держать порядок.">
      <button class="btn primary" onClick=${() => addItemTo(kind)}><${Icon} n="plus" /> Запись</button>
      <button class="btn" onClick=${() => addGroup(kind)}><${Icon} n="folder-plus" /> Группа</button>
    <//></div>`;
  }
  return html`<div class="pane-in"><${GroupedList} kind=${kind} Row=${SkillRow} /></div>`;
}
const MARKS = ['', '◆', '◆◆'];
function SkillRow({ it, g, edit, onDrop, kind = 'skills' }) {
  return html`
    <div class=${'row' + tn(it.color)} data-dg>
      ${edit ? html`<${Grip} onDrop=${onDrop} />` : null}
      <button class="row-main" onClick=${() => openSheet('skill', { kind, gid: g.id, iid: it.id })}>
        <span class=${'mark m' + it.mark} aria-label=${it.mark ? 'Отмечен' : ''}>${it.mark ? MARKS[it.mark] : ''}</span>
        <span class="row-tx">
          <span class="row-t">${it.name || 'Без названия'}</span>
          ${it.note ? html`<span class="row-s">${it.note.split('\n')[0]}</span>` : null}
        </span>
        ${it.value ? html`<span class=${'row-v num' + (it.mark ? ' marked' : '')}>${pretty(it.value)}</span>` : null}
      </button>
      ${edit ? html`<button class="icon-btn danger sm" aria-label="Удалить" onClick=${rowDel(kind, g, it, kind === 'skills' ? 'Навык' : 'Запись')}><${Icon} n="x" /></button>` : null}
    </div>`;
}

function GroupPicker({ kind, gid, onPick }) {
  const h = hero();
  const groups = groupsOf(h, kind);
  if (groups.length < 2) return null;
  return html`
    <div class="field"><span class="field-l">Группа</span>
      <div class="chips">
        ${groups.map(g => html`<button key=${g.id} class=${'chip' + (g.id === gid ? ' on' : '')} aria-pressed=${g.id === gid ? 'true' : 'false'}
          onClick=${() => g.id !== gid && onPick(g.id)}>${g.name || 'Без названия'}</button>`)}
      </div>
    </div>`;
}
function moveToGroup(kind, gid, iid, to) {
  change(hh => {
    const from = findG(hh, kind, gid), dst = findG(hh, kind, to);
    const i = from.items.findIndex(x => x.id === iid);
    const [it] = from.items.splice(i, 1);
    dst.items.push(it);
    dst.open = true;
  });
}
function useCleanNew(kind, isNew, gid, iid) {
  const where = useRef({ gid });
  useEffect(() => () => {
    if (!isNew) return;
    const hh = hero();
    const it = hh && findI(hh, kind, where.current.gid, iid);
    if (it && !it.name.trim() && !it.note.trim() && !(it.params && it.params.length) && !it.value) {
      change(x => { const g = findG(x, kind, where.current.gid); if (g) g.items = g.items.filter(i => i.id !== iid); });
    }
  }, []);
  return where;
}

function SkillSheet({ kind = 'skills', gid, iid, isNew, depth }) {
  const h = hero();
  const where = useCleanNew(kind, isNew, gid, iid);
  const [g0, setG] = useState(gid);
  where.current.gid = g0;
  const it = h && findI(h, kind, g0, iid);
  const nameRef = useRef(null);
  const plusRef = useRef(null);   // «+» у значения: помним, каким оно было, пока шагаем через ноль
  if (it && plusRef.current === null) plusRef.current = hasPlus(it.value);
  useAutoFocus(nameRef, !!isNew);
  if (!it) return html`<${Frame} title="Навык" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { findI(hh, kind, g0, iid)[k] = v; });
  const del = () => { rowDel(kind, { id: g0 }, it, kind === 'skills' ? 'Навык' : 'Запись')(); closeSheet(); };
  return html`
    <${Frame} title=${isNew ? txt(kind).newT : (it.name || txt(kind).add)} depth=${depth}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>` : html`<button class="btn ghost" disabled=${!it.name.trim()} onClick=${() => addItemTo(kind, g0)}><${Icon} n="plus" /> Ещё</button>`}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <input ref=${nameRef} class="inp" value=${it.name} maxLength="80" placeholder=${kind === 'skills' ? 'Например, Скрытность' : 'Название'} onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <div class="field"><span class="field-l">Значение</span>
        <${Stepper} big value=${it.value} onStep=${d => set('value', stepValue(findI(hero(), kind, g0, iid).value, d, plusRef.current))}>
          <input class="inp step-in" value=${it.value} maxLength="20" placeholder="+0" aria-label="Значение"
            onInput=${e => { plusRef.current = nextPlus(plusRef.current, e.currentTarget.value); set('value', e.currentTarget.value); }} />
        <//>
      </div>
      <div class="field"><span class="field-l">Отметка (например, владение и экспертиза)</span>
        <${Segmented} value=${it.mark} options=${[[0, 'Нет'], [1, '◆'], [2, '◆◆']]} onChange=${v => set('mark', v)} />
      </div>
      <${GroupPicker} kind=${kind} gid=${g0} onPick=${to => { moveToGroup(kind, g0, iid, to); setG(to); }} />
      <${Field} label="Описание">
        <${AutoText} value=${it.note} rows="3" placeholder="Что даёт, когда применять, урон, дистанция…" onInput=${v => set('note', v)} />
      <//>
      <${ColorPick} label="Цвет записи" value=${it.color} none="Как у группы" onChange=${v => set('color', v)} />
    <//>`;
}
registerSheet('skill', SkillSheet);

// ---------- группа ----------
function GroupSheet({ kind, gid, isNew, depth }) {
  const h = hero();
  const g = h && findG(h, kind, gid);
  const ref = useRef(null);
  useAutoFocus(ref);
  useEffect(() => () => {
    if (!isNew) return;
    const hh = hero(); const gg = hh && findG(hh, kind, gid);
    if (gg && !gg.name.trim() && !gg.items.length) change(x => { const list = groupsOf(x, kind); list.splice(list.findIndex(y => y.id === gid), 1); });
  }, []);
  if (!g) return html`<${Frame} title="Группа" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  return html`
    <${Frame} title=${isNew ? 'Новая группа' : 'Группа'} depth=${depth} foot=${html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <form onSubmit=${e => { e.preventDefault(); closeSheet(); }}>
        <${Field} label="Название">
          <input ref=${ref} class="inp" value=${g.name} maxLength="60" placeholder=${txt(kind).groupPh} enterkeyhint="done"
            onInput=${e => change(hh => { findG(hh, kind, gid).name = e.currentTarget.value; })} />
        <//>
      </form>
      <${ColorPick} label="Цвет группы" value=${g.color} onChange=${v => change(hh => { findG(hh, kind, gid).color = v; })} hint="Заголовок и карточка группы. У записи может быть свой цвет." />
      <p class="hint">Переставить или удалить группу можно в режиме правки (карандаш сверху).</p>
    <//>`;
}
registerSheet('group', GroupSheet);

// ---------- сумка ----------
export function BagPane() {
  const h = hero();
  const empty = !h.bag.groups.length;
  return html`
    <div class="pane-in">
      <${Wallet} />
      ${empty ? html`<${Empty} icon="backpack" title="Сумка пуста"
        text="Добавляй любые предметы: название, количество, описание и свои параметры — вес, урон, заряды.">
        <button class="btn primary" onClick=${() => addItemTo('bag')}><${Icon} n="plus" /> Предмет</button>
        <button class="btn" onClick=${() => addGroup('bag')}><${Icon} n="folder-plus" /> Группа</button>
      <//>` : html`<${GroupedList} kind="bag" Row=${ItemRow} />`}
    </div>`;
}
function ItemRow({ it, g, edit, onDrop }) {
  const params = it.params.filter(p => p.k.trim() || p.v.trim()).map(p => (p.k.trim() && p.v.trim() ? `${p.k.trim()}: ${p.v.trim()}` : p.k.trim() || p.v.trim()));
  const sub = params.length ? params.join(' · ') : it.note ? it.note.split('\n')[0] : '';
  return html`
    <div class=${'row' + (it.qty === 0 ? ' gone' : '') + tn(it.color)} data-dg>
      ${edit ? html`<${Grip} onDrop=${onDrop} />` : null}
      <button class="row-main" onClick=${() => openSheet('item', { gid: g.id, iid: it.id })}>
        <span class="row-tx">
          <span class="row-t">${it.name || 'Без названия'}
            ${it.worn ? html`<span class="badge">Надето</span>` : null}</span>
          ${sub ? html`<span class="row-s">${sub}</span>` : null}
        </span>
        ${it.qty !== 1 ? html`<span class="row-q num">×${it.qty}</span>` : null}
      </button>
      ${edit ? html`<button class="icon-btn danger sm" aria-label="Удалить" onClick=${rowDel('bag', g, it, 'Предмет')}><${Icon} n="x" /></button>` : null}
    </div>`;
}

const PARAM_SUGGEST = ['Вес', 'Цена', 'Урон', 'Защита', 'Заряды', 'Дальность', 'Свойства'];
function ItemSheet({ gid, iid, isNew, depth }) {
  const h = hero();
  const where = useCleanNew('bag', isNew, gid, iid);
  const [g0, setG] = useState(gid);
  where.current.gid = g0;
  const it = h && findI(h, 'bag', g0, iid);
  const nameRef = useRef(null);
  const [focusId, setFocusId] = useState(null);
  useAutoFocus(nameRef, !!isNew);
  useEffect(() => {
    if (!focusId) return;
    const el = document.querySelector(`[data-pid="${focusId}"]`);
    if (el) el.focus();
    setFocusId(null);
  }, [focusId]);
  if (!it) return html`<${Frame} title="Предмет" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { findI(hh, 'bag', g0, iid)[k] = v; });
  const setP = (pid, k, v) => change(hh => { findI(hh, 'bag', g0, iid).params.find(p => p.id === pid)[k] = v; });
  const addP = k => { const p = { id: uid(), k, v: '' }; change(hh => findI(hh, 'bag', g0, iid).params.push(p)); setFocusId(p.id + (k ? '-v' : '-k')); };
  const onDropP = (from, to) => change(hh => moveIn(findI(hh, 'bag', g0, iid).params, from, to));
  const del = () => { rowDel('bag', { id: g0 }, it, 'Предмет')(); closeSheet(); };
  const have = new Set(it.params.map(p => p.k.trim().toLowerCase()));
  return html`
    <${Frame} title=${isNew ? 'Новый предмет' : (it.name || 'Предмет')} depth=${depth}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>` : html`<button class="btn ghost" disabled=${!it.name.trim()} onClick=${() => addItemTo('bag', g0)}><${Icon} n="plus" /> Ещё</button>`}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <input ref=${nameRef} class="inp" value=${it.name} maxLength="80" placeholder="Например, Зелье лечения" onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <div class="field"><span class="field-l">Количество</span>
        <${Stepper} big value=${it.qty} onStep=${d => set('qty', Math.max(0, it.qty + d))}>
          <input class="inp step-in num" inputmode="numeric" value=${it.qty} aria-label="Количество"
            onInput=${e => set('qty', Math.max(0, parseInt(e.currentTarget.value.replace(/\D/g, '') || '0', 10)))} />
        <//>
      </div>
      <div class="toggles">
        <button class=${'tgl' + (it.worn ? ' on' : '')} aria-pressed=${it.worn ? 'true' : 'false'} onClick=${() => { buzz(); set('worn', !it.worn); }}><${Icon} n="shield" /> Надето</button>
        ${isNew ? null : html`<button class="tgl" onClick=${() => pushPage('item-gear', { gid: g0, iid })}><${Icon} n="shirt" /> В снаряжение</button>`}
      </div>
      <${Field} label="Описание">
        <${AutoText} value=${it.note} rows="3" placeholder="Как выглядит, что делает, откуда взялся…" onInput=${v => set('note', v)} />
      <//>
      <div class="field"><span class="field-l">Параметры</span>
        ${it.params.length ? html`
          <div class="info-list">
            ${it.params.map(p => html`
              <div class="info-row" data-dg key=${p.id}>
                <${Grip} onDrop=${onDropP} />
                <input class="inp info-k" data-pid=${p.id + '-k'} value=${p.k} maxLength="40" placeholder="Параметр" aria-label="Название параметра" onInput=${e => setP(p.id, 'k', e.currentTarget.value)} />
                <input class="inp info-v" data-pid=${p.id + '-v'} value=${p.v} maxLength="200" placeholder="Значение" aria-label=${'Значение: ' + (p.k || 'параметр')} onInput=${e => setP(p.id, 'v', e.currentTarget.value)} />
                <button class="icon-btn danger sm" aria-label="Удалить параметр" onClick=${() => change(hh => { const x = findI(hh, 'bag', g0, iid); x.params = x.params.filter(y => y.id !== p.id); })}><${Icon} n="x" /></button>
              </div>`)}
          </div>` : null}
        <div class="chips">
          ${PARAM_SUGGEST.filter(s => !have.has(s.toLowerCase())).map(s => html`<button key=${s} class="chip" onClick=${() => addP(s)}><${Icon} n="plus" />${s}</button>`)}
          <button class="chip accent" onClick=${() => addP('')}><${Icon} n="plus" />Свой параметр</button>
        </div>
      </div>
      <${GroupPicker} kind="bag" gid=${g0} onPick=${to => { moveToGroup('bag', g0, iid, to); setG(to); }} />
      <${ColorPick} label="Цвет предмета" value=${it.color} none="Как у группы" onChange=${v => set('color', v)} />
    <//>`;
}
registerSheet('item', ItemSheet);

// ---------- кошелёк ----------
function Wallet() {
  const h = hero();
  const edit = S.ui.edit;
  const money = h.bag.money;
  const onDrop = (from, to) => change(hh => moveIn(hh.bag.money, from, to));
  const add = () => { const m = newMoney(); change(hh => hh.bag.money.push(m)); primeKeyboard(); openSheet('money', { mid: m.id, isNew: true }); };
  return html`
    <div class="wallet">
      ${money.map(m => html`
        <div class="coin-cell" data-dg key=${m.id}>
          <button class=${'coin' + tn(m.color)} onClick=${() => openSheet('money', { mid: m.id })}>
            <span class="coin-n">${m.name || 'Монеты'}</span><span class="coin-v num">${m.value}</span>
          </button>
          ${edit ? html`<${Grip} onDrop=${onDrop} grid=${true} />` : null}
        </div>`)}
      ${money.length ? edit ? html`<button class="coin add round" onClick=${add} aria-label="Добавить монеты"><${Icon} n="plus" /></button>` : null   /* новая валюта — редкость: «+» в правке, ряд монет не переносится ради него (1.2.0) */
        : html`<button class="coin add" onClick=${add}><${Icon} n="coins" /><span>Добавить монеты</span></button>`}
    </div>`;
}
function MoneySheet({ mid, isNew, depth }) {
  const h = hero();
  const m = h && h.bag.money.find(x => x.id === mid);
  const [mode, setMode] = useState('add');
  const [val, setVal] = useState('');
  const [named, setNamed] = useState(!isNew);
  const ref = useRef(null);
  useAutoFocus(ref, !!isNew);
  useEffect(() => () => {
    if (!isNew) return;
    const hh = hero(); const x = hh && hh.bag.money.find(y => y.id === mid);
    if (x && !x.name.trim() && !x.value) change(z => { z.bag.money = z.bag.money.filter(y => y.id !== mid); });
  }, []);
  if (!m) return html`<${Frame} title="Монеты" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { hh.bag.money.find(x => x.id === mid)[k] = v; });
  if (!named) {
    return html`
      <${Frame} title="Новые монеты" depth=${depth} foot=${html`<button class="btn primary grow" disabled=${!m.name.trim()} onClick=${() => setNamed(true)}>Дальше</button>`}>
        <form onSubmit=${e => { e.preventDefault(); if (m.name.trim()) setNamed(true); }}>
          <${Field} label="Название">
            <input ref=${ref} class="inp" value=${m.name} maxLength="20" placeholder="Например, ЗМ, Серебро, Кредиты" enterkeyhint="next" onInput=${e => set('name', e.currentTarget.value)} />
          <//>
        </form>
        <div class="chips">${['ЗМ', 'СМ', 'ММ', 'ЭМ', 'ПМ'].filter(s => !h.bag.money.some(x => x.name === s)).map(s => html`<button key=${s} class="chip" onClick=${() => { set('name', s); setNamed(true); }}>${s}</button>`)}</div>
      <//>`;
  }
  const a = parseInt(val || '0', 10);
  const next = mode === 'add' ? m.value + a : mode === 'sub' ? Math.max(0, m.value - a) : a;
  const can = val !== '' && (mode === 'set' || a > 0);
  const apply = () => {
    if (!can) return;
    const before = m.value;
    change(hh => { hh.bag.money.find(x => x.id === mid).value = next; }, `${m.name}: ${before} → ${next}`);
    buzz(14);
    closeSheet();
  };
  const del = () => { change(hh => { hh.bag.money = hh.bag.money.filter(x => x.id !== mid); }, `«${m.name}» удалены`); closeSheet(); };
  const tone = mode === 'sub' ? 'dmg' : mode === 'add' ? 'heal' : 'neutral';
  return html`
    <${Frame} title=${m.name || 'Монеты'} sub=${'Сейчас ' + m.value} depth=${depth} cls="track-sheet">
      <${Segmented} value=${mode} options=${[['sub', 'Потратить'], ['add', 'Получить'], ['set', 'Задать']]} onChange=${x => { setMode(x); setVal(x === 'set' ? String(m.value) : ''); }} />
      <div class=${'kp-display tone-' + tone}>
        <span class="kp-num num">${val || '0'}</span>
        <span class="kp-prev">${val ? `${m.value} → ${next}` : 'Введи число'}</span>
      </div>
      <${Keypad} value=${val} onChange=${setVal} onEnter=${apply} />
      <button class=${'btn big grow tone-' + tone} disabled=${!can} onClick=${apply}>${mode === 'sub' ? `Потратить ${a || ''}` : mode === 'add' ? `Получить ${a || ''}` : `Задать ${a}`}</button>
      <div class="money-name">
        <${Field} label="Название">
          <input class="inp" value=${m.name} maxLength="20" onInput=${e => set('name', e.currentTarget.value)} />
        <//>
        <button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>
      </div>
      <${ColorPick} label="Цвет монеты" value=${m.color} none="Золото" onChange=${v => set('color', v)} />
    <//>`;
}
registerSheet('money', MoneySheet);

// ---------- записи ----------
// Строка-галочка: «[ ] купить стрелы», «- [x] отдать долг»
const CHECK_RE = /^(\s*(?:[-*]\s*)?)\[( |x|х)\]\s?(.*)$/i;
function toggleLine(text, i) {
  const lines = text.split('\n');
  const m = lines[i] && lines[i].match(CHECK_RE);
  if (!m) return text;
  lines[i] = `${m[1]}[${m[2] === ' ' ? 'x' : ' '}] ${m[3]}`;
  return lines.join('\n');
}
// Превью записи: до 6 строк, галочки нажимаются прямо в карточке
function NotePreview({ n }) {
  const body = n.title ? n.text : n.text.split('\n').slice(1).join('\n');
  const off = n.title ? 0 : 1;
  const lines = body.split('\n');
  if (!body.trim()) return null;
  const tick = (e, i) => {
    e.stopPropagation();
    buzz();
    change(hh => { const x = hh.notes.find(y => y.id === n.id); x.text = toggleLine(x.text, i + off); });
  };
  return html`<span class="note-x">${lines.slice(0, 6).map((ln, i) => {
    const m = ln.match(CHECK_RE);
    if (!m) return html`<span class="nx-l" key=${i}>${ln || '\u00a0'}</span>`;
    const on = m[2] !== ' ';
    return html`<span class=${'nx-l nx-c' + (on ? ' on' : '')} key=${i}>
      <button class="nx-box" role="checkbox" aria-checked=${on ? 'true' : 'false'} aria-label=${m[3] || 'Пункт'} onClick=${e => tick(e, i)}><${Icon} n=${on ? 'square-check' : 'square'} /></button><span class="nx-t">${m[3]}</span></span>`;
  })}${lines.length > 6 ? html`<span class="nx-more">…</span>` : null}</span>`;
}
export function NotesPane() {
  const h = hero();
  const edit = S.ui.edit;
  const add = () => { const n = newNote(); change(hh => hh.notes.unshift(n)); primeKeyboard(); openSheet('note', { nid: n.id, isNew: true }); };
  if (!h.notes.length) {
    return html`<div class="pane-in"><${Empty} icon="notebook-pen" title="Записей нет"
      text="Квесты, имена, долги, подсказки мастера — всё, что не хочется забыть до следующей игры.">
      <button class="btn primary" onClick=${add}><${Icon} n="plus" /> Запись</button><//></div>`;
  }
  const qRaw = S.ui.search.notes || '';
  const q = norm(qRaw.trim());
  const hit = n => !q || norm(n.title + ' ' + n.text).includes(q);
  const pinned = h.notes.filter(n => n.pin && hit(n)), rest = h.notes.filter(n => !n.pin && hit(n));
  // перетаскивание внутри своей части: двигаем в общем списке по id
  const dropIn = part => (from, to) => change(hh => {
    const a = hh.notes.findIndex(x => x.id === part[from].id), b = hh.notes.findIndex(x => x.id === part[to].id);
    moveIn(hh.notes, a, b);
  });
  const card = (n, onDrop) => html`
    <div class="note-cell" data-dg key=${n.id}>
      ${edit ? html`<${Grip} onDrop=${onDrop} />` : null}
      <div class=${'note-card' + (n.pin ? ' pinned' : '') + tn(n.color)} role="button" tabindex="0" onClick=${() => openSheet('note', { nid: n.id })}
        onKeyDown=${e => { if (e.key === 'Enter') openSheet('note', { nid: n.id }); }}>
        <span class="note-t">${n.pin ? html`<${Icon} n="pin" cls="note-pin" />` : null}${n.title || firstLine(n.text) || 'Без названия'}</span>
        ${n.text && (n.title || n.text.includes('\n')) ? html`<${NotePreview} n=${n} />` : null}
        <span class="note-d">${fmtDate(n.t)}</span>
      </div>
      ${edit ? html`<button class="icon-btn danger sm" aria-label="Удалить запись" onClick=${() => change(hh => { hh.notes = hh.notes.filter(x => x.id !== n.id); }, 'Запись удалена')}><${Icon} n="x" /></button>` : null}
    </div>`;
  return html`
    <div class="pane-in">
      <button class="add-block top" onClick=${add}><${Icon} n="plus" /> Новая запись</button>
      ${h.notes.length >= 6 || qRaw ? html`
        <div class="search">
          <${Icon} n="search" />
          <input class="inp" type="search" value=${qRaw} placeholder="Найти в записях" aria-label="Поиск по записям"
            onInput=${e => { S.ui.search.notes = e.currentTarget.value; emit(); }} />
          ${qRaw ? html`<button class="icon-btn sm" aria-label="Очистить поиск" onClick=${() => { S.ui.search.notes = ''; emit(); }}><${Icon} n="x" /></button>` : null}
        </div>` : null}
      ${q && !pinned.length && !rest.length ? html`<${Empty} icon="search" title="Ничего не нашлось" text=${`По запросу «${qRaw.trim()}» пусто.`} />` : null}
      ${pinned.length ? html`<div class="notes pinned-notes">${pinned.map(n => card(n, dropIn(pinned)))}</div>` : null}
      <div class="notes">${rest.map(n => card(n, dropIn(rest)))}</div>
    </div>`;
}
const firstLine = t => String(t || '').split('\n')[0].trim();
export function fmtDate(t) {
  const d = new Date(t), now = new Date();
  const same = d.toDateString() === now.toDateString();
  const hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (same) return 'сегодня, ' + hm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'вчера, ' + hm;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
function NoteSheet({ nid, isNew, depth }) {
  const h = hero();
  const n = h && h.notes.find(x => x.id === nid);
  const ref = useRef(null);
  useAutoFocus(ref, !!isNew);
  useEffect(() => () => {
    if (!isNew) return;
    const hh = hero(); const x = hh && hh.notes.find(y => y.id === nid);
    if (x && !x.title.trim() && !x.text.trim()) change(z => { z.notes = z.notes.filter(y => y.id !== nid); });
  }, []);
  if (!n) return html`<${Frame} title="Запись" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { const x = hh.notes.find(y => y.id === nid); x[k] = v; x.t = Date.now(); });
  const del = () => { change(hh => { hh.notes = hh.notes.filter(x => x.id !== nid); }, 'Запись удалена'); closeSheet(); };
  // «Пункт»: новая строка-галочка там, где курсор
  const addCheck = () => {
    const el = ref.current;
    const t = n.text, at = el && document.activeElement === el ? el.selectionEnd : t.length;
    const lineStart = t.lastIndexOf('\n', at - 1) + 1;
    const cur = t.slice(lineStart, at);
    const ins = (cur.trim() ? '\n' : '') + '[ ] ';
    const next = t.slice(0, at) + ins + t.slice(at);
    set('text', next);
    requestAnimationFrame(() => { if (!el) return; el.focus(); const p = at + ins.length; try { el.setSelectionRange(p, p); } catch (e) { /* ничего */ } });
  };
  const pin = () => { buzz(); change(hh => { const x = hh.notes.find(y => y.id === nid); x.pin = !x.pin; }); };
  return html`
    <${Frame} title=${isNew ? 'Новая запись' : 'Запись'} sub=${isNew ? '' : fmtDate(n.t)} depth=${depth}
      head=${html`<button class=${'icon-btn' + (n.pin ? ' on' : '')} aria-pressed=${n.pin ? 'true' : 'false'} aria-label=${n.pin ? 'Открепить' : 'Закрепить сверху'} onClick=${pin}><${Icon} n=${n.pin ? 'pin-off' : 'pin'} /></button>`}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button>` : null}<button class="btn ghost" onPointerDown=${e => e.preventDefault()} onClick=${addCheck}><${Icon} n="square-check" /> Пункт</button><button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <input class="inp inp-title" value=${n.title} maxLength="120" placeholder="Заголовок" aria-label="Заголовок" onInput=${e => set('title', e.currentTarget.value)} />
      <${AutoText} inRef=${ref} value=${n.text} rows="8" cls="area-big" placeholder="Текст записи. Строка «[ ] …» станет галочкой." onInput=${v => set('text', v)} />
      <${ColorPick} label="Цвет записи" value=${n.color} onChange=${v => change(hh => { hh.notes.find(y => y.id === nid).color = v; })} />
    <//>`;
}
NoteSheet.wide = true;
NoteSheet.tall = true;
registerSheet('note', NoteSheet);
