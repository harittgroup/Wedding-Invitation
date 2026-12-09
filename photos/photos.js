(() => {
  const G = window.GALLERY, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const body = document.body;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const FIRST = 40;                                   // photos shown per celebration before "Show all"
  const img = (id, w, h) => `https://lh3.googleusercontent.com/d/${id}=w${w}${h ? '-h' + h : ''}`;
  const alt = (id, w) => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dur = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  let items = [], people = [], mock = false, faces = null;
  const occs = G.occasions.map(o => ({ ...o, items: [] }));

  // ---------- Data ----------
  async function load() {
    try {
      const r = await fetch('index.json', { cache: 'no-cache' });
      if (!r.ok) throw 0;
      const d = await r.json();
      if (!d.items?.length) throw 0;
      items = d.items.map((it, i) => ({ ...it, i, r: it.w && it.h ? +(it.w / it.h).toFixed(3) : 1.333 }));
      people = d.people || [];
    } catch { mock = true; makeMock(); }
    items.forEach(it => {
      const o = occs.find(o => it.t && o.from && it.t >= o.from && it.t <= o.to)
        || occs.find(o => it.f && it.f.toLowerCase().includes(o.name.toLowerCase()));
      (o || more()).items.push(it); it.occ = o || more();
    });
  }
  let moreOcc = null;
  const more = () => moreOcc || (occs.push(moreOcc = { id: 'more', name: 'More moments', line: 'Everything else worth remembering', items: [], tone: [30, 40] }), moreOcc);

  function makeMock() {
    const counts = { haldi: [46, 4], mehndi: [38, 3], sangeet: [52, 6], lagan: [29, 2], wedding: [74, 5] };
    occs.forEach(o => {
      const [np, nv] = counts[o.id] || [10, 1];
      for (let k = 0; k < np + nv; k++) {
        const v = k < nv, r = v ? (rnd() < .6 ? .5625 : 1.778) : (rnd() < .66 ? .75 : rnd() < .85 ? 1.333 : 1);
        items.push({ id: `${o.id}-${k}`, k: v ? 'v' : 'p', n: `${o.name} ${k + 1}`, r, d: v ? Math.round(15 + rnd() * 90) : 0, f: o.name,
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
  const bgOf = (it, w) => it.ph ? '' : `background-image:url("${img(it.id, w)}")`;

  // ---------- Render ----------
  function tile(it) {
    const inner = it.ph ? `<span class="ph" style="${phStyle(it.ph)}"></span>`
      : `<img src="${img(it.id, it.k === 'v' ? 720 : 640)}" alt="" loading="lazy" decoding="async" onload="this.classList.add('in')" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${alt(it.id, 640)}'}">`;
    const badge = it.k === 'v' ? `<span class="badge"><svg><use href="#i-play"/></svg></span>${it.d ? `<span class="dur">${dur(it.d)}</span>` : ''}` : '';
    return `<button class="tile${it.k === 'v' ? ' v' : ''}" type="button" style="--r:${it.r}" data-i="${it.i}" aria-label="${it.k === 'v' ? 'Play video' : 'Open photo'} from ${esc(it.occ.name)}">${inner}${badge}</button>`;
  }
  const coverOf = o => items.find(it => it.id === o.cover) || o.items.find(it => it.k === 'p' && it.r > 1.2) || o.items.find(it => it.k === 'p') || o.items[0];
  const countLine = o => { const p = o.items.filter(i => i.k === 'p').length, v = o.items.length - p; return [p && plural(p, 'photo'), v && plural(v, 'video')].filter(Boolean).join(' · '); };

  function render() {
    const list = occs.filter(o => o.items.length);
    const photos = items.filter(i => i.k === 'p').length, vids = items.length - photos;
    $('#cover-date').textContent = `${G.date} · ${G.place}`;
    $('#cel-sub').textContent = `${plural(photos, 'photo')} and ${plural(vids, 'video')} from ${list.length} days of celebration.`;

    const c = items.find(it => it.id === G.cover) || coverOf(occs.find(o => o.id === 'wedding')) || items[0];
    const cov = $('#cover');
    if (c.ph) { cov.classList.add('ph'); cov.setAttribute('style', phStyle({ ...c.ph, s: 45 })); ready(); }
    else { const pre = new Image(); pre.onload = pre.onerror = ready; pre.src = img(c.id, Math.round(innerWidth * DPR), Math.round(innerHeight * DPR)); cov.style.backgroundImage = `url("${pre.src}")`; }
    setTimeout(ready, 2500);

    $('#chapters').innerHTML = list.map(o => { const cv = coverOf(o); return `
      <a class="chapter" href="#${o.id}"><span class="bg${cv.ph ? ' ph' : ''}" style="${cv.ph ? phStyle(cv.ph) : bgOf(cv, 600)}"></span>
      <span class="chapter-t"><b>${esc(o.name)}</b><small>${countLine(o)}</small></span></a>`; }).join('');

    $('#occ-track').innerHTML = list.map(o => `<a class="occ" href="#${o.id}" data-id="${o.id}">${esc(o.name)}<small data-c>${o.items.length}</small></a>`).join('');

    $('#sections').innerHTML = list.map(o => {
      const cv = coverOf(o), vids = o.items.filter(i => i.k === 'v'), pics = o.items.filter(i => i.k === 'p');
      return `<section class="occasion" id="${o.id}" aria-labelledby="h-${o.id}">
        <div class="banner"><div class="banner-in"><span class="bg${cv.ph ? ' ph' : ''}" style="${cv.ph ? phStyle(cv.ph) : bgOf(cv, 1600)}"></span>
          <div class="banner-t"><h2 id="h-${o.id}">${esc(o.name)}</h2><p>${esc(o.line || '')}</p>
          ${pics.length ? `<button class="btn glass" type="button" data-show="${o.id}"><svg><use href="#i-play"/></svg>Play slideshow</button>` : ''}</div></div></div>
        <div class="chapter-body">
          ${vids.length ? `<div class="sub vids"><h3>Videos</h3><span data-vc>${vids.length}</span></div><div class="videos">${vids.map(tile).join('')}</div>` : ''}
          ${pics.length ? `<div class="sub"><h3>Photos</h3><span data-pc>${pics.length}</span></div>
          <div class="grid" data-grid="${o.id}">${pics.slice(0, FIRST).map(tile).join('')}</div>
          ${pics.length > FIRST ? `<div class="more"><button class="btn line" type="button" data-more="${o.id}">Show all ${pics.length} photos</button></div>` : ''}` : ''}
          <p class="occ-empty" hidden>You are not in any ${esc(o.name)} photos yet.</p>
        </div></section>`;
    }).join('');

    // People row
    $('#people').insertAdjacentHTML('beforeend', people.map((p, k) => {
      let st = '';
      if (p.ph) st = phStyle(p.ph);
      else {
        const [i, x, y, w, h] = p.rep, it = items[i], W = it.w, H = it.h;
        const side = Math.min(Math.max(w * W, h * H) * 1.8, W, H), cx = (x + w / 2) * W, cy = (y + h / 2) * H;
        const left = Math.max(0, Math.min(W - side, cx - side / 2)), top = Math.max(0, Math.min(H - side, cy - side / 2));
        st = `background-image:url("${img(it.id, 900)}");background-size:${(W / side * 100).toFixed(1)}% auto;background-position:${(W === side ? 0 : left / (W - side) * 100).toFixed(1)}% ${(H === side ? 0 : top / (H - side) * 100).toFixed(1)}%`;
      }
      return `<button class="person" type="button" data-person="${k}"><span class="ring${p.ph ? ' ph' : ''}" style="${st}"></span><b>${plural(p.items.length, 'photo')}</b></button>`;
    }).join(''));
  }

  function ready() { if (body.classList.contains('loading')) { body.classList.remove('loading'); openFromHash(); } }

  // ---------- Interactions ----------
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2600); };
  let locks = 0, sy = 0;
  const lock = () => { if (!locks++) { sy = scrollY; body.classList.add('locked'); } };
  const unlock = () => { if (locks && !--locks) { body.classList.remove('locked'); scrollTo(0, sy); } };

  function expand(id) {
    const o = occs.find(o => o.id === id), g = $(`[data-grid="${id}"]`);
    if (!g || g.dataset.full) return;
    g.insertAdjacentHTML('beforeend', o.items.filter(i => i.k === 'p').slice(FIRST).map(tile).join(''));
    g.dataset.full = 1; $(`[data-more="${id}"]`)?.parentElement.remove();
  }

  // Filter by person
  let filtered = null;
  function showFound(set, face) {
    filtered = items.filter(it => set.has(it.i));
    occs.forEach(o => expand(o.id));
    $$('.tile').forEach(t => t.classList.toggle('me', set.has(+t.dataset.i)));
    $('#sections').classList.add('filtering');
    occs.filter(o => o.items.length).forEach(o => {
      const sec = document.getElementById(o.id), n = o.items.filter(i => set.has(i.i)), np = n.filter(i => i.k === 'p').length, nv = n.length - np;
      sec.querySelector('.occ-empty').hidden = n.length > 0;
      sec.querySelector('[data-pc]') && (sec.querySelector('[data-pc]').textContent = np);
      sec.querySelector('[data-vc]') && (sec.querySelector('[data-vc]').textContent = nv);
      sec.querySelectorAll('.sub').forEach(s => s.hidden = s.classList.contains('vids') ? !nv : !np);
      $(`.occ[data-id="${o.id}"] [data-c]`).textContent = n.length;
    });
    $('#found-face').setAttribute('style', face || ''); $('#found-face').classList.toggle('ph', (face || '').includes('--h'));
    $('#found-count').textContent = `You are in ${filtered.length} ${filtered.length === 1 ? 'memory' : 'memories'}`;
    $('#found-split').textContent = occs.map(o => [o.name, o.items.filter(i => set.has(i.i)).length]).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(' · ');
    $('#found').hidden = false;
    $('#occ-nav').scrollIntoView({ behavior: 'smooth' });
  }
  function clearFound() {
    filtered = null; $('#found').hidden = true; $('#sections').classList.remove('filtering');
    $$('.person').forEach(p => p.classList.remove('on'));
    occs.filter(o => o.items.length).forEach(o => {
      const sec = document.getElementById(o.id);
      sec.querySelector('.occ-empty').hidden = true;
      sec.querySelectorAll('.sub').forEach(s => s.hidden = false);
      sec.querySelector('[data-pc]') && (sec.querySelector('[data-pc]').textContent = o.items.filter(i => i.k === 'p').length);
      sec.querySelector('[data-vc]') && (sec.querySelector('[data-vc]').textContent = o.items.filter(i => i.k === 'v').length);
      $(`.occ[data-id="${o.id}"] [data-c]`).textContent = o.items.length;
    });
  }

  // ---------- Viewer ----------
  const V = $('#viewer'), stage = $('#v-stage');
  let list = [], idx = 0, playing = false, playT = null, chromeT = null;
  function slideHTML(it) {
    if (it.ph) return `<span class="ph" style="${phStyle(it.ph)};--r:${it.r}"></span>`;
    if (it.k === 'v') return `<iframe src="https://drive.google.com/file/d/${it.id}/preview" style="--r:${it.r}" allow="autoplay; fullscreen" allowfullscreen title="Video"></iframe>`;
    const W = Math.round(Math.min(2400, innerWidth * DPR)), H = Math.round(Math.min(2400, innerHeight * DPR));
    return `<img src="${img(it.id, W, H)}" alt="Photo from ${esc(it.occ.name)}" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${alt(it.id, 1600)}'}">`;
  }
  function show(fade) {
    const it = list[idx];
    const old = stage.querySelector('.v-slide:not(.out)');
    const s = document.createElement('div'); s.className = 'v-slide' + (fade ? ' out' : ''); s.innerHTML = '<span class="v-spin"></span>' + slideHTML(it);
    stage.append(s);
    const done = () => { s.classList.remove('out'); if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 700); } };
    const im = s.querySelector('img');
    if (fade && im && !im.complete) { im.onload = done; im.addEventListener('error', done, { once: true }); } else requestAnimationFrame(done);
    if (!fade && old) old.remove();
    $('#v-meta').innerHTML = `<b>${esc(it.occ.name)}</b>${idx + 1} of ${list.length}`;
    $('#v-dl').href = it.ph ? '#' : `https://drive.usercontent.google.com/download?id=${it.id}&export=download`;
    $('#v-dl span').textContent = it.k === 'v' ? 'Download video' : 'Download';
    $('#v-prev').disabled = idx === 0; $('#v-next').disabled = idx === list.length - 1;
    const nx = list[idx + 1]; if (nx && !nx.ph && nx.k === 'p') new Image().src = img(nx.id, Math.round(Math.min(2400, innerWidth * DPR)), Math.round(Math.min(2400, innerHeight * DPR)));
    history.replaceState(null, '', mock ? location.pathname : `#p=${it.id}`);
  }
  const go = (d, fade) => { const n = idx + d; if (n < 0 || n >= list.length) { if (playing) stop(); return false; } idx = n; show(fade); return true; };
  function open(it, from) {
    list = from || filtered || items; idx = Math.max(0, list.indexOf(it));
    V.hidden = false; lock(); stage.innerHTML = ''; show(false); $('[data-v-close]').focus({ preventScroll: true });
  }
  function close() { if (V.hidden) return; stop(); V.hidden = true; stage.innerHTML = ''; unlock(); history.replaceState(null, '', location.pathname); }
  function play() {
    const pics = list.filter(i => i.k === 'p'); if (!pics.length) return;
    const cur = list[idx]; list = pics; idx = Math.max(0, pics.indexOf(cur)); if (cur.k !== 'p') show(false);
    playing = true; V.classList.add('playing'); $('#v-play span').textContent = 'Pause'; tick(); hideChrome();
  }
  function tick() {
    clearTimeout(playT); const bar = $('#v-progress i');
    bar.style.transition = 'none'; bar.style.width = '0'; requestAnimationFrame(() => { bar.style.transition = 'width 4.5s linear'; bar.style.width = '100%'; });
    playT = setTimeout(() => { if (go(1, true)) tick(); }, 4500);
  }
  function stop() { playing = false; clearTimeout(playT); clearTimeout(chromeT); V.classList.remove('playing', 'chrome-off'); $('#v-play span').textContent = 'Slideshow'; }
  function hideChrome() { clearTimeout(chromeT); V.classList.remove('chrome-off'); if (playing) chromeT = setTimeout(() => V.classList.add('chrome-off'), 2500); }
  function openFromHash() { const m = location.hash.match(/^#p=([-\w]+)/); const it = m && items.find(i => i.id === m[1]); if (it) open(it); }

  // ---------- Selfie search ----------
  const sheet = $('#sheet');
  const step = s => sheet.querySelectorAll('.step').forEach(el => el.hidden = el.dataset.step !== s);
  const openSheet = () => { step('ask'); sheet.hidden = false; lock(); };
  const closeSheet = () => { if (sheet.hidden) return; sheet.hidden = true; unlock(); };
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
  async function search(file) {
    const url = URL.createObjectURL(file);
    $('#selfie').src = url; step('scan'); note('Getting ready…', 8);
    const faceStyle = `background-image:url("${url}")`;
    if (mock) {
      let p = 8; const t = setInterval(() => { p += 4; note(`Checking ${Math.round(items.length * p / 100)} of ${items.length} photos`, p); if (p >= 100) { clearInterval(t); closeSheet(); showFound(new Set(people[0].items), faceStyle); } }, 60);
      return;
    }
    try {
      const [fa, fj] = await Promise.all([faceApi(), faces || fetch('faces.json').then(r => r.json()).then(j => faces = j)]);
      note('Reading your face…', 55);
      const im = $('#selfie'); await im.decode();
      const me = await fa.detectSingleFace(im, new fa.SsdMobilenetv1Options({ minConfidence: .4 })).withFaceLandmarks().withFaceDescriptor();
      if (!me) { $('#none-title').textContent = "We couldn't see a face"; $('#none-text').textContent = 'Try again in good light, looking straight at the camera.'; step('none'); return; }
      note(`Checking ${items.length} photos…`, 80);
      const pos = new Map(items.map(it => [it.id, it.i])), hit = new Set();
      for (const [id, list] of Object.entries(fj.byId)) {
        if (!pos.has(id)) continue;
        for (const f of list) { const d = decode(f[4]); let s = 0; for (let k = 0; k < 128; k++) s += (d[k] - me.descriptor[k]) ** 2; if (Math.sqrt(s) < .5) { hit.add(pos.get(id)); break; } }
      }
      note('Done', 100);
      if (!hit.size) { $('#none-title').textContent = 'No photos found yet'; $('#none-text').textContent = 'Try a clearer selfie, or tap your face in the list instead.'; step('none'); return; }
      closeSheet(); showFound(hit, faceStyle);
    } catch (e) { console.error(e); $('#none-title').textContent = 'Something went wrong'; $('#none-text').textContent = 'Check your internet and try again.'; step('none'); }
  }

  // ---------- Wire up ----------
  function wire() {
    document.addEventListener('click', e => {
      const t = e.target.closest('.tile'); if (t) return open(items[+t.dataset.i]);
      const sh = e.target.closest('[data-show]'); if (sh) { const o = occs.find(o => o.id === sh.dataset.show); const src = (filtered || items).filter(i => i.occ === o && i.k === 'p'); if (src.length) { open(src[0], src); play(); } return; }
      const m = e.target.closest('[data-more]'); if (m) return expand(m.dataset.more);
      const p = e.target.closest('[data-person]'); if (p) { $$('.person').forEach(x => x.classList.toggle('on', x === p)); return showFound(new Set(people[+p.dataset.person].items), p.querySelector('.ring').getAttribute('style')); }
      if (e.target.closest('[data-find]')) return openSheet();
    });
    $('#found-clear').onclick = clearFound;
    sheet.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet);
    sheet.querySelector('[data-retry]').onclick = () => step('ask');
    sheet.querySelectorAll('[data-pick]').forEach(inp => inp.onchange = () => { const f = inp.files[0]; inp.value = ''; if (f) search(f); });

    $('#v-prev').onclick = () => { stop(); go(-1); }; $('#v-next').onclick = () => { stop(); go(1); };
    $('[data-v-close]').onclick = close;
    $('#v-play').onclick = () => playing ? stop() : play();
    $('#v-dl').onclick = e => { if (list[idx].ph) { e.preventDefault(); toast('Downloads start working once the real photos are in'); } };
    $('#v-share').onclick = async () => {
      const it = list[idx], url = `${location.origin}${location.pathname}${it.ph ? '' : '#p=' + it.id}`;
      const text = `${G.couple} · ${it.occ.name}`;
      if (navigator.share) { try { await navigator.share({ title: text, url }); } catch {} }
      else open_(`https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`);
    };
    const open_ = u => window.open(u, '_blank', 'noopener');
    V.addEventListener('pointermove', hideChrome);
    let sx = null, sy0 = null;
    stage.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy0 = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener('touchend', e => {
      if (sx === null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy0; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { stop(); go(dx < 0 ? 1 : -1); }
      else if (dy > 90) close();
      else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { if (playing) { stop(); } else V.classList.toggle('chrome-off'); }
    });
    stage.addEventListener('click', e => { if (matchMedia('(hover:hover)').matches && e.target === stage) close(); });

    addEventListener('keydown', e => {
      if (!V.hidden) { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') { stop(); go(-1); } if (e.key === 'ArrowRight') { stop(); go(1); } if (e.key === ' ') { e.preventDefault(); playing ? stop() : play(); } }
      else if (!sheet.hidden && e.key === 'Escape') closeSheet();
    });
    addEventListener('hashchange', openFromHash);

    const links = $$('.occ');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(l => { const on = l.dataset.id === e.target.id; l.classList.toggle('on', on); if (on) l.parentElement.scrollTo({ left: l.offsetLeft - 16, behavior: 'smooth' }); });
    }), { rootMargin: '-35% 0px -60% 0px' });
    $$('.occasion').forEach(s => io.observe(s));
    const mark = $('.top-mark');
    new IntersectionObserver(([e]) => mark.classList.toggle('light', !e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' }).observe($('.cover'));
  }

  (async () => { await load(); render(); wire(); })();
})();
