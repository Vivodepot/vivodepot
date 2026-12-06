'use strict';
/* Suchwörter der Situationen aus dem Sprachmodul (05.12.2026). Die Suchwörter einer Situation stehen im Textsatz ihrer Sprache
   (suche:alltag.<id>), nicht im Situations-Template. Eine neue Sprache bringt sie allein mit ihrem Textsatz-Modul, ohne Eingriff in
   Template oder Kern.
   (a) Je Produkt findet die Suche Notar, Arzttermin und Erbfall über die Wörter seiner Sprache; die Pro-Situationen in den Pro-Produkten.
   (b) Kein Situations-Template ab Werk trägt `suchbegriffe`.
   (c) Ein Textsatz-Modul in einer erfundenen Sprache (xa) bringt eigene Wörter für den Notar; die Suche findet sie.
   Rot-Beweis am Kanon 69ad42809: dort fand „inheritance“ in privat-en den Erbfall nicht (seine Wörter standen deutsch im Template),
   und die Suche las die Wörter aus dem Template. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const PW = 'Suchwoerter-Sprachmodul-2026!';
const PRIVAT = {
  de: { notar: 'Testament', arzt: 'Patientenkurzakte', erbfall: 'Nachlass' },
  en: { notar: 'will', arzt: 'patient summary', erbfall: 'inheritance' },
};
const PRO = {
  de: { 'pro-vertretung': 'Prokura', 'pro-uebergabe': 'Zuständigkeit', 'pro-einarbeitung': 'Onboarding', 'pro-nachfolge': 'Betriebsübergabe' },
  en: { 'pro-vertretung': 'procuration', 'pro-uebergabe': 'responsibility', 'pro-einarbeitung': 'induction', 'pro-nachfolge': 'business transfer' },
};
// Öffentlich gehen nur die Privat-Produkte hinaus; die Pro-Fälle laufen, wo das Produkt gebaut wird.
const baubar = (slug) => require('../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);
const FAELLE = Object.fromEntries(Object.entries({
  'privat-de': PRIVAT.de, 'privat-en': PRIVAT.en,
  'pro-de': PRO.de, 'pro-en': PRO.en,
}).filter(([slug]) => baubar(slug)));

async function offen(produkt) {
  const { V } = ladeKern({ produkt });
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  return V;
}
const findet = (V, wort, id) => V._sucheAlleTreffer(wort).some((e) => (e.quelle === 'situation' || e.quelle === 'anlass')
  && (e.label === (V.situationenAlle().find((s) => s.id === id) || {}).titel || (V.anlaesseAlle().find((a) => a.id === id) || {}).label === e.label));

for (const [produkt, woerter] of Object.entries(FAELLE)) {
  test(`[Suchwörter·${produkt}] die Situationen finden sich über die Wörter der Sprache des Produkts`, async () => {
    const V = await offen(produkt);
    const fehlt = Object.entries(woerter).filter(([id, w]) => V.situationenAlle().some((s) => s.id === id) && !findet(V, w, id)).map(([id, w]) => id + ' über „' + w + '“');
    assert.deepEqual(fehlt, []);
    const fehlen = Object.keys(woerter).filter((id) => !V.situationenAlle().some((s) => s.id === id));
    assert.deepEqual(fehlen, [], 'Vorbedingung: das Produkt trägt alle genannten Situationen');
  });
}

/* Die Pro-Suchwörter stehen wie alle Pro-Kennungen im gemeinsamen Textsatz der Sprache. Sie wirken nur, wo das Produkt die
   Situation trägt: In Privat findet ein Pro-Wort keine Situation und keinen Anlass. Rot-Beweis: dieselbe Suche findet sie in Pro. */
for (const [produkt, woerter] of [['privat-de', PRO.de], ['privat-en', PRO.en]]) {
  test(`[Suchwörter·${produkt}·ohne Pro] die Pro-Wörter finden in ${produkt} keine Situation und keinen Anlass`, async () => {
    const V = await offen(produkt);
    assert.equal(V.situationenAlle().some((s) => /^pro-/.test(s.id)), false, 'Vorbedingung: das Produkt trägt keine Pro-Situation');
    const treffer = Object.values(woerter).filter((w) => V._sucheAlleTreffer(w).some((e) => e.quelle === 'situation' || e.quelle === 'anlass'));
    assert.deepEqual(treffer, []);
  });
}

test('[Suchwörter·Template] kein Situations-Template ab Werk trägt suchbegriffe', () => {
  // Die Quellen kommen aus dem Rezept jedes Produkts, das hier gebaut wird (Module und Templates mit Situationen).
  // Öffentlich fehlen die zurückgehaltenen Vorlagen; vorlageAufloesen nimmt dort ihr erfundenes Gegenstück, im Kanon wirft es, wenn eine fehlt.
  const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
  const quellen = [...new Set(PRODUKTE.filter((p) => baubar(p.slug)).flatMap((p) => [...(p.modulPfade || []), ...(p.templatePfade || [])]))]
    .map((q) => ({ q, j: JSON.parse(fs.readFileSync(vorlageAufloesen(path.join(__dirname, '..'), q), 'utf8')) })).filter(({ j }) => j && j.situationen);
  assert.ok(quellen.length > 0, 'Vorbedingung: die Rezepte nennen Situations-Quellen');
  for (const { q, j } of quellen) {
    const mit = Object.entries(j.situationen).filter(([, s]) => s && s.suchbegriffe !== undefined).map(([id]) => id);
    assert.deepEqual(mit, [], path.relative(path.join(__dirname, '..'), q));
  }
});

test('[Suchwörter·Grundkonzept] ein Textsatz-Modul einer neuen Sprache bringt die Wörter mit, ohne Template oder Kern', () => {
  const { V } = ladeKern();
  const sprachBasis = V._sprachBasis();
  assert.equal(typeof sprachBasis['suche:alltag.notar'], 'string', 'Vorbedingung: die Kennung ist bekannt');
  V.setData({ sektoren: {}, menschen: [], textsprache: 'xa', textsatzModule: [
    { modulTyp: 'textsatz', sprache: 'xa', moduleVersion: 1, anbieterId: 'probe', texte: { 'suche:alltag.notar': 'Xaworda, Xawordb' } }] });
  V._textsatzModuleAusDepotAnmelden(V.getData());
  V.textsatzSpracheWaehlen('xa');
  assert.deepEqual(V._sucheAlltag('notar'), ['Xaworda', 'Xawordb']);
  // Die Titel stehen in xa nicht im Modul; die Suche findet die Situation trotzdem über ihre Wörter.
  const treffer = V._sucheKatalogAufbauen().filter((e) => (e.quelle === 'situation' || e.quelle === 'anlass') && e.alltag.includes('Xaworda'));
  // Der Notar steht je nach Produkt als Situation oder als ihr Anlass im Katalog; beide lesen dieselben Wörter.
  assert.ok(treffer.length > 0, 'die Suche liest die Wörter des neuen Sprachmoduls');
});
