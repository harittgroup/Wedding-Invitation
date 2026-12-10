# Haritt Albums: builds <album>/review.json with no hand-picked faces.
# Finds the people who appear most (face clusters on ArcFace prints, same scoring as the album's selfie search).
# Wedding/engagement: most-photographed man = first name, woman = second name, plus "Together". Everyone else is
# "Person N" (shown in the album once the owner names them on <album>/review/).
import json, sys, numpy as np
H = sys.argv[1]; TYPE = sys.argv[2] if len(sys.argv) > 2 else 'event'; NAMES = sys.argv[3] if len(sys.argv) > 3 else ''
m = json.load(open(f'{H}/arc.json')); F = m['faces']; ids = m['ids']
P = np.frombuffer(open(f'{H}/arc.bin', 'rb').read(), dtype=np.int8).reshape(-1, 512).astype(np.float32)
N = P / np.maximum(np.linalg.norm(P, axis=1, keepdims=True), 1e-6)
out = {'v': 1, 'people': []}
if len(F) < 5: json.dump(out, open(f'{H}/review.json', 'w')); print('few faces'); sys.exit(0)
size = np.array([f[3] * f[4] for f in F]); det = np.array([f[5] for f in F]); img = np.array([f[0] for f in F])
good = (det >= .6) & (np.array([f[4] for f in F]) >= .05)
# Look-alike groups (also used by the review page to move photos together).
G = -np.ones(len(F), int); lead = []
for j in np.argsort(-size * det):
    if lead:
        sims = N[lead] @ N[j]; k = int(np.argmax(sims))
        if sims[k] >= .6: G[j] = k; continue
    G[j] = len(lead); lead.append(j)
def score(seeds):
    q = N[seeds].mean(0); q /= np.linalg.norm(q); sc = N @ q
    s = np.where(sc >= .5)[0]
    if len(s) < 3: s = np.where(sc >= .42)[0]
    c = N[s].sum(0); c /= np.linalg.norm(c); cs = N @ c
    return sc, cs, (cs >= .55) | ((sc >= .42) & (cs >= .45)), np.maximum(cs, sc)
# Candidate people: biggest look-alike groups, merged when their photo lists overlap.
cnt = {}
for j in range(len(F)):
    if good[j]: cnt.setdefault(G[j], set()).add(img[j])
cands = []
for g, s in sorted(cnt.items(), key=lambda x: -len(x[1]))[:60]:
    mem = [j for j in np.where(G == g)[0] if good[j]]
    seeds = sorted(mem, key=lambda j: -size[j] * det[j])[:5]
    sc, cs, ok, v = score(seeds)
    imgs = set(img[np.where(ok)[0]])
    if len(imgs) < 4: continue
    cen = N[np.where(ok)[0]].mean(0); cen /= np.linalg.norm(cen)
    if any(float(cen @ c['cen']) >= .55 for c in cands): continue   # same face as a person we already have
    male = np.mean([F[j][6] for j in np.where(ok)[0]]) >= .5
    cands.append({'seeds': [int(j) for j in seeds], 'imgs': imgs, 'cen': cen, 'male': male, 'sc': sc, 'cs': cs, 'ok': ok, 'v': v})
cands.sort(key=lambda c: -len(c['imgs']))
def rows_of(c):
    best = {}
    for j, f in enumerate(F):
        i = f[0]
        if c['v'][j] > best.get(i, (-1,))[0]: best[i] = (float(c['v'][j]), j, bool(c['ok'][j]))
    rows = []
    for i, (val, j, o) in best.items():
        if o or val >= .30:
            f = F[j]; rows.append([ids[i], round(val, 3), 1 if o else 0, round(f[1], 4), round(f[2], 4), round(f[3], 4), round(f[4], 4), int(G[j])])
    rows.sort(key=lambda r: (-r[2], r[1]))
    return rows
order = []
names = [x.strip() for x in NAMES.replace(' and ', ' & ').split('&')] if NAMES else []
if TYPE in ('wedding', 'engagement') and len(names) == 2:
    # The couple = the man and woman photographed together most (a parent may have more solo photos than the bride).
    pairs = [(len(x['imgs'] & y['imgs']), x, y) for x in cands[:10] if x['male'] for y in cands[:10] if not y['male']]
    _, man, woman = max(pairs, key=lambda t: t[0]) if pairs else (0, None, None)
    if man and woman:
        order += [('groom', names[0], man, 1), ('bride', names[1], woman, 1)]
        a, b = rows_of(man), rows_of(woman); bi = {r[0]: r for r in b if r[2]}
        both = []
        for r in a:
            if r[2] and r[0] in bi:
                s = bi[r[0]]; x0, y0 = min(r[3], s[3]), min(r[4], s[4]); x1, y1 = max(r[3] + r[5], s[3] + s[5]), max(r[4] + r[6], s[4] + s[6])
                both.append([r[0], min(r[1], s[1]), 1, round(x0, 4), round(y0, 4), round(x1 - x0, 4), round(y1 - y0, 4), r[7]])
        out['people'] += [{'key': 'groom', 'name': names[0], 'main': 1, 'rows': a, 'seeds': man['seeds']}, {'key': 'bride', 'name': names[1], 'main': 1, 'rows': b, 'seeds': woman['seeds']}]
        if both: out['people'].append({'key': 'both', 'name': 'Together', 'main': 1, 'rows': both})
used = [c for _, _, c, _ in order]
n = 0
for c in cands:
    if c in used or n >= 16: continue
    n += 1
    out['people'].append({'key': f'g{n}', 'name': f'Person {n}', 'guest': 1, 'rows': rows_of(c), 'seeds': c['seeds']})
for p in out['people']: print(p['key'], p['name'], 'ai', sum(r[2] for r in p['rows']), 'maybe', sum(1 - r[2] for r in p['rows']))
json.dump(out, open(f'{H}/review.json', 'w'), separators=(',', ':'))
