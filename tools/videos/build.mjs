// Light 720p copies of the wedding videos, served from our own edge (video.haritt.com/v/<id>.mp4).
// Originals stay on Google Drive. Each copy is kept under 24 MB (edge file limit).
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
const run = promisify(execFile);
const DIR = process.env.VID_DIR || '/tmp/vid', OUT = path.join(DIR, 'site', 'v'), RAW = path.join(DIR, 'raw');
const TOKEN = process.env.GTOKEN || '', BUDGET = (+process.env.BUDGET_MIN || 300) * 60e3, T0 = Date.now(), MAX = 24 * 1024 * 1024;
await fs.mkdir(OUT, { recursive: true }); await fs.mkdir(RAW, { recursive: true });
// Pulkit & Varsha's album plus every Haritt Albums client album (Wedding-Invitation a/<slug>/index.json).
const RAWGH = 'https://raw.githubusercontent.com/harittgroup/Wedding-Invitation/main/';
const slugs = await fetch('https://api.github.com/repos/harittgroup/Wedding-Invitation/contents/a', { headers: { 'User-Agent': 'haritt-videos' } }).then(r => r.ok ? r.json() : []).then(l => l.filter(x => x.type === 'dir' && x.name !== 'create').map(x => x.name)).catch(() => []);
const lists = await Promise.all(['photos/index.json', ...slugs.map(s => `a/${s}/index.json`)].map(f => fetch(RAWGH + f).then(r => r.ok ? r.json() : { items: [] }).catch(() => ({ items: [] }))));
const vids = [...new Map(lists.flatMap(l => (l.items || []).filter(it => it && it.k === 'v')).map(v => [v.id, v])).values()];
console.log(`albums ${1 + slugs.length}, videos ${vids.length}`);
// A fresh cache (first run here, or an expired one) starts from the copies already live on video.haritt.com.
if (!(await fs.readdir(OUT)).some(f => f.endsWith('.mp4'))) {
  const live = await fetch('https://video.haritt.com/v/index.json').then(r => r.ok ? r.json() : { ids: [] }).catch(() => ({ ids: [] }));
  let got = 0;
  for (const id of live.ids || []) {
    if (!/^[\w-]+$/.test(id)) continue;
    try { const r = await fetch(`https://video.haritt.com/v/${id}.mp4`); if (r.ok) { await pipeline(Readable.fromWeb(r.body), createWriteStream(path.join(OUT, id + '.mp4'))); got++; } } catch {}
  }
  console.log(`seeded ${got} live copies from video.haritt.com`);
}
const have = new Set((await fs.readdir(OUT)).filter(f => f.endsWith('.mp4')).map(f => f.slice(0, -4)));
// Videos that failed twice (too long for the 24 MB edge limit, or broken) are not tried again on every run.
const SKIPF = path.join(DIR, 'site', '.failed.json');
const tries = JSON.parse(await fs.readFile(SKIPF, 'utf8').catch(() => '{}'));
for (const id of Object.keys(JSON.parse(await fs.readFile(new URL('./skip.json', import.meta.url), 'utf8')).ids || {})) tries[id] = 2;
const gaveUp = vids.filter(v => !have.has(v.id) && (tries[v.id] || 0) >= 2);
const todo = vids.filter(v => !have.has(v.id) && (tries[v.id] || 0) < 2);
console.log(`videos ${vids.length}, ready ${have.size}, to do ${todo.length}, given up ${gaveUp.length}`);
for (const v of gaveUp) console.log(`  given up after 2 tries: ${v.id.slice(0, 6)}`);
await fs.writeFile(path.join(DIR, 'site', '.assetsignore'), '.failed.json\n.assetsignore\n');
if (process.env.CHECK_ONLY) {
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `n=${todo.length}\n`);
  await fs.writeFile(path.join(DIR, 'changed'), '0'); await fs.writeFile(path.join(DIR, 'left'), '0');
  process.exit(0);
}

