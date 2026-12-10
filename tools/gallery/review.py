# Builds photos/review.json: AI photo lists for the family faces (owner checks them once on photos/review/).
# Same scoring as the album's selfie search (photos.js arcSearch), seeded from known faces.
import json, numpy as np, os
H = os.path.join(os.path.dirname(__file__), '..', '..', 'photos')
m = json.load(open(f'{H}/arc.json')); F = m['faces']; ids = m['ids']
P = np.frombuffer(open(f'{H}/arc.bin', 'rb').read(), dtype=np.int8).reshape(-1, 512).astype(np.float32)
N = P / np.linalg.norm(P, axis=1, keepdims=True)
idx = json.load(open(f'{H}/index.json')); nm = {x['id']: x['n'] for x in idx['items'] if x}
SEEDS = {'pulkit': ('Pulkit', [3958]), 'varsha': ('Varsha', [3959]), 'mom': ('Mom', [6261, 6275]), 'dad': ('Dad', [6262, 6276])}
# Guests with the most photos (face clusters, Dec 10). Owner checks their own; album uses the checks in selfie search only.
GUESTS = [3903, 3894, 546, 1924, 375, 5195, 2382, 1633, 2174, 3919, 4244]
for n, g in enumerate(GUESTS, 1): SEEDS[f'g{n}'] = (f'Guest {n}', [g])
# Look-alike groups: faces this close are almost surely the same person. Moving one photo on the review page moves its group.
G = -np.ones(len(F), int); lead = []
for j in np.argsort([-f[3] * f[4] for f in F]):
    if lead:
        L = np.array(lead); sims = N[L] @ N[j]; k = int(np.argmax(sims))
        if sims[k] >= .6: G[j] = k; continue
    G[j] = len(lead); lead.append(j)
out = {'v': 1, 'people': []}
for key, (name, seeds) in SEEDS.items():
    q = N[seeds].mean(0); q /= np.linalg.norm(q); sc = N @ q
    s = np.where(sc >= .5)[0]
    if len(s) < 3: s = np.where(sc >= .42)[0]
    c = N[s].sum(0); c /= np.linalg.norm(c); cs = N @ c
    ok = (cs >= .55) | ((sc >= .42) & (cs >= .45)); v = np.maximum(cs, sc)
    best = {}
    for j, f in enumerate(F):
        i = f[0]
        if v[j] > best.get(i, (-1,))[0]: best[i] = (float(v[j]), j, bool(ok[j]))
    rows = []
    for i, (val, j, o) in best.items():
        if o or val >= .38:
            f = F[j]; rows.append([ids[i], round(val, 3), 1 if o else 0, round(f[1], 4), round(f[2], 4), round(f[3], 4), round(f[4], 4), int(G[j])])
    rows.sort(key=lambda r: (-r[2], r[1]))  # AI picks first (least sure first), then maybe
    e = {'key': key, 'name': name, 'rows': rows}
    if key.startswith('g'): e['guest'] = 1; e['seeds'] = [int(j) for j in np.argsort(-sc)[:5]]
    out['people'].append(e)
    print(key, 'ai', sum(r[2] for r in rows), 'maybe', sum(1 - r[2] for r in rows))
json.dump(out, open(f'{H}/review.json', 'w'), separators=(',', ':'))
