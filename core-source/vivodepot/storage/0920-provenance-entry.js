
// Erzeugt einen unveränderlichen Provenance-Stempel aus dem aktuellen Sitzungs-Akteur.
// `extra` (optional): zusätzliche, eingefrorene Stempel-Felder. Genutzt von der Import-Schicht,
// um einen Eintrag als „eingelesen" zu kennzeichnen ({ eingabeArt: 'import', quelle: <Format> }).
// Standard (kein extra) ist byte-gleich zum bisherigen Verhalten — rückwärtskompatibel.
function provenancEintrag(extra) {
  if (!sitzungsAkteur) {
    throw _kennungsFehler('kein-akteur');
  }
  const e = {
    akteur: sitzungsAkteur.personId,             // → FHIR agent.who (konkrete Person, nicht Rolle)
    eigenschaft: sitzungsAkteur.eigenschaft,      // 'selbst' | ACTING_PERSON.storedValue (= Rolle Anker | Bevollmächtigte)
    // Teil 5.1 — Namens-SNAPSHOT der eintragenden Person zum Stempel-Zeitpunkt. Wird hier
    // einmal eingefroren; ein späterer Anker-/Namens-Wechsel ändert historische Stempel NICHT.
    eingabeDurchName: akteurName(sitzungsAkteur.personId) || '',
    zeitpunkt: new Date().toISOString(),          // → FHIR recorded
  };
  if (actsForOther(sitzungsAkteur)) {
    e.vollmachtsGrundlage = sitzungsAkteur.vollmachtsGrundlage;   // → FHIR policy
    /* Herkunft je Chip (14.11.2026): die Art der Vollmacht beim Eintragen, eingefroren. vollmachtsGrundlage nennt nur das Depot; eine
       spätere Auflösung über verwalteteDepots gäbe den Stand beim Lesen wieder. Schlüssel aus REPRESENTATION_GROUNDS oder null. */
    let art = null;
    try { art = _delegationsRecht().grundlage || null; } catch (_) { art = null; }
    e.vertretungsArt = art;
  }
  if (extra && typeof extra === 'object') {
    for (const k of Object.keys(extra)) { if (!(k in e)) e[k] = extra[k]; }   // Kern-Felder nie überschreiben
  }
  // Object.freeze friert nur die oberste Ebene: die Liste der geänderten Angaben wird kopiert und selbst eingefroren (Gegenlesung 08.12.2026).
  if (Array.isArray(e.aenderung)) e.aenderung = Object.freeze([...new Set(e.aenderung.filter((n) => typeof n === 'string'))]);
  else delete e.aenderung;
  return Object.freeze(e);   // unveränderlich ab dem Stempeln
}

/* ── „Ausdrücklich keine" („Ausdrücklich keine", 12.08.2026) ─────────────────────
   Dritter Zustand neben ausgefüllt und noch nicht beantwortet — nur für die fünf IPS-Pflicht-
   bereiche in Gesundheit (Anlass: eine leere Sektion behauptet im FHIR-Bundle „nicht gefragt",
   wo „nichts vorhanden" gemeint ist — bei Allergien klinisch relevant).
   Eigener Namensraum `data.ausdruecklichKeine[sektorId][feldId] = { datum }` — dasselbe Muster
   wie `data.urheberschaft` (Zeile 17282): getrennt von der Sektor-Nutzlast, keine Kollision mit
   den Typ-Wächtern in `sektorFeldSetzen`. Präsenz des Eintrags = gesetzt, Abwesenheit = nicht
   gesetzt — ein Bestandsdepot ohne den Namensraum liest darum korrekt als „noch nicht
   beantwortet" für alle fünf Felder, ganz ohne Migration (Schema 61 legt den leeren
   Namensraum trotzdem explizit an, s. depotNormalisieren — Zug 4: ausdrücklich belegt, nicht
   nur implizit richtig). */
