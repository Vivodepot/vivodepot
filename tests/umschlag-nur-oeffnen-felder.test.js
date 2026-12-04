'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Außerhalb des Umschlags nur, was zum Öffnen nötig ist (07.11.2026, Klassenprobe
   zum Befund WIDERSPRUCH-SELBSTWEG)
   ────────────────────────────────────────────────────────────────────────
   Eine Depot-Datei (Anker, Teil-Depot zur Übergabe, die eigene Kopie der Person)
   trägt außerhalb der Verschlüsselung nur die Felder aus UMSCHLAG_FELDER_BASIS
   und die im Geheimteil gebundenen Fremdfelder (`art`). Kein Wert dort trägt
   Freitext oder einen Namen. Einzige benannte Ausnahme: `angehoerigenOrt`, der
   Hinweis, wo ein zweites Passwort liegt (U2-ADR-062-Nachtrag) — er ist
   Freitext von Absicht.
   Dazu zwei Bedingungen aus der Gegenlesung der Versiegelung:
     · Die Zahl der Einheiten verrät nicht, ob die Person widersprochen hat:
       `eigeneWidersprueche` steht immer da, auch leer.
     · Das Fach eines Empfängerkreises öffnet `eigeneWidersprueche` nie.
   Die Feldliste kommt aus dem Kern, nicht aus einer Kopie: ein neues Basisfeld
   braucht ein Wort und eine Begründung hier.
   ROT-BEWEIS: ein gepflanzter Name in einem Zusatzfeld und ein Widerspruchs-
   Gegenstand im Klartext außerhalb fallen; ohne das leere Feld steigt die Zahl
   der Einheiten mit dem ersten Widerspruch um eins.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const testPrivat = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: Empfängerkreise
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const SUB_PW = 'Umschlag-Felder-Sub-2026!';
const NAME = 'Zaphira Quellenstein';
const GEGENSTAND = 'Gegenstand-Marke-Q7';
const VERSCHLUESSELT = new Set(['ct', 'iv', 'einheiten', 'umschlagTabelle']);
const AUSNAHME_FREITEXT = new Set(['angehoerigenOrt']);   // U2-ADR-062-Nachtrag
const GEBUNDENE_FREMDFELDER = new Set(['art']);           // S8: im Geheimteil gebunden

function funde(V, datei, marken) {
  const raus = [];
  const basis = new Set(V.UMSCHLAG_FELDER_BASIS);
  for (const [k, v] of Object.entries(datei || {})) {
    if (!basis.has(k) && !GEBUNDENE_FREMDFELDER.has(k)) raus.push('Feld außerhalb der Basis: ' + k);
    const text = JSON.stringify(v);
    if (VERSCHLUESSELT.has(k) || AUSNAHME_FREITEXT.has(k)) {
      if (k !== 'angehoerigenOrt') for (const m of marken) if (text.includes(m)) raus.push('Klartext in ' + k + ': ' + m);
      continue;
    }
    for (const m of marken) if (text.includes(m)) raus.push('Klartext in ' + k + ': ' + m);
  }
  return raus;
}

async function aufbau() {
  const { V } = ladeKern();
  await V.depotAnlegen('Umschlag-Felder-Anker-2026!');
  V.akteurSelbstErklaeren('Mutter');
  const e = await V.subDepotAnlegen({ bezeichnung: NAME, inhaberin: NAME, verwaltungsTyp: 'verwaltet' }, SUB_PW);
  const eintrag = V.getData().verwalteteDepots.find((x) => x.depotUUID === e.depotUUID);
  return { V, eintrag };
}

