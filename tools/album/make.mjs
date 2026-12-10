// Haritt Albums: writes the files of one client album in a/<slug>/ (the album code itself is shared from photos/).
//   node make.mjs init   <slug>   -> data.js (settings, no sections yet), page, review page, service worker
//   node make.mjs finish <slug>   -> sections from when photos were taken, cover, page again
// Album settings come from ALBUM (JSON: slug, title, names, type, date).
import fs from 'node:fs/promises';
import path from 'node:path';
const [, , step, slug] = process.argv;
if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(slug || '')) throw new Error('bad slug');
const ROOT = path.resolve(new URL('../..', import.meta.url).pathname), DIR = path.join(ROOT, 'a', slug);
const A = JSON.parse(process.env.ALBUM || '{}');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const THEMES = [
  { deep: '#3a2406', acc: '#c48a12', tint: '#fbf0d6', tone: [43, 78] }, { deep: '#3d0b0b', acc: '#b0281f', tint: '#f9e3de', tone: [24, 62] },
  { deep: '#2a0d14', acc: '#7a1a2c', tint: '#f6e5e1', tone: [350, 52] }, { deep: '#1f0f30', acc: '#6c3fa2', tint: '#efe5f7', tone: [322, 30] },
  { deep: '#2f0f14', acc: '#b0465b', tint: '#f8e4e8', tone: [12, 45] }, { deep: '#3b1a08', acc: '#b5622a', tint: '#f9e9d8', tone: [32, 70] },
  { deep: '#0f2a22', acc: '#2f7d62', tint: '#e2f2ea', tone: [150, 40] }, { deep: '#0e2236', acc: '#2d6a9f', tint: '#e2edf7', tone: [210, 45] }];
