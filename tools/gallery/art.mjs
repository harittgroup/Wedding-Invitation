// Designed images for the album page: cover, function cards, function banners and face rings.
// Built from the full-size originals on Google's image server, colour graded and sharpened.
// Writes photos/art/*.jpg + photos/art/art.json. Nothing private: only photos already shown on the page.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import * as tf from '@tensorflow/tfjs-node';
import * as faceapi from '@vladmandic/face-api/dist/face-api.node.js';

const run = promisify(execFile);
const ROOT = path.resolve('../../photos'), OUT = path.join(ROOT, 'art'), TMP = '/tmp/art';
await fs.mkdir(OUT, { recursive: true }); await fs.mkdir(TMP, { recursive: true });
sharp.cache(false);

const idx = JSON.parse(await fs.readFile(path.join(ROOT, 'index.json'), 'utf8'));
const byId = JSON.parse(await fs.readFile(path.join(ROOT, 'faces.json'), 'utf8')).byId;
const W_ = {}; new Function('window', await fs.readFile(path.join(ROOT, 'data.js'), 'utf8'))(W_);
const G = W_.GALLERY, ART = G.art || {};
const sort = await fetch('https://media.haritt.com/sort').then(r => r.ok ? r.json() : {}).catch(() => ({}));
const items = idx.items.map((it, i) => ({ ...it, i }));
const byName = n => items.find(it => it.n.toLowerCase() === String(n).toLowerCase());
const dec = b => Float32Array.from(new Int8Array(Buffer.from(b, 'base64')), v => v / 400);
const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };

// Where each photo lives on the page (same rules as photos.js).
const inSkip = t => (G.skip || []).some(([a, b]) => t >= a && t < b);
for (const it of items) {
  const p = sort[it.id];
  it.hidden = p === 'hide' || (!p && it.nsfw) || /\.png$|screen[_ -]?shot/i.test(it.n) || (!p && it.t && inSkip(it.t));
  it.occ = p && p !== 'hide' ? p : (it.t && G.occasions.find(o => it.t >= o.from && it.t < o.to)?.id) || it.g || 'more';
}
const shown = items.filter(it => !it.hidden && it.k === 'p');

// Couple faces per photo (largest matching box), from the reference faces in data.js.
const refD = k => dec(byId[G.faces[k][0]][G.faces[k][1]][4]);
const RG = refD('groom'), RB = refD('bride');
const faceOf = (it, ref, th = 0.47) => (byId[it.id] || []).map(f => [dist(dec(f[4]), ref), f]).filter(x => x[0] < th).sort((a, b) => a[0] - b[0])[0]?.[1];
for (const it of shown) { it.gf = faceOf(it, RG); it.bf = faceOf(it, RB); }

// ---------- image helpers ----------
const cache = new Map();
async function orig(it) {
  if (cache.has(it.id)) return cache.get(it.id);
  const f = path.join(TMP, it.id + '.jpg');
  let buf = await fs.readFile(f).catch(() => null);
  if (!buf) {
    const r = await fetch(`https://lh3.googleusercontent.com/d/${it.id}=s0`);
    buf = Buffer.from(await r.arrayBuffer());
    buf = await sharp(buf).rotate().jpeg({ quality: 96 }).toBuffer();
    await fs.writeFile(f, buf);
  }
  cache.set(it.id, buf); return buf;
}
// Premium grade: gentle contrast, warm, clean shadows, crisp detail.
const grade = s => s.modulate({ saturation: 1.08, brightness: 1.02 }).linear(1.05, -5).recomb([[1.03, 0.02, -0.02], [0.0, 1.0, 0.0], [-0.02, 0.0, 0.98]]).sharpen({ sigma: 0.9, m1: 0.5, m2: 2.2 });

