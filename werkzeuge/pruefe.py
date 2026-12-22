#!/usr/bin/env python3
"""
pruefe.py — prüft den Aufbau von kausalitaetsnetz.json, bevor Änderungen eingereicht werden

Aufruf:  python3 werkzeuge/pruefe.py
Rückgabewert: 1 bei Fehlern, sonst 0. Nur Standardbibliothek, kein Netzzugriff.
Fehler verhindern, dass die Seite stimmt; Hinweise sind Arbeit für später.
"""
import collections, json, os, re, sys

DATEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "kausalitaetsnetz.json")
TYPEN = {"direkt", "indirekt", "beschleunigt"}
GEWISSHEIT = {"belegt", "plausibel", "umstritten", "offen"}
BLASEN_ART = {"markt", "leitwert", "krypto", "ohne"}
# Ereignistexte stehen in ganzen Sätzen und überall in derselben Schreibweise (Prozent, Millionen, Jänner, deutsche Anführungszeichen)
STICHWORT = re.compile(r""" — | → |\b(?:Mio|Mrd|USD|EUR|Januar)\b|\d ?%|"|(?<!\w)'|[^.!?“]$""")


def finde_kreis(daten):
    """Kein Ereignis darf über eine Kette zu seiner eigenen Ursache werden. Liefert einen solchen Kreis oder []."""
    ursachen = collections.defaultdict(set)
    for l in daten["links"]:
        ursachen[l["target"]].add(l["source"])
    rest = {n["id"] for n in daten["nodes"]}
    while True:                                         # Schicht für Schicht wegnehmen, wessen Ursachen schon weg sind
        frei = {i for i in rest if not ursachen[i] & rest}
        if not frei:
            break
        rest -= frei
    if not rest:
        return []
    weg = [min(rest)]                                   # was bleibt, hat immer noch eine Ursache: zurückgehen, bis sich eine wiederholt
    while True:
        u = min(ursachen[weg[-1]] & rest)
        if u in weg:
            return ([u] + weg[weg.index(u):][::-1])
        weg.append(u)


def pruefen(daten):
    fehler, hinweise = [], []
    ids = collections.Counter(n["id"] for n in daten["nodes"])
    knoten = {n["id"]: n for n in daten["nodes"]}
    fehler += [f"Kennung doppelt: {i}" for i, z in ids.items() if z > 1]

    for n in daten["nodes"]:
        i = n["id"]
        if n.get("imp") not in (1, 2, 3, 4):
            fehler.append(f"{i}: imp muss 1 bis 4 sein")
        if not isinstance(n.get("yr"), int):
            fehler.append(f"{i}: yr fehlt oder ist keine Zahl")
        elif n.get("end_yr") and n["end_yr"] < n["yr"]:
            fehler.append(f"{i}: end_yr liegt vor yr")
        for feld in ("short", "detail"):
            if not (n.get(feld) or {}).get("de"):
                fehler.append(f"{i}: {feld}.de fehlt")
        stich = STICHWORT.search((n.get("detail") or {}).get("de") or ".")
        if stich:
            hinweise.append(f"Text in Stichworten oder in abweichender Schreibweise: {i} („{stich.group(0).strip()}“)")
        if n.get("stand") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", n["stand"]):
            fehler.append(f"{i}: stand nicht im Format JJJJ-MM-TT")
        if not n.get("src") and n.get("art") != "szenario":
            hinweise.append(f"ohne Quelle: {i}")

    paare, verbunden = collections.Counter(), set()
    for l in daten["links"]:
        p = f'{l["source"]} → {l["target"]}'
        paare[p] += 1
        verbunden |= {l["source"], l["target"]}
        for ende in (l["source"], l["target"]):
            if ende not in knoten:
                fehler.append(f"{p}: Knoten {ende} gibt es nicht")
        if l["source"] == l["target"]:
            fehler.append(f"{p}: verweist auf sich selbst")
        if l.get("type") not in TYPEN:
            fehler.append(f"{p}: unbekannter Typ {l.get('type')}")
        if l.get("certainty") not in GEWISSHEIT:
            fehler.append(f"{p}: unbekannte Gewissheit {l.get('certainty')}")
        if l.get("certainty") == "umstritten" and not l.get("gegen"):
            fehler.append(f"{p}: umstritten, aber gegen fehlt")
        if not (l.get("why") or {}).get("de"):
            fehler.append(f"{p}: why.de fehlt")
        elif " — " in l["why"]["de"] or not re.search(r"[.!?“]$", l["why"]["de"]):
            hinweise.append(f"Begründung in Stichworten statt in Sätzen: {p}")
        a, b = knoten.get(l["source"]), knoten.get(l["target"])
        if a and b and a["yr"] > (b.get("end_yr") or b["yr"]):
            hinweise.append(f"Ursache nach der Folge: {p} ({a['yr']} → {b['yr']})")
    fehler += [f"Verbindung doppelt: {p}" for p, z in paare.items() if z > 1]
    hinweise += [f"ohne Verbindung: {i}" for i in knoten if i not in verbunden]
    kreis = finde_kreis(daten)
    if kreis:
        fehler.append("Ursache und Folge laufen im Kreis: " + " → ".join(kreis))

    for b in daten.get("blasen", []):
        i = f"blasen/{b.get('id')}"
        if b.get("art") not in BLASEN_ART:
            fehler.append(f"{i}: unbekannte art {b.get('art')}")
        for feld in ("boom", "platzt", "erbe"):
            if b.get(feld) and b[feld] not in knoten:
                fehler.append(f"{i}: {feld} verweist auf {b[feld]}, den Knoten gibt es nicht")
        if b.get("art") != "ohne":
            if not (isinstance(b.get("rueckgang"), int) and 0 < b["rueckgang"] <= 100):
                fehler.append(f"{i}: rueckgang muss eine ganze Zahl von 1 bis 100 sein")
            if not re.fullmatch(r"\d{4}-\d{2}", b.get("hoch") or ""):
                fehler.append(f"{i}: hoch nicht im Format JJJJ-MM")
            for feld in ("tief", "erholt"):
                if b.get(feld) and not re.fullmatch(r"\d{4}-\d{2}", str(b[feld])):
                    fehler.append(f"{i}: {feld} nicht im Format JJJJ-MM")
            zeiten = [str(b[f]) for f in ("hoch", "tief", "erholt") if b.get(f)]
            if zeiten != sorted(zeiten) or (b.get("erholt") and not b.get("tief")):
                fehler.append(f"{i}: hoch, tief und erholt müssen in dieser Reihenfolge liegen")
            if b.get("danach") and b.get("erholt"):
                fehler.append(f"{i}: danach nur, wenn erholt fehlt")
            if not b.get("tief") and not b.get("stand"):
                fehler.append(f"{i}: läuft noch (kein tief), braucht dann stand")
    return fehler, hinweise


if __name__ == "__main__":
    with open(DATEN, encoding="utf-8") as f:
        daten = json.load(f)
    fehler, hinweise = pruefen(daten)
    ohne = [h for h in hinweise if h.startswith("ohne Quelle")]
    for h in hinweise:
        if h not in ohne:
            print("Hinweis:", h)
    print(f"Hinweis: {len(ohne)} Knoten ohne Quelle")
    for x in fehler:
        print("FEHLER:", x)
    print(f"{len(daten['nodes'])} Knoten, {len(daten['links'])} Verbindungen, "
          f"{len(daten.get('blasen', []))} Blasen, {len(fehler)} Fehler")
    sys.exit(1 if fehler else 0)
