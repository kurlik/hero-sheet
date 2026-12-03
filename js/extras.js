// Возможности по желанию: свои вкладки, лист текстом, экран «За столом», вставка списком, герой по образцу, кадр фото.
import { html, useState, useRef, useEffect, useMemo } from './vendor/preact-htm.js';
import { S, hero, change, openSheet, pushPage, backPage, closeSheet, buzz, toast, emit, addHero, switchHero } from './store.js';
import { Icon, Frame, Field, AutoText, Segmented, Empty, Grip, ColorPick, moveIn, registerSheet, primeKeyboard, useAutoFocus } from './ui.js';
import { uid, newList, newGroup, newSkill, newItem, newStat, newSlot, heroTabs, BASE_TABS, statView, pretty, normalizeHero, TRACK_KINDS, plural, BLOCK_TYPES, tn } from './model.js';
import { TracksBody, CondsBody, StatsBody, subtitle } from './hero.js';

// ---------- вкладки: порядок, названия, скрыть, свои списки ----------
const LIST_ICONS = ['scroll-text', 'sparkles', 'flame', 'book-open', 'swords', 'gem', 'star', 'feather', 'zap', 'skull', 'crown', 'droplet', 'flask-conical', 'list'];
function TabsSheet({ depth }) {
  const h = hero();
  const [name, setName] = useState('');
  const [pick, setPick] = useState('');   // у какой своей вкладки открыт выбор значка
  if (!h) return null;
  const tabs = heroTabs(h, true);
  const hidden = new Set(h.tabs.hidden);
  const base = Object.fromEntries(BASE_TABS.map(t => [t[0], t[1]]));
  const onDrop = (from, to) => change(hh => { const order = heroTabs(hh, true).map(t => t[0]); moveIn(order, from, to); hh.tabs.order = order; });
  const rename = (k, v) => change(hh => {
    if (k.startsWith('x:')) { const l = hh.lists.find(x => 'x:' + x.id === k); if (l) l.name = v; return; }
    if (v.trim() && v.trim() !== base[k]) hh.tabs.names[k] = v; else delete hh.tabs.names[k];
  });
  const toggle = k => { buzz(); change(hh => { const s = new Set(hh.tabs.hidden); if (s.has(k)) s.delete(k); else s.add(k); hh.tabs.hidden = [...s]; }); };
  const del = k => change(hh => {
    hh.lists = hh.lists.filter(x => 'x:' + x.id !== k);
    hh.tabs.order = hh.tabs.order.filter(x => x !== k);
    hh.tabs.hidden = hh.tabs.hidden.filter(x => x !== k);
    if (S.ui.tab === k) S.ui.tab = 'hero';
  }, 'Вкладка удалена');
  const setIcon = (k, ic) => change(hh => { const l = hh.lists.find(x => 'x:' + x.id === k); if (l) l.icon = ic; });
  const setColor = (k, v) => change(hh => { if (!hh.tabs.colors) hh.tabs.colors = {}; if (v) hh.tabs.colors[k] = v; else delete hh.tabs.colors[k]; });
  const add = () => {
    const n = name.trim();
    if (!n) return;
    buzz();
    const l = newList(n.slice(0, 30));
    change(hh => { hh.lists.push(l); }, `Вкладка «${n}» добавлена`);
    setName('');
  };
  const shown = tabs.filter(t => !hidden.has(t[0])).length;
  return html`
    <${Frame} title="Вкладки" sub="Порядок, названия, что показывать" depth=${depth} foot=${html`<button class="btn primary grow" onClick=${() => closeSheet()}>Готово</button>`}>
      <div class="tab-list">
        ${tabs.map(([k, l, ic]) => html`
          <div class=${'tab-row' + (hidden.has(k) ? ' off' : '')} data-dg key=${k}>
            <${Grip} onDrop=${onDrop} label="Перетащить вкладку" />
            <button class=${'tab-ic' + (pick === k ? ' on' : '') + tn(h.tabs.colors[k])} aria-label=${k.startsWith('x:') ? 'Значок и цвет вкладки' : 'Цвет вкладки'} aria-expanded=${pick === k ? 'true' : 'false'}
              onClick=${() => setPick(pick === k ? '' : k)}><${Icon} n=${ic} /></button>
            <input class="inp" value=${k.startsWith('x:') ? l : (h.tabs.names[k] || '')} placeholder=${base[k] || 'Список'} maxLength="30" aria-label=${'Название вкладки ' + l}
              onInput=${e => rename(k, e.currentTarget.value)} />
            ${k === 'hero' ? html`<span class="tab-lock" title="Главная вкладка всегда видна"><${Icon} n="lock" /></span>` : html`
              <button class="icon-btn sm" aria-label=${hidden.has(k) ? 'Показать вкладку' : 'Скрыть вкладку'} aria-pressed=${hidden.has(k) ? 'false' : 'true'} onClick=${() => toggle(k)}><${Icon} n=${hidden.has(k) ? 'eye-off' : 'eye'} /></button>`}
            ${k.startsWith('x:') ? html`<button class="icon-btn sm danger" aria-label=${'Удалить вкладку ' + l} onClick=${() => del(k)}><${Icon} n="trash-2" /></button>` : null}
            ${pick === k && k.startsWith('x:') ? html`<div class="chips icon-chips">${LIST_ICONS.map(x => html`
              <button key=${x} class=${'chip chip-ic' + (x === ic ? ' on' : '')} aria-label=${'Значок ' + x} aria-pressed=${x === ic ? 'true' : 'false'} onClick=${() => { buzz(); setIcon(k, x); }}><${Icon} n=${x} /></button>`)}</div>` : null}
            ${pick === k ? html`<div class="tab-color"><${ColorPick} label="Цвет вкладки" value=${h.tabs.colors[k] || ''} onChange=${v => setColor(k, v)} /></div>` : null}
          </div>`)}
      </div>
      ${shown > 5 ? html`<p class="field-note">На телефоне внизу помещается 5 вкладок с подписями, дальше подписи станут мельче.</p>` : null}
      <div class="field mt"><span class="field-l">Своя вкладка-список</span>
        <form class="inp-row" onSubmit=${e => { e.preventDefault(); add(); }}>
          <input class="inp" value=${name} maxLength="30" placeholder="Например, Заклинания" enterkeyhint="done" onInput=${e => setName(e.currentTarget.value)} />
          <button type="submit" class="btn" disabled=${!name.trim()}><${Icon} n="plus" /> Вкладка</button>
        </form>
        <p class="field-note">Устроена как «Навыки»: группы, записи с числом, отметкой ◆ и описанием. Для заклинаний, умений, союзников, квестов.</p>
      </div>
    <//>`;
}
registerSheet('tabs', TabsSheet);

