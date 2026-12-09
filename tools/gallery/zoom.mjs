// Sheet of named photos at a readable size (to check eyes, sharpness).
import sharp from 'sharp';
import fs from 'node:fs/promises';
const idx = JSON.parse(await fs.readFile('../../photos/index.json', 'utf8'));
const names = (process.env.NAMES || '').split(',').filter(Boolean), tiles = [];
for (const [k, n] of names.entries()) {
  const it = idx.items.find(i => i.n.toLowerCase() === n.toLowerCase()); if (!it) continue;
  const buf = await sharp(Buffer.from(await (await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w1200`)).arrayBuffer())).rotate().resize(600, 450, { fit: 'cover', position: 'top' }).composite([{ input: Buffer.from(`<svg width="600" height="40"><rect width="600" height="40" fill="#000" fill-opacity=".6"/><text x="10" y="28" font-size="22" font-family="sans-serif" fill="#fff">${k} ${n}</text></svg>`), gravity: 'south' }]).jpeg().toBuffer();
  tiles.push({ input: buf, left: (k % 4) * 604, top: Math.floor(k / 4) * 454 });
}
const out = await sharp({ create: { width: 4 * 604, height: Math.ceil(names.length / 4) * 454, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 70 }).toBuffer();
const b64 = out.toString('base64'); console.log('SHEET-BEGIN'); for (let i = 0; i < b64.length; i += 6000) console.log(b64.slice(i, i + 6000)); console.log('SHEET-END');
await new Promise(r => process.stdout.write('\n', r));
