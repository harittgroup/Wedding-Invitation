// Renders photos/og.jpg (WhatsApp / social preview) from the cover photo.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(process.argv[2] || '../../photos'), REPO = path.dirname(ROOT);
const idx = JSON.parse(await fs.readFile(path.join(ROOT, 'index.json'), 'utf8'));
if (!idx.cover) process.exit(0);
const font = f => 'data:font/woff2;base64,' + readFileSync(path.join(REPO, 'fonts', f)).toString('base64');
const flame = 'data:image/png;base64,' + (await fs.readFile(path.join(REPO, 'art', 'hd-flame-gold.png'))).toString('base64');
const html = `<!doctype html><html><head><style>
@font-face{font-family:C;font-weight:500;src:url(${font('cormorant-garamond-latin-500-normal.woff2')})}
@font-face{font-family:C;font-weight:600;font-style:italic;src:url(${font('cormorant-garamond-latin-600-italic.woff2')})}
@font-face{font-family:M;font-weight:600;src:url(${font('montserrat-latin-600-normal.woff2')})}
body{margin:0;width:1200px;height:630px;overflow:hidden;background:#1a0a0d}
.p{position:absolute;inset:0;background:url("https://lh3.googleusercontent.com/d/${idx.cover}=w1600") center 30%/cover}
.s{position:absolute;inset:0;background:linear-gradient(180deg,#1a0a0d33,transparent 35%,#1a0a0de6 88%)}
.b{position:absolute;inset:16px;border:1.5px solid #e2c47c77}
.t{position:absolute;left:0;right:0;bottom:62px;text-align:center;color:#fff7e6}
h1{font:500 104px/1 C;margin:0;text-shadow:0 4px 30px #0009}h1 i{font:italic 600 84px C;color:#e2c47c}
p{font:italic 600 32px C;color:#f1dcae;margin:14px 0 0}
img{position:absolute;top:38px;right:42px;width:26px}
</style></head><body><div class="p"></div><div class="s"></div><div class="b"></div><img src="${flame}"><div class="t"><h1>Pulkit <i>&amp;</i> Varsha</h1><p>Wedding memories · 2 December 2026</p></div></body></html>`;
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
await pg.setContent(html, { waitUntil: 'networkidle' }); await pg.evaluate(() => document.fonts.ready);
await pg.screenshot({ path: path.join(ROOT, 'og.jpg'), type: 'jpeg', quality: 86 }); await b.close();
console.log('og.jpg written');
