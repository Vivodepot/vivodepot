'use strict';
/* Ab Werk über das Release-Manifest (Entscheidung 17.12.2026, eigene Signatur; 19.12.2026 eine Abfrage je Release). Ein Rezept-Modul
   gilt ab Werk auch ohne Eintrag in der eingefrorenen Fingerabdruck-Liste, wenn sein Fingerabdruck in einem Manifest steht, das
   nachgerechnet gilt: Kopf-typ vivodepot-manifest+jws, Zeichnerin die eigene Ausgabestelle direkt unter dem Anker, nicht widerrufen,
   abgelaufen nur bei Signatur vor dem Ablauf, Nutzlast-typ und version, passendes Fach. Voll ab Werk („laufend“) macht nur das
   Manifest des eigenen Platzes; ein Manifest aus der Mitschrift der Datei belegt eine früher ausgelieferte Fassung („früher“), für die
   die Rücknahme-Liste gilt. Kern und Lese-App urteilen über dieselben Fälle gleich. Jede Bedingung hat ihren Rot-Beweis: eine Kopie der HTML ohne genau diese Bedingung kippt das Urteil. Schlüssel,
   Anker, Manifeste und Module sind Wegwerf-Stoff dieser Probe. */
const { test, after } = require('node:test');
/* Wegwerf-Verzeichnisse dieser Datei: gesammelt und nach dem Lauf geräumt. */
const _WEGWERF = [];
function _wegwerf() { const d = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'abwerk-manifest-')); _WEGWERF.push(d); return d; }
after(() => { for (const d of _WEGWERF) require('node:fs').rmSync(d, { recursive: true, force: true }); });
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
const { testManifest } = require('./helfer/release-manifest-test.js');

const KERN_PATH = path.join(__dirname, '..', 'vivodepot.html');
const KERN_HTML = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(KERN_PATH);
const LESEN_HTML = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(LESEN_PATH);

const ANKER_PRIV = Object.freeze({
  kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519',
  d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  key_ops: ['sign'], ext: true,
});
const JETZT = '2026-12-19T12:00:00Z';
const OPTS = Object.freeze({ ankerJwk: Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: ANKER_PRIV.x }), jetzt: JETZT });
const TYP = 'vivodepot-manifest+jws';
// Ein Sprachmodul, dessen Fingerabdruck auf keiner Liste steht (erfundene Sprache und Texte).
const MODUL = Object.freeze({ modulTyp: 'textsatz', kennung: 'probe-rezeptmodul', sprache: 'hu', moduleVersion: 3, texte: { 'identity.givenName.label': 'Keresztnév' } });

async function paar() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
}
// `rolle` null: ein Zertifikat ohne das Feld (Übergang).
function zert(anbieterId, anbieterTyp, publicKeyJwk, ende, rolle = 'rezept') {
  return {
    '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
    issuer: 'did:web:vivodepot.de', issuanceDate: '2026-01-01T00:00:00Z', expirationDate: ende || '2027-06-01T00:00:00Z',
    credentialSubject: Object.assign({ anbieterId, anbieterTyp, anbieterName: anbieterId, publicKeyJwk }, rolle === null ? {} : { rolle }),
  };
}
const signieren = async (V, nutzlast, jwk, typ) => V._signJWS(nutzlast, await V._jwsImportSignKey(jwk), typ ? { typ } : {});

/* Ein Manifest wie aus der Auslieferung: die eigene Ausgabestelle, direkt unter dem Anker, zeichnet die Liste der Fingerabdrücke.
   `art` verändert genau eine Sache. */
async function manifest(S, art) {
  const k = await paar();
  let zertifikatJws;
  if (art.unterTreuhand) {
    const zw = await paar();
    await signieren(S, zert('vivodepot-ausgabestelle', S.AUSGABESTELLE_ANBIETERTYP, zw.pub), ANKER_PRIV);
    zertifikatJws = await signieren(S, zert('vivodepot-ausgabestelle', S.AUSGABESTELLE_ANBIETERTYP, k.pub), zw.priv);
  } else {
    zertifikatJws = await signieren(S, zert(art.zeichnerinId || 'vivodepot-ausgabestelle', art.zeichnerinTyp || S.AUSGABESTELLE_ANBIETERTYP, k.pub, art.zertEnde, art.rolle),
      art.fremderAnker ? (await paar()).priv : ANKER_PRIV);
  }
  const fp = await S._modulRezeptFingerabdruck(art.modulImManifest || MODUL);
  const nutzlast = Object.assign({ typ: 'vivodepot-release-manifest', version: 1, fassung: 'v1095', kerne: { kern: 'a'.repeat(64), lesen: 'b'.repeat(64), studio: 'c'.repeat(64) },
    module: [fp], erstellt: art.erstellt || '2026-11-20T00:00:00Z' }, art.nutzlast || {});
  let manifestJws = await signieren(S, nutzlast, k.priv, art.typ === undefined ? TYP : art.typ);
  if (art.nachtraeglich) {   // Nutzlast nach dem Signieren geändert, Kopf und Signatur unverändert
    const teile = manifestJws.split('.');
    teile[1] = Buffer.from(JSON.stringify(Object.assign({}, nutzlast, { module: [fp, await S._modulRezeptFingerabdruck(art.nachtraeglich)] })), 'utf8').toString('base64url');
    manifestJws = teile.join('.');
  }
  return { eintrag: { manifestJws, zertifikatJws }, k };
}