test('[Umschlag·Klasse] Übergabe-Datei, eigene Kopie und Anker-Datei tragen außerhalb nur, was zum Öffnen nötig ist', async () => {
  const { V, eintrag } = await aufbau();
  eintrag.umschlag = await V.subDepotEigenenWiderspruchErfassen(eintrag.umschlag, SUB_PW, { gegenstand: GEGENSTAND });
  const dateien = {
    uebergabe: V.subDepotBlackboxExportieren(eintrag.depotUUID),
    eigeneKopie: V.depotDateiAusUmschlag(eintrag.umschlag),
    anker: JSON.parse(JSON.stringify(await V.depotSerialisierenV4())),
  };
  for (const [wo, datei] of Object.entries(dateien)) {
    assert.ok(Object.keys(datei).length >= 5, 'Vorbedingung: eine Depot-Datei (' + wo + ')');
    assert.deepEqual(funde(V, datei, [NAME, GEGENSTAND]), [], wo);
  }
  // ROT-BEWEIS der Klassenprobe: gepflanzt fällt.
  const gepflanzt = Object.assign({}, dateien.uebergabe, { inhaberin: NAME });
  assert.ok(funde(V, gepflanzt, [NAME]).length >= 1, 'ein Name in einem Zusatzfeld fällt');
  const klar = Object.assign({}, dateien.uebergabe, { stand_marke: GEGENSTAND });
  assert.ok(funde(V, klar, [GEGENSTAND]).length === 1, 'ein Gegenstand im Klartext außerhalb fällt');
});

test('[Umschlag·Einheiten] die Zahl der Einheiten ist mit und ohne Widerspruch gleich', async () => {
  const { V, eintrag } = await aufbau();
  const ohne = Object.keys(eintrag.umschlag.einheiten).length;
  eintrag.umschlag = await V.subDepotEigenenWiderspruchErfassen(eintrag.umschlag, SUB_PW, { gegenstand: GEGENSTAND });
  const mit = Object.keys(eintrag.umschlag.einheiten).length;
  assert.ok(ohne > 5, 'Vorbedingung: ein Zerfall-Umschlag');
  assert.equal(mit, ohne, 'die Zahl verrät nichts');
  // ROT-BEWEIS: ohne das leere Feld stiege die Zahl mit dem ersten Widerspruch.
  const d = V.leeresDepot(); delete d.eigeneWidersprueche;
  const vorher = V._zerfallEinheiten(d).length;
  d.eigeneWidersprueche = [{ id: 'x', erklaertAm: '2026-11-07T00:00:00.000Z', gegenstand: GEGENSTAND }];
  assert.equal(V._zerfallEinheiten(d).length, vorher + 1);
});

testPrivat('[Umschlag·Fach] das Fach eines Empfängerkreises öffnet eigeneWidersprueche nie', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('Umschlag-Fach-Inhaberin-2026!');
  const d = V.getData();
  d.sektoren.finance = { taxSoftware: 'MARKER-FACH-STEUER' };
  d.eigeneWidersprueche = [{ id: 'w1', erklaertAm: '2026-11-07T00:00:00.000Z', gegenstand: GEGENSTAND }];
  V.setData(d);
  await V.empfaengerkreisSetzen({ name: 'Steuerberatung', bausteine: ['bereich:finance'] });
  const kreis = V.empfaengerkreiseListe()[0];
  await V.empfaengerkreisFachEinrichten(kreis, 'Umschlag-Fach-Kreis-2026!');
  for (const f of V._empfaengerFaecherFuerSchreibweg(V.getData(), V.getData().depotUUID || null)) {
    assert.ok(!f.namen.includes('eigeneWidersprueche'), 'Fach-Namen: ' + f.namen.join(','));
  }
  const datei = JSON.parse(JSON.stringify(await V.depotSerialisierenV4()));
  const { V: F } = ladeKern();
  await F.depotLaden(datei, 'Umschlag-Fach-Kreis-2026!');
  const fach = JSON.stringify(F.getData());
  assert.match(fach, /MARKER-FACH-STEUER/, 'Positivkontrolle: das Fach trägt den Bereich');
  assert.doesNotMatch(fach, new RegExp(GEGENSTAND), 'das Fach trägt den Widerspruch nicht');
});
