#!/usr/bin/env node
'use strict';
/* ═════════════════════════════════════════════════════════════════════════════
   zuordnungen-aus-kern.js — die Zuordnungen des Feldregisters aus den Abbildungstabellen des Kerns
   ─────────────────────────────────────────────────────────────────────────────
   Die Ausgabewege des Kerns (PID, XMeld/XÖV, ELM, FHIR, vCard) schreiben ein Depotfeld nach einer Abbildungstabelle
   (`*_MAPPING`). Was die Ausgabe dort tut, ist zugleich die Zuordnung des Feldes zu einem Standard. Dieses Werkzeug liest die
   Tabellen und schreibt je Angabe `register: [{ datensatz, ziel, grad, begruendung? }]` eine Zeile in bereiche/bezuege.json.
   Gebaut wird einmal an der Quelle: eine neue oder geänderte Tabellenzeile im Kern ändert die Registerzeile, nie umgekehrt.

   Seit 22.12.2026 stehen die Tabellen in Format-Modulen (tools/format-module/zuordnung-<kennung>-modul.json); gelesen werden sie
   weiter über den Kern (formatZuordnung). `konstante` ist der frühere Name und bleibt die Marke `quelle` der Registerzeilen.
   Welche Tabellen gelesen werden, steht in KERN_TABELLEN; der Bereich einer Zeile ist `sektor` der Zeile oder der Bereich der
   Tabelle, der Standard `datensatz` der Zeile oder der Standard der Tabelle. Vokabular und Fassung je Standard stehen in tools/feldregister-standards.json unter `kernZuordnung` — ein neuer
   Standard ist dort ein neuer Eintrag, der Kern bleibt unberührt. Ein Ziel `null` heißt: noch nicht zugeordnet, keine Zeile.

   Zeilen aus dem Kern tragen `quelle: "kern:<KONSTANTE>"`, Stufe „zu-pruefen“ und `vorgeschlagenVon` die Redaktion, bis die
   Redaktion sie bestätigt; eine bestätigte Zeile behält Stufe, Bestätigung und Datum, solange Ziel und Grad im Kern gleich bleiben.
   Die Begründung steht in bereiche/bezuege.json, nicht im Kern, und bleibt beim Neuerzeugen stehen (der Kern trägt die Struktur,
   der Satz ist Inhalt); eine Zeile ohne Bestand bekommt einen Satz aus Tabelle und Ziel.
   Handgeschriebene Zeilen (ohne `quelle`) bleiben unberührt; steht dieselbe Zuordnung schon von Hand da, entsteht keine zweite.

   Aufruf:
     node tools/zuordnungen-aus-kern.js            → schreibt bereiche/bezuege.json
     node tools/zuordnungen-aus-kern.js --check    → schreibt nichts, Exit 1, wenn die Tabelle vom Kern abweicht
   ═════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const BEZUEGE = path.join(REPO, 'bereiche', 'bezuege.json');
const KATALOG = path.join(REPO, 'bereiche', 'feldkatalog.json');
const STANDARDS = path.join(__dirname, 'feldregister-standards.json');
const QUELLEN = path.join(REPO, 'bereiche', 'bezuege-quellen.json');
const REDAKTION = 'vivodepot-redaktion';

const KERN_TABELLEN = Object.freeze([
  { konstante: 'VC_IDENTITAET_MAPPING', kennung: 'vc-identitaet', sektor: 'identity', datensatz: 'pid-eudi-wallet' },
  { konstante: 'XMELD_IDENTITAET_MAPPING', kennung: 'xmeld-identitaet', sektor: 'identity', datensatz: 'xmeld' },
  { konstante: 'XOEV_VERWALTUNG_MAPPING', kennung: 'xoev-verwaltung', sektor: 'administration' },
  { konstante: 'EDCI_BILDUNG_MAPPING', kennung: 'edci-bildung', sektor: 'education', datensatz: 'elm-europass' },
  { konstante: 'FHIR_IPS_MAPPING', kennung: 'fhir-ips', sektor: null },
  { konstante: 'VCARD_MAPPING', kennung: 'vcard', sektor: null },
]);

const WERT_SCHLUESSEL = Object.freeze(['wertart', 'codeliste', 'codes', 'code', 'wahr', 'mehrfach', 'ohneCode']);
const schluessel = (z) => [z.kennung, z.datensatz, z.ziel].join('\u0000');

/* Die Zeilen, die der Kern heute ergibt. `heute` (JJJJ-MM-TT) ist das Datum neuer Zeilen. */
function kernZeilen({ V, standards, kennungen, heute, quellen = null }) {
  const proStandard = new Map(standards.map((s) => [s.datensatz, s]));
  const pins = quellen ? new Map((quellen.quellen || []).map((q) => [q.datensatz, q.dateien || []])) : null;
  const raus = [];
  for (const t of KERN_TABELLEN) {
    const tabelle = V.formatZuordnung(t.kennung);
    if (!Array.isArray(tabelle)) throw new Error('zuordnungen-aus-kern: die Zuordnung ' + t.kennung + ' fehlt oder ist keine Liste.');
    for (const zeile of tabelle) {
      for (const r0 of zeile.register || []) {
        // Eine Tabelle, die nur einen Standard bedient, nennt ihn hier statt in jeder Kernzeile (datensatz der Tabelle).
        const r = r0.datensatz ? r0 : { ...r0, datensatz: t.datensatz };
        if (r.ziel === null || r.ziel === undefined) continue;
        const sektor = zeile.sektor || t.sektor;
        if (!sektor) throw new Error('zuordnungen-aus-kern: ' + t.konstante + ' ' + zeile.feld + ': kein Bereich.');
        const kennung = sektor + '.' + zeile.feld;
        if (!kennungen.has(kennung)) throw new Error('zuordnungen-aus-kern: ' + t.konstante + ': ' + kennung + ' steht nicht im Feldkatalog.');
        const std = proStandard.get(r.datensatz);
        if (!std) throw new Error('zuordnungen-aus-kern: ' + t.konstante + ' ' + kennung + ': Standard ' + r.datensatz + ' fehlt in feldregister-standards.json.');
        const kz = std.kernZuordnung;
        // Die Fassung gilt je Standard; wo der Standard sie je Baustein führt (FIM), trägt die Zeile im Kern sie selbst.
        const fassung = r.fassung || (kz && kz.fassung);
        if (!kz || !fassung) throw new Error('zuordnungen-aus-kern: ' + r.datensatz + ' hat keine kernZuordnung mit fassung in feldregister-standards.json, und die Zeile ' + kennung + ' trägt keine.');
        // FHIR: der Kern nennt den Elementpfad (Patient.name.given), die Quelle führt `<Ressource>#<Pfad>` (StructureDefinition).
        // ELM: der Kern nennt den Term als CURIE (elm:awardingBody), die Quelle führt die IRI; die Adresse steht im Standards-Modul
        // (iri.praefix, iri.basis), nicht im Kern.
        let ziel = kz.zielForm === 'fhir-ressource' ? String(r.ziel).split('.')[0] + '#' + r.ziel : String(r.ziel);
        if (kz.zielForm === 'curie') {
          const f = std.iri || {};
          if (!f.praefix || !f.basis || !ziel.startsWith(f.praefix + ':')) throw new Error('zuordnungen-aus-kern: ' + t.konstante + ' ' + kennung + ': ' + ziel + ' ist keine CURIE mit dem Präfix von ' + r.datensatz + ' (iri.praefix, iri.basis).');
          ziel = f.basis + ziel.slice(f.praefix.length + 1);
        }
        // FIM: der Freigabestatus steht in der gepinnten Quelle (bereiche/bezuege-quellen.json), nicht im Kern.
        const pin = !kz.vokabular && pins ? ((pins.get(r.datensatz) || []).find((d) => d.kennung === ziel && String(d.fassung) === String(fassung))) : null;
        const status = r.status || (pin && pin.freigabestatus) || undefined;
        raus.push({
          kennung, datensatz: r.datensatz, ziel,
          ...(kz.vokabular ? { vokabular: kz.vokabular } : {}),
          fassung, grad: r.grad, stufe: 'zu-pruefen',
          // FIM-Zeilen tragen Name und Freigabestatus des Bausteins wie die Handzeilen (Beleg in der gepinnten Datei) und, wo
          // das Depotfeld eine Auswahl ist, den Weg zum Code (tools/fim-bezuege-region.js, WERT_SCHLUESSEL).
          ...(r.name ? { name: r.name } : {}), ...(status ? { status } : {}),
          ...Object.fromEntries(WERT_SCHLUESSEL.filter((k) => r[k] !== undefined).map((k) => [k, r[k]])),
          // Eine neue Zeile trägt ihre Begründung (tools/zuordnungen-pruefen.js, Pflicht nach dem Stichtag des Bestands). Der Satz steht in
          // bereiche/bezuege.json, nicht im Kern (Inhalt gehört nicht ins Gerüst); zusammenfuehren() behält ihn. Ohne Bestandszeile gilt dieser Satz.
          begruendung: r.begruendung || ('Der Kern schreibt das Feld bei der Ausgabe nach ' + r.datensatz + ' in ' + r.ziel + (zeile.teil ? ' (' + zeile.teil + ')' : '') + ' (' + t.konstante + ').'),
          vorgeschlagenVon: REDAKTION, bestaetigtVon: '', datum: heute,
          quelle: 'kern:' + t.konstante,
        });
      }
    }
  }
  return raus;
}

