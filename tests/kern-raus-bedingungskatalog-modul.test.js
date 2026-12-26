'use strict';
/* Kern raus, Bedingungskatalog (22.12.2026; Entscheidung 19.12.2026 „Alles raus aus dem Kern“): der Ab-Werk-Bedingungskatalog ist ein Modul des
   Rezepts (modulTyp `bedingungskatalog`, tools/bedingungskatalog/vivodepot-bedingungskatalog.json) und steht im Kern nur noch als Region
   AB_WERK_BEDINGUNGSKATALOG, die allein der Produktbau füllt.
   Geprüft: (1) der Kern ohne Rezept trägt keinen Katalog und schlägt geschlossen fehl (keine Bedingung, keine Ausnahme, kein Wurf);
   (2) das Produkt trägt den Katalog, der wirkt wie der frühere Kern-Inhalt (Entscheidung 16.09.2026 „Weg 3“: fünf öffentlich genannte
   MyTerms-Kennungen mit Quelle, als Beispiele markiert); (3) ein anderes Modul im Steckplatz wirkt ohne Kern-Änderung;
   (4) fehlt das Modul, bleibt eine Festlegung der Person in der Datei stehen und gilt weiter.
   Rot-Beweis: auf dem Stand davor trägt der Kern die Konstante selbst, (1) und der Region-Test sind dort rot. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });

const QUELLE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
// Ein erfundenes Modul einer anderen Herausgeberin.
const PROBE = { modulTyp: 'bedingungskatalog', moduleVersion: 1, herkunft: 'probe-kammer', eintraege: [
  { kennung: 'PROBE-A', quelle: 'https://example.org/bedingungen/a', beispiel: true },
  { kennung: 'PROBE-B', quelle: 'https://example.org/bedingungen/b' }] };
const GEBACKEN = /\/\* AB_WERK_BEDINGUNGSKATALOG:BEGIN \*\/\nconst AB_WERK_BEDINGUNGSKATALOG = (.*);\n\/\* AB_WERK_BEDINGUNGSKATALOG:END \*\//;
// Der Katalog, den der Kern bis 22.12.2026 selbst trug, nach der Prüfung (bedingungskatalog()): Herkunft und die fünf Einträge.
const FRUEHER = JSON.stringify({ herkunft: 'vivodepot', eintraege: ['SD-BASE', 'SD-BASE-DP', 'PDC-AI', 'PDC-GOOD', 'PDC-INTENT']
  .map((kennung) => ({ kennung, quelle: 'https://myterms.info/agreements/', beispiel: true })) });

function laden(text) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-raus-bk-'));
  tempOrdner.push(ordner);
  const p = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(p, text);
  return ladeKern({ htmlPfad: p }).V;
}

test('[Kern raus BK] der Kern trägt den Katalog nicht mehr, nur die leere Region', () => {
  assert.match(QUELLE, /\/\* AB_WERK_BEDINGUNGSKATALOG:BEGIN \*\/\nconst AB_WERK_BEDINGUNGSKATALOG = null;\n\/\* AB_WERK_BEDINGUNGSKATALOG:END \*\//);
  assert.equal(QUELLE.split('\n').filter((z) => /^const AB_WERK_BEDINGUNGSKATALOG\b/.test(z)).length, 1);
  assert.doesNotMatch(QUELLE, /myterms\.info/, 'keine Quelle des Katalogs im Kern');
});

test('[Kern raus BK] Kern ohne Rezept: kein Katalog, geschlossen (keine Bedingung, keine Ausnahme, kein Wurf)', () => {
  const V = laden(QUELLE);
  assert.equal(V.AB_WERK_BEDINGUNGSKATALOG, null);
  const r = V.bedingungskatalogModulPruefen(null);
  assert.equal(r.gueltig, false);
  assert.equal(r.katalog, null);
  const k = V.bedingungskatalog();
  assert.equal(k.herkunft, null);
  assert.equal(k.eintraege.length, 0);
});

test('[Kern raus BK] das Produkt trägt den Katalog aus dem Modul; er wirkt wie der frühere Kern-Inhalt', () => {
  // Jedes Produkt, das sich in dieser Fassung bauen lässt (im öffentlichen Zuschnitt nur die baubaren, s. tools/lib/vier-produkte.js).
  for (const { slug } of PRODUKTE) {
    const produkt = testProduktText(QUELLE, { slug });
    assert.ok(GEBACKEN.exec(produkt), slug + ': der Produktbau setzt den Steckplatz');
    const V = laden(produkt);
    assert.equal(JSON.stringify(V.bedingungskatalog()), FRUEHER, slug);
    assert.deepEqual(V.bedingungskatalogModulPruefen(V.AB_WERK_BEDINGUNGSKATALOG).verworfene, [], slug);
  }
});

test('[Kern raus BK] ein anderes Modul im Steckplatz wirkt ohne Kern-Änderung', () => {
  const produkt = testProduktText(QUELLE, { slug: 'privat-de' });
  const m = GEBACKEN.exec(produkt);
  const V = laden(produkt.replace(GEBACKEN, (z) => z.replace(m[1], JSON.stringify(PROBE))));
  const k = V.bedingungskatalog();
  assert.equal(k.herkunft, 'probe-kammer');
  assert.deepEqual(k.eintraege.map((e) => [e.kennung, e.beispiel]), [['PROBE-A', true], ['PROBE-B', false]]);
});

/* Datenbestand: die Festlegung der Person (data.bedingungFestlegung) nennt Kennungen des Katalogs. Dass ein Wechsel an der Auswahl
   sie nicht still aufhebt, prüft tests/bedingung-unbekannter-katalog.test.js. */
test('[Kern raus BK] fehlt das Modul, bleibt die Festlegung der Person stehen und gilt weiter', async () => {
  const { V: P } = ladeKern();
  await P.depotAnlegen('Probe-Passwort-2026!');
  await P.bedingungFestlegen('SD-BASE', 'PDC-AI');
  const festlegung = JSON.parse(JSON.stringify(P.getData().bedingungFestlegung));
  assert.equal(festlegung.bevorzugt.kennung, 'SD-BASE', 'Vorbedingung: im Produkt festgelegt');

  const { V } = ladeKern({ blank: true });
  const d = V.leeresDepot();
  d.bedingungFestlegung = JSON.parse(JSON.stringify(festlegung));
  const nach = V.depotNormalisieren(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(JSON.parse(JSON.stringify(nach.bedingungFestlegung)), festlegung, 'das Öffnen schreibt nichts um');
  assert.deepEqual(JSON.parse(JSON.stringify(V.bedingungFestlegungNormalisieren(nach.bedingungFestlegung))), festlegung, 'sie gilt weiter');
});