const LINES = { wedding: 'Moments from the celebration', engagement: 'Rings, smiles and blessings', birthday: 'Cake, wishes and loved ones', anniversary: 'Years of love, one more beautiful day', trip: 'Places and people to remember', event: 'Moments worth keeping', other: 'Moments worth keeping' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

async function readData() {
  const w = {}; new Function('window', await fs.readFile(path.join(DIR, 'data.js'), 'utf8'))(w); return w.GALLERY;
}
async function writeData(G) {
  await fs.writeFile(path.join(DIR, 'data.js'), `/* Haritt Albums: settings for this album. Sections can be renamed by the owner on albums.haritt.com/create/ */\nwindow.GALLERY = ${JSON.stringify(G, null, 1)};\n`);
}
async function page(G, cover) {
  let h = await fs.readFile(path.join(ROOT, 'photos', 'index.html'), 'utf8');
  const title = G.title, names = G.couple, url = `https://albums.haritt.com/${slug}/`;
  const og = cover ? `https://media.haritt.com/img/${cover}/w1200-h630?a=${slug}` : 'https://albums.haritt.com/art/hd-flame-gold.png';
  const nh = names.includes('&') ? esc(names).replace(/\s*&amp;\s*/, ' <em>&amp;</em> ') : esc(names);
  const rep = (a, b) => { if (!h.includes(a)) throw new Error('template changed: ' + a.slice(0, 50)); h = h.split(a).join(b); };
  h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)} · Photo Album</title>`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)} · Photo Album">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="Every photo in one place. Find yours with one selfie.">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${og}">`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="Photos and videos: ${esc(title)}${G.date ? ', ' + esc(G.date) : ''}.">`)
    .replace(/<script type="speculationrules">[^\n]*\n/, '')
    .replace(/\s*<nav class="vtabs"[^\n]*<\/nav>/, '')
    .replace(/href="photos\.css\?/, 'href="../photos/photos.css?').replace(/src="music\.js\?/, 'src="../photos/music.js?').replace(/src="photos\.js\?/, 'src="../photos/photos.js?')
    .replace(/src="data\.js\?v=\d+"/, `src="data.js?v=${Date.now().toString(36)}"`);
  rep('<h1>Pulkit <em>&amp;</em> Varsha</h1>', `<h1>${nh}</h1>`);
  rep('<p class="names">Pulkit &amp; Varsha</p>', `<p class="names">${esc(names)}</p>`);
  if (/story\/|pulkitvarsha/.test(h)) throw new Error('album page still links the Pulkit story');
  await fs.writeFile(path.join(DIR, 'index.html'), h);
  let r = await fs.readFile(path.join(ROOT, 'photos', 'review', 'index.html'), 'utf8');
  r = r.replace(/<title>[^<]*<\/title>/, `<title>Check photos by face · ${esc(title)}</title>`).replace('<script>\n(async', `<script>window.ALBUM_SLUG = ${JSON.stringify(slug)};</script>\n<script>\n(async`);
  if (!r.includes('window.ALBUM_SLUG =')) throw new Error('review template changed');
  await fs.mkdir(path.join(DIR, 'review'), { recursive: true });
  await fs.writeFile(path.join(DIR, 'review', 'index.html'), r);
  let so = await fs.readFile(path.join(ROOT, 'photos', 'sort', 'index.html'), 'utf8');
  so = so.replace(/<title>[^<]*<\/title>/, `<title>Sort photos · ${esc(title)}</title>`).replace('<script src="../data.js"></script>', `<script>window.ALBUM_SLUG = ${JSON.stringify(slug)};</script>\n<script src="../data.js"></script>`);
  if (!so.includes('window.ALBUM_SLUG =')) throw new Error('sort template changed');
  await fs.mkdir(path.join(DIR, 'sort'), { recursive: true });
  await fs.writeFile(path.join(DIR, 'sort', 'index.html'), so);
  await fs.writeFile(path.join(DIR, 'sw.js'), "import '../photos/sw.js';\n");
}

if (step === 'init') {
  await fs.mkdir(DIR, { recursive: true });
  let G = await readData().catch(() => null);
  G = { ...(G || { occasions: [], skip: [] }), slug, title: A.title || A.names, couple: A.names || A.title, date: A.date || '', type: A.type || 'event', place: '', cover: G?.cover || null, artLive: false, arcLive: true };
  await writeData(G);
  await page(G, G.cover);
  console.log('init', slug);
}

if (step === 'finish') {
  const G = await readData();
  const idx = JSON.parse(await fs.readFile(path.join(DIR, 'index.json'), 'utf8'));
  const items = idx.items.filter(Boolean);
  const T = items.filter(i => i.t).map(i => i.t).sort();
  // Sections: a new one starts after a 3-hour gap; tiny ones (under 8 photos) join their neighbour.
  let cl = [];
  for (const t of T) { const last = cl[cl.length - 1]; if (last && (Date.parse(t + 'Z') - Date.parse(last.end + 'Z')) < 3 * 3600e3) { last.end = t; last.n++; } else cl.push({ start: t, end: t, n: 1 }); }
  for (let k = 0; cl.length > 1 && k < 50; k++) {
    const i = cl.findIndex(c => c.n < 8); if (i < 0) break;
    const j = i === 0 ? 1 : i === cl.length - 1 ? i - 1 : (Date.parse(cl[i].start + 'Z') - Date.parse(cl[i - 1].end + 'Z') < Date.parse(cl[i + 1].start + 'Z') - Date.parse(cl[i].end + 'Z') ? i - 1 : i + 1);
    const a = cl[Math.min(i, j)], b = cl[Math.max(i, j)]; a.end = b.end; a.n += b.n; cl.splice(Math.max(i, j), 1);
  }
  const old = new Map((G.occasions || []).map(o => [o.from, o]));
  const sameDay = d => cl.filter(c => c.start.slice(0, 10) === d).length;
  const part = h => h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
  G.occasions = cl.map((c, k) => {
    const d = new Date(c.start + 'Z'), day = c.start.slice(0, 10), multi = c.start.slice(0, 10) !== c.end.slice(0, 10);
    const from = k === 0 ? day + 'T00:00' : c.start.slice(0, 16);
    const to = k < cl.length - 1 ? cl[k + 1].start.slice(0, 16) : new Date(Date.parse(c.end + 'Z') + 86400e3).toISOString().slice(0, 10) + 'T23:59';
    const name = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${sameDay(day) > 1 ? ' · ' + part(d.getUTCHours()) : ''}`;
    const th = THEMES[k % THEMES.length], id = 'd' + (k + 1);
    const prev = old.get(from) || (G.occasions || []).find(o => o.id === id && o.from === from);
    return { id, name: prev?.name || name, line: prev?.line || (multi ? `${DAYS[d.getUTCDay()]} onwards` : DAYS[d.getUTCDay()]) + ' · ' + (LINES[G.type] || LINES.event), from, to, cover: null, tone: th.tone, theme: { deep: th.deep, acc: th.acc, tint: th.tint } };
  });
  if (!G.date && T.length) { const a = new Date(T[0] + 'Z'), b = new Date(T[T.length - 1] + 'Z'); G.date = a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10) ? `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} ${a.getUTCFullYear()}` : `${a.getUTCDate()} ${a.getUTCMonth() === b.getUTCMonth() ? '' : MONTHS[a.getUTCMonth()] + ' '}– ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}`.replace(' – ', '–').replace('  ', ' '); }
  G.cover = G.cover || idx.cover || null;
  await writeData(G);
  await page(G, G.cover);
  console.log('finish', slug, 'items', items.length, 'sections', G.occasions.map(o => `${o.name} (${o.from}..${o.to})`).join(', '));
}
