'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Bau-Pflicht der PDF-Schrift: volle Deckung nur für die Ab-Werk-Inter (Befund PDF-PROFILSCHRIFT-BAUPFLICHT-ZU-STRENG, 05.10.2026)
   ────────────────────────────────────────────────────────────────────────────
   Gemessen: erscheinungsbildSchriftenVorBacken verlangte von JEDER PDF-Schrift die volle Deckung von pdfPflicht (634 Zeichen);
   einer reinen Latein-Hausschrift (Barlow) fehlen 276 davon. Damit kam keine Profilschrift ins PDF, obwohl die Rückfallkette
   zur Laufzeit (_pdfSchriftWaehlen) genau dafür da ist.
   Jetzt:
     · die Ab-Werk-Inter (familie „Inter“) trägt weiter die volle pdfPflicht — sie ist Stufe 2, der feste Rückfall;
     · eine Profilschrift braucht TTF, fsType ohne Bit 1/8/9 und die Latein-Grunddeckung (Basic Latin und Latin-1 Supplement,
       PDF_PROFIL_LATEIN in tools/lib/produkt-text-erzeugen.js).
   Auflage der Gegenlesung: im PDF verschwindet KEIN Zeichen. Die Stufe 1 prüft darum gegen den Depot-Text UND die festen Texte,
   die ins PDF gehen (Textsatz der aktiven Sprache, Rechtsraum-Wortlaute, Standardvorlagen, Bündel, Markenname) —
   _pdfDruckProbe. Trägt die Profilschrift ein Zeichen nicht, gilt Inter für das ganze Dokument; fehlt auch Inter ein Zeichen,
   hält der Torwächter die Ausgabe an.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { erscheinungsbildSchriftenVorBacken } = require('../tools/lib/produkt-text-erzeugen.js');

const REPO = path.join(__dirname, '..');
const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html'));
const AB_WERK = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'), 'utf8'));
const INTER = AB_WERK.schriften.find((s) => s.pdf && s.stil === 'normal');
const FX = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', 'pdf-schrift', n)).toString('base64');
const ZUSATZ = ['_pdfSchriftWaehlen', '_pdfDruckProbe', '_pdfFesteTexte', '_pdfSchriftPruefungInstallieren', '_pdfSchriftLueckenBuendeln', 'pdfSchriftPruefen', 'STRINGS', 'window'];

/* Ein Erscheinungsbild „Ab Werk“ plus eine PDF-Profilschrift „Probeschrift“ (ttf: die Bytes). */
const mitProfil = (ttf, familie = 'Probeschrift') => Object.assign({}, AB_WERK, { schriften: AB_WERK.schriften.concat([Object.assign({}, INTER, { familie, ttf })]) });
const bauen = (modul) => erscheinungsbildSchriftenVorBacken(KERN, [{ roh: modul }]);

/* ── Bau-Pflicht ── */

test('[PDF-Profilschrift·Bau·Rot-Beweis] eine Latein-Profilschrift ohne volle pdfPflicht (ohne-oe: kein ő, kein „, kein €) baut', () => {
  assert.doesNotThrow(() => bauen(mitProfil(FX('ohne-oe.ttf'))));
});

