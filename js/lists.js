// Экраны «Навыки», «Сумка», «Записи»: списки с группами, поиск, шторки правки.
// 1.5.0: вид вкладки по выбору (настройка вкладки в правке ✎), свои поля, цена из шкалы, заряды, «с уровня N», метки,
// количество крупно и «−»/«+» в строке, итог по параметру, разделить стопку, перенос между группами, копия.
import { html, useState, useRef, useEffect } from './vendor/preact-htm.js';
import { S, hero, change, openSheet, pushPage, closeSheet, buzz, toast, emit } from './store.js';
import { Icon, Frame, Field, AutoText, Segmented, Stepper, HoldBtn, Keypad, Empty, Grip, Toggle, ColorPick, moveIn, registerSheet, primeKeyboard, useAutoFocus } from './ui.js';
import {
  uid, newSkill, newItem, newGroup, newMoney, newNote, newUses, stepValue, hasPlus, nextPlus, pretty, plural, tn,
  listOpts, optsKind, paramNum, paramUnit, skillLocked, heroLevel, applyTrack, TRACK_KINDS,
} from './model.js';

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
const firstLine = t => String(t || '').split('\n')[0].trim();
const paramsLine = ps => (ps || []).filter(p => p.k.trim() || p.v.trim()).map(p => (p.k.trim() && p.v.trim() ? `${p.k.trim()}: ${p.v.trim()}` : p.k.trim() || p.v.trim())).join(' · ');
const fmtN = n => (Math.round(n * 100) / 100).toLocaleString('ru-RU');

// Шкалы экрана «Герой» — для цены навыка и шкалы в группе
export const allTracks = h => h.blocks.filter(b => b.type === 'tracks').flatMap(b => b.items.map(t => ({ b, t })));
export const findTrack = (h, tid) => (tid ? allTracks(h).find(x => x.t.id === tid) || null : null);
const trackName = t => t.name || TRACK_KINDS[t.kind].label;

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
    ? [it.name, it.note, it.value, ...(it.params || []).map(p => p.k + ' ' + p.v), ...(it.tags || [])]
    : [it.name, it.note, ...it.params.map(p => p.k + ' ' + p.v)];
  return hay.some(x => norm(x).includes(q));
}

