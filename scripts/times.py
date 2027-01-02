#!/usr/bin/env python3
"""Adds flight times to site/routes/<IATA>.json: when each flight took off and landed on one day, in each airport's local time.
The times come from the adsb.lol history (every aircraft's positions, a file per aircraft per day), so they are the times flown, not a timetable.
Two days in a row are read as one stretch, so a flight that is in the air at midnight UTC keeps its landing, and each airport gets one whole local day.
A flight seen leaving one airport and landing at another is added to the route files when the route list does not have it.
Run after scripts/routes.py:
  python3 -I scripts/times.py <folder holding routes.csv.gz and airports.csv.gz> <a folder of traces for each day, oldest first> <the first day, as 2026-12-29>
  each day's traces: https://github.com/adsblol/globe_history_2026 releases (adsb.lol, ODbL 1.0); join the parts and untar them.
Needs numpy and timezonefinder."""
import sys, os, re, io, csv, gzip, json, glob, collections, datetime, zoneinfo
from multiprocessing import Pool
import numpy as np

src, hists, day = sys.argv[1], sys.argv[2:-1], sys.argv[-1]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'routes')
rows = lambda f: csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))

AP = {}       # ICAO -> (IATA, lat, lon, feet)
with gzip.open(os.path.join(src, 'airports.csv.gz')) as f:
    for r in rows(f):
        if re.match(r'^[A-Z0-9]{3}$', r['IATA'] or ''):
            try: AP[r['ICAO']] = (r['IATA'], float(r['Latitude']), float(r['Longitude']), float(r['AltitudeFeet'] or 0))
            except ValueError: pass
LEGS = collections.defaultdict(set)   # callsign -> (from, to) pairs
with gzip.open(os.path.join(src, 'routes.csv.gz')) as f:
    for r in rows(f):
        if not re.match(r'^[A-Z]{3}[0-9][0-9A-Z]{0,4}$', r['Callsign']): continue
        legs = r['AirportCodes'].split('-')
        for a, b in zip(legs, legs[1:]):
            if a in AP and b in AP and a != b: LEGS[r['Callsign']].add((a, b))

def near(lat, lon, alt, ap, nm, feet):
    """Which points are within nm of the airport and below feet above it (or on the ground)."""
    _, la, lo, el = ap
    d = np.hypot((lat - la) * 60.0, (lon - lo) * 60.0 * np.cos(np.radians(la)))
    return d, (d < nm) & (alt < el + feet)

FLEET = {c[:3] for c in LEGS}          # airlines the route list knows
NAME = re.compile(r'^[A-Z]{3}[0-9][0-9A-Z]{0,4}$')
GRID = collections.defaultdict(list)   # one-degree square -> airports in or beside it
SERVED = {c for v in LEGS.values() for pair in v for c in pair}
for code in SERVED:
    ap = AP[code]
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1): GRID[(int(np.floor(ap[1])) + dy, int(np.floor(ap[2])) + dx)].append(code)

def seen(tr, t, lat, lon, ground, alt, cs):
    """Flights read off the positions alone: on or just above one airport, then on or just above another."""
    out, pa, pi, i, n = [], None, 0, 0, len(tr)
    low = np.nonzero(ground | (alt < 16000.0))[0]
    at = {}
    for i in low:
        best = None
        for code in GRID.get((int(np.floor(lat[i])), int(np.floor(lon[i]))), ()):
            _, la, lo, el = AP[code]
            d = float(np.hypot((lat[i] - la) * 60.0, (lon[i] - lo) * 60.0 * np.cos(np.radians(la))))
            if d < 4.0 and (ground[i] or alt[i] < el + 1500.0) and (best is None or d < best[0]): best = (d, code)
        if best: at[int(i)] = best[1]
    for i in sorted(at):
        q = at[i]
        if pa and q != pa and 600 < t[i] - t[pi] < 20 * 3600:
            mid = [c for c in cs[pi + 1:i] if c]
            if mid:
                name = collections.Counter(mid).most_common(1)[0][0]
                if NAME.match(name) and name[:3] in FLEET:
                    g = [k for k in range(max(0, pi - 400), pi + 1) if at.get(k) == pa and ground[k] and t[pi] - t[k] < 3600]
                    k = i
                    while k + 1 < n and at.get(k + 1) == q and t[k + 1] - t[k] < 600 and not ground[k]: k += 1
                    out.append((name, pa, q, float(t[g[-1]] if g else t[pi]), float(t[k - 1] if ground[k] and k > i else t[k]), 1))
        pa, pi = q, i
    return out

def load(path):
    try:
        raw = open(path, 'rb').read()
        j = json.loads(gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw)
    except Exception: return []
    t0 = float(j.get('timestamp') or 0)
    return [[p[0] + t0] + p[1:] for p in (j.get('trace') or [])]

