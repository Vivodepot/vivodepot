'use strict';
/* K3 Geräte-Import: die Messreihe im Depot (Register data.messwerte[], Schema 110). Klasse Datenverlust: jede Zusage hat einen Rot-Beweis
   an einer absichtlich verlustbehafteten Fassung des Kerns.
   [Messwerte·Rundreise]      verschlüsselt speichern, mit Passwort öffnen: jeder Wert, jede Komponente, jede Herkunft tief gleich
   [Messwerte·Kein Überschreiben] kein vorhandener Messwert geht verloren (bleibt oder steht in der Spur), health.bodyWeightKg bleibt
   [Messwerte·Idempotent]     zweimal derselbe Import ändert nichts
   [Messwerte·Versionstor]    ein Kern auf Schema 109 öffnet ein Depot mit 110 nur lesend und schreibt es nicht neu
   [Messwerte·Form]           ein Eintrag, der nicht der Form entspricht, wird benannt abgewiesen; nichts wirft
   Die Messwerte sind erfunden (fester Seed in tools/geraete-export-synthetisch.js gibt es für die Rohdaten; hier genügen feste Zahlen). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const PW = 'Messreihe-Rundreise-2026!';
const SHA = 'a'.repeat(64);
const LOINC = 'http://loinc.org';

const reihe = () => [
  { code: { system: LOINC, code: '8867-4' }, wert: 64.5, einheit: '/min', beginn: '2026-01-01T00:00:00+01:00', ende: '2026-01-01T23:59:59+01:00', art: 'tag',
    statistik: { mittel: 64.5, min: 48, max: 121, anzahl: 288 }, herkunft: { geraet: 'Beispieluhr', app: 'Health', datei: { name: 'export.zip', sha256: SHA }, importiert: '2026-12-05T10:00:00Z' } },
  { code: { system: LOINC, code: '41950-7' }, wert: 8412, einheit: '{steps}', beginn: '2026-01-01T00:00:00+01:00', ende: '2026-01-01T23:59:59+01:00', art: 'tag',
    statistik: { summe: 8412, anzahl: 120 }, herkunft: { geraet: 'Beispieluhr', datei: { name: 'export.zip', sha256: SHA }, importiert: '2026-12-05T10:00:00Z' } },
  { code: { system: LOINC, code: '85354-9' }, einheit: 'mm[Hg]', beginn: '2026-01-01T08:00:00+01:00', art: 'einzel',
    komponenten: [{ code: { system: LOINC, code: '8480-6' }, wert: 128 }, { code: { system: LOINC, code: '8462-4' }, wert: 81 }],
    herkunft: { geraet: 'Beispielmanschette', datei: { name: 'export.zip', sha256: SHA }, importiert: '2026-12-05T10:00:00Z' } },
  { code: { system: LOINC, code: '29463-7' }, wert: 71.3, einheit: 'kg', beginn: '2026-01-01T07:00:00+01:00', art: 'einzel',
    herkunft: { app: 'Waage', datei: { name: 'export.zip', sha256: SHA }, importiert: '2026-12-05T10:00:00Z' } },
];

// Ein Kern aus abgewandeltem Quelltext (für die Rot-Beweise und die ältere Fassung).
function kernMit(ersetzen) {
  let html = fs.readFileSync(KERN, 'utf8');
  for (const [alt, neu] of ersetzen) {
    assert.equal(html.split(alt).length, 2, 'Vorbedingung: der Anker steht genau einmal: ' + alt.slice(0, 60));
    html = html.replace(alt, neu);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messwerte-kern-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, html);
  try { return ladeKern({ htmlPfad: datei, backen: true }).V; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const KONSTANTE = /const SCHEMA_VERSION_AKTUELL = (\d+);/;
function alterKern() {
  const html = fs.readFileSync(KERN, 'utf8');
  const m = html.match(KONSTANTE);
  assert.ok(m && Number(m[1]) >= 110, 'Vorbedingung: dieser Kern steht mindestens auf Schema 110');
  return kernMit([[m[0], 'const SCHEMA_VERSION_AKTUELL = 109;']]);
}

async function rundreise(V) {
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.sektoren.health = Object.assign({}, d.sektoren.health, { bodyWeightKg: '70' });
  V.setData(d);
  const r = V.messwerteAufnehmen(reihe());
  const umschlag = await V.depotSerialisieren();
  return { r, umschlag };
}
const ohneId = (liste) => liste.map((e) => { const k = JSON.parse(JSON.stringify(e)); delete k.id; return k; });

test('[Messwerte·Rundreise] verschlüsselt speichern, mit Passwort öffnen: alle Werte, Komponenten und Herkunft tief gleich; im Umschlag nicht lesbar', async () => {
  const { V } = ladeKern();
  const { r, umschlag } = await rundreise(V);
  assert.deepEqual([r.neu, r.schonDa, r.abgewiesen.length, r.grund], [4, 0, 0, null]);
  const vorher = JSON.parse(JSON.stringify(V.messwerteListe()));
  assert.deepEqual(ohneId(vorher), reihe().map((e) => (e.art === 'einzel' && !e.ende ? Object.assign({}, e, { ende: e.beginn }) : e)));
  assert.ok(!JSON.stringify(umschlag).includes('Beispielmanschette'), 'die Herkunft steht im Umschlag nicht im Klartext');
  const { V: V2 } = ladeKern();
  await V2.depotLaden(umschlag, PW);
  assert.deepEqual(JSON.parse(JSON.stringify(V2.messwerteListe())), vorher, 'nach dem Öffnen tief gleich, auch die id');
  assert.equal(V2.getData().schemaVersion, V2.SCHEMA_VERSION_AKTUELL);
});

test('[Messwerte·Rundreise·Rot-Beweis] ein Kern, der das Register beim Normalisieren neu anlegt, verliert die Messreihe', async () => {
  const { V } = ladeKern();
  const { umschlag } = await rundreise(V);
  const verlust = kernMit([["  if (!Array.isArray(ziel.messwerte)) ziel.messwerte = [];\n  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 110)",
    "  ziel.messwerte = [];\n  if (typeof ziel.schemaVersion === 'number' && ziel.schemaVersion < 110)"]]);
  await verlust.depotLaden(umschlag, PW);
  assert.equal(verlust.messwerteListe().length, 0, 'die verlustbehaftete Fassung verliert sie — die Probe oben fiele');
});

/* Seit dem Befund GERAETE-MESSWERT-DOPPELT (09.12.2026) erkennt das Register einen Wert am Wert, nicht an der Datei; ein Tageswert, den ein
   späterer Import mindestens so vollständig kennt, wird mit Spur ersetzt (tests/geraete-messwert-kein-doppel.test.js). Hier bleibt die
   Zusage: kein vorhandener Wert geht verloren, und kein Feld eines Bereichs ändert sich. */