// Порядок показа (настройка вкладки): свой порядок в данных не меняется. В правке ✎ — всё как в данных.
function arrange(h, kind, o, items, edit) {
  let list = items.slice();
  if (edit) return { list, hidden: 0 };
  const idx = new Map(items.map((x, i) => [x.id, i]));
  const by = f => list.sort((a, b) => f(a, b) || idx.get(a.id) - idx.get(b.id));
  const numOf = it => { const n = paramNum(it.value); return n === null ? -Infinity : n; };
  if (o.sort === 'name') by((a, b) => (!a.name.trim() - !b.name.trim()) || a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' }));
  else if (o.sort === 'value') by((a, b) => (kind === 'bag' ? b.qty - a.qty : numOf(b) - numOf(a)));
  else if (o.sort === 'mark') by((a, b) => b.mark - a.mark);
  else if (o.sort === 'worn') by((a, b) => b.worn - a.worn);
  const off = kind === 'bag' ? it => it.qty === 0 : it => skillLocked(h, it);
  const how = kind === 'bag' ? o.zero : o.locked;
  if (how === 'end') by((a, b) => off(a) - off(b));
  let hidden = 0;
  if (how === 'hide' && !S.ui.showHidden[kind]) { const n = list.length; list = list.filter(it => !off(it)); hidden = n - list.length; }
  return { list, hidden };
}

// Итог по параметру (сумка): число параметра × количество; групп с «не считать» в общем итоге нет
function paramSum(items, name) {
  const k = norm(name.trim());
  let n = 0, unit = '', any = false;
  items.forEach(it => {
    const p = it.params.find(x => norm(x.k.trim()) === k);
    const v = p && paramNum(p.v);
    if (v === null || v === undefined) return;
    any = true; n += v * it.qty;
    if (!unit) unit = paramUnit(p.v);
  });
  return any ? { n, unit } : null;
}
const sumText = (s, name) => (s.unit ? `${fmtN(s.n)} ${s.unit}` : `${name} ${fmtN(s.n)}`);

function TagFilter({ kind, groups }) {
  const tags = [...new Set(groups.flatMap(g => g.items.flatMap(it => it.tags || [])))];
  const cur = S.ui.tagf[kind] || '';
  if (!tags.length) return null;
  const pick = t => () => { buzz(); S.ui.tagf[kind] = t; emit(); };
  return html`
    <div class="tagf scroll-x" role="group" aria-label="Метки">
      <button class=${'chip' + (!cur ? ' on' : '')} aria-pressed=${!cur ? 'true' : 'false'} onClick=${pick('')}>Все</button>
      ${tags.map(t => html`<button key=${t} class=${'chip' + (cur === t ? ' on' : '')} aria-pressed=${cur === t ? 'true' : 'false'} onClick=${pick(cur === t ? '' : t)}>${t}</button>`)}
    </div>`;
}

function GroupedList({ kind, Row }) {
  const h = hero();
  const edit = S.ui.edit;
  const o = listOpts(h, kind);
  const groups = groupsOf(h, kind);
  const qRaw = S.ui.search[kind] || '';
  const q = norm(qRaw.trim());
  const tagOn = kind !== 'bag' && o.filter && !edit ? S.ui.tagf[kind] || '' : '';
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const T = txt(kind);
  const onDropGroup = (from, to) => change(hh => moveIn(groupsOf(hh, kind), from, to));
  let found = 0, hiddenAll = 0;
  const shown = groups.map(g => {
    let items = q ? g.items.filter(it => matches(kind, it, q)) : g.items;
    if (tagOn) items = items.filter(it => (it.tags || []).includes(tagOn));
    const ar = arrange(h, kind, o, items, edit);
    found += ar.list.length; hiddenAll += ar.hidden;
    return { g, items: ar.list, hidden: ar.hidden };
  });
  const narrowed = !!(q || tagOn);
  // общий итог сумки по параметру
  let total$ = null;
  if (kind === 'bag' && o.sum.trim()) total$ = paramSum(groups.filter(g => !g.nosum).flatMap(g => g.items), o.sum);
  const over = total$ && o.cap > 0 && total$.n > o.cap;
  return html`
    ${total >= 6 || qRaw ? html`
      <div class="search">
        <${Icon} n="search" />
        <input class="inp" type="search" value=${qRaw} placeholder=${T.find} aria-label="Поиск"
          onInput=${e => { S.ui.search[kind] = e.currentTarget.value; emit(); }} />
        ${qRaw ? html`<button class="icon-btn sm" aria-label="Очистить поиск" onClick=${() => { S.ui.search[kind] = ''; emit(); }}><${Icon} n="x" /></button>` : null}
      </div>` : null}
    ${kind !== 'bag' && o.filter && !edit ? html`<${TagFilter} kind=${kind} groups=${groups} />` : null}
    ${total$ ? html`
      <div class=${'sum-line' + (over ? ' over' : '')}>
        <span class="sum-l">${o.sum.trim()}</span>
        <span class="sum-v num">${fmtN(total$.n)}${o.cap > 0 ? html`<span class="sum-cap"> из ${fmtN(o.cap)}</span>` : null}${total$.unit ? ' ' + total$.unit : ''}</span>
        ${o.cap > 0 ? html`<span class="sum-bar"><i style=${`width:${Math.min(100, Math.round(total$.n / o.cap * 100))}%`}></i></span>` : null}
      </div>` : null}
    ${narrowed && found === 0 ? html`<${Empty} icon="search" title="Ничего не нашлось" text=${q ? `По запросу «${qRaw.trim()}» пусто.` : `С меткой «${tagOn}» пусто.`} />` : null}
    <div class="groups">
      ${shown.map(({ g, items, hidden }) => {
        if (narrowed && !items.length) return html`<div data-dg key=${g.id} class="blk-hidden"></div>`;
        const open = narrowed ? true : g.open;
        const named = g.name.trim() !== '';
        const onDropItem = (from, to) => {
          const ids = items.map(x => x.id);
          change(hh => { const gg = findG(hh, kind, g.id); const a = gg.items.findIndex(x => x.id === ids[from]), b = gg.items.findIndex(x => x.id === ids[to]); if (a >= 0 && b >= 0) moveIn(gg.items, a, b); });
        };
        const onCross = (iid, toG, at) => moveAcross(kind, g.id, iid, toG, at);
        const delG = () => change(hh => {
          const list = groupsOf(hh, kind);
          list.splice(list.findIndex(x => x.id === g.id), 1);
        }, `Группа «${g.name || 'без названия'}» удалена${g.items.length ? ` (${g.items.length} ${plural(g.items.length, T.one, T.few, T.many)})` : ''}`);
        const gs = kind === 'bag' && o.sum.trim() ? paramSum(g.items, o.sum) : null;
        const gt = kind !== 'bag' ? findTrack(h, g.track) : null;
        return html`
          <section class=${'grp' + (open ? '' : ' closed') + tn(g.color)} data-dg data-drop=${g.id} key=${g.id}>
            ${edit ? html`
              <header class="grp-h edit">
                <${Grip} onDrop=${onDropGroup} label="Перетащить группу" />
                <input class="inp grp-in" value=${g.name} maxLength="60" placeholder="Без названия" aria-label="Название группы"
                  onInput=${e => change(hh => { findG(hh, kind, g.id).name = e.currentTarget.value; })} />
                <button class="icon-btn" aria-label="Настроить группу" onClick=${() => openSheet('group', { kind, gid: g.id })}><${Icon} n="settings" /></button>
                <button class="icon-btn danger" aria-label="Удалить группу" onClick=${delG}><${Icon} n="trash-2" /></button>
              </header>` : named ? html`
              <button class="grp-h" aria-expanded=${open ? 'true' : 'false'} onClick=${() => { if (!narrowed) change(hh => { const x = findG(hh, kind, g.id); x.open = !x.open; }); }}>
                <span class="grp-t">${g.name}</span>
                <span class="grp-n">${g.items.length}</span>
                ${gs ? html`<span class=${'grp-sum num' + (g.nosum ? ' off' : '')} title=${g.nosum ? 'Не считается в итог' : o.sum}>${sumText(gs, o.sum.trim())}</span>` : null}
                <span class="blk-line"></span>
                <${Icon} n="chevron-down" cls="grp-chev" />
              </button>` : null}
            ${open ? html`
              <div class="list-card">
                ${gt && !edit ? html`<${GroupTrack} x=${gt} />` : null}
                ${items.map(it => html`<${Row} key=${it.id} it=${it} g=${g} edit=${edit} onDrop=${onDropItem} onCross=${onCross} kind=${kind} o=${o} h=${h} />`)}
                ${hidden ? html`<button class="row more-row" onClick=${() => { S.ui.showHidden[kind] = true; emit(); }}><${Icon} n="eye" /> ${kind === 'bag' ? `Закончились: ${hidden}` : `Закрытые: ${hidden}`} — показать</button>` : null}
                ${!narrowed ? html`<button class="row add-row" onClick=${() => addItemTo(kind, g.id)}><${Icon} n="plus" /> ${T.add}</button>` : null}
              </div>` : null}
          </section>`;
      })}
    </div>
    ${S.ui.showHidden[kind] && !edit && (kind === 'bag' ? o.zero : o.locked) === 'hide' ? html`<button class="btn ghost hide-again" onClick=${() => { S.ui.showHidden[kind] = false; emit(); }}><${Icon} n="eye-off" /> Снова скрыть ${kind === 'bag' ? 'закончившиеся' : 'закрытые'}</button>` : null}
    ${!q && edit ? html`<button class="add-block" onClick=${() => addGroup(kind)}><${Icon} n="folder-plus" /> Группа</button>` : null}`;
}
// Перенос записи в другую группу (перетаскиванием в правке ✎ или из шторки)
function moveAcross(kind, from, iid, to, at = -1) {
  if (from === to) return;
  change(hh => {
    const a = findG(hh, kind, from), b = findG(hh, kind, to);
    if (!a || !b) return;
    const i = a.items.findIndex(x => x.id === iid);
    if (i < 0) return;
    const [it] = a.items.splice(i, 1);
    b.items.splice(at < 0 || at > b.items.length ? b.items.length : at, 0, it);
    b.open = true;
  });
}

// Шкала с экрана «Герой» в группе навыков: имя, счёт и «−»/«+» (1.5.0)
function GroupTrack({ x }) {
  const { b, t } = x;
  const step = d => change(hh => { const y = findTrack(hh, t.id); if (y) applyTrack(y.t, d < 0 ? 'sub' : 'add', 1); });
  return html`
    <div class=${'row grp-trk c-' + t.color}>
      <button class="row-main" onClick=${() => openSheet('track', { bid: b.id, tid: t.id, mode: 'sub' })}>
        <${Icon} n="zap" cls="gt-ic" /><span class="row-t">${trackName(t)}</span>
        <span class="gt-v num">${pretty(String(t.cur))}${t.max > 0 && t.kind !== 'counter' ? html`<span class="gt-m">/${t.max}</span>` : null}</span>
      </button>
      <div class="mini-step">
        <${HoldBtn} icon="minus" label=${'Меньше: ' + trackName(t)} cls="ms-b" onStep=${() => step(-1)} />
        <${HoldBtn} icon="plus" label=${'Больше: ' + trackName(t)} cls="ms-b" onStep=${() => step(1)} />
      </div>
    </div>`;
}

function rowDel(kind, g, it, label) {
  return () => change(hh => { const gg = findG(hh, kind, g.id); gg.items = gg.items.filter(x => x.id !== it.id); }, `«${it.name || label}» удалён`);
}
// Копия записи: сразу под ней, с пометкой «(копия)» не портим имя — игрок сам переименует
function copyItem(kind, gid, iid) {
  const c = { id: uid() };
  change(hh => {
    const g = findG(hh, kind, gid); const i = g.items.findIndex(x => x.id === iid);
    if (i < 0) return;
    const x = JSON.parse(JSON.stringify(g.items[i]));
    x.id = c.id;
    if (x.params) x.params.forEach(p => { p.id = uid(); });
    if (x.worn) x.worn = false;
    g.items.splice(i + 1, 0, x);
  }, 'Копия создана');
  return c.id;
}

// ---------- заряды (вещь и навык) ----------
// Кружки до 10 (или как выбрано во вкладке), иначе «−» число/всего «+». Касание кружка: потратить/вернуть до него.
function Uses({ u, view, label, onSet }) {
  const pips = view === 'pips' || (view === 'auto' && u.max <= 10);
  if (pips && u.max > 0) {
    return html`
      <div class="uses" role="group" aria-label=${label}>
        ${Array.from({ length: Math.min(u.max, 20) }, (_, k) => html`
          <button key=${k} class=${'upip' + (k < u.cur ? ' on' : '')} aria-label=${`${label}: ${k + 1} из ${u.max}`} aria-pressed=${k < u.cur ? 'true' : 'false'}
            onClick=${() => { buzz(); onSet(u.cur === k + 1 ? k : k + 1); }}><i></i></button>`)}
      </div>`;
  }
  return html`
    <div class="uses num-uses" role="group" aria-label=${label}>
      <${HoldBtn} icon="minus" label=${'Потратить: ' + label} cls="ms-b" onStep=${() => onSet(Math.max(0, u.cur - 1))} />
      <span class="uses-v num">${u.cur}${u.max > 0 ? html`<span class="gt-m">/${u.max}</span>` : null}</span>
      <${HoldBtn} icon="plus" label=${'Вернуть: ' + label} cls="ms-b" onStep=${() => onSet(u.max > 0 ? Math.min(u.max, u.cur + 1) : u.cur + 1)} />
    </div>`;
}
// Ширина того, что справа в строке (px): шире ~130 px — уходит второй строкой, имя не сжимается
const usesW = (u, view) => (!u ? 0 : view === 'num' || (view === 'auto' && u.max > 10) ? 116 : 28 * Math.min(u.max, 20));
const WIDE = 130;

// Потратить цену навыка со шкалы. Не хватает — спросить «Всё равно».
function payCost(h, it) {
  const x = findTrack(h, it.cost && it.cost.t);
  if (!x) return;
  const { t } = x, n = it.cost.n, name = trackName(t);
  const pay = () => {
    const before = t.cur;
    change(hh => { const y = findTrack(hh, t.id); if (y) applyTrack(y.t, 'sub', n); }, `${it.name || 'Навык'}: ${name} ${before} → ${Math.max(t.neg && t.kind === 'counter' ? before - n : 0, before - n)}`);
    buzz(14);
  };
  if (t.cur < n && !(t.neg && t.kind === 'counter')) { buzz(30); toast(`Не хватает: ${name} ${t.cur} из ${n}`, 'Всё равно', pay); return; }
  pay();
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
  return html`<div class="pane-in"><${CfgBtn} kind="skills" /><${GroupedList} kind="skills" Row=${SkillRow} /></div>`;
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
  return html`<div class="pane-in"><${CfgBtn} kind=${kind} /><${GroupedList} kind=${kind} Row=${SkillRow} /></div>`;
}
// Настройка вида вкладки — только в правке ✎ (как настройка блока)
function CfgBtn({ kind }) {
  if (!S.ui.edit) return null;
  return html`<button class="tab-cfg" onClick=${() => openSheet('list-cfg', { kind })}><${Icon} n="settings" /> Вид вкладки</button>`;
}
const markOf = (o, n) => (n ? o.sym.repeat(n) : '');
const markName = (o, n) => (n === 1 ? o.m1.trim() : n === 2 ? o.m2.trim() : '');
function SkillRow({ it, g, edit, onDrop, onCross, kind = 'skills', o, h }) {
  const locked = skillLocked(h, it);
  const sub = o.sub === 'none' ? '' : o.sub === 'note' ? firstLine(it.note) : paramsLine(it.params) || firstLine(it.note);
  const opened = o.tap === 'expand' && !edit && S.ui.opened[it.id];
  const open = () => openSheet('skill', { kind, gid: g.id, iid: it.id });
  const tapMain = () => (o.tap === 'expand' && !edit ? (S.ui.opened[it.id] = !S.ui.opened[it.id], emit()) : open());
  const ct = it.cost ? findTrack(h, it.cost.t) : null;
  const short = ct && ct.t.cur < it.cost.n && !(ct.t.neg && ct.t.kind === 'counter');
  const setUses = v => change(hh => { const x = findI(hh, kind, g.id, it.id); if (x && x.uses) x.uses.cur = v; });
  const wide = usesW(it.uses, o.uses) + (it.cost ? 64 : 0) > WIDE;
  const acts = !edit && (it.uses || it.cost) ? html`
    ${it.uses ? html`<${Uses} u=${it.uses} view=${o.uses} label=${it.name || 'Заряды'} onSet=${setUses} />` : null}
    ${it.cost ? html`<button class=${'cost' + (short || locked ? ' short' : '') + (ct ? ' c-' + ct.t.color : '')} disabled=${!ct || locked}
      aria-label=${ct ? `Потратить ${it.cost.n}: ${trackName(ct.t)}` : `Цена ${it.cost.n}`} onClick=${() => payCost(h, it)}><${Icon} n="zap" />${it.cost.n}</button>` : null}` : null;
  return html`
    <div class=${'row' + (locked ? ' locked' : '') + (wide && acts ? ' wrap' : '') + (opened ? ' open' : '') + tn(it.color)} data-dg>
      ${edit ? html`<${Grip} onDrop=${onDrop} cross=${onCross ? to => onCross(it.id, to[0], to[1]) : null} />` : null}
      <button class="row-main" aria-expanded=${o.tap === 'expand' && !edit ? (opened ? 'true' : 'false') : undefined} onClick=${tapMain}>
        <span class=${'mark m' + it.mark} aria-label=${it.mark ? markName(o, it.mark) || 'Отмечен' : ''}>${markOf(o, it.mark)}</span>
        <span class="row-tx">
          <span class="row-t">${it.name || 'Без названия'}${locked ? html`<span class="lock-tag">${it.off ? 'не изучено' : `с ${it.lvl} ур.`}</span>` : null}</span>
          ${sub && !opened ? html`<span class="row-s">${sub}</span>` : null}
        </span>
        ${it.value ? html`<span class=${'row-v num' + (it.mark ? ' marked' : '')}>${pretty(it.value)}</span>` : null}
      </button>
      ${acts && !wide ? html`<div class="row-acts">${acts}</div>` : null}
      ${edit ? html`<button class="icon-btn danger sm" aria-label="Удалить" onClick=${rowDel(kind, g, it, kind === 'skills' ? 'Навык' : 'Запись')}><${Icon} n="x" /></button>` : null}
      ${acts && wide ? html`<div class="row-acts wide">${acts}</div>` : null}
      ${opened ? html`<${RowMore} it=${it} o=${o} onEdit=${open} />` : null}
    </div>`;
}
// Развёрнутая строка (касание «развернуть»): описание целиком, поля, метки, «Изменить»
function RowMore({ it, o, onEdit }) {
  const ps = (it.params || []).filter(p => p.k.trim() || p.v.trim());
  return html`
    <div class="row-more">
      ${ps.length ? html`<dl class="more-ps">${ps.map(p => html`<div key=${p.id}><dt>${p.k}</dt><dd>${p.v}</dd></div>`)}</dl>` : null}
      ${it.note ? html`<p class="more-note">${it.note}</p>` : null}
      ${it.uses && it.uses.note ? html`<p class="more-meta"><${Icon} n="refresh-cw" /> ${it.uses.note}</p>` : null}
      ${it.ch && it.ch.note ? html`<p class="more-meta"><${Icon} n="refresh-cw" /> ${it.ch.note}</p>` : null}
      ${it.mark && markName(o, it.mark) ? html`<p class="more-meta">${markOf(o, it.mark)} ${markName(o, it.mark)}</p>` : null}
      ${(it.tags || []).length ? html`<div class="chips sm">${it.tags.map(t => html`<span key=${t} class="chip static">${t}</span>`)}</div>` : null}
      <button class="btn ghost sm" onClick=${onEdit}><${Icon} n="pencil" /> Изменить</button>
    </div>`;
}

function GroupPicker({ kind, gid, onPick, label = 'Группа' }) {
  const h = hero();
  const groups = groupsOf(h, kind);
  if (groups.length < 2) return null;
  return html`
    <div class="field"><span class="field-l">${label}</span>
      <div class="chips">
        ${groups.map(g => html`<button key=${g.id} class=${'chip' + (g.id === gid ? ' on' : '')} aria-pressed=${g.id === gid ? 'true' : 'false'}
          onClick=${() => g.id !== gid && onPick(g.id)}>${g.name || 'Без названия'}</button>`)}
      </div>
    </div>`;
}
function moveToGroup(kind, gid, iid, to) { moveAcross(kind, gid, iid, to); }
function useCleanNew(kind, isNew, gid, iid) {
  const where = useRef({ gid });
  useEffect(() => () => {
    if (!isNew) return;
    const hh = hero();
    const it = hh && findI(hh, kind, where.current.gid, iid);
    if (it && !it.name.trim() && !it.note.trim() && !(it.params && it.params.length) && !it.value && !it.uses && !it.cost && !it.ch) {
      change(x => { const g = findG(x, kind, where.current.gid); if (g) g.items = g.items.filter(i => i.id !== iid); });
    }
  }, []);
  return where;
}

// ---------- свои поля (параметры): у вещи и у навыка ----------
const PARAM_SUGGEST = ['Вес', 'Цена', 'Урон', 'Защита', 'Заряды', 'Дальность', 'Свойства'];
const SKILL_SUGGEST = ['Урон', 'Дистанция', 'Длительность', 'Время', 'Действие', 'Цель'];
function Params({ get, list, label = 'Параметры', suggest }) {
  const [focusId, setFocusId] = useState(null);
  useEffect(() => {
    if (!focusId) return;
    const el = document.querySelector(`[data-pid="${focusId}"]`);
    if (el) el.focus();
    setFocusId(null);
  }, [focusId]);
  const setP = (pid, k, v) => change(hh => { get(hh).params.find(p => p.id === pid)[k] = v; });
  const addP = k => { const p = { id: uid(), k, v: '' }; change(hh => get(hh).params.push(p)); setFocusId(p.id + (k ? '-v' : '-k')); };
  const onDropP = (from, to) => change(hh => moveIn(get(hh).params, from, to));
  const have = new Set(list.map(p => p.k.trim().toLowerCase()));
  return html`
    <div class="field"><span class="field-l">${label}</span>
      ${list.length ? html`
        <div class="info-list">
          ${list.map(p => html`
            <div class="info-row" data-dg key=${p.id}>
              <${Grip} onDrop=${onDropP} />
              <input class="inp info-k" data-pid=${p.id + '-k'} value=${p.k} maxLength="40" placeholder="Параметр" aria-label="Название параметра" onInput=${e => setP(p.id, 'k', e.currentTarget.value)} />
              <input class="inp info-v" data-pid=${p.id + '-v'} value=${p.v} maxLength="200" placeholder="Значение" aria-label=${'Значение: ' + (p.k || 'параметр')} onInput=${e => setP(p.id, 'v', e.currentTarget.value)} />
              <button class="icon-btn danger sm" aria-label="Удалить параметр" onClick=${() => change(hh => { const x = get(hh); x.params = x.params.filter(y => y.id !== p.id); })}><${Icon} n="x" /></button>
            </div>`)}
        </div>` : null}
      <div class="chips">
        ${suggest.filter(s => !have.has(s.toLowerCase())).map(s => html`<button key=${s} class="chip" onClick=${() => addP(s)}><${Icon} n="plus" />${s}</button>`)}
        <button class="chip accent" onClick=${() => addP('')}><${Icon} n="plus" />Свой параметр</button>
      </div>
    </div>`;
}

// Заряды в шторке: сейчас, всего, когда восстанавливаются, «Восстановить», «Убрать»
function UsesEdit({ u, set, label = 'Заряды' }) {
  return html`
    <div class="field uses-edit"><span class="field-l">${label}</span>
      <div class="ue-row">
        <span class="ue-l">Сейчас</span>
        <${Stepper} value=${u.cur} onStep=${d => set(x => { x.cur = Math.max(0, Math.min(x.max > 0 ? x.max : 999, x.cur + d)); })} />
      </div>
      <div class="ue-row">
        <span class="ue-l">Всего</span>
        <${Stepper} value=${u.max} onStep=${d => set(x => { x.max = Math.max(0, Math.min(999, x.max + d)); if (x.max > 0 && x.cur > x.max) x.cur = x.max; })} />
      </div>
      <input class="inp" value=${u.note} maxLength="60" placeholder="Когда восстанавливаются: на рассвете, после отдыха…" aria-label="Когда восстанавливаются"
        onInput=${e => { const v = e.currentTarget.value; set(x => { x.note = v; }); }} />
      <div class="ue-btns">
        <button class="btn" disabled=${u.max <= 0 || u.cur >= u.max} onClick=${() => { buzz(); set(x => { x.cur = x.max; }); }}><${Icon} n="refresh-cw" /> Восстановить</button>
        <button class="btn ghost danger" onClick=${() => set(null)}><${Icon} n="x" /> Убрать</button>
      </div>
    </div>`;
}

// «Ещё»: разделы, которые появляются по касанию чипа (или уже заполнены)
function More({ items }) {
  const left = items.filter(x => !x.on);
  if (!left.length) return null;
  return html`
    <div class="field"><span class="field-l">Добавить ещё</span>
      <div class="chips">${left.map(x => html`<button key=${x.k} class="chip" onClick=${x.add}><${Icon} n=${x.icon} />${x.label}</button>`)}</div>
    </div>`;
}

function SkillSheet({ kind = 'skills', gid, iid, isNew, depth }) {
  const h = hero();
  const where = useCleanNew(kind, isNew, gid, iid);
  const [g0, setG] = useState(gid);
  const [shown, setShown] = useState({});
  where.current.gid = g0;
  const it = h && findI(h, kind, g0, iid);
  const nameRef = useRef(null);
  const tagRef = useRef(null);
  const [tagIn, setTagIn] = useState('');
  const plusRef = useRef(null);   // «+» у значения: помним, каким оно было, пока шагаем через ноль
  if (it && plusRef.current === null) plusRef.current = hasPlus(it.value);
  useAutoFocus(nameRef, !!isNew);
  if (!it) return html`<${Frame} title="Навык" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const o = listOpts(h, kind);
  const get = hh => findI(hh, kind, g0, iid);
  const set = (k, v) => change(hh => { get(hh)[k] = v; });
  const del = () => { rowDel(kind, { id: g0 }, it, kind === 'skills' ? 'Навык' : 'Запись')(); closeSheet(); };
  const copy = () => { const nid = copyItem(kind, g0, iid); closeSheet(); setTimeout(() => openSheet('skill', { kind, gid: g0, iid: nid }), 260); };
  const tracks = allTracks(h);
  // шкала цены по умолчанию: та, что в группе, иначе первая не «Здоровье»
  const grp = findG(h, kind, g0);
  const defT = (findTrack(h, grp && grp.track) || tracks.find(x => x.t.kind !== 'health') || tracks[0] || { t: { id: '' } }).t.id;
  const show = k => () => setShown({ ...shown, [k]: true });
  const lv = heroLevel(h);
  const allTags = [...new Set(groupsOf(h, kind).flatMap(g => g.items.flatMap(x => x.tags || [])))];
  const addTag = t => { t = t.trim().slice(0, 24); if (!t) return; change(hh => { const x = get(hh); if (!x.tags.includes(t) && x.tags.length < 8) x.tags.push(t); }); setTagIn(''); };
  const togTag = t => change(hh => { const x = get(hh); x.tags = x.tags.includes(t) ? x.tags.filter(y => y !== t) : [...x.tags, t].slice(0, 8); });
  const m1 = markName(o, 1), m2 = markName(o, 2);
  const onCost = !!it.cost || shown.cost, onUses = !!it.uses, onLvl = !!it.lvl || it.off || shown.lvl, onTags = it.tags.length > 0 || shown.tags;
  return html`
    <${Frame} title=${isNew ? txt(kind).newT : (it.name || txt(kind).add)} depth=${depth}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button><button class="btn ghost" onClick=${copy}><${Icon} n="copy" /> Копия</button>` : html`<button class="btn ghost" disabled=${!it.name.trim()} onClick=${() => addItemTo(kind, g0)}><${Icon} n="plus" /> Ещё</button>`}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <input ref=${nameRef} class="inp" value=${it.name} maxLength="80" placeholder=${kind === 'skills' ? 'Например, Скрытность' : 'Название'} onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <div class="field"><span class="field-l">Значение</span>
        <${Stepper} big value=${it.value} onStep=${d => set('value', stepValue(get(hero()).value, d, plusRef.current))}>
          <input class="inp step-in" value=${it.value} maxLength="20" placeholder="+0" aria-label="Значение"
            onInput=${e => { plusRef.current = nextPlus(plusRef.current, e.currentTarget.value); set('value', e.currentTarget.value); }} />
        <//>
      </div>
      <div class="field"><span class="field-l">${m1 || m2 ? 'Отметка' : 'Отметка (например, владение и экспертиза)'}</span>
        <${Segmented} value=${it.mark} options=${[[0, 'Нет'], [1, m1 ? `${o.sym} ${m1}` : o.sym], [2, m2 ? `${o.sym}${o.sym} ${m2}` : o.sym + o.sym]]} onChange=${v => set('mark', v)} />
      </div>
      <${GroupPicker} kind=${kind} gid=${g0} onPick=${to => { moveToGroup(kind, g0, iid, to); setG(to); }} />
      <${Field} label="Описание">
        <${AutoText} value=${it.note} rows="3" placeholder="Что даёт, когда применять, урон, дистанция…" onInput=${v => set('note', v)} />
      <//>
      <${Params} get=${get} list=${it.params} label="Свои поля" suggest=${SKILL_SUGGEST} />
      ${onCost ? html`
        <div class="field cost-edit"><span class="field-l">Цена</span>
          <div class="ue-row">
            <span class="ue-l">Сколько</span>
            <${Stepper} value=${it.cost ? it.cost.n : 0} onStep=${d => change(hh => { const x = get(hh); const n = Math.max(0, Math.min(999, (x.cost ? x.cost.n : 0) + d)); x.cost = n > 0 ? { n, t: x.cost ? x.cost.t : defT } : null; })} />
          </div>
          ${tracks.length ? html`
            <span class="field-l sub">Из шкалы</span>
            <div class="chips">
              ${tracks.map(({ t }) => html`<button key=${t.id} class=${'chip' + (it.cost && it.cost.t === t.id ? ' on' : '')} aria-pressed=${it.cost && it.cost.t === t.id ? 'true' : 'false'}
                onClick=${() => change(hh => { const x = get(hh); x.cost = { n: x.cost ? x.cost.n : 1, t: t.id }; })}>${trackName(t)}</button>`)}
              <button class=${'chip' + (it.cost && !it.cost.t ? ' on' : '')} onClick=${() => change(hh => { const x = get(hh); x.cost = { n: x.cost ? x.cost.n : 1, t: '' }; })}>Без шкалы</button>
            </div>
            <p class="field-note">Кнопка «⚡ ${it.cost ? it.cost.n : 1}» в строке списывает цену со шкалы. Отменить — в тосте или ↶.</p>`
          : html`<p class="field-note">Шкал на экране «Герой» пока нет: цена будет просто подписью. Добавь шкалу (Энергия, Мана) — и кнопка в строке начнёт списывать.</p>`}
        </div>` : null}
      ${onUses ? html`<${UsesEdit} u=${it.uses} set=${fn => change(hh => { const x = get(hh); if (fn === null) x.uses = null; else fn(x.uses); })} label="Заряды (сколько раз можно)" />` : null}
      ${onLvl ? html`
        <div class="field lvl-edit"><span class="field-l">Доступен с уровня</span>
          <${Stepper} value=${it.lvl || '—'} onStep=${d => set('lvl', Math.max(0, Math.min(99, it.lvl + d)))} />
          <p class="field-note">${lv === null ? 'В профиле нет строки «Уровень» — навык открыт. Можно закрыть вручную.' : `Уровень героя ${lv}${it.lvl ? (lv < it.lvl ? ' — пока закрыт' : ' — открыт') : ''}.`}</p>
          <${Toggle} on=${it.off} label="Не изучено" hint="Закрыт, пока не снимешь" onChange=${v => set('off', v)} />
        </div>` : null}
      ${onTags ? html`
        <div class="field tags-edit"><span class="field-l">Метки</span>
          <div class="chips">
            ${[...new Set([...allTags, ...it.tags])].map(t => html`<button key=${t} class=${'chip' + (it.tags.includes(t) ? ' on' : '')} aria-pressed=${it.tags.includes(t) ? 'true' : 'false'} onClick=${() => togTag(t)}>${t}</button>`)}
          </div>
          <form class="inp-row" onSubmit=${e => { e.preventDefault(); addTag(tagIn); }}>
            <input ref=${tagRef} class="inp" value=${tagIn} maxLength="24" placeholder="Новая метка: Действие, Реакция…" enterkeyhint="done" aria-label="Новая метка" onInput=${e => setTagIn(e.currentTarget.value)} />
            <button class="chip accent" type="submit" disabled=${!tagIn.trim()}><${Icon} n="plus" />Метка</button>
          </form>
          <p class="field-note">Метки — фильтр над списком: «Все · Действие · Реакция».</p>
        </div>` : null}
      <${More} items=${[
        { k: 'cost', on: onCost, icon: 'zap', label: 'Цена', add: () => { change(hh => { const x = get(hh); if (!x.cost) x.cost = { n: 1, t: defT }; }); show('cost')(); } },
        { k: 'uses', on: onUses, icon: 'refresh-cw', label: 'Заряды', add: () => change(hh => { const x = get(hh); if (!x.uses) x.uses = newUses(); }) },
        { k: 'lvl', on: onLvl, icon: 'lock', label: 'С уровня', add: show('lvl') },
        { k: 'tags', on: onTags, icon: 'tag', label: 'Метки', add: () => { show('tags')(); setTimeout(() => tagRef.current && tagRef.current.focus(), 60); } },
      ]} />
      <${ColorPick} label="Цвет записи" value=${it.color} none="Как у группы" onChange=${v => set('color', v)} />
    <//>`;
}
registerSheet('skill', SkillSheet);

// ---------- группа ----------
const SORTS = {
  skills: [['name', 'По названию'], ['value', 'По числу'], ['mark', 'Отмеченные сверху']],
  bag: [['name', 'По названию'], ['value', 'По количеству'], ['worn', 'Надетое сверху'], ['zero', 'Закончившиеся вниз']],
};
function sortGroup(kind, gid, how) {
  change(hh => {
    const g = findG(hh, kind, gid);
    const idx = new Map(g.items.map((x, i) => [x.id, i]));
    const f = how === 'name' ? (a, b) => (!a.name.trim() - !b.name.trim()) || a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' })
      : how === 'value' ? (kind === 'bag' ? (a, b) => b.qty - a.qty : (a, b) => (paramNum(b.value) ?? -Infinity) - (paramNum(a.value) ?? -Infinity))
      : how === 'mark' ? (a, b) => b.mark - a.mark
      : how === 'worn' ? (a, b) => b.worn - a.worn
      : (a, b) => (a.qty === 0) - (b.qty === 0);
    g.items.sort((a, b) => f(a, b) || idx.get(a.id) - idx.get(b.id));
  }, 'Группа упорядочена');
}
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
  const setG = (k, v) => change(hh => { findG(hh, kind, gid)[k] = v; });
  const tracks = kind !== 'bag' ? allTracks(h) : [];
  const o = listOpts(h, kind);
  return html`
    <${Frame} title=${isNew ? 'Новая группа' : 'Группа'} depth=${depth} foot=${html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <form onSubmit=${e => { e.preventDefault(); closeSheet(); }}>
        <${Field} label="Название">
          <input ref=${ref} class="inp" value=${g.name} maxLength="60" placeholder=${txt(kind).groupPh} enterkeyhint="done"
            onInput=${e => setG('name', e.currentTarget.value)} />
        <//>
      </form>
      ${g.items.length > 1 ? html`
        <div class="field"><span class="field-l">Упорядочить один раз</span>
          <div class="chips">${SORTS[optsKind(kind)].map(([k, l]) => html`<button key=${k} class="chip" onClick=${() => { buzz(); sortGroup(kind, gid, k); }}><${Icon} n="arrow-down" />${l}</button>`)}</div>
          <p class="field-note">Записи встанут в новом порядке, дальше переставляй как хочешь. Отменить — ↶.</p>
        </div>` : null}
      ${kind !== 'bag' && tracks.length ? html`
        <div class="field"><span class="field-l">Шкала в группе</span>
          <div class="chips">
            <button class=${'chip' + (!g.track ? ' on' : '')} onClick=${() => setG('track', '')}>Нет</button>
            ${tracks.map(({ t }) => html`<button key=${t.id} class=${'chip' + (g.track === t.id ? ' on' : '')} aria-pressed=${g.track === t.id ? 'true' : 'false'} onClick=${() => setG('track', t.id)}>${trackName(t)}</button>`)}
          </div>
          <p class="field-note">Шкала с экрана «Герой» (Энергия, Мана) первой строкой группы: видно, сколько осталось, и «−»/«+» под рукой.</p>
        </div>` : null}
      ${kind === 'bag' ? html`<${Toggle} on=${g.nosum} label="Не считать в общий итог" hint=${o.sum.trim() ? `Итог «${o.sum.trim()}» без этой группы: сумка хранения, конь, сундук` : 'Пригодится, когда включишь итог по параметру в виде вкладки'} onChange=${v => setG('nosum', v)} />` : null}
      <${ColorPick} label="Цвет группы" value=${g.color} onChange=${v => setG('color', v)} hint="Заголовок и карточка группы. У записи может быть свой цвет." />
      <p class="hint">Переставить или удалить группу можно в режиме правки (карандаш сверху).</p>
    <//>`;
}
registerSheet('group', GroupSheet);

