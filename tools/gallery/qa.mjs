// QA: screenshots of the album page (desktop + phone), printed into the job log as one contact sheet.
import { chromium, devices } from 'playwright';
import sharp from 'sharp';
const U = process.env.URL || 'https://pulkitvarsha.haritt.com/photos/';
if (/^(probe|sizes|zip):/.test(U)) { await import('./qa-zip.mjs'); process.exit(0); }
const b = await chromium.launch(), shots = [], errs = [];
const go = id => async p => { await p.evaluate(i => { const e = document.getElementById(i); e?.scrollIntoView(); }, id); await p.waitForTimeout(2500); await p.evaluate(i => document.getElementById(i)?.scrollIntoView(), id); };
const steps = [
  ['cover', async () => {}], ['find', go('find')], ['cel', go('celebrations')], ['haldi', go('haldi')], ['lagan', go('lagan')],
  ['wedding', go('wedding')], ['anniv', go('anniversary')],
  ['days', async p => { await p.evaluate(() => document.querySelector('[data-days]')?.click()); await p.waitForTimeout(2500); await p.evaluate(() => document.querySelectorAll('.day')[1]?.scrollIntoView()); }],
  ['viewer', async p => { await p.evaluate(() => document.querySelectorAll('.day .tile')[3]?.click()); await p.waitForTimeout(3500); }],
];
for (const [name, opts] of [['d', { viewport: { width: 1440, height: 900 } }], ['m', devices['iPhone 13']]]) {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
  await p.goto(U + '?v=' + Date.now(), { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3000);
  for (const [n, fn] of steps) { await fn(p); await p.waitForTimeout(2200); shots.push({ name, buf: await p.screenshot({ type: 'jpeg', quality: 80 }) }); }
  await ctx.close();
}
await b.close();
const tiles = []; let x = 0, y = 0;
const D = shots.filter(s => s.name === 'd'), M = shots.filter(s => s.name === 'm');
for (const [k, s] of D.entries()) tiles.push({ input: await sharp(s.buf).resize(720, 450).toBuffer(), left: (k % 3) * 724, top: Math.floor(k / 3) * 454 });
const top = Math.ceil(D.length / 3) * 454;
for (const [k, s] of M.entries()) tiles.push({ input: await sharp(s.buf).resize(234, 507).toBuffer(), left: k * 238, top });
const sheet = await sharp({ create: { width: Math.max(3 * 724, M.length * 238), height: top + 511, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 72 }).toBuffer();
console.log('ERRORS ' + JSON.stringify(errs));
console.log('SHEET-BEGIN'); console.log(sheet.toString('base64').match(/.{1,6000}/g).join('\n')); console.log('SHEET-END');
await new Promise(r => process.stdout.write('\n', r));
