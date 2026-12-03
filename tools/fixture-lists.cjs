// Герой для тестов и снимков 1.5.0: цена из шкалы, заряды, «с уровня», метки, итог веса, колчан со стрелами из сумки (не попадает в приложение).
const base = require('./fixture.cjs');
const h = JSON.parse(JSON.stringify(base));
h.v = 2;
const b1 = h.blocks.find(b => b.id === 'b1');
b1.items.push({ id: 't6', name: 'Энергия', kind: 'bar', cur: 6, max: 10, temp: 0, color: 'teal' });
h.info.find(f => f.k === 'Уровень').v = '5';
h.skills.unshift({ id: 'g0', name: 'Приёмы разбойника', open: true, track: 't6', items: [
  { id: 'r1', name: 'Ловкий манёвр', value: '', mark: 0, note: 'Уходит из-под удара.', params: [{ id: 'a1', k: 'Урон', v: '2d6' }, { id: 'a2', k: 'Действие', v: 'бонусное' }], cost: { n: 2, t: 't6' }, tags: ['Бонусное'] },
  { id: 'r2', name: 'Удар из тени', value: '', mark: 0, note: 'Скрытая атака с преимуществом.', params: [{ id: 'a3', k: 'Урон', v: '4d6' }], cost: { n: 4, t: 't6' }, lvl: 5, tags: ['Действие'] },
  { id: 'r3', name: 'Исчезновение', value: '', mark: 0, note: '', params: [{ id: 'a4', k: 'Длительность', v: '1 мин' }], cost: { n: 6, t: 't6' }, lvl: 7, tags: ['Бонусное'] },
  { id: 'r4', name: 'Второе дыхание', value: '', mark: 0, note: 'Восстановить 1d10 + уровень хитов.', uses: { cur: 1, max: 2, note: 'после короткого отдыха' }, tags: ['Бонусное'] },
  { id: 'r5', name: 'Вдохновение барда, очень длинное название приёма', value: '+4', mark: 1, note: '', uses: { cur: 3, max: 5, note: '' }, cost: { n: 1, t: 't6' }, tags: ['Реакция'] },
] });
const q2 = h.bag.groups[1];
q2.items.push({ id: 'x9', name: 'Стрелы', qty: 18, note: '', params: [{ id: 'w1', k: 'Вес', v: '0,05 фнт' }], worn: false, pm: true });
q2.items.push({ id: 'x10', name: 'Жезл волшебных стрел', qty: 1, note: '', params: [{ id: 'w2', k: 'Вес', v: '1 фнт' }], worn: false, ch: { cur: 5, max: 7, note: 'на рассвете' } });
h.bag.groups[0].items.forEach((it, i) => it.params.push({ id: 'ww' + i, k: 'Вес', v: ['2 фнт', '2 фнт', '10 фнт'][i] }));
h.bag.groups.push({ id: 'q9', name: 'Сумка хранения', open: true, nosum: true, items: [{ id: 'x11', name: 'Палатка', qty: 1, note: '', params: [{ id: 'w3', k: 'Вес', v: '20 фнт' }], worn: false }] });
h.opts = { bag: { sum: 'Вес', cap: 30 } };
h.blocks.find(b => b.id === 'b5').items.push({ id: 'e5', name: 'Колчан', value: '', sub: '', note: '', ref: 'x9' });
module.exports = h;
