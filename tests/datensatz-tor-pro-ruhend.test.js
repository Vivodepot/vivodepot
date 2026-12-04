'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Befund DATENSATZ-TOR-PRO-RUHEND (03.11.2026): fließt in Pro aus einem ruhenden Bürger-Bereich ein verborgener Wert ab?
   ────────────────────────────────────────────────────────────────────────
   Die Tore vor Datensatz (`_datensatzAusEintraegen`) und Format (`baueAusMapping`) fragen nur, wenn der Bereich im
   Anzeige-Index `SEKTOR_BY_ID` steht. Der Befund: in Pro fehlt dort ein ruhender Bürger-Bereich, und das Tor bliebe stumm.

   ABGELÖST DURCH DIE WECKUNG (gemessen 30.11.2026 am Kopf c1432b0c4): Ein Schreibvorgang weckt in Pro den ruhenden
   Bereich in derselben Sitzung; der Kern baut den Anzeige-Index neu (`bereicheAlle()` enthält den Bereich danach), und
   das Tor fragt ihn. Der frühere Fix (Tore über `_sektorAusKatalog`, 486ff6aed) wird darum nicht gebaut (Entscheid 30.11.2026).
   Diese Probe hält beides fest: der Bereich ruht vor dem Schreiben und ist danach geweckt, und ein verborgener Wert
   gelangt weder in Datensatz noch in Format.

   ROT-BEWEIS, EINGEBAUT: Die letzte Probe nimmt in einer Kopie des Pro-Kerns das Tor aus `_liesSektorWertText` und aus
   `baueAusMapping`. Dann steht der verborgene Wert im Format — die erste Probe prüft also wirklich etwas.
   LADEWEG (30.11.2026): Dieselbe Zusage gilt, wenn der Wert nicht im Sitzungsverlauf geschrieben, sondern aus einer Depotdatei
   geladen wird. `depotLaden` baut den Anzeige-Index aus den Daten neu; ein ruhender Bereich mit Wert ist danach geweckt, und das
   Tor fragt ihn. Zwei weitere Proben halten das fest, die zweite mit eigenem Rot-Beweis (Tor aus der Kernkopie genommen).
   Hinweis: `V.__zusatz.SEKTOR_BY_ID` ist der Stand beim Laden (der Kern weist den Index neu zu); geweckt wird darum
   über `bereicheAlle()` gemessen.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');

const LOAD_KERN = path.join(__dirname, 'load-kern.js');
// Öffentlicher Weg: ohne Pro-Produkt im Zuschnitt entfallen die Pro-Fälle; die Gegenprobe mit privat-de läuft.
function baubar(slug) { return PRODUKTE.some((p) => p.slug === slug); }
const BEREICH = 'advanceCare';
const TOR = 'spousalRepresentationObjection';
const VERBORGEN = 'spousalRepresentationObjectionSince';   // sichtbar nur bei TOR = ja
const WERT = '2019-05-05';

const LESER_TOR = '\n  if (!feldSichtbar(feld, (data && data.sektoren && data.sektoren[sektorId]) || {}, bereichFelder(sektorId))) return undefined;';
const MAPPING_TOR = 'if (def && !_listenSelektorZerlegen(m.feld) && SEKTOR_BY_ID[sektorId]';
const MAPPING_OHNE_TOR = 'if (def && !_listenSelektorZerlegen(m.feld) && false';

const PASSWORT = 'tor-ruhend-probe-2026';

async function kern(slug, ohneTor, anlegen = true) {
  const p = PRODUKTE.find((x) => x.slug === slug);
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-tor-ruhend-' + slug + '-'));
  const r = konfektionieren({
    ziel, slug, modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n',
    unsignierteModulDateien: modulDateienFuer(p),
  });
  const html = path.join(r.ordner, 'vivodepot.html');
  if (ohneTor) {
    let t = fs.readFileSync(html, 'utf8');
    // Die Tor-Zeile steht in jedem Leser hinter demselben Tor (_liesSektorWertText, _liesSektorOptionswert, FIM-Code); ohne Tor heißt: in allen.
    if (t.split(LESER_TOR).length < 2) throw new Error('Rot-Beweis: die Tor-Zeile der Leser fehlt');
    if (t.split(MAPPING_TOR).length !== 2) throw new Error('Rot-Beweis: das Tor in baueAusMapping steht nicht genau einmal');
    t = t.split(LESER_TOR).join('').replace(MAPPING_TOR, MAPPING_OHNE_TOR);
    fs.writeFileSync(html, t, 'utf8');
  }
  const vorher = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = html;
  delete require.cache[require.resolve(LOAD_KERN)];
  let V;
  try {
    V = require(LOAD_KERN).ladeKern({ blank: true, zusatzBindungen: ['bereicheAlle', '_sektorAusKatalog', '_datensatzAusEintraegen', 'baueAusMapping'] }).V;
  } finally {
    if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
    delete require.cache[require.resolve(LOAD_KERN)];
    fs.rmSync(ziel, { recursive: true, force: true });
  }
  if (anlegen) {
    await V.depotAnlegen(PASSWORT);
    V.akteurSelbstErklaeren('Probe');
  }
  return V;
}

