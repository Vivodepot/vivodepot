'use strict';
/* Die HTML-Senke der PDF-Frage in der Lese-App (lesePdfFrageZeigen, tools/html-senken-grundlinie.json): ein bösartiger Wert in Titel
   oder Knopftext kommt maskiert an, und der Körper, den der einzige Aufrufer (_pdfZweckErfragen) übergibt, besteht nur aus festem
   Markup und Texten über escapeHTML. Rot-Beweis: ohne die Maskierung des Titels fällt die Probe. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');

const LESEN = fs.readFileSync(LESEN_PATH, 'utf8');
const HOOK = '\nglobalThis.__ALT__ = { lesePdfFrageZeigen };\n';
const BOESE = '<img src=x onerror="alert(1)">';
const AUSBRUCH = '"><script>alert(2)</script>';

function zeigen(html) {
  const { V } = ladeLesen({ html, exportHook: HOOK });
  const stelle = { innerHTML: '', hidden: true };
  V.lesePdfFrageZeigen({
    titel: BOESE, koerperHTML: '<p>fest</p>', primaerLabel: AUSBRUCH,
    zweitAktion: { label: BOESE, handler: () => {} }, onPrimaer: () => {}, onAbbrechen: () => {},
  }, stelle);
  return stelle.innerHTML;
}
const roh = (h) => h.includes('<img') || h.includes('<script') || h.includes('onerror="');

test('[PDF-Frage·Senke] Titel und Knopftexte mit Markup und Attribut-Ausbruch kommen maskiert an', () => {
  const h = zeigen(LESEN);
  assert.ok(h.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'), 'Positivkontrolle: der Titel steht maskiert da');
  assert.ok(h.includes('&quot;&gt;&lt;script&gt;'), 'Positivkontrolle: der Knopftext steht maskiert da');
  assert.equal(roh(h), false, 'ein Wert kam roh als Markup an');
});

test('[PDF-Frage·Senke] der einzige Aufrufer übergibt nur festes Markup und Texte über escapeHTML', () => {
  const aufrufe = LESEN.match(/koerperHTML:[\s\S]*?(?=\n\s+primaerLabel:)/g) || [];
  assert.equal(aufrufe.length, 1, 'Vorbedingung: genau ein Aufrufer setzt koerperHTML');
  const ohneFest = aufrufe[0].replace(/^koerperHTML:/, '').replace(/\/\/[^\n]*/g, '')
    .replace(/escapeHTML\(STRINGS\.[A-Za-z0-9_]+\)/g, '').replace(/'[^'\n]*'/g, '').replace(/[\s+,]/g, '');
  assert.equal(ohneFest, '', 'im Körper steht ein Wert, der weder fest noch über escapeHTML gesetzt ist: ' + ohneFest);
});

test('[PDF-Frage·Senke·Rot-Beweis] ohne Maskierung des Titels kommt der Wert roh an', () => {
  const gepflanzt = LESEN.replace("<strong>' + escapeHTML(o.titel) + '</strong>", "<strong>' + o.titel + '</strong>");
  assert.notEqual(gepflanzt, LESEN, 'die Pflanzstelle wurde nicht gefunden');
  assert.equal(roh(zeigen(gepflanzt)), true);
});
