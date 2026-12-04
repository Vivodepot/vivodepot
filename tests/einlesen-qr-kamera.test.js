'use strict';
/* QR-EINGANG (30.11.2026, Lücke „rein und raus“): Der Kern druckt einen Daten-QR (anlassAusgaben → anlassQrTeile, Serie VDQR|), konnte
   ihn aber selbst nicht lesen. Angeschlossen ist der bestehende Kamera-Baustein (ANFRAGE-KAMERA) an die EINE Einlesestelle: der Dialog
   „Automatisch erkennen“ (flowImportAuto) trägt den Knopf, der vollständige Fund geht als Datei in importAutoDatei — dieselbe Erkennung,
   dieselbe Prüfung, dieselbe Vorschau mit Bestätigung. Hier ohne Kamera geprüft:
   (1) eine Serie in beliebiger Reihenfolge, mit doppeltem Teil, ergibt genau den gedruckten Datensatz; ein fehlender Teil wird benannt;
       ein Teil einer fremden Serie wird nicht angehängt;
   (2) der Fund führt in dieselbe Vorschau wie dieselbe Datei; vor der Bestätigung ändert sich das Depot nicht, danach steht der Wert dort
       (Rundweg „QR gescannt → Wert im Depot“);
   (3) ohne Kamera nennt der Dialog den Grund, und die Datei-Auswahl bleibt.
   (4) ein QR, dessen Inhalt die Einlesestelle nicht erkennt (ein Link, eine fremde Serie), beendet das Lesen nicht: die Kamera liest
       weiter und sagt „kein Daten-QR“ (Gegenlesung Kryptografie, NIEDRIG, 30.11.2026); ein einzelner Datensatz-QR ist sofort fertig.
   Rot-Beweis: In einer Kernkopie, in der der Fund nicht an importAutoDatei geht, findet (2) keine Vorschau. Die Kamera selbst prüft die
   E2E-Probe der Anfrage (tests/e2e/anfrage-kamera.spec.js); beide Wege nutzen dieselbe Schleife (_anfrageKameraVerdrahten). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, HTML_PATH } = require('./load-kern.js');

const PW = 'probe-passwort-qr-eingang-2026-11-30';
const BINDUNGEN = ['einlesenKameraFund', 'einlesenKameraArt', 'flowImportAuto', 'qrTeilePacken'];

async function frisch(opts) {
  const k = ladeKern(Object.assign({ zusatzBindungen: BINDUNGEN }, opts));
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  k.V.betreteApp();
  return k;
}
/* Ein Daten-QR aus dem eigenen Ausgang des Kerns: der Anlass „Pflegeheim“ mit einer Diagnose, in Teilen zu 200 Zeichen. */
async function gedruckterQr() {
  const k = await frisch();
  const sel = k.V.kennungZuSelektor('health.chronicConditionsDiagnoses');
  k.V.sektorFeldSetzen(sel.sektorId, sel.feldId, [{ text: 'Diabetes Typ 2' }]);
  const a = k.V.anlassAusgaben('pflegeheimakut', { sensibel: true, maxNutzlast: 200 });
  return { rahmen: a.qr.teile.map((t) => t.rahmen), text: JSON.stringify(a.datensatz) };
}
async function lies(Z, rahmenFolge) {
  let g = [], f = null;
  for (const r of rahmenFolge) { f = await Z.einlesenKameraFund(g, r); g = f.gesammelt; }
  return f;
}
const modal = (document) => document.getElementById('modal-inhalt').innerHTML;

test('[QR-Eingang·Serie] Teile in beliebiger Reihenfolge und doppelt ergeben genau den gedruckten Datensatz; ein fehlender Teil wird benannt', async () => {
  const qr = await gedruckterQr();
  assert.ok(qr.rahmen.length > 2, 'Vorbedingung: der Datensatz ist mehrteilig');
  const { V } = await frisch();
  const Z = V.__zusatz;
  const f = await lies(Z, [qr.rahmen[1], qr.rahmen[1]].concat(qr.rahmen.slice(2).reverse(), [qr.rahmen[0]]));
  assert.equal(f.fertig, true);
  assert.equal(f.text, qr.text, 'zusammengesetzt steht derselbe Datensatz, Zeichen für Zeichen');
  const ohne = await lies(Z, qr.rahmen.slice(1));
  assert.equal(ohne.fertig, false);
  assert.deepEqual([ohne.grund, ohne.empfangen, ohne.gesamt], ['unvollstaendig', qr.rahmen.length - 1, qr.rahmen.length], 'Teil i von n wird gesagt');
  const fremd = await Z.einlesenKameraFund([qr.rahmen[0]], 'VDQR|zzzzzz|1/2|{"x":');
  assert.deepEqual([fremd.fertig, fremd.grund], [false, 'kein-datensatz'], 'eine fremde Serie wird nicht angehängt');
});

