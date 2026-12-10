// speed: time page load + selfie search on a throttled phone (slow 4G, 4x slower CPU), live vs this branch, cold then warm cache.
import { chromium, devices } from 'playwright';
import path from 'node:path';
const targets = (process.env.URL || '').endsWith(':live') ? [['live', 'https://pulkitvarsha.haritt.com/photos/']] : [['new', 'http://localhost:8765/photos/']];
const b = await chromium.launch();
for (const [net, kbps, lat] of [['4g', 9000, 60], ['slow4g', 3000, 150]]) for (const [name, url] of targets) {
  const ctx = await b.newContext({ ...devices['iPhone 13'] }), p = await ctx.newPage();
  p.on('pageerror', e => console.log(`PAGEERR ${name} ${e.message}`)); p.on('console', m => { if (m.type() === 'error') console.log(`CONSOLE ${name} ${m.text().slice(0, 300)}`); });
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: lat, downloadThroughput: kbps * 128, uploadThroughput: 750 * 128 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0; p.on('response', async r => { try { const s = await r.request().sizes(); bytes += s.responseBodySize + s.responseHeadersSize; } catch {} });
  for (const run of ['cold', 'browse20s']) {
    bytes = 0; const t0 = Date.now();
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 }).catch(() => {});
    await p.waitForFunction(() => document.querySelector('.occasion') && document.querySelector('#cover img')?.complete, null, { timeout: 180000 }).catch(() => {});
    const tPage = Date.now() - t0;
    if (run !== 'cold') await p.waitForTimeout(20000);
    await p.locator('[data-find]').first().click(); await p.waitForTimeout(5000);   // guest takes the selfie
    const t1 = Date.now();
    await p.locator('input[data-pick]').nth(1).setInputFiles(path.resolve('test-faces', 't-varsha.jpg'));
    const nt = []; const ok = await p.waitForFunction(() => document.querySelector('#mine'), null, { timeout: 300000 }).then(() => 1).catch(() => 0);
    const tSel = Date.now() - t1;
    console.log(`SPEED ${net} ${name} ${run} page ${(tPage / 1000).toFixed(1)}s selfie ${(tSel / 1000).toFixed(1)}s ${ok ? 'found' : 'TIMEOUT'} ${(bytes / 1048576).toFixed(1)}MB`);
  }
  await ctx.close();
}
await b.close(); process.exit(0);
