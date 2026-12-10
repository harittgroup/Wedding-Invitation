"""Photos of people named in the album (KV "people"): every photo with a face that matches their face print.
Same idea as Google Photos: name a face once, every photo of that face joins. Writes photos/named.json {name: [ids]}."""
import json, sys, urllib.request
import numpy as np
H = sys.argv[1] if len(sys.argv) > 1 else '../../photos'
m = json.load(open(f'{H}/arc.json')); F = m['faces']; ids = m['ids']
P = np.fromfile(f'{H}/arc.bin', dtype=np.int8).astype(np.float32).reshape(-1, 512); P /= np.linalg.norm(P, axis=1, keepdims=True) + 1e-9
req = urllib.request.Request('https://media.haritt.com/people', headers={'Origin': 'https://pulkitvarsha.haritt.com', 'User-Agent': 'album-build'})
people = json.load(urllib.request.urlopen(req, timeout=30))
by = {}
for j, f in enumerate(F): by.setdefault(ids[f[0]], []).append(j)
def iou(a, b):
    x = max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])); y = max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    return x * y / (a[2] * a[3] + b[2] * b[3] - x * y or 1)
out = {}
for p in people:
    face = p.get('face') or []; cand = by.get(face[0], []) if face else []
    if not cand: continue
    rj = max(cand, key=lambda j: iou(F[j][1:5], face[1:5]))
    if iou(F[rj][1:5], face[1:5]) < .3: continue
    r = P[rj]; acc = r.copy()
    for pid in p['ids']:  # their photos: the face most like the named one
        js = by.get(pid, []); c = P[js] @ r if js else []
        if len(c) and c.max() > .45 and js[int(c.argmax())] != rj: acc += P[js[int(c.argmax())]]
    acc /= np.linalg.norm(acc)
    sc = P @ acc; have = set(p['ids'])
    add = sorted({ids[F[j][0]] for j in np.where(sc >= .55)[0] if F[j][3] >= .02 and F[j][5] >= .5} - have)
    out[p['name']] = add; print(p['name'], len(have), '+', len(add))
json.dump(out, open(f'{H}/named.json', 'w'), separators=(',', ':'))