/* Erst „ja“ mit Datum, dann „nein“: das Datum bleibt gespeichert und ist verborgen. Mit sichtbar = true bleibt „ja“. */
function schreiben(V, sichtbar) {
  V.sektorFeldSetzen(BEREICH, TOR, 'ja');
  V.sektorFeldSetzen(BEREICH, VERBORGEN, WERT);
  if (!sichtbar) V.sektorFeldSetzen(BEREICH, TOR, 'nein');
  assert.equal(V.getData().sektoren[BEREICH][VERBORGEN], WERT, 'Vorbedingung: der Wert ist gespeichert');
}
function ausgaben(V) {
  const Z = V.__zusatz;
  const ds = Z._datensatzAusEintraegen([{ kennung: 'probe', feld: VERBORGEN, quelle: BEREICH }], { titel: 'Probe' }, { sensibel: true });
  const fm = Z.baueAusMapping(BEREICH, [{ feld: VERBORGEN, ziel: 'seit' }], { sensibel: true });
  return { imDatensatz: JSON.stringify(ds.felder).includes(WERT), imFormat: JSON.stringify(fm).includes(WERT) };
}
const geweckt = (V) => V.__zusatz.bereicheAlle().some((s) => s && s.id === BEREICH);

test('[Tor·Pro ruhend] das Schreiben weckt den ruhenden Bereich; ein verborgener Wert gelangt weder in Datensatz noch in Format', async () => {
  if (!baubar('pro-de')) return;
  const V = await kern('pro-de', false);
  assert.ok(!geweckt(V) && V.__zusatz._sektorAusKatalog(BEREICH), 'Vorbedingung: der Bereich ruht (im Katalog, nicht angezeigt)');
  schreiben(V, false);
  assert.ok(geweckt(V), 'das Schreiben weckt den Bereich in derselben Sitzung — darauf beruht, dass das Tor ihn sieht');
  assert.deepEqual(ausgaben(V), { imDatensatz: false, imFormat: false });
});

test('[Tor·Privat] Gegenprobe: verborgen geht nichts hinaus, sichtbar steht der Wert im Format', async () => {
  const V = await kern('privat-de', false);
  schreiben(V, false);
  assert.deepEqual(ausgaben(V), { imDatensatz: false, imFormat: false });
  const W = await kern('privat-de', false);
  schreiben(W, true);
  assert.equal(ausgaben(W).imFormat, true, 'ohne Tor-Sperre muss der Wert im Format stehen, sonst prüft die Probe nichts');
});

test('[Tor·Pro ruhend·Rot-Beweis] ohne das Tor in Leser und Mapping steht der verborgene Wert im Format', async () => {
  if (!baubar('pro-de')) return;
  const V = await kern('pro-de', true);
  schreiben(V, false);
  assert.equal(ausgaben(V).imFormat, true);
});

/* Ladeweg: ein Pro-Depot mit gespeichertem, verborgenem Wert wird verschlüsselt serialisiert und in einem frischen Kern geladen. */
async function umschlagMitVerborgenem() {
  const A = await kern('pro-de', false);
  schreiben(A, false);
  return A.depotSerialisieren();
}

test('[Tor·Pro ruhend·Laden] eine Datei mit Wert im ruhenden Bereich weckt ihn beim Laden; der verborgene Wert bleibt draußen', async () => {
  if (!baubar('pro-de')) return;
  const umschlag = await umschlagMitVerborgenem();
  const V = await kern('pro-de', false, false);
  assert.ok(!geweckt(V) && V.__zusatz._sektorAusKatalog(BEREICH), 'Vorbedingung: im frischen Kern ruht der Bereich');
  await V.depotLaden(umschlag, PASSWORT);
  assert.equal(V.getData().sektoren[BEREICH][VERBORGEN], WERT, 'Vorbedingung: der Wert kam mit der Datei');
  assert.ok(geweckt(V), 'das Laden weckt den Bereich, der einen Wert trägt — darauf beruht, dass das Tor ihn sieht');
  assert.deepEqual(ausgaben(V), { imDatensatz: false, imFormat: false });
});

test('[Tor·Pro ruhend·Laden·Rot-Beweis] ohne das Tor stünde der geladene verborgene Wert im Format', async () => {
  if (!baubar('pro-de')) return;
  const umschlag = await umschlagMitVerborgenem();
  const V = await kern('pro-de', true, false);
  await V.depotLaden(umschlag, PASSWORT);
  assert.ok(geweckt(V), 'Vorbedingung: der Bereich ist geladen und geweckt');
  assert.equal(ausgaben(V).imFormat, true);
});