// ---------- лист текстом ----------
export function heroText(h) {
  const out = [];
  const line = s => out.push(s);
  line(h.name || 'Безымянный герой');
  const sub = subtitle(h, false);
  if (sub) line(sub);
  h.blocks.forEach(b => {
    if (b.type === 'head') return;
    const T = (b.title || '').toUpperCase();
    if (b.type === 'stats' && b.items.length) {
      line(''); line(T || 'ХАРАКТЕРИСТИКИ');
      line(b.items.map(s => { const v = statView(s); return `${s.name || '—'} ${v.big}${v.small ? ` (${v.small})` : ''}`; }).join(' · '));
    }
    if (b.type === 'tracks' && b.items.length) {
      line(''); line(T || 'ШКАЛЫ');
      b.items.forEach(t => line(`${t.name || TRACK_KINDS[t.kind].label}: ${t.cur}${t.max > 0 && t.kind !== 'counter' ? '/' + t.max : ''}${t.temp ? ` (врем. ${t.temp})` : ''}`));
    }
    if (b.type === 'conds') {
      line(''); line(`${T || 'СОСТОЯНИЯ'}: ${b.items.length ? b.items.map(c => (c.n > 0 ? `${c.name} ${c.n}` : c.name)).join(', ') : 'нет'}`);
    }
    if (b.type === 'gear' && b.items.length) {
      line(''); line(T || 'СНАРЯЖЕНИЕ');
      b.items.forEach(s => line(`${s.name || 'Слот'}: ${s.value || '—'}${s.sub ? ` (${s.sub})` : ''}`));
    }
    if (b.type === 'note' && b.text.trim()) { line(''); line(T || 'ЗАМЕТКА'); line(b.text.trim()); }
  });
  const groups = (title, gs, row) => {
    if (!gs.some(g => g.items.length)) return;
    line(''); line(title);
    gs.forEach(g => { if (g.name.trim()) line(g.name.trim()); g.items.forEach(it => line('• ' + row(it))); });
  };
  const tabName = k => (h.tabs.names && h.tabs.names[k]) || BASE_TABS.find(t => t[0] === k)[1];
  const pl = ps => (ps || []).filter(x => x.k.trim() || x.v.trim()).map(x => [x.k.trim(), x.v.trim()].filter(Boolean).join(': '));
  const uses = u => (u ? `заряды ${u.cur}${u.max ? '/' + u.max : ''}${u.note ? ' (' + u.note + ')' : ''}` : '');
  const skill = it => {
    const tr = it.cost && it.cost.t ? h.blocks.filter(b => b.type === 'tracks').flatMap(b => b.items).find(t => t.id === it.cost.t) : null;
    const extra = [...pl(it.params), it.cost ? `цена ${it.cost.n}${tr ? ' ' + (tr.name || TRACK_KINDS[tr.kind].label).toLowerCase() : ''}` : '', uses(it.uses),
      it.off ? 'не изучено' : it.lvl ? `с ${it.lvl} ур.` : '', (it.tags || []).join(', ')].filter(Boolean);
    return `${it.name || '—'}${it.value ? ' ' + pretty(it.value) : ''}${it.mark ? ' ' + '◆'.repeat(it.mark) : ''}${extra.length ? ' — ' + extra.join(', ') : ''}`;
  };
  groups(tabName('skills').toUpperCase(), h.skills, skill);
  (h.lists || []).forEach(l => groups((l.name || 'Список').toUpperCase(), l.groups, skill));
  if (h.bag.money.length) { line(''); line(tabName('bag').toUpperCase()); line('Деньги: ' + h.bag.money.map(m => `${m.value} ${m.name}`.trim()).join(' · ')); }
  groups(h.bag.money.length ? '' : tabName('bag').toUpperCase(), h.bag.groups, it => {
    const p = [...pl(it.params), uses(it.ch)].filter(Boolean);
    return `${it.name || '—'}${it.qty !== 1 ? ' ×' + it.qty : ''}${it.worn ? ' (надето)' : ''}${p.length ? ' — ' + p.join(', ') : ''}`;
  });
  return out.filter((s, i) => !(s === '' && out[i - 1] === '')).join('\n').replace(/\n\n\n+/g, '\n\n').trim();
}
function TextSheet({ depth }) {
  const h = hero();
  const text = useMemo(() => (h ? heroText(h) : ''), [h]);
  const ref = useRef(null);
  if (!h) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); buzz(); toast('Скопировано: вставь в заметки или в чат'); }
    catch (e) { const el = ref.current; if (el) { el.focus(); el.select(); } toast('Выдели текст и скопируй'); }
  };
  const share = async () => { try { await navigator.share({ title: h.name || 'Герой', text }); } catch (e) { /* отменил */ } };
  return html`
    <${Frame} title="Лист текстом" sub="Для чата, заметок, мастера" depth=${depth}
      foot=${html`${navigator.share ? html`<button class="btn" onClick=${share}><${Icon} n="share-2" /> Отправить</button>` : null}<button class="btn primary grow" onClick=${copy}><${Icon} n="clipboard-copy" /> Скопировать</button>`}>
      <textarea ref=${ref} class="inp area as-text" readonly rows="14" value=${text}></textarea>
    <//>`;
}
TextSheet.wide = true;
TextSheet.tall = true;
registerSheet('as-text', TextSheet);