/* Bestand + Kern → neue Tabelle. Handzeilen bleiben; Kernzeilen werden ersetzt, behalten aber Stufe, Bestätigung und Datum,
   solange Ziel, Grad und Fassung gleich sind. */
function zusammenfuehren(bestand, neu) {
  const hand = bestand.filter((z) => !z.quelle);
  const handSchluessel = new Set(hand.map(schluessel));
  const alt = new Map(bestand.filter((z) => z.quelle).map((z) => [schluessel(z), z]));
  const gesehen = new Set();
  const kern = [];
  for (const z of neu) {
    const k = schluessel(z);
    if (handSchluessel.has(k) || gesehen.has(k)) continue;
    gesehen.add(k);
    const a = alt.get(k);
    // Die Begründung ist redaktioneller Inhalt der Registerzeile: eine bestehende bleibt, auch wenn Grad oder Fassung wechseln.
    const begruendung = (a && a.begruendung) || z.begruendung;
    if (a && a.grad === z.grad && a.fassung === z.fassung) {
      kern.push({ ...z, stufe: a.stufe, bestaetigtVon: a.bestaetigtVon, ...(a.bestaetigtAm ? { bestaetigtAm: a.bestaetigtAm } : {}),
        datum: a.datum, begruendung });
    } else kern.push({ ...z, begruendung });
  }
  kern.sort((x, y) => (schluessel(x) < schluessel(y) ? -1 : schluessel(x) > schluessel(y) ? 1 : 0));
  return [...hand, ...kern];
}

