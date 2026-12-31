#!/usr/bin/env python3
"""Builds site/routes/<IATA>.json: for each airport, the flights that leave it for each other airport, and how many arrive from each.
The flight command reads these files to list the flights on a route.
Run: python3 -I scripts/routes.py <folder holding routes.csv.gz, airports.csv.gz and airlines.csv>
  routes.csv.gz and airports.csv.gz: https://vrs-standing-data.adsb.lol/ (adsb.lol, ODbL 1.0)
  airlines.csv: https://github.com/vradarserver/standing-data, airlines/schema-01/airlines.csv (CC0)"""
import sys, os, re, io, csv, gzip, json, collections

src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'routes')
rows = lambda f: csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
iata = re.compile(r'^[A-Z0-9]{3}$')
GONE = set('COA VRD AWE USA NWA TRS BER MON TCX WOW AZA'.split())   # airlines that no longer fly, still in the route list

ap = {}      # ICAO code -> airport
with gzip.open(os.path.join(src, 'airports.csv.gz')) as f:
    for r in rows(f):
        if iata.match(r['IATA'] or ''):
            try: ap[r['ICAO']] = {'a': r['IATA'], 'n': r['Name'][:60], 'c': (r['Location'] or r['Name'])[:40], 'la': round(float(r['Latitude']), 4), 'lo': round(float(r['Longitude']), 4)}
            except ValueError: pass
airline = {}  # ICAO airline code -> name
with open(os.path.join(src, 'airlines.csv'), 'rb') as f:
    for r in rows(f):
        if re.match(r'^[A-Z]{3}$', r['ICAO'] or '') and r['Name']: airline.setdefault(r['ICAO'], r['Name'][:40])

leave = collections.defaultdict(lambda: collections.defaultdict(set))   # from -> to -> callsigns
arrive = collections.defaultdict(collections.Counter)                   # to -> from -> count
with gzip.open(os.path.join(src, 'routes.csv.gz')) as f:
    for r in rows(f):
        cs = r['Callsign']
        if not re.match(r'^[A-Z]{3}[0-9][0-9A-Z]{0,4}$', cs): continue
        if cs[:3] in GONE: continue
        legs = r['AirportCodes'].split('-')
        for a, b in zip(legs, legs[1:]):
            if a in ap and b in ap and a != b: leave[a][b].add(cs)
for a in leave:
    for b in leave[a]: arrive[b][a] = len(leave[a][b])

os.makedirs(out, exist_ok=True)
for old in os.listdir(out):
    if old.endswith('.json'): os.remove(os.path.join(out, old))
count = 0
for code in sorted(set(leave) | set(arrive), key=lambda c: ap[c]['a']):
    me = ap[code]
    d = {ap[b]['a']: ' '.join(sorted(v)) for b, v in leave[code].items()}
    i = {ap[a]['a']: n for a, n in arrive[code].items()}
    names = {ap[k]['a']: ap[k]['c'] for k in list(leave[code]) + list(arrive[code])}
    al = {c: airline[c] for c in {cs[:3] for v in leave[code].values() for cs in v} if c in airline}
    doc = dict(me, d=dict(sorted(d.items())), i=dict(sorted(i.items())), c2=dict(sorted(names.items())), al=dict(sorted(al.items())))
    with open(os.path.join(out, me['a'] + '.json'), 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    count += 1
print(count, 'airports')
