'use strict';
/* Probe — die Stufe 111 (Text wird Liste) behält die Herkunft (13.12.2026, Befund MIGRATION-111-HERKUNFT-VERLOREN, HOCH,
   Klasse Datenverlust: die Herkunft gehört zu den Daten).
   Vorher: _feldTextZuListe gab der neuen Zeile eine zufällige Kennung. Ab dann liest der Export die Herkunft je Zeile
   (_eintragStempel mit eintragId); die Stempel des Textfelds tragen keine eintragId, also galt „Herkunft nicht erfasst“: ein
   eingelesener Impftext verlor im IPS recorder, asserter und Provenance. Dazu war die Kennung bei jedem Laden eine andere.
   Jetzt: aus genau einem Text wird genau eine Zeile mit genau diesem Text, der Feldstempel gehört eindeutig zu ihr. Die Stufe
   hängt eine unveränderte Kopie des jüngsten Feldstempels mit der Zeilen-Kennung an (nur anhängen, kein neuer Akteur,
   markiert mit herleitung), und die Kennung folgt aus Depot, Bereich und Feld wie beim Altbestand (Stufe 104).
   Belegt:
     • [Herkunft·111] ein eingelesener Text: nach dem Laden zielt die Provenance der Quelle auf die Immunization;
     • [Herkunft·111·stabil] dieselbe Datei ergibt über zwei Ladewege dieselbe Zeilen-Kennung (UUID Version 8);
     • [Herkunft·111·ohne Stempel] ohne Feldstempel entsteht keine Kopie, nichts wird erfunden;
     • [Herkunft·111·anhängen] die vorhandenen Stempel bleiben unverändert, die Kopie steht am Ende.
   Rot-Beweis: auf dem Stand vor dem Fix (Zeilen-Kennung uuidV4, keine Stempelkopie) sind [Herkunft·111] und
   [Herkunft·111·stabil] rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const TEXT = 'Tetanus 2019, Grippe 2024';
const QUELLE = 'Praxis Beispielweg';

async function altDepotUmschlag({ mitStempel = true } = {}) {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Ida Beispiel');
  if (mitStempel) V.urheberschaftAnhaengen('health', 'vaccinations', { eingabeArt: 'import', quelle: QUELLE });
  const d = V.getData();
  d.schemaVersion = 110;
  d.sektoren.health = Object.assign({}, d.sektoren.health, { vaccinations: TEXT });
  return V.depotSerialisieren();
}

async function laden(umschlag) {
  const { V } = ladeKern();
  await V.depotLaden(umschlag, 'pw');
  V.akteurSelbstErklaeren('Ida Beispiel');
  return V;
}

test('[Herkunft·111] ein eingelesener Text behält nach der Stufe 111 seine Quelle im IPS-Export', async () => {
  const V = await laden(await altDepotUmschlag());
  const z = V.getData().sektoren.health.vaccinations;
  assert.ok(Array.isArray(z) && z.length === 1 && z[0].vaccine === TEXT, JSON.stringify(z));
  const b = V.fhirIpsBundle(null, { sensibel: true, sprache: 'de' });
  const imm = b.entry.filter((e) => e.resource.resourceType === 'Immunization');
  assert.equal(imm.length, 1, 'genau eine Immunization');
  const url = imm[0].fullUrl;
  const prov = b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'Provenance'
    && (r.target || []).some((t) => t.reference === url));
  assert.ok(prov.length >= 1, 'keine Provenance zielt auf die Immunization: die Herkunft ging in der Stufe 111 verloren');
  assert.ok(prov.some((p) => (p.agent || []).some((a) => a.who && a.who.display === QUELLE)),
    'die Quelle des eingelesenen Texts fehlt als author: ' + JSON.stringify(prov));
});

test('[Herkunft·111·stabil] dieselbe Datei ergibt über zwei Ladewege dieselbe Zeilen-Kennung', async () => {
  const u = await altDepotUmschlag();
  const a = (await laden(u)).getData().sektoren.health.vaccinations[0].id;
  const b = (await laden(u)).getData().sektoren.health.vaccinations[0].id;
  assert.equal(a, b, 'zwei Ladewege, zwei Kennungen für dieselbe Zeile');
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'UUID Version 8: ' + a);
});

test('[Herkunft·111·ohne Stempel] ohne Feldstempel entsteht keine Kopie', async () => {
  const V = await laden(await altDepotUmschlag({ mitStempel: false }));
  const u = V.getData().urheberschaft;
  const liste = (u && u.health && u.health.vaccinations) || [];
  assert.equal(liste.length, 0, 'ein Stempel wurde erfunden: ' + JSON.stringify(liste));
});

test('[Herkunft·111·anhängen] die vorhandenen Stempel bleiben, die Kopie steht am Ende, mit Zeilen-Kennung und Herleitung', async () => {
  const V = await laden(await altDepotUmschlag());
  const d = V.getData();
  const liste = d.urheberschaft.health.vaccinations;
  assert.equal(liste.length, 2, JSON.stringify(liste));
  const [alt, kopie] = liste;
  assert.equal(alt.eintragId, undefined, 'der vorhandene Stempel wurde verändert');
  assert.equal(kopie.eintragId, d.sektoren.health.vaccinations[0].id);
  assert.equal(kopie.herleitung, 'schema-111');
  const ohne = (s) => { const c = Object.assign({}, s); delete c.eintragId; delete c.herleitung; return c; };
  assert.deepEqual(ohne(kopie), ohne(alt), 'die Kopie weicht vom Feldstempel ab (Akteur, Zeitpunkt, Quelle)');
  // ein zweites Laden hängt nichts mehr an
  const u2 = await V.depotSerialisieren();
  const V2 = await laden(u2);
  assert.equal(V2.getData().urheberschaft.health.vaccinations.length, 2, 'die Kopie wurde beim zweiten Laden wiederholt');
});
