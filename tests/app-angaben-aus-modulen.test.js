'use strict';
/* App-Angaben aus Modulen (22.12.2026): Name, Farben, Icons und Web-Manifest der installierten Anwendung stehen in Modulen
   (modulTyp appAngaben), nicht in den Quelldateien. Gehalten wird:
     1. die Quelldateien tragen leere Plätze, kein Bild und keinen Rückfall;
     2. gefertigt sind Manifeste, Icons und die Firefox-Erweiterung Byte für Byte die, die vorher in den Dateien standen
        (SHA-256 des Stands davor), damit eine installierte Anwendung dieselbe bleibt;
     3. ohne Modul oder mit unvollständigem Modul bricht jeder Bauweg ab;
     4. eine andere Marke, Sprache oder Schreibrichtung entsteht allein durch andere Module. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const A = require('../tools/lib/app-angaben.js');
const N = require('../tools/lib/navicon.js');
const { PRODUKTE, modulDateienFuer, APP_ANGABEN_PFADE } = require('../tools/lib/vier-produkte.js');

const REPO = path.join(__dirname, '..');
// Anwendungen mit eingesetzten Fremdbibliotheken (U2-ADR-536), alles andere wie es liegt.
const lesen = (d) => require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(REPO, d)));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const KERN = lesen('vivodepot.html');
const SEITEN = ['vivodepot-lesen.html', 'vivodepot-studio.html', 'vivodepot-vc-issuer.html', 'vivodepot-schluessel-teilen.html'].filter((d) => fs.existsSync(path.join(REPO, d)));
const zutat = (pfad) => ({ roh: JSON.parse(fs.readFileSync(pfad, 'utf8')), basisname: path.basename(pfad) });
// Das ganze Rezept eines Produkts ohne seine App-Angaben: so ist ein Abbruch einer an den App-Angaben, nicht an einem anderen fehlenden Modul.
const OHNE_ANGABEN = modulDateienFuer(PRODUKTE[0]).filter((p) => !APP_ANGABEN_PFADE.includes(p)).map(zutat);
const bauen = (module, kern = KERN) => P.produktTextErzeugen(kern, { modulauswahl: [],
  vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModule: [...OHNE_ANGABEN, ...module] });
const abWerk = () => APP_ANGABEN_PFADE.map(zutat);
const manifestIn = (html) => Buffer.from(/rel="manifest" href="data:application\/manifest\+json;base64,([^"]+)"/.exec(html)[1], 'base64');
const bildIn = (html, rel) => Buffer.from(N.iconLinksIn(html).find((i) => i.rel === rel).href.split(',')[1], 'base64');
const meta = (html, name) => new RegExp('<meta name="' + name + '" content="([^"]*)">').exec(html)[1];

test('[App-Angaben·Quelle] Kern, Seiten und Manifeste tragen leere Plätze', () => {
  assert.deepEqual(P.appAngabenPlaetze(KERN), { meta: ['apple-mobile-web-app-title', 'application-name', 'theme-color'], manifest: true, navicon: true, adressen: true, wortmarke: true });
  for (const d of ['vivodepot.html', ...SEITEN]) assert.deepEqual(N.iconLinksIn(lesen(d)), [], d);
  for (const d of ['manifest.webmanifest', 'pages/manifest.webmanifest']) assert.equal(P.webManifestLeer(JSON.parse(lesen(d))), true, d);
  const erweiterung = JSON.parse(lesen('firefox-erweiterung/manifest.json'));
  assert.deepEqual([erweiterung.name, erweiterung.short_name, erweiterung.description, erweiterung.browser_specific_settings.gecko.id], ['', '', '', '']);
  assert.deepEqual(erweiterung.icons, {}, 'die Erweiterung nennt kein Icon');
});

test('[App-Angaben·Bytes] gefertigt sind Manifeste und Icons Byte für Byte die bisherigen', () => {
  const text = bauen(abWerk()).text;
  assert.equal(sha(manifestIn(text)), '97facec371a54f1d83673e0f27b4adda75add9b86e43987c77c8b0a1ac1c7170', 'Manifest im Produkt');
  const ICON_180 = 'b7b85fb3659085aef9f2ea300010fe8b707344acb01dd7e5313c63b5b4854a48', ICON_64 = 'c4f2cbe1ef36a2c76e9fb1c5415ceb75cc69ed8ec014080e576185b9e869f10c';
  for (const [was, html] of [['Produkt', text], ...SEITEN.map((d) => [d, A.gefertigtLesen(path.join(REPO, d))])]) {
    assert.equal(sha(bildIn(html, 'apple-touch-icon')), ICON_180, was);
    assert.equal(sha(bildIn(html, 'icon')), ICON_64, was);
    for (const i of N.iconLinksIn(html)) assert.ok(N.cspErlaubtIcon(html, i), was + ': die Inhaltssicherheitsrichtlinie lässt das Icon zu');
  }
  assert.deepEqual(['apple-mobile-web-app-title', 'application-name', 'theme-color'].map((n) => meta(text, n)), ['Vivodepot', 'Vivodepot', '#5C7548']);
  assert.equal(sha(A.gefertigtLesen(path.join(REPO, 'manifest.webmanifest'))), '23d1227eadb705b989ed8dfbb2477050929468923eec171dfd932d6e33faeacd');
  assert.equal(sha(A.gefertigtLesen(path.join(REPO, 'pages/manifest.webmanifest'))), '1f399230754d752a0e4332d18f646794fb9ad709535618ff25734ed5dddf2a9f');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'app-angaben-'));
  try {
    A.erweiterungSchreiben(ordner);
    assert.equal(sha(fs.readFileSync(path.join(ordner, 'manifest.json'))), '72ec17ba022b72ff589138ba8f2fd3fe6baeb3d8c68b182dfca074a61925649a');
    assert.equal(sha(fs.readFileSync(path.join(ordner, 'icons', 'icon.png'))), '0303380edd76674b8eea38860294c8e3a1cc1f917c78b89579f38e34e4dd7e93');
    assert.deepEqual(fs.readFileSync(path.join(ordner, 'background.js')), fs.readFileSync(path.join(REPO, 'firefox-erweiterung', 'background.js')));
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[App-Angaben·Rezept] jedes Produkt führt beide Module; der Name ist der des Markenmoduls', () => {
  for (const p of PRODUKTE) for (const pfad of APP_ANGABEN_PFADE) assert.ok(modulDateienFuer(p).includes(pfad), p.slug + ' ohne ' + path.basename(pfad));
  assert.equal(A.angabenAbWerk().name, JSON.parse(lesen('tools/marken/vivodepot-marke.json')).name);
});

test('[App-Angaben·Rot-Beweis] ohne Modul oder mit unvollständigem Modul geht nichts hinaus', () => {
  assert.throws(() => bauen([]), /Kein Modul „appAngaben" im Rezept/);
  const [marke, sprache] = abWerk();
  assert.throws(() => bauen([marke]), /unvollständig oder ungültig: beschreibung, sprache, richtung/);
  assert.throws(() => bauen([sprache]), /unvollständig oder ungültig: name, kurzname, themenfarbe, hintergrundfarbe, bilder\.64/);
  assert.throws(() => bauen([marke, sprache, sprache]), /zwei Quellen/);
  const mit = (feld, wert) => bauen([{ ...marke, roh: { ...marke.roh, [feld]: wert } }, sprache]);
  assert.throws(() => mit('themenfarbe', 'red"><script>'), /ungültig: themenfarbe/);
  assert.throws(() => mit('bilder', { ...marke.roh.bilder, 180: 'PHN2Zy8+' }), /ungültig: bilder\.180/);
  assert.throws(() => P.leseTextErzeugen(lesen('vivodepot-lesen.html'), { unsignierteModule: OHNE_ANGABEN }), /Kein Modul „appAngaben"/);
  const leer = fs.mkdtempSync(path.join(os.tmpdir(), 'app-angaben-leer-'));
  try {
    for (const d of [...SEITEN, 'manifest.webmanifest']) assert.throws(() => A.gefertigtLesen(path.join(REPO, d), { toolsOrdner: leer }), /fehlt in/, d);
    assert.throws(() => A.erweiterungSchreiben(path.join(leer, 'x'), { toolsOrdner: leer }), /fehlt in/);
    assert.equal(fs.existsSync(path.join(leer, 'x')), false, 'nichts halb geschrieben');
  } finally { fs.rmSync(leer, { recursive: true, force: true }); }
});

test('[App-Angaben·Modul] andere Marke, Sprache und Schreibrichtung allein durch Module, sicher eingesetzt', () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
  const marke = { basisname: 'zork.json', roh: { modulTyp: 'appAngaben', id: 'zork', name: 'Zork "&" <Quax>', kurzname: 'Zork', wortmarke: ['Zork & Co'], themenfarbe: '#123456', hintergrundfarbe: '#abcdef',
    erweiterungKennung: 'x@zork.example', bilder: { 64: png, 180: png, 192: png, 512: png } } };
  const sprache = { basisname: 'xx.json', roh: { modulTyp: 'appAngaben', id: 'xx', sprache: 'ar', richtung: 'rtl', beschreibung: 'وصف', erweiterung: { name: '{marke} A', kurzname: 'B', beschreibung: 'C' } } };
  const text = bauen([marke, sprache]).text;
  assert.equal(meta(text, 'application-name'), 'Zork &quot;&amp;&quot; &lt;Quax&gt;');
  assert.equal(meta(text, 'theme-color'), '#123456');
  assert.ok(text.includes('<span class="logo-wort" data-ab-werk-wortmarke><span class="lw-vivo">Zork &amp; Co</span></span>'), 'eine Marke in einem Stück');
  const m = JSON.parse(manifestIn(text).toString('utf8'));
  assert.deepEqual([m.name, m.lang, m.dir, m.description, m.start_url, m.icons.length], ['Zork "&" <Quax>', 'ar', 'rtl', 'وصف', 'vivodepot.html', 2]);
  assert.ok(!text.includes(abWerk()[0].roh.bilder['64']), 'kein Bild von Vivodepot');
  const module = [marke.roh, sprache.roh];
  assert.equal(JSON.parse(A.webManifestFertigen(lesen('manifest.webmanifest'), { module })).theme_color, '#123456');
  const erweiterung = JSON.parse(A.erweiterungFertigen(lesen('firefox-erweiterung/manifest.json'), { module }));
  assert.equal(erweiterung.name, 'Zork "&" <Quax> A');
  assert.deepEqual(erweiterung.icons, { 16: 'icons/icon.png', 32: 'icons/icon.png', 48: 'icons/icon.png', 128: 'icons/icon.png' });
  assert.throws(() => A.erweiterungFertigen(lesen('firefox-erweiterung/manifest.json').replace('"icons": {}', '"icons": { }'), { module }), /icons steht/);
});

test('[App-Angaben·Bestand] eine Datei ohne leeren Platz bleibt Byte für Byte gleich, auch ohne Modul', () => {
  const gefuellt = P._appAngabenAufText(KERN, A.angabenModule(), 'vivodepot.html');
  assert.equal(P._appAngabenAufText(gefuellt, [], 'vivodepot.html'), gefuellt);
  assert.equal(A.plaetzeLeeren(gefuellt), KERN, 'und lässt sich auf die leeren Plätze zurückführen');
  const leer = fs.mkdtempSync(path.join(os.tmpdir(), 'app-angaben-ohne-modul-'));
  const nirgends = { toolsOrdner: path.join(leer, 'gibt-es-nicht') };
  try { for (const d of [...SEITEN, 'manifest.webmanifest']) { const f = A.gefertigtLesen(path.join(REPO, d)); assert.equal(A.fertigText(f, d, nirgends), f, d); } }
  finally { fs.rmSync(leer, { recursive: true, force: true }); }
});

test('[App-Angaben·Wortmarke] die Stücke stehen im Markup und im Skript des Produkts; ohne gültige Angabe wird nicht gebaut', () => {
  const [marke, sprache] = abWerk();
  const text = bauen([marke, sprache]).text;
  assert.ok(text.includes('<span class="logo-wort" data-ab-werk-wortmarke><span class="lw-vivo">VIVO</span><span class="lw-depot">DEPOT</span></span>'));
  assert.ok(text.includes('\nconst WORTMARKE = ["VIVO","DEPOT"];\n'));
  for (const falsch of [undefined, [], '', ['VIVO', 'DEPOT', 'X'], ['VIVO', ''], ['<b>'], ['A"B'], [1]]) {
    assert.throws(() => bauen([{ ...marke, roh: { ...marke.roh, wortmarke: falsch } }, sprache]), /ungültig: wortmarke/, JSON.stringify(falsch));
  }
});

/* Impressum und Datenschutzerklärung am Herkunftsort (23.12.2026): der Kern trägt keine Adresse, der Bau setzt sie aus dem Modul der
   Urheberin ein, auch unter fremder Marke; ohne Angabe zeigt die App keinen Link. */
