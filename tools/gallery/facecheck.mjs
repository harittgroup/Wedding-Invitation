// Face match check: the weakest matches for one person, as a sheet in the log (to tune thresholds).
import sharp from 'sharp';
import fs from 'node:fs/promises';
const idx = JSON.parse(await fs.readFile('../../photos/index.json', 'utf8'));
const byId = JSON.parse(await fs.readFile('../../photos/faces.json', 'utf8')).byId;
const dec = b => Float32Array.from(new Int8Array(Buffer.from(b, 'base64')), v => v / 400);
const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };
const CI = +(process.env.CI_IDX || 1), A = +(process.env.A || .4), B = +(process.env.B || .36), MH = +(process.env.MH || .04);
const all = []; idx.items.forEach((it, i) => (byId[it.id] || []).forEach(f => all.push({ i, box: f.slice(0, 4), d: dec(f[4]) })));
const r = idx.people[CI].rep, q = all.filter(f => f.i === r[0]).sort((a, b) => Math.abs(a.box[0] - r[1]) + Math.abs(a.box[1] - r[2]) - Math.abs(b.box[0] - r[1]) - Math.abs(b.box[1] - r[2]))[0].d;
const first = all.filter(f => f.box[3] >= MH && dist(f.d, q) < A), c = new Float32Array(128); first.forEach(f => f.d.forEach((v, j) => c[j] += v / first.length));
const m = new Map(); for (const f of all) { if (f.box[3] < MH) continue; const s = Math.min(dist(f.d, q), dist(f.d, c) + (A - B)); if (s < A && (!m.has(f.i) || s < m.get(f.i).s)) m.set(f.i, { ...f, s }); }
const list = [...m.values()].sort((a, b) => b.s - a.s);
console.log(`cluster ${CI}: ${idx.people[CI].items.length} -> strict ${list.length}`);
const pick = [list[list.length - 1], ...list.slice(0, 47)], tiles = [];
for (const [k, f] of pick.entries()) {
  try {
    const it = idx.items[f.i], buf = Buffer.from(await (await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w1200`)).arrayBuffer());
    const mt = await sharp(buf).metadata(), W = mt.width, H = mt.height, [x, y, w, h] = f.box;
    const s = Math.round(Math.min(Math.max(w * W, h * H) * 1.6, W, H)), left = Math.max(0, Math.min(W - s, Math.round((x + w / 2) * W - s / 2))), top = Math.max(0, Math.min(H - s, Math.round((y + h / 2) * H - s / 2)));
    const label = Buffer.from(`<svg width="160" height="26"><rect width="160" height="26" fill="#000" fill-opacity=".7"/><text x="6" y="19" font-size="16" font-family="sans-serif" fill="#fff">${k ? '' : 'REF '}${f.s.toFixed(3)}</text></svg>`);
    tiles.push({ input: await sharp(buf).extract({ left, top, width: s, height: s }).resize(160, 160).composite([{ input: label, gravity: 'south' }]).jpeg().toBuffer(), left: (k % 8) * 162, top: Math.floor(k / 8) * 162 });
  } catch (e) {}
}
const out = await sharp({ create: { width: 8 * 162, height: Math.ceil(pick.length / 8) * 162, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 72 }).toBuffer();
const b64 = out.toString('base64'); console.log('SHEET-BEGIN'); for (let i = 0; i < b64.length; i += 6000) console.log(b64.slice(i, i + 6000)); console.log('SHEET-END');
await new Promise(r => process.stdout.write('\n', r));
