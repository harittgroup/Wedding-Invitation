// QA screenshots of the live gallery (desktop + phone) and a watermark preview. CI artifact only.
import { chromium, devices } from 'playwright';
import fs from 'node:fs/promises';
const U = process.env.URL || 'https://pulkitvarsha.haritt.com/photos/';
const OUT = 'shots'; await fs.mkdir(OUT, { recursive: true });
const b = await chromium.launch();
const errs = [];
async function run(name, ctxOpts, steps) {
  const ctx = await b.newContext(ctxOpts), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
  p.on('console', m => m.type() === 'error' && errs.push(`${name}: ${m.text()}`));
  await p.goto(U + '?v=' + Date.now(), { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  for (const [n, fn] of steps) { await fn(p); await p.waitForTimeout(1800); await p.screenshot({ path: `${OUT}/${name}-${n}.jpg`, type: 'jpeg', quality: 70 }); }
  await ctx.close();
}
const scrollTo = sel => p => p.evaluate(s => document.querySelector(s)?.scrollIntoView(), sel);
const steps = [
  ['1-cover', async () => {}],
  ['2-find', scrollTo('#find')],
  ['3-celebrations', scrollTo('#celebrations')],
  ['4-chapter', p => p.evaluate(() => document.querySelector('.occasion')?.scrollIntoView())],
  ['5-grid', p => p.evaluate(() => scrollBy(0, innerHeight * .9))],
  ['6-person', p => p.click('[data-person="0"]').catch(() => {})],
  ['7-viewer', p => p.click('.best-wrap .tile, .all-wrap .tile').catch(() => {})],
];
await run('desktop', { viewport: { width: 1440, height: 900 } }, steps);
await run('phone', { ...devices['iPhone 13'] }, steps);
// Watermark preview on the cover photo.
const ctx = await b.newContext({ viewport: { width: 1600, height: 1100 } }), p = await ctx.newPage();
await p.goto(U, { waitUntil: 'networkidle' });
const ok = await p.evaluate(async () => {
  const idx = await (await fetch('index.json')).json();
  const it = idx.items.find(i => i.id === idx.cover) || idx.items.find(i => i.k === 'p');
  const r = await fetch(`https://media.haritt.com/dl/${it.id}?name=x.jpg`); if (!r.ok) return 'dl ' + r.status;
  const { brand } = await import('./brand.js');
  const out = await brand(await r.blob());
  const im = new Image(); im.src = URL.createObjectURL(out); await im.decode();
  document.body.innerHTML = ''; document.body.style.margin = 0; im.style.cssText = 'width:100%;display:block'; document.body.append(im);
  return 'ok';
});
console.log('watermark', ok);
await p.screenshot({ path: `${OUT}/watermark-full.jpg`, type: 'jpeg', quality: 80, fullPage: true });
await p.evaluate(() => { const im = document.querySelector('img'); im.style.cssText = 'position:absolute;right:0;bottom:0;width:300%;max-width:none'; document.body.style.cssText = 'margin:0;position:relative;width:100vw;height:100vh;overflow:hidden'; });
await p.screenshot({ path: `${OUT}/watermark-zoom.jpg`, type: 'jpeg', quality: 85 });
await b.close();
console.log('errors', JSON.stringify(errs, null, 1));
