#!/usr/bin/env python3
"""Adds flight times to site/routes/<IATA>.json: when each flight on file last took off and landed, in each airport's local time.
The times come from one day of the adsb.lol history (every aircraft's positions for a day), so they are the times flown, not a timetable.
Run after scripts/routes.py:
  python3 -I scripts/times.py <folder holding routes.csv.gz and airports.csv.gz> <folder holding that day's traces/> <day, as 2026-12-29>
  the day's traces: https://github.com/adsblol/globe_history_2026 releases (adsb.lol, ODbL 1.0); join the parts and untar them.
Needs numpy and timezonefinder."""
import sys, os, re, io, csv, gzip, json, glob, collections, datetime, zoneinfo
from multiprocessing import Pool
import numpy as np

src, hist, day = sys.argv[1], sys.argv[2], sys.argv[3]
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

def one(path):
    try:
        raw = open(path, 'rb').read()
        j = json.loads(gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw)
    except Exception: return []
    tr = j.get('trace') or []
    if len(tr) < 5: return []
    cs, cur = [], None
    for p in tr:
        d = p[8] if len(p) > 8 else None
        if d and d.get('flight') and d['flight'].strip(): cur = d['flight'].strip()
        cs.append(cur)
    names = {c for c in cs if c in LEGS}
    if not names: return []
    t = np.array([p[0] for p in tr]) + float(j.get('timestamp') or 0)
    lat = np.array([p[1] for p in tr], dtype=float); lon = np.array([p[2] for p in tr], dtype=float)
    ground = np.array([p[3] == 'ground' for p in tr])
    alt = np.array([-1e5 if p[3] == 'ground' or p[3] is None else float(p[3]) for p in tr])
    gs = np.array([float(p[4]) if p[4] is not None else 0.0 for p in tr])
    csa = np.array([c or '' for c in cs]); found = []
    for name in names:
        idx = np.nonzero(csa == name)[0]; i0, i1 = idx[0], idx[-1] + 1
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
                air = k[~G[gone:][k]]   # the approach: the last point in the air is the landing
                arr = T[gone + int(air[-1])] if len(air) else T[gone + int(k[0])]
                if arr - dep < 600: arr = 0.0
            elif len(dB) and float(dB.min()) < 45.0:
                m = int(np.argmin(dB))   # last heard on the way down: work forward to the landing
                if AL[gone:][m] < AP[b][3] + 14000.0 and T[-1] - T[gone:][m] < 1500 and T[gone:][m] - dep > 600: arr = T[gone:][m] + dB[m] / max(V[gone:][m] * 0.8, 120.0) * 3600.0
            elif not (dB < 40.0).any() and T[-1] - dep > 1200 and float(dB.min()) > 150.0 and i1 < len(t) - 3: continue   # it went somewhere else
            found.append((name, a, b, float(dep), float(arr)))
    return found

if __name__ == '__main__':
    from timezonefinder import TimezoneFinder
    files = glob.glob(os.path.join(hist, '**', 'trace_full_*.json'), recursive=True)
    print(len(files), 'aircraft', flush=True)
    with Pool(os.cpu_count()) as pool: flown = [r for rs in pool.imap_unordered(one, files, chunksize=200) for r in rs]
    print(len(flown), 'flights timed', flush=True)
    tf, zone = TimezoneFinder(), {}
    def local(code, when):
        if code not in zone:
            try: zone[code] = zoneinfo.ZoneInfo(tf.timezone_at(lat=AP[code][1], lng=AP[code][2]) or 'UTC')
            except Exception: zone[code] = datetime.timezone.utc
        d = datetime.datetime.fromtimestamp(when, zone[code]); return d.hour * 60 + d.minute
    best = {}
    for name, a, b, dep, arr in flown:
        k = (name, a, b)
        # a landing time far from what the distance allows belongs to another flight under the same name
        usual = float(np.hypot((AP[a][1] - AP[b][1]) * 60.0, (AP[a][2] - AP[b][2]) * 60.0 * np.cos(np.radians((AP[a][1] + AP[b][1]) / 2)))) / 450.0 + 0.33
        if arr and not (0.5 * usual < (arr - dep) / 3600.0 < 2.2 * usual + 0.25): arr = 0.0
        if k not in best or (arr and not best[k][1]): best[k] = (dep, arr)
    by = collections.defaultdict(lambda: collections.defaultdict(list))
    for (name, a, b), (dep, arr) in best.items(): by[AP[a][0]][AP[b][0]].append([name, local(a, dep), local(b, arr) if arr else -1])
    n = 0
    for path in glob.glob(os.path.join(out, '*.json')):
        doc = json.load(open(path, encoding='utf-8')); code = doc['a']
        doc.pop('t', None); doc.pop('day', None)
        if code in by:
            doc['t'] = {b: sorted(v, key=lambda r: r[1]) for b, v in sorted(by[code].items()) if b in doc['d']}; doc['day'] = day; n += 1
        json.dump(doc, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(n, 'airports with times')