async function download(id, dst) {
  const urls = [];
  if (TOKEN) urls.push([`https://www.googleapis.com/drive/v3/files/${id}?alt=media&acknowledgeAbuse=true&supportsAllDrives=true`, { Authorization: 'Bearer ' + TOKEN }]);
  urls.push([`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, {}]);
  urls.push([`https://drive.google.com/uc?export=download&id=${id}&confirm=t`, {}]);
  for (const [u, h] of urls) {
    try {
      const r = await fetch(u, { headers: h });
      let rr = r, ct = r.headers.get('content-type') || '';
      if (r.ok && ct.includes('text/html')) {
        // Large files get a "can't scan for viruses" page: submit its form to get the file.
        const html = await r.text(), act = (html.match(/<form[^>]+action="([^"]+)"/) || [])[1];
        const inputs = [...html.matchAll(/<input[^>]+name="([^"]+)"[^>]+value="([^"]*)"/g)].map(m => [m[1], m[2]]);
        if (act && inputs.length) { rr = await fetch(act.replace(/&amp;/g, '&') + '?' + new URLSearchParams(inputs)); ct = rr.headers.get('content-type') || ''; }
        else console.log('  page: ' + ((html.match(/<title>([^<]*)/) || [])[1] || '') + ' ' + html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200));
      }
      if (!rr.ok || ct.includes('text/html') || ct.includes('json')) { console.log(`  ${u.split('/')[2]} ${rr.status} ${ct} ${ct.includes('json') ? (await rr.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 240) : ''}`); continue; }
      await pipeline(Readable.fromWeb(rr.body), createWriteStream(dst)); // stream: big files must not sit in memory
      return true;
    } catch (e) { console.log('  ' + e.message); }
  }
  return false;
}
const dur = async f => +(JSON.parse((await run('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_format', f])).stdout).format?.duration || 0);
const scale = "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'";
async function encode(src, dst, kbps) {
  const v = kbps ? ['-b:v', kbps + 'k', '-maxrate', kbps + 'k', '-bufsize', 2 * kbps + 'k'] : ['-crf', '25', '-maxrate', '2200k', '-bufsize', '4400k'];
  // Only the first picture and sound track (iPhone .MOV files also carry depth/metadata tracks that break a plain copy);
  // HDR / 10-bit video is turned into normal 8-bit. If the sound track is the problem, try once more without it.
  const base = ['-y', '-v', 'error', '-i', src, '-map', '0:v:0', '-vf', scale + ',format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'high', '-pix_fmt', 'yuv420p', ...v];
  const end = ['-map_metadata', '-1', '-movflags', '+faststart', dst], o = { timeout: 1800e3, maxBuffer: 1e7 };
  try { await run('ffmpeg', [...base, '-map', '0:a:0?', '-c:a', 'aac', '-b:a', '96k', '-ac', '2', ...end], o); }
  catch (e) { console.log('  retry without sound: ' + String(e.stderr || '').trim().slice(-200)); await run('ffmpeg', [...base, '-an', ...end], o); }
}
let done = 0, failed = 0, blocked = 0;
let next = 0, stop = false;
async function worker() { for (;;) { const v = todo[next++]; if (!v || stop) return; await one(v); } }
async function one(v) {
  if (Date.now() - T0 > BUDGET) { if (!stop) console.log('time budget reached'); stop = true; return; }
  const raw = path.join(RAW, v.id), dst = path.join(OUT, v.id + '.mp4'), tmp = raw + '.enc.mp4';
  try {
    if (!await download(v.id, raw)) { blocked++; console.log(`SKIP ${v.id.slice(0, 6)} (Drive refused)`); if (blocked >= 8 && !done) { console.log('Drive is refusing downloads, stopping for now'); stop = true; } return; }
    await encode(raw, tmp);
    let size = (await fs.stat(tmp)).size;
    if (size > MAX) { const d = await dur(raw); const kbps = Math.max(300, Math.floor(MAX * 8 / 1024 / Math.max(d, 1) * 0.9) - 96); await encode(raw, tmp, kbps); size = (await fs.stat(tmp)).size; }
    if (size > MAX) { console.log(`TOO LONG ${v.id.slice(0, 6)}`); failed++; tries[v.id] = 2; /* a size problem will not fix itself on a retry */ await fs.rm(tmp, { force: true }); }
    else { await fs.rename(tmp, dst); done++; console.log(`OK ${v.id.slice(0, 6)} ${(size / 1048576).toFixed(1)} MB`); }
  } catch (e) { failed++; tries[v.id] = (tries[v.id] || 0) + 1; await fs.rm(tmp, { force: true }); console.log(`FAIL ${v.id.slice(0, 6)} ${String(e.stderr || e.message).trim().slice(-300)}`); }
  await fs.rm(raw, { force: true });
}
await Promise.all([worker(), worker()]);   // two at a time: download of one overlaps encode of the other
await fs.writeFile(SKIPF, JSON.stringify(tries));
for (const f of await fs.readdir(OUT)) { const p = path.join(OUT, f); if (f.includes('.part') || (f.endsWith('.mp4') && (await fs.stat(p)).size > MAX)) { await fs.rm(p, { force: true }); console.log('removed stray ' + f); } }
const ready = (await fs.readdir(OUT)).filter(f => f.endsWith('.mp4')).map(f => f.slice(0, -4));
await fs.writeFile(path.join(OUT, 'index.json'), JSON.stringify({ v: Date.now(), ids: ready }));
await fs.writeFile(path.join(DIR, 'site', '_headers'), '/v/*.mp4\n  Cache-Control: public, max-age=31536000, immutable\n  Access-Control-Allow-Origin: *\n/v/index.json\n  Cache-Control: public, max-age=300\n  Access-Control-Allow-Origin: *\n');
await fs.writeFile(path.join(DIR, 'site', 'index.html'), '<!doctype html><title>Haritt</title><meta name="robots" content="noindex">');
console.log(`::notice::videos new ${done}, failed ${failed}, Drive refused ${blocked}, ready ${ready.length}/${vids.length}`);
await fs.writeFile(path.join(DIR, 'changed'), done ? '1' : '0');
await fs.writeFile(path.join(DIR, 'left'), String(blocked >= 8 && !done ? 0 : vids.length - ready.length - failed - gaveUp.length));
