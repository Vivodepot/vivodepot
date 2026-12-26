#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   schrift-modul-erzeugen.js — ein Schrift-Modul schneiden und prüfen (F10, 17.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Ein Schrift-Modul liegt in tools/erscheinung/schrift-module/<id>/: `modul.json` (Liste `schriften` in der Form von
   tools/erscheinung/schriften.json, dazu `schnitt`: Quelle, Prüfsumme, Bereiche) und die PDF-Schnitte daneben. Die Ab-Werk-Inter
   bleibt lateinisch (Entscheid 23.09.2026, Posten 57); ein Modul bringt eine eigene Familie mit, die Latein UND seine Schrift
   trägt, damit der Kern sie als Stufe 1 der Rückfallkette für das ganze Dokument wählen kann (_PDF_STUFEN, _pdfSchriftWaehlen).
   Der Latein-Teil ist genau die `pdfPflicht` aus ERSCHEINUNGSBILD_REGELN des Kerns, kein Spiegel.

   Aufrufe:
     node tools/schrift-modul-erzeugen.js [--modul <ordner>]                     → prüfen (Vorgabe: grek-cyrl)
     node tools/schrift-modul-erzeugen.js --modul <ordner> --quelle <Inter-4.1.zip>  → schneiden, dann prüfen
   Prüfen heißt: jede Datei da, Prüfsumme wie in modul.json, Form und fsType wie im Kern (_ebSchriftenPruefen), Größe je Schnitt
   unter schriftenMaxBytesJeSchnitt, und jeder Codepunkt aus pdfPflicht + `schnitt.bereiche`, den die Quelle trägt, im cmap.
   Schneiden braucht python3 mit fontTools (wie tools/schrift-pdf-quellen/README.md) und `unzip`.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const REPO = path.join(__dirname, '..');
const MODUL_VORGABE = path.join(REPO, 'tools', 'erscheinung', 'schrift-module', 'grek-cyrl');

const { sha256 } = require('./lib/fremdbibliotheken.js');   // Prüfsumme einer Fremddatei (Quelle, Schnitte)

function kernRegeln(kernText) {
  const { erscheinungsbildRegelnLesen, pdfPflichtMenge } = require('./lib/produkt-text-erzeugen.js');
  const R = erscheinungsbildRegelnLesen(kernText);
  if (!R) throw new Error('ERSCHEINUNGSBILD_REGELN im Kern nicht gefunden');
  return { R, latein: pdfPflichtMenge(R) };
}

/* Die Codepunkte, die das Modul tragen soll: Latein aus dem Kern, dazu die Bereiche des Moduls. */
function sollMenge(modul, latein) {
  const aus = new Set(modul.schnitt.lateinAusKern === 'pdfPflicht' ? latein : []);
  for (const [a, b] of modul.schnitt.bereiche) for (let cp = a; cp <= b; cp++) aus.add(cp);
  return [...aus].sort((x, y) => x - y);
}

function modulLesen(ordner) {
  const modul = JSON.parse(fs.readFileSync(path.join(ordner, 'modul.json'), 'utf8'));
  if (!modul.schnitt || !Array.isArray(modul.schnitt.bereiche) || !Array.isArray(modul.schriften)) throw new Error('modul.json ohne schnitt.bereiche oder schriften');
  return modul;
}

/* ── Schneiden ─────────────────────────────────────────────────────────────── */
const PY = String.raw`
import sys, json
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
auftrag = json.loads(sys.argv[1])
for s in auftrag['schnitte']:
    f = TTFont(s['quelle'])
    instantiateVariableFont(f, {'wght': s['gewicht'], 'opsz': 14}, inplace=True)
    opt = subset.Options()
    opt.layout_features = []
    opt.hinting = False
    opt.desubroutinize = True
    opt.drop_tables += ['DSIG', 'GPOS', 'GSUB', 'GDEF', 'STAT', 'fvar', 'avar', 'gvar', 'HVAR', 'MVAR', 'cvar']
    sub = subset.Subsetter(opt)
    sub.populate(unicodes=auftrag['unicodes'])
    sub.subset(f)
    name = f['name']
    for rec in list(name.names):
        if rec.nameID in (16, 17, 25) or rec.nameID > 255:
            name.removeNames(nameID=rec.nameID)
    familie = auftrag['familie']
    unter = s['unter']
    ps = familie.replace(' ', '') + '-' + unter.replace(' ', '')
    for nid, wert in ((1, familie), (2, unter), (3, ps + ';' + auftrag['version']), (4, familie + ' ' + unter), (6, ps)):
        name.setName(wert, nid, 3, 1, 0x409)
        name.setName(wert, nid, 1, 0, 0)
    f.save(s['ziel'])
`;

function zipEintrag(zip, endung) {
  const liste = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const treffer = liste.filter((z) => z.split('/').pop() === endung);
  if (treffer.length !== 1) throw new Error('im ZIP ' + treffer.length + ' Einträge „' + endung + '“ (erwartet 1)');
  return treffer[0];
}

