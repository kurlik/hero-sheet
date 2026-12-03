// Снаряжение: свои блоки («Броня», «Оружие»…) со слотами («Голова», «Нагрудник»…).
// Слот — что там сейчас, короткая метка справа, заметка; можно взять предмет из сумки.
import { html, useState, useRef, useEffect } from './vendor/preact-htm.js';
import { hero, change, openSheet, pushPage, backPage, closeSheet, buzz, toast } from './store.js';
import {
  Icon, Frame, Field, AutoText, Empty, Grip, ColorPick, moveIn, registerSheet, primeKeyboard, useAutoFocus, useWidth, remPx, tileCols,
} from './ui.js';
import { newSlot, tn, listOpts } from './model.js';

const findBlock = (h, bid) => h.blocks.find(b => b.id === bid);
const findSlot = (h, bid, sid) => { const b = findBlock(h, bid); return b && b.items ? b.items.find(x => x.id === sid) : null; };
// Предмет сумки, на который ссылается слот
export function bagItem(h, ref) {
  if (!ref) return null;
  for (const g of h.bag.groups) for (const it of g.items) if (it.id === ref) return { g, it };
  return null;
}
const slotValue = (h, s) => { const r = bagItem(h, s.ref); return (r && r.it.name.trim()) || s.value.trim(); };
// Количество предмета из сумки в слоте (1.5.0): «Стрелы ×18»; «1» — только если во вкладке «Сумка» так выбрано
const slotQty = (h, s) => { const r = bagItem(h, s.ref); return r && (r.it.qty !== 1 || listOpts(h, 'bag').one) ? html`<span class=${'gear-q num' + (r.it.qty === 0 ? ' zero' : '')}>×${r.it.qty}</span>` : null; };

// Подсказки слотов — только подсказки, лист остаётся пустым, пока игрок сам не выберет
const SLOTS = {
  armor: ['Голова', 'Шея', 'Плечи', 'Нагрудник', 'Плащ', 'Наручи', 'Перчатки', 'Пояс', 'Поножи', 'Обувь', 'Щит'],
  weapon: ['Правая рука', 'Левая рука', 'Двуручное', 'Дальнобойное', 'Метательное', 'Запасное'],
  jewel: ['Амулет', 'Кольцо', 'Второе кольцо', 'Серьги', 'Браслет', 'Талисман'],
  other: ['Колчан', 'Фокус', 'Инструменты', 'Ездовое животное', 'Фамильяр'],
};
const TITLES = ['Броня', 'Оружие', 'Украшения', 'Магические предметы', 'Снаряжение'];
function slotIdeas(title) {
  const t = (title || '').toLowerCase();
  if (/оруж|weapon/.test(t)) return [...SLOTS.weapon, ...SLOTS.other];
  if (/украш|кольц|амулет|бижут|магич/.test(t)) return [...SLOTS.jewel, ...SLOTS.other];
  if (/брон|доспех|armor|одежд/.test(t)) return SLOTS.armor;
  return [...SLOTS.armor, ...SLOTS.weapon.slice(0, 3), ...SLOTS.jewel.slice(0, 3), ...SLOTS.other];
}

export function addSlot(bid) {
  primeKeyboard();
  openSheet('gear-setup', { bid, focus: 'slot' });
}