const KEINE_ANGABE_FELDER = Object.freeze(Object.fromEntries(Object.entries(_BEREICH_ABLAUF.explicitlyNone || {})
  .flatMap(([sektorId, felder]) => Object.entries(felder).map(([feldId, textKennung]) => [sektorId + '.' + feldId, textKennung]))));
function _ausdruecklichKeineErlaubt(sektorId, feldId) {
  // Das Bereichsgerüst (BEREICH_GERUEST) kennt den Chip „Keine“ an jeder Liste, die seine Deklaration nennt; derselbe Zustand, derselbe Namensraum.
  return !!_eigenerWert(KEINE_ANGABE_FELDER, sektorId + '.' + feldId) || geruestKeineDeklariert(sektorId, feldId);
}
function _explicitlyNoneEntry(depot, area, field) {
  const byArea = depot && depot.ausdruecklichKeine;
  return (byArea && byArea[area] && byArea[area][field]) || null;
}
function ausdruecklichKeineGesetzt(sektorId, feldId) { return !!_explicitlyNoneEntry(_shownDepot(), sektorId, feldId); }
function ausdruecklichKeineDatum(sektorId, feldId) {
  const e = _explicitlyNoneEntry(_shownDepot(), sektorId, feldId);
  return (e && typeof e.datum === 'string') ? e.datum : null;
}
function ausdruecklichKeineSetzen(sektorId, feldId, gesetzt) {
  if (!data) throw _keinDepotFehler();
  if (!_ausdruecklichKeineErlaubt(sektorId, feldId)) {
    throw _kennungsFehler('ausdruecklich-keine-unzulaessig', '', sektorId + '.' + feldId);
  }
  /* Kette Auftrag 1, Zug 1 (20.08.2026): die Invariante liegt jetzt HIER, nicht in der
     Render-Schicht. Bis heute hing die Richtigkeit einer medizinischen Aussage allein daran,
     dass `ausdruecklichKeineZeileHTML` (:36207) den Knopf bei befülltem Feld weglässt — eine
     Sperre in der Bedienung ist keine Sperre (A366, Zug 1, Nebenbefund). Auftrag 3 baut einen
     dritten Schreibweg nach draußen; er würde eine Render-Regel nicht erben.
     Dieselbe Bedingung wie der Render-Gate: `feldRohwert` (die EINE Auflösung, M1 Zug 5) gegen
     `_wertGiltAlsBefuellt`. Nur die Richtung „setzen" ist gesperrt — Zurücknehmen bleibt immer
     möglich, sonst wäre ein einmal gesetztes Flag an einem befüllten Feld unlöschbar. */
  if (gesetzt) {
    const rohJetzt = feldRohwert(sektorId, feldId, (data.sektoren && data.sektoren[sektorId]) || {});
    if (_wertGiltAlsBefuellt(rohJetzt)) {
      throw _kennungsFehler('ausdruecklich-keine-befuellt', '', sektorId + '.' + feldId);
    }
  }
  if (!data.ausdruecklichKeine || typeof data.ausdruecklichKeine !== 'object') data.ausdruecklichKeine = {};
  if (!data.ausdruecklichKeine[sektorId]) data.ausdruecklichKeine[sektorId] = {};
  if (gesetzt) data.ausdruecklichKeine[sektorId][feldId] = { datum: new Date().toISOString() };
  else delete data.ausdruecklichKeine[sektorId][feldId];
  markiereUngespeichert(1);
}
// Widerspruchsfreiheit: sobald ein Feld wieder befüllt wird, kann „ausdrücklich keine" nicht
// mehr gelten — sonst wären zwei Aussagen gleichzeitig wahr. Räumt sich selbst auf, unabhängig
// vom Schreibweg (Chip, Liste, Import) — kein UI-Sonderfall an jeder Aufrufstelle nötig.
function _ausdruecklichKeineAutoLoeschen(sektorId, feldId) {
  if (_ausdruecklichKeineErlaubt(sektorId, feldId) && data && data.ausdruecklichKeine
      && data.ausdruecklichKeine[sektorId] && data.ausdruecklichKeine[sektorId][feldId]) {
    delete data.ausdruecklichKeine[sektorId][feldId];
  }
}
function _wertGiltAlsBefuellt(wert) {
  if (Array.isArray(wert)) return wert.length > 0;
  if (typeof wert === 'string') return wert.trim() !== '';
  return wert != null;
}

