// Branch-only QA: serve this checkout locally and shoot one celebration (Photos tab + Videos tab).
import { chromium, devices } from 'playwright';
import sharp from 'sharp';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
if ((process.env.URL || '').startsWith('full')) { await import('./qa-full.mjs'); }
if ((process.env.URL || '').startsWith('mail:')) {   // deliverability test: mail:<to> sends one album mail
  const r = await fetch('https://media.haritt.com/mail', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://pulkitvarsha.haritt.com' }, body: JSON.stringify({ to: process.env.URL.slice(5), url: 'https://pulkitvarsha.haritt.com/photos/#zip=occ:wedding', count: 633, label: 'Wedding photos', ok: false }) });
  console.log('MAIL', r.status, await r.text()); process.exit(0);
}
// demo:<fileId> → screenshots of the face flow in the open photo on the LIVE album (desktop + phone)
if ((process.env.URL || '').startsWith('demo:')) {
  const { chromium, devices } = await import('playwright');
  const id = process.env.URL.slice(5), L = 'https://pulkitvarsha.haritt.com/photos/';
  const b = await chromium.launch();
  for (const [tag, opts] of [['d', { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 }], ['m', { ...devices['iPhone 13'], deviceScaleFactor: 2 }]]) {
    const ctx = await b.newContext(opts), p = await ctx.newPage();
    p.on('pageerror', e => console.log('PAGEERR ' + e.message));
    const out = async n => { const s = (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'); console.log('PIC-BEGIN ' + tag + '-' + n); for (let i = 0; i < s.length; i += 8000) console.log(s.slice(i, i + 8000)); console.log('PIC-END'); };
    if (tag === 'm') { await p.goto(L, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(5000); await p.evaluate(() => document.querySelector('#fy-stack')?.scrollIntoView({ block: 'start' })); await p.evaluate(() => scrollBy(0, -60)); await p.waitForTimeout(3000); await out('0-stack'); }
    await p.goto(L + '#p=' + id, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(7000);
    await out('1-photo');
    if (tag === 'm') { await p.locator('#v-stage').tap({ position: { x: 190, y: 300 } }).catch(e => console.log('TAPERR ' + e.message)); await p.waitForTimeout(900); await out('1b-tapped'); }
    await p.locator('.vf.new').first().click().catch(e => console.log('NOFACE ' + e.message)); await p.waitForTimeout(800); await out('2-ask');
    await p.locator('[data-vf-me]').click().catch(() => {}); await p.waitForFunction(() => document.querySelector('#mine'), null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(5000);
    await p.evaluate(() => document.querySelector('#mine')?.scrollIntoView()); await p.waitForTimeout(3000); await out('3-photos');
    await p.locator('[data-name-open]').click().catch(() => {}); await p.waitForTimeout(600); await p.fill('#name-in', 'Rahul').catch(() => {}); await out('4-name');
    await p.evaluate(() => document.querySelector('#maybe:not([hidden])')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(2500); await out('5-maybe');
    await ctx.close();
  }
  process.exit(0);
}
// shots → phone screenshots of the LIVE album for the case study (PIC-BEGIN <name>)
if ((process.env.URL || '') === 'shots') {
  const { chromium, devices } = await import('playwright'); const path = await import('node:path');
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 }); const p = await ctx.newPage();
  const out = async n => { const s = (await p.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'); console.log('PIC-BEGIN ' + n); for (let i = 0; i < s.length; i += 8000) console.log(s.slice(i, i + 8000)); console.log('PIC-END'); };
  const L = 'https://pulkitvarsha.haritt.com';
  await p.goto(L + '/story/', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(4000); await out('story');
  await p.goto(L + '/photos/', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(5000); await out('cover');
  await p.evaluate(() => scrollTo(0, innerHeight * .9)); await p.waitForTimeout(3500); await out('faces');
  await p.evaluate(() => document.querySelector('#wedding')?.scrollIntoView()); await p.waitForTimeout(1500); await p.evaluate(() => scrollBy(0, innerHeight * .55)); await p.waitForTimeout(4000); await out('grid');
  await p.evaluate(() => [...document.querySelectorAll('#wedding .tile:not(.v)')].find(t => t.getBoundingClientRect().top > 0)?.click()); await p.waitForTimeout(4000); await out('viewer');
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  await p.goto(L + '/photos/', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3000);
  await p.locator('[data-find]').first().click().catch(() => {}); await p.waitForTimeout(800); await out('find');
  await p.locator('input[data-pick]').nth(1).setInputFiles(path.resolve('test-faces', 't-pulkit.jpg')).catch(e => console.log('PICKERR ' + e.message));
  await p.waitForFunction(() => document.querySelector('#mine'), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(4000);
  await p.evaluate(() => document.querySelector('#mine')?.scrollIntoView()); await p.waitForTimeout(4000); await out('mine');
  process.exit(0);
}
// arc:<a.jpg>,<b.jpg> → run the ArcFace selfie search on the local checkout with test faces; log hit/maybe counts + a hit sheet
if ((process.env.URL || '').startsWith('arc:')) {
  const { chromium } = await import('playwright'); const sharp = (await import('sharp')).default;
  const root = path.resolve('../..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.onnx': 'application/octet-stream', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
  http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(8766);
  const b = await chromium.launch();
  for (const f of process.env.URL.slice(4).split(',')) {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); p.on('pageerror', e => console.log('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ' + m.text().slice(0, 200)); });
    await p.goto('http://localhost:8766/photos/?arc=1', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(2000);
    await p.locator('[data-find]').first().click().catch(() => {}); await p.waitForTimeout(500);
    await p.locator('input[data-pick]').nth(1).setInputFiles(path.resolve('test-faces', f));
    await p.waitForFunction(() => document.querySelector('#mine') || !document.querySelector('#maybe')?.hidden || /found|couldn|wrong/i.test(document.querySelector('#sheet')?.innerText || ''), null, { timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ hits: document.querySelectorAll('#mine .tile').length, head: document.querySelector('#mine .mine-sub, #mine p')?.innerText, maybe: document.querySelectorAll('#maybe-row .mb').length, sheet: document.querySelector('#sheet:not([hidden])')?.innerText?.slice(0, 120) }));
    console.log('ARC ' + f + ' ' + JSON.stringify(r));
    const shot = await p.screenshot({ fullPage: false, type: 'jpeg', quality: 60 });
    await p.evaluate(() => document.querySelector('#mine')?.scrollIntoView()); await p.waitForTimeout(3000);
    const shot2 = await p.screenshot({ type: 'jpeg', quality: 55 });
    const sheet = await sharp({ create: { width: 1280, height: 1800, channels: 3, background: '#fff' } }).composite([{ input: shot, top: 0, left: 0 }, { input: await sharp(shot2).resize(1280, 900).toBuffer(), top: 900, left: 0 }]).jpeg({ quality: 55 }).toBuffer();
    const b64 = sheet.toString('base64'); console.log('PIC-BEGIN ' + f); for (let i = 0; i < b64.length; i += 8000) console.log(b64.slice(i, i + 8000)); console.log('PIC-END');
  }
  process.exit(0);
}
// crops:<j>,<j>,… → face-crop sheet (arc.json face indices) for auditing matches; 10 per row, numbered
if ((process.env.URL || '').startsWith('crops:')) {
  const root = path.resolve('../..');
  const m = JSON.parse(fs.readFileSync(path.join(root, 'photos/arc.json'), 'utf8'));
  const js = process.env.URL.slice(6).split(',').map(Number), S = 128, cols = 10, rows = Math.ceil(js.length / cols);
  const comp = [];
  await Promise.all(js.map(async (j, k) => {
    try {
      const f = m.faces[j], id = m.ids[f[0]];
      const r = await fetch(`https://media.haritt.com/img/${id}/w800`).catch(() => null); if (!r?.ok) { console.log('MISS ' + k); return; }
      const buf = Buffer.from(await r.arrayBuffer()); const md = await sharp(buf).metadata();
      const W = md.width, H = md.height, cx = f[1] * W, cy = f[2] * H, s = Math.max(f[3] * W, f[4] * H) * 1.6;
      const x = Math.max(0, Math.round(cx - s / 2)), y = Math.max(0, Math.round(cy - s / 2)), w = Math.max(2, Math.min(W - x, Math.round(s))), h = Math.max(2, Math.min(H - y, Math.round(s)));
      const c = await sharp(buf).extract({ left: x, top: y, width: w, height: h }).resize(S, S, { fit: 'cover' }).jpeg().toBuffer();
      const top = Math.floor(k / cols) * (S + 18), left = (k % cols) * S;
      comp.push({ input: c, left, top }, { input: Buffer.from(`<svg width="${S}" height="18"><text x="3" y="14" font-size="14" font-family="sans-serif">${k}</text></svg>`), left, top: top + S });
    } catch (e) { console.log('ERR ' + k + ' ' + e.message); }
  }));
  const out = await sharp({ create: { width: cols * S, height: rows * (S + 18), channels: 3, background: '#fff' } }).composite(comp).jpeg({ quality: 70 }).toBuffer();
  const b = out.toString('base64'); let t = 'PIC-BEGIN crops\n'; for (let i = 0; i < b.length; i += 8000) t += b.slice(i, i + 8000) + '\n'; t += 'PIC-END\n';
  await new Promise(ok => process.stdout.write(t, ok)); process.exit(0);
}
// fetch:<id>,<id>  → print each photo (w1400 from the edge) as base64 between PIC-BEGIN <id> / PIC-END
if ((process.env.URL || '').startsWith('again:')) {
  const b = await chromium.launch(); for (const [name, o] of [['d', { viewport: { width: 1440, height: 900 } }], ['m', { ...devices['iPhone 13'] }]]) {
    const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => console.log('PAGEERR ' + e.message));
    await p.goto('https://pulkitvarsha.haritt.com/photos/', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(5000);
    await p.evaluate(n => [...document.querySelectorAll('[data-person]')].find(b => (b.getAttribute('aria-label') || '').startsWith(n))?.click(), process.env.URL.slice(6)); await p.waitForTimeout(3000);
    await p.click('[data-mine-again]').catch(e => console.log('NOBTN ' + e.message)); await p.waitForTimeout(700); console.log('MID ' + await p.evaluate(() => document.querySelector('#mine-again-n')?.innerText)); await p.waitForFunction(() => /^Checked|Could/.test(document.querySelector('#mine-again-n')?.innerText || ''), null, { timeout: 90000 }).catch(() => {});
    console.log('AGAIN ' + name + ' ' + await p.evaluate(() => document.querySelector('#mine-again-n')?.innerText + ' | maybe ' + document.querySelectorAll('#maybe-row .mb').length));
    await p.evaluate(() => document.querySelector('.mine-btns')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(1500);
    console.log('SHEET-BEGIN'); console.log((await p.screenshot({ type: 'jpeg', quality: 70 })).toString('base64')); console.log('SHEET-END');
  } process.exit(0);
}
if ((process.env.URL || '').startsWith('zip:')) {
  const b = await chromium.launch();
  for (const hash of process.env.URL.slice(4).split(',')) {
    const c = await b.newContext({ acceptDownloads: true }), p = await c.newPage(); p.on('pageerror', e => console.log('PAGEERR ' + e.message));
    const dl = p.waitForEvent('download', { timeout: 900000 }).catch(() => null), t0 = Date.now();
    await p.goto('https://pulkitvarsha.haritt.com/photos/#zip=' + hash, { waitUntil: 'load' }).catch(() => {});
    const d = await dl; if (!d) { console.log('ZIP ' + hash + ' NO DOWNLOAD ' + await p.evaluate(() => document.querySelector('#dl-progress')?.innerText)); await c.close(); continue; }
    const fail = await d.failure(), fs = await import('node:fs'), size = fail ? 0 : fs.statSync(await d.path()).size;
    await p.waitForTimeout(3000);
    console.log(`ZIP ${hash} ${fail ? 'FAILED ' + fail : 'ok'} ${(size / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)}s · page: ${await p.evaluate(() => (document.querySelector('#done-title')?.innerText || '') + ' / ' + (document.querySelector('#done-text')?.innerText || ''))}`);
    if (!fail) { const { execSync } = await import('node:child_process'); console.log('ENTRIES ' + execSync(`unzip -tq ${await d.path()}; unzip -l ${await d.path()} | tail -1`).toString().trim());
      const dir = '/tmp/x' + size; execSync(`mkdir -p ${dir} && unzip -q -o ${await d.path()} -d ${dir}`, { maxBuffer: 1e8 });
      console.log('NOT-A-PHOTO files: ' + execSync(`find ${dir} -type f -exec file -b --mime-type {} + | grep -vc '^image/jpeg' || true`).toString().trim());
      try { execSync('which clamscan || (sudo apt-get update -qq; sudo apt-get install -y -qq clamav >/dev/null; sudo systemctl stop clamav-freshclam || true; sudo freshclam --quiet)', { stdio: 'ignore', timeout: 600e3 });
        console.log('CLAMAV ' + execSync(`clamscan -r --infected --max-filesize=100M ${dir} | grep -E 'Scanned files|Infected files' | tr '\n' ' '`, { maxBuffer: 1e8 }).toString()); } catch (e) { console.log('CLAMAV error ' + e.message.slice(0, 200)); } }
    await c.close();
  }
  process.exit(0);
}
if ((process.env.URL || '').startsWith('get:')) { for (const u of process.env.URL.slice(4).split(',')) { const r = await fetch(u, { headers: { Origin: 'https://pulkitvarsha.haritt.com' } }); console.log('GET ' + u + ' ' + r.status); console.log((await r.text()).slice(0, 60000)); } process.exit(0); }
if ((process.env.URL || '').startsWith('fetch:')) {
  for (const id of process.env.URL.slice(6).split(',')) {
    const r = await fetch(`https://media.haritt.com/img/${id}/w1400`).catch(() => null);
    if (!r?.ok) { console.log('PICFAIL ' + id); continue; }
    const b = Buffer.from(await r.arrayBuffer()).toString('base64');
    console.log('PIC-BEGIN ' + id); for (let i = 0; i < b.length; i += 8000) console.log(b.slice(i, i + 8000)); console.log('PIC-END');
  }
  process.exit(0);
}
const root = path.resolve('../..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.onnx': 'application/octet-stream', '.bin': 'application/octet-stream' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(8765);
if ((process.env.URL || '') === 'player2') { await import('./qa-player2.mjs'); }
if ((process.env.URL || '') === 'player') { await import('./qa-player.mjs'); }
if ((process.env.URL || '').startsWith('speed')) { await import('./qa-speed.mjs'); }
const b = await chromium.launch(), out = [];
const ID = process.env.URL || 'haldi';
for (const [name, opts] of [['d', { viewport: { width: 1440, height: 1500 } }], ['m', { ...devices['iPhone 13'], viewport: { width: 390, height: 1700 } }]]) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(); const bad = {}; p.on('requestfailed', r => { const h = new URL(r.url()).host; bad[h] = (bad[h] || 0) + 1; }); p.on('response', r => { if (r.status() >= 400) { const h = new URL(r.url()).host + ':' + r.status(); bad[h] = (bad[h] || 0) + 1; } }); p.on('pageerror', e => console.log('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ' + m.text().slice(0, 200)); }); p.on('response', r => { if (r.status() >= 400) console.log('HTTP ' + r.status() + ' ' + r.url().slice(0, 120)); });
  await p.goto('http://localhost:8765/photos/preview.html', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3000);
  if (ID.startsWith('/') || ID.startsWith('http')) {
    await p.setViewportSize(name === 'd' ? { width: 1440, height: 900 } : { width: 390, height: 844 });
    await p.goto(ID.startsWith('http') ? ID : 'http://localhost:8765' + ID, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(4000);
    console.log('STACK ' + name + ' ' + await p.evaluate(() => JSON.stringify([...document.querySelectorAll('#fy-stack span')].map(s => s.getAttribute('style')))));
    await p.waitForTimeout(8000); console.log('FACES ' + name + ' ' + await p.evaluate(() => JSON.stringify([...document.querySelectorAll('#v-faces .vf')].map(b => b.innerText))));
    console.log('PEOPLE ' + name + ' ' + await p.evaluate(() => JSON.stringify([...document.querySelectorAll('[data-person]')].map(b => [b.getAttribute('aria-label'), (b.querySelector('.ring')?.getAttribute('style') || '').slice(0, 160)]))));
    const H = await p.evaluate(() => document.body.scrollHeight), vh = name === 'd' ? 900 : 844;
    for (let y = 0; y < H && out.length < 40; y += vh * .9) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(2600); out.push(await p.screenshot({ type: 'jpeg', quality: 80 })); }
    console.log('BAD ' + name + ' ' + JSON.stringify(bad)); await ctx.close(); continue;
  }
  for (const tab of ['photos', 'videos']) {
    await p.evaluate(([i, t]) => { const s = document.getElementById(i); s.querySelector(`.seg [data-tab="${t}"]`)?.click(); s.scrollIntoView(); }, [ID, tab]);
    await p.waitForTimeout(9000); await p.evaluate(i => document.getElementById(i).scrollIntoView(), ID); await p.waitForTimeout(6000);
    const y = await p.evaluate(i => document.getElementById(i).getBoundingClientRect().top + scrollY, ID), W = opts.viewport?.width || 390;
    out.push(await p.screenshot({ type: 'jpeg', quality: 82,  }));
  }
  console.log('BAD ' + name + ' ' + JSON.stringify(bad)); await ctx.close();
}
await b.close(); srv.close();
const rs = await Promise.all(out.map(x => sharp(x).resize({ height: 800 }).toBuffer({ resolveWithObject: true })));
let x = 0; const comp = rs.map(r => { const c = { input: r.data, left: x, top: 0 }; x += r.info.width + 16; return c; });
const sheet = await sharp({ create: { width: x, height: 800, channels: 3, background: '#fff' } }).composite(comp).jpeg({ quality: 80 }).toBuffer();
console.log('SHEET-BEGIN'); console.log(sheet.toString('base64').match(/.{1,6000}/g).join('\n')); console.log('SHEET-END');
