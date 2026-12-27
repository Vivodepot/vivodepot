'use strict';
/* medikament-von-hand.test.js — Der Grund der Einnahme lässt sich von Hand eintragen (25.12.2026)
   ─────────────────────────────────────────────────────────────────
   Bis dahin füllte nur ein eingelesener Medikationsplan oder eine Patientenkurzakte das Feld `reason` am Eintrag; die Zeile hatte kein
   Eingabefeld dafür, und der PDF-Block nannte den Grund auch bei eingelesenen Plänen nicht. Das Feld kommt allein aus dem
   Inhalts-Modul entry-kinds (`row`, `document`), der Kern kennt es nicht.
   Belegt:
     • [Medikament·Grund·a] die Zeile hat das Feld mit Beschriftung und Beispiel, die neue wie die gespeicherte;
     • [Medikament·Grund·b] eingetragen steht er am Eintrag, im PDF und in der Patientenkurzakte (MedicationStatement.reasonCode);
     • [Medikament·Grund·c] ein eingelesener Grund bleibt, wenn die Person die Dosis ändert, und lässt sich leeren;
     • [Medikament·Grund·Rot-Beweis] ohne die Angabe im Modul fehlt das Feld, und eine Eingabe geht verloren. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-12-25T12:00:00Z';
const ZUSATZ = { zusatzBindungen: ['entryFromRow', 'entryChanged', '_pdfListenEintraegeAnhaengen'] };
const TEXTE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json'), 'utf8')).texte;
const ETIKETT = TEXTE['strings:medicationColumnReason.text'], BEISPIEL = TEXTE['strings:medicationReasonExample.text'];
const klar = (w) => JSON.parse(JSON.stringify(w));
const feldVon = (V) => V.feldDefFuer('health', 'medicationOngoing');
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });

/* Der Kern mit einem geänderten Inhalts-Modul entry-kinds (Muster tests/entry-kinds.test.js). */
function kernMitArten(aendern) {
  const platz = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n)/;
  const voll = ladeKern().html;
  assert.match(voll, platz, 'Vorbedingung: der Steckplatz steht im Produkt');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medikament-von-hand-'));
  tempOrdner.push(dir);
  const p = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(p, voll.replace(platz, (_, a, b, c) => a + JSON.stringify(JSON.parse(b).map((m) => {
    if (m.inhalt !== 'entry-kinds') return m;
    const neu = klar(m);
    aendern(neu.eintraege.medication);
    return neu;
  })) + c));
  return ladeKern({ htmlPfad: p, ...ZUSATZ });
}

test('[Medikament·Grund·a] die neue und die gespeicherte Zeile haben das Feld mit Beschriftung und Beispiel', () => {
  assert.ok(ETIKETT && BEISPIEL, 'Vorbedingung: beide Texte stehen im Sprachmodul');
  const { V } = ladeKern();
  const leer = V.feldInputHTML(feldVon(V), [], null, 'health');
  const neu = /<input[^>]*data-med-neu="reason"[^>]*>/.exec(leer);
  assert.ok(neu, 'die neue Zeile fragt nach dem Grund');
  assert.ok(neu[0].includes('aria-label="' + ETIKETT + '"'));
  assert.ok(neu[0].includes(BEISPIEL), 'das Beispiel steht als Platzhalter');
  assert.ok(leer.includes('<span class="med-feld-etikett">' + ETIKETT + '</span>'), 'die Beschriftung ist sichtbar');
  const voll = V.feldInputHTML(feldVon(V), [{ text: 'Beispielol', name: 'Beispielol', reason: 'Beispielgrund' }], null, 'health');
  assert.match(voll, /data-med-feld="reason" value="Beispielgrund"/);
});

test('[Medikament·Grund·b] eingetragen steht er am Eintrag, im PDF und in der Patientenkurzakte', async () => {
  const k = ladeKern(ZUSATZ), Z = k.V.__zusatz;
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  const eintrag = Z.entryFromRow('atc', { name: 'Beispielol', strength: '5 mg', dosis: '1-0-0', reason: ' Beispielgrund ' });
  assert.equal(eintrag.reason, 'Beispielgrund');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [eintrag]);
  assert.equal(k.V.getData().sektoren.health.medicationOngoing[0].reason, 'Beispielgrund', 'gespeichert');

  const block = klar(Z._pdfListenEintraegeAnhaengen({ label: 'x', wert: 'y' }, feldVon(k.V), [eintrag]).eintraege)[0];
  assert.deepEqual(block.filter((t) => t.label === ETIKETT), [{ label: ETIKETT, text: 'Beispielgrund' }], 'genau einmal im PDF-Block');

  const aussagen = klar(k.V.fhirIpsBundle(JETZT, { sensibel: true })).entry.map((e) => e.resource).filter((r) => r.resourceType === 'MedicationStatement');
  assert.equal(aussagen.length, 1);
  assert.deepEqual(aussagen[0].reasonCode, [{ text: 'Beispielgrund' }]);
});

test('[Medikament·Grund·c] ein eingelesener Grund bleibt beim Ändern der Dosis und lässt sich leeren', () => {
  const Z = ladeKern(ZUSATZ).V.__zusatz;
  const alt = { text: 'Beispielol', name: 'Beispielol', dosis: '1-0-0', instruction: 'nüchtern', reason: 'Beispielgrund', pzn: '01234567' };
  assert.deepEqual(klar(Z.entryChanged(alt, 'dosis', '1-0-1')), { ...alt, dosis: '1-0-1' });
  assert.deepEqual(klar(Z.entryChanged(alt, 'reason', 'Zweitgrund')), { ...alt, reason: 'Zweitgrund' });
  const { reason, ...ohne } = alt;
  assert.deepEqual(klar(Z.entryChanged(alt, 'reason', ' ')), ohne, 'geleert bleibt kein leeres Feld');
});

test('[Medikament·Grund·Rot-Beweis] ohne die Angabe im Modul fehlt das Feld, und eine Eingabe geht verloren', () => {
  const { V } = kernMitArten((art) => {
    art.row = art.row.filter((r) => r.field !== 'reason');
    art.document = art.document.filter((d) => d.field !== 'reason');
  });
  assert.equal(/data-med-neu="reason"/.test(V.feldInputHTML(feldVon(V), [], null, 'health')), false);
  const eintrag = V.__zusatz.entryFromRow('atc', { name: 'Beispielol', reason: 'Beispielgrund' });
  assert.equal('reason' in eintrag, false);
  const block = klar(V.__zusatz._pdfListenEintraegeAnhaengen({ label: 'x', wert: 'y' }, feldVon(V),
    [{ text: 'Beispielol', name: 'Beispielol', reason: 'Beispielgrund' }]).eintraege)[0];
  assert.equal(block.some((t) => t.text === 'Beispielgrund'), false, 'so war der PDF-Block vorher');
});
