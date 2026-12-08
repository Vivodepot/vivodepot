'use strict';
/* tools/mit-zeitgrenze.pl schreibt je Lauf Grenze, Dauer, Anteil und Ergebnis (29.09.2026) und sagt bei einem
   Abbruch nach Zeit ausdrücklich, dass kein Test rot war. Anlass: ein Push kam bei halber Parallelität nahe an die
   Suite-Grenze; ein Zeitabbruch hätte ausgesehen wie Rot. Rot-Beweis: ohne die Zeile gäbe es keine Messung, und die
   Abbruch-Meldung trüge den Satz nicht. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = path.join(__dirname, '..');
const PL = path.join(REPO, 'tools', 'mit-zeitgrenze.pl');

function lauf(grenze, befehl, env = {}, pl = PL) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zeitgrenze-dauer-'));
  try {
    const datei = path.join(d, 'dauer.ndjson');
    const r = spawnSync('perl', [pl, String(grenze), '--', ...befehl], { encoding: 'utf8',
      env: { ...process.env, VD_ZEITGRENZE_DAUER_DATEI: datei, VD_ZEITGRENZE_PROTOKOLL_DIR: d, ...env } });
    const zeilen = fs.existsSync(datei) ? fs.readFileSync(datei, 'utf8').trim().split('\n').map((z) => JSON.parse(z)) : [];
    return { r, zeilen };
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

test('[Gegenprobe] ein grüner Lauf schreibt Grenze, Dauer, Anteil und Ergebnis', () => {
  const { r, zeilen } = lauf(10, ['true']);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(zeilen.length, 1);
  assert.deepStrictEqual([zeilen[0].grenze_s, zeilen[0].ergebnis], [10, 'gruen']);
  assert.ok(typeof zeilen[0].dauer_s === 'number' && zeilen[0].anteil < 0.8);
});

test('[Gegenprobe] ein roter Befehl ist „rot" und behält seinen Exit-Code', () => {
  const { r, zeilen } = lauf(10, ['sh', '-c', 'exit 3']);
  assert.strictEqual(r.status, 3);
  assert.strictEqual(zeilen[0].ergebnis, 'rot');
});

test('[Rot-Beweis] ein Abbruch nach Zeit ist „zeitgrenze", Exit 142, und die Meldung sagt: kein roter Test', () => {
  const { r, zeilen } = lauf(1, ['sleep', '5']);
  assert.strictEqual(r.status, 142);
  assert.strictEqual(zeilen[0].ergebnis, 'zeitgrenze');
  assert.match(r.stderr, /ZEITGRENZE 1 s GERISSEN — das ist KEIN roter Test/);
});

test('[Gegenprobe] ein Lauf aus einem Test trägt quelle=test und meldet keinen 80-%-Hinweis', () => {
  const { r, zeilen } = lauf(2, ['sleep', '1.8'], { VD_HOOK_SPERRE_JE_PID: '1' });
  assert.strictEqual(zeilen[0].quelle, 'test');
  assert.ok(!/HINWEIS/.test(r.stderr));
});

test('[Gegenprobe] ein echter Lauf über 80 % der Grenze meldet sich', () => {
  const env = { ...process.env }; delete env.VD_HOOK_SPERRE_JE_PID;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zeitgrenze-dauer-'));
  try {
    const r = spawnSync('perl', [PL, '2', '--', 'sleep', '1.8'], { encoding: 'utf8', env: { ...env, VD_ZEITGRENZE_DAUER_DATEI: path.join(d, 'x.ndjson') } });
    assert.match(r.stderr, /HINWEIS: .* % der Grenze 2 s \(ueber 80 %\)/);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('[Gegenprobe] ein Testlauf ohne ausdrückliche Datei schreibt nichts ins gemeinsame Git-Verzeichnis', () => {
  const src = fs.readFileSync(PL, 'utf8');
  assert.match(src, /return 1 if !\$datei && \$ENV\{VD_HOOK_SPERRE_JE_PID\};/);
});

/* LAST UND BELEGUNG (20.10.2026): je Lauf die 1-Minuten-Last und die Zahl der Suite-Plätze, die beim Start ein lebender Lauf
   hielt — sonst ist nicht messbar, ob zwei Plätze mehr Durchsatz bringen und wo die Lastschwelle liegt. */
