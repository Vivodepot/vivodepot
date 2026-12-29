
// uuid-v4 aus crypto.getRandomValues (Kern-Code, kein Krypto-Block-Eingriff).
function uuidV4() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;   // Version 4
  b[8] = (b[8] & 0x3f) | 0x80;   // Variante 10xx
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
/* Die aktuelle Schema-Version an EINER Stelle. Vorher stand die Zahl als Literal in
   `leeresDepot()`, in der letzten Migrationsstufe und in 25 Tests — bei jedem Bump 27
   Stellen, und wer eine vergisst, bekommt kein Fehlersignal, sondern eine stille
   Abweichung. Tests, die „die aktuelle Version" meinen, lesen ab jetzt diese Konstante;
   wer eine BESTIMMTE historische Stufe meint, schreibt weiterhin die Zahl hin — das
   sind zwei verschiedene Aussagen und sollen verschieden aussehen. */
const SCHEMA_VERSION_AKTUELL = 117;   // 117: an entry of provisionInstruments can carry further details and finance has a list of medical invoices, both by the template, changes no value; a precaution, an older core drops the details only in its dialog for an entry; 116: a text field of the template becomes a list and an entry can carry a further detail, both named by the template, changes no value itself; 115: entries that earlier stages kept out of sight stand once in the note of the person; 114: ein Feld zieht zwischen bestehenden Bereichen um, Kreise sehen genau die Stelle; 113: health.vaccinations bekommt die Unterfelder targetDisease, lotNumber, manufacturer und performer (Impfpass), ändert keinen Wert; 112: ein Medikament kann status und statusReason am Chip tragen (Unterangaben aus dem Template), ein Stempel der Urheberschaft die Namen der geänderten Angaben (aenderung), additiv; 111: health.vaccinations wird Liste (vaccine, date, doseNumber), der Text wird Zeile 1; 110: Register data.messwerte[] für die Messreihe eines Geräts (Geräte-Import, Bauplan M1), legt nur die leere Liste an; 109: Diagnosen und Allergien können status, certainty und startDate am Chip tragen (Unterangaben aus dem Template), additiv; 108: optionales Chip-Feld strength an der laufenden Medikation (Stärke in der Medikamentenliste); 107: der Bereich assets ist aufgelöst, seine Felder ziehen nach housing, finance und education (Feld-Umzug, U2-ADR-517); 106: Pro teilt den Bereich Betrieb in eigene Bereiche, fünf Firmenangaben ziehen aus der Vertretung nach identity (Feld-Umzug, Bereichsgerüst v2); 105: Register data.dokumentOrte (Bauplan Dokumente L1, Weg A; Stufe 105 vom 30.11.2026); 104: jeder Chip eines codeListe-Felds trägt eine id (Herkunft je Chip); 103: Register posteingang[] für eingelesene Dateien, die noch keinem Bereich zugeordnet sind (U-3b, U2-ADR-529); 102: optionales Feld abgelehntAm an einer Anfrage (Zustand „abgelehnt“, U-9); 101: optionales Feld notfallKarte.auswahl (U-7, was auf der Karte steht); 100: optionales Feld freigaben am Empfängerkreis (geschützte Angabe im Kreis freigeben); 99: optionale Chip-Felder pzn, ingredients, doseForm, unit, startDate, endDate, prescriber an der laufenden Medikation (Medikamentenliste); 98: optionale Chip-Felder name, instruction, reason, note an der laufenden Medikation; 97: optionales Chip-Feld weitereCodes (ein Eintrag kann mehrere Codes tragen); 96: optionales Chip-Feld dosis an der laufenden Medikation; 95: Register data.fragen[] (U2-ADR-523); 94: Tiere als eigener Bereich pets im Cluster Alltag (U2-ADR-479); 93: Staatsangehörigkeit als {liste, code} aus der Liste des Rechtsraum-Templates (U2-ADR-482); 92: Anschrift des Ablageorts einer Vorsorgevollmacht (U2-ADR-471); 91: getrennte Anschriftsfelder und Namen bei Personen (U2-ADR-467)
/* U2-ADR-467: die getrennten Anschriftsteile, in Identität und Personenregister gleich benannt. Früh definiert, weil die
   Schreibwege (personHinzufuegen, sektorFeldSetzen) sie lesen und schon beim Start laufen können. */
const ANSCHRIFT_TEILE = Object.freeze(Object.values(ADDRESS_FIELDS).filter(Boolean));   // the parts and their order come from the module
/* U2-ADR-467: die Regel für eine Anschriftzeile. Sie kommt aus `regeln.anschrift` des Rechtsraum-Moduls der Zusammenstellung, je Zeile
   ein Muster mit zwei Gruppen (Straße und Hausnummer; Postleitzahl und Ort). Liefert NUR Teile, die eindeutig erkannt sind, beide
   Hälften oder gar nichts je Zeile. Ohne Regel im Modul: kein Vorschlag (Kern raus: Rechtsraum).
   Kein Namensteil wird je so behandelt: Namen haben keine Regel, die trägt. */
function _anschriftTeileNachRegel(strasseNr, plzOrt) {
  const raus = {}, A = ADDRESS_FIELDS;
  let regel = null;
  try { const m = _rechtsraumModulDerZusammenstellung(); regel = m && m.regeln && m.regeln.anschrift; } catch (_) { regel = null; }
  if (!regel) return raus;
  // A pattern may name its groups by the parts of an address (`(?<number>…)`): then their order and number are those of the country.
  const named = (m) => { for (const [part, w] of Object.entries((m && m.groups) || {})) if (_eigenerWert(A, part) && w && w.trim()) raus[A[part]] = w.replace(/\s+/g, ' ').trim(); return !!(m && m.groups); };
  const s = regel.strasseNr ? new RegExp(regel.strasseNr).exec(String(strasseNr || '').trim()) : null;
  if (!named(s) && s && s[1] && s[2] && A.street && A.number) { raus[A.street] = s[1].trim(); raus[A.number] = s[2].replace(/\s+/g, ' ').trim(); }
  const o = regel.plzOrt ? new RegExp(regel.plzOrt).exec(String(plzOrt || '').trim()) : null;
  if (!named(o) && o && o[1] && o[2] && A.postcode && A.town) { raus[A.postcode] = o[1]; raus[A.town] = o[2].trim(); }
  return raus;
}
