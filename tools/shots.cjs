// Снимки всех экранов и шторок на разных ширинах и в обеих темах + проверка, что ничего не вылезает.
// node tools/shots.cjs <папка> [ширины через запятую] [темы через запятую]   (FREE=1 — со свободной расстановкой)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const hero = require('./fixture.cjs');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const out = process.argv[2] || 'shots';
const widths = (process.argv[3] || '360,390,412,768,1280').split(',').map(Number);
const themes = (process.argv[4] || 'dark,light').split(',');
fs.mkdirSync(out, { recursive: true });

const OVERFLOW = () => {
  const W = document.documentElement.clientWidth;
  const bad = [];
  const sheet = document.querySelector('.sheet');
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') || el.closest('.scroll-x') || el.closest('.kb-primer') || el.classList.contains('hidden-file')) continue;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.position === 'fixed' && el.classList.contains('kb-primer')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.right > W + 1 || r.left < -1) bad.push('за краем: ' + desc(el) + ` [${Math.round(r.left)}..${Math.round(r.right)}]`);
    // текст не помещается в своём блоке (кроме тех, где задуманы «…»)
    if (el.children.length === 0 && el.textContent.trim() && st.textOverflow !== 'ellipsis' && st.overflow !== 'visible' && el.scrollWidth > el.clientWidth + 1)
      bad.push('текст режется: ' + desc(el));
    if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && st.textOverflow !== 'ellipsis' && st.overflow === 'visible' && el.clientWidth > 0 && st.display !== 'inline')
      bad.push('текст вылез: ' + desc(el) + ` (${el.scrollWidth}>${el.clientWidth})`);
    // мелкий шрифт
    if (el.children.length === 0 && el.textContent.trim() && parseFloat(st.fontSize) < 11.5) bad.push('мелко ' + st.fontSize + ': ' + desc(el));
  }
  if (document.documentElement.scrollWidth > W + 1) bad.push('страница шире экрана: ' + document.documentElement.scrollWidth);
  return [...new Set(bad)].slice(0, 30);
  function desc(e) { return e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' «' + (e.textContent || '').trim().slice(0, 24) + '»'; }
};

