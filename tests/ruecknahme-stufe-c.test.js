'use strict';
/* Rücknahme, Stufe C (14.12.2026, U2-ADR-168 Nachtrag 14.12.2026): Die Person entfernt eine Erweiterung selbst. Die Erweiterung
   geht mit ihren Bereichen, Texten und Regeln; was die Person eingetragen hat, bleibt mit Herkunft stehen (Entscheidung 23.08.2026
   „Verwaiste Werte“, Entscheidung 14.12.2026). Liest sie die Erweiterung erneut ein, kehren die Angaben zurück. Löschen
   kann sie die Angaben nur selbst, über die Rückfrage. Datenverlust-Klasse: jede Probe prüft, dass kein Wert verloren geht. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');

const BEREICH_ID = 'probeKanzleiStufeC';
const MODUL = {
  modulTyp: 'bereich', sprache: 'de', moduleVersion: 1, herkunft: 'probe-stufe-c', anbieterId: 'probe/kanzlei',
  bereiche: { [BEREICH_ID]: { id: BEREICH_ID, label: 'Kanzlei Probe', icon: 'folder', sektionen: [
    { id: 'kopf', felder: [{ id: 'kammer', typ: 'text', label: 'Kammer' }, { id: 'aktenort', typ: 'text', label: 'Aktenort' }] },
  ] } },
};

async function depotMitErweiterung() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  const r = await einlassenSigniert(V, JSON.stringify(MODUL));
  assert.equal(r.angenommen, true, 'Vorbedingung: das Bereichsmodul wird angenommen — ' + r.grund);
  V._bereichsModuleAusDepotAnmelden(V.getData());
  const d = V.getData();
  d.sektoren[BEREICH_ID] = { kammer: 'RAK Köln', aktenort: 'Keller, Regal 3' };
  V.setData(d);
  return V;
}
const kennungVon = (V) => V.eingelasseneModule().find((m) => m.typ === 'bereich').kennung;

test('[Stufe C·Entfernen] die Erweiterung geht, die Angaben bleiben mit Feldnamen, Herausgeberin und Datum', async () => {
  const V = await depotMitErweiterung();
  assert.ok(V.bereicheAlle().some((s) => s.id === BEREICH_ID), 'Vorbedingung: der Bereich ist angedockt');
  const n = V.erweiterungEntfernen('bereich', kennungVon(V), null);
  assert.equal(n, 1);
  const d = V.getData();
  assert.equal(d.bereichsModule.length, 0, 'das Modul ist aus dem Depot genommen');
  assert.ok(!V.bereicheAlle().some((s) => s.id === BEREICH_ID), 'der Bereich ist nicht mehr angedockt');
  assert.deepEqual(d.bereicheVerwaist[BEREICH_ID], { kammer: 'RAK Köln', aktenort: 'Keller, Regal 3' }, 'kein Wert geht verloren');
  const v = V.bereicheVerwaisteAlle().find((b) => b.id === BEREICH_ID);
  assert.ok(v, 'die Angaben stehen in der Liste der entfernten Erweiterungen');
  assert.equal(v.label, 'Kanzlei Probe');
  assert.deepEqual(v.felder.map((f) => [f.label, f.wert]), [['Kammer', 'RAK Köln'], ['Aktenort', 'Keller, Regal 3']],
    'die Feldnamen kommen aus der Erweiterung, nicht aus dem Sammelnamen');
  assert.equal(typeof v.herausgeberName, 'string', 'die Herausgeberin aus der Ladeprüfung steht dabei');
  assert.equal(v.entferntAm, V.heuteLokal());
});

test('[Stufe C·Anzeige] die Einstellungen zeigen Knopf, Angaben und Herkunft, ohne Vorauswahl', async () => {
  const V = await depotMitErweiterung();
  const vorher = V.einstellungenHTML();
  const stelle = V.eingelasseneModule().findIndex((m) => m.typ === 'bereich');
  assert.ok(vorher.includes('data-sc="1|' + stelle + '"'), 'der Knopf steht an der Erweiterung, über ihre Stelle in der Liste');
  assert.ok(!vorher.includes(MODUL.herkunft), 'keine Kennung im Markup');
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  const html = V.einstellungenHTML();
  assert.ok(html.includes(V.STRINGS.verwaistAbschnittTitel), 'der Abschnitt der entfernten Erweiterungen steht da');
  assert.ok(html.includes('Kammer: RAK Köln') && html.includes('Aktenort: Keller, Regal 3'), 'Feldname und Wert stehen da');
  assert.ok(html.includes('data-sc="|0"'), 'der Weg zum Löschen steht bereit');
  assert.ok(!/data-sc[^>]*checked/.test(html), 'nichts ist vorausgewählt');
});

test('[Stufe C·Zurück] erneutes Einlesen bringt die Angaben an ihren Platz zurück', async () => {
  const V = await depotMitErweiterung();
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  const r = await einlassenSigniert(V, JSON.stringify(MODUL));
  assert.equal(r.angenommen, true, r.grund);
  V._bereichsModuleAusDepotAnmelden(V.getData());
  V._bereicheVerwaisteRetten(V.getData());
  const d = V.getData();
  assert.deepEqual(d.sektoren[BEREICH_ID], { kammer: 'RAK Köln', aktenort: 'Keller, Regal 3' });
  assert.equal(d.bereicheVerwaist[BEREICH_ID], undefined);
  assert.equal(V.bereicheVerwaisteAlle().length, 0);
});

test('[Stufe C·Löschen] nur die Person löscht, und nur den genannten Bereich', async () => {
  const V = await depotMitErweiterung();
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  const d = V.getData();
  d.bereicheVerwaist.andererBereich = { notiz: 'bleibt' };
  assert.equal(V.verwaisteAngabenLoeschen(BEREICH_ID), true);
  assert.equal(d.bereicheVerwaist[BEREICH_ID], undefined);
  assert.equal(d.bereicheVerwaistIdentitaet[BEREICH_ID], undefined);
  assert.deepEqual(d.bereicheVerwaist.andererBereich, { notiz: 'bleibt' });
});

test('[Stufe C·Ab Werk] Eingebautes lässt sich nicht entfernen, eine fremde Kennung entfernt nichts', async () => {
  const V = await depotMitErweiterung();
  assert.equal(V.getData().bereichsModule.length, 1);
  assert.equal(V.erweiterungEntfernen('bereich', 'gibt-es-nicht', null), 0);
  // Ab Werk entscheidet der Inhalt (Fingerabdruck gegen die Rezept-Nutzlasten), nie ein Feld im Modul.
  V._alsAbWerkFestgestellt(V.getData().bereichsModule[0]);   // steht für das Ergebnis von _depotModuleAbWerkPruefen
  assert.equal(V.erweiterungEntfernen('bereich', kennungVon(V), null), 0, 'ab Werk bleibt');
  assert.equal(V.getData().bereichsModule.length, 1);
  assert.ok(!V.einstellungenHTML().includes('data-sc="1|'), 'kein Knopf an ab Werk Eingebautem');
});

test('[Stufe C·Rot-Beweis] ohne die Feldnamen in der Identität stünde nur der Sammelname da', async () => {
  const V = await depotMitErweiterung();
  V.erweiterungEntfernen('bereich', kennungVon(V), null);
  delete V.getData().bereicheVerwaistIdentitaet[BEREICH_ID].felder;
  const v = V.bereicheVerwaisteAlle().find((b) => b.id === BEREICH_ID);
  assert.ok(v.felder.every((f) => f.label === V.STRINGS.templateAbschnittDefault),
    'der alte Stand: die Werte waren gerettet, aber namenlos');
});
