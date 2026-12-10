// Builds photos/index.json + photos/faces.json from a public Google Drive folder.
// Media stays on Drive. Only small metadata (times, sizes, face prints) is written here.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import sharp from 'sharp';
import exifr from 'exifr';
import * as tf from '@tensorflow/tfjs-node';
import * as faceapi from '@vladmandic/face-api/dist/face-api.node.js';

const run = promisify(execFile);
const ROOT = path.resolve(process.argv[3] || '../../photos');
const FOLDER = (process.argv[2] || process.env.FOLDER || '').match(/[-\w]{20,}/)?.[0];
if (!FOLDER) throw new Error('Pass the Drive folder link or id');
const SHEETS = path.resolve(process.env.SHEETS || 'sheets');
const IST = 330 * 60e3;
const BUDGET = +(process.env.BUDGET_MIN || 300) * 60e3, T0 = Date.now();   // stop new work in time; next run continues
const EVERY = 120;                                                        // save + push progress every N new files
sharp.cache(false); sharp.concurrency(2);

const get = async (url, tries = 4) => {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { redirect: 'follow' });
    if (r.ok) return r;
    if (i >= tries || r.status === 404) throw new Error(`${r.status} ${url}`);
    await new Promise(s => setTimeout(s, 1500 * (i + 1)));
  }
};

// List a public folder (recursive) without an API key.
async function list(id, trail = []) {
  const html = await (await get(`https://drive.google.com/embeddedfolderview?id=${id}`)).text();
  const out = [];
  const re = /id="entry-([-\w]+)"[\s\S]*?href="([^"]+)"[\s\S]*?class="flip-entry-title">([^<]*)</g;
  for (const [, fid, href, rawName] of html.matchAll(re)) {
    const name = rawName.replace(/&amp;/g, '&').replace(/&#39;/g, "'").trim();
    if (href.includes('/folders/')) out.push(...await list(fid, [...trail, name]));
    else out.push({ id: fid, name, folder: trail.join(' / ') });
  }
  return out;
}