const REZEPTE = 'vivodepot/ausgabestelle-rezept';   // die Kennung im Zertifikat, mit dem die Auslieferung zeichnet
/* Die Fälle (geteilt von Kern und Lese-App). `ort`: Mitschrift (Standard) oder eigener Platz; `fach`: das Fach des Moduls.
   `erwartet`: 'laufend' (voll ab Werk), 'frueher' (Herkunft ab Werk, Rücknahme gilt) oder null (nicht ab Werk). */
const FAELLE = {
  'M1 Modul im gültigen Manifest der Mitschrift, nicht auf der Liste': { erwartet: 'frueher', art: {} },
  'M1 Modul im gültigen Manifest des eigenen Platzes': { erwartet: 'laufend', art: {}, ort: 'platz' },
  'M1 Modul im Manifest des eigenen Platzes, dieselbe Zeile auch in der Mitschrift': { erwartet: 'laufend', art: {}, ort: 'beide' },
  'M2 Manifest ohne typ': { erwartet: null, art: { typ: null } },
  'M2 Manifest mit dem typ eines Modul-Belegs': { erwartet: null, art: { typ: 'vivodepot-modul+jws' } },
  'M2 Manifest mit dem typ eines Zertifikats': { erwartet: null, art: { typ: 'vc+jwt' } },
  'M2 Nutzlast eines anderen Dokuments': { erwartet: null, art: { nutzlast: { typ: 'vivodepot-rezept' } } },
  'M2 Nutzlast in einer unbekannten version': { erwartet: null, art: { nutzlast: { version: 2 } } },
  'M3 Zeichnerin vivodepot/kaufbeleg': { erwartet: null, art: { zeichnerinTyp: 'vivodepot/kaufbeleg' } },
  'M3 Zeichnerin eine fremde Ausgabestelle': { erwartet: null, art: { zeichnerinId: 'fremde-ausgabestelle' } },
  'M3 Zeichnerin ein Blatt unter der Treuhand': { erwartet: null, art: { unterTreuhand: true } },
  'M3 Zertifikat mit der Rolle fassung': { erwartet: null, art: { rolle: 'fassung' }, ort: 'platz' },
  'M3 Zertifikat ohne Rolle, Schlüssel nicht im Übergang': { erwartet: null, art: { rolle: null }, ort: 'platz' },
  'M3 Zertifikat ohne Rolle, Schlüssel im Übergang': { erwartet: 'laufend', art: { rolle: null }, ort: 'platz', uebergang: true },
  'M3 Zertifikat mit der Rolle fassung, Schlüssel im Übergang': { erwartet: null, art: { rolle: 'fassung' }, ort: 'platz', uebergang: true },
  'M3 Zeichnerin die Ausgabestelle für Rezepte': { erwartet: 'laufend', art: { zeichnerinId: REZEPTE }, ort: 'platz' },
  'M3 Ausgabestelle für Rezepte mit der Rolle fassung': { erwartet: null, art: { zeichnerinId: REZEPTE, rolle: 'fassung' }, ort: 'platz' },
  'M3 Ausgabestelle für Rezepte ohne Rolle, Schlüssel im Übergang': { erwartet: null, art: { zeichnerinId: REZEPTE, rolle: null }, ort: 'platz', uebergang: true },
  'M3 Zertifikat unter einem fremden Anker': { erwartet: null, art: { fremderAnker: true }, ort: 'platz' },
  'M4 Zeichnerin widerrufen': { erwartet: null, art: {}, widerruf: true },
  'M4 Zeichnerin widerrufen trotz Bestandsvermerk': { erwartet: null, art: {}, widerruf: true, bestandsvermerk: true },
  'M4b Zertifikat abgelaufen, Manifest vor dem Ablauf erstellt': { erwartet: 'frueher', art: { zertEnde: '2026-12-01T00:00:00Z', erstellt: '2026-11-20T00:00:00Z' } },
  'M4b Zertifikat abgelaufen, Manifest nach dem Ablauf erstellt': { erwartet: null, art: { zertEnde: '2026-12-01T00:00:00Z', erstellt: '2026-12-05T00:00:00Z' } },
  'M5 Modul nach dem Manifest verändert (kennung)': { erwartet: null, art: {}, modul: () => Object.assign({}, MODUL, { kennung: 'andere-kennung' }) },
  'M5 Modul nach dem Manifest verändert (Inhalt)': { erwartet: null, art: {}, modul: () => Object.assign({}, MODUL, { texte: { 'identity.givenName.label': 'Anders' } }) },
  'M5 Abdruck nach dem Signieren in das Manifest gesetzt': { erwartet: null, ort: 'platz', art: { modulImManifest: Object.assign({}, MODUL, { kennung: 'x' }), nachtraeglich: MODUL } },
  'M5 Modul trägt zusätzlich einen eigenen Schlüssel __proto__': { erwartet: null, art: {}, ort: 'platz',
    modul: () => JSON.parse(JSON.stringify(MODUL).replace(/^\{/, '{"__proto__":{"regeln":{"waehrung":"USD"}},')) },
  'M5 Felder behaupten ab Werk, das Manifest nennt anderes': { erwartet: null, art: { modulImManifest: Object.assign({}, MODUL, { kennung: 'x' }) }, modul: () => Object.assign({}, MODUL, { abWerk: true, pruefstufe: 'intern' }) },
  'Fach passt nicht zum modulTyp': { erwartet: null, art: {}, fach: 'rechtsraumModule' },
  'M7 Eintrag unlesbar': { erwartet: null, art: {}, eintrag: () => ({ manifestJws: '%%%', zertifikatJws: '%%%' }) },
};

// Gezeichnet wird immer mit dem Kern (die Lese-App signiert nicht); geurteilt von der App, die prüft.
async function fallDepot(fall) {
  const S = ladeKern().V;
  const { eintrag: e0, k } = await manifest(S, fall.art);
  const eintrag = fall.eintrag ? fall.eintrag() : e0;
  const modul = fall.modul ? fall.modul() : Object.assign({}, MODUL);
  const d = { [fall.fach || 'textsatzModule']: [modul] };
  const o = Object.assign({}, OPTS, { releaseManifestPlatz: null });
  if (fall.ort) o.releaseManifestPlatz = eintrag;
  if (fall.ort !== 'platz') d.releaseManifeste = [eintrag];
  if (fall.uebergang) o.uebergangAusgabestellen = [await S._jwkThumbprint(k.pub)];
  if (fall.widerruf) o.widerrufsListe = [await S._jwkThumbprint(k.pub)];
  if (fall.bestandsvermerk) o.pruefvermerkBestand = ['x:' + await S._jwkThumbprint(k.pub)];
  return { d, modul, o, eintrag };
}
async function urteilKern(fall, htmlPfad) {
  const { V } = ladeKern(htmlPfad ? { htmlPfad } : undefined);
  const { d, modul, o } = await fallDepot(fall);
  await V._depotModuleAbWerkPruefen(d, true, o);
  return V._abWerkGleich(modul) ? 'laufend' : V._abWerkHerkunft(modul) ? 'frueher' : null;
}
async function urteilLesen(fall, html) {
  const { V } = ladeLesen(html ? { html } : undefined);
  const { d, modul, o } = await fallDepot(fall);
  await V._depotModuleAbWerkPruefenLesen(d, o);
  return V._abWerkGleichLesen(modul) ? 'laufend' : V._abWerkHerkunftLesen(modul) ? 'frueher' : null;
}

for (const [name, fall] of Object.entries(FAELLE)) {
  test('[AbWerk·Manifest] ' + name + ' — Kern und Lese-App urteilen gleich', async () => {
    assert.equal(await urteilKern(fall), fall.erwartet, 'Kern');
    assert.equal(await urteilLesen(fall), fall.erwartet, 'Lese-App');
  });
}

/* Das Fach gilt auch für die Liste der früher ausgelieferten Fassungen (26.12.2026): Ein ausgeliefertes Modul, das in einem fremden Fach
   liegt, ist dort nicht ab Werk; es wartet wie jedes mitgereiste Modul auf die Wahl der Person. Rot-Beweis: ohne die Bedingung gilt es. */
test('[AbWerk·Liste·Fach] ein Modul der früheren Fassungen gilt nur in seinem Fach, in Kern und Lese-App', async () => {
  const fp = (await ladeKern().V._modulRezeptFingerabdruck(Object.assign({}, MODUL))).replace(/^sha256:/, '');
  const mitListe = (html, konstante) => {
    const kopf = 'const ' + konstante + ' = new Set([\n';
    assert.equal(html.split(kopf).length, 2, 'Vorbedingung: die Region steht genau einmal (' + konstante + ')');
    return html.replace(kopf, kopf + '  "sha256:' + fp + '",\n');
  };
  const ohneFach = (html) => mutiert(html, [['else if (fachPasst(m) && (_fingerabdruckBekannt(', 'else if ((_fingerabdruckBekannt(']]);
  const kern = mitListe(KERN_HTML, 'ABWERK_FRUEHERE_FASSUNGEN_KERN');
  const lesen = mitListe(LESEN_HTML, 'ABWERK_FRUEHERE_FASSUNGEN_LESEN');
  const urteile = async (kernHtml, lesenHtml, depot) => {
    const htmlPfad = path.join(_wegwerf(), 'vivodepot.html');
    fs.writeFileSync(htmlPfad, kernHtml);
    const K = ladeKern({ htmlPfad }).V, L = ladeLesen({ html: lesenHtml }).V;
    const mk = Object.assign({}, MODUL), ml = Object.assign({}, MODUL);
    await K._depotModuleAbWerkPruefen(depot(mk), true, OPTS);
    await L._depotModuleAbWerkPruefenLesen(depot(ml), OPTS);
    return [K._abWerkHerkunft(mk), L._abWerkHerkunftLesen(ml)];
  };
  const imFach = (m) => ({ textsatzModule: [m] }), inMitschrift = (m) => ({ abWerkMitschrift: { sprache: m } });
  assert.deepEqual(await urteile(KERN_HTML, LESEN_HTML, imFach), [false, false], 'ohne Eintrag in der Liste nicht ab Werk');
  assert.deepEqual(await urteile(kern, lesen, imFach), [true, true], 'im eigenen Fach ab Werk');
  assert.deepEqual(await urteile(kern, lesen, inMitschrift), [true, true], 'in der Mitschrift ab Werk');
  for (const slot of ['rechtsraumModule', 'brandingModule', 'logikModule']) {
    const fremd = (m) => ({ [slot]: [m] });
    assert.deepEqual(await urteile(kern, lesen, fremd), [false, false], slot + ': im fremden Fach nicht');
    assert.deepEqual(await urteile(ohneFach(kern), ohneFach(lesen), fremd), [true, true], slot + ': ohne die Bedingung gälte es');
  }
});

test('[AbWerk·Manifest] M6 Altdatei ohne Manifest: ein Modul auf der eingefrorenen Liste bleibt ab Werk', async () => {
  /* Kein Modul von heute: Dessen Abdruck fehlt in der eingefrorenen Liste, sobald sich ein Text ändert. Der Abdruck des erfundenen Moduls
     steht darum in einer Probe-Kopie der Region; ohne ihn (Rot-Beweis) ist dasselbe Modul nicht ab Werk. */
  const fp = await ladeKern().V._modulRezeptFingerabdruck(Object.assign({}, MODUL));
  const mitAbdruck = (html, konstante) => {
    const kopf = 'const ' + konstante + ' = new Set([\n';
    assert.equal(html.split(kopf).length, 2, 'Vorbedingung: die Region steht genau einmal (' + konstante + ')');
    return html.replace(kopf, kopf + '  "sha256:' + fp.replace(/^sha256:/, '') + '",\n');
  };
  const kernPfad = path.join(_wegwerf(), 'vivodepot.html');
  fs.writeFileSync(kernPfad, mitAbdruck(KERN_HTML, 'REZEPT_FINGERABDRUECKE_KERN'));
  const lesenHtml = mitAbdruck(LESEN_HTML, 'REZEPT_FINGERABDRUECKE_LESEN');
  for (const [mit, kern, lesen] of [[true, { htmlPfad: kernPfad }, { html: lesenHtml }], [false, undefined, undefined]]) {
    const dk = { textsatzModule: [Object.assign({}, MODUL)] };
    const { V } = ladeKern(kern);
    await V._depotModuleAbWerkPruefen(dk, true, OPTS);
    assert.equal(V._abWerkGleich(dk.textsatzModule[0]), mit, 'Kern, Abdruck in der Liste: ' + mit);
    const dl = { textsatzModule: [Object.assign({}, MODUL)] };
    const L = ladeLesen(lesen).V;
    await L._depotModuleAbWerkPruefenLesen(dl, OPTS);
    assert.equal(L._abWerkGleichLesen(dl.textsatzModule[0]), mit, 'Lese-App, Abdruck in der Liste: ' + mit);
  }
});

test('[AbWerk·Manifest] M7 ein Fehler in der Nachprüfung stoppt das Öffnen nie', async () => {
  const { V } = ladeKern();
  const d = { textsatzModule: [Object.assign({}, MODUL)], releaseManifeste: [{ manifestJws: 'eyJ0eXAiOiJ2aXZvZGVwb3QtbWFuaWZlc3QrandzIn0.e30.AA', zertifikatJws: 'x.y.z' }, 7, null] };
  await assert.doesNotReject(V._depotModuleAbWerkPruefen(d, true, OPTS));
  assert.equal(V._abWerkHerkunft(d.textsatzModule[0]), false);
});

test('[AbWerk·Manifest] Mitschrift: das Öffnen behält nur gültige Manifeste, den eigenen Platz eingeschlossen, ohne Doppel', async () => {
  const S = ladeKern().V;
  const gut = (await manifest(S, {})).eintrag;
  const platz = (await manifest(S, {})).eintrag;
  const schlecht = (await manifest(S, { typ: 'vc+jwt' })).eintrag;
  const { V } = ladeKern();
  const d = { textsatzModule: [], releaseManifeste: [gut, schlecht, gut, Object.assign({ fremd: 1 }, gut)] };
  await V._depotModuleAbWerkPruefen(d, true, Object.assign({}, OPTS, { releaseManifestPlatz: platz }));
  assert.deepEqual(d.releaseManifeste.map((e) => e.manifestJws), [platz.manifestJws, gut.manifestJws]);
  assert.deepEqual(Object.keys(d.releaseManifeste[1]).sort(), ['manifestJws', 'zertifikatJws'], 'nur die zwei Zeichenketten');
});

test('[AbWerk·Manifest] ein Import übernimmt keine Manifeste, ein Export trägt sie (öffentliche Prüfsummen)', () => {
  const { V } = ladeKern();
  assert.ok(V.VOLLIMPORT_DRAUSSEN_SCHLUESSEL.includes('releaseManifeste'));
  assert.ok(V.VOLLEXPORT_STRUKTURELL_SCHLUESSEL.includes('releaseManifeste'));
  assert.equal((KERN_HTML.match(/<script type="application\/json" id="vd-release-manifest"><\/script>/g) || []).length, 1, 'Kern: genau ein leerer Platz');
  assert.equal((LESEN_HTML.match(/<script type="application\/json" id="vd-release-manifest"><\/script>/g) || []).length, 1, 'Lese-App: genau ein leerer Platz');
});

/* abWerkModule: was die Datei selbst ab Werk mitbringt, nur über das Manifest des eigenen Platzes oder die eingefrorene Liste. */
for (const [app, laden] of [['Kern', () => ladeKern().V], ['Lese-App', () => ladeLesen().V]]) {
  test('[AbWerk·Manifest·Module] ' + app + ': abWerkModule gibt nur Module aus dem geprüften Manifest, eingefroren und sortiert; fail closed', async () => {
    const S = ladeKern().V;
    const { eintrag } = await manifest(S, {});
    const V = laden();
    assert.equal(V.abWerkModule('textsatz').length, 0, 'vor abWerkBereit leer');
    const fremd = Object.assign({}, MODUL, { kennung: 'nicht-im-manifest' });
    const quelle = [fremd, Object.assign({}, MODUL)];
    assert.equal(await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: eintrag, abWerkModulQuelle: quelle })), true);
    const l = V.abWerkModule('textsatz');
    assert.equal(l.length, 1);
    assert.equal(l[0].kennung, MODUL.kennung);
    assert.ok(Object.isFrozen(l[0]) && Object.isFrozen(l[0].texte), 'tief eingefroren');
    const schlecht = (await manifest(S, { typ: 'vc+jwt' })).eintrag;
    await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: schlecht, abWerkModulQuelle: quelle }));
    assert.equal(V.abWerkModule('textsatz').length, 0, 'Rot-Beweis: ungültiges Manifest → nichts');
    await V.abWerkBereit(Object.assign({}, OPTS, { releaseManifestPlatz: null, abWerkModulQuelle: quelle }));
    assert.equal(V.abWerkModule('textsatz').length, 0, 'ohne Platz: nur die eingefrorene Liste');
  });
}

