import { chromium, devices } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
for (const o of ['a', 'b', 'c']) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 }), p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('https://pulkitvarsha.haritt.com/photos/player/?o=' + o, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(9000);
  const s = (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'); console.log('PIC-BEGIN ' + o); for (let i = 0; i < s.length; i += 8000) console.log(s.slice(i, i + 8000)); console.log('PIC-END');
  await ctx.close();
}
await b.close(); process.exit(0);
