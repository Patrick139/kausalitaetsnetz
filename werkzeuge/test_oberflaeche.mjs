#!/usr/bin/env node
/*
 * test_oberflaeche.mjs — bedient die Seite in einem echten Browser und prüft, ob sie tut, was sie soll
 *
 * Aufruf:   npm install --no-save playwright && npx playwright install chromium firefox
 *           node werkzeuge/test_oberflaeche.mjs [chromium] [firefox]
 * Ohne Angabe läuft nur Chromium. Mit CHROME=/pfad/zu/chrome nimmt der Test einen vorhandenen Chrome.
 * Rückgabewert: 1, sobald eine Prüfung fehlschlägt. Bilder legt der Test nur mit BILDER=ordner ab.
 */
import http from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {join, dirname, normalize, extname} from 'node:path';
import {fileURLToPath} from 'node:url';

let pw;
try { pw = await import('playwright'); } catch { pw = await import('playwright-core'); }
const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYP = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg'};
const server = http.createServer(async (req, res) => {
  const pfad = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try { const d = await readFile(join(WURZEL, pfad === '/' ? 'index.html' : pfad)); res.writeHead(200, {'Content-Type': TYP[extname(pfad) || '.html'] || 'application/octet-stream'}); res.end(d); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const HIER = `http://127.0.0.1:${server.address().port}/`;
const daten = JSON.parse(await readFile(join(WURZEL, 'kausalitaetsnetz.json'), 'utf8'));
const EPOCHAL = daten.nodes.filter(n => n.imp === 4).length, AB3 = daten.nodes.filter(n => n.imp >= 3).length, ALLE = daten.nodes.length;
const KURSE = daten.blasen.filter(b => b.rueckgang != null).length;
// Zukunft: Fragen, ihre Ausgänge und eine Verbindung, deren Wirkung sich ohne Rechnung ablesen lässt (die Frage hängt nur von einer anderen ab)
const FRAGEN = daten.nodes.filter(n => n.frage), AUSGAENGE = daten.nodes.filter(n => n.p != null), QUER = daten.links.filter(l => l.dann);
const frageZu = id => daten.links.find(l => l.target === id && FRAGEN.some(q => q.id === l.source)).source;
const PROBE = QUER.find(l => QUER.filter(k => k.target === l.target).every(k => frageZu(k.source) === frageZu(l.source)));
const titel = id => daten.nodes.find(n => n.id === id).short.de;

let gut = 0, schlecht = 0, wo = '';
const pruefe = (was, ok, mehr = '') => { if(ok) gut++; else { schlecht++; console.log(`  FEHLER [${wo}] ${was}${mehr === '' ? '' : ' — ' + JSON.stringify(mehr)}`); } };

// Alles, was über ein Fenster zu messen ist
const messen = {
  // sichtbare Beschriftungen im Netz: wie viele, wie klein, wie viele liegen übereinander, welche epochalen fehlen
  namen: () => {
    const da = [...document.querySelectorAll('#g-nodes .node')].filter(e => e.style.display !== 'none' && +getComputedStyle(e).opacity > .5);
    const b = innerWidth, h = innerHeight, k = [];
    let klein = 99;
    // getBBox statt getBoundingClientRect: Firefox rechnet dort die Kontur der Schrift mit
    const kasten = t => { const r = t.getBBox(), m = t.getScreenCTM(); return {left: m.a * r.x + m.e, right: m.a * (r.x + r.width) + m.e, top: m.d * r.y + m.f, bottom: m.d * (r.y + r.height) + m.f}; };
    da.forEach(e => { const t = e.querySelector('text'); if(t.classList.contains('ohne') || !t.textContent) return; const r = kasten(t); if(r.right < 0 || r.left > b || r.bottom < 0 || r.top > h) return; k.push({id: e.dataset.id, x0: r.left, x1: r.right, y0: r.top, y1: r.bottom}); klein = Math.min(klein, parseFloat(getComputedStyle(t).fontSize)); });
    let ueber = [];
    for(let i = 0; i < k.length; i++) for(let j = i + 1; j < k.length; j++) { const p = k[i], q = k[j]; if(Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) > 2 && Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) > 3) ueber.push(p.id + '/' + q.id); }
    const mit = new Set(k.map(e => e.id));
    return {ereignisse: da.length, namen: k.length, klein, ueber, ohneEpochal: da.filter(e => e.classList.contains('imp4') && !mit.has(e.dataset.id)).map(e => e.dataset.id)};
  },
  quer: () => document.documentElement.scrollWidth - innerWidth,
  // Zahlen in der Ansicht Zukunft: {Ausgang: Prozent}
  zahlen: () => Object.fromEntries([...document.querySelectorAll('#zk-baum [data-annahme]')].map(e => [e.dataset.annahme, parseInt(e.textContent)])),
  ueberstand: id => { const p = document.getElementById(id); return p.scrollWidth - p.clientWidth; },
  mitte: id => { const r = document.querySelector(`.node[data-id="${id}"] .kasten`).getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; }
};

async function neu(browser, art, o = {}) {
  const maße = {pc: [1440, 900], breit: [3440, 1300], klein: [1280, 720], tablet: [1180, 820], hoch: [820, 1180], handy: [384, 780], quer: [844, 390]}[art], tasten = art === 'handy' || art === 'quer', ff = browser.browserType().name() === 'firefox';
  const ctx = await browser.newContext({viewport: {width: maße[0], height: maße[1]}, hasTouch: tasten, ...(tasten && !ff ? {isMobile: true} : {}), reducedMotion: o.bewegt ? 'no-preference' : 'reduce'});
  const s = await ctx.newPage();
  s.fehler = []; s.fremd = [];
  s.on('pageerror', e => s.fehler.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  s.on('console', m => { if(m.type() === 'error') s.fehler.push(m.text()); });
  s.on('request', r => { if(!r.url().startsWith(HIER) && !r.url().startsWith('data:')) s.fremd.push(r.url()); });
  // Firefox lässt so früh beim Laden nicht jedes Mal an den Speicher; der Wert steht dann schon vom ersten Aufruf da
  if(!o.erstbesuch) await s.addInitScript(() => { try { localStorage.setItem('kausalnetz_seen_help', '1'); } catch { /* siehe oben */ } });
  s.auf = async q => { await s.goto(HIER + q); await s.waitForFunction(() => !document.getElementById('loading')); await s.waitForTimeout(o.bewegt ? 1500 : 250); };
  s.druck = async w => { await s.click(w); await s.waitForTimeout(o.bewegt ? 1000 : 160); };
  s.knoten = async id => { await s.evaluate(i => document.querySelector(`.node[data-id="${i}"] .scheibe`).dispatchEvent(new MouseEvent('click', {bubbles: true})), id); await s.waitForTimeout(o.bewegt ? 1000 : 160); };
  s.frage = () => s.evaluate(() => location.search);
  s.bild = async name => { if(process.env.BILDER) { await mkdir(process.env.BILDER, {recursive: true}); await s.screenshot({path: join(process.env.BILDER, `${wo.replace(/\W+/g, '_')}_${name}.jpg`), type: 'jpeg', quality: 80}); } };
  return s;
}
const zu = s => { pruefe('keine Fehlermeldung im Browser', !s.fehler.length, s.fehler.slice(0, 3)); pruefe('kein Abruf bei Dritten', !s.fremd.length, s.fremd.slice(0, 3)); return s.context().close(); };

async function bildschirm(browser) {
  const name = browser.browserType().name();
  wo = name + ' PC'; let s = await neu(browser, 'pc');
  await s.auf(''); await s.bild('start');
  let m = await s.evaluate(messen.namen);
  pruefe('Übersicht zeigt die historischen Ereignisse', m.ereignisse === AB3, m.ereignisse);
  pruefe('mindestens 150 Namen sind lesbar und mindestens die Hälfte ist beschriftet', m.namen >= 150 && m.namen >= AB3 * .5, m.namen);   // mehr passen auf diese Fläche nicht, gleich wie groß das Netz wird
  pruefe('keine Beschriftung über einer anderen', !m.ueber.length, m.ueber.slice(0, 4));
  pruefe('Schrift im Netz mindestens 11,5', m.klein >= 11.5, m.klein);
  pruefe('jedes epochale Ereignis ist beschriftet', !m.ohneEpochal.length, m.ohneEpochal);
  pruefe('Hilfe bleibt beim zweiten Besuch zu', await s.isHidden('#help-overlay'));

  await s.knoten('finanzkrise_2008'); await s.bild('ereignis');
  pruefe('Klick öffnet das Ereignis', (await s.frage()) === '?node=finanzkrise_2008' && (await s.textContent('#p-title')) === titel('finanzkrise_2008'), (await s.frage()));
  const d = await s.evaluate(messen.mitte, 'finanzkrise_2008');
  const seiten = await s.evaluate(({l, r}) => { const q = [...document.querySelectorAll('.node.box')].filter(e => e.style.display !== 'none' && !e.classList.contains('mitte')).map(e => e.querySelector('.kasten').getBoundingClientRect()); return [q.filter(b => b.right <= l).length, q.filter(b => b.left >= r).length, q.length]; }, {l: d[0], r: d[1]});
  const rein = daten.links.filter(l => l.target === 'finanzkrise_2008').length, raus = daten.links.filter(l => l.source === 'finanzkrise_2008').length;
  pruefe('Ursachen links, Folgen rechts, keine fehlt', seiten[0] === rein && seiten[1] >= raus - 1 && seiten[0] + seiten[1] === seiten[2], {seiten, rein, raus});
  const eng = await s.evaluate(() => { const k = [...document.querySelectorAll('.node.box')].filter(e => e.style.display !== 'none').map(e => { const b = e.querySelector('.kasten').getBoundingClientRect(), x = e.querySelector('text'), r = x.getBBox(), m = x.getScreenCTM(); return {id: e.dataset.id, b, t: {right: r.x + r.width + m.e, top: r.y + m.f, bottom: r.y + r.height + m.f}}; }); return {raus: k.filter(e => e.t.right > e.b.right + 1 || e.t.bottom > e.b.bottom + 1 || e.t.top < e.b.top - 1).map(e => e.id), ueber: k.flatMap((p, i) => k.slice(i + 1).filter(q => Math.min(p.b.right, q.b.right) - Math.max(p.b.left, q.b.left) > 1 && Math.min(p.b.bottom, q.b.bottom) - Math.max(p.b.top, q.b.top) > 1).map(q => p.id + '/' + q.id))}; });
  pruefe('Text bleibt in seinem Kasten', !eng.raus.length, eng.raus);
  pruefe('Kästen liegen nicht übereinander', !eng.ueber.length, eng.ueber);
  await s.druck('#panel [data-dir="effect"][data-act="inc"]');
  pruefe('eine Ebene mehr steht in der Adresse', (await s.frage()).includes('folgen=2'), (await s.frage()));
  await s.druck('#panel .teil-ursachen .conn-kopf');
  pruefe('Karte im Text führt zum nächsten Ereignis', (await s.frage()) !== '' && !(await s.frage()).includes('finanzkrise'), (await s.frage()));
  await s.goBack(); await s.waitForTimeout(200);
  pruefe('Zurück-Taste führt zum vorigen Ereignis', (await s.frage()).includes('node=finanzkrise_2008') && (await s.frage()).includes('folgen=2'), (await s.frage()));
  await s.keyboard.press('Escape'); await s.waitForTimeout(200);
  pruefe('Esc führt zur Übersicht', (await s.frage()) === '' && (await s.evaluate(messen.namen)).ereignisse === AB3, (await s.frage()));

  await s.druck('#btn-path'); await s.bild('kettenwahl');
  pruefe('Kette bittet um das erste Ereignis', await s.isVisible('#kettenwahl') && (await s.textContent('.kw-feld.dran')).includes('Erstes Ereignis'), await s.textContent('#kw-felder'));
  pruefe('die Wahl steht über dem Netz und verdeckt nichts', await s.evaluate(() => document.getElementById('kopf').getBoundingClientRect().bottom <= Math.min(...[...document.querySelectorAll('#bahn-namen button:not([hidden])')].map(e => e.getBoundingClientRect().top)) + 1));
  await s.druck('#kw-info'); await s.bild('kettenwahl_i');
  pruefe('Das „i“ klappt die Erklärung auf', await s.isVisible('#kw-hilfe') && await s.getAttribute('#kw-info', 'aria-expanded') === 'true' && await s.locator('#kw-weg-beispiel span').count() >= 3 && !/undefined/.test(await s.textContent('#kw-hilfe')));
  await s.keyboard.press('Escape');
  pruefe('Esc schließt die Erklärung, die Wahl bleibt', await s.isHidden('#kw-hilfe') && await s.isVisible('#kettenwahl'));
  await s.knoten('9_11');
  pruefe('nicht verbundene Ereignisse werden blass', await s.locator('.node.fern').count() > 5);
  pruefe('das erste Ereignis steht im ersten Feld, jetzt ist das zweite dran', (await s.textContent('.kw-feld.da')).includes('2001') && (await s.textContent('.kw-feld.dran')).includes('Zweites'), await s.textContent('#kw-felder'));
  const fern = await s.evaluate(() => document.querySelector('.node.fern').dataset.id); await s.knoten(fern);
  pruefe('nicht verbunden: Die Seite sagt es und bleibt bei der Wahl', (await s.textContent('#kw-lage')).startsWith('Nicht verbunden') && await s.isVisible('#kettenwahl'), await s.textContent('#kw-lage'));
  await s.fill('#search-in', titel(fern)); pruefe('die Suche nennt nur Verbundenes', !(await s.locator('.sr').allTextContents()).some(t => t.includes(titel(fern))), await s.locator('.sr').allTextContents()); await s.fill('#search-in', '');
  await s.druck('.kw-feld.da'); pruefe('volles Feld antippen: anderes Ereignis nehmen', await s.locator('.kw-feld.da').count() === 0 && await s.locator('.node.fern').count() === 0);
  await s.druck('.kw-feld.dran'); pruefe('leeres Feld führt in die Suche', await s.evaluate(() => document.activeElement.id) === 'search-in'); await s.evaluate(() => document.activeElement.blur());
  await s.knoten('9_11'); await s.knoten('trump_2016'); await s.bild('kette');
  pruefe('Kette gefunden', (await s.frage()) === '?von=9_11&nach=trump_2016' && await s.locator('.schritte li').count() >= 3, (await s.frage()));
  await s.keyboard.press('ArrowRight'); await s.keyboard.press('ArrowRight'); await s.waitForTimeout(150);
  pruefe('Pfeiltaste geht einen Schritt weiter', (await s.textContent('#schritt-text')).startsWith('Schritt 2'));
  await s.druck('#kette-neu'); await s.druck('#kw-weg');
  pruefe('Neue Kette abgebrochen: die alte ist wieder da', (await s.frage()) === '?von=9_11&nach=trump_2016' && await s.isHidden('#kettenwahl'), (await s.frage()));
  await s.druck('#close-btn');
  await s.knoten('mauerfall_1989'); await s.druck('#kette-ab');
  pruefe('Kette ab hier: Das Ereignis ist schon gewählt', (await s.textContent('.kw-feld.da')).includes('1989') && await s.isHidden('#panel'));
  await s.knoten('gorbatschow_1985'); await s.waitForTimeout(100);
  pruefe('auch mit der Ursache als zweitem Ereignis', (await s.frage()) === '?von=gorbatschow_1985&nach=mauerfall_1989', (await s.frage()));
  await s.goBack(); await s.waitForTimeout(200);
  pruefe('Zurück-Taste führt von der Kette zum Ereignis, bei dem sie begann', (await s.frage()) === '?node=mauerfall_1989', (await s.frage()));
  await s.druck('#close-btn'); await s.druck('#btn-path'); await s.druck('#kw-info'); await s.druck('#kw-zufall');
  pruefe('„Überrasch mich“ zeigt eine längere Kette', /^\?von=.+&nach=.+/.test(await s.frage()) && await s.locator('.schritte li').count() >= 5 && await s.isHidden('#kw-hilfe'), (await s.frage()));
  await s.druck('#close-btn');

  await s.keyboard.press('/'); await s.keyboard.type('orban'); await s.waitForTimeout(100);
  pruefe('Suche ohne Akzent findet Orbán', (await s.textContent('#search-res')).includes('Orbán'));
  await s.keyboard.press('Enter'); await s.waitForTimeout(200);
  pruefe('Eingabetaste öffnet den Treffer', (await s.textContent('#p-title')).includes('Orbán'));
  await s.keyboard.press('Escape');
  await s.fill('#search-in', 'xyzxyz'); pruefe('Suche sagt, wenn nichts passt', (await s.textContent('#search-res')).includes('Kein Treffer'));
  await s.keyboard.press('Escape'); await s.waitForTimeout(150);

  await s.druck('#imp-btn'); await s.druck('#imp-menu [data-imp="alle"]'); await s.bild('alle');
  m = await s.evaluate(messen.namen);
  pruefe('Filter „Alle Stufen“ zeigt alles', m.ereignisse === ALLE && (await s.frage()) === '?imp=alle', m.ereignisse);
  pruefe('auch dann keine Beschriftung über einer anderen', !m.ueber.length, m.ueber.slice(0, 4));
  const vorher = m.namen;
  await s.druck('#zoom-in'); await s.waitForTimeout(500); await s.druck('#zoom-in'); await s.waitForTimeout(500);
  pruefe('gedehnte Zeitachse: mehr Namen je Jahr', (await s.evaluate(() => document.querySelectorAll('.node text:not(.ohne)').length)) > 0 && !(await s.evaluate(messen.namen)).ueber.length);
  await s.druck('#zoom-fit'); await s.waitForTimeout(700);
  pruefe('„Alle Jahre“ stellt die Übersicht wieder her', Math.abs((await s.evaluate(messen.namen)).namen - vorher) <= 3, [(await s.evaluate(messen.namen)).namen, vorher]);
  await s.druck('#region-btn'); await s.druck('#region-menu [data-raum="ostasien"]');
  pruefe('Weltregion im Menü', (await s.frage()) === '?imp=alle&raum=ostasien', (await s.frage()));
  await s.druck('#bahn-namen button[aria-pressed="true"]');
  pruefe('Klick auf den Namen der Bahn hebt sie wieder auf', (await s.frage()) === '?imp=alle', (await s.frage()));
  await s.druck('#region-btn'); await s.fill('#region-menu input', 'nep'); await s.druck('#region-menu [data-r="nepal"]');
  pruefe('einzelnes Land', (await s.frage()) === '?imp=alle&region=nepal' && (await s.textContent('#region-btn')) === 'Nepal', (await s.frage()));
  await s.druck('#imp-btn'); await s.druck('#imp-menu [data-imp="4"]');
  pruefe('kein Treffer: Hinweis mit Ausweg', await s.isVisible('#leer'));
  await s.druck('#leer button');
  pruefe('Filter löschen führt zum Anfang', (await s.frage()) === '' && await s.isHidden('#btn-reset'), (await s.frage()));

  await s.druck('#btn-list'); await s.bild('zeitleiste');
  pruefe('Zeitleiste neben dem Netz', await s.isVisible('#zeitleiste') && await s.locator('.li-item').count() === AB3);
  await s.druck('.li-item[data-id="xi_2012"]');
  pruefe('Zeile öffnet das Ereignis', (await s.frage()) === '?node=xi_2012' && await s.locator('.li-item.active').count() === 1, (await s.frage()));
  await s.druck('#btn-anfang');
  pruefe('Name der Seite führt zum Anfang', (await s.frage()) === '' && await s.isHidden('#zeitleiste'));

  await s.druck('#btn-blasen'); await s.bild('blasen');
  pruefe('Blasen: ein Kreis je Kurs', (await s.frage()) === '?ansicht=blasen' && await s.locator('.bl-kreis').count() === KURSE && await s.locator('#bl-liste .bl-zeile').count() === KURSE);
  await s.druck('[data-achse="dauer"]');
  pruefe('Blasen ab dem Höchststand: eine Linie je Kurs', await s.locator('.bl-weg').count() === KURSE && !(await s.evaluate(() => document.querySelector('#bl-chart svg').innerHTML.includes('NaN'))));
  await s.druck('#bl-liste [data-id="japan"] .bl-knopf'); await s.druck('#bl-liste [data-id="japan"] [data-knoten]');
  pruefe('Zeile führt zum Ereignis', (await s.frage()).startsWith('?node='), (await s.frage()));
  await s.goBack(); await s.waitForTimeout(200);
  pruefe('Zurück-Taste führt wieder zu den Blasen', (await s.frage()) === '?ansicht=blasen' && await s.isVisible('#blasen-panel'), (await s.frage()));
  await s.druck('#btn-netz');

  await s.druck('#btn-zukunft'); await s.bild('zukunft');
  const da = await s.evaluate(() => ['.zk-frage', '#zk-baum [data-aus]', '#zk-karte .zk-z', '.zk-lehre', '#zk-boegen path'].map(q => document.querySelectorAll(q).length));
  pruefe('Zukunft: jede Frage, jeder Ausgang, jede Lehre', (await s.frage()) === '?ansicht=zukunft' && da[0] === FRAGEN.length && da[1] === AUSGAENGE.length && da[2] === FRAGEN.length && da[3] === daten.lehren.length && da[4] >= 5, da);
  const daneben = await s.evaluate(() => { const o = document.getElementById('zk-boegen').getBoundingClientRect().top, y = id => { const r = document.querySelector(`.zk-z[data-zu="${id}"] .punkt`).getBoundingClientRect(); return r.top + r.height / 2 - o; };
    return [...document.querySelectorAll('#zk-boegen path')].filter(p => { const w = p.getAttribute('d').match(/[\d.]+/g).map(Number); return Math.abs(w[1] - y(p.dataset.von)) > 2 || Math.abs(w.at(-1) - y(p.dataset.zu)) > 2; }).map(p => p.dataset.von + '>' + p.dataset.zu); });
  pruefe('jeder Bogen beginnt und endet bei seiner Frage', !daneben.length, daneben);
  let zahlen = await s.evaluate(messen.zahlen);
  pruefe('ohne Annahme stehen die Zahlen aus den Daten da', AUSGAENGE.every(n => zahlen[n.id] === n.p), AUSGAENGE.filter(n => zahlen[n.id] !== n.p).map(n => n.id));
  await s.druck(`[data-annahme="${PROBE.source}"]`); await s.bild('angenommen');
  const wieErwartet = z => z[PROBE.source] === 100 && Object.entries(PROBE.dann).every(([id, p]) => z[id] === p);
  pruefe('Annahme verschiebt die Frage, die davon abhängt', wieErwartet(await s.evaluate(messen.zahlen)) && await s.isVisible('#zk-annahme') && (await s.frage()) === '?ansicht=zukunft&angenommen=' + PROBE.source, (await s.frage()));
  await s.auf(await s.frage());
  pruefe('Annahme steht in der Adresse und bleibt nach dem Neuladen', wieErwartet(await s.evaluate(messen.zahlen)));
  await s.druck('[data-weg]'); zahlen = await s.evaluate(messen.zahlen);
  pruefe('Annahme zurückgenommen: alles wie zuvor', (await s.frage()) === '?ansicht=zukunft' && await s.isHidden('#zk-annahme') && AUSGAENGE.every(n => zahlen[n.id] === n.p));
  const summen = await s.evaluate(() => [...document.querySelectorAll('#zk-baum [data-annahme]')].map(b => {
    b.click();
    const f = [...document.querySelectorAll('.zk-frage')].filter(q => { const w = [...q.querySelectorAll('[data-annahme]')].map(e => parseInt(e.textContent)), summe = w.reduce((x, y) => x + y, 0); return !(summe >= 98 && summe <= 102) || w.some(x => x < 0 || x > 100); }).map(q => q.dataset.frage);
    b.click(); return f.length ? b.dataset.annahme + ': ' + f : '';
  }).filter(Boolean));
  pruefe('bei jeder Annahme ergeben die Ausgänge jeder Frage zusammen 100', !summen.length, summen);
  const texte = await s.evaluate(() => [...document.querySelectorAll('.zk-mehr')].map(b => { b.click(); const t = b.nextElementSibling; return [t.textContent.length, /undefined|NaN|\[object/.test(t.innerHTML), t.querySelectorAll('[data-id], [data-knoten]').length]; }));
  pruefe('jede Frage nennt Lage, Gründe und Vergleichsfälle', texte.length === FRAGEN.length && texte.every(t => t[0] > 600 && !t[1] && t[2] >= 1), texte);
  await s.druck(`[data-aus="${PROBE.source}"] .zk-aus`);
  pruefe('Ausgang öffnet das Ereignis mit seiner Wahrscheinlichkeit', (await s.frage()) === '?node=' + PROBE.source && new RegExp(`rund ${AUSGAENGE.find(n => n.id === PROBE.source).p}\\s%`).test(await s.textContent('#panel')), (await s.frage()));
  await s.goBack(); await s.waitForTimeout(250);
  pruefe('Zurück-Taste führt wieder in die Zukunft', (await s.frage()) === '?ansicht=zukunft' && await s.isVisible('#zukunft-panel'), (await s.frage()));
  await s.druck('#zk-netz'); m = await s.evaluate(messen.namen); await s.bild('zukunft_netz');
  pruefe('Zukunft im Netz: alle Fragen und Ausgänge, nichts übereinander', (await s.frage()) === '?imp=alle&thema=szenario' && m.ereignisse === FRAGEN.length + AUSGAENGE.length && !m.ueber.length, {...m, ohneEpochal: 0});
  await s.druck('#btn-anfang');

  const grund = () => s.evaluate(() => getComputedStyle(document.body).backgroundColor), HELL = 'rgb(248, 245, 238)', DUNKEL = 'rgb(11, 15, 22)';
  pruefe('helles Design ist die Vorgabe', (await grund()) === HELL, await grund());
  await s.druck('#btn-design'); pruefe('Umschalter: dunkles Design', (await grund()) === DUNKEL, await grund());
  await s.auf('?node=ki_ende_offen'); await s.bild('dunkel');
  pruefe('dunkles Design bleibt nach dem Neuladen', (await grund()) === DUNKEL, await grund());
  await s.druck('#btn-design'); await s.auf('?node=ki_ende_offen');
  pruefe('zurück zu Hell, ebenfalls gemerkt', (await grund()) === HELL, await grund());
  pruefe('Szenario ist als solches ausgewiesen', (await s.textContent('.e-szenario')).includes('keine Tatsache'));
  await zu(s);

  wo = name + ' Adressen'; s = await neu(browser, 'pc');
  for(const [q, soll] of [['?node=trump_2016&ursachen=2&folgen=3', '?node=trump_2016&ursachen=2&folgen=3'], ['?von=trump_2016&nach=9_11', '?von=9_11&nach=trump_2016'], ['?imp=alle&thema=ukrainekrieg', '?imp=alle&thema=ukrainekrieg'], ['?region=usa', '?region=usa'], ['?imp=1', '?imp=alle'],
    ['?node=gibtsnicht&imp=99&region=mond&thema=x&raum=y', ''], ['?von=9_11&nach=9_11', ''], ['?ansicht=blasen', '?ansicht=blasen'], ['?ansicht=zukunft&angenommen=gibtsnicht,trump_2016', '?ansicht=zukunft'], ['?node=kriegsende_offen&folgen=99', '?node=kriegsende_offen&folgen=5']]) {
    await s.auf(q); pruefe(`Adresse ${q}`, (await s.frage()) === soll, (await s.frage()));
  }
  await zu(s);

  wo = name + ' Erstbesuch'; s = await neu(browser, 'pc', {erstbesuch: true});
  await s.auf(''); await s.bild('hilfe');
  pruefe('begrüßt mit Einstiegen', await s.isVisible('#help-overlay') && await s.locator('[data-start]').count() === 18);
  const hinweis = s.locator('#help-box .help-rechte');
  pruefe('die Hilfe nennt Urheber und Zustimmung zur kommerziellen Nutzung',
    await hinweis.isVisible() && /Patrick Valda.*kommerziell.*Zustimmung/.test(await hinweis.innerText()));
  for(const ziel of ['#nutzungsrechte', '/tree/main', '/blob/main/vendor/D3-LICENSE']) {
    pruefe('Link in der Hilfe ' + ziel, await hinweis.locator(`a[href="https://github.com/Patrick139/kausalitaetsnetz${ziel}"]`).isVisible());
  }
  const unter = await s.locator('[data-start] small').allTextContents();
  pruefe('jeder Einstieg sagt, was kommt', unter.every(u => u.length > 12 && !/undefined|NaN|Infinity/.test(u)), unter);
  for(const [start, soll] of [['krise', '?node=finanzkrise_2008'], ['kette', '?von=9_11&nach=trump_2016'], ['ukraine', '?imp=alle&thema=ukrainekrieg'], ['ende', '?node=kriegsende_offen'], ['blasen', '?ansicht=blasen'], ['ki', '?node=ki_ende_offen'], ['glasfaser', '?von=telekom_boom_1996&nach=ki_ausverkauf_2026'],
    ['weltkrieg', '?von=berliner_kongress_1878&nach=zweiter_weltkrieg_1939'], ['herzl', '?von=herzl_1896&nach=hamas_2023'], ['oel', '?von=darcy_1901&nach=iran_usa_2026'], ['kongo', '?von=kongokonferenz_1884&nach=kongokriege_1996'],
    ['oesterreich', '?von=gruenderkrach_1873&nach=oesterreich_eu_beitritt_1995'], ['panik', '?von=panik_1907&nach=finanzkrise_2008'], ['klima', '?von=watt_1769&nach=paris_klima'], ['kolumbus', '?von=kolumbus_1492&nach=obama_2008'], ['wahhabiten', '?von=saud_wahhab_1744&nach=9_11'], ['zukunft', '?ansicht=zukunft']]) {
    if(await s.isHidden('#help-overlay')) await s.druck('#btn-help');
    await s.druck(`[data-start="${start}"]`); pruefe(`Einstieg ${start}`, (await s.frage()) === soll && await s.isHidden('#help-overlay'), (await s.frage()));
  }
  await s.druck('#btn-help'); await s.keyboard.press('Escape'); pruefe('Esc schließt die Hilfe', await s.isHidden('#help-overlay'));
  await zu(s);
  wo = name + ' ohne Verlauf'; s = await neu(browser, 'handy');       // eingebettet oder als lokale Datei lässt der Browser keine Einträge im Verlauf zu
  await s.addInitScript(() => { history.pushState = history.replaceState = () => { throw new DOMException('gesperrt', 'SecurityError'); }; });
  await s.auf(''); await s.evaluate(() => { selectById('finanzkrise_2008'); selectById('trump_2016'); }); await s.waitForTimeout(200);
  await s.druck('#zurueck'); pruefe('Zurück-Knopf führt trotzdem zum vorigen Ereignis', (await s.textContent('#p-title')) === titel('finanzkrise_2008'), await s.textContent('#p-title'));
  await s.druck('#zurueck'); pruefe('und dann zur Zeitleiste', (await s.evaluate(() => document.body.dataset.sicht)) === 'zeitleiste');
  await zu(s);
  wo = name + ' Erstbesuch'; s = await neu(browser, 'pc', {erstbesuch: true}); await s.auf('?node=trump_2016'); pruefe('geteilte Adresse wird nicht von der Hilfe verdeckt', await s.isHidden('#help-overlay')); await zu(s);

  wo = name + ' Zeitraffer'; s = await neu(browser, 'pc', {bewegt: true});
  await s.auf(''); await s.druck('#btn-raffer'); await s.waitForTimeout(1200);
  const mitten = await s.evaluate(() => [document.querySelectorAll('.node.warte').length, document.getElementById('bild-jahr').textContent]);
  pruefe('Zeitraffer blendet nach und nach ein', mitten[0] > 20 && /^\d{4}$/.test(mitten[1]), mitten);
  await s.keyboard.press('Escape'); await s.waitForTimeout(400);
  pruefe('Esc hält ihn an, alles ist wieder da', await s.locator('.node.warte').count() === 0 && await s.isHidden('#bild-jahr'));
  await s.knoten('trump_2016'); await s.waitForTimeout(400);
  pruefe('Übergang endet dort, wo er soll', await s.locator('.node.mitte').count() === 1 && await s.locator('.wandert').count() === 0);
  await zu(s);

  for(const [art, q] of [['breit', ''], ['breit', '?imp=alle'], ['klein', ''], ['klein', '?node=ukraine_2022&ursachen=3&folgen=3'], ['breit', '?node=ukraine_2022&ursachen=2&folgen=2'], ['tablet', ''], ['hoch', ''], ['hoch', '?node=ukraine_2022']]) {
    wo = `${name} ${art} ${q}`; s = await neu(browser, art); await s.auf(q); await s.bild('ansicht');
    m = await s.evaluate(messen.namen);
    pruefe('keine Beschriftung über einer anderen', !m.ueber.length, m.ueber.slice(0, 4));
    pruefe('Schrift mindestens 11,5', m.klein >= 11.5, m.klein);
    pruefe('nichts ragt seitlich hinaus', await s.evaluate(messen.quer) <= 0);
    if(art !== 'hoch') pruefe('Kopfzeile einzeilig', await s.evaluate(() => document.getElementById('kopf').offsetHeight) < 70, await s.evaluate(() => document.getElementById('kopf').offsetHeight));
    else if(q) pruefe('Tablet im Hochformat: Text unter dem Netz, Kästen breit genug', await s.evaluate(() => document.getElementById('panel').getBoundingClientRect().left === 0 && [...document.querySelectorAll('.node.box .kasten')].every(k => k.getBoundingClientRect().width > 120 && k.getBoundingClientRect().bottom < document.getElementById('panel').getBoundingClientRect().top)));
    await zu(s);
  }

  for(const art of ['klein', 'tablet', 'hoch']) {
    wo = `${name} ${art} Zukunft`; s = await neu(browser, art); await s.auf('?ansicht=zukunft'); await s.bild('zukunft');
    pruefe('nichts ragt seitlich hinaus', await s.evaluate(messen.quer) <= 0 && await s.evaluate(messen.ueberstand, 'zukunft-panel') <= 0);
    if(art !== 'hoch') pruefe('Kopfzeile einzeilig', await s.evaluate(() => document.getElementById('kopf').offsetHeight) < 70, await s.evaluate(() => document.getElementById('kopf').offsetHeight));
    await zu(s);
  }

  wo = name + ' alle Ereignisse'; s = await neu(browser, 'pc'); await s.auf('');
  const offen = await s.evaluate(async ids => { const f = []; for(const id of ids) { selectById(id); if(new URL(location).searchParams.get('node') !== id || !document.querySelector('#p-title')?.textContent || document.querySelector('#g-nodes').innerHTML.includes('NaN')) f.push(id); } return f; }, daten.nodes.map(n => n.id));
  pruefe(`alle ${ALLE} Ereignisse lassen sich öffnen`, !offen.length, offen.slice(0, 5));
  await zu(s);
}

async function handy(browser) {
  const name = browser.browserType().name();
  wo = name + ' Handy'; let s = await neu(browser, 'handy');
  await s.auf(''); await s.bild('start');
  pruefe('beginnt mit der Zeitleiste', await s.isVisible('#rolle') && await s.locator('.li-item').count() === AB3);
  const unten = await s.evaluate(() => [...document.querySelectorAll('.li-item')].filter(e => { const r = e.getBoundingClientRect(); return r.top > 100 && r.bottom < innerHeight - 58; }).map(e => +e.closest('.zl-jahr').querySelector('h2').textContent || 9999));
  pruefe('zuerst sind die jüngsten Ereignisse zu sehen', unten.length >= 5 && Math.min(...unten) >= 2024, unten);
  pruefe('nichts ragt seitlich hinaus', await s.evaluate(messen.quer) <= 0);
  const klein = await s.evaluate(() => [...document.querySelectorAll('#leiste button, .li-item, #filter .knopf, #search-in, #btn-design')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 36 || r.width < 40); }).map(e => e.id || e.className));
  pruefe('alles groß genug für den Finger', !klein.length, klein.slice(0, 4));
  const grund = () => s.evaluate(() => getComputedStyle(document.body).backgroundColor), vorher = await grund();
  await s.druck('#btn-design'); const danach = await grund(); await s.druck('#btn-design');
  pruefe('Umschalter für Hell und Dunkel oben in der Kopfzeile', vorher === 'rgb(248, 245, 238)' && danach === 'rgb(11, 15, 22)' && (await grund()) === vorher, [vorher, danach]);
  await s.evaluate(() => { document.getElementById('rolle').scrollTop = 2400; }); await s.waitForTimeout(200);
  const lese = await s.evaluate(() => ({id: document.querySelector('.li-item.lese').dataset.id, boegen: document.querySelectorAll('#boegen path').length, y: document.getElementById('rolle').scrollTop}));
  pruefe('Zeile in Lesehöhe zeigt ihre Verbindungen', !!lese.id, lese);
  await s.evaluate(() => { const r = document.getElementById('rolle'); r.scrollTop -= 60; }); await s.waitForTimeout(150);
  await s.druck(`.li-item[data-id="${lese.id}"]`); await s.bild('ereignis');
  pruefe('Tippen öffnet das Ereignis', (await s.frage()) === '?node=' + lese.id && await s.isVisible('#panel'), (await s.frage()));
  const stand = await s.evaluate(() => (document.getElementById('rolle').scrollTop));
  await s.druck('#zurueck');
  pruefe('Zurück: die Zeitleiste steht noch dort', (await s.frage()) === '' && Math.abs(await s.evaluate(() => document.getElementById('rolle').scrollTop) - stand) < 5);

  await s.auf('?node=finanzkrise_2008');
  const lage = await s.evaluate(() => { const o = q => document.querySelector(q).getBoundingClientRect(); return [o('.teil-ursachen').bottom <= o('.teil-ereignis').top + 1, o('.teil-folgen').top >= o('.teil-ereignis').bottom - 1, o('#p-title').top]; });
  pruefe('Ursachen über, Folgen unter dem Ereignis', lage[0] && lage[1], lage);
  pruefe('Titel ist sofort zu sehen', lage[2] > 60 && lage[2] < 400, lage[2]);
  pruefe('Wegweiser nennt die Ursachen darüber', await s.isVisible('#nach-oben'));
  await s.druck('#nach-oben'); await s.waitForTimeout(300);
  pruefe('Wegweiser führt nach oben', await s.evaluate(() => document.getElementById('panel').scrollTop) < 5 && await s.isHidden('#nach-oben'));
  await s.druck('.teil-ursachen .conn-kopf');
  pruefe('von Ursache zu Ursache', !(await s.frage()).includes('finanzkrise'), (await s.frage()));
  await s.goBack(); await s.waitForTimeout(200); pruefe('Zurück-Taste', (await s.frage()) === '?node=finanzkrise_2008', (await s.frage()));
  pruefe('nichts ragt seitlich hinaus', await s.evaluate(() => { const p = document.getElementById('panel'); return p.scrollWidth - p.clientWidth; }) <= 0);

  await s.druck('#btn-netz'); await s.waitForTimeout(400); await s.bild('netz');
  let m = await s.evaluate(messen.namen);
  pruefe('Netz am Handy: lesbar, nichts übereinander', m.namen >= 8 && !m.ueber.length && m.klein >= 11.5, {...m, ohneEpochal: 0});
  await s.knoten('ukraine_2022'); pruefe('Punkt im Netz öffnet das Ereignis', (await s.frage()) === '?node=ukraine_2022' && await s.isVisible('#panel'), (await s.frage()));
  await s.druck('#zurueck'); pruefe('und zurück ins Netz', await s.isVisible('#canvas') && await s.isHidden('#panel'));

  await s.druck('#netz-info'); pruefe('Das „i“ im Netz erklärt Zeilen, Punkte und Linien', await s.isVisible('#netz-hilfe')); await s.druck('#netz-info'); pruefe('und klappt wieder zu', await s.isHidden('#netz-hilfe'));

  await s.druck('#btn-list'); await s.druck('#btn-path'); await s.bild('kettenwahl');
  const kopf = await s.evaluate(() => { const k = document.getElementById('kopf').getBoundingClientRect(), z = [...document.querySelectorAll('#kettenwahl button, #kettenwahl p')].map(e => e.getBoundingClientRect()).filter(r => r.width); return {rechts: Math.max(...z.map(r => r.right)), breit: innerWidth, unten: k.bottom, zuKlein: [...document.querySelectorAll('#kettenwahl button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 36 || r.width < 40); }).map(e => e.id || e.className)}; });
  pruefe('Kettenwahl am Handy: alles im Bild und groß genug für den Finger', kopf.rechts <= kopf.breit && kopf.unten < 260 && !kopf.zuKlein.length, kopf);
  await s.druck('#kw-info'); await s.bild('kettenwahl_i');
  pruefe('Erklärung passt zwischen Kopf und Leiste', await s.evaluate(() => { const r = document.getElementById('kw-hilfe').getBoundingClientRect(); return r.bottom <= document.getElementById('leiste').getBoundingClientRect().top + 1 && r.left >= 0 && r.right <= innerWidth; }));
  // Zurück-Geste: mit CloseWatcher dasselbe wie Esc, wenn die Seite die Taste nicht selbst behandelt; ohne ihn ein Schritt im Verlauf
  for(const art of await s.evaluate(() => window.CloseWatcher ? ['gemeldet', 'verlauf'] : ['verlauf'])) {
    if(art === 'verlauf') { await s.auf(''); await s.evaluate(() => { delete window.CloseWatcher; }); await s.druck('#btn-path'); await s.druck('#kw-info'); }
    else await s.evaluate(() => addEventListener('keydown', window.halt = e => e.stopImmediatePropagation(), true));
    const geste = async () => { if(art === 'verlauf') await s.goBack(); else await s.keyboard.press('Escape'); await s.waitForTimeout(200); };
    await geste(); pruefe(`Zurück-Geste (${art}) schließt zuerst die Erklärung`, await s.isHidden('#kw-hilfe') && await s.isVisible('#kettenwahl'));
    await geste(); pruefe(`dann die Kettenwahl (${art})`, await s.isHidden('#kettenwahl') && (await s.frage()) === '');
    await s.druck('#region-btn'); await geste(); pruefe(`und ein offenes Menü (${art})`, await s.isHidden('#region-menu') && await s.locator('.li-item').count() > 20);
    if(art === 'gemeldet') await s.evaluate(() => removeEventListener('keydown', window.halt, true));
    else {
      await s.druck('#imp-btn'); await s.druck('#imp-menu [data-imp="4"]'); await s.waitForTimeout(200); const lang = await s.evaluate(() => history.length);
      await s.druck('.li-item[data-id="mauerfall_1989"]'); await s.goBack(); await s.waitForTimeout(200);
      pruefe('nach einem Menü bleibt kein überzähliger Schritt im Verlauf', (await s.frage()) === '?imp=4' && await s.isHidden('#panel') && await s.evaluate(() => history.state.stelle) === 0, [await s.frage(), lang, await s.evaluate(() => history.state)]);
      await s.druck('#btn-path'); await s.druck('.li-item[data-id="mauerfall_1989"]'); await s.druck('.li-item:not(.active)'); await s.goBack(); await s.waitForTimeout(200);
      pruefe('von der Kette zurück geht es in die Zeitleiste', (await s.frage()) === '?imp=4' && await s.isHidden('#kettenwahl') && await s.evaluate(() => history.state.stelle) === 0, [await s.frage(), await s.evaluate(() => history.state)]);
      await s.druck('#btn-reset');
    }
  }
  await s.auf(''); await s.druck('#btn-path');
  await s.druck('.li-item[data-id="ukraine_2022"]');
  const rest = await s.locator('.li-item').count();
  pruefe('Kette: nur noch verbundene Ereignisse stehen zur Wahl', rest > 5 && rest < AB3, rest);
  const zweites = await s.evaluate(() => [...document.querySelectorAll('.li-item:not(.active)')].find(e => { const r = e.getBoundingClientRect(); return r.top > document.getElementById('kopf').getBoundingClientRect().bottom + 4 && r.bottom < innerHeight - 80; }).dataset.id);
  await s.druck(`.li-item[data-id="${zweites}"]`); await s.bild('kette');
  pruefe('Kette am Handy', /^\?von=.+&nach=.+/.test((await s.frage())) && await s.locator('.schritte li').count() >= 2, (await s.frage()));
  pruefe('die Leiste unten zeigt, dass es eine Kette ist', await s.evaluate(() => [...document.querySelectorAll('#leiste [aria-pressed="true"]')].map(e => e.id).join()) === 'btn-path');
  await s.druck('#btn-list'); pruefe('Leiste unten führt zurück zur Zeitleiste', (await s.frage()) === '' && await s.isVisible('#rolle'));

  await s.druck('#tag-btn'); await s.bild('filter'); pruefe('Filter öffnet als Blatt am unteren Rand', await s.evaluate(() => { const r = document.getElementById('tag-menu').getBoundingClientRect(); return r.left <= 0 && r.right >= innerWidth && Math.abs(r.bottom - innerHeight) < 2; }));
  await s.druck('#tag-menu [data-tag="terror"]'); pruefe('Filter wirkt auf die Zeitleiste', (await s.frage()) === '?thema=terror' && await s.locator('.li-item').count() < 30, (await s.frage()));
  await s.druck('#btn-reset');
  await s.setViewportSize({width: 360, height: 672}); await s.auf('?region=oesterreich');         // schmales Handy: Land, Stufe, Thema und Kreuz nebeneinander
  const chips = await s.evaluate(() => { const f = document.getElementById('filter'); return [f.scrollWidth, f.clientWidth]; }); pruefe('Filterzeile passt auch auf 360 Punkte', chips[0] <= chips[1], chips);
  await s.auf('?region=oesterreich&imp=2'); await s.bild('land');
  const land = await s.evaluate(() => { const f = document.getElementById('filter'); return {chips: f.scrollWidth - f.clientWidth, bahnen: document.querySelectorAll('#bahn-striche i').length, text: document.querySelector('.li-sub').textContent, titelLinks: document.querySelector('.li-t').getBoundingClientRect().left}; });
  pruefe('ein Land: alle Filterknöpfe im Bild, eine Bahn, kein Landesname in jeder Zeile', land.chips <= 0 && land.bahnen === 1 && !land.text.includes('Österreich') && land.titelLinks < 100, land);
  await s.setViewportSize({width: 384, height: 780}); await s.auf('');
  await s.druck('#btn-blasen'); await s.bild('blasen'); pruefe('Blasen am Handy', await s.locator('.bl-kreis').count() === KURSE && await s.evaluate(() => { const p = document.getElementById('blasen-panel'); return p.scrollWidth - p.clientWidth; }) <= 0);
  await s.druck('#btn-zukunft'); await s.bild('zukunft');
  await s.evaluate(() => document.querySelectorAll('.zk-mehr').forEach(b => b.click()));
  const zuKlein = await s.evaluate(() => [...document.querySelectorAll('.zk-z, .zk-p, .zk-aus, .zk-mehr, .zk-faeden button')].filter(e => { const r = e.getBoundingClientRect(); return r.height < 36 || r.width < 40; }).map(e => e.className + ' ' + e.textContent.slice(0, 20)));
  pruefe('Zukunft am Handy: nichts ragt hinaus, alles groß genug für den Finger', await s.evaluate(messen.ueberstand, 'zukunft-panel') <= 0 && !zuKlein.length, zuKlein.slice(0, 5));
  await s.druck(`.zk-z[data-zu="${PROBE.target}"]`); await s.waitForTimeout(200);
  pruefe('Überblick springt zur Frage', await s.evaluate(id => { const r = document.querySelector(`[data-frage="${id}"]`).getBoundingClientRect(); return r.top > 40 && r.top < innerHeight / 2; }, PROBE.target));
  await s.druck(`[data-frage="${PROBE.target}"] .zk-aus`); await s.bild('ausgang');
  pruefe('Ausgang am Handy: Frage darüber, Wahrscheinlichkeit im Text', (await s.frage()).startsWith('?node=') && await s.evaluate(messen.ueberstand, 'panel') <= 0 && /rund \d+\s%/.test(await s.textContent('#panel')), (await s.frage()));
  await s.druck('#zurueck'); pruefe('und zurück in die Zukunft', (await s.frage()) === '?ansicht=zukunft' && await s.isVisible('#zukunft-panel'), (await s.frage()));
  await s.druck('#btn-help'); pruefe('Hilfe am Handy: sechs Einstiege, der Rest auf Wunsch', await s.isVisible('#help-start') && await s.locator('[data-start]:visible').count() === 6);
  pruefe('Hilfe am Handy: Nutzungsrechte ohne seitlichen Überlauf', await s.isVisible('#help-box .help-rechte') && await s.evaluate(messen.ueberstand, 'help-box') <= 0);
  await s.druck('#help-mehr'); pruefe('und dann alle', await s.locator('[data-start]:visible').count() === 18 && await s.isHidden('#help-mehr')); await s.druck('#help-close');
  await zu(s);

  wo = name + ' Handy quer'; s = await neu(browser, 'quer'); await s.auf(''); await s.bild('start');
  pruefe('mindestens fünf Zeilen im Bild', await s.evaluate(() => [...document.querySelectorAll('.li-item')].filter(e => { const r = e.getBoundingClientRect(); return r.top > 50 && r.bottom < innerHeight + 4; }).length) >= 5);
  await s.druck('#btn-path'); await s.bild('kettenwahl');
  pruefe('Kettenwahl im Querformat: eine Zeile, nichts abgeschnitten', await s.evaluate(() => { const r = [...document.querySelectorAll('#kettenwahl button')].map(e => e.getBoundingClientRect()).filter(r => r.width); return document.getElementById('kopf').offsetHeight < 120 && r.length === 4 && r.every(q => q.left >= 66 && q.right <= innerWidth && Math.abs(q.top + q.height / 2 - r[0].top - r[0].height / 2) < 4); }));
  await s.druck('#btn-netz'); await s.waitForTimeout(300); await s.bild('netz'); m = await s.evaluate(messen.namen);
  pruefe('Netz im Querformat: nichts übereinander', !m.ueber.length && m.namen > 6, m);
  await s.setViewportSize({width: 384, height: 780}); await s.waitForTimeout(500);
  pruefe('Drehen: gleiche Ansicht im Hochformat', await s.isVisible('#canvas') && await s.evaluate(() => !document.body.classList.contains('quer')));
  await zu(s);
}

const wahl = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium'];
for(const name of wahl) {
  const b = await pw[name].launch(name === 'chromium' && process.env.CHROME ? {executablePath: process.env.CHROME, args: ['--no-sandbox']} : {});
  try { await bildschirm(b); await handy(b); } catch(e) { schlecht++; console.log(`  ABBRUCH [${wo}] ${e.message.split('\n').slice(0, 3).join(' ')}`); }
  await b.close();
}
server.close();
console.log(`${gut} Prüfungen bestanden, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