// ---------- «За столом»: главное крупно, поверх листа (шторки открываются над ним) ----------
export function openGlance() {
  if (S.ui.glance) return;
  S.ui.glance = true;
  try { history.pushState({ lhGlance: 1 }, ''); } catch (e) { /* ничего */ }
  emit();
}
export function Glance() {
  const h = hero();
  if (!h) return null;
  const tracks = h.blocks.filter(b => b.type === 'tracks' && b.items.length);
  const conds = h.blocks.filter(b => b.type === 'conds');
  const stats = h.blocks.filter(b => b.type === 'stats' && b.items.length);
  const close = () => { try { history.back(); } catch (e) { S.ui.glance = false; emit(); } };
  return html`
    <div class="glance" role="dialog" aria-label="За столом">
      <header class="gl-top">
        <span class="gl-name">${h.name || 'Безымянный герой'}</span>
        <button class="icon-btn" aria-label="Закрыть" onClick=${close}><${Icon} n="x" /></button>
      </header>
      <div class="gl-body">
        ${tracks.map(b => html`<section class="gl-sec" key=${b.id}>${b.bare ? null : html`<h3 class="gl-cap">${b.title || BLOCK_TYPES.tracks.title}</h3>`}<${TracksBody} b=${{ ...b, view: 'full' }} edit=${false} /></section>`)}
        ${conds.map(b => html`<section class="gl-sec" key=${b.id}><h3 class="gl-cap">${b.title || 'Состояния'}</h3><${CondsBody} b=${{ ...b, view: 'chips' }} /></section>`)}
        ${stats.map(b => html`<section class="gl-sec" key=${b.id}>${b.bare ? null : html`<h3 class="gl-cap">${b.title || BLOCK_TYPES.stats.title}</h3>`}<${StatsBody} b=${{ ...b, view: 'tiles' }} edit=${false} /></section>`)}
        ${!tracks.length && !stats.length ? html`<${Empty} icon="scan-eye" title="Здесь будет главное" text="Шкалы, состояния и характеристики с экрана «Герой» — крупно, чтобы видеть с края стола." />` : null}
      </div>
    </div>`;
}

