// Gets one photo at a time for a zip: download, add the gold mark, keep it on this device. Runs beside the page, so a
// busy or hidden tab does not slow it down. Every kept photo ends with 8 bytes (tag + checksum): no tag = half written.
import { brand } from './brand.js';
const DIR = 'album-zip', TAG = 0x315a5650;
const STALL = 20e3, wait = ms => new Promise(r => setTimeout(r, ms));
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

// A connection that goes quiet for 20 seconds is dropped and tried again, instead of holding everything up.
async function get(url) {
  const ac = new AbortController(); let t; const alive = () => { clearTimeout(t); t = setTimeout(() => ac.abort(), STALL); };
  try {
    alive(); const r = await fetch(url, { mode: 'cors', signal: ac.signal });
    if (!r.ok) { ac.abort(); throw Object.assign(new Error('http ' + r.status), { gone: [400, 403, 404, 410].includes(r.status) }); }
    const parts = [], rd = r.body.getReader();
    for (;;) { alive(); const { done, value } = await rd.read(); if (done) break; parts.push(value); }
    return new Blob(parts, { type: r.headers.get('Content-Type') || 'image/jpeg' });
  } finally { clearTimeout(t); }
}
async function photo(urls) {
  let gone = 0, busy = 0;
  for (let n = 0; ; n++) {
    try { const b = await get(urls[n % urls.length]); if (b.size) return b; gone++; }
    catch (e) { e.gone ? gone++ : busy++; } // busy: no internet, or Google asking to slow down
    if (gone >= urls.length * 2) throw new Error('missing');
    if (busy >= 8) throw new Error('offline');
    await wait(Math.min(10e3, 600 * 2 ** Math.min(n, 5)) * (.7 + Math.random() * .6));
  }
}
async function keep(key, bytes, crc) {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(DIR, { create: true });
  const h = await (await dir.getFileHandle(key, { create: true })).createSyncAccessHandle();
  try {
    await h.truncate(0);
    if (h.write(bytes, { at: 0 }) !== bytes.length) throw new Error('disk full');
    await h.flush();
    const end = new DataView(new ArrayBuffer(8)); end.setUint32(0, TAG, true); end.setUint32(4, crc, true);
    if (h.write(end, { at: bytes.length }) !== 8) throw new Error('disk full');
    await h.flush();
  } finally { await h.close(); }
}
let turn = Promise.resolve(); // one photo is decoded at a time per worker, so memory stays small
self.onmessage = async ({ data: { i, key, urls, raw: asIs, quality, disk } }) => {
  try {
    const raw = await photo(urls);
    const job = turn.then(() => asIs ? raw : brand(raw, quality)); turn = job.catch(() => {});
    const out = await job, bytes = new Uint8Array(await out.arrayBuffer()), crc = crc32(bytes);
    if (disk) try { await keep(key, bytes, crc); return self.postMessage({ i, crc, size: bytes.length }); } catch {} // no room or not allowed: hold it in the browser instead
    self.postMessage({ i, crc, size: bytes.length, blob: new Blob([bytes]) });
  } catch (e) { self.postMessage({ i, error: e.message }); }
};
