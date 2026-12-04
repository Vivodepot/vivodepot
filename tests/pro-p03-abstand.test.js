'use strict';
/* P03-ABSTAND (04.11.2026): Zwischen dem letzten Knopf einer Auszugskarte und dem Titel der nächsten fehlte jeder Abstand; der
   Titel gehörte optisch zur Karte darüber. Regel seit diesem Fix, geprüft im gebauten Produkt (pro-de, pro-en):
   (1) jede Auszugskarte trägt die Klasse `auszug-karte` neben der Klasse ihrer Vorlage;
   (2) das Erscheinungsbild im Produkt setzt zwischen zwei Karten und vor „Für Sie persönlich“ `--space-5` (24 px) als Abstand
       nach oben, nach der letzten Karte ebenso nach unten;
   (3) `--space-5` ist mindestens 1.5rem, also deutlich mehr als die rund 8 px zwischen den Knöpfen.
   Gemessen im Browser bei 390 und 1440 (DE, EN): 24 px zwischen den Karten. Rot-Beweis: ohne Klasse oder ohne Regel fällt die Probe. */
const { after } = require('node:test');
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');

const PRO = VP.PRODUKTE.map((p) => p.slug).filter((s) => s.startsWith('pro-'));
const HEIMAT = 'pro-aufbewahrung-ordnung';
const PW = 'probe-passwort-p03-abstand-2026-11-04';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-p03-abstand-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const REGEL_ZWISCHEN = /\.auszug-karte \+ \.auszug-karte, \.auszug-karte \+ \.auszug-persoenlich-titel \{ margin-top: var\(--space-5\); \}/;
const REGEL_DANACH = /\.auszug-karte:last-child \{ margin-bottom: var\(--space-5\); \}/;

/* Die Mängel an einem Bereichs-HTML und am Quelltext des gebauten Produkts. */
function maengel(h, quelle) {
  const f = [];
  // Eine Karte: ein div, dann Hinweiszeilen, dann der erste Knopf mit seinem data-Attribut.
  const karten = [...h.matchAll(/<div class="([^"]*)">(?:<p class="sektion-hint[^"]*">(?:<strong>)?[^<]*(?:<\/strong>)?<\/p>)*<button type="button" class="btn" data-/g)].map((m) => m[1]);
  if (!karten.length) f.push('keine Auszugskarte gefunden');
  for (const k of karten) if (!k.split(' ').includes('auszug-karte')) f.push('Karte ohne auszug-karte: ' + k);
  if (!REGEL_ZWISCHEN.test(quelle)) f.push('keine Regel für den Abstand zwischen zwei Karten');
  if (!REGEL_DANACH.test(quelle)) f.push('keine Regel für den Abstand nach der letzten Karte');
  const m = /"--space-5":\s*"([\d.]+)rem"/.exec(quelle);
  if (!m || Number(m[1]) < 1.5) f.push('--space-5 kleiner als 1.5rem oder nicht gefunden');
  return f;
}

for (const slug of PRO) {
  test('[P03-ABSTAND] ' + slug + ': jede Auszugskarte trägt auszug-karte, das Erscheinungsbild setzt 24 px dazwischen', async () => {
    const datei = produktHtml(slug, TMP);
    const quelle = fs.readFileSync(datei, 'utf8');
    const k = kernAus(datei);
    await k.V.depotAnlegen(PW);
    k.V.renderSektor(HEIMAT);
    const h = String(k.document.getElementById('content').innerHTML);
    assert.ok((h.match(/class="auszug-karte /g) || []).length >= 2, 'mindestens zwei Karten, sonst prüft der Abstand nichts');
    assert.deepEqual(maengel(h, quelle), []);
  });
}

test('[P03-ABSTAND·Rot] ohne Klasse oder ohne Regel fällt die Probe', async () => {
  const datei = produktHtml(PRO[0], TMP);
  const quelle = fs.readFileSync(datei, 'utf8');
  const k = kernAus(datei);
  await k.V.depotAnlegen(PW);
  k.V.renderSektor(HEIMAT);
  const h = String(k.document.getElementById('content').innerHTML);
  assert.deepEqual(maengel(h, quelle), [], 'Ausgangslage grün');
  const ohneKlasse = h.replace(/class="auszug-karte /g, 'class="');
  assert.ok(maengel(ohneKlasse, quelle).some((x) => x.startsWith('Karte ohne auszug-karte')));
  const ohneRegel = quelle.replace(REGEL_ZWISCHEN, '');
  assert.notEqual(ohneRegel, quelle, 'der Anker der Rot-Probe muss treffen');
  assert.ok(maengel(h, ohneRegel).includes('keine Regel für den Abstand zwischen zwei Karten'));
});