/* Der Kern schreibt auch Module ohne Einlass-Fach in die Mitschrift (Dokument-Modul, Rechtsraum-Text, Standard-Vorlage). Geändert gelten sie allein
   über das Manifest; ohne diesen Weg meldete die Lese-App ein ausgeliefertes Modul als Erweiterung unbekannter Herkunft. */
const OHNE_EINLASSFACH = { dokumentModule: 'dokumentModul', rechtsraumModule: 'rechtsraumTextsatz', standardVorlagen: 'standardVorlage' };
const APPS_OHNE_FACH = {
  Kern: { html: KERN_HTML, laden: (html) => { if (!html) return ladeKern().V; const pfad = path.join(_wegwerf(), 'vivodepot.html'); fs.writeFileSync(pfad, html); return ladeKern({ htmlPfad: pfad }).V; },
    pruefen: (V, d, o) => V._depotModuleAbWerkPruefen(d, true, o), gleich: (V, m) => V._abWerkGleich(m), ohneWeg: [[' : mitschriftFach.has(m); };', ' : false; };']] },
  'Lese-App': { html: LESEN_HTML, laden: (html) => ladeLesen(html ? { html } : undefined).V,
    pruefen: (V, d, o) => V._depotModuleAbWerkPruefenLesen(d, o), gleich: (V, m) => V._abWerkGleichLesen(m), ohneWeg: [[' || mitschriftFach.has(m)));', '));']] },
};
for (const [app, A] of Object.entries(APPS_OHNE_FACH)) {
  test('[AbWerk·Manifest·Mitschrift ohne Einlass-Fach] ' + app + ': gezeichnet gilt je Fach genau ein Typ, in jedem anderen Fach und ohne Manifest keiner', async () => {
    const S = ladeKern().V, V = A.laden(), alt = A.laden(mutiert(A.html, A.ohneWeg));
    for (const [fach, modulTyp] of Object.entries(OHNE_EINLASSFACH)) {
      const modul = { modulTyp, kennung: 'probe-ohne-fach', moduleVersion: 1, titel: 'Probe' };
      const { eintrag } = await manifest(S, { modulImManifest: modul });
      const urteil = async (app_, depot, platz) => {
        const m = JSON.parse(JSON.stringify(modul));
        await A.pruefen(app_, depot(m), Object.assign({}, OPTS, { releaseManifestPlatz: platz }));
        return A.gleich(app_, m);
      };
      const inMitschrift = (k) => (m) => ({ abWerkMitschrift: { [k]: [m] } });
      assert.equal(await urteil(V, inMitschrift(fach), eintrag), true, modulTyp + ': gezeichnet und im Fach ab Werk');
      assert.equal(await urteil(V, inMitschrift(fach), null), false, modulTyp + ': ohne Manifest nicht');
      for (const anderes of ['wizards', 'logikModul', ...Object.keys(OHNE_EINLASSFACH)].filter((k) => k !== fach)) {
        assert.equal(await urteil(V, inMitschrift(anderes), eintrag), false, modulTyp + ': im Fach ' + anderes + ' nicht');
      }
      assert.equal(await urteil(V, (m) => ({ textsatzModule: [m] }), eintrag), false, modulTyp + ': im Einlass-Fach der Sprachen nicht');
      assert.equal(await urteil(alt, inMitschrift(fach), eintrag), false, 'Rot-Beweis: ohne den Weg gilt ' + modulTyp + ' als fremd');
    }
  });
}
test('[AbWerk·Manifest·Mitschrift ohne Einlass-Fach] die Paare sind genau die, die der Kern schreibt', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('pw-mitschrift-ohne-fach-1');
  V.akteurSelbstErklaeren('M');
  const register = new Set(V.EINLASS_REGISTER.map((r) => r.typ));
  const gefunden = {};
  const NACH_INHALT = ['sprache', 'logikModul', 'situationen', 'dokumentModule', 'wizards', 'angehoerigen', 'rechtsraumModule', 'standardVorlagen'];
  for (const [fach, w] of Object.entries(V.ankerDaten().abWerkMitschrift)) {
    if (NACH_INHALT.includes(fach)) for (const m of (Array.isArray(w) ? w : [w])) if (m && !register.has(m.modulTyp)) gefunden[fach] = m.modulTyp;
  }
  assert.deepEqual(gefunden, OHNE_EINLASSFACH);
});

