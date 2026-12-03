// Живой тест «Листа героя»: проходит все сценарии как игрок. Печатает OK/FAIL и «ИТОГ: a из b».
// Запуск: python3 -m http.server 8765 (в корне) и  node tools/test.cjs   (BROWSER=webkit — Safari-движок)
const pw = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const BROWSER = process.env.BROWSER || 'chromium';

let ok = 0, all = 0;
const check = (name, cond, extra = '') => { all++; if (cond) ok++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra ? ' — ' + extra : ''}`); };

(async () => {
  // sw.js собран по текущим файлам
  try { execFileSync('python3', [path.join(__dirname, 'build.py'), '--check'], { stdio: 'pipe' }); check('sw.js собран по текущим файлам', true); }
  catch (e) { check('sw.js собран по текущим файлам', false, 'запусти python3 tools/build.py'); }

  const b = await pw[BROWSER].launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: BROWSER !== 'firefox', acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  // Safari пишет в консоль, что не знает interactive-widget из viewport (это нужно Android): не ошибка страницы
  p.on('console', m => { if (m.type() === 'error' && !/Viewport argument key/.test(m.text())) errs.push(m.text()); });
  const wait = (ms = 280) => p.waitForTimeout(ms);
  const txt = async sel => ((await p.locator(sel).first().textContent()) || '').replace(/\s+/g, ' ').trim();
  const count = sel => p.locator(sel).count();
  const tap = async (sel) => { try { await p.locator(sel).first().click({ timeout: 6000 }); } catch (e) { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); throw new Error('не нажалось: ' + sel + ' — ' + String(e.message).split('\n').slice(0, 6).join(' / ')); } await wait(); };
  const done = async () => { await p.locator('.sheet-f .btn.primary').last().click(); await wait(320); };
  const editOn = () => tap('[aria-label^="Правка листа"]');
  const editOff = () => tap('.edit-done');   // 1.2.0: «Готово» в шапке (галочка) или в строке сверху
  const closeSheets = async () => { for (let i = 0; i < 3 && await count('.sheet'); i++) { await p.keyboard.press('Escape'); await wait(300); } };
  const keypad = async digits => { for (const d of String(digits)) await p.locator(`.kp:text-is("${d}")`).click(); };
  const tab = async name => { await p.locator(`.tabbar .tab:has-text("${name}")`).click(); await wait(); };
  const undo = async () => { await p.locator('.toast-a').click(); await wait(); };

  await p.goto(BASE);
  await p.waitForSelector('.welcome');
  const wh = await count('.welcome h1');
  check('первый запуск: экран приветствия', wh === 1, wh + ' заголовков; ' + (await p.locator('#app').innerHTML()).slice(0, 300));

  // ---- герой и профиль ----
  await tap('text=Создать героя');
  check('новый герой открывает профиль', await txt('.sheet-h h2') === 'Профиль героя');
  await p.locator('.inp-name').fill('Лира');
  await tap('.chip:has-text("Раса")');
  await p.locator('.info-v').first().fill('Эльф');
  await tap('.chip:has-text("Уровень")');
  await p.locator('.info-v').nth(1).fill('3');
  await done();
  check('имя в шапке', await txt('.hero-name') === 'Лира');
  check('подпись под именем: «Эльф» (уровень не в подписи)', await txt('.hero-sub') === 'Эльф', await txt('.hero-sub'));
  check('уровень кружком на портрете: 3', await txt('.hero-head .pt-lvl') === '3');
  check('пустой лист без предустановок (только шапка)', await count('.blk:not(.blk-head)') === 0 && await count('.blk-head') === 1 && (await txt('.empty-t')) === 'Лист пока пуст');

  // ---- характеристики ----
  await tap('.empty .btn.primary');
  await tap('.type-row:has-text("Характеристики")');
  check('блок «Характеристики» добавлен и сразу открыта новая плитка', await count('.blk-stats') === 1 && (await txt('.sheet-h h2')) === 'Новая характеристика');
  await p.locator('.sheet-b .inp').first().fill('Сила');
  await p.locator('.stepper.big .step-b[aria-label="Больше"]').click();
  await p.locator('.stepper.big .step-b[aria-label="Больше"]').click();
  await wait();
  check('степпер: 10 → 12', await p.locator('.step-in').inputValue() === '12');
  await tap('.chip:has-text("по D&D")');
  check('подсказка D&D подставила +1', (await p.locator('.sheet-b .inp-row').nth(1).locator('.inp').inputValue()) === '+1');
  await done();
  check('плитка: СИЛА 12 +1 (D&D — пометка)', (await txt('.tile')).replace(/\s/g, '') === 'Сила12+1', await txt('.tile'));
  await tap('.tile');
  await tap('.seg-sm button:has-text("Складывать")');
  check('прибавка: в шторке «На плитке: 13 (12 + 1)»', (await txt('.field-note')) === 'На плитке: 13 (12 + 1)', await txt('.field-note'));
  await done();
  check('плитка показывает сумму 13 и мелко «12 + 1»', (await txt('.tile .tile-v')) === '13' && (await txt('.tile .tile-s')) === '12 + 1', await txt('.tile'));
  const tw = await p.locator('.tile').first().evaluate(t => t.getBoundingClientRect().width / t.closest('.tiles').getBoundingClientRect().width);
  check('плитки по 3 в ряд на телефоне', tw > 0.28 && tw < 0.36, tw.toFixed(2));
  check('без правки кнопки «Добавить блок» нет', await count('.add-block') === 0);
  await editOn();
  check('в правке «Добавить блок» есть', await count('.add-block') === 1);
  await tap('.add-block');
  check('в «Добавить блок» нет «В блок …»: всегда новый', await count('.type-h.into') === 0 && (await txt('.type-row:has-text("Характеристики") .type-h')) !== 'В блок «Характеристики»');
  await tap('.type-row:has-text("Характеристики")');
  check('«Характеристики» второй раз: отдельный новый блок', await count('.blk-stats') === 2 && (await txt('.sheet-h h2')) === 'Новая характеристика' && await count('.tile') === 2);
  await p.keyboard.press('Escape'); await wait(350);
  await p.locator('.blk-cell:has(.blk-stats)').nth(1).locator('.blk-tools .danger').click(); await wait();
  check('второй блок удалён', await count('.blk-stats') === 1);
  await editOff();
  await tap('.blk-stats .blk-act');
  await p.keyboard.press('Escape'); await wait(350);
  check('пустая новая плитка не остаётся', await count('.tile') === 1);
  // знак: в минус и обратно — без лишнего «+»; «+» у значения помнится
  const stepIn = () => p.locator('.step-in').inputValue();
  const steps = async (lbl, n) => { for (let i = 0; i < n; i++) await p.locator(`.stepper.big .step-b[aria-label="${lbl}"]`).click(); await wait(); };
  await tap('.blk-stats .blk-act');
  await p.locator('.sheet-b .inp').first().fill('Удача');
  await p.locator('.step-in').fill('1');
  await steps('Меньше', 2);
  const neg = await stepIn();
  await steps('Больше', 2);
  const back = await stepIn();
  check('знак: 1 → −1 → 1 без «+»', neg === '-1' && back === '1', neg + ' → ' + back);
  await p.locator('.step-in').fill('+2');
  await steps('Меньше', 3);
  await steps('Больше', 3);
  check('знак: +2 → −1 → +2, «+» на месте', (await stepIn()) === '+2', await stepIn());
  await tap('.sheet-f .btn:has-text("Ещё одну")');
  check('«Ещё одну»: сразу следующая плитка', (await txt('.sheet-h h2')) === 'Новая характеристика' && await count('.tile') === 3, await count('.tile') + '');
  await p.keyboard.press('Escape'); await wait(350);
  check('пустая «ещё одна» не остаётся', await count('.tile') === 2);
  await tap('.tile:has-text("Удача")'); await tap('.sheet-f .btn.danger');
  check('плитка удалена из шторки', await count('.tile') === 1);

  // ---- шкалы ----
  await editOn();
  await tap('.add-block');
  await tap('.type-row:has-text("Шкалы")');
  check('новая шкала: шторка настройки', await txt('.sheet-h h2') === 'Новая шкала');
  await p.locator('.sheet-b .inp').first().fill('Здоровье');
  await tap('.kind:has-text("Здоровье")');
  await p.locator('.step-in').first().fill('20');
  await done();
  await editOff();
  check('здоровье 20/20', (await txt('.trk-health .trk-num')).startsWith('20/20'), await txt('.trk-health .trk-num'));
  await tap('.trk-health .trk-main'); await keypad(7);
  check('касание числа: ввод урона, предпросмотр «20 → 13»', await txt('.kp-prev') === '20 → 13');
  await tap('.track-sheet .btn.big');
  check('урон 7: 13/20', (await txt('.trk-health .trk-num')).startsWith('13/20'));
  await undo();
  check('«Отменить» вернул 20', (await txt('.trk-health .trk-num')).startsWith('20/20'));
  await tap('.trk-health .trk-main');
  await tap('.seg button:has-text("Временные")'); await keypad(4); await tap('.track-sheet .btn.big');
  check('временные 4', (await txt('.trk-temp')) === '4');
  await tap('.trk-health .trk-main'); await keypad(6); await tap('.track-sheet .btn.big');
  check('урон сначала снимает временные: 18/20 без щита', (await txt('.trk-health .trk-num')).startsWith('18/20') && await count('.trk-temp') === 0, await txt('.trk-health .trk-num'));
  await tap('.trk-health .trk-main'); await tap('.seg button:has-text("Лечение")'); await keypad(30); await tap('.track-sheet .btn.big');
  check('лечение не выше максимума', (await txt('.trk-health .trk-num')).startsWith('20/20'));
  check('больших кнопок «Урон/Лечение» нет', await count('.trk-health .btn.dmg, .trk-health .btn.heal, .trk-acts') === 0);
  // «−» и «+» по краям шкалы, шаг 1
  const hp = () => txt('.trk-health .trk-num');
  await tap('.trk-health .trk-pm[aria-label^="Урон 1"]');
  check('«−» у края: 19/20', (await hp()).startsWith('19/20'), await hp());
  await tap('.trk-health .trk-pm[aria-label^="Лечение 1"]');
  check('«+» у края: 20/20', (await hp()).startsWith('20/20'), await hp());
  // отмена на несколько шагов и «Вернуть на шаг вперёд»
  await wait(1000);
  await tap('.trk-health .trk-pm[aria-label^="Урон 1"]'); await wait(1000);
  await tap('.trk-health .trk-pm[aria-label^="Урон 1"]'); await wait(1000);
  const fromMenu = async n => { await tap('[aria-label="Меню"]'); await p.locator('.undo-sec .menu-row').nth(n).click(); await wait(350); };
  await fromMenu(0);
  const u1 = await hp();
  await fromMenu(0);
  const u2 = await hp();
  check('отмена по шагам: 18 → 19 → 20', u1.startsWith('19/20') && u2.startsWith('20/20'), u1 + ' / ' + u2);
  await fromMenu(1);
  check('«Вернуть на шаг вперёд»: 19/20', (await hp()).startsWith('19/20'), await hp());
  await fromMenu(1);
  check('ещё шаг вперёд: 18/20', (await hp()).startsWith('18/20'), await hp());
  // кружки
  await tap('.blk-tracks .blk-act[aria-label="Добавить шкалу"]');
  await p.locator('.sheet-b .inp').first().fill('Ячейки');
  await tap('.kind:has-text("Кружки")');
  await done();
  check('кружки 3 из 3', await count('.trk-pips .pip.on') === 3);
  await tap('.trk-pips .pip >> nth=2');
  check('касание последнего кружка тратит его', await count('.trk-pips .pip.on') === 2);
  await tap('.trk-pips .pip >> nth=2');
  check('повторное касание возвращает', await count('.trk-pips .pip.on') === 3);
  await tap('.trk-health .trk-main'); await keypad(5); await tap('.track-sheet .btn.big');
  await tap('.restore');
  check('«Восстановить всё» вернул здоровье', (await txt('.trk-health .trk-num')).startsWith('20/20'));

  // ---- состояния ----
  await editOn();
  await tap('.add-block');
  await tap('.type-row:has-text("Состояния")');
  await p.locator('.sheet-b .inp').fill('Отравлен');
  await done();
  await editOff();
  check('состояние добавлено', await txt('.cond:not(.add)') === 'Отравлен');
  await tap('.cond:not(.add)');
  check('касание снимает состояние', await count('.cond:not(.add)') === 0);
  await undo();
  check('«Отменить» вернул состояние', await count('.cond:not(.add)') === 1);

  // ---- навыки ----
  await tab('Навыки');
  check('навыков нет: пустой экран', (await txt('.empty-t')) === 'Навыков пока нет');
  await tap('.empty .btn.primary');
  await p.locator('.sheet-b .inp').first().fill('Скрытность');
  for (let i = 0; i < 5; i++) await p.locator('.stepper.big .step-b[aria-label="Больше"]').click();
  await tap('.seg button:has-text("◆◆")');
  await done();
  check('навык в списке со значением 5', (await txt('.row-main')).includes('Скрытность') && (await txt('.row-v')) === '5', await txt('.row-main'));
  check('без правки кнопки «Группа» нет', await count('.add-block') === 0);
  await editOn();
  await tap('.add-block');
  await p.locator('.sheet-b .inp').fill('Магия');
  await done();
  await editOff();
  check('группа «Магия» появилась', await count('.grp-h:has-text("Магия")') === 1);
  await tap('.grp:has(.grp-t:text-is("Магия")) .add-row');
  await p.locator('.sheet-b .inp').first().fill('Огненный шар');
  await p.locator('.sheet-b textarea').fill('8d6 огнём, радиус 20 фт');
  await done();
  await tap('.grp:has(.grp-t:text-is("Магия")) .add-row');
  await p.locator('.sheet-b .inp').first().fill('Щит');
  await done();
  check('в «Магии» 2 навыка', await count('.grp:has(.grp-t:text-is("Магия")) .row-main') === 2);
  check('поиска нет при коротком списке', await count('.search') === 0);
  for (const n of ['Атлетика', 'Акробатика', 'История']) { await tap('.grp:first-child .add-row'); await p.locator('.sheet-b .inp').first().fill(n); await done(); }
  await p.locator('.search .inp').fill('огн'); await wait();
  check('поиск «огн» находит одно', await count('.row-main') === 1 && (await txt('.row-main')).includes('Огненный шар'));
  await tap('.search .icon-btn');
  await tap('.grp-h:has-text("Магия")');
  check('группа сворачивается', await count('.grp.closed') === 1);
  await tap('.grp-h:has-text("Магия")');
  await tap('.row-main:has-text("Скрытность")');
  await tap('.sheet .chip:has-text("Магия")');
  await done();
  check('навык перенесён в другую группу', await count('.grp:has(.grp-t:text-is("Магия")) .row-main') === 3);
  for (const n of ['Атлетика', 'Акробатика', 'История']) { await tap(`.row-main:has-text("${n}")`); await tap('.sheet-f .btn.danger'); }
  check('удаление навыков из шторки', await count('.row-main') === 3);

  // ---- сумка ----
  await tab('Сумка');
  await tap('.coin.add');
  await tap('.chip:text-is("ЗМ")');
  await keypad(50);
  await tap('.track-sheet .btn.big');
  check('монеты: ЗМ 50', (await txt('.coin:not(.add)')).replace(/\s/g, '') === 'ЗМ50');
  await tap('.coin:not(.add)'); await tap('.seg button:has-text("Потратить")'); await keypad(15); await tap('.track-sheet .btn.big');
  check('потратил 15: ЗМ 35', (await txt('.coin:not(.add)')).replace(/\s/g, '') === 'ЗМ35');
  await tap('.empty .btn.primary');
  await p.locator('.sheet-b .inp').first().fill('Зелье лечения');
  await p.locator('.stepper.big .step-b[aria-label="Больше"]').click();
  check('в предмете нет «Под рукой»', await count('.tgl:has-text("Под рукой")') === 0);
  await tap('.chip:has-text("Вес")');
  await p.locator('.info-v').fill('0,5 фнт');
  await done();
  check('предмет: количество 2 крупно и «Вес: 0,5 фнт»', (await txt('.row-qb')) === '2' && (await txt('.row-s')) === 'Вес: 0,5 фнт', await txt('.row-main'));
  await tap('.grp .add-row');
  await p.locator('.sheet-b .inp').first().fill('Кольчуга');
  await done();

  // ---- снаряжение ----
  await tab('Герой');
  check('блока «Под рукой» нет', await count('.blk-pinned') === 0);
  await editOn();
  await tap('.add-block');
  await tap('.type-row:has-text("Снаряжение")');
  check('снаряжение: сразу название и слоты', (await txt('.sheet-h h2')) === 'Новое снаряжение');
  await p.locator('.sheet-b .inp').first().fill('Броня');
  await tap('.sheet .chip:has-text("Голова")');
  await tap('.sheet .chip:has-text("Нагрудник")');
  await p.locator('.sheet-b .inp-row .inp').fill('Хвост');
  await p.keyboard.press('Enter'); await wait();
  check('слоты из подсказок и свой', await count('.sheet .list-card .row') === 3, (await count('.sheet .list-card .row')) + '');
  await done();
  await editOff();
  const gv = slot => txt(`.blk-gear .gear-row:has-text("${slot}") .gear-v`);
  check('блок «Броня» с тремя слотами', (await txt('.blk-gear .blk-tb')) === 'Броня' && await count('.blk-gear .gear-row') === 3, await txt('.blk-gear .blk-tb'));
  await tap('.blk-gear .gear-row:has-text("Голова") .row-main');
  await p.locator('.sheet-b .inp').first().fill('Шлем стража');
  await done();
  check('слот «Голова»: Шлем стража', (await gv('Голова')) === 'Шлем стража', await gv('Голова'));
  await tap('.blk-gear .gear-row:has-text("Нагрудник") .row-main');
  await tap('.sheet .btn:has-text("Из сумки")');
  await tap('.sheet .row-main:has-text("Кольчуга")');
  await done();
  check('из сумки: Нагрудник — Кольчуга', (await gv('Нагрудник')) === 'Кольчуга', await gv('Нагрудник'));
  await tab('Сумка');
  check('в сумке кольчуга «Надето»', await count('.row:has-text("Кольчуга") .badge:has-text("Надето")') === 1);
  await tab('Герой');

  // ---- записи ----
  await tab('Записи');
  await tap('.empty .btn.primary');
  await p.locator('.inp-title').fill('Квест');
  await p.locator('.sheet-b textarea').fill('Найти пропавший меч');
  await done();
  check('запись в списке', (await txt('.note-t')) === 'Квест' && (await txt('.note-x')) === 'Найти пропавший меч');
  await tap('.add-block.top');
  await p.keyboard.press('Escape'); await wait(350);
  check('пустая запись не сохраняется', await count('.note-card') === 1);

  // ---- правка листа: ничего не сдвигается ----
  await tab('Герой');
  const hs = () => p.locator('.blk-cell').evaluateAll(cs => cs.map(c => Math.round(c.getBoundingClientRect().height)).join(','));
  await tap('[aria-label^="Правка листа"]');
  check('режим правки включён', await count('.topbar.editing') === 1);
  await p.locator('.blk-cell:has(.blk-stats) [aria-label="Настроить блок"]').click(); await wait();
  await tap('.sheet .toggle-row:has-text("Показывать заголовок")');
  await done();
  await editOff();
  const h0 = await hs();
  await tap('[aria-label^="Правка листа"]');
  const h1 = await hs();
  check('скрытый заголовок не появляется в правке', await count('.blk-stats .blk-h') === 0);
  check('правка не меняет размер блоков', h0 === h1, h0 + ' / ' + h1);
  await p.locator('.blk-cell:has(.blk-stats) [aria-label="Настроить блок"]').click(); await wait();
  await tap('.sheet .toggle-row:has-text("Показывать заголовок")');
  await done();
  await tap('.tile-edit .icon-btn.danger');
  check('плитка удалена в правке', await count('.tile') === 0);
  await undo();
  check('«Отменить» вернул плитку', await count('.tile') === 1);
  const blkTitles = () => p.locator('.blk .blk-tb').allTextContents();
  const t0 = await blkTitles();
  // тащим «Шкалы» (3-й блок) так, чтобы их середина встала на середину «Характеристик» (2-й, после шапки)
  const g = p.locator('.blk-cell').nth(2).locator('.blk-tools .grip');
  await g.scrollIntoViewIfNeeded();
  const gb = await g.boundingBox();
  const tb = await p.locator('.blk-cell').nth(2).boundingBox();
  const fb = await p.locator('.blk-cell').nth(1).boundingBox();
  const dy = (fb.y + fb.height / 2) - (tb.y + tb.height / 2);
  await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await p.mouse.down();
  for (let i = 1; i <= 12; i++) await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2 + dy * i / 12);
  await wait(250);
  const moved = await p.locator('.blk-cell').nth(1).evaluate(c => c.style.transform);
  check('при перетаскивании сосед отъезжает', /translate/.test(moved), moved || 'нет сдвига');
  await p.mouse.up();
  await wait(400);
  const t1 = await blkTitles();
  check('перетаскивание блока вверх', t1[0] === t0[1] && t1[1] === t0[0], t0.join(' | ') + ' → ' + t1.join(' | '));
  check('шапка осталась первой', await p.locator('.blk-cell').first().locator('.blk-head').count() === 1);
  // ---- блоки-виджеты: уголок ----
  const cell0 = p.locator('.blk-cell:has(.blk-stats)').first();
  const span = async () => cell0.evaluate(c => getComputedStyle(c).gridColumnStart + " " + getComputedStyle(c).gridRowStart + (c.classList.contains('fixed') ? ' fixed' : ''));
  const drag = async (dx, dy) => {
    const r = await cell0.locator('.blk-rs').boundingBox();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 10; i++) await p.mouse.move(x + dx * i / 10, y + dy * i / 10);
    await p.mouse.up(); await wait(300);
  };
  const cw = (await cell0.boundingBox()).width;
  await drag(-cw / 2, 2);
  const s1 = await span();
  check('уголок вбок: полширины, высота по содержимому', s1.startsWith('span 6 ') && !s1.endsWith('fixed'), s1);
  await drag(0, 90);
  const s2 = await span();
  check('уголок вниз: своя высота', s2.endsWith('fixed'), s2);
  check('после уголка можно «Отменить»', (await txt('.toast')).includes('Размер блока изменён'));
  await cell0.locator('[aria-label="Настроить блок"]').click(); await wait();
  check('шестерёнка открывает настройку блока', (await txt('.sheet-sub')) === 'Настройка блока');
  await tap('.sheet .seg button:has-text("По содержимому")');
  check('«По содержимому» возвращает авто', !(await span()).endsWith('fixed'));
  await done();

  // ---- вид блока: от размера и вручную ----
  const trCell = p.locator('.blk-cell:has(.blk-tracks)').first();
  const setW = async (cell, cols) => {   // ширина уголком: ровно cols из 12
    const gw = (await p.locator('.blocks').boundingBox()).width, cb = await cell.boundingBox(), r = await cell.locator('.blk-rs').boundingBox();
    const dx = cols / 12 * gw - cb.width, x = r.x + r.width / 2, y = r.y + r.height / 2;
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 8; i++) await p.mouse.move(x + dx * i / 8, y + 1);
    await p.mouse.up(); await wait(300);
  };
  const cfg = async (cell, ...btns) => { await cell.locator('[aria-label="Настроить блок"]').click(); await wait(); for (const b of btns) await tap(`.sheet .seg button:text-is("${b}")`); await done(); };
  await setW(trCell, 4);
  check('шкалы в узком блоке сами стали кольцами', await count('.blk-tracks .ring-box') >= 2 && await count('.blk-tracks .trk') === 0);
  await setW(trCell, 12);
  await cfg(trCell, 'Тонкие');
  check('вид «Тонкие» закреплён, «−»/«+» на месте', await count('.blk-tracks .tracks.slim') === 1 && await count('.blk-tracks .trk-pm') === 2);
  await cfg(trCell, 'Числа');
  check('вид «Числа»', await count('.blk-tracks .minis.num .mini') >= 2);
  await cfg(trCell, 'Авто');
  check('«Авто» во всю ширину — полные полосы', await count('.blk-tracks .tracks:not(.slim)') === 1 && await count('.blk-tracks .trk') >= 2);
  const cdCell = p.locator('.blk-cell:has(.blk-conds)').first();
  await cfg(cdCell, 'Счётчик');
  check('состояния счётчиком', (await txt('.cond-count b')) === '1');
  await cfg(cdCell, 'Авто');

  // ---- перенос шкалы в отдельный блок и обратно ----
  const trTitle = await trCell.locator('.blk-tb').textContent();
  await tap('.blk-tracks .trk-pips .trk-label');
  check('в настройке шкалы есть выбор блока', await count('.sheet .chip:has-text("Отдельный блок")') === 1);
  await tap('.sheet .chip:has-text("Отдельный блок")');
  const lone = p.locator('.blk-cell:has(.blk-tracks)').nth(1);
  check('вынесено: второй блок шкал в треть ширины', await count('.blk-tracks') === 2 && (await lone.evaluate(c => getComputedStyle(c).gridColumnStart)) === 'span 4');
  await lone.locator('.mini, .trk-label, .trk-main').first().click(); await wait();
  await tap(`.sheet .chip:has-text("${trTitle || 'Шкалы'}")`);
  check('возвращено: пустой отдельный блок исчез', await count('.blk-tracks') === 1 && await count('.trk-pips') === 1);

  // ---- сбросить раскладку ----
  const colsNow = () => p.locator('.blk-cell').evaluateAll(cs => cs.map(c => getComputedStyle(c).gridColumnStart).join(','));
  await setW(trCell, 6);
  const layout0 = await colsNow();
  await tap('.reset-layout');
  check('«Сбросить раскладку» сначала спрашивает (Г10)', await p.locator('.reset-confirm').count() === 1 && (await colsNow()) === layout0);
  await tap('.reset-confirm .btn.danger-fill');
  check('«Сбросить раскладку»: все блоки во всю ширину', (await p.locator('.blk-cell').evaluateAll(cs => cs.every(c => getComputedStyle(c).gridColumnStart === 'span 12'))));
  await undo();
  check('«Отменить» вернул раскладку', (await colsNow()) === layout0 && layout0.includes('span 6'), layout0);
  await editOff();
  check('режим правки выключен', await count('.topbar.editing') === 0);

  // ---- сохранение ----
  await p.reload(); await p.waitForSelector('.topbar'); await wait(400);
  check('после перезагрузки: имя', await txt('.hero-name') === 'Лира');
  check('после перезагрузки: раскладка сохранилась', (await colsNow()) === layout0, await colsNow());
  check('после перезагрузки: кружки и состояние', await count('.trk-pips .pip.on') === 3 && await count('.cond:not(.add)') === 1);

  // ---- журнал: ☰ → «Настройки» (1.6.0) ----
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("Настройки")');
  await tap('.menu-row:has-text("Журнал изменений")');
  const jr = await p.locator('.jr-row').allTextContents();
  check('журнал: есть записи про здоровье и состояние', jr.some(x => /Здоровье/.test(x) && /→/.test(x)) && jr.some(x => /Наложено|Снято/.test(x)), jr.slice(0, 4).join(' | '));
  await tap('.sheet-h [aria-label="Закрыть"]');

  // ---- несколько героев ----
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("Новый герой")');
  await wait(300);
  await p.locator('.inp-name').fill('Борн');
  await done();
  check('второй герой открыт', await txt('.hero-name') === 'Борн');
  // 1.2.0: на «Герое» строки над шапкой нет — список героев в ☰ → «Мои герои»
  await tap('[aria-label="Меню"]'); await tap('.menu-row:has-text("Мои герои")');
  check('в списке два героя', await count('.hero-row') === 2);
  await tap('.hero-pick:has-text("Лира")');
  check('переключился обратно на Лиру', await txt('.hero-name') === 'Лира');

  // ---- файл героя ----
  await tap('[aria-label="Меню"]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.menu-row:has-text("Сохранить в файл")').click()]);
  const file = path.join(require('os').tmpdir(), 'lh-test-hero.json');
  await dl.saveAs(file);
  await p.keyboard.press('Escape'); await wait(350);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('файл героя: формат и имя', data.app === 'hero-sheet' && data.hero && data.hero.name === 'Лира', dl.suggestedFilename());
  await tap('[aria-label="Меню"]');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.menu-row:has-text("Открыть файл героя")').click()]);
  await fc.setFiles(file);
  await wait(500);
  check('загрузка файла: герой-копия открыт', (await txt('.hero-name')) === 'Лира (из файла)', await txt('.hero-name'));
  check('в копии те же навыки', (await (async () => { await tab('Навыки'); return count('.row-main'); })()) === 3);
  await tab('Герой');
  const [fc2] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await tap('[aria-label="Меню"]'); await p.locator('.menu-row:has-text("Открыть файл героя")').click(); })()]);
  fs.writeFileSync(file, 'не json');
  await fc2.setFiles(file);
  await wait(400);
  check('битый файл: понятная ошибка', (await txt('.toast-t')).includes('не файл героя'));
  await p.keyboard.press('Escape'); await wait(350);

  // ---- удалить героя ----
  await tab('Навыки');   // на других вкладках строка сверху закреплена: список героев с портрета в ней
  await tap('.tb-hero');
  await tap('.hero-row:has-text("из файла") [aria-label^="Действия"]');
  await tap('.menu-row:has-text("Удалить героя")');
  await tap('.confirm .btn.danger-fill');
  await wait(300);
  await closeSheets();
  check('герой удалён', !(await txt('.tb-name')).includes('из файла'), await txt('.tb-name'));
  await undo();
  await tap('.tb-hero');
  check('«Вернуть» восстановил героя', await count('.hero-row') === 3);
  await closeSheets();
  await tab('Герой');

  // ---- 1.6.0: меню в один экран, переключатели на странице «Настройки» ----
  await tap('[aria-label="Меню"]');
  const mfit = await p.evaluate(() => { const b = document.querySelector('.sheet-b'); return [b.scrollHeight, b.clientHeight]; });
  check('меню ☰ в один экран (390×844)', mfit[0] <= mfit[1] + 1, mfit.join(' / '));
  check('в меню нет переключателей, есть «Профиль героя» и «Настройки»', await count('.sheet .toggle-row') === 0 && await count('.sheet .menu-field') === 0 && await count('.menu-row:has-text("Профиль героя")') === 1 && await count('.menu-row:has-text("Настройки")') === 1);
  await tap('.menu-row:has-text("Профиль героя")');
  check('☰ → «Профиль героя» открывает профиль поверх меню', await txt('.sheet-h h2') === 'Профиль героя' && await count('.sheet-h [aria-label="Назад"]') === 1);
  await p.keyboard.press('Escape'); await wait(300);
  // ---- тема и размер ----
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("Настройки")');
  check('«Настройки»: тема, размер, во время игры, лист, приложение', await txt('.sheet-h h2') === 'Настройки' && (await p.locator('.sheet .menu-cap').allTextContents()).join('/') === 'Вид/Во время игры/Лист/Приложение', (await p.locator('.sheet .menu-cap').allTextContents()).join('/'));
  await tap('.menu-field .seg button:has-text("Светлая")');
  check('светлая тема', await p.evaluate(() => document.documentElement.dataset.theme) === 'light');
  await tap('.menu-field .seg button:has-text("Крупный")');
  check('крупный текст', await p.evaluate(() => getComputedStyle(document.documentElement).fontSize) === '20px');
  await tap('.menu-field .seg button:has-text("Обычный")');
  await tap('.menu-field .seg button:has-text("Тёмная")');
  await p.keyboard.press('Escape'); await wait(300);

  // ---- кнопка «Назад» телефона закрывает шторку ----
  await tap('.hh-cover');
  await p.goBack(); await wait(350);
  check('«Назад» закрывает шторку', await count('.sheet') === 0);

  // ---- свайпы между вкладками ----
  const swipe = (sel, x0, y0, x1, y1) => p.evaluate(([sel, x0, y0, x1, y1]) => {
    const tg = document.querySelector(sel);
    const fire = (type, x, y, on) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: on ? [{ identifier: 1, target: tg, clientX: x, clientY: y }] : [] });
      tg.dispatchEvent(e);
    };
    fire('touchstart', x0, y0, true);
    for (let k = 1; k <= 6; k++) fire('touchmove', x0 + (x1 - x0) * k / 6, y0 + (y1 - y0) * k / 6, true);
    fire('touchend', x1, y1, false);
  }, [sel, x0, y0, x1, y1]);
  const onTab = async () => { await wait(450); return txt('.tabbar .tab.on'); };
  await tab('Герой');
  await swipe('.hero-pane', 300, 420, 140, 430);
  check('свайп влево: Герой → Навыки', await onTab() === 'Навыки');
  check('после свайпа страница не моргает (анимация появления снята)', await p.evaluate(() => { const e = document.querySelector('.pane-in'); return !!e && getComputedStyle(e).animationName === 'none'; }));
  await swipe('.pane-in', 120, 420, 290, 410);
  check('свайп вправо: Навыки → Герой', await onTab() === 'Герой');
  await swipe('.hero-pane', 120, 420, 290, 410);
  check('свайп по кругу: Герой → Записи', await onTab() === 'Записи');
  await swipe('.pane-in', 200, 420, 180, 420);
  check('короткое движение не листает', await onTab() === 'Записи');
  await swipe('.pane-in', 200, 300, 260, 520);
  check('прокрутка вниз не листает', await onTab() === 'Записи');
  await swipe('.pane-in', 8, 420, 200, 420);
  check('от самого края не листает (жест «Назад»)', await onTab() === 'Записи');
  await tab('Герой');

  // ---- 1.2.0: ✎ ☰ в шапке, строка сверху выезжает, состояния в шапке, заголовки на кромке ----
  check('✎ и ☰ в шапке', await count('.hero-head .hh-act [aria-label^="Правка листа"]') === 1 && await count('.hero-head .hh-act [aria-label^="Меню"]') === 1);
  await p.evaluate(() => window.scrollTo(0, 0)); await wait(400);
  check('над шапкой строки нет', await count('.topbar.auto:not(.show)') === 1, await p.locator('.topbar').getAttribute('class'));
  await p.setViewportSize({ width: 390, height: 420 }); await wait(300);   // низкий экран: листу есть куда прокручиваться
  const room = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await p.evaluate(() => window.scrollTo(0, 400)); await wait(500);
  check('шапка ушла за край — строка выехала', await count('.topbar.auto.show') === 1, 'прокрутки ' + room + ' px; ' + await p.locator('.topbar').getAttribute('class'));
  await p.evaluate(() => window.scrollTo(0, 0)); await wait(500);
  check('наверху строка снова спрятана', await count('.topbar.auto:not(.show)') === 1);
  await p.setViewportSize({ width: 390, height: 844 }); await wait(300);
  await tab('Навыки');
  check('на других вкладках строка на месте', await count('.topbar.pinned.show') === 1);
  await tab('Герой');
  // заголовок карточки снаряжения стоит на её верхней кромке
  const edge = await p.evaluate(() => { const b = document.querySelector('.blk-gear:not(.bare)'); if (!b) return 'нет блока'; const t = b.querySelector('.blk-t').getBoundingClientRect(); return Math.round((t.top + t.bottom) / 2 - b.getBoundingClientRect().top); });
  check('заголовок «Броня» на кромке карточки', typeof edge === 'number' && Math.abs(edge) <= 2, String(edge));
  // состояния внутри шапки и обратно
  await editOn();
  check('в правке «Готово» в шапке на месте ✎', await count('.hero-head .hh-act .edit-done') === 1);
  await p.locator('.blk-cell:has(.blk-head) [aria-label="Настроить блок"]').click(); await wait();
  await tap('.head-inside .chip:has-text("Состояния")');
  await done();
  await editOff();
  check('состояния метками в шапке, в сетке их блока нет', await count('.hero-head .hh-conds .cond:not(.add)') === 1 && await count('.blk-cell .blk-conds') === 0);
  // 1.6.0 (аудит Г14): метки в шапке 36 px, в компактной шапке имя и подпись в две строки без «…»
  const chipH = await p.evaluate(() => [...document.querySelectorAll('.hero-head .hh-conds .cond')].map(e => Math.round(e.getBoundingClientRect().height)));
  check('метки состояний в шапке не ниже 36 px', chipH.length >= 2 && chipH.every(x => x >= 36), chipH.join());
  const g14 = await p.evaluate(() => { const hh = document.querySelector('.hero-head'); const had = hh.classList.contains('compact'); hh.classList.add('compact'); const n = getComputedStyle(hh.querySelector('.hero-name')), u = getComputedStyle(hh.querySelector('.hero-sub')); const r = [n.whiteSpace, n.textOverflow, u.whiteSpace]; if (!had) hh.classList.remove('compact'); return r; });
  check('компактная шапка: имя и подпись переносятся, без «…»', g14[0] === 'normal' && g14[1] !== 'ellipsis' && g14[2] === 'normal', g14.join());
  await p.setViewportSize({ width: 390, height: 420 }); await wait(300);
  await p.evaluate(() => window.scrollTo(0, 400)); await wait(500);
  check('шапка ушла — в строке счётчик состояний', await count('.topbar.show .tb-cond') === 1);
  await p.evaluate(() => window.scrollTo(0, 0)); await wait(400);
  await p.setViewportSize({ width: 390, height: 844 }); await wait(300);
  await editOn();
  await p.locator('.blk-cell:has(.blk-head) [aria-label="Настроить блок"]').click(); await wait();
  await tap('.head-inside .chip:text-is("Ничего")');
  await done();
  await editOff();
  check('и обратно в лист', await count('.hh-conds') === 0 && await count('.blk-conds .cond:not(.add)') === 1);

  // ---- 1.1: возможности по желанию ----
  // свернуть блок касанием заголовка
  await tap('.blk-cell:has(.blk-conds) .blk-tb');
  check('блок сворачивается касанием заголовка', await count('.blk-cell.folded .blk-conds') === 1 && await count('.blk-conds .cond') === 0);
  await tap('.blk-cell.folded .blk-act');
  check('и разворачивается обратно', await count('.blk-cell.folded') === 0 && await count('.blk-conds .cond:not(.add)') === 1);
  // шапка: что рядом, убрать и вернуть
  await tap('[aria-label^="Правка листа"]');
  await p.locator('.blk-cell:has(.blk-head) [aria-label="Настроить блок"]').click(); await wait();
  await tap('.sheet .chip:text-is("Состояния")');
  await done();
  const span0 = i => p.locator('.blk-cell').nth(i).evaluate(c => getComputedStyle(c).gridColumnStart);
  check('рядом с шапкой — «Состояния»', (await span0(0)) === 'span 8' && await p.locator('.blk-cell').nth(1).locator('.blk-conds').count() === 1 && (await span0(1)) === 'span 4', (await span0(0)) + ' ' + (await span0(1)));
  await tap('.blk-cell:has(.blk-head) [aria-label="Убрать шапку"]');
  check('шапку можно убрать', await count('.blk-head') === 0 && (await txt('.toast-t')).includes('Шапка убрана'));
  await undo();
  check('и вернуть', await count('.blk-head') === 1);
  await editOff();
  // генератор имён
  await tap('.hh-cover');
  await tap('.name-gen');
  check('генератор имён: 8 вариантов', await count('.name-pick') === 8, (await count('.name-pick')) + '');
  const nm = await txt('.name-pick');
  await tap('.name-pick');
  check('имя взято из генератора', (await p.locator('.inp-name').inputValue()) === nm, nm);
  await tap('.sw.c-teal');
  check('цвет героя меняет золото листа', await p.evaluate(() => document.documentElement.dataset.accent) === 'teal');
  await tap('.sw.c-gold');
  await done();
  // «За столом»
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("За столом")'); await wait(400);
  check('«За столом»: шкалы крупно поверх листа', await count('.glance .trk-health .trk-pm') === 2);
  await p.goBack(); await wait(350);
  check('«Назад» закрывает «За столом»', await count('.glance') === 0);
  // лист текстом
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("Лист текстом")');
  check('лист текстом: имя и шкалы', /Здоровье/.test(await p.locator('.as-text').inputValue()));
  await p.keyboard.press('Escape'); await wait(350);
  // вставить списком
  const tiles0 = await count('.blk-stats .tile');
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("Вставить списком")');
  await p.locator('.sheet-b textarea').fill('Мудрость 15\nХаризма 8');
  await wait();
  check('вставка: предпросмотр 2 строк', await count('.paste-prev .pp-r') === 2);
  await done();
  check('вставка: 2 плитки добавлены', (await count('.blk-stats .tile')) === tiles0 + 2, tiles0 + ' → ' + await count('.blk-stats .tile'));
  // свои вкладки
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("Настройки")');
  await tap('.menu-row:has-text("Вкладки")');
  await p.locator('.sheet-b .inp-row .inp').fill('Заклинания');
  await tap('.sheet-b .inp-row .btn');
  await tap('.tab-row:has(input[placeholder="Сумка"]) [aria-label="Скрыть вкладку"]');
  await done();
  const tabs = await p.locator('.tabbar .tab').allTextContents();
  check('своя вкладка есть, «Сумка» скрыта', tabs.includes('Заклинания') && !tabs.includes('Сумка') && tabs.length === 4, tabs.join(','));
  await tab('Заклинания');
  check('своя вкладка — список как «Навыки»', (await txt('.empty-t')).length > 0 && await count('.empty .btn.primary') === 1);
  await tab('Герой');
  // галочки в записях
  await tab('Записи');
  await tap('.add-block.top');
  await p.locator('.inp-title').fill('Покупки');
  await p.locator('.sheet-b textarea').fill('[ ] Стрелы\n[ ] Верёвка');
  await done();
  check('пункты-галочки в записи', await count('.note-card:has-text("Покупки") .nx-box') === 2);
  await tap('.note-card:has-text("Покупки") .nx-box >> nth=0');
  check('галочка ставится прямо в списке', (await p.locator('.note-card:has-text("Покупки") .nx-box').first().getAttribute('aria-checked')) === 'true' && await count('.sheet') === 0);
  await tab('Герой');
  // кнопки отмены — по желанию; с 1.2.1 они в шапке, строка сверху из-за них не закрепляется
  await tap('[aria-label="Меню"]');
  await tap('.menu-row:has-text("Настройки")');
  await tap('.toggle-row:has-text("Кнопки отмены")');
  await p.keyboard.press('Escape'); await wait(350);
  await p.evaluate(() => window.scrollTo(0, 0)); await wait(400);
  check('↶ ↷ в шапке и в строке сверху', await count('.hero-head .hh-act .tb-undo') === 2 && await count('.topbar .tb-undo') === 2);
  check('с кнопками отмены строка сверху не закреплена', await count('.topbar.auto:not(.show)') === 1, await p.locator('.topbar').getAttribute('class'));
  await tap('.hero-head .tb-undo >> nth=0');
  check('↶ в шапке отменяет последнее (галочку)', (await txt('.toast-t')).startsWith('Отменено'), await txt('.toast-t'));
  const ow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('верхняя строка не вылезает за край', ow <= 0, ow + ' px');

  // ---- 1.1.1: шапка, своя высота, степпер, свайп ----
  const pull = async (cell, dy) => {
    const r = await cell.locator('.blk-rs').boundingBox();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 8; i++) await p.mouse.move(x, y + dy * i / 8);
    await p.mouse.up(); await wait(350);
  };
  const noScroll = loc => loc.evaluate(e => !/auto|scroll|hidden/.test(getComputedStyle(e).overflowY) || e.scrollHeight <= e.clientHeight + 1);
  await editOn();
  const headCell = p.locator('.blk-cell:has(.blk-head)');
  await pull(headCell, 120);
  check('шапка: уголок вниз не даёт своей высоты, внутри не листается', !(await headCell.evaluate(c => c.classList.contains('fixed'))) && await noScroll(headCell.locator('.blk-b')));
  const hb = await headCell.evaluate(c => { const s = c.querySelector('.blk').getBoundingClientRect(), r = c.getBoundingClientRect(); return r.bottom - s.bottom; });
  check('шапка целиком в своей ячейке', hb >= 0, hb.toFixed(1));
  const stCell = p.locator('.blk-cell:has(.blk-stats)').first();
  await pull(stCell, -260);
  const fit = await stCell.evaluate(c => { const s = c.querySelector('.blk'), r = c.getBoundingClientRect(); return { fixed: c.classList.contains('fixed'), gap: r.bottom - s.getBoundingClientRect().bottom }; });
  check('своя высота меньше содержимого: блок не режется', fit.fixed && fit.gap >= 0, JSON.stringify(fit));
  check('своя высота: внутри не листается', await noScroll(stCell.locator('.blk-b')));
  await stCell.locator('[aria-label="Настроить блок"]').click(); await wait();
  await tap('.sheet .seg button:has-text("По содержимому")');
  await done();
  await editOff();
  await tap('.blk-stats .tile');
  await p.locator('.sheet-b .inp').first().focus();
  await p.locator('.stepper.big .step-b[aria-label="Больше"]').click(); await wait();
  check('«+» в шторке убирает курсор из поля названия', await p.evaluate(() => !document.activeElement || !document.activeElement.matches('.sheet-b .inp-row .inp')));
  await p.locator('.stepper.big .step-b[aria-label="Меньше"]').click(); await wait();
  await done();
  if (BROWSER === 'chromium') {
    await tab('Заклинания');
    const cdp = await ctx.newCDPSession(p);
    const y = 700;   // пустое место под коротким списком
    const at = await p.evaluate(y => document.elementFromPoint(300, y).tagName, y);
    const xs = [320, 280, 230, 180, 130, 90, 60];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: xs[0], y }] });
    for (const x of xs.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await wait(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(500);
    check('свайп с пустого места короткой вкладки листает', (await txt('.tabbar .tab.on')) !== 'Заклинания', at + ' → ' + await txt('.tabbar .tab.on'));
    await tab('Герой');
  }

  // ---- 1.2.1: блоки не наезжают друг на друга, зазор под блоком ровный (и под шапкой) ----
  // «Вид» блока — всё, что видно: карточки, текст, портрет с кольцом. Зазор — от низа вида до верха вида блока ниже.
  const GAPS = () => {
    const vis = cell => {
      let r = null;
      const add = x => { if (!x.width || !x.height) return; r = r ? { l: Math.min(r.l, x.left), t: Math.min(r.t, x.top), r: Math.max(r.r, x.right), b: Math.max(r.b, x.bottom) } : { l: x.left, t: x.top, r: x.right, b: x.bottom }; };
      const clear = c => !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
      for (const el of cell.querySelectorAll('*')) {
        if (el.closest('.blk-tools,.blk-rs,.blk-size,.hh-cover') || el.closest('svg') && el.tagName !== 'svg') continue;
        const st = getComputedStyle(el);
        if (st.visibility === 'hidden' || st.display === 'none' || +st.opacity === 0) continue;
        let rc = el.getBoundingClientRect();
        if (el.classList.contains('portrait')) rc = new DOMRect(rc.left - 5, rc.top - 5, rc.width + 10, rc.height + 10);   // кольцо 5 px
        if (el.classList.contains('pt-lvl')) rc = new DOMRect(rc.left - 2.5, rc.top - 2.5, rc.width + 5, rc.height + 5);
        const bd = ['Top', 'Right', 'Bottom', 'Left'].some(k => parseFloat(st['border' + k + 'Width']) > 0 && !clear(st['border' + k + 'Color']));
        if (!clear(st.backgroundColor) || bd || el.tagName === 'IMG' || el.tagName === 'svg' || st.backgroundImage !== 'none') add(rc);
        for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) add(q); }
      }
      return r;
    };
    const cells = [...document.querySelectorAll('.blocks > .blk-cell')].map(c => ({ id: c.dataset.bid, bare: !!c.querySelector('.blk.bare'), v: vis(c) })).filter(c => c.v);
    const out = [];
    for (const B of cells) {
      let best = null;
      for (const A of cells) {
        if (A === B || A.v.t >= B.v.t || Math.min(A.v.r, B.v.r) - Math.max(A.v.l, B.v.l) < 4) continue;
        if (!best || B.v.t - A.v.b < best.gap) best = { a: A.id, gap: B.v.t - A.v.b };
      }
      if (best) out.push({ a: best.a, b: B.id, bare: B.bare, gap: Math.round(best.gap * 10) / 10 });
    }
    return out;
  };
  const lay = require('./fixture-layout.cjs');
  for (const [w, dense] of [[360, false], [412, true]]) {
    const c2 = await b.newContext({ viewport: { width: w, height: 900 }, hasTouch: true, isMobile: BROWSER !== 'firefox', serviceWorkers: 'block' });
    await c2.addInitScript(([h, dense]) => {
      if (localStorage.getItem('lh:index')) return;
      localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
      localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme: 'dark', scale: 1, dense }, backup: 0 }));
    }, [lay, dense]);
    const q = await c2.newPage();
    q.on('pageerror', e => errs.push(e.message));
    await q.goto(BASE); await q.waitForSelector('.blk-cell'); await q.waitForTimeout(600);
    const gaps = await q.evaluate(GAPS);
    const show = g => `${g.a}→${g.b} ${g.gap}`;
    check(`${w} px${dense ? ', плотно' : ''}: блоки не наезжают и не впритык`, gaps.length > 5 && gaps.every(g => g.gap >= 11), gaps.filter(g => g.gap < 11).map(show).join(', ') || gaps.length + ' пар');
    // под блоком без заголовка зазор как у всех: 14 px и округление сетки (до 2 px); у шапки столько же
    const odd = gaps.filter(g => g.bare && (g.gap < 12.5 || g.gap > 17.5));
    check(`${w} px: зазоры между блоками ровные, под шапкой тоже`, odd.length === 0, odd.map(show).join(', '));
    // своя высота: карточка тянется до низа клетки, пустоты под ней нет
    const fill = await q.evaluate(() => [...document.querySelectorAll('.blk-cell.fixed')].map(c => {
      const low = Math.max(...[...c.querySelectorAll('.cond-count, .tile, .srow, .trk, .mini, .note-blk, .blk:not(.bare)')].map(k => k.getBoundingClientRect().bottom));
      return Math.round(c.getBoundingClientRect().bottom - low);
    }));
    check(`${w} px: своя высота — карточки до низа блока`, fill.length >= 3 && fill.every(x => Math.abs(x - 14) <= 1), fill.join(', '));
    await c2.close();
  }

  // ---- 1.4.0: свободная расстановка — старый герой встаёт как был, блок ставится куда угодно, пустое место остаётся ----
  {
    const RECTS = () => [...document.querySelectorAll('.blocks > .blk-cell')].map(c => { const r = c.getBoundingClientRect(); return c.dataset.bid + ':' + Math.round(r.left) + ',' + Math.round(r.top + scrollY) + ',' + Math.round(r.width); }).sort().join(' ');
    const POS = () => JSON.parse(localStorage.getItem('lh:hero:lay01')).blocks.map(b => [b.id, b.x, b.y]);
    const seed = async (c, free, theme = 'dark') => c.addInitScript(([h, free, theme]) => {
      if (localStorage.getItem('lh:index')) return;
      localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
      localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme, scale: 1, free }, backup: 0 }));
    }, [lay, free, theme]);
    const before = {};
    for (const w of [360, 412]) {
      const c0 = await b.newContext({ viewport: { width: w, height: 900 }, hasTouch: true, isMobile: BROWSER !== 'firefox', serviceWorkers: 'block' });
      await seed(c0, false);
      const q0 = await c0.newPage();
      await q0.goto(BASE); await q0.waitForSelector('.blk-cell'); await q0.waitForTimeout(600);
      before[w] = await q0.evaluate(RECTS);
      await c0.close();
    }
    const c4 = await b.newContext({ viewport: { width: 360, height: 900 }, hasTouch: true, isMobile: BROWSER !== 'firefox', serviceWorkers: 'block' });
    await seed(c4, true);
    const q = await c4.newPage();
    q.on('pageerror', e => errs.push(e.message));
    const qt = async sel => { await q.locator(sel).first().click({ timeout: 6000 }); await q.waitForTimeout(300); };
    await q.goto(BASE); await q.waitForSelector('.blocks.free'); await q.waitForTimeout(900);
    const pos0 = await q.evaluate(POS);
    check('свободная: старый герой без мест получает места у всех блоков', pos0.every(([, x, y]) => x >= 0 && y >= 0), JSON.stringify(pos0));
    check('свободная: раскладка старого героя та же, что была (360)', await q.evaluate(RECTS) === before[360], await q.evaluate(RECTS) + ' / ' + before[360]);
    check('свободная: блоки не наезжают (360)', (await q.evaluate(GAPS)).every(g => g.gap >= 11), JSON.stringify(await q.evaluate(GAPS)));
    // перетащить «Золото» (¼) на середину, сильно ниже всех: над ним пустое место, его никто не прижимает
    await qt('[aria-label^="Правка листа"]');
    check('свободная: в правке видна сетка колонок', await q.locator('.blocks.free').evaluate(e => getComputedStyle(e).backgroundImage.includes('gradient')));
    const drag = async (bid, dx, dy) => {
      const g = q.locator(`.blk-cell[data-bid="${bid}"] .blk-tools .grip`);
      await g.scrollIntoViewIfNeeded();
      const gb = await g.boundingBox();
      const x = gb.x + gb.width / 2, y = gb.y + gb.height / 2;
      await q.mouse.move(x, y); await q.mouse.down();
      for (let i = 1; i <= 12; i++) await q.mouse.move(x + dx * i / 12, y + dy * i / 12);
      const ghost = await q.locator('.free-ghost').count();
      await q.mouse.up(); await q.waitForTimeout(450);
      return ghost;
    };
    const colW = await q.locator('.blocks').evaluate(e => e.getBoundingClientRect().width / 12);
    const gd0 = (await q.evaluate(POS)).find(p => p[0] === 'gd');
    const ghost = await drag('gd', -4 * colW, 0);
    check('свободная: при перетаскивании видна рамка, куда встанет блок', ghost === 1);
    const gd1 = (await q.evaluate(POS)).find(p => p[0] === 'gd');
    const gapsOut = async () => { await qt('.edit-done'); const g = await q.evaluate(GAPS); await qt('[aria-label^="Правка листа"]'); return g; };   // кнопки правки поверх блоков — зазоры меряем без них
    // над ним «Оружие» (колонки 1–8): блок встаёт под него, а не поверх
    check('свободная: блок встал в середину строки (колонка 5 из 12), не поверх соседа', gd1[1] === 4 && gd1[2] >= gd0[2] && (await gapsOut()).every(g => g.gap >= 11), JSON.stringify([gd0, gd1]));
    const low = await q.evaluate(() => Math.max(...[...document.querySelectorAll('.blocks > .blk-cell')].map(c => c.getBoundingClientRect().bottom + scrollY)));
    const ntY = await q.locator('.blk-cell[data-bid="nt"]').evaluate(c => c.getBoundingClientRect().top + scrollY);
    await drag('nt', 0, low - ntY + 120);
    const after = await q.evaluate(() => { const cells = [...document.querySelectorAll('.blocks > .blk-cell')].map(c => ({ id: c.dataset.bid, r: c.getBoundingClientRect() })); const n = cells.find(c => c.id === 'nt'); const above = Math.max(...cells.filter(c => c.id !== 'nt').map(c => c.r.bottom)); return Math.round(n.r.top - above); });
    check('свободная: под всеми блоками можно оставить пустое место (заметка ниже на 100+ px)', after >= 100, after + ' px');
    await qt('.edit-done');
    await q.reload(); await q.waitForSelector('.blocks.free'); await q.waitForTimeout(700);
    const after2 = await q.evaluate(() => { const cells = [...document.querySelectorAll('.blocks > .blk-cell')].map(c => ({ id: c.dataset.bid, r: c.getBoundingClientRect() })); const n = cells.find(c => c.id === 'nt'); const above = Math.max(...cells.filter(c => c.id !== 'nt').map(c => c.r.bottom)); return Math.round(n.r.top - above); });
    check('свободная: после перезагрузки пустое место осталось', Math.abs(after2 - after) <= 1, after + ' → ' + after2);
    // бросить блок на соседа: сосед уезжает вниз, никто не перекрывается
    await qt('[aria-label^="Правка листа"]');
    await q.setViewportSize({ width: 360, height: 1700 }); await q.evaluate(() => scrollTo(0, 0)); await q.waitForTimeout(300);
    const g1Y = await q.locator('.blk-cell[data-bid="g1"]').evaluate(c => c.getBoundingClientRect().top);
    const s2Y = await q.locator('.blk-cell[data-bid="s2"]').evaluate(c => c.getBoundingClientRect().top);
    const g1y0 = (await q.evaluate(POS)).find(p => p[0] === 'g1')[2];
    await drag('s2', 0, g1Y - s2Y + 10);
    const gaps2 = await gapsOut();
    const ps = await q.evaluate(POS), s2p = ps.find(p => p[0] === 's2'), g1p = ps.find(p => p[0] === 'g1');
    check('свободная: блок, брошенный на соседа, встаёт на его место, сосед уезжает вниз', s2p[2] === g1y0 && g1p[2] > g1y0 && gaps2.every(g => g.gap >= 11), JSON.stringify([s2p, g1p, gaps2.filter(g => g.gap < 11)]));
    // наверх, выше шапки: шапка уезжает вниз, её кольцо не залезает на блок над ней
    await drag('cd', 0, -3000);
    const gaps4 = await gapsOut();
    check('свободная: блок над шапкой — зазоры ровные, без наложений', (await q.evaluate(POS)).find(p => p[0] === 'cd')[2] === 0 && gaps4.every(g => g.gap >= 12.5), JSON.stringify(gaps4.filter(g => g.gap < 12.5)));
    await q.setViewportSize({ width: 360, height: 900 }); await q.waitForTimeout(300);
    await qt('.edit-done');
    // блок вырос (длинная заметка): нижние уезжают, не накрываются
    await q.evaluate(() => { const h = JSON.parse(localStorage.getItem('lh:hero:lay01')); h.blocks.find(b => b.id === 'tr').items.push({ id: 't9', name: 'Ки', kind: 'bar', cur: 3, max: 5, color: 'blue' }, { id: 't8', name: 'Вдохновение', kind: 'bar', cur: 1, max: 1, color: 'gold' }); localStorage.setItem('lh:hero:lay01', JSON.stringify(h)); });
    await q.reload(); await q.waitForSelector('.blocks.free'); await q.waitForTimeout(700);
    const gaps3 = await q.evaluate(GAPS);
    check('свободная: выросший блок сдвигает нижних, наложений нет', gaps3.length > 5 && gaps3.every(g => g.gap >= 11), JSON.stringify(gaps3.filter(g => g.gap < 11)));
    // другие ширины и горизонталь: те же места, без наложений и без выхода за край
    for (const [w, hh] of [[390, 844], [412, 915], [844, 390], [1280, 800]]) {
      await q.setViewportSize({ width: w, height: hh }); await q.waitForTimeout(600);
      const gp = await q.evaluate(GAPS);
      const wide = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`свободная, ${w}×${hh}: без наложений и без прокрутки вбок`, gp.every(g => g.gap >= 11) && wide <= 1, JSON.stringify(gp.filter(g => g.gap < 11)) + ' вбок ' + wide);
    }
    await q.setViewportSize({ width: 360, height: 900 }); await q.waitForTimeout(400);
    // выключить: блоки встают по порядку, как стояли (сверху вниз); места помнятся — включил, всё как было
    const posOn = JSON.stringify(await q.evaluate(POS));
    await qt('[aria-label^="Меню"]');
    await qt('.menu-row:has-text("Настройки")');
    await qt('.sheet .toggle-row:has-text("Свободная расстановка")');
    await q.keyboard.press('Escape'); await q.waitForTimeout(400);
    const order = await q.evaluate(() => JSON.parse(localStorage.getItem('lh:hero:lay01')).blocks.map(b => b.id).join());
    const want = JSON.parse(posOn).map((p, i) => [p, i]).sort((a, c) => a[0][2] * 16 + a[0][1] - (c[0][2] * 16 + c[0][1]) || a[1] - c[1]).map(a => a[0][0]).join();
    check('свободная выключена: обычная сетка, порядок блоков — как стояли', await q.locator('.blocks.free').count() === 0 && order === want, order + ' / ' + want);
    await qt('[aria-label^="Меню"]');
    await qt('.menu-row:has-text("Настройки")');
    await qt('.sheet .toggle-row:has-text("Свободная расстановка")');
    await q.keyboard.press('Escape'); await q.waitForTimeout(600);
    const posBack = (await q.evaluate(POS)).slice().sort().map(String).join(' ');
    check('свободная включена снова: блоки на прежних местах', posBack === JSON.parse(posOn).slice().sort().map(String).join(' '), posBack + ' / ' + posOn);
    await c4.close();
  }

  // ---- 1.3.0: палитра — цвет у блока, плитки, метки, группы, вкладки; текст читается в обеих темах ----
  {
    const c3 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: BROWSER !== 'firefox', serviceWorkers: 'block' });
    await c3.addInitScript(h => {
      if (localStorage.getItem('lh:index')) return;
      localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
      localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme: 'dark', scale: 1 }, backup: 0 }));
    }, require('./fixture.cjs'));
    const q = await c3.newPage();
    q.on('pageerror', e => errs.push(e.message));
    const qt = async sel => { await q.locator(sel).first().click({ timeout: 6000 }); await q.waitForTimeout(280); };
    const qn = sel => q.locator(sel).count();
    const qdone = async () => { await q.locator('.sheet-f .btn.primary').last().click(); await q.waitForTimeout(320); };
    await q.goto(BASE); await q.waitForSelector('.blk-cell'); await q.waitForTimeout(500);
    const gold0 = await q.locator('.blk-stats .blk-t').first().evaluate(e => getComputedStyle(e).color);
    // цвет блока: в правке шестерёнка → «Цвет блока»
    await qt('[aria-label^="Правка листа"]');
    await q.locator('.blk-cell:has(.blk-stats) [aria-label="Настроить блок"]').first().click(); await q.waitForTimeout(300);
    check('в настройке блока есть выбор цвета: «без цвета» и 12 цветов', await qn('.sheet .color-pick .sw') === 13, String(await qn('.sheet .color-pick .sw')));
    await qt('.sheet .color-pick .sw[aria-label="Синий"]');
    await qdone();
    await qt('.edit-done');
    const blue = await q.locator('.blk-stats .blk-t').first().evaluate(e => getComputedStyle(e).color);
    check('цвет блока: заголовок и плитки подкрашены', await qn('.blk-stats.tn.tn-blue') === 1 && blue !== gold0
      && await q.locator('.blk-stats .tile').first().evaluate(t => getComputedStyle(t).backgroundColor !== getComputedStyle(document.querySelector('.blk-tracks .trk') || document.body).backgroundColor), blue + ' / ' + gold0);
    // своя плитка поверх цвета блока, «как у блока» снимает
    await qt('.blk-stats .tile >> nth=0');
    check('у плитки «Как у блока» выбрано по умолчанию', await qn('.sheet .color-pick .sw.none.on') === 1);
    await qt('.sheet .color-pick .sw[aria-label="Красный"]');
    await qdone();
    check('своя плитка красная внутри синего блока', await qn('.blk-stats .tile.tn-red') === 1 && await qn('.blk-stats .tile.tn') === 1);
    // метка: в правке касание открывает её, цвет метки
    await qt('[aria-label^="Правка листа"]');
    await qt('.blk-conds .cond:not(.add) >> nth=0');
    check('в правке касание метки открывает её, а не снимает', (await q.locator('.sheet-h h2').first().textContent()).includes('Концентрация') && await qn('.blk-conds .cond:not(.add)') === 2);
    await qt('.sheet .color-pick .sw[aria-label="Зелёный"]');
    await qdone();
    await qt('.edit-done');
    check('метка своего цвета', await qn('.blk-conds .cond.tn-green') === 1);
    // текст читается: каждый цвет, обе темы — подпись «чернилами», число обычным цветом на подкрашенной плитке, заголовок на фоне
    const LUM = () => {
      const rgb = s => { const m = s.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); if (m) return [+m[1] * 255, +m[2] * 255, +m[3] * 255, m[4] == null ? 1 : +m[4]];
        const n = s.match(/[\d.]+/g).map(Number); return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1]; };
      const L = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const COLS = ['red', 'orange', 'gold', 'olive', 'green', 'teal', 'sky', 'blue', 'violet', 'pink', 'brown', 'steel'];
      const sec = document.querySelector('.blk-stats'), tile = sec.querySelector('.tile:not(.tn)'), root = document.documentElement, was = [root.dataset.theme, sec.className];
      const out = [], still = document.createElement('style');
      still.textContent = '*, *::before { transition: none !important; }';   // фон плитки меняется плавно — мерим без перехода
      document.head.appendChild(still);
      for (const th of ['dark', 'light']) {
        root.dataset.theme = th;
        const bg = rgb(getComputedStyle(document.body).backgroundColor);
        for (const c of COLS) {
          sec.className = 'blk blk-stats tn tn-' + c;
          const card = rgb(getComputedStyle(tile).backgroundColor);
          if (card[3] < 1) { out.push(`${th} ${c}: фон плитки прозрачный`); continue; }
          const lab = cr(rgb(getComputedStyle(tile.querySelector('.tile-l')).color), card), val = cr(rgb(getComputedStyle(tile.querySelector('.tile-v')).color), card);
          const tit = cr(rgb(getComputedStyle(sec.querySelector('.blk-t')).color), bg);
          if (lab < 4.5 || val < 7 || tit < 4.5) out.push(`${th} ${c}: подпись ${lab.toFixed(1)}, число ${val.toFixed(1)}, заголовок ${tit.toFixed(1)}`);
        }
      }
      root.dataset.theme = was[0]; sec.className = was[1]; still.remove();
      return out;
    };
    const lum = await q.evaluate(LUM);
    check('все 12 цветов в обеих темах: текст читается (подпись ≥ 4,5, число ≥ 7)', lum.length === 0, lum.slice(0, 4).join('; '));
    // группа навыков: в правке шестерёнка группы → цвет
    await q.locator('.tabbar .tab:has-text("Навыки")').click(); await q.waitForTimeout(300);
    await qt('[aria-label^="Правка листа"]');
    await qt('[aria-label="Настроить группу"]');
    await qt('.sheet .color-pick .sw[aria-label="Фиолетовый"]');
    await qdone();
    await qt('.edit-done');
    check('цвет группы навыков', await qn('.grp.tn-violet') === 1);
    // вкладка: ☰ → «Вкладки» → значок → цвет
    await qt('[aria-label="Меню"]');
    await qt('.menu-row:has-text("Настройки")');
    await qt('.menu-row:has-text("Вкладки")');
    await qt('.tab-row:has(.inp[placeholder="Сумка"]) .tab-ic');
    await qt('.tab-color .sw[aria-label="Бронзовый"]');
    await qdone();
    check('цвет вкладки «Сумка» внизу', await qn('.tabbar .tab.tn-brown') === 1);
    // данные: цвет сохраняется, чужое значение из файла отбрасывается
    const norm = await q.evaluate(async () => {
      const m = await import('./js/model.js');
      const h = m.normalizeHero({ v: 2, blocks: [{ type: 'stats', color: 'pink', items: [{ name: 'А', color: 'purple' }] }], notes: [{ text: 'x', color: 'sky' }], tabs: { colors: { bag: 'brown', foo: 'red', notes: '#fff' } } });
      return [h.blocks[0].color, h.blocks[0].items[0].color, h.notes[0].color, JSON.stringify(h.tabs.colors)].join(' ');
    });
    check('файл героя: цвета сохраняются, неизвестные отбрасываются', norm === 'pink  sky {"bag":"brown"}', norm);
    await c3.close();
  }

  // ---- 1.5.0: навыки и сумка — вид вкладки по выбору, количество, «−»/«+», заряды, цена из шкалы, «с уровня», метки, итог ----
  {
    const c5 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: BROWSER !== 'firefox', serviceWorkers: 'block' });
    await c5.addInitScript(h => {
      if (localStorage.getItem('lh:index')) return;
      localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
      localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme: 'dark', scale: 1 }, backup: 0 }));
    }, require('./fixture-lists.cjs'));
    const q = await c5.newPage();
    q.on('pageerror', e => errs.push(e.message));
    const qt = async sel => { await q.locator(sel).first().click({ timeout: 6000 }); await q.waitForTimeout(280); };
    const qn = sel => q.locator(sel).count();
    const qx = async sel => ((await q.locator(sel).first().textContent()) || '').replace(/\s+/g, ' ').trim();
    const qdone = async () => { await q.locator('.sheet-f .btn.primary').last().click(); await q.waitForTimeout(320); };
    const qtab = async n => { await q.locator(`.tabbar .tab:has-text("${n}")`).click(); await q.waitForTimeout(300); };
    const row = n => `.row:has(.row-t:text-is("${n}"))`;
    const cfg = async () => { await qt('[aria-label^="Правка листа"]'); await qt('.tab-cfg'); };
    const cfgDone = async () => { await qdone(); await qt('.edit-done'); };
    await q.goto(BASE); await q.waitForSelector('.blk-cell'); await q.waitForTimeout(400);

    // сумка: количество крупно, штучные без числа, итог веса с пределом, группа «не в итоге»
    await qtab('Сумка');
    check('сумка: количество крупно (Факел 5), у штучного числа нет', (await qx(row('Факел') + ' .row-qb')) === '5' && await qn(row('Длинный лук') + ' .row-qb') === 0);
    check('итог «Вес» над сумкой: 27,9 из 30, без «Сумки хранения»', /27,9\s*из 30\s*фнт/.test(await qx('.sum-line')), await qx('.sum-line'));
    check('у группы свой итог, «Сумка хранения» зачёркнута', (await qx('.grp:has(.grp-t:text-is("Снаряжение")) .grp-sum')) === '16 фнт' && await qn('.grp-sum.off') === 1);
    // «−»/«+» в строке у стрел (у предмета своё «да»)
    await qt(row('Стрелы') + ' [aria-label="Меньше: Стрелы"]');
    check('«−» в строке: стрел 17 без шторки', (await qx(row('Стрелы') + ' .qty-v')) === '17' && await qn('.sheet') === 0);
    // заряды жезла кружками: касание пятого (горящего) гасит его
    await qt(row('Жезл волшебных стрел') + ' .upip >> nth=4');
    check('заряды кружками: 5 → 4', await qn(row('Жезл волшебных стрел') + ' .upip.on') === 4);
    // слот «Колчан» из сумки показывает количество
    await qtab('Герой');
    check('снаряжение: «Колчан — Стрелы ×17»', (await qx('.blk-gear .gear-row:has-text("Колчан") .gear-v')) === 'Стрелы×17', await qx('.blk-gear .gear-row:has-text("Колчан") .gear-v'));
    await qtab('Сумка');
    // вид вкладки: «1», мелко «×N», «−»/«+» везде, закончившиеся скрыть
    await cfg();
    check('вид вкладки открывается из правки', (await qx('.sheet-h h2')) === 'Вид вкладки');
    await qt('.sheet .toggle-row:has-text("Показывать «1»")');
    await cfgDone();
    check('«Показывать 1»: у лука 1', (await qx(row('Длинный лук') + ' .row-qb')) === '1');
    await cfg();
    await qt('.sheet .seg button:has-text("Мелко")');
    await qt('.sheet .seg button:has-text("Скрыть") >> nth=0');
    await cfgDone();
    check('мелко «×5»', (await qx(row('Факел') + ' .row-q')) === '×5');
    check('закончившиеся скрыты, есть «показать»', await qn(row('Противоядие')) === 0 && await qn('.more-row') === 1);
    await qt('.more-row');
    check('«показать» возвращает противоядие', await qn(row('Противоядие')) === 1);
    await cfg();
    await qt('.sheet .toggle-row:has-text("«−» и «+» в каждой строке")');
    await cfgDone();
    check('«−»/«+» в каждой строке', await qn('.qty-step') >= 6, String(await qn('.qty-step')));
    await cfg();
    await qt('.sheet-f .btn:has-text("Как было")');
    await cfgDone();
    check('«Как было»: вид по умолчанию, итог пропал', await qn('.qty-step') === 1 && await qn('.sum-line') === 0 && (await qx(row('Факел') + ' .row-qb')) === '5');
    // разделить стопку: 2 факела в «Снаряжение»
    await qt(row('Факел') + ' .row-main');
    await qt('.sheet .tgl:has-text("Разделить")');
    await qt('.sheet .stepper .step-b[aria-label="Больше"]');
    await qt('.sheet .chip:has-text("Снаряжение")');
    await qt('.sheet-f .btn:has-text("Отделить 2")');
    check('разделить: 3 факела остались, 2 ушли в «Снаряжение»', (await qx('.grp:has(.grp-t:text-is("Расходники")) ' + row('Факел') + ' .row-qb')) === '3' && (await qx('.grp:has(.grp-t:text-is("Снаряжение")) ' + row('Факел') + ' .row-qb')) === '2');
    // копия
    await qt(row('Противоядие') + ' .row-main');
    await qt('.sheet-f .btn:has-text("Копия")');
    await q.waitForTimeout(300);
    check('копия: открыта шторка копии, в списке два противоядия', (await qx('.sheet-h h2')) === 'Противоядие' && await qn(row('Противоядие')) === 2);
    await qdone();
    // упорядочить группу один раз
    await qt('[aria-label^="Правка листа"]');
    await qt('.grp >> nth=1 >> [aria-label="Настроить группу"]');   // «Расходники» — вторая группа
    await qt('.sheet .chip:has-text("По названию")');
    await qdone();
    await qt('.edit-done');
    const names = await q.locator('.grp:has(.grp-t:text-is("Расходники")) .row-t').allTextContents();
    check('«Упорядочить по названию»', names.map(s => s.trim()).join(',') === [...names.map(s => s.trim())].sort((a, c) => a.localeCompare(c, 'ru')).join(','), names.join(','));

    // навыки: шкала в группе, цена со шкалы, отмена, «не хватает», закрытые, заряды, метки
    await qtab('Навыки');
    check('шкала «Энергия 6/10» первой строкой группы', /Энергия\s*6\s*\/10/.test(await qx('.grp-trk')), await qx('.grp-trk'));
    await qt('[aria-label="Потратить 2: Энергия"]');
    check('цена «⚡2»: Энергия 6 → 4 и тост', /4\s*\/10/.test(await qx('.grp-trk')) && (await qx('.toast')).includes('6 → 4'), await qx('.toast'));
    await qt('.toast-a');
    check('отмена цены: снова 6', /6\s*\/10/.test(await qx('.grp-trk')));
    check('закрытый навык: «с 7 ур.», кнопка цены не жмётся', (await qx(row('Исчезновение') + ' .lock-tag')) === 'с 7 ур.' && await q.locator(row('Исчезновение') + ' .cost').isDisabled());
    await qt('[aria-label="Потратить 4: Энергия"]'); await q.waitForTimeout(950);
    await qt('[aria-label="Потратить 4: Энергия"]');
    check('не хватает: спрашивает «Всё равно»', (await qx('.toast')).includes('Не хватает') && /2\s*\/10/.test(await qx('.grp-trk')));
    await qt('.toast-a');
    check('«Всё равно»: энергия 0', /^Энергия\s*0/.test(await qx('.grp-trk')), await qx('.grp-trk'));
    await qt(row('Второе дыхание') + ' .upip >> nth=1');
    check('заряды навыка: 1 → 2', await qn(row('Второе дыхание') + ' .upip.on') === 2);
    await qt('.tagf .chip:text-is("Реакция")');
    check('метка «Реакция»: виден один навык', await qn('.groups .row:not(.grp-trk) .row-main') === 1 && (await qx('.groups .row:not(.grp-trk) .row-t')).startsWith('Вдохновение'));
    await qt('.tagf .chip:text-is("Все")');
    // уровень героя поднялся — навык открылся
    await q.evaluate(() => {});
    // развернуть строку вместо шторки
    await cfg();
    await qt('.sheet .seg button:has-text("Развернуть")');
    await qt('.sheet .seg button:text-is("★")');
    await q.locator('.sheet input[aria-label="Подпись одной отметки"]').fill('Владение');
    await cfgDone();
    await qt(row('Ловкий манёвр') + ' .row-main');
    check('«Развернуть»: описание целиком в строке, шторки нет', (await qx(row('Ловкий манёвр') + ' .more-note')) === 'Уходит из-под удара.' && await qn('.sheet') === 0);
    check('свой знак отметки «★»', (await qx(row('Внимательность') + ' .mark')) === '★');
    await qt(row('Ловкий манёвр') + ' .row-more .btn:has-text("Изменить")');
    check('«Изменить» открывает правку', (await qx('.sheet-h h2')) === 'Ловкий манёвр');
    await qdone();
    // цена у обычного навыка: «Добавить ещё» → «Цена» (шкала группы или первая не «Здоровье»)
    await cfg(); await qt('.sheet .seg button:has-text("Открыть правку")'); await cfgDone();
    await qt(row('Акробатика') + ' .row-main');
    await qt('.sheet .chip:has-text("Цена")');
    check('цена: по умолчанию шкала не «Здоровье»', (await qx('.sheet .cost-edit .chip.on')) !== 'Здоровье', await qx('.sheet .cost-edit .chip.on'));
    await qt('.sheet .cost-edit .chip:text-is("Энергия")');
    await qt('.sheet .chip:has-text("Метки")');
    await q.locator('.sheet input[aria-label="Новая метка"]').fill('Ловкость');
    await q.keyboard.press('Enter'); await q.waitForTimeout(250);
    await qt('.sheet .chip:has-text("Урон")');
    await q.locator('.sheet .info-v').first().fill('1d4');
    await qdone();
    check('навык со своими полями, ценой и меткой', (await qx(row('Акробатика') + ' .row-s')) === 'Урон: 1d4' && await qn(row('Акробатика') + ' .cost') === 1 && await qn('.tagf .chip:text-is("Ловкость")') === 1);
    // перенос между группами перетаскиванием (правка ✎)
    await qt('[aria-label^="Правка листа"]');
    await q.locator(row('Акробатика')).evaluate(e => e.scrollIntoView({ block: 'start' })); await q.evaluate(() => window.scrollBy(0, -90)); await q.waitForTimeout(300);
    const gr = await q.locator(row('Акробатика') + ' .grip').boundingBox();
    const dst = await q.locator('.grp >> nth=2 >> .list-card').boundingBox();   // «Мудрость» — третья группа
    await q.mouse.move(gr.x + gr.width / 2, gr.y + gr.height / 2); await q.mouse.down();
    const ty = dst.y + 20;
    for (let i = 1; i <= 14; i++) await q.mouse.move(gr.x + gr.width / 2, gr.y + gr.height / 2 + (ty - gr.y - gr.height / 2) * i / 14);
    await q.mouse.up(); await q.waitForTimeout(400);
    await qt('.edit-done');
    check('перетаскивание в другую группу: Акробатика в «Мудрости» первой', (await qx('.grp:has(.grp-t:text-is("Мудрость")) .row-t')).startsWith('Акробатика') && await qn('.grp:has(.grp-t:text-is("Ловкость")) .row-main') === 2, (await q.locator('.grp-t').allTextContents()).join('/') + ' :: ' + (await q.locator('.grp >> nth=2 >> .row-t').allTextContents()).join('/'));
    // журнал: заряды и цена попали
    await qt('[aria-label="Меню"]'); await qt('.menu-row:has-text("Настройки")'); await qt('.menu-row:has-text("Журнал изменений")');
    const jr = await qx('.sheet-b');
    check('журнал: заряды жезла и энергия', jr.includes('Жезл волшебных стрел, заряды') && jr.includes('Энергия'), jr.slice(0, 200));
    await q.keyboard.press('Escape'); await q.waitForTimeout(300);
    // лист текстом: цена, заряды, поля
    await qt('[aria-label="Меню"]'); await qt('.menu-row:has-text("Лист текстом")');
    const as = await q.locator('.as-text').inputValue();
    check('лист текстом: «Ловкий манёвр — Урон: 2d6…, цена 2 энергия»', /Ловкий манёвр — Урон: 2d6, Действие: бонусное, цена 2 энергия/.test(as) && /Жезл волшебных стрел — Вес: 1 фнт, заряды 4\/7 \(на рассвете\)/.test(as), as.split('\n').filter(l => /манёвр|Жезл/.test(l)).join(' | '));
    await q.keyboard.press('Escape'); await q.waitForTimeout(300);
    // данные: всё переживает файл, чужое отбрасывается
    const nn = await q.evaluate(async () => {
      const m = await import('./js/model.js');
      const h = m.normalizeHero({ v: 2, skills: [{ items: [{ name: 'А', cost: { n: 3, t: 'tt1' }, uses: { cur: 9, max: 2 }, lvl: 150, tags: ['x', 'x', 'y'], params: [{ k: 'Урон', v: '1' }] }] }],
        bag: { groups: [{ nosum: 1, items: [{ name: 'Б', ch: { cur: 2, max: 5, note: 'n' }, pm: 'yes' }] }] }, opts: { bag: { qty: 'small', zero: 'boom', cap: '40' }, foo: { a: 1 }, notes: { sub: 'none' } } });
      const s = h.skills[0].items[0], it = h.bag.groups[0].items[0];
      return [s.cost.n, s.cost.t, s.uses.cur, s.lvl, s.tags.join('+'), s.params[0].k, it.ch.max, String(it.pm), h.bag.groups[0].nosum, JSON.stringify(h.opts)].join(' ');
    });
    check('файл героя: новые поля сохраняются, чужое отбрасывается', nn === '3 tt1 9 99 x+y Урон 5 null true {"bag":{"qty":"small","cap":40}}', nn);
    await c5.close();
  }

  // ---- 1.7.0: удобная правка — две опции (по умолчанию выкл.), шторки короче, вопросы перед потерей, мелочи ----
  {
    const c7 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: BROWSER !== 'firefox', serviceWorkers: 'block' });
    await c7.addInitScript(h => {
      if (localStorage.getItem('lh:index')) return;
      localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
      localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme: 'dark', scale: 1 }, backup: Date.now() }));
    }, require('./fixture-lists.cjs'));
    const q = await c7.newPage();
    q.on('pageerror', e => errs.push(e.message));
    const qt = async sel => { await q.locator(sel).first().click({ timeout: 6000 }); await q.waitForTimeout(300); };
    const qn = sel => q.locator(sel).count();
    const qtab = async n => { await q.locator(`.tabbar .tab:has-text("${n}")`).click(); await q.waitForTimeout(300); };
    const esc = async () => { for (let i = 0; i < 4 && await qn('.sheet'); i++) { await q.keyboard.press('Escape'); await q.waitForTimeout(280); } };
    await q.goto(BASE); await q.waitForSelector(".blk-cell"); await q.waitForTimeout(600);
    // по умолчанию всё как было
    const st0 = await q.evaluate(() => JSON.parse(localStorage.getItem('lh:index')).settings);
    check('1.7.0: «Правка по одному блоку» и «Подписи целиком» по умолчанию выключены', !st0.editOne && !st0.fullLabels && !(await q.evaluate(() => document.documentElement.classList.contains('edit-one') || document.documentElement.classList.contains('full-labels'))));
    await qt('[aria-label^="Правка листа"]');
    check('1.7.0: без опции крестики у плиток видны сразу во всех блоках', await q.locator('.tile-edit:visible').count() > 6);
    await qt('.edit-done');
    // включаем обе в «Настройках»
    await qt('[aria-label^="Меню"]'); await qt('.menu-row:has-text("Настройки")');
    await qt('.sheet .toggle-row:has-text("Правка по одному блоку")');
    await qt('.sheet .toggle-row:has-text("Подписи целиком")');
    await esc();
    check('1.7.0: «Подписи целиком»: обычные буквы, без «…»', await q.locator('.tile-l').first().evaluate(e => getComputedStyle(e).textTransform === 'none' && getComputedStyle(e).textOverflow !== 'ellipsis'));
    await qt('[aria-label^="Правка листа"]');
    check('1.7.0: по одному блоку — до касания ни ручек, ни крестиков, есть подсказка', await q.locator('.tile-edit:visible').count() === 0 && await q.locator('.blk-tools:visible').count() === 0 && await qn('.edit-hint') === 1);
    const st = q.locator('.blk-cell:has(.tiles)').first();
    const bx = await st.boundingBox();
    await q.mouse.click(bx.x + bx.width - 5, bx.y + 12); await q.waitForTimeout(300);
    check('1.7.0: касание блока — ручки и крестики только у него', await qn('.blk-cell.sel') === 1 && await q.locator('.blk-cell.sel .tile-edit:visible').count() > 0 && await q.locator('.blk-cell:not(.sel) .tile-edit:visible').count() === 0);
    check('1.7.0: корзины блока на панели нет, крестики не красные', await qn('.blk-cell.sel .blk-tools .danger') === 0 && await q.locator('.blk-cell.sel .tile-edit .icon-btn').first().evaluate(e => getComputedStyle(e).color !== getComputedStyle(document.documentElement).getPropertyValue('--red').trim()));
    const nb = await qn('.blk-cell');
    await qt('.blk-cell.sel [aria-label="Настроить блок"]');
    await qt('.sheet-f .btn.danger');
    check('1.7.0: удалить блок — сначала вопрос (Г7)', await qn('.sheet-f .foot-q') === 1 && await qn('.blk-cell') === nb);
    await qt('.sheet-f .btn:has-text("Оставить")');
    await esc();
    await qt('.edit-done');
    // состояние: клавиатура сама не выскакивает (Г8)
    const condAdd = q.locator('[aria-label="Добавить состояние"]');
    if (await condAdd.count()) {
      await condAdd.first().click(); await q.waitForTimeout(400);
      check('1.7.0: «Новое состояние» без клавиатуры, чипы на виду (Г8)', await q.evaluate(() => !document.activeElement || document.activeElement.tagName !== 'INPUT'));
      await esc();
    }
    // шкала: набранное не стирается при смене режима (Г11)
    await q.locator('.trk-main, .mini').first().click(); await q.waitForTimeout(400);
    if (await qn('.sheet .kp-display')) {
      await qt('.sheet .keypad .kp[aria-label="7"]');
      const segs = q.locator('.sheet .seg button');
      await segs.nth(await segs.count() - 1).click(); await q.waitForTimeout(250);
      check('1.7.0: «Задать» не стирает набранное (Г11)', (await q.locator('.sheet .kp-num').textContent()).trim() === '7');
      await esc();
    }
    // предмет: заряды только текстом, цвет одной строкой, группа внизу (С7, С8)
    await qtab('Сумка');
    await q.locator('.pane .row:not(.grp-trk) .row-main').first().click(); await q.waitForTimeout(450);
    check('1.7.0: в предмете нет «Заряды кружками», «Заряды» — своё поле', await qn('.sheet .chip:has-text("Заряды кружками")') === 0 && await qn('.sheet .chip:has-text("Заряды")') === 1);
    check('1.7.0: цвет предмета свёрнут в строку, кружки по касанию', await qn('.sheet .cp-fold') === 1 && await qn('.sheet .sw') === 0);
    await qt('.sheet .cp-fold');
    check('1.7.0: строка цвета раскрывает палитру', await qn('.sheet .color-pick .sw') === 13);
    const order = await q.locator('.sheet .sheet-b > .field .field-l').evaluateAll(es => es.map(e => e.textContent.trim().toLowerCase()));
    check('1.7.0: «Группа» в самом низу шторки', order[order.length - 1] === 'группа', order.join(','));
    await esc();
    // слот снаряжения: понятные подписи (Г15)
    await qtab('Герой');
    const slot = q.locator('.gear-list .row-main, .gear-tile').first();
    if (await slot.count()) {
      await slot.click(); await q.waitForTimeout(400);
      check('1.7.0: в слоте «Пометка справа», без «Коротко справа» (Г15)', await qn('.sheet .field-l:text-is("Пометка справа")') === 1 && await qn('.sheet :text("Коротко справа")') === 0);
      await esc();
    }
    // новый герой, закрытый без правок, не остаётся (М4)
    const heroes0 = await q.evaluate(() => JSON.parse(localStorage.getItem('lh:index')).order.length);
    const act0 = await q.evaluate(() => JSON.parse(localStorage.getItem('lh:index')).active);
    await qt('[aria-label^="Меню"]'); await qt('.menu-row:has-text("Новый герой")');
    await q.waitForTimeout(400);
    await esc(); await q.waitForTimeout(700);
    const ix = await q.evaluate(() => JSON.parse(localStorage.getItem('lh:index')));
    check('1.7.0: «Новый герой» закрыт без правок — героя нет, открыт прежний (М4)', ix.order.length === heroes0 && ix.active === act0, ix.order.length + ' ' + (ix.active === act0));
    // тост в шторке не ложится на «Готово» (М5)
    await qt('[aria-label^="Меню"]'); await qt('.menu-row:has-text("Настройки")'); await qt('.sheet .menu-row:has-text("Вкладки")');
    await q.locator('.sheet input[placeholder^="Например, Заклинания"]').fill('Союзники'); await q.waitForTimeout(150);
    await qt('.sheet .btn:has-text("Вкладка")');
    await q.evaluate(() => document.activeElement && document.activeElement.blur()); await q.waitForTimeout(300);
    if (await qn('.toast')) {
      const tb = await q.locator('.toast').boundingBox(), fb = await q.locator('.sheet-f').last().boundingBox();
      check('1.7.0: тост над подвалом шторки (М5)', tb.y + tb.height <= fb.y + 1, `${Math.round(tb.y + tb.height)} > ${Math.round(fb.y)}`);
    }
    await esc();
    await c7.close();
  }

  // ---- без интернета ----
  if (BROWSER === 'chromium') {
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await wait(500);
    await ctx.setOffline(true);
    await p.reload(); await p.waitForSelector('.topbar', { timeout: 5000 }).catch(() => {});
    check('без интернета открывается', await count('.topbar') === 1);
    await ctx.setOffline(false);
  }

  check('без ошибок JS', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(`ИТОГ: ${ok} из ${all}`);
  process.exit(ok === all ? 0 : 1);
})().catch(e => { console.log('FAIL тест упал: ' + e.message.split('\n')[0]); console.log(`ИТОГ: ${ok} из ${all + 1}`); process.exit(1); });
