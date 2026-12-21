'use strict';
/* Echte Last statt Load-Average (19.12.2026): Die Grenzen der Plätze messen belegte Kerne aus os.cpus(), nie den Load-Average, der
   auf macOS wartende Threads mitzählt. Abnahme: Ein Klein-Lauf bei einem Load-Average über 16 und weniger als vier belegten Plätzen
   startet sofort, wenn die Kerne frei sind. Rot-Beweis: Mit dem Load-Average als Maß wartet derselbe Start. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sp = require('../tools/lib/suite-platz.js');

// Eine Folge von Stichproben: je Aufruf rechnen `belegt` von `kerne` Kernen 1000 Ticks, die übrigen ruhen.
function stichproben(kerne, belegt) {
  let schritt = 0;
  return () => {
    schritt++;
    return Array.from({ length: kerne }, (_, i) => {
      const rechnet = i < belegt;
      return { times: { user: rechnet ? schritt * 1000 : 0, nice: 0, sys: 0, irq: 0, idle: rechnet ? 0 : schritt * 1000 } };
    });
  };
}

test('[Last·Echt] belegte Kerne aus zwei Stichproben, nie über der Kernzahl', () => {
  assert.equal(sp.echteLast({ cpus: stichproben(15, 0), warteMs: 0 }), 0);
  assert.equal(sp.echteLast({ cpus: stichproben(15, 6), warteMs: 0 }), 6);
  assert.equal(sp.echteLast({ cpus: stichproben(15, 15), warteMs: 0 }), 15);
  assert.equal(sp.echteLast({ cpus: () => [], warteMs: 0 }), 0, 'ohne Stichprobe keine Last, kein Wurf');
});

test('[Last·Echt] Abnahme: Load-Average 40, Kerne frei, keine belegten Plätze → der Klein-Lauf startet sofort; Rot-Beweis mit dem Load-Average', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'last-echt-'));
  const env = { VD_PLAETZE: '2', VD_KLEIN_PLAETZE: '2' };
  const alt = { loadavg: os.loadavg, cpus: os.cpus };
  os.loadavg = () => [40, 40, 40];
  os.cpus = stichproben(15, 1);
  try {
    const frei = sp.kleinStartFrei({ env, dir, pruefen: true, speicher: () => ({ freiProzent: 74, swapMB: 100, start: '1', warnung: false }) });
    assert.equal(frei.frei, true, 'mit echter Last: ' + JSON.stringify(frei));
    assert.ok(frei.last < 16, 'gemessen werden belegte Kerne, nicht der Load-Average: ' + frei.last);
    const rot = sp.kleinStartFrei({ env, dir, pruefen: true, last: () => os.loadavg()[0], speicher: () => ({ freiProzent: 74, swapMB: 100, start: '1', warnung: false }) });
    assert.equal(rot.frei, false, 'Rot-Beweis: mit dem Load-Average wartet der Start');
  } finally {
    os.loadavg = alt.loadavg; os.cpus = alt.cpus;
  }
});

test('[Last·Echt] kein Load-Average als Vorgabe in der Platz-Bibliothek', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'tools', 'lib', 'suite-platz.js'), 'utf8');
  assert.equal((quelle.match(/os\.loadavg\(\)/g) || []).length, 0);
});

/* SPEICHERGRENZE: die Abstürze vom 18.12.2026 waren Speicher-Abstürze. Gewartet wird bei weniger als 25 % freiem Speicher, bei mehr als
   2 GB Swap-Zuwachs seit der ersten Messung nach dem Start und bei einer Temperatur- oder Leistungswarnung. */
const RUHIG = Object.freeze({ freiProzent: 74, swapMB: 4500, start: '1797324467', warnung: false });
/* Alle Schlangen-Ordner dieser Proben liegen unter einem Wegwerf-Ordner, der am Ende geräumt wird. */
const WEGWERF = fs.mkdtempSync(path.join(os.tmpdir(), 'speicher-'));
after(() => fs.rmSync(WEGWERF, { recursive: true, force: true }));
function kleinMit(speicher, dir) {
  const d = dir || fs.mkdtempSync(path.join(WEGWERF, 'schlange-'));
  return sp.kleinStartFrei({ env: {}, dir: d, pruefen: true, last: () => 1, speicher: () => speicher });
}

test('[Speicher] Abnahme 1: Load-Average hoch, Speicher 74 % frei → der Klein-Lauf startet sofort', () => {
  const s = kleinMit(RUHIG);
  assert.equal(s.frei, true, JSON.stringify(s));
});

test('[Speicher·Rot-Beweis] Abnahme 2: memory_pressure meldet 20 % frei → der Klein-Lauf wartet, mit Grund', () => {
  const s = kleinMit({ ...RUHIG, freiProzent: 20 });
  assert.equal(s.frei, false);
  assert.match(sp.kleinWarteGrund(s), /Speicher nur 20 % frei/);
});

test('[Speicher·Rot-Beweis] eine Temperatur- oder Leistungswarnung hält den Start auf', () => {
  assert.equal(kleinMit({ ...RUHIG, warnung: true }).frei, false);
});

test('[Speicher·Rot-Beweis] Swap wächst nach der ersten Messung um mehr als 2 GB → warten; ein neuer Start setzt die Basis neu', () => {
  const dir = fs.mkdtempSync(path.join(WEGWERF, 'swap-'));
  assert.equal(kleinMit(RUHIG, dir).frei, true, 'erste Messung legt die Basis');
  assert.equal(kleinMit({ ...RUHIG, swapMB: RUHIG.swapMB + 1000 }, dir).frei, true, '1 GB Zuwachs: frei');
  const s = kleinMit({ ...RUHIG, swapMB: RUHIG.swapMB + 2500 }, dir);
  assert.equal(s.frei, false);
  assert.match(sp.kleinWarteGrund(s), /Swap seit dem Start um 2500 MB/);
  assert.equal(kleinMit({ ...RUHIG, swapMB: RUHIG.swapMB + 2500, start: '1797999999' }, dir).frei, true, 'nach einem Neustart gilt eine neue Basis');
});

test('[Speicher] lastAbwarten (volle Plätze) wartet ebenso am Speicher', () => {
  const r = sp.lastAbwarten({ env: {}, pruefen: true, last: () => 1, grenze: 24, wartenS: 0, speicher: () => ({ ...RUHIG, freiProzent: 20 }) });
  assert.equal(r.frei, false);
  assert.match(r.speicher, /Speicher nur 20 %/);
});

test('[Speicher] unlesbare Werte (anderes System) halten nichts auf', () => {
  assert.equal(kleinMit({ freiProzent: null, swapMB: null, start: null, warnung: false }).frei, true);
});