// Hängt einen Stempel an die Urheberschafts-Liste eines Datensatzes an.
// ANHÄNGEN, NIE ÜBERSCHREIBEN: bestehende Einträge bleiben unverändert (eingefroren).
// Speicherort: data.urheberschaft[sektorId][feldId] — getrennt von der Sektor-Nutzlast,
// damit ein späteres schreibBereich() die Kette nicht überschreibt.
function urheberschaftAnhaengen(sektorId, feldId, extra) {
  if (!data) throw _keinDepotFehler();
  if (!_datenSchluesselErlaubt(sektorId) || !_datenSchluesselErlaubt(feldId)) {
    throw new Error('LOGIKMODUL-ZIELBEREICH-PROTOTYP');
  }
  _bearbeitenErlaubtPruefen();                         // Versionstor und Fach-Riegel: vor jeder Mutation
  if (extra && typeof extra === 'object' && Object.prototype.hasOwnProperty.call(extra, 'aenderung')) {
    extra = Object.assign({}, extra, { aenderung: stempelAenderungPruefen(sektorId, feldId, extra.aenderung) });
  }
  const eintrag = provenancEintrag(extra);   // wirft ohne Sitzungs-Akteur — VOR jeder Mutation
  if (!data.urheberschaft || typeof data.urheberschaft !== 'object') data.urheberschaft = {};
  if (!data.urheberschaft[sektorId]) data.urheberschaft[sektorId] = {};
  if (!Array.isArray(data.urheberschaft[sektorId][feldId])) data.urheberschaft[sektorId][feldId] = [];
  data.urheberschaft[sektorId][feldId].push(eintrag);   // append-only
  return eintrag;
}

/* Herkunft je Änderung (08.12.2026): die Namen der geänderten Angaben eines Eintrags, geprüft beim Schreiben und beim Lesen (eine Kette kann
   aus einer fremden Datei kommen). Nur Namen, die der Chip des Felds tragen kann (Grundschlüssel, Listenfelder der Arten von Einträgen, Unterangaben
   aus dem Template), nie ein Kern-Feld des Stempels, nie ein Wert; höchstens STEMPEL_AENDERUNG_MAX Namen zu je höchstens 64 Zeichen. */
const STEMPEL_AENDERUNG_MAX = 32;
const _STEMPEL_KERNFELDER = new Set(['akteur', 'eigenschaft', 'eingabeDurchName', 'zeitpunkt', 'vollmachtsGrundlage', 'vertretungsArt', 'eintragId',
  'listenAenderung', 'eingabeArt', 'quelle', 'aenderung']);
function stempelAenderungPruefen(sektorId, feldId, namen) {
  if (!Array.isArray(namen)) return [];
  const erlaubt = new Set([..._CHIP_GRUNDSCHLUESSEL].concat(ENTRY_LIST_FIELDS, chipAngabenDef(sektorId, feldId).map((a) => a.id)));
  const aus = [];
  for (const n of namen) {
    if (typeof n !== 'string' || n.length > 64 || !_datenSchluesselErlaubt(n) || n === '__proto__' || n === 'constructor') continue;
    if (!erlaubt.has(n) || _STEMPEL_KERNFELDER.has(n) || aus.includes(n)) continue;
    aus.push(n);
    if (aus.length >= STEMPEL_AENDERUNG_MAX) break;
  }
  return aus;
}

