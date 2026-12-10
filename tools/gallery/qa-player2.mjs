import { chromium, devices } from 'playwright';
const b = await chromium.launch();
const ids = (await (await fetch('https://video.haritt.com/v/index.json')).json()).ids;
for (const [tag, opts] of [['m', { ...devices['iPhone 13'], deviceScaleFactor: 2 }], ['d', { viewport: { width: 1280, height: 860 } }]]) {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  const out = async n => { const s = (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'); console.log('PIC-BEGIN ' + tag + n); for (let i = 0; i < s.length; i += 8000) console.log(s.slice(i, i + 8000)); console.log('PIC-END'); };
  await p.goto('http://localhost:8765/photos/#p=' + ids[3], { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(7000);
  console.log('BOX ' + tag + ' ' + await p.evaluate(() => { const b = document.querySelector('.v-slide .vbox'); return b ? JSON.stringify([b.className, Math.round(b.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().height), !!b.querySelector('.vbar')]) : 'none'; }));
  await out('1');
  await p.locator('.v-slide .vbox video').first().click({ force: true }).catch(e => console.log('CLK ' + e.message)); await p.waitForTimeout(800); await out('2');
  // a Drive-only video
  const all = await p.evaluate(() => 0); await ctx.close();
}
await b.close(); process.exit(0);