/* ROT-BEWEISE: je Bedingung eine Kopie ohne sie, in Kern und Lese-App; der Fall, den sie hält, kippt. */
const MUTATIONEN = [
  { name: 'ohne den Zweig', fall: 'M1 Modul im gültigen Manifest der Mitschrift, nicht auf der Liste', erwartetMutiert: null,
    beide: [['(_fingerabdruckHexGueltig(fp) && manifeste.module.has(fp))', 'false']] },
  { name: 'Mitschrift wie der eigene Platz (H1)', fall: 'M1 Modul im gültigen Manifest der Mitschrift, nicht auf der Liste', erwartetMutiert: 'laufend',
    beide: [['_fingerabdruckHexGueltig(fp) && manifeste.eigen.has(fp) && fachPasst(m)', '_fingerabdruckHexGueltig(fp) && manifeste.module.has(fp) && fachPasst(m)']] },
  { name: 'ohne Nutzlast-version', fall: 'M2 Nutzlast in einer unbekannten version', erwartetMutiert: 'frueher',
    beide: [[' || n.version !== 1', '']] },
  { name: 'ohne Rollen-Prüfung', fall: 'M3 Zertifikat mit der Rolle fassung', erwartetMutiert: 'laufend',
    beide: [['    if (!(await _releaseManifestRolleGilt(z, o))) return null;', '']] },
  { name: 'ohne Signatur-Urteil über das Manifest', fall: 'M5 Abdruck nach dem Signieren in das Manifest gesetzt', erwartetMutiert: 'laufend',
    beide: [['    const n = tv && tv.gueltig ? tv.nutzlast : null;', "    const n = JSON.parse(_jwsB64uToString(ein.manifestJws.split('.')[1]));"]] },
  { name: 'ohne Anker-Urteil über das Zertifikat', fall: 'M3 Zertifikat unter einem fremden Anker', erwartetMutiert: 'laufend',
    beide: [['    const heute = await verifiziereProviderCredential(ein.zertifikatJws, o);', "    const heute = { gueltig: true, nutzlast: JSON.parse(_jwsB64uToString(ein.zertifikatJws.split('.')[1])) };"]] },
  { name: 'Abdruck über eine Kopie mit Prototyp (N1)', fall: 'M5 Modul trägt zusätzlich einen eigenen Schlüssel __proto__', erwartetMutiert: 'laufend',
    beide: [['Object.assign(Object.create(null), m);   // ohne Prototyp', 'Object.assign({}, m);   // ohne Prototyp']] },
  { name: 'ohne typ-Prüfung', fall: 'M2 Manifest mit dem typ eines Zertifikats', erwartetMutiert: 'frueher',
    beide: [['koepfe[0].typ !== RELEASE_MANIFEST_JWS_TYP) return null;', 'false) return null;']] },
  { name: 'ohne Nutzlast-typ', fall: 'M2 Nutzlast eines anderen Dokuments', erwartetMutiert: 'frueher',
    beide: [["n.typ !== RELEASE_MANIFEST_NUTZLAST_TYP || ", '']] },
  { name: 'ohne Widerruf-Prüfung', fall: 'M4 Zeichnerin widerrufen', erwartetMutiert: 'frueher',
    beide: [['      if (!heute || heute.widerrufen || !heute.abgelaufen) return null;', '      if (!heute) return null;'],
      ['      if (!streng || !streng.gueltig || streng.widerrufen) return null;', '      if (!streng) return null; streng.gueltig = true;']] },
  { name: 'ohne Zeichnerin-Prüfung', fall: 'M3 Zeichnerin vivodepot/kaufbeleg', erwartetMutiert: 'frueher',
    beide: [['z.anbieterTyp !== RELEASE_MANIFEST_ZEICHNERIN_TYP || ', '']] },
  { name: 'ohne eigene Ausgabestelle', fall: 'M3 Zeichnerin eine fremde Ausgabestelle', erwartetMutiert: 'frueher',
    beide: [[' || !RELEASE_MANIFEST_ZEICHNERINNEN.includes(z.anbieterId)) return null;', ') return null;']] },
  { name: 'nur die Ausgabestelle der Treuhand', fall: 'M3 Zeichnerin die Ausgabestelle für Rezepte', erwartetMutiert: null,
    beide: [['!RELEASE_MANIFEST_ZEICHNERINNEN.includes(z.anbieterId)', '!EIGENE_AUSGABESTELLEN.includes(z.anbieterId)']] },
  { name: 'Übergang ohne Rolle auch für die Ausgabestelle für Rezepte', fall: 'M3 Ausgabestelle für Rezepte ohne Rolle, Schlüssel im Übergang', erwartetMutiert: 'laufend',
    beide: [['  if (z.anbieterId === RELEASE_MANIFEST_ZEICHNERIN_REZEPTE) return false;', '']] },
  { name: 'ohne Ablauf vor erstellt', fall: 'M4b Zertifikat abgelaufen, Manifest nach dem Ablauf erstellt', erwartetMutiert: 'frueher',
    beide: [['    if (cert !== heute && !(ende !== null && erstellt < ende)) return null;', '']] },
  { name: 'ohne Fach-Prüfung', fall: 'Fach passt nicht zum modulTyp', erwartetMutiert: 'frueher',
    kern: [['return r ? (!fachVon.has(m) || fachVon.get(m) === r) : mitschriftFach.has(m); };', 'return !!r; };']],
    lesen: [['(fachVon.has(m) ? fachVon.get(m) === m.modulTyp : (', '(false ? false : (']] },
];
function mutiert(html, paare) {
  let s = html;
  for (const [alt, neu] of paare) {
    assert.equal(s.split(alt).length - 1, 1, 'Mutation trifft genau eine Stelle: ' + alt.slice(0, 60));
    s = s.replace(alt, neu);
  }
  return s;
}
for (const m of MUTATIONEN) {
  test('[AbWerk·Manifest·Rot-Beweis] ' + m.name + ' kippt „' + m.fall + '“', async () => {
    const pfad = path.join(_wegwerf(), 'vivodepot.html');
    fs.writeFileSync(pfad, mutiert(KERN_HTML, m.kern || m.beide));
    assert.equal(await urteilKern(FAELLE[m.fall], pfad), m.erwartetMutiert, 'Kern');
    assert.equal(await urteilLesen(FAELLE[m.fall], mutiert(LESEN_HTML, m.lesen || m.beide)), m.erwartetMutiert, 'Lese-App');
  });
}