test('[Dauer·Last und Belegung] jede Zeile trägt last_start und plaetze_belegt_start; gezählt wird nur ein lebender Halter', () => {
  const pd = fs.mkdtempSync(path.join(os.tmpdir(), 'zeitgrenze-plaetze-'));
  try {
    fs.writeFileSync(path.join(pd, 'platz-1.lock'), JSON.stringify({ pid: process.pid, name: 'pre-commit' }));
    fs.writeFileSync(path.join(pd, 'platz-2.lock'), JSON.stringify({ pid: 2 ** 22 + 12345, name: 'tot' }));   // kein lebender Prozess
    const { r, zeilen } = lauf(10, ['true'], { VD_SUITE_PLATZ_DIR: pd });
    assert.strictEqual(r.status, 0);
    assert.ok(typeof zeilen[0].last_start === 'number' && zeilen[0].last_start >= 0, JSON.stringify(zeilen[0]));
    assert.strictEqual(zeilen[0].plaetze_belegt_start, 1, 'der tote Halter zählt nicht');
    fs.rmSync(path.join(pd, 'platz-1.lock'));
    assert.strictEqual(lauf(10, ['true'], { VD_SUITE_PLATZ_DIR: pd }).zeilen[0].plaetze_belegt_start, 0);
  } finally { fs.rmSync(pd, { recursive: true, force: true }); }
});

/* Linux-Weg (08.11.2026): ohne sysctl liest mit-zeitgrenze.pl /proc/loadavg; auf macOS über eine Ersatzdatei nachgefahren. */
test('[Dauer·Last·Linux] ohne sysctl kommt die Last aus loadavg', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zeitgrenze-loadavg-'));
  try {
    const la = path.join(d, 'loadavg');
    fs.writeFileSync(la, '1.25 0.90 0.70 2/345 6789\n');
    const { r, zeilen } = lauf(10, ['true'], { VD_ZEITGRENZE_OHNE_SYSCTL: '1', VD_ZEITGRENZE_LOADAVG: la });
    assert.strictEqual(r.status, 0);
    assert.strictEqual(zeilen[0].last_start, 1.25);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('[Dauer·Last·Linux·Rot-Beweis] ohne sysctl und ohne lesbare loadavg bleibt die Last null — der Linux-Weg ist es, der misst', () => {
  const { r, zeilen } = lauf(10, ['true'], { VD_ZEITGRENZE_OHNE_SYSCTL: '1', VD_ZEITGRENZE_LOADAVG: path.join(os.tmpdir(), 'gibt-es-nicht-' + process.pid) });
  assert.strictEqual(r.status, 0);
  assert.strictEqual(zeilen[0].last_start, null);
});

/* DEZIMALKOMMA (07.12.2026): Auf dem zweiten Air gibt sysctl die Last mit Komma aus („{ 1,32 3,00 3,85 }“); last_start blieb null, und
   [Dauer·Last und Belegung] fiel dort (Diagnose-Lauf 47802544672). Ein nachgebautes sysctl vorne im PATH stellt das nach. */
function kommaSysctl(nurOhneC) {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'zeitgrenze-sysctl-'));
  const aus = nurOhneC ? 'if [ "$LC_ALL" = C ]; then echo "{ 1.32 3.00 3.85 }"; else echo "{ 1,32 3,00 3,85 }"; fi' : 'echo "{ 1,32 3,00 3,85 }"';
  fs.writeFileSync(path.join(bin, 'sysctl'), '#!/bin/sh\n' + aus + '\n', { mode: 0o755 });
  return bin;
}
test('[Dauer·Last·Komma] eine Last mit Dezimalkomma wird gelesen; sysctl läuft mit LC_ALL=C', () => {
  for (const nurOhneC of [false, true]) {
    const bin = kommaSysctl(nurOhneC);
    try {
      const { r, zeilen } = lauf(10, ['true'], { PATH: bin + ':' + process.env.PATH, LC_ALL: 'de_DE.UTF-8' });
      assert.strictEqual(r.status, 0, r.stderr);
      assert.strictEqual(zeilen[0].last_start, 1.32, (nurOhneC ? 'LC_ALL=C' : 'Komma') + ': ' + JSON.stringify(zeilen[0]));
    } finally { fs.rmSync(bin, { recursive: true, force: true }); }
  }
});

test('[Dauer·Last·Komma·Rot-Beweis] die Fassung vor dem 07.12. liest die Komma-Last als null', () => {
  const neu = fs.readFileSync(PL, 'utf8');
  const alt = neu.replace('`LC_ALL=C sysctl -n vm.loadavg 2>/dev/null`', '`sysctl -n vm.loadavg 2>/dev/null`').replace(/^ *\$la =~ s\/\(\[0-9\]\),\(\[0-9\]\)\/\$1\.\$2\/g;\n/m, '');
  assert.notStrictEqual(alt, neu, 'die alte Fassung ist nachgebaut');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zeitgrenze-alt-'));
  const bin = kommaSysctl(false);
  try {
    const altPl = path.join(d, 'mit-zeitgrenze.pl'); fs.writeFileSync(altPl, alt);
    const { zeilen } = lauf(10, ['true'], { PATH: bin + ':' + process.env.PATH, VD_ZEITGRENZE_LOADAVG: path.join(d, 'gibt-es-nicht') }, altPl);
    assert.strictEqual(zeilen[0].last_start, null);
  } finally { fs.rmSync(d, { recursive: true, force: true }); fs.rmSync(bin, { recursive: true, force: true }); }
});
