# Kausalnetz

Interaktive Visualisierung historischer Kausalzusammenhänge — politisch, wirtschaftlich, gesellschaftlich.

**Live:** https://patrick139.github.io/kausalitaetsnetz/

![Das Netz: jede Weltregion eine Bahn, von links nach rechts die Zeit](vorschau.jpg)

---

## Nutzungsrechte

© 2026 Patrick Valda. Du kannst das Kausalnetz weiterhin kostenlos im Browser nutzen.
**Wer neue Beiträge von Patrick Valda kommerziell verwerten möchte,
braucht vorher seine ausdrückliche Zustimmung.** Das betrifft beispielsweise
den Einbau in ein kostenpflichtiges Produkt.

| Bestandteil | Bisheriger Stand | Neue, eigenständig lizenzierbare Beiträge von Patrick Valda |
| --- | --- | --- |
| Programmcode | [GNU AGPL v3 oder später](lizenzen/bestand/LICENSE) | [Nutzung im Browser und privates Lernen](LICENSE). Kommerzielle Verwertung, Weitergabe oder ein eigener öffentlicher Dienst erfordern vorherige schriftliche Zustimmung. |
| Texte und Daten | [CC BY-SA 4.0](lizenzen/bestand/LICENSE-DATA) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de). Für kommerzielle Verwertung ist eine gesonderte Zustimmung erforderlich. [Geltungsbereich](LICENSE-DATA) |

