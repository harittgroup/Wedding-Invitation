"""ArcFace face prints for every photo (InsightFace: SCRFD-10G detector, MobileFaceNet prints, same print model as the
selfie search in the browser). Writes photos/arc.json + photos/arc.bin and rebuilds the couple and people groups in
photos/index.json from these prints."""
import base64, io, json, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
from insightface.model_zoo import get_model
from insightface.app.common import Face

ROOT = sys.argv[1] if len(sys.argv) > 1 else '../../photos'
MODELS = os.environ.get('MODELS', '/tmp/buffalo_l')
SCALE = 320  # int8 = round(value * SCALE); unit prints rarely go past 0.35 per number

idx = json.load(open(f'{ROOT}/index.json'))
items = idx['items']
old_faces = json.load(open(f'{ROOT}/faces.json'))['byId']
data_js = open(f'{ROOT}/data.js').read()

det = get_model(f'{MODELS}/det_10g.onnx'); det.prepare(ctx_id=-1, input_size=(1024, 1024), det_thresh=0.5)
rec = get_model(f'{ROOT}/models/w600k_mbf.onnx'); rec.prepare(ctx_id=-1)
ga = get_model(f'{MODELS}/genderage.onnx'); ga.prepare(ctx_id=-1)

# ---------- cache ----------
# Saved faces keep their numbers (review.py seeds and saved picks point at them): new faces are only ever added at the end.
cache, old_faces_arr, old_prints = {}, [], None
try:
    meta = json.load(open(f'{ROOT}/arc.json')); raw = np.fromfile(f'{ROOT}/arc.bin', dtype=np.int8).reshape(-1, 512)
    for k, (pi, x, y, w, h, s, g) in enumerate(meta['faces']):
        cache.setdefault(meta['ids'][pi], []).append(([x, y, w, h, s, g], raw[k]))
    for pid in meta.get('none', []): cache.setdefault(pid, [])
    keep = [k for k, f in enumerate(meta['faces']) if meta['ids'][f[0]] in {it['id'] for it in items}]
    old_faces_arr = [[meta['ids'][meta['faces'][k][0]], *meta['faces'][k][1:]] for k in keep]; old_prints = raw[keep]
    print(f'cache: {len(cache)} photos')
except Exception as e:
    print('no cache', e)

def fetch(pid):
    for i in range(4):
        try:
            with urllib.request.urlopen(f'https://lh3.googleusercontent.com/d/{pid}=w2048', timeout=60) as r:
                buf = np.frombuffer(r.read(), np.uint8)
            im = cv2.imdecode(buf, cv2.IMREAD_COLOR)
            if im is not None: return im
        except Exception:
            time.sleep(2 + i * 3)
    return None

new = []  # (pid, box, print) found in this run

def scan(im, d):
    H, W = im.shape[:2]; out = []
    bb, kk = d.detect(im, max_num=0)
    for b, k in zip(bb, kk):
        f = Face(bbox=b[:4], kps=k, det_score=b[4])
        rec.get(im, f); ga.get(im, f)
        e = np.clip(np.round(f.normed_embedding * SCALE), -127, 127).astype(np.int8)
        out.append(([round(float(b[0]) / W, 4), round(float(b[1]) / H, 4), round(float(b[2] - b[0]) / W, 4), round(float(b[3] - b[1]) / H, 4), round(float(b[4]), 3), int(f.gender)], e))
    return out

def iou4(a, b):
    x = max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])); y = max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    return x * y / (a[2] * a[3] + b[2] * b[3] - x * y or 1)

