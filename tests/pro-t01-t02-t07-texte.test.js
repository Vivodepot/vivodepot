'use strict';
/* T01, T02, T07 (HOCH, 04.11.2026): zwei Texte im Pro-Produkt sagten etwas Falsches.
   T01/T02 · Die Unterzeile des Bereichs „Vollmachten“ hieß „Prokura und Verfügungen“ (EN „Prokura, directives“). Verfügungen
             gibt es dort nicht. Sie sagt jetzt, wer für den Betrieb handelt, in DE und EN dasselbe.
   T07     · Das Hilfe-Thema zu Pro nannte „zwei Vorlagen“. Pro trägt vier; der Text nennt die vier so, wie die Vorlagen im
             Produkt heißen, und KEINE Zahl (30.11.2026, 38b7b5fff): wie viele Vorlagen eine Ausgabe mitbringt, hängt von den
             Modulen ab. Die Zahl prüft die Probe am Produkt, nicht am Text.
   Geprüft am gebauten Pro (DE, EN). Pro kommt aus der Produktliste: öffentlich führt sie nur die Privat-Produkte, dann
   springen die Proben auf skip.
   Rot-Beweis: mit den alten Texten im gebauten Produkt fällt die Probe. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');

const PRO = VP.PRODUKTE.map((p) => p.slug).filter((s) => s.startsWith('pro-'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-t01-t07-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const BEREICH = 'pro-vertretung-vollmachten';
const UNTERZEILE = { de: 'Wer für den Betrieb handelt', en: 'Who acts for the business' };
const ZAHLWORT = /\b(eine|zwei|drei|vier|fünf|sechs|beide|\d+) Vorlagen\b|\b(one|two|three|four|five|six|both|\d+) templates\b/i;

// Läuft überall, auch ohne Pro-Produkt im Zuschnitt: die Datei setzt after() und braucht einen unbedingten Test.
test('[T07·Muster] das Muster erkennt jedes Zahlwort vor „Vorlagen“/„templates“ und lässt den Satz ohne Zahl durch, DE und EN', () => {
  for (const z of ['Dazu kommen vier Vorlagen.', 'zwei Vorlagen', 'beide Vorlagen', '4 Vorlagen', 'Four templates come with them.', 'Two templates', 'both templates']) {
    assert.ok(ZAHLWORT.test(z), z);
  }
  assert.ok(!ZAHLWORT.test('Dazu kommen Vorlagen, mit denen Sie informieren.') && !ZAHLWORT.test('Templates come with them to inform customers or staff.'));
});

async function kern(datei) {
  const { V } = kernAus(datei);
  await V.depotAnlegen('probe-passwort-t01-t07-2026-11-04');
  return V;
}
/* Die Titel, die die Karten zeigen: ein Template je Modul, die Sprache aus dem Textsatz (`dok:<id>.titel`). */
const vorlagenTitel = (V) => V.logikModuleAlsKarten().filter((k) => /^pro-vorlage-/.test(k.id)).map((k) => k.titel);

/* Funde je Sprache: Unterzeile, Zahl der Vorlagen im Hilfetext, jede Vorlage dort mit ihrem Namen. */
function maengel(V, sprache) {
  const f = [];
  const b = V.bereicheAlle().find((x) => x.id === BEREICH);
  if (!b) return ['Bereich ' + BEREICH + ' fehlt'];
  if (b.navUnterzeile !== UNTERZEILE[sprache]) f.push('T0' + (sprache === 'de' ? 1 : 2) + ': Unterzeile „' + b.navUnterzeile + '“');
  if (/Verfügung|directive|Procuration|Prokura/i.test(b.navUnterzeile)) f.push('T01/T02: Unterzeile nennt Prokura oder Verfügungen');
  const abschnitt = V.hilfeThemaModell('pro-beruflich').abschnitte.find((a) => /Vorlage|template/i.test(a)) || '';
  if (!abschnitt) f.push('T07: Abschnitt zu den Vorlagen fehlt');
  if (ZAHLWORT.test(abschnitt)) f.push('T07: Zahlwort vor den Vorlagen');
  const titel = vorlagenTitel(V);
  if (titel.length !== 4) f.push('T07: Produkt trägt ' + titel.length + ' Vorlagen, nicht vier');
  // Die beiden Vorlagen zum Informieren stehen als Satz („Kundinnen und Kunden oder die Belegschaft informieren“), die
  // beiden übrigen mit ihrem Titel (in Kleinschreibung, mitten im Satz).
  const genannt = { de: ['Kundinnen und Kunden', 'Belegschaft informieren', 'Übergabeprotokoll', 'Vollmacht für den Betrieb'],
    en: ['inform customers or staff', 'handover record', 'power of attorney for the business'] }[sprache];
  for (const g of genannt) if (!abschnitt.includes(g)) f.push('T07: „' + g + '“ fehlt im Hilfetext');
  for (const t of titel.filter((t) => !/informieren|Informing/.test(t))) {
    if (!abschnitt.toLowerCase().includes(t.toLowerCase())) f.push('T07: Vorlage „' + t + '“ nicht mit ihrem Namen genannt');
  }
  return f;
}