// ---------- блок на экране ----------
// Виды: «Строки» (слот слева, что надето справа), «Столбик» (слот над значением — для узкого блока), «Плитки»
export function GearBody({ b, edit }) {
  const h = hero();
  const ref = useRef(null);
  const w = useWidth(ref);
  const rem = remPx();
  const view = b.view && b.view !== 'auto' ? b.view : w && w < rem * 15 ? 'stack' : 'list';
  const onDrop = (from, to) => change(hh => moveIn(findBlock(hh, b.id).items, from, to));
  const rm = s => change(hh => { const bb = findBlock(hh, b.id); bb.items = bb.items.filter(x => x.id !== s.id); }, `Слот «${s.name || 'без названия'}» удалён`);
  const open = s => openSheet('slot', { bid: b.id, sid: s.id });
  if (!b.items.length) {
    return html`<div class="vw" ref=${ref}><button class="blk-empty" onClick=${() => addSlot(b.id)}><${Icon} n="plus" /> Добавить слоты</button></div>`;
  }
  if (view === 'tiles') {
    return html`
      <div class="vw" ref=${ref}>
        <div class="tiles gear-tiles" style=${'--cols:' + tileCols(w || 320, rem)}>
          ${b.items.map(s => {
            const v = slotValue(h, s);
            return html`
            <div class="tile-cell" data-dg key=${s.id}>
              <button class=${'tile gear-tile' + (v ? '' : ' unset') + tn(s.color)} onClick=${() => open(s)} aria-label=${`${s.name || 'Слот'}: ${v || 'пусто'}`}>
                <span class="tile-l">${s.name || 'Слот'}</span>
                <span class="gt-v">${v || 'пусто'}${slotQty(h, s)}</span>
                ${s.sub ? html`<span class="tile-s">${s.sub}</span>` : null}
              </button>
              ${edit ? html`<div class="tile-edit"><${Grip} onDrop=${onDrop} grid=${true} /><button class="icon-btn danger sm" aria-label="Удалить слот" onClick=${() => rm(s)}><${Icon} n="x" /></button></div>` : null}
            </div>`;
          })}
        </div>
      </div>`;
  }
  return html`
    <div class="vw" ref=${ref}>
      <div class=${'list-card gear-list ' + view}>
        ${b.items.map(s => {
          const v = slotValue(h, s);
          return html`
          <div class=${'row gear-row' + tn(s.color)} data-dg key=${s.id}>
            <button class="row-main" onClick=${() => open(s)} aria-label=${`${s.name || 'Слот'}: ${v || 'пусто'}`}>
              <span class="gear-k">${s.name || 'Слот'}</span>
              <span class=${'gear-v' + (v ? '' : ' unset')}>${s.ref && bagItem(h, s.ref) ? html`<${Icon} n="backpack" cls="gear-ref" />` : null}${v || 'пусто'}${slotQty(h, s)}</span>
              ${s.sub ? html`<span class="gear-s">${s.sub}</span>` : null}
            </button>
            ${edit ? html`<div class="tile-edit row-edit"><${Grip} onDrop=${onDrop} /><button class="icon-btn danger sm" aria-label="Удалить слот" onClick=${() => rm(s)}><${Icon} n="x" /></button></div>` : null}
          </div>`;
        })}
      </div>
    </div>`;
}

// ---------- настройка блока: название и слоты ----------
function GearSetup({ bid, isNew, focus, depth }) {
  const h = hero();
  const b = h && findBlock(h, bid);
  const [v, setV] = useState('');
  const titleRef = useRef(null);
  const slotRef = useRef(null);
  useAutoFocus(titleRef, !!isNew);
  useAutoFocus(slotRef, focus === 'slot' && !isNew);
  useEffect(() => () => {
    // без названия блок зовётся «Снаряжение»
    const hh = hero(); const bb = hh && findBlock(hh, bid);
    if (bb && !bb.title.trim()) change(x => { findBlock(x, bid).title = 'Снаряжение'; });
  }, []);
  if (!b) return html`<${Frame} title="Снаряжение" depth=${depth}><${Empty} title="Блок удалён" /><//>`;
  const add = name => {
    name = name.trim().slice(0, 40);
    if (!name) return;
    buzz();
    change(hh => findBlock(hh, bid).items.push(newSlot(name)));
    setV('');
  };
  const rm = s => change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== s.id); }, `Слот «${s.name || 'без названия'}» удалён`);
  const onDrop = (from, to) => change(hh => moveIn(findBlock(hh, bid).items, from, to));
  const used = new Set(b.items.map(s => s.name.trim().toLowerCase()));
  const q = v.trim().toLowerCase();
  const ideas = slotIdeas(b.title).filter(x => !used.has(x.toLowerCase()) && (!q || x.toLowerCase().startsWith(q)));
  return html`
    <${Frame} title=${isNew ? 'Новое снаряжение' : (b.title || 'Снаряжение')} sub=${isNew ? null : 'Слоты блока'} depth=${depth}
      foot=${html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Название блока">
        <input ref=${titleRef} class="inp" value=${b.title} maxLength="60" placeholder="Например, Броня" enterkeyhint="next"
          onInput=${e => change(hh => { findBlock(hh, bid).title = e.currentTarget.value; })} />
      <//>
      ${isNew || !b.title.trim() ? html`<div class="chips mt0">${TITLES.filter(t => t !== b.title).map(t => html`
        <button key=${t} class="chip" onClick=${() => { buzz(); change(hh => { findBlock(hh, bid).title = t; }); }}>${t}</button>`)}</div>` : null}
      <div class="field mt"><span class="field-l">Слоты</span>
        ${b.items.length ? html`
          <div class="list-card">
            ${b.items.map(s => html`
              <div class="row" data-dg key=${s.id}>
                <${Grip} onDrop=${onDrop} />
                <button class="row-main" onClick=${() => pushPage('slot', { bid, sid: s.id })}>
                  <span class="row-tx"><span class="row-t">${s.name || 'Без названия'}</span>
                    ${slotValue(h, s) ? html`<span class="row-s">${slotValue(h, s)}</span>` : null}</span>
                </button>
                <button class="icon-btn danger sm" aria-label=${'Удалить слот ' + s.name} onClick=${() => rm(s)}><${Icon} n="x" /></button>
              </div>`)}
          </div>` : html`<p class="field-note">Слот — место, куда что-то надето: голова, нагрудник, правая рука. Выбери из подсказок или впиши своё.</p>`}
      </div>
      <form class="inp-row" onSubmit=${e => { e.preventDefault(); add(v); }}>
        <input ref=${slotRef} class="inp" value=${v} maxLength="40" placeholder="Свой слот" enterkeyhint="done" aria-label="Новый слот" onInput=${e => setV(e.currentTarget.value)} />
        <button type="submit" class="btn" disabled=${!v.trim()}><${Icon} n="plus" /> Слот</button>
      </form>
      ${ideas.length ? html`<div class="chips">${ideas.map(x => html`<button key=${x} class="chip" onClick=${() => add(x)}><${Icon} n="plus" />${x}</button>`)}</div>` : null}
    <//>`;
}
registerSheet('gear-setup', GearSetup);