# Close-ups: at 1024 the detector misses faces that fill most of the photo (e.g. a child's face up close).
# BIG=1 looks at every photo again at a small size and adds only faces that were not found before.
if os.environ.get('BIG'):
    big = get_model(f'{MODELS}/det_10g.onnx'); big.prepare(ctx_id=-1, input_size=(448, 448), det_thresh=0.6)
    allp = [it['id'] for it in items if it['id'] in cache]; t0 = time.time(); added = 0
    with ThreadPoolExecutor(8) as pool:
        for n, (pid, im) in enumerate(zip(allp, pool.map(fetch, allp))):
            if im is None: continue
            have = [b for b, _ in cache[pid]]
            for box, e in scan(im, big):
                if box[2] < 0.12 or any(iou4(box, h) > 0.3 for h in have): continue
                new.append((pid, box, e)); have.append(box); added += 1
            if n % 200 == 0: print(f'big {n}/{len(allp)} +{added} {time.time() - t0:.0f}s', flush=True)
    print(f'big faces added: {added}')

todo = [it['id'] for it in items if it['id'] not in cache]
print(f'to scan: {len(todo)} of {len(items)}')
t0 = time.time()
with ThreadPoolExecutor(8) as pool:
    for n, (pid, im) in enumerate(zip(todo, pool.map(fetch, todo))):
        if im is None: print('skip', pid); continue
        out = scan(im, det)
        new += [(pid, b, e) for b, e in out]
        cache[pid] = out
        if n % 100 == 0: print(f'{n}/{len(todo)} {time.time() - t0:.0f}s', flush=True)

# ---------- save prints ----------
ids = [it['id'] for it in items]
pos = {pid: i for i, pid in enumerate(ids)}
faces = [[pos[f[0]], *f[1:]] for f in old_faces_arr]; prints = list(old_prints) if old_prints is not None else []
faces += [[pos[pid], *box] for pid, box, e in new if pid in pos]; prints += [e for pid, box, e in new if pid in pos]
seen = {ids[f[0]] for f in faces}
none = [pid for pid in ids if pid in cache and pid not in seen]
P = np.array(prints, dtype=np.int8).reshape(-1, 512)
P.tofile(f'{ROOT}/arc.bin')
json.dump({'v': int(time.time()), 'scale': SCALE, 'ids': ids, 'faces': faces, 'none': none}, open(f'{ROOT}/arc.json', 'w'), separators=(',', ':'))
print(f'saved {len(faces)} faces')

# ---------- groups ----------
E = P.astype(np.float32) / SCALE
E /= np.linalg.norm(E, axis=1, keepdims=True) + 1e-9
F = np.array(faces, dtype=np.float32)  # i, x, y, w, h, score, gender
fi = F[:, 0].astype(int)
good = (F[:, 4] >= 0.02) & (F[:, 5] >= 0.55)

def iou(a, b):
    x = max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])); y = max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    return x * y / (a[2] * a[3] + b[2] * b[3] - x * y or 1)

def ref_face(ref):
    pid, k = ref; box = old_faces[pid][k][:4]; i = pos[pid]
    cand = [j for j in np.where(fi == i)[0]]
    return max(cand, key=lambda j: iou(F[j, 1:5], box))

def person(seed_vec, hi=0.45, lo=0.40):
    """Every photo with this face: close to the seed, or to the average of the sure matches. One face per photo."""
    s = E @ seed_vec
    sure = good & (s >= hi)
    c = E[sure].mean(0); c /= np.linalg.norm(c)
    s2 = np.maximum(s, E @ c)
    hit = (s2 >= lo) & (F[:, 4] >= 0.015)
    best = {}
    for j in np.where(hit)[0]:
        if fi[j] not in best or s2[j] > s2[best[fi[j]]]: best[fi[j]] = j
    return best, s2

