// Full live QA: scripted flows on desktop + phone, PIC-BEGIN <tag-step> per shot, CHECK lines for overflow / broken images / errors.
import { chromium, devices } from 'playwright';
import path from 'node:path';
const L = process.env.BASE || 'https://pulkitvarsha.haritt.com';
const b = await chromium.launch();
const log = (...a) => console.log(...a);
for (const [tag, opts] of [['d', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }], ['m', { ...devices['iPhone 13'], deviceScaleFactor: 2 }]]) {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  p.on('pageerror', e => log(`PAGEERR ${tag} ${e.message}`));
  p.on('console', m => { if (m.type() === 'error') log(`CONSOLE ${tag} ${m.text().slice(0, 200)}`); });
  p.on('response', r => { if (r.status() >= 400) log(`HTTP ${tag} ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('requestfailed', r => log(`FAIL ${tag} ${r.url().slice(0, 140)} ${r.failure()?.errorText}`));
  const w = ms => p.waitForTimeout(ms);
  const check = async n => {
    const c = await p.evaluate(() => {
      const W = innerWidth, over = [];
      document.querySelectorAll('body *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 2 && getComputedStyle(e).position !== 'fixed' && !e.closest('[hidden],.occ-track,.seg,.maybe-row,.v-faces,.vf-pick,.chips,.people,.stack,.track')) over.push((e.id ? '#' + e.id : e.className?.toString().slice(0, 30) || e.tagName) + ':' + Math.round(r.right)); });
      const imgs = [...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 8; });
      const broken = imgs.filter(i => i.complete && !i.naturalWidth).map(i => i.src.slice(-60));
      return { sw: document.documentElement.scrollWidth, W, over: over.slice(0, 6), vis: imgs.length, broken: broken.slice(0, 5), nb: broken.length };
    });
    log(`CHECK ${tag}-${n} ${JSON.stringify(c)}`);
  };
  const out = async n => { await check(n); const s = (await p.screenshot({ type: 'jpeg', quality: 72 })).toString('base64'); log(`PIC-BEGIN ${tag}-${n}`); for (let i = 0; i < s.length; i += 8000) log(s.slice(i, i + 8000)); log('PIC-END'); };
  const ONLY = (process.env.URL || '').includes(':') ? process.env.URL.split(':')[1].split(',') : null;
  const step = async (n, f) => { if (ONLY && !ONLY.includes(n)) return; try { await f(); } catch (e) { log(`STEPERR ${tag}-${n} ${e.message.split('\n')[0]}`); } await p.keyboard.press('Escape').catch(() => {}); };

  // Story
  await step('story', async () => { await p.goto(L + '/', { waitUntil: 'networkidle' }).catch(() => {}); await w(4000); log(`URL ${tag} ${p.url()}`); await out('s1');
    const H = await p.evaluate(() => document.body.scrollHeight); const vh = opts.viewport.height; let i = 2;
    for (let y = vh; y < H && i < 9; y += Math.max(vh, H / 7)) { await p.evaluate(y => scrollTo(0, y), y); await w(2200); await out('s' + i++); } });
  // Album
  await step('album', async () => { await p.goto(L + '/photos/', { waitUntil: 'networkidle' }).catch(() => {}); await w(6000); await out('a1-cover');
    await p.evaluate(() => document.querySelector('#people,#find')?.scrollIntoView({ block: 'start' })); await w(3500); await out('a2-people'); });
  await step('person', async () => { await p.locator('[data-person]').first().click(); await w(3500); await p.evaluate(() => document.querySelector('#found')?.scrollIntoView()); await w(3000); await out('a3-person');
    await p.evaluate(() => document.querySelector('#maybe:not([hidden])')?.scrollIntoView({ block: 'center' })); await w(3000); await out('a4-maybe');
    if (await p.locator('#maybe-more:not([hidden])').count()) { await p.locator('#maybe-more').click(); await w(2500); await out('a5-more'); }
    log(`MAYBE ${tag} ${await p.evaluate(() => document.querySelector('#maybe-n')?.textContent)}`);
    await p.locator('#maybe-open').click().catch(() => {}); await w(1500); await out('a5-open'); await p.locator('#maybe-x').click().catch(() => {}); await p.locator('[data-mine-close]').first().click().catch(e => log('BACKERR ' + e.message)); await w(1500); log(`BACK ${tag} ${await p.evaluate(() => !document.querySelector('#mine'))}`); });
  await step('section', async () => { const id = await p.evaluate(() => document.querySelector('.occasion')?.id);
    await p.evaluate(i => document.getElementById(i).scrollIntoView(), id); await w(3500); await out('a6-section');
    await p.evaluate(() => scrollBy(0, innerHeight * .8)); await w(3500); await out('a7-grid');
    for (const t of ['videos', 'best']) { const ok = await p.evaluate(([i, t]) => { const b = document.querySelector(`#${i} .seg [data-tab="${t}"]`); b?.click(); return !!b; }, [id, t]); log(`TAB ${tag} ${t} ${ok}`); if (ok) { await w(4000); await p.evaluate(i => document.querySelector(`#${i} .seg`).scrollIntoView({ block: 'start' }), id); await w(2500); await out('a8-' + t); } }
    await p.evaluate(i => document.querySelector(`#${i} .seg [data-tab="photos"]`)?.click(), id); await w(1500);
    const last = await p.evaluate(() => [...document.querySelectorAll('.occasion')].pop()?.id); await p.evaluate(i => document.getElementById(i).scrollIntoView(), last); await w(3500); await out('a9-last');
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await w(3000); await out('a10-footer'); });
  await step('viewer', async () => { await p.evaluate(() => document.querySelector('.occasion').scrollIntoView()); await w(1500); await p.evaluate(() => scrollBy(0, innerHeight * .6)); await w(2500);
    await p.locator('.occasion .tile:not(.v):visible').nth(4).click({ timeout: 8000 }); await w(4500); log(`VIEWER ${tag} ${await p.evaluate(() => !document.querySelector('#viewer').hidden)}`); await out('v1');
    if (tag === 'm') { await p.locator('#v-stage').tap({ position: { x: 190, y: 300 } }).catch(() => {}); await w(900); await out('v2-tap'); }
    const nf = await p.locator('.vf').count(); log(`FACES ${tag} ${nf}`);
    if (nf) { await p.locator('.vf').first().click({ force: true }); await w(900); await out('v3-face'); }
    for (let k = 0; k < 6 && !(await p.locator('.vf').count()); k++) { await p.locator('#v-next').click({ force: true }).catch(() => {}); await w(2500); } log(`FACES2 ${tag} ${await p.locator('.vf').count()}`); if (await p.locator('.vf').count()) { if (tag === 'm') await p.locator('#v-stage').tap({ position: { x: 190, y: 300 } }).catch(() => {}); await w(700); await p.locator('.vf').first().click({ force: true }); await w(900); await out('v3-face'); }
    await p.locator('#v-next').click({ force: true }).catch(() => {}); await w(2500); await out('v4-next');
    await p.keyboard.press('Escape'); await w(900); });
  await step('select', async () => { if (ONLY) { await p.goto(L + '/photos/', { waitUntil: 'networkidle' }).catch(() => {}); await w(5000); await p.evaluate(() => document.querySelector('.occasion').scrollIntoView()); await w(2000); } const id = await p.evaluate(() => document.querySelector('.occasion').id);
    await p.evaluate(i => document.querySelector(`#${i} [data-sel-go]`)?.click(), id); await w(800);
    for (let k = 2; k < 7; k++) await p.locator(`#${id} .tile:not(.v):visible`).nth(k).click({ timeout: 5000 }).catch(e => log('SELCLICK ' + e.message.split('\n')[0])); await w(1200); await out('x1-select');
    log(`SEL ${tag} ${await p.evaluate(() => document.querySelector('#sel-n')?.textContent)}`);
    await p.locator('#sel-dl').click().catch(e => log('SELDL ' + e.message)); await w(1500); await out('x2-dl');
    await p.keyboard.press('Escape'); await w(500); await p.locator('[data-dl-close]').first().click().catch(() => {}); await p.locator('#sel-x').click().catch(() => {}); await w(600); });
  await step('show', async () => { await p.evaluate(() => document.querySelector('[data-show]')?.click()); await w(4000); await out('y1-slideshow'); await p.keyboard.press('Escape'); await w(800); });
  await step('occdl', async () => { await p.evaluate(() => document.querySelector('[data-dl-occ]')?.click()); await w(1500); await out('y2-occdl'); await p.keyboard.press('Escape'); await p.locator('[data-dl-close]').first().click().catch(() => {}); await w(500); });
  await step('selfie', async () => { await p.evaluate(() => scrollTo(0, 0)); await p.locator('[data-find]').first().click(); await w(1000); await out('z1-find');
    await p.locator('input[data-pick]').nth(1).setInputFiles(path.resolve('test-faces', 't-varsha.jpg'));
    await p.waitForFunction(() => document.querySelector('#mine') || document.querySelector('#sheet:not([hidden]) .none'), null, { timeout: 150000 }).catch(() => log('SELFIE timeout'));
    await w(4000); await p.evaluate(() => document.querySelector('#mine')?.scrollIntoView()); await w(3500); await out('z2-mine');
    await p.evaluate(() => document.querySelector('#maybe:not([hidden])')?.scrollIntoView({ block: 'center' })); await w(2500); await out('z3-maybe'); });
  await step('other', async () => { await p.goto(L + '/photos/', { waitUntil: 'networkidle' }).catch(() => {}); await w(3000); await p.locator('[data-find]').first().click(); await w(800);
    await p.locator('input[data-pick]').nth(1).setInputFiles(path.resolve('test-faces', 't-other.jpg')); await w(60000); await out('z4-stranger'); });
  await step('create', async () => { await p.goto('https://albums.haritt.com/create/', { waitUntil: 'networkidle' }).catch(() => {}); await w(3500); await out('c1-create'); });
  await ctx.close();
}
await b.close(); process.exit(0);
