// Saves many photos as one zip, built on this device. Finished photos are kept in the browser's own storage, so a dropped
// connection, a closed tab or a refresh continues from the last photo. The zip goes to Downloads only once it is complete.
const DIR = 'album-zip', TAG = 0x315a5650, DAY = 864e5;
const folder = async create => (await navigator.storage.getDirectory()).getDirectoryHandle(DIR, { create });

async function kept(dir, key) {
  try {
    const f = await (await dir.getFileHandle(key)).getFile(); if (f.size <= 8) return null;
    const v = new DataView(await f.slice(-8).arrayBuffer());
    return v.getUint32(0, true) === TAG ? { crc: v.getUint32(4, true), size: f.size - 8, blob: f.slice(0, -8) } : null;
  } catch { return null; }
}
// Clears photos kept for downloads older than a day.
export async function tidy(age = DAY) {
  try { const dir = await folder(false); for await (const [n, h] of dir.entries()) if (h.kind === 'file' && Date.now() - (await h.getFile()).lastModified > age) await dir.removeEntry(n).catch(() => {}); } catch {}
}

// files: [{ key, name, time, urls, raw }] (raw = keep the file exactly as it is); memo: a Map that carries photos held in memory over to the next try. Resolves to { blob, missing }.
// Throws 'offline' while photos are still out of reach (e.done = how many are in); lastTry leaves those out instead.
export async function buildZip(files, { quality, workers, each, onProgress, bytes, memo, lastTry }) {
  const got = new Array(files.length); let dir = null, done = 0, missing = 0, lost = 0, row = 0; // row: photos out of reach one after another
  try {
    dir = await folder(true);
    const e = await navigator.storage.estimate(); if (e.quota && e.quota - e.usage < bytes * 1.3) dir = null;
  } catch { dir = null; }
  // Without that storage (private window, full disk) the browser holds the zip in memory, and quietly drops one over about 1 GB.
  if (!dir && bytes > 1e9) throw new Error('room');
  if (dir) for (let i = 0; i < files.length; i += 32) await Promise.all(files.slice(i, i + 32).map(async (f, j) => { if (got[i + j] = await kept(dir, f.key)) done++; }));
  files.forEach((f, i) => { if (!got[i] && memo.has(f.key)) { got[i] = memo.get(f.key); done++; } });
  const had = done, todo = files.map((_, i) => i).filter(i => !got[i]);
  onProgress({ done, total: files.length, had });
  await new Promise((ok, no) => {
    if (!todo.length) return ok();
    let busy = 0; const pool = [], end = f => { pool.forEach(w => w.terminate()); f(); };
    const next = w => {
      if (todo.length && (row < 4 || lastTry)) { const i = todo.shift(), f = files[i]; busy++; w.postMessage({ i, key: f.key, urls: f.urls, raw: f.raw, quality, disk: !!dir }); }
      else if (!busy) end(ok);
    };
    for (let k = 0; k < Math.min(workers, todo.length); k++) {
      const w = new Worker(new URL('./save-worker.js?v=2', import.meta.url), { type: 'module' }); pool.push(w);
      w.onerror = e => end(() => no(new Error(e.message || 'worker')));
      w.onmessage = async ({ data: d }) => {
        if (d.blob) memo.set(files[d.i].key, got[d.i] = d); else if (!d.error) got[d.i] = await kept(dir, files[d.i].key);
        if (got[d.i]) { row = 0; onProgress({ done: ++done, total: files.length, had }); }
        else if (d.error === 'offline') { lost++; row++; } else missing++;
        busy--; next(w);
      };
    }
    for (let n = 0; n < each; n++) pool.forEach(next);
  });
  if (lost && !(lastTry && done >= files.length * .9)) throw Object.assign(new Error('offline'), { done });
  missing += lost;
  if (missing === files.length) throw new Error('none');
  return { blob: zip(files.flatMap((f, i) => got[i] ? [{ ...f, ...got[i] }] : [])), missing };
}

// Photos are already compressed, so the zip only wraps them: headers plus references to the kept files, nothing is copied.
function zip(list) {
  const te = new TextEncoder(), parts = [], dirs = []; let at = 0, dirSize = 0; const MAX = 0xffffffff;
  const head = (size, fill) => { const b = new Uint8Array(size); fill(new DataView(b.buffer), b); return b; };
  for (const f of list) {
    const name = te.encode(f.name), d = new Date(f.time || Date.now()), far = at >= MAX;
    const day = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), clock = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const common = (v, o) => { v.setUint16(o, 0x0800, true); v.setUint16(o + 4, clock, true); v.setUint16(o + 6, day, true); v.setUint32(o + 8, f.crc, true); v.setUint32(o + 12, f.size, true); v.setUint32(o + 16, f.size, true); v.setUint16(o + 20, name.length, true); };
    const local = head(30 + name.length, (v, b) => { v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); common(v, 6); b.set(name, 30); });
    const dir = head(46 + name.length + (far ? 12 : 0), (v, b) => {
      v.setUint32(0, 0x02014b50, true); v.setUint16(4, 45, true); v.setUint16(6, far ? 45 : 20, true); common(v, 8);
      v.setUint32(42, far ? MAX : at, true); b.set(name, 46);
      if (far) { const x = 46 + name.length; v.setUint16(30, 12, true); v.setUint16(x, 1, true); v.setUint16(x + 2, 8, true); v.setBigUint64(x + 4, BigInt(at), true); }
    });
    parts.push(local, f.blob); dirs.push(dir); at += local.length + f.size; dirSize += dir.length;
  }
  const n = list.length, big = at >= MAX || n >= 0xffff;
  const end = head((big ? 76 : 0) + 22, v => {
    let o = 0;
    if (big) { // zip64: albums over 4 GB
      v.setUint32(0, 0x06064b50, true); v.setBigUint64(4, 44n, true); v.setUint16(12, 45, true); v.setUint16(14, 45, true);
      v.setBigUint64(24, BigInt(n), true); v.setBigUint64(32, BigInt(n), true); v.setBigUint64(40, BigInt(dirSize), true); v.setBigUint64(48, BigInt(at), true);
      v.setUint32(56, 0x07064b50, true); v.setBigUint64(64, BigInt(at + dirSize), true); v.setUint32(72, 1, true); o = 76;
    }
    v.setUint32(o, 0x06054b50, true); v.setUint16(o + 8, Math.min(n, 0xffff), true); v.setUint16(o + 10, Math.min(n, 0xffff), true); v.setUint32(o + 12, dirSize, true); v.setUint32(o + 16, Math.min(at, MAX), true);
  });
  return new Blob([...parts, ...dirs, end], { type: 'application/zip' });
}
export const _zip = zip; // for the size test