function nichtsVerloren(vorher, nachher) {
  for (const alt of vorher) {
    const jetzt = nachher.find((m) => m.id === alt.id);
    assert.ok(jetzt, 'der Eintrag ' + alt.id + ' ist noch da');
    if (JSON.stringify(jetzt) === JSON.stringify(alt)) continue;
    assert.equal(alt.art, 'tag', 'nur ein Tageswert wird ersetzt');
    assert.ok((jetzt.frueher || []).some((f) => f.wert === alt.wert && f.herkunft.datei.sha256 === alt.herkunft.datei.sha256), 'der frühere Stand steht in der Spur');
  }
}
test('[Messwerte·Kein Überschreiben] nichts geht verloren: vorhandene Messwerte bleiben oder stehen in der Spur, health.bodyWeightKg bleibt', async () => {
  const { V } = ladeKern();
  await rundreise(V);
  const vorher = JSON.parse(JSON.stringify(V.messwerteListe()));
  const anderes = reihe().map((e) => Object.assign({}, e, { wert: e.wert === undefined ? undefined : e.wert + 1, herkunft: Object.assign({}, e.herkunft, { datei: { name: 'neu.zip', sha256: 'b'.repeat(64) } }) }));
  const r = V.messwerteAufnehmen(anderes);
  assert.deepEqual([r.neu, r.ersetzt, r.schonDa], [1, 2, 1], 'der geänderte Einzelwert kommt dazu, die zwei Tageswerte mit Spur, der gleiche Blutdruck ist da');
  nichtsVerloren(vorher, JSON.parse(JSON.stringify(V.messwerteListe())));
  assert.equal(V.getData().sektoren.health.bodyWeightKg, '70', 'das Feld der Person bleibt');
});

