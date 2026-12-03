// Раскладка для проверки зазоров (1.2.1): как у Андрея на телефоне — узкие плитки строками, шкалы без заголовка,
// карточки снаряжения своей высоты с заголовком на кромке, счётчик состояний, кольцо, заметки с заголовком и без.
const t = Date.now();
const stat = (s, i) => ({ id: 's' + i, name: s.split(' ')[0], short: '', value: s.split(' ')[1], sub: '', plus: true, note: '' });
module.exports = {
  id: 'lay01', v: 2, name: 'КурлЫк', created: t, updated: t, portrait: { g: 'goblin-m-rogue' }, accent: '',
  info: [{ id: 'i1', k: 'Раса', v: 'Орк-гоблин' }, { id: 'i2', k: 'Класс', v: 'Разбойник' }, { id: 'i3', k: 'Опыт', v: '90' }, { id: 'i4', k: 'Уровень', v: '1' }],
  blocks: [
    { id: 'hd', type: 'head', title: '', w: 12, h: 0, view: 'auto', bare: true, inner: '' },
    { id: 'st', type: 'stats', title: 'Хар', w: 4, h: 0, view: 'rows', bare: true, items: ['СИЛ 5', 'ЛОВ 3', 'ВЫН 4', 'ИНТ 1', 'УД 4', 'ХАР 3', 'КД 73'].map(stat) },
    { id: 'tr', type: 'tracks', title: 'Шкалы', w: 8, h: 0, view: 'auto', bare: true, items: [
      { id: 't1', name: 'HP', kind: 'health', cur: 55, max: 55, temp: 0, color: 'green', pm: true },
      { id: 't2', name: 'Ярость', kind: 'health', cur: 11, max: 11, temp: 0, color: 'red', pm: true }] },
    { id: 'g1', type: 'gear', title: 'Броня', w: 8, h: 50, view: 'auto', bare: false, items: [
      { id: 'e1', name: 'Шлем', value: 'Кожаный', sub: '2' }, { id: 'e2', name: 'Нагрудник', value: 'Кожаный', sub: '3' }, { id: 'e3', name: 'Руки/ноги', value: 'Кожаные', sub: '2' }] },
    { id: 'g2', type: 'gear', title: 'Оружие', w: 8, h: 0, view: 'auto', bare: false, items: [
      { id: 'e4', name: 'Правая рука', value: 'Кинжал', sub: '3' }, { id: 'e5', name: 'Левая рука', value: '', sub: '' }, { id: 'e6', name: 'Лук', value: '', sub: '' }] },
    { id: 'cd', type: 'conds', title: 'Состояния', w: 4, h: 20, view: 'count', bare: true, items: [] },
    { id: 'gd', type: 'tracks', title: 'Деньги', w: 4, h: 0, view: 'ring', bare: true, items: [{ id: 't3', name: 'Золото', kind: 'counter', cur: 2, max: 0, temp: 0, color: 'gold', pm: true }] },
    { id: 'nt', type: 'note', title: 'Языки', w: 12, h: 0, view: 'auto', bare: true, text: 'Говорит на оркском, гоблинском и общем' },
    { id: 'n2', type: 'note', title: 'Черты', w: 6, h: 0, view: 'auto', bare: false, text: 'Скрытный, жадный' },
    { id: 's2', type: 'stats', title: 'Бой', w: 6, h: 30, view: 'tiles', bare: true, items: ['КД 15', 'Скорость 30'].map(stat) },
  ],
  skills: [], bag: { money: [], groups: [] }, notes: [], lists: [], tabs: { order: [], hidden: [], names: {} }, seen: { conds: [] }, log: [],
};