def one(paths):
    tr = [p for path in paths for p in load(path)]
    if len(tr) < 5: return []
    cs, cur = [], None
    for p in tr:
        d = p[8] if len(p) > 8 else None
        if d and d.get('flight') and d['flight'].strip(): cur = d['flight'].strip()
        cs.append(cur)
    if not any(c and c[:3] in FLEET for c in cs): return []
    names = {c for c in cs if c in LEGS}
    t = np.array([p[0] for p in tr])
    lat = np.array([p[1] for p in tr], dtype=float); lon = np.array([p[2] for p in tr], dtype=float)
    ground = np.array([p[3] == 'ground' for p in tr])
    alt = np.array([-1e5 if p[3] == 'ground' or p[3] is None else float(p[3]) for p in tr])
    gs = np.array([float(p[4]) if p[4] is not None else 0.0 for p in tr])
    csa = np.array([c or '' for c in cs]); found = seen(tr, t, lat, lon, ground, alt, cs)
    runs = []   # each stretch under one name; a long wait on the ground under the same name starts a new one
    for name in names:
        idx = np.nonzero(csa == name)[0]; start = 0
        for n in range(1, len(idx) + 1):
            if n == len(idx) or idx[n] != idx[n - 1] + 1 or (t[idx[n]] - t[idx[n - 1]] > 7200 and alt[idx[n - 1]] < 12000.0):
                runs.append((name, idx[start:n])); start = n
    for name, idx in runs:
        i0, i1 = idx[0], idx[-1] + 1
        # the taxi out comes before the callsign is first heard: take the minutes before it too
        while i0 > 0 and csa[i0 - 1] == '' and t[idx[0]] - t[i0 - 1] < 1500: i0 -= 1
        T, LA, LO, AL, G, V = t[i0:i1], lat[i0:i1], lon[i0:i1], alt[i0:i1], ground[i0:i1], gs[i0:i1]
        for a, b in LEGS[name]:
            dA, nA = near(LA, LO, AL, AP[a], 6.0, 3000.0)
            if nA.any():
                first = int(np.argmax(nA)); away = np.nonzero(dA[first:] > 12.0)[0]
                if not len(away): continue
                gone = first + int(away[0]); gnd = np.nonzero(G[first:gone] & nA[first:gone])[0]
                dep = T[first + int(gnd[-1])] if len(gnd) else T[first]
            elif dA[0] < 45.0 and AL[0] < AP[a][3] + 14000.0 and float(dA.max()) > 60.0:
                # first heard on the climb out, where no receiver sees the runway: work back to the takeoff from the distance flown
                gone = 0; dep = T[0] - dA[0] / max(V[0] * 0.8, 120.0) * 3600.0
            else: continue
            dB, nB = near(LA[gone:], LO[gone:], AL[gone:], AP[b], 6.0, 2500.0)
            arr = 0.0
            if nB.any():
                k = np.nonzero(nB)[0]; tk = T[gone:][k]; cut = np.nonzero(np.diff(tk) > 600)[0]
                if len(cut): k = k[:int(cut[0]) + 1]
                air = k[~G[gone:][k]]; down = k[G[gone:][k]]   # the approach: the last point in the air before the wheels are down is the landing
                if len(down) and (air < down[0]).any(): air = air[air < down[0]]
                arr = T[gone + int(air[-1])] if len(air) else T[gone + int(k[0])]
                if arr - dep < 600: arr = 0.0
            elif len(dB) and float(dB.min()) < 45.0:
                m = int(np.argmin(dB))   # last heard on the way down: work forward to the landing
                if AL[gone:][m] < AP[b][3] + 14000.0 and T[-1] - T[gone:][m] < 1500 and T[gone:][m] - dep > 600: arr = T[gone:][m] + dB[m] / max(V[gone:][m] * 0.8, 120.0) * 3600.0
            elif not (dB < 40.0).any() and T[-1] - dep > 1200 and float(dB.min()) > 150.0 and i1 < len(t) - 3: continue   # it went somewhere else
            found.append((name, a, b, float(dep), float(arr), 0))
    return found