test('[Messwerte·Kein Überschreiben·Rot-Beweis] ein Kern, der ohne Spur ersetzt, verliert einen vorhandenen Wert', async () => {
  const V = kernMit([["  return Object.assign({}, neu, { id: alt.id, frueher });", "  return Object.assign({}, neu, { id: alt.id });"]]);
  await rundreise(V);
  const vorher = JSON.parse(JSON.stringify(V.messwerteListe()));
  V.messwerteAufnehmen(reihe().map((e) => Object.assign({}, e, { wert: e.wert === undefined ? undefined : e.wert + 1, herkunft: Object.assign({}, e.herkunft, { datei: { name: 'neu.zip', sha256: 'b'.repeat(64) } }) })));
  assert.throws(() => nichtsVerloren(vorher, JSON.parse(JSON.stringify(V.messwerteListe()))), /Spur/, 'die Probe oben fiele');
});

test('[Messwerte·Idempotent] zweimal derselbe Import ändert nichts; der Zeitpunkt des Imports zählt nicht', async () => {
  const { V } = ladeKern();
  await rundreise(V);
  const vorher = JSON.stringify(V.messwerteListe());
  const nochmal = reihe().map((e) => Object.assign({}, e, { herkunft: Object.assign({}, e.herkunft, { importiert: '2026-12-06T09:00:00Z' }) }));
  const r = V.messwerteAufnehmen(nochmal);
  assert.deepEqual([r.neu, r.schonDa], [0, 4]);
  assert.equal(JSON.stringify(V.messwerteListe()), vorher);
});

test('[Messwerte·Idempotent·Rot-Beweis] ein Kern ohne Wiedererkennung verdoppelt die Reihe', async () => {
  const V = kernMit([["    if (bekannt.has(s)) {\n", "    if (false) {\n"]]);
  await rundreise(V);
  V.messwerteAufnehmen(reihe());
  assert.equal(V.messwerteListe().length, 8, 'die Probe oben fiele');
});

test('[Messwerte·Versionstor] ein Kern auf Schema 109 öffnet ein Depot mit 110 nur lesend und schreibt es nicht neu', async () => {
  const { V } = ladeKern();
  const { umschlag } = await rundreise(V);
  const alt = alterKern();
  await alt.depotLaden(umschlag, PW);
  assert.equal(alt.neuereFassungNurLesen(), true);
  await assert.rejects(() => alt.depotSerialisieren(), (e) => e && e.code === 'neuere-fassung-nur-lesen');
  assert.equal(alt.getData().messwerte.length, 4, 'die Reihe ist beim Lesen da');
});

test('[Messwerte·Versionstor·Rot-Beweis] mit Stufe 109 in der Datei hält das Tor die ältere Fassung nicht auf', async () => {
  const { V } = ladeKern();
  await rundreise(V);
  V.getData().schemaVersion = 109;
  const umschlag = await V.depotSerialisieren();
  const alt = alterKern();
  await alt.depotLaden(umschlag, PW);
  assert.equal(alt.neuereFassungNurLesen(), false, 'ohne die Stufe 110 schriebe die ältere Fassung eine Datei neu, die sie nicht ganz kennt');
});

