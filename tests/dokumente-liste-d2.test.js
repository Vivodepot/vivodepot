'use strict';
/* Liste „Dokumente“ (Bauplan Dokumente einfach, Wagen D2, 30.11.2026; Tafeln 4 und 9).
   Probe (b) aus dem Konzept: ein im Bereich angelegtes Dokument steht in der Liste, in der Suche und, mit Erinnerung, bei den
   Prüfterminen. Geprüft wird an der gezeichneten Seite, nicht am Modell allein:
   - [Liste] die Seite „Dokumente“ zeigt die Gruppen „Bald fällig“ und „Zuletzt hinzugefügt“; ein Ablageort ohne Datei steht darin,
     ein abgelehnter Erkennungs-Vorschlag nicht; eine Zeile mit Datei trägt data-mappe-id (Vorschau wie in der Mappe).
   - [Suche] die Suche findet über den Ablageort; die Chips filtern nach Bereich und nach „Prüftermine“ (nur mit Erinnerung).
   - [Bereich] die Bereichsseite zeigt die Dokumente des Bereichs als Reihe, auch den Ablageort; „Alle ›“ öffnet die Liste gefiltert.
   - [Grundlinie] dokumenteListe steht nicht mehr unter „nur vom Test erreicht“.
   Rot-Beweis: ohne den Wagen gibt es renderDokumente nicht, und die Bereichsseite kennt nur Mappe-Dateien (kein Ablageort). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'Dokumente-Liste-D2-2026!';
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 D2').toString('base64');
function inTagen(n) { const t = new Date(); t.setDate(t.getDate() + n); return t.toISOString().slice(0, 10); }

async function depot() {
  const { V, document } = ladeKern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.mappe = [{ id: 'm-miet', beschriftung: 'Mietvertrag', dateiname: 'mietvertrag.pdf', bereich: 'housing', mime: 'application/pdf', inhalt: pdf, sensibel: false, hinzugefuegtAm: '2026-11-20' }];
  d.dokumente = [
    { id: 'd-miet', typ: '', name: 'Mietvertrag', sektorId: 'housing', mappeRef: { ref: 'm-miet', override: null }, felder: [], quelle: 'eigen', erstelltAm: '2026-11-20' },
    { id: 'd-grund', typ: '', name: 'Grundbuchauszug', sektorId: 'housing', mappeRef: null, felder: [], quelle: 'eigen', erstelltAm: '2026-11-25' },
    { id: 'd-pass', typ: '', name: 'Personalausweis', sektorId: 'identity', mappeRef: null, felder: [], quelle: 'eigen', erstelltAm: '2026-01-02', ablaufDatum: inTagen(10) },
    { id: 'd-weg', typ: '', name: 'Abgelehnter Vorschlag', sektorId: 'housing', mappeRef: null, felder: [], quelle: 'erkannt-abgelehnt' },
  ];
  d.dokumentOrte = { 'd-grund': 'Ordner Haus, Arbeitszimmer' };
  V.setData(d);
  return { V, document };
}
// Der Probenlader hat kein DOM (innerHTML ist eine Zeichenkette): geprüft wird das gezeichnete HTML.
const ids = (html) => Array.from(html.matchAll(/data-dok-liste-id="([^"]+)"/g)).map((m) => m[1]);
const gruppe = (html, name) => { const a = html.indexOf('data-dok-liste-gruppe="' + name + '"'); if (a < 0) return null; const b = html.indexOf('data-dok-liste-gruppe=', a + 1); return html.slice(a, b < 0 ? html.length : b); };
const inhalt = (document) => document.getElementById('content').innerHTML;

test('[D2·Liste] Gruppen „Bald fällig“ und „Zuletzt hinzugefügt“, Ablageort ohne Datei darin, Abgelehntes nicht', async () => {
  const { V, document } = await depot();
  V.oeffneDokumente();
  const h = inhalt(document);
  assert.ok(h.includes('data-dok-liste-seite'), 'die Seite „Dokumente“ steht');
  assert.ok(h.includes('id="dok-liste-suche"'), 'mit Suche');
  const bald = gruppe(h, 'bald'), zuletzt = gruppe(h, 'zuletzt');
  assert.ok(bald && zuletzt, 'beide Gruppen');
  assert.ok(bald.includes('>' + V.STRINGS.dokListeBald + '<'));
  assert.deepEqual(ids(bald), ['d-pass'], 'der bald ablaufende Ausweis steht unter „Bald fällig“');
  assert.deepEqual(ids(zuletzt), ['d-grund', 'd-miet'], 'die übrigen, jüngste zuerst');
  assert.ok(!h.includes('Abgelehnter Vorschlag'), 'ein abgelehnter Vorschlag ist kein Dokument');
  assert.ok(h.includes('data-dok-liste-id="d-miet" data-mappe-id="m-miet"'), 'die Zeile mit Datei öffnet die Vorschau der Datei');
  assert.ok(h.includes('data-dok-liste-id="d-grund">'), 'ein Ablageort hat keine Datei');
  assert.ok(zuletzt.includes('Ordner Haus, Arbeitszimmer'), 'die Unterzeile nennt den Ort');
  assert.ok(bald.includes(V.STRINGS.dokListeLaeuftAb.split('{datum}')[0]), 'der fällige Ausweis nennt sein Ablaufdatum');
  assert.ok(bald.includes('dok-liste-punkt-'), 'Farbe nur am fälligen Termin');
  assert.ok(!zuletzt.includes('dok-liste-punkt-'), 'die übrigen ohne Farbpunkt');
});

test('[D2·Suche] Suche über den Ablageort, Filter nach Bereich und „Prüftermine“', async () => {
  const { V, document } = await depot();
  assert.deepEqual(ids(V.dokumenteListeHTML({ suche: 'Arbeitszimmer' })), ['d-grund'], 'der Ort ist suchbar');
  assert.ok(V.dokumenteListeHTML({ suche: 'gibt es nicht' }).includes('data-dok-liste-leer'), 'kein Treffer: ein Hinweis');
  assert.deepEqual(ids(V.dokumenteListeHTML({ bereich: 'housing' })).sort(), ['d-grund', 'd-miet'], 'Filter „Wohnen“ zeigt nur Wohnen');
  assert.deepEqual(ids(V.dokumenteListeHTML({ mitErinnerung: true })), ['d-pass'], '„Prüftermine“ zeigt nur Dokumente mit Erinnerung');
  V.oeffneDokumente();
  const h = inhalt(document);
  assert.ok(h.includes('data-dok-liste-bereich="housing"'), 'ein Chip je Bereich mit Dokument');
  assert.ok(h.includes('data-dok-liste-bereich="identity"'));
  assert.ok(h.includes('data-dok-liste-erinnerung="1"'), 'der Chip „Prüftermine“');
});

test('[D2·Bereich] die Bereichsseite zeigt die Dokumente als Reihe, auch den Ablageort; „Alle ›“ öffnet die Liste gefiltert', async () => {
  const { V, document } = await depot();
  V.renderSektor('housing');
  const h = inhalt(document);
  const a = h.indexOf('data-dok-liste-karte="housing"');
  assert.ok(a >= 0, 'die Reihe „Dokumente“ steht im Bereich');
  const karte = h.slice(a, h.indexOf('</div></div>', a));
  assert.deepEqual(ids(karte).sort(), ['d-grund', 'd-miet'], 'Datei und Ablageort, nichts aus anderen Bereichen');
  assert.ok(karte.includes('data-dok-liste-alle="housing"'));
  assert.ok(karte.includes(V.STRINGS.dokListeAlleAnzahl.replace('{n}', '2')));
  V.oeffneDokumente('housing');
  const seite = inhalt(document);
  assert.ok(seite.includes('data-dok-liste-bereich="housing" aria-pressed="true"'), '„Alle ›“ öffnet die Liste schon nach dem Bereich gefiltert');
  assert.deepEqual(ids(seite).sort(), ['d-grund', 'd-miet']);
});

test('[D2·Bereich] mit Bearbeiten-Recht steht die Reihe auch leer, nur mit „+“; ohne Recht und ohne Dokument nichts', async () => {
  const { V } = await depot();
  const leer = V.dokumenteKarteHTML('health', true);
  assert.ok(leer.includes('data-dok-liste-karte="health"') && leer.includes('data-dok-liste-plus="health"'), 'leer: die Reihe mit „+“');
  assert.ok(!leer.includes('data-dok-liste-alle'), 'leer: kein „Alle 0 ›“');
  assert.equal(V.dokumenteKarteHTML('health', false), '', 'ohne Recht und ohne Dokument: nichts');
  assert.ok(V.dokumenteKarteHTML('housing', true).includes('data-dok-liste-plus="housing"'), 'mit Dokumenten und Recht: „+“ am Ende');
});

test('[D2·Bereich] eine eben abgelegte Datei ohne Datensatz steht gleich in der Reihe', async () => {
  const { V, document } = await depot();
  const id = V.mappeEintragHinzufuegen({ beschriftung: 'Wohnungsübergabe', bereich: 'housing', dateiname: 'uebergabe.pdf' });
  V.renderSektor('housing');
  assert.ok(inhalt(document).includes('data-mappe-id="' + id + '"'), 'die neue Datei steht mit Vorschau-Verweis in der Reihe');
});

/* Zeichnen schreibt nicht (Folgewagen zu D2, 30.11.2026; Datenverlust-Klasse). Eine Datei ohne Datensatz steht als Zeile aus der Mappe
   in Liste und Reihe; ihren Datensatz legt das Öffnen des Depots an, nicht das Zeichnen. Rot-Beweis: auf D2 1c8eea841f7f legte das
   Zeichnen beim ersten Mal einen Datensatz an, der Datenstand nach dem Zeichnen war ein anderer. */
