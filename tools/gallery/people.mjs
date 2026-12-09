// Sheet of the biggest face groups (CI artifact) so we can name the couple.
import sharp from 'sharp';
import fs from 'node:fs/promises';
const idx = JSON.parse(await fs.readFile('../../photos/index.json', 'utf8'));
await fs.mkdir('shots', { recursive: true });
const tiles = [];
const FROM = +(process.env.FROM || 0), TO = +(process.env.TO || 24);
for (const [j, p] of idx.people.slice(FROM, TO).entries()) { const k = FROM + j, pos = j;
  const [i, x, y, w, h] = p.rep, it = idx.items[i];
  const buf = Buffer.from(await (await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w1600`)).arrayBuffer());
  const im = sharp(buf), m = await im.metadata(), W = m.width, H = m.height;
  const s = Math.round(Math.min(Math.max(w * W, h * H) * 1.8, W, H));
  const left = Math.max(0, Math.min(W - s, Math.round((x + w / 2) * W - s / 2))), top = Math.max(0, Math.min(H - s, Math.round((y + h / 2) * H - s / 2)));
  const label = Buffer.from(`<svg width="220" height="36"><rect width="220" height="36" fill="#000" fill-opacity=".7"/><text x="8" y="25" font-size="20" font-family="sans-serif" fill="#fff">#${k} · ${p.items.length} photos</text></svg>`);
  tiles.push({ input: await sharp(buf).extract({ left, top, width: s, height: s }).resize(220, 220).composite([{ input: label, gravity: 'south' }]).jpeg().toBuffer(), left: (pos % 6) * 224, top: Math.floor(pos / 6) * 224 });
}
await sharp({ create: { width: 6 * 224, height: Math.ceil(tiles.length / 6) * 224, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 80 }).toFile('shots/people.jpg');
console.log('people sheet', tiles.length);
