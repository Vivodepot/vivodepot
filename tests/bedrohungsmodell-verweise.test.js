'use strict';
/* Das Bedrohungsmodell (docs/security/bedrohungsmodell.md) nennt je Bedrohung die Probe, die sie hält. Dieser
   Test hält es davon ab, still zu veralten: jede Zeile einer Bedrohungstabelle nennt eine Probe unter tests/, und
   jede Probe dieses Repositorys existiert und trägt die genannte Kennung. Proben mit „Gateway:" liegen im
   Repository des Gateways; hier wird nur geprüft, dass ihre Zeile eine Probe nennt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const MODELL = 'docs/security/bedrohungsmodell.md';

/** Die Tabellenzeilen mit Bedrohungen: [{ zeile, stride, probe }] */
function zeilen(text) {
  return text.split('\n').map((z, i) => ({ z, nr: i + 1 }))
    .filter(({ z }) => /^\| [STRIDE] \|/.test(z))
    .map(({ z, nr }) => {
      const spalten = z.split('|').map((s) => s.trim());
      return { nr, stride: spalten[1], probe: spalten[4] || '' };
    });
}

/** Aus einer Probenzelle: { gateway, datei, kennungen[] } */
function probeLesen(zelle) {
  const gateway = /^Gateway:/.test(zelle);
  const teile = [...zelle.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  return { gateway, datei: teile[0], kennungen: teile.slice(1) };
}

/* Ein Leser für Dateien im Kanon-Baum. null = nicht da. */
const ausVerzeichnis = (baum) => (datei) => {
  const abs = path.join(baum, datei);
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
};

function pruefen(text, lesen) {
  if (typeof lesen === 'string') lesen = ausVerzeichnis(lesen);
  const fehler = [];
  const alle = zeilen(text);
  if (alle.length < 10) fehler.push('zu wenige Bedrohungszeilen gefunden: ' + alle.length);
  for (const { nr, probe } of alle) {
    const p = probeLesen(probe);
    if (!p.datei || !/^tests\//.test(p.datei)) { fehler.push(`Zeile ${nr}: keine Probe unter tests/`); continue; }
    if (p.gateway) continue;
    const inhalt = lesen(p.datei);
    if (inhalt === null) { fehler.push(`Zeile ${nr}: ${p.datei} fehlt`); continue; }
    for (const k of p.kennungen) if (!inhalt.includes(k)) fehler.push(`Zeile ${nr}: „${k}" steht nicht in ${p.datei}`);
  }
  return fehler;
}

test('jede Bedrohung nennt eine Probe, die existiert und die genannte Kennung trägt', () => {
  const text = fs.readFileSync(path.join(REPO, MODELL), 'utf8');
  assert.deepEqual(pruefen(text, REPO), []);
});

test('Rot-Beweis: eine umbenannte Probe und eine fehlende Kennung werden gesehen', () => {
  const text = fs.readFileSync(path.join(REPO, MODELL), 'utf8')
    .replace('tests/vdcrypto-block-integritaet.test.js', 'tests/gibt-es-nicht.test.js')
    .replace('`[D43-E6] CSP-Kern`', '`[D43-E6] CSP-Kern-99`');
  const f = pruefen(text, REPO);
  assert.ok(f.some((x) => x.includes('gibt-es-nicht')), f.join('\n'));
  assert.ok(f.some((x) => x.includes('CSP-Kern-99')), f.join('\n'));
});

test('Rot-Beweis: eine Bedrohungszeile ohne Probe ist rot', () => {
  const text = fs.readFileSync(path.join(REPO, MODELL), 'utf8') + '\n| I | Neue Bedrohung | Maßnahme | ohne |\n';
  assert.ok(pruefen(text, REPO).some((x) => x.includes('keine Probe')));
});
