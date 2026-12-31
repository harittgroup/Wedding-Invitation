(() => {
  const G = window.GALLERY, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const body = document.body;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const EDGE = 'https://media.haritt.com';
  // Haritt Albums: other clients' albums live at albums.haritt.com/<slug>/ and share this code (G.slug set in their data.js).
  const MB_MIN = .36, MB_MAX = 36, mbW = new Map(); // face width each suggestion is based on // "Is this you too?": only fairly likely photos, best 36
  const SLUG = G.slug || '', Q = SLUG ? `?a=${SLUG}` : '', SH = SLUG ? '../photos/' : '';
  const VID = 'https://video.haritt.com';
  let vidSet = new Set();
  fetch(`${VID}/v/index.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { if (j?.ids) vidSet = new Set(j.ids); }).catch(() => {});
  const BEST = 16;
  const bucket = px => [1280, 1920, 2560].find(b => b >= px) || 2560;
  const img = (id, w, h) => `${EDGE}/img/${id}/w${w}${h ? '-h' + h : ''}${Q}`;
  const direct = (id, w) => `https://lh3.googleusercontent.com/d/${id}=w${w}`;
  const big = id => { const w = bucket(innerWidth * DPR), h = bucket(innerHeight * DPR); return img(id, w, h); };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dur = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const isHeic = it => /\.hei[cf]$/i.test(it.n);
  const fileName = it => `${(G.couple || 'Album').replace(/\W+/g, '-')}-${it.occ.name.replace(/\W+/g, '-')}-${String(it.occ.items.indexOf(it) + 1).padStart(3, '0')}.${isHeic(it) ? 'jpg' : (it.n.split('.').pop() || 'jpg').toLowerCase()}`;
  // iPhone HEIC photos don't open on Windows: download Google's JPEG copy of them instead of the original.
  const dlUrl = it => isHeic(it) ? img(it.id, 4096) : `${EDGE}/dl/${it.id}?name=${encodeURIComponent(fileName(it))}${SLUG ? '&a=' + SLUG : ''}`;
  const DESK = matchMedia('(hover:hover) and (pointer:fine)').matches;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  let sort = {}, arcOn = false, items = [], clusters = [], people = [], hero = [], mock = false, faces = null, coverId = G.cover, art = null;
  const ARTON = window.GALLERY_ART_PREVIEW || G.artLive;
  const artUrl = f => `art/${f}?v=${art.v}`;
  const occs = G.occasions.map(o => ({ ...o, items: [] }));

  // ---------- Data ----------
  document.addEventListener('contextmenu', e => { if (e.target.closest('.tile, .maybe-row')) e.preventDefault(); });
  let guests = [], guestKeys = [], nameCtx = null, rvData = null, arcMetaP = null;
  const arcMeta = () => arcMetaP || (arcMetaP = fetch('arc.json', { cache: 'no-cache' }).then(r => r.json()).then(m => { m.byImg = new Map(); m.faces.forEach((f, j) => { const id = m.ids[f[0]]; if (!m.byImg.has(id)) m.byImg.set(id, []); m.byImg.get(id).push(j); }); return m; }));
  async function load() {
    try {
      const r = await fetch('index.json', { cache: 'no-cache' });
      if (!r.ok) throw 0;
      const d = await r.json();
      if (!d.items?.length) throw 0;
      items = d.items.map((it, i) => ({ ...it, i, r: it.w && it.h ? +(it.w / it.h).toFixed(3) : 1.333 }));
      const [gn, bn] = (G.couple || '').split(/\s*&\s*/);
      arcOn = !!d.arc && (!!G.arcLive || /[?&]arc=1/.test(location.search)); clusters = (d.people || []).map(c => new Set(c.items));
      people = SLUG ? [] : d.couple ? [{ ...d.couple.groom, name: gn }, { ...d.couple.bride, name: bn }, { ...d.couple.both, name: 'Together' }].filter(p => p.items.length) : (d.people || []);
      hero = (d.hero || []).filter(Boolean); coverId = coverId || d.cover;
    } catch { mock = true; makeMock(); }
    sort = {}; guests = [];
    const BROKEN = new Set(['1oHh7iiyRPMl1HxZc51G4opQ6pJF1P3Zf', '1Ygeil8l-i8hZ7G992Vj43_Gvuure0fBS', '16zVZ69oqJ1T366vfqeL4rk3UAkvIPyOk', '1SjIsYgGQKkGsD2TKH-7P0x43h07ZX5Wv', '1w5z9ZYB6rc2sIfN58f4UJJPK2avrCyIy']);
    if (!mock) {
      sort = await fetch(`${EDGE}/sort${Q}`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
      items.forEach(it => { it.pick = sort[it.id]; it.hide = BROKEN.has(it.id) || it.pick === 'hide' || (!it.pick && it.nsfw) || /\.png$|screen[_ -]?shot|screen[_ -]?record/i.test(it.n); });
      fillTimes(items);
      occs.forEach(o => { if (sort[`on:${o.id}`]) o.name = sort[`on:${o.id}`]; });
      items.forEach(it => { if (!it.pick && it.t && (G.skip || []).some(([a, b]) => it.t >= a && it.t < b)) it.hide = true; });
    }
    items.forEach(it => {
      if (it.hide) return;
      const o = (it.pick && occs.find(o => o.id === it.pick)) || occs.find(o => it.t && o.from && it.t >= o.from && it.t < o.to) || (it.g && occs.find(o => o.id === it.g)) || more();
      o.items.push(it); it.occ = o;
    });
    if (!mock && ARTON) art = await fetch('art/art.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (art?.faces?.length) {
      const by = Object.fromEntries(art.faces.map(f => [f.key, f])), keys = ['groom', 'bride', 'both'];
      people.forEach((p, k) => { const f = by[keys[k]]; if (f) p.art = f.img; });
      art.faces.filter(f => !keys.includes(f.key)).forEach(f => people.push({ items: f.items, art: f.img, name: sort[`pn:a${f.key}`] || f.name || '', fam: !!f.fam || !f.name, key: `a${f.key}` }));
    }
    // Family faces checked by the owner (photos/review/): AI list, minus faces he removed, plus faces he added.
    const rv = rvData = mock ? null : await fetch('review.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (rv?.people) {
      const pos = new Map(items.map(it => [it.id, it.i]));
      const pick = p => { const have = new Set(p.rows.map(r => r[0])), add = Object.keys(sort).filter(k => k.startsWith(`pp:${p.key}:`) && sort[k] === 'yes').map(k => k.slice(p.key.length + 4)).filter(id => !have.has(id));
        return p.rows.filter(r => { const o = sort[`pp:${p.key}:${r[0]}`]; return o ? o === 'yes' : !!r[2]; }).map(r => r[0]).concat(add).map(id => pos.get(id)).filter(i => i != null); };
      const unsure = p => p.rows.filter(r => !r[2] && r[1] >= MB_MIN && !sort[`pp:${p.key}:${r[0]}`] && (mbW.set(`${p.key}:${r[0]}`, r[5]), 1)).sort((a, c) => c[1] - a[1]).map(r => pos.get(r[0])).filter(i => i != null && !items[i].hide).slice(0, MB_MAX);
      for (const p of rv.people) {
        if (sort[`pn:${p.key}`]) p.name = sort[`pn:${p.key}`];
        const L = pick(p);
        if (p.guest) { guestKeys.push({ seeds: p.seeds, key: p.key }); const no = new Set(p.rows.filter(r => sort[`pp:${p.key}:${r[0]}`] === 'no').map(r => pos.get(r[0]))); if (p.rows.some(r => sort[`pp:${p.key}:${r[0]}`])) guests.push({ seeds: p.seeds, yes: L, no, key: p.key }); }
        // Same person as an older unnamed "Family" face? One face only: the checked list wins.
        const S = new Set(L); let m = -1, mo = .75;
        people.forEach((x, k) => { if (!x.art || !x.fam || x.checked || !L.length) return; const o = x.items.filter(i => S.has(i)).length / Math.min(x.items.length, L.length); if (o >= mo) { mo = o; m = k; } });
        if (p.guest) {
          if (m >= 0) Object.assign(people[m], { items: L, maybe: unsure(p), checked: 1, key: p.key }, sort[`pn:${p.key}`] ? { name: p.name } : {});
          // Guests the owner named show in the face row too.
          else if (sort[`pn:${p.key}`] && L.length) { const b = p.rows.filter(r => (r[2] || sort[`pp:${p.key}:${r[0]}`] === 'yes') && pos.has(r[0]) && sort[`pp:${p.key}:${r[0]}`] !== 'no' && r[5] < 1).sort((a, c) => c[1] - a[1]).slice(0, 25).sort((a, c) => c[5] * c[6] - a[5] * a[6])[0]; if (b) people.push({ items: L, maybe: unsure(p), name: p.name, key: p.key, fam: true, rep: [pos.get(b[0]), b[3], b[4], b[5], b[6]] }); }
          continue;
        }
        if (m >= 0 && !people[m].name && p.key !== 'pulkit' && p.key !== 'varsha') people.splice(m, 1);
        if (p.key === 'pulkit' && people[0]) { people[0].items = L; people[0].maybe = unsure(p); }
        else if (p.key === 'varsha' && people[1]) { people[1].items = L; people[1].maybe = unsure(p); }
        else if (L.length) { const b = p.rows.filter(r => r[2] && pos.has(r[0])).sort((a, c) => c[1] - a[1]).slice(0, 25).sort((a, c) => c[5] * c[6] - a[5] * a[6])[0]; if (b) people.push({ items: L, maybe: unsure(p), name: p.name, key: p.key, fam: !p.main, rep: [pos.get(b[0]), b[3], b[4], b[5], b[6]] }); }
      }
      const tg = people.find(p => p.name === 'Together');
      if (tg && people[0] && people[1]) { const s2 = new Set(people[1].items); tg.items = people[0].items.filter(i => s2.has(i)); }
    }
    // Faces guests named themselves (approved by the owner).
    if (!mock) { const named = await fetch(EDGE + '/people' + Q, { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(() => []); const NX = G.slug ? {} : await fetch('named.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({})); const pos = new Map(items.map(it => [it.id, it.i]));
      for (const v of named) { const L = [...new Set([...v.ids, ...(NX[v.name] || [])])].map(id => pos.get(id)).filter(i => i != null), fi = pos.get(v.face?.[0]); if (!L.length || fi == null) continue; const same = people.find(p => p.name && p.name.toLowerCase() === String(v.name).toLowerCase()); if (same) { const S = new Set(same.items); L.forEach(i => S.has(i) || same.items.push(i)); continue; } people.push({ items: L, name: v.name, key: v.v, fam: true, guestNamed: 1, rep: [fi, ...v.face.slice(1)] }); } }
    people.forEach(p => p.items = p.items.filter(i => !items[i]?.hide));
    occs.forEach(o => o.best = pickBest(o));
  }
  // Photos without a camera time (edited/forwarded): borrow the time of the nearest IMG_#### shot from the same phone.
  function fillTimes(list) {
    const num = it => { const m = /^(IMG|DSC|PXL|VID)[_-]?(\d{3,})/i.exec(it.n); return m ? [m[1].toUpperCase(), +m[2]] : null; };
    const known = list.filter(it => it.t && num(it)).map(it => [...num(it), it.t]);
    list.forEach(it => {
      if (it.t) return;
      const k = num(it); if (!k) return;
      let best = null, bd = 40;
      for (const [p, n, t] of known) if (p === k[0] && Math.abs(n - k[1]) < bd) { bd = Math.abs(n - k[1]); best = t; }
      if (best) it.t = best;
    });
  }
  let moreOcc = null;
  const more = () => moreOcc || (occs.push(moreOcc = { id: 'more', name: 'More moments', line: 'Everything else worth remembering', items: [], tone: [30, 40] }), moreOcc);

  // Best moments: sharp photos with clear faces, never two from the same few seconds.
  function pickBest(o) {
    const pics = o.items.filter(i => i.k === 'p');
    if (pics.length <= BEST + 4) return pics;
    const qs = pics.map(p => p.q || 0).sort((a, b) => a - b), qMax = qs[Math.floor(qs.length * .95)] || 1;
    const score = p => p.ph ? rnd() : Math.min(1, (p.q || 0) / qMax) * (1 + Math.min(p.fc || 0, 6) * .12 + (p.fs || 0) * 2.5);
    const ranked = pics.map(p => [score(p), p]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const out = [], sec = t => t ? Date.parse(t + 'Z') / 1000 : null;
    for (const p of ranked) {
      if (out.length >= BEST) break;
      const s = sec(p.t);
      if (s && out.some(q => q.t && Math.abs(sec(q.t) - s) < 25)) continue;
      out.push(p);
    }
    return out.sort((a, b) => a.i - b.i);
  }

  function makeMock() {
    const counts = { haldi: [64, 5], bhaat: [22, 1], lagan: [29, 2], wedding: [74, 5], sangeet: [52, 6] };
    occs.forEach(o => {
      const [np, nv] = counts[o.id] || [10, 1];
      for (let k = 0; k < np + nv; k++) {
        const v = k < nv, r = v ? (rnd() < .6 ? .5625 : 1.778) : (rnd() < .66 ? .75 : rnd() < .85 ? 1.333 : 1);
        items.push({ id: `${o.id}-${k}`, k: v ? 'v' : 'p', n: `${o.name}-${k + 1}.jpg`, r, d: v ? Math.round(15 + rnd() * 90) : 0, f: o.name,
          ph: { h: o.tone[0] + Math.round(rnd() * 24 - 12), s: o.tone[1], x: Math.round(rnd() * 80 + 10), y: Math.round(rnd() * 60 + 10) } });
      }
    });
    items.forEach((it, i) => it.i = i);
    for (let p = 0; p < 14; p++) {
      const set = items.filter(() => rnd() < .06 + (p < 3 ? .12 : 0)).map(it => it.i);
      people.push({ items: set, ph: { h: 20 + Math.round(rnd() * 20), s: 40, x: 50, y: 40 } });
    }
    people.sort((a, b) => b.items.length - a.items.length);
  }

  const phStyle = p => `--h:${p.h};--s:${p.s};--x:${p.x}%;--y:${p.y}%`;
  const bgOf = (it, w) => it.ph ? phStyle(it.ph) : `background-image:url('${img(it.id, w)}'),url('${direct(it.id, w)}')`;

  // ---------- Favourites ----------
  const FKEY = 'pv-favourites';
  const favs = new Set(JSON.parse(localStorage.getItem(FKEY) || '[]'));
  function toggleFav(it) {
    favs.has(it.id) ? favs.delete(it.id) : favs.add(it.id);
    localStorage.setItem(FKEY, JSON.stringify([...favs]));
    $$(`.tile[data-i="${it.i}"]`).forEach(t => t.classList.toggle('is-fav', favs.has(it.id)));
    syncFavPill(true);
    if (!V.hidden && list[idx] === it) syncFavBtn();
    if (view === 'favs') { if (favs.size) { const y = scrollY; showSet(favSet(), 'favs', undefined, undefined, true); requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' })); } else clearFound(); }
  }
  const favSet = () => new Set(items.filter(i => favs.has(i.id)).map(i => i.i));
  function syncFavPill(bump) {
    const n = items.filter(i => favs.has(i.id)).length, p = $('#fav-pill');
    p.hidden = !n || view === 'favs'; body.classList.toggle('has-fav', !p.hidden); $('#fav-count').textContent = n;
    if (bump && n) { p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  }

  // ---------- Render ----------
  function tile(it) {
    const inner = it.ph ? `<span class="ph" style="${phStyle(it.ph)}"></span>`
      : `<img src="${img(it.id, 640)}"${it.fy != null ? ` style="object-position:50% ${Math.max(0, Math.min(100, it.fy - 8))}%"` : ''} alt="" loading="lazy" decoding="async" onload="this.classList.add('in')" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${direct(it.id, 640)}'}else if(this.dataset.f==1){this.dataset.f=2;this.src='${img(it.id, 1280)}'}else{this.closest('.tile').classList.add('nothumb')}">`;
    const badge = it.k === 'v' ? `<span class="badge"><svg><use href="#i-play"/></svg></span>${it.d ? `<span class="dur">${dur(it.d)}</span>` : ''}` : `<span class="fav" aria-hidden="true"><svg><use href="#i-heart"/></svg></span>`;
    return `<button class="tile${it.k === 'v' ? ' v' : ''}${it.more && g_stack ? ' stack' : ''}${favs.has(it.id) ? ' is-fav' : ''}" type="button" style="--r:${it.r}" data-i="${it.i}" aria-label="${it.k === 'v' ? 'Play video' : 'Open photo'} from ${esc(it.occ.name)}">${inner}${badge}${it.more && g_stack ? `<span class="more"><i></i>${it.more + 1}</span>` : ''}${it.k === 'p' ? '<span class="tick" aria-hidden="true"><svg><use href="#i-check"/></svg></span>' : ''}</button>`;
  }
  const coverOf = o => items.find(it => it.id === o.cover) || o.best.find(it => it.r > 1.2) || o.best[0] || o.items[0];
  const countLine = o => { const p = o.items.filter(i => i.k === 'p').length, v = o.items.length - p; return [p && plural(p, 'photo'), v && plural(v, 'video')].filter(Boolean).join(' · '); };

  function render() {
    const list = occs.filter(o => o.items.length);
    const shown = items.filter(i => !i.hide), photos = shown.filter(i => i.k === 'p').length, vids = shown.length - photos;
    $('#cover-date').textContent = [G.date, G.place].filter(Boolean).join(' · ');
    $('#cel-sub').textContent = `${plural(photos, 'photo')}${vids ? ` and ${plural(vids, 'video')}` : ''} across ${list.length === 1 ? 'the day' : list.length + ' celebrations'}.`;

    const c = items.find(it => it.id === coverId) || coverOf(occs.find(o => o.id === 'wedding') || list[0]);
    const cov = $('#cover');
    if (art?.cover && G.coverArt !== false) {
      // Album cover: a few designed pages that slowly melt into each other.
      const sl = art.cover.slides?.length ? art.cover.slides : [art.cover];
      cov.classList.add('art');
      cov.innerHTML = sl.map((c, k) => `<picture class="cs${k ? '' : ' on'}"><source media="(max-aspect-ratio: 4/5)" srcset="${artUrl(c.m)}"><img src="${artUrl(c.d)}" alt="${k ? '' : esc(G.couple || '')}" ${k ? 'loading="lazy"' : ''} onload="this.classList.add('in')"></picture>`).join('');
      const im = cov.querySelector('img'); im.complete ? ready() : im.addEventListener('load', ready);
      if (sl.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        let k = 0; const ps = cov.querySelectorAll('.cs');
        setInterval(() => { if (document.hidden) return; ps[k].classList.remove('on'); k = (k + 1) % ps.length; ps[k].querySelector('img').classList.add('in'); ps[k].classList.add('on'); }, 7000);
      }
    }
    else if (c.ph) { cov.classList.add('ph'); cov.setAttribute('style', phStyle({ ...c.ph, s: 45 })); ready(); }
    else if (hero.length > 1 && !G.cover) film(cov);
    else { const pre = new Image(); pre.onload = pre.onerror = ready; pre.src = big(c.id); cov.style.backgroundImage = `url("${pre.src}"),url("${direct(c.id, 1920)}")`; }
    setTimeout(ready, 2500);

    $('#chapters').innerHTML = list.filter(o => o.id !== 'more' || list.length < 7).map(o => { const cv = coverOf(o); return `
      <a class="chapter" href="#${o.id}"${o.theme ? ` style="--deep:${o.theme.deep};--acc:${o.theme.acc};--tint:${o.theme.tint}"` : ''}><span class="bg${cv.ph ? ' ph' : ''}" style="${art?.occ?.[o.id] ? `background-image:url('${artUrl(art.occ[o.id].card)}')` : bgOf(cv, 640)}"></span>
      <span class="chapter-t"><b>${esc(o.name)}</b><small>${countLine(o)}</small></span></a>`; }).join('');

    $('#occ-track').innerHTML = '<span class="occ-ink" aria-hidden="true"></span>' + list.map(o => `<a class="occ" href="#${o.id}" data-id="${o.id}"${o.theme ? ` style="--deep:${o.theme.deep};--acc:${o.theme.acc};--tint:${o.theme.tint}"` : ''}>${esc(o.name)}<small data-c>${o.items.length}</small></a>`).join('');

    $('#sections').innerHTML = list.map(o => {
      const cv = coverOf(o), vids = o.items.filter(i => i.k === 'v'), pics = o.items.filter(i => i.k === 'p'), hasMore = pics.length > o.best.length;
      return `<section class="occasion" id="${o.id}" data-tab="${pics.length ? 'photos' : 'videos'}"${o.theme ? ` style="--deep:${o.theme.deep};--acc:${o.theme.acc};--tint:${o.theme.tint}"` : ''} aria-labelledby="h-${o.id}">
        <div class="banner"><div class="banner-in${art?.occ?.[o.id] ? ' art' : ''}"><span class="bg${cv.ph ? ' ph' : ''}" data-lz="${art?.occ?.[o.id] ? `--bd:url('${artUrl(art.occ[o.id].banner)}');--bm:url('${artUrl(art.occ[o.id].bannerM)}')` : bgOf(cv, 1920)}"></span>
          <div class="banner-t"><h2 id="h-${o.id}">${esc(o.name)}</h2><p>${esc(o.line || '')}</p>
          <div class="banner-btns">${pics.length ? `<button class="btn glass" type="button" data-show="${o.id}"><svg><use href="#i-play"/></svg>Slideshow</button><button class="btn glass" type="button" data-dl-occ="${o.id}"><svg><use href="#i-down"/></svg>Download</button>` : ''}</div></div></div></div>
        <div class="chapter-body">
          <div class="seg" role="tablist" aria-label="Show">
            ${pics.length ? `<button type="button" role="tab" data-tab="photos" aria-selected="true">Photos<small data-pc>${pics.length}</small></button>` : ''}
            ${vids.length ? `<button type="button" role="tab" data-tab="videos" aria-selected="${!pics.length}">Videos<small data-vc>${vids.length}</small></button>` : ''}
            ${hasMore ? `<button type="button" role="tab" data-tab="best" aria-selected="false"><span class="lg">Best moments</span><span class="sm">Best</span><small>${o.best.length}</small></button>` : ''}
            ${pics.length ? `<button type="button" class="sel-go" data-sel-go><svg><use href="#i-check"/></svg>Select</button>` : ''}
          </div>
          ${vids.length ? `<div class="vids-wrap"><div class="videos">${vids.map(tile).join('')}</div></div>` : ''}
          ${pics.length ? `
          <div class="best-wrap"><div class="grid">${hasMore ? o.best.map(tile).join('') : ''}</div>
            <div class="see-all"><button class="btn line" type="button" data-tab-go="photos">See all ${pics.length} photos</button></div></div>
          <div class="all-wrap" data-allwrap="${o.id}"><div class="grid" data-grid="${o.id}"></div></div>` : ''}
          <p class="occ-empty" hidden>No ${esc(o.name)} photos here.</p>
        </div></section>`;
    }).join(''); $$('#sections [data-lz]').forEach(el => lzIO.observe(el));

    // Family first (mom, dad, elder brother, bhabhi, bhua ji, then everyone else), friends after, unnamed faces last.
    const FR = (G.friends || []).map(f => f.toLowerCase()), fr = n => FR.indexOf(n.toLowerCase());
    const rank = p => { const n = p.name || ''; return !n ? 99 : /mom|mummy|mother/i.test(n) ? 0 : /dad|papa|father/i.test(n) ? 1 : /aman/i.test(n) ? 2 : /bhabhi/i.test(n) ? 3 : /bh?ua/i.test(n) ? 4 : fr(n) >= 0 ? 10 + fr(n) : 5; };
    const main0 = people.filter(p => p.name && !p.fam), fam = people.filter(p => !p.name || p.fam).sort((a, b) => rank(a) - rank(b) || (rank(a) === 5 ? b.items.length - a.items.length : 0));
    const tg = main0.find(p => p.name === 'Together'), main = tg && main0.length === 3 ? [main0.find(p => p !== tg), tg, main0.filter(p => p !== tg)[1]] : main0;
    $('#people').classList.toggle('few', main.length <= 3);
    const pStyle = p => {
      let st = '';
      if (p.art) st = `background-image:url('${artUrl(p.art)}')`;
      else if (p.ph) st = phStyle(p.ph);
      else {
        const [i, x, y, w, h] = p.rep, it = items[i], W = it.w, H = it.h;
        const side = Math.min(Math.max(w * W, h * H) * 1.8, W, H), cx = (x + w / 2) * W, cy = (y + h / 2) * H;
        const left = Math.max(0, Math.min(W - side, cx - side / 2)), top = Math.max(0, Math.min(H - side, cy - side / 2));
        st = `background-image:url('${img(it.id, 1280)}');background-size:${(W / side * 100).toFixed(1)}% auto;background-position:${(W === side ? 0 : left / (W - side) * 100).toFixed(1)}% ${(H === side ? 0 : top / (H - side) * 100).toFixed(1)}%`;
      }
      return st;
    };
    const personHTML = (p, k) => {
      const st = p.st = pStyle(p), np = p.items.filter(i => items[i] && items[i].k === 'p').length || p.items.length;
      return `<button class="person${p.name && !p.fam ? '' : ' fam'}${p.name === 'Together' ? ' duo' : ''}" type="button" data-person="${k}" aria-label="${p.name ? esc(p.name) : 'Family member'}, ${plural(np, 'photo')}"><span class="arch"><span class="ring${p.ph ? ' ph' : ''}" style="${st}"></span>${p.name === 'Together' ? '<i class="duo-badge"><svg><use href="#i-heart"/></svg></i>' : ''}</span><b>${p.name ? esc(p.name) : 'Family'}</b><small>${plural(np, 'photo')}</small></button>`;
    };
    // Grouped like a family album: the couple, then family, then friends. Long groups show 2 rows with "Show all".
    { const grp = (t, ps, cls) => ps.length ? `<div class="pg${cls ? ' ' + cls : ''}"><h4>${t}<small>${ps.length}</small></h4><div class="pg-row">${ps.map(p => personHTML(p, people.indexOf(p))).join('')}</div>${ps.length > 18 ? `<button type="button" class="pg-more" data-pg-more>Show all ${ps.length}</button>` : ''}</div>` : '';
      const friends = fam.filter(p => p.name && fr(p.name) >= 0), family = fam.filter(p => !friends.includes(p));
      $('#people').insertAdjacentHTML('beforeend', grp('The couple', main0, 'pg-c') + grp('Family', family) + grp('Friends', friends)); }
    { const fp = $('.fy2-people'); if (fp) fp.style.display = people.length ? '' : 'none'; }
    // Top stack: the couple's family first (groom, bride, groom's mom & dad, elder brother, bhabhi).
    const stack = $('#fy-stack'); if (stack) { const by = re => people.find(p => p.name && re.test(p.name)), fam6 = [people[0], people[1], by(/mom|mummy|maa\b|mother/i), by(/dad|papa|father/i), by(/aman/i), by(/bhabhi/i), by(/bh?ua/i)].filter((p, k, a) => p && a.indexOf(p) === k);
      stack.innerHTML = fam6.map(p => `<span style="${pStyle(p)}"></span>`).join(''); }
    syncFavPill();
  }

  // Cover film: the couple's portraits melting into each other, like the first page of a wedding album.
  function film(cov) {
    const ids = hero.filter(id => items.some(it => it.id === id && !it.hide));
    cov.classList.add('film');
    cov.innerHTML = ids.map((id, k) => `<span class="frame${k ? '' : ' on'}" style="background-image:url('${big(id)}'),url('${direct(id, 1920)}')"></span>`).join('');
    const pre = new Image(); pre.onload = pre.onerror = ready; pre.src = big(ids[0]);
    ids.slice(1).forEach(id => { const i = new Image(); i.src = big(id); });
    let k = 0; const frames = cov.querySelectorAll('.frame');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || frames.length < 2) return;
    setInterval(() => { if (document.hidden) return; frames[k].classList.remove('on'); k = (k + 1) % frames.length; frames[k].classList.add('on'); }, 5200);
  }
  function ready() { if (body.classList.contains('loading')) { body.classList.remove('loading'); fromHash(); } }

  // ---------- Helpers ----------
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2600); };
  let locks = 0, sy = 0;
  const lock = () => { if (!locks++) { sy = scrollY; const gw = innerWidth - document.documentElement.clientWidth; if (gw > 0) body.style.paddingRight = gw + 'px'; body.classList.add('locked'); } };
  const unlock = () => { if (locks && !--locks) { body.classList.remove('locked'); body.style.paddingRight = ''; scrollTo({ top: sy, behavior: 'instant' }); } };

  // Add tiles 40 at a time; the next batch loads when the end of the grid comes near the screen.
  // Near-identical shots taken seconds apart show as one photo (the sharpest) with a small "+N"; the viewer still has every one.
  function bursts(list) {
    const out = []; let grp = [], prev = 0;
    const flush = () => { if (!grp.length) return; const top = grp.reduce((a, b) => ((b.q || 0) > (a.q || 0) ? b : a)); top.more = grp.length - 1; top.grp = grp.length > 1 ? grp.slice() : null; out.push(top); grp = []; };
    list.forEach(it => { const t = it.t ? Date.parse(it.t) : 0; if (!t || !prev || t - prev > 5000) flush(); grp.push(it); prev = t; });
    flush(); return out;
  }
  let g_stack = false;
  function chunked(g, list, n = 40, stack = false) {
    let at = 0;
    const more = () => { g_stack = stack; g.insertAdjacentHTML('beforeend', list.slice(at, at + n).map(tile).join('')); g_stack = false; at += n; if (at < list.length) io.observe(g.lastElementChild); };
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); more(); } }), { rootMargin: '900px 0px' });
    more();
  }
  // Tap a stack: its photos spread out in place, right after it.
  function unstack(t) {
    const top = items[+t.dataset.i]; t.classList.remove('stack'); t.querySelector('.more')?.remove();
    const rest = (top.grp || []).filter(m => m !== top);
    t.insertAdjacentHTML('afterend', rest.map(tile).join(''));
    let n = t.nextElementSibling; rest.forEach((_, k) => { if (!n) return; n.classList.add('popin'); n.style.animationDelay = (k * 45) + 'ms'; n = n.nextElementSibling; });
    toast(rest.length + 1 + ' photos taken together');
  }
  function expand(id) {
    const o = occs.find(o => o.id === id), g = $(`[data-grid="${id}"]`);
    if (!g) return;
    if (!g.dataset.full) { g.dataset.full = 1; chunked(g, o.items.filter(i => i.k === 'p'), 40); /* every photo on its own: no stacks */ }
    return g;
  }

  // Every photo and video in one place, day by day.
  function showDays() {
    let box = $('#days');
    if (!box) {
      box = document.createElement('section'); box.id = 'days'; box.className = 'days'; $('#sections').prepend(box);
      const fmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
      const groups = dayGroups = new Map();
      for (const it of items) { if (it.hide || !it.occ) continue; const d = (it.t || it.occ.from || '').slice(0, 10) || 'z'; if (!groups.has(d)) groups.set(d, []); groups.get(d).push(it); }
      box.innerHTML = `<div class="days-head"><h2>All photos</h2><p>Every moment, day by day</p><button class="btn line" type="button" data-days-close>Back to celebrations</button></div>` +
        [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, its]) => {
          its.sort((a, b) => (a.t || '').localeCompare(b.t || ''));
          const names = [...new Set(its.map(i => i.occ.name))].join(' · '), dt = d === 'z' ? null : new Date(d + 'T00:00:00Z');
          const [wd, ...rest] = dt ? fmt.format(dt).split(', ') : ['More moments'];
          return `<div class="day"><div class="day-h"><span class="day-n">${dt ? dt.getUTCDate() : '✦'}</span><div><h3>${esc(dt ? wd : 'More moments')}</h3><p>${esc(dt ? rest.join(', ') + ' · ' + names : names)}</p></div><small>${its.length} ${its.length === 1 ? 'memory' : 'memories'}</small></div><div class="grid" data-day="${d}"></div></div>`;
        }).join('');
      box.querySelectorAll('[data-day]').forEach(g => chunked(g, groups.get(g.dataset.day)));
    }
    body.classList.add('days-on'); $$('.occ').forEach(l => l.classList.toggle('on', l.hasAttribute('data-days')));
    $('#occ-nav').scrollIntoView({ behavior: 'smooth' });
  }
  let dayGroups = new Map();
  function hideDays() { body.classList.remove('days-on'); $('[data-days]')?.classList.remove('on'); }

  function setTab(sec, t) {
    sec.dataset.tab = t;
    sec.querySelectorAll('.seg [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    if (t === 'all' || t === 'photos') expand(sec.id);
  }
  // Fill each section's full grid only when it comes near the screen (keeps the first load fast).
  // Section banners load only when the guest scrolls near them (first open stays light).
  const lzIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const el = e.target; el.style.cssText += ';' + el.dataset.lz; el.removeAttribute('data-lz'); lzIO.unobserve(el); } }), { rootMargin: '1200px 0px' });
  const lazyIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const s = e.target; if (s.dataset.tab === 'all' || s.dataset.tab === 'photos') expand(s.id); lazyIO.unobserve(s); } }), { rootMargin: '600px 0px' });

  // ---------- Filter views (person, selfie, favourites) ----------
  let filtered = null, view = null, viewLabel = '';
  function showSet(set, kind, face, who, keep) {
    view = kind; filtered = items.filter(it => set.has(it.i));
    occs.forEach(o => { const g = expand(o.id); if (g && g.children.length < o.items.filter(i => i.k === 'p').length) { g.innerHTML = o.items.filter(i => i.k === 'p').map(tile).join(''); } }); $$('.occasion').forEach(s => setTab(s, s.querySelector('[data-tab="photos"]') ? 'photos' : 'videos'));
    $$('.tile').forEach(t => t.classList.toggle('me', set.has(+t.dataset.i)));
    $('#sections').classList.add('filtering');
    occs.filter(o => o.items.length).forEach(o => {
      const sec = document.getElementById(o.id), n = o.items.filter(i => set.has(i.i)), np = n.filter(i => i.k === 'p').length, nv = n.length - np;
      sec.hidden = !n.length;
      const pc = sec.querySelector('[data-pc]'), vc = sec.querySelector('[data-vc]');
      if (pc) pc.textContent = np; if (vc) vc.textContent = nv;
      sec.querySelectorAll('.sub').forEach(s => { if (s.classList.contains('vids')) s.hidden = !nv; });
      const aw = sec.querySelector('.all-wrap'); if (aw) aw.hidden = !np;
      const tp = sec.querySelector('.seg [data-tab="photos"]'), tv = sec.querySelector('.seg [data-tab="videos"]'), tb = sec.querySelector('.seg [data-tab="best"]');
      if (tp) tp.hidden = !np; if (tv) tv.hidden = !nv; if (tb) tb.hidden = true;
      if (!np && nv) setTab(sec, 'videos');
      $(`.occ[data-id="${o.id}"] [data-c]`).textContent = n.length; $(`.occ[data-id="${o.id}"]`).hidden = !n.length;
    });
    const ff = $('#found-face');
    if (kind === 'favs') { ff.setAttribute('style', ''); ff.className = 'found-face heart'; ff.innerHTML = '<svg><use href="#i-heart"/></svg>'; }
    else { ff.innerHTML = ''; ff.className = 'found-face' + ((face || '').includes('--h') ? ' ph' : ''); ff.setAttribute('style', face || ''); }
    const n = filtered.length;
    $('#found-count').textContent = kind === 'favs' ? `Your favourites · ${n}` : `You are in ${n} ${n === 1 ? 'memory' : 'memories'}`;
    viewLabel = kind === 'favs' ? 'your favourites' : !who || who === 'You' ? 'photos of you' : who === 'Together' ? 'photos of the couple' : who === 'Family' ? 'their photos' : `${who}'s photos`;
    $('#found-split').textContent = occs.map(o => [o.name, o.items.filter(i => set.has(i.i)).length]).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(' · ');
    syncFavPill(); renderMine(set, kind, face, who, keep);
  }
  // "Your photos": one calm page with only the matched photos, grouped by celebration.
  function renderMine(set, kind, face, who, keep) {
    let box = $('#mine');
    if (!box) { box = document.createElement('section'); box.id = 'mine'; box.className = 'mine'; $('#sections').before(box); }
    const groups = occs.filter(o => o.items.length && o.id !== 'more').sort((x, y) => (x.from || 'z').localeCompare(y.from || 'z')).map(o => [o, o.items.filter(i => set.has(i.i))]).filter(g => g[1].length);
    const more = occs.find(o => o.id === 'more'); if (more) { const m = more.items.filter(i => set.has(i.i)); if (m.length) groups.push([more, m]); }
    const n = groups.reduce((a, g) => a + g[1].length, 0), nv = groups.reduce((a, g) => a + g[1].filter(i => i.k === 'v').length, 0);
    const title = kind === 'favs' ? 'Your favourites' : who === 'You' ? 'Your photos' : who === 'Together' ? G.couple : who === 'Family' ? 'Their photos' : who ? `${who}'s photos` : 'Your photos';
    const faceHTML = kind === 'favs' ? '<span class="mine-face heart"><svg><use href="#i-heart"/></svg></span>' : `<span class="mine-face${(face || '').includes('--h') ? ' ph' : ''}" style="${face || ''}"></span>`;
    box.innerHTML = `<div class="mine-head">
        <button class="mine-back" type="button" data-mine-close><svg><use href="#i-l"/></svg>Back to album</button>
        ${faceHTML}
        <h2>${esc(title)}</h2>
        <p>${plural(n - nv, 'photo')}${nv ? ` and ${plural(nv, 'video')}` : ''} · ${groups.length === 1 ? groups[0][0].name : `${groups.length} celebrations`}</p>
        ${kind !== 'favs' && nameCtx && !localStorage.getItem('pv-named:' + nmKey(nameCtx)) ? `<div class="mine-name" id="mine-name"><button type="button" class="mine-name-open" data-name-open>${nameCtx.other ? 'Know who this is? Add their name' : 'Add your name, so family can find you here'}</button></div>` : ''}
        <div class="mine-btns">${n - nv ? `<button class="btn gold" type="button" data-mine-play><svg><use href="#i-play"/></svg>Play slideshow</button><button class="btn line" type="button" data-mine-dl><svg><use href="#i-down"/></svg>Download all</button>` : ''}<button class="btn line" type="button" data-sel-go><svg><use href="#i-check"/></svg>Select</button>${kind !== 'favs' && arcOn && !mock && curP?.name !== 'Together' ? `<button class="btn line" type="button" data-mine-again><svg><use href="#i-face"/></svg>Check again</button>` : ''}</div><p class="mine-again-n" id="mine-again-n" hidden></p>
      </div>
      ${groups.length > 1 ? `<nav class="mine-chips" aria-label="Celebrations">${groups.map(([o, l]) => `<a href="#mine-${o.id}" data-mine-jump="${o.id}"${o.theme ? ` style="--acc:${o.theme.acc}"` : ''}>${esc(o.name)}<small>${l.length}</small></a>`).join('')}</nav>` : ''}
      ${groups.map(([o, l]) => `<div class="mine-occ" id="mine-${o.id}"${o.theme ? ` style="--acc:${o.theme.acc}"` : ''}><div class="mine-occ-h"><h3>${esc(o.name)}</h3><span>${l.length}</span></div><div class="grid" data-mine-grid="${o.id}"></div></div>`).join('')}`;
    groups.forEach(([o, l]) => chunked(box.querySelector(`[data-mine-grid="${o.id}"]`), l, 24));
    body.classList.add('mine-on'); $('#found').hidden = true;
    if (!keep) requestAnimationFrame(() => box.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  function clearFound() {
    filtered = null; view = null; $('#found').hidden = true; body.classList.remove('mine-on'); $('#mine')?.remove(); if ($('#maybe')) $('#maybe').hidden = true; $('#sections').classList.remove('filtering');
    $$('.person').forEach(p => p.classList.remove('on'));
    occs.filter(o => o.items.length).forEach(o => {
      const sec = document.getElementById(o.id);
      sec.hidden = false;
      sec.querySelectorAll('.sub').forEach(s => s.hidden = false);
      const aw = sec.querySelector('.all-wrap'); if (aw) aw.hidden = false;
      sec.querySelectorAll('.seg [data-tab]').forEach(t => t.hidden = false);
      const pc = sec.querySelector('[data-pc]'), vc = sec.querySelector('[data-vc]');
      if (pc) pc.textContent = o.items.filter(i => i.k === 'p').length; if (vc) vc.textContent = o.items.filter(i => i.k === 'v').length;
      $(`.occ[data-id="${o.id}"] [data-c]`).textContent = o.items.length; $(`.occ[data-id="${o.id}"]`).hidden = false;
    });
    syncFavPill();
  }

  // ---------- Viewer ----------
  const V = $('#viewer'), stage = $('#v-stage');
  let list = [], idx = 0, playing = false, playT = null, chromeT = null, musicOn = localStorage.getItem('pv-music') !== '0';
  const syncMusic = () => { const b = $('#v-music'); if (!b) return; b.hidden = !playing; b.setAttribute('aria-pressed', String(musicOn)); b.querySelector('span').textContent = musicOn ? 'Music on' : 'Music off'; };
  function slideHTML(it) {
    if (it.ph) return `<span class="ph" style="${phStyle(it.ph)};--r:${it.r}"></span>`;
    if (it.k === 'v') return vidSet.has(it.id)
      ? `<div class="vbox" style="--r:${it.r}"><video src="${VID}/v/${it.id}.mp4" poster="${img(it.id, 1280)}" playsinline autoplay preload="metadata"></video><div class="vbar"><button type="button" class="vpp" data-vpp aria-label="Play or pause"><svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button><span class="vt">0:00</span><div class="vrng" data-vrng><i></i><b></b><u></u></div><span class="vd">0:00</span><button type="button" class="vmu" data-vmu aria-label="Sound on or off"><svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 5V5L7 10H3zm13.5 2A4.5 4.5 0 0014 8v8a4.5 4.5 0 002.5-4z"/></svg></button></div></div>`
      : `<div class="vbox drive" style="--r:${it.r}"><iframe src="https://drive.google.com/file/d/${it.id}/preview" allow="autoplay; fullscreen" allowfullscreen title="Video"></iframe><i class="vblock" aria-hidden="true"></i></div>`;
    // Small copy shows at once (already cached from the grid), the sharp one fades in over it when ready.
    return `<div class="pic" style="--r:${it.r}"><img class="lo" src="${img(it.id, 640)}" alt=""><img class="hi" src="${big(it.id)}" alt="Photo from ${esc(it.occ.name)}" onload="this.classList.add('in')" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${direct(it.id, 1920)}'}"></div>`;
  }
  const syncFavBtn = () => { const it = list[idx], b = $('#v-fav'); b.hidden = it.k === 'v'; b.setAttribute('aria-pressed', favs.has(it.id)); b.querySelector('span').textContent = favs.has(it.id) ? 'Saved' : 'Favourite'; };
  function show(fade, dir) {
    zReset();
    const it = list[idx];
    const old = stage.querySelector('.v-slide:not(.out)');
    const s = document.createElement('div'); s.className = 'v-slide' + (fade ? ' out' : '') + (dir ? (dir > 0 ? ' from-r' : ' from-l') : ''); s.innerHTML = '<span class="v-spin"></span>' + slideHTML(it);
    stage.append(s);
    const done = () => { s.classList.remove('out', 'from-r', 'from-l'); if (old) { old.style.transition = ''; old.style.transform = ''; old.style.opacity = ''; old.classList.add('out'); if (dir) old.classList.add(dir > 0 ? 'to-l' : 'to-r'); old.querySelector('video')?.pause(); setTimeout(() => old.remove(), 700); } };
    const im = s.querySelector('img.lo');
    if (fade && im && !im.complete) { im.onload = done; im.addEventListener('error', done, { once: true }); } else requestAnimationFrame(() => requestAnimationFrame(done));
    if (!fade && !dir && old) old.remove();
    $('#v-meta').innerHTML = `<b>${esc(it.occ.name)}</b> ${idx + 1} of ${list.length}`;
    $('#v-dl').href = it.ph ? '#' : dlUrl(it);
    $('#v-dl span').textContent = it.k === 'v' ? 'Download video' : 'Download';
    $('#v-prev').disabled = idx === 0; $('#v-next').disabled = idx === list.length - 1;
    syncFavBtn(); renderFaces(it); syncPick();
    const nx = list[idx + 1]; if (nx && !nx.ph && nx.k === 'p') new Image().src = big(nx.id);
    if (!mock) history.replaceState(null, '', `#p=${it.id}`);
  }
  const go = (d, fade) => { const n = idx + d; if (n < 0 || n >= list.length) { if (playing) stop(); return false; } idx = n; show(fade, fade ? 0 : d); return true; };
  // Faces in this photo: named ones open that person's photos; any other face can be "me" or "someone I know".
  const iou = (a, b) => { const x = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])), y = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])); return x * y / (a[2] * a[3] + b[2] * b[3] - x * y || 1); };
  function faceOwner(it, box) {
    let best = -1, bo = .3;
    people.forEach((p, k) => {
      if (!p.name || p.name === 'Together' || !p.items.includes(it.i)) return;
      let b = null;
      if (k < 2 || p.key) { const key = k === 0 ? 'pulkit' : k === 1 ? 'varsha' : p.key, rp = rvData?.people?.find(x => x.key === key); const r = rp?.rows.find(r => r[0] === it.id && r[5] < 1); if (r) b = r.slice(3, 7); }
      if (p.rep && items[p.rep[0]] === it) b = p.rep.slice(1, 5);
      if (b) { const o = iou(b, box); if (o > bo) { bo = o; best = k; } }
    });
    return best;
  }
  const faceStyle = (it, f) => { const W = it.w || 4, H = it.h || 3, side = Math.min(Math.max(f[3] * W, f[4] * H) * 1.8, W, H), cx = (f[1] + f[3] / 2) * W, cy = (f[2] + f[4] / 2) * H, l = Math.max(0, Math.min(W - side, cx - side / 2)), t = Math.max(0, Math.min(H - side, cy - side / 2));
    return `background-image:url('${img(it.id, 640)}');background-size:${(W / side * 100).toFixed(1)}% auto;background-position:${(W === side ? 0 : l / (W - side) * 100).toFixed(1)}% ${(H === side ? 0 : t / (H - side) * 100).toFixed(1)}%`; };
  async function renderFaces(it) {
    const box = $('#v-faces'); if (!box) return; box.hidden = true; box.innerHTML = '';
    if (!arcOn || mock || it.k !== 'p' || it.ph) return;
    const m = await arcMeta().catch(() => null); if (!m || list[idx] !== it) return;
    const all = m.byImg.get(it.id) || [], mx = Math.max(0, ...all.map(j => m.faces[j][3]));
    const js = all.filter(j => { const f = m.faces[j]; return f[3] >= .02 && f[3] >= mx * .25 && f[5] >= .5 && f[1] > .005 && f[1] + f[3] < .995; }).sort((a, b) => m.faces[a][1] - m.faces[b][1]).slice(0, 10);
    if (!js.length) return;
    box.innerHTML = js.map(j => { const f = m.faces[j], k = faceOwner(it, f.slice(1, 5)), p = people[k];
      return `<button type="button" class="vf${p ? '' : ' new'}" data-vf="${j}"${p ? ` data-vp="${k}"` : ''} aria-label="${p ? esc(p.name) : 'Who is this?'}"><i style="${faceStyle(it, f)}"></i><span>${p ? esc(p.name) : 'Who?'}</span></button>`; }).join('') + `<div class="vf-ask" id="vf-ask" hidden>${vfAskHTML()}</div>`;
    box.hidden = false;
    // Faces with no name yet: compare with every named person's face (all their photos), so naming a face once
    // names the same face in the other photos too (e.g. a child named in one photo).
    if (box.querySelector('.vf.new')) { const D = await arcPrints().catch(() => null); if (!D || list[idx] !== it) return;
      box.querySelectorAll('.vf.new').forEach(b => { const j = +b.dataset.vf, k = guessOwner(D, it, j); if (k < 0) return; const p = people[k];
        b.classList.remove('new'); b.dataset.vp = k; b.setAttribute('aria-label', p.name); b.querySelector('span').textContent = p.name; }); }
  }
  // A named person's face print: their chosen face plus the most similar face in each of their photos.
  const centC = new Map();
  const cosJ = (D, j, c) => { let d = 0; for (let k = 0, o = j * 512; k < 512; k++) d += D.P[o + k] * c[k]; return d / D.norm[j]; };
  function personCent(D, p) {
    const ck = p.name + ':' + p.items.length; if (centC.has(ck)) return centC.get(ck);
    let c = null;
    { const m = D.meta, rb = p.rep ? p.rep.slice(1, 5) : [0, 0, 0, 0], cand = p.rep && items[p.rep[0]] ? m.byImg.get(items[p.rep[0]].id) || [] : [];
      let rj = -1, bo = .3; cand.forEach(j => { const o = iou(m.faces[j].slice(1, 5), rb); if (o > bo) { bo = o; rj = j; } });
      // No exact face for their picture (e.g. an older family face): take their surest checked face from the review list.
      const pk = p.key || (p === people[0] ? 'pulkit' : p === people[1] ? 'varsha' : null);
      if (rj < 0 && pk) { const rp = rvData?.people?.find(x => x.key === pk), S = new Set(p.items.map(i => items[i].id));
        for (const r of (rp?.rows || []).filter(r => r[2] && r[5] < 1 && S.has(r[0])).sort((a, b) => b[1] - a[1]).slice(0, 10)) {
          for (const j of m.byImg.get(r[0]) || []) if (iou(m.faces[j].slice(1, 5), r.slice(3, 7)) > .5) { rj = j; break; } if (rj >= 0) break; } }
      if (rj >= 0) { const r = new Float32Array(512); for (let k = 0; k < 512; k++) r[k] = D.P[rj * 512 + k] / D.norm[rj];
        const acc = Float32Array.from(r); let n = 1;
        for (const i of p.items.slice(0, 600)) { let bj = -1, bs = .45; for (const j of m.byImg.get(items[i].id) || []) { const v = cosJ(D, j, r); if (v > bs) { bs = v; bj = j; } }
          if (bj >= 0 && bj !== rj) { for (let k = 0; k < 512; k++) acc[k] += D.P[bj * 512 + k] / D.norm[bj]; n++; } }
        let q = 0; for (let k = 0; k < 512; k++) q += acc[k] * acc[k]; q = Math.sqrt(q) || 1; c = acc.map(v => v / q); } }
    centC.set(ck, c); return c;
  }
  function guessOwner(D, it, j) {
    let best = -1, bs = 0;
    people.forEach((p, k) => { if (!p.name || p.name === 'Together') return; const c = personCent(D, p); if (!c) return;
      const v = cosJ(D, j, c), need = p.items.includes(it.i) ? .4 : .52; if (v >= need && v > bs) { bs = v; best = k; } });
    // A face already named in this photo can't be someone else here too.
    if (best >= 0 && [...$('#v-faces').querySelectorAll('.vf:not(.new)')].some(b => +b.dataset.vp === best)) return -1;
    return best;
  }
  let vfJ = null;
  const vfAskHTML = () => `<b>Is this you?</b><button type="button" data-vf-me>Yes, this is me</button><button type="button" data-vf-other>No, someone else</button>${vfPick()}`;
  // "Or is it one of them?": the people already named in the album, one tap to say who it is.
  const vfPick = () => { const ps = people.map((p, k) => [p, k]).filter(([p]) => p.name && p.name !== 'Together' && p.st); if (!ps.length) return '';
    return `<div class="vf-pick"><span>Or is it one of them?</span><div class="vf-pick-row">${ps.map(([p, k]) => `<button type="button" data-vf-is="${k}"><i style="${p.st}"></i><span>${esc(p.name)}</span></button>`).join('')}</div></div>`; };
  // A guest says this face is someone already in the album: sent to the family to confirm, then it joins that person's photos.
  async function faceIs(k) {
    const it = list[idx], j = vfJ, p = people[k], ask = $('#vf-ask'); if (j == null || !p) return;
    try { const m = await arcMeta(), f = m.faces[j];
      const data = { name: p.name, ids: [it.id], face: [it.id, f[1], f[2], f[3], f[4]] }, key = localStorage.getItem('pv-sort-key');
      // The family owner (has the private key on this phone) adds it straight away; guests send it for the family to confirm.
      const r = await fetch(EDGE + (key ? '/name/owner' : '/name') + Q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(key ? { key, add: data } : data) }).then(r => r.json()).catch(() => ({}));
      if (!r.ok && key) { const g = await fetch(EDGE + '/name' + Q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(r => r.json()); if (!g.ok) throw new Error(g.error); ask.innerHTML = `<b>Thank you. This photo will show under ${esc(p.name)} once the family confirms.</b>`; return; }
      if (!r.ok) throw new Error(r.error);
      if (vPick && foundSet) { const i = it.i, same = (p.key || 'p:' + p.name) === mbKey;
        if (same && !foundSet.has(i)) { foundSet.add(i); mbSave([i], [i]); mbDirty = true; } else if (!same) mbSave([i], []);
        $(`#maybe-row .mb[data-mb="${i}"]`)?.remove(); mbAll = mbAll.filter(x => x !== i); maybeSet = maybeSet.filter(x => x !== i); if (!mbAll.length) $('#maybe').hidden = true; syncMaybe(); const vp = $('#v-pick'); if (vp) vp.hidden = true; }
      const chip = $('.vf.on'); if (chip) { chip.classList.remove('new', 'on'); chip.dataset.vp = k; chip.querySelector('span').textContent = p.name; }
      if (key) { if (!p.items.includes(it.i)) p.items.push(it.i); ask.innerHTML = `<b>Done. This photo is now in ${esc(p.name)}'s photos.</b>`; return; }
      ask.innerHTML = `<b>Thank you. This photo will show under ${esc(p.name)} once the family confirms.</b>`;
    } catch (er) { ask.innerHTML = `<b>${esc(er.message || 'Could not save. Check your internet.')}</b>`; }
  }
  async function faceFind(other) {
    const it = list[idx], j = vfJ, ask = $('#vf-ask'); if (j == null) return;
    ask.innerHTML = '<b>Finding photos…</b>';
    try {
      const [m, D] = await Promise.all([arcMeta(), arcPrints()]);
      const q = new Float32Array(512); for (let k = 0; k < 512; k++) q[k] = D.P[j * 512 + k] / D.norm[j];
      const { hit, maybe } = arcMatch(D, [q]); hit.add(it.i);
      const f = m.faces[j], st = faceStyle(it, f);
      close();
      nameCtx = { ids: [...hit].slice(0, 800).map(i => items[i].id), face: [it.id, f[1], f[2], f[3], f[4]], ...(other ? { other: 1 } : {}) };
      foundSet = hit; foundFace = st; $$('.person').forEach(x => x.classList.remove('on'));
      showSet(hit, 'me', st, other ? 'Family' : 'You');
      showMaybe(maybe.slice(0, 200).map(x => x[1]), other ? 'Are these them too?' : '');
    } catch (e) { console.error(e); ask.innerHTML = '<b>Could not load. Check your internet.</b>'; }
  }
  $('#v-faces')?.addEventListener('click', e => {
    const c = e.target.closest('[data-vf]');
    if (c) { if (c.dataset.vp) { const k = c.dataset.vp; close(); return $(`[data-person="${k}"]`)?.click(); } vfJ = +c.dataset.vf; $$('.vf').forEach(x => x.classList.toggle('on', x === c)); const ask = $('#vf-ask'); ask.innerHTML = vfAskHTML(); ask.hidden = false; return; }
    const vi = e.target.closest('[data-vf-is]'); if (vi) return faceIs(+vi.dataset.vfIs);
    if (e.target.closest('[data-vf-me]')) return faceFind(false);
    if (e.target.closest('[data-vf-other]')) return faceFind(true);
  });
  // Opened from "Are these you too?": a button to say yes/no for this photo.
  let vPick = false;
  const syncPick = () => { const b = $('#v-pick'); if (!b) return; b.hidden = !vPick; if (!vPick) return; const on = !!foundSet?.has(list[idx].i); b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? 'Added ✓' : 'Yes, add it'; };
  // Only photos guests may see: hidden ones (owner's hide list, screenshots) never open, even from an old link.
  const seen = i => !i.hide && !!i.occ;
  // Next/Prev stay inside what the guest opened from: that celebration's photos (or videos), that day, or their own view.
  function listFor(t) {
    const it = items[+t.dataset.i], g = t.parentElement;
    if (filtered) return filtered;
    if (g?.dataset.day) return dayGroups.get(g.dataset.day) || [it];
    const sec = t.closest('.occasion'), o = sec && occs.find(o => o.id === sec.id);
    if (o) return it.k === 'v' ? o.items.filter(i => i.k === 'v') : g?.closest('.best-wrap') ? o.best : o.items.filter(i => i.k === 'p');
    return null;
  }
  let openHash = '', retFocus = null, skipHashAt = 0;
  function open(it, from, fromLink) {
    if (!it || !seen(it)) return;
    const wasOpen = !V.hidden;
    vPick = !!(from && from.pick);
    list = (from || filtered || it.occ.items).filter(seen); if (!list.includes(it)) list = it.occ.items.filter(seen); idx = Math.max(0, list.indexOf(it));
    if (!wasOpen) { retFocus = document.activeElement; openHash = /^#p=/.test(location.hash) ? '' : location.hash; if (!mock && !fromLink) history.pushState({ pv: 1 }, '', `#p=${it.id}`); }
    V.hidden = false; V.classList.remove('ui-on'); if (vPick) V.classList.add('ui-on'); if (!wasOpen) lock(); stage.innerHTML = ''; show(false);
    if (matchMedia('(hover:none)').matches && !localStorage.getItem('pv-tap-tip')) { localStorage.setItem('pv-tap-tip', '1'); setTimeout(() => toast('Tap the photo to see faces and options'), 900); } $('[data-v-close]').focus({ preventScroll: true });
  }
  let mbDirty = false;
  function close(fromPop) { if (V.hidden) return; if (mbDirty) { mbDirty = false; setTimeout(() => showSet(foundSet, 'me', foundFace, foundWho || undefined), 0); } V.classList.remove('is-full'); pseudo = false; if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); stop(); V.hidden = true; stage.innerHTML = ''; unlock();
    if (!mock && !fromPop) { if (history.state?.pv) { skipHashAt = Date.now(); history.back(); } else history.replaceState(null, '', location.pathname + location.search + openHash); }
    retFocus?.focus?.({ preventScroll: true }); retFocus = null; }
  function play() {
    // Slideshow shows different moments: photos of the same pose (taken within 20 s, same number of people) count once, the clearest one.
    const distinct = l => { const out = []; let last = null; for (const it of l) { const t = it.t ? Date.parse(it.t) : 0; if (last && t && last.t0 && Math.abs(t - last.t0) < 20000 && Math.abs((it.fc || 0) - (last.it.fc || 0)) <= 1) { if ((it.q || 0) > (last.it.q || 0)) { out[out.length - 1] = it; last.it = it; } continue; } out.push(it); last = { it, t0: t }; } return out; };
    const cur0 = list[idx], pics = distinct(list.filter(i => i.k === 'p')); if (!pics.length) return toast('The slideshow plays photos. Videos play one by one.');
    if (cur0 && cur0.k === 'p' && !pics.includes(cur0)) { const k = pics.findIndex(p => Math.abs(Date.parse(p.t || 0) - Date.parse(cur0.t || 0)) < 20000); if (k >= 0) pics[k] = cur0; }
    const cur = list[idx]; list = pics; idx = Math.max(0, pics.indexOf(cur)); if (cur.k !== 'p') show(false); else $('#v-meta').innerHTML = `<b>${esc(list[idx].occ.name)}</b> ${idx + 1} of ${list.length}`;
    playing = true; V.classList.add('playing'); $('#v-play span').textContent = 'Pause'; tick(); hideChrome();
    if (musicOn) window.AlbumMusic?.start(); syncMusic();
  }
  function tick() {
    clearTimeout(playT); const bar = $('#v-progress i');
    bar.style.transition = 'none'; bar.style.width = '0'; requestAnimationFrame(() => { bar.style.transition = 'width 2.8s linear'; bar.style.width = '100%'; });
    const nx = list[idx + 1]; if (nx) { const im = new Image(); im.src = big(nx.id); }
    playT = setTimeout(() => { if (go(1, true)) tick(); }, 2800);
  }
  function stop() { window.AlbumMusic?.stop(); playing = false; syncMusic(); clearTimeout(playT); clearTimeout(chromeT); V.classList.remove('playing', 'chrome-off'); $('#v-play span').textContent = 'Slideshow'; }
  function hideChrome() { clearTimeout(chromeT); V.classList.remove('chrome-off'); if (playing) chromeT = setTimeout(() => V.classList.add('chrome-off'), 2500); }

  // ---------- Download all (zip on the device, or a link by email) ----------
  const D = $('#dl');
  let dlSet = [], dlLabel = '', dlLink = '';
  const dstep = s => D.querySelectorAll('[data-dstep]').forEach(el => el.hidden = el.dataset.dstep !== s);
  function openDl(set, label, link, fromMail) {
    if (!fromMail && set.filter(i => i.k === 'p').length <= 1) return saveFew(set.filter(i => i.k === 'p'));
    dlSet = set.filter(i => i.k === 'p'); dlLabel = label; dlLink = link;
    const n = dlSet.length, quick = n * SIZES.quick.each, orig = n * SIZES.original.each;
    $('#dl-title').textContent = fromMail ? 'Your photos are ready' : `Download ${plural(n, 'photo')}`;
    $('#dl-sub').textContent = fromMail ? `${plural(n, 'photo')}. Choose a size to start.` : `${label[0].toUpperCase() + label.slice(1)} · about ${inMb(quick)}. Videos download one by one from the viewer.`;
    $('#dl-quick small').textContent = `About ${inMb(quick)}. Sharp on phones, TV and WhatsApp`; $('#dl-original small').textContent = `About ${inMb(orig)}. Straight from the camera, not compressed`;
    $('#dl-mail').hidden = !!fromMail; $('#dl-sizes').hidden = !fromMail; $('#dl-mail .or').hidden = true; $('#dl-again').hidden = true; $('#dl-note').className = 'form-note'; $('#dl-note').textContent = 'We will email you a link. Tap it and choose a size to download.';
    dstep('ask'); if (D.hidden) { dlRet = document.activeElement; lock(); } D.hidden = false; setTimeout(() => D.querySelector('.sheet-x')?.focus({ preventScroll: true }), 60);
    // Opened from the email: carry on with a download that was cut short; a small set just starts with the originals.
    const go = fromMail && (resumeGet() || (orig < 60e6 && 'original')); if (go) setTimeout(() => zipNow(go), 400);
  }
  let dlRet = null;
  const closeDl = () => { if (D.hidden) return; D.hidden = true; unlock(); dlRet?.focus?.({ preventScroll: true }); dlRet = null; };
  const linkFor = (kind, val) => `${location.origin}${location.pathname}#zip=${kind}:${val}`;

  // Quick: a lighter copy made by Google, with the gold mark. Original: the camera file itself, byte for byte (so no mark).
  const SIZES = { quick: { r: 'w2560-h2560-l80', q: .82, each: 0.72e6 }, original: { r: 's0-rw', q: .95, each: 9.2e6 } };
  const inMb = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(5, Math.round(b / 1e7) * 10) + ' MB';
  // Older visits left a background worker that built the zip and broke when the browser stopped it. It is not used any more.
  navigator.serviceWorker?.getRegistrations?.().then(rs => rs.forEach(r => /\/sw\.js$/.test((r.active || r.waiting || r.installing)?.scriptURL || '') && r.unregister())).catch(() => {});
  const ZIPJS = new URL('save.js?v=3', document.currentScript.src).href;
  if (!mock) setTimeout(() => import(ZIPJS).then(m => m.tidy()).catch(() => {}), 9000);

  const missed = n => n ? ` ${plural(n, 'photo')} could not be added. Open ${n === 1 ? 'it' : 'them'} in the album to save ${n === 1 ? 'it' : 'them'} one by one.` : '';
  const resumeKey = 'pv-zip'; // which download was running, so opening the same link again carries on
  const resumeGet = () => { try { const r = JSON.parse(localStorage.getItem(resumeKey)); return r && r.link === dlLink && SIZES[r.size] ? r.size : null; } catch { return null; } };
  const resumeSet = size => { try { size ? localStorage.setItem(resumeKey, JSON.stringify({ link: dlLink, size })) : localStorage.removeItem(resumeKey); } catch {} };
  let zipBusy = false, zipUrl = '', zipName = '';
  const zipSave = () => { const a = document.createElement('a'); a.href = zipUrl; a.download = zipName; document.body.append(a); a.click(); a.remove(); };

  async function zipNow(size) {
    if (mock) { toast('Downloads start working once the real photos are in'); return; }
    if (zipBusy) { dstep('busy'); return; }
    zipBusy = true; resumeSet(size);
    const S = SIZES[size], set = dlSet, label = dlLabel, say = t => { $('#dl-progress').textContent = t; };
    const files = set.map(it => {
      const raw = size === 'original' && !isHeic(it); // iPhone HEIC files do not open on Windows: those become a full-size JPG
      return { key: `${it.id}.${size}`, raw, time: it.t, name: raw ? fileName(it) : fileName(it).replace(/\.\w+$/, '.jpg'),
        urls: raw ? [dlUrl(it)] : [`${EDGE}/img/${it.id}/${S.r}${Q}`, `https://lh3.googleusercontent.com/d/${it.id}=${S.r}`] };
    });
    dstep('busy'); say('Starting…'); $('#dl-bar').style.width = '2%';
    let t0 = 0, awake = null, release; const memo = new Map();
    const wake = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(w => zipBusy ? awake = w : w.release()).catch(() => {}); };
    wake(); document.addEventListener('visibilitychange', wake); // phones: keep the screen on
    navigator.locks?.request('album-zip', { mode: 'shared' }, () => new Promise(r => release = r)).catch(() => {}); // and keep a hidden tab running
    const onProgress = ({ done, total, had }) => {
      t0 ||= Date.now(); const now = done - had, left = now >= 12 ? (Date.now() - t0) / now * (total - done) / 1000 : 0;
      say(`Added ${done} of ${total} photos` + (left > 90 ? ` · about ${Math.round(left / 60)} min left` : left > 5 ? ' · about a minute left' : '')); $('#dl-bar').style.width = Math.max(2, done / total * 100) + '%';
    };
    try {
      const { buildZip } = await import(ZIPJS); let res, stuck = 0, last = -1;
      const cores = navigator.hardwareConcurrency || 4;
      while (!res) {
        try { t0 = 0; res = await buildZip(files, { quality: S.q, workers: DESK ? Math.max(2, Math.min(4, cores - 1)) : 2, each: DESK ? 4 : 2, bytes: files.length * S.each, memo, onProgress, lastTry: stuck >= 3 }); }
        catch (e) { // the internet dropped: finished photos are kept, so just go on when it is back
          if (e.message !== 'offline') throw e;
          stuck = e.done > last ? 0 : stuck + 1; last = e.done;
          say('The internet is slow right now. It will continue by itself.');
          await new Promise(r => { const t = setTimeout(r, 15e3); addEventListener('online', () => { clearTimeout(t); r(); }, { once: true }); });
        }
      }
      URL.revokeObjectURL(zipUrl); zipUrl = URL.createObjectURL(res.blob); zipName = `${G.couple || 'Album'}-${label}`.replace(/\W+/g, '-') + '.zip';
      resumeSet(null); zipSave(); setTimeout(() => import(ZIPJS).then(m => m.tidy(36e5)).catch(() => {}), 37e5);
      $('#done-title').textContent = 'Download complete'; $('#done-text').textContent = 'Your photos are in your Downloads folder.' + missed(res.missing); $('#dl-again').hidden = false; dstep('done');
    } catch (e) {
      console.warn('zip', e); dstep('ask'); $('#dl-title').textContent = e.message === 'room' ? 'Not enough space' : 'The download stopped'; $('#dl-sub').textContent = e.message === 'room' ? 'This window does not have enough space for the originals. Open the link in a normal (not private) window, or free some space. Quick download works here.' : 'The photos added so far are kept. Choose the same size to continue.'; if (e.message === 'room') resumeSet(null); $('#dl-sizes').hidden = false;
    } finally { zipBusy = false; document.removeEventListener('visibilitychange', wake); awake?.release().catch(() => {}); release?.(); }
  }

  async function sendMail(e) {
    e.preventDefault();
    const to = $('#dl-email').value.trim(), note = $('#dl-note'), btn = $('#dl-send');
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(to)) { note.className = 'form-note err'; note.textContent = 'Please enter a valid email address.'; $('#dl-email').focus(); return; }
    if (mock) { note.className = 'form-note'; note.textContent = 'Email links start working once the real photos are in.'; return; }
    btn.disabled = true; btn.querySelector('span').textContent = 'Sending…';
    try {
      const r = await fetch(`${EDGE}/mail${Q}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to, url: dlLink, count: dlSet.length, label: dlLabel, ok: !!$('#dl-ok')?.checked, ...(/#zip=ids:/.test(dlLink) ? { ids: dlSet.map(i => i.id) } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!d.ok) throw new Error(d.error || 'Could not send. Please try again.');
      $('#done-title').textContent = 'Check your email'; $('#done-text').textContent = `We sent the download link to ${to}. It can take a minute to arrive.`; dstep('done');
    } catch (err) { note.className = 'form-note err'; note.textContent = err.message; const sa = $('#dl-sizes'); if (sa.hidden) { sa.hidden = false; note.textContent += ' You can also download them here now.'; } }
    btn.disabled = false; btn.querySelector('span').textContent = 'Send';
  }

  // Jump to a celebration without smooth-scrolling through others (their grids grow as they pass, which moved the target).
  function jumpTo(id) {
    const el = document.getElementById(id); if (!el) return;
    const tg = el.querySelector('.banner') || el, y = () => tg.getBoundingClientRect().top + scrollY - ($('#occ-nav').offsetHeight || 60) - 14;
    history.replaceState(null, '', '#' + id);
    // Smooth scroll that re-aims every frame, so sections growing on the way can't push it off target.
    const y0 = scrollY, dist = Math.abs(y() - y0), dur = Math.min(1100, 450 + dist / 8), t0 = performance.now();
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    let after = 0;
    const step = now => { const t = Math.min(1, (now - t0) / dur); scrollTo({ top: y0 + (y() - y0) * ease(t), behavior: 'instant' });
      if (t < 1) return requestAnimationFrame(step);
      if (Math.abs(y() - scrollY) > 2) scrollTo({ top: y(), behavior: 'instant' }); if (++after < 30) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function fromHash() {
    const h = decodeURIComponent(location.hash);
    const p = h.match(/^#p=([-\w]+)/); if (p) { const it = items.find(i => i.id === p[1]); if (it && seen(it)) open(it, it.occ.items.filter(i => i.k === it.k), true); else { history.replaceState(null, '', location.pathname + location.search); toast('This photo is not in the album'); } return; }
    const oc = h.match(/^#([a-z0-9-]{2,30})$/); if (oc) { if (document.getElementById(oc[1])?.classList.contains('occasion')) jumpTo(oc[1]); return; }
    const z = h.match(/^#zip=(\w+):(.+)$/); if (!z) return;
    if (z[1] === 'occ') { const o = occs.find(o => o.id === z[2]); if (o) openDl(o.items, o.name + ' photos', location.href, true); }
    if (z[1] === 's' && /^[\w-]{6,40}$/.test(z[2])) fetch(`${EDGE}/zipset/${z[2]}${Q}`).then(r => r.ok ? r.json() : null).then(d => { const ids = new Set(d?.ids || []); const set = items.filter(i => ids.has(i.id) && seen(i)); if (set.length) openDl(set, d.label || 'your photos', location.href, true); else toast('This download link has expired. Open the album to choose photos again.'); }).catch(() => toast('Could not open the download. Check your internet.'));
    if (z[1] === 'ids') { const ids = new Set(z[2].split('.')); const set = items.filter(i => ids.has(i.id) && seen(i)); if (set.length) openDl(set, 'your photos', location.href, true); }
  }

  // ---------- Selfie search ----------
  const sheet = $('#sheet');
  const step = s => sheet.querySelectorAll('.step').forEach(el => el.hidden = el.dataset.step !== s);
  // The selfie button opens the front camera right here (no extra tap); gallery stays one tap away.
  let camS = null;
  const camStop = () => { camS?.getTracks().forEach(t => t.stop()); camS = null; };
  async function camStart() {
    if (!navigator.mediaDevices?.getUserMedia) return step('ask');
    step('cam');
    try { camS = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      if (sheet.hidden) return camStop(); const v = $('#cam-v'); v.srcObject = camS; await v.play().catch(() => {}); }
    catch { camStop(); step('ask'); }
  }
  function camShot() {
    const v = $('#cam-v'); if (!camS || !v.videoWidth) return;
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    camStop(); c.toBlob(b => b && search(b), 'image/jpeg', .92);
  }
  // Start loading the face models while the guest takes the selfie, so the check feels quick.
  let warmP = null;
  const warm = () => arcOn && !mock && (warmP ||= (async () => { if (!window.Arc) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = SH + 'arc.js?v=3'; sc.onload = ok; sc.onerror = no; document.head.append(sc); }); await Promise.all([Arc.load(f => warmF = f), arcPrints()]); })().catch(e => { warmP = null; throw e; }));
  let warmF = 0;
  // On a good connection, get the face check ready quietly once the album has loaded, so a selfie later takes seconds.
  const autoWarm = (n = 0) => { const c = navigator.connection; if (c && (c.saveData || !/4g/.test(c.effectiveType || '4g'))) return; if (!arcOn) return n < 3 && setTimeout(() => autoWarm(n + 1), 4000); warm()?.catch?.(() => {}); };
  addEventListener('load', () => setTimeout(autoWarm, 4000), { once: true });
  let shRet = null;
  const openSheet = () => { shRet = document.activeElement; sheet.hidden = false; lock(); setTimeout(() => sheet.querySelector('[data-close]')?.focus({ preventScroll: true }), 60); warm()?.catch?.(() => {}); camStart(); };
  const closeSheet = () => { camStop(); if (sheet.hidden) return; sheet.hidden = true; unlock(); shRet?.focus?.({ preventScroll: true }); shRet = null; };
  const note = (t, p) => { $('#scan-note').textContent = t; if (p != null) $('#scan-bar').style.width = p + '%'; };
  let api = null;
  async function faceApi() {
    if (api) return api;
    const base = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15';
    const fa = await import(`${base}/dist/face-api.esm.js`);
    await fa.tf.setBackend('webgl').catch(() => {}); await fa.tf.ready();
    await Promise.all([fa.nets.ssdMobilenetv1.loadFromUri(`${base}/model`), fa.nets.faceLandmark68Net.loadFromUri(`${base}/model`), fa.nets.faceRecognitionNet.loadFromUri(`${base}/model`)]);
    return api = fa;
  }
  const decode = b64 => { const b = atob(b64), a = new Float32Array(b.length); for (let i = 0; i < b.length; i++) a[i] = ((b.charCodeAt(i) << 24) >> 24) / 400; return a; };
  const none = (t, x) => { $('#none-title').textContent = t; $('#none-text').textContent = x; step('none'); };
  async function search(file) {
    camStop(); const url = URL.createObjectURL(file);
    $('#selfie').src = url; step('scan'); note('Getting ready…', 8);
    const faceStyle = `background-image:url('${url}');background-size:cover;background-position:center 35%`;
    if (mock) {
      let p = 8; const t = setInterval(() => { p += 4; note(`Checking ${Math.round(items.length * p / 100)} of ${items.length} photos`, p); if (p >= 100) { clearInterval(t); closeSheet(); showSet(new Set(people[0].items), 'me', faceStyle); } }, 60);
      return;
    }
    if (arcOn) return arcSearch(faceStyle);
    try {
      const [fa, fj] = await Promise.all([faceApi(), faces || fetch('faces.json').then(r => r.json()).then(j => faces = j)]);
      note('Reading your face…', 55);
      const im = $('#selfie'); await im.decode();
      const me = await fa.detectSingleFace(im, new fa.SsdMobilenetv1Options({ minConfidence: .4 })).withFaceLandmarks().withFaceDescriptor();
      if (!me) return none("We couldn't see a face", 'Try again in good light, looking straight at the camera.');
      // Front cameras can save a mirrored selfie; check the flipped face too.
      const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const cx = cv.getContext('2d'); cx.translate(cv.width, 0); cx.scale(-1, 1); cx.drawImage(im, 0, 0);
      let me2 = null; try { me2 = await fa.detectSingleFace(cv, new fa.SsdMobilenetv1Options({ minConfidence: .4 })).withFaceLandmarks().withFaceDescriptor(); } catch {}
      const probes = [me.descriptor, me2?.descriptor].filter(Boolean);
      note(`Checking ${items.length} photos…`, 80);
      const pos = new Map(items.map(it => [it.id, it.i])), hit = new Set(), sure = new Set();
      for (const [id, fl] of Object.entries(fj.byId)) {
        if (!pos.has(id)) continue;
        let best = 9; for (const f of fl) { const d = decode(f[4]); for (const q of probes) { let s = 0; for (let k = 0; k < 128; k++) s += (d[k] - q[k]) ** 2; best = Math.min(best, Math.sqrt(s)); } }
        if (best < .53) hit.add(pos.get(id)); if (best < .46) sure.add(pos.get(id));
      }
      // A selfie looks different from event photos, so direct matches find only part of someone's photos.
      // The photos were already grouped by person; join the group that most of the surest matches belong to.
      const seed = sure.size >= 3 ? sure : hit;
      let bc = null, bn = 0; clusters.forEach(c => { let n = 0; seed.forEach(i => c.has(i) && n++); if (n > bn) { bn = n; bc = c; } });
      if (bc && bn >= Math.max(3, seed.size * .3)) bc.forEach(i => { if (!items[i]?.hide) hit.add(i); });
      note('Done', 100);
      if (!hit.size) return none('No photos found yet', 'Try a clearer selfie, or tap your face in the list instead.');
      closeSheet(); showSet(hit, 'me', faceStyle);
    } catch (e) { console.error(e); none('Something went wrong', 'Check your internet and try again.'); }
  }

  // ---------- Selfie search with ArcFace prints (same model as the photo index) ----------
  let arcData = null, maybeSet = [], foundSet = null, foundFace = '', foundWho = '', mbKey = 'me', mbAll = [], mbTitle = '', curP = null, lastPrints = null;
  // Maybe-row answers are remembered on this phone: a photo once answered is never asked again, and "yes" photos come back next time.
  const MBK = 'pv-mb' + (SLUG ? ':' + SLUG : ''), MB_PAGE = 12;
  const mbLoad = () => { try { const m = JSON.parse(localStorage.getItem(MBK)); if (m && m.seen) return m; } catch {} return { seen: [], yes: {} }; };
  const mbSave = (shown, picked) => { const m = mbLoad(), s = new Set(m.seen); shown.forEach(i => s.add(items[i].id)); m.seen = [...s].slice(-4000); const y = new Set(m.yes[mbKey] || []); picked.forEach(i => y.add(items[i].id)); m.yes[mbKey] = [...y]; try { localStorage.setItem(MBK, JSON.stringify(m)); } catch {} };
  const mbYes = key => { const ids = new Set(mbLoad().yes[key] || []); return items.filter(it => ids.has(it.id) && !it.hide).map(it => it.i); };
  const SURE = .42;
  async function arcPrints() {
    if (arcData) return arcData;
    const [meta, bin] = await Promise.all([arcMeta(), fetch('arc.bin', { cache: 'no-cache' }).then(r => r.arrayBuffer())]);
    const P = new Int8Array(bin), n = meta.faces.length, norm = new Float32Array(n), pos = new Map(items.map(it => [it.id, it.i]));
    for (let j = 0; j < n; j++) { let m = 0; for (let k = 0; k < 512; k++) { const v = P[j * 512 + k]; m += v * v; } norm[j] = Math.sqrt(m) || 1; }
    return arcData = { meta, P, norm, n, item: Int32Array.from(meta.faces, f => pos.get(meta.ids[f[0]]) ?? -1) };
  }
  // Score every face against one person's prints (selfie, or a face in a photo): sure photos + maybe photos.
  function arcMatch(D, prints) {
    // 1) score every face against the selfie
    const sc = new Float32Array(D.n);
    for (let j = 0; j < D.n; j++) {
      let s = -1; for (const q of prints) { let d = 0; for (let k = 0, o = j * 512; k < 512; k++) d += D.P[o + k] * q[k]; s = Math.max(s, d / D.norm[j]); }
      sc[j] = s;
    }
    // 2) the surest matches form this person's average face; scoring against it finds the photos one selfie misses
    //    (side angles, other light) and drops look-alikes. Offline check: clear gap between ~0.45 and ~0.55 for both Pulkit and Varsha.
    let seeds = []; for (let j = 0; j < D.n; j++) if (sc[j] >= .5) seeds.push(j);
    if (seeds.length < 3) { seeds = []; for (let j = 0; j < D.n; j++) if (sc[j] >= SURE) seeds.push(j); }
    let cs = null;
    if (seeds.length >= 3) {
      const c = new Float32Array(512); for (const j of seeds) for (let k = 0, o = j * 512; k < 512; k++) c[k] += D.P[o + k] / D.norm[j];
      let m = 0; for (let k = 0; k < 512; k++) m += c[k] * c[k]; m = Math.sqrt(m) || 1;
      cs = new Float32Array(D.n); for (let j = 0; j < D.n; j++) { let d = 0; for (let k = 0, o = j * 512; k < 512; k++) d += D.P[o + k] * c[k]; cs[j] = d / m / D.norm[j]; }
    }
    const best = new Map(), sure = new Set();
    for (let j = 0; j < D.n; j++) {
      const i = D.item[j]; if (i < 0 || items[i].hide) continue;
      const ok = cs ? (cs[j] >= .55 || (sc[j] >= SURE && cs[j] >= .45)) : sc[j] >= SURE;
      const v = cs ? Math.max(cs[j], sc[j]) : sc[j];
      if (ok) sure.add(i);
      if (v > (best.get(i) ?? -1)) { best.set(i, v); mbW.set(`me:${items[i].id}`, D.meta.faces[j][3]); }
    }
    const hit = new Set(sure), maybe = [];
    // A guest checked by the owner (photos/review/): if the selfie is that guest, use the checked list.
    for (const g of guests) if (g.seeds.filter(j => sc[j] >= .5).length >= 2) { g.no.forEach(i => { hit.delete(i); best.delete(i); }); g.yes.forEach(i => { if (!items[i].hide) hit.add(i); }); }
    best.forEach((v, i) => { if (!hit.has(i) && v >= MB_MIN) maybe.push([v, i]); });
    maybe.sort((a, b) => b[0] - a[0]); maybe.length = Math.min(maybe.length, MB_MAX);
    return { sc, hit, maybe, cs };
  }
  async function arcSearch(faceStyle) {
    try {
      note('Getting ready…', 6 + Math.round(warmF * 54));
      const tk = setInterval(() => note('Getting ready…', 6 + Math.round(warmF * 54)), 200);
      try { await warm(); } finally { clearInterval(tk); }
      const D = await arcPrints();
      note('Reading your face…', 64);
      const im = $('#selfie'); await im.decode();
      const me = await Arc.selfie(im);
      if (!me) return none("We couldn't see a face", 'Try again in good light, looking straight at the camera.');
      note(`Checking ${items.length} photos…`, 82);
      const { sc, hit, maybe, cs } = arcMatch(D, me.prints); lastPrints = me.prints; curP = null;
      note('Done', 100);
      if (!hit.size && !maybe.length) return none('No photos found yet', 'Try a clearer selfie, or tap your face in the list instead.');
      closeSheet(); foundFace = faceStyle; foundWho = '';
      // Already a known person (People row)? Use the family-checked list, not a fresh guess.
      let who = null, bo = .6;
      if (hit.size >= 5) people.forEach(pp => { if (!pp.items || pp.items.length < 5 || pp.name === 'Together') return; const S = new Set(pp.items); let o = 0; hit.forEach(i => { if (S.has(i)) o++; }); o /= Math.min(hit.size, pp.items.length); if (o >= bo) { bo = o; who = pp; } });
      mbKey = who ? (who.key || 'p:' + who.name) : 'me';
      foundSet = new Set([...(who ? who.items : hit), ...mbYes(mbKey)]);
      if (who) { curP = who; nameCtx = null; showSet(foundSet, 'me', faceStyle); return showMaybe(who.maybe || []); }
      // For "Add your name": the matched guest face if there is one, else this selfie's photos and best face.
      { const g = guestKeys.find(g => g.seeds.filter(j => sc[j] >= .5).length >= 2); let bj = 0; for (let j = 1; j < D.n; j++) if (sc[j] > sc[bj]) bj = j;
        const f = D.meta.faces[bj]; nameCtx = g ? (sort[`pn:${g.key}`] ? null : { key: g.key }) : { ids: [...hit].slice(0, 800).map(i => items[i].id), face: [D.meta.ids[f[0]], f[1], f[2], f[3], f[4]] }; }
      if (foundSet.size) showSet(foundSet, 'me', faceStyle);
      showMaybe(maybe.map(x => x[1]));
    } catch (e) { console.error(e); none('Something went wrong', 'Check your internet and try again.'); }
  }
  // "Check again": look through every photo once more for this face; shows only photos not already here or already answered.
  async function checkAgain(btn) {
    const n = $('#mine-again-n'), lab = btn.lastChild; if (btn.disabled) return; btn.disabled = true; lab.textContent = 'Checking…'; n.hidden = true;
    try {
      const D = await arcPrints(), c = curP && curP.name ? personCent(D, curP) : null, prints = c ? [c] : lastPrints;
      if (!prints) { n.textContent = 'Use "Find my photos" with a selfie to check again.'; n.hidden = false; return; }
      // Strict: only faces that really look like this person (offline check: other people stay under ~0.45), best first.
      const best = new Map(), q = c || null;
      // Same man/woman as their own photos (the face model can mix a man up with a woman at this level).
      let gs = 0, gn = 0; if (q) for (let j = 0; j < D.n; j++) { const v = cosJ(D, j, q); if (v >= .6) { gs += D.meta.faces[j][6] ?? 0; gn++; } }
      const gen = gn >= 3 ? (gs / gn >= .5 ? 1 : 0) : -1;
      // Goes through the photos in steps with a live count, so it's clear every photo is really being checked.
      const pend = $('#maybe') && !$('#maybe').hidden ? mbAll.slice() : [];  // suggestions already waiting below count too
      const total = items.filter(it => !it.hide).length, step = Math.ceil(D.n / 60);
      n.innerHTML = `<span class="ag-t"></span><i class="ag-bar"><b></b></i>`; n.hidden = false; const t = n.querySelector('.ag-t'), bar = n.querySelector('b');
      for (let j0 = 0; j0 < D.n; j0 += step) {
        if (q) for (let j = j0; j < Math.min(D.n, j0 + step); j++) { const i = D.item[j], f = D.meta.faces[j]; if (i < 0 || f[3] < .02 || f[5] < .5 || (gen >= 0 && f[6] != null && f[6] !== gen)) continue; const v = cosJ(D, j, q); if (v >= .5 && v > (best.get(i) ?? 0)) { best.set(i, v); mbW.set(`me:${items[i].id}`, f[3]); } }
        const done = Math.min(total, Math.round(total * Math.min(1, (j0 + step) / D.n)));
        t.textContent = `Checking ${done.toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')} photos…`; bar.style.width = (done / total * 100).toFixed(1) + '%';
        await new Promise(r => setTimeout(r, 25));
      }
      const cand = [...new Set([...(q ? [...best].sort((a, b) => b[1] - a[1]).map(x => x[0]) : [...arcMatch(D, prints).hit]), ...pend])];
      await showMaybe(cand, curP && curP.name ? `Is this ${curP.name} too?` : 'Are these you too?');
      const all = items.filter(it => !it.hide).length.toLocaleString('en-IN');
      if (mbAll.length) { $('#maybe').classList.remove('mini'); n.textContent = `Checked all ${all} photos. Found ${plural(mbAll.length, 'more photo')} to check.`; }
      else n.textContent = `Checked all ${all} photos. No new photos, everything is already here.`;
      n.hidden = false;
    } catch (er) { console.error(er); n.textContent = 'Could not check. Check your internet and try again.'; n.hidden = false; }
    finally { btn.disabled = false; lab.textContent = 'Check again'; }
  }
  let mbTok = 0;
  async function showMaybe(list, title) {
    const box = $('#maybe'); if (!box) return;
    const seen = new Set(mbLoad().seen), have = foundSet || new Set();
    mbAll = list.filter(i => !have.has(i) && !items[i].hide && !seen.has(items[i].id)); mbTitle = title || 'Are these you too?'; maybeSet = [];
    // Drop photos whose every face already belongs to someone else (e.g. a solo photo of Rishi is never "Is this Pulkit?").
    const tok = ++mbTok, m = await arcMeta().catch(() => null); if (tok !== mbTok) return;
    if (m) { const claim = new Map(); people.forEach(pp => { if (!pp.name || pp.name === 'Together' || !pp.items || (pp.key || 'p:' + pp.name) === mbKey) return; pp.items.forEach(i => claim.set(i, (claim.get(i) || 0) + 1)); });
      mbAll = mbAll.filter(i => { const c = claim.get(i) || 0; return !c || c < (m.byImg.get(items[i].id) || []).length; });
      const wk = mbKey.startsWith('p:') ? 'me' : mbKey;
      mbAll = mbAll.filter(i => { const w = mbW.get(`${wk}:${items[i].id}`) ?? mbW.get(`me:${items[i].id}`); if (w == null) return true; const mx = Math.max(...(m.byImg.get(items[i].id) || []).map(j => m.faces[j][3])); return w >= mx * .4; }); }
    if (!mbAll.length) { box.hidden = true; return; }
    $('#maybe-row').innerHTML = ''; mbMore(); box.classList.add('mini'); box.hidden = false;
  }
  // Best guesses first, a few at a time, with a clear count.
  function mbMore() {
    const add = mbAll.slice(maybeSet.length, maybeSet.length + MB_PAGE); maybeSet = maybeSet.concat(add);
    $('#maybe-row').insertAdjacentHTML('beforeend', add.map(i => `<button type="button" class="mb" data-mb="${i}" aria-pressed="false"><img src="${img(items[i].id, 640)}" alt="" loading="lazy"><i><svg><use href="#i-check"/></svg></i><span class="mb-z" data-mbz="${i}" role="button" aria-label="See full photo">⤢</span></button>`).join(''));
    const left = mbAll.length - maybeSet.length, t = $('#maybe .maybe-t b');
    if (t) t.textContent = mbTitle;
    $('#maybe-n').textContent = mbAll.length > MB_PAGE ? `${maybeSet.length} of ${mbAll.length}` : String(mbAll.length);
    const op = $('#maybe-open'); if (op) op.textContent = `See ${mbAll.length}`; const mo = $('#maybe-more'); if (mo) { mo.hidden = !left; mo.textContent = `${Math.min(left, MB_PAGE)} more`; }
    syncMaybe();
  }
  const syncMaybe = () => { const n = $$('#maybe-row .mb[aria-pressed="true"]').length; $('#maybe-add').disabled = !n; $('#maybe-add span').textContent = n ? `Add ${n}` : 'Add'; };

  // ---------- Select photos to download ----------
  // ---------- Zoom in the viewer (pinch, double-tap, double-click) ----------
  const Z = { z: 1, x: 0, y: 0, el: null };
  const zEl = () => stage.querySelector('.v-slide:not(.out) .pic');
  function zApply(anim) {
    const el = zEl(); if (!el) return; Z.el = el;
    const w = el.offsetWidth, h = el.offsetHeight, mx = Math.max(0, (w * Z.z - w) / 2), my = Math.max(0, (h * Z.z - h) / 2);
    Z.x = Math.max(-mx, Math.min(mx, Z.x)); Z.y = Math.max(-my, Math.min(my, Z.y));
    el.style.transition = anim ? 'transform .3s cubic-bezier(.2,.7,.2,1)' : 'none';
    el.style.transform = Z.z > 1 ? `translate(${Z.x}px,${Z.y}px) scale(${Z.z})` : '';
    V.classList.toggle('zoomed', Z.z > 1);
  }
  function zReset() { if (Z.el) { Z.el.style.transform = ''; } Z.z = 1; Z.x = 0; Z.y = 0; Z.el = null; V?.classList.remove('zoomed'); }
  function zToggle(cx, cy) {
    const el = zEl(); if (!el || el.closest('.v-slide').querySelector('video,iframe')) return;
    if (Z.z > 1) { Z.z = 1; Z.x = 0; Z.y = 0; return zApply(true); }
    const r = el.getBoundingClientRect(), k = 2.5;
    Z.z = k; Z.x = (r.left + r.width / 2 - cx) * (k - 1); Z.y = (r.top + r.height / 2 - cy) * (k - 1); zApply(true);
  }
  // "Named already" is remembered per face, so naming one person never hides the name box for everyone else.
  const nmKey = c => c.key || (c.other && c.face ? 'f:' + c.face.slice(0, 2).join(':') : 'me');
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'name-f') return; e.preventDefault();
    const box = $('#mine-name'), name = $('#name-in').value.trim().replace(/\s+/g, ' '), ctx = nameCtx && nameCtx.ids && foundSet ? { ...nameCtx, ids: [...foundSet].slice(0, 800).map(i => items[i].id) } : nameCtx;  // includes the maybe photos they added
    if (!ctx || name.length < 2) return $('#name-in').focus();
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const r = await fetch(EDGE + '/name' + Q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, ...ctx }) }).then(r => r.json());
      if (!r.ok) throw new Error(r.error);
      localStorage.setItem('pv-named:' + nmKey(ctx), '1');
      box.innerHTML = `<p class="mine-name-done">Thank you. <b>${esc(name)}</b> is saved. They now show in People.</p>`;
    } catch (er) { btn.disabled = false; btn.textContent = 'Save'; box.querySelector('.mine-name-n').textContent = er.message || 'Could not save. Check your internet.'; }
  });
  const picked = new Set();
  let pseudo = false;
  let saveFew = () => {};
  let selOn = false, pressT = 0, pressed = false;
  function selSync() {
    $$('.tile.is-sel').forEach(t => { if (!picked.has(+t.dataset.i)) t.classList.remove('is-sel'); });
    picked.forEach(i => $$(`.tile[data-i="${i}"]`).forEach(t => t.classList.add('is-sel')));
    const n = picked.size;
    $('#sel-n').textContent = n ? `${n} selected` : 'Tap photos to select';
    $('#sel-dl').disabled = !n;
  }
  function selStart(first) {
    selOn = true; body.classList.add('sel-on'); $('#selbar').hidden = false;
    if (first != null) picked.add(first);
    selSync();
  }
  function selEnd() { selOn = false; picked.clear(); body.classList.remove('sel-on'); $('#selbar').hidden = true; selSync(); }
  function selToggle(i) { if (items[i].k !== 'p') return; picked.has(i) ? picked.delete(i) : picked.add(i); selSync(); }
  // Phone: press and hold a photo to start selecting.
  addEventListener('touchstart', e => { const t = e.target.closest('.tile:not(.v)'); if (!t || selOn) return; pressed = false; pressT = setTimeout(() => { pressed = true; navigator.vibrate?.(15); selStart(+t.dataset.i); }, 480); }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach(ev => addEventListener(ev, () => clearTimeout(pressT), { passive: true }));
  addEventListener('contextmenu', e => { if (e.target.closest('.tile') && matchMedia('(hover:none)').matches) e.preventDefault(); });

  // ---------- Wire up ----------
  function wire() {
    // On a computer the selfie step is a photo upload, so say "this device" and "photo", not "phone" and "selfie".
    if (DESK) {
      const swap = (el, a, b) => el && [...el.childNodes].forEach(n => { if (n.nodeType === 3 && n.textContent.includes(a)) n.textContent = n.textContent.replace(a, b); });
      $$('.privacy').forEach(el => swap(el, 'never leaves your phone', 'never leaves this device'));
      $$('.fy2-note').forEach(el => swap(el, 'Matched on your phone', 'Matched on this device'));
      $$('label.btn input[data-pick][capture]').forEach(inp => swap(inp.parentElement, 'Take a selfie', 'Choose a photo of you'));
      $$('#sheet .step[data-step="ask"] > p').forEach(el => swap(el, 'Take a quick selfie.', 'Choose a clear photo of your face.'));
    }
    // Favourites button steps aside while the guest scrolls down, comes back when they stop or scroll up.
    { let ly = scrollY, tT = 0; const fp = $('#fav-pill');
      addEventListener('scroll', () => { const y = scrollY; if (y > ly + 4) fp.classList.add('tuck'); else if (y < ly - 4) fp.classList.remove('tuck'); ly = y; clearTimeout(tT); tT = setTimeout(() => fp.classList.remove('tuck'), 900); }, { passive: true }); }
    document.addEventListener('click', e => {
      const mz = e.target.closest('[data-mbz]'); if (mz) { const L = maybeSet.map(i => items[i]); L.pick = 1; return open(items[+mz.dataset.mbz], L); }
      const mb = e.target.closest('[data-mb]'); if (mb) { mb.setAttribute('aria-pressed', mb.getAttribute('aria-pressed') !== 'true'); return syncMaybe(); }
      if (e.target.closest('#maybe-more')) return mbMore();
      if (e.target.closest('#maybe-x')) { $('#maybe').hidden = true; return; }
      if ($('#maybe.mini') && e.target.closest('.maybe-in')) { $('#maybe').classList.remove('mini'); return; }
      if (e.target.closest('#maybe-no')) { mbSave(maybeSet, []); $('#maybe').hidden = true; return; }
      if (e.target.closest('#maybe-add')) { const set = new Set(foundSet || []), pk = $$('#maybe-row .mb[aria-pressed="true"]').map(b => +b.dataset.mb); pk.forEach(i => set.add(i)); mbSave(maybeSet, pk); foundSet = set; $('#maybe').hidden = true; return showSet(set, 'me', foundFace, foundWho || undefined); }
      if (e.target.closest('[data-sel-go]')) return selOn ? selEnd() : selStart();
      if (e.target.closest('#sel-x')) return selEnd();
      if (e.target.closest('#sel-dl')) { const set = items.filter(i => picked.has(i.i)); return set.length <= 1 ? saveFew(set) : openDl(set, plural(set.length, 'chosen photo'), linkFor('ids', set.map(i => i.id).join('.'))); }
      if (selOn) { const st = e.target.closest('.tile'); if (st) { e.preventDefault(); if (pressed) { pressed = false; return; } return selToggle(+st.dataset.i); } }
      const fv = e.target.closest('.fav'); if (fv) { e.stopPropagation(); return toggleFav(items[+fv.closest('.tile').dataset.i]); }
      const t = e.target.closest('.tile'); if (t && t.classList.contains('stack')) return unstack(t);
      if (t) return open(items[+t.dataset.i], listFor(t));
      const sh = e.target.closest('[data-show]'); if (sh) { const o = occs.find(o => o.id === sh.dataset.show); const src = (filtered || items).filter(i => i.occ === o && i.k === 'p'); if (src.length) { open(src[0], src); play(); } return; }
      const dq = e.target.closest('[data-dl-occ]'); if (dq) { const o = occs.find(o => o.id === dq.dataset.dlOcc); return openDl((filtered || items).filter(i => i.occ === o), o.name + ' photos', linkFor('occ', o.id)); }
      const dl = e.target.closest('[data-days]'); if (dl) { e.preventDefault(); return showDays(); }
      const jl = e.target.closest('.occ[data-id], .chapter'); if (jl) { e.preventDefault(); if (body.classList.contains('days-on')) hideDays(); return jumpTo(jl.dataset.id || jl.getAttribute('href').slice(1)); }
      const tb = e.target.closest('.seg [data-tab],[data-tab-go]'); if (tb) { const sec = tb.closest('.occasion'), t = tb.dataset.tab || tb.dataset.tabGo; setTab(sec, t); if (tb.dataset.tabGo) sec.querySelector('.seg').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      const al = e.target.closest('[data-all]'); if (al) { const id = al.dataset.all, w = $(`[data-allwrap="${id}"]`); expand(id); w.hidden = false; w.dataset.open = 1; al.parentElement.remove(); const bw = w.previousElementSibling; bw.remove(); return; }
      const p = e.target.closest('[data-person]'); if (p) { $$('.person').forEach(x => x.classList.toggle('on', x === p)); const pp = people[+p.dataset.person]; curP = pp; nameCtx = pp.key && !pp.name ? { key: pp.key, other: 1 } : null; mbKey = pp.key || 'p:' + (pp.name || p.dataset.person); foundSet = new Set([...pp.items, ...mbYes(mbKey)]); foundFace = p.querySelector('.ring').getAttribute('style'); foundWho = pp.name || 'Family'; showSet(foundSet, 'me', foundFace, foundWho); return showMaybe(pp.maybe || [], pp.name ? `Is this ${pp.name} too?` : ''); }
      if (e.target.closest('[data-name-open]')) { const box = $('#mine-name'); box.innerHTML = `<form class="mine-name-f" id="name-f"><input id="name-in" maxlength="30" autocomplete="name" placeholder="${nameCtx?.other ? 'Their name' : 'Your name'}" aria-label="Name"><button class="btn small wine" type="submit">Save</button></form><p class="mine-name-n">Everyone in the album will see this name.</p>`; $('#name-in').focus(); return; }
      if (e.target.closest('[data-mine-close]')) { clearFound(); return $('#find').scrollIntoView({ behavior: 'smooth' }); }
      { const b = e.target.closest('[data-pg-more]'); if (b) { const g = b.closest('.pg'), o = g.classList.toggle('open'); b.textContent = o ? 'Show less' : `Show all ${g.querySelectorAll('.person').length}`; return; } }
      if (e.target.closest('[data-mine-dl]')) return $('#found-dl').click();
      if (e.target.closest('[data-mine-again]')) return checkAgain(e.target.closest('[data-mine-again]'));
      if (e.target.closest('[data-mine-play]')) { const ps = filtered.filter(i => i.k === 'p'); if (ps.length) { open(ps[0], ps); play(); } return; }
      const mj = e.target.closest('[data-mine-jump]'); if (mj) { e.preventDefault(); const el = document.getElementById('mine-' + mj.dataset.mineJump); scrollTo({ top: el.getBoundingClientRect().top + scrollY - 90, behavior: 'smooth' }); return; }
      if (e.target.closest('[data-days-close]')) { hideDays(); return $('#celebrations').scrollIntoView({ behavior: 'smooth' }); }
      if (e.target.closest('[data-album]')) {
        // Album mode: every celebration in order, best moments first, as a slow slideshow.
        const all = occs.filter(o => o.items.length && o.id !== 'more').sort((x, y) => (x.from || 'z').localeCompare(y.from || 'z')).flatMap(o => (o.best.length ? o.best : o.items).filter(i => i.k === 'p'));
        if (all.length) { open(all[0], all); play(); } return;
      }
      if (e.target.closest('[data-find]')) return openSheet();
    });
    $('#found-clear').onclick = clearFound;
    $('#found-dl').onclick = () => openDl(filtered, viewLabel, linkFor('ids', filtered.filter(i => i.k === 'p').map(i => i.id).join('.')));
    $('#fav-pill').onclick = () => showSet(favSet(), 'favs');
    sheet.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet);
    sheet.querySelector('[data-retry]').onclick = () => camStart();
    { const cs = $('#cam-shot'); if (cs) cs.onclick = camShot; }
    sheet.querySelectorAll('[data-pick]').forEach(inp => inp.onchange = () => { const f = inp.files[0]; inp.value = ''; if (f) search(f); });
    D.querySelectorAll('[data-dl-close]').forEach(b => b.onclick = closeDl);
    $('#dl-quick').onclick = () => zipNow('quick'); $('#dl-original').onclick = () => zipNow('original'); $('#dl-again').onclick = zipSave;
    $('#dl-mail').onsubmit = sendMail;

    $('#v-prev').onclick = () => { stop(); go(-1); }; $('#v-next').onclick = () => { stop(); go(1); };
    $('[data-v-close]').onclick = () => close();
    $('#v-play').onclick = () => playing ? stop() : play();
    // Full screen: the whole viewer fills the screen; the slideshow line hides there.
    const fsOk = !!(V.requestFullscreen || V.webkitRequestFullscreen), fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
    pseudo = false; // phones without the full screen API (iPhone): the viewer already fills the screen, so just hide the extras
    $('#v-full').onclick = () => { if (!fsOk) { pseudo = !pseudo; V.classList.toggle('chrome-off', pseudo); if (pseudo) toast('Tap the photo to show the buttons'); return fsSync(); } fsEl() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (V.requestFullscreen || V.webkitRequestFullscreen).call(V); };
    const fsSync = () => { const on = !!fsEl() || pseudo || (innerHeight >= screen.height - 2 && matchMedia('(hover:hover)').matches); V.classList.toggle('is-full', on); $('#v-full span').textContent = on ? 'Exit full screen' : 'Full screen'; };
    addEventListener('resize', fsSync); document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync);
    $('#v-music').onclick = () => { musicOn = !musicOn; localStorage.setItem('pv-music', musicOn ? '1' : '0'); if (musicOn && playing) window.AlbumMusic?.start(); else window.AlbumMusic?.stop(); syncMusic(); };
    $('#v-pick').onclick = () => { const i = list[idx].i; if (!foundSet || foundSet.has(i)) return; foundSet.add(i); mbSave([i], [i]); mbDirty = true;
      $(`#maybe-row .mb[data-mb="${i}"]`)?.remove(); mbAll = mbAll.filter(x => x !== i); maybeSet = maybeSet.filter(x => x !== i);
      $('#maybe-n').textContent = mbAll.length > MB_PAGE ? `${maybeSet.length} of ${mbAll.length}` : String(mbAll.length); if (!mbAll.length) $('#maybe').hidden = true; syncMaybe(); syncPick(); };
    $('#v-fav').onclick = () => toggleFav(list[idx]);
    const branded = async it => { toast('Preparing your photo…'); const r = await fetch(dlUrl(it)); if (!r.ok) throw 0; const { brand } = await import('./brand.js'); return new File([await brand(await r.blob())], fileName(it).replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }); };
    // 1-3 photos: save them as photos (share sheet on phones, plain files on computers), no zip.
    // After a download: a calm thank-you sheet with a small "made by" card (once per visit).
    const thanks = n => {
      if (sessionStorage.getItem('hv-ty')) return; sessionStorage.setItem('hv-ty', '1');
      const d = document.createElement('div'); d.className = 'ty'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', n > 1 ? 'Photos saved' : 'Photo saved');
      d.innerHTML = `<div class="ty-s"><div class="ty-ok"><svg viewBox="0 0 256 256"><path d="M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"/></svg></div><h3>${n > 1 ? n + ' photos saved' : 'Photo saved'}</h3><p>${n > 1 ? 'They are' : 'It is'} ${DESK ? 'in your Downloads' : 'on your phone'} now. Enjoy the memories.</p><a class="ty-by" href="https://developers.haritt.com/album/" target="_blank" rel="noopener"><img src="../art/flame-mark.png" alt=""><span><b>Made by Haritt Developers</b>We build simple tools like this for businesses too.</span><em>See how</em></a><button type="button" class="ty-x">Done</button></div>`;
      document.body.append(d); lock(); requestAnimationFrame(() => d.classList.add('on'));
      const bye = () => { d.classList.remove('on'); unlock(); setTimeout(() => d.remove(), 400); };
      d.addEventListener('click', e => { if (e.target === d || e.target.closest('.ty-x')) bye(); });
    };
    saveFew = async set => {
      const btn = $('#sel-dl'); btn.disabled = true;
      try {
        const files = [];
        for (const it of set) { toast(set.length > 1 ? `Preparing ${files.length + 1} of ${set.length}…` : 'Preparing your photo…'); files.push(await branded(it)); }
        if (matchMedia('(hover:none)').matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); selEnd(); thanks(files.length); return; } catch (e) { if (e?.name === 'AbortError') return; } }
        for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); await new Promise(r => setTimeout(r, 350)); }
        toast(files.length > 1 ? `${files.length} photos saved to your Downloads` : 'Saved to your Downloads'); selEnd(); thanks(files.length);
      } catch { toast('Could not download. Please try again.'); }
      finally { btn.disabled = !picked.size; }
    };
    $('#v-dl').onclick = async e => {
      const it = list[idx];
      if (it.ph) { e.preventDefault(); return toast('Downloads start working once the real photos are in'); }
      if (it.k === 'v') return;
      e.preventDefault();
      try { const f = await branded(it); const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); toast('Saved to your Downloads'); setTimeout(() => thanks(1), 1200); }
      catch { location.href = dlUrl(it); }
    };
    $('#v-share').onclick = async () => {
      const it = list[idx], url = `${location.origin}${location.pathname}${it.ph ? '' : '#p=' + it.id}`, text = `${G.couple} · ${it.occ.name}`;
      if (!it.ph && it.k === 'p' && navigator.canShare) {
        try { const f = await branded(it); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: text, text: `${text} · ${url}` }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
      }
      if (navigator.share) { try { await navigator.share({ title: text, url }); } catch {} }
      else window.open(`https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`, '_blank', 'noopener');
    };
    V.addEventListener('pointermove', hideChrome);
    let sx = null, sy0 = null;
    // The photo follows the finger, then glides away while the next one slides in.
    let drag = null;
    let pinch = null, pan = null, lastTap = 0, tapT = 0;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    stage.addEventListener('touchstart', e => {
      if (e.touches.length === 2 && zEl()) { e.preventDefault(); stop(); { const r = zEl().getBoundingClientRect(), mx = (e.touches[0].clientX + e.touches[1].clientX) / 2, my = (e.touches[0].clientY + e.touches[1].clientY) / 2, rx = r.left + r.width / 2, ry = r.top + r.height / 2; pinch = { d: dist(e.touches), z: Z.z, cx: rx - Z.x, cy: ry - Z.y, px: (mx - rx) / Z.z, py: (my - ry) / Z.z }; } pan = null; }
      else if (e.touches.length === 1 && Z.z > 1) pan = { x: e.touches[0].clientX - Z.x, y: e.touches[0].clientY - Z.y, sx: e.touches[0].clientX, sy: e.touches[0].clientY };
    }, { passive: false });
    stage.addEventListener('touchmove', e => {
      if (pinch && e.touches.length === 2) { e.preventDefault(); const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2, my = (e.touches[0].clientY + e.touches[1].clientY) / 2; Z.z = Math.max(1, Math.min(4, pinch.z * dist(e.touches) / pinch.d)); Z.x = mx - pinch.cx - Z.z * pinch.px; Z.y = my - pinch.cy - Z.z * pinch.py; zApply(); }
      else if (pan && e.touches.length === 1) { e.preventDefault(); Z.x = e.touches[0].clientX - pan.x; Z.y = e.touches[0].clientY - pan.y; zApply(); }
    }, { passive: false });
    stage.addEventListener('touchend', e => {
      if (pinch && e.touches.length < 2) { pinch = null; if (Z.z < 1.08) { Z.z = 1; Z.x = Z.y = 0; zApply(true); } return; }
      const t = e.changedTouches[0], moved = pan && Math.hypot(t.clientX - pan.sx, t.clientY - pan.sy) > 8; pan = null;
      if (moved || e.touches.length) return;
      const now = Date.now();
      if (now - lastTap < 300) { clearTimeout(tapT); lastTap = 0; zToggle(t.clientX, t.clientY); }
      else lastTap = now;
    });
    // Our own video bar (Option A): gold play/pause, time, seek line, sound; hides while playing, tap the video to show it.
    const vT = s => (s = Math.max(0, s | 0), (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'));
    const vSync = v => { const box = v.closest('.vbox'); if (!box) return; const p = v.duration ? v.currentTime / v.duration : 0;
      box.querySelector('.vrng b').style.width = box.querySelector('.vrng u').style.left = p * 100 + '%';
      box.querySelector('.vt').textContent = vT(v.currentTime); box.querySelector('.vd').textContent = vT(v.duration || 0);
      box.querySelector('.vpp path').setAttribute('d', v.paused ? 'M8 5v14l11-7z' : 'M6 5h4v14H6zM14 5h4v14h-4z');
      box.querySelector('.vmu').classList.toggle('off', v.muted); };
    let vHideT = null; const vShow = box => { box.classList.remove('vquiet'); clearTimeout(vHideT); const v = box.querySelector('video'); vHideT = setTimeout(() => { if (!v.paused) box.classList.add('vquiet'); }, 2500); };
    ['timeupdate', 'play', 'pause', 'loadedmetadata', 'volumechange'].forEach(t => stage.addEventListener(t, e => { if (e.target.tagName === 'VIDEO') { vSync(e.target); if (t === 'pause') vShow(e.target.closest('.vbox')); if (t === 'play') vShow(e.target.closest('.vbox')); } }, true));
    // Our light copy failed or is empty (a broken original): play it from Google Drive instead.
    const vDrive = v => { const box = v.closest('.vbox:not(.drive)'); if (!box) return; const id = (v.getAttribute('src').match(/\/v\/([^/.]+)\.mp4/) || [])[1]; if (!id) return; v.pause(); box.className = 'vbox drive'; box.innerHTML = `<iframe src="https://drive.google.com/file/d/${id}/preview" allow="autoplay; fullscreen" allowfullscreen title="Video"></iframe><i class="vblock" aria-hidden="true"></i>`; };
    stage.addEventListener('error', e => { if (e.target.tagName === 'VIDEO') vDrive(e.target); }, true);
    stage.addEventListener('loadedmetadata', e => { const v = e.target; if (v.tagName === 'VIDEO' && !(v.duration > 0.5)) vDrive(v); }, true);
    const vSeek = (rng, x) => { const r = rng.getBoundingClientRect(), v = rng.closest('.vbox').querySelector('video'); if (v.duration) v.currentTime = Math.min(1, Math.max(0, (x - r.left) / r.width)) * v.duration; vShow(rng.closest('.vbox')); };
    ['touchstart', 'touchmove', 'touchend'].forEach(t => stage.addEventListener(t, e => { const bar = e.target.closest('.vbar'); if (!bar) return; e.stopPropagation(); const rng = e.target.closest('[data-vrng]'); if (rng && t !== 'touchend') { e.preventDefault(); vSeek(rng, e.touches[0].clientX); } }, { capture: true, passive: false }));
    stage.addEventListener('mousedown', e => { const rng = e.target.closest('[data-vrng]'); if (!rng) return; e.preventDefault(); vSeek(rng, e.clientX); const mv = ev => vSeek(rng, ev.clientX), up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); });
    stage.addEventListener('click', e => { const box = e.target.closest('.vbox:not(.drive)'); if (!box) return; const v = box.querySelector('video');
      if (e.target.closest('[data-vpp]')) { v.paused ? v.play() : v.pause(); }
      else if (e.target.closest('[data-vmu]')) { v.muted = !v.muted; }
      else if (!e.target.closest('.vbar')) { if (box.classList.contains('vquiet')) return vShow(box); v.paused ? v.play() : v.pause(); }
      vShow(box); e.stopPropagation(); }, true);
    stage.addEventListener('dblclick', e => { if (matchMedia('(hover:hover)').matches) { e.preventDefault(); zToggle(e.clientX, e.clientY); } });
    stage.addEventListener('mousemove', e => { if (Z.z > 1 && matchMedia('(hover:hover)').matches) { const r = Z.el.parentElement.getBoundingClientRect(); Z.x = (r.left + r.width / 2 - e.clientX) * (Z.z - 1) * .9; Z.y = (r.top + r.height / 2 - e.clientY) * (Z.z - 1) * .9; zApply(); } });
    stage.addEventListener('touchstart', e => { if (e.touches.length > 1 || Z.z > 1) { sx = null; return; } sx = e.touches[0].clientX; sy0 = e.touches[0].clientY; drag = stage.querySelector('.v-slide:not(.out)'); }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (sx === null || !drag || e.touches.length > 1) return; const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy0;
      if (Math.abs(dx) < Math.abs(dy)) return;
      const edge = (dx > 0 && idx === 0) || (dx < 0 && idx === list.length - 1), m = edge ? dx / 4 : dx;
      drag.style.transition = 'none'; drag.style.transform = `translateX(${m}px) scale(${1 - Math.min(Math.abs(m), 300) / 3000})`; drag.style.opacity = 1 - Math.min(Math.abs(m), 400) / 900;
    }, { passive: true });
    const snap = () => { if (drag) { drag.style.transition = ''; drag.style.transform = ''; drag.style.opacity = ''; } };
    stage.addEventListener('touchend', e => {
      if (sx === null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy0; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { stop(); if (!go(dx < 0 ? 1 : -1)) snap(); drag = null; return; }
      snap(); drag = null;
      if (false) {}
      else if (dy > 90) close();
      else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { if (playing) stop(); else { clearTimeout(tapT); tapT = setTimeout(() => { if (Z.z !== 1) return; if (V.classList.contains('chrome-off')) V.classList.remove('chrome-off'); else V.classList.toggle('ui-on'); }, 300); } }
    });
    stage.addEventListener('click', e => { if (matchMedia('(hover:hover)').matches && e.target === stage && Z.z === 1) close(); });

    addEventListener('keydown', e => {
      if (!V.hidden) { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') { stop(); go(-1); } if (e.key === 'ArrowRight') { stop(); go(1); } if (e.key === ' ') { e.preventDefault(); playing ? stop() : play(); } if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && list[idx]?.k === 'p') toggleFav(list[idx]); }
      else if (!D.hidden && e.key === 'Escape') closeDl();
      else if (selOn && e.key === 'Escape') selEnd();
      else if (!sheet.hidden && e.key === 'Escape') closeSheet();
    });
    addEventListener('hashchange', () => { if (Date.now() - skipHashAt < 800) return; fromHash(); });
    addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      const d = [...document.querySelectorAll('.ty')].pop() || (!V.hidden && V) || (!D.hidden && D) || (!sheet.hidden && sheet); if (!d) return;
      const f = [...d.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.getClientRects().length && !el.closest('[hidden]'));
      if (!f.length) return; const a = f[0], z = f[f.length - 1], cur = document.activeElement;
      if (!d.contains(cur)) { e.preventDefault(); a.focus(); } else if (e.shiftKey && cur === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && cur === z) { e.preventDefault(); a.focus(); }
    });
    // Phone Back button closes the photo instead of leaving the album.
    addEventListener('popstate', () => { if (!V.hidden && !/^#p=/.test(location.hash)) { skipHashAt = Date.now(); close(true); } });

    const links = $$('.occ');
    // One gold line under the current celebration that glides between names.
    const inkTo = () => { const ink = $('.occ-ink'), on = $('.occ.on'); if (!ink) return; if (!on) { ink.style.opacity = 0; return; } ink.style.opacity = 1; ink.style.transform = `translateX(${on.offsetLeft + 14}px)`; ink.style.width = `${on.offsetWidth - 28}px`; ink.style.setProperty('--c', getComputedStyle(on).getPropertyValue('--acc') || ''); };
    addEventListener('resize', inkTo);
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(l => { const on = l.dataset.id === e.target.id; l.classList.toggle('on', on); if (on) { const tr = l.parentElement; tr.scrollTo({ left: l.offsetLeft - (tr.clientWidth - l.offsetWidth) / 2, behavior: 'smooth' }); } }); inkTo();
    }), { rootMargin: '-35% 0px -60% 0px' });
    $$('.occasion').forEach(s => { io.observe(s); lazyIO.observe(s); });
    const mark = $('.top-mark');
    new IntersectionObserver(([e]) => mark.classList.toggle('light', !e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' }).observe($('.cover'));
  }

  (async () => { await load(); render(); wire(); })();
})();
