// Пример заполненного героя для тестов и снимков (не попадает в приложение).
const t = Date.now();
const hero = {
  id: 'lira01', v: 1, name: 'Лира Тёмная Ветвь', created: t, updated: t,
  portrait: { g: 'welf-f-ranger' },
  info: [
    { id: 'i1', k: 'Раса', v: 'Лесной эльф' }, { id: 'i2', k: 'Класс', v: 'Следопыт' },
    { id: 'i3', k: 'Уровень', v: '5' }, { id: 'i4', k: 'Предыстория', v: 'Отшельница' },
  ],
  blocks: [
    { id: 'b1', type: 'tracks', title: 'Здоровье и ресурсы', items: [
      { id: 't1', name: 'Здоровье', kind: 'health', cur: 31, max: 44, temp: 5, color: 'red' },
      { id: 't2', name: 'Ячейки 1 круга', kind: 'pips', cur: 3, max: 4, temp: 0, color: 'gold' },
      { id: 't3', name: 'Ячейки 2 круга', kind: 'pips', cur: 2, max: 2, temp: 0, color: 'violet' },
      { id: 't4', name: 'Стрелы', kind: 'counter', cur: 18, max: 0, temp: 0, color: 'steel' },
      { id: 't5', name: 'Опыт', kind: 'bar', cur: 7200, max: 14000, temp: 0, color: 'blue' },
    ] },
    { id: 'b2', type: 'conds', w: 6, title: 'Состояния', items: [{ id: 'c1', name: 'Концентрация' }, { id: 'c2', name: 'Отравлена' }] },
    { id: 'b3', type: 'stats', title: 'Характеристики', items: [
      { id: 's1', name: 'Сила', value: '10', sub: '', note: '' }, { id: 's2', name: 'Ловкость', value: '16', sub: '+2', note: 'Спасбросок с владением. +2 от расы' },
      { id: 's3', name: 'Телосложение', value: '14', sub: '+2', plus: false, note: 'Пометка: модификатор' }, { id: 's4', name: 'Интеллект', value: '12', sub: '', note: '' },
      { id: 's5', name: 'Мудрость', value: '15', sub: '+1', note: '' }, { id: 's6', name: 'Харизма', value: '8', sub: '', note: '' },
    ] },
    { id: 'b4', type: 'stats', w: 6, title: 'Бой', items: [
      { id: 's7', name: 'КД', value: '15', sub: '', note: 'Кожаный доспех + Лов' }, { id: 's8', name: 'Инициатива', value: '+4', sub: '', note: '' },
      { id: 's9', name: 'Скорость', value: '35 фт', sub: '', note: '' }, { id: 's10', name: 'Бонус мастерства', value: '+3', sub: '', note: '' },
    ] },
    { id: 'b5', type: 'gear', title: 'Броня', items: [
      { id: 'e1', name: 'Голова', value: '', sub: '', note: '', ref: '' },
      { id: 'e2', name: 'Нагрудник', value: 'Кожаный доспех', sub: 'КД 11', note: '', ref: 'x3' },
      { id: 'e3', name: 'Плащ', value: 'Эльфийский плащ', sub: '', note: 'Помеха тем, кто ищет меня взглядом.', ref: '' },
      { id: 'e4', name: 'Правая рука', value: 'Длинный лук', sub: '1d8', note: '', ref: 'x1' },
    ] },
    { id: 'b6', type: 'note', title: 'Языки и владения', text: 'Общий, эльфийский, сильван.\nЛуки, лёгкие доспехи, щиты. Набор травника.' },
  ],
  skills: [
    { id: 'g1', name: 'Ловкость', open: true, items: [
      { id: 'k1', name: 'Акробатика', value: '+4', mark: 0, note: '' },
      { id: 'k2', name: 'Скрытность', value: '+10', mark: 2, note: 'Экспертиза. Помеха в тяжёлой броне.' },
      { id: 'k3', name: 'Ловкость рук', value: '+4', mark: 0, note: '' },
    ] },
    { id: 'g2', name: 'Мудрость', open: true, items: [
      { id: 'k4', name: 'Внимательность', value: '+6', mark: 1, note: '' },
      { id: 'k5', name: 'Выживание', value: '+6', mark: 1, note: '' },
      { id: 'k6', name: 'Уход за животными', value: '+3', mark: 0, note: '' },
    ] },
    { id: 'g3', name: 'Умения следопыта', open: true, items: [
      { id: 'k7', name: 'Избранный враг: гоблиноиды', value: '', mark: 0, note: 'Преимущество на выслеживание и знания о них.' },
      { id: 'k8', name: 'Метка охотника', value: '1d6', mark: 0, note: 'Бонусное действие, концентрация, 1 час.' },
    ] },
  ],
  bag: {
    money: [{ id: 'm1', name: 'ЗМ', value: 124 }, { id: 'm2', name: 'СМ', value: 37 }, { id: 'm3', name: 'ММ', value: 5 }],
    groups: [
      { id: 'q1', name: 'Снаряжение', open: true, items: [
        { id: 'x1', name: 'Длинный лук', qty: 1, note: 'Подарок наставника.', params: [{ id: 'p1', k: 'Урон', v: '1d8 колющий' }, { id: 'p2', k: 'Дальность', v: '150/600' }], worn: true, pin: false },
        { id: 'x2', name: 'Короткий меч', qty: 2, note: '', params: [{ id: 'p3', k: 'Урон', v: '1d6 колющий' }], worn: true, pin: false },
        { id: 'x3', name: 'Кожаный доспех', qty: 1, note: '', params: [{ id: 'p4', k: 'КД', v: '11 + Лов' }], worn: true, pin: false },
      ] },
      { id: 'q2', name: 'Расходники', open: true, items: [
        { id: 'x4', name: 'Зелье лечения', qty: 2, note: 'Восстанавливает 2d4+2 хита.', params: [], worn: false, pin: true },
        { id: 'x5', name: 'Противоядие', qty: 0, note: '', params: [], worn: false, pin: false },
        { id: 'x6', name: 'Факел', qty: 5, note: '', params: [], worn: false, pin: true },
      ] },
      { id: 'q3', name: '', open: true, items: [
        { id: 'x7', name: 'Верёвка пеньковая, 50 футов', qty: 1, note: '', params: [{ id: 'p5', k: 'Вес', v: '10 фнт' }], worn: false, pin: false },
      ] },
    ],
  },
  notes: [
    { id: 'n1', title: 'Задание кузнеца', text: 'Найти пропавшего ученика в старых шахтах к северу от Фандалина.\nНаграда — 50 зм и починка лука.', t: t - 3600e3 },
    { id: 'n2', title: '', text: 'Гундрен Камнеискатель — дварф, нанял нас.\nСильдар Халлвинтер — рыцарь, друг.', t: t - 86400e3 * 3 },
    { id: 'n3', title: 'Купить в городе', text: '[x] Стрелы, 20 штук\n[ ] Верёвка\n[ ] Противоядие', t: t - 86400e3, pin: true },
  ],
};
const by = id => hero.blocks.find(b => b.id === id);
hero.blocks = ['b3', 'b1', 'b2', 'b4', 'b5', 'b6'].map(by);
module.exports = hero;
