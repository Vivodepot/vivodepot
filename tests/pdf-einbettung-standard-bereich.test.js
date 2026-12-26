'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   Einbettung im Standard (30.11.2026: „Einbettseite nur mit dem Registry-Standardformat je Bereich; die Einbettung folgt
   derselben Freigabe wie die Datei-Ausgabe des Wegs“).
   ───────────────────────────────────────────────────────────────────────────────────────────────────
   (1) Bereich: das PDF aus dem Format-Weg trägt genau die Datei, die derselbe Weg als Datei ausgibt (byte-gleich, derselbe Name).
   (2) Gesamt: je Bereich die Datei im Standard aus derselben Auswahl, nicht das Zeichen-Modell.
   (3) Anlass ohne Standard und Zusammenstellung: am PDF hängt die Datei des Datei-Wegs (Datensatz), nicht das Modell.
   ROT-BEWEIS: In einer Kopie des Kerns reicht der Format-Weg seine Datei nicht weiter; dann trägt das PDF wieder das Modell.
   Die Angaben sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pdfTextLesen } = require('./helfer/pdf-text.js');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const KERN_PFAD = path.join(__dirname, '..', 'vivodepot.html');
const KERN = fs.readFileSync(KERN_PFAD, 'utf8');
const PW = 'einbettung-standard-2026!';
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const WEITERREICHEN = ', _anhang: { inhalt: aus.inhalt, name: dateiname, mime: aus.mime }';