couple = idx.get('couple')
REF = {k: json.loads(v) for k, v in re.findall(r'(groom|bride):\s*(\[[^\]]*\])', (data_js.split('faces:') + [''])[1][:300])}
if 'groom' in REF and 'bride' in REF:
    gj, bj = ref_face(REF['groom']), ref_face(REF['bride'])
    g, gs = person(E[gj]); b, bs = person(E[bj])
    for i in set(g) & set(b):  # same face can't be both
        if g[i] == b[i]:
            if gs[g[i]] >= bs[b[i]]: del b[i]
            else: del g[i]
    both = sorted(set(g) & set(b))
    rep = lambda j: [int(fi[j]), *[round(float(v), 4) for v in F[j, 1:5]]]
    gx, bx = F[gj, 1:5], F[bj, 1:5]
    x0, y0 = min(gx[0], bx[0]), min(gx[1], bx[1]); x1, y1 = max(gx[0] + gx[2], bx[0] + bx[2]), max(gx[1] + gx[3], bx[1] + bx[3])
    couple = {'groom': {'rep': rep(gj), 'items': sorted(int(i) for i in g)}, 'bride': {'rep': rep(bj), 'items': sorted(int(i) for i in b)},
              'both': {'rep': [int(fi[gj]), round(float(x0), 4), round(float(y0), 4), round(float(x1 - x0), 4), round(float(y1 - y0), 4)], 'items': [int(i) for i in both]}}
    print(f"couple: groom {len(g)}, bride {len(b)}, together {len(both)}")

# Everyone else: greedy clusters on clear faces, then merge close groups, then fill each group with person().
order = np.where(good)[0]; order = order[np.argsort(-F[order, 4])]
cents, members = [], []
for j in order:
    if cents:
        sims = np.array(cents) @ E[j]; k = int(np.argmax(sims))
        if sims[k] >= 0.45:
            members[k].append(j); c = E[members[k]].mean(0); cents[k] = c / np.linalg.norm(c); continue
    cents.append(E[j].copy()); members.append([j])
merged = True
while merged:
    merged = False
    C = np.array(cents); S = C @ C.T; np.fill_diagonal(S, -1)
    a, b2 = np.unravel_index(np.argmax(S), S.shape)
    if S[a, b2] >= 0.55:
        members[a] += members[b2]; c = E[members[a]].mean(0); cents[a] = c / np.linalg.norm(c)
        del cents[b2]; del members[b2]; merged = True
people = []
for c, m in zip(cents, members):
    if len({fi[j] for j in m}) < 3: continue
    best, _ = person(c, hi=0.42, lo=0.40)
    j0 = max(m, key=lambda j: F[j, 4] * F[j, 5])
    fem = float(np.mean(F[m, 6] == 0))
    people.append({'rep': [int(fi[j0]), *[round(float(v), 4) for v in F[j0, 1:5]]], 'items': sorted(int(i) for i in best), 'f': round(fem, 2)})
people.sort(key=lambda p: -len(p['items']))
people = people[:60]

# Mom and Dad: the two faces seen most on the anniversary day who are not the couple.
an = re.search(r'id:\s*"anniversary".*?from:\s*"([^"]+)",\s*to:\s*"([^"]+)"', data_js)
parents = None
if an and couple:
    a0, a1 = an.group(1), an.group(2)
    day = {i for i, it in enumerate(items) if it.get('t') and a0 <= it['t'] < a1}
    cpl = set(couple['groom']['items']) | set(couple['bride']['items'])
    ranked = sorted([p for p in people if len(set(p['items']) & cpl) / max(1, len(p['items'])) < .5], key=lambda p: -len(set(p['items']) & day))[:2]
    if len(ranked) == 2 and all(len(set(p['items']) & day) >= 5 for p in ranked):
        mom, dad = sorted(ranked, key=lambda p: -p['f'])
        parents = {'mom': mom, 'dad': dad}
        print(f"parents: mom {len(mom['items'])} (f {mom['f']}), dad {len(dad['items'])} (f {dad['f']})")

idx['couple'] = couple; idx['people'] = people; idx['parents'] = parents; idx['arc'] = 1
json.dump(idx, open(f'{ROOT}/index.json', 'w'), separators=(',', ':'))
print(f'people groups: {len(people)}; top sizes', [len(p["items"]) for p in people[:10]])
