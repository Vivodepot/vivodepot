#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   fim-bezuege-region.js — das Inhalts-Modul der FIM-Bezüge, erzeugt aus bereiche/bezuege.json (U2-ADR-456, 30.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   EINE Quelle: die Zeilen `datensatz: "fim-baukasten"` in bereiche/bezuege.json (geprüft von tools/bezuege-erheben.js gegen die
   gepinnten XDF-Fassungen). Dieselben Zeilen stehen im Inhalts-Modul tools/inhalt-module/fim-bezuege…; der Produktbau setzt es ein, und das
   Format-Modul fim-json nennt es (`tabelle`). Der Kern kennt die Tabelle nicht. Das Modul schreibt NUR dieses Werkzeug; die Probe hält es
   gleich der Tabelle.

   Was in das Modul kommt: Kennung, FIM-Kennung, Fassung, Freigabestatus als Code der FIM-Codeliste (kein Text — der Kern trägt
   keine Sätze), fest ja/nein, Grad, Name. Der Name ist der Name des Bausteins in der gepinnten Fassung
   (tools/bezuege-erheben.js hält ihn gleich der Quelle).

   Aufruf:
     node tools/fim-bezuege-region.js              prüft: Modul == Tabelle (Exit 1 bei Abweichung)
     node tools/fim-bezuege-region.js --schreiben  schreibt das Modul neu
     [--modul <pfad>] [--tabelle <pfad>] [--lock <pfad>]
   Probe: tests/fim-bezuege.test.js
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { modulText, modulPfad, modulStand } = require('./lib/inhalt-modul-text.js');
const { nichtFest, freigabestatusCode } = require('./bezuege-erheben.js');

const REPO = path.join(__dirname, '..');
const DATENSATZ = 'fim-baukasten';
/* Wie der Kern den Wert schreibt (alles Daten, kein Text):
   codes      Optionswert → Code der Liste `codeliste`; ohne Code für den gewählten Wert entfällt der Eintrag, außer mit
   ohneCode   "wert": dann geht der Optionswert selbst hinaus, ohne Codeliste und mit wertHerkunft optionswert-ohne-code
   mehrfach   true: eine Mehrfachauswahl wird zur Liste von Codes (die FIM-Gruppe wiederholt sich); sonst entfällt sie bei mehr als einem Wert
   wertart    "bool" (true, wenn der Optionswert in `wahr` steht) · "zahl" (der Optionswert als Zahl) · "vorhanden" (eine nicht leere Liste → `code`) */
const WERT_SCHLUESSEL = ['wertart', 'codeliste', 'codes', 'code', 'wahr', 'mehrfach', 'ohneCode'];

function zeilenAusTabelle(tabelle, lock) {
  const freigabe = !!(tabelle.fimNamenFreigabe && tabelle.fimNamenFreigabe.beleg);
  const quelle = (lock.quellen || []).find((q) => q.datensatz === DATENSATZ);
  const zeilen = (tabelle.zeilen || []).filter((z) => z.datensatz === DATENSATZ).map((z) => {
    const r = {
      kennung: z.kennung, id: z.ziel, fassung: String(z.fassung), freigabestatus: freigabestatusCode(z.status), fest: !nichtFest(z.status),
      grad: z.grad, name: (freigabe && z.name) ? String(z.name) : null,
    };
    // Der Wert als Code statt als Beschriftung (Befund FIM-WERT-SPRACHABHAENGIG): nur Codes und Listen-URI, kein Satz.
    for (const k of WERT_SCHLUESSEL) if (z[k] !== undefined) r[k] = z[k];
    return r;
  });
  zeilen.sort((a, b) => a.kennung.localeCompare(b.kennung) || a.id.localeCompare(b.id));
  return { stand: quelle ? String(quelle.fassung) : null, zeilen };
}

function modulAusTabelle({ stand, zeilen }) {
  return modulText({ inhalt: 'fim-bezuege', name: 'FIM_BEZUEGE', eintraege: { stand, zeilen } });
}

function lesen(argv) {
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : d; };
  const tabelle = JSON.parse(fs.readFileSync(opt('--tabelle', path.join(REPO, 'bereiche', 'bezuege.json')), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(opt('--lock', path.join(REPO, 'bereiche', 'bezuege-quellen.json')), 'utf8'));
  const modul = opt('--modul', modulPfad(path.join(__dirname, 'inhalt-module'), 'fim-bezuege'));
  return { tabelle, lock, modul };
}

module.exports = { DATENSATZ, WERT_SCHLUESSEL, zeilenAusTabelle, modulAusTabelle };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const { tabelle, lock, modul } = lesen(argv);
  const sollModul = modulAusTabelle(zeilenAusTabelle(tabelle, lock));
  if (argv.includes('--schreiben')) {
    if (modulStand(modul) !== sollModul) fs.writeFileSync(modul, sollModul);
    console.log('[fim-bezuege-region] geschrieben: ' + zeilenAusTabelle(tabelle, lock).zeilen.length + ' Zeilen');
  } else if (modulStand(modul) !== sollModul) {
    console.error('[fim-bezuege-region] ABWEICHUNG: Modul ≠ bereiche/bezuege.json — node tools/fim-bezuege-region.js --schreiben');
    process.exit(1);
  } else {
    console.log('[fim-bezuege-region] stimmig');
  }
}
