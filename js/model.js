// Модель героя: пустой лист, проверка данных из файла, мелкие помощники для чисел.

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const HERO_V = 2;   // 2 — с 1.1.0: шапка стала блоком, «Под рукой» убран
export function newHero(name = '') {
  const t = Date.now();
  return {
    id: uid(), v: HERO_V, name, created: t, updated: t,
    portrait: null,          // null | { g: 'welf-f-ranger' } | { p: 'data:image/jpeg;base64,…' }
    accent: '',              // свой цвет героя ('' — золото)
    info: [],                // [{ id, k, v }] — раса, класс, уровень… что захочет игрок
    blocks: [newBlock('head')],   // блоки экрана «Герой»; шапка — тоже блок
    skills: [],              // группы навыков: [{ id, name, open, items: [{ id, name, value, mark, note }] }]
    bag: { money: [], groups: [] },
    notes: [],               // [{ id, title, text, t, pin }]
    lists: [],               // свои вкладки-списки: [{ id, name, icon, groups }] — как «Навыки»
    opts: {},                // вид вкладок-списков (1.5.0): { skills: {…}, bag: {…}, 'x:<id>': {…} } — см. LIST_OPTS
    tabs: { order: [], hidden: [], names: {}, colors: {} },   // порядок, скрытые, свои названия и цвета вкладок
    seen: { conds: [] },     // что игрок уже вписывал (подсказки)
    log: [],                 // журнал: [{ t, k, x, a, b }] — что, было, стало
  };
}

// Типы блоков экрана «Герой»
export const BLOCK_TYPES = {
  head: { title: 'Шапка', icon: 'user-round', hint: 'Портрет, имя, раса и класс', one: true },
  stats: { title: 'Характеристики', icon: 'layout-grid', hint: 'Плитки с числом: сила, класс доспеха, скорость…' },
  tracks: { title: 'Шкалы', icon: 'gauge', hint: 'Здоровье, мана, ячейки, заряды, счётчики' },
  conds: { title: 'Состояния', icon: 'tag', hint: 'Метки вроде «Отравлен» или «Концентрация»' },
  gear: { title: 'Снаряжение', icon: 'shield', hint: 'Свои слоты: голова, нагрудник, оружие в руке…' },
  note: { title: 'Заметка', icon: 'type', hint: 'Свободный текст: языки, владения, черты' },
};

// Сетка экрана «Герой»: 12 колонок, ряд 0,5rem. w — ширина в колонках, h — высота в рядах (0 — по содержимому).
// В CSS ряд мельче (0,125rem, sub = 4 на ряд): зазор между блоками ровный, разброс от округления не больше 2 px (1.2.1).
export const GRID = { cols: 12, minW: 3, minH: 8, maxH: 400, sub: 4, maxY: 20000 };   // maxY — самая нижняя строка свободной расстановки (ряды по 0,125rem)   // самый узкий блок — ¼
export const clampW = w => Math.min(GRID.cols, Math.max(GRID.minW, Math.round(w) || GRID.cols));
// Вид блока: «авто» меняется от размера, остальное — закреплено вручную
export const BLOCK_VIEWS = {
  head: [['auto', 'Авто'], ['full', 'Крупно'], ['compact', 'Компактно']],
  tracks: [['auto', 'Авто'], ['full', 'Полосы'], ['slim', 'Тонкие'], ['ring', 'Кольца'], ['num', 'Числа']],
  stats: [['auto', 'Авто'], ['tiles', 'Плитки'], ['rows', 'Строки']],
  conds: [['auto', 'Авто'], ['chips', 'Метки'], ['count', 'Счётчик']],
  gear: [['auto', 'Авто'], ['list', 'Строки'], ['stack', 'Столбик'], ['tiles', 'Плитки']],
};
export const clampH = h => (h > 0 ? Math.min(GRID.maxH, Math.max(GRID.minH, Math.round(h))) : 0);