/* Alle eingebetteten Dateien eines PDF: { name, mime, inhalt } in der Reihenfolge der Objekte. */
function anhaenge(bytes) {
  const text = bytes.toString('latin1');
  const out = [];
  let i = 0;
  while ((i = text.indexOf('/Type /EmbeddedFile', i)) >= 0) {
    const kopf = text.slice(i, i + 500);
    const laenge = parseInt(/\/Length\s+(\d+)/.exec(kopf)[1], 10);
    const mime = (/\/Subtype \/(\S+)/.exec(kopf) || [])[1] || '';
    let start = text.indexOf('stream', i) + 'stream'.length;
    if (text[start] === '\r' && text[start + 1] === '\n') start += 2; else if (text[start] === '\n') start += 1;
    out.push({ mime: mime.replace(/#2F/g, '/'), inhalt: bytes.slice(start, start + laenge) });
    i = start + laenge;
  }
  const namen = [...text.matchAll(/\/Type \/Filespec\s+\/F (<[0-9A-F]*>)/g)].map((m) => pdfTextLesen(m[1]));
  return out.map((a, n) => Object.assign(a, { name: namen[n] || '' }));
}

async function bereit(htmlPfad) {
  // Die Einbetten-Frage bleibt stehen (pdfZweck 'fragen'), damit die Probe sie selbst sieht und beantwortet; mit Vorgabe (Gesamt) kommt keine.
  const k = ladeMitAusgabe(Object.assign({ pdfZweck: 'fragen' }, htmlPfad ? { htmlPfad, backen: true } : {}));
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  return { k, V, modale };
}
async function warteAufModal(modale, n) {
  for (let i = 0; i < 300 && modale.length < n; i++) await tick(10);
  return modale.length >= n;
}

/* Format-Weg „vCard Identität“ über die Oberfläche: erst das PDF (Einbetten-Frage: aufbewahren), dann die Datei. */
async function bereichPdfUndDatei(htmlPfad) {
  const { k, V, modale } = await bereit(htmlPfad);
  V.flowFormatExport('vcard-identitaet');
  await modale[0].onPrimaer(() => {});
  assert.ok(await warteAufModal(modale, 2), 'die Wahl des Ausgabewegs öffnet sich');
  const wahl = modale[modale.length - 1];
  wahl.zweitAktion.handler(() => {});
  assert.ok(await warteAufModal(modale, 3), 'die Einbetten-Frage öffnet sich');
  const frage = modale[modale.length - 1];
  const schonPdf = frage.titel !== V.STRINGS.pdfZweckTitel && k.gefangen.length ? anhaenge(await k.bytes(0)).map((x) => x.name + ' ' + x.mime + ' ' + x.inhalt.length).join('; ') : '';
  assert.equal(frage.titel, V.STRINGS.pdfZweckTitel, 'Anhänge des PDF ohne Frage: [' + schonPdf + '] · Fenster: ' + modale.map((m) => m.titel).join(' | ') + ' · Dateien: ' + k.gefangen.map((g) => g.name).join(', '));
  frage.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei wurde ausgegeben');
  return { pdf: await k.bytes(0), datei: await k.bytes(1), dateiName: k.gefangen[1].name };
}

test('[Einbettung·Bereich] das PDF des Format-Wegs trägt dieselbe Datei wie der Datei-Weg, byte-gleich und unter ihrem Namen', async () => {
  const { pdf, datei, dateiName } = await bereichPdfUndDatei();
  const a = anhaenge(pdf);
  assert.ok(a.length >= 1, 'das PDF trägt einen Anhang');
  assert.equal(a[0].name, dateiName, 'der erste Anhang trägt den Namen der Datei');
  assert.equal(a[0].mime, 'text/vcard');
  assert.ok(a[0].inhalt.equals(datei), 'der Anhang ist byte-gleich mit der Datei');
  assert.match(datei.toString('utf8'), /BEGIN:VCARD[\s\S]*Erika/);
  // Wort der Gegenlesung 30.11.2026 (Standard immer dabei und erste; dazu höchstens der Datensatz, nie das Zeichen-Modell)
  for (const x of a) { const t = x.inhalt.toString('utf8'); assert.ok(!/"bereiche"\s*:/.test(t) || !/"untertitel"\s*:/.test(t), 'keine Einbettung ist das Zeichen-Modell: ' + x.name); }
});

test('[Einbettung·Bereich·Rot-Beweis] reicht der Format-Weg seine Datei nicht weiter, trägt das PDF das Zeichen-Modell', async () => {
  assert.equal(KERN.split(WEITERREICHEN).length, 2, 'die Weitergabe steht genau einmal im Kern');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-einbettung-rot-'));
  const kopie = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(kopie, KERN.replace(WEITERREICHEN, ''), 'utf8');
  try {
    const { pdf, datei } = await bereichPdfUndDatei(kopie);
    const a = anhaenge(pdf);
    assert.ok(!a.some((x) => x.inhalt.equals(datei)), 'ohne Weitergabe trägt das PDF nicht die Datei des Format-Wegs');
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
});

test('[Einbettung·Gesamt] das Gesamt-PDF trägt je Bereich die Datei im Standard, nicht das Zeichen-Modell', async () => {
  const { k, V } = await bereit();
  V.flowVollDepotPdf({ zweck: 'aufbewahren' });
  assert.equal(await warteAufDateien(k, 1, 12000), 1, 'das Gesamt-PDF wurde ausgegeben');
  const a = anhaenge(await k.bytes(0));
  assert.ok(a.length >= 1, 'mindestens ein Bereich mit Standard');
  const erste = a[0].inhalt.toString('utf8');
  assert.ok(!/"format"\s*:\s*"vivodepot-/.test(erste) && !/"bereiche"\s*:/.test(erste), 'die erste Einbettung ist eine Datei im Standard, nicht der Datensatz oder das Zeichen-Modell: ' + a[0].name);
  for (const x of a) {
    const t = x.inhalt.toString('utf8');
    assert.ok(!/"bereiche"\s*:/.test(t) || !/"untertitel"\s*:/.test(t), 'kein Anhang ist das Zeichen-Modell: ' + x.name);
  }
});

test('[Einbettung·Anlass/Zusammenstellung] am PDF hängt die Datei des Datei-Wegs, auch ohne Standard', () => {
  const anlass = KERN.slice(KERN.indexOf("const bauen = (opt) => mitVereinbarung('anlass:' + def.id")).slice(0, 12000);
  assert.match(anlass, /const anhang = \{ inhalt: summary \|\| a\.datensatz, name: dateiStamm \+ '\.json', mime \};/);
  assert.match(KERN, /anlassPdfAusgeben\(ds, dateiBasis, \{ anhang: \{ inhalt: ds, name: dateiBasis \+ '\.json', mime: 'application\/json' \} \}\)/);
  const rot = anlass.split('summary || a.datensatz').join('summary');
  assert.doesNotMatch(rot, /const anhang = \{ inhalt: summary \|\| a\.datensatz/, 'Rot-Beweis: ohne Datensatz fiele es auf');
});

test('[Einbettung·Rückfall] ohne Standard ist die Datei der Datensatz des Bereichs, in der Hülle des Anlasses, mit derselben Zurückhaltung', async () => {
  const k = ladeMitAusgabe({ zusatzBindungen: ['bereichDatensatz'] });
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  const ds = V.__zusatz.bereichDatensatz('identity', { sensibel: false });
  assert.ok(ds, 'ein Bereich mit Angaben gibt einen Datensatz');
  assert.equal(ds.format, 'vivodepot-anlass', 'dieselbe Hülle wie Anlass und Zusammenstellung (ein Leser)');
  assert.ok(ds.felder.some((f) => f.bereich === 'identity' && f.feld === 'givenName' && f.roh === 'Erika'), JSON.stringify(ds.felder).slice(0, 300));
  assert.equal(V.__zusatz.bereichDatensatz('gibt-es-nicht', {}), null);
});

/* advanceCare: am PDF des Bereichs hängt der Datensatz; die KBV-PKA nur, wenn ihr Tor offen ist (je Bündel eine Datei); ICS nie.
   Gelesen wird die Auswahl, aus der _bereichDateienEinbetten je Eintrag eine Datei macht. Rot-Beweis: ohne den Zusatz fehlt die PKA. */
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');
const ZUSATZ = '    for (const z of _bereichZusatzRoh(id, opt)) raus.push(z);\n';

async function vorsorgeRoh(sensibel, htmlPfad) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['_bereicheAusgabeRoh'] }, htmlPfad ? { htmlPfad, backen: true } : {}));
  const { V } = k;
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });   // erfunden
  const roh = V.__zusatz._bereicheAusgabeRoh(['advanceCare'], { sensibel });
  return {
    datensatz: roh.filter((x) => x.datensatz && x.sektorId === 'advanceCare').length,
    pka: roh.filter((x) => x.def && x.def.id === 'kbv-pka').length,
    ics: roh.filter((x) => x.def && (x.def.id === 'ics-vorsorge' || x.def.endung === 'ics')).length,
    bundles: sensibel ? V.formatDocuments('kbv-pka', undefined, { sensibel: true }).bundles.length : 0,
  };
}

