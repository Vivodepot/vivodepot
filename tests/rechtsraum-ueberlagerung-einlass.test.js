'use strict';
/* Nachtrag zu U2-ADR-307/309 (13.12.2026): die Rechtsraum-Überlagerung hängt am Einlass.

   Bis hierher setzte nur eine Probe die Überlagerung (`rechtsraumFristUeberlagerungSetzen`); ein
   eingelassenes Rechtsraum-Modul konnte keine Frist tragen (das Schema schloss `felder` auf Codelisten)
   und hätte beim Nutzer nichts geändert. Diese Proben halten fest:

     1  ein Rechtsraum-Modul mit `fristRegel`/`gueltigkeitVorschlag` je Feld kommt über den Einlass
     2  hat die Person diesen Rechtsraum, wechselt jede Frist und der Gültigkeits-Vorschlag
     3  ohne den Rechtsraum (oder ohne das Modul) gilt wieder der eingebaute Stand, Byte für Byte
     4  die Überlagerung ändert nur Hinweise und Vorschläge, nie eine gespeicherte Angabe
     5  eine Regel ohne Fundstelle weist das ganze Modul ab
     6  das Modul der Zusammenstellung (DE) läuft über denselben Weg und ändert für DE nichts

   Das Prüf-Modul ist die PRÜF-FIXTURE aus U2-ADR-309 (erfundene Quellen, KEINE RECHTSAUSSAGE), in ein
   Rechtsraum-Modul gelegt. Rot-Beweis: vor dem Anschluss weist der Einlass das Modul mit Grund `felder` ab
   (Probe 1), und keine Frist wechselt (Probe 2). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');

const FIXTURE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rechtsraum-PRUEFFIXTURE-keine-rechtsaussage.json'), 'utf8'));
const HEUTE = new Date('2026-09-05T12:00:00Z');
const RR = 'FR';   // ein Code ohne Ab-Werk-Modul; der Inhalt ist die erfundene Prüf-Fixture

function pruefModul(felder = FIXTURE.felder) {
  return {
    modulTyp: 'rechtsraum', sprache: 'de', rechtsraum: RR, moduleVersion: 1,
    typen: { 'enduring-power-of-attorney': { katalogVersion: 1, wortlaut: null } },
    felder,
  };
}

function fristFelder(V) {
  const aus = [];
  for (const s of V.SEKTOREN) for (const sek of (s.sektionen || [])) for (const f of (sek.felder || [])) {
    if (f.fristRegel) aus.push({ kennung: s.id + '.' + f.id, feld: f });
  }
  for (const sit of (V.SITUATIONEN || [])) for (const blk of (sit.bloecke || [])) for (const e of (blk.eintraege || [])) {
    if (e.feld && e.feld.fristRegel) aus.push({ kennung: 'situation:' + sit.id + '.' + e.feld.id, feld: e.feld });
  }
  return aus;
}
function hinweis(V, t) {
  const daten = { [t.feld.fristRegel.abFeld || t.feld.id]: '2026-08-01' };
  return V._fristHinweisFuerFeld(t.feld, daten, daten, HEUTE, t.kennung);
}
const ueberlagert = (V) => fristFelder(V).filter((t) => FIXTURE.felder[t.kennung] && FIXTURE.felder[t.kennung].fristRegel);

function frisch() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  return V;
}
async function mitModul() {
  const V = frisch();
  V.rechtsraumFristUeberlagerungSetzen(null);
  const r = await einlassenSigniert(V, JSON.stringify(pruefModul()));
  return { V, r };
}

test('[Anschluss·Einlass] ein Rechtsraum-Modul mit Fristen und Gültigkeits-Vorschlag kommt über den Einlass', async () => {
  const { V, r } = await mitModul();
  assert.equal(r.angenommen, true, 'abgewiesen: ' + (r.grund || '') + ' — ohne Einlass bleibt jede Frist des Moduls in der Datei');
  assert.equal(V.getData().rechtsraumModule.length, 1);
});

test('[Anschluss·Wirkung] hat die Person den Rechtsraum, wechselt jede überlagerte Frist', async () => {
  const { V } = await mitModul();
  const felder = ueberlagert(V);
  assert.ok(felder.length >= 5, 'nur ' + felder.length + ' überlagerte Fristfelder');
  V.getData().rechtsraum = '';
  const ohne = felder.map((t) => hinweis(V, t));
  V.getData().rechtsraum = RR;
  const mit = felder.map((t) => hinweis(V, t));
  const gleich = felder.filter((t, i) => ohne[i] === mit[i]).map((t) => t.kennung);
  assert.deepEqual(gleich, [], 'diese Fristen wechseln mit dem eingelassenen Modul nicht:\n  ' + gleich.join('\n  '));
});

test('[Anschluss·Gültigkeit] der Gültigkeits-Vorschlag kommt aus demselben Modul', async () => {
  const { V } = await mitModul();
  V.getData().rechtsraum = RR;
  const regel = V._feldGueltigkeitRegel('mobility', 'passportValidUntil');
  assert.ok(regel && regel.monate === FIXTURE.felder['mobility.passportValidUntil'].gueltigkeitVorschlag.monate,
    'der Vorschlag des Moduls greift nicht: ' + JSON.stringify(regel));
  V.getData().rechtsraum = '';
  const eingebaut = V._feldGueltigkeitRegel('mobility', 'passportValidUntil');
  assert.notDeepEqual(eingebaut, regel, 'ohne den Rechtsraum gilt weiter die Regel des Moduls');
});

test('[Anschluss·Rückweg] ohne Rechtsraum oder ohne Modul gilt der eingebaute Stand, Byte für Byte', async () => {
  const V0 = frisch();
  V0.rechtsraumFristUeberlagerungSetzen(null);
  const eingebaut = fristFelder(V0).map((t) => hinweis(V0, t));
  const { V } = await mitModul();
  V.getData().rechtsraum = RR;
  V.getData().rechtsraum = '';
  assert.deepEqual(fristFelder(V).map((t) => hinweis(V, t)), eingebaut, 'ohne den Rechtsraum bleibt etwas vom Modul stehen');
  V.getData().rechtsraum = RR;
  V.getData().rechtsraumModule = [];
  assert.deepEqual(fristFelder(V).map((t) => hinweis(V, t)), eingebaut, 'ohne das Modul bleibt etwas vom Modul stehen');
});

test('[Anschluss·Angaben] die Überlagerung ändert keine gespeicherte Angabe', async () => {
  const { V } = await mitModul();
  V.getData().rechtsraum = RR;
  const vorher = JSON.stringify(V.getData());
  for (const t of fristFelder(V)) hinweis(V, t);
  V.feldGueltigkeitVorschlag('mobility', 'passportValidUntil');
  assert.equal(JSON.stringify(V.getData()), vorher, 'Lesen der Überlagerung hat das Depot verändert');
});

test('[Anschluss·Quelle] eine Frist ohne Fundstelle weist das ganze Modul ab', async () => {
  const V = frisch();
  const felder = { 'socialInsurance.noticeDated': { fristRegel: { dauer: 'P2M' } } };
  const r = await einlassenSigniert(V, JSON.stringify(pruefModul(felder)));
  assert.equal(r.angenommen, false, 'eine Frist ohne quelle wurde eingelassen');
  assert.equal(r.grund, 'felder');
  const kaputt = { 'socialInsurance.noticeDated': { fristRegel: { dauer: 'P7Q', quelle: 'PRÜF-FIXTURE — keine Norm' } } };
  assert.equal((await einlassenSigniert(V, JSON.stringify(pruefModul(kaputt)))).angenommen, false, 'eine unbekannte Dauer wurde eingelassen');
});

test('[Anschluss·DE] das Modul der Zusammenstellung läuft über denselben Weg und ändert die Fristen nicht', () => {
  const V = frisch();
  V.rechtsraumFristUeberlagerungSetzen(null);
  const modul = V._rechtsraumUeberlagerungModul();
  const rr = V._rechtsraumDerZusammenstellung();
  if (rr) assert.ok(modul && V.rechtsraumKennung(modul.rechtsraum) === rr, 'der Weg liest nicht das Modul der Zusammenstellung');
  const felder = fristFelder(V);
  const ueber = felder.map((t) => hinweis(V, t));
  // Gegenseite: ein gesetzter leerer Slot schaltet den Modulweg ab, es gilt allein die Feldregel.
  V.rechtsraumFristUeberlagerungSetzen({ felder: {} });
  const feldregel = felder.map((t) => hinweis(V, t));
  V.rechtsraumFristUeberlagerungSetzen(null);
  assert.deepEqual(ueber, feldregel, 'mit dem Modul der Zusammenstellung weicht eine Frist von der Feldregel ab');
});
