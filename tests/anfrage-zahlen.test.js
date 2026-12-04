'use strict';
/* Probe — die vier Zahlen im Kopf der Anfrage-Ansicht (U2-ADR-152, Nachtrag 11.10.2026).
   Die Ansicht zeigt immer, wie viele Angaben verlangt sind, wie viele die Stelle als nötig bezeichnet, wie viele bei der Person als
   sensibel markiert sind und wie oft diese Stelle schon gefragt hat. Ohne Schwelle, ohne wertendes Wort, und an den Zahlen hängt nichts.
   Jeder Rot-Beweis baut eine Kopie des Kerns mit dem jeweiligen Fehler. Eine Wortliste belegt nicht, dass ein Text wertfrei ist; sie hält
   nur die genannten Wörter fern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const FUENF = [
  { kennung: 'identity.givenName', zweck: 'Anrede', pflicht: true },
  { kennung: 'identity.familyName', zweck: 'Anrede', pflicht: true },
  { kennung: 'health.insuranceNumber', zweck: 'Abrechnung', pflicht: true },
  { kennung: 'health.allergiesMedicationFoodOther', zweck: 'Sicherheit', pflicht: false },
  { kennung: 'identity.birthPlace', zweck: 'Akte', pflicht: false },
];
// Erfunden: Stelle, Vorgang und Anschrift.
const anfrage = (vorgang, felder = FUENF, von = 'Pflegeheim am Probenweg') => ({
  modulTyp: 'anfrage', anfrageVersion: 1, von, zweck: 'Aufnahme', grundlage: 'Heimvertrag',
  vorgang, gestelltAm: '2026-11-03', gueltigBis: '2099-12-31', felder,
  antwort: { art: 'einmalpasswort', an: 'aufnahme@pflegeheim.example.invalid' },
});
async function frisch(optionen) {
  const k = ladeKern(optionen);
  await k.V.depotAnlegen('anfrage-zahlen-pw-2026');
  return k;
}
function merken(V, a, pruef = null) {
  const m = V.anfrageMerken(V.anfrageAusText(JSON.stringify(a)), pruef);
  assert.equal(m.ok, true, 'Vorbedingung: die Anfrage ist angenommen');
  return m.eintrag;
}
function kopf(k, eintrag) {
  k.V.oeffneAnfrage(eintrag.id);
  return k.document.getElementById('content').innerHTML;
}
function zahlen(html) {
  const aus = {};
  for (const m of html.matchAll(/data-anfrage-zahl="([a-z]+)">[^<]*?(\d+)<\/span>/g)) aus[m[1]] = Number(m[2]);
  return aus;
}
async function mitKopie(ersetze, tue) {
  for (const [a] of ersetze) assert.equal(KERN.split(a).length, 2, 'die Stelle steht genau einmal im Kern: ' + a);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-anfrage-zahlen-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, ersetze.reduce((s, [a, b]) => s.replace(a, b), KERN));
    await tue(await frisch({ htmlPfad: kopie, backen: true }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const AUFRUF = 'anfrageZahlenHTML(anfrageZahlen(eintrag, ab)) +';
const CHIP = `'<span class="doku-std-badge" data-anfrage-zahl="verlangt">'`;
const STELLE = '_anfrageStellenKennung(x) === stelle';
const SENSIBEL = 'const def = kennungFeldDef(f.fuellKennung || f.kennung);\n  return !!(def && feldIstSensibel(def, f.bereich));';
const KNOPF = `if (zustand !== 'abgelaufen' && zustand !== 'abgelehnt') {\n      html += '<div class="bereich-aktionen anfrage-aktionen"><button class="btn" id="anfrage-antworten">'`;

const WERTEND = /zu viel|ungewöhnlich|auffällig|unangemessen|warnung|übermäßig|too many|unusual|excessive|warning|suspicious/i;
const textModule = ['textsatz-de-modul.json', 'textsatz-en-modul.json']
  .map((n) => fs.readFileSync(path.join(__dirname, '..', 'tools', n), 'utf8'));
const vierTexte = (modul) => ['Verlangt', 'Noetig', 'Sensibel', 'Bisher'].map((k) => {
  const m = new RegExp('"strings:anfrageZahl' + k + '\\.text": "([^"]*)"').exec(modul);
  assert.ok(m, 'der Text steht im Modul: ' + k);
  return m[1];
});

test('[Zahlen·a] der Kopf zeigt vier Zahlen; eine Angabe, die das Depot nicht kennt, zählt als verlangt', async () => {
  const k = await frisch();
  merken(k.V, anfrage('V-1'));
  merken(k.V, anfrage('V-2'));
  const html = kopf(k, merken(k.V, anfrage('V-3')));
  assert.deepEqual(zahlen(html), { verlangt: 5, noetig: 3, sensibel: 2, bisher: 2 });
  assert.ok(html.split('id="anfrage-kopf"')[1].split('id="anfrage-meta"')[0].includes('id="anfrage-zahlen"'), 'die Zeile steht im Kopf');
  const mitUnbekannt = FUENF.concat([{ kennung: 'identity.gibtEsNicht', zweck: 'Akte', pflicht: true }]);
  assert.equal(zahlen(kopf(k, merken(k.V, anfrage('V-4', mitUnbekannt)))).verlangt, 6);
});

test('[Zahlen·b] die eigene Sensibel-Markierung zählt; die 0 wird gezeigt', async () => {
  const k = await frisch();
  const eintrag = merken(k.V, anfrage('V-1', [FUENF[0]]));
  assert.deepEqual(zahlen(kopf(k, eintrag)), { verlangt: 1, noetig: 1, sensibel: 0, bisher: 0 });
  k.V.sensibelFeldSetzen('identity', 'givenName', true);
  assert.equal(zahlen(kopf(k, eintrag)).sensibel, 1);
});

test('[Zahlen·c] dieselbe Stelle zählt, ein bloß gleicher Name einer geprüften Stelle nicht, die aktuelle Anfrage nicht', async () => {
  const k = await frisch();
  const geprueft = { geprueft: true, anbieterId: 'stelle-probe', anbieterName: 'Pflegeheim am Probenweg' };
  merken(k.V, anfrage('V-1'), geprueft);
  const ungeprueft = merken(k.V, anfrage('V-2'));
  assert.equal(zahlen(kopf(k, ungeprueft)).bisher, 0, 'der Name allein macht keine Stelle');
  const zweite = merken(k.V, anfrage('V-3'), geprueft);
  assert.equal(zahlen(kopf(k, zweite)).bisher, 1);
  merken(k.V, anfrage('V-3'), geprueft);
  assert.equal(zahlen(kopf(k, zweite)).bisher, 1, 'dieselbe Anfrage zweimal zugestellt zählt einmal');
});

test('[Zahlen·Schwelle] bis auf die Zahl ist das Markup bei 1 und bei 500 gleich', async () => {
  const k = await frisch();
  const bei = (n) => k.V.anfrageZahlenHTML({ verlangt: n, noetig: n, markiert: n, bisher: n }).replace(/\d+/g, '#');
  assert.equal(bei(1), bei(500));
});

test('[Zahlen·Wort] die vier Texte in allen Modulen tragen keines der genannten wertenden Wörter und die Zahl', () => {
  for (const modul of textModule) for (const t of vierTexte(modul)) {
    assert.equal(WERTEND.test(t), false, t);
    assert.ok(t.includes('{n}'), t);
  }
});

test('[Zahlen·Sperre] der Antworten-Knopf steht unabhängig von den Zahlen', async () => {
  const k = await frisch();
  for (const felder of [[FUENF[0]], FUENF]) assert.ok(kopf(k, merken(k.V, anfrage('V-' + felder.length, felder))).includes('id="anfrage-antworten"'));
});

test('[Rot·fehlt] ohne den Aufruf in der Ansicht fehlen die Zahlen', () => mitKopie([[AUFRUF, '']], async (k) => {
  assert.deepEqual(zahlen(kopf(k, merken(k.V, anfrage('V-1')))), {});
}));

test('[Rot·Sensibel] mit dem bloßen Schema-Flag zählt die eigene Markierung nicht', () => mitKopie([[SENSIBEL, 'const def = kennungFeldDef(f.fuellKennung || f.kennung);\n  return !!(def && def.sensibel);']], async (k) => {
  const eintrag = merken(k.V, anfrage('V-1', [FUENF[0]]));
  k.V.sensibelFeldSetzen('identity', 'givenName', true);
  assert.equal(zahlen(kopf(k, eintrag)).sensibel, 0);
}));

test('[Rot·Stelle] nach dem Namen gezählt, zählte die ungeprüfte Namensgleiche mit', () => mitKopie([[STELLE, 'x.von === eintrag.von']], async (k) => {
  merken(k.V, anfrage('V-1'), { geprueft: true, anbieterId: 'stelle-probe', anbieterName: 'Pflegeheim am Probenweg' });
  assert.equal(zahlen(kopf(k, merken(k.V, anfrage('V-2')))).bisher, 1);
}));

test('[Rot·Schwelle] eine gepflanzte Schwelle ändert das Markup', () => mitKopie([[CHIP, `'<span class="doku-std-badge' + (z.verlangt > 10 ? ' warn' : '') + '" data-anfrage-zahl="verlangt">'`]], async (k) => {
  const bei = (n) => k.V.anfrageZahlenHTML({ verlangt: n, noetig: n, markiert: n, bisher: n }).replace(/\d+/g, '#');
  assert.notEqual(bei(1), bei(500));
}));

test('[Rot·Wort] ein gepflanzter wertender Text fällt', () => {
  assert.equal(WERTEND.test('Ungewöhnlich viele Angaben: {n}'), true);
  assert.equal(WERTEND.test('Unusual: {n}'), true);
});

test('[Rot·Sperre] eine gepflanzte Bedingung auf die Zahl nimmt den Knopf weg', () => mitKopie([[KNOPF, `if (anfrageZahlen(eintrag, ab).verlangt < 3) {\n      html += '<div class="bereich-aktionen anfrage-aktionen"><button class="btn" id="anfrage-antworten">'`]], async (k) => {
  assert.equal(kopf(k, merken(k.V, anfrage('V-1'))).includes('id="anfrage-antworten"'), false);
}));