export function newBlock(type) {
  const b = { id: uid(), type, title: type === 'head' ? '' : BLOCK_TYPES[type] ? BLOCK_TYPES[type].title : 'Блок', w: GRID.cols, h: 0, view: 'auto', bare: type === 'head', fold: false };
  if (type === 'note') b.text = '';
  else if (type === 'head') b.inner = '';   // inner — блок внутри шапки (пока только «Состояния»), '' — ничего
  else b.items = [];
  return b;
}

// Блок внутри шапки (1.2.0): живёт в общем списке, но в сетке не показывается
export const headBlock = h => (h && h.blocks.find(b => b.type === 'head')) || null;
export function headInner(h) {
  const hd = headBlock(h);
  return hd && hd.inner ? h.blocks.find(b => b.id === hd.inner && b.type === 'conds') || null : null;
}

export const TRACK_KINDS = {
  health: { label: 'Здоровье', hint: 'Полоса, урон и лечение, временные' },
  bar: { label: 'Полоса', hint: 'Мана, ярость, опыт' },
  pips: { label: 'Кружки', hint: 'Ячейки, заряды, кости' },
  counter: { label: 'Счётчик', hint: 'Число без предела' },
};
// Палитра (1.3.0): 12 цветов по кругу, у каждого пара для тёмной и светлой темы и «чернила» для текста (css/app.css) —
// свободной пипетки нет (решение Андрея 03.12): любой цвет читается в обеих темах.
export const COLORS = ['red', 'orange', 'gold', 'olive', 'green', 'teal', 'sky', 'blue', 'violet', 'pink', 'brown', 'steel'];
export const COLOR_NAMES = { red: 'Красный', orange: 'Оранжевый', gold: 'Золотой', olive: 'Оливковый', green: 'Зелёный', teal: 'Бирюзовый',
  sky: 'Голубой', blue: 'Синий', violet: 'Фиолетовый', pink: 'Розовый', brown: 'Бронзовый', steel: 'Стальной' };
export const col = x => (COLORS.includes(x) ? x : '');   // цвет блока или записи: '' — без своего цвета
export const tn = c => (COLORS.includes(c) ? ' tn tn-' + c : '');   // класс подкраски для блока или записи

// pm — кнопки «−» и «+» по краям полосы; top — в верхней строке (null — сам решает: первое здоровье); neg — счётчик уходит в минус
export function newTrack(kind = 'bar') {
  const t = { id: uid(), name: '', kind, cur: 0, max: 0, temp: 0, color: kind === 'health' ? 'red' : 'blue', pm: true, top: null, neg: false };
  if (kind === 'health') { t.cur = 10; t.max = 10; }
  if (kind === 'bar') { t.cur = 10; t.max = 10; }
  if (kind === 'pips') { t.cur = 3; t.max = 3; t.color = 'gold'; }
  return t;
}
// plus: малое число — прибавка (большое число показывает сумму) или просто пометка рядом; short — коротко для узкой плитки
export const newStat = () => ({ id: uid(), name: '', short: '', value: '10', sub: '', plus: true, note: '' });
// Навык (1.5.0): params — свои поля (Урон, Дистанция…), cost — цена { n, t: id шкалы или '' }, uses — свои заряды,
// lvl — «с уровня N» (0 — нет), off — «не изучено», tags — свои метки для фильтра
export const newSkill = () => ({ id: uid(), name: '', value: '', mark: 0, note: '', params: [], cost: null, uses: null, lvl: 0, off: false, tags: [] });
// Предмет: ch — заряды { cur, max, note } или null; pm — «−»/«+» в строке: null — как во вкладке, true/false — своё
export const newItem = () => ({ id: uid(), name: '', qty: 1, note: '', params: [], worn: false, ch: null, pm: null });
export const newUses = () => ({ cur: 3, max: 3, note: '' });
export const newGroup = (name = '') => ({ id: uid(), name, open: true, items: [] });
export const newMoney = () => ({ id: uid(), name: '', value: 0 });
export const newNote = () => ({ id: uid(), title: '', text: '', t: Date.now(), pin: false });
// Слот снаряжения: name — место («Голова»), value — что там («Шлем стража»), sub — коротко справа («КД +1»), ref — предмет сумки
export const newSlot = (name = '') => ({ id: uid(), name, value: '', sub: '', note: '', ref: '' });
export const newList = (name = '') => ({ id: uid(), name, icon: 'scroll-text', groups: [] });