// Liest die Urheberschafts-Kette eines Datensatzes (read-only Kopie).
function liesUrheberschaft(sektorId, feldId) {
  const s = data && data.urheberschaft && data.urheberschaft[sektorId];
  const liste = s && s[feldId];
  return Array.isArray(liste) ? tiefKopie(liste) : [];
}
// Jüngster Provenance-Stempel eines Feldes (append-only Kette → letzter Eintrag = aktueller Wert);
// null, wenn keiner existiert. Tragende Lese-Grundlage für Wahrheits-Filter (verifiziert) und Vollmacht.
function _letzterStempel(sektorId, feldId) {
  const s = data && data.urheberschaft && data.urheberschaft[sektorId];
  const liste = s && s[feldId];
  return (Array.isArray(liste) && liste.length) ? liste[liste.length - 1] : null;
}
/* Der Stempel, aus dem eine Ausgabe die Herkunft eines Eintrags liest (13.11.2026). Trägt der Eintrag eine Kennung (Schema 104,
   Herkunft je Chip), gilt SEIN Stempel (_eintragStempel), sonst der des Felds. null heißt: nicht erfasst (Altbestand). */
function _entryMark(sektorId, feldId, eintragId) {
  return eintragId ? _eintragStempel(sektorId, feldId, eintragId) : _letzterStempel(sektorId, feldId);
}
/* Die Art der Vollmacht zu einem Stempel „unter Vollmacht“: ein Schlüssel aus REPRESENTATION_GROUNDS oder null. Trägt der
   Stempel sie selbst (beim Eintragen festgehalten), gilt sie; sonst die Grundlage des Depots, auf das `vollmachtsGrundlage` zeigt. */
function _stempelVertretungsArt(st) {
  if (!st || typeof st !== 'object') return null;
  if (typeof st.vertretungsArt === 'string' && _eigenerWert(REPRESENTATION_GROUNDS, st.vertretungsArt)) return st.vertretungsArt;
  const uuid = st.vollmachtsGrundlage;
  if (!uuid) return null;
  if (uuid === aktiverSubKontext) return _delegationsRecht().grundlage || null;
  const eintrag = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find((x) => x && x.depotUUID === uuid);
  return eintrag ? (_vertretungsGrundlageLesen(eintrag).key || null) : null;
}
/* Herkunft je Chip (14.11.2026): der jüngste Stempel der Kette, der diesen Eintrag nennt (`eintragId`), sonst null. Null heißt
   „Herkunft nicht erfasst“: der Feldstempel wird nie auf einen Eintrag übertragen, er sagt nur, wer das Feld zuletzt schrieb. */
function _eintragStempel(sektorId, feldId, eintragId) {
  const s = data && data.urheberschaft && data.urheberschaft[sektorId];
  const liste = s && s[feldId];
  if (!Array.isArray(liste) || !eintragId) return null;
  for (let i = liste.length - 1; i >= 0; i--) if (liste[i] && liste[i].eintragId === eintragId) return liste[i];
  return null;
}
/* Herkunft je Chip: ein Chip ohne Kennung bekommt eine (uuidV4); eine vorhandene bleibt. Nur Objekte, nie ein roher Wert. */
function _chipsMitKennung(chips, herleitung) {
  /* Eine Kennung, die in derselben Liste schon vorkam, wird neu vergeben, nicht still verschmolzen (_chipAenderungen führt
     die Chips je Kennung in einer Map). Probe: tests/herkunft-je-chip.test.js [Altbestand·doppelt]. */
  const gesehen = new Set();
  return chips.map((c, i) => {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return c;
    const hat = typeof c.id === 'string' && c.id;
    if (hat && !gesehen.has(c.id)) { gesehen.add(c.id); return c; }
    const id = herleitung ? _chipKennungHerleiten(herleitung + (hat ? '\u0000doppelt' : ''), i) : uuidV4();
    gesehen.add(id);
    return Object.assign({}, c, { id });
  });
}
/* Altbestand (Stufe 104): ein Chip ohne Kennung bekommt beim Laden eine Kennung, die aus der depotUUID, Bereich, Feld und
   Stelle folgt, nicht aus dem Zufall. Mit der depotUUID ist sie in jedem Depot eine andere (Sub in Eltern, Zusammenführen). Dieselbe Datei ergibt so über jeden Ladeweg und bei jedem Laden vor dem ersten Speichern dieselben
   Kennungen. Der Inhalt geht bewusst nicht ein: aus der Kennung soll sich kein Eintrag (etwa eine Allergie) erraten lassen.
   Form: UUID Version 8 (RFC 9562, Abschnitt 5.8), 128 Bit aus vier FNV-1a-Läufen. Kein Schlüssel, kein Geheimnis: die
   Kennung unterscheidet Einträge, sie schützt nichts. Neue Chips beim Schreiben bleiben uuidV4. */
