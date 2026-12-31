// Zip download checks on the live album (Gallery QA workflow).
//   url=probe:<zipset token>  → speed, sizes and errors of every photo of that link
const [mode, arg] = [process.env.URL.split(':')[0], process.env.URL.split(':').slice(1).join(':')];
const E = 'https://media.haritt.com';
if (mode === 'probe') {
  const { ids } = await (await fetch(`${E}/zipset/${arg}`)).json();
  for (const [tag, url, n, conc] of [['original', id => `${E}/dl/${id}?name=a.jpg`, ids.length, 8], ['w2560', id => `${E}/img/${id}/w2560`, ids.length, 8], ['w2560 again', id => `${E}/img/${id}/w2560`, ids.length, 8]]) {
    const t0 = Date.now(), ms = [], st = {}; let bytes = 0, i = 0; const big = [];
    await Promise.all(Array.from({ length: conc }, async () => { while (i < n) { const id = ids[i++], t = Date.now(); try { const r = await fetch(url(id)); const b = await r.arrayBuffer(); st[r.status] = (st[r.status] || 0) + 1; bytes += b.byteLength; big.push(b.byteLength); } catch (e) { st.err = (st.err || 0) + 1; } ms.push(Date.now() - t); } }));
    ms.sort((a, b) => a - b); big.sort((a, b) => a - b);
    console.log(`PROBE ${tag}: ${n} photos ${(bytes / 1e6).toFixed(0)} MB in ${((Date.now() - t0) / 1000).toFixed(1)}s status ${JSON.stringify(st)} ms p50 ${ms[n >> 1]} p95 ${ms[Math.floor(n * .95)]} max ${ms[n - 1]} · size p50 ${(big[n >> 1] / 1e6).toFixed(2)} max ${(big.at(-1) / 1e6).toFixed(1)} MB`);
  }
  const l = await fetch(`https://lh3.googleusercontent.com/d/${ids[0]}=w2560`, { headers: { Origin: 'https://pulkitvarsha.haritt.com' } }); console.log('PROBE lh3 cors', l.status, l.headers.get('access-control-allow-origin'), l.headers.get('content-type'));
}
//   url=sizes:<zipset token>  → weight and resolution of each Google rendition, 40 photos
if (mode === 'sizes') {
  const sharp = (await import('sharp')).default, all = (await (await fetch(`${E}/zipset/${arg}`)).json()).ids, ids = all.filter((_, i) => i % Math.ceil(all.length / 40) === 0);
  await Promise.all(['s0-d', 's0', 's0-l90', 's0-rw', 'w4096-h4096', 'w4096-h4096-rw', 'w2560-h2560', 'w2560-h2560-rw', 'w2560-h2560-l80', 'w2048-h2048'].map(async s => {
    let bytes = 0, bad = 0, ty = '', dims = [], re = 0;
    await Promise.all(ids.map(async (id, i) => { const r = await fetch(`https://lh3.googleusercontent.com/d/${id}=${s}`); if (!r.ok) return bad++; const b = Buffer.from(await r.arrayBuffer()); bytes += b.length; ty = r.headers.get('content-type'); if (i < 6) { const m = await sharp(b).metadata(); dims.push(m.width + 'x' + m.height); re += (await sharp(b).jpeg({ quality: 88 }).toBuffer()).length; } }));
    console.log(`PROBE ${s}: avg ${(bytes / (ids.length - bad) / 1e6).toFixed(2)} MB, all 341 ≈ ${(bytes / (ids.length - bad) * all.length / 1e6).toFixed(0)} MB, bad ${bad}, ${ty}, ${dims.join(' ')}, resaved q88 avg ${(re / 6e6).toFixed(2)} MB`);
  }));
}