// ---------- вкладки ----------
export const BASE_TABS = [
  ['hero', 'Герой', 'user-round'],
  ['skills', 'Навыки', 'sparkles'],
  ['bag', 'Сумка', 'backpack'],
  ['notes', 'Записи', 'notebook-pen'],
];
// Вкладки героя: свой порядок, свои названия, скрытые не показываем; свои списки — после встроенных
export function heroTabs(h, all = false) {
  if (!h) return BASE_TABS;
  const t = h.tabs || { order: [], hidden: [], names: {} };
  const known = [...BASE_TABS.map(x => [...x]), ...(h.lists || []).map(l => ['x:' + l.id, l.name || 'Список', l.icon || 'scroll-text'])];
  const byKey = new Map(known.map(x => [x[0], x]));
  const order = [...t.order.filter(k => byKey.has(k)), ...known.map(x => x[0]).filter(k => !t.order.includes(k))];
  return order.map(k => { const x = byKey.get(k); return [k, (t.names && t.names[k]) || x[1], x[2]]; })
    .filter(([k]) => all || k === 'hero' || !t.hidden.includes(k));
}


// ---------- вид вкладок-списков (1.5.0): всё по выбору, по умолчанию как было ----------
// Каждая настройка — [значение по умолчанию, допустимые значения] (массив) или тип ('bool', 'str', 'num').
const LIST_COMMON = {
  sub: ['auto', ['auto', 'note', 'none']],        // вторая строка: поля (иначе описание) · описание · ничего
  tap: ['open', ['open', 'expand']],              // касание строки: шторка правки · развернуть на месте
  sort: ['', ['', 'name', 'value', 'mark']],      // показ по порядку: свой · по названию · по числу · отмеченные сверху (порядок в данных не меняется)
};
export const LIST_OPTS = {
  skills: {
    ...LIST_COMMON,
    locked: ['dim', ['dim', 'end', 'hide']],      // закрытые («с уровня N», «не изучено»): тусклые · в конце группы · скрыть
    filter: [true, 'bool'],                       // ряд меток сверху, если метки есть
    m1: ['', 'str'], m2: ['', 'str'],             // свои подписи отметок ◆ и ◆◆
    sym: ['◆', ['◆', '●', '★', '✓', '✦']],        // знак отметки
    uses: ['auto', ['auto', 'pips', 'num']],      // заряды: кружки до 10, иначе число · всегда кружки · всегда число
  },
  bag: {
    ...LIST_COMMON,
    sort: ['', ['', 'name', 'value', 'worn']],
    qty: ['big', ['big', 'small']],               // количество крупно золотом · мелко «×N» (как в 1.4)
    one: [false, 'bool'],                         // писать и «1»
    pm: [false, 'bool'],                          // «−»/«+» в каждой строке (у предмета можно своё)
    zero: ['keep', ['keep', 'end', 'hide']],      // закончившиеся (0): на месте · в конце группы · скрыть
    sum: ['', 'str'],                             // итог по параметру («Вес», «Слоты», «Цена»); '' — нет
    cap: [0, 'num'],                              // предел итога (грузоподъёмность), 0 — без предела
    uses: ['auto', ['auto', 'pips', 'num']],
  },
};
export const optsKind = kind => (kind === 'bag' ? 'bag' : 'skills');   // свои вкладки устроены как «Навыки»
export function listOpts(h, kind) {
  const def = LIST_OPTS[optsKind(kind)], have = (h && h.opts && h.opts[kind]) || {};
  const o = {};
  for (const [k, [d]] of Object.entries(def)) o[k] = have[k] === undefined ? d : have[k];
  return o;
}
function normOpts(kind, x) {
  const def = LIST_OPTS[optsKind(kind)], o = {};
  if (!x || typeof x !== 'object') return o;
  for (const [k, [d, t]] of Object.entries(def)) {
    const v = x[k];
    if (v === undefined || v === d) continue;
    if (Array.isArray(t) ? t.includes(v) : t === 'bool' ? typeof v === 'boolean' : t === 'str' ? typeof v === 'string' : Number.isFinite(Number(v))) {
      o[k] = t === 'str' ? v.slice(0, 30) : t === 'num' ? Math.max(0, Math.min(99999, Math.round(Number(v)))) : v;
    }
  }
  return o;
}
// Заряды { cur, max, note } у вещи и навыка: кружки до 10, иначе число
export const normUses = u => (u && typeof u === 'object' ? { cur: Math.max(0, Math.min(999, Math.round(Number(u.cur)) || 0)), max: Math.max(0, Math.min(999, Math.round(Number(u.max)) || 0)), note: typeof u.note === 'string' ? u.note.slice(0, 60) : '' } : null);
// Первое число в строке параметра: «10 фнт» → 10, «0,5» → 0.5, «½» → 0.5; null — числа нет
export function paramNum(s) {
  s = String(s || '').replace(/½/g, '.5').replace(/¼/g, '.25').replace(/¾/g, '.75');
  const m = s.match(/-?\d*[.,]?\d+/);
  return m ? parseFloat(m[0].replace(',', '.')) : null;
}
// Единица — то, что после первого числа («10 фнт» → «фнт»)
export const paramUnit = s => { const m = String(s || '').match(/\d\s*([^\d\s,.;/()]{1,8})/); return m ? m[1] : ''; };
// Уровень героя числом (строка профиля «Уровень»); null — уровня нет
export function heroLevel(h) {
  const f = (h.info || []).find(x => /^\s*(уровень|ур\.?|lvl|lv|level)\s*$/i.test(x.k));
  const n = f ? parseInt(f.v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
}
// Навык закрыт: «не изучено» или уровень героя меньше нужного (без уровня в профиле — не закрыт)
export function skillLocked(h, it) {
  if (it.off) return true;
  if (!it.lvl) return false;
  const lv = heroLevel(h);
  return lv !== null && lv < it.lvl;
}

// ---------- проверка данных (из файла или старой версии) ----------
const str = (x, max = 4000) => (typeof x === 'string' ? x : x == null ? '' : String(x)).slice(0, max);
const num = (x, d = 0) => { const n = Number(x); return Number.isFinite(n) ? Math.round(n) : d; };
const id = x => (typeof x === 'string' && /^[\w-]{1,40}$/.test(x) ? x : uid());
const arr = x => (Array.isArray(x) ? x : []);

const TAB_ID = x => typeof x === 'string' && /^(hero|skills|bag|notes|x:[\w-]{1,40})$/.test(x);
export function normalizeHero(h) {
  h = h && typeof h === 'object' ? h : {};
  const out = newHero(str(h.name, 120));
  out.id = id(h.id);
  out.created = num(h.created, Date.now());
  out.updated = num(h.updated, Date.now());
  const p = h.portrait;
  if (p && typeof p.g === 'string' && /^[a-z]+(-[mf]-[a-z]+)?$/.test(p.g)) out.portrait = { g: p.g };
  else if (p && typeof p.p === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.p)) out.portrait = { p: p.p };
  out.accent = col(h.accent) === 'gold' ? '' : col(h.accent);   // золото — цвет листа по умолчанию
  out.info = arr(h.info).map(f => ({ id: id(f.id), k: str(f.k, 60), v: str(f.v, 200) }));
  let head = false;
  out.blocks = arr(h.blocks).filter(b => b && BLOCK_TYPES[b.type]).filter(b => (b.type === 'head' ? !head && (head = true) : true)).map(b => {
    const o = { id: id(b.id), type: b.type, title: str(b.title, 60), w: clampW(num(b.w, GRID.cols)), h: b.type === 'head' ? 0 : clampH(num(b.h, 0)),
      view: (BLOCK_VIEWS[b.type] || []).some(([v]) => v === b.view) ? b.view : 'auto', bare: b.type === 'head' || !!b.bare, fold: !!b.fold, color: col(b.color) };
    // свободная расстановка (1.4.0): колонка x (0…11) и строка y в рядах CSS по 0,125rem; нет — блок ставится сам
    if (b.y !== undefined && b.y !== null && Number.isFinite(Number(b.y)) && Number(b.y) >= 0) {
      o.x = Math.max(0, Math.min(GRID.cols - o.w, num(b.x, 0)));
      o.y = Math.min(GRID.maxY, num(b.y, 0));
    }
    if (b.type === 'note') o.text = str(b.text, 20000);
    if (b.type === 'head') o.inner = typeof b.inner === 'string' ? b.inner : '';
    if (b.type === 'stats') o.items = arr(b.items).map(s => ({ id: id(s.id), name: str(s.name, 40), short: str(s.short, 12), value: str(s.value, 20), sub: str(s.sub, 20), plus: s.plus !== false, note: str(s.note, 4000), color: col(s.color) }));
    if (b.type === 'tracks') o.items = arr(b.items).map(t => {
      const kind = TRACK_KINDS[t.kind] ? t.kind : 'bar', neg = kind === 'counter' && !!t.neg;
      return {
        id: id(t.id), name: str(t.name, 40), kind,
        cur: neg ? num(t.cur) : Math.max(0, num(t.cur)), max: Math.max(0, num(t.max)), temp: Math.max(0, num(t.temp)),
        color: COLORS.includes(t.color) ? t.color : 'blue', pm: t.pm !== false, top: t.top === true ? true : t.top === false ? false : null, neg,
      };
    });
    if (b.type === 'conds') { o.items = arr(b.items).map(c => ({ id: id(c.id), name: str(c.name, 40), n: Math.max(0, Math.min(99, num(c.n))), note: str(c.note, 2000), color: col(c.color) })); o.tap = b.tap === 'open' ? 'open' : ''; }
    if (b.type === 'gear') o.items = arr(b.items).map(x => ({ id: id(x.id), name: str(x.name, 40), value: str(x.value, 120), sub: str(x.sub, 24), note: str(x.note, 4000), ref: typeof x.ref === 'string' && /^[\w-]{1,40}$/.test(x.ref) ? x.ref : '', color: col(x.color) }));
    return o;
  });
  // герой из 1.0: шапка была над блоками — ставим её первым блоком
  if (num(h.v, 1) < HERO_V && !head) out.blocks.unshift(newBlock('head'));
  // внутри шапки может жить только существующий блок «Состояния»
  const hd = out.blocks.find(b => b.type === 'head');
  if (hd && !out.blocks.some(b => b.id === hd.inner && b.type === 'conds')) hd.inner = '';
  // группа: nosum — не считать в общий итог сумки (сумка хранения, конь); track — шкала у заголовка (навыки)
  const group = (g, item) => ({ id: id(g.id), name: str(g.name, 60), open: g.open !== false, color: col(g.color), nosum: !!g.nosum,
    track: typeof g.track === 'string' && /^[\w-]{1,40}$/.test(g.track) ? g.track : '', items: arr(g.items).map(item) });
  const params = x => arr(x).slice(0, 30).map(pp => ({ id: id(pp.id), k: str(pp.k, 40), v: str(pp.v, 200) }));
  const skill = s => ({ id: id(s.id), name: str(s.name, 80), value: str(s.value, 20), mark: Math.min(2, Math.max(0, num(s.mark))), note: str(s.note, 8000), color: col(s.color),
    params: params(s.params),
    cost: s.cost && typeof s.cost === 'object' && num(s.cost.n) > 0 ? { n: Math.min(999, num(s.cost.n)), t: typeof s.cost.t === 'string' && /^[\w-]{0,40}$/.test(s.cost.t) ? s.cost.t : '' } : null,
    uses: normUses(s.uses), lvl: Math.max(0, Math.min(99, num(s.lvl))), off: !!s.off,
    tags: [...new Set(arr(s.tags).map(t => str(t, 24).trim()).filter(Boolean))].slice(0, 8) });
  out.skills = arr(h.skills).map(g => group(g, skill));
  const bag = h.bag || {};
  out.bag.money = arr(bag.money).map(m => ({ id: id(m.id), name: str(m.name, 20), value: num(m.value), color: col(m.color) }));
  out.bag.groups = arr(bag.groups).map(g => group(g, it => ({
    id: id(it.id), name: str(it.name, 80), qty: Math.max(0, num(it.qty, 1)), note: str(it.note, 8000),
    params: params(it.params),
    worn: !!it.worn, color: col(it.color), ch: normUses(it.ch), pm: it.pm === true ? true : it.pm === false ? false : null,
  })));
  out.lists = arr(h.lists).slice(0, 12).map(l => ({ id: id(l.id), name: str(l.name, 30), icon: typeof l.icon === 'string' && /^[a-z0-9-]{1,30}$/.test(l.icon) ? l.icon : 'scroll-text', groups: arr(l.groups).map(g => group(g, skill)) }));
  out.opts = {};
  Object.entries(h.opts && typeof h.opts === 'object' ? h.opts : {}).forEach(([k, v]) => { if (TAB_ID(k) && k !== 'hero' && k !== 'notes') { const o = normOpts(k, v); if (Object.keys(o).length) out.opts[k] = o; } });
  const tb = h.tabs || {};
  const names = {};
  Object.entries(tb.names && typeof tb.names === 'object' ? tb.names : {}).forEach(([k, v]) => { if (TAB_ID(k) && str(v, 30).trim()) names[k] = str(v, 30); });
  const colors = {};
  Object.entries(tb.colors && typeof tb.colors === 'object' ? tb.colors : {}).forEach(([k, v]) => { if (TAB_ID(k) && col(v)) colors[k] = v; });
  out.tabs = { order: arr(tb.order).filter(TAB_ID).slice(0, 20), hidden: arr(tb.hidden).filter(TAB_ID).filter(k => k !== 'hero').slice(0, 20), names, colors };
  out.seen = { conds: arr(h.seen && h.seen.conds).map(x => str(x, 40)).filter(Boolean).slice(0, 40) };
  out.log = arr(h.log).slice(-300).filter(e => e && typeof e === 'object').map(e => ({ t: num(e.t, 0), k: str(e.k, 60), x: str(e.x, 120), a: str(e.a, 60), b: str(e.b, 60) }));
  out.notes = arr(h.notes).map(n => ({ id: id(n.id), title: str(n.title, 120), text: str(n.text, 50000), t: num(n.t, Date.now()), pin: !!n.pin, color: col(n.color) }));
  return out;
}

