'use strict';
/* marker-bestand.test.js — jede Marker-Region im Kern steht in der W0-Positivliste oder einzeln begründet daneben (v894, Auflage der Gegenlesung)
   Werkzeug: tools/marker-bestand-pruefen.js. Anlass: ein Regelblock mit :BEGIN/:END-Markern fiel am 02.10.2026 unbemerkt aus der
   W0-Zählung (gemessen +3757 statt +7987 Byte). Eine Region ohne Eintrag ist ein Versteck. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../tools/marker-bestand-pruefen.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');

test('[Marker-Bestand] jeder Marker-Name im Kern hat einen Eintrag, jeder Eintrag einen Marker, jedes BEGIN ein END', () => {
  const b = M.bestand({ text: KERN });
  assert.deepEqual(b.ohneEintrag, [], 'Marker ohne Eintrag in der W0-Positivliste oder MARKER_AUSSERHALB_W0');
  assert.deepEqual(b.eintragOhneMarker, [], 'Eintrag ohne Marker — die Region ist fort, die Zeile muss es auch sein');
  assert.deepEqual(b.ohneEnde, []);
  assert.deepEqual(b.nichtLeer, [], 'ein dauerhafter Backplatz trägt im Gerüst Inhalt (Sollwert leer)');
});

test('[Marker-Bestand] dauerhaft und Übergang sind getrennt, jede Zeile mit eigenem Grund, der Übergang exakt gedeckelt', () => {
  const dauerhaft = Object.keys(M.MARKER_DAUERHAFT);
  const uebergang = Object.keys(M.MARKER_UEBERGANG);
  assert.deepEqual(dauerhaft.filter((n) => uebergang.includes(n)), [], 'ein Name in beiden Listen');
  for (const [name, grund] of Object.entries(M.MARKER_AUSSERHALB_W0)) assert.ok(typeof grund === 'string' && grund.length >= 40, name);
  for (const [name, e] of Object.entries(M.MARKER_DAUERHAFT)) assert.ok(['leer', 'mechanik'].includes(e.art), name);
  for (const [name, grund] of Object.entries(M.MARKER_UEBERGANG)) assert.match(grund, /v\d{3}/, name + ': eine Übergangszeile nennt ihren Abbaupfad (Fassung)');
  assert.equal(uebergang.length, M.UEBERGANG_DECKEL, 'Übergangszeilen dürfen nur weniger werden — beim Abbau den Deckel im selben Commit senken');
});

test('[Marker-Bestand·Rot-Beweis] ein neuer, nicht eingetragener Marker wird gefunden — als Kommentar wie als HTML-Kommentar', () => {
  for (const marke of ['/* VERSTECK:BEGIN */ const x = 1; /* VERSTECK:END */', '<!-- VERSTECK:BEGIN --><!-- VERSTECK:END -->']) {
    const t = KERN.replace('</title>', '</title>\n<script>' + marke + '</script>');
    assert.ok(M.bestand({ text: t }).ohneEintrag.includes('VERSTECK'), marke);
  }
  const ohneEnde = KERN.replace('</title>', '</title>\n<script>/* HALB:BEGIN */</script>');
  assert.ok(M.bestand({ text: ohneEnde }).ohneEnde.includes('HALB'));
});

test('[Marker-Bestand·Rot-Beweis] ein Backplatz mit Inhalt im Gerüst ist rot (Sollwert leer)', () => {
  const t = KERN.replace('const LEBENSLAGEN_KATALOG = null;', 'const LEBENSLAGEN_KATALOG = { lagen: [1] };');
  assert.notEqual(t, KERN, 'Testvoraussetzung');
  assert.equal(M.leerImGeruest(KERN, 'LEBENSLAGEN_KATALOG'), true);
  assert.ok(M.bestand({ text: t }).nichtLeer.includes('LEBENSLAGEN_KATALOG'));
  const hinweis = KERN.replace('const VORLAGEN_HINWEIS = Object.freeze({});', "const VORLAGEN_HINWEIS = Object.freeze({ gesamt: 'x' });");
  assert.notEqual(hinweis, KERN, 'Testvoraussetzung');
  assert.ok(M.bestand({ text: hinweis }).nichtLeer.includes('VORLAGEN-HINWEIS'));
  const angabe = KERN.replace('const HERKUNFTSORT_ANGABEN = null;', "const HERKUNFTSORT_ANGABEN = { urheberin: { name: 'x' } };");
  assert.notEqual(angabe, KERN, 'Testvoraussetzung');
  assert.ok(M.bestand({ text: angabe }).nichtLeer.includes('HERKUNFTSORT-ANGABEN'));
  assert.equal(M.leerImGeruest(KERN, 'AB_WERK_VOR_DEPOT_KONFIGURATION'), true, 'HTML-Hülle mit = null gilt als leer');
  // Die Listen ab Werk stehen im Gerüst als leere Tabelle über zwei Zeilen; ein Eintrag darin ist Inhalt.
  for (const [name, leer, voll] of [['ANHANG-ROLLEN', 'const ANHANG_ROLLEN = Object.freeze({\n});', "const ANHANG_ROLLEN = Object.freeze({\n  x: 1,\n});"],
    ['TEXTSATZ-ABSATZFORM-KERN', 'const _TEXTSATZ_HTML_ERLAUBT = new Set([\n]);', "const _TEXTSATZ_HTML_ERLAUBT = new Set([\n  'b',\n]);"]]) {
    assert.equal(M.leerImGeruest(KERN, name), true, name);
    const t2 = KERN.replace(leer, voll);
    assert.notEqual(t2, KERN, 'Testvoraussetzung');
    assert.ok(M.bestand({ text: t2 }).nichtLeer.includes(name), name);
  }
});