for (const slug of PRO) {
  test('[T01·T02·T07·' + slug + '] Unterzeile „Vollmachten“ und Hilfetext zu den Vorlagen stimmen', async () => {
    assert.deepEqual(maengel(await kern(produktHtml(slug)), slug.slice(-2)), []);
  });
}

function ohne(slug, ersetzungen) {
  let quelle = fs.readFileSync(produktHtml(slug), 'utf8');
  for (const [stelle, ersatz] of ersetzungen) {
    assert.ok(quelle.includes(stelle), 'Mutationsstelle fehlt: ' + stelle.slice(0, 60));
    quelle = quelle.split(stelle).join(ersatz);
  }
  const kopie = path.join(TMP, 'rot-' + Math.random().toString(36).slice(2) + '.html');
  fs.writeFileSync(kopie, quelle);
  return kopie;
}
if (PRO.length) test('[T01·T02·T07·Rot-Beweis] mit den alten Texten fällt die Probe, DE und EN', async () => {
  const de = await kern(ohne(PRO.find((s) => s.endsWith('-de')), [[UNTERZEILE.de, 'Prokura und Verfügungen'],
    ['Dazu kommen Vorlagen, mit denen Sie Kundinnen und Kunden oder die Belegschaft informieren, sowie ein Übergabeprotokoll und eine Vollmacht für den Betrieb.',
      'Dazu kommen zwei Vorlagen, mit denen Sie Kundinnen und Kunden oder die Belegschaft informieren.']]));
  const fde = maengel(de, 'de');
  for (const k of ['T01: Unterzeile', 'T07: Zahlwort', 'T07: „Übergabeprotokoll“ fehlt']) {
    assert.ok(fde.some((x) => x.startsWith(k)), k + ' — ' + fde.join('; '));
  }
  const en = await kern(ohne(PRO.find((s) => s.endsWith('-en')), [[UNTERZEILE.en, 'Prokura, directives'],
    ['Templates come with them to inform customers or staff, along with a handover record and a power of attorney for the business.',
      'Two templates help you inform customers or staff.']]));
  const fen = maengel(en, 'en');
  for (const k of ['T02: Unterzeile', 'T01/T02: Unterzeile nennt', 'T07: Zahlwort', 'T07: „handover record“ fehlt']) {
    assert.ok(fen.some((x) => x.startsWith(k)), k + ' — ' + fen.join('; '));
  }
  // Der Kopf-Text vom 27.11. („vier Vorlagen: zwei, …“) nannte die Namen, aber eine Zahl: auch er fällt.
  const de4 = await kern(ohne(PRO.find((s) => s.endsWith('-de')), [
    ['Dazu kommen Vorlagen, mit denen Sie Kundinnen und Kunden oder die Belegschaft informieren, sowie ein Übergabeprotokoll und eine Vollmacht für den Betrieb.',
      'Dazu kommen vier Vorlagen: zwei, mit denen Sie Kundinnen und Kunden oder die Belegschaft informieren, ein Übergabeprotokoll und eine Vollmacht für den Betrieb.']]));
  assert.deepEqual(maengel(de4, 'de'), ['T07: Zahlwort vor den Vorlagen']);
});