test('[Messwerte·Migration] Stufe 110 legt das leere Register an und ändert keinen Wert', () => {
  const { V } = ladeKern();
  const { STUFEN } = require('./fixtures/migrations-stufen.js');
  const st = STUFEN.find((x) => x.nach === 110);
  assert.ok(st, 'die Stufe 110 steht in den Stufen-Fixtures');
  const d = st.baue();
  assert.ok(st.vorher(d));
  V.depotNormalisieren(d);
  assert.ok(st.nachher(d));
});

test('[Messwerte·Zuschnitt] zurückgehalten in beiläufigen Ausgaben, beim Umzug dabei, nie im Ausschnitt eines Empfängers', () => {
  const { V } = ladeKern();
  assert.ok(V.VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL.includes('messwerte'));
  assert.ok(V.VOLLIMPORT_MITNEHMEN_SCHLUESSEL.includes('messwerte'));
  assert.ok(V.EMPFAENGER_NIE.has('messwerte'));
});

test('[Messwerte·Form] Einträge außerhalb der Form werden benannt abgewiesen, nichts wirft, gültige daneben kommen an', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const gut = reihe()[0];
  const h = gut.herkunft;
  const faelle = [
    [null, 'messwert-form'],
    [Object.assign({}, gut, { code: { system: LOINC } }), 'messwert-form'],
    [Object.assign({}, gut, { art: 'woche' }), 'messwert-form'],
    [Object.assign({}, gut, { wert: NaN }), 'messwert-wert'],
    [Object.assign({}, gut, { wert: '64' }), 'messwert-wert'],
    [Object.assign({}, gut, { wert: undefined, komponenten: [{ code: { system: LOINC, code: '8480-6' }, wert: Infinity }] }), 'messwert-wert'],
    [Object.assign({}, gut, { einheit: '' }), 'messwert-einheit'],
    [Object.assign({}, gut, { beginn: 'gestern' }), 'messwert-zeit'],
    [Object.assign({}, gut, { ende: '2025-12-31T00:00:00Z' }), 'messwert-zeit'],
    [Object.assign({}, gut, { herkunft: undefined }), 'messwert-herkunft'],
    [Object.assign({}, gut, { herkunft: Object.assign({}, h, { importiert: undefined }) }), 'messwert-herkunft'],
  ];
  const r = V.messwerteAufnehmen(faelle.map((f) => f[0]).concat([gut]));
  assert.deepEqual(r.abgewiesen, faelle.map((f, index) => ({ index, grund: f[1] })));
  assert.equal(r.neu, 1);
  assert.equal(V.messwerteListe().length, 1);
  assert.equal(V.MESSWERTE_MAX > 365 * 50, true, 'die Grenze trägt mehrere Jahre Tageswerte');
  const klein = kernMit([['const MESSWERTE_MAX = 2 * 1000 * 1000;', 'const MESSWERTE_MAX = 2;']]);
  await klein.depotAnlegen(PW);
  const z = klein.messwerteAufnehmen(reihe());
  assert.deepEqual([z.grund, z.neu, klein.messwerteListe().length], ['messwerte-zu-viele', 0, 0], 'über der Grenze kommt nichts an, nichts halb');
});

/* [Messwerte·Herkunft ohne Vertrauen] (Bedingung des Worts für die vier Lesestellen von `herkunft` in der Positivliste von
   tests/vertrauen-nie-aus-selbstauskunft.test.js): Bereinigen und Wiedererkennen setzen und ändern kein Vertrauens- oder Statusfeld,
   auch wenn die Eingabe solche Felder mitbringt, im Wert wie in seiner Herkunft. */