// ---------- слот ----------
function SlotSheet({ bid, sid, depth }) {
  const h = hero();
  const s = h && findSlot(h, bid, sid);
  const valRef = useRef(null);
  useAutoFocus(valRef, !!s && !s.value && !s.ref);
  if (!s) return html`<${Frame} title="Слот" depth=${depth}><${Empty} title="Уже удалено" /><//>`;
  const set = (k, v) => change(hh => { findSlot(hh, bid, sid)[k] = v; });
  const linked = bagItem(h, s.ref);
  const empty = !s.value.trim() && !s.ref && !s.sub && !s.note.trim();
  const takeOff = () => change(hh => {
    const x = findSlot(hh, bid, sid);
    const r = bagItem(hh, x.ref);
    if (r && !stillWorn(hh, x.ref, sid)) r.it.worn = false;
    x.value = ''; x.ref = ''; x.sub = ''; x.note = '';
  }, `${s.name || 'Слот'}: снято`);
  const del = () => { change(hh => { const bb = findBlock(hh, bid); bb.items = bb.items.filter(x => x.id !== sid); }, `Слот «${s.name || 'без названия'}» удалён`); closeSheet(); };
  return html`
    <${Frame} title=${s.name || 'Слот'} sub=${(findBlock(h, bid).title || 'Снаряжение')} depth=${depth}
      foot=${html`<button class="btn ghost danger" onClick=${del}><${Icon} n="trash-2" /> Удалить</button><button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <${Field} label="Что надето">
        <input ref=${valRef} class="inp" value=${linked ? linked.it.name : s.value} maxLength="120" placeholder="Например, Шлем стража" disabled=${!!linked}
          onInput=${e => set('value', e.currentTarget.value)} />
      <//>
      ${linked ? html`
        <div class="linked">
          <${Icon} n="backpack" /><span>Предмет из сумки: имя и описание берутся оттуда.</span>
          <button class="btn ghost sm" onClick=${() => change(hh => { const x = findSlot(hh, bid, sid); x.value = linked.it.name; x.ref = ''; })}>Отвязать</button>
        </div>` : null}
      <div class="sheet-links left">
        ${h.bag.groups.some(g => g.items.length) ? html`<button class="btn ghost" onClick=${() => pushPage('slot-pick', { bid, sid })}><${Icon} n="backpack" /> Из сумки</button>` : null}
        ${linked ? html`<button class="btn ghost" onClick=${() => pushPage('item', { gid: linked.g.id, iid: linked.it.id })}><${Icon} n="chevron-right" /> Открыть предмет</button>` : null}
        ${empty ? null : html`<button class="btn ghost" onClick=${takeOff}><${Icon} n="x" /> Снять</button>`}
      </div>
      <${Field} label="Коротко справа">
        <input class="inp" value=${s.sub} maxLength="24" placeholder="Например, КД +2 или 1к8" onInput=${e => set('sub', e.currentTarget.value)} />
      <//>
      <${Field} label="Заметка">
        <${AutoText} value=${s.note} placeholder="Свойства, заряды, откуда взялось…" onInput=${v => set('note', v)} />
      <//>
      <${Field} label="Название слота">
        <input class="inp" value=${s.name} maxLength="40" placeholder="Например, Голова" onInput=${e => set('name', e.currentTarget.value)} />
      <//>
      <${ColorPick} label="Цвет слота" value=${s.color} none="Как у блока" onChange=${v => set('color', v)} />
    <//>`;
}
registerSheet('slot', SlotSheet);
// Предмет ещё надет в другом слоте?
const stillWorn = (h, ref, exceptSid) => h.blocks.some(b => b.type === 'gear' && b.items.some(x => x.ref === ref && x.id !== exceptSid));