function erzeugen({ V, bezuege, standards, katalog, heute, quellen = null }) {
  const kennungen = new Set((katalog.felder || katalog).map((f) => f.kennung));
  const neu = kernZeilen({ V, standards: standards.standards, kennungen, heute, quellen });
  return { ...bezuege, zeilen: zusammenfuehren(bezuege.zeilen || [], neu) };
}

module.exports = { KERN_TABELLEN, kernZeilen, zusammenfuehren, erzeugen };

if (require.main === module) {
  const { V } = require('../tests/load-kern.js').ladeKern();
  const lesen = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  // Die vollen Bezüge: bereiche/bezuege.json und das Modul der Vorlagenfelder (18.12.2026, tools/lib/feldkatalog-voll.js).
  const FV = require('./lib/feldkatalog-voll.js');
  const bezuege = FV.bezuegeVoll(REPO);
  const heute = new Date().toISOString().slice(0, 10);
  const aus = erzeugen({ V, bezuege, standards: lesen(STANDARDS), katalog: require('./lib/feldkatalog-voll.js').feldkatalogVoll(REPO), heute, quellen: lesen(QUELLEN) });
  // Für --check zählt das Datum neuer Zeilen nicht: sonst wäre jede Prüfung an einem anderen Tag rot.
  const ohneNeuesDatum = (t) => JSON.stringify(t.zeilen.map((z) => (z.quelle ? { ...z, datum: '' } : z)));
  if (process.argv.includes('--check')) {
    // Je Teil verglichen: die Reihenfolge der Zeilen bleibt in jedem Teil die der erzeugten Tabelle.
    const t = FV.bezuegeTeilen(aus, REPO);
    const modulDatei = path.join(REPO, FV.BEZUEGE_MODUL_REL);
    const modulIst = fs.existsSync(modulDatei) ? lesen(modulDatei) : { zeilen: [] };
    if (ohneNeuesDatum(t.oeffentlich) !== ohneNeuesDatum(lesen(BEZUEGE)) || ohneNeuesDatum(t.modul || { zeilen: [] }) !== ohneNeuesDatum(modulIst)) {
      console.error('zuordnungen-aus-kern: bereiche/bezuege.json weicht von den Abbildungstabellen des Kerns ab — node tools/zuordnungen-aus-kern.js');
      process.exit(1);
    }
    console.log('zuordnungen-aus-kern: kein Drift (' + aus.zeilen.filter((z) => z.quelle).length + ' Zeilen aus dem Kern).');
  } else {
    FV.bezuegeSchreiben(aus, REPO);
    console.log('zuordnungen-aus-kern: ' + aus.zeilen.filter((z) => z.quelle).length + ' Zeilen aus dem Kern geschrieben.');
  }
}
