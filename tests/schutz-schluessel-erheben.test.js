'use strict';
/* Schutzliste der Selbst-Einlass-Sperre (04.10.2026, SELBST-EINLASS-UEBERDECKT-AB-WERK).
   Die Region SCHUTZ-SCHLUESSEL-KERN im Kern ist das Erzeugnis von tools/schutz-schluessel-erheben.js und
   nichts sonst; die Erhebung leitet die Menge aus dem deutschen Ab-Werk-Textsatz (Namensraum `dok:`) und
   den Korpora ab, die der Kern als Schrittsatz eines Dokuments anwendet — nicht aus einer Handliste und
   nicht aus OFFEN_JURISTISCH. */
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const S = require('../tools/schutz-schluessel-erheben.js');

const kern = () => require('../tools/lib/ab-werk-listen.js').gefuelltLesen(S.KERN);
const texteDe = () => JSON.parse(fs.readFileSync(S.TEXTSATZ_DE, 'utf8')).texte;

test('[Schutzliste] die Region im Kern ist genau das Erzeugnis der Erhebung', () => {
  const r = S.erheben(kern(), texteDe());
  assert.deepEqual(S.alteSchluesselAus(kern()), r.schluessel, 'Region und Erhebung laufen auseinander — npm run schutz:build');
});

/* Zweiter Träger (Schutz-Wagen, 04.10.2026): die Lese-App zeigt einem Empfänger dieselben Dokumente und hält dieselbe Liste. */
test('[Schutzliste·Lese-App] die Region in der Lese-App ist dieselbe Menge wie im Kern', () => {
  const lese = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(S.LESE);
  const r = S.erheben(kern(), texteDe());
  assert.deepEqual(S.alteSchluesselAus(lese, S.TRAEGER.lese), r.schluessel, 'Lese-App und Erhebung laufen auseinander — npm run schutz:build');
  assert.deepEqual(S.alteSchluesselAus(lese, S.TRAEGER.lese), S.alteSchluesselAus(kern()), 'Kern und Lese-App tragen verschiedene Schutzlisten');
});

test('[Schutzliste·Lese-App·Rot-Beweis] eine Lese-App mit veralteter Region wird erkannt', () => {
  const lese = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(S.LESE);
  const r = S.erheben(kern(), texteDe());
  const veraltet = S.regionErsetzen(lese, S.region(r.schluessel.slice(1), S.TRAEGER.lese), S.TRAEGER.lese);
  assert.notDeepEqual(S.alteSchluesselAus(veraltet, S.TRAEGER.lese), r.schluessel);
  assert.equal(S.alteSchluesselAus(veraltet, S.TRAEGER.lese).length, r.schluessel.length - 1, 'Nicht-leer-Wache: die Region wurde gelesen');
});

test('[Schutzliste·Ausbeute] Dokumente, alle drei Korpora und die namentlichen Sätze sind darin', () => {
  const r = S.erheben(kern(), texteDe());
  assert.deepEqual(r.wurzeln, ['kiKorpus', 'pvBmj', 'vollmachtBmj']);
  assert.ok(r.anzahl.dokument >= 180, 'zu wenige Dokument-Kennungen: ' + r.anzahl.dokument);
  for (const k of ['strings:dokFussHaftung.text', 'strings:fussHaftung.text', 'strings:erweiterungWahlText.text', 'strings:erweiterungNichtVerwendetVermerk.text']) {
    assert.ok(r.schluessel.includes(k), k + ' fehlt');
  }
  /* Die zwei BV-Titel sind keine amtliche Stelle (eigene Abschnittstitel), stehen aber als Text eines Dokuments
     zum Unterschreiben auf der Liste — gewollt (Entscheidung der Gegenlesung, 03.10.2026). */
  assert.ok(r.schluessel.includes('dok:betreuungsverfuegung#1.titel'));
});