// ---------- вид вкладки (1.5.0): всё по выбору, по умолчанию как было ----------
function ListCfg({ kind, depth }) {
  const h = hero();
  if (!h) return null;
  const o = listOpts(h, kind);
  const bag = kind === 'bag';
  const set = (k, v) => change(hh => { const all = hh.opts || (hh.opts = {}); const x = all[kind] || (all[kind] = {}); x[k] = v; });
  const names = bag ? [...new Set(h.bag.groups.flatMap(g => g.items.flatMap(it => it.params.filter(p => paramNum(p.v) !== null).map(p => p.k.trim()))).filter(Boolean))].slice(0, 8) : [];
  const reset = () => change(hh => { if (hh.opts) delete hh.opts[kind]; }, 'Вид вкладки сброшен');
  return html`
    <${Frame} title="Вид вкладки" sub=${bag ? 'Сумка' : kind === 'skills' ? 'Навыки' : (listOf(h, kind) || {}).name || 'Список'} depth=${depth}
      foot=${html`<button class="btn ghost" onClick=${reset}><${Icon} n="rotate-ccw" /> Как было</button><button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <div class="menu-cap">Строки</div>
      <div class="field"><span class="field-l">Вторая строка</span>
        <${Segmented} value=${o.sub} options=${[['auto', bag ? 'Параметры' : 'Поля'], ['note', 'Описание'], ['none', 'Ничего']]} onChange=${v => set('sub', v)} />
        <p class="field-note">${bag ? 'Параметры — а если их нет, начало описания.' : 'Свои поля — а если их нет, начало описания.'}</p>
      </div>
      <div class="field"><span class="field-l">Касание строки</span>
        <${Segmented} value=${o.tap} options=${[['open', 'Открыть правку'], ['expand', 'Развернуть']]} onChange=${v => set('tap', v)} />
        <p class="field-note">«Развернуть» показывает описание целиком прямо в списке, правка — кнопкой «Изменить».</p>
      </div>
      <div class="field"><span class="field-l">Порядок показа</span>
        <${Segmented} cls="seg-wrap" value=${o.sort} options=${[['', 'Свой'], ['name', 'А→Я'], ['value', bag ? 'Больше' : 'Число'], bag ? ['worn', 'Надетое'] : ['mark', 'Отмеченные']]} onChange=${v => set('sort', v)} />
        <p class="field-note">Только показ: свой порядок хранится, в правке ✎ виден он.</p>
      </div>
      ${bag ? html`
        <div class="menu-cap">Количество</div>
        <div class="field"><span class="field-l">Как писать</span>
          <${Segmented} value=${o.qty} options=${[['big', 'Крупно: 5'], ['small', 'Мелко: ×5']]} onChange=${v => set('qty', v)} />
        </div>
        <${Toggle} on=${o.one} label="Писать и «1»" hint="Иначе у штучных вещей числа нет" onChange=${v => set('one', v)} />
        <${Toggle} on=${o.pm} label="«−» и «+» в каждой строке" hint="Стрелы, зелья, факелы — без шторки. У предмета можно своё" onChange=${v => set('pm', v)} />
        <div class="field"><span class="field-l">Закончившиеся (0)</span>
          <${Segmented} value=${o.zero} options=${[['keep', 'На месте'], ['end', 'В конце'], ['hide', 'Скрыть']]} onChange=${v => set('zero', v)} />
        </div>
        <div class="menu-cap">Итог</div>
        <div class="field"><span class="field-l">Складывать параметр</span>
          <input class="inp" value=${o.sum} maxLength="30" placeholder="Например, Вес или Слоты" aria-label="Параметр для итога" onInput=${e => set('sum', e.currentTarget.value)} />
          <div class="chips">
            <button class=${'chip' + (!o.sum.trim() ? ' on' : '')} onClick=${() => set('sum', '')}>Нет</button>
            ${names.map(n => html`<button key=${n} class=${'chip' + (o.sum.trim().toLowerCase() === n.toLowerCase() ? ' on' : '')} onClick=${() => set('sum', n)}>${n}</button>`)}
          </div>
          <p class="field-note">Число из параметра × количество. В заголовке группы — её итог, над сумкой — общий.</p>
        </div>
        ${o.sum.trim() ? html`
          <div class="field"><span class="field-l">Предел (0 — без предела)</span>
            <${Stepper} value=${o.cap} onStep=${d => set('cap', Math.max(0, o.cap + d * (o.cap >= 100 ? 10 : 1)))}>
              <input class="inp step-in num" inputmode="numeric" value=${o.cap} aria-label="Предел" onInput=${e => set('cap', Math.max(0, parseInt(e.currentTarget.value.replace(/\D/g, '') || '0', 10)))} />
            <//>
          </div>` : null}` : html`
        <div class="menu-cap">Отметки и закрытые</div>
        <div class="field"><span class="field-l">Знак отметки</span>
          <${Segmented} value=${o.sym} options=${['◆', '●', '★', '✓', '✦'].map(x => [x, x])} onChange=${v => set('sym', v)} />
        </div>
        <div class="field two-in"><span class="field-l">Свои подписи</span>
          <input class="inp" value=${o.m1} maxLength="20" placeholder=${o.sym + ' Владение'} aria-label="Подпись одной отметки" onInput=${e => set('m1', e.currentTarget.value)} />
          <input class="inp" value=${o.m2} maxLength="20" placeholder=${o.sym + o.sym + ' Экспертиза'} aria-label="Подпись двух отметок" onInput=${e => set('m2', e.currentTarget.value)} />
        </div>
        <div class="field"><span class="field-l">Закрытые (с уровня, не изучено)</span>
          <${Segmented} value=${o.locked} options=${[['dim', 'Тусклые'], ['end', 'В конце'], ['hide', 'Скрыть']]} onChange=${v => set('locked', v)} />
        </div>
        <${Toggle} on=${o.filter} label="Ряд меток сверху" hint="Фильтр «Все · Действие · Реакция», если у записей есть метки" onChange=${v => set('filter', v)} />`}
      <div class="menu-cap">Заряды</div>
      <div class="field"><span class="field-l">Как показывать</span>
        <${Segmented} value=${o.uses} options=${[['auto', 'Авто'], ['pips', 'Кружки'], ['num', 'Число']]} onChange=${v => set('uses', v)} />
        <p class="field-note">Авто: кружки, если зарядов не больше 10.</p>
      </div>
    <//>`;
}
registerSheet('list-cfg', ListCfg);

