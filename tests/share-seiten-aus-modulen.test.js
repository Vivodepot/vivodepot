'use strict';
/* Die Seiten zum Ablegen und Zurücknehmen (share/index.html, share/zuruecknehmen.html) tragen weder Texte noch Marke noch
   Gestaltung im Code (21.12.2026): Texte aus share/sprachen/, Marke aus share/marke.json (gebacken aus dem Marken-Modul), Betrieb
   aus share/betrieb.json, Gestaltung aus dem Bereich TEILEN-ERSCHEINUNG. Gehalten wird:
   1. Jede Sprache trägt jeden Schlüssel der Standardsprache; Verzeichnis und Dateien sind gleich.
   2. Jeder Schlüssel, den die Seiten und Skripte nennen, steht im Modul.
   3. Eine neue Sprache entsteht allein durch eine neue Datei in sprachen/ und einen Eintrag im Verzeichnis: der Lader setzt ihre
      Texte, mit Marke und Betrieb, ohne Änderung an Seite oder Skript.
   4. Die Seiten und Skripte tragen keinen Treffer der Kern-Inventur. Rot-Beweis: eine Farbe als Wert im Stilblatt und ein Satz
      im Skript werden gezählt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const K = require('../tools/kern-inventur.js');

const SHARE = path.join(__dirname, '..', 'share');
const lesen = (p) => fs.readFileSync(p === 'style.css' ? path.join(__dirname, '..', 'tools', 'erscheinung', 'seiten', p) : path.join(SHARE, p), 'utf8');   // die Anordnung liegt als Modul
const json = (p) => JSON.parse(lesen(p));
const { seitenFertigen } = require('../tools/lib/seiten-fertigen.js');
const fertig = (p) => seitenFertigen()[p];   // Seite und Skript, wie sie ausgeliefert werden
const SEITEN = Object.freeze({ ablegen: ['index.html', 'upload.js'], zuruecknehmen: ['zuruecknehmen.html', 'zuruecknehmen.js'] });

function schluessel(o, vor = '') {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? schluessel(v, vor + k + '.') : [vor + k]));
}

test('[Share·Module] jede Sprache trägt jeden Schlüssel der Standardsprache, Verzeichnis und Dateien sind gleich', () => {
  const vz = json('sprachen/verzeichnis.json');
  const dateien = fs.readdirSync(path.join(SHARE, 'sprachen')).filter((d) => d !== 'verzeichnis.json').map((d) => d.replace(/\.json$/, ''));
  assert.deepEqual(dateien.sort(), [...vz.sprachen].sort());
  assert.ok(vz.sprachen.includes(vz.standard));
  const alle = (s) => schluessel(json('sprachen/' + s + '.json')).filter((k) => !k.endsWith('-start') && !k.startsWith('umschrift.')).sort();   // „-start“: nur Anfangszustand, je Sprache frei; umschrift: je Sprache andere Zeichen
  for (const s of vz.sprachen) assert.deepEqual(alle(s), alle(vz.standard), s);
});

test('[Share·Module] jeder Schlüssel aus Seite und Skript steht im Sprachmodul', () => {
  const de = json('sprachen/de.json');
  for (const [seite, [html, js]] of Object.entries(SEITEN)) {
    const da = new Set([...schluessel(de[seite]), ...schluessel(de.gemeinsam)]);
    const genannt = [...lesen(html).matchAll(/data-t="([^"]+)"/g)].map((m) => m[1])
      .concat([...lesen(js).matchAll(/\bt\('([a-z.-]+)'\)/g)].map((m) => m[1]))
      .concat([...lesen(js).matchAll(/setAttribute\('data-t', [^)]*\)/g)].flatMap((m) => [...m[0].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]).filter((x) => x !== 'data-t')));
    for (const k of genannt) assert.ok(da.has(k), seite + ': ' + k + ' fehlt im Sprachmodul');
  }
});

/* Eine kleine Seite für den Lader: Elemente mit data-t und data-adresse aus dem Markup, dazu die Sprachwahl. */
function seiteBauen(html) {
  const elemente = [...html.matchAll(/<(\w+)\b([^>]*)>/g)].filter((m) => /data-(t|adresse)=/.test(m[2])).map((m) => {
    const attr = Object.fromEntries([...m[2].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    return { tag: m[1], attr, textContent: '', href: '', getAttribute: (n) => attr[n] ?? null, setAttribute: (n, v) => { attr[n] = v; } };
  });
  const wahl = { kinder: [], attr: {}, appendChild(k) { this.kinder.push(k); }, setAttribute(n, v) { this.attr[n] = v; }, querySelectorAll: () => wahl.kinder };
  const document = {
    title: '', documentElement: { lang: '' },
    getElementById: (id) => (id === 'sprachwahl' ? wahl : null),
    createElement: () => {
      const a = {};
      return { attr: a, setAttribute: (n, v) => { a[n] = v; }, getAttribute: (n) => a[n], addEventListener: (e, f) => { a['on' + e] = f; }, textContent: '' };
    },
    querySelectorAll: (sel) => elemente.filter((e) => e.attr[sel.slice(1, -1)] !== undefined),
  };
  return { document, elemente, wahl };
}

async function laden(seite, dateien, sprachen) {
  const { document, elemente, wahl } = seiteBauen(fertig(SEITEN[seite][0]));
  const fetch = async (pfad) => (pfad in dateien ? { ok: true, json: async () => dateien[pfad] } : { ok: false, status: 404 });
  const kontext = { window: {}, document, fetch, URL, navigator: { languages: sprachen, language: sprachen[0] } };
  vm.runInNewContext(lesen('sprache.js'), kontext);
  const api = await kontext.window.shareTexte.laden(seite);
  return { api, document, elemente, wahl };
}

const MODULE = () => ({
  'sprachen/verzeichnis.json': json('sprachen/verzeichnis.json'),
  'sprachen/de.json': json('sprachen/de.json'),
  'sprachen/en.json': json('sprachen/en.json'),
  'marke.json': json('marke.json'),
  'betrieb.json': json('betrieb.json'),
});

test('[Share·Module] die Seite bekommt ihre Texte, Marke und Betrieb aus den Modulen', async () => {
  const { document, elemente } = await laden('ablegen', MODULE(), ['de-DE']);
  const marke = json('marke.json'); const betrieb = json('betrieb.json');
  assert.deepEqual([document.documentElement.lang, document.documentElement.dir], ['de', 'ltr']);
  assert.ok(document.title.startsWith(marke.name));
  const einwilligung = elemente.find((e) => e.attr['data-t'] === 'einwilligung').textContent;
  assert.ok(einwilligung.includes(betrieb.betreiberin) && einwilligung.includes(new URL(marke.adressen.shlAblage).host) && einwilligung.includes(betrieb.kontakt));
  assert.doesNotMatch(einwilligung, /\{[a-zA-Z]+\}/, 'kein Platzhalter bleibt stehen');
  assert.deepEqual(elemente.filter((e) => e.attr['data-adresse']).map((e) => [e.href, e.textContent]),
    [[betrieb.adressen.impressum, 'Impressum'], [betrieb.adressen.datenschutz, 'Datenschutz']]);
});

test('[Share·Module] eine neue Sprache entsteht allein durch ein Modul, eine andere Marke allein durch marke.json', async () => {
  const m = MODULE();
  const xx = JSON.parse(JSON.stringify(m['sprachen/de.json']).replace(/"([^"\\]|\\.)*"(?=\s*[,}\]])/g, (s) => (s.includes('{') || s === '"de"' ? s : '"xx ' + s.slice(1))));
  xx.sprache = 'xx'; xx.schreibrichtung = 'rtl'; xx.gemeinsam.eigenname = 'Xxisch';
  m['sprachen/xx.json'] = xx;
  m['sprachen/verzeichnis.json'] = { standard: 'de', sprachen: ['de', 'en', 'xx'] };
  m['marke.json'] = { name: 'Stadtbank Depot', adressen: { shlAblage: 'https://ablage.stadtbank.example/', shlZuruecknehmen: 'https://ablage.stadtbank.example/zuruecknehmen.html' } };
  const { document, elemente, wahl } = await laden('ablegen', m, ['xx']);
  assert.deepEqual([document.documentElement.lang, document.documentElement.dir], ['xx', 'rtl']);
  assert.ok(elemente.find((e) => e.attr['data-t'] === 'titel').textContent.startsWith('xx '));
  assert.ok(document.title.includes('Stadtbank Depot'));
  assert.ok(elemente.find((e) => e.attr['data-t'] === 'einwilligung').textContent.includes('ablage.stadtbank.example'));
  assert.deepEqual(wahl.kinder.map((k) => k.textContent), ['Deutsch', 'English', 'Xxisch']);
});

/* Außerhalb der erzeugten Regionen. Angaben nur mit Schlüsselwort oder Zahl und lang="de" am Gerüst zählt die Sperre des Kerns
   (22.12.2026) mit; sie stehen in deren Grundlinie, hier geht es um Texte, Marke, Farben, Maße und Funktionen, die ein Format kennen. */
const GERUEST = new Set(['schluesselwort', 'zahl', 'deckkraft', 'sprachcode']);
test('[Share·Module] Seiten, Skripte und Stilblatt tragen keinen Treffer der Kern-Inventur; Rot-Beweis: Farbe und Satz werden gezählt', () => {
  const funde = (f, text) => K.messenText(text, 'share/' + f).filter((x) => !x.gruppe.startsWith('R:') && !GERUEST.has(x.art)).map((x) => x.art + ': ' + x.auszug);
  for (const f of ['index.html', 'zuruecknehmen.html', 'upload.js', 'zuruecknehmen.js', 'sprache.js', 'style.css']) assert.deepEqual(funde(f, lesen(f)), [], f);
  assert.deepEqual(funde('style.css', lesen('style.css') + '\nbody { color: #222; }\n'), ['farbe: color: #222'], 'eine Farbe als Wert');
  assert.deepEqual(funde('upload.js', lesen('upload.js') + "\nfehlerText.textContent = 'Die Datei ist zu groß.';\n"), ['fest: Die Datei ist zu groß.'], 'ein Satz im Skript');
  assert.deepEqual(funde('upload.js', lesen('upload.js') + '\nfunction vcardLesen(a) {\n  return a;\n}\n'), ['format: vcardLesen'], 'eine Funktion, die ein Format kennt');
});

/* Der Link zum Zurücknehmen (23.12.2026): upload.js nimmt die Adresse nach ihrer Rolle aus marke.json. Fehlt sie, geht nichts hinaus. */
/* Typ und Endung der Datei nennt transfers/sealed-file.js: die Auswahl und zwei Teile eines Links wie bisher. */
test('[Share·Ablegen·Datei] Auswahl, Namen und Typ der Teile sind unverändert; ohne die Quelldatei geht nichts hinaus', async () => {
  const zwei = await ablegen(json('marke.json'), undefined, 'a..b.c.d\ne..f.g.h\n');
  assert.equal(zwei.accept, '.jwe,application/jose');
  assert.deepEqual(zwei.teile, [['datei', 'application/jose', 'teil-1.jwe'], ['datei2', 'application/jose', 'teil-2.jwe'], ['einwilligung', undefined, undefined]]);
  // The words come from the source file itself; the page and its script are plain text and carry neither.
  const form = require('../tools/lib/source-files.js').functionsOf('transfers/sealed-file.js', fs.readFileSync(path.join(__dirname, '..', 'transfers', 'sealed-file.js'), 'utf8'));
  const page = lesen('upload.js') + lesen('index.html');
  assert.deepEqual([form.mediaType(), form.ending()].filter((word) => page.includes(word)), [], 'Seite und Skript nennen die Form nicht');
  assert.deepEqual((await ablegen(json('marke.json'), lesen('upload.js'))).hinaus, [], 'ungefertigt bleibt der Knopf aus');
});
async function ablegen(marke, js = fertig('upload.js'), inhalt = 'a..b.c.d') {
  const el = {}; const hinaus = []; const teile = [];
  const e = (id) => el[id] || (el[id] = { id, value: '', textContent: '', hidden: false, disabled: true, checked: true, h: {}, files: [{ text: async () => inhalt }],
    classList: { add() {}, remove() {} }, setAttribute() {}, addEventListener(n, f) { this.h[n] = f; } });
  const kontext = { window: { shareTexte: { laden: async () => ({ marke, t: (k) => k, anwenden() {} }) } }, document: { getElementById: e, querySelectorAll: () => [] },
    FormData: class { append(n, w, d) { teile.push([n, w.type, d]); } }, Blob, TextEncoder, btoa, setTimeout,
    fetch: async (url) => { hinaus.push(url); return { ok: true, json: async () => ({ url: 'https://a.example/holen.php?t=1', loesch: '0f'.repeat(32) }) }; } };
  vm.runInNewContext(js, kontext);
  await new Promise((r) => setImmediate(r));
  const knopfAus = e('hochladen-knopf').disabled;
  if (!knopfAus) await e('hochladen-knopf').h.click();
  return { knopfAus, hinaus, link: e('zuruecknehmen-feld').value, teile, accept: e('datei-eingabe').accept };
}
test('[Share·Zurücknehmen] der Link führt zur Seite der Marke und trägt genau den Lösch-Code im Fragment', async () => {
  const marke = json('marke.json');
  const r = await ablegen(marke);
  assert.deepEqual(r.hinaus, ['hochladen.php']);
  assert.equal(r.link, marke.adressen.shlZuruecknehmen + '#' + Buffer.from('0f'.repeat(32), 'hex').toString('base64url'));
  const andere = await ablegen({ adressenNachRolle: { takeBack: 'https://ablage.stadtbank.example/z.html' } });
  assert.ok(andere.link.startsWith('https://ablage.stadtbank.example/z.html#'));
});
test('[Share·Zurücknehmen·Rot] ohne gültige Adresse bleibt der Knopf aus: keine Freigabe ohne Weg zum Zurücknehmen', async () => {
  const { adressenNachRolle, ...alt } = json('marke.json');
  for (const marke of [alt, {}, { adressenNachRolle: {} }, { adressenNachRolle: { takeBack: 'http://a.example/z' } }, { adressenNachRolle: { takeBack: 'https://a.example/z#x' } }]) {
    const { knopfAus, hinaus, link } = await ablegen(marke);
    assert.deepEqual({ knopfAus, hinaus, link }, { knopfAus: true, hinaus: [], link: '' });
  }
  const ohnePruefung = fertig('upload.js').replace('if (SEALED_FILE && ruecknahmeAdresse(api.marke)) texte = api;', 'texte = api;');
  assert.equal((await ablegen(alt, ohnePruefung)).hinaus.length, 1, 'ohne die Prüfung ginge die Datei hinaus');
});

test('[Share·Betrieb] betrieb.json wird an der eigenen Kennung erkannt; ohne sie setzt der Lader nichts (Rot-Beweis)', async () => {
  assert.equal(json('betrieb.json').modulTyp, 'ablageBetrieb');
  for (const falsch of [{}, Object.assign({}, json('betrieb.json'), { modulTyp: 'branding' }), Object.assign({}, json('betrieb.json'), { moduleVersion: 2 })]) {
    const m = MODULE(); m['betrieb.json'] = falsch;
    await assert.rejects(laden('ablegen', m, ['de']), /kein-betriebsmodul/);
  }
});

/* Grenze (21.12.2026): betrieb.json gilt nur für die Seiten zum Ablegen und Zurücknehmen. Der Datenschutz-Link der App ist
   Herkunftsort (tools/herkunftsort-register.json, Gruppe unersetzbar) und bleibt davon unberührt: keine Datei des Kerns liest das
   Betriebs-Modul, und DATENSCHUTZ_LINK bleibt unersetzbar. */
test('[Share·Betrieb·Grenze] der Kern liest betrieb.json nicht; DATENSCHUTZ_LINK der App bleibt unersetzbar', () => {
  const wurzel = path.join(__dirname, '..');
  const dateien = K.kernDateien(wurzel).filter((d) => !d.startsWith('share/'));
  assert.ok(dateien.includes('vivodepot.html'));
  for (const datei of dateien) {
    const t = fs.readFileSync(path.join(wurzel, datei), 'utf8');
    assert.ok(!t.includes('betrieb.json') && !t.includes('ablageBetrieb'), datei + ' liest das Betriebs-Modul der Ablage');
  }
  const register = JSON.parse(fs.readFileSync(path.join(wurzel, 'tools', 'herkunftsort-register.json'), 'utf8'));
  assert.ok(register.gruppen.unersetzbar.includes('DATENSCHUTZ_LINK'));
});

{
/* Die Teilen-Seiten (share/anfrage.*, share/empfangen.*) tragen im Repo nur Struktur; Texte, Marke, Betrieb und Gestaltung setzt
   tools/lib/seiten-fertigen.js vor der Auslieferung aus Modulen ein (22.12.2026). Gehalten wird:
   1. Fehlt ein Text, ein Betriebswert oder ein Schriftschnitt, bricht der Schritt ab und nennt die Lücke; ein Text ohne Stelle auch.
   2. Die fertige Seite trägt an jeder Stelle einen Text, keinen Platzhalter und keine Auszeichnung in Rohform.
   3. Eine neue Sprache, eine andere Marke und ein anderer Betrieb entstehen allein durch Module; Seite und Skript bleiben gleich.
   4. Die Quellen tragen keinen Treffer der Kern-Inventur (Rot-Beweis: ein Satz und eine Farbe werden gezählt), und die ungefertigte
      Seite tut nichts.
   5. Links, die schon in Umlauf sind, öffnen weiter: jede Form, die Studio, Kern und Gegenstellen schreiben (erfundene Angaben). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');
const F = require('../tools/lib/seiten-fertigen.js');
const K = require('../tools/kern-inventur.js');

const WURZEL = path.join(__dirname, '..');
const SEITEN = ['anfrage', 'empfangen'];
const kopie = () => { const { quellen, ...rest } = F.moduleLesen(); return Object.assign(JSON.parse(JSON.stringify(rest)), { quellen }); };
const modulWert = (js) => JSON.parse(/const SEITEN_MODULE = ([\s\S]*?);\n\/\* SEITEN-MODULE:END \*\//.exec(js)[1]);
const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');

test('[Teilen·Fertigen] ein fehlender Text bricht ab und nennt Datei und Kennung, in jeder Sprache und jeder Seite', () => {
  assert.equal(Object.keys(F.seitenFertigen()).length, 10, 'Vorbedingung: der Stand im Repo ist vollständig');
  for (const s of F.moduleLesen().verzeichnis.sprachen) for (const seite of SEITEN) {
    for (const k of F.kennungen(F.moduleLesen().sprachen[s][seite]).filter((x) => !x.endsWith('-start'))) {
      const m = kopie();
      const weg = k.split('.'); const letzte = weg.pop();
      delete weg.reduce((o, t) => o[t], m.sprachen[s][seite])[letzte];
      assert.throws(() => F.seitenFertigen(m), (e) => e.message.includes('share/sprachen/' + s + '.json') && e.message.includes('Text fehlt: ' + seite + '.' + k), s + ' ' + seite + '.' + k);
    }
  }
});

test('[Teilen·Fertigen] leerer Text, Text ohne Stelle, Lücke in gemeinsam, Betrieb, Marke und Schrift brechen ab', () => {
  const rot = (aendern, muster) => { const m = kopie(); aendern(m); assert.throws(() => F.seitenFertigen(m), muster); };
  rot((m) => { m.sprachen.en.anfrage['leer-1'] = ' '; }, /en\.json: Text fehlt: anfrage\.leer-1/);
  rot((m) => { m.sprachen.de.anfrage.verwaist = 'x'; }, /Text ohne Stelle in Seite und Skript: anfrage\.verwaist/);
  rot((m) => { delete m.sprachen.en.gemeinsam.eigenname; }, /en\.json: Text fehlt: gemeinsam\.eigenname/);
  rot((m) => { delete m.sprachen.en.gebietsschema; }, /en\.json: gebietsschema fehlt/);
  rot((m) => { delete m.betrieb.adressen.impressum; }, /betrieb\.json: https-Adresse fehlt: adressen\.impressum/);
  rot((m) => { m.betrieb.anwendung.en = 'http://beispiel.example/'; }, /https-Adresse fehlt: anwendung\.en/);
  rot((m) => { delete m.sprachen.en.dateinamen.modul; }, /en\.json: dateinamen\.modul fehlt/);
  rot((m) => { delete m.sprachen.en.dateinamen; }, /en\.json: dateinamen\.vorlage fehlt/);
  rot((m) => { m.sprachen.en.dateinamen.bild = 'x'; }, /en\.json: dateinamen\.bild kennt keine Seite/);
  rot((m) => { m.sprachen.en.dateinamen.freigabe = 'مشاركة'; }, /en\.json: dateinamen\.freigabe ergibt keinen Dateinamen/);
  rot((m) => { m.betrieb.dateinamen = {}; }, /betrieb\.json: dateinamen gehört in share\/sprachen\//);
  rot((m) => { delete m.sprachen.en.empfaengerAngabe; }, /en\.json: empfaengerAngabe fehlt/);
  rot((m) => { m.betrieb.adressen.barrierefreiheit = 'https://a.example/b'; }, /Text fehlt: gemeinsam\.(link-)?barrierefreiheit/);
  rot((m) => { delete m.sprachen.en.gemeinsam.impressum; }, /en\.json: Text fehlt: gemeinsam\.impressum/);
  rot((m) => { m.ladeseiten.index = m.ladeseiten.index.replace(' data-fertigen="rechtslinks"', ''); }, /index\.html: Platz der Rechtslinks/);
  rot((m) => { m.betrieb.modulTyp = 'branding'; }, /kein Betriebs-Modul/);
  rot((m) => { delete m.marke.name; }, /Marken-Modul: name fehlt/);
  rot((m) => { m.erscheinung.schriften = []; }, /Schnitt 400 \(woff2\) fehlt/);
});

test('[Teilen·Fertigen] jedes t(…) und jedes Feld der Skripte steht in TEXT_KENNUNGEN oder im Markup', () => {
  for (const seite of SEITEN) {
    const html = lesen(seite + '.html'), js = lesen(seite + '.js');   // von der Platte: eingesetzte Quelldateien haben eigene Kennungen
    const da = new Set([...F.ausMarkup(html), ...F.ausSkript(js, seite)]);
    const genannt = [...js.matchAll(/\bt\('([a-z0-9.-]+)'\)/g), ...js.matchAll(/\b(?:t|saetze)\(\)\['([a-z0-9-]+)'\]/g)].map((m) => m[1])
      .concat([...js.matchAll(/\b(?:t|saetze)\(\)\.(weg|fehler)\.([a-z]+)/g)].map((m) => m[1] + '.' + m[2]))
      .concat(seite === 'empfangen' ? [...js.matchAll(/\bf\.([a-z]+)\b/g)].map((m) => 'feld.' + m[1]).filter((k) => k !== 'feld.rest') : [])
      .concat([...js.matchAll(/(?:fehler: |new Error\()'([a-z]+)'/g)].filter(() => seite === 'empfangen').map((m) => 'fehler.' + m[1]));
    assert.ok(genannt.length > 8, 'Vorbedingung: Nennungen gefunden');
    if (seite === 'empfangen') for (const k of ['datei-speichern', 'weg.direkt', 'fehler.unerwartet']) assert.ok(genannt.includes(k), 'Vorbedingung: ' + k + ' wird gelesen');
    for (const k of genannt) assert.ok(da.has(k), seite + ': ' + k);
  }
});

test('[Teilen·Fertigen·Sprache] Ablegen und Zurücknehmen tragen in der Quelle keine Sprache, ausgeliefert die Standardsprache des Verzeichnisses', () => {
  for (const s of ['index', 'zuruecknehmen']) {
    const quelle = lesen(s + '.html');
    assert.match(quelle, /<html lang="und">/, s);
    const links = '<p class="vd-hinweis"><a data-adresse="impressum" data-t="impressum"></a> · <a data-adresse="datenschutz" data-t="datenschutz"></a></p>';   // wie vor dem 24.12.2026 im Markup
    assert.equal(F.seitenFertigen()[s + '.html'], quelle.replace('<html lang="und">', '<html lang="de" dir="ltr">').replace('<p class="vd-hinweis" data-fertigen="rechtslinks"></p>', links), s + ': sonst ändert der Bau nichts');
    assert.doesNotMatch(quelle, /impressum|datenschutz/i, s);
    const m = kopie();
    m.verzeichnis.standard = 'en';
    assert.match(F.seitenFertigen(m)[s + '.html'], /<html lang="en" dir="ltr">/, s + ': die Sprache folgt dem Verzeichnis');
    const ohne = kopie();
    ohne.ladeseiten[s] = quelle.replace(' lang="und"', '');
    assert.throws(() => F.seitenFertigen(ohne), new RegExp(s + '\\.html: <html lang="und"> fehlt'), 'Rot-Beweis: ohne Platz wird nichts gebaut');
  }
});

test('[Teilen·Fertigen] die fertige Seite ist an keiner Stelle leer und trägt keinen Platzhalter', () => {
  const aus = F.seitenFertigen();
  for (const seite of SEITEN) {
    const h = aus[seite + '.html'];
    assert.match(h, /<html lang="de" dir="ltr">/);
    assert.match(h, /<title>Vivodepot — [^<]+ \/ [^<]+<\/title>/);
    assert.doesNotMatch(h, /data-fertigen|\{[a-z]+\}|\*\*|__/);
    for (const m of h.matchAll(/<([a-z0-9]+)\b[^<>]* data-t="([^"]+)"[^<>]*>([\s\S]*?)<\/\1>/g)) assert.ok(m[3].trim(), seite + ': ' + m[2]);
    const texte = JSON.stringify(modulWert(aus[seite + '.js']).texte);
    assert.doesNotMatch(texte, /\{name\}|\*\*|__|`/);
    assert.doesNotMatch(aus[seite + '.js'], /SEITEN_MODULE = null/);
  }
  assert.match(aus['empfangen.css'], /^\/\* Inter 400, OFL-1\.1/);
  assert.doesNotMatch(aus['anfrage.css'], /@font-face/, 'die Anfrage-Seite nimmt die Systemschrift');
});

test('[Teilen·Module] eine neue Sprache entsteht allein durch ein Modul und den Eintrag im Verzeichnis', () => {
  const m = kopie();
  const neu = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.endsWith('-start')).map(([k, v]) => [k, typeof v === 'string' ? 'xx ' + v : neu(v)]));
  m.sprachen.xx = Object.assign(neu(m.sprachen.de), { sprache: 'xx', schreibrichtung: 'rtl', gebietsschema: 'fr-FR', umschrift: { 'ø': 'o' } });
  m.verzeichnis.sprachen.push('xx');
  const aus = F.seitenFertigen(m);
  for (const seite of SEITEN) {
    assert.match(aus[seite + '.html'], /id="sprache-xx" aria-pressed="false">xx Deutsch<\/button>/);
    const w = modulWert(aus[seite + '.js']);
    assert.deepEqual(w.sprachen, ['de', 'en', 'xx']);
    assert.equal(w.anwendung.xx, w.anwendung.de, 'ohne eigene Anwendung die der Standardsprache');
    assert.equal(w.gebietsschema.xx, 'fr-FR');
    assert.deepEqual(w.schreibrichtung, { de: 'ltr', en: 'ltr', xx: 'rtl' });
  }
  const { A } = anfrageLaden(aus['anfrage.js']);
  assert.equal(A.sprache('?lang=xx', 'de'), 'xx');
  assert.deepEqual(modulWert(aus['anfrage.js']).umschrift, { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss', 'ø': 'o' }, 'die Zeichen aller Sprachen');
  assert.equal(A.sprache('?lang=fr', 'en'), 'de', 'eine unbekannte Sprache fällt auf die Standardsprache');
  // Die Standardsprache wechselt ebenso nur im Verzeichnis.
  m.verzeichnis.standard = 'en';
  assert.match(F.seitenFertigen(m)['empfangen.html'], /<html lang="en" dir="ltr">[\s\S]*Retrieve a shared document<\/h1>/);
});

test('[Teilen·Module] eine Sprache mit dreistelliger Kennung wird gewählt; die Umschrift im Dateinamen kommt aus den Sprachen und ist Pflicht', () => {
  const m = kopie();
  m.sprachen.gsw = Object.assign(JSON.parse(JSON.stringify(m.sprachen.de)), { sprache: 'gsw', gebietsschema: 'gsw-CH' });
  m.verzeichnis.sprachen.push('gsw');
  const { A } = anfrageLaden(F.seitenFertigen(m)['anfrage.js']);
  assert.deepEqual([A.sprache('?lang=gsw', 'de'), A.sprache('', 'gsw-CH'), A.sprache('?lang=en-GB', 'de'), A.sprache('?lang=EN', 'de'), A.sprache('', 'en-US')], ['gsw', 'gsw', 'en', 'en', 'en']);
  assert.equal(A.dateiname('Größe & Co'), 'vivodepot-vorlage-groesse-co.json');
  for (const umschrift of [undefined, { 'ä': 'a/e' }, { 'äö': 'ae' }]) {
    const ohne = kopie(); ohne.sprachen.en.umschrift = umschrift;
    assert.throws(() => F.seitenFertigen(ohne), /umschrift fehlt/, 'Rot-Beweis');
  }
});

test('[Teilen·Module] Marke und Betrieb kommen allein aus ihren Modulen', () => {
  const m = kopie();
  m.marke.name = 'Stadtbank Depot';
  m.betrieb.adressen = { impressum: 'https://stadtbank.example/impressum', datenschutz: 'https://stadtbank.example/datenschutz' };
  m.betrieb.anwendung = { de: 'https://depot.stadtbank.example/' };
  const aus = F.seitenFertigen(m);
  for (const seite of SEITEN) {
    const h = aus[seite + '.html'].replace(/<!--[\s\S]*?-->/g, '');
    assert.doesNotMatch(h, /vivodepot/i, seite);
    assert.match(h, /https:\/\/stadtbank\.example\/impressum/);
    const w = modulWert(aus[seite + '.js']);
    assert.doesNotMatch(JSON.stringify(w), /vivodepot/i, seite);
    assert.equal(w.dateinamen.de.modul, 'stadtbank-depot-modul');
    assert.equal(w.empfaengerAngabe, 'Stadtbank Depot (citizen device)');
  }
});

test('[Teilen·Module] ein weiterer Rechtslink und die Dateinamen einer Sprache entstehen allein durch Module', () => {
  const m = kopie();
  m.betrieb.adressen = { datenschutz: 'https://a.example/d', impressum: 'https://a.example/i', barrierefreiheit: 'https://a.example/b' };
  for (const s of m.verzeichnis.sprachen) Object.assign(m.sprachen[s].gemeinsam, { barrierefreiheit: 'Zugang ' + s, 'link-barrierefreiheit': 'Zugang ' + s });
  m.sprachen.en.umschrift = { 'è': 'e' };
  m.sprachen.en.dateinamen.vorlage = '{name}-modèle';
  const aus = F.seitenFertigen(m);
  assert.match(aus['anfrage.html'], /a\.example\/d"[\s\S]*a\.example\/i"[\s\S]*a\.example\/b" rel="noreferrer noopener">Zugang de<\/a> \(Zugang en\)<\/p>/);
  assert.match(aus['index.html'], /data-adresse="datenschutz"[^\n]*data-adresse="impressum"[^\n]*data-adresse="barrierefreiheit" data-t="barrierefreiheit"><\/a><\/p>/);
  assert.equal(modulWert(aus['anfrage.js']).dateinamen.en.vorlage, 'vivodepot-modele');
});

test('[Teilen·Dateinamen] deutsch wie bisher, englisch in der Sprache der Seite', () => {
  const w = modulWert(F.seitenFertigen()['empfangen.js']).dateinamen;
  assert.deepEqual(w.de, { vorlage: 'vivodepot-vorlage', vorlageOhneNamen: 'vorlage', modul: 'vivodepot-modul', freigabe: 'freigabe', manifest: 'manifest' });
  assert.deepEqual(w.en, { vorlage: 'vivodepot-template', vorlageOhneNamen: 'template', modul: 'vivodepot-module', freigabe: 'share', manifest: 'manifest' });
  const { A } = anfrageLaden(F.seitenFertigen()['anfrage.js']);
  assert.deepEqual([A.dateiname('Sports club', 'en'), A.dateiname('', 'en'), A.dateiname('Größe', 'en')], ['vivodepot-template-sports-club.json', 'vivodepot-template-template.json', 'vivodepot-template-groesse.json']);
});

test('[Teilen·Kern] die Quellen tragen keinen Treffer der Kern-Inventur, kein Stilblatt und keinen eingesetzten Bereich', () => {
  for (const seite of SEITEN) {
    for (const art of ['html', 'js']) assert.deepEqual(K.messenText(lesen(seite + '.' + art), 'share/' + seite + '.' + art), [], seite + '.' + art);
    assert.match(F.moduleLesen().quellen[seite].js, /const SEITEN_MODULE = null;/);
    assert.ok(!fs.existsSync(path.join(WURZEL, 'share', seite + '.css')), 'das Stilblatt entsteht im Fertigungsschritt');
  }
});

test('[Teilen·Kern·Rot-Beweis] ein Satz im Skript, ein Text im Markup und eine Farbe im Skript werden gezählt', () => {
  const html = lesen('anfrage.html'), js = lesen('anfrage.js');
  const zahl = (t, art) => K.messenText(t, 'share/anfrage.' + art).length;
  assert.ok(zahl(js + '\nfunction vcardLesen(a) {\n  return a;\n}\n', 'js') > 0, 'eine Funktion, die ein Format kennt');
  assert.ok(zahl(js + "\nconst satz = 'Die Datei ist zu groß.';\n", 'js') > 0);
  assert.ok(zahl(html.replace('<p data-t="leer-1"></p>', '<p>Diese Seite öffnet einen Link.</p>'), 'html') > 0);
  assert.ok(zahl(js + "\nel.style.color = '#222222';\n", 'js') > 0);
});

test('[Teilen·Kern] die ungefertigte Seite tut nichts und sagt, was fehlt', () => {
  for (const seite of SEITEN) {
    const beruehrt = [];
    const document = new Proxy({}, { get: (_, k) => { beruehrt.push(k); return () => null; } });
    assert.throws(() => vm.runInNewContext(F.moduleLesen().quellen[seite].js, { document, window: {}, location: { hash: '#x' } }), /seiten-module-fehlen/);
    assert.deepEqual(beruehrt, [], seite);
  }
});

test('[Teilen·Fertigen·Aufruf] --ziel schreibt den ganzen Ordner; in den Quellordner schreibt der Schritt nicht', () => {
  const werkzeug = path.join(WURZEL, 'tools', 'lib', 'seiten-fertigen.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'teilen-ziel-'));
  try {
    execFileSync(process.execPath, [werkzeug, '--ziel', path.join(tmp, 'share')], { stdio: 'pipe' });
    for (const [d, inhalt] of Object.entries(F.seitenFertigen())) assert.equal(fs.readFileSync(path.join(tmp, 'share', d), 'utf8'), inhalt, d);
    assert.ok(fs.existsSync(path.join(tmp, 'share', 'austausch', 'bruecke.html')), 'das Übrige geht unverändert mit');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  assert.throws(() => execFileSync(process.execPath, [werkzeug, '--ziel', path.join(WURZEL, 'share')], { stdio: 'pipe' }), (e) => e.status === 1 && /Quellordner/.test(String(e.stderr)));
});

test('[Teilen·Wortlaut] „importieren“ statt „einlesen“ in jeder Sprache, beim Öffnen und nach dem Sprachwechsel gleich', () => {
  const alt = (t) => /einles|eingeles|\blies(t|en)?\b[^.;:]*\bein\b|\blesen\b[^.;:]*\bein\b|\bread(s|ing)?\b[^.;:]*\bin(to)?\b/i.test(t);
  assert.ok(['Daten einlesen', 'und lesen es in Vivodepot ein', 'and read it into Vivodepot'].every(alt), 'Rot-Beweis: die alten Sätze fallen auf');
  const aus = F.seitenFertigen();
  const { sprachen, verzeichnis } = F.moduleLesen();
  for (const s of verzeichnis.sprachen) for (const seite of SEITEN) {
    for (const k of F.kennungen(sprachen[s][seite])) assert.ok(!alt(k.split('.').reduce((o, t) => o[t], sprachen[s][seite])), s + ' ' + seite + '.' + k);
    assert.ok(!('import-hinweis-start' in sprachen[s][seite]), s + ': ein Wortlaut, kein eigener Anfangszustand');
  }
  const markup = /data-t="import-hinweis"[^>]*>([\s\S]*?)<\/p>/.exec(aus['empfangen.html'])[1].replace(/<[^>]+>/g, '');
  assert.equal(markup, modulWert(aus['empfangen.js']).texte.de['import-hinweis']);
  assert.match(markup, /Daten importieren/);
});

/* ── Links in Umlauf ─────────────────────────────────────────────────── */
function anfrageLaden(js) {
  const modul = { exports: {} };
  vm.runInNewContext(js, { module: modul, TextDecoder, TextEncoder, Uint8Array, atob, DecompressionStream, ReadableStream, crypto: globalThis.crypto, setTimeout });
  return { A: modul.exports };
}
function anfrageSeite() {
  const elemente = {};
  const mk = () => ({ hidden: null, textContent: '', attrs: {}, kinder: [], get firstChild() { return this.kinder[0] || null; }, removeChild() { this.kinder.shift(); },
    appendChild(c) { this.kinder.push(c); }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, addEventListener() {} });
  const html = F.seitenFertigen()['anfrage.html'];
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) elemente[m[1]] = mk();
  return { elemente, doc: { documentElement: {}, getElementById: (id) => elemente[id], querySelectorAll: () => [], createElement: mk } };
}

test('[Teilen·Links in Umlauf] #anfrage, #vorlage, #antrag und #modul öffnen weiter, in beiden Sprachen', async () => {
  const { A } = anfrageLaden(F.seitenFertigen()['anfrage.js']);
  const oeffnen = async (hash, suche = '', nav = 'de-DE') => {
    const { elemente, doc } = anfrageSeite(); const ziele = [];
    await A.seiteStarten(doc, { search: suche, hash, replace: (z) => ziele.push(z) }, { language: nav }, null);
    return { e: elemente, ziele, offen: ['leer', 'anfrage', 'vorlage', 'vorlage-kennung', 'pruefung', 'fehler'].filter((k) => elemente[k].hidden === false) };
  };
  const umschlag = b64u({ stelle: 'Kita Regenbogen (erfunden)' });
  for (const [wert, suche, nav, app] of [[umschlag, '', 'de-DE', 'de'], ['z1.' + umschlag, '', 'en-US', 'en'], [umschlag, '?lang=en', 'de', 'en'], [umschlag, '?lang=de', 'en', 'de'], [umschlag, '', 'fr', 'de']]) {
    const r = await oeffnen('#anfrage=' + wert, suche, nav);
    assert.deepEqual(r.ziele, ['https://privat-' + app + '.vivodepot.org/#anfrage=' + wert]);
    assert.deepEqual(r.offen, ['anfrage']);
  }
  const vorlage = { vorlageId: 'erfunden-1', version: 3, dokument: { titel: { de: 'Anmeldung Sportverein', en: 'Sports club form' } }, felder: [{ feldname: 'Vorname', pflicht: true }] };
  const gepackt = zlib.deflateRawSync(Buffer.from(JSON.stringify(vorlage))).toString('base64url');
  let r = await oeffnen('#vorlage=' + gepackt);
  assert.deepEqual(r.offen, ['vorlage']); assert.deepEqual(r.ziele, []);
  assert.equal(r.e['vorlage-name'].textContent, 'Anmeldung Sportverein');
  assert.deepEqual(r.e['vorlage-felder'].kinder.map((k) => k.textContent), ['Vorname (Pflichtangabe)']);
  r = await oeffnen('#vorlage=' + b64u({ vorlageId: 'erfunden-1', version: 3 }));
  assert.equal(r.e['kennung-text'].textContent, 'Dieser Code verweist auf die Vorlage „erfunden-1“ (Fassung 3).');
  assert.equal(A.dateiname('Größe & Co'), 'vivodepot-vorlage-groesse-co.json');
  assert.equal(A.dateiname(''), 'vivodepot-vorlage-vorlage.json');
  for (const [art, kopf, titel] of [['antrag', { antragId: 'A-1', einreichungsArt: 'bereich' }, 'Antrag prüfen'], ['modul', { id: 'M-1', modulTyp: 'bereich' }, 'Modul prüfen']]) {
    r = await oeffnen('#' + art + '=' + b64u(Object.assign(kopf, { sha256: 'a'.repeat(64) })));
    assert.deepEqual(r.offen, ['pruefung']); assert.equal(r.e.titel.textContent, titel);
  }
});

test('[Teilen·Links in Umlauf] ein Freigabe-Link öffnet nackt und hinter der Adresse der Abhol-Seite; der Empfängername bleibt', () => {
  const js = F.seitenFertigen()['empfangen.js'];
  const a = js.indexOf('/* ── base64url → Bytes.'), b = js.indexOf('function istDirektweg(');
  const k = { URL, TextDecoder, Uint8Array, atob, Date, SEITEN_MODULE: modulWert(js) };
  vm.runInNewContext(js.slice(a, b) + '\nthis.linkLesen = linkLesen;', k);
  const nutz = { url: 'https://ablage.example/holen?t=' + 'a'.repeat(32), key: b64u('0'.repeat(32)), flag: 'U', label: 'Erfundener Befund' };
  const shl = 'shlink:/' + b64u(nutz);
  for (const link of [shl, 'https://share.vivodepot.de/empfangen.html#' + shl, 'https://betrachter.example/#' + shl]) {
    assert.deepEqual(JSON.parse(JSON.stringify(k.linkLesen(link).teile)), nutz, link.slice(0, 40));
  }
  assert.equal(k.linkLesen('https://share.vivodepot.de/').fehler, 'praefix');
  assert.equal(modulWert(js).empfaengerAngabe, 'Vivodepot (citizen device)');
  assert.match(js, /if \(location\.hash && location\.hash\.length > 1\) \{\n {2}linkEingabe\.value = decodeURIComponent\(location\.hash\.slice\(1\)\);\n {2}pruefenKnopf\.click\(\);/);
});

test('[Share·Schreibrichtung] die Seiten mit eingesetzten Texten nehmen sie je Sprache aus dem Modul; fehlt sie, wird nichts gebaut', () => {
  const m = F.moduleLesen();
  m.sprachen.en.schreibrichtung = 'rtl';
  const aus = F.seitenFertigen(m);
  for (const [datei, setzt] of [['anfrage.js', 'doc.documentElement.dir = SEITEN_MODULE.schreibrichtung[spr];'], ['empfangen.js', 'document.documentElement.dir = SEITEN_MODULE.schreibrichtung[neu];']]) {
    assert.ok(aus[datei].includes(setzt), datei);
    assert.match(aus[datei], /"schreibrichtung": \{\s*"de": "ltr",\s*"en": "rtl"\s*\}/, datei);
  }
  m.verzeichnis.standard = 'en';
  assert.match(F.seitenFertigen(m)['empfangen.html'], /<html lang="en" dir="rtl">/);
  delete m.sprachen.en.schreibrichtung;
  assert.throws(() => F.seitenFertigen(m), /en\.json: schreibrichtung fehlt/, 'Rot-Beweis');
});
}
