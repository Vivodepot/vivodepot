'use strict';
/* Das PDF eines Situationsblatts trägt seinen Datensatz, nie das Zeichen-Modell (Einbett-Regel 30.11.2026). Der Datensatz trägt, was
   die Seiten zeigen: eine blatt-eigene Angabe der Person steht im Blatt und in der eingebetteten Datei.
   Rot-Beweis: eine Kern-Kopie mit dem früheren Rückfall (ohne Datensatz das Modell) trägt das Zeichen-Modell. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { echtesJsPdf, ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const WERT = 'Tochter Lea kommt mit';
const NEU = '    // Nie das Zeichen-Modell (Einbett-Regel 30.11.2026): am PDF hängt allein der Datensatz, der trägt, was die Seiten zeigen.\n';

/* Die erste eingebettete Datei des PDF als Text. */
function ersterAnhang(bytes) {
  const t = bytes.toString('latin1');
  const i = t.indexOf('/Type /EmbeddedFile');
  if (i < 0) return null;
  const laenge = parseInt(/\/Length\s+(\d+)/.exec(t.slice(i, i + 300))[1], 10);
  let s = t.indexOf('stream', i) + 'stream'.length;
  if (t[s] === '\r') s++;
  if (t[s] === '\n') s++;
  return bytes.slice(s, s + laenge).toString('utf8');
}
async function blattPdf(htmlPfad, mitWert) {
  const k = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  await k.V.depotAnlegen('situation-pdf-2026!');
  k.V.akteurSelbstErklaeren('Ina');
  if (mitWert) k.V.situationFeldSetzen('arzt', 'arzt_begleitung', WERT);
  k.V.flowSituationPdf('arzt', { zweck: 'aufbewahren' });
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  return ersterAnhang(await k.bytes(0));
}
const istModell = (t) => /"bereiche"\s*:/.test(t) || (/"bloecke"\s*:/.test(t) && /"einfuehrung"\s*:/.test(t));