test('[Schutzliste·Rot-Beweis] eine namentliche Kennung, die im Textsatz fehlt, bricht die Erhebung ab', () => {
  const t = Object.assign({}, texteDe());
  delete t['strings:dokFussHaftung.text'];
  assert.throws(() => S.erheben(kern(), t), /namentlich geschützten Kennungen/);
});

test('[Schutzliste·Rot-Beweis] ein Kern ohne den Korpus-Anker trägt nicht mehr', () => {
  const ohne = kern().replace(/^\s*if \(wurzel\) _textsatzAufSchrittsatzAnwenden\([^\n]*\n/gm, '');
  assert.notEqual(ohne, kern(), 'Vorbedingung: der Anker steht im Kern');
  assert.throws(() => S.erheben(ohne, texteDe()), /der Anker trägt nicht mehr/);
});

test('[Schutzliste·Sperre] ein Modul, das nicht ab Werk ist, setzt keine Schutz-Kennung — ein gewöhnlicher Text bleibt überdeckbar', () => {
  const { V } = ladeKern();
  const modul = { modulTyp: 'textsatz', sprache: 'zz', moduleVersion: 1, texte: {
    'strings:dokFussHaftung.text': 'MANIPULIERT',
    'dok:vorsorgevollmacht#1/3.abschluss': 'MANIPULIERT',
    'strings:fussQuellcode.text': 'gewöhnlich',
  } };
  for (const stufe of [undefined, { vertrauenswuerdig: 'signiert' }]) {
    const r = V.textsatzModulPruefen(modul, stufe);
    assert.deepEqual(r.verworfene.map((v) => v.grund + ':' + v.kennung).sort(),
      ['schutz:dok:vorsorgevollmacht#1/3.abschluss', 'schutz:strings:dokFussHaftung.text'], JSON.stringify(stufe));
    assert.equal(r.texte['strings:fussQuellcode.text'], 'gewöhnlich', 'Positivkontrolle');
  }
  const abWerk = V.textsatzModulPruefen(modul, { vertrauenswuerdig: true });
  assert.deepEqual(abWerk.verworfene, [], 'ab Werk kommt alles an');
});

test('[Schutzliste·Sperre] ein Modul, das sich selbst „amtlich“ nennt, erweitert die Liste nicht und überdeckt nichts', async () => {
  const { V } = ladeKern();
  const vorher = V.SCHUTZ_SCHLUESSEL_KERN.size;
  const r = (await einlassenSigniert(V, JSON.stringify({ modulTyp: 'textsatz', sprache: 'zz', moduleVersion: 1, herkunft: 'amtlich', ungeprueft: false, pruefstufe: 'pruefer',
    texte: { 'dok:patientenverfuegung#1.titel': 'MANIPULIERT' } })));
  assert.notEqual(r.angenommen, true, 'ein Modul, das nur geschützte Texte trägt, wird nicht angenommen');
  assert.equal(V.SCHUTZ_SCHLUESSEL_KERN.size, vorher);
});

test('[Schutzliste] package.json führt Bau und Prüfung', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.match(pkg.scripts['schutz:build'] || '', /schutz-schluessel-erheben\.js --schreiben/);
  assert.match(pkg.scripts['schutz:check'] || '', /schutz-schluessel-erheben\.js --check/);
});

test('[Schutzliste·Rot-Beweis] ein von Hand geändertes Byte in der Region bleibt rot (gebunden über schutz:check, nicht über die Marker-Zählung)', () => {
  const k = kern();
  const a = k.indexOf(S.BEGIN), e = k.indexOf(S.ENDE);
  const i = k.indexOf('"dok:', a);
  assert.ok(i > a && i < e, 'Vorbedingung: eine dok:-Kennung in der Region');
  const geaendert = k.slice(0, i + 2) + (k[i + 2] === 'o' ? 'x' : 'o') + k.slice(i + 3);
  assert.notDeepEqual(S.alteSchluesselAus(geaendert), S.erheben(k, texteDe()).schluessel);
});
