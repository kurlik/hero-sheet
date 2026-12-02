// Модель героя: пустой лист, проверка данных из файла, мелкие помощники для чисел.

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export function newHero(name = '') {
  const t = Date.now();
  return {
    id: uid(), v: 1, name, created: t, updated: t,
    portrait: null,          // null | { g: 'welf-f-ranger' } | { p: 'data:image/jpeg;base64,…' }
    info: [],                // [{ id, k, v }] — раса, класс, уровень… что захочет игрок
    blocks: [],              // блоки экрана «Герой»
    skills: [],              // группы навыков: [{ id, name, open, items: [{ id, name, value, mark, note }] }]
    bag: { money: [], groups: [] },
    notes: [],               // [{ id, title, text, t }]
    log: [],                 // журнал: [{ t, k, x, a, b }] — что, было, стало
  };
}

// Типы блоков экрана «Герой»
export const BLOCK_TYPES = {
  stats: { title: 'Характеристики', icon: 'layout-grid', hint: 'Плитки с числом: сила, класс доспеха, скорость…' },
  tracks: { title: 'Шкалы', icon: 'gauge', hint: 'Здоровье, мана, ячейки, заряды, счётчики' },
  conds: { title: 'Состояния', icon: 'tag', hint: 'Метки вроде «Отравлен» или «Концентрация»' },
  pinned: { title: 'Под рукой', icon: 'hand', hint: 'Предметы из сумки с отметкой «Под рукой»' },
  note: { title: 'Заметка', icon: 'type', hint: 'Свободный текст: языки, владения, черты' },
};

// Сетка экрана «Герой»: 12 колонок, ряд 0,5rem. w — ширина в колонках, h — высота в рядах (0 — по содержимому).
export const GRID = { cols: 12, minW: 4, minH: 8, maxH: 400 };
export const clampW = w => Math.min(GRID.cols, Math.max(GRID.minW, Math.round(w) || GRID.cols));
// Вид блока: «авто» меняется от размера, остальное — закреплено вручную
export const BLOCK_VIEWS = {
  tracks: [['auto', 'Авто'], ['full', 'Полосы'], ['slim', 'Тонкие'], ['ring', 'Кольца'], ['num', 'Числа']],
  stats: [['auto', 'Авто'], ['tiles', 'Плитки'], ['rows', 'Строки']],
  conds: [['auto', 'Авто'], ['chips', 'Метки'], ['count', 'Счётчик']],
  pinned: [['auto', 'Авто'], ['full', 'Полный'], ['short', 'Короткий']],
};
export const clampH = h => (h > 0 ? Math.min(GRID.maxH, Math.max(GRID.minH, Math.round(h))) : 0);

export function newBlock(type) {
  const b = { id: uid(), type, title: BLOCK_TYPES[type] ? BLOCK_TYPES[type].title : 'Блок', w: GRID.cols, h: 0, view: 'auto', bare: false };
  if (type === 'note') b.text = '';
  else if (type !== 'pinned') b.items = [];
  return b;
}

export const TRACK_KINDS = {
  health: { label: 'Здоровье', hint: 'Полоса, урон и лечение, временные' },
  bar: { label: 'Полоса', hint: 'Мана, ярость, опыт' },
  pips: { label: 'Кружки', hint: 'Ячейки, заряды, кости' },
  counter: { label: 'Счётчик', hint: 'Число без предела' },
};
export const COLORS = ['red', 'gold', 'teal', 'blue', 'violet', 'green', 'orange', 'steel'];

export function newTrack(kind = 'bar') {
  const t = { id: uid(), name: '', kind, cur: 0, max: 0, temp: 0, color: kind === 'health' ? 'red' : 'blue' };
  if (kind === 'health') { t.cur = 10; t.max = 10; }
  if (kind === 'bar') { t.cur = 10; t.max = 10; }
  if (kind === 'pips') { t.cur = 3; t.max = 3; t.color = 'gold'; }
  return t;
}
// plus: малое число — прибавка (большое число показывает сумму) или просто пометка рядом
export const newStat = () => ({ id: uid(), name: '', value: '10', sub: '', plus: true, note: '' });
export const newSkill = () => ({ id: uid(), name: '', value: '', mark: 0, note: '' });
export const newItem = () => ({ id: uid(), name: '', qty: 1, note: '', params: [], worn: false, pin: false });
export const newGroup = (name = '') => ({ id: uid(), name, open: true, items: [] });
export const newMoney = () => ({ id: uid(), name: '', value: 0 });
export const newNote = () => ({ id: uid(), title: '', text: '', t: Date.now() });

// ---------- проверка данных (из файла или старой версии) ----------
const str = (x, max = 4000) => (typeof x === 'string' ? x : x == null ? '' : String(x)).slice(0, max);
const num = (x, d = 0) => { const n = Number(x); return Number.isFinite(n) ? Math.round(n) : d; };
const id = x => (typeof x === 'string' && /^[\w-]{1,40}$/.test(x) ? x : uid());
const arr = x => (Array.isArray(x) ? x : []);