const kindOf = n => /\.(jpe?g|png|webp|heic|heif)$/i.test(n) ? 'p' : /\.(mov|mp4|m4v|3gp|avi|mkv)$/i.test(n) ? 'v' : null;
const download = async (id, file) => {
  const r = await get(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
  if ((r.headers.get('content-type') || '').includes('text/html')) throw new Error(`not public or blocked: ${id}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(file));
};
// Client albums (NAME_TIME=1): photos with no camera time get one from the file name (WhatsApp, IMG_20261209_130932, PXL_..., VID-20261209-...).
const nameTime = n => {
  let m = /(20\d\d)-(\d\d)-(\d\d) at (\d{1,2})\.(\d\d)\.(\d\d)\s*([AP]M)?/i.exec(n);
  if (m) { let h = +m[4] % 12; if (/pm/i.test(m[7] || '')) h += 12; else if (!m[7]) h = +m[4]; return `${m[1]}-${m[2]}-${m[3]}T${String(h).padStart(2, '0')}:${m[5]}:${m[6]}`; }
  m = /(20\d\d)(\d\d)(\d\d)[_-](\d\d)(\d\d)(\d\d)/.exec(n); if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  m = /(?:IMG|VID|PXL)[-_](20\d\d)(\d\d)(\d\d)/i.exec(n); if (m) return `${m[1]}-${m[2]}-${m[3]}T12:00:00`;
  return null;
};
const exifTime = s => s ? String(s).replace(/^(\d{4}):(\d\d):(\d\d)/, '$1-$2-$3').replace(' ', 'T').slice(0, 19) : null;
const toIST = d => new Date(new Date(d).getTime() + IST).toISOString().slice(0, 19);
const q = v => Math.max(-127, Math.min(127, Math.round(v * 400)));
const enc = desc => Buffer.from(Int8Array.from(desc, q).buffer).toString('base64');
const dec = b64 => Float32Array.from(new Int8Array(Buffer.from(b64, 'base64')), v => v / 400);
const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };

// Colour layout of a photo (clothes, decor, light): 2x2 regions x 24-bin HSV histogram, as 96 bytes.
async function feature(buf) {
  const { data } = await sharp(buf).resize(48, 48, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const h = new Float32Array(96);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const i = (y * 48 + x) * 3, r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let hue = 0; if (d) hue = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const sat = mx ? d / mx : 0;
    const bin = sat < .18 ? (mx < .35 ? 0 : mx < .7 ? 1 : 2) : 3 + Math.min(20, Math.floor(hue / 6 * 21));
    h[((y >= 24) * 2 + (x >= 24)) * 24 + bin]++;
  }
  return Buffer.from(Uint8Array.from(h, v => Math.min(255, Math.round(Math.sqrt(v / 576) * 255)))).toString('base64');
}
const fdist = (a, b) => { const x = Buffer.from(a, 'base64'), y = Buffer.from(b, 'base64'); let s = 0; for (let i = 0; i < 96; i++) s += (x[i] - y[i]) ** 2; return s; };
const num = it => { const m = /^(IMG|DSC|PXL|VID)[_-]?(\d{3,})/i.exec(it.n); return m ? [m[1].toUpperCase(), +m[2]] : null; };

async function main() {
  const modelDir = path.join(path.dirname(new URL(import.meta.resolve('@vladmandic/face-api/package.json')).pathname), 'model');
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(modelDir);
  await faceapi.nets.faceLandmark68Net.loadFromDisk(modelDir);
  await faceapi.nets.faceRecognitionNet.loadFromDisk(modelDir);

  const prevIdx = JSON.parse(await fs.readFile(path.join(ROOT, 'index.json'), 'utf8').catch(() => '{"items":[]}'));
  const prevFaces = JSON.parse(await fs.readFile(path.join(ROOT, 'faces.json'), 'utf8').catch(() => '{"byId":{}}'));
  const cache = new Map(prevIdx.items.map(i => [i.id, i]));

  const hide = new Set(JSON.parse(await fs.readFile(path.join(ROOT, 'hide.json'), 'utf8').catch(() => '[]')));
  const files = (await list(FOLDER)).filter(f => kindOf(f.name) && !hide.has(f.id) && !/\.png$|screen[_ -]?shot|screen[_ -]?record/i.test(f.name));
  console.log(`Found ${files.length} media files`);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'gal-'));
  const got = [], byId = {}, thumbs = {};
  const G = {}; new Function('window', await fs.readFile(path.join(ROOT, 'data.js'), 'utf8'))(G);
  const OCC = G.GALLERY.occasions, SKIP = G.GALLERY.skip || [];
  const feats = JSON.parse(await fs.readFile(path.join(ROOT, 'feat.json'), 'utf8').catch(() => '{}'));

  let lock = Promise.resolve();
  const serial = fn => { const p = lock.then(fn); lock = p.catch(() => {}); return p; };   // one face scan at a time
  async function one(f, n) {
    const k = kindOf(f.name), file = path.join(tmp, f.id);
    try {
      if (k === 'p') {
        // Google's image server keeps the camera time (EXIF) and has no Drive download quota.
        const r = await get(`https://lh3.googleusercontent.com/d/${f.id}=w1600`);
        if (!(r.headers.get('content-type') || '').startsWith('image/')) throw new Error('no image');
        const buf = Buffer.from(await r.arrayBuffer());
        const ex = await exifr.parse(buf, { pick: ['DateTimeOriginal', 'CreateDate'], reviveValues: false }).catch(() => null);
        const img = sharp(buf).rotate();
        const meta = await img.metadata();
        const swap = (meta.orientation || 1) >= 5;
        const w = swap ? meta.height : meta.width, h = swap ? meta.width : meta.height;
        const small = await img.clone().resize(1280, 1280, { fit: 'inside' }).jpeg({ quality: 88 }).toBuffer();
        thumbs[f.id] = await sharp(small).resize(260, 260, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer();
        feats[f.id] = await feature(small);
        const fcs = await serial(async () => {
          tf.engine().startScope();
          try {
            const t = tf.node.decodeImage(small, 3);
            const found = await faceapi.detectAllFaces(t, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 })).withFaceLandmarks().withFaceDescriptors();
            const [H, W] = t.shape;
            return found.filter(d => d.detection.box.height >= 44).map(d => {
              const b = d.detection.box;
              return [+(b.x / W).toFixed(4), +(b.y / H).toFixed(4), +(b.width / W).toFixed(4), +(b.height / H).toFixed(4), enc(d.descriptor)];
            });
          } finally { tf.engine().endScope(); }
        });
        byId[f.id] = fcs;
        const st = await sharp(small).stats();
        got.push({ id: f.id, k, n: f.name, f: f.folder || undefined, t: exifTime(ex?.DateTimeOriginal || ex?.CreateDate), w, h,
          q: +st.sharpness.toFixed(2), fc: fcs.length, fs: fcs.length ? Math.max(...fcs.map(x => x[3])) : 0, fy: fcs.length ? Math.round(100 * fcs.reduce((s, x) => s + (x[1] + x[3] / 2) * x[2] * x[3], 0) / fcs.reduce((s, x) => s + x[2] * x[3], 0)) : undefined });
      } else {
        let src = null, stdout = '';
        for (const u of [`https://lh3.googleusercontent.com/d/${f.id}=s0-d`, `https://drive.usercontent.google.com/download?id=${f.id}&export=download&confirm=t`]) {
          try { ({ stdout } = await run('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', u], { timeout: 60e3 })); src = u; break; } catch {}
        }
        if (!src) {   // still list it: thumbnail from the image server, time left for manual sorting
          const r = await fetch(`https://lh3.googleusercontent.com/d/${f.id}=w640`).catch(() => null);
          const tb = r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
          if (tb) thumbs[f.id] = await sharp(tb).resize(260, 260, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer().catch(() => null);
          const m = tb ? await sharp(tb).metadata().catch(() => ({})) : {};
          got.push({ id: f.id, k, n: f.name, f: f.folder || undefined, t: null, w: m.width || 9, h: m.height || 16, d: 0, x: 1 });
          console.log(`${n + 1}/${files.length} ${f.name} listed without details`);
          return;
        }
        const p = JSON.parse(stdout), v = p.streams.find(s => s.codec_type === 'video') || {};
        const tags = p.format.tags || {};
        const apple = tags['com.apple.quicktime.creationdate'];
        const rot = Math.abs(+(v.tags?.rotate || v.side_data_list?.find(s => s.rotation !== undefined)?.rotation || 0));
        const w = rot % 180 ? v.height : v.width, h = rot % 180 ? v.width : v.height;
        const shot = path.join(tmp, f.id + '.jpg');
        await run('ffmpeg', ['-v', 'quiet', '-ss', '1', '-i', src, '-frames:v', '1', '-vf', 'scale=260:260:force_original_aspect_ratio=increase,crop=260:260', shot], { timeout: 90e3 }).catch(() => {});
        thumbs[f.id] = await fs.readFile(shot).catch(() => null);
        await fs.rm(shot, { force: true });
        got.push({ id: f.id, k, n: f.name, f: f.folder || undefined, t: apple ? apple.slice(0, 19) : tags.creation_time ? toIST(tags.creation_time) : null, w, h, d: Math.round(+p.format.duration || 0) });
      }
      console.log(`${n + 1}/${files.length} ${f.name} ok (${Math.round((Date.now() - T0) / 60e3)} min, ${Math.round(process.memoryUsage().rss / 2 ** 20)} MB)`);
    } catch (e) { console.warn(`${n + 1}/${files.length} ${f.name} skipped: ${e.message}`); }
    await fs.rm(file, { force: true });
  }

  const todo = [];
  for (const [n, f] of files.entries()) {
    const old = cache.get(f.id);
    if (old && !old.x && (old.k === 'v' || prevFaces.byId[f.id])) { got.push(old); if (prevFaces.byId[f.id]) byId[f.id] = prevFaces.byId[f.id]; }
    else todo.push([f, n]);
  }
  console.log(`${files.length - todo.length} already done, ${todo.length} new`);
  let done = 0, next = 0, stopped = false;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < todo.length) {
      if (Date.now() - T0 > BUDGET) { stopped = true; return; }
      const [f, n] = todo[next++];
      await one(f, n);
      if (++done % EVERY === 0) await serial(() => save(false));
    }
  }));
  if (stopped) console.log(`Time budget reached: ${todo.length - done} files left for the next run`);
  const need = got.filter(it => !feats[it.id]); let ni = 0;
  console.log(`Colour prints needed for ${need.length} items`);
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (ni < need.length) {
      const it = need[ni++];
      try { const r = await get(`https://lh3.googleusercontent.com/d/${it.id}=w160`); feats[it.id] = await feature(Buffer.from(await r.arrayBuffer())); } catch {}
    }
  }));
  // Privacy guard: flag revealing photos so they never show (owner can still bring one back on the sorting page).
  const safe = JSON.parse(await fs.readFile(path.join(ROOT, 'safe.json'), 'utf8').catch(() => '{}'));
  try {
    const nsfw = await import('nsfwjs');
    const model = await nsfw.load('MobileNetV2');
    const todo2 = got.filter(it => it.k === 'p' && !(it.id in safe)); let si = 0;
    console.log(`Privacy check for ${todo2.length} photos`);
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (si < todo2.length) {
        const it = todo2[si++];
        try {
          const r = await get(`https://lh3.googleusercontent.com/d/${it.id}=w320`);
          const px = await sharp(Buffer.from(await r.arrayBuffer())).resize(224, 224, { fit: 'cover' }).removeAlpha().jpeg().toBuffer();
          const t = tf.node.decodeImage(px, 3);
          const pr = await model.classify(t); t.dispose();
          const v = Object.fromEntries(pr.map(x => [x.className, x.probability]));
          safe[it.id] = [+(v.Porn + v.Hentai).toFixed(3), +(v.Sexy).toFixed(3)];
        } catch {}
      }
    }));
  } catch (e) { console.warn('Privacy check unavailable:', e.message); }
  for (const it of got) { const v = safe[it.id]; if (v && (v[0] > 0.45 || v[1] > 0.6)) it.nsfw = 1; else delete it.nsfw; }
  console.log(`Flagged ${got.filter(it => it.nsfw).length} photos as private`);
  await fs.writeFile(path.join(ROOT, 'safe.json'), JSON.stringify(safe));
  await save(true);

  async function save(final) {
  if (process.env.NAME_TIME) for (const it of got) if (!it.t) it.t = nameTime(it.n) || undefined;
  const items = [...got].sort((a, b) => (a.t || '9').localeCompare(b.t || '9') || a.n.localeCompare(b.n));
  // Best guess of the function for items without a camera time: nearest shot number from the same phone, else colour match.
  const occOf = t => t && !SKIP.some(([a, b]) => t >= a && t < b) ? OCC.find(o => t >= o.from && t < o.to)?.id : undefined;
  const known = items.filter(it => it.t && num(it)).map(it => [...num(it), it.t]);
  const ref = items.filter(it => occOf(it.t) && feats[it.id]).map(it => [feats[it.id], occOf(it.t)]);
  for (const it of items) {
    delete it.g;
    if (it.t) continue;
    const k = num(it);
    if (k) { let best = null, bd = 40; for (const [p, n, t] of known) if (p === k[0] && Math.abs(n - k[1]) < bd) { bd = Math.abs(n - k[1]); best = t; } if (best && occOf(best)) { it.g = occOf(best); continue; } }
    if (!feats[it.id] || ref.length < 20) continue;
    const near = ref.map(([f, o]) => [fdist(feats[it.id], f), o]).sort((a, b) => a[0] - b[0]).slice(0, 9);
    const votes = {}; near.forEach(([, o], i) => votes[o] = (votes[o] || 0) + (9 - i));
    const [top, sc] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    if (sc >= 45 * 0.6) it.g = top;   // clear majority only; the rest stays for manual sorting
  }
  const pos = new Map(items.map((it, i) => [it.id, i]));

  // Group faces into people (greedy centroid clustering).
  const all = [];
  for (const [id, fs_] of Object.entries(byId)) if (pos.has(id)) fs_.forEach(fc => all.push({ i: pos.get(id), box: fc.slice(0, 4), d: dec(fc[4]) }));
  all.sort((a, b) => b.box[3] - a.box[3]);
  const groups = [];
  for (const fc of all) {
    let best = null, bd = 0.5;
    for (const g of groups) { const dd = dist(fc.d, g.c); if (dd < bd) { bd = dd; best = g; } }
    if (best) { best.m.push(fc); const k = best.m.length; for (let j = 0; j < 128; j++) best.c[j] += (fc.d[j] - best.c[j]) / k; }
    else groups.push({ c: Float32Array.from(fc.d), m: [fc] });
  }
  const people = groups.map(g => ({ rep: [g.m[0].i, ...g.m[0].box], items: [...new Set(g.m.map(m => m.i))].sort((a, b) => a - b) }))
    .filter(p => p.items.length >= 3).sort((a, b) => b.items.length - a.items.length).slice(0, 60);

  // The couple: every face close to the reference faces in data.js (two passes: reference, then the group average).
  let couple = null, hero = [];
  const REF = G.GALLERY.faces;
  if (REF?.groom && REF?.bride && byId[REF.groom[0]]?.[REF.groom[1]] && byId[REF.bride[0]]?.[REF.bride[1]]) {
    const all2 = [];
    for (const [id, fs_] of Object.entries(byId)) if (pos.has(id)) fs_.forEach(fc => all2.push({ i: pos.get(id), box: fc.slice(0, 4), d: dec(fc[4]) }));
    const find = ([rid, fi]) => {
      const q = dec(byId[rid][fi][4]);
      const first = all2.filter(f => dist(f.d, q) < 0.42);
      const c = new Float32Array(128); first.forEach(f => f.d.forEach((v, j) => c[j] += v / first.length));
      const m = new Map();
      for (const f of all2) if (dist(f.d, q) < 0.45 || dist(f.d, c) < 0.4) { const o = m.get(f.i); if (!o || f.box[3] > o[3]) m.set(f.i, f.box); }
      return m;
    };
    const g = find(REF.groom), b = find(REF.bride);
    const both = [...g.keys()].filter(i => b.has(i)).sort((x, y) => x - y);
    const rep = (m, ref) => { const i = pos.get(ref[0]); return [i, ...byId[ref[0]][ref[1]].slice(0, 4)]; };
    const ri = pos.get(REF.groom[0]), gb = byId[REF.groom[0]][REF.groom[1]], bb = byId[REF.bride[0]][REF.bride[1]];
    const x0 = Math.min(gb[0], bb[0]), y0 = Math.min(gb[1], bb[1]), x1 = Math.max(gb[0] + gb[2], bb[0] + bb[2]), y1 = Math.max(gb[1] + gb[3], bb[1] + bb[3]);
    couple = {
      groom: { rep: rep(g, REF.groom), items: [...g.keys()].sort((x, y) => x - y) },
      bride: { rep: rep(b, REF.bride), items: [...b.keys()].sort((x, y) => x - y) },
      both: { rep: [ri, +x0.toFixed(4), +y0.toFixed(4), +(x1 - x0).toFixed(4), +(y1 - y0).toFixed(4)], items: both }
    };
    // Cover film: sharp couple portraits (few other faces, both faces clear), never two from the same minute.
    const sec = t => t ? Date.parse(t + 'Z') / 1000 : 0;
    const cand = both.map(i => items[i]).filter(it => it.k === 'p' && it.fc <= 3 && Math.min(g.get(it.i ?? pos.get(it.id))?.[3] || 0, b.get(pos.get(it.id))?.[3] || 0) >= 0.05)
      .map(it => [it.q * (1 + Math.min(g.get(pos.get(it.id))[3], b.get(pos.get(it.id))[3]) * 6) * (it.fc === 2 ? 1.3 : 1), it]).sort((x, y) => y[0] - x[0]);
    for (const [, it] of cand) { if (hero.length >= 7) break; if (hero.some(h => Math.abs(sec(h.t) - sec(it.t)) < 90)) continue; hero.push(it); }
    hero = hero.map(it => it.id);
    console.log(`Couple: groom ${g.size}, bride ${b.size}, together ${both.length}, cover film ${hero.length}`);
  }

  // Cover: a sharp landscape photo with a few clear faces, from the last day.
  const lastDay = items.filter(i => i.t).map(i => i.t.slice(0, 10)).sort().pop();
  const pick = items.filter(i => i.k === 'p' && i.w > i.h && i.fc >= 2 && i.fc <= 6 && (!lastDay || i.t?.startsWith(lastDay)))
    .sort((a, b) => (b.q * (1 + b.fs * 4)) - (a.q * (1 + a.fs * 4)))[0] || items.find(i => i.k === 'p');
  const cover = (await fs.readFile(path.join(ROOT, 'data.js'), 'utf8').catch(() => '')).match(/cover:\s*"([-\w]{20,})"/)?.[1] || pick?.id;
  await fs.writeFile(path.join(ROOT, 'index.json'), JSON.stringify({ folder: FOLDER, generated: new Date().toISOString(), cover, hero, couple, items, people }));
  await fs.writeFile(path.join(ROOT, 'faces.json'), JSON.stringify({ byId }));
  await fs.writeFile(path.join(ROOT, 'feat.json'), JSON.stringify(feats));
  console.log(`Wrote ${items.length} items, ${all.length} faces, ${people.length} people`);
  if (!final) {
    if (process.env.CHECKPOINT) await run('sh', ['-c', 'cd ../.. && git add photos/index.json photos/faces.json photos/feat.json && (git diff --cached --quiet || git commit -qm "Update wedding photo index (progress)") && (git pull --rebase -X theirs -q || true) && git push -q']).then(() => console.log('Progress saved')).catch(e => console.warn('Progress push failed', e.message));
    return;
  }

  // Review sheets (CI artifact only, not published): thumbs in time order with labels.
  await fs.mkdir(SHEETS, { recursive: true });
  const per = 48;
  for (let s = 0; s * per < items.length; s++) {
    const chunk = items.slice(s * per, s * per + per);
    const tiles = await Promise.all(chunk.map(async (it, j) => {
      const label = Buffer.from(`<svg width="260" height="34"><rect width="260" height="34" fill="#000" fill-opacity=".65"/><text x="8" y="23" font-size="17" font-family="sans-serif" fill="#fff">${s * per + j} ${it.k === 'v' ? 'VID ' : ''}${(it.t || 'no time').slice(5, 16)} ${it.f ? '[' + it.f.slice(0, 10) + ']' : ''}</text></svg>`);
      const base = thumbs[it.id] || await sharp({ create: { width: 260, height: 260, channels: 3, background: '#444' } }).jpeg().toBuffer();
      return { input: await sharp(base).resize(260, 260).composite([{ input: label, gravity: 'south' }]).jpeg().toBuffer(), left: (j % 8) * 262, top: Math.floor(j / 8) * 262 };
    }));
    await sharp({ create: { width: 8 * 262, height: Math.ceil(chunk.length / 8) * 262, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 75 }).toFile(path.join(SHEETS, `sheet-${String(s).padStart(2, '0')}.jpg`));
  }
  }
}
main().catch(e => { console.error(e); process.exit(1); });
