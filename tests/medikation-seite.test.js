'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* medikation-seite.test.js — Medikation als Liste mit Medikament, Stärke, Wann und Grund der Einnahme (D38/D39, Desktop-Dummy „Medikation“)
   ─────────────────────────────────────────────────────────────────
   Die laufenden Medikamente stehen je Eintrag als Zeile mit vier Feldern, direkt änderbar; „Weiteres Medikament hinzufügen“ öffnet
   darunter eine Zeile mit denselben vier Feldern und Speichern/Abbrechen. Gespeichert wird weiter als Chip: Medikament → text und name,
   Wann → dosis, Stärke → strength, Grund der Einnahme → reason (25.12.2026, vorher nur aus einem eingelesenen Plan).
   Belegt:
     • [Med·a] leer steht die neue Zeile offen da, ohne Knopf; ab einem Eintrag je Eintrag eine Zeile, die neue Zeile verborgen, der Knopf da;
     • [Med·b] ein getippter Chip von früher: sein Text unter Medikament, Stärke und Wann leer — nichts aus dem Text geraten;
     • [Med·c] ein eingelesener Eintrag: Name, Wann und darunter die übrigen Angaben; nichts verschwindet aus der Sicht;
     • [Med·d] die neue Zeile ergibt einen Chip mit text, name, strength, dosis; ein Treffer der Liste trägt den Code; leer kein Chip;
     • [Med·e] eine geänderte Zeile ändert nur ihr Feld; ein neuer Name nimmt den Code weg; ein geleerter Name behält den Eintrag;
     • [Med·f] PDF: je Medikament ein Block mit Medikament, Stärke, Wann, Hinweis, Grund der Einnahme; die Zeile für QR und Notfallkarte trägt die Stärke;
     • [Med·g] Verdrahtung: Speichern legt erst an, die neue Zeile meldet vorher nichts, Abbrechen verwirft;
     • [Med·Senke] die Zeile, die das Speichern per innerHTML setzt, maskiert jeden Wert (html-senken-grundlinie);
     • [Med·Rot-Beweis] ohne die Weiche im Renderer steht wieder die Chip-Wolke da und [Med·a] fällt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
// Nicht in der festen Export-Liste von load-kern.js: über zusatzBindungen (V.__zusatz).
const ZUSATZ = { zusatzBindungen: ['entryFromRow', 'entryChanged', '_pdfListenEintraegeAnhaengen', 'chipAusgabeZeile', 'liesCodeListe', '_entryInnerHTML'] };
const feldVon = (V) => V.SEKTOR_BY_ID.health.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'medicationOngoing');
const klar = (w) => JSON.parse(JSON.stringify(w));

/* Rein: Funde am HTML der Medikamentenliste. */
function listeFunde(html, anzahl) {
  const aus = [];
  if (!/data-entry-list="0"/.test(html)) aus.push('keine Medikamentenliste');
  const zeilen = (html.match(/class="chip med-eintrag"/g) || []).length;
  if (zeilen !== anzahl) aus.push('Zeilen ' + zeilen + ' statt ' + anzahl);
  for (const f of ['name', 'strength', 'dosis', 'reason']) if (!new RegExp('data-med-neu="' + f + '"').test(html)) aus.push('neue Zeile ohne ' + f);
  if (!/data-med-neu-speichern/.test(html) || !/data-med-neu-abbrechen/.test(html)) aus.push('neue Zeile ohne Speichern/Abbrechen');
  const offen = /<div class="med-neue-zeile" data-med-neu-zeile="1">/.test(html);
  if (anzahl === 0 && !offen) aus.push('leer: neue Zeile nicht offen');
  if (anzahl > 0 && offen) aus.push('gefüllt: neue Zeile offen');
  const knopfDa = /data-med-hinzufuegen="1">/.test(html);
  if (anzahl === 0 && knopfDa) aus.push('leer: Knopf sichtbar');
  if (anzahl > 0 && !knopfDa) aus.push('gefüllt: Knopf verborgen');
  if (/data-chip-eingabe/.test(html)) aus.push('Chip-Wolken-Eingabe steht noch da');
  return aus;
}

