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
  check('пустой лист без предустановок', await count('.blk') === 0 && (await txt('.empty-t')) === 'Лист пока пуст');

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
  check('подсказка D&D подставила +1', (await p.locator('.inp-row .inp').inputValue()) === '+1');
  await done();
  check('плитка: СИЛА 12 +1 (D&D — пометка)', (await txt('.tile')).replace(/\s/g, '') === 'Сила12+1', await txt('.tile'));
  await tap('.tile');
  await tap('.seg-sm button:has-text("Складывать")');
  check('прибавка: в шторке «На плитке: 13 (12 + 1)»', (await txt('.field-note')) === 'На плитке: 13 (12 + 1)', await txt('.field-note'));
  await done();
  check('плитка показывает сумму 13 и мелко «12 + 1»', (await txt('.tile .tile-v')) === '13' && (await txt('.tile .tile-s')) === '12 + 1', await txt('.tile'));
  const tw = await p.locator('.tile').first().evaluate(t => t.getBoundingClientRect().width / t.closest('.tiles').getBoundingClientRect().width);
  check('плитки по 3 в ряд на телефоне', tw > 0.28 && tw < 0.36, tw.toFixed(2));
  await tap('.add-block');
  check('в «Добавить блок» видно, что попадёт в существующий', (await txt('.type-row:has-text("Характеристики") .type-h')) === 'В блок «Характеристики»');
  await tap('.type-row:has-text("Характеристики")');
  check('«Характеристики» второй раз: новая плитка в том же блоке', await count('.blk-stats') === 1 && (await txt('.sheet-h h2')) === 'Новая характеристика' && await count('.tile') === 2);
  await p.keyboard.press('Escape'); await wait(350);
  await tap('.blk-stats .blk-act');
  await p.keyboard.press('Escape'); await wait(350);
  check('пустая новая плитка не остаётся', await count('.tile') === 1);

  // ---- шкалы ----
  await tap('.add-block');
  await tap('.type-row:has-text("Шкалы")');
  check('новая шкала: шторка настройки', await txt('.sheet-h h2') === 'Новая шкала');
  await p.locator('.sheet-b .inp').first().fill('Здоровье');
  await tap('.kind:has-text("Здоровье")');
  await p.locator('.step-in').first().fill('20');
  await done();
  check('здоровье 20/20', (await txt('.trk-health .trk-num')).startsWith('20/20'), await txt('.trk-health .trk-num'));
  await tap('.trk-health .btn.dmg'); await keypad(7);
  check('предпросмотр «20 → 13»', await txt('.kp-prev') === '20 → 13');
  await tap('.track-sheet .btn.big');
  check('урон 7: 13/20', (await txt('.trk-health .trk-num')).startsWith('13/20'));
  await undo();
  check('«Отменить» вернул 20', (await txt('.trk-health .trk-num')).startsWith('20/20'));
  await tap('.trk-health .trk-main');
  await tap('.seg button:has-text("Временные")'); await keypad(4); await tap('.track-sheet .btn.big');
  check('временные 4', (await txt('.trk-temp')) === '4');
  await tap('.trk-health .btn.dmg'); await keypad(6); await tap('.track-sheet .btn.big');
  check('урон сначала снимает временные: 18/20 без щита', (await txt('.trk-health .trk-num')).startsWith('18/20') && await count('.trk-temp') === 0, await txt('.trk-health .trk-num'));
  await tap('.trk-health .btn.heal'); await keypad(30); await tap('.track-sheet .btn.big');
  check('лечение не выше максимума', (await txt('.trk-health .trk-num')).startsWith('20/20'));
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
  await tap('.trk-health .btn.dmg'); await keypad(5); await tap('.track-sheet .btn.big');
  await tap('.restore');
  check('«Восстановить всё» вернул здоровье', (await txt('.trk-health .trk-num')).startsWith('20/20'));

  // ---- состояния ----
  await tap('.add-block');
  await tap('.type-row:has-text("Состояния")');
  await p.locator('.sheet-b .inp').fill('Отравлен');
  await done();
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
  await tap('.add-block');
  await p.locator('.sheet-b .inp').fill('Магия');
  await done();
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
  await tap('.tgl:has-text("Под рукой")');
  await tap('.chip:has-text("Вес")');
  await p.locator('.info-v').fill('0,5 фнт');
  await done();
  check('предмет: ×2 и «Вес: 0,5 фнт»', (await txt('.row-q')) === '×2' && (await txt('.row-s')) === 'Вес: 0,5 фнт');
  await tab('Герой');
  check('«Под рукой» на экране героя', await count('.blk-pinned .pinned-row') === 1);
  await tap('.blk-pinned .step-b[aria-label="Меньше"]');
  check('степпер «под рукой»: 1', (await txt('.blk-pinned .step-v')) === '1');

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

  // ---- правка листа ----
  await tab('Герой');
  await tap('[aria-label^="Правка листа"]');
  check('режим правки включён', await count('.topbar.editing') === 1);
  await tap('.tile-edit .icon-btn.danger');
  check('плитка удалена в правке', await count('.tile') === 0);
  await undo();
  check('«Отменить» вернул плитку', await count('.tile') === 1);
  const firstBlock = await p.locator('.blk .blk-title-in').first().evaluate(x => x.value || x.placeholder);
  const g = p.locator('.blk .blk-h .grip').nth(1);
  const gb = await g.boundingBox();
  const fb = await p.locator('.blk').first().boundingBox();
  await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await p.mouse.down();
  for (let i = 1; i <= 12; i++) await p.mouse.move(gb.x + gb.width / 2, gb.y - (gb.y - fb.y + 20) * i / 12);
  await p.mouse.up();
  await wait(350);
  const titles = await p.locator('.blk .blk-title-in').evaluateAll(xs => xs.map(x => x.value || x.placeholder));
  check('перетаскивание блока вверх', titles[0] !== firstBlock && titles[1] === firstBlock, titles.join(' | '));
  // ---- блоки-виджеты: уголок ----
  const cell0 = p.locator('.blk-cell').first();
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
  const cfg = async (cell, ...btns) => { await cell.locator('[aria-label="Настроить блок"]').click(); await wait(); for (const b of btns) await tap(`.sheet .seg button:text-is("${b}")`); await done(); };
  await cfg(trCell, '⅓');
  check('шкалы в узком блоке сами стали кольцами', await count('.blk-tracks .ring-box') >= 2 && await count('.blk-tracks .trk') === 0);
  await cfg(trCell, 'Вся', 'Тонкие');
  check('вид «Тонкие» закреплён: без кнопок урона', await count('.blk-tracks .tracks.slim') === 1 && await count('.blk-tracks .trk-acts') === 0);
  await cfg(trCell, 'Числа');
  check('вид «Числа»', await count('.blk-tracks .minis.num .mini') >= 2);
  await cfg(trCell, 'Авто');
  check('«Авто» во всю ширину — полные полосы', await count('.blk-tracks .trk-acts') === 0 && await count('.blk-tracks .trk') >= 2);
  const cdCell = p.locator('.blk-cell:has(.blk-conds)').first();
  await cfg(cdCell, 'Счётчик');
  check('состояния счётчиком', (await txt('.cond-count b')) === '1');
  await cfg(cdCell, 'Авто');

  // ---- перенос шкалы в отдельный блок и обратно ----
  const trTitle = await trCell.locator('.blk-title-in').inputValue();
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
  await cfg(trCell, '½');
  const layout0 = await colsNow();
  await tap('.reset-layout');
  check('«Сбросить раскладку»: все блоки во всю ширину', (await p.locator('.blk-cell').evaluateAll(cs => cs.every(c => getComputedStyle(c).gridColumnStart === 'span 12'))));
  await undo();
  check('«Отменить» вернул раскладку', (await colsNow()) === layout0 && layout0.includes('span 6'), layout0);
  await tap('.topbar .btn.primary');
  check('режим правки выключен', await count('.topbar.editing') === 0);

  // ---- сохранение ----
  await p.reload(); await p.waitForSelector('.topbar'); await wait(400);
  check('после перезагрузки: имя', await txt('.hero-name') === 'Лира');
  check('после перезагрузки: раскладка сохранилась', (await colsNow()) === layout0, await colsNow());
  check('после перезагрузки: кружки и состояние', await count('.trk-pips .pip.on') === 3 && await count('.cond:not(.add)') === 1);

  // ---- журнал в самом низу меню ----
  await tap('[aria-label="Меню"]');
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
  await tap('.tb-hero');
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
  await tap('.tb-hero');
  await tap('.hero-row:has-text("из файла") [aria-label^="Действия"]');
  await tap('.menu-row:has-text("Удалить героя")');
  await tap('.confirm .btn.danger-fill');
  await wait(300);
  await p.keyboard.press('Escape'); await wait(300);
  check('герой удалён', !(await p.locator('.hero-name').textContent()).includes('из файла'));
  await undo();
  await tap('.tb-hero');
  check('«Вернуть» восстановил героя', await count('.hero-row') === 3);
  await p.keyboard.press('Escape'); await wait(300);

  // ---- тема и размер ----
  await tap('[aria-label="Меню"]');
  await tap('.menu-field .seg button:has-text("Светлая")');
  check('светлая тема', await p.evaluate(() => document.documentElement.dataset.theme) === 'light');
  await tap('.menu-field .seg button:has-text("Крупный")');
  check('крупный текст', await p.evaluate(() => getComputedStyle(document.documentElement).fontSize) === '20px');
  await tap('.menu-field .seg button:has-text("Обычный")');
  await tap('.menu-field .seg button:has-text("Тёмная")');
  await p.keyboard.press('Escape'); await wait(300);

  // ---- кнопка «Назад» телефона закрывает шторку ----
  await tap('.hero-head');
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
