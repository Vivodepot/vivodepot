'use strict';
/* Befund FREIGABE-PERSON-STUMM, Blatt-Weg, Datenfassung: Am Situations-PDF hängt der Anlass-Datensatz (Hülle des Anlasses) als
   Datenfassung. Gibt die Person eine geschützte Zeile am Blatt mit „auch im Druck“ frei, steht sie im PDF-Text — und muss dann
   auch in der Datenfassung stehen: PDF-Text und Datenfassung tragen dasselbe. Ohne Freigabe fehlt sie in beiden und wird in der
   Datenfassung als zurückgehalten gezählt. Gemessen an einem echten Blatt (`geburt`, geschütztes eigenes Feld `geburt_klinik`). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'pw';
const SIT = 'geburt';
const ADR = 'sit:geburt.geburt_klinik';
const WERT = 'Klinik am Nordpark';

async function offen() {
  const k = ladeKern({ zusatzBindungen: ['blattDruckFreigabeSetzen', 'situationPdfDatensatz'] });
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

test('[Datenfassung·An] mit „auch im Druck“ steht die Angabe im PDF-Text UND in der Datenfassung', async () => {
  const k = await offen();
  const vorher = datenfassung(k).zurueckgehalten.sensibel;
  k.Z.blattDruckFreigabeSetzen(SIT, ADR, true);
  assert.ok(pdfText(k).includes(WERT), 'PDF-Text');
  const ds = datenfassung(k);
  assert.ok(JSON.stringify(ds.felder).includes(WERT), 'Datenfassung');
  assert.equal(ds.zurueckgehalten.sensibel, vorher - 1, 'nicht mehr als zurückgehalten gezählt');
  k.Z.blattDruckFreigabeSetzen(SIT, ADR, false);
  assert.ok(!pdfText(k).includes(WERT) && !JSON.stringify(datenfassung(k).felder).includes(WERT), 'zurückgenommen: aus beiden wieder draußen');
});

/* Liste mit geschütztem Unterfeld (Hinweis der Gegenlesung): die Person hat die Kontenliste selbst geschützt und am Blatt mit
   „auch im Druck“ freigegeben. Das Unterfeld IBAN ist von sich aus geschützt und nicht selbst freigegeben: es bleibt in PDF-Text
   UND Datenfassung draußen; die übrigen Unterfelder der Zeile gehen in beiden mit. Gemessen am echten Blatt `einfach-so`. */
test('[Datenfassung·Liste] freigegebene Liste: das geschützte Unterfeld bleibt in PDF-Text und Datenfassung gleich draußen', async () => {
  const k = ladeKern({ zusatzBindungen: ['blattDruckFreigabeSetzen', 'situationPdfDatensatz'] });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('B');
  const Z = k.V.__zusatz;
  k.V.listenEintragHinzufuegen('finance', 'accounts', { note: 'Hausbank Nord', accountType: 'Girokonto', iban: 'DE02120300000000202051' });
  k.V.sensibelFeldSetzen('finance', 'accounts', true);
  const text = () => JSON.stringify(k.V.situationModell('einfach-so'));
  const daten = () => JSON.stringify(Z.situationPdfDatensatz('einfach-so').felder);
  assert.ok(!text().includes('Hausbank Nord') && !daten().includes('Hausbank Nord'), 'aus: die geschützte Liste fehlt in beiden');
  Z.blattDruckFreigabeSetzen('einfach-so', 'finance.accounts', true);
  assert.ok(text().includes('Hausbank Nord'), 'an: die Liste steht im PDF-Text');
  assert.ok(daten().includes('Hausbank Nord'), 'an: die Liste steht in der Datenfassung');
  assert.ok(!text().includes('DE02120300000000202051'), 'IBAN nicht im PDF-Text');
  assert.ok(!daten().includes('DE02120300000000202051'), 'IBAN nicht in der Datenfassung');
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

test('[Datenfassung·Rot-Beweis] liest die Datenfassung die Freigabe am Blatt nicht, fehlt die freigegebene Angabe dort', async () => {
  await mitKernKopie('anlassDatensatz(sitId, { sensibel: false, freigegeben: blattDruckFreiAdressen(sitId) })',
    'anlassDatensatz(sitId, { sensibel: false, freigegeben: new Set() })',
    { zusatzBindungen: ['blattDruckFreigabeSetzen', 'situationPdfDatensatz'] }, async (k) => {
      await k.V.depotAnlegen(PW);
      k.V.akteurSelbstErklaeren('B');
      k.V.situationFeldSetzen(SIT, 'geburt_klinik', WERT);
      k.V.__zusatz.blattDruckFreigabeSetzen(SIT, ADR, true);
      assert.ok(JSON.stringify(k.V.situationModell(SIT)).includes(WERT), 'Vorbedingung: im PDF-Text');
      assert.ok(!JSON.stringify(k.V.__zusatz.situationPdfDatensatz(SIT).felder).includes(WERT), 'die Probe [Datenfassung·An] fiele');
    });
});