/* DIE RÜCKNAHME GILT AUCH FÜR MANIFEST-FASSUNGEN (Befund MANIFEST-HEBT-RUECKNAHME-AUF, 20.12.2026), über das echte Öffnen. Ein englisches
   Sprachmodul, das auf keiner Liste steht, liegt in der Mitschrift; das Manifest seines Release liegt in der Datei. Eine seiner
   Schutz-Kennungen steht auf der Rücknahme-Liste: Sie fällt, die übrigen gelten weiter. Nur das Manifest des eigenen Platzes macht
   dieselbe Fassung zur laufenden. */
const PW = 'ab-werk-manifest-probe-pw-2026';
const ZURUECKGEZOGEN = 'strings:moduleNichtAngewandtZeile.text';   // beide geschützt, in Kern und Lese-App bekannt
const GILT_WEITER = 'strings:bereichNichtAngewandtText.text';
function fassungN() {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8'));
  m.texte[ZURUECKGEZOGEN] += ' Wording of release N, withdrawn since.';
  m.texte[GILT_WEITER] += ' Wording of release N, still in force.';
  return m;
}
async function umschlagN(modul, eintrag) {
  const Q = ladeKern({ produkt: 'privat-en' }).V;
  await Q.depotAnlegen(PW);
  const d = JSON.parse(JSON.stringify(Q.getData()));
  d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift || {}, { sprache: modul });
  d.textsprache = 'en';
  if (eintrag) d.releaseManifeste = [eintrag];
  Q.setData(d);
  return { umschlag: JSON.parse(JSON.stringify(await Q.depotSerialisieren())), klar: JSON.parse(JSON.stringify(Q.getData())) };
}
async function texteNachOeffnen(app, { datei, platz, o, html }) {
  const modul = fassungN();
  const S = ladeKern().V;
  const eintrag = (await manifest(S, { modulImManifest: modul })).eintrag;
  const { umschlag, klar } = await umschlagN(modul, datei ? eintrag : null);
  const opts = Object.assign({}, OPTS, { releaseManifestPlatz: platz ? eintrag : null }, o || {});
  const schluessel = 'sha256:' + await S._modulRezeptFingerabdruck(modul);
  if (app === 'Kern') {
    const { V } = ladeKern(Object.assign({ produkt: 'privat-de' }, html ? { htmlPfad: html, backen: true } : {}));
    V.ABWERK_SCHUTZ_ZURUECKGEZOGEN_KERN.set(schluessel, [ZURUECKGEZOGEN]);
    await V.depotLaden(umschlag, PW, opts);
    return { zurueck: V.textLesen(ZURUECKGEZOGEN), weiter: V.textLesen(GILT_WEITER), modul };
  }
  const { V, sandbox } = ladeLesen(html ? { html } : undefined);
  vm.runInContext('ABWERK_SCHUTZ_ZURUECKGEZOGEN_LESEN.set(' + JSON.stringify(schluessel) + ', ' + JSON.stringify([ZURUECKGEZOGEN]) + ')', sandbox);
  V.setData(await V._depotUebernehmenGeprueft(klar, opts));
  return { zurueck: V.textLesen(ZURUECKGEZOGEN), weiter: V.textLesen(GILT_WEITER), modul };
}
for (const app of ['Kern', 'Lese-App']) {
  test('[AbWerk·Manifest·Rücknahme] ' + app + ': eine Fassung, die nur das Manifest der Datei belegt, verliert die zurückgezogene Kennung, keine andere (M10)', async () => {
    const t = await texteNachOeffnen(app, { datei: true });
    assert.notEqual(t.zurueck, t.modul.texte[ZURUECKGEZOGEN], 'der zurückgezogene Text wird nicht gezeigt');
    assert.equal(t.weiter, t.modul.texte[GILT_WEITER], 'M10: die übrigen Schutztexte gelten über das Manifest in der Datei, ohne Netz');
  });
  test('[AbWerk·Manifest·Rücknahme] ' + app + ': ohne gültiges Manifest gilt kein Schutztext; das Manifest des eigenen Platzes macht die Fassung zur laufenden', async () => {
    const ohne = await texteNachOeffnen(app, {});
    assert.notEqual(ohne.weiter, ohne.modul.texte[GILT_WEITER], 'ohne Manifest kein Vertrauen');
    const platz = await texteNachOeffnen(app, { platz: true });
    assert.equal(platz.weiter, platz.modul.texte[GILT_WEITER]);
    assert.equal(platz.zurueck, platz.modul.texte[ZURUECKGEZOGEN], 'die laufende Fassung trägt ihren eigenen Text');
  });
  test('[AbWerk·Manifest·Rücknahme·Rot-Beweis] ' + app + ': gälte die Mitschrift wie der eigene Platz, stünde der zurückgezogene Text wieder da', async () => {
    const paare = MUTATIONEN.find((m) => m.name.includes('(H1)')).beide;
    let html = mutiert(app === 'Kern' ? KERN_HTML : LESEN_HTML, paare);
    if (app === 'Kern') { const pfad = path.join(_wegwerf(), 'vivodepot.html'); fs.writeFileSync(pfad, html); html = pfad; }
    const t = await texteNachOeffnen(app, { datei: true, html });
    assert.equal(t.zurueck, t.modul.texte[ZURUECKGEZOGEN]);
  });
}

