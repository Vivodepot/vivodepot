'use strict';
/* Befund ALTBESTAND-V1077-NICHT-AB-WERK (05.12.2026, Klasse Datenverlust). Die Situations-Templates ab Werk tragen keine
   `suchbegriffe` mehr (die Suchwörter stehen im Textsatz der Sprache). Damit änderte sich ihr Rezept-Fingerabdruck. Ein Depot, das mit
   v1077 angelegt wurde, trägt in seiner Mitschrift noch die alte Nutzlast. Fehlt deren Fingerabdruck in der Menge der früher
   ausgelieferten Fassungen, prüft die Lese-App die Mitschrift streng und verwirft die Situationen (gemessen: 1 von 10).
   Geschlossen mit der Erhebung der früheren Fassungen aus der Liste der ausgelieferten Stände.
   Je aufgenommene Fassung liegen die ausgelieferten Situations-Module als Fixtures, byte-gleich aus dem ausgelieferten Commit.
   Probe: Lese-App und Kern erkennen jede Situation der Mitschrift als ab Werk. Rot-Beweis: ohne die Fingerabdrücke der Fassung nicht. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');
const { ladeKern } = require('./load-kern.js');
const os = require('node:os');

const _wegwerf = [];
after(() => { for (const d of _wegwerf) fs.rmSync(d, { recursive: true, force: true }); });
function kernAusHtml(html) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'altbestand-')); _wegwerf.push(d);
  const p = path.join(d, 'vivodepot.html');
  fs.writeFileSync(p, html);
  return ladeKern({ htmlPfad: p, blank: true });
}

/* Je Fassung die ausgelieferten Situations-Module, byte-gleich aus dem ausgelieferten Commit (`git show <commit>:<pfad>`), und welches
   Produkt welches Modul in seine Mitschrift schreibt. Der Index je Produkt entsteht hier, er ist keine eigene Fixture. */
const FASSUNGEN = {
  v1077: { privat: ['privat-de', 'privat-en'], 'pro-de': ['pro-de'], 'pro-en': ['pro-en'] },
};
// Öffentlich gehen nur die Privat-Produkte hinaus, die Pro-Fixtures bleiben drinnen; ein Pro-Teil läuft nur, wo das Produkt gebaut wird.
const baubar = (slug) => require('../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);
function fixture(fassung) {
  const produkte = {};
  const module = [];
  for (const [teil, alle] of Object.entries(FASSUNGEN[fassung])) {
    const slugs = alle.filter((slug) => baubar(slug));
    if (!slugs.length) continue;
    module.push(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'mitschrift-fruehere-fassung-' + fassung + '-situationen-' + teil + '.json'), 'utf8')));
    for (const slug of slugs) produkte[slug] = [module.length - 1];
  }
  return { produkte, module };
}
const LESEN_HTML = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
const KERN_HTML = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const kopie = (x) => JSON.parse(JSON.stringify(x));
const ids = (ms) => ms.flatMap((m) => Object.keys(m.situationen || {})).sort();

/* Die Fingerabdrücke einer Fassung aus dem generierten Bereich nehmen (für den Rot-Beweis). */
function ohneFingerabdruecke(html, kopf, fps) {
  const a = html.indexOf(kopf);
  const e = html.indexOf(']);', a);
  assert.ok(a > 0 && e > a, 'Vorbedingung: Bereich ' + kopf);
  let bereich = html.slice(a, e);
  for (const fp of fps) {
    const zeile = new RegExp('\\n\\s*"sha256:' + fp + '",?', 'g');
    assert.ok(zeile.test(bereich), 'Vorbedingung: ' + fp + ' steht im Bereich ' + kopf);
    bereich = bereich.replace(zeile, '');
  }
  return html.slice(0, a) + bereich.replace(/,(\s*)$/, '$1') + html.slice(e);
}

