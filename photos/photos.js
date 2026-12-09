(() => {
  const G = window.GALLERY, $ = s => document.querySelector(s);
  const body = document.body;

  // Seeded random so the mock stays the same on every visit.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  G.occasions.forEach(o => {
    if (!o.photos) o.photos = Array.from({ length: o.count }, (_, i) => {
      const r = rnd() < .68 ? .75 : (rnd() < .8 ? 1.5 : 1);
      return { mock: true, r, n: i + 1, h: o.tone[0] + Math.round(rnd() * 24 - 12), s: o.tone[1], x: Math.round(rnd() * 80 + 10), y: Math.round(rnd() * 60 + 10) };
    });
    o.photos.forEach(p => { p.r = p.r || p.w / p.h; p.occ = o; });
  });
  const all = G.occasions.flatMap(o => o.photos);

  const phStyle = p => `--h:${p.h};--s:${p.s};--x:${p.x}%;--y:${p.y}%;--r:${p.r}`;
  const media = (p, big) => p.mock
    ? `<div class="ph" style="${phStyle(p)}" data-n="${p.occ.en} · ${p.n}"></div>`
    : `<img src="${big ? p.src : p.thumb}" alt="${p.occ.en} photo ${p.n}" loading="lazy" decoding="async" width="${p.w}" height="${p.h}">`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // Hero
  $('#total').textContent = `${plural(all.length, 'photo')} · ${G.occasions.length} occasions`;
  $('#dl-all').href = G.driveAll;
  const c = G.cover || all.find(p => p.occ.id === 'wedding' && p.r > 1) || all[0];
  if (c.mock) $('#cover').setAttribute('style', phStyle(c)); else $('#cover').outerHTML = `<img src="${c.src}" alt="Pulkit and Varsha">`;

  // Nav + sections
  $('#occ-track').innerHTML = G.occasions.map(o =>
    `<a class="occ" href="#${o.id}" data-id="${o.id}"><b>${o.hi}</b><small data-c>${o.photos.length}</small></a>`).join('');
  $('#sections').innerHTML = G.occasions.map(o => `
    <section class="occasion" id="${o.id}" aria-labelledby="h-${o.id}">
      <div class="occ-head">
        <div><h2 id="h-${o.id}">${o.hi}<em>${o.en}</em></h2><p>${o.when} · <span data-c>${plural(o.photos.length, 'photo')}</span></p></div>
        <a class="btn small ghost" href="${o.drive}" target="_blank" rel="noopener"><svg><use href="#i-down"/></svg>Download ${o.en}</a>
      </div>
      <div class="grid">${o.photos.map(p => `<button class="tile" type="button" style="--r:${p.r}" data-i="${all.indexOf(p)}" aria-label="Open ${p.occ.en} photo ${p.n}">${media(p)}</button>`).join('')}</div>
      <p class="occ-empty" hidden>Is function mein aapki koi photo nahi mili.</p>
    </section>`).join('');

  const links = [...document.querySelectorAll('.occ')];
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    links.forEach(l => { const on = l.dataset.id === e.target.id; l.classList.toggle('on', on); if (on) l.scrollIntoView({ inline: 'nearest', block: 'nearest' }); });
  }), { rootMargin: '-40% 0px -55% 0px' });
  document.querySelectorAll('.occasion').forEach(s => io.observe(s));

  // Scroll lock shared by sheet + lightbox
  let locks = 0, y = 0;
  const lock = () => { if (!locks++) { y = scrollY; body.classList.add('locked'); } };
  const unlock = () => { if (!--locks) { body.classList.remove('locked'); scrollTo(0, y); } };

  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2400); };

  // Lightbox
  let list = all, idx = 0;
  const lb = $('#lb');
  const showLb = () => {
    const p = list[idx];
    $('#lb-img').innerHTML = media(p, true);
    $('#lb-meta').innerHTML = `<b>${p.occ.hi}</b>${idx + 1} / ${list.length}`;
    $('#lb-dl').href = p.mock ? '#' : p.src;
    $('#lb-prev').disabled = idx === 0; $('#lb-next').disabled = idx === list.length - 1;
  };
  const go = d => { const n = idx + d; if (n < 0 || n >= list.length) return; idx = n; showLb(); };
  const openLb = i => { list = filtered || all; idx = list.indexOf(all[i]); lb.hidden = false; lock(); showLb(); $('[data-lb-close]').focus(); };
  const closeLb = () => { if (lb.hidden) return; lb.hidden = true; unlock(); document.querySelector(`.tile[data-i="${all.indexOf(list[idx])}"]`)?.focus({ preventScroll: true }); };
  $('#sections').addEventListener('click', e => { const t = e.target.closest('.tile'); if (t) openLb(+t.dataset.i); });
  $('#lb-prev').onclick = () => go(-1); $('#lb-next').onclick = () => go(1);
  $('[data-lb-close]').onclick = closeLb;
  $('#lb-dl').addEventListener('click', e => { if (list[idx].mock) { e.preventDefault(); toast('Download will work once real photos are added'); } });
  $('#lb-share').onclick = async () => {
    const p = list[idx], url = p.mock ? location.href : new URL(p.src, location.href).href;
    if (navigator.share) { try { await navigator.share({ title: 'Pulkit & Varsha', url }); } catch {} }
    else { await navigator.clipboard?.writeText(url); toast('Link copied'); }
  };
  let sx = null;
  $('#lb-stage').addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true });
  $('#lb-stage').addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); sx = null; });
  $('#lb-stage').addEventListener('click', e => { if (e.target.id === 'lb-stage') closeLb(); });

  // Find my photos
  const sheet = $('#sheet');
  const step = s => sheet.querySelectorAll('.step').forEach(el => el.hidden = el.dataset.step !== s);
  const openSheet = () => { step('ask'); sheet.hidden = false; lock(); sheet.querySelector('.btn').focus(); };
  const closeSheet = () => { if (sheet.hidden) return; sheet.hidden = true; unlock(); clearInterval(timer); };
  document.querySelectorAll('[data-find]').forEach(b => b.onclick = openSheet);
  sheet.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet);
  sheet.querySelector('[data-retry]').onclick = () => step('ask');

  let timer, filtered = null;
  sheet.querySelectorAll('[data-pick]').forEach(inp => inp.onchange = () => {
    const f = inp.files[0]; inp.value = ''; if (!f) return;
    const url = URL.createObjectURL(f);
    $('#selfie').src = url; $('#found-face').style.backgroundImage = `url("${url}")`;
    step('scan');
    // Mock scan. The real build compares the selfie with face prints made ahead of time, all on the phone.
    let done = 0; const total = all.length;
    timer = setInterval(() => {
      done = Math.min(total, done + Math.ceil(total / 40));
      $('#scan-note').textContent = `Checked ${done} of ${total} photos`;
      $('#scan-bar').style.width = (done / total * 100) + '%';
      if (done >= total) { clearInterval(timer); setTimeout(() => showFound(all.filter(() => rnd() < .14)), 350); }
    }, 50);
  });

  const showFound = hits => {
    closeSheet();
    if (!hits.length) { openSheet(); step('none'); return; }
    filtered = hits;
    document.querySelectorAll('.tile').forEach(t => t.classList.toggle('me', hits.includes(all[+t.dataset.i])));
    document.querySelectorAll('.grid').forEach(g => g.classList.add('filtering'));
    G.occasions.forEach(o => {
      const n = hits.filter(p => p.occ === o).length, sec = document.getElementById(o.id);
      sec.querySelector('[data-c]').textContent = `${plural(n, 'photo')} of you`;
      sec.querySelector('.occ-empty').hidden = n > 0;
      document.querySelector(`.occ[data-id="${o.id}"] [data-c]`).textContent = n;
    });
    $('#found-count').textContent = `We found ${plural(hits.length, 'photo')} of you`;
    $('#found-split').textContent = G.occasions.map(o => [o.en, hits.filter(p => p.occ === o).length]).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(' · ');
    $('#found').hidden = false;
    document.getElementById('sections').scrollIntoView({ behavior: 'smooth' });
  };
  $('#found-clear').onclick = () => {
    filtered = null; $('#found').hidden = true;
    document.querySelectorAll('.grid').forEach(g => g.classList.remove('filtering'));
    G.occasions.forEach(o => {
      const sec = document.getElementById(o.id);
      sec.querySelector('[data-c]').textContent = plural(o.photos.length, 'photo');
      sec.querySelector('.occ-empty').hidden = true;
      document.querySelector(`.occ[data-id="${o.id}"] [data-c]`).textContent = o.photos.length;
    });
  };

  addEventListener('keydown', e => {
    if (!lb.hidden) { if (e.key === 'Escape') closeLb(); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }
    else if (!sheet.hidden && e.key === 'Escape') closeSheet();
  });
})();