// ---------- вставить списком ----------
// Каждая строка — запись: «Сила 16», «Скрытность +5», «Зелье лечения ×3», «Голова: Шлем». Строка с двоеточием в конце — группа.
function parseLines(text, kind) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach(raw => {
    const ln = raw.replace(/^\s*(?:[-*•·]|\d{1,3}[.)])\s+/, '').trim();
    if (!ln) return;
    if (/:$/.test(ln) && kind !== 'stats' && kind !== 'gear') { out.push({ group: ln.slice(0, -1).trim().slice(0, 60) }); return; }
    let name = ln, value = '', qty = 1, m;
    if (kind === 'gear') {
      if ((m = ln.match(/^([^:—–]+?)\s*[:—–]\s*(.+)$/))) { name = m[1]; value = m[2]; }
    } else if (kind === 'bag') {
      if ((m = ln.match(/^(.*?\S)\s*[×xх*]\s*(\d{1,4})$/i))) { name = m[1]; qty = +m[2]; }
      else if ((m = ln.match(/^(\d{1,4})\s*[×xх*]?\s+(\D.*)$/i))) { name = m[2]; qty = +m[1]; }
    } else if ((m = ln.match(/^(.*?[^\s:=—–-])\s*[:=—–]?\s+([+\-−]?\d.*)$/))) { name = m[1]; value = m[2]; }
    out.push({ name: name.trim().slice(0, 80), value: value.trim().slice(0, kind === 'gear' ? 120 : 20), qty });
  });
  return out;
}
function pasteTargets(h) {
  const t = [];
  h.blocks.forEach(b => { if (b.type === 'stats') t.push(['s:' + b.id, b.title || 'Характеристики', 'stats']); });
  h.blocks.forEach(b => { if (b.type === 'gear') t.push(['g:' + b.id, b.title || 'Снаряжение', 'gear']); });
  t.push(['skills', (h.tabs.names && h.tabs.names.skills) || 'Навыки', 'skills']);
  t.push(['bag', (h.tabs.names && h.tabs.names.bag) || 'Сумка', 'bag']);
  (h.lists || []).forEach(l => t.push(['x:' + l.id, l.name || 'Список', 'skills']));
  return t;
}
function PasteSheet({ depth }) {
  const h = hero();
  const targets = h ? pasteTargets(h) : [];
  const [to, setTo] = useState(targets.length ? targets[0][0] : 'skills');
  const [text, setText] = useState('');
  const ref = useRef(null);
  useAutoFocus(ref);
  if (!h) return null;
  const target = targets.find(t => t[0] === to) || targets[0];
  const kind = target[2];
  const rows = parseLines(text, kind);
  const items = rows.filter(r => !r.group);
  const apply = () => {
    if (!items.length) return;
    change(hh => {
      if (kind === 'stats' || kind === 'gear') {
        const b = hh.blocks.find(x => x.id === to.slice(2));
        rows.forEach(r => {
          if (r.group) return;
          if (kind === 'stats') { const s = newStat(); s.name = r.name.slice(0, 40); s.value = r.value || ''; b.items.push(s); }
          else { const s = newSlot(r.name.slice(0, 40)); s.value = r.value; b.items.push(s); }
        });
        return;
      }
      const list = to === 'skills' ? hh.skills : to === 'bag' ? hh.bag.groups : hh.lists.find(l => 'x:' + l.id === to).groups;
      let g = null;
      rows.forEach(r => {
        if (r.group !== undefined) { g = list.find(x => x.name.trim().toLowerCase() === r.group.toLowerCase()) || null; if (!g) { g = newGroup(r.group); list.push(g); } return; }
        if (!g) { g = list[list.length - 1] || null; if (!g) { g = newGroup(''); list.push(g); } }
        if (kind === 'bag') { const it = newItem(); it.name = r.name; it.qty = r.qty; g.items.push(it); }
        else { const it = newSkill(); it.name = r.name; it.value = r.value; g.items.push(it); }
        g.open = true;
      });
    }, `Добавлено: ${items.length} ${plural(items.length, 'запись', 'записи', 'записей')} в «${target[1]}»`);
    closeSheet();
  };
  const ph = kind === 'stats' ? 'Сила 16\nЛовкость 18\nКД 15\nСкорость 30 фт' : kind === 'gear' ? 'Голова: Шлем стража\nНагрудник: Кольчуга\nПравая рука: Длинный меч' : kind === 'bag' ? 'Расходники:\nЗелье лечения ×3\nФакел ×5\nВерёвка' : 'Ловкость:\nАкробатика +5\nСкрытность +7\nМагия:\nВолшебная стрела';
  return html`
    <${Frame} title="Вставить списком" sub="Каждая строка — запись" depth=${depth}
      foot=${html`<button class="btn primary grow" disabled=${!items.length} onClick=${apply}><${Icon} n="plus" /> ${items.length ? `Добавить ${items.length}` : 'Добавить'}</button>`}>
      <div class="field"><span class="field-l">Куда</span>
        <div class="chips mt0">${targets.map(([k, l]) => html`<button key=${k} class=${'chip' + (k === to ? ' on' : '')} onClick=${() => { buzz(); setTo(k); }}>${l}</button>`)}</div>
      </div>
      <${AutoText} inRef=${ref} value=${text} rows="6" placeholder=${ph} onInput=${setText} />
      <p class="field-note">${kind === 'gear' ? 'Слот до двоеточия, что надето — после.' : kind === 'bag' ? 'Количество: «×3» в конце или число в начале. Строка с «:» в конце — группа.' : kind === 'stats' ? 'Число в конце строки станет значением.' : 'Число в конце строки станет значением. Строка с «:» в конце — группа.'}</p>
      ${rows.length ? html`
        <div class="list-card paste-prev">
          ${rows.slice(0, 40).map((r, i) => (r.group !== undefined ? html`<div class="pp-g" key=${i}>${r.group || 'Без названия'}</div>` : html`
            <div class="row pp-r" key=${i}><span class="row-t">${r.name || '—'}</span><span class="pp-v">${kind === 'bag' ? (r.qty !== 1 ? '×' + r.qty : '') : pretty(r.value)}</span></div>`))}
          ${rows.length > 40 ? html`<div class="pp-g">…и ещё ${rows.length - 40}</div>` : null}
        </div>` : null}
    <//>`;
}
PasteSheet.tall = true;
registerSheet('paste', PasteSheet);