test('[Situation·PDF·Datensatz] am Blatt hängt der Datensatz mit der Angabe der Seiten, nicht das Zeichen-Modell', async () => {
  const anhang = await blattPdf(undefined, true);
  assert.ok(anhang, 'das PDF trägt eine Datei');
  const j = JSON.parse(anhang);
  assert.equal(j.format, 'vivodepot-anlass', 'die Datei ist der Datensatz');
  assert.ok(anhang.includes(WERT), 'die Angabe der Seiten steht darin');
  assert.ok(!istModell(anhang), 'nie das Zeichen-Modell');
  assert.ok(!/pdfDatenfassungEinbetten\(doc, modell/.test(KERN.slice(KERN.indexOf('function flowSituationPdf('), KERN.indexOf('function flowSituationPdf(') + 4000)),
    'der Situationsweg hat keinen Rückfall auf das Modell');
});

test('[Situation·PDF·Datensatz·Rot-Beweis] mit dem früheren Rückfall und ohne Datensatz trüge das PDF das Zeichen-Modell', async () => {
  assert.equal(KERN.split(NEU).length, 2, 'Vorbedingung: die Regel steht einmal im Kern');
  const alt = KERN.replace('    const sitDatensatz = situationPdfDatensatz(sitOrId);\n', '    const sitDatensatz = null;\n')
    .replace(/(    if \(sitDatensatz\) pdfDatenfassungEinbetten\(doc, sitDatensatz,[^\n]*\n)/,
      "$1    else pdfDatenfassungEinbetten(doc, modell, 'modell.json');\n");
  assert.notEqual(alt, KERN);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-situation-modell-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const anhang = await blattPdf(kopie, true);
    assert.ok(anhang && istModell(anhang), 'der frühere Rückfall bettet das Zeichen-Modell ein');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Depot mit Medikation und Diagnose, Blatt „arzt“: jeder Wert, den die Seiten zeigen, steht im eingebetteten Datensatz, und der
   Datensatz trägt keinen Wert, den die Seiten nicht zeigen. Einmal ohne Freigabe (geschützte Angaben bleiben in beiden draußen),
   einmal mit „auch im Druck“ (dann in beiden). Die Platzhalter eines leeren Blatts zählen nicht als Wert. */
const ARZT_WERTE = { medicationOngoing: 'Ramipril 5 mg morgens', chronicConditionsDiagnoses: 'Bluthochdruck seit 2019' };
async function seitenUndDatensatz(freigeben) {
  const k = ladeMitAusgabe({ zusatzBindungen: ['blattDruckFreigabeSetzen'] });
  const { V } = k;
  await V.depotAnlegen('situation-pdf-2026!');
  V.akteurSelbstErklaeren('Ina');
  const werte = (m) => (m.bloecke || []).flatMap((b) => (b.zeilen || []).map((z) => String(z.wert == null ? '' : z.wert)));
  const platzhalter = new Set(werte(V.situationModell('arzt')));
  for (const [f, w] of Object.entries(ARZT_WERTE)) V.sektorFeldSetzen('health', f, [{ text: w, code: '' }]);   // Code-Listen-Felder tragen Chips
  V.situationFeldSetzen('arzt', 'arzt_begleitung', WERT);
  if (freigeben) for (const f of Object.keys(ARZT_WERTE)) V.__zusatz.blattDruckFreigabeSetzen('arzt', 'health.' + f, true);
  const gezeigt = werte(V.situationModell('arzt')).filter((w) => w && !platzhalter.has(w));
  V.flowSituationPdf('arzt', { zweck: 'aufbewahren' });
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  const ds = JSON.parse(ersterAnhang(await k.bytes(0)));
  return { gezeigt, imDatensatz: (ds.felder || []).map((f) => String(f.wert == null ? '' : f.wert)).filter(Boolean) };
}
for (const freigeben of [false, true]) {
  test('[Situation·PDF·Datensatz·gleich] Blatt arzt mit Medikation und Diagnose' + (freigeben ? ', „auch im Druck“' : ', ohne Freigabe')
    + ': Seiten und Datensatz tragen dieselben Werte', async () => {
    const { gezeigt, imDatensatz } = await seitenUndDatensatz(freigeben);
    assert.ok(gezeigt.includes(WERT), 'Vorbedingung: die Seiten zeigen die Angabe des Blatts');
    assert.deepEqual(gezeigt.filter((w) => !imDatensatz.some((d) => d.includes(w))), [], 'gezeigt, aber nicht im Datensatz');
    assert.deepEqual(imDatensatz.filter((d) => !gezeigt.some((w) => w.includes(d) || d.includes(w))), [], 'im Datensatz, aber nicht gezeigt');
    const medikation = Object.values(ARZT_WERTE);
    if (!freigeben) assert.ok(!medikation.some((m) => imDatensatz.some((d) => d.includes(m))), 'ohne Freigabe: geschützte Angaben bleiben draußen');
  });
}

/* Ein Blatt, das nur Geschütztes ohne Freigabe trägt (Entscheid 30.11.2026: jedes Blatt-PDF trägt seine Datei, auch ohne gezeigten Wert):
   am PDF hängt der leere Datensatz (`felder` leer), kein geschützter Wert steht in einer Datei, und der Einleseweg erkennt die leere Datei und
   sagt in einem Satz aus dem Textsatz (`importOhneAngaben`), dass sie keine Angaben trägt. Das Depot bleibt unverändert.
   Rot-Beweis: eine Kern-Kopie, die den leeren Datensatz weglässt, gibt ein PDF ohne Datei aus. */
async function nurGeschuetztPdf(htmlPfad) {
  const k = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  await k.V.depotAnlegen('situation-pdf-2026!');
  k.V.akteurSelbstErklaeren('Ina');
  for (const [f, w] of Object.entries(ARZT_WERTE)) k.V.sektorFeldSetzen('health', f, [{ text: w, code: '' }]);
  k.V.flowSituationPdf('arzt', { zweck: 'aufbewahren' });
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  return k.bytes(0);
}
test('[Situation·PDF·leer] nur Geschütztes ohne Freigabe: das PDF trägt den leeren Datensatz, das Einlesen sagt es in einem Satz', async () => {
  const pdf = await nurGeschuetztPdf();
  const anhang = ersterAnhang(pdf);
  assert.ok(anhang, 'das PDF trägt seine Datei, auch ohne gezeigten Wert');
  const ds = JSON.parse(anhang);
  assert.equal(ds.format, 'vivodepot-anlass');
  assert.deepEqual(ds.felder, [], 'die Datei ist leer');
  for (const w of Object.values(ARZT_WERTE)) assert.ok(!anhang.includes(w), 'kein geschützter Wert in der Datei: ' + w);

  const k = ladeMitAusgabe();
  const { V, document } = k;
  await V.depotAnlegen('situation-pdf-lesen-2026!');
  V.akteurSelbstErklaeren('Leserin');
  V.betreteApp();
  const vorher = JSON.stringify(V.getData());
  const meldungen = [];
  V.ui.toast = (text) => meldungen.push(String(text));
  V.flowImportAuto();
  const u8 = new Uint8Array(pdf);
  document.getElementById('i-datei-auto').files = [{ name: 'arzt.pdf', type: 'application/pdf', size: u8.length,
    arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length) }];
  await document.getElementById('m-ok').onclick();
  const schluss = V.STRINGS.importOhneAngaben.split('{quelle}').pop();
  assert.equal(meldungen.filter((m) => m.endsWith(schluss)).length, 1, 'ein Satz: die Datei trägt keine Angaben; gemeldet: ' + JSON.stringify(meldungen));
  assert.equal(JSON.stringify(V.getData()), vorher, 'das Depot bleibt unverändert');
});
test('[Situation·PDF·leer·Rot-Beweis] ließe der Kern den leeren Datensatz weg, trüge das PDF keine Datei', async () => {
  const alt = KERN.replace('    if (sitDatensatz) pdfDatenfassungEinbetten(doc, sitDatensatz,', '    if (sitDatensatz && sitDatensatz.felder.length) pdfDatenfassungEinbetten(doc, sitDatensatz,');
  assert.notEqual(alt, KERN, 'Vorbedingung: die Einbettung steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-situation-leer-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    assert.equal(ersterAnhang(await nurGeschuetztPdf(kopie)), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Rundweg eines blatt-eigenen Werts (30.11.2026): der Datensatz trägt ihn unter 'sit:<blatt>'. Über „Automatisch erkennen“ eingelesen,
   steht er danach wieder im Blatt. Vorher verwarf der Datensatz-Leser jedes Feld, dessen Bereich kein Sektor ist.
   Rot-Beweis: eine Kern-Kopie, deren Leser nur Sektoren kennt, bringt den Wert nicht zurück. */
const LESER_NEU = "    const def = bekannt ? feldDefFuer(sektorId, feldId) : ((sitId && feldId && !_listenSelektorZerlegen(feldId)) ? situationsFeldDefFuer(sitId, feldId) : null);\n";
async function blattRundweg(htmlPfad) {
  const quelle = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  await quelle.V.depotAnlegen('situation-pdf-2026!');
  quelle.V.akteurSelbstErklaeren('Ina');
  quelle.V.situationFeldSetzen('arzt', 'arzt_begleitung', WERT);
  quelle.V.flowSituationPdf('arzt', { zweck: 'aufbewahren' });
  assert.equal(await warteAufDateien(quelle, 1, 8000), 1, 'das PDF wurde ausgegeben');
  const u8 = new Uint8Array(await quelle.bytes(0));
  const k = ladeMitAusgabe(htmlPfad ? { htmlPfad, backen: true } : undefined);
  const { V, document } = k;
  await V.depotAnlegen('situation-pdf-lesen-2026!');
  V.akteurSelbstErklaeren('Leserin');
  V.betreteApp();
  V.ui.toast = () => {};
  V.flowImportAuto();
  document.getElementById('i-datei-auto').files = [{ name: 'arzt.pdf', type: 'application/pdf', size: u8.length,
    arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length) }];
  await document.getElementById('m-ok').onclick();
  const ok = document.getElementById('m-ok');
  if (ok && typeof ok.onclick === 'function') await ok.onclick();
  return V.liesSituation('arzt').arzt_begleitung;
}
test('[Situation·PDF·Rundweg] ein blatt-eigener Wert kommt über das PDF in sein Blatt zurück', async () => {
  assert.equal(await blattRundweg(), WERT);
});
test('[Situation·PDF·Rundweg·Rot-Beweis] ein Leser, der nur Sektoren kennt, bringt den Wert nicht zurück', async () => {
  assert.equal(KERN.split(LESER_NEU).length, 2, 'Vorbedingung: der Leser steht einmal im Kern');
  const alt = KERN.replace(LESER_NEU, '    const def = bekannt ? feldDefFuer(sektorId, feldId) : null;\n');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-situation-rundweg-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    assert.notEqual(await blattRundweg(kopie), WERT);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Der Leser nimmt ein blatt-eigenes Feld nur für das Blatt an, aus dem der Datensatz stammt; ein fremdes Blatt im selben Datensatz wird
   verworfen und genannt, nicht still geschrieben (30.11.2026). Bestehendes wird nicht ohne Wahl
   überschrieben: ein abweichender Wert steht als Konflikt, nicht als neu. */
test('[Situation·PDF·Rundweg·Grenzen] nur das eigene Blatt, und kein Überschreiben ohne Wahl', async () => {
  const k = ladeMitAusgabe({ zusatzBindungen: ['_datensatzFelder', '_importPlanZeile'] });
  const { V } = k;
  await V.depotAnlegen('situation-pdf-2026!');
  V.akteurSelbstErklaeren('Ina');
  const ds = { format: 'vivodepot-anlass', anlass: { id: 'arzt' }, felder: [
    { bereich: 'sit:arzt', feld: 'arzt_begleitung', label: 'Begleitung', wert: WERT, roh: WERT },
    { bereich: 'sit:notar', feld: 'arzt_begleitung', label: 'Fremd', wert: 'x', roh: 'x' }] };
  const r = V.__zusatz._datensatzFelder(ds);
  assert.deepEqual(r.felder.map((f) => f.sektorId), ['sit:arzt'], 'nur das eigene Blatt');
  assert.ok(r.verworfeneFelder.some((v) => v.name === 'Fremd'), 'das fremde Blatt steht unter den verworfenen');
  V.situationFeldSetzen('arzt', 'arzt_begleitung', 'Sohn Max');
  assert.equal(V.__zusatz._importPlanZeile('sit:arzt', 'arzt_begleitung', WERT).status, 'konflikt', 'Abweichendes ist ein Konflikt');
  V.situationFeldSetzen('arzt', 'arzt_begleitung', WERT);
  assert.equal(V.__zusatz._importPlanZeile('sit:arzt', 'arzt_begleitung', WERT).status, 'gleich');
});

/* Ein blatt-eigenes Feld mit Liste oder Code-Liste kommt nicht über den Datensatz: situationFeldSetzen hat die Typ-Wächter von
   sektorFeldSetzen nicht. Heute trägt kein Blatt ein solches Feld; die Probe gibt einer Kern-Kopie zwei Testfelder.
   Rot-Beweis: ohne den Wächter kämen beide an. */
const TYP_WAECHTER = "    if (def && sitId && (def.typ === 'liste' || def.codeListe)) {";
async function typFelder(mitWaechter) {
  const kopf = 'function situationsFeldDefFuer(situationId, feldId) {\n';
  assert.equal(KERN.split(kopf).length, 2, 'Vorbedingung: die Nachschlagestelle steht einmal');
  let quelle = KERN.replace(kopf, kopf + "  if (feldId === 't_liste') return { id: 't_liste', typ: 'liste', label: 'L' };\n"
    + "  if (feldId === 't_code') return { id: 't_code', typ: 'text', codeListe: 'x', label: 'C' };\n");
  if (!mitWaechter) {
    const i = quelle.indexOf(TYP_WAECHTER);
    assert.ok(i > 0, 'Vorbedingung: der Wächter steht im Kern');
    quelle = quelle.slice(0, i) + quelle.slice(quelle.indexOf('\n', i) + 1);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-situation-typ-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, quelle);
    const k = ladeMitAusgabe({ htmlPfad: kopie, backen: true, zusatzBindungen: ['_datensatzFelder'] });
    await k.V.depotAnlegen('situation-pdf-2026!');
    return k.V.__zusatz._datensatzFelder({ format: 'vivodepot-anlass', anlass: { id: 'arzt' }, felder: [
      { bereich: 'sit:arzt', feld: 't_liste', label: 'L', wert: 'a', roh: [{ a: 1 }] },
      { bereich: 'sit:arzt', feld: 't_code', label: 'C', wert: 'b', roh: 'b' },
      { bereich: 'sit:arzt', feld: 'arzt_begleitung', label: 'B', wert: WERT, roh: WERT }] });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test('[Situation·PDF·Rundweg·Typ] Liste und Code-Liste eines Blatts werden verworfen, nicht still geschrieben', async () => {
  const r = await typFelder(true);
  assert.deepEqual(r.felder.map((f) => f.feldId), ['arzt_begleitung']);
  assert.deepEqual(r.listen, []);
  assert.deepEqual(r.verworfeneFelder.map((v) => v.name).sort(), ['C', 'L']);
});
test('[Situation·PDF·Rundweg·Typ·Rot-Beweis] ohne den Wächter kämen Liste und Code-Liste an', async () => {
  const r = await typFelder(false);
  assert.ok(r.felder.some((f) => f.feldId === 't_code') || r.listen.some((l) => l.feldId === 't_liste'));
});

/* Der dritte Weg am Blatt (Maschine, PDF, QR; Regel 14.11.2026): der QR auf den Seiten trägt die eingebettete Datei byte-genau, über den
   bestehenden Weg antwortPdfQr. Gelesen werden die Module aus den Rechtecken des PDF und mit einem QR aus der eingebetteten Datei verglichen.
   Ohne Freigabe trägt die Datei nichts Geschütztes, also auch der QR nicht.
   Rot-Beweis: eine Kern-Kopie ohne den Anschluss zeichnet keinen QR. */
const QR_ANSCHLUSS = '    if (sitDatensatz) modell.qr = pdfDateiQr(';
function qrAusPdf(bytes) {
  const t = Buffer.from(bytes).toString('latin1');
  const r = [...t.matchAll(/(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) re\s*\n?f/g)].map((m) => m.slice(1, 5).map(Number));
  const breiten = new Map();
  for (const q of r) { const w = q[2].toFixed(3); breiten.set(w, (breiten.get(w) || 0) + 1); }
  const [w, anzahl] = [...breiten.entries()].sort((a, b) => b[1] - a[1])[0] || [];
  if (!w || anzahl < 50) return null;
  const k = Number(w);
  const zellen = r.filter((q) => q[2].toFixed(3) === w);
  const x0 = Math.min(...zellen.map((q) => q[0])), yOben = Math.max(...zellen.map((q) => q[1]));
  return new Set(zellen.map((q) => Math.round((yOben - q[1]) / k) + ':' + Math.round((q[0] - x0) / k)));
}
async function blattMitQr(htmlPfad, zweck) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['_antwortQrBild', '_pdfUtf8AlsBinaerstring'] }, htmlPfad ? { htmlPfad, backen: true } : {}));
  const { V } = k;
  await V.depotAnlegen('situation-pdf-2026!');
  V.akteurSelbstErklaeren('Ina');
  for (const [f, w] of Object.entries(ARZT_WERTE)) V.sektorFeldSetzen('health', f, [{ text: w, code: '' }]);
  V.situationFeldSetzen('arzt', 'arzt_begleitung', WERT);
  V.flowSituationPdf('arzt', { zweck: zweck || 'aufbewahren' });
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  const pdf = await k.bytes(0);
  return { V, pdf, anhang: ersterAnhang(pdf) };
}
test('[Situation·PDF·QR] der QR trägt die eingebettete Datei byte-genau, ohne Geschütztes', async () => {
  const { V, pdf, anhang } = await blattMitQr();
  assert.ok(anhang && anhang.includes(WERT), 'Vorbedingung: die Datei trägt die Angabe');
  const gezeichnet = qrAusPdf(pdf);
  assert.ok(gezeichnet, 'das PDF trägt einen QR');
  const erwartet = V.__zusatz._antwortQrBild(V.__zusatz._pdfUtf8AlsBinaerstring(anhang));
  assert.ok(erwartet, 'die Datei passt in einen QR');
  const soll = new Set();
  erwartet.module.forEach((zeile, r) => zeile.forEach((d, c) => { if (d) soll.add(r + ':' + c); }));
  assert.deepEqual([...gezeichnet].sort(), [...soll].sort(), 'die Module des QR sind die der eingebetteten Datei');
  for (const w of Object.values(ARZT_WERTE)) assert.ok(!anhang.includes(w), 'nichts Geschütztes in Datei und QR: ' + w);
});
test('[Situation·PDF·QR·Rot-Beweis] ohne den Anschluss trüge das Blatt keinen QR', async () => {
  const i = KERN.indexOf(QR_ANSCHLUSS);
  assert.ok(i > 0 && KERN.indexOf(QR_ANSCHLUSS, i + 1) < 0, 'Vorbedingung: der Anschluss steht einmal im Kern');
  const alt = KERN.slice(0, i) + KERN.slice(KERN.indexOf('\n', i) + 1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-situation-qr-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const { pdf } = await blattMitQr(kopie);
    assert.equal(qrAusPdf(pdf), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Das Gesprächsblatt nimmt denselben Aufruf (pdfDateiQr): sein QR trägt die eingebettete Datei (FHIR R4 Questionnaire) byte-genau.
   Rot-Beweis: ohne den Anschluss trüge es keinen QR. */
const GB_ANSCHLUSS = "  modell.qr = pdfDateiQr(einbettung, dateiBasis + '.json');";
async function gespraechsblattMitQr(htmlPfad, zweck) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['_antwortQrBild', '_pdfUtf8AlsBinaerstring'] }, htmlPfad ? { htmlPfad, backen: true } : {}));
  const { V } = k;
  await V.depotAnlegen('situation-pdf-2026!');
  V.akteurSelbstErklaeren('Ina');
  const apo = V.institutionHinzufuegen({ name: 'Apotheke am Markt', art: 'apotheke' });
  const m = V.gespraechsblattModell({ ref: apo }, null, {});
  await V.gespraechsblattPdfAusgeben(m, 'Probe_Gespraechsblatt', V.gespraechsblattQuestionnaire(m), { zweck: zweck || 'aufbewahren' });
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  const pdf = await k.bytes(0);
  return { V, pdf, anhang: ersterAnhang(pdf) };
}
test('[Gesprächsblatt·PDF·QR] der QR trägt die eingebettete Datei byte-genau, über denselben Aufruf', async () => {
  const { V, pdf, anhang } = await gespraechsblattMitQr();
  assert.match(JSON.parse(anhang).resourceType, /^Questionnaire(Response)?$/, 'Vorbedingung: die Datei ist der FHIR-Fragebogen');
  const gezeichnet = qrAusPdf(pdf);
  assert.ok(gezeichnet, 'das Gesprächsblatt trägt einen QR');
  const erwartet = V.__zusatz._antwortQrBild(V.__zusatz._pdfUtf8AlsBinaerstring(anhang));
  assert.ok(erwartet, 'die Datei passt in einen QR');
  const soll = new Set();
  erwartet.module.forEach((zeile, r) => zeile.forEach((d, c) => { if (d) soll.add(r + ':' + c); }));
  assert.deepEqual([...gezeichnet].sort(), [...soll].sort());
  assert.equal(KERN.split(GB_ANSCHLUSS).length, 2, 'ein Aufruf, keine zweite Fassung');
});
test('[Gesprächsblatt·PDF·QR·Rot-Beweis] ohne den Anschluss trüge das Gesprächsblatt keinen QR', async () => {
  const alt = KERN.replace(GB_ANSCHLUSS, '');
  assert.notEqual(alt, KERN, 'Vorbedingung: der Anschluss steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-gespraechsblatt-qr-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const { pdf } = await gespraechsblattMitQr(kopie);
    assert.equal(qrAusPdf(pdf), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Das Nein der Person geht vor (Einbett-Frage, Spezifikation 4.7.2): ohne Datenfassung trägt das PDF keine Datei und der QR keine Daten,
   an beiden Blättern. Rot-Beweis: zeichnete der Kern den QR unabhängig von der Antwort, stünde er auch nach dem Nein auf der Seite. */
const QR_NUR_MIT_DATEI = '  if (mitDaten && Array.isArray(doc.__vdQrSpaeter))';
for (const [name, erzeugen] of [['Situationsblatt', blattMitQr], ['Gesprächsblatt', gespraechsblattMitQr]]) {
  test('[' + name + '·PDF·QR·Nein] mit Nein zur Einbett-Frage weder Datei noch QR', async () => {
    const { pdf, anhang } = await erzeugen(undefined, 'hochladen');
    assert.equal(anhang, null, 'keine Datei');
    assert.equal(qrAusPdf(pdf), null, 'kein QR');
  });
}
test('[Blatt·PDF·QR·Nein·Rot-Beweis] zeichnete der Kern den QR ohne Rücksicht auf die Antwort, stünde er nach dem Nein auf der Seite', async () => {
  assert.equal(KERN.split(QR_NUR_MIT_DATEI).length, 2, 'Vorbedingung: die Bedingung steht einmal im Kern');
  const alt = KERN.replace(QR_NUR_MIT_DATEI, '  if (Array.isArray(doc.__vdQrSpaeter))');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-blatt-qr-nein-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const { pdf } = await blattMitQr(kopie, 'hochladen');
    assert.ok(qrAusPdf(pdf), 'der QR stünde da');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Das PDF an die Stelle (Antwort-PDF) nimmt denselben QR-Block wie die Blätter, ein Weg: mit Ja trägt sein QR die Zieldatei,
   mit Nein steht weder Datei noch QR da. Rot-Beweis: zeichnete es seinen QR wieder sofort, stünde er auch nach dem Nein auf der Seite. */
const ANTWORT_ANSCHLUSS = '  y = pdfQrBlockZeichnen(doc, m.qr, RAND, y, SB, SH - FUSS);';
async function antwortPdfMitQr(htmlPfad, zweck) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['_antwortQrBild', '_pdfUtf8AlsBinaerstring'] }, htmlPfad ? { htmlPfad, backen: true } : {}));
  const { V } = k;
  await V.depotAnlegen('antwort-pdf-qr-2026!');
  V.akteurSelbstErklaeren('Ina');
  V.sektorFeldSetzen('identity', 'givenName', 'Elisabeth');
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Meldebehörde Beispielstadt', zweck: 'Anmeldung einer Wohnung',
    grundlage: '§ 17 BMG', vorgang: 'WA-QR-1', gestelltAm: '2026-11-30', gueltigBis: '2099-12-31',
    felder: [{ kennung: 'identity.givenName', zweck: 'Name', pflicht: true }], antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' } };
  const ds = V.anfrageAntwortDatensatz(anfrage, { sensibel: true });
  ds.zieldatei = { inhalt: '{"givenName":"Elisabeth"}', dateiname: 'antwort.json', mime: 'application/json' };
  V.antwortPdfAusgeben({ von: anfrage.von, anfrage }, ds, JSON.stringify({ givenName: 'Elisabeth' }), null, null, { zweck: zweck || 'aufbewahren' });
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  return { V, ds, pdf: await k.bytes(0) };
}
test('[Antwort·PDF·QR] mit Ja trägt der QR die Zieldatei, über denselben Block wie die Blätter', async () => {
  assert.equal(KERN.split(ANTWORT_ANSCHLUSS).length, 2, 'der Block steht einmal im Antwort-PDF');
  const { V, ds, pdf } = await antwortPdfMitQr();
  const gezeichnet = qrAusPdf(pdf);
  assert.ok(gezeichnet, 'das PDF trägt einen QR');
  const erwartet = V.__zusatz._antwortQrBild(V.__zusatz._pdfUtf8AlsBinaerstring(ds.zieldatei.inhalt));
  const soll = new Set();
  erwartet.module.forEach((zeile, r) => zeile.forEach((d, c) => { if (d) soll.add(r + ':' + c); }));
  assert.deepEqual([...gezeichnet].sort(), [...soll].sort());
});
test('[Antwort·PDF·QR·Nein] mit Nein zur Einbett-Frage weder Datei noch QR', async () => {
  const { pdf } = await antwortPdfMitQr(undefined, 'hochladen');
  assert.equal(ersterAnhang(pdf), null, 'keine Datei');
  assert.equal(qrAusPdf(pdf), null, 'kein QR');
});
test('[Antwort·PDF·QR·Nein·Rot-Beweis] zeichnete das Antwort-PDF seinen QR sofort, stünde er nach dem Nein auf der Seite', async () => {
  const alt = KERN.replace(ANTWORT_ANSCHLUSS, '  if (m.qr && m.qr.module) { pdfQrModuleZeichnen(doc, m.qr.module, RAND, y + 14, 140); y += 176; }');
  assert.notEqual(alt, KERN);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-antwort-qr-nein-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const { pdf } = await antwortPdfMitQr(kopie, 'hochladen');
    assert.ok(qrAusPdf(pdf), 'der QR stünde da');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Am Gesprächsblatt nehmen QR und Anhang denselben Gegenstand (einbettung). Rot-Beweis: bettete der Kern einen anderen Gegenstand ein
   als den, den der QR trägt, wichen QR und Datei voneinander ab. */
const GB_EINBETTUNG = "  pdfDatenfassungEinbetten(doc, einbettung, dateiBasis + '.json');";
test('[Gesprächsblatt·PDF·QR·Gegenstand·Rot-Beweis] mit einem anderen Gegenstand im Anhang trüge der QR nicht die Datei', async () => {
  assert.equal(KERN.split(GB_EINBETTUNG).length, 2, 'Vorbedingung: der Anhang nimmt einbettung');
  const alt = KERN.replace(GB_EINBETTUNG, "  pdfDatenfassungEinbetten(doc, Object.assign({}, einbettung, { id: 'anders' }), dateiBasis + '.json');");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-gespraechsblatt-qr-gegenstand-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const { V, pdf, anhang } = await gespraechsblattMitQr(kopie);
    const erwartet = V.__zusatz._antwortQrBild(V.__zusatz._pdfUtf8AlsBinaerstring(anhang));
    const soll = new Set();
    erwartet.module.forEach((zeile, r) => zeile.forEach((d, c) => { if (d) soll.add(r + ':' + c); }));
    assert.notDeepEqual([...qrAusPdf(pdf)].sort(), [...soll].sort());
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Passt der QR-Block nicht mehr auf die Seite, legt erst das Zeichnen die neue Seite an: mit Nein bleibt keine leere Folgeseite,
   die Seitenzahl ist die ohne QR-Block. Rot-Beweis: legte der Block die Seite schon beim Planen an, stünde sie nach dem Nein leer da. */
const QR_SEITE_SPAETER = '  if (neueSeite) { doc.__vdQrNeueSeite = true; return y; }';
async function qrBlockAmSeitenende(htmlPfad, zweck) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['pdfQrBlockZeichnen', 'pdfFussZeichnen', 'pdfAusgabeBlob', 'antwortPdfQr', '_pdfAnhangEinbetten', 'situationPdfMeta'] }, htmlPfad ? { htmlPfad, backen: true } : {}));
  await k.V.depotAnlegen('qr-seitenende-2026!');
  k.V.akteurSelbstErklaeren('Ina');
  const Z = k.V.__zusatz;
  const doc = new (echtesJsPdf().jsPDF)({ unit: 'pt', format: 'a4' });
  const SB = doc.internal.pageSize.getWidth(), SH = doc.internal.pageSize.getHeight();
  Z._pdfAnhangEinbetten(doc, '{"probe":"QR am Seitenende"}', 'probe.json', 'Data', null, 'application/json');
  const qr = Z.antwortPdfQr({ inhalt: '{"probe":"QR am Seitenende"}', dateiname: 'probe.json' });
  assert.ok(qr && qr.module, 'Vorbedingung: die Datei passt in einen QR');
  Z.pdfQrBlockZeichnen(doc, qr, 56, SH - 120, SB, SH - 48);
  Z.pdfFussZeichnen(doc, Z.situationPdfMeta({ titel: 'Probe' }), SB, SH, 56);
  const blob = await Z.pdfAusgabeBlob(doc, zweck);
  assert.ok(blob, 'das PDF entstand');
  return { seiten: doc.internal.getNumberOfPages(), pdf: Buffer.from(await blob.arrayBuffer()) };
}
test('[QR-Block·Seitenende] mit Ja steht der QR auf einer neuen Seite, mit Nein gibt es sie nicht', async () => {
  const ja = await qrBlockAmSeitenende(undefined, 'aufbewahren');
  assert.equal(ja.seiten, 2, 'mit Ja: der QR auf der Folgeseite');
  assert.ok(qrAusPdf(ja.pdf), 'mit Ja: QR gezeichnet');
  const nein = await qrBlockAmSeitenende(undefined, 'hochladen');
  assert.equal(nein.seiten, 1, 'mit Nein: Seitenzahl ohne QR-Block, keine leere Folgeseite');
  assert.equal(qrAusPdf(nein.pdf), null, 'mit Nein: kein QR');
});
test('[QR-Block·Seitenende·Rot-Beweis] legte der Block die Seite beim Planen an, bliebe sie nach dem Nein leer', async () => {
  assert.equal(KERN.split(QR_SEITE_SPAETER).length, 2, 'Vorbedingung: die Stelle steht einmal im Kern');
  const alt = KERN.replace(QR_SEITE_SPAETER, '  if (neueSeite) { doc.addPage(); doc.__vdQrNeueSeite = true; return y; }');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-qr-seitenende-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const { seiten } = await qrBlockAmSeitenende(kopie, 'hochladen');
    assert.equal(seiten, 2, 'die leere Folgeseite stünde da');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Was spät gezeichnet wird (QR-Block, der Fuß danach), prüft dieselbe Schriftprüfung (PDF/A): eine Lücke im Fuß gibt keine Datei.
   Rot-Beweis: ohne die Prüfung nach dem späten Zeichnen entstünde die Datei mit dem ungedeckten Zeichen. */
const SPAETE_SCHRIFTPRUEFUNG = '  if (Array.isArray(doc._pdfSchriftLuecken) && doc._pdfSchriftLuecken.length > luecken) {';
const OHNE_DECKUNG = '\u{13000}';
async function spaeterFussMitLuecke(htmlPfad) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['pdfQrBlockZeichnen', 'pdfFussZeichnen', 'pdfAusgabeBlob', 'antwortPdfQr', 'situationPdfMeta', '_pdfSchriftPruefungInstallieren'] }, htmlPfad ? { htmlPfad, backen: true } : {}));
  await k.V.depotAnlegen('qr-schrift-2026!');
  k.V.akteurSelbstErklaeren('Ina');
  const Z = k.V.__zusatz;
  const doc = new (echtesJsPdf().jsPDF)({ unit: 'pt', format: 'a4' });
  Z._pdfSchriftPruefungInstallieren(doc);
  const SB = doc.internal.pageSize.getWidth(), SH = doc.internal.pageSize.getHeight();
  Z.pdfQrBlockZeichnen(doc, Z.antwortPdfQr({ inhalt: '{"probe":1}', dateiname: 'probe.json' }), 56, SH - 120, SB, SH - 48);
  Z.pdfFussZeichnen(doc, Object.assign(Z.situationPdfMeta({ titel: 'Probe' }), { generierer: 'Ina ' + OHNE_DECKUNG }), SB, SH, 56);
  assert.equal((doc._pdfSchriftLuecken || []).length, 0, 'Vorbedingung: der Fuß wartet, vor der Ausgabe ist nichts gezeichnet');
  const blob = await Z.pdfAusgabeBlob(doc, 'aufbewahren');
  return { blob, luecken: doc._pdfSchriftLuecken || [] };
}
test('[QR-Block·Schrift] die Schriftprüfung sieht den spät gezeichneten Fuß: eine Lücke darin gibt keine Datei', async () => {
  const { blob, luecken } = await spaeterFussMitLuecke();
  assert.ok(luecken.some((f) => (f.zeichen || []).includes(OHNE_DECKUNG)), 'die Lücke im Fuß ist erkannt');
  assert.equal(blob, null, 'keine Datei mit ungedecktem Zeichen');
});
test('[QR-Block·Schrift·Rot-Beweis] ohne die Prüfung nach dem späten Zeichnen entstünde die Datei', async () => {
  assert.equal(KERN.split(SPAETE_SCHRIFTPRUEFUNG).length, 2, 'Vorbedingung: die Prüfung steht einmal im Kern');
  const zeile = KERN.slice(KERN.indexOf(SPAETE_SCHRIFTPRUEFUNG), KERN.indexOf('\n', KERN.indexOf(SPAETE_SCHRIFTPRUEFUNG)) + 1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-qr-schrift-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, KERN.replace(zeile, ''));
    const { blob } = await spaeterFussMitLuecke(kopie);
    assert.ok(blob, 'die Datei entstünde');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Im Antwort-PDF steht der QR wie an den Blättern als Letztes vor dem Fuß: der Hinweis auf den Anhang steht immer davor, auch wenn
   der QR eine neue Seite braucht. Rot-Beweis: in der alten Reihenfolge (QR-Block, dann Hinweis) stünde der Hinweis hinter dem QR. */
const ANTWORT_REIHENFOLGE = "  if (m.anhang) { y += 6; absatz(m.anhang, 'normal', 9, GRAU); }\n";
async function antwortReihenfolge(htmlPfad, fuellung) {
  const k = ladeMitAusgabe(Object.assign({ zusatzBindungen: ['zeichneAntwortKopiePdf', 'antwortPdfModell', 'pdfAusgabeBlob', 'situationPdfMeta'] }, htmlPfad ? { htmlPfad, backen: true } : {}));
  const { V } = k;
  await V.depotAnlegen('antwort-reihenfolge-2026!');
  V.akteurSelbstErklaeren('Ina');
  V.sektorFeldSetzen('identity', 'givenName', 'Elisabeth');
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Meldebehörde Beispielstadt', zweck: 'Anmeldung einer Wohnung',
    grundlage: '§ 17 BMG', vorgang: 'WA-QR-2', gestelltAm: '2026-11-30', gueltigBis: '2099-12-31',
    felder: [{ kennung: 'identity.givenName', zweck: 'Name', pflicht: true }], antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' } };
  const ds = V.anfrageAntwortDatensatz(anfrage, { sensibel: true });
  ds.zieldatei = { inhalt: '{"givenName":"Elisabeth"}', dateiname: 'antwort.json', mime: 'application/json' };
  const Z = V.__zusatz;
  const m = Z.antwortPdfModell({ von: anfrage.von, anfrage }, ds, null);
  assert.ok(m.qr && m.anhang, 'Vorbedingung: QR und Hinweis auf den Anhang');
  m.abschnitte = (m.abschnitte || []).concat([{ titel: 'Füllung', saetze: Array(fuellung).fill('Eine Zeile, die den Rest der Seite füllt.'), zeilen: [] }]);
  const doc = new (echtesJsPdf().jsPDF)({ unit: 'pt', format: 'a4' });
  const seite = () => doc.internal.getCurrentPageInfo().pageNumber;
  const anhangText = String(m.anhang).replace(/\s+/g, ' ');
  const spur = {};
  let spaet = false;
  const text = doc.text.bind(doc), rect = doc.rect.bind(doc);
  doc.text = function (t, x, y, o) {
    const s = [].concat(t).join(' ').trim();
    if (!spaet && !spur.anhang && s.length > 8 && anhangText.startsWith(s.slice(0, 20))) spur.anhang = { seite: seite(), y };
    return text(t, x, y, o);
  };
  doc.rect = function (x, y, w, h, st) { if (spaet && !spur.qr) spur.qr = { seite: seite(), y }; return rect(x, y, w, h, st); };
  Z.zeichneAntwortKopiePdf(doc, m, Z.situationPdfMeta({ titel: m.titel }));
  spaet = true;
  await Z.pdfAusgabeBlob(doc, 'aufbewahren');
  assert.ok(spur.anhang && spur.qr, 'Hinweis und QR sind gezeichnet');
  return spur;
}
const vorDem = (a, b) => a.seite < b.seite || (a.seite === b.seite && a.y < b.y);
test('[Antwort·PDF·Reihenfolge] der Hinweis auf den Anhang steht vor dem QR, auch wenn der QR eine neue Seite braucht', async () => {
  let neueSeite = false;
  for (let n = 0; n <= 60; n += 3) {
    const spur = await antwortReihenfolge(undefined, n);
    assert.ok(vorDem(spur.anhang, spur.qr), 'Füllung ' + n + ': Hinweis vor dem QR');
    if (spur.qr.seite > spur.anhang.seite) neueSeite = true;
  }
  assert.ok(neueSeite, 'Vorbedingung: in einem Fall braucht der QR eine neue Seite');
});
test('[Antwort·PDF·Reihenfolge·Rot-Beweis] in der alten Reihenfolge stünde der Hinweis hinter dem QR', async () => {
  const BLOCK = '  y = pdfQrBlockZeichnen(doc, m.qr, RAND, y, SB, SH - FUSS);\n';
  const i = KERN.indexOf(ANTWORT_REIHENFOLGE);
  assert.ok(i > 0 && KERN.split(ANTWORT_REIHENFOLGE).length === 2, 'Vorbedingung: der Hinweis steht einmal im Kern');
  const j = KERN.indexOf(BLOCK, i);
  assert.ok(j > i && j - i < 600, 'Vorbedingung: der QR-Block folgt dem Hinweis');
  const alt = KERN.slice(0, i) + BLOCK + KERN.slice(i + ANTWORT_REIHENFOLGE.length, j) + ANTWORT_REIHENFOLGE + KERN.slice(j + BLOCK.length);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-antwort-reihenfolge-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, alt);
    const spur = await antwortReihenfolge(kopie, 0);
    assert.ok(!vorDem(spur.anhang, spur.qr), 'der Hinweis stünde hinter dem QR');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
