'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   Jedes Format der Registry auf allen drei Wegen (Regel Maschine, PDF, QR; 28.11.2026).
   ───────────────────────────────────────────────────────────────────────────────────────────────────
   Bis heute gab „Herausgeben“ in einem Registry-Format (vCard, SD-JWT, XÖV, FIM …) nur die Datei aus. Jetzt öffnet nach der
   Auswahl dieselbe Wahl wie bei der Gesundheitsausgabe: die Datei, das PDF des Bereichs mit derselben Auswahl und der Link mit
   QR-Code. Ein direkter Aufruf (Skript, Probe) mit Optionen gibt wie bisher nur die Datei aus.
   Formate ohne Auswahl (vCard der Menschen, ICS) lesen andere Daten als der Bereich; ihr PDF zeigt genau diese Daten und trägt die
   Datei byte-gleich als Anhang (`pdf` an der Format-Definition, tests/format-pdf-vcard-ics.test.js).
   Die Angaben sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const PW = 'format-drei-wege-2026!';
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

async function bereit() {
  const k = ladeMitAusgabe();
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
  for (let i = 0; i < 200 && modale.length < n; i++) await tick(10);
  return modale.length >= n;
}

test('[Format · drei Wege] nach der Auswahl führt die Wahl Datei, „Als PDF“ und „Link senden“', async () => {
  const { k, V, modale } = await bereit();
  V.flowFormatExport('vcard-identitaet');
  assert.equal(modale.length, 1, 'die Übersicht öffnet sich');
  await modale[0].onPrimaer(() => {});
  assert.ok(await warteAufModal(modale, 2), 'danach die Wahl des Ausgabewegs');
  const wahl = modale[modale.length - 1];
  assert.equal(wahl.primaerLabel, V.STRINGS.herunterladenKnopf, 'erster Knopf: die Datei');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ steht daneben');
  assert.equal(k.gefangen.length, 0, 'vor der Wahl geht nichts hinaus');
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  assert.match(k.gefangen[0].name, /\.pdf$/, 'PDF: ' + k.gefangen[0].name);
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei wurde ausgegeben');
  assert.match(k.gefangen[1].name, /\.vcf$/, 'Datei: ' + k.gefangen[1].name);
  assert.match((await k.bytes(1)).toString('utf8'), /BEGIN:VCARD/);
});

test('[Format · ohne Auswahl] vCard der Menschen: Datei, ihr eigenes PDF und Link', async () => {
  const { V, modale } = await bereit();
  V.personHinzufuegen({ name: 'Anna Mustermann' });
  V.flowFormatExport('vcard-menschen');
  assert.ok(await warteAufModal(modale, 1), 'die Wahl öffnet sich');
  const wahl = modale[modale.length - 1];
  assert.equal(wahl.primaerLabel, V.STRINGS.herunterladenKnopf);
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF der Kontakte');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ steht daneben');
});

test('[Format · direkt] ein Aufruf mit Optionen gibt wie bisher nur die Datei aus, ohne Wahl (Rot-Beweis der Marke)', async () => {
  const { k, V, modale } = await bereit();
  V.flowFormatExport('vcard-identitaet', {});
  assert.equal(await warteAufDateien(k, 1, 6000), 1, 'die Datei geht direkt hinaus');
  // Nach jeder Ausgabe folgt wie bisher die Nachfrage, wem herausgegeben wurde; eine Wahl des Ausgabewegs darf nicht dabei sein.
  const wahlen = modale.filter((o) => o.primaerLabel === V.STRINGS.herunterladenKnopf
    || (o.zweitAktion && [V.STRINGS.antwortPdfKnopf, V.STRINGS.linkSendenKnopf].includes(o.zweitAktion.label)));
  assert.equal(wahlen.length, 0, 'keine Wahl ohne die Marke der Oberfläche');
});