test('[PDF-Profilschrift·Bau·Rot-Beweis] eine Profilschrift ohne Latein-Grunddeckung (ohne ä ö ü ß) baut nicht', () => {
  assert.throws(() => bauen(mitProfil(FX('ohne-umlaute.ttf'))), /Probeschrift 400: pdf-latein-deckung \(7 Zeichen/);
});

test('[PDF-Profilschrift·Bau·Rot-Beweis] eine Profilschrift mit fsType Bit 1 baut nicht', () => {
  assert.throws(() => bauen(mitProfil(FX('fstype-bit1.ttf'))), /schrift-fstype/);
});

test('[PDF-Profilschrift·Bau·Rot-Beweis] die Ab-Werk-Inter ohne volle pdfPflicht baut weiter nicht', () => {
  const schriften = AB_WERK.schriften.map((s) => (s.pdf && s.stil === 'normal' ? Object.assign({}, s, { ttf: FX('ohne-oe.ttf') }) : s));
  assert.throws(() => bauen(Object.assign({}, AB_WERK, { schriften })), /Inter 400: pdf-deckung/);
  assert.doesNotThrow(() => bauen(AB_WERK), 'Gegenprobe: „Ab Werk“ baut');
});

/* ── Laufzeit: kein Zeichen verschwindet ── */

let _K;
const kernMitLateinProfil = () => (_K = _K || ladeKern({ erscheinungsbildModul: mitProfil(FX('ohne-oe.ttf')), zusatzBindungen: ZUSATZ }).V.__zusatz);

test('[PDF-Profilschrift·Rot-Beweis „Zeichen fehlt“] Namen mit ł, ő, Ő im Depot: das ganze Dokument setzt in Inter', () => {
  const K = kernMitLateinProfil();
  assert.equal(K._pdfSchriftWaehlen('Maria Groß, Jürgen Müller'), 'Probeschrift', 'Gegenprobe: ß und Umlaute trägt die Profilschrift');
  for (const name of ['Łukasz Groß', 'Ödön Erdős', 'ŐRSÉG Kft.']) assert.equal(K._pdfSchriftWaehlen(name), 'Inter', name);
});

test('[PDF-Profilschrift] die Druckprobe trägt die festen Texte: Textsatz, Schutztexte, Markenname', () => {
  const K = kernMitLateinProfil();
  const probe = K._pdfDruckProbe();
  const fest = K._pdfFesteTexte();
  for (const text of [K.STRINGS.pdfOhneSchriftHinweis, K.STRINGS.pdfSchriftDeckungHinweis, K.STRINGS.notfallKarteTitel]) {
    for (const ch of String(text)) assert.ok(fest.includes(ch), 'Zeichen ' + ch + ' aus „' + text + '“ fehlt in den festen Texten');
  }
  for (const ch of fest) assert.ok(probe.includes(ch), 'die Druckprobe enthält die festen Texte');
});

test('[PDF-Profilschrift·Rot-Beweis „Zeichen fehlt“] ein festes Zeichen außerhalb der Profilschrift (etwa „ oder –) führt zu Inter, auch bei leerem Depot', () => {
  const K = kernMitLateinProfil();
  const fest = K._pdfFesteTexte();
  const fehlt = K.pdfSchriftPruefen(FX('ohne-oe.ttf'), fest);
  assert.equal(fehlt.grund, 'deckung', 'Vorbedingung: die deutschen festen Texte tragen Zeichen jenseits der Latein-Grundmenge');
  assert.equal(K._pdfSchriftWaehlen(''), 'Probeschrift', 'nur Depot (leer): die Profilschrift genügte scheinbar');
  assert.equal(K._pdfSchriftWaehlen(K._pdfDruckProbe()), 'Inter', 'Depot und feste Texte: Inter');
});

test('[PDF-Profilschrift·Rot-Beweis „Zeichen fehlt“] jedes Dokument wählt mit der Druckprobe: ein fester Text mit „ – € wird ohne Lücke gesetzt', () => {
  const K = kernMitLateinProfil();
  const doc = { text() {}, splitTextToSize: (t) => [t], getTextWidth: () => 1 };
  K._pdfSchriftPruefungInstallieren(doc);
  doc.text('„Vollmacht“ – Preis in €', 10, 10);
  assert.deepEqual(K._pdfSchriftLueckenBuendeln(doc), [], 'gewählt ist Inter, nicht die Profilschrift ohne „ – €');
});

test('[PDF-Profilschrift·Rot-Beweis] fehlt auch Inter ein Zeichen, hält der Torwächter die Ausgabe an und nennt es', () => {
  const K = kernMitLateinProfil();
  const doc = { text() {}, splitTextToSize: (t) => [t], getTextWidth: () => 1 };
  K._pdfSchriftPruefungInstallieren(doc);
  doc.text('Herr 漢 Groß', 10, 10);
  const funde = K._pdfSchriftLueckenBuendeln(doc);
  assert.equal(funde.length, 1);
  assert.deepEqual(funde[0].zeichen, ['漢']);
});

/* The signs of the appearance (`pdf.satzzeichen`) stand in no text of the depot. If the profile font lacks one, the whole document is set in Inter;
   otherwise the check before the export would hold the PDF back. The test sign stands in no fixed text, so nothing else brings it in. */
const SIGN = '\u25AA';
// The same font with one of its characters answering to the test sign.
function withSign(ttf, keep) {
  const b = Buffer.from(ttf, 'base64');
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) {
    const r = 12 + i * 16;
    if (b.toString('latin1', r, r + 4) !== 'cmap') continue;
    const cmap = b.readUInt32BE(r + 8);
    for (let k = 0; k < b.readUInt16BE(cmap + 2); k++) {
      const off = cmap + b.readUInt32BE(cmap + 4 + k * 8 + 4);
      if (b.readUInt16BE(off) !== 4) continue;
      const x2 = b.readUInt16BE(off + 6), last = off + 14, first = last + x2 + 2, delta = first + x2, sign = SIGN.codePointAt(0);
      for (let s = 0; s < x2; s += 2) {
        const cp = b.readUInt16BE(first + s);
        if (cp === 0xFFFF || cp !== b.readUInt16BE(last + s) || keep.includes(String.fromCodePoint(cp))) continue;
        if (!b.readUInt16BE(delta + x2 + s)) b.writeUInt16BE((cp + b.readUInt16BE(delta + s) - sign) & 0xFFFF, delta + s);   // the glyph stays
        b.writeUInt16BE(sign, first + s); b.writeUInt16BE(sign, last + s);
        return b.toString('base64');
      }
    }
  }
  return null;
}
test('[PDF-Profilschrift·Signs] a sign of the appearance that the profile font lacks sets the document in Inter; red proof: without it in the fixed texts the PDF is held back', () => {
  const fixed = ladeKern({ zusatzBindungen: ZUSATZ }).V.__zusatz._pdfFesteTexte();
  assert.ok(!fixed.includes(SIGN), 'precondition: no fixed text carries the test sign');
  const fonts = AB_WERK.schriften.map((s) => (s.pdf ? Object.assign({}, s, { ttf: withSign(s.ttf, fixed) || s.ttf }) : s));
  assert.ok(fonts.some((s, i) => s.ttf !== AB_WERK.schriften[i].ttf), 'precondition: Inter carries the test sign');
  const pdf = Object.assign({}, AB_WERK.pdf, { satzzeichen: Object.assign({}, AB_WERK.pdf.satzzeichen, { listenpunkt: SIGN }) });
  const modul = Object.assign({}, AB_WERK, { pdf, schriften: fonts.concat([Object.assign({}, INTER, { familie: 'Probeschrift' })]) });
  const run = (K) => {
    const doc = { text() {}, splitTextToSize: (t) => [t], getTextWidth: () => 1 };
    K._pdfSchriftPruefungInstallieren(doc);
    doc.text(SIGN + ' Eintrag', 10, 10);
    return [K._pdfSchriftWaehlen(K._pdfDruckProbe()), K._pdfSchriftLueckenBuendeln(doc).flatMap((f) => [...f.zeichen])];
  };
  assert.deepEqual(run(ladeKern({ erscheinungsbildModul: modul, zusatzBindungen: ZUSATZ }).V.__zusatz), ['Inter', []]);
  const core = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8'), line = 'dazu(_pdfSign(name));';
  assert.equal(core.split(line).length, 2, 'precondition: the line stands in the core once');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pdf-signs-'));
  try {
    const file = path.join(dir, 'vivodepot.html'); fs.writeFileSync(file, core.replace(line, ';'));
    assert.deepEqual(run(ladeKern({ htmlPfad: file, backen: true, erscheinungsbildModul: modul, zusatzBindungen: ZUSATZ }).V.__zusatz), ['Probeschrift', [SIGN]]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
