// Снимки всех экранов и шторок на разных ширинах и в обеих темах + проверка, что ничего не вылезает.
// node tools/shots.cjs <папка> [ширины через запятую] [темы через запятую]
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
    await ctx.addInitScript(([h, theme]) => {
      if (!localStorage.getItem('lh:index')) {
        localStorage.setItem('lh:hero:' + h.id, JSON.stringify(h));
        localStorage.setItem('lh:index', JSON.stringify({ v: 1, order: [h.id], active: h.id, settings: { theme, scale: 1, wake: false, vib: true }, backup: 0 }));
      }
    }, [hero, theme]);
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
    await p.click('.trk-health .btn.dmg'); await p.click('.kp:has-text("7")'); await snap('sheet-dmg', false); await close();
    await p.click('.tile >> nth=1'); await snap('sheet-stat', false); await close();
    await p.click('.trk-pips .trk-label >> nth=0'); await p.click('text=Настроить шкалу'); await snap('sheet-track-edit', false); await close();
    await p.click('.hero-head'); await snap('sheet-profile', false);
    await p.click('text=Сменить портрет'); await snap('sheet-portrait', false); await close();
    await p.click('[aria-label^="Правка листа"]'); await snap('hero-edit'); await p.click('.topbar .btn.primary'); await p.waitForTimeout(250);
    await tab('Навыки'); await snap('skills');
    await p.click('.row-main >> nth=1'); await snap('sheet-skill', false); await close();
    await tab('Сумка'); await snap('bag');
    await p.click('.groups .row-main >> nth=0'); await snap('sheet-item', false); await close();
    await p.click('.coin >> nth=0'); await snap('sheet-money', false); await close();
    await tab('Записи'); await snap('notes');
    await p.click('.note-card >> nth=0'); await snap('sheet-note', false); await close();
    await p.click('[aria-label="Меню"]'); await snap('sheet-menu', false); await close();
    if (errs.length) report.push(`${tag} ОШИБКИ JS:\n  ` + errs.join('\n  '));
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(path.join(out, 'report.txt'), report.join('\n') || 'всё чисто');
  console.log(report.length ? report.join('\n') : 'всё чисто');
})();