// Crop around faces: the faces sit at focusY of the frame and fill at most `fill` of it. Never cuts a face.
async function faceCrop(it, boxes, w, h, { focusY = 0.38, fill = 0.42, buf } = {}) {
  buf = buf || await orig(it);
  const m = await sharp(buf).metadata(), IW = m.width, IH = m.height;
  let x0 = .3, y0 = .2, x1 = .7, y1 = .6;
  if (boxes.length) { x0 = Math.min(...boxes.map(b => b[0])); y0 = Math.min(...boxes.map(b => b[1])); x1 = Math.max(...boxes.map(b => b[0] + b[2])); y1 = Math.max(...boxes.map(b => b[1] + b[3])); }
  const fw = (x1 - x0) * IW, fh = (y1 - y0) * IH, cx = (x0 + x1) / 2 * IW, cy = (y0 + y1) / 2 * IH;
  const ar = w / h;
  let cw = Math.max(fw / fill, fh / fill * ar), ch = cw / ar;
  if (cw > IW) { cw = IW; ch = cw / ar; } if (ch > IH) { ch = IH; cw = ch * ar; }
  cw = Math.max(cw, Math.min(IW, w * 0.5)); ch = cw / ar; if (ch > IH) { ch = IH; cw = ch * ar; }
  const left = Math.round(Math.max(0, Math.min(IW - cw, cx - cw / 2))), top = Math.round(Math.max(0, Math.min(IH - ch, cy - ch * focusY)));
  return grade(sharp(buf).extract({ left, top, width: Math.round(cw), height: Math.round(ch) }).resize(w, h, { kernel: 'lanczos3' }));
}
const boxesOf = it => [it.gf, it.bf].filter(Boolean).map(f => f.slice(0, 4));
const allBoxes = it => (byId[it.id] || []).filter(f => f[3] > 0.04).map(f => f.slice(0, 4));
const hmask = (w, h, fadeL, fadeR) => Buffer.from(`<svg width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="${fadeL ? 0 : 1}"/><stop offset="${fadeL ? .28 : 0}" stop-color="#fff"/><stop offset="${fadeR ? .72 : 1}" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="${fadeR ? 0 : 1}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`);
const vignette = (w, h, a = .55) => Buffer.from(`<svg width="${w}" height="${h}"><defs><radialGradient id="v" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#12060a" stop-opacity="0"/><stop offset="1" stop-color="#12060a" stop-opacity="${a}"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#v)"/></svg>`);
async function masked(img, w, h, fadeL, fadeR) {
  const rgba = await img.ensureAlpha().png().toBuffer();
  return sharp(rgba).composite([{ input: hmask(w, h, fadeL, fadeR), blend: 'dest-in' }]).png().toBuffer();
}
const save = async (s, name, q = 86) => { await s.jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(path.join(OUT, name)); return name; };

// ---------- pick the best photos per function ----------
const sec = t => t ? Date.parse(t + 'Z') / 1000 : 0;
function best(list, n) {
  const sc = it => (it.q || 1) * (1 + (it.fs || 0) * 4) * (it.gf && it.bf ? 3 : it.gf || it.bf ? 2 : 1) * (it.fc >= 1 && it.fc <= 6 ? 1 : 0.5) * (it.w * it.h >= 6e6 ? 1.2 : 0.8);
  const out = [];
  const num = it => +((it.n.match(/(\d{3,})/) || [])[1] || -1e9);
  const kind = it => it.gf && it.bf ? 'both' : it.gf ? 'g' : it.bf ? 'b' : 'o';
  const near = (o, it) => (o.t && it.t && Math.abs(sec(o.t) - sec(it.t)) < 300) || Math.abs(num(o) - num(it)) < 12;
  for (const it of [...list].sort((a, b) => sc(b) - sc(a))) {
    if (out.length >= n) break;
    if (out.some(o => near(o, it))) continue;
    if (kind(it) === 'o') continue; // couple first, never friends in the first pass
    if (kind(it) !== 'both' && out.filter(o => kind(o) === kind(it)).length >= 2) continue;
    out.push(it);
  }
  // Fill up with more of the couple (other angles) before anyone else; friends only if nothing else exists.
  const mine = it => kind(it) === 'o' ? 0 : 1;
  for (const it of [...list].sort((a, b) => mine(b) - mine(a) || sc(b) - sc(a))) { if (out.length >= n) break; if (!out.includes(it) && !out.some(o => near(o, it))) out.push(it); }
  out.sort((a, b) => (kind(b) === 'both') - (kind(a) === 'both') || ((b.gf || b.bf) ? 1 : 0) - ((a.gf || a.bf) ? 1 : 0));
  return out;
}

