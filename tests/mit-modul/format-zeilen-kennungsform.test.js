'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Nur die Zeilen einer Liste, die eine amtliche Kennungsform tragen (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Eine Liste des Depots mischt Nummern verschiedener Art (Steuer-Identifikationsnummer, Steuernummer des Finanzamts, ausländische
   Nummern); das Feld „Land / System“ ist Freitext. Ein Fachstandard verlangt aber genau die Identifikationsnummer. `zeilen:
   { kennungsform }` lässt nur Werte durch, die die Form aus dem Rechtsraum-Modul tragen (Muster und Prüfziffer nach § 139b AO,
   ISO/IEC 7064 MOD 11,10), und schreibt sie in dieser Form. Gehalten wird:
   · aus einer gemischten Liste geht nur die Identifikationsnummer hinaus, ohne Leerzeichen; Steuernummer (mit und ohne Schrägstrich)
     und ausländische Nummer rutschen nicht hinein, eine Nummer mit falscher Prüfziffer auch nicht;
   · Rot-Beweis: ohne `zeilen` gehen alle Zeilen hinaus;
   · die Form steht im Rechtsraum-Modul, nicht im Kern: eine unbekannte Form ergibt keine Zeile; `zeilen` ohne Listen-Selektor weist der Kern ab;
     Kern und Schema laufen gleich; eine kaputte Form weist das ganze Rechtsraum-Modul ab.
   Die Angaben sind erfunden; die Identifikationsnummer ist ein bekanntes Beispiel mit gültiger Prüfziffer.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020').default;
const { ladeKern } = require('../load-kern.js');

const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'format-modul', 'format-modul-schema.json'), 'utf8'));
const DE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'rechtsraum-de-modul.json'), 'utf8'));
const SEL = 'liste:taxIdsTaxNumbers:*:taxNumber';
const ZEILEN = [
  { system: 'Deutschland', taxNumber: '86 095 742 719' },   // Identifikationsnummer, gültige Prüfziffer
  { system: 'Deutschland', taxNumber: '21/815/08150' },     // Steuernummer des Finanzamts
  { system: 'Deutschland', taxNumber: '21815081508' },      // Steuernummer ohne Schrägstriche: elf Ziffern, Prüfziffer passt nicht
  { system: 'Frankreich', taxNumber: '1234567890123' },     // ausländische Nummer
  { system: 'Deutschland', taxNumber: '86095742718' },      // vertippt: falsche Prüfziffer
];

function modul(zeilen, extra) {
  const z = { feld: SEL, ziel: 'steuer[*].idnr' };
  if (zeilen !== undefined) z.zeilen = zeilen;
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-zeilen-kennungsform', richtung: 'export', schreiber: 'xml@1',
    sektor: 'finance', label: 'Probe Kennungsform', wurzel: 'antrag', zuordnung: [Object.assign(z, extra || {})],
  };
}
async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  for (const z of ZEILEN) V.listenEintragHinzufuegen('finance', 'taxIdsTaxNumbers', z);
  return V;
}
const bauen = (V, m) => V.formatModulZuExportKanal(m).baue({ sensibel: true, _antragGruende: [], _unabgebildet: [] });

test('[Format·Kennungsform] aus der gemischten Liste geht nur die Identifikationsnummer hinaus, in ihrer Form', async () => {
  const V = await depot();
  const xml = bauen(V, modul({ kennungsform: 'de-steuer-idnr' }));
  assert.match(xml, /<steuer><idnr>86095742719<\/idnr><\/steuer><\/antrag>/);
  assert.equal((xml.match(/<steuer>/g) || []).length, 1);
  for (const fremd of ['21/815/08150', '21815081508', '1234567890123', '86095742718']) assert.ok(!xml.includes(fremd), fremd);
});

test('[Format·Kennungsform·Rot-Beweis] ohne `zeilen` gehen alle Zeilen hinaus', async () => {
  const V = await depot();
  const xml = bauen(V, modul(undefined));
  assert.equal((xml.match(/<steuer>/g) || []).length, ZEILEN.length);
  assert.match(xml, /21\/815\/08150/);
});

test('[Format·Kennungsform·Schema] die Form kommt aus dem Rechtsraum-Modul; Kern und Schema laufen gleich', async () => {
  const V = await depot();
  const pruefe = new Ajv2020({ allErrors: true, strict: false }).compile(SCHEMA);
  assert.ok(DE.kennungsformen && DE.kennungsformen['de-steuer-idnr'], 'die Form steht im Rechtsraum-Modul DE');
  const gut = modul({ kennungsform: 'de-steuer-idnr' });
  assert.ok(pruefe(gut), JSON.stringify(pruefe.errors));
  assert.equal(V.formatModulPruefen(gut).gueltig, true);
  // Eine Form, die das Rechtsraum-Modul nicht führt: das Modul ist gültig (die Prüfung hängt nicht am Rechtsraum des Depots),
  // der Bau schreibt keine Zeile, nie eine ungefilterte.
  const fremd = modul({ kennungsform: 'gibt-es-nicht' });
  assert.ok(pruefe(fremd));
  assert.equal(V.formatModulPruefen(fremd).gueltig, true);
  const ohneForm = bauen(V, fremd);
  assert.equal(((ohneForm || '').match(/<steuer>/g) || []).length, 0, 'keine Zeile ohne bekannte Form');
  for (const [zeilen, extra] of [[{ kennungsform: 'De IdNr' }], [{ kennungsform: 'de-steuer-idnr', mehr: 1 }], [{}],
    [{ kennungsform: 'de-steuer-idnr' }, { feld: 'taxAdvisor' }]]) {
    const m = modul(zeilen, extra);
    assert.equal(pruefe(m), false, 'Schema: ' + JSON.stringify([zeilen, extra]));
    assert.equal(V.formatModulPruefen(m).gueltig, false, 'Kern: ' + JSON.stringify([zeilen, extra]));
  }
});

test('[Rechtsraum·Kennungsform] eine kaputte Form weist das Rechtsraum-Modul ab; das Modul DE trägt eine gültige', async () => {
  const { V } = ladeKern();
  assert.equal(V.validateRechtsraumModul(DE), '');
  for (const f of [{ muster: '(' }, { muster: '^1$', pruefziffer: 'luhn' }, { muster: '^1$', mehr: 1 }, { entfernen: ' ' }]) {
    const m = JSON.parse(JSON.stringify(DE));
    m.kennungsformen = { 'de-probe': f };
    assert.equal(V.validateRechtsraumModul(m), 'kennungsformen', JSON.stringify(f));
  }
});