/* Der Fund geht durch die Einlesestelle. Leer = gut. */
async function maengelRundweg(k, text) {
  const f = [];
  const vorher = JSON.stringify(k.V.getData().sektoren || null);
  k.V.flowImportAuto(undefined);
  const art = k.V.__zusatz.einlesenKameraArt(undefined);
  art.schliessen = () => {};
  await art.fertig(text);
  const m = modal(k.document);
  if (!m.includes('Diabetes Typ 2')) { f.push('keine Vorschau mit dem Wert'); return f; }
  if (JSON.stringify(k.V.getData().sektoren || null) !== vorher) f.push('vor der Bestätigung wurde ins Depot geschrieben');
  const ok = k.document.getElementById('m-ok');
  if (ok && typeof ok.onclick === 'function') await ok.onclick();
  if (!/Diabetes Typ 2/.test(JSON.stringify(k.V.getData().sektoren || null))) f.push('nach der Bestätigung fehlt der Wert im Depot');
  return f;
}

test('[QR-Eingang·Rundweg] QR gescannt → dieselbe Vorschau wie die Datei → nach Bestätigung steht der Wert im Depot', async () => {
  const qr = await gedruckterQr();
  const k = await frisch();
  const f = await lies(k.V.__zusatz, qr.rahmen);
  assert.deepEqual(await maengelRundweg(k, f.text), []);
});

test('[QR-Eingang·Dialog] ohne Kamera nennt der Dialog „Automatisch erkennen“ den Grund, und die Datei-Auswahl bleibt', async () => {
  const k = await frisch();
  k.V.flowImportAuto(undefined);
  const m = modal(k.document);
  assert.ok(m.includes('id="i-datei-auto"'), 'die Datei-Auswahl bleibt');
  assert.ok(m.includes('id="einlesen-kamera-meldung"') && m.includes(k.V.escapeHTML(k.V.STRINGS.anfrageKameraGehtNicht)), 'der Grund steht da');
  assert.ok(!m.includes('einlesen-kamera-start'), 'kein Knopf ohne Leser');
});

/* Ein nicht erkannter Inhalt lässt weiterlesen. Leer = gut. */
async function maengelWeiterlesen(Z, qr) {
  const f = [];
  const link = await Z.einlesenKameraFund([], 'https://example.org/irgendwas');
  if (link.fertig || link.grund !== 'kein-datensatz') f.push('ein Link stoppt die Kamera');
  const fremd = Z.qrTeilePacken('kein Datensatz, nur Text. '.repeat(40), 200).map((x) => x.rahmen);
  let g = [], r = null;
  for (const x of fremd) { r = await Z.einlesenKameraFund(g, x); g = r.gesammelt; }
  if (r.fertig || r.grund !== 'kein-datensatz' || r.gesammelt.length) f.push('eine vollständige fremde Serie stoppt die Kamera');
  const einzeln = await Z.einlesenKameraFund([], qr.text);
  if (!einzeln.fertig || einzeln.text !== qr.text) f.push('ein einzelner Datensatz-QR ist nicht fertig');
  return f;
}

test('[QR-Eingang·weiterlesen] ein nicht erkannter QR lässt die Kamera weiterlesen und nennt den Satz; ein Datensatz-QR ist fertig', async () => {
  const qr = await gedruckterQr();
  const { V } = await frisch();
  assert.deepEqual(await maengelWeiterlesen(V.__zusatz, qr), []);
});

test('[QR-Eingang·weiterlesen·Rot-Beweis] ohne die Erkennung im Fund stoppte ein Link die Kamera', async () => {
  const kern = fs.readFileSync(HTML_PATH, 'utf8');
  const stelle = "return erkannt(t) ? { fertig: true, text: t, gesammelt, grund: null } : { fertig: false, text: null, gesammelt, grund: 'kein-datensatz' };";
  assert.equal(kern.split(stelle).length, 2, 'die Mutationsstelle steht genau einmal');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qr-weiter-rot-'));
  try {
    const kopie = path.join(tmp, 'vivodepot.html');
    fs.writeFileSync(kopie, kern.replace(stelle, 'return { fertig: true, text: t, gesammelt, grund: null };'), 'utf8');
    const Z = ladeKern({ htmlPfad: kopie, zusatzBindungen: BINDUNGEN, backen: true }).V.__zusatz;   // die Kopie als volles Produkt, wie oben
    const qr = await gedruckterQr();
    assert.ok((await maengelWeiterlesen(Z, qr)).includes('ein Link stoppt die Kamera'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('[QR-Eingang·Rot-Beweis] geht der Fund nicht an importAutoDatei, findet der Rundweg keine Vorschau', async () => {
  const kern = fs.readFileSync(HTML_PATH, 'utf8');
  const stelle = 'fertig(text) { return importAutoDatei(einlesenKameraDatei(text), sektorId, this.schliessen); },';
  assert.equal(kern.split(stelle).length, 2, 'die Mutationsstelle steht genau einmal');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qr-eingang-rot-'));
  try {
    const kopie = path.join(tmp, 'vivodepot.html');
    fs.writeFileSync(kopie, kern.replace(stelle, 'fertig(text) { return Promise.resolve(); },'), 'utf8');
    const k = ladeKern({ htmlPfad: kopie, zusatzBindungen: BINDUNGEN, backen: true });   // die Kopie als volles Produkt
    await k.V.depotAnlegen(PW); k.V.akteurSelbstErklaeren('Tester'); k.V.betreteApp();
    const qr = await gedruckterQr();
    const f = await lies(k.V.__zusatz, qr.rahmen);
    assert.deepEqual(await maengelRundweg(k, f.text), ['keine Vorschau mit dem Wert']);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