export function normalizeHero(h) {
  h = h && typeof h === 'object' ? h : {};
  const out = newHero(str(h.name, 120));
  out.id = id(h.id);
  out.created = num(h.created, Date.now());
  out.updated = num(h.updated, Date.now());
  const p = h.portrait;
  if (p && typeof p.g === 'string' && /^[a-z]+(-[mf]-[a-z]+)?$/.test(p.g)) out.portrait = { g: p.g };
  else if (p && typeof p.p === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.p)) out.portrait = { p: p.p };
  out.info = arr(h.info).map(f => ({ id: id(f.id), k: str(f.k, 60), v: str(f.v, 200) }));
  out.blocks = arr(h.blocks).filter(b => b && BLOCK_TYPES[b.type]).map(b => {
    const o = { id: id(b.id), type: b.type, title: str(b.title, 60), w: clampW(num(b.w, GRID.cols)), h: clampH(num(b.h, 0)),
      view: (BLOCK_VIEWS[b.type] || []).some(([v]) => v === b.view) ? b.view : 'auto', bare: !!b.bare };
    if (b.type === 'note') o.text = str(b.text, 20000);
    if (b.type === 'stats') o.items = arr(b.items).map(s => ({ id: id(s.id), name: str(s.name, 40), value: str(s.value, 20), sub: str(s.sub, 20), plus: s.plus !== false, note: str(s.note, 4000) }));
    if (b.type === 'tracks') o.items = arr(b.items).map(t => ({
      id: id(t.id), name: str(t.name, 40), kind: TRACK_KINDS[t.kind] ? t.kind : 'bar',
      cur: num(t.cur), max: Math.max(0, num(t.max)), temp: Math.max(0, num(t.temp)),
      color: COLORS.includes(t.color) ? t.color : 'blue',
    }));
    if (b.type === 'conds') o.items = arr(b.items).map(c => ({ id: id(c.id), name: str(c.name, 40) }));
    return o;
  });
  const group = (g, item) => ({ id: id(g.id), name: str(g.name, 60), open: g.open !== false, items: arr(g.items).map(item) });
  out.skills = arr(h.skills).map(g => group(g, s => ({
    id: id(s.id), name: str(s.name, 80), value: str(s.value, 20), mark: Math.min(2, Math.max(0, num(s.mark))), note: str(s.note, 8000),
  })));
  const bag = h.bag || {};
  out.bag.money = arr(bag.money).map(m => ({ id: id(m.id), name: str(m.name, 20), value: num(m.value) }));
  out.bag.groups = arr(bag.groups).map(g => group(g, it => ({
    id: id(it.id), name: str(it.name, 80), qty: Math.max(0, num(it.qty, 1)), note: str(it.note, 8000),
    params: arr(it.params).map(pp => ({ id: id(pp.id), k: str(pp.k, 40), v: str(pp.v, 200) })),
    worn: !!it.worn, pin: !!it.pin,
  })));
  out.log = arr(h.log).slice(-300).filter(e => e && typeof e === 'object').map(e => ({ t: num(e.t, 0), k: str(e.k, 60), x: str(e.x, 120), a: str(e.a, 60), b: str(e.b, 60) }));
  out.notes = arr(h.notes).map(n => ({ id: id(n.id), title: str(n.title, 120), text: str(n.text, 50000), t: num(n.t, Date.now()) }));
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
export function stepValue(s, d) {
  s = String(s == null ? '' : s);
  const m = s.match(NUM_RE);
  if (!m) return s.trim() === '' ? String(d) : s;
  const raw = m[0];
  const signed = raw[0] === '+' || raw[0] === '-' || raw[0] === '−';
  const n = parseInt(raw.replace('−', '-'), 10) + d;
  const rep = signed ? (n >= 0 ? '+' + n : '-' + Math.abs(n)) : String(n);
  return s.slice(0, m.index) + rep + s.slice(m.index + raw.length);
}
// Плитка: большое число и мелкая строка. Прибавка складывается со значением («3» и «+2» → 5, мелко «3 + 2»),
// формат значения сохраняется («30 фт» и «+5» → «35 фт»). Пометка и нечисловое — как есть.
const INT_RE = /^\s*[+\-−]?\s*\d+\s*$/;
export function statView(s) {
  const v = String(s.value || ''), sub = String(s.sub || '').trim();
  if (s.plus !== false && INT_RE.test(sub) && hasNumber(v)) {
    const d = parseInt(sub.replace(/\s/g, '').replace('−', '-'), 10);
    return { big: pretty(stepValue(v, d)), small: `${pretty(v.trim())} ${d < 0 ? '−' : '+'} ${Math.abs(d)}`, sum: true };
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
  else if (mode === 'sub') t.cur = Math.max(0, t.cur - a);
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