function _chipKennungHerleiten(herleitung, stelle) {
  const eingabe = herleitung + '\u0000' + stelle;
  let h = '';
  for (let lauf = 0; lauf < 4; lauf++) {
    let x = (0x811c9dc5 ^ Math.imul(lauf + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < eingabe.length; i++) { x ^= eingabe.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
    h += x.toString(16).padStart(8, '0');
  }
  const v = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);   // Variante 10xx
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-8' + h.slice(13, 16) + '-' + v + h.slice(17, 20) + '-' + h.slice(20, 32);
}
/* Herkunft je Chip: was sich zwischen der alten und der neuen Chip-Liste je Kennung geändert hat, im Format der Listen-Stempel
   (U2-ADR-463): neu, geaendert (anderer Inhalt), entfernt (nur die Kennung). Ein Chip ohne Kennung in der alten Liste ist
   Altbestand und zählt nicht. */
function _chipAenderungen(altChips, neuChips) {
  const kennung = (c) => (c && typeof c === 'object' && typeof c.id === 'string' && c.id) ? c.id : null;
  const alt = new Map();
  for (const c of (Array.isArray(altChips) ? altChips : [])) { const k = kennung(c); if (k) alt.set(k, c); }
  const aus = [];
  const gesehen = new Set();
  for (const c of neuChips) {
    const k = kennung(c);
    if (!k) continue;
    gesehen.add(k);
    if (!alt.has(k)) aus.push({ eintragId: k, listenAenderung: 'neu' });
    else if (_stabilJSON(alt.get(k)) !== _stabilJSON(c)) {
      // Herkunft je Änderung (08.12.2026): welche Angaben sich geändert haben, nur ihre Namen, nie ihre Werte (geprüft in urheberschaftAnhaengen).
      const a = alt.get(k);
      const namen = [...new Set(Object.keys(a).concat(Object.keys(c)))].filter((n) => n !== 'id' && _stabilJSON(a[n]) !== _stabilJSON(c[n])).sort();
      aus.push({ eintragId: k, listenAenderung: 'geaendert', aenderung: namen });
    }
  }
  for (const k of alt.keys()) if (!gesehen.has(k)) aus.push({ eintragId: k, listenAenderung: 'entfernt' });
  return aus;
}

/* ── A475 — zwei Fassungen desselben Depots zusammenführen ─────────────────────────────
   Stresstest 9 (21.08.2026, tools/gbr-fassungen-modulumfang-messen.js) hat GEMESSEN: die App
   merkt eine Gabelung heute nicht, obwohl das Material dafür längst im Depot liegt — `depotUUID`
   (derselbe Ursprung) und `urheberschaft[sektorId][feldId][].zeitpunkt` (wer hat welches Feld
   zuletzt angefasst). „Gerechnet, nicht eingebaut" war der Stand; A475 baut es ein.

   ENTSCHEIDUNG (ARBEITSLISTE A475, dritter Nachtrag): Erkennen UND Zusammenführen, beides v1.
   Verschiedene Felder geändert → ohne Rückfrage zusammenführen. Dasselbe Feld beidseitig
   geändert → echter Konflikt, Bürgerin fragen. Löschen verliert gegen Ändern — der geänderte
   Wert bleibt, UND die Bürgerin wird gefragt, dieselbe Frage wie beim echten Konflikt (nur mit
   vorbelegter Antwort statt offener Wahl).

   WEG, OHNE gemeinsam gespeicherte Vorfahren-Fassung: zwei volle urheberschaft-Ketten je Feld
   sind bei GLEICHEM Ursprung bis zur Gabelung BYTE-GLEICH (beide Fassungen entstanden aus
   demselben gespeicherten Stand) — der gemeinsame Anfangs-Abschnitt zweier Ketten IST der
   Vorfahre, ganz ohne ihn separat zu halten. Was eine Fassung NACH diesem Abschnitt zusätzlich
   trägt, hat SIE seither geschrieben; trägt nur eine Seite etwas zusätzlich, hat nur sie
   geändert.

   GRENZE (v1, absichtlich, wie jede andere Grenze dieser Kampagne benannt statt verschwiegen):
   nur FLACHE Sektorfelder mit eigener urheberschaft-Kette über sektorFeldSetzen (`feldDefFuer`
   liefert eine echte, nicht-`liste`-Definition). Situationsfelder (Namensraum `sit:*`),
   Gültigkeits-Marken (Namensraum `gueltigkeit:*`, A445) und Register-Listen (Personen,
   Instrumente, Ausweisdokumente …) tragen KEINE Kette je Eintrag — sie bei Gabelung
   zusammenzuführen ist eine andere, größere Frage und nicht Teil dieses Postens. */

// Gemeinsamer Anfangs-Abschnitt zweier Urheberschafts-Ketten — Vergleich über `zeitpunkt`
// (provenancEintrag stempelt bei jedem Schreibvorgang neu, faktisch kollisionsfrei). Liefert
// die Länge des Anteils, den beide Ketten TEILEN (identischer Verlauf bis zur Gabelung).
function _urheberschaftGemeinsamerPraefix(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] && b[i] && a[i].zeitpunkt === b[i].zeitpunkt) i++;
  return i;
}
// Ist dieses Feld über den flachen, gestempelten Sektorfeld-Weg geschrieben (und damit
// zusammenführbar)? Schließt Listenfelder (eigener Schreibweg, s. o.) und jeden Namensraum
// ohne echte Felddefinition (Situationen, Gültigkeits-Marken) aus.
function _urheberschaftMergefaehig(sektorId, feldId) {
  const def = feldDefFuer(sektorId, feldId);
  return !!def && def.typ !== 'liste';
}
// Alle (sektorId, feldId)-Paare, für die IRGENDEINE der beiden Fassungen eine mergefähige
// Urheberschafts-Kette trägt — die Vereinigung der Schlüssel, nicht nur einer Seite.
function _urheberschaftAlleFelder(alt, neu) {
  const paare = new Set();
  for (const bestand of [alt, neu]) {
    const u = bestand && bestand.urheberschaft;
    if (!u || typeof u !== 'object') continue;
    for (const sektorId of Object.keys(u)) {
      const s = u[sektorId];
      if (!s || typeof s !== 'object') continue;
      for (const feldId of Object.keys(s)) {
        if (_urheberschaftMergefaehig(sektorId, feldId)) paare.add(sektorId + '\u0000' + feldId);
      }
    }
  }
  return Array.from(paare, (p) => {
    const teile = p.split('\u0000');
    return { sektorId: teile[0], feldId: teile[1] };
  });
}
// Vergleicht zwei Fassungen DESSELBEN Depots (gleiche depotUUID) feldweise. Reine Funktion,
// keine Mutation — liest beide `alt`/`neu` als vollständige, bereits entschlüsselte Depot-
// Objekte. Liefert vier Listen von { sektorId, feldId, label, altWert, neuWert, altText,
// neuText, [uebernehmen] }:
//   gleich                        — keine Gabelung an diesem Feld, oder `neu` ist bereits vorn
//   automatisch                   — nur `alt` hat seit der Gabelung geschrieben → ohne Rückfrage
//   geloeschtVerliertGegenAendern — eine Seite leer, die andere nicht → Regel entscheidet,
//                                    Bürgerin wird trotzdem gefragt (uebernehmen vorbelegt)
//   konflikte                     — beide Seiten haben seit der Gabelung geschrieben, beide
//                                    nicht-leeren Werte weichen ab → echte, offene Frage
// The words of a difference in the order [earlier version, this one].
const _turned = (d) => (d.difference ? { difference: d.difference.slice().reverse() } : d);
function fassungenVergleichen(alt, neu) {
  const ergebnis = { gleich: [], automatisch: [], geloeschtVerliertGegenAendern: [], konflikte: [] };
  for (const { sektorId, feldId } of _urheberschaftAlleFelder(alt, neu)) {
    const kA = ((alt.urheberschaft || {})[sektorId] || {})[feldId] || [];
    const kB = ((neu.urheberschaft || {})[sektorId] || {})[feldId] || [];
    const p = _urheberschaftGemeinsamerPraefix(kA, kB);
    const restA = kA.length - p, restB = kB.length - p;
    const feld = feldDefFuer(sektorId, feldId) || { id: feldId, typ: 'text', label: _bereichNameFuerFeld(sektorId) };   // nie die Kennung (07.10.2026)
    const altWert = feldRohwert(sektorId, feldId, null, alt);
    const neuWert = feldRohwert(sektorId, feldId, null, neu);
    const zeile = {
      sektorId, feldId, label: feld.label, altWert, neuWert,
      altText: _wertTextMenschlich(feld, _namedFromFile(altWert, alt.menschen)), neuText: _wertTextMenschlich(feld, neuWert),
    };
    if (!restA && !restB) { ergebnis.gleich.push(zeile); continue; }               // keine Gabelung
    if (restA && !restB) { ergebnis.automatisch.push(Object.assign({ uebernehmen: 'alt' }, zeile)); continue; }
    if (!restA && restB) { ergebnis.gleich.push(zeile); continue; }               // `neu` bereits vorn
    // beide Seiten haben seit der Gabelung geschrieben — der TEXT entscheidet, nicht die Kette
    // (dieselbe „gleich trotz abweichender Historie"-Regel wie beim bestehenden Import-Konflikt).
    // Two coded contents that read the same become one, without a question; every code and detail of both stays (_codedUnited).
    const united = _codedUnited(feld, neuWert, altWert), texts = [zeile.neuText, zeile.altText], same = zeile.altText === zeile.neuText;
    if (united && !united.against) {
      if (united.adds) ergebnis.automatisch.push(Object.assign({ uebernehmen: 'alt' }, zeile, { altWert: united.value })); else ergebnis.gleich.push(zeile);
      continue;
    }
    // Two contents that read the same can still differ: another person, or a detail the text does not show.
    if (same && !_codedContent(feld, neuWert, altWert) && !_namesAnother(neuWert, altWert) && !_namesAnother(altWert, neuWert)) { ergebnis.gleich.push(zeile); continue; }
    if (same || united) Object.assign(zeile, _turned(_importDifference(feld, neuWert, altWert, alt.menschen, texts)));
    if (united) Object.assign(zeile, { altWert: united.taken }, united.adds ? { supplement: united.value } : {});
    const altLeer = !_wertGiltAlsBefuellt(altWert), neuLeer = !_wertGiltAlsBefuellt(neuWert);
    if (altLeer !== neuLeer) {
      ergebnis.geloeschtVerliertGegenAendern.push(Object.assign({ uebernehmen: altLeer ? 'neu' : 'alt' }, zeile));
      continue;
    }
    ergebnis.konflikte.push(zeile);
  }
  ergebnis.eintraege = eintraegeVergleichen(alt, neu);   // U2-ADR-463 (2): Listen und Register
  return ergebnis;
}