test('[Med·a] leer die offene Zeile, gefüllt je Eintrag eine Zeile und der Knopf', () => {
  const { V } = ladeKern();
  const feld = feldVon(V);
  assert.deepEqual(listeFunde(V.feldInputHTML(feld, [], null, 'health'), 0), []);
  const voll = V.feldInputHTML(feld, [{ text: 'Ramipril', name: 'Ramipril', strength: '5 mg', dosis: 'morgens' }, { text: 'Metformin' }], null, 'health');
  assert.deepEqual(listeFunde(voll, 2), []);
  assert.match(voll, /data-med-hinzufuegen="1">Weiteres Medikament hinzufügen</, 'der Zweitknopf-Text des Feldes (Konvention „Hinzufügen“)');
  assert.match(voll, /data-med-feld="strength" value="5 mg"/);
  assert.match(voll, /data-med-feld="dosis" value="morgens"/);
});

test('[Med·b] ein getippter Chip von früher bleibt beim Text', () => {
  const { V } = ladeKern();
  const html = V.feldInputHTML(feldVon(V), [{ text: 'Ramipril 5 mg morgens' }], null, 'health');
  assert.match(html, /data-med-feld="name" value="Ramipril 5 mg morgens"/);
  assert.match(html, /data-med-feld="strength" value=""/);
  assert.match(html, /data-med-feld="dosis" value=""/);
  assert.ok(!/class="med-weitere"/.test(html), 'keine Zusatzzeile aus dem Text');
});

test('[Med·c] ein eingelesener Eintrag zeigt alle seine Angaben', async () => {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  const chip = { text: 'Beispielol 5 mg · 1-0-1-0 · nüchtern · Blutdruck', name: 'Beispielol 5 mg', dosis: '1-0-1-0', instruction: 'nüchtern', reason: 'Blutdruck' };
  const html = k.V.feldInputHTML(feldVon(k.V), [chip], null, 'health');
  assert.match(html, /data-med-feld="name" value="Beispielol 5 mg"/);
  assert.match(html, /data-med-feld="dosis" value="1-0-1-0"/);
  assert.match(html, /data-med-feld="reason" value="Blutdruck"/);
  assert.match(html, /<div class="med-weitere">nüchtern<\/div>/, 'der Grund steht im Feld, nicht noch einmal darunter');
});

test('[Med·d] die neue Zeile ergibt einen Chip', () => {
  const Z = ladeKern(ZUSATZ).V.__zusatz;
  assert.deepEqual(klar(Z.entryFromRow('atc', { name: ' Beispielol ', strength: '5 mg', dosis: 'morgens' })),
    { text: 'Beispielol', name: 'Beispielol', strength: '5 mg', dosis: 'morgens' });
  assert.deepEqual(klar(Z.entryFromRow('atc', { name: 'Ohnewann', strength: '', dosis: ' ' })), { text: 'Ohnewann', name: 'Ohnewann' });
  assert.equal(Z.entryFromRow('atc', { name: '  ', strength: '5 mg' }), null, 'ohne Medikament kein Eintrag');
  const liste = Z.liesCodeListe('atc');
  const treffer = liste && liste.daten[0];
  if (treffer) {
    const c = klar(Z.entryFromRow('atc', { name: treffer.anzeigeName }));
    assert.ok(c.code && c.code.code === treffer.code, 'ein Treffer der Liste trägt den Code');
    assert.equal(c.name, treffer.anzeigeName);
  }
});

test('[Med·e] eine geänderte Zeile ändert nur ihr Feld', () => {
  const Z = ladeKern(ZUSATZ).V.__zusatz;
  const alt = { text: 'Beispielol', name: 'Beispielol', code: { system: 's', code: 'c' }, pzn: '01234567', dosis: '1-0-0' };
  assert.deepEqual(klar(Z.entryChanged(alt, 'strength', ' 5 mg ')), { ...alt, strength: '5 mg' });
  assert.deepEqual(klar(Z.entryChanged(alt, 'dosis', '')), { text: 'Beispielol', name: 'Beispielol', code: { system: 's', code: 'c' }, pzn: '01234567' });
  assert.deepEqual(klar(Z.entryChanged(alt, 'name', 'Andersol')), { text: 'Andersol', name: 'Andersol', pzn: '01234567', dosis: '1-0-0' }, 'neuer Name ohne alten Code');
  assert.deepEqual(klar(Z.entryChanged(alt, 'name', '  ')), alt, 'ein geleerter Name behält den Eintrag');
  assert.deepEqual(klar(Z.entryChanged(alt, 'pzn', '999')), alt, 'nur die Felder der Zeile');
});

