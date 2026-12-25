// The photos of a zip, fetched and marked several at a time (in order), for the service worker and the page fallback.
import { brand } from './brand.js';
async function one(f) {
  for (let t = 0; t < 3; t++) {
    try { const r = await fetch(f.url, { mode: 'cors' }); if (r.ok) return { name: f.name.replace(/\.\w+$/, '.jpg'), input: await brand(await r.blob()) }; } catch {}
    await new Promise(s => setTimeout(s, 1200 * (t + 1)));
  }
  return null;
}
export async function* photoFiles(files, atOnce, onProgress) {
  const queue = []; let next = 0, done = 0, failed = 0;
  const fill = () => { while (next < files.length && queue.length < atOnce) queue.push(one(files[next++]).then(x => { if (!x) failed++; onProgress({ done: ++done, total: files.length }); return x; })); };
  for (fill(); queue.length; fill()) { const x = await queue.shift(); if (x) yield x; }
  onProgress({ finished: true, failed });
}