const manifest = { v: Date.now(), occ: {}, faces: [] };
const used = new Set();
for (const o of G.occasions) {
  const list = shown.filter(it => it.occ === o.id);
  if (!list.length) continue;
  let pick;
  const byId_ = id => items.find(it => it.id === id);
  const kvB = byId_(sort[`art:banner:${o.id}`]), kvC = byId_(sort[`art:card:${o.id}`]);
  const forced = kvB || kvC ? [kvB || kvC, kvC || kvB] : (ART.occ?.[o.id] || []).map(byName).filter(Boolean);
  if (forced.length) pick = forced;
  else if (o.id === 'anniversary') {
    // Their day: the two faces seen most at the anniversary (not the couple) lead.
    const gs = new Set(idx.couple.groom.items), bs = new Set(idx.couple.bride.items);
    const cnt = idx.people.map((p, k) => ({ k, set: new Set(p.items), n: list.filter(it => p.items.includes(it.i)).length, cpl: p.items.filter(i => gs.has(i) || bs.has(i)).length / p.items.length })).filter(p => p.cpl < .5).sort((a, b) => b.n - a.n).slice(0, 2);
    const sc = it => cnt.filter(p => p.set.has(it.i)).length * 3 - (it.gf ? 2 : 0) + (it.q || 0) + (it.fc >= 2 && it.fc <= 4 ? 1 : 0);
    pick = [...list].sort((a, b) => sc(b) - sc(a)).slice(0, 3);
    console.log(`PARENTS ${cnt.map(p => p.k + ':' + p.n).join(' ')}`);
  } else pick = best(list.filter(it => !used.has(it.id)), 3);
  if (!pick.length) continue;
  pick.forEach(p => used.add(p.id));
  const cp = pick[1] || pick[0], cbx = boxesOf(cp).length ? boxesOf(cp) : allBoxes(cp);
  let cardImg;
  const span = cbx.length ? Math.max(...cbx.map(b => b[0] + b[2])) - Math.min(...cbx.map(b => b[0])) : 0, cm_ = await sharp(await orig(cp)).metadata();
  if (span * cm_.width > cm_.height * (900 / 1290) * 0.85) {
    // Wide group in a tall card: the whole photo framed over a soft blurred copy of itself, like an album page.
    const bg = await grade(sharp(await orig(cp)).resize(900, 1290, { fit: 'cover' }).blur(30).modulate({ brightness: .6 })).toBuffer();
    const fg = await grade(sharp(await orig(cp)).resize({ width: 860, height: 900, fit: 'inside' })).toBuffer(), fm = await sharp(fg).metadata();
    cardImg = sharp(bg).composite([{ input: fg, left: Math.round((900 - fm.width) / 2), top: Math.round(1290 * .3 - fm.height / 2 + 120) }]);
  } else cardImg = await faceCrop(cp, cbx, 900, 1290, { focusY: .34, fill: .3 });
  const card = await save(sharp(await cardImg.toBuffer()).composite([{ input: vignette(900, 1290, .35) }]), `card-${o.id}.jpg`);
  // Banner (desktop): text side on the left in deep wine, the moments on the right melting into it.
  const BW = 2400, BH = 900, PX = 860, PW = BW - PX;
  const parts = [[PX - 260, PW + 260, true, false]]; // one clean photo, no ghosted overlaps
  const layers = [];
  for (const [k, [x, w, fl, fr]] of parts.entries()) {
    const it = pick[k], bx = boxesOf(it).length ? boxesOf(it) : allBoxes(it);
    layers.push({ input: await masked(await faceCrop(it, bx, w, BH, { focusY: .36, fill: .42 }), w, BH, fl, fr), left: x, top: 0 });
  }
  const order = layers;
  const D = o.theme?.deep || '#2a0d14';
  const side = Buffer.from(`<svg width="${BW}" height="${BH}"><defs><linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="${D}"/><stop offset=".34" stop-color="${D}" stop-opacity=".97"/><stop offset=".5" stop-color="${D}" stop-opacity=".35"/><stop offset=".62" stop-color="${D}" stop-opacity="0"/></linearGradient></defs><rect width="${BW}" height="${BH}" fill="url(#s)"/><rect x="0" y="0" width="${BW}" height="${BH}" fill="none"/></svg>`);
  const banner = await save(sharp({ create: { width: BW, height: BH, channels: 3, background: D } }).composite([...order, { input: side }, { input: vignette(BW, BH, .35) }]), `banner-${o.id}.jpg`);
  // Banner (phone): the best moment on top, fading into wine at the bottom where the title sits.
  const MW = 1080, MH = 1260;
  const mp = pick[0], top1 = await faceCrop(mp, boxesOf(mp).length ? boxesOf(mp) : allBoxes(mp), MW, MH, { focusY: .32, fill: .34 });
  const fade = Buffer.from(`<svg width="${MW}" height="${MH}"><defs><linearGradient id="f" x1="0" x2="0" y1="0" y2="1"><stop offset=".45" stop-color="${D}" stop-opacity="0"/><stop offset=".78" stop-color="${D}" stop-opacity=".9"/><stop offset="1" stop-color="${D}"/></linearGradient></defs><rect width="${MW}" height="${MH}" fill="url(#f)"/></svg>`);
  const bannerM = await save(top1.composite([{ input: fade }]), `banner-${o.id}-m.jpg`);
  manifest.occ[o.id] = { card, banner, bannerM, from: pick.map(p => p.n) };
  console.log(`ART ${o.id}: ${pick.map(p => p.n).join(', ')}`);
}