/* Die leeren Plätze der ausgezogenen Tabellen: ihr Deckel in der Grundlinie des Gerüst-Wächters ist genau der leere Zustand. */
const LEERE_PLAETZE = { AB_WERK_INHALT_QUELLEN: 'Object.freeze([])', AB_WERK_CARD: 'Object.freeze([])', AB_WERK_FORMAT_EINTRAEGE: 'Object.freeze([])',
  AB_WERK_FORMAT_ZUORDNUNGEN: 'Object.freeze([])', AB_WERK_BEDINGUNGSKATALOG: 'null' };
test('[Marker-Bestand·Rot-Beweis] die Plätze der ausgezogenen Tabellen sind leer, und jeder Inhalt darin macht den Gerüst-Wächter rot', () => {
  const G = require('../tools/geruest-waechter-pruefen.js');
  const grundlinie = G.grundlinieLesen(G.GRUNDLINIE_PFAD);
  const funde = (text) => G.pruefen(G.messen(text, grundlinie), grundlinie).fehler;
  const heute = funde(KERN);
  let voll = KERN;
  for (const [name, leer] of Object.entries(LEERE_PLAETZE)) {
    const zeile = 'const ' + name + ' = ' + leer + ';';
    assert.equal(KERN.split(zeile).length, 2, name + ': leer in der Quelle');
    assert.equal(M.leerImGeruest(KERN, name), true, name);
    assert.deepEqual(heute.filter((f) => f.startsWith(name + ':')), [], name + ': Deckel gleich dem leeren Zustand');
    voll = voll.replace(zeile, 'const ' + name + ' = ' + (leer === 'null' ? '{ probe: 1 }' : 'Object.freeze([1])') + ';');
    assert.equal(M.leerImGeruest(voll, name), false, name + ' mit Inhalt');
  }
  const rot = funde(voll);
  for (const name of Object.keys(LEERE_PLAETZE)) assert.ok(rot.some((f) => f.startsWith(name + ':')), name);
});

/* PDF-ICC-B64 steht als dauerhafte Region nur, solange ihre Bytes das unveränderte Profil aus dem Manifest sind. */
const ICC_MUSTER = /const _PDF_ICC_SRGB2014_B64 = '([A-Za-z0-9+/=]+)';/;
const iccSha = (text) => require('node:crypto').createHash('sha256').update(Buffer.from(ICC_MUSTER.exec(text)[1], 'base64')).digest('hex');
test('[Marker-Bestand·ICC] die Bytes der Region PDF-ICC-B64 sind das Profil mit der Prüfsumme des Manifests', () => {
  const eintrag = require('../tools/standards-artefakte.json').find((e) => e && e.id === 'icc-srgb2014');
  assert.ok(eintrag && /^[0-9a-f]{64}$/.test(eintrag.sha256), 'Manifest-Eintrag icc-srgb2014');
  assert.equal(iccSha(KERN), eintrag.sha256);
});
test('[Marker-Bestand·ICC·Rot-Beweis] ein geändertes Zeichen im Profil weicht von der Prüfsumme ab', () => {
  const eintrag = require('../tools/standards-artefakte.json').find((e) => e && e.id === 'icc-srgb2014');
  const t = KERN.replace(ICC_MUSTER, (z, b) => z.replace(b, b.slice(0, 10) + (b[10] === 'A' ? 'B' : 'A') + b.slice(11)));
  assert.notEqual(t, KERN, 'Testvoraussetzung');
  assert.notEqual(iccSha(t), eintrag.sha256);
});