test('[AbWerk·Manifest] ES256 wie in der Auslieferung: ein Manifest aus dem Werkzeug gilt in Kern und Lese-App; fremder Anker und veränderte Signatur nicht', async () => {
  const S = ladeKern().V;
  const tm = await testManifest({ module: [await S._modulRezeptFingerabdruck(MODUL)] });
  const gut = { manifestJws: tm.manifestJws, zertifikatJws: tm.zertifikatJws };
  const teile = tm.manifestJws.split('.');
  const sig = Buffer.from(teile[2], 'base64url'); sig[5] ^= 1;
  const faelle = [
    ['gültig', gut, tm.ankerJwk, true],
    ['Signatur um ein Bit verändert', { manifestJws: teile[0] + '.' + teile[1] + '.' + sig.toString('base64url'), zertifikatJws: tm.zertifikatJws }, tm.ankerJwk, false],
    ['fremder Anker', gut, OPTS.ankerJwk, false],
  ];
  assert.equal(JSON.parse(Buffer.from(teile[0], 'base64url').toString('utf8')).alg, 'ES256', 'Vorbedingung');
  for (const [name, eintrag, ankerJwk, erwartet] of faelle) {
    const o = { ankerJwk, jetzt: '2026-12-20T12:00:00Z', releaseManifestPlatz: eintrag };
    const K = ladeKern().V; const dk = { textsatzModule: [Object.assign({}, MODUL)] };
    await K._depotModuleAbWerkPruefen(dk, true, o);
    assert.equal(K._abWerkGleich(dk.textsatzModule[0]), erwartet, 'Kern: ' + name);
    const L = ladeLesen().V; const dl = { textsatzModule: [Object.assign({}, MODUL)] };
    await L._depotModuleAbWerkPruefenLesen(dl, o);
    assert.equal(L._abWerkGleichLesen(dl.textsatzModule[0]), erwartet, 'Lese-App: ' + name);
  }
});

