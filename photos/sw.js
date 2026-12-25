// Streams "download all" zips straight to disk. Photos come from media.haritt.com; nothing is stored.
import { downloadZip } from './vendor/client-zip.js';
import { brand } from './brand.js';
const jobs = new Map();
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type === 'zip') { jobs.set(d.token, d); e.ports[0]?.postMessage({ ok: true }); }
});
self.addEventListener('fetch', e => {
  const m = new URL(e.request.url).pathname.match(/\/zip\/([\w-]+)\/[^/]+$/);
  if (!m || !jobs.has(m[1])) return;
  const job = jobs.get(m[1]); jobs.delete(m[1]);
  const tell = msg => self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ type: 'zip-progress', token: m[1], ...msg })));
  tell({ started: true });
  async function* files() {
    let n = 0, failed = 0;
    for (const f of job.files) {
      let r;
      for (let t = 0; t < 3; t++) { try { r = await fetch(f.url, { mode: 'cors' }); if (r.ok) break; } catch {} await new Promise(s => setTimeout(s, 1200 * (t + 1))); }
      n++; tell({ done: n, total: job.files.length });
      if (!(r && r.ok)) { failed++; continue; }
      yield { name: f.name.replace(/\.\w+$/, '.jpg'), input: await brand(await r.blob()) };
    }
    tell({ finished: true, failed });
  }
  const zip = downloadZip(files());
  e.respondWith(new Response(zip.body, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${job.name}"` } }));
});
