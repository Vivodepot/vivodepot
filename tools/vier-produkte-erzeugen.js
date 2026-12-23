#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   vier-produkte-erzeugen.js — erzeugt VD Privat DE/EN und VD Pro DE/EN,
   jedes einzeln im Browser aufmachbar (Auftrag, 07.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   "Bau jetzt die vier Produkte. Nicht vorbereiten — erzeugen." Nutzt
   tools/produkt-konfektionieren.js (der Weg) mit der Zusammensetzung aus
   tools/lib/vier-produkte.js (der Inhalt, entschieden). Prüft
   danach Wächter 1 (Gerüst byte-gleich) und Wächter 2 (genau EIN Sprachmodul je
   Produkt — seit S8, U2-ADR-428, ist Deutsch ein Sprachmodul wie Englisch).

   EXIT-CODE (21.09.2026): schlägt ein Wächter an, endet der Lauf mit 1. Bis dahin druckte
   dieses Werkzeug „✗" und endete mit 0 — nach S8 stand dort für privat-de und pro-de
   „erwartet 0", und niemand erfuhr es, weil nichts danach fragte. Gebunden ist es durch
   tests/erzeuger-exit-bindung.test.js (fährt den Prozess) — ohne eigenen Hook.

   GESTRICHEN, NICHT REPARIERT (08.09.2026, Fund, nach e2s Einbacken
   cdb84407/a10fa882): der frühere, hier informative Wächter 3 ("deutsche
   Zeilen im englischen Produkt") las die Begleitdatei
   `<ordner>/privat-en/textsatz-en-modul.json` — die gibt es seit dem Einbacken
   nicht mehr, das Modul steckt als Nutzlast in vivodepot.html. Kein Reparieren
   auf den neuen Ort, weil U2-ADR-369 die scharfe Abnahme längst woanders
   verankert: die Deutsch-Leck-Prüfung (U2-ADR-369) prüft dieselbe Zahl gegen
   eine benannte Erlaubnisliste (nicht nur informativ) UND liest die
   Quelldateien direkt (nie den Bau-Output) — zwei Implementierungen derselben
   Messung wären eine Drift-Quelle, keine zweite Absicherung. Dieses Werkzeug
   hängt nicht in `hooks/pre-push` oder `package.json` (geprüft: kein
   Aufrufer außer `node tools/vier-produkte-erzeugen.js` von Hand) — der Fund
   blockierte keinen Push, nur den manuellen CLI-Lauf.

   Aufruf:
     node tools/vier-produkte-erzeugen.js [--ziel <ordner>] [--wie-ausgeliefert]
     (Standard-Ziel: produkte/, gitignored)
     --wie-ausgeliefert: mit Service Worker und sw.js daneben, byte-gleich mit dem, was der Shop ausliefert — damit
     lässt sich die Prüfsumme je Fassung aus SECURITY.md nachrechnen (29.09.2026). Dazu die Lese-App neben den Produkten,
     gefertigt wie das Register sie ausliefert (tools/lib/lese-fertigen.js, Karte 808).
     Ohne Rezept der Lese-App im Stand (öffentlicher Zuschnitt) wird sie nicht gebaut, und die Ausgabe sagt das.
     --mit-testflaeche: die Testfassung (U2-ADR-494, window.__vdOeffentlich für Proben und Messwerkzeuge); NICHT das ausgelieferte
     Produkt. Für Werkzeuge, die die Produkte im Browser über die Test-Fläche bedienen. Unverwechselbar: Standard-Ziel
     produkte-testfassung/, je Produkt der Ordner <slug>-testfassung/, und ein Kopfvermerk in der Datei, an dem jeder
     Auslieferungsweg sie verweigert (testflaecheVerweigern).
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { konfektionieren, gerüstByteGleich } = require('./produkt-konfektionieren.js');
const { PRODUKTE, modulDateienFuer } = require('./lib/vier-produkte.js');

const REPO = path.join(__dirname, '..');

// Wächter 2, rein: je Produkt genau EIN Sprachmodul (Deutsch wie Englisch, das Gerüst trägt keinen Satz).
const ERWARTETE_SPRACHMODUL_DATEIEN = 1;
function sprachmodulUrteil(slug, unsignierteModule) {
  const anzahl = unsignierteModule.filter((d) => d.startsWith('textsatz-')).length;
  return { slug, anzahl, erwartet: ERWARTETE_SPRACHMODUL_DATEIEN, ok: anzahl === ERWARTETE_SPRACHMODUL_DATEIEN };
}
function exitCodeFuer(ergebnis) { return ergebnis && ergebnis.ok === true ? 0 : 1; }

function main() {
  const argv = process.argv.slice(2);
  const argWert = (name) => { const i = argv.indexOf(name); return (i >= 0 && argv[i + 1]) ? argv[i + 1] : null; };
  const wieAusgeliefert = argv.includes('--wie-ausgeliefert');
  const mitTestflaeche = argv.includes('--mit-testflaeche');
  const ziel = path.resolve(argWert('--ziel') || path.join(REPO, mitTestflaeche ? 'produkte-testfassung' : 'produkte'));
  if (wieAusgeliefert && mitTestflaeche) throw new Error('--wie-ausgeliefert und --mit-testflaeche schließen sich aus.');

  const { ladeIssuer } = require(path.join(REPO, 'tests', 'load-issuer.js'));
  const ISSUER = ladeIssuer().V;

  const ergebnisse = {};
  const uebersprungen = [];
  for (const p of PRODUKTE) {
    let unsignierteModulDateien;
    try { unsignierteModulDateien = modulDateienFuer(p); } catch (e) {
      // Im öffentlichen Zuschnitt fehlen die Vorlagen der zweiten Schicht und haben kein erfundenes Gegenstück: dieses Produkt gehört nicht dazu.
      // Im Kanon wirft die Auflösung anders (kein Code) und der Bau bricht ab — ein fehlendes Produkt wird dort nie stillschweigend übersprungen.
      if (e && e.code === 'VORLAGE_NICHT_OEFFENTLICH') { uebersprungen.push(p.slug); process.stdout.write('übersprungen: ' + p.slug + ' — ' + e.message + '\n'); continue; }
      throw e;
    }
    // Befund PRO-ASSISTENT-ZIEL-OHNE-BEREICH (07.10.2026): jeder Verweis des Produkts löst auf, sonst bricht der Bau ab.
    require('./lib/produkt-verweise-pruefen.js').produktVerweiseSichern(p.slug, unsignierteModulDateien.map((f) => ({
      roh: JSON.parse(fs.readFileSync(f, 'utf8')), basisname: path.basename(f) })));
    ergebnisse[p.slug] = konfektionieren({
      ziel, slug: p.slug, modulauswahl: [],
      vorDepotKonfigurationInhaltFn: ISSUER.vorDepotKonfigurationDateiInhalt,
      unsignierteModulDateien,
      wieAusgeliefert,
      mitTestflaeche,
    });
    if (mitTestflaeche) {
      // Unverwechselbar machen: Ordner <slug>-testfassung, Kopfvermerk direkt nach dem Doctype.
      const { TESTFASSUNG_VERMERK } = require('./lib/produkt-text-erzeugen.js');
      const neu = ergebnisse[p.slug].ordner + '-testfassung';
      fs.rmSync(neu, { recursive: true, force: true });
      fs.renameSync(ergebnisse[p.slug].ordner, neu);
      const datei = path.join(neu, 'vivodepot.html');
      const text = fs.readFileSync(datei, 'utf8');
      fs.writeFileSync(datei, text.replace(/^(<!DOCTYPE html>\n)/i, '$1' + TESTFASSUNG_VERMERK + '\n'), 'utf8');
      ergebnisse[p.slug].ordner = neu;
    }
    process.stdout.write('erzeugt: ' + p.slug + ' — ' + ergebnisse[p.slug].ordner + '\n');
    process.stdout.write('  Module: ' + (ergebnisse[p.slug].unsignierteModule.join(', ') || '(keins — nativer Rückfall)') + '\n');
    // U2-ADR-507 (Nachtrag 29.10.2026): ein Instrument ohne Bauplan baut, trägt aber keine Schritte — gemeldet, nicht verschwiegen.
    if ((ergebnisse[p.slug].bauplanOffen || []).length) process.stdout.write('  Bauplan offen (keine Schritte): ' + ergebnisse[p.slug].bauplanOffen.join(', ') + '\n');
  }

  if (wieAusgeliefert) {
    const L = require('./lib/lese-fertigen.js');
    if (L.leseRezeptLesen(path.join(REPO, 'tools'))) {
      const ziel1 = path.join(ziel, L.LESEN_DATEI);
      fs.writeFileSync(ziel1, L.leseGefertigtLesen(path.join(REPO, L.LESEN_DATEI), { pflicht: true }));
      process.stdout.write('erzeugt: Lese-App — ' + ziel1 + '\n');
    } else process.stdout.write('übersprungen: Lese-App — kein Rezept der Lese-App im Stand\n');
  }

  process.stdout.write('\n── Wächter 1: Gerüst byte-gleich über alle vier ──\n');
  const gebaut = PRODUKTE.filter((p) => ergebnisse[p.slug]);
  const slugs = gebaut.map((p) => p.slug);
  let gerüstOk = true;
  for (let i = 0; i < slugs.length; i++) {
    for (let j = i + 1; j < slugs.length; j++) {
      const w = gerüstByteGleich(ergebnisse[slugs[i]].ordner, ergebnisse[slugs[j]].ordner);
      if (!w.gleich) { gerüstOk = false; process.stdout.write('  ✗ ' + slugs[i] + ' vs ' + slugs[j] + ': ' + w.abweichungen.join(',') + '\n'); }
    }
  }
  process.stdout.write(gerüstOk ? '  ✓ alle ' + (slugs.length === 4 ? 'sechs' : slugs.length * (slugs.length - 1) / 2) + ' Paare byte-gleich\n' : '  ROT — s. o.\n');

  process.stdout.write('\n── Wächter 2: je Produkt genau ein Sprachmodul ──\n');
  const urteile = gebaut.map((p) => sprachmodulUrteil(p.slug, ergebnisse[p.slug].unsignierteModule));
  for (const u of urteile) {
    process.stdout.write('  ' + (u.ok ? '✓' : '✗') + ' ' + u.slug + ': ' + u.anzahl + ' Sprachmodul-Datei(en) (erwartet ' + u.erwartet + ')\n');
  }

  process.stdout.write('\nDeutsch-Leck im EN-Produkt: die Deutsch-Leck-Prüfung (die scharfe Abnahme, U2-ADR-369).\n');
  const ok = gerüstOk && urteile.every((u) => u.ok);
  const zahl = gebaut.length + (uebersprungen.length ? ' von ' + PRODUKTE.length : '');
  process.stdout.write('\nErgebnis: ' + (ok ? zahl + ' Produkte erzeugt unter ' + ziel : 'ROT — ' + zahl + ' Produkte erzeugt unter ' + ziel + ', aber ein Wächter hat angeschlagen (Exit 1)') + '\n');
  return { ok };
}

if (require.main === module) process.exitCode = exitCodeFuer(main());
module.exports = { main, sprachmodulUrteil, exitCodeFuer };
