// Contact sheet of the best couple photos (printed into the job log) to pick cover portraits.
import sharp from 'sharp';
import fs from 'node:fs/promises';
const idx = JSON.parse(await fs.readFile('../../photos/index.json', 'utf8'));
const both = idx.couple.both.items.map(i => idx.items[i]).filter(it => it.k === 'p').sort((a, b) => b.q * (b.fs + .05) - a.q * (a.fs + .05)).slice(0, 30);
await fs.mkdir('shots', { recursive: true });
const tiles = [];
for (const [k, it] of both.entries()) {
  const buf = Buffer.from(await (await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w600`)).arrayBuffer());
  const label = Buffer.from(`<svg width="240" height="30"><rect width="240" height="30" fill="#000" fill-opacity=".7"/><text x="6" y="21" font-size="17" font-family="sans-serif" fill="#fff">${k} ${it.n} ${it.w}x${it.h}</text></svg>`);
  tiles.push({ input: await sharp(buf).resize(240, 300, { fit: 'cover', position: 'top' }).composite([{ input: label, gravity: 'south' }]).jpeg().toBuffer(), left: (k % 6) * 244, top: Math.floor(k / 6) * 304 });
  console.log(`PICK ${k} ${it.id} ${it.n}`);
}
await sharp({ create: { width: 6 * 244, height: Math.ceil(tiles.length / 6) * 304, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 78 }).toFile('shots/people.jpg');
