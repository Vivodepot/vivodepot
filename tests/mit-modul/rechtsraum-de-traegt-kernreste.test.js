'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Das DE-Rechtsraum-Modul trägt, was bis 23.12.2026 deutsch im Kern stand (Kern raus: Rechtsraum)
   ────────────────────────────────────────────────────────────────────────
   Die IBAN-Bindung (`kennungsformen.iban`, Verfahren `iso13616`), die Anschriftregel (`regeln.anschrift`, U2-ADR-467: nur Vorschlag),
   die Umbenennung von Stellen im Signatursatz (`regeln.stellenHeute`) stehen im DE-Modul; die Dokumenttypen kennt das Produkt aus seinen Inhalts-Modulen.
   Gehalten wird, dass das deutsche Produkt Wert für Wert dasselbe sagt wie vorher: VORHER ist die Ausgabe des Kerns, der diese Tabellen
   noch selbst trug. Rot-Beweis: ohne das DE-Modul sagt der Kern an diesen Stellen nichts mehr.
   Belege der Umbenennungen: Organisationserlass des Bundeskanzlers vom 6. Mai 2025, BGBl. 2025 I Nr. 131 (BMJ → BMJV);
   Pressemitteilung des Bundesministeriums für Gesundheit vom 13.02.2025 (BZgA → BIÖG).
   Alle Werte sind erfunden oder öffentliche Beispiele (IBAN nach ISO 13616 / ECBS).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('../load-kern.js');

const IBAN = ['GB82WEST12345698765432', 'GB82WEST12345698765431', 'DE89370400440532013000', 'DE89 3704 0044 0532 0130 01', 'DE8937040044053201300', 'XX00AAAA1111222233', 'kein Konto', ''];
const ANSCHRIFT = [['Hauptstraße 12a', '10115 Berlin'], ['Am Ring 12-14', '1010 Wien'], ['Weg 3 7- 9', '12345'], ['Gasse 7 b', '01067 Dresden'], ['', ''], ['Straße', 'Ort']];
const STELLEN = ['Bundesministerium der Justiz (BMJ)', 'Bundeszentrale für gesundheitliche Aufklärung (BZgA)', 'Amt (XYZ)', 'ohne Klammer'];
const TYPEN = ['enduring-power-of-attorney', 'custodianship-declaration', 'living-will', 'ki-verfuegung', 'will', 'spousal-emergency-representation'];
const gemeldet = (wert) => ({ art: 'iban', wert });
const VORHER = {
  art: 'iban',
  iban: [null, gemeldet(IBAN[1]), null, gemeldet(IBAN[3]), gemeldet(IBAN[4]), gemeldet(IBAN[5]), null, null],
  anschrift: [{ street: 'Hauptstraße', houseNumber: '12a', postalCode: '10115', city: 'Berlin' }, { street: 'Am Ring', houseNumber: '12-14' }, {},
    { street: 'Gasse', houseNumber: '7 b', postalCode: '01067', city: 'Dresden' }, {}, {}],
  stellen: ['BMJ (heute BMJV)', 'BZgA (heute BIÖG)', 'Amt (XYZ)', 'ohne Klammer'],
  typen: TYPEN,
};

function sagt(V) {
  return JSON.parse(JSON.stringify({
    art: V.pruefzifferArtFuer('finance', 'accounts', 'iban'),
    iban: IBAN.map((w) => V.pruefzifferHinweis('finance', 'accounts', w, 'iban')),
    anschrift: ANSCHRIFT.map(([s, o]) => V._anschriftTeileNachRegel(s, o)),
    stellen: STELLEN.map((b) => V.signaturStelleName(b)),
    typen: TYPEN.filter((t) => V._rechtsraumTypBekannt(t)),
  }));
}

test('[Rechtsraum·DE-Modul] das deutsche Produkt sagt dasselbe wie der Kern mit eigenen Tabellen', () => {
  assert.deepEqual(sagt(ladeKern().V), VORHER);
});

test('[Rechtsraum·DE-Modul·Rot-Beweis] ohne DE-Modul sagt der Kern an diesen Stellen nichts', () => {
  assert.deepEqual(sagt(ladeKern({ rechtsraumModule: [] }).V),
    { art: null, iban: IBAN.map(() => null), anschrift: ANSCHRIFT.map(() => ({})), stellen: STELLEN, typen: TYPEN });   // die Typen kommen aus den Inhalts-Modulen, nicht aus dem Rechtsraum
});