// ---------- candidate sheet (to choose by eye): top photos per function with their names ----------
if (process.env.CAND) {
  const tiles = [], names = [];
  for (const oid of process.env.CAND.split(',')) {
    const list = shown.filter(it => it.occ === oid);
    let top = best(list, 400).slice(0, 30);
    if (process.env.SHARPEST) {
      // Groom photos ranked by measured sharpness of his face (full-size image).
      const gl = list.filter(it => it.gf && it.k === 'p'), r = [];
      for (const it of gl) {
        try {
          const buf = Buffer.from(await (await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w2048`)).arrayBuffer());
          const im = sharp(buf).rotate(), m = await im.metadata(), W = m.orientation >= 5 ? m.height : m.width, H = m.orientation >= 5 ? m.width : m.height;
          const [x, y, w, h] = it.gf, ex = { left: Math.max(0, Math.round(x * W)), top: Math.max(0, Math.round(y * H)), width: Math.max(16, Math.round(w * W)), height: Math.max(16, Math.round(h * H)) };
          ex.width = Math.min(ex.width, W - ex.left); ex.height = Math.min(ex.height, H - ex.top);
          const face = await sharp(buf).rotate().extract(ex).resize(160, 160).greyscale().toBuffer();
          const st = await sharp(face).convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0] }).raw().toBuffer();
          let s1 = 0, s2 = 0; for (const v of st) { s1 += v; s2 += v * v; } const vr = s2 / st.length - (s1 / st.length) ** 2;
          r.push([vr * Math.min(1, w * W / 220), it]);
        } catch (e) {}
      }
      r.sort((a, b) => b[0] - a[0]); console.log('SHARP ' + r.slice(0, 30).map(x => x[1].n + ':' + x[0].toFixed(0)).join(' '));
      top = r.slice(0, 24).map(x => x[1]);
    }
    for (const it of top) { names.push(`${oid}:${tiles.length}:${it.n}`); const k = tiles.length; tiles.push({ input: await sharp(Buffer.from(await (await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w400`)).arrayBuffer())).rotate().resize(300, 220, { fit: 'cover' }).composite([{ input: Buffer.from(`<svg width="300" height="220"><rect width="44" height="30" fill="#000"/><text x="6" y="22" font-size="20" fill="#fff" font-family="sans-serif">${k}</text></svg>`) }]).jpeg().toBuffer(), left: (k % 8) * 304, top: Math.floor(k / 8) * 224 }); }
  }
  await sharp({ create: { width: 8 * 304, height: Math.ceil(tiles.length / 8) * 224, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 78 }).toFile(path.join(TMP, 'sheet.jpg'));
  console.log('CANDS ' + names.join('|'));
  console.log('SHEET-BEGIN'); console.log((await fs.readFile(path.join(TMP, 'sheet.jpg'))).toString('base64').match(/.{1,6000}/g).join('\n')); console.log('SHEET-END');
  await new Promise(r => process.stdout.write('\n', r)); process.exit(0);
}

