#!/usr/bin/env python3
"""
zahlencheck.py — steht jede Zahl eines Ereignistextes in mindestens einer seiner Quellen?

Liest die Quellen der Ereignisse und sucht darin jede Zahl, jedes Jahr und jedes Datum aus dem Text.
Deutsche und englische Schreibweise (1.200 / 1,200), Millionen/million und Rundungen werden erkannt.
Bei offenen Fragen (Ansicht „Zukunft“) gehört auch der Stand der Dinge (frage.lage) dazu.
Was fehlt, ist nicht unbedingt falsch: Die Quelle kann die Zahl anders ausdrücken oder für Skripte
gesperrt sein. Die Liste zeigt, wo jemand nachsehen soll.

Aufruf:  python3 werkzeuge/zahlencheck.py [--ids "tiananmen_1989 mauerfall_1989"] [--gegen alt.json] [--alles]
--gegen prüft nur Ereignisse, deren Text oder Quellen sich gegenüber einer älteren Datei geändert haben.
--alles zeigt auch, was gefunden wurde.
Nur Standardbibliothek; für PDF-Quellen wird pdftotext benutzt, wenn es installiert ist.
"""
import argparse, collections, concurrent.futures, html, json, os, re, shutil, subprocess, sys, tempfile, time
import urllib.error, urllib.parse, urllib.request

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
from linkcheck import DATEN, UA, UA_WIKI

MONATE = {m: i for i, ms in enumerate([
    "jänner januar january jan", "februar february feb feber", "märz march mar mär", "april apr", "mai may",
    "juni june jun", "juli july jul", "august aug", "september sept sep", "oktober october oct okt",
    "november nov", "dezember december dec dez"], 1) for m in ms.split()}
M = "|".join(sorted(MONATE, key=len, reverse=True))
STUFE = {"millionen": 1e6, "million": 1e6, "mio": 1e6, "m": 1e6, "mn": 1e6, "milliarden": 1e9, "milliarde": 1e9, "mrd": 1e9,
         "bn": 1e9, "billionen": 1e12, "trillion": 1e12, "trn": 1e12, "tn": 1e12, "thousand": 1e3, "tausend": 1e3}
WORT = {w: i for i, ws in enumerate([
    "null zero", "ein eine einen einem einer eins one", "zwei two", "drei three", "vier four", "fünf five", "sechs six", "sieben seven", "acht eight",
    "neun nine", "zehn ten", "elf eleven", "zwölf twelve", "dreizehn thirteen", "vierzehn fourteen", "fünfzehn fifteen",
    "sechzehn sixteen", "siebzehn seventeen", "achtzehn eighteen", "neunzehn nineteen", "zwanzig twenty"]) for w in ws.split()}