test('[Einbettung·advanceCare] Tor zu: nur der Datensatz; Tor offen: dazu je Bündel eine KBV-PKA; nie eine .ics', async () => {
  const zu = await vorsorgeRoh(false);
  assert.deepEqual({ d: zu.datensatz, p: zu.pka, i: zu.ics }, { d: 1, p: 0, i: 0 }, 'Tor zu');
  const offen = await vorsorgeRoh(true);
  assert.ok(offen.bundles >= 1, 'das Beispiel-Depot öffnet das Tor');
  assert.deepEqual({ d: offen.datensatz, p: offen.pka, i: offen.ics }, { d: 1, p: offen.bundles, i: 0 }, 'Tor offen');
});

test('[Einbettung·advanceCare·Rot-Beweis] ohne den Zusatz fehlt die KBV-PKA am offenen Tor', async () => {
  assert.equal(KERN.split(ZUSATZ).length, 2, 'der Zusatz steht genau einmal im Kern');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-einbettung-pka-rot-'));
  const kopie = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(kopie, KERN.replace(ZUSATZ, ''), 'utf8');
  try {
    const offen = await vorsorgeRoh(true, kopie);
    assert.ok(offen.bundles >= 1, 'das Tor ist auch in der Kopie offen');
    assert.equal(offen.pka, 0, 'ohne Zusatz keine KBV-PKA');
    assert.equal(offen.datensatz, 1);
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
});