// Взять предмет из сумки в слот
function SlotPick({ bid, sid, depth }) {
  const h = hero();
  const s = h && findSlot(h, bid, sid);
  const [q, setQ] = useState('');
  if (!s) return html`<${Frame} title="Из сумки" depth=${depth}><${Empty} title="Слот удалён" /><//>`;
  const pick = (g, it) => {
    buzz();
    change(hh => {
      const x = findSlot(hh, bid, sid);
      const old = bagItem(hh, x.ref);
      if (old && old.it.id !== it.id && !stillWorn(hh, old.it.id, sid)) old.it.worn = false;
      x.ref = it.id; x.value = it.name;
      const r = bagItem(hh, it.id);
      if (r) r.it.worn = true;
    }, `${s.name || 'Слот'}: ${it.name || 'предмет'}`);
    backPage();
  };
  const all = [];
  h.bag.groups.forEach(g => g.items.forEach(it => all.push({ g, it })));
  const ql = q.trim().toLowerCase();
  const list = ql ? all.filter(x => x.it.name.toLowerCase().includes(ql)) : all;
  return html`
    <${Frame} title="Из сумки" sub=${'В слот «' + (s.name || 'Слот') + '»'} depth=${depth}>
      ${all.length > 8 ? html`<input class="inp mb-s" type="search" value=${q} placeholder="Найти предмет" onInput=${e => setQ(e.currentTarget.value)} />` : null}
      ${list.length ? html`
        <div class="list-card">
          ${list.map(({ g, it }) => html`
            <button class="row row-main" key=${it.id} onClick=${() => pick(g, it)}>
              <span class="row-tx"><span class="row-t">${it.name || 'Без названия'}${it.worn ? html`<span class="badge">Надето</span>` : null}</span>
                <span class="row-s">${g.name || 'Без группы'}</span></span>
              ${it.id === s.ref ? html`<${Icon} n="check" cls="pick-ok" />` : null}
            </button>`)}
        </div>` : html`<${Empty} title="Ничего не нашлось" />`}
    <//>`;
}
registerSheet('slot-pick', SlotPick);

// Из шторки предмета: надеть в слот
export function gearSlots(h) {
  const out = [];
  h.blocks.forEach(b => { if (b.type === 'gear') b.items.forEach(s => out.push({ b, s })); });
  return out;
}
function ItemToSlot({ gid, iid, depth }) {
  const h = hero();
  const g = h && h.bag.groups.find(x => x.id === gid);
  const it = g && g.items.find(x => x.id === iid);
  if (!it) return html`<${Frame} title="В снаряжение" depth=${depth}><${Empty} title="Предмет удалён" /><//>`;
  const slots = gearSlots(h);
  const put = (b, s) => {
    buzz();
    change(hh => {
      const x = findSlot(hh, b.id, s.id);
      const old = bagItem(hh, x.ref);
      if (old && old.it.id !== iid && !stillWorn(hh, old.it.id, s.id)) old.it.worn = false;
      x.ref = iid; x.value = it.name;
      const r = bagItem(hh, iid);
      if (r) r.it.worn = true;
    }, `${it.name || 'Предмет'} → ${s.name || 'слот'}`);
    backPage();
  };
  const byB = [];   // слоты по блокам: «Броня», «Оружие»…
  slots.forEach(({ b, s }) => { let g = byB.find(x => x.b === b); if (!g) byB.push(g = { b, items: [] }); g.items.push(s); });
  return html`
    <${Frame} title="В снаряжение" sub=${it.name || 'Предмет'} depth=${depth}>
      ${byB.length ? byB.map(({ b, items }) => html`
        <div class="field-l mt" key=${'h' + b.id}>${b.title || 'Снаряжение'}</div>
        <div class="list-card" key=${'l' + b.id}>
          ${items.map(s => {
            const v = slotValue(h, s);
            return html`<button key=${s.id} class="row row-main slot-pick" onClick=${() => put(b, s)}>
              <span class="row-tx"><span class="row-t">${s.name || 'Слот'}</span><span class="row-s">${v || 'пусто'}</span></span>
              ${s.ref === iid ? html`<${Icon} n="check" cls="pick-ok" />` : null}
            </button>`;
          })}
        </div>`) : html`<${Empty} icon="shield" title="Слотов пока нет" text="Добавь на экране «Герой» блок «Снаряжение» и в нём слоты: голова, нагрудник, правая рука…" />`}
    <//>`;
}
registerSheet('item-gear', ItemToSlot);