// ---------- герой по образцу ----------
// Та же раскладка, названия и пределы; значения, вещи, записи и журнал — пустые
export function heroFromTemplate(src) {
  const h = normalizeHero(JSON.parse(JSON.stringify(src)));
  h.id = uid();
  h.name = '';
  h.portrait = null;
  h.created = h.updated = Date.now();
  h.info = h.info.map(f => ({ ...f, id: uid(), v: '' }));
  const tmap = {};   // старые id шкал → новые: цена навыка и шкала в группе идут за своей шкалой
  h.blocks.forEach(b => {
    b.id = uid();
    if (b.type === 'stats') b.items.forEach(s => { s.id = uid(); s.value = '10'; s.sub = ''; s.note = ''; });
    if (b.type === 'tracks') b.items.forEach(t => { const nid = uid(); tmap[t.id] = nid; t.id = nid; t.cur = t.kind === 'counter' ? 0 : t.max; t.temp = 0; });
    if (b.type === 'conds') b.items = [];
    if (b.type === 'gear') b.items.forEach(s => { s.id = uid(); s.value = ''; s.sub = ''; s.note = ''; s.ref = ''; });
    if (b.type === 'note') b.text = '';
  });
  // по образцу: те же записи и поля, значения пустые, заряды полные; цена, «с уровня», метки остаются (это устройство листа)
  const clearGroups = gs => gs.forEach(g => { g.id = uid(); g.track = tmap[g.track] || ''; g.items.forEach(it => {
    it.id = uid(); it.value = ''; it.mark = 0; it.note = ''; it.off = false;
    (it.params || []).forEach(p => { p.id = uid(); p.v = ''; });
    if (it.uses) it.uses.cur = it.uses.max;
    if (it.cost) it.cost.t = tmap[it.cost.t] || '';
  }); });
  clearGroups(h.skills);
  const ids = {};
  h.lists.forEach(l => { const old = 'x:' + l.id; l.id = uid(); ids[old] = 'x:' + l.id; clearGroups(l.groups); });
  const mapK = k => ids[k] || k;
  h.tabs = { order: h.tabs.order.map(mapK), hidden: h.tabs.hidden.map(mapK), names: Object.fromEntries(Object.entries(h.tabs.names).map(([k, v]) => [mapK(k), v])), colors: Object.fromEntries(Object.entries(h.tabs.colors || {}).map(([k, v]) => [mapK(k), v])) };
  h.bag.money.forEach(m => { m.id = uid(); m.value = 0; });
  h.bag.groups.forEach(g => { g.id = uid(); g.items = []; });
  h.notes = [];
  h.log = [];
  h.seen = { conds: [...h.seen.conds] };
  return h;
}
export function newFromTemplate(id) {
  const src = S.heroes[id];
  if (!src) return;
  const h = addHero(heroFromTemplate(src));
  switchHero(h.id);
  S.ui.tab = 'hero';
  closeSheet();
  toast(`Новый герой по образцу «${src.name || 'без имени'}»: та же раскладка, значения пустые`);
  setTimeout(() => { primeKeyboard(); openSheet('profile'); }, 260);
}

