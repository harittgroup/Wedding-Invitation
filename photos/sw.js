// Streams "download all" zips straight to disk. Photos come from media.haritt.com; nothing is stored.
import { downloadZip } from './vendor/client-zip.js';
import { photoFiles } from './zipfiles.js';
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
  const zip = downloadZip(photoFiles(job.files, job.atOnce || 4, tell));
  e.respondWith(new Response(zip.body, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${job.name}"` } }));
});
