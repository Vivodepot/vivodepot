'use strict';
/* Schweizer Fassung, Wagen 1 (RbB Schweizer Fassung als Module, 12.12.2026): das Rechtsraum-Modul CH, A/B-Beweis wie U2-ADR-309,
   mit dem echten Modul statt der Prüf-Fixture. Kein Eingriff in den Kern: das Modul geht über den allgemeinen Einlass.

     1  das Modul ist gültig und kommt über den Einlass
     2  jede Rechtsangabe trägt eine Fundstelle: jede Frist `quelle`, jedes Instrument `rechtsgrundlage` mit Adresse und `formvorschriften`
     3  hat die Person den Rechtsraum CH, wechselt jede Frist des Moduls gegenüber dem eingebauten Stand
     4  ohne den Rechtsraum oder ohne das Modul gilt wieder der eingebaute Stand, Byte für Byte
     5  keine gespeicherte Angabe ändert sich

   Das Modul ist Template-Inhalt und bleibt im öffentlichen Zuschnitt zurück; diese Probe liest es über den Weg der Anwendung
   (vorlageAufloesen), öffentlich also das erfundene Gegenstück. Darum prüft sie Form und Wirkung, keinen Wortlaut. Den Inhalt prüft die
   Quellenprüfung vor dem Commit. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
// Gelesen wie die Studio-Module (tests/helfer/studio-produkt-module.js): über den Weg der Anwendung, öffentlich das Gegenstück.
const MODUL = ['rechtsraum-ch-modul.json'].map((d) => JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, path.join(REPO, 'tools', d)), 'utf8')))[0];
const HEUTE = new Date('2026-09-05T12:00:00Z');

function frisch() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  V.rechtsraumFristUeberlagerungSetzen(null);
  return V;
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
  const regel = (MODUL.felder[t.kennung] && MODUL.felder[t.kennung].fristRegel) || t.feld.fristRegel;
  const daten = { [t.feld.id]: '2026-08-01', [regel.abFeld || t.feld.id]: '2026-08-01' };
  return V._fristHinweisFuerFeld(t.feld, daten, daten, HEUTE, t.kennung);
}
async function mitModul() {
  const V = frisch();
  const r = await einlassenSigniert(V, JSON.stringify(MODUL));
  return { V, r };
}

test('[CH·Einlass] das Rechtsraum-Modul CH ist gültig und kommt über den Einlass', async () => {
  assert.equal(MODUL.modulTyp, 'rechtsraum');
  assert.equal(MODUL.rechtsraum, 'CH');
  const { V, r } = await mitModul();
  assert.equal(r.angenommen, true, 'abgewiesen: ' + (r.grund || '') + ' ' + JSON.stringify(r.verworfene || []));
  assert.equal(V.getData().rechtsraumModule.length, 1);
  // Angenommen heißt noch nicht wirksam: der Kern liest ein Modul nur, wenn auch die abgelegte Fassung gültig ist.
  assert.equal(V.validateRechtsraumModul(V.getData().rechtsraumModule[0]), '', 'das abgelegte Modul ist ungültig und bliebe ohne Wirkung');
});

test('[CH·Quelle] jede Rechtsangabe trägt eine Fundstelle', () => {
  const fristen = Object.entries(MODUL.felder || {}).filter(([, b]) => b.fristRegel);
  assert.ok(fristen.length >= 3, 'nur ' + fristen.length + ' Fristen im Modul');
  for (const [k, b] of fristen) assert.ok(String(b.fristRegel.quelle || '').trim(), k + ': Frist ohne quelle');
  for (const [k, t] of Object.entries(MODUL.typen)) {
    assert.equal(t.wortlaut, null, k + ': das Modul trägt keinen Wortlaut');
    assert.ok(t.rechtsgrundlage && /^https:\/\//.test(t.rechtsgrundlage.uri) && String(t.rechtsgrundlage.paragraf || '').trim(),
      k + ': ohne Rechtsgrundlage mit Adresse');
    assert.ok(t.formvorschriften && String(t.formvorschriften.paragraf || '').trim() && String(t.formvorschriften.hinweis || '').trim(),
      k + ': ohne Formvorschrift');
  }
});

test('[CH·Einlass·Rot-Beweis] ein CH-Modul mit einer Frist ohne lesbare Dauer kommt nicht über den Einlass', async () => {
  const kaputt = JSON.parse(JSON.stringify(MODUL));
  const [k] = Object.entries(kaputt.felder).find(([, b]) => b.fristRegel);
  kaputt.felder[k].fristRegel.dauer = 'drei Monate';
  const r = await einlassenSigniert(frisch(), JSON.stringify(kaputt));
  assert.equal(r.angenommen, false, 'eine unlesbare Dauer wurde angenommen');
});

test('[CH·Wirkung] mit dem Rechtsraum CH wechselt jede Frist des Moduls', async () => {
  const { V } = await mitModul();
  const felder = fristFelder(V).filter((t) => MODUL.felder[t.kennung] && MODUL.felder[t.kennung].fristRegel);
  assert.equal(felder.length, Object.values(MODUL.felder).filter((b) => b.fristRegel).length, 'eine Frist des Moduls trifft kein Feld');
  V.getData().rechtsraum = '';
  const ohne = felder.map((t) => hinweis(V, t));
  V.getData().rechtsraum = 'CH';
  const mit = felder.map((t) => hinweis(V, t));
  const gleich = felder.filter((t, i) => ohne[i] === mit[i]).map((t) => t.kennung);
  assert.deepEqual(gleich, [], 'diese Fristen wechseln mit dem Modul CH nicht:\n  ' + gleich.join('\n  '));
  for (const m of mit) assert.ok(m, 'ein Fristhinweis ist leer');
});

test('[CH·Rückweg] ohne Rechtsraum CH oder ohne das Modul gilt der eingebaute Stand, Byte für Byte', async () => {
  const V0 = frisch();
  const eingebaut = fristFelder(V0).map((t) => hinweis(V0, t));
  const { V } = await mitModul();
  V.getData().rechtsraum = 'CH';
  V.getData().rechtsraum = '';
  assert.deepEqual(fristFelder(V).map((t) => hinweis(V, t)), eingebaut, 'ohne den Rechtsraum bleibt etwas vom Modul stehen');
  V.getData().rechtsraum = 'CH';
  V.getData().rechtsraumModule = [];
  assert.deepEqual(fristFelder(V).map((t) => hinweis(V, t)), eingebaut, 'ohne das Modul bleibt etwas vom Modul stehen');
});

test('[CH·Angaben] das Modul ändert keine gespeicherte Angabe', async () => {
  const { V } = await mitModul();
  V.getData().rechtsraum = 'CH';
  const vorher = JSON.stringify(V.getData());
  for (const t of fristFelder(V)) hinweis(V, t);
  V.prueftermineFristen(HEUTE);
  assert.equal(JSON.stringify(V.getData()), vorher, 'Lesen der Überlagerung hat das Depot verändert');
});
