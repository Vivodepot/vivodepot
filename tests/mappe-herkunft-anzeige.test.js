'use strict';
/* „Meine Dokumente“ zeigt bei einem Original, woher es kommt (05.11.2026). Beim Einlesen speichert der Kern den Aussteller
   (importAutoritativDokument → _medDokAussteller) und das Einlese-Datum (importDatum). Angezeigt wurde beides nirgends; die
   Liste nannte nur Bereich, Größe und das Datum des Hinzufügens, die Vorschau nur den Inhalt.
   Gehalten wird:
   · (a) die Liste beginnt die Meta-Zeile eines Originals mit dem Aussteller und nennt das Einlese-Datum;
   · (b) die Vorschau eines Originals trägt eine Herkunftszeile mit Aussteller und Einlese-Datum;
   · (c) ein Aussteller aus der Datei steht maskiert da;
   · (d) ein eigener Upload (nicht autoritativ) zeigt keine Herkunft;
   · (e) im englischen Produkt steht der englische Wortlaut.
   Der Aussteller ist eine Angabe aus dem Dokument, keine Prüfung: die Zeile sagt weder „geprüft“ noch „verifiziert“.
   Rot-Beweis: ohne die Änderung in mappeListeHTML und flowMappeVorschau fallen (a), (b), (c) und (e). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const HDR = fs.readFileSync(path.join(__dirname, 'fixtures', 'eigenprobe-eu-hdr.json'), 'utf8');
const AUSSTELLER = 'Testklinik Musterhausen';   // Organization.name der Fixture

async function depotMitOriginal(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('Herkunft-Probe-2026!');
  V.akteurSelbstErklaeren('Probe');
  const id = V.importAutoritativDokument(HDR);
  assert.ok(id, 'Vorbedingung: die Fixture ist ein Original');
  const e = V.getData().mappe.find((m) => m.id === id);
  return { V, e };
}
function vorschauKoerper(V, id) {
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V.flowMappeVorschau(id);
  assert.ok(modale.length, 'die Vorschau öffnet ein Modal');
  return String(modale.at(-1).koerperHTML || '');
}
const metaZeile = (html) => (/<div class="mappe-eintrag-meta">([\s\S]*?)<\/div>/.exec(html) || [])[1] || '';

test('[Mappe·Herkunft] (a) die Liste nennt bei einem Original den Aussteller und das Einlese-Datum', async () => {
  const { V, e } = await depotMitOriginal();
  assert.equal(e.aussteller, AUSSTELLER, 'Vorbedingung: der Aussteller ist gespeichert');
  e.importDatum = '2026-09-20';
  e.hinzugefuegtAm = '2026-09-21';
  const meta = metaZeile(V.mappeListeHTML([e]));
  assert.ok(meta.startsWith(AUSSTELLER), 'die Meta-Zeile beginnt mit dem Aussteller: ' + meta);
  assert.ok(meta.includes(V.datumKurz('2026-09-20')), 'das Einlese-Datum steht da');
  assert.ok(!meta.includes(V.datumKurz('2026-09-21')), 'nicht das Datum des Hinzufügens');
});

test('[Mappe·Herkunft] (b) die Vorschau eines Originals trägt die Herkunftszeile', async () => {
  const { V, e } = await depotMitOriginal();
  e.importDatum = '2026-09-20';
  const koerper = vorschauKoerper(V, e.id);
  assert.match(koerper, /data-mappe-herkunft/, 'die Herkunftszeile steht im Modal');
  const zeile = (/<p[^>]*data-mappe-herkunft[^>]*>([\s\S]*?)<\/p>/.exec(koerper) || [])[1] || '';
  assert.ok(zeile.includes(AUSSTELLER), 'mit dem Aussteller');
  assert.ok(zeile.includes(V.datumKurz('2026-09-20')), 'mit dem Einlese-Datum');
  assert.doesNotMatch(zeile, /geprüft|verifiziert|verified|checked/i, 'keine Prüfaussage');
});

test('[Mappe·Herkunft] (c) ein Aussteller aus der Datei steht maskiert in Liste und Vorschau', async () => {
  const { V, e } = await depotMitOriginal();
  e.aussteller = '<img src=x onerror=alert(1)>';
  e.importDatum = '2026-09-20';
  for (const html of [V.mappeListeHTML([e]), vorschauKoerper(V, e.id)]) {
    assert.ok(!html.includes('<img src=x'), 'kein rohes Markup');
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'maskiert');
  }
});

test('[Mappe·Herkunft] (d) ein eigener Upload zeigt keine Herkunft', async () => {
  const { V, e } = await depotMitOriginal();
  const eigen = Object.assign({}, e, { autoritativ: false, aussteller: 'Sollte-nicht-erscheinen', mime: 'text/plain', inhalt: 'data:text/plain;base64,eA==' });
  assert.ok(!metaZeile(V.mappeListeHTML([eigen])).includes('Sollte-nicht-erscheinen'), 'Liste ohne Aussteller');
  V.getData().mappe.push(Object.assign(eigen, { id: 'eigen-1' }));
  assert.doesNotMatch(vorschauKoerper(V, 'eigen-1'), /data-mappe-herkunft/, 'Vorschau ohne Herkunftszeile');
});

test('[Mappe·Herkunft] (e) das englische Produkt sagt es englisch', async () => {
  const { V, e } = await depotMitOriginal({ produkt: 'privat-en' });
  e.importDatum = '2026-09-20';
  const zeile = (/<p[^>]*data-mappe-herkunft[^>]*>([\s\S]*?)<\/p>/.exec(vorschauKoerper(V, e.id)) || [])[1] || '';
  assert.match(zeile, /imported on/);
  assert.doesNotMatch(zeile, /eingelesen/);
});
