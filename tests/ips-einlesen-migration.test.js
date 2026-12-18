'use strict';
/* Probe — Impfungen werden Liste, ohne Verlust (Schema 110 → 111, 07.12.2026, Lücke IPS-IMPORT-RESSOURCEN-VERWORFEN).
   Datenverlust-Klasse: der bisherige Freitext der Person muss wortgleich ankommen. Belegt:
     • [Migration·Impfungen] ein Text wird die erste Zeile der Liste (Impfstoff), Zeichen für Zeichen, mit Zeilen-Kennung;
     • [Migration·wiederholt] zweimal normalisiert ändert nichts mehr, eine Liste bleibt, wie sie ist;
     • [Migration·leer] ein leerer Text wird keine Zeile; die anderen Felder des Bereichs bleiben unberührt;
     • [Einlesen·Alttext] ein Text aus einem älteren Einleseformat wird wie in der Migration die erste Zeile;
     • [Lese-App·Text] die Lese-App zeigt einen Text aus einer Datei vor Stufe 111 unverändert, eine Liste je Zeile.
   Rot-Beweis: auf u2-kanon 292e55bf4 (Schema 109, Impfungen Text) sind alle Proben rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const TEXT = '  Tetanus 2022, Grippe jährlich;\nFSME (3. Dosis) — „Auffrischung“ 2025  ';

function altDepot(V, health) {
  const d = V.leeresDepot();
  d.schemaVersion = 110;
  d.sektoren.health = Object.assign({}, health);
  return d;
}

test('[Migration·Impfungen] der Text wird die erste Zeile, wortgleich', () => {
  const { V } = ladeKern();
  const d = V.depotNormalisieren(altDepot(V, { vaccinations: TEXT }));
  assert.ok(d.schemaVersion >= 111);
  const z = d.sektoren.health.vaccinations;
  assert.ok(Array.isArray(z) && z.length === 1, JSON.stringify(z));
  assert.equal(z[0].vaccine, TEXT, 'Zeichen für Zeichen, auch Leerraum und Zeilenumbruch');
  assert.equal(typeof z[0].id, 'string');
  assert.deepEqual(Object.keys(z[0]).sort(), ['id', 'vaccine'], 'nichts geraten: kein Datum, keine Dosis aus dem Text');
});

test('[Migration·wiederholt] zweimal normalisiert ändert nichts; eine Liste bleibt, wie sie ist', () => {
  const { V } = ladeKern();
  const einmal = V.depotNormalisieren(altDepot(V, { vaccinations: TEXT }));
  const vorher = JSON.stringify(einmal.sektoren.health.vaccinations);
  const zweimal = V.depotNormalisieren(einmal);
  assert.equal(JSON.stringify(zweimal.sektoren.health.vaccinations), vorher);
  const zeilen = [{ id: 'z1', vaccine: 'Influenza', date: '2025-10-01', doseNumber: '1' }];
  const liste = V.depotNormalisieren(altDepot(V, { vaccinations: zeilen }));
  assert.deepEqual(liste.sektoren.health.vaccinations, zeilen);
});

test('[Migration·leer] ein leerer Text wird keine Zeile; die anderen Felder bleiben', () => {
  const { V } = ladeKern();
  const d = V.depotNormalisieren(altDepot(V, { vaccinations: '   ', smoking: 'ex', heightCm: '176' }));
  assert.equal(d.sektoren.health.vaccinations, undefined);
  assert.equal(d.sektoren.health.smoking, 'ex');
  assert.equal(d.sektoren.health.heightCm, '176');
});

test('[Einlesen·Alttext] ein Text aus einem älteren Format wird die erste Zeile', () => {
  const { V } = ladeKern();
  const feld = V._feldDef('health', 'vaccinations');
  assert.equal(feld && feld.typ, 'liste');
  const w = V._wertAusText(feld, 'Tetanus 2022');
  assert.ok(Array.isArray(w) && w.length === 1 && w[0].vaccine === 'Tetanus 2022', JSON.stringify(w));
  assert.equal(V._wertAusText(feld, '  '), '');
  // Ein solcher leerer Wert kommt nicht in den Plan (Gegenlesung Krypto 2, Punkt a): keine Zeile, nichts geschrieben.
  const plan = V._planAusRoh('fhir-ips', V.importFormatFuerId('fhir-ips'), { felder: [{ sektorId: 'health', feldId: 'vaccinations', wert: V._wertAusText(feld, '   ') }] });
  assert.deepEqual(plan.zeilen, [], JSON.stringify(plan.zeilen));
});

test('[Lese-App·Text] die Lese-App zeigt einen alten Text unverändert und eine Liste je Zeile', () => {
  const L = ladeLesen().V;
  const feld = L.SEKTOR_BY_ID.health.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'vaccinations');
  assert.equal(feld && feld.typ, 'liste');
  assert.equal(L.feldWertText(feld, 'Tetanus 2022, Grippe jährlich', 'health'), 'Tetanus 2022, Grippe jährlich');
  // Ohne Bereichskennung, weil die Lese-App sensible Unterfelder der Gesundheit ohne Freigabe ausblendet (dieselbe Regel wie bei jeder Liste).
  const liste = String(L.feldWertText(feld, [{ id: 'a', vaccine: 'Influenza', date: '2025-10-01' }, { id: 'b', vaccine: 'FSME' }]));
  assert.ok(liste.includes('Influenza') && liste.includes('FSME'), liste);
  assert.equal(L.feldWertText(feld, [{ id: 'a', vaccine: 'Influenza' }], 'health'), L.feldWertText(L.SEKTOR_BY_ID.health.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'operationsProcedures'), [{ id: 'a', procedure: 'X' }], 'health'), 'mit Bereich wie jede andere Gesundheitsliste');
});

/* [Migration·nur erklärte Felder] (13.12.2026): die Stufe 111 wandelt nur ein Feld, dessen Template-Definition `ausText` trägt (das
   Unterfeld, in das der Text geht). Ein anderes Listenfeld mit einem Text bleibt byte-gleich: ein geratenes Unterfeld (erstes
   Unterfeld) wäre Verlust an der Bedeutung. Gemessen vorher: BundID-Text landete im Unterfeld `system`. */
test('[Migration·nur erklärte Felder] ein Listenfeld ohne ausText bleibt nach 111 byte-gleich, die Impfungen tragen ausText', () => {
  const { V } = ladeKern();
  const def = V.feldDefFuer('health', 'vaccinations');
  assert.equal(def.ausText, 'vaccine', 'die Impfungen erklären im Template, in welches Unterfeld der Text geht');
  const kandidaten = [['administration', 'bundid'], ['advanceCare', 'provisionInstruments']]
    .filter(([s, f]) => { const d = V.feldDefFuer(s, f); return d && d.typ === 'liste' && !d.ausText; });
  assert.ok(kandidaten.length >= 1, 'kein Listenfeld ohne ausText gefunden; die Probe prüft dann nichts');
  for (const [s, f] of kandidaten) {
    const d = V.leeresDepot();
    d.schemaVersion = 110;
    d.sektoren[s] = { [f]: 'Freitext ' + f };
    const vorher = JSON.stringify(d.sektoren[s]);
    V.depotNormalisieren(d);
    assert.equal(JSON.stringify(d.sektoren[s]), vorher, s + '.' + f + ': ohne ausText im Template darf die Stufe 111 nichts wandeln');
  }
});
