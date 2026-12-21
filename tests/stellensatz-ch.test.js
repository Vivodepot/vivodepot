'use strict';
/* Schweizer Fassung, Wagen 2 (RbB Schweizer Fassung als Module, 12.12.2026; Bau-Wort 18.12.2026): der Stellensatz CH.
   Kein Eingriff in den Kern: das Modul geht über den allgemeinen Einlass (U2-ADR-284).

     1  das Modul ist ein gültiger Stellensatz für CH, und der Kern behält jede Stelle (jede Kennung ist ihm bekannt)
     2  jede Stelle trägt eine Fundstelle (Quellen-Datei des Moduls, dieselben Kennungen)
     3  signiert eingelassen, liefert stelleLesen bei Rechtsraum CH die Stelle des Moduls, bei einem anderen Rechtsraum nichts

   Modul und Fundstellen sind Template-Inhalt und bleiben im öffentlichen Zuschnitt zurück; die Probe liest sie über den Weg der
   Anwendung (vorlageAufloesen), öffentlich also die erfundenen Gegenstücke. Darum prüft sie Form und Wirkung, keinen Wortlaut. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
const [MODUL, QUELLEN] = ['stellensatz-ch-modul.json', 'stellensatz-ch-quellen.json']
  .map((d) => JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, path.join(REPO, 'tools', d)), 'utf8')));

test('[CH·Stellen·Form] der Stellensatz CH ist gültig, und der Kern behält jede Stelle', () => {
  const { V } = ladeKern();
  assert.equal(MODUL.modulTyp, 'stellensatz');
  assert.equal(MODUL.rechtsraum, 'CH');
  const r = V.stellensatzModulPruefen(MODUL);
  assert.equal(r.gueltig, true, 'abgewiesen: ' + (r.grund || ''));
  assert.deepEqual(r.verworfene || [], [], 'jede Kennung ist dem Kern bekannt und trägt eine Stelle');
  assert.deepEqual(Object.keys(r.stellen).sort(), Object.keys(MODUL.stellen).sort());
});

test('[CH·Stellen·Quelle] jede Stelle trägt eine Fundstelle', () => {
  assert.equal(QUELLEN.rechtsraum, 'CH');
  assert.deepEqual(Object.keys(QUELLEN.quellen).sort(), Object.keys(MODUL.stellen).sort(), 'dieselben Kennungen wie das Modul');
  for (const [k, q] of Object.entries(QUELLEN.quellen)) assert.ok(typeof q === 'string' && q.trim().length >= 8, 'Fundstelle zu ' + k);
});

test('[CH·Stellen·Wirkung] signiert eingelassen: bei Rechtsraum CH die Stelle des Moduls, bei einem anderen keine', async () => {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  const r = await einlassenSigniert(V, JSON.stringify(MODUL));
  assert.equal(r.angenommen, true, 'abgewiesen: ' + (r.grund || '') + ' ' + JSON.stringify(r.verworfene || []));
  const d = V.getData();
  assert.equal(d.stellensatzModule.length, 1);
  d.rechtsraum = 'CH';
  V._stellensatzModuleAusDepotAnmelden(d);
  for (const [k, stelle] of Object.entries(MODUL.stellen)) assert.equal(V.stelleLesen(k), stelle, k);
  d.rechtsraum = 'AT';
  V._stellensatzModuleAusDepotAnmelden(d);
  for (const k of Object.keys(MODUL.stellen)) assert.equal(V.stelleLesen(k), null, 'kein CH-Wert bei Rechtsraum AT: ' + k);
});

test('[CH·Stellen·Rot-Beweis] eine Kennung, die der Kern nicht kennt, fällt einzeln heraus — Form 1 schlägt dann an', () => {
  const { V } = ladeKern();
  const r = V.stellensatzModulPruefen({ ...MODUL, stellen: { ...MODUL.stellen, 'erfunden.keinFeld': 'Testtext' } });
  assert.equal(r.gueltig, true);
  assert.equal((r.verworfene || []).length, 1, 'genau die erfundene Kennung');
});
