#!/usr/bin/env python3
"""Μέτρηση του μεγέθους των δεδομένων (K11, τυφλοσούρτης «Μέγεθος δεδομένων με μέτρηση»).

Από το D51 το ιστορικό είναι σε αρχεία ανά μήνα (data/manifest.json + data/months/YYYY-MM.json).
Τι δείχνει: raw και gzip κάθε αρχείου, το σύνολο όλων των μηνών (ΔΕΝ κατεβαίνουν πια μαζί, D52), τη σύνθεση ανά κλειδί, τον ρυθμό
αύξησης (μέγεθος όλων των μηνών μείον το μέγεθος χωρίς τις τελευταίες 14 ημέρες, δια 14) και τι κατεβάζει ένας επισκέπτης στο πρώτο
άνοιγμα: το manifest, τους δύο τελευταίους μήνες, το review και το meta. Αυτό το νούμερο μένει σταθερό όσο μεγαλώνει το ιστορικό.
Χρήση: python scripts/data_size.py   (από τη ρίζα του repo)"""
import glob, gzip, json, os, sys, datetime

FIRST_OPEN_LIMIT_KB = 100.0      # όριο gzip για το πρώτο άνοιγμα (K11, D52): αν το περάσει, ξανασκεφτόμαστε (π.χ. το review.json, που φορτώνει όλο)
RATE_DAYS = 14
MANIFEST, MONTHS = "data/manifest.json", "data/months"
OTHER = ["data/review.json", "data/meta.json"]
DATE_KEYS = ("Ημερομηνία", "Date")
SEP = (",", ":")                 # όπως τα γράφει το update_data.py

def gz_kb(obj):
    return len(gzip.compress(json.dumps(obj, ensure_ascii=False, separators=SEP).encode("utf-8"), 6)) / 1024

def row_date(r):
    for k in DATE_KEYS:
        if isinstance(r, dict) and k in r:
            return r[k]
    return None

def file_line(f):
    b = open(f, "rb").read()
    return len(b) / 1024, len(gzip.compress(b, 6)) / 1024

def main():
    if not os.path.exists(MANIFEST):
        print("Δεν βρέθηκε το", MANIFEST, "(τρέξε το από τη ρίζα του repo)"); return 1
    man = json.load(open(MANIFEST, encoding="utf-8"))
    months = sorted(man["months"])
    print(f"{'αρχείο':28s} {'raw KB':>9s} {'gzip KB':>9s}")
    gz = {}
    for f in [MANIFEST] + [f"{MONTHS}/{m}.json" for m in months] + OTHER:
        if os.path.exists(f):
            raw, g = file_line(f); gz[f] = g
            print(f"{f:28s} {raw:9.1f} {g:9.1f}")
    h = {k: [] for k in ()}
    for m in months:
        for k, v in json.load(open(f"{MONTHS}/{m}.json", encoding="utf-8")).items():
            h.setdefault(k, []).extend(v)
    h["thermal_efficiency"] = man.get("thermal_efficiency", [])
    h["day_status"] = man.get("day_status", [])      # D52: στο manifest· τα παλιά αρχεία μηνών (D51) το είχαν μέσα τους
    total = gz[MANIFEST] + sum(gz[f"{MONTHS}/{m}.json"] for m in months)
    print(f"\nΣύνολο manifest + όλοι οι μήνες: {total:.1f} KB gzip (δεν κατεβαίνουν όλοι μαζί)")
    print(f"Σύνθεση (το gzip του κάθε κλειδιού μόνου του, άρα το άθροισμα ξεπερνά λίγο το σύνολο):")
    for k, v in sorted(h.items(), key=lambda kv: -gz_kb(kv[1])):
        print(f"  {k:28s} {gz_kb(v):7.1f} KB  ({len(v)} εγγραφές)")
    dates = sorted({d for v in h.values() if isinstance(v, list) for d in (row_date(r) for r in v) if d})
    if not dates:
        print("Δεν βρέθηκαν ημερομηνίες"); return 0
    last = datetime.date.fromisoformat(dates[-1]); cut = (last - datetime.timedelta(days=RATE_DAYS)).isoformat()
    cut_h = {k: [r for r in v if (row_date(r) is None or row_date(r) <= cut)] for k, v in h.items()}
    rate = (gz_kb(h) - gz_kb(cut_h)) / RATE_DAYS
    fixed = gz.get("data/review.json", 0) + gz.get("data/meta.json", 0)
    last2 = gz[MANIFEST] + sum(gz[f"{MONTHS}/{m}.json"] for m in months[-2:])
    print(f"\nΗμέρες στο ιστορικό: {len(dates)} ({dates[0]} … {dates[-1]})")
    print(f"Ρυθμός αύξησης (μετρημένος στις τελευταίες {RATE_DAYS} ημέρες): {rate:.2f} KB/ημέρα gzip")
    first = last2 + fixed
    print(f"Πρώτο άνοιγμα (manifest + δύο τελευταίοι μήνες + review + meta): {first:.1f} KB gzip, όριο {FIRST_OPEN_LIMIT_KB:.0f} KB: " + ("εντάξει" if first <= FIRST_OPEN_LIMIT_KB else "ΞΕΠΕΡΑΣΤΗΚΕ"))
    print(f"Το review.json μεγαλώνει περίπου {gz.get('data/review.json', 0) / max(len(dates), 1):.2f} KB ανά ημέρα του ιστορικού (φορτώνει όλο στην αρχή)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