test('[AbWerk·Manifest] Verwaltetes Depot: das echte Öffnen prüft das Manifest, das beim Versiegeln in der Datei lag', async () => {
  const S = ladeKern().V;
  const { eintrag } = await manifest(S, {});
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const e = await V.subDepotAnlegen({ bezeichnung: 'Probe', inhaberin: 'Erika Mustermann', verwaltungsTyp: 'verwaltet' }, PW);
  const { inhalt } = await V.subDepotEntsiegeln(e.umschlag, PW);
  inhalt.textsatzModule = [Object.assign({}, MODUL)];
  inhalt.releaseManifeste = [eintrag];
  e.umschlag = await V.subDepotVersiegeln(inhalt, PW);
  await V.subDepotVertrauenOeffnen(e.depotUUID, PW, Object.assign({}, OPTS, { releaseManifestPlatz: null }));
  const m = V.sessionSubKeys.get(e.depotUUID).inhalt.textsatzModule[0];
  assert.equal(V._abWerkHerkunft(m), true, 'Herkunft ab Werk über das Manifest der Datei');
  assert.equal(V._abWerkGleich(m), false, 'nicht die laufende Fassung');
});

/* Gegenprobe (E1′, 21.12.2026): subDepotAnlegen legt die Kopie des eigenen Platzes ungeprüft in den Inhalt. Eine gefälschte Kopie geht beim
   Öffnen nicht als geprüft durch: Herkunft und Mitschrift fallen, wenn die Signatur des Manifests nicht stimmt. */
