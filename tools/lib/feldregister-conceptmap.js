'use strict';
/* ════════════════════════════════════════════════════════════════════════
   feldregister-conceptmap.js — die Zuordnungen des Feldregisters als FHIR ConceptMap, R5 und R4
   ────────────────────────────────────────────────────────────────────────
   Eine Quelle, erzeugte Ausgaben: dieselben veröffentlichten Zeilen wie SSSOM und JSON-LD (ausgabeZeilen in
   tools/lib/feldregister-sssom.js, Ziel als IRI über tools/lib/feldregister-iri.js), je Zieldatensatz eine ConceptMap
   R5 (FHIR 5.0.0) und eine R4 (FHIR 4.0.1), weil viele Werkzeuge R4 lesen. Abgelehnte Zeilen stehen nur in der SSSOM-Tabelle
   (dort verneint), wie im JSON-LD nicht hier.

   DIE RICHTUNG KOMMT AUS DEM SKOS-BEZUG, NICHT AUS DEM GRAD. Der Bezug der Zeile (adressen.SKOS_BEZUG) liest von der Quelle (dem
   Depotfeld) zum Ziel: „Feld skos:broadMatch Ziel“ heißt, das Ziel ist weiter. R5 liest die Beziehung ebenso von der Quelle her
   (source-is-narrower-than-target), R4 liest die Gleichwertigkeit vom Ziel her (wider: das Ziel ist weiter).
     skos:exactMatch   R5 equivalent                      R4 equivalent
     skos:closeMatch   R5 related-to                      R4 inexact
     skos:broadMatch   R5 source-is-narrower-than-target  R4 wider
     skos:narrowMatch  R5 source-is-broader-than-target   R4 narrower
   Eine Herleitung, keine HL7-Normtabelle; der SKOS-Bezug steht je Ziel im Kommentar, damit nichts verloren geht.

   Quelle der Konzepte ist die feste Adresse des Feldes (https://register.vivodepot.de/feld/<kennung>), Ziel die IRI der Gegenseite.
   Weder Quelle noch Ziel sind ein FHIR-CodeSystem; group.source und group.target bleiben darum leer, die Bereiche nennen
   sourceScopeUri und targetScopeUri (R5) bzw. sourceUri und targetUri (R4).
   ════════════════════════════════════════════════════════════════════════ */
const adressen = require('./feldregister-adressen.js');
const sssom = require('./feldregister-sssom.js');
const iriForm = require('./feldregister-iri.js');

// Flach neben den anderen Dateien, ohne Unterordner: die Fassung fassung/<datum>/ bleibt eine Ebene; eine veröffentlichte Fassung bleibt flach.
const PRAEFIX = 'conceptmap-';
const REGISTER_BASIS = 'https://register.vivodepot.de/';
const FASSUNGEN = Object.freeze({ r5: '5.0.0', r4: '4.0.1' });
const BEZIEHUNG = Object.freeze({
  'skos:exactMatch': { r5: 'equivalent', r4: 'equivalent' },
  'skos:closeMatch': { r5: 'related-to', r4: 'inexact' },
  'skos:broadMatch': { r5: 'source-is-narrower-than-target', r4: 'wider' },
  'skos:narrowMatch': { r5: 'source-is-broader-than-target', r4: 'narrower' },
});

const dateiName = (datensatz, art) => PRAEFIX + datensatz + '-' + art + '.json';

/** Je Datensatz die Elemente: Quelle = Feldadresse, Ziele = IRI mit Bezug und Fassung. Sortiert, damit die Ausgabe stabil ist. */
function gruppen(alleZeilen, veroeffentlicht) {
  const je = new Map();
  for (const z of sssom.ausgabeZeilen(alleZeilen, veroeffentlicht)) {
    if (z.stufe === 'abgelehnt') continue;
    const bezug = adressen.SKOS_BEZUG[z.grad];
    if (!BEZIEHUNG[bezug]) throw new Error('feldregister-conceptmap: Grad ' + z.grad + ' (' + z.kennung + ') ohne Beziehung');
    const d = je.get(z.datensatz) || new Map();
    je.set(z.datensatz, d);
    const quelle = adressen.adresse(z.kennung);
    const liste = d.get(quelle) || [];
    d.set(quelle, liste);
    liste.push({ ziel: iriForm.zielIri(z), bezug, fassung: z.fassung ? String(z.fassung) : '' });
  }
  return [...je.keys()].sort().map((datensatz) => ({
    datensatz,
    elemente: [...je.get(datensatz).keys()].sort().map((quelle) => ({
      quelle, ziele: je.get(datensatz).get(quelle).sort((a, b) => (a.ziel + a.bezug < b.ziel + b.bezug ? -1 : 1)),
    })),
  }));
}

function kommentar(t) { return t.bezug + (t.fassung ? '; Fassung ' + t.fassung : ''); }

function conceptMap(g, art, { fassung, standard }) {
  const r5 = art === 'r5';
  const name = 'VivodepotFeldregister' + g.datensatz.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
  const kopf = {
    resourceType: 'ConceptMap',
    id: 'vivodepot-feldregister-' + g.datensatz,
    url: REGISTER_BASIS + dateiName(g.datensatz, art),
    version: String(fassung.kern),
    name,
    title: 'Vivodepot-Feldregister → ' + ((standard && standard.name && standard.name.de) || g.datensatz),
    status: 'active',
    experimental: false,
    date: fassung.datum,
    publisher: adressen.HERAUSGEBER,
    copyright: adressen.LIZENZ.spdx + ' ' + adressen.LIZENZ.url,
  };
  const quelleBereich = REGISTER_BASIS + adressen.ORDNER + '/';
  const zielBereich = (standard && standard.quelle) || undefined;
  if (r5) { kopf.sourceScopeUri = quelleBereich; if (zielBereich) kopf.targetScopeUri = zielBereich; }
  else { kopf.sourceUri = quelleBereich; if (zielBereich) kopf.targetUri = zielBereich; }
  kopf.group = [{
    element: g.elemente.map((e) => ({
      code: e.quelle,
      target: e.ziele.map((t) => (r5
        ? { code: t.ziel, relationship: BEZIEHUNG[t.bezug].r5, comment: kommentar(t) }
        : { code: t.ziel, equivalence: BEZIEHUNG[t.bezug].r4, comment: kommentar(t) })),
    })),
  }];
  return kopf;
}

/** Alle ConceptMaps: [[dateiname, text], …], je veröffentlichtem Datensatz mit Zeilen eine R5 und eine R4. */
function conceptMapDateien(alleZeilen, { fassung, veroeffentlicht, standards = [] }) {
  const proStandard = new Map(standards.map((s) => [s.datensatz, s]));
  const raus = [];
  for (const g of gruppen(alleZeilen, veroeffentlicht)) {
    for (const art of ['r5', 'r4']) {
      raus.push([dateiName(g.datensatz, art), JSON.stringify(conceptMap(g, art, { fassung, standard: proStandard.get(g.datensatz) }), null, 2) + '\n']);
    }
  }
  return raus;
}

module.exports = { PRAEFIX, FASSUNGEN, BEZIEHUNG, dateiName, gruppen, conceptMap, conceptMapDateien };