const adressenIn = (html) => JSON.parse(/const HERKUNFTSORT_ADRESSEN = ([^\n]*);\n/.exec(html)[1]);

test('[Herkunftsort-Adressen] Kern und Lese-App tragen keine Adresse; der Bau setzt sie aus dem Modul ein', () => {
  const marke = JSON.parse(lesen('tools/marken/vivodepot-app-angaben-modul.json'));
  const soll = { impressum: marke.impressum, datenschutz: marke.datenschutz, sourceCode: marke.sourceCode, namespace: marke.namespace };
  for (const d of ['vivodepot.html', 'vivodepot-lesen.html']) {
    assert.equal(adressenIn(lesen(d)), null, d);
    assert.doesNotMatch(lesen(d), /vivodepot\.de\/(?:impressum|datenschutz)\.html|'https:\/\/github\.com\/vivodepot/, d);
  }
  assert.deepEqual(adressenIn(bauen(abWerk()).text), soll);
  const lese = A.gefertigtLesen(path.join(REPO, 'vivodepot-lesen.html'));
  assert.deepEqual(adressenIn(lese), soll);
  assert.equal(require('../tools/lib/csp-nach-bau.js').cspNachBau(lese), lese, 'die CSP der gefertigten Lese-App folgt dem gefüllten Skript');
});

test('[Herkunftsort-Adressen] ohne Angabe im Modul steht kein Link am Herkunftsort, in Kern und Lese-App', () => {
  const LINK = /herkunft-(?:impressum|datenschutz)-link/;
  const { ladeKern } = require('./load-kern.js');
  const { ladeLesen } = require('./load-lesen.js');
  assert.match(ladeKern().V.herkunftsortHTML(), LINK, 'Kontrolle: mit Angabe steht der Link');
  assert.match(ladeLesen().V.herkunftsortHTML(), LINK, 'Kontrolle: mit Angabe steht der Link');
  for (const html of [ladeKern({ blank: true }).V.herkunftsortHTML(), ladeLesen({ html: lesen('vivodepot-lesen.html') }).V.herkunftsortHTML()]) {
    assert.match(html, /data-herkunftsort="1"/);
    assert.doesNotMatch(html, LINK);
  }
});

test('[Herkunftsort-Adressen·Rot-Beweis] nur aus dem Modul der Urheberin, ganz und nur https', () => {
  const [marke, sprache] = abWerk();
  const mit = (aenderung) => bauen([{ ...marke, roh: { ...marke.roh, ...aenderung } }, sprache]);
  assert.throws(() => mit({ herkunft: 'partner' }), /nur aus dem Modul der Urheberin/);
  assert.throws(() => mit({ impressum: "javascript:alert(1)//" }), /ungültig: impressum/);
  assert.throws(() => mit({ datenschutz: { de: marke.roh.datenschutz.de } }), /ungültig: datenschutz/);
  assert.throws(() => mit({ sourceCode: 'http://example.org/x' }), /ungültig: sourceCode/);
  assert.throws(() => mit({ namespace: 'urn:.*' }), /ungültig: namespace/);
  const { impressum, datenschutz, sourceCode, namespace, ...ohne } = marke.roh;
  assert.equal(adressenIn(bauen([{ ...marke, roh: ohne }, sprache]).text), null, 'ohne Angabe bleibt die Region leer');
});

test('[Herkunftsort-Adressen·Fremde Marke] ein Rezept mit eigenen App-Angaben behält Impressum und Datenschutz der Urheberin', () => {
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'herkunftsort-adressen-'));
  try {
    const { impressum, datenschutz, sourceCode, namespace, herkunft, ...roh } = JSON.parse(lesen('tools/marken/vivodepot-app-angaben-modul.json'));
    const eigene = path.join(ordner, 'zork-app-angaben-modul.json');
    fs.writeFileSync(eigene, JSON.stringify({ ...roh, id: 'zork', name: 'Zork' }));
    const p = PRODUKTE.find((x) => x.slug === 'privat-de');
    const dateien = modulDateienFuer(p).map((d) => (d === APP_ANGABEN_PFADE[0] ? eigene : d));
    const aus = konfektionieren({ ziel: ordner, slug: 'privat-de', modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModulDateien: dateien });
    const text = fs.readFileSync(path.join(aus.ordner, 'vivodepot.html'), 'utf8');
    assert.equal(meta(text, 'application-name'), 'Zork');
    assert.deepEqual(adressenIn(text), { impressum, datenschutz, sourceCode, namespace });
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