(async () => {
  const b = await chromium.launch();
  const report = [];
  for (const theme of themes) for (const w of widths) {
    const phone = w < 720;
    const ctx = await b.newContext({ viewport: { width: w, height: phone ? 800 : 900 }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
    await ctx.addInitScript(([h, theme, free]) => {
      if (!localStorage.getItem('lh:index')) {
        localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
        localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme, scale: 1, wake: false, vib: true, free }, backup: 0 }));
      }
    }, [hero, theme, !!process.env.FREE]);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(BASE);
    await p.waitForSelector('.topbar');
    await p.waitForTimeout(400);
    const tag = `${theme}-${w}`;
    const snap = async (name, full = phone) => {
      await p.waitForTimeout(350);
      const bad = await p.evaluate(OVERFLOW);
      if (bad.length) report.push(`${tag} ${name}:\n  ` + bad.join('\n  '));
      await p.screenshot({ path: path.join(out, `${tag}-${name}.png`), fullPage: full });
    };
    const tab = async t => { if (phone) await p.click(`.tabbar .tab:has-text("${t}")`); else if (t !== 'Герой') { const s = p.locator(`.side-tabs button:has-text("${t}")`); if (await s.count()) await s.first().click(); } await p.waitForTimeout(250); };
    const close = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(300); };
    await snap('hero');
    if (phone) { await p.evaluate(() => window.scrollTo(0, 420)); await snap('hero-scrolled', false); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300); }
    await p.click('.trk-health .trk-main'); await p.click('.kp:has-text("7")'); await snap('sheet-dmg', false); await close();
    await p.click('.tile >> nth=1'); await snap('sheet-stat', false); await close();
    await p.click('.trk-pips .trk-label >> nth=0'); await p.click('text=Настроить шкалу'); await snap('sheet-track-edit', false); await close();
    await p.click('.hero-head'); await snap('sheet-profile', false);
    await p.click('text=Сменить портрет'); await snap('sheet-portrait', false); await close();
    await p.click('[aria-label^="Правка листа"]'); await snap('hero-edit'); await p.click('.edit-done'); await p.waitForTimeout(250);
    // виды блоков: кольцо здоровья отдельным виджетом, узкие состояния и «Бой», тонкие шкалы, кольца и числа, журнал
    await p.evaluate(() => {
      const k = Object.keys(localStorage).find(x => x.startsWith('lh:hero:'));
      const h = JSON.parse(localStorage.getItem(k));
      const by = id => h.blocks.find(b => b.id === id);
      const tr = by('b1').items;
      // шапка, рядом с ней кольцо здоровья (виджет у шапки)
      if (!h.blocks.some(b => b.type === 'head')) h.blocks.unshift({ id: 'hd', type: 'head', title: '', w: 12, h: 0, view: 'auto', bare: true, fold: false });
      h.v = 2;
      const hd = h.blocks.find(b => b.type === 'head'); hd.w = 8;
      // 1.2.0: состояния внутри шапки (свой блок; «Состояния» b2 остаются в сетке)
      h.blocks.push({ id: 'w5', type: 'conds', title: 'В шапке', w: 4, h: 0, view: 'auto', bare: true, fold: false, tap: '', items: [{ id: 'c8', name: 'Благословение' }, { id: 'c9', name: 'Ослеплена' }] });
      hd.inner = 'w5';
      h.blocks.splice(h.blocks.indexOf(hd) + 1, 0, { id: 'w1', type: 'tracks', title: 'Здоровье', w: 4, h: 0, view: 'auto', bare: true, items: [{ ...tr[0], id: 'w1t' }] });
      by('b2').w = 4; by('b4').w = 4; by('b1').w = 7; by('b5').w = 5;
      h.blocks.push({ id: 'w2', type: 'tracks', title: 'Кольца', w: 12, h: 0, view: 'ring', bare: false, items: tr.map(t => ({ ...t, id: t.id + 'r' })) });
      h.blocks.push({ id: 'w3', type: 'tracks', title: 'Числа', w: 6, h: 0, view: 'num', bare: false, items: tr.map(t => ({ ...t, id: t.id + 'n' })) });
      h.blocks.push({ id: 'w4', type: 'note', title: 'Своя высота', w: 6, h: 14, view: 'auto', bare: false, text: 'Длинная заметка.\nВторая строка.\nТретья строка.\nЧетвёртая строка.\nПятая.' });
      const t = Date.now();
      h.log = [{ t: t - 7200e3, k: 'tw1t', x: 'Здоровье', a: '44', b: '31' }, { t: t - 3600e3, k: 'c1', x: 'Наложено: Отравлена', a: '', b: '' },
        { t: t - 600e3, k: 'mg', x: 'Золото', a: '120', b: '95' }, { t: t - 60e3, k: 'ix', x: 'Стрелы', a: '×20', b: '×18' }];
      localStorage.setItem(k, JSON.stringify(h));
    });
    await p.reload(); await p.waitForSelector('.topbar'); await p.waitForTimeout(450);
    await snap('hero-widgets');
    await p.click('[aria-label^="Правка листа"]'); await snap('hero-widgets-edit');
    await p.click('[aria-label="Настроить блок"] >> nth=0'); await snap('sheet-block-cfg', false); await close();
    if (await p.locator('.edit-done').count()) { await p.click('.edit-done'); await p.waitForTimeout(250); }
    await p.click('.cond-count'); await snap('sheet-conds-list', false); await close();
    await p.click('[aria-label="Меню"]'); await p.click('.menu-row:has-text("Настройки")'); await p.click('.menu-row:has-text("Журнал изменений")'); await snap('sheet-journal', false); await close();
    // 1.1: снаряжение, имена, «За столом», вкладки, вставка списком, лист текстом
    const closeAll = async () => { for (let i = 0; i < 3 && await p.locator('.sheet').count(); i++) await close(); };
    await p.click('.blk-gear .row-main >> nth=1'); await snap('sheet-slot', false); await closeAll();
    await p.click('.blk-gear .blk-act'); await snap('sheet-gear-setup', false); await closeAll();
    await p.click('.hero-head'); await p.click('.name-gen'); await snap('sheet-names', false); await closeAll();
    await p.click('[aria-label="Меню"]'); await p.click('.menu-row:has-text("За столом")'); await p.waitForTimeout(450); await snap('glance', false);
    await p.goBack(); await p.waitForTimeout(350);
    await p.click('[aria-label="Меню"]'); await p.click('.menu-row:has-text("Настройки")'); await p.click('.menu-row:has-text("Вкладки")'); await snap('sheet-tabs', false); await closeAll();
    await p.click('[aria-label="Меню"]'); await p.click('.menu-row:has-text("Вставить списком")');
    await p.fill('.sheet-b textarea', 'Сила 16\nЛовкость: 14\nОчень длинное название характеристики +5'); await snap('sheet-paste', false); await closeAll();
    await p.click('[aria-label="Меню"]'); await p.click('.menu-row:has-text("Лист текстом")'); await snap('sheet-as-text', false); await closeAll();
    // опции вида: компактно + плотно + свёрнутый блок + цвет героя + две шкалы и отмена сверху
    await p.evaluate(() => {
      const idx = JSON.parse(localStorage.getItem('lh:index'));
      Object.assign(idx.settings, { compact: true, dense: true, undoBar: true, editOne: true, fullLabels: true });   // 1.7.0: обе новые опции
      localStorage.setItem('lh:index', JSON.stringify(idx));
      const k = Object.keys(localStorage).find(x => x.startsWith('lh:hero:'));
      const h = JSON.parse(localStorage.getItem(k));
      const b1 = h.blocks.find(b => b.id === 'b1');
      b1.items[0].top = true; b1.items[4].top = true;
      h.blocks.find(b => b.id === 'b6').fold = true;
      h.accent = 'teal';
      // 1.3.0: свои цвета у блоков и записей
      const by = id => h.blocks.find(b => b.id === id);
      if (by('b3')) { by('b3').color = 'blue'; by('b3').items[0].color = 'red'; }
      if (by('b2')) { by('b2').color = 'olive'; if (by('b2').items[0]) by('b2').items[0].color = 'pink'; }
      if (by('b5')) { by('b5').color = 'brown'; by('b5').items[1].color = 'sky'; }
      if (h.skills[0]) h.skills[0].color = 'violet';
      if (h.bag.groups[0]) h.bag.groups[0].color = 'red';
      h.bag.money.forEach((m, i) => { m.color = ['gold', 'steel', 'orange'][i] || ''; });
      if (h.notes[0]) h.notes[0].color = 'green';
      h.tabs = Object.assign(h.tabs || {}, { colors: { skills: 'violet', bag: 'brown', notes: 'sky' } });
      localStorage.setItem(k, JSON.stringify(h));
    });
    await p.reload(); await p.waitForSelector('.topbar'); await p.waitForTimeout(450);
    await snap('hero-options');
    // 1.7.0 «Правка по одному блоку»: выбран блок с плитками
    await p.click('[aria-label^="Правка листа"]'); await p.waitForTimeout(250);
    { const c = await p.locator('.blk-cell:has(.tiles)').first().boundingBox(); await p.mouse.click(c.x + c.width - 5, c.y + 12); }
    await snap('hero-edit-one'); await p.click('.edit-done'); await p.waitForTimeout(250);
    await p.evaluate(() => { const el = document.querySelector('.wide .pane-hero'); if (el) el.scrollTop = 1e5; else window.scrollTo(0, 1e5); });
    await p.waitForTimeout(400);
    await snap('topbar-two', false);
    await p.evaluate(() => window.scrollTo(0, 0));
    await tab('Навыки'); await snap('skills');
    await p.click('.row-main >> nth=1'); await snap('sheet-skill', false); await close();
    await tab('Сумка'); await snap('bag');
    await p.click('.groups .row-main >> nth=0'); await snap('sheet-item', false); await close();
    await p.click('.coin >> nth=0'); await snap('sheet-money', false); await close();
    await tab('Записи'); await snap('notes');
    await p.click('.note-card >> nth=0'); await snap('sheet-note', false); await close();
    await p.click('[aria-label="Меню"]'); await snap('sheet-menu', false);
    await p.click('.menu-row:has-text("Настройки")'); await snap('sheet-settings', false); await closeAll();
    if (errs.length) report.push(`${tag} ОШИБКИ JS:\n  ` + errs.join('\n  '));
    await ctx.close();
    // 1.5.0: навыки и сумка со всем новым — цена, заряды, закрытые, метки, итог, «−»/«+», развёрнутая строка, шторки
    {
      const c2 = await b.newContext({ viewport: { width: w, height: phone ? 800 : 900 }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
      await c2.addInitScript(([h, theme]) => {
        if (!localStorage.getItem('lh:index')) {
          localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
          localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme, scale: 1, wake: false, vib: true }, backup: 0 }));
        }
      }, [require('./fixture-lists.cjs'), theme]);
      const p2 = await c2.newPage();
      const e2 = [];
      p2.on('pageerror', e => e2.push(e.message));
      p2.on('console', m => { if (m.type() === 'error') e2.push(m.text()); });
      await p2.goto(BASE); await p2.waitForSelector('.topbar'); await p2.waitForTimeout(400);
      const snap2 = async (name, full = phone) => {
        await p2.waitForTimeout(350);
        const bad = await p2.evaluate(OVERFLOW);
        if (bad.length) report.push(`${tag} ${name}:\n  ` + bad.join('\n  '));
        await p2.screenshot({ path: path.join(out, `${tag}-${name}.png`), fullPage: full });
      };
      const tab2 = async t => { if (phone) await p2.click(`.tabbar .tab:has-text("${t}")`); else { const s = p2.locator(`.side-tabs button:has-text("${t}")`); if (await s.count()) await s.first().click(); } await p2.waitForTimeout(250); };
      const esc = async () => { for (let i = 0; i < 3 && await p2.locator('.sheet').count(); i++) { await p2.keyboard.press('Escape'); await p2.waitForTimeout(300); } };
      const opts = async (kind, o) => { await p2.evaluate(([kind, o]) => { const k = Object.keys(localStorage).find(x => x.startsWith('lh:hero:')); const h = JSON.parse(localStorage.getItem(k)); h.opts = h.opts || {}; h.opts[kind] = Object.assign(h.opts[kind] || {}, o); localStorage.setItem(k, JSON.stringify(h)); }, [kind, o]); await p2.reload(); await p2.waitForSelector('.topbar'); await p2.waitForTimeout(400); };
      await tab2('Навыки'); await snap2('lists-skills');
      await p2.click('.row:has-text("Удар из тени") .row-main'); await snap2('sheet-skill-full', false); await esc();
      await p2.click('[aria-label^="Правка листа"]'); await snap2('lists-skills-edit');
      await p2.click('.tab-cfg'); await snap2('sheet-list-cfg-skills', false); await esc();
      await p2.click('.edit-done'); await p2.waitForTimeout(250);
      await opts('skills', { tap: 'expand', sym: '★', m1: 'Владение', locked: 'end' });
      await tab2('Навыки');
      await p2.click('.row:has-text("Ловкий манёвр") .row-main'); await snap2('lists-skills-expand');
      await tab2('Сумка'); await snap2('lists-bag');
      await p2.click('.row:has-text("Жезл") .row-main'); await snap2('sheet-item-charges', false); await esc();
      await p2.click('.row:has-text("Факел") .row-main'); await p2.click('.sheet .tgl:has-text("Разделить")'); await snap2('sheet-split', false); await esc();
      await p2.click('[aria-label^="Правка листа"]'); await p2.click('.tab-cfg'); await snap2('sheet-list-cfg-bag', false); await esc();
      await p2.click('.edit-done'); await p2.waitForTimeout(250);
      await opts('bag', { pm: true, qty: 'small', one: true, cap: 20 });
      await tab2('Сумка'); await snap2('lists-bag-pm');
      if (e2.length) report.push(`${tag} ОШИБКИ JS (1.5.0):\n  ` + e2.join('\n  '));
      await c2.close();
    }
  }
  await b.close();
  fs.writeFileSync(path.join(out, 'report.txt'), report.join('\n') || 'всё чисто');
  console.log(report.length ? report.join('\n') : 'всё чисто');
})();