// ---------- cover: couple cut-out over a soft, blurred celebration ----------
async function cutout(it, maxH) {
  const src = path.join(TMP, it.id + '-src.jpg'), dst = path.join(TMP, it.id + '-cut.png');
  await sharp(await orig(it)).resize({ height: maxH, withoutEnlargement: true }).jpeg({ quality: 95 }).toFile(src);
  await run('rembg', ['i', '-m', 'isnet-general-use', src, dst], { timeout: 600e3 });
  return grade(sharp(dst)).png().toBuffer();
}
// Several cover pages: a couple pose cut out over blurred celebration photos; the page fades between them.
async function makeCover(coupleIt, leftIt, rightIt, backIt, sfx) {
  let cut;
  const own = new URL('./cover-couple.png', import.meta.url).pathname;
  if (!sfx && await fs.access(own).then(() => 1, () => 0)) {
    cut = await sharp(own).modulate({ brightness: .9, saturation: .9 }).linear(.94, 4).png().toBuffer();
  } else cut = await cutout(coupleIt, 2600);
    for (const [name, CW, CH, sides] of [[`cover-d${sfx}.jpg`, 2560, 1440, true], [`cover-m${sfx}.jpg`, 1290, 2300, false]]) {
      const back = await sharp(Buffer.from(`<svg width="${CW}" height="${CH}"><defs><radialGradient id="b" cx=".5" cy=".38" r=".75"><stop offset="0" stop-color="#6a1f2c"/><stop offset=".55" stop-color="#3a0f19"/><stop offset="1" stop-color="#1a0a0d"/></radialGradient></defs><rect width="${CW}" height="${CH}" fill="url(#b)"/></svg>`)).png().toBuffer();
      const layers = [];
      if (sides && leftIt && rightIt) {
        const sw = 1100;
        for (const [it, x, fl, fr] of [[leftIt, 0, false, true], [rightIt, CW - sw, true, false]]) {
          const bx = boxesOf(it).length ? boxesOf(it) : allBoxes(it);
          const img = await faceCrop(it, bx, sw, CH, { focusY: .34, fill: .5 });
          const m = await masked(img.modulate({ brightness: .32, saturation: .5 }).blur(7), sw, CH, fl, fr);
          layers.push({ input: await sharp(m).ensureAlpha(.9).composite([{ input: Buffer.from(`<svg width="${sw}" height="${CH}"><rect width="${sw}" height="${CH}" fill="#fff" fill-opacity=".8"/></svg>`), blend: 'dest-in' }]).png().toBuffer(), left: x, top: 0 });
        }
      }
      const glow = Buffer.from(`<svg width="${CW}" height="${CH}"><defs><radialGradient id="g" cx=".5" cy=".42" r=".42"><stop offset="0" stop-color="#e2c47c" stop-opacity=".38"/><stop offset="1" stop-color="#e2c47c" stop-opacity="0"/></radialGradient></defs><rect width="${CW}" height="${CH}" fill="url(#g)"/></svg>`);
      let cutImg, top;
      if (sides) { cutImg = await sharp(cut).resize({ height: Math.round(CH * .97), width: Math.round(CW * .6), fit: 'inside' }).toBuffer(); top = CH - (await sharp(cutImg).metadata()).height; }
      else {
        // Phone: the couple fills the frame from the top third, cropped below the knees like an album page.
        const ownCut = !sfx && await fs.access(new URL('./cover-couple.png', import.meta.url).pathname).then(() => 1, () => 0);
        const big = await sharp(cut).resize({ width: Math.round(CW * (ownCut ? .86 : 1.12)) }).toBuffer(), bm = await sharp(big).metadata();
        top = Math.round(CH * (ownCut ? .07 : .14));
        if (ownCut) {
          const hh = Math.min(bm.height, CH - top) - 4;
          const fade = Buffer.from(`<svg width="${bm.width}" height="${hh}"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset=".62" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="${bm.width}" height="${hh}" fill="url(#f)"/></svg>`);
          cutImg = await sharp(await sharp(big).extract({ left: 0, top: 0, width: bm.width, height: hh }).png().toBuffer()).composite([{ input: fade, blend: 'dest-in' }]).png().toBuffer();
        }
        else
        cutImg = await sharp(big).extract({ left: Math.round((bm.width - CW) / 2), top: 0, width: CW, height: Math.min(bm.height, CH - top) }).toBuffer();
      }
      const cm = await sharp(cutImg).metadata();
      const cx = Math.round((CW - cm.width) / 2);
      if (sides) {
        const shade = Buffer.from(`<svg width="${CW}" height="${CH}"><defs><linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#14060a" stop-opacity=".15"/><stop offset=".3" stop-color="#14060a" stop-opacity=".7"/><stop offset=".5" stop-color="#14060a" stop-opacity=".85"/><stop offset=".7" stop-color="#14060a" stop-opacity=".7"/><stop offset="1" stop-color="#14060a" stop-opacity=".15"/></linearGradient></defs><rect width="${CW}" height="${CH}" fill="url(#s)"/></svg>`);
        layers.push({ input: shade });
      }
      layers.push({ input: glow }, { input: cutImg, left: cx, top });
      layers.push({ input: vignette(CW, CH, .5) });
      await save(sharp(back).composite(layers), name, 88);
    }
  return { d: `cover-d${sfx}.jpg`, m: `cover-m${sfx}.jpg` };
}
{
  const kv = n => items.find(it => it.id === sort[`art:cover:pose:${n}`]);
  const poses = [kv(1) || byName(ART.couple || 'IMG_1339.JPG'), kv(2), kv(3)].filter(Boolean);
  const poseIds = new Set(poses.map(p => p.id));
  const pool = shown.filter(it => it.gf && it.bf && !poseIds.has(it.id)).sort((x, y) => Math.min(y.gf[3], y.bf[3]) * Math.sqrt(y.w * y.h) - Math.min(x.gf[3], x.bf[3]) * Math.sqrt(x.w * x.h));
  const sides = [[byName(ART.left || 'IMG_1303.JPG'), byName(ART.right || 'IMG_1381.jpg'), byName(ART.backdrop || 'IMG_1304.JPG')], [pool[0], pool[1], pool[2]], [pool[3], pool[4], pool[5]]];
  const slides = [];
  for (const [k, pose] of poses.entries()) {
    try { const [l, r, bk] = sides[k]; slides.push(await makeCover(pose, l || pool[k], r || pool[k + 1], bk || l, k ? `-${k + 1}` : '')); console.log(`ART cover ${k + 1}: ${pose.n}`); }
    catch (e) { console.warn('cover failed', k, e.message); }
  }
  if (slides.length) manifest.cover = { ...slides[0], slides };
}