// Уровень: строка профиля «Уровень 5» (или «Ур.», «Lvl») показывается кружком на портрете
const LEVEL_KEY = /^\s*(уровень|ур\.?|lvl|lv|level)\s*$/i;
export function levelField(h) {
  return (h.info || []).find(f => LEVEL_KEY.test(f.k) && f.v.trim() && f.v.trim().length <= 3) || null;
}

// ---------- числа в строках ----------
const NUM_RE = /[+\-−]?\d+/;
export const hasNumber = s => NUM_RE.test(String(s || ''));
// Сдвинуть первое число в строке на d, сохранив вид: «+2» → «+3», «30 фт» → «35 фт».
// plus — ставить ли «+» у неотрицательных: true/false, а без него — как в строке (только явный «+»).
// Минус ставится только у отрицательных: «1» → «0» → «-1» → «0» → «1», без «+».
export function stepValue(s, d, plus = null) {
  s = String(s == null ? '' : s);
  const m = s.match(NUM_RE);
  if (!m) return s.trim() === '' ? (d < 0 ? '-' + Math.abs(d) : (plus ? '+' : '') + d) : s;
  const raw = m[0];
  const n = parseInt(raw.replace('−', '-'), 10) + d;
  const signed = plus == null ? raw[0] === '+' : !!plus;
  const rep = n < 0 ? '-' + Math.abs(n) : (signed ? '+' : '') + n;
  return s.slice(0, m.index) + rep + s.slice(m.index + raw.length);
}
// Стоит ли у первого числа явный «+» (запоминается, пока открыта шторка со степпером)
export const hasPlus = s => { const m = String(s || '').match(NUM_RE); return !!m && m[0][0] === '+'; };
// Память знака для степпера: явный «+» включает, число без знака выключает, минус оставляет как было
export function nextPlus(prev, typed) {
  const m = String(typed || '').match(NUM_RE);
  if (!m) return prev;
  return m[0][0] === '+' ? true : m[0][0] === '-' || m[0][0] === '−' ? prev : false;
}
// Плитка: большое число и мелкая строка. Прибавка складывается со значением («3» и «+2» → 5, мелко «3 + 2»),
// формат значения сохраняется («30 фт» и «+5» → «35 фт»). Пометка и нечисловое — как есть.
const INT_RE = /^\s*[+\-−]?\s*\d+\s*$/;
export function statView(s) {
  const v = String(s.value || ''), sub = String(s.sub || '').trim();
  if (s.plus !== false && INT_RE.test(sub) && hasNumber(v)) {
    const d = parseInt(sub.replace(/\s/g, '').replace('−', '-'), 10);
    const m = v.match(NUM_RE), signed = !!m && /^[+\-−]/.test(m[0]);   // модификатор «-1» и «+2» → «+1»
    return { big: pretty(stepValue(v, d, signed)), small: `${pretty(v.trim())} ${d < 0 ? '−' : '+'} ${Math.abs(d)}`, sum: true };
  }
  return { big: pretty(v || '—'), small: sub ? pretty(sub) : '', sum: false };
}
// Показ: дефис перед числом — настоящий минус.
export const pretty = s => String(s == null ? '' : s).replace(/(^|[\s(])-(?=\d)/g, '$1−');
// Подсказка D&D: модификатор по значению (10 → +0, 15 → +2, 7 → −2).
export function dndMod(s) {
  const m = String(s || '').match(/^\s*(\d{1,2})\s*$/);
  if (!m) return null;
  const v = Math.floor((parseInt(m[1], 10) - 10) / 2);
  return v >= 0 ? '+' + v : '-' + Math.abs(v);
}

// ---------- шкалы ----------
export function applyTrack(t, mode, a) {
  a = Math.max(0, Math.round(a || 0));
  const capped = v => (t.max > 0 && t.kind !== 'counter' ? Math.min(t.max, v) : v);
  if (mode === 'dmg') {
    const fromTemp = Math.min(t.temp || 0, a);
    t.temp = (t.temp || 0) - fromTemp;
    t.cur = Math.max(0, t.cur - (a - fromTemp));
  } else if (mode === 'heal' || mode === 'add') t.cur = capped(t.cur + a);
  else if (mode === 'sub') t.cur = t.neg && t.kind === 'counter' ? t.cur - a : Math.max(0, t.cur - a);
  else if (mode === 'temp') t.temp = a;
  else if (mode === 'set') t.cur = t.kind === 'pips' ? Math.min(t.max, a) : a;
}

// Текст вида «3 предмета» с правильным окончанием
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

// ---------- портреты ----------
export const RACES = [
  ['human', 'Человек'], ['welf', 'Лесной эльф'], ['helf', 'Высший эльф'], ['halfelf', 'Полуэльф'],
  ['dwarf', 'Дварф'], ['gnome', 'Гном'], ['halfling', 'Полурослик'], ['halforc', 'Полуорк'], ['orc', 'Орк'],
  ['goblin', 'Гоблин'], ['tiefling', 'Тифлинг'], ['dragon', 'Драконорождённый'], ['cat', 'Табакси'],
  ['lizard', 'Ящеролюд'], ['rat', 'Крысолюд'],
];
export const CLASSES = [
  ['fighter', 'Воин'], ['barbarian', 'Варвар'], ['paladin', 'Паладин'], ['ranger', 'Следопыт'],
  ['rogue', 'Плут'], ['monk', 'Монах'], ['bard', 'Бард'], ['cleric', 'Жрец'], ['druid', 'Друид'],
  ['wizard', 'Волшебник'], ['warlock', 'Колдун'], ['necro', 'Некромант'],
];
// В превью-странице портреты вшиты (window.LH_PORTRAITS), в приложении лежат файлами
export const portraitUrl = id => (window.LH_PORTRAITS && window.LH_PORTRAITS[id]) || `portraits/${id}.webp`;
export const portraitSrc = p => (!p ? '' : p.p ? p.p : portraitUrl(p.g));