Die Grenze ist der [letzte Stand vor der Umstellung](https://github.com/Patrick139/kausalitaetsnetz/tree/490ad19769ae00b9d196c1b7fb0e44722dfb562c).
Der [Versionsvergleich](https://github.com/Patrick139/kausalitaetsnetz/compare/490ad19769ae00b9d196c1b7fb0e44722dfb562c...main)
zeigt die Änderungen. Auch in einer geänderten Datei behalten die bisherigen Teile ihre Lizenzen.
Wer deren Bedingungen erfüllt, darf sie weiterhin kommerziell nutzen.
Bloße Fakten, gesetzliche Nutzungsbefugnisse und die Rechte an fremden Bestandteilen
wie [D3.js (ISC)](vendor/D3-LICENSE) bleiben unberührt.

[Erlaubnis anfragen](https://github.com/Patrick139/kausalitaetsnetz/issues/new) bei Patrick139.
Bitte nenne die Fassung, die betreffenden Teile und den Verwendungszweck.
Anfragen sind öffentlich. Bitte keine vertraulichen Angaben eintragen.

---

## Schema

Knoten und Links in `kausalitaetsnetz.json`:

```json
{
  "nodes": [
    {
      "id": "trump_2016",
      "yr": 2016,
      "r": "usa",
      "imp": 4,
      "short": { "de": "Trump gewinnt die Präsidentschaftswahl" },
      "karte": { "de": "Trump gewinnt 2016" },
      "detail": { "de": "..." },
      "tags": ["politik", "wahl"],
      "src": ["https://…", "https://…"]
    }
  ],
  "links": [
    {
      "source": "finanzkrise_2008",
      "target": "trump_2016",
      "type": "indirekt",
      "why": { "de": "..." },
      "certainty": "plausibel",
      "src": ["https://…"],
      "gegen": { "de": "..." }
    }
  ]
}
```

- `karte` (Knoten, optional): Kurzname für die Übersicht im Netz und für enge Kästen, höchstens rund 24 Zeichen. Wo Platz ist, steht der volle Titel (`short`); ohne `karte` steht er überall.
- `src` (Knoten): Quellen für das **Ereignis** selbst.
- `src` (Kante, optional): Quellen für die **Kausalbehauptung** — also dafür, dass A zu B beigetragen hat, nicht nur dafür, dass A und B stattfanden.
- `gegen` (Kante, optional): die wichtigste belegte Gegenposition zur Kausalbehauptung. Wird im Panel unter der Begründung angezeigt.
- `end_yr` (Knoten, optional): Endjahr bei Ereignissen über mehrere Jahre; das Panel zeigt dann `2014–2022`. Eine Ursache kann auch erst in dieser Zeit beginnen (Flucht 2015 → AfD 2013–2017), nie nach dem Endjahr; im Kasten steht dann die ganze Spanne.
- `stand` (Knoten, optional): Datum `JJJJ-MM-TT`, bis zu dem ein laufendes Ereignis nachgeführt ist. Das Panel zeigt „Stand: …“.
- `art: "szenario"` (Knoten, optional): kein Ereignis, sondern Zukunft: eine offene Frage oder einer ihrer möglichen Ausgänge. Wird gestrichelt gezeichnet, trägt ein Fragezeichen hinter der Jahreszahl („2028?“) und zählt nicht zur Jahresspanne im Titel. `yr` ist das Jahr, in dem sich die Frage entscheidet.
- `frage`, `p`, `dann` und `lehren`: siehe „Zukunft“ weiter unten.

**Wichtigkeit (imp):**
- `4` = Epochal (strukturell weltverändernd)
- `3` = Historisch (wichtiger Wendepunkt)
- `2` = Wichtig (kausal relevant)
- `1` = Relevant (Kontext-Knoten)

**Verbindungstypen:** `direkt`, `indirekt`, `beschleunigt`

**Gewissheit (certainty)** — wird im Panel bei jeder Verbindung angezeigt:
- `belegt` = Mindestens eine Quelle beschreibt den Zusammenhang ausdrücklich als Ursache und Wirkung (Fachliteratur, Untersuchungsbericht, Qualitätsmedium), und es gibt keine ernsthafte Gegenposition.
- `plausibel` = Zeitliche Abfolge und ein nachvollziehbarer Mechanismus, aber kein direkter Beleg für den Kausalzusammenhang.
- `umstritten` = Es gibt eine ernsthafte, belegte Gegenposition. Dann ist `gegen` auszufüllen.
- `offen` = Verbindung in die Zukunft: von einem Ereignis zu einer offenen Frage, von der Frage zu ihren Ausgängen, von einem Ausgang zur nächsten Frage. Wird gestrichelt gezeichnet.

**Wann zwei Ereignisse verbunden werden:** Die Begründung (`why`) nennt den Mechanismus: Was hat das eine am anderen verändert? Lässt sich das nicht in ein bis drei ganzen Sätzen sagen, gehört die Verbindung nicht ins Netz. Keine Ursache sind für sich allein:
- zeitliche Nähe oder dieselbe politische Richtung,
- ein Bericht, der etwas vorhergesagt hat, oder eine Lehre, die niemand gezogen hat,
- ein Maßstab, an dem man das spätere Ereignis misst.

Führt der Weg über ein Ereignis, das schon im Netz steht, gehört die Begründung dorthin und nicht in eine Abkürzung daneben.

**Wie weit zurück:** bis um 1450, an den Anfang der Neuzeit. Erst danach wachsen die Kontinente zu einem Geschehen zusammen. Weiter zurück würden aus Ursachen bloße Berufungen auf alte Geschichten. Vor 1823 steht nur, was ein späteres Ereignis des Netzes erklärt; einzige Ausnahme ist die Tulpenmanie, die als erste bekannte Spekulation zum Vergleich der Blasen gehört.

**Auswahl:** Kein Land wird über eine einzelne Partei oder Person erzählt. Innenpolitik steht neben Wirtschaft, Gesellschaft, Umwelt und Verträgen, und der Titel nennt, was geschah, nicht wer davon profitierte.

**Texte:** ganze Sätze in der Gegenwartsform, rund 450 bis 850 Zeichen, ohne Vorwissen verständlich. Überall dieselbe Schreibweise: Prozent, Millionen und Jänner ausgeschrieben, deutsche Anführungszeichen, keine Gedankenstriche. Was ein Text über ein anderes Ereignis im Netz sagt, muss zu dessen Text und zur Begründung der Verbindung passen.

**Fakt und Deutung:** `detail` beschreibt zuerst, was geschah (prüfbare Zahlen, Daten, Namen). Wertungen sind erlaubt und beginnen mit „Deutung:“. Angaben einer Kriegspartei stehen nie als Befund im Text, sondern als ihre Angabe („nach ukrainischen Angaben“, „Zahlen des russischen Finanzministeriums“).

**Zukunft:** Was noch nicht entschieden ist, steht als Knoten „Offen: …“ im Netz, höchstens fünf Jahre voraus. Von dort führen Linien zu den möglichen Ausgängen, je wahrscheinlicher, desto dicker. Die Frage trägt den Termin, die Lage und die Begründung der Zahlen:

```json
{
  "id": "zf_us_wahl",
  "yr": 2028,
  "art": "szenario",
  "short": { "de": "Offen: Wer gewinnt die US-Präsidentschaft 2028?" },
  "stand": "2026-12-22",
  "frage": {
    "wann": { "de": "7. November 2028" },
    "monat": "2028-11",
    "lage": { "de": "Wie es im Moment aussieht" },
    "warum": { "de": "Warum gerade diese Zahlen, je Gedanke ein Absatz" },
    "gegen": { "de": "Der stärkste Einwand" },
    "geschichte": [{ "knoten": "nixon_1968", "text": { "de": "Was der frühere Fall für heute heißt" } }],
    "aendert": { "de": "Was die Zahl hebt oder senkt" },
    "vorher": [{ "stand": "2026-12-19", "text": { "de": "Die alte Zahl und ihr Grund" } }]
  }
}
```

- `wann` ist der Termin in Worten, `monat` derselbe als `JJJJ-MM` (für die Reihenfolge). Steht kein Tag fest, sagt `wann` das: „voraussichtlich“, „spätestens“, „am ehesten“.
- `etappen` (optional): Wahrscheinlichkeiten bis zu früheren Tagen, je `bis`, `p` und `text`.
- `p` (Ausgang): Wahrscheinlichkeit in ganzen Prozent. Sie ist eine Einschätzung, keine Messung. Die Ausgänge einer Frage schließen einander aus und ergeben zusammen 100. Im Text jedes Ausgangs steht, an welchen Signalen man ihn erkennt.
- `dann` (Verbindung von einem Ausgang zu einer anderen Frage): die Verteilung, die dort gilt, falls dieser Ausgang eintritt, zum Beispiel `"dann": { "zf_us_dem": 86, "zf_us_rep": 14 }`. Damit rechnet die Seite aus, was eine Annahme für alle anderen Fragen bedeutet. `p` gilt ohne Annahme und liegt deshalb immer zwischen den Werten für „tritt ein“ und „tritt nicht ein“; `pruefe.py` rechnet das nach.
- `lehren` (neben `nodes` und `links`): was sich aus den früheren Ereignissen für die offenen Fragen lernen lässt, mit `titel`, `text`, den Ereignissen (`knoten`) und den Fragen (`fragen`).

*Eine Zahl ändern:* `p` der Ausgänge anpassen, `stand` bei Frage und Ausgängen neu setzen, die alte Zahl mit Datum und Grund an `vorher` anhängen (alte Einträge bleiben, wie sie sind), `lage` und `warum` nachziehen, dann `pruefe.py` laufen lassen. *Ist eine Frage entschieden,* tritt ein gewöhnliches Ereignis an die Stelle der Frage und ihrer Ausgänge.

**Blasen im Vergleich** (`blasen`, neben `nodes` und `links`): Grundlage der Ansicht „Blasen“.

```json
{
  "id": "dotcom",
  "name": { "de": "Dotcom" },
  "art": "markt",
  "mass": { "de": "Nasdaq" },
  "hoch": "2000-03",
  "tief": "2002-10",
  "rueckgang": 78,
  "erholt": "2015-04",
  "boom": "netscape_ipo_1995",
  "platzt": "dotcom_blase_2000",
  "erbe": "dotcom_erbe_open_source_2003"
}
```

- `art`: `markt` (Leitindex oder Preise eines ganzen Marktes), `leitwert` (bekannteste Aktie des Themas), `krypto` oder `ohne` (kein gemeinsamer Kurs, dann nur `hinweis`).
- `rueckgang`: Verlust vom höchsten zum tiefsten Stand in ganzen Prozent. Die Zahl steht auch im verlinkten Knoten.
- `tief` fehlt, solange die Blase läuft; dann nennt `stand` das Datum der Zahl. `erholt` ist der Monat, in dem das alte Hoch wieder erreicht wurde; fehlt es, ist das bisher nicht geschehen. Lässt es sich nicht sagen, steht der Grund in `danach` (Eisenbahnmanie: kein durchgehender Index), und die Blase zählt in der Bilanz nicht mit.
- `boom`, `platzt`, `erbe`: Kennungen der zugehörigen Knoten.

**Schreibweisen:** deutsche Umschrift in den Texten (Nawalny, Prigoschin, Chodorkowski, Hormus). Kennungen (`id`) bleiben unverändert, damit alte Direktlinks gelten.

---

## Direktlinks

Jede Ansicht hat eine eigene Adresse; der Knopf „Link kopieren“ im Panel kopiert sie.

- `?node=finanzkrise_2008` — Knoten auswählen
- `&ursachen=2&folgen=3` — Tiefe der angezeigten Ursachen/Folgen (0–5)
- `?von=finanzkrise_2008&nach=trump_2016` — Kausalkette zwischen zwei Knoten
- `&imp=alle` (oder `2`–`4`), `&raum=ostasien`, `&region=nepal`, `&thema=krieg` — Filter; `raum` ist eine ganze Weltregion (`afrika`, `nahost`, `russland`, `europa`, `usa`, `global`, `ostasien`, `suedasien`, `lateinamerika`), `region` ein einzelnes Land
- `?imp=alle&thema=ukrainekrieg` — der ganze Strang Russland–Ukraine, vom Vertrag von Perejaslaw 1654 bis zu den Szenarien
- `?imp=alle&thema=nahostkonflikt` — der Strang Israel und Palästina seit 1896; ebenso `kolonialismus` (die Kolonialreiche seit 1492), `dekolonisierung` und `kalterkrieg`
- `?ansicht=zukunft` — alle offenen Fragen bis 2031 mit Terminen und Wahrscheinlichkeiten
- `?ansicht=zukunft&angenommen=zf_us_rep` — dieselbe Ansicht unter der Annahme, dass dieser Ausgang eintritt; mehrere durch Komma getrennt
- `?imp=alle&thema=szenario` — die Zukunft im Netz
- `?node=zf_us_wahl` — eine einzelne Frage; ebenso `kriegsende_offen` (Kriegsende) und `ki_ende_offen` (KI-Boom)
- `?ansicht=blasen` — alle Blasen im Vergleich
- `?imp=alle&thema=bubble` — der ganze Blasen-Strang im Netz

Die Zurück-Taste des Browsers führt zum vorigen Ereignis.

---

## Bedienung

**Am Bildschirm** steht das Netz in der Mitte: jede Weltregion ist eine Bahn, die Zeit läuft von links nach rechts und dehnt sich, wo viele Ereignisse liegen. Name und Größe eines Kreises stehen für die Bedeutung, die Farbe für die Weltregion.

- **Ereignis anklicken:** Das Netz ordnet sich neu. Ursachen stehen links, Folgen rechts, die Begründung jeder Verbindung im Kasten oder im Text daneben. Eine oder mehrere Ebenen lassen sich über den Spalten zuschalten.
- **Zeitleiste:** dieselben Ereignisse untereinander — auch mit Tastatur und Vorleseprogramm bedienbar.
- **Blasen:** alle Spekulationsblasen seit 1720 im Vergleich, entweder nach dem Jahr des Höchststands oder alle vom selben Startpunkt aus: wie tief es ging, wie lange es dauerte, wann das alte Hoch wieder erreicht war. Jede Zeile führt zu den Ereignissen.
- **Zukunft:** die offenen Fragen der nächsten fünf Jahre nach Termin, mit den möglichen Ausgängen, ihrer Wahrscheinlichkeit, der Begründung und den Vergleichsfällen aus dem Netz. „Angenommen, das passiert“ zeigt, wie ein Ausgang die anderen Fragen verschiebt. Am Ende steht, was sich aus der Geschichte dafür lernen lässt.
- **Kette:** Was verbindet zwei Ereignisse? Erst das eine, dann das andere wählen (im Netz, in der Zeitleiste oder über die Suche), welches früher war, ist egal. Gezeigt wird der kürzeste Weg von der Ursache zur Folge, Schritt für Schritt mit den Pfeiltasten. Das runde „i“ neben den beiden Feldern erklärt es an einem Beispiel und öffnet auf Wunsch eine zufällige Kette.
- **Zeitraffer:** das Netz wächst Jahr für Jahr.
- **Suche:** Taste `/`; Treffer im Titel stehen vor Treffern im Text, Akzente spielen keine Rolle.
- **Halbkreis-Knopf** oben rechts, auch am Handy: hell oder dunkel. Hell ist die Vorgabe; die Seite merkt sich die Wahl in diesem Browser.

**Am Handy** ist die Zeitleiste der Anfang. Ein Ereignis zeigt darüber seine Ursachen, darunter seine Folgen; die Bögen am Rand verbinden, was zusammengehört. Netz, Blasen, Zukunft und Kette liegen in der Leiste unten. Im Netz verschiebt ein Finger die Zeit, zwei Finger dehnen sie; das runde „i“ darunter sagt, was Zeilen, Punkte und Linien bedeuten. Die Zurück-Geste schließt zuerst, was gerade offen ist: ein Menü, die Hilfe, die Wahl einer Kette.

D3.js liegt in `vendor/` (ISC-Lizenz, siehe `vendor/D3-LICENSE`) und dient nur noch dem Verschieben und Dehnen der Zeitachse; die Lage der Ereignisse berechnet die Seite selbst, bei gleicher Fensterbreite immer gleich. Die Seite lädt nichts von fremden Servern.

---

## Prüfung

`python3 werkzeuge/pruefe.py` prüft den Aufbau der Daten (Kennungen, Verbindungen, Pflichtfelder, Blasen-Vergleich), rechnet den Zukunftsteil nach (Summen, Reihenfolge der Termine, `dann` gegen `p`), findet Kreise, in denen ein Ereignis am Ende seine eigene Ursache wäre, und nennt Knoten ohne Quelle sowie Texte und Begründungen, die in Stichworten oder in abweichender Schreibweise dastehen. Vor jeder Einreichung laufen lassen.

`node werkzeuge/test_oberflaeche.mjs chromium firefox` bedient die Seite in echten Browsern: am Bildschirm, am Handy, mit allen Direktlinks und jedem einzelnen Ereignis (Aufruf und Einrichtung stehen am Anfang der Datei). Beides läuft auf GitHub bei jedem Pull Request als Prüfung „daten-und-seite“.

### Links

`werkzeuge/linkcheck.py` prüft alle Quellen-Links (Knoten und Kanten). Ein GitHub-Ablauf führt die Prüfung am 1. jedes Monats und bei jeder Datenänderung auf `main` aus und legt bei toten Links ein Issue an. Unter „Actions“ lässt sie sich auch für einen Arbeitszweig oder für einzelne Adressen starten, bevor diese eingetragen werden; das Protokoll nennt zu jeder Adresse den Seitentitel. So fällt auf, wenn ein Link zwar antwortet, aber zu einer anderen Seite führt. Zu jeder Quelle zeigt die Seite außerdem einen Archiv-Link (archive.org) als Rückfall.

### Zahlen

`werkzeuge/zahlencheck.py` liest die Quellen eines Ereignisses und sucht darin jede Zahl, jedes Jahr und jedes Datum aus seinem Text, auch in englischer Schreibweise und gerundet. Bei offenen Fragen gehört der Stand der Dinge (`lage`) dazu. Es nennt, was in keiner Quelle steht, und dazu den nächstliegenden Wert, den es gefunden hat. Das ist ein Hinweis zum Nachsehen, kein Beweis: Eine Quelle kann für Skripte gesperrt sein oder die Zahl anders ausdrücken. Auf GitHub startet man es unter „Actions“ im Ablauf „Monatliche Linkprüfung“ mit dem Feld `zahlen` (Kennungen oder `geaendert` für alles, was von `main` abweicht).

---

## Quellenpolitik

- **Tier 1** (immer zitierfähig): Reuters, AP, AFP, BBC, ARD/ZDF, ORF, RFI, FT
- **Tier 2** (mit Kontext): Al Jazeera, SCMP, Nikkei
- **Tier 3** (Faktenbasis ohne Zitat): Regierungs-, Behörden- und Zentralbankquellen, SEC-Filings, Think Tanks
- **Geschichte vor 1980:** vor allem Bundeszentrale für politische Bildung, dekoder, Wien Geschichte Wiki, Museen und Archive (DHM, hdgö, National Security Archive, Avalon Project), Nobelstiftung, Fachzeitschriften und Fachlexika; Wikipedia nur, wo sich nichts Besseres fand

---

## Beitragen

Hinweise, Korrekturen und Quellen sind willkommen. Bitte vor einem Pull Request
klären, welche Rechte für den Beitrag gelten. Bei neuem Code oder neuen Inhalten
die eigenen Änderungen, verwendete Quellen und etwaige Fremdlizenzen angeben.
Für die Aufnahme fremder Beiträge müssen die nötigen Nutzungsrechte und die
Vereinbarkeit mit den betroffenen Lizenzen geklärt sein. Das gilt insbesondere
für Bearbeitungen von AGPL-Code und CC-BY-SA-Inhalten.

---

## Werkzeuge

Bei der Entwicklung wurden gängige Werkzeuge eingesetzt: Editor, Versionskontrolle, Browser-Devtools sowie KI-basierte Code-Assistenten. Konzept, Daten-Kuration, redaktionelle Entscheidungen, Sprachregeln und Gesamtarchitektur stammen vom Autor.

---

## Zitieren

```
Valda, Patrick (2026). Kausalnetz – Interaktive Visualisierung
historischer Kausalzusammenhänge. https://github.com/Patrick139/kausalitaetsnetz
```