test('[AbWerk·Manifest·Gegenprobe] Verwaltetes Depot: ein Manifest mit veränderter Signatur in der Datei macht nichts ab Werk und bleibt nicht in der Mitschrift', async () => {
  const S = ladeKern().V;
  const { eintrag } = await manifest(S, {});
  const teile = eintrag.manifestJws.split('.');
  const sig = Buffer.from(teile[2], 'base64url'); sig[5] ^= 1;
  const falsch = { manifestJws: teile[0] + '.' + teile[1] + '.' + sig.toString('base64url'), zertifikatJws: eintrag.zertifikatJws };
  for (const [name, e1, erwartet] of [['echt', eintrag, true], ['gefälscht', falsch, false]]) {
    const { V } = ladeKern();
    await V.depotAnlegen(PW);
    const e = await V.subDepotAnlegen({ bezeichnung: 'Probe', inhaberin: 'Erika Mustermann', verwaltungsTyp: 'verwaltet' }, PW);
    const { inhalt } = await V.subDepotEntsiegeln(e.umschlag, PW);
    inhalt.textsatzModule = [Object.assign({}, MODUL)];
    inhalt.releaseManifeste = [e1];
    e.umschlag = await V.subDepotVersiegeln(inhalt, PW);
    await V.subDepotVertrauenOeffnen(e.depotUUID, PW, Object.assign({}, OPTS, { releaseManifestPlatz: null }));
    const offen = V.sessionSubKeys.get(e.depotUUID).inhalt;
    assert.equal(V._abWerkHerkunft(offen.textsatzModule[0]), erwartet, name + ': Herkunft');
    assert.equal(offen.releaseManifeste.length, erwartet ? 1 : 0, name + ': Mitschrift nur gültige');
  }
});

test('[AbWerk·Manifest] der Übergang ohne Rolle nennt dieselben Schlüssel wie der Rezept-Prüfer', () => {
  const { UEBERGANG_AUSGABESTELLEN } = require('../tools/lib/rezept-signatur-pruefen.js');
  for (const [app, html] of [['Kern', KERN_HTML], ['Lese-App', LESEN_HTML]]) {
    const z = html.match(/const RELEASE_MANIFEST_OHNE_ROLLE = Object\.freeze\((\[[^\]]*\])\);/);
    assert.ok(z, app + ': Konstante fehlt');
    assert.deepEqual(JSON.parse(z[1].replace(/'/g, '"')), Array.from(UEBERGANG_AUSGABESTELLEN), app);
  }
});