// ---------- face rings: each person's best smiling photo ----------
if (process.env.NOFACES) {
  const old = JSON.parse(await fs.readFile(path.join(OUT, 'art.json'), 'utf8').catch(() => '{}'));
  manifest.faces = old.faces || [];
  await fs.writeFile(path.join(OUT, 'art.json'), JSON.stringify(manifest));
  console.log('faces kept'); process.exit(0);
}
const modelDir = path.join(path.dirname(new URL(import.meta.resolve('@vladmandic/face-api/package.json')).pathname), 'model');
for (const n of ['ssdMobilenetv1', 'faceLandmark68Net', 'faceRecognitionNet', 'faceExpressionNet']) await faceapi.nets[n].loadFromDisk(modelDir);
async function smiles(it) {
  const r = await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w1600`); const buf = await sharp(Buffer.from(await r.arrayBuffer())).rotate().jpeg().toBuffer();
  const t = tf.node.decodeImage(buf, 3);
  try {
    const found = await faceapi.detectAllFaces(t, new faceapi.SsdMobilenetv1Options({ minConfidence: .5 })).withFaceLandmarks().withFaceExpressions().withFaceDescriptors();
    const [H, W] = t.shape;
    return found.map(d => {
      const b = d.detection.box, lm = d.landmarks, le = lm.getLeftEye(), re = lm.getRightEye(), no = lm.getNose()[3];
      const ex = (le.reduce((s, p) => s + p.x, 0) / le.length + re.reduce((s, p) => s + p.x, 0) / re.length) / 2, ed = Math.abs(re[0].x - le[3].x) || 1;
      return { box: [b.x / W, b.y / H, b.width / W, b.height / H], desc: d.descriptor, happy: d.expressions.happy, front: Math.max(0, 1 - Math.abs(no.x - ex) / ed), conf: d.detection.score };
    });
  } finally { t.dispose(); }
}
// Match a fresh detection to the stored face box (same photo), so we know whose smile it is.
const iou = (a, b) => { const x = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])), y = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])); return x * y / (a[2] * a[3] + b[2] * b[3] - x * y || 1); };
const match = (fs_, box) => fs_.map(f => [iou(f.box, box), f]).filter(x => x[0] > .3).sort((a, b) => b[0] - a[0])[0]?.[1];
async function bestFace(key, name, list, ref) {
  const cand = list.filter(it => !it.hidden && it.k === 'p').map(it => [faceOf(it, ref, .4), it]).filter(x => x[0] && x[0][3] > .06).sort((a, b) => dist(dec(a[0][4]), ref) - dist(dec(b[0][4]), ref)).slice(0, 24);
  let top = null;
  for (const [sf, it] of cand) {
    const f = match(await smiles(it).catch(() => []), sf.slice(0, 4)); if (!f) continue;
    const s = f.happy * 1.6 + f.front * .8 + Math.min(f.box[3] * 4, 1) * .5 + f.conf * .3 + (.4 - dist(dec(sf[4]), ref)) * 3;
    if (!top || s > top.s) top = { s, it, f };
  }
  if (!top) return;
  const img = await faceCrop(top.it, [top.f.box], 480, key === 'groom' || key === 'bride' ? 640 : 480, { focusY: .44, fill: key === 'groom' || key === 'bride' ? .5 : .7 });
  manifest.faces.push({ key, name, img: await save(img, `face-${key}.jpg`, 88), items: list.map(it => it.i) });
  console.log(`FACE ${key}: ${top.it.n} happy ${top.f.happy.toFixed(2)}`);
}
// ---------- PICK mode: rank photos by how good the couple look (straight, smiling, sharp), sheet to choose by eye ----------
if (process.env.PICK) {
  const tiles = [], names = [], choices = { v: Date.now(), occ: {}, both: [] }, bothAll = [];
  const gs = new Set(idx.couple.groom.items), bs = new Set(idx.couple.bride.items);
  for (const oid of process.env.PICK.split(',')) {
    if (oid === 'anniversary') {
      // Their day: photos with the two faces seen most at the anniversary.
      const list0 = shown.filter(it => it.occ === oid);
      const cnt = idx.people.map(p => ({ set: new Set(p.items), n: list0.filter(it => p.items.includes(it.i)).length, cpl: p.items.filter(i => gs.has(i) || bs.has(i)).length / p.items.length })).filter(p => p.cpl < .5).sort((a, b) => b.n - a.n).slice(0, 2);
      const sc = it => cnt.filter(p => p.set.has(it.i)).length * 3 - (it.gf ? 2 : 0) + (it.fc >= 2 && it.fc <= 4 ? 1 : 0) + Math.min(it.w * it.h / 8e6, 1);
      const top = [...list0].sort((a, b) => sc(b) - sc(a)).slice(0, 20);
      choices.occ[oid] = top.map(it => ({ id: it.id, n: it.n, p: it.h > it.w ? 1 : 0 }));
      continue;
    }
    const list = shown.filter(it => it.occ === oid && (it.gf || it.bf)).map(it => [((it.gf?.[3] || 0) + (it.bf?.[3] || 0)) * Math.sqrt(it.w * it.h), it]).sort((a, b) => b[0] - a[0]).slice(0, 50).map(x => x[1]);
    const scored = [];
    for (const it of list) {
      const fs_ = await smiles(it).catch(() => []);
      const g = it.gf && match(fs_, it.gf.slice(0, 4)), b = it.bf && match(fs_, it.bf.slice(0, 4));
      const one = f => f ? f.happy * 1.0 + f.front * 1.4 + Math.min(f.box[3] * 5, 1) * .4 : -0.5;
      const sc = (it.gf ? one(g) : 0) + (it.bf ? one(b) : 0) + (g && b ? 1.2 : 0) - fs_.length * .05;
      scored.push([sc, it]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    choices.occ[oid] = scored.slice(0, 20).map(([, it]) => ({ id: it.id, n: it.n, p: it.h > it.w ? 1 : 0 }));
    scored.filter(([, it]) => it.gf && it.bf).forEach(x => bothAll.push(x));
    for (const [sc, it] of scored.slice(0, 16)) {
      const k = tiles.length; names.push(`${oid}:${k}:${it.h > it.w ? 'P' : 'L'}:${it.n}`);
      const buf = await sharp(Buffer.from(await (await fetch(`https://lh3.googleusercontent.com/d/${it.id}=w500`)).arrayBuffer())).rotate().resize(300, 300, { fit: 'contain', background: '#fff' }).composite([{ input: Buffer.from(`<svg width="300" height="300"><rect width="70" height="30" fill="#000"/><text x="6" y="22" font-size="20" fill="#fff" font-family="sans-serif">${k} ${oid.slice(0, 3)}</text></svg>`) }]).jpeg().toBuffer();
      tiles.push({ input: buf, left: (k % 8) * 304, top: Math.floor(k / 8) * 304 });
    }
  }
  choices.both = bothAll.sort((a, b) => b[0] - a[0]).slice(0, 24).map(([, it]) => ({ id: it.id, n: it.n, p: it.h > it.w ? 1 : 0 }));
  await fs.writeFile(path.join(OUT, 'choices.json'), JSON.stringify(choices));
  await sharp({ create: { width: 8 * 304, height: Math.ceil(tiles.length / 8) * 304, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 74 }).toFile(path.join(TMP, 'sheet.jpg'));
  console.log('CANDS ' + names.join('|'));
  console.log('SHEET-BEGIN'); console.log((await fs.readFile(path.join(TMP, 'sheet.jpg'))).toString('base64').match(/.{1,6000}/g).join('\n')); console.log('SHEET-END');
  await new Promise(r => process.stdout.write('\n', r)); process.exit(0);
}
const [gn, bn] = (G.couple || '').split(/\s*&\s*/);
const gSet = idx.couple.groom.items.map(i => items[i]), bSet = idx.couple.bride.items.map(i => items[i]);
await bestFace('groom', gn, gSet, RG);
await bestFace('bride', bn, bSet, RB);
// Together: the photo where both smile most.
{
  const both = idx.couple.both.items.map(i => items[i]).filter(it => !it.hidden && it.k === 'p' && (it.gf = faceOf(it, RG, .4)) && (it.bf = faceOf(it, RB, .4))).sort((a, b) => Math.min(b.gf[3], b.bf[3]) - Math.min(a.gf[3], a.bf[3])).slice(0, 16);
  let top = null;
  const pinned = items.find(it => it.id === sort['art:face:both']) || byName(ART.both || '');
  if (pinned && (pinned.gf = faceOf(pinned, RG, .45)) && (pinned.bf = faceOf(pinned, RB, .45))) { top = { s: 99, it: pinned, boxes: [pinned.gf.slice(0, 4), pinned.bf.slice(0, 4)] }; both.length = 0; }
  for (const it of both) {
    const fs_ = await smiles(it).catch(() => []);
    const g = match(fs_, it.gf.slice(0, 4)), b = match(fs_, it.bf.slice(0, 4));
    if (!g || !b) continue;
    const s = Math.min(g.happy, b.happy) * 1.5 + (g.front + b.front) * .4 + (g.happy + b.happy) * .3;
    if (!top || s > top.s) top = { s, it, boxes: [g.box, b.box] };
  }
  if (top) { manifest.faces.push({ key: 'both', name: 'Together', img: await save(await faceCrop(top.it, top.boxes, 480, 640, { focusY: .42, fill: .62 }), 'face-both.jpg', 88), items: idx.couple.both.items }); console.log(`FACE both: ${top.it.n}`); }
}
// Mom and Dad first (from the anniversary day), then family members with the most photos (not the couple).
const oldDesc = rep => { const it = items[rep[0]]; const f = (byId[it.id] || []).map(f => [iou(f.slice(0, 4), rep.slice(1)), f]).sort((a, b) => b[0] - a[0])[0]; return f && f[0] > .3 ? dec(f[1][4]) : null; };
const parentSets = [];
for (const [key, name] of [['mom', 'Mom'], ['dad', 'Dad']]) {
  const p = idx.parents?.[key]; if (!p) continue;
  const rd = oldDesc(p.rep); if (!rd) continue;
  const before = manifest.faces.length;
  await bestFace(key, name, p.items.map(i => items[i]), rd);
  if (manifest.faces.length > before) { manifest.faces[manifest.faces.length - 1].fam = 1; parentSets.push(new Set(p.items)); }
}
const coupleIdx = new Set([...idx.couple.groom.items, ...idx.couple.bride.items]);
let extra = 0;
for (const [k, p] of idx.people.entries()) {
  if (extra >= 5 || p.items.length < 60) break;
  const overlap = p.items.filter(i => coupleIdx.has(i)).length / p.items.length;
  if (overlap > .6) continue;
  if (parentSets.some(s => p.items.filter(i => s.has(i)).length / p.items.length > .5)) continue;
  const repIt = items[p.rep[0]], rf = (byId[repIt.id] || []).map(f => [Math.abs(f[0] - p.rep[1]) + Math.abs(f[1] - p.rep[2]), f]).sort((a, b) => a[0] - b[0])[0]?.[1];
  if (!rf) continue;
  const rd = dec(rf[4]); if (dist(rd, RG) < .45 || dist(rd, RB) < .45) continue;
  await bestFace(`p${k}`, '', p.items.map(i => items[i]), rd);
  extra++;
}

await fs.writeFile(path.join(OUT, 'art.json'), JSON.stringify(manifest));

// Review sheet in the job log (small): all designed images.
const files = (await fs.readdir(OUT)).filter(f => f.endsWith('.jpg'));
const tiles = [];
for (const [k, f] of files.entries()) tiles.push({ input: await sharp(path.join(OUT, f)).resize(360, 240, { fit: 'contain', background: '#fff' }).jpeg().toBuffer(), left: (k % 5) * 364, top: Math.floor(k / 5) * 244 });
await sharp({ create: { width: 5 * 364, height: Math.ceil(tiles.length / 5) * 244, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 80 }).toFile(path.join(TMP, 'sheet.jpg'));
console.log('SHEET-BEGIN'); console.log((await fs.readFile(path.join(TMP, 'sheet.jpg'))).toString('base64').match(/.{1,6000}/g).join('\n')); console.log('SHEET-END');
console.log('FILES ' + files.join(' '));