WORT.update({"thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90, "hundred": 100, "hundert": 100})
# "mehr als 1.100" passt auch zu 1.133 oder 1.500, "fast 80" auch zu 78 und 72
UNGEFAEHR = [(re.compile(m + r"\s*$", re.I), a, b) for m, a, b in (
    (r"\b(mehr als|über|gut|mindestens)", 0.98, 1.6), (r"\b(fast|knapp|bis zu|unter|weniger als|beinahe)", 0.8, 1.02),
    (r"\b(rund|etwa|ungefähr|um|bis|je)", 0.92, 1.08))]


def holen(url):
    """Liefert (Status, Seitentitel, Text)."""
    wiki = urllib.parse.urlparse(url).netloc.endswith("wikipedia.org")
    req = urllib.request.Request(url, headers={"User-Agent": UA_WIKI if wiki else UA, "Accept-Language": "de,en;q=0.8",
                                               "Accept": "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            roh = r.read(12_000_000)
            art = r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        return ("FEHLT" if e.code in (404, 410) else "GESPERRT" if e.code in (401, 403, 429, 451) else "FEHLER"), str(e.code), ""
    except Exception as e:
        return "FEHLER", str(e)[:80], ""
    if "pdf" in art or roh[:5] == b"%PDF-":
        if not shutil.which("pdftotext"):
            return "PDF", "pdftotext fehlt", ""
        with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
            f.write(roh); f.flush()
            t = subprocess.run(["pdftotext", "-q", f.name, "-"], capture_output=True, timeout=60).stdout.decode("utf-8", "replace")
        return "OK", "PDF", t
    s = roh.decode("utf-8", "replace")
    m = re.search(r"<title[^>]*>(.*?)</title>", s, re.S | re.I)
    titel = html.unescape(re.sub(r"\s+", " ", m.group(1))).strip()[:90] if m else ""
    s = re.sub(r"<(script|style|noscript)\b.*?</\1>", " ", s, flags=re.S | re.I) if len(s) < 6_000_000 else s
    s = re.sub(r"<!--.*?-->", " ", s, flags=re.S)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    return "OK", titel, re.sub(r"[\s\u00a0\u202f\u2009]+", " ", s)


def werte(token):
    """Alle Lesarten einer Ziffernfolge: 1.200 / 1,200 = 1200; 22,6 / 22.6 = 22.6."""
    token = token.strip(".,")
    out = set()
    if re.fullmatch(r"\d+", token): out.add(float(token))
    if re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", token): out.add(float(token.replace(",", "")))
    if re.fullmatch(r"\d{1,3}(\.\d{3})+(,\d+)?", token): out.add(float(token.replace(".", "").replace(",", ".")))
    if re.fullmatch(r"\d+[.,]\d+", token): out.add(float(token.replace(",", ".")))
    return out


def lesen(text):
    """Zahlen, Jahre und Tage einer Quelle."""
    t = text.lower()
    zahlen = set()
    for m in re.finditer(r"(?<![\d.,])(\d[\d.,]*\d|\d)(?:st|nd|rd|th)?(?:[\s-]?([a-zäöü]+))?", t):
        for w in werte(m.group(1)):
            zahlen.add(w)
            s = m.group(2) or ""
            if s in STUFE: zahlen.add(w * STUFE[s])
            if s.startswith("billion"): zahlen.update((w * 1e9, w * 1e12))
    for m in re.finditer(r"(?<!\w)(\d[\d.,]*) ?(?:–|-|to|bis|or|oder|and|und) ?(\d[\d.,]*)[\s-]?(million|billion|trillion|milli[oa]\w+|mio|mrd|bn|m)\b", t):
        for w in werte(m.group(1)):
            s = m.group(3); zahlen.add(w * (1e9 if s in ("billion", "mrd", "bn") or s.startswith("milliard") else 1e12 if s == "trillion" else 1e6))
    for m in re.finditer(r"\b([a-zäöü]+)(?:[\s-](hundred|thousand|million|billion|trillion|millionen|milliarden|hundert|tausend))?\b", t):
        if m.group(1) in WORT:
            w = WORT[m.group(1)]; zahlen.add(float(w)); s = m.group(2)
            if s: zahlen.add(w * {"hundred": 100, "hundert": 100, "thousand": 1e3, "tausend": 1e3, "million": 1e6, "millionen": 1e6, "billion": 1e9, "milliarden": 1e9, "trillion": 1e12}[s])
    tage = set()
    for m in re.finditer(rf"\b(\d{{1,2}})(?:st|nd|rd|th|\.)?(?: ?(?:–|-|—|to|and|&|bis|und|/) ?(\d{{1,2}})(?:st|nd|rd|th|\.)?)? ?(?:of )?({M})\b", t):
        tage.update((int(d), MONATE[m.group(3)]) for d in (m.group(1), m.group(2)) if d)
    for m in re.finditer(rf"\b({M})\.? (\d{{1,2}})(?:st|nd|rd|th)?(?: ?(?:–|-|—|to|and|&) ?(\d{{1,2}})(?:st|nd|rd|th)?)?(?!\d)", t):
        tage.update((int(d), MONATE[m.group(1)]) for d in (m.group(2), m.group(3)) if d)
    tage.update((int(d), int(mo)) for mo, d in re.findall(r"\b\d{4}-(\d\d)-(\d\d)\b", t))
    tage.update((int(d), int(mo)) for d, mo in re.findall(r"\b(\d{1,2})\. ?(\d{1,2})\. ?\d{2,4}\b", t))
    jahre = set(re.findall(r"(?<!\d)(1[4-9]\d\d|20\d\d)(?!\d)", t))
    return zahlen, tage, jahre


def angaben(text):
    """Was im Ereignistext zu prüfen ist: [(Anzeige, Art, Wert, erlaubte Spanne bei ungefähren Angaben)]."""
    out, belegt = [], []
    def frei(a, b): return all(b <= x or a >= y for x, y in belegt)
    for m in re.finditer(rf"(\d{{1,2}})\.(?: (?:und|bis|auf den|auf|oder|/) (\d{{1,2}})\.)? ?({M})\b(?: (\d{{4}}))?", text, re.I):
        for d in (m.group(1), m.group(2)):
            if d: out.append((f"{d}. {m.group(3)}", "tag", (int(d), MONATE[m.group(3).lower()]), None))
        if m.group(4): out.append((m.group(4), "jahr", m.group(4), None))
        belegt.append(m.span())
    for m in re.finditer(r"(?<![\w.,])(1[4-9]\d\d|20\d\d)(?:er\b|/(\d\d)\b)?(?![.,]?\d)", text):
        if frei(*m.span()):
            out.append((m.group(1), "jahr", m.group(1), None)); belegt.append(m.span())
    for m in re.finditer(r"(?<![\w.,])(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)(?: (Millionen|Million|Milliarden|Milliarde|Billionen|Billion)\b)?", text):
        if not frei(*m.span()): continue
        s = {"M": 1e6, "B": 1e12}.get((m.group(2) or " ")[0], 1.0)
        if (m.group(2) or "").startswith("Milliard"): s = 1e9
        roh = m.group(1).replace(".", "").replace(",", ".")
        stellen = len(roh.split(".")[1]) if "." in roh else 0
        v = float(roh) * s
        rund = 0.5 * 10 ** -stellen * s
        if stellen == 0 and s == 1.0 and v >= 1000 and v % 100 == 0: rund = 50.0
        weit = next(((a, b) for r, a, b in UNGEFAEHR if r.search(text[:m.start()])), None)
        out.append((m.group(0).strip(), "zahl", (v, rund), weit))
    return out


def pruefbar(n):
    """Der Text, dessen Angaben in den Quellen stehen sollen."""
    return " ".join(t["de"] for t in (n["detail"], (n.get("frage") or {}).get("lage")) if t)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--ids", default=""); p.add_argument("--gegen"); p.add_argument("--alles", action="store_true"); p.add_argument("--json")
    a = p.parse_args()
    daten = json.load(open(DATEN, encoding="utf-8"))
    kn = [n for n in daten["nodes"] if n.get("src")]
    if a.ids.strip(): kn = [n for n in kn if n["id"] in a.ids.split()]
    if a.gegen:
        alt = {n["id"]: (pruefbar(n), n.get("src")) for n in json.load(open(a.gegen, encoding="utf-8"))["nodes"]}
        kn = [n for n in kn if alt.get(n["id"]) != (pruefbar(n), n.get("src"))]
    gruppen = collections.defaultdict(list)
    for u in dict.fromkeys(u for n in kn for u in n["src"]): gruppen[urllib.parse.urlparse(u).netloc].append(u)
    # große Websites auf mehrere Reihen verteilen, je Reihe eine Sekunde Pause
    reihen = [us[i::k] for us in gruppen.values() for k in [min(4, 1 + len(us) // 60)] for i in range(k)]
    seiten = {}
    def reihe(us):
        for i, u in enumerate(us):
            if i: time.sleep(1.0)
            st, ti, tx = holen(u)
            seiten[u] = (st, ti, lesen(tx) if tx else (set(), set(), set()), len(tx))
    with concurrent.futures.ThreadPoolExecutor(24) as ex: list(ex.map(reihe, reihen))
    gesamt = collections.Counter(); bericht = []
    for n in kn:
        zeilen = []; q = [seiten[u] for u in n["src"]]
        for zeige, art, wert, weit in dict.fromkeys(angaben(pruefbar(n))):
            wo = []
            for i, (st, ti, (zahlen, tage, jahre), _) in enumerate(q, 1):
                if art == "jahr": ok = "=" if wert in jahre else ""
                elif art == "tag": ok = "=" if wert in tage else ""
                else:
                    v, rund = wert
                    ok = "=" if v in zahlen else "~" if any(abs(z - v) <= rund for z in zahlen) else "≈" if weit and any(weit[0] * v <= z <= weit[1] * v for z in zahlen) else ""
                if ok: wo.append(f"{ok}{i}")
            gesamt["gefunden" if wo else "fehlt"] += 1
            if not wo:
                nah = sorted({z for x in q for z in x[2][0] if wert[0] and 0.5 * wert[0] <= z <= 2 * wert[0]}, key=lambda z: abs(z - wert[0]))[:4] if art == "zahl" else []
                zeilen.append(f"    FEHLT  {zeige}" + (f"  (am nächsten: {', '.join(f'{z:,.10g}'.replace(',', ' ').replace('.', ',').replace(' ', '.') for z in nah)})" if nah else ""))
            elif a.alles: zeilen.append(f"    ok     {zeige}  [{' '.join(wo)}]")
            for w in wo: gesamt_q[(n["id"], int(w[1:]))] += 1
        bericht.append({"id": n["id"], "fehlt": [z.split("FEHLT  ")[1] for z in zeilen if "FEHLT  " in z],
                        "quellen": [{"url": u, "status": s[0], "titel": s[1], "treffer": gesamt_q[(n["id"], i)], "zeichen": s[3]} for i, (u, s) in enumerate(zip(n["src"], q), 1)]})
        print(f"## {n['id']}")
        for i, (u, s) in enumerate(zip(n["src"], q), 1): print(f"  [{i}] {s[0]:9} {gesamt_q[(n['id'], i)]:3} Treffer  {u}  | {s[1]}")
        print("\n".join(zeilen), end="\n" if zeilen else "")
    print(f"\nErgebnis: {len(kn)} Ereignisse, {gesamt['gefunden']} Angaben gefunden, {gesamt['fehlt']} in keiner Quelle; "
          + ", ".join(f"{k} {v}" for k, v in collections.Counter(s[0] for s in seiten.values()).most_common()))
    if a.json: json.dump(bericht, open(a.json, "w", encoding="utf-8"), ensure_ascii=False)


gesamt_q = collections.Counter()
if __name__ == "__main__":
    main()