// ---------- кадр фото: двигаешь и приближаешь, сохраняется квадрат 320 px ----------
function CropSheet({ url, depth }) {
  const box = useRef(null);
  const img = useRef(null);
  const [nat, setNat] = useState(null);   // { w, h }
  const [z, setZ] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [V, setV] = useState(280);
  useEffect(() => () => { try { URL.revokeObjectURL(url); } catch (e) { /* ничего */ } }, []);
  useEffect(() => { const el = box.current; if (el) setV(el.clientWidth || 280); });
  const base = nat ? V / Math.min(nat.w, nat.h) : 1;
  const W = nat ? nat.w * base * z : V, H = nat ? nat.h * base * z : V;
  const clamp = (o, zz = z) => {
    const w = nat.w * base * zz, hh = nat.h * base * zz;
    return { x: Math.min(0, Math.max(V - w, o.x)), y: Math.min(0, Math.max(V - hh, o.y)) };
  };
  const onLoad = e => {
    const n = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
    setNat(n);
    const b0 = V / Math.min(n.w, n.h);
    setOff({ x: (V - n.w * b0) / 2, y: (V - n.h * b0) * 0.3 });   // чуть выше центра: там обычно лицо
  };
  const drag = useRef(null);
  const down = e => {
    if (!nat) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* ничего */ }
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, o: off };
  };
  const move = e => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setOff(clamp({ x: d.o.x + e.clientX - d.x, y: d.o.y + e.clientY - d.y }));
  };
  const up = e => { if (drag.current && drag.current.id === e.pointerId) drag.current = null; };
  const zoom = nz => {
    nz = Math.min(4, Math.max(1, nz));
    // приближаем к центру кадра
    const cx = (V / 2 - off.x) / z, cy = (V / 2 - off.y) / z;
    setZ(nz);
    setOff(clamp({ x: V / 2 - cx * nz, y: V / 2 - cy * nz }, nz));
  };
  const save = () => {
    if (!nat) return;
    const k = base * z;
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.current, -off.x / k, -off.y / k, V / k, V / k, 0, 0, 320, 320);
    const data = c.toDataURL('image/jpeg', 0.86);
    change(hh => { hh.portrait = { p: data }; }, 'Портрет обновлён');
    backPage();
  };
  return html`
    <${Frame} title="Кадр" sub="Двигай фото пальцем, ползунок — ближе" depth=${depth}
      foot=${html`<button class="btn" onClick=${() => backPage()}>Отмена</button><button class="btn primary grow" disabled=${!nat} onClick=${save}><${Icon} n="check" /> Сохранить</button>`}>
      <div class="crop" ref=${box} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}
        onWheel=${e => { e.preventDefault(); zoom(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }}>
        <img ref=${img} src=${url} alt="" draggable="false" onLoad=${onLoad}
          style=${nat ? `width:${W}px;height:${H}px;transform:translate(${off.x}px,${off.y}px)` : 'opacity:0'} />
        <span class="crop-ring"></span>
      </div>
      <div class="crop-zoom">
        <${Icon} n="image" />
        <input type="range" min="1" max="4" step="0.01" value=${z} aria-label="Приблизить" onInput=${e => zoom(parseFloat(e.currentTarget.value))} />
        <${Icon} n="crop" />
      </div>
    <//>`;
}
registerSheet('crop', CropSheet);