// ---------- сумка ----------
export function BagPane() {
  const h = hero();
  const empty = !h.bag.groups.length;
  return html`
    <div class="pane-in">
      <${CfgBtn} kind="bag" />
      <${Wallet} />
      ${empty ? html`<${Empty} icon="backpack" title="Сумка пуста"
        text="Добавляй любые предметы: название, количество, описание и свои параметры — вес, урон, заряды.">
        <button class="btn primary" onClick=${() => addItemTo('bag')}><${Icon} n="plus" /> Предмет</button>
        <button class="btn" onClick=${() => addGroup('bag')}><${Icon} n="folder-plus" /> Группа</button>
      <//>` : html`<${GroupedList} kind="bag" Row=${ItemRow} />`}
    </div>`;
}
function ItemRow({ it, g, edit, onDrop, onCross, o }) {
  const sub = o.sub === 'none' ? '' : o.sub === 'note' ? firstLine(it.note) : paramsLine(it.params) || firstLine(it.note);
  const pm = !edit && (it.pm === null ? o.pm : it.pm);
  const opened = o.tap === 'expand' && !edit && S.ui.opened[it.id];
  const open = () => openSheet('item', { gid: g.id, iid: it.id });
  const tapMain = () => (o.tap === 'expand' && !edit ? (S.ui.opened[it.id] = !S.ui.opened[it.id], emit()) : open());
  const qShow = pm ? false : it.qty !== 1 || o.one;
  const step = d => change(hh => { const x = findI(hh, 'bag', g.id, it.id); if (x) x.qty = Math.max(0, x.qty + d); });
  const setCh = v => change(hh => { const x = findI(hh, 'bag', g.id, it.id); if (x && x.ch) x.ch.cur = v; });
  const wide = !edit && !!it.ch && usesW(it.ch, o.uses) + (pm ? 116 : 0) > WIDE;
  const acts = !edit && (pm || it.ch) ? html`
    ${it.ch ? html`<${Uses} u=${it.ch} view=${o.uses} label=${(it.name || 'Предмет') + ', заряды'} onSet=${setCh} />` : null}
    ${pm ? html`<div class="mini-step qty-step" role="group" aria-label=${'Количество: ' + (it.name || 'предмет')}>
      <${HoldBtn} icon="minus" label=${'Меньше: ' + (it.name || 'предмет')} cls="ms-b" disabled=${it.qty <= 0} onStep=${() => step(-1)} />
      <span class=${'qty-v num' + (it.qty === 0 ? ' zero' : '')}>${it.qty}</span>
      <${HoldBtn} icon="plus" label=${'Больше: ' + (it.name || 'предмет')} cls="ms-b" onStep=${() => step(1)} />
    </div>` : null}` : null;
  return html`
    <div class=${'row' + (it.qty === 0 ? ' gone' : '') + (wide ? ' wrap' : '') + (opened ? ' open' : '') + tn(it.color)} data-dg>
      ${edit ? html`<${Grip} onDrop=${onDrop} cross=${onCross ? to => onCross(it.id, to[0], to[1]) : null} />` : null}
      <button class="row-main" aria-expanded=${o.tap === 'expand' && !edit ? (opened ? 'true' : 'false') : undefined} onClick=${tapMain}>
        <span class="row-tx">
          <span class="row-t">${it.name || 'Без названия'}
            ${it.worn ? html`<span class="badge">Надето</span>` : null}</span>
          ${sub && !opened ? html`<span class="row-s">${sub}</span>` : null}
        </span>
        ${qShow ? o.qty === 'small' ? html`<span class="row-q num">×${it.qty}</span>` : html`<span class=${'row-qb num' + (it.qty === 0 ? ' zero' : '')} aria-label=${'Количество ' + it.qty}>${it.qty}</span>` : null}
      </button>
      ${acts && !wide ? html`<div class="row-acts">${acts}</div>` : null}
      ${edit ? html`<button class="icon-btn danger sm" aria-label="Удалить" onClick=${rowDel('bag', g, it, 'Предмет')}><${Icon} n="x" /></button>` : null}
      ${acts && wide ? html`<div class="row-acts wide">${acts}</div>` : null}
      ${opened ? html`<${RowMore} it=${it} o=${o} onEdit=${open} />` : null}
    </div>`;
}

function ItemSheet({ gid, iid, isNew, depth }) {
  const h = hero();
  const where = useCleanNew('bag', isNew, gid, iid);
  const [g0, setG] = useState(gid);
  where.current.gid = g0;
  const it = h && findI(h, 'bag', g0, iid);
  const nameRef = useRef(null);
  useAutoFocus(nameRef, !!isNew);
  if (!it) return html`<${Frame} title="Предмет" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const get = hh => findI(hh, 'bag', g0, iid);
  const set = (k, v) => change(hh => { get(hh)[k] = v; });
  const del = () => { rowDel('bag', { id: g0 }, it, 'Предмет')(); closeSheet(); };
  const copy = () => { const nid = copyItem('bag', g0, iid); closeSheet(); setTimeout(() => openSheet('item', { gid: g0, iid: nid }), 260); };
  return html`
    <${Frame} title=${isNew ? 'Новый предмет' : (it.name || 'Предмет')} depth=${depth}
      foot=${html`${!isNew ? html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button><button class="btn ghost" onClick=${copy}><${Icon} n="copy" /> Копия</button>` : html`<button class="btn ghost" disabled=${!it.name.trim()} onClick=${() => addItemTo('bag', g0)}><${Icon} n="plus" /> Ещё</button>`}<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название">
        <input ref=${nameRef} class="inp" value=${it.name} maxLength="80" placeholder="Например, Зелье лечения" onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <div class="field"><span class="field-l">Количество</span>
        <${Stepper} big value=${it.qty} onStep=${d => set('qty', Math.max(0, get(hero()).qty + d))}>
          <input class="inp step-in num" inputmode="numeric" value=${it.qty} aria-label="Количество"
            onInput=${e => set('qty', Math.max(0, parseInt(e.currentTarget.value.replace(/\D/g, '') || '0', 10)))} />
        <//>
      </div>
      <div class="toggles">
        <button class=${'tgl' + (it.worn ? ' on' : '')} aria-pressed=${it.worn ? 'true' : 'false'} onClick=${() => { buzz(); set('worn', !it.worn); }}><${Icon} n="shield" /> Надето</button>
        ${isNew ? null : html`<button class="tgl" onClick=${() => pushPage('item-gear', { gid: g0, iid })}><${Icon} n="shirt" /> В снаряжение</button>`}
        ${!isNew && it.qty > 1 ? html`<button class="tgl" onClick=${() => pushPage('item-split', { gid: g0, iid })}><${Icon} n="layers" /> Разделить</button>` : null}
      </div>
      <${Field} label="Описание">
        <${AutoText} value=${it.note} rows="3" placeholder="Как выглядит, что делает, откуда взялся…" onInput=${v => set('note', v)} />
      <//>
      <${Params} get=${get} list=${it.params} suggest=${PARAM_SUGGEST} />
      ${it.ch ? html`<${UsesEdit} u=${it.ch} set=${fn => change(hh => { const x = get(hh); if (fn === null) x.ch = null; else fn(x.ch); })} label="Заряды (кружки в строке)" />` : null}
      <div class="field"><span class="field-l">«−» и «+» в строке</span>
        <${Segmented} value=${it.pm === null ? 'tab' : it.pm ? 'on' : 'off'} options=${[['tab', 'Как во вкладке'], ['on', 'Да'], ['off', 'Нет']]} onChange=${v => set('pm', v === 'tab' ? null : v === 'on')} />
      </div>
      <${More} items=${[{ k: 'ch', on: !!it.ch, icon: 'refresh-cw', label: 'Заряды кружками', add: () => change(hh => { const x = get(hh); if (!x.ch) x.ch = newUses(); }) }]} />
      <${GroupPicker} kind="bag" gid=${g0} onPick=${to => { moveToGroup('bag', g0, iid, to); setG(to); }} />
      <${ColorPick} label="Цвет предмета" value=${it.color} none="Как у группы" onChange=${v => set('color', v)} />
    <//>`;
}
registerSheet('item', ItemSheet);

// Разделить стопку: сколько и куда. В той же группе — новая строка под этой; в другой — сложится с вещью того же названия.
function ItemSplit({ gid, iid, depth }) {
  const h = hero();
  const it = h && findI(h, 'bag', gid, iid);
  const [n, setN] = useState(1);
  const [to, setTo] = useState(gid);
  if (!it || it.qty < 2) return html`<${Frame} title="Разделить" depth=${depth}><${Empty} title="Делить нечего" /><//>`;
  const k = Math.max(1, Math.min(it.qty - 1, n));
  const go = () => {
    change(hh => {
      const src = findI(hh, 'bag', gid, iid), dst = findG(hh, 'bag', to);
      if (!src || !dst || src.qty < 2) return;
      src.qty -= k;
      const same = to !== gid && dst.items.find(x => x.id !== iid && norm(x.name.trim()) === norm(src.name.trim()) && !x.ch);
      if (same) { same.qty += k; return; }
      const x = JSON.parse(JSON.stringify(src));
      x.id = uid(); x.qty = k; x.worn = false; x.params.forEach(p => { p.id = uid(); });
      if (to === gid) dst.items.splice(dst.items.findIndex(y => y.id === iid) + 1, 0, x); else dst.items.push(x);
      dst.open = true;
    }, `«${it.name || 'Предмет'}»: отделено ${k}`);
    buzz(14);
    closeSheet();
  };
  return html`
    <${Frame} title="Разделить" sub=${`${it.name || 'Предмет'}: ${it.qty}`} depth=${depth}
      foot=${html`<button class="btn primary grow" onClick=${go}><${Icon} n="layers" /> Отделить ${k}</button>`}>
      <div class="field"><span class="field-l">Сколько отделить</span>
        <${Stepper} big value=${k} onStep=${d => setN(Math.max(1, Math.min(it.qty - 1, k + d)))} />
        <p class="field-note">Останется ${it.qty - k}.</p>
      </div>
      <${GroupPicker} kind="bag" gid=${to} label="Куда" onPick=${setTo} />
      ${groupsOf(h, 'bag').length < 2 ? html`<p class="field-note">Отделённое встанет отдельной строкой под этой.</p>` : null}
    <//>`;
}
registerSheet('item-split', ItemSplit);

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