async function depotMitLoserDatei() {
  const x = await depot();
  const d = x.V.getData();
  d.mappe.push({ id: 'm-lose', beschriftung: 'Wohnungsübergabe', dateiname: 'uebergabe.pdf', bereich: 'housing', mime: 'application/pdf', inhalt: pdf, sensibel: false, hinzugefuegtAm: '2026-11-29' });
  x.V.setData(d);
  return x;
}
function zeichnenZweimal(V) { for (let i = 0; i < 2; i++) { V.renderSektor('housing'); V.oeffneDokumente(); V.oeffneDokumente('housing'); } }

test('[D2·Zeichnen] zweimal zeichnen ändert den Datenstand nicht, auch mit einer Datei ohne Datensatz', async () => {
  const { V, document } = await depotMitLoserDatei();
  const vorher = JSON.stringify(V.getData());
  zeichnenZweimal(V);
  assert.equal(JSON.stringify(V.getData()), vorher, 'Liste und Reihe schreiben nichts');
  V.renderSektor('housing');
  assert.ok(inhalt(document).includes('data-dok-liste-id="mappe:m-lose" data-mappe-id="m-lose"'), 'die Datei ohne Datensatz steht in der Reihe');
  V.oeffneDokumente();
  assert.ok(gruppe(inhalt(document), 'zuletzt').includes('Wohnungsübergabe'), 'und in der Liste unter „Zuletzt hinzugefügt“');
});

test('[D2·Zeichnen] in der Umschau (nur lesbar) schreibt das Zeichnen nichts und zeigt die Datei ohne Datensatz', async () => {
  const { V, document } = await depotMitLoserDatei();
  const d = V.getData();
  d._vorschau = true;
  V.setData(d);
  const vorher = JSON.stringify(V.getData());
  zeichnenZweimal(V);
  assert.equal(JSON.stringify(V.getData()), vorher, 'nichts geschrieben');
  V.renderSektor('housing');
  assert.ok(inhalt(document).includes('data-mappe-id="m-lose"'), 'keine Datei, die vorher sichtbar war, fehlt');
});

test('[D2·Zeichnen] eine Datei, auf die ein Feld zeigt, ist kein Dokument und steht nicht in der Liste', async () => {
  const { V, document } = await depotMitLoserDatei();
  const d = V.getData();
  d.mappe.push({ id: 'm-foto', beschriftung: 'Profilfoto', bereich: 'allgemein', mime: 'image/png', inhalt: 'data:image/png;base64,iVBORw0KGgo=' });
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { profilePhoto: { ref: 'm-foto', override: '' } });
  V.setData(d);
  V.oeffneDokumente();
  assert.ok(!inhalt(document).includes('m-foto'));
});
