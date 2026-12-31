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
//   url=zip:<token>  → downloads the link in both sizes and three browsers, on the live album; zip:local:<token> uses this checkout
if (mode === 'zip') {
  const pw = await import('playwright'), { execSync } = await import('node:child_process'), fs = await import('node:fs'), http = await import('node:http'), path = await import('node:path');
  const local = arg.startsWith('local:'), tok = arg.replace('local:', ''), root = path.resolve('../..');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
  if (local) http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); }); }).listen(8811);
  const [, only] = tok.split(','), tk = tok.split(',')[0]; // one case per run: <token>,<browser>-<size>
  if (/firefox/.test(only)) for (const x of ['firefox']) try { execSync(`npx playwright install --with-deps ${x} 2>&1`); } catch (e) { console.log('ZIP install ' + x + ' ' + String(e.stdout).slice(-300).replace(/\n/g, ' ')); }
  for (const [br, size] of [['chromium', 'quick'], ['chromium', 'original'], ['firefox', 'quick'], ['firefox', 'original']].filter(c => !only || only.replace('-private', '') === c.join('-'))) try {
    const priv = /private/.test(only), b = priv ? await (await pw[br].launch()).newContext({ acceptDownloads: true }) : await pw[br].launchPersistentContext('/tmp/profile-' + br + size, { acceptDownloads: true }), p = await b.newPage(), from = {}, errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => /zip/.test(m.text()) && errs.push(m.text())); p.context().on('response', r => { if (/s0-rw|l80/.test(r.url())) { const k = new URL(r.url()).host + ' ' + r.status(); from[k] = (from[k] || 0) + 1; } });
    await p.goto(`${local ? 'http://localhost:8811' : 'https://pulkitvarsha.haritt.com'}/photos/#zip=s:${tk}`); await p.waitForSelector(`#dl-${size}:visible`, { timeout: 40000 });
    const t = Date.now(); const [d] = await Promise.all([p.waitForEvent('download', { timeout: /private/.test(only) ? 60000 : 240000 }), p.click(`#dl-${size}`)]).catch(async e => { throw new Error(e.message.split('\n')[0] + ' · page says: ' + await p.locator('#dl .sheet').innerText()); });
    console.log('ZIP storage ' + JSON.stringify(await p.evaluate(async () => { const e = await navigator.storage.estimate(); return { quotaGB: e.quota / 1e9, usedGB: e.usage / 1e9 }; })) + ` ready after ${((Date.now() - t) / 1000).toFixed(0)}s, failure: ${await d.failure()}`);
    const f = `/tmp/${br}-${size}.zip`; await d.saveAs(f); const secs = (Date.now() - t) / 1000;
    const test = execSync(`unzip -tq ${f}; unzip -l ${f} | tail -1`).toString().trim().replace(/\n/g, ' · ');
    console.log(`ZIP ${br} ${size}: ${secs.toFixed(0)}s, ${(fs.statSync(f).size / 1e6).toFixed(0)} MB, ${test}, ${await p.locator('#done-text').textContent()} ${JSON.stringify(from)} ${errs.join(' | ')}`);
    if (size === 'original') { // every file must equal what Google Drive hands out
      const { createHash } = await import('node:crypto'), md = x => createHash('md5').update(x).digest('hex'), { ids } = await (await fetch(`${E}/zipset/${tk}`)).json();
      execSync(`mkdir -p /tmp/x && unzip -qo ${f} -d /tmp/x`); const have = new Set(fs.readdirSync('/tmp/x').map(n => md(fs.readFileSync('/tmp/x/' + n)))); let same = 0, n = 0; const diff = [];
      await Promise.all(Array.from({ length: 8 }, async () => { while (n < ids.length) { const id = ids[n++]; const h = md(Buffer.from(await (await fetch(`${E}/dl/${id}?name=a.jpg`)).arrayBuffer())); have.has(h) ? same++ : diff.push(id); } }));
      console.log(`ZIP identical to the camera file: ${same} of ${ids.length} ${diff.join(' ')}`);
    }
    execSync(`rm ${f}`); await b.close();
  } catch (e) { console.log(`ZIP ${br} ${size} FAILED ${e.message}`); }
}