async function inLeseApp(ms, html) {
  const { V } = ladeLesen({ ohneSaat: true, html });
  const depot = { schemaVersion: 83, menschen: [], urheberschaft: {}, mappe: [], feldDefinitionen: [], sensibelFelder: {}, sektoren: {},
    abWerkMitschrift: { situationen: kopie(ms) } };
  V.setData(await V._depotUebernehmenGeprueft(depot));
  // Array.from: die Lese-App liefert Felder aus ihrem eigenen Realm.
  // Ab Werk heißt: die Situation steht da und ist nicht als ungeprüft markiert (ein Pro-Template besteht auch die strenge Prüfung).
  const alle = Array.from(V.situationenAlleLesen());
  return { ids: alle.map((s) => s.id).sort(), abWerk: alle.filter((s) => s.ungeprueft === false).map((s) => s.id).sort(),
    verworfen: kopie(V.SITUATIONEN_VERWORFEN_LESEN) };
}
async function imKern(V, ms) {
  const d = { abWerkMitschrift: { situationen: kopie(ms) } };
  await V._depotModuleAbWerkPruefen(d, true);
  return ids(Array.from(V._mitschriftNachInhalt(d.abWerkMitschrift.situationen)));
}
async function fingerabdruecke(V, ms) {
  const out = [];
  for (const m of ms) out.push(await V._modulRezeptFingerabdruck(m));
  return out;
}

// Unbedingter Test auf oberster Ebene (tests/haken-ohne-unbedingten-test.test.js): die Schleife unten legt nur Tests an, wenn
// die Fassungsliste Einträge trägt; eine leere Liste fiele sonst still durch.
test('[Altbestand·Vorbedingung] die Fassungsliste der Schleife ist nicht leer, jede Fassung nennt Produkte mit Modulen', () => {
  const fassungen = Object.keys(FASSUNGEN);
  assert.ok(fassungen.length > 0, 'Vorbedingung: mindestens eine frühere Fassung');
  for (const fassung of fassungen) {
    const produkte = Object.entries(FASSUNGEN[fassung]);
    assert.ok(produkte.length > 0, fassung + ': mindestens ein Produkt');
    for (const [produkt, module] of produkte) assert.ok(module.length > 0, fassung + '·' + produkt + ': mindestens ein Modul');
  }
});

for (const fassung of Object.keys(FASSUNGEN)) {
  const f = fixture(fassung);
  for (const [produkt, idx] of Object.entries(f.produkte)) {
    const ms = idx.map((i) => f.module[i]);
    const erwartet = ids(ms);

    test(`[Altbestand·${fassung}·${produkt}·Lese-App] jede Situation der Mitschrift ist ab Werk`, async () => {
      assert.ok(erwartet.length > 0, 'Vorbedingung: die Mitschrift trägt Situationen');
      const r = await inLeseApp(ms);
      assert.deepEqual(r.verworfen, []);
      assert.deepEqual(r.ids, erwartet);
      assert.deepEqual(r.abWerk, erwartet);
    });

    test(`[Altbestand·${fassung}·${produkt}·Kern] jede Situation der Mitschrift ist ab Werk`, async () => {
      const { V } = ladeKern({ blank: true });
      assert.deepEqual(await imKern(V, ms), erwartet);
    });

    test(`[Altbestand·${fassung}·${produkt}·Rot-Beweis] ohne die Fingerabdrücke der Fassung fällt die Mitschrift`, async () => {
      const { V: L } = ladeLesen({ ohneSaat: true });
      const fps = await fingerabdruecke(L, ms);
      const lesen = await inLeseApp(ms, ohneFingerabdruecke(LESEN_HTML, 'const ABWERK_FRUEHERE_FASSUNGEN_LESEN = new Set([', fps));
      assert.notDeepEqual(lesen.abWerk, erwartet, 'Lese-App ohne den Eintrag');
      const { V } = kernAusHtml(ohneFingerabdruecke(KERN_HTML, 'const ABWERK_FRUEHERE_FASSUNGEN_KERN = new Set([', fps));
      assert.deepEqual(await imKern(V, ms), [], 'Kern ohne den Eintrag');
    });
  }
}