function schneiden(ordner, quelleZip, kernText) {
  const modul = modulLesen(ordner);
  const zipBytes = fs.readFileSync(quelleZip);
  if (sha256(zipBytes) !== modul.schnitt.quelleSha256) throw new Error('Quelle hat nicht die Prüfsumme aus modul.json: ' + sha256(zipBytes));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'schrift-modul-'));
  try {
    const roh = {};
    for (const n of ['InterVariable.ttf', 'InterVariable-Italic.ttf']) {
      roh[n] = path.join(tmp, n);
      fs.writeFileSync(roh[n], execFileSync('unzip', ['-p', quelleZip, zipEintrag(quelleZip, n)], { maxBuffer: 64 * 1024 * 1024 }));
    }
    const { latein } = kernRegeln(kernText);
    const familien = new Set(modul.schriften.map((s) => s.familie));
    if (familien.size !== 1) throw new Error('ein Schrift-Modul trägt genau eine Familie');
    const familie = [...familien][0];
    if (familie === 'Inter') throw new Error('die Familie „Inter“ ist der Ab-Werk-Rückfall; ein Modul braucht einen eigenen Namen');
    const schnitte = modul.schriften.map((s) => ({
      quelle: roh[s.stil === 'italic' ? 'InterVariable-Italic.ttf' : 'InterVariable.ttf'],
      gewicht: Number(s.gewicht),
      unter: s.stil === 'italic' ? 'Italic' : (Number(s.gewicht) >= 600 ? 'Bold' : 'Regular'),
      ziel: path.join(ordner, s.datei),
    }));
    execFileSync('python3', ['-c', PY, JSON.stringify({ schnitte, unicodes: sollMenge(modul, latein), familie, version: 'Inter 4.1 Zuschnitt ' + modul.id })], { stdio: ['ignore', 'inherit', 'inherit'] });
    modul.pruefsummen = Object.fromEntries(modul.schriften.map((s) => [s.datei, sha256(fs.readFileSync(path.join(ordner, s.datei)))]));
    fs.writeFileSync(path.join(ordner, 'modul.json'), JSON.stringify(modul, null, 1) + '\n');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/* ── Prüfen ────────────────────────────────────────────────────────────────── */
/* → { funde: [Satz], groessen: {datei: bytes}, fehlend: {datei: [cp]} } */
function pruefen(ordner, kernText) {
  const modul = modulLesen(ordner);
  const { R, latein } = kernRegeln(kernText);
  const { schriftenPrueferAusKern } = require('./lib/schriften-pruefen.js');
  const sp = schriftenPrueferAusKern(kernText);
  const funde = [];
  const groessen = {};
  const fehlend = {};
  const soll = sollMenge(modul, latein);
  const bereichSoll = new Set();
  for (const [a, b] of modul.schnitt.bereiche) for (let cp = a; cp <= b; cp++) bereichSoll.add(cp);
  const { schriftenBauen } = require('./erscheinungsbild-modul.js');
  for (const s of modul.schriften) {
    const p = path.join(ordner, s.datei);
    if (!fs.existsSync(p)) { funde.push(s.datei + ': fehlt (erst schneiden: --quelle <Inter-4.1.zip>)'); continue; }
    const b = fs.readFileSync(p);
    groessen[s.datei] = b.length;
    const pin = modul.pruefsummen && modul.pruefsummen[s.datei];
    if (pin !== sha256(b)) funde.push(s.datei + ': Prüfsumme weicht von modul.json ab');
    if (b.length > R.schriftenMaxBytesJeSchnitt) funde.push(s.datei + ': ' + b.length + ' Bytes über schriftenMaxBytesJeSchnitt ' + R.schriftenMaxBytesJeSchnitt);
    const t = sp._ebTtfTabellen(new Uint8Array(b));
    const cmap = t && sp._ebTtfCmap(t, new Uint8Array(b));
    if (!cmap) { funde.push(s.datei + ': kein lesbares cmap'); continue; }
    // Latein muss ganz da sein; aus den Bereichen fehlt nur, was die Quelle selbst nicht trägt (nicht belegte Codepunkte) —
    // gezählt wird dann je Bereich mindestens ein getragener Codepunkt, damit ein leerer Schnitt nicht als „gedeckt“ gilt.
    const fehltLatein = latein.filter((cp) => !cmap.has(cp));
    if (fehltLatein.length) funde.push(s.datei + ': ' + fehltLatein.length + ' Zeichen der pdfPflicht fehlen, z. B. U+' + fehltLatein[0].toString(16).toUpperCase().padStart(4, '0'));
    for (const [a, z] of modul.schnitt.bereiche) {
      let n = 0;
      for (let cp = a; cp <= z; cp++) if (cmap.has(cp)) n++;
      if (!n) funde.push(s.datei + ': Bereich U+' + a.toString(16).toUpperCase() + '–U+' + z.toString(16).toUpperCase() + ' leer');
    }
    fehlend[s.datei] = soll.filter((cp) => bereichSoll.has(cp) && !cmap.has(cp));
  }
  if (!funde.length) {
    const liste = schriftenBauen(path.join(ordner, 'modul.json'));
    for (const f of sp._ebSchriftenPruefen(liste, R)) funde.push('Kern-Prüfung ' + (f.schluessel === null ? '-' : liste[f.schluessel].familie + ' ' + liste[f.schluessel].gewicht) + ': ' + f.grund);
  }
  return { funde, groessen, fehlend };
}

function _arg(argv, name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; }

function main(argv) {
  const ordner = path.resolve(_arg(argv, '--modul') || MODUL_VORGABE);
  const kernText = require('./lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html'));
  if (_arg(argv, '--quelle')) schneiden(ordner, path.resolve(_arg(argv, '--quelle')), kernText);
  const { funde, groessen, fehlend } = pruefen(ordner, kernText);
  for (const [d, n] of Object.entries(groessen)) console.log(d + ': ' + n + ' Bytes, aus den Bereichen nicht in der Quelle: ' + (fehlend[d] || []).length);
  if (funde.length) { console.error('Schrift-Modul ' + path.basename(ordner) + ':\n  ' + funde.join('\n  ')); return 1; }
  console.log('Schrift-Modul ' + path.basename(ordner) + ': OK');
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { pruefen, schneiden, sollMenge, MODUL_VORGABE };
