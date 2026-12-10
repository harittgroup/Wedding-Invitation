// Face prints with ArcFace (InsightFace buffalo_s: SCRFD detector + MobileFaceNet), same models as the photo index.
(() => {
  // Engine and models come from our own server (cached for a year), never a third-party CDN that can be slow in India.
  const ORT = new URL('ort/1.20.1/', document.currentScript?.src || location.href).href;
  const MODELS = new URL('models/', document.currentScript?.src || location.href).href;
  const TPL = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
  let det = null, rec = null, ready = null;

  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  async function fetchModel(url, onBytes) {
    const r = await fetch(url); if (!r.ok) throw new Error('fetch ' + r.status + ' ' + url);
    if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); onBytes?.(b.length); return b; }
    const parts = [], rd = r.body.getReader(); let n = 0;   // sizes may be compressed sizes, so collect, then join
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes?.(value.length); }
    const buf = new Uint8Array(n); let at = 0; for (const p of parts) { buf.set(p, at); at += p.length; }
    return buf;
  }
  // The engine is stored gzipped (3 MB instead of 11 MB) and unpacked on the phone; old browsers get the plain file.
  async function fetchGz(url, onBytes) {
    if (self.DecompressionStream) try {
      const r = await fetch(url + '.gz'); if (!r.ok || !r.body) throw 0;
      const parts = [], rd = r.body.pipeThrough(new DecompressionStream('gzip')).getReader(); let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes?.(value.length); }
      const buf = new Uint8Array(n); let at = 0; for (const p of parts) { buf.set(p, at); at += p.length; }
      if (n > 1e6) return buf;
    } catch {}
    return fetchModel(url, onBytes);
  }
  function load(onProgress) {
    return ready ||= (async () => {
      // int8-stored weights (4 MB instead of 16 MB, same prints: cosine 0.999 vs the full models); the wasm engine is fetched
      // with the models so the progress bar moves for every byte, and everything is cached by the browser after the first time.
      const WASM = 'ort-wasm-simd-threaded.wasm', total = 11246032 + 740347 + 3543537; let got = 0; const tick = n => { got += n; onProgress?.(Math.min(1, got / total)); };
      const get = (url, n) => fetchModel(url, tick, n);
      const [, wb, d, r] = await Promise.all([window.ort ? 0 : script(ORT + 'ort.wasm.min.js'), fetchGz(ORT + WASM, tick), get(MODELS + 'det_500m.q8.onnx'), get(MODELS + 'w600k_mbf.q8.onnx')]);
      ort.env.wasm.wasmPaths = ORT; ort.env.wasm.wasmBinary = wb; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
      const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
      [det, rec] = await Promise.all([ort.InferenceSession.create(d, opt), ort.InferenceSession.create(r, opt)]);
    })();
  }

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function blob(ctx, w, h, mean, std) {
    const px = ctx.getImageData(0, 0, w, h).data, n = w * h, out = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) { out[i] = (px[i * 4] - mean) / std; out[n + i] = (px[i * 4 + 1] - mean) / std; out[2 * n + i] = (px[i * 4 + 2] - mean) / std; }
    return new ort.Tensor('float32', out, [1, 3, h, w]);
  }

  async function detect(src, W, H) {
    const S = 640, k = Math.min(S / W, S / H), c = canvas(S, S), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, Math.round(W * k), Math.round(H * k));
    const o = await det.run({ [det.inputNames[0]]: blob(x, S, S, 127.5, 128) }), outs = det.outputNames.map(n => o[n].data);
    const faces = [];
    [8, 16, 32].forEach((st, si) => {
      const sc = outs[si], bb = outs[si + 3], kp = outs[si + 6], g = S / st;
      for (let a = 0; a < sc.length; a++) {
        if (sc[a] < .5) continue;
        const cell = a >> 1, cx = (cell % g) * st, cy = Math.floor(cell / g) * st;
        const box = [cx - bb[a * 4] * st, cy - bb[a * 4 + 1] * st, cx + bb[a * 4 + 2] * st, cy + bb[a * 4 + 3] * st].map(v => v / k);
        const kps = []; for (let j = 0; j < 5; j++) kps.push([(cx + kp[a * 10 + j * 2] * st) / k, (cy + kp[a * 10 + j * 2 + 1] * st) / k]);
        faces.push({ score: sc[a], box, kps });
      }
    });
    faces.sort((a, b) => b.score - a.score);
    const keep = [], iou = (p, q) => { const w = Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])), h = Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1])), i = w * h; return i / ((p[2] - p[0]) * (p[3] - p[1]) + (q[2] - q[0]) * (q[3] - q[1]) - i); };
    for (const f of faces) if (keep.every(q => iou(f.box, q.box) < .4)) keep.push(f);
    return keep;
  }

  async function embed(src, W, H, kps) {
    // Similarity transform from the five landmarks to ArcFace's 112x112 template (least squares).
    const n = 5, ms = [0, 0], md = [0, 0];
    kps.forEach((p, i) => { ms[0] += p[0] / n; ms[1] += p[1] / n; md[0] += TPL[i][0] / n; md[1] += TPL[i][1] / n; });
    let a = 0, b = 0, ss = 0;
    kps.forEach((p, i) => { const xs = p[0] - ms[0], ys = p[1] - ms[1], xd = TPL[i][0] - md[0], yd = TPL[i][1] - md[1]; a += xs * xd + ys * yd; b += xs * yd - ys * xd; ss += xs * xs + ys * ys; });
    let c = a / ss, s = b / ss;
    // Shrink big photos first so the warp samples a smooth image.
    const scale = Math.hypot(c, s), pre = Math.min(1, scale * 2);
    let img = src, w = W, h = H;
    if (pre < 1) { w = Math.round(W * pre); h = Math.round(H * pre); const t = canvas(w, h), tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(src, 0, 0, w, h); img = t; c /= pre; s /= pre; ms[0] *= pre; ms[1] *= pre; }
    const tx = md[0] - (c * ms[0] - s * ms[1]), ty = md[1] - (s * ms[0] + c * ms[1]);
    const out = canvas(112, 112), x = out.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 112, 112); x.setTransform(c, s, -s, c, tx, ty); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
    const o = await rec.run({ [rec.inputNames[0]]: blob(x, 112, 112, 127.5, 127.5) }), v = Float32Array.from(o[rec.outputNames[0]].data);
    let m = 0; for (const q of v) m += q * q; m = Math.sqrt(m) || 1; for (let i = 0; i < v.length; i++) v[i] /= m;
    return v;
  }

  // The biggest clear face in a selfie, as a unit-length 512-number print (plain and mirrored).
  async function selfie(el) {
    const W = el.naturalWidth || el.width, H = el.naturalHeight || el.height;
    const faces = await detect(el, W, H); if (!faces.length) return null;
    const f = faces.sort((p, q) => (q.box[2] - q.box[0]) * (q.box[3] - q.box[1]) - (p.box[2] - p.box[0]) * (p.box[3] - p.box[1]))[0];
    const main = await embed(el, W, H, f.kps);
    const m = canvas(W, H), mx = m.getContext('2d'); mx.translate(W, 0); mx.scale(-1, 1); mx.drawImage(el, 0, 0);
    const mk = [f.kps[1], f.kps[0], f.kps[2], f.kps[4], f.kps[3]].map(([px, py]) => [W - px, py]);
    const flip = await embed(m, W, H, mk);
    return { prints: [main, flip], box: f.box, score: f.score };
  }

  window.Arc = { load, selfie, detect, embed };
})();
