#!/usr/bin/env python3
"""Μέτρηση του μεγέθους των δεδομένων (K11, τυφλοσούρτης «Μέγεθος δεδομένων με μέτρηση»).

Από το D51 το ιστορικό είναι σε αρχεία ανά μήνα (data/manifest.json + data/months/YYYY-MM.json).
Τι δείχνει: raw και gzip κάθε αρχείου που κατεβάζει η σελίδα, το σύνολο όλων των μηνών, τη σύνθεση ανά κλειδί, τον ρυθμό
αύξησης (μέγεθος όλων των μηνών μείον το μέγεθος χωρίς τις τελευταίες 14 ημέρες, δια 14) και τι κατεβάζει ένας επισκέπτης
που ανοίγει τη σελίδα: σήμερα όλους τους μήνες (το batch 33)· με τη φόρτωση κατά απαίτηση (το batch 34) μόνο τον τρέχοντα και τον προηγούμενο.
Χρήση: python scripts/data_size.py   (από τη ρίζα του repo)"""
import glob, gzip, json, os, sys, datetime

LIMIT_KB = 250.0                 # όριο gzip για όλους τους μήνες μαζί (K11)· μετά τη φόρτωση κατά απαίτηση αφορά μόνο το πρώτο άνοιγμα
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
    total = gz[MANIFEST] + sum(gz[f"{MONTHS}/{m}.json"] for m in months)
    print(f"\nΣύνολο manifest + όλοι οι μήνες: {total:.1f} KB gzip")
    print(f"Σύνθεση (το gzip του κάθε κλειδιού μόνου του, άρα το άθροισμα ξεπερνά λίγο το σύνολο):")
    for k, v in sorted(h.items(), key=lambda kv: -gz_kb(kv[1])):
        print(f"  {k:28s} {gz_kb(v):7.1f} KB  ({len(v)} εγγραφές)")
    dates = sorted({d for v in h.values() if isinstance(v, list) for d in (row_date(r) for r in v) if d})
    if not dates:
        print("Δεν βρέθηκαν ημερομηνίες"); return 0
    last = datetime.date.fromisoformat(dates[-1]); cut = (last - datetime.timedelta(days=RATE_DAYS)).isoformat()
    cut_h = {k: [r for r in v if (row_date(r) is None or row_date(r) <= cut)] for k, v in h.items()}
    rate = (gz_kb(h) - gz_kb(cut_h)) / RATE_DAYS
    left = (LIMIT_KB - total) / rate if rate > 0 else float("inf")
    fixed = gz.get("data/review.json", 0) + gz.get("data/meta.json", 0)
    last2 = gz[MANIFEST] + sum(gz[f"{MONTHS}/{m}.json"] for m in months[-2:])
    print(f"\nΗμέρες στο ιστορικό: {len(dates)} ({dates[0]} … {dates[-1]})")
    print(f"Ρυθμός αύξησης (μετρημένος στις τελευταίες {RATE_DAYS} ημέρες): {rate:.2f} KB/ημέρα gzip")
    print(f"Μέχρι το όριο των {LIMIT_KB:.0f} KB για όλους τους μήνες: {LIMIT_KB - total:.1f} KB = περίπου {left:.0f} ημέρες" + (f" (γύρω στις {(last + datetime.timedelta(days=int(left))).isoformat()})" if left != float('inf') else ""))
    print(f"Πρώτο άνοιγμα σήμερα (όλοι οι μήνες + review + meta): {total + fixed:.1f} KB gzip")
    print(f"Πρώτο άνοιγμα με φόρτωση κατά απαίτηση (manifest + δύο τελευταίοι μήνες + review + meta): {last2 + fixed:.1f} KB gzip")
    return 0

if __name__ == "__main__":
    sys.exit(main())
