'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Nur deutsche Versicherungsnummern aus der Liste der Rentenversicherungsnummern (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Die Liste der Rentenversicherungsnummern trägt auch ausländische Nummern; ein Fachstandard verlangt mit der Nummernart der
   deutschen Rentenversicherung nur die Versicherungsnummer nach § 147 SGB VI. Die Kennungsform `de-rv-nr` des Rechtsraum-Moduls
   prüft Aufbau und Prüfziffer (VKVV). Gehalten wird:
   · nur die gültige Versicherungsnummer geht hinaus, ohne Leerzeichen; eine ausländische Nummer und eine vertippte Prüfziffer nicht;
   · Rot-Beweis: ohne `zeilen` gehen alle Zeilen hinaus;
   · das Prüfziffer-Verfahren aus dem Rechtsraum-Modul trägt die veröffentlichten Beispiele und weist jede andere letzte Ziffer ab.
   Die Angaben sind erfunden; die gültigen Nummern sind veröffentlichte Beispiele.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const SEL = 'liste:pensionInsuranceNumbers:*:pensionInsuranceNumber';
const ZEILEN = [
  { system: 'Deutsche Rentenversicherung', pensionInsuranceNumber: '65 170839 J 003' },   // gültig
  { system: 'Deutsche Rentenversicherung', pensionInsuranceNumber: '65170839J004' },      // vertippte Prüfziffer
  { system: 'Pensionsversicherung Österreich', pensionInsuranceNumber: '1234 010180' },   // ausländisch
  { system: 'Sécurité sociale', pensionInsuranceNumber: '180017512345678' },              // ausländisch
];
function modul(zeilen) {
  const z = { feld: SEL, ziel: 'rv[*].nummer' };
  if (zeilen) z.zeilen = zeilen;
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-kennungsform-rv', richtung: 'export', schreiber: 'xml@1',
    sektor: 'socialInsurance', label: 'Probe Versicherungsnummer', wurzel: 'antrag', zuordnung: [z],
  };
}
async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  for (const z of ZEILEN) V.listenEintragHinzufuegen('socialInsurance', 'pensionInsuranceNumbers', z);
  return V;
}
const bauen = (V, m) => V.formatModulZuExportKanal(m).baue({ sensibel: true, _antragGruende: [], _unabgebildet: [] });

test('[Format·Kennungsform·RV] nur die gültige Versicherungsnummer geht hinaus; ausländische und vertippte nicht', async () => {
  const V = await depot();
  const xml = bauen(V, modul({ kennungsform: 'de-rv-nr' }));
  assert.match(xml, /<rv><nummer>65170839J003<\/nummer><\/rv><\/antrag>/);
  assert.equal((xml.match(/<rv>/g) || []).length, 1);
  for (const fremd of ['65170839J004', '1234 010180', '180017512345678']) assert.ok(!xml.includes(fremd), fremd);
});

test('[Format·Kennungsform·RV·Rot-Beweis] ohne `zeilen` gehen alle Zeilen hinaus', async () => {
  const V = await depot();
  assert.equal((bauen(V, modul()).match(/<rv>/g) || []).length, ZEILEN.length);
});

test('[Format·Kennungsform·RV] das Prüfziffer-Verfahren trägt die Beispiele und weist jede andere letzte Ziffer ab', async () => {
  // Das Verfahren beschreibt das Rechtsraum-Modul (Nachtrag 18.12.2026); der Kern rechnet es mit den allgemeinen Bausteinen.
  const { V } = ladeKern();
  const beschreibung = V._rechtsraumModulDerZusammenstellung().kennungsformen['de-rv-nr'].pruefziffer;
  const pz = (w) => V.pruefzifferStimmt(beschreibung, w);
  for (const gut of ['65170839J003', '15070649C103']) {
    assert.equal(pz(gut), true, gut);
    for (let d = 0; d <= 9; d++) if (String(d) !== gut[11]) assert.equal(pz(gut.slice(0, 11) + d), false, gut.slice(0, 11) + d);
  }
  assert.equal(pz('65170839j003'), false, 'nur Großbuchstaben');
});
