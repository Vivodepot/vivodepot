'use strict';
/* Datenausgaben ohne „Entwurf“ (U2-ADR-025, Nachtrag 14.11.2026). Der Fuß der Datenausgaben (pdfFussText: Bereichs-, Voll-Depot-,
   Situations-PDF und Patientenkurzakte) trägt den Satz strings:datenFussHaftung.text. Dokument-Module und Erklärungen behalten Fassung C
   (strings:dokFussHaftung.text) mit „Entwurf“. Belegt: [Datenfuß·ohne Entwurf], [Datenfuß·Wortlaut], [Dokumentfuß·Fassung C],
   [Datenfuß·Rot-Beweis]. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const DATEN = {
  'privat-de': 'VIVODEPOT · Kein Ersatz für Rechts-, Finanz-, Steuer- oder medizinische Beratung',
  'privat-en': 'VIVODEPOT · Not a substitute for legal, financial, tax, or medical advice',
};
const ENTWURF = /\b(Entwurf|Draft)\b/;

// Der Verstoß: ein Fuß einer Datenausgabe ohne den Daten-Satz oder mit „Entwurf“.
function datenFussVerstoesse(teile, satz) {
  const raus = [];
  if (!teile.includes(satz)) raus.push('Daten-Satz fehlt');
  for (const t of teile) if (ENTWURF.test(String(t))) raus.push('„Entwurf“ im Fuß: ' + t);
  return raus;
}

// Die Titel stehen einzeln da, damit der Konformitäts-Wächter sie als Anker der ADR findet (keine Titel aus einer Schleife).
async function ohneEntwurf(slug) {
  const { V } = ladeKern({ produkt: slug });
  await V.depotAnlegen('datenfuss-pw-2026');
  for (const meta of [{ datum: '14.11.2026' }, { generierer: 'Anna', unterVollmacht: true, inhaber: 'Maria', datum: '14.11.2026', anlass: 'X' }]) {
    assert.deepEqual(datenFussVerstoesse(V.pdfFussText(meta, true), V._datenFussHaftungMitMarke()), []);
  }
}
function wortlaut(slug) {
  const { V } = ladeKern({ produkt: slug });
  assert.equal(V.STRINGS.datenFussHaftung, DATEN[slug]);
  assert.match(V.STRINGS.dokFussHaftung, ENTWURF, 'Fassung C behält „Entwurf“');
}
test('[Datenfuß·ohne Entwurf·privat-de] jeder Fuß einer Datenausgabe trägt den Daten-Satz, nie „Entwurf“', () => ohneEntwurf('privat-de'));
test('[Datenfuß·ohne Entwurf·privat-en] jeder Fuß einer Datenausgabe trägt den Daten-Satz, nie „Entwurf“', () => ohneEntwurf('privat-en'));
test('[Datenfuß·Wortlaut·privat-de] der Daten-Satz ist Fassung C ohne „Entwurf“, wortgleich', () => wortlaut('privat-de'));
test('[Datenfuß·Wortlaut·privat-en] der Daten-Satz ist Fassung C ohne „Entwurf“, wortgleich', () => wortlaut('privat-en'));

test('[Dokumentfuß·Fassung C] Dokument-Module tragen weiter Fassung C mit „Entwurf“', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('dokfuss-pw-2026');
  const C = V._dokFussHaftungMitMarke();
  assert.match(C, ENTWURF);
  const id = V.VORSORGE_MODULE.find((m) => m && m.dokAusgabe).id;
  const seg = V._dokFussSegmente(V._modulOderVorlage(id).dokAusgabe, V._modulOderVorlage(id));
  assert.equal(seg[seg.length - 1], C);
});

test('[Datenfuß·Rot-Beweis] ein Fuß mit Fassung C oder ohne Daten-Satz wird erkannt', () => {
  const satz = DATEN['privat-de'];
  assert.deepEqual(datenFussVerstoesse(['A', satz, '14.11.2026'], satz), []);
  assert.equal(datenFussVerstoesse(['A', 'VIVODEPOT · Entwurf — kein Ersatz für Rechts-, Finanz-, Steuer- oder medizinische Beratung'], satz).length, 2);
});