const VERTRAUENSFELDER = ['ungeprueft', 'pruefstufe', 'abWerk', 'anbieterIdGeprueft', 'signiert', 'beleg', 'verifiziert', 'status', 'stufe', 'vertrauen'];
function vertrauensfelderIn(wert, pfad, funde) {
  if (!wert || typeof wert !== 'object') return funde;
  for (const [k, v] of Object.entries(wert)) {
    if (VERTRAUENSFELDER.includes(k)) funde.push(pfad + k);
    vertrauensfelderIn(v, pfad + k + '.', funde);
  }
  return funde;
}
function selbstErklaert(extra) {
  return { code: { system: LOINC, code: '8867-4' }, wert: 61, einheit: '/min', beginn: '2026-01-02T07:00:00+01:00', art: 'einzel',
    verifiziert: true, pruefstufe: 'geprueft', signiert: true, status: 'bestaetigt',
    herkunft: Object.assign({ app: 'Uhr', importiert: '2026-12-05T10:00:00Z', verifiziert: true, ungeprueft: false, abWerk: true,
      anbieterIdGeprueft: true, beleg: { art: 'siegel' }, datei: { name: 'export.zip', sha256: SHA, signiert: true } }, extra || {}) };
}
function herkunftPruefen(V) {
  const a = V.messwerteAufnehmen([selbstErklaert()]);
  assert.deepEqual([a.neu, a.grund], [1, null]);
  const nachher = JSON.stringify(V.messwerteListe());
  assert.deepEqual(vertrauensfelderIn(V.messwerteListe(), '', []), [], 'kein Vertrauens- oder Statusfeld im Register');
  assert.deepEqual(Object.keys(V.messwerteListe()[0].herkunft).sort(), ['app', 'datei', 'importiert']);
  // Wiedererkennen: derselbe Wert mit anderen behaupteten Feldern ist schon da und ändert nichts.
  const b = V.messwerteAufnehmen([selbstErklaert({ verifiziert: false, pruefstufe: 'anerkannt', importiert: '2026-12-06T10:00:00Z' })]);
  assert.deepEqual([b.neu, b.schonDa], [0, 1]);
  assert.equal(JSON.stringify(V.messwerteListe()), nachher, 'das Wiedererkennen ändert keinen Eintrag');
  // Anzeige (_messwertQuelle, für FHIR und PDF): nur Gerät und Datei als Text, kein Vertrauens- oder Statusfeld, der Eintrag bleibt gleich.
  for (const m of [selbstErklaert(), V.messwerteListe()[0]]) {
    const q = V._messwertQuelle(m);
    assert.deepEqual(vertrauensfelderIn(q, '', []), [], 'kein Vertrauens- oder Statusfeld in der Anzeige');
    assert.deepEqual(Object.keys(q).sort(), ['datei', 'geraet']);
    assert.deepEqual([q.geraet, q.datei], ['Uhr', 'export.zip']);
  }
  assert.equal(JSON.stringify(V.messwerteListe()), nachher, 'die Anzeige ändert keinen Eintrag');
}

test('[Messwerte·Herkunft ohne Vertrauen] Bereinigen und Wiedererkennen setzen und ändern kein Vertrauens- oder Statusfeld', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  herkunftPruefen(V);
});

test('[Messwerte·Herkunft ohne Vertrauen·Rot-Beweis] ein Kern, der die Herkunft ganz übernimmt, fiele in der Probe oben', async () => {
  const V = kernMit([['  const hk = { importiert: h.importiert };', '  const hk = Object.assign({}, h);']]);
  await V.depotAnlegen(PW);
  assert.throws(() => herkunftPruefen(V), /kein Vertrauens- oder Statusfeld/);
});

test('[Messwerte·Herkunft ohne Vertrauen·Rot-Beweis·Anzeige] ein Kern, dessen Anzeige die Herkunft durchreicht, fiele in der Probe oben', async () => {
  const V = kernMit([['  return { geraet, datei };', '  return Object.assign({}, h, { geraet, datei });']]);
  await V.depotAnlegen(PW);
  assert.throws(() => herkunftPruefen(V), /kein Vertrauens- oder Statusfeld in der Anzeige/);
});