if __name__ == '__main__':
    from timezonefinder import TimezoneFinder
    planes = collections.defaultdict(list)
    for h in hists:
        for f in sorted(glob.glob(os.path.join(h, '**', 'trace_full_*.json'), recursive=True)): planes[os.path.basename(f)].append(f)
    print(len(planes), 'aircraft', flush=True)
    with Pool(os.cpu_count()) as pool: flown = [r for rs in pool.imap_unordered(one, list(planes.values()), chunksize=200) for r in rs]
    print(len(flown), 'flights timed,', sum(r[5] for r in flown), 'read off the positions', flush=True)
    utc = datetime.timezone.utc
    d0 = datetime.datetime.strptime(day, '%Y-%m-%d').replace(tzinfo=utc)
    w0, w1 = d0.timestamp(), d0.timestamp() + 86400.0 * len(hists)
    tf, zone = TimezoneFinder(), {}
    def at(code, when):
        if code not in zone:
            try: zone[code] = zoneinfo.ZoneInfo(tf.timezone_at(lat=AP[code][1], lng=AP[code][2]) or 'UTC')
            except Exception: zone[code] = utc
        return datetime.datetime.fromtimestamp(when, zone[code])
    local = lambda code, when: (lambda d: d.hour * 60 + d.minute)(at(code, when))
    pick = {}
    def whole(code):
        """The local day the files cover best: all of it, with room after it for the landings. Its date, and where it starts and ends."""
        if code not in pick:
            best = None
            for n in range(-1, len(hists) + 1):
                d = (d0 + datetime.timedelta(days=n)).date(); z = at(code, w0).tzinfo
                a = datetime.datetime(d.year, d.month, d.day, tzinfo=z).timestamp(); b = a + 86400.0
                score = max(0.0, min(b, w1) - max(a, w0)) + min(6 * 3600.0, max(0.0, w1 - b))
                if best is None or score > best[0] + 1: best = (score, d, a, b)
            pick[code] = best[1:]
        return pick[code]
    usual = lambda a, b: float(np.hypot((AP[a][1] - AP[b][1]) * 60.0, ((AP[a][2] - AP[b][2] + 180.0) % 360.0 - 180.0) * 60.0 * np.cos(np.radians((AP[a][1] + AP[b][1]) / 2)))) / 450.0 + 0.33
    every = collections.defaultdict(list)
    for name, a, b, dep, arr, pos in flown:
        # a landing time far from what the distance allows belongs to another flight under the same name
        if arr and not (0.5 * usual(a, b) < (arr - dep) / 3600.0 < 2.2 * usual(a, b) + 0.25):
            if pos: continue
            arr = 0.0
        if pos and not arr: continue
        every[(name, a, b)].append((dep, arr, pos))
    by = collections.defaultdict(lambda: collections.defaultdict(list)); new = collections.defaultdict(lambda: collections.defaultdict(set))
    for (name, a, b), v in every.items():
        d, lo, hi = whole(a)
        # the flight on the airport's day; one from the day beside it only for the hours of that day the files miss
        on = [r for r in v if lo <= r[0] < hi] or [r for r in v if not (max(lo, w0) <= r[0] - round((r[0] - lo) / 86400.0) * 86400.0 < min(hi, w1))]
        if not on: continue
        on.sort(key=lambda r: (not r[1], r[2], r[0])); dep, arr, pos = on[0]
        if not arr:   # no landing heard that day: the landing of the same flight on the day beside it, when it left at the same time
            for r in v:
                if r[1] and abs((local(a, r[0]) - local(a, dep) + 720) % 1440 - 720) <= 45: arr = dep + (r[1] - r[0]); break
        by[AP[a][0]][AP[b][0]].append([name, local(a, dep), local(b, arr) if arr else -1])
        if all(r[2] for r in v): new[AP[a][0]][AP[b][0]].add(name)
    days = {AP[c][0]: str(whole(c)[0]) for c in AP if AP[c][0] in by and c in zone}
    docs = {}
    for path in glob.glob(os.path.join(out, '*.json')):
        doc = json.load(open(path, encoding='utf-8')); docs[doc['a']] = (path, doc)
    flies = {c: {cs[:3] for v in doc['d'].values() for cs in v.split(' ')} for c, (_, doc) in docs.items()}
    names = {}
    for _, doc in docs.values(): names.update(doc.get('al') or {})
    n = added = 0
    for code, (path, doc) in docs.items():
        doc.pop('t', None); doc.pop('day', None)
        if code not in by: continue
        t = {}
        for b, v in sorted(by[code].items()):
            if b not in docs: continue
            have = set(doc['d'][b].split(' ')) if b in doc['d'] else set()
            # a flight the route list lacks joins it when its airline already flies from both airports
            more = {cs for cs in new[code].get(b, ()) if cs not in have and cs[:3] in flies[code] and cs[:3] in flies[b]}
            if more:
                doc['d'][b] = ' '.join(sorted(have | more)); doc['c2'].setdefault(b, docs[b][1]['c']); docs[b][1]['c2'].setdefault(code, doc['c'])
                docs[b][1]['i'][code] = len(have | more); added += len(more); have |= more
                for cs in more:
                    if cs[:3] in names: doc['al'].setdefault(cs[:3], names[cs[:3]])
            rows = sorted((r for r in v if r[0] in have), key=lambda r: r[1])
            if rows: t[b] = rows
        if t: doc['t'] = t; doc['day'] = days[code]; n += 1
    for path, doc in docs.values():
        for k in ('d', 'i', 'c2', 'al'): doc[k] = dict(sorted(doc[k].items()))
        json.dump(doc, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(n, 'airports with times,', added, 'flights added to the route files')
