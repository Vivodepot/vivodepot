'use strict';
/* Befund FREIGABE-PERSON-STUMM, Blatt-Weg, Datenfassung: Am Situations-PDF hängt der Anlass-Datensatz (Hülle des Anlasses) als
   Datenfassung. Geht eine geschützte Zeile nach der Regel der Herausgabe mit (Entscheidung 17.11.2026: beim Arzttermin die
   Zweckfelder), steht sie im PDF-Text — und muss dann auch in der Datenfassung stehen: PDF-Text und Datenfassung tragen dasselbe.
   Sonst fehlt sie in beiden und wird in der Datenfassung als zurückgehalten gezählt. Gemessen an echten Blättern (`geburt` mit
   dem geschützten eigenen Feld `geburt_klinik`; `arzt` mit dem Zweckfeld Medikation). Einen Schalter je Zeile gibt es nicht. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'pw';
const SIT = 'geburt';
const ADR = 'sit:geburt.geburt_klinik';
const WERT = 'Klinik am Nordpark';

async function offen() {
  const k = ladeKern({ zusatzBindungen: ['situationPdfDatensatz'] });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('B');
  k.V.situationFeldSetzen(SIT, 'geburt_klinik', WERT);
  k.Z = k.V.__zusatz || {};
  return k;
}
const pdfText = (k) => JSON.stringify(k.V.situationModell(SIT));
const datenfassung = (k) => k.Z.situationPdfDatensatz(SIT);

test('[Datenfassung·Vorbedingung] das Feld ist geschützt und die Datenfassung ist der Anlass-Datensatz', async () => {
  const k = await offen();
  const ds = datenfassung(k);
  assert.ok(ds && Array.isArray(ds.felder), 'die Datenfassung ist der Anlass-Datensatz');
  assert.ok(!pdfText(k).includes(WERT), 'ohne Freigabe nicht im PDF-Text: das Feld ist geschützt');
});

test('[Datenfassung·Aus] ohne Freigabe fehlt die Angabe in PDF-Text und Datenfassung, die Datenfassung zählt sie als zurückgehalten', async () => {
  const k = await offen();
  const ds = datenfassung(k);
  assert.ok(!JSON.stringify(ds.felder).includes(WERT), 'nicht in der Datenfassung');
  assert.ok(ds.zurueckgehalten.sensibel >= 1, 'gezählt, nicht verschwiegen');
});

const ARZT = 'arzt';
const DIAGNOSE = 'Probe-Mittel 5 mg morgens';   // Medikation: Zweckfeld des Arzttermins in jeder Fassung
async function arztOffen() {
  const k = ladeKern({ zusatzBindungen: ['situationPdfDatensatz'] });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('B');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: DIAGNOSE, code: '' }]);
  k.Z = k.V.__zusatz || {};
  return k;
}

test('[Datenfassung·Arzttermin] das Zweckfeld steht ohne Schalter im PDF-Text UND in der Datenfassung', async () => {
  const k = await arztOffen();
  assert.ok(JSON.stringify(k.V.situationModell(ARZT)).includes(DIAGNOSE), 'PDF-Text');
  assert.ok(JSON.stringify(k.Z.situationPdfDatensatz(ARZT).felder).includes(DIAGNOSE), 'Datenfassung');
});

test('[Datenfassung·Person schützt] was die Person selbst schützt, bleibt auch beim Arzttermin in PDF-Text und Datenfassung draußen', async () => {
  const k = await arztOffen();
  k.V.sensibelFeldSetzen('health', 'medicationOngoing', true);
  assert.ok(!JSON.stringify(k.V.situationModell(ARZT)).includes(DIAGNOSE), 'nicht im PDF-Text');
  assert.ok(!JSON.stringify(k.Z.situationPdfDatensatz(ARZT).felder).includes(DIAGNOSE), 'nicht in der Datenfassung');
});

/* Liste mit geschütztem Unterfeld (Hinweis der Gegenlesung): die Person hat die Kontenliste selbst geschützt. Sie bleibt in PDF-Text
   UND Datenfassung draußen, mit ihr das Unterfeld IBAN. Gemessen am echten Blatt `einfach-so`. */
test('[Datenfassung·Liste] selbst geschützte Liste: sie bleibt mit dem Unterfeld in PDF-Text und Datenfassung gleich draußen', async () => {
  const k = ladeKern({ zusatzBindungen: ['situationPdfDatensatz'] });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('B');
  const Z = k.V.__zusatz;
  k.V.listenEintragHinzufuegen('finance', 'accounts', { note: 'Hausbank Nord', accountType: 'Girokonto', iban: 'DE02120300000000202051' });
  k.V.sensibelFeldSetzen('finance', 'accounts', true);
  const text = () => JSON.stringify(k.V.situationModell('einfach-so'));
  const daten = () => JSON.stringify(Z.situationPdfDatensatz('einfach-so').felder);
  assert.ok(!text().includes('Hausbank Nord') && !daten().includes('Hausbank Nord'), 'die geschützte Liste fehlt in beiden');
  assert.ok(!text().includes('DE02120300000000202051') && !daten().includes('DE02120300000000202051'), 'IBAN in keinem');
});

/* Eine Kern-Kopie mit genau einer Änderung, als volles Produkt geladen; das Wegwerf-Verzeichnis wird geräumt. */
async function mitKernKopie(stelle, ersatz, opts, fn) {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(stelle).length, 2, 'die Mutationsstelle steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rot-kopie-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.replace(stelle, ersatz));
    return await fn(ladeKern(Object.assign({ htmlPfad: datei, backen: true }, opts)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Datenfassung·Rot-Beweis] liest die Datenfassung die Regel des Blatts nicht, fehlt das Zweckfeld dort', async () => {
  await mitKernKopie('anlassDatensatz(sitId, { sensibel: false, freigegeben: blattDruckFreiAdressen(sitId), anker })',
    'anlassDatensatz(sitId, { sensibel: false, freigegeben: new Set(), anker })',
    { zusatzBindungen: ['situationPdfDatensatz'] }, async (k) => {
      await k.V.depotAnlegen(PW);
      k.V.akteurSelbstErklaeren('B');
      k.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: DIAGNOSE, code: '' }]);
      assert.ok(JSON.stringify(k.V.situationModell(ARZT)).includes(DIAGNOSE), 'Vorbedingung: im PDF-Text');
      assert.ok(!JSON.stringify(k.V.__zusatz.situationPdfDatensatz(ARZT).felder).includes(DIAGNOSE), 'die Probe [Datenfassung·Arzttermin] fiele');
    });
});