test('[Med·f] PDF je Medikament ein Block, die Zeile für QR und Notfallkarte mit Stärke', async () => {
  const k = ladeKern(ZUSATZ);
  await k.V.depotAnlegen('pw');
  const feld = feldVon(k.V);
  const zeile = k.V.__zusatz._pdfListenEintraegeAnhaengen({ label: 'x', wert: 'y' }, feld, [
    { text: 'Ramipril', name: 'Ramipril', strength: '5 mg', dosis: 'morgens', instruction: 'zum Essen', reason: 'Bluthochdruck' },
    { text: 'Fremdol', dosis: '1-0-0' },
  ]);
  assert.deepEqual(klar(zeile.eintraege), [
    [{ label: 'Medikament', text: 'Ramipril' }, { label: 'Stärke', text: '5 mg' }, { label: 'Wann', text: 'morgens' }, { label: 'Hinweis', text: 'zum Essen' }, { label: 'Grund der Einnahme', text: 'Bluthochdruck' }],
    [{ label: 'Medikament', text: 'Fremdol' }],
  ]);
  assert.equal(Object.keys(zeile).includes('eintraege'), false, 'nicht aufzählbar wie bei den Listen');
  assert.equal(k.V.__zusatz.chipAusgabeZeile({ text: 'Ramipril', name: 'Ramipril', strength: '5 mg', dosis: 'morgens' }, 'Ramipril'), 'Ramipril 5 mg · morgens');
  assert.equal(k.V.__zusatz.chipAusgabeZeile({ text: 'Ramipril', name: 'Ramipril', dosis: 'morgens' }, 'Ramipril'), 'Ramipril · morgens', 'ohne Stärke wie bisher');
});

test('[Med·g] Verdrahtung: Speichern legt an, die neue Zeile meldet vorher nichts, Abbrechen verwirft', () => {
  const i = KERN.indexOf('function _wireEntryList(');
  assert.ok(i > 0);
  const rumpf = KERN.slice(i, KERN.indexOf('\nfunction _chipFelderVerdrahten(', i));
  assert.match(rumpf, /speichern\.onclick = \(\) => \{[\s\S]*entryFromRow\(sys, neuFelder\(\)\)[\s\S]*liste\.appendChild\(zeile\)[\s\S]*melden\(\)/);
  assert.match(rumpf, /\[data-med-neu\][\s\S]{0,200}addEventListener\('change', \(ev\) => \{ if \(ev && ev\.stopPropagation\) ev\.stopPropagation\(\); \}\)/, 'die neue Zeile meldet nichts');
  assert.match(rumpf, /abbrechen\.onclick = neuSchliessen/);
  assert.match(KERN, /if \(feldEl\.hasAttribute\('data-entry-list'\)\) \{ _wireEntryList\(feldEl\); return; \}/);
});

test('[Med·Rot-Beweis] ohne die Weiche im Renderer steht die Chip-Wolke da', () => {
  const ohne = KERN.replace("&& entryKindOf(feld)) {\n    return entryListHTML(feld, roh, sektorId);", '&& false) {\n    return entryListHTML(feld, roh, sektorId);');
  assert.notEqual(ohne, KERN, 'die Weiche ist gefunden');
  const tmp = path.join(require('node:os').tmpdir(), 'medikation-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, ohne);
  try {
    const { V } = ladeKern({ htmlPfad: tmp, backen: true });
    const funde = listeFunde(V.feldInputHTML(feldVon(V), [{ text: 'Ramipril' }], null, 'health'), 1);
    assert.ok(funde.includes('keine Medikamentenliste'), funde.join(' | '));
    assert.ok(funde.includes('Chip-Wolken-Eingabe steht noch da'));
  } finally { fs.unlinkSync(tmp); }
});

test('[Med·Senke] die neue Zeile nach dem Speichern maskiert jeden Wert (Senke in _wireEntryList)', () => {
  const { V } = ladeKern(ZUSATZ);
  const boese = '"><img src=x onerror=alert(1)>';
  const html = V.__zusatz._entryInnerHTML(V.ENTRY_KINDS.medication, { text: boese, name: boese, strength: boese, dosis: boese, note: '<script>x</script>' });
  assert.ok(html.includes('data-med-feld="name"'), 'Positivkontrolle: die Zeile ist gebaut');
  assert.ok(!/<img|<script/i.test(html), 'kein Wert wird zu Markup: ' + html);
  // Rot-Beweis: ohne Maskierung stünde das Markup da.
  assert.ok(/<img/.test('<input value="' + boese + '">'));
});
