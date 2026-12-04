#!/usr/bin/env node
'use strict';
/* pro-katalog-schnitt-erheben.js — Welche Feldkennungen sieht ein Kreis, der genau einen Baustein hat?
   Für ein Pro-Produkt (slug pro-de oder pro-en) wird der Kern gebaut und geladen; für JEDEN Baustein, den ein Kreis haben kann
   (jeder Bereich als `bereich:<id>`, jedes Blatt), steht die Menge seiner Feldkennungen im Ergebnis: `bereich.feld` und
   `bereich.feld.unterfeld` für einen Bereich, `quelle.feld` für ein Blatt. Die Menge kommt aus dem Katalog des Kerns, nicht aus
   einer festen Liste.
   Aufruf:  node tools/pro-katalog-schnitt-erheben.js --slug pro-de [--baum <Wurzel eines Stands>] [--ausgabe <datei.json>]
   Mit --baum wird der Stand in jenem Verzeichnis gemessen (etwa ein entpackter früherer Commit); ohne gilt dieser Baum.
   Benutzt von der Klassenprobe der Kreis-Verengung (Stand nachher) und gespeist in tests/fixtures/pro-katalog-vor-schema-106-*.json
   (Stand vorher). Der Kern wird über die Option htmlPfad des Test-Laders geöffnet; das Arbeitsverzeichnis wird danach entfernt. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function proKernLaden(baum, slug) {
  const wurzel = path.resolve(baum || path.join(__dirname, '..'));
  const { konfektionieren } = require(path.join(wurzel, 'tools', 'produkt-konfektionieren.js'));
  const VP = require(path.join(wurzel, 'tools', 'lib', 'vier-produkte.js'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-katalog-'));
  const p = VP.PRODUKTE.find((x) => x.slug === slug);
  if (!p) throw new Error('Produkt unbekannt: ' + slug);
  const r = konfektionieren({ ziel: path.join(tmp, slug), slug, modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModulDateien: VP.modulDateienFuer(p) });
  const ladePfad = path.join(wurzel, 'tests', 'load-kern.js');
  delete require.cache[require.resolve(ladePfad)];
  let V;
  try { V = require(ladePfad).ladeKern({ htmlPfad: path.join(r.ordner, 'vivodepot.html') }).V; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return V;
}
function katalogSchnitt(baum, slug, kern) {
  const V = kern || proKernLaden(baum, slug);
  const bereiche = V.bereicheAlle();
  const raus = {};
  for (const b of V.empfaengerBausteineAlle()) {
    const menge = new Set();
    if (b.bereich) {
      const be = bereiche.find((x) => x.id === b.bereich);
      for (const s of (be && be.sektionen) || []) for (const f of s.felder || []) {
        menge.add(b.bereich + '.' + f.id);
        for (const u of f.unterFelder || []) menge.add(b.bereich + '.' + f.id + '.' + u.id);
      }
    } else {
      for (const e of V.empfaengerBausteinTripel(b.id)) menge.add(e.quelle + '.' + e.feld);
    }
    raus[b.id] = Array.from(menge).sort();
  }
  return { slug, bausteine: raus };
}
module.exports = { katalogSchnitt, proKernLaden };

if (require.main === module) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
  const slug = arg('--slug');
  if (!slug) { console.error('Aufruf: --slug pro-de|pro-en [--baum <pfad>] [--ausgabe <datei>]'); process.exit(2); }
  const s = katalogSchnitt(arg('--baum'), slug);
  const text = JSON.stringify(s, null, 1) + '\n';
  if (arg('--ausgabe')) fs.writeFileSync(arg('--ausgabe'), text); else process.stdout.write(text);
}
