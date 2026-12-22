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


def pruefe_zukunft(daten, knoten):
    """Offene Fragen: Termine, Gewichte und wie eine Frage auf die andere wirkt. Liefert eine Liste von Fehlern."""
    fehler = []
    text = lambda o: bool((o or {}).get("de"))
    datum = lambda s: bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", s or ""))
    fragen = [n for n in daten["nodes"] if n.get("frage")]
    ausgaenge, frage_von = collections.defaultdict(list), collections.defaultdict(list)
    for l in daten["links"]:
        a, b = knoten.get(l["source"], {}), knoten.get(l["target"], {})
        if a.get("frage") and b.get("art") == "szenario" and not b.get("frage"):
            ausgaenge[a["id"]].append(b)
            frage_von[b["id"]].append(a["id"])
            if re.search(r"\d\s?(%|Prozent)", (l.get("why") or {}).get("de", "")):
                fehler.append(f"{a['id']} → {b['id']}: Das Gewicht gehört in p, nicht in die Begründung")
    for n in daten["nodes"]:
        if n.get("art") == "szenario" and not n.get("frage") and len(frage_von[n["id"]]) != 1:
            fehler.append(f"{n['id']}: Ein Ausgang gehört zu genau einer Frage, hier sind es {len(frage_von[n['id']])}")
        if n.get("art") != "szenario" and (n.get("frage") or n.get("p") is not None):
            fehler.append(f"{n['id']}: frage und p gibt es nur bei art „szenario“")

    for n in fragen:
        i, f, aus = n["id"], n["frage"], ausgaenge[n["id"]]
        fehler += [f"{i}: frage.{feld}.de fehlt" for feld in ("wann", "lage", "warum", "aendert") if not text(f.get(feld))]
        if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", f.get("monat") or "") or int(f["monat"][:4]) != n["yr"]:
            fehler.append(f"{i}: frage.monat muss JJJJ-MM sein und zum Jahr {n['yr']} passen")
        if not n.get("stand"):
            fehler.append(f"{i}: stand fehlt, das Datum der Einschätzung")
        if len(aus) < 2 or sum(a.get("p") or 0 for a in aus) != 100 or not all(isinstance(a.get("p"), int) and a["p"] > 0 for a in aus):
            fehler.append(f"{i}: Die Ausgänge müssen zusammen 100 ergeben, hier {' + '.join(str(a.get('p')) for a in aus) or 'keine'}")
        fehler += [f"{a['id']}: anderes Jahr als die Frage {i}" for a in aus if a["yr"] != n["yr"]]
        if not f.get("geschichte"):
            fehler.append(f"{i}: frage.geschichte fehlt, mindestens ein früherer Fall")
        for g in f.get("geschichte", []):
            k = knoten.get(g.get("knoten"))
            if not k or k.get("art") == "szenario" or not text(g.get("text")):
                fehler.append(f"{i}: Vergleichsfall {g.get('knoten')} gibt es nicht, ist selbst offen oder hat keinen Text")
        for g in f.get("etappen", []):
            if not datum(g.get("bis")) or not (isinstance(g.get("p"), int) and 0 < g["p"] < 100) or not text(g.get("text")):
                fehler.append(f"{i}: Etappe braucht bis (JJJJ-MM-TT), p (1 bis 99) und text.de")
        fehler += [f"{i}: vorher braucht stand (JJJJ-MM-TT) und text.de" for g in f.get("vorher", []) if not datum(g.get("stand")) or not text(g.get("text"))]

    # Querverbindungen: Tritt der Ausgang ein, gilt für die andere Frage die Verteilung in „dann“
    wirkt = collections.defaultdict(list)
    for l in daten["links"]:
        a, b, p = knoten.get(l["source"], {}), knoten.get(l["target"], {}), f'{l["source"]} → {l["target"]}'
        quer = a.get("p") is not None and bool(b.get("frage"))
        if quer != ("dann" in l):
            fehler.append(f"{p}: dann gehört zu jeder Verbindung von einem Ausgang zu einer anderen Frage und nur dorthin")
        elif quer:
            if set(l["dann"]) != {x["id"] for x in ausgaenge[b["id"]]} or sum(l["dann"].values()) != 100:
                fehler.append(f"{p}: dann muss alle Ausgänge der Frage nennen und 100 ergeben")
            elif len(frage_von[a["id"]]) == 1:
                von = knoten[frage_von[a["id"]][0]]
                if von["frage"].get("monat", "") > b["frage"].get("monat", ""):
                    fehler.append(f"{p}: wirkt auf eine Frage, die früher entschieden wird")
                wirkt[von["id"], b["id"]].append((a, l["dann"]))
    for (von, zu), liste in wirkt.items():              # Rest: was gilt, wenn keiner der verbundenen Ausgänge eintritt
        offen = 1 - sum(a["p"] for a, _ in liste) / 100
        for x in ausgaenge[zu]:
            rest = x["p"] - sum(a["p"] / 100 * dann[x["id"]] for a, dann in liste)
            if (offen > 0 and not -0.6 <= rest / offen <= 100.6) or (offen <= 0 and abs(rest) > 0.6):
                fehler.append(f"{von} → {zu}: {x['id']} mit p {x['p']} passt nicht zu den Werten in dann, für den Rest blieben {rest / offen if offen > 0 else rest:.0f} %")

    kennungen = collections.Counter(l.get("id") for l in daten.get("lehren", []))
    fehler += [f"lehren: Kennung {i} doppelt oder leer" for i, z in kennungen.items() if z > 1 or not i]
    for l in daten.get("lehren", []):
        i = f"lehren/{l.get('id')}"
        if not text(l.get("titel")) or not text(l.get("text")) or not l.get("knoten") or not l.get("fragen"):
            fehler.append(f"{i}: braucht titel.de, text.de, knoten und fragen")
        fehler += [f"{i}: Knoten {k} gibt es nicht oder er ist offen" for k in l.get("knoten", []) if knoten.get(k, {"art": "szenario"}).get("art") == "szenario"]
        fehler += [f"{i}: {k} ist keine offene Frage" for k in l.get("fragen", []) if not knoten.get(k, {}).get("frage")]
    return fehler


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
        f = n.get("frage") or {}
        for feld, t in [(k, f[k]) for k in ("lage", "warum", "gegen", "aendert") if k in f] + [(k, x.get("text")) for k in ("etappen", "geschichte", "vorher") for x in f.get(k, [])]:
            stich = STICHWORT.search((t or {}).get("de") or ".")
            if stich:
                hinweise.append(f"Text in Stichworten oder in abweichender Schreibweise: {i}, frage.{feld} („{stich.group(0).strip()}“)")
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

    fehler += pruefe_zukunft(daten, knoten)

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
          f"{len(daten.get('blasen', []))} Blasen, {sum(1 for n in daten['nodes'] if n.get('frage'))} offene Fragen, {len(fehler)} Fehler")
    sys.exit(1 if fehler else 0)
