'use strict';
/* ═══════════════════════════════════════════════════════════════════════════
   Die Erkannt-Zeile der Einlese-Vorschau nennt das Dokument in Klartext (30.11.2026)
   ───────────────────────────────────────────────────────────────────────────
   Drei Leser-Formate kamen mit der Leser-Kette dazu: der Datensatz eines Depots, die Sterbefallanzeige
   nach XPersonenstand und die Antwort auf ein Gesprächsblatt (FHIR QuestionnaireResponse). Für jedes steht
   ein Klartext im Textsatz (strings:importKlartext.<id>.text). Die Vorschau zeigt ihn in der ersten Zeile
   (einlesenErkanntZeileHTML); fehlte er, stünde dort die technische Bezeichnung des Einlesewegs.

   Die Proben:
     - je Format: importKlartextFuer liefert den Satz aus dem deutschen Textsatz, und die Erkannt-Zeile
       zeigt genau ihn hervorgehoben, nicht die technische Bezeichnung
     - EN: jedes der drei Formate hat einen eigenen englischen Satz
     - ROT-BEWEIS: ein Kern, dessen Erkannt-Zeile den Klartext nicht mehr holt (Kopie), fällt durch
   ═══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const DE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json'), 'utf8'));
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8'));
const FORMATE = ['vivodepot-datensatz', 'xpersonenstand-sterbefall', 'fhir-questionnaire-response'];
const TECHNISCH = 'technische-bezeichnung-des-lesers';

function erkanntFett(V, id) {
  const html = V.einlesenErkanntZeileHTML({ formatId: id, quelleLabel: TECHNISCH, dateiname: 'datei.json', zeilen: [], listen: [] });
  const m = /<strong>([^<]*)<\/strong>/.exec(html);
  assert.ok(m, 'die Erkannt-Zeile hat eine hervorgehobene Bezeichnung: ' + html.slice(0, 200));
  return m[1];
}

test('[Erkannt·Klartext] die drei Leser-Formate stehen in der Erkannt-Zeile mit ihrem Satz aus dem Textsatz', () => {
  const { V } = ladeKern();
  for (const id of FORMATE) {
    const satz = DE.texte['strings:importKlartext.' + id + '.text'];
    assert.ok(typeof satz === 'string' && satz.trim(), id + ': Satz im deutschen Textsatz');
    assert.equal(V.importKlartextFuer(id), satz, id + ': importKlartextFuer liefert den Satz');
    const fett = erkanntFett(V, id);
    assert.equal(fett, V.escapeHTML(satz), id + ': die Erkannt-Zeile zeigt den Klartext');
    assert.notEqual(fett, TECHNISCH, id + ': nicht die technische Bezeichnung');
  }
});

test('[Erkannt·Klartext·EN] jedes der drei Formate hat einen eigenen englischen Satz', () => {
  const saetze = FORMATE.map((id) => EN.texte['strings:importKlartext.' + id + '.text']);
  saetze.forEach((t, i) => assert.ok(typeof t === 'string' && t.trim(), FORMATE[i] + ': EN-Satz'));
  assert.equal(new Set(saetze).size, FORMATE.length, 'die drei Sätze sind verschieden');
});

test('[Erkannt·Klartext·Rot-Beweis] holt die Erkannt-Zeile den Klartext nicht, steht die technische Bezeichnung da', () => {
  const alt = "const was = importKlartextFuer(plan.formatId) || plan.quelleLabel || '';";
  assert.ok(KERN.includes(alt), 'die Stelle steht im Kern');
  const ohne = KERN.replace(alt, "const was = plan.quelleLabel || '';");
  const tmp = path.join(os.tmpdir(), 'kern-ohne-klartext-' + process.pid + '.html');
  fs.writeFileSync(tmp, ohne);
  let V;
  try { V = ladeKern({ htmlPfad: tmp, backen: true }).V; } finally { fs.rmSync(tmp, { force: true }); }
  for (const id of FORMATE) assert.equal(erkanntFett(V, id), TECHNISCH, id + ': ohne Klartext fällt die Probe');
});
