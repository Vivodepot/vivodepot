'use strict';
/* ════════════════════════════════════════════════════════════════════════
   feldregister-iri.js — das Ziel einer Zuordnung als IRI (04.12.2026)
   ────────────────────────────────────────────────────────────────────────
   bereiche/bezuege.json führt das Ziel so, wie die gepinnte Quelle es nennt (Claim-Name, XSD-Pfad, FHIR-Element, vCard-Eigenschaft,
   FIM-Kennung); tools/zuordnungen-pruefen.js prüft es gegen diese Datei. SKOS und SSSOM brauchen eine IRI. Die Form je Standard steht
   im Standards-Modul (tools/feldregister-standards.json, `iri`), nicht im Kern und nicht hier:
     vorlage    die IRI mit Platzhaltern {ziel} (das ganze Ziel), {vor}/{nach} (vor bzw. nach dem ersten „#“) und {fassung}
     abbildung  optional: Ziel oder {vor} → Name in der Gegenseite (etwa vCard-Eigenschaft → Term der W3C vCard Ontology,
                FHIR-Profilname → id der StructureDefinition); mit `abbildungPflicht` bricht ein Ziel ohne Eintrag ab
     praefix, basis   CURIE-Präfix und seine Adresse für die SSSOM-Tabelle (curie_map)
   Ein Ziel, das schon eine IRI ist (http, https, urn), bleibt, wie es ist. Ein Standard ohne IRI-Form bricht den Bau ab.
   Eine zweite Form für Kennungen mit Fassung (FIM): `zielVorlage` je Anfangsbuchstabe der Kennung { praefix, iri } mit {kennung} und
   {fassung}; Quelle der Form in `zielVorlageQuelle`. Ohne Fassung oder bei fremdem Buchstaben bricht der Bau ab. Beide Formen leben
   nur hier; tools/lib/feldregister-sssom.js und der Register-Bau rufen diese Stelle.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const STANDARDS_PFAD = path.join(__dirname, '..', 'feldregister-standards.json');
const IST_IRI = /^(?:https?|urn):/;

function standardsLesen(pfad = STANDARDS_PFAD) {
  return JSON.parse(fs.readFileSync(pfad, 'utf8')).standards;
}

/** Zeile { datensatz, ziel, fassung } → IRI des Ziels. */
function zielIri(z, standards = standardsLesen()) {
  const ziel = String(z.ziel);
  if (IST_IRI.test(ziel)) return ziel;
  const s = standards.find((x) => x.datensatz === z.datensatz);
  if (s && s.zielVorlage) {
    const form = s.zielVorlage[ziel.charAt(0)];
    if (!form) throw new Error('feldregister-iri: keine Ziel-Vorlage für ' + z.datensatz + ' ' + ziel + ' (' + z.kennung + ')');
    if (!z.fassung) throw new Error('feldregister-iri: Ziel ohne Fassung: ' + z.datensatz + ' ' + ziel + ' (' + z.kennung + ')');
    return form.iri.replace('{kennung}', ziel).replace('{fassung}', String(z.fassung));
  }
  const f = s && s.iri;
  if (!f || !f.vorlage) throw new Error('feldregister-iri: ' + z.datensatz + ' hat keine IRI-Form (tools/feldregister-standards.json, iri) — Ziel ' + ziel);
  const i = ziel.indexOf('#');
  const vor = i < 0 ? ziel : ziel.slice(0, i);
  const nach = i < 0 ? '' : ziel.slice(i + 1);
  const ab = f.abbildung || {};
  const hat = (k) => Object.prototype.hasOwnProperty.call(ab, k);
  if (f.abbildungPflicht && !hat(ziel) && !hat(vor)) throw new Error('feldregister-iri: ' + z.datensatz + ': für ' + ziel + ' steht keine Abbildung in der IRI-Form');
  const werte = { ziel: hat(ziel) ? ab[ziel] : ziel, vor: hat(vor) ? ab[vor] : vor, nach, fassung: String(z.fassung || '') };
  const iri = f.vorlage.replace(/\{(ziel|vor|nach|fassung)\}/g, (_, k) => werte[k]);
  if (!IST_IRI.test(iri)) throw new Error('feldregister-iri: ' + z.datensatz + ': die Vorlage ergibt keine IRI (' + iri + ')');
  return iri;
}

/** CURIE-Präfixe der Standards: { praefix: basis }. */
function praefixe(standards = standardsLesen()) {
  const aus = {};
  const dazu = (praefix, basis) => {
    if (aus[praefix] && aus[praefix] !== basis) throw new Error('feldregister-iri: Präfix ' + praefix + ' zweimal mit verschiedener Adresse');
    aus[praefix] = basis;
  };
  for (const s of standards) {
    if (s.iri && s.iri.praefix) dazu(s.iri.praefix, s.iri.basis);
    // Vorlage: die Adresse bis vor {kennung}.
    for (const f of Object.values(s.zielVorlage || {})) dazu(f.praefix, f.iri.slice(0, f.iri.indexOf('{kennung}')));
  }
  return aus;
}

module.exports = { IST_IRI, standardsLesen, zielIri, praefixe };
