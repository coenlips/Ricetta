#!/usr/bin/env python3
"""Zet de NEVO-tabel van het RIVM om naar data/nevo.json voor Ricetta.
Gebruik: python3 tools/nevo2json.py NEVO2025_v9.0.csv
Bron: Nederlands Voedingsstoffenbestand, NEVO-online (RIVM), licentie CC BY 4.0."""
import csv, json, sys, re

SKIP_GROUPS = {'Flesvoeding en preparaten'}
COLS = ['ENERCC (kcal)', 'PROT (g)', 'CHO (g)', 'SUGAR (g)', 'FAT (g)', 'FASAT (g)', 'FIBT (g)']

def num(s):
    s = (s or '').strip().replace(',', '.')
    try: return float(s)
    except ValueError: return 0.0

def rnd(v):
    return int(v) if v == int(v) else round(v, 1 if v >= 1 else 2)

rows = list(csv.reader(open(sys.argv[1], encoding='utf-8-sig'), delimiter='|'))
h = rows[0]
ix = {k: h.index(k) for k in h}
version = rows[1][0].replace('NEVO-Online', '').strip()
out = []
for r in rows[1:]:
    if r[ix['Voedingsmiddelgroep']] in SKIP_GROUPS: continue
    vals = [rnd(num(r[ix[c]])) for c in COLS]
    salt = rnd(round(num(r[ix['NA (mg)']]) * 2.5 / 1000, 2))
    syn = re.sub(r'\s+', ' ', r[ix['Synoniem']]).strip()
    out.append([r[ix['NEVO-code']], r[ix['Voedingsmiddelnaam/Dutch food name']].strip(), r[ix['Engelse naam/Food name']].strip(), *vals, salt, syn])
v = version.split()
src = f"Nederlands Voedingsstoffenbestand, NEVO-online versie {v[0]}/{v[1]}, RIVM. Licentie: CC BY 4.0"
json.dump({'v': src, 'f': out}, open('data/nevo.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'producten →', 'data/nevo.json')
