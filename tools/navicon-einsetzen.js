#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   navicon-einsetzen.js — hält den Bereich NAVICON jeder Seite im Wurzelverzeichnis (09.10.2026, 22.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Eine ausgelieferte Seite bleibt eigenständig (eine Datei, offline lauffähig) und trägt das Icon als data-URI im Bereich
   NAVICON:BEGIN … END. In der Quelldatei ist der Bereich leer; gefüllt wird er beim Ausliefern aus den App-Angaben
   (tools/lib/app-angaben.js). Eine Seite ohne Auslieferungsschritt (nicht in MIT_BAU) trägt ihn schon hier gefüllt.

     node tools/navicon-einsetzen.js --check                 Exit 1, wenn ein Bereich fehlt, ein Icon trägt oder (ohne Auslieferungsschritt) abweicht
     node tools/navicon-einsetzen.js --schreiben             setzt die Bereiche; fehlt einer, steht er nach </title>
     node tools/navicon-einsetzen.js --quelle <kern> …       anderer Kern, etwa der eines Partnerprodukts (White Label)
     node tools/navicon-einsetzen.js --wurzel <dir> …        anderes Verzeichnis mit Seiten (Vorgabe: das Repo)

   Probe: eine nicht öffentliche Probe
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const N = require('./lib/navicon.js');

const REPO = path.join(__dirname, '..');
const KERN_DATEI = 'vivodepot.html';
// Diese Seiten fertigt ein Auslieferungsschritt; jede andere wird so geöffnet, wie sie im Repo liegt, und trägt das Icon schon hier.
const MIT_BAU = Object.freeze(['vivodepot-lesen.html', 'vivodepot-schluessel-teilen.html', 'vivodepot-studio.html', 'vivodepot-vc-issuer.html']);
const ohneBau = (datei) => datei !== KERN_DATEI && !MIT_BAU.includes(datei);

// Jede HTML-Datei im Wurzelverzeichnis außer dem Kern selbst.
function seitenIn(wurzel) {
  return fs.readdirSync(wurzel).filter((d) => d.endsWith('.html') && d !== KERN_DATEI && fs.statSync(path.join(wurzel, d)).isFile()).sort();
}

function seiteSetzen(html, bereich) {
  const ist = N.seitenBereichIn(html);
  if (ist) return html.slice(0, ist.anfang) + bereich + html.slice(ist.ende);
  if (html.includes(N.SEITE_BEGIN) || html.includes(N.SEITE_END)) throw new Error('Bereich NAVICON unvollständig oder doppelt');
  const m = /<\/title>[^\n]*\n/i.exec(html);
  if (!m) throw new Error('kein </title> im Kopf, der Bereich hat keinen festen Ort');
  const nach = m.index + m[0].length;
  return html.slice(0, nach) + bereich + '\n' + html.slice(nach);
}

function _bereichFuer(quelle) {
  const gefuellt = N.seitenBereich(N.naviconLinks({ quelle })), leer = N.seitenBereich('');
  return (datei) => (ohneBau(datei) ? gefuellt : leer);
}

function pruefen({ wurzel = REPO, quelle = path.join(wurzel, KERN_DATEI) } = {}) {
  const bereichFuer = _bereichFuer(quelle);
  return seitenIn(wurzel).map((datei) => {
    const bereich = bereichFuer(datei);
    const html = fs.readFileSync(path.join(wurzel, datei), 'utf8');
    const ist = N.seitenBereichIn(html);
    const grund = !ist ? 'kein Bereich NAVICON' : (ist.text !== bereich ? (bereich === N.seitenBereich('') ? 'Bereich ist nicht leer' : 'Bereich weicht von den App-Angaben ab') : null);
    return { datei, ok: !grund, grund };
  });
}

function schreiben({ wurzel = REPO, quelle = path.join(wurzel, KERN_DATEI) } = {}) {
  const bereichFuer = _bereichFuer(quelle);
  return seitenIn(wurzel).map((datei) => {
    const bereich = bereichFuer(datei);
    const p = path.join(wurzel, datei);
    const alt = fs.readFileSync(p, 'utf8');
    let neu;
    try { neu = seiteSetzen(alt, bereich); } catch (e) { throw new Error(datei + ': ' + e.message); }
    if (neu !== alt) fs.writeFileSync(p, neu, 'utf8');
    return { datei, geaendert: neu !== alt };
  });
}

function main() {
  const argv = process.argv.slice(2);
  const wert = (n) => { const i = argv.indexOf(n); return (i >= 0 && argv[i + 1]) ? path.resolve(argv[i + 1]) : null; };
  const wurzel = wert('--wurzel') || REPO;
  const quelle = wert('--quelle') || path.join(wurzel, KERN_DATEI);
  if (argv.includes('--schreiben')) {
    for (const r of schreiben({ wurzel, quelle })) process.stdout.write((r.geaendert ? 'gesetzt     ' : 'unverändert ') + r.datei + '\n');
    return;
  }
  if (!argv.includes('--check')) { process.stderr.write('navicon-einsetzen: --check oder --schreiben\n'); process.exitCode = 2; return; }
  const rot = pruefen({ wurzel, quelle }).filter((r) => !r.ok);
  for (const r of rot) process.stdout.write('ROT ' + r.datei + ': ' + r.grund + '\n');
  if (rot.length) { process.stdout.write('Beheben: node tools/navicon-einsetzen.js --schreiben\n'); process.exitCode = 1; }
  else process.stdout.write('navicon-einsetzen: jede Seite trägt ihren Bereich, wie er sein soll.\n');
}

if (require.main === module) {
  try { main(); } catch (e) { process.stderr.write('navicon-einsetzen: ABBRUCH — ' + e.message + '\n'); process.exitCode = 1; }
}

module.exports = { seitenIn, seiteSetzen, pruefen, schreiben, KERN_DATEI, MIT_BAU, ohneBau };
