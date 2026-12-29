
/* ── Import aus der Vorgänger-App (b16-Migration — Import-Welle 3) ───────────
   Wie eine Datei der Vorgänger-App erkannt und gelesen wird, steht in migrations/earlier-app.js; der Bau setzt sie ein und bricht ohne sie ab (U2-ADR-146,
   Nachtrag 24.12.2026). Welche alte Angabe wohin zieht, nennen drei Inhalts-Module; fehlt eines, gilt die Datei als nicht lesbar:
   `b16-felder`: je Eintrag `alt` → `sektorId`/`feldId`; die Reihenfolge ist der Vorrang je Ziel.
   `b16-schritte`: die Schritte nach den Einzelfeldern, in ihrer Reihenfolge; `art` nennt den Ablauf, `ohne` am Schritt `notiz`, was nie übernommen wird
   (Bilddaten, Marker der alten App). Über das Passwort für Angehörige entscheidet kein Modul: es steht fest in der Quelldatei.
   `b16-instrumente`: je Instrument `typ`, `gate` (alte Ja-Nein-Frage) und `felder` (alte Angabe → Unterfeld der Zeile). Dieselbe Tabelle liest Stufe 51→52
   für den eigenen Altbestand. `typ` trägt die heutige Kennung, weil der Import in ein Depot schreibt, das keine spätere Stufe mehr durchläuft (20.09.2026).
   Hier bleibt, was der Katalog weiß: ob ein Ziel existiert und ob es sensibel ist. Probe: tests/kern-raus-altbestand-modul-probe.test.js. */
const B16_FELDER = inhaltAusModul('b16-felder', 'liste');
const B16_SCHRITTE = inhaltAusModul('b16-schritte', 'liste');
const B16_INSTRUMENT_IMPORT = inhaltAusModul('b16-instrumente', 'liste');
/* SOURCE-FILE:BEGIN migrations/earlier-app.js — filled by the build. */
const EARLIER_APP = null;
/* SOURCE-FILE:END */
const EARLIER_APP_FUNCTIONS = _connected(EARLIER_APP, {
  fieldTable: B16_FELDER, stepTable: B16_SCHRITTE, instrumentTable: B16_INSTRUMENT_IMPORT, Json: JSON, composeName, instrumentTypeField,
  instrumentSubfield: _instrumentUnterfeldDef, valueFromText: _wertAusText, fieldDefinition: _feldDef, splitContact: _kontaktTelEmailTrennen, inQuotes, listedGroupsAsData, labelledAsData,
  isReference: (x) => _isReferenceForm(x), depotText: (depot, x) => _upgradeText(depot, x),
  targetExists: _b16ZielExistiert, targetSensitive: _b16ZielSensibel, movedIdentifier: _kennungUmgezogen,
  moreProfilesText: () => STRINGS.importBetaWeitereProfile, profileText: () => STRINGS.importBetaProfil, unplacedText: () => STRINGS.importBetaNichtZugeordnet,
});
// Felddefinition eines Instrument-Unterfelds (fuer die Wert-Interpretation beim Import).
function _instrumentUnterfeldDef(unterfeldId) {
  // Katalog, nicht Anzeige (16.09.2026): in Pro ruht advanceCare ohne Werte, und der Anzeige-Index kennt ihn nicht — hier warf der Import einer b16-Datei mit Vorsorge-Angaben einen TypeError. Probe: tests/pro-ruhende-bereiche-werfen-nicht.test.js.
  const l = _vorsorgeFeldDef(_VORSORGE_ORTE.liste);
  return ((l && l.unterFelder) || []).find(u => u.id === unterfeldId) || { typ: 'text' };
}

/* U2-ADR-104 — Trennregel für den gemischten Vermieter-Kontakt („089 12345-678 · vermieter@example.de").
   EINE Regel an EINER Stelle: die Schema-41-Migration und der b16-Import rufen beide hierher. Zwei
   Kopien wären zwei Regeln, die auseinanderlaufen — genau das Muster, das dieser Block beseitigt.
   KEIN Raten: nur ein Token, das ein `@` mit einem Punkt DAHINTER trägt, gilt als E-Mail. Alles
   übrige bleibt unverändert im Telefon-Feld — auch wenn es gar keine Telefonnummer ist
   („Hausverwaltung Meier & Co."). Lieber ein Wert am falschen, aber sichtbaren Platz als ein
   erratener Wert, den niemand mehr prüft. */
function _kontaktTelEmailTrennen(roh) {
  const text = (typeof roh === 'string') ? roh.trim() : '';
  if (!text) return { tel: '', email: '' };
  const teile = text.split(/[\s·,;]+/).filter(Boolean);
  const mail = teile.find(t => /@[^@\s]*\.[^@\s]/.test(t)) || '';
  if (!mail) return { tel: text, email: '' };
  const rest = teile.filter(t => t !== mail).join(' ').replace(/[·,;]+\s*$/, '').trim();
  return { tel: rest, email: mail };
}

// Etappe 2b des Schnitts (Glied 2, A286) — „Weglassen, nicht Umbelegen": ein B16-Ziel, dessen
// Sektor oder Feld im aktiven Bestand nicht (mehr) existiert, darf nie in einen falschen Slot
// geraten. `feldDefFuer` löst über `SEKTOR_BY_ID` auf — denselben Index, der beim Docken/
// Entdocken eines Bereichsmoduls neu gebaut wird (`_sektorIndexNeuBauen`); heute sind alle Ziele
// dieser Tabelle Basis-Sektoren und lösen darum immer auf, die Prüfung ist ein Fehlschlag von
// morgen, kein Verhalten von heute.
function _b16ZielExistiert(sektorId, feldId) {
  if (feldDefFuer(sektorId, feldId)) return true;
  // Manche Ziele sind kein Katalogfeld, sondern eine BEREICH-ROLLE (z. B. `personenListe:
  // 'menschen'` — der Import zieht dann ins globale Personen-Register, nicht in ein Sektorfeld).
  // `feldDefFuer` findet sie darum nie; ohne diese zweite Prüfung wäre jeder rollenbasierte
  // Import fälschlich „Ziel existiert nicht".
  for (const rolle of BEREICH_ROLLEN_ERLAUBT) {
    if (bereichFeldHatRolle(sektorId, feldId, rolle)) return true;
  }
  return false;
}
// Hält das Ziel sensible Angaben (das Feld selbst oder ein Unterfeld)? Ein Ziel, das dieses Produkt nicht kennt, gilt als sensibel.
function _b16ZielSensibel(sektorId, feldId) {
  const def = feldDefFuer(sektorId, feldId);
  if (!def) return !_b16ZielExistiert(sektorId, feldId);
  return feldIstSensibel(def, sektorId) || (Array.isArray(def.unterFelder) && def.unterFelder.some((u) => feldIstSensibel(u)));
}

/* ── formatListe('import')-Registry (Spiegelbild von formatListe('export')) ─────────────────
   Jeder Eintrag: { id, kategorie, sektor?, label (Bürger-Wort), akzeptiert (accept-Attr),
   parse(text) → { felder:[{sektorId,feldId,wert}], listen:[{sektorId,feldId,eintraege}] } | null }.
   parse liefert null bei nicht lesbarer Datei (→ Vorschau zeigt „ungültig"). */
function _isInnerKey(k) { return String(k).startsWith('_'); }   // hoisted: the format list calls it while loading; a mark of the program at a record, never a detail of the person
function _wrongForm(name) { return { name, grund: 'form' }; }   // an entry of the list of what was not taken over
function _isListField(f) { return f.typ === 'liste'; }
function _isRefField(f) { return f.typ === 'ref' || f.typ === 'refMehrfach'; }
function _istJsonObjekt(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
function _jsonParse(text) { try { return JSON.parse(text); } catch (e) { return null; } }
// JSON-Selbstauskunft ODER kompakte Form — die eingebauten sd-jwt-vc-*-Importe nehmen beides.
function _claimsObject(text) {
  return _calledFormat('signedClaims', 'read')(text) || _jsonParse(text);
}
/* Der Datensatz (`vivodepot-anlass@1`) aus einem Text, oder null. Gelesen wird nur die Hülle; was ein Feld trägt, prüft _datensatzFelder. */
function _datensatzHuelle(text) {
  const d = _jsonParse(text);
  if (!d || typeof d !== 'object' || Array.isArray(d) || d.format !== ANLASS_FORMAT_ID || !Array.isArray(d.felder)) return null;
  return d;
}
/* Die Felder eines Datensatzes als Plan-Rohform ({ felder, listen, verworfeneFelder }). Ein Feld kommt nur an, wenn sein Bereich und
   seine Definition hier bekannt sind (eigene Eigenschaften, kein Prototyp-Name); sonst steht es namentlich unter den verworfenen, nie still.
   Eine Liste kommt mit ihren Zeilen (nur Objekte, ohne die Schlüssel __proto__, constructor, prototype). */
const _DATENSATZ_SCHLUESSEL_VERBOTEN = Object.freeze(['__proto__', 'constructor', 'prototype']);
function _datensatzZeile(z) {
  const aus = {};
  for (const k of Object.keys(z)) if (_DATENSATZ_SCHLUESSEL_VERBOTEN.indexOf(k) < 0) aus[k] = z[k];
  return aus;
}
/* Verweise aus einem Datensatz (Befund PDF-FALL-PERSONEN, 30.11.2026, HOCH): `roh` trägt eine Person als { ref } mit der Kennung des
   Depots, aus dem der Datensatz kommt; ihren Namen trägt der Block `personen` des Datensatzes (antwort-schema.json, derselbe Block wie
   in der Antwort auf eine Anfrage). Eine Kennung gilt nur, wenn sie hier eine Person ist; sonst kommt die Person mit ihrem Namen an
   (`override`, derselbe Weg wie eine Namenseingabe), nie als Verweis ins Leere und nie still neu angelegt. Ohne Namen kommt der Verweis
   nicht an, und die Vorschau nennt ihn (`person-nicht-zuordenbar`, je Person eine Zeile mit der Beschriftung des Felds).
   Eine Vollmacht-Zeile, die schon so dasteht, entsteht nicht ein zweites Mal (`_gleicheZeile`, importAnwenden).
   Probe: tests/einlesen-datensatz-pdf-fall.test.js. */
function _datensatzPersonenNamen(ds) {
  const namen = new Map();
  for (const p of (Array.isArray(ds && ds.personen) ? ds.personen : [])) {
    if (p && typeof p.ref === 'string' && p.ref) {
      const n = (typeof p.name === 'string' && p.name.trim()) ? p.name.trim() : composeName({ first: recordPersonValue(p, 'first'), last: recordPersonValue(p, 'last') });
      if (n) namen.set(p.ref, n);
    }
  }
  return namen;
}
/* The same for an institution (finding INSTITUTION-NAME-GEHT-BEIM-EINLESEN-VERLOREN, 2026-12-27, HIGH): its name stands in the block
   `institutionen` of the record. Kept apart from the people, so that an identifier never finds a name of the other kind.
   Test: tests/record-import-institution-names.test.js. */
function _recordInstitutionNames(ds) {
  const names = new Map();
  for (const entry of (Array.isArray(ds && ds.institutionen) ? ds.institutionen : [])) {
    const { ref, name } = entry || {};
    if (typeof ref === 'string' && ref && typeof name === 'string' && name.trim()) names.set(ref, name.trim());
  }
  return names;
}
const _refersToInstitution = (f) => !!f && f.entitaet === 'institution';
/* An empty reference, { ref: '', override: '' }, says nothing: it falls away, and the preview does not name it as missing. */
const _emptyReference = (x) => x === Object(x) && Object.values(x).every((w) => !String(w ?? '').trim());
function _datensatzVerweisEinlesen(uf, v, alleNamen, offen) {
  if (!uf || (uf.typ !== 'ref' && uf.typ !== 'refMehrfach')) return v;
  const institution = _refersToInstitution(uf);
  if (!institution && (uf.entitaet || 'person') !== 'person') return v;
  const namen = alleNamen && (institution ? alleNamen.institutions : alleNamen.persons);
  const register = data && (institution ? data.institutionen : data.menschen);
  const menschen = Array.isArray(register) ? register : [];
  const eins = (x) => {
    if (typeof x === 'string') return x.trim() ? { override: x.trim() } : null;
    if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
    if (_emptyReference(x)) return null;
    const override = (typeof x.override === 'string' && x.override.trim()) ? x.override.trim() : '';
    if (override) return { override };
    const hier = typeof x.ref === 'string' && x.ref && menschen.some((m) => m && m.id === x.ref);
    if (hier) return { ref: x.ref };
    const name = (namen && typeof x.ref === 'string' && namen.get(x.ref)) || '';
    if (!name && Array.isArray(offen)) offen.push(uf);   // nicht still: die Vorschau nennt sie (person-nicht-zuordenbar)
    return name ? { override: name } : null;
  };
  if (Array.isArray(v)) return v.map(eins).filter(Boolean);
  return eins(v) || undefined;
}
function _datensatzVerweiseEinlesen(def, z, namen, offen) {
  const uf = new Map((def.unterFelder || []).map((u) => [u.id, u]));
  for (const k of Object.keys(z)) {
    const u = uf.get(k);
    if (!u || (u.typ !== 'ref' && u.typ !== 'refMehrfach')) continue;
    const w = _datensatzVerweisEinlesen(u, z[k], namen, offen);
    if (typeof w === 'undefined' || (Array.isArray(w) && !w.length)) delete z[k]; else z[k] = w;
  }
  return z;
}
function _datensatzFelder(ds) {
  if (!ds) return null;
  const felder = [], listen = [], verworfeneFelder = [];
  const namen = _datensatzPersonenNamen(ds);
  const names = { persons: namen, institutions: _recordInstitutionNames(ds) };
  for (const f of ds.felder) {
    if (!f || typeof f !== 'object') continue;
    const sektorId = typeof f.bereich === 'string' ? f.bereich : '';
    const feldId = typeof f.feld === 'string' ? f.feld : '';
    const bekannt = sektorId && feldId && !!_sektorAusKatalog(sektorId) && !_listenSelektorZerlegen(feldId);
    // Ein blatt-eigenes Feld ('sit:<id>') geht in sein Blatt zurück, nur in das Blatt, aus dem der Datensatz stammt (`anlass.id`).
    const sitId = (_sitAusNs(sektorId) && ds.anlass && _sitAusNs(sektorId) === ds.anlass.id) ? _sitAusNs(sektorId) : '';
    const def = bekannt ? feldDefFuer(sektorId, feldId) : ((sitId && feldId && !_listenSelektorZerlegen(feldId)) ? situationsFeldDefFuer(sitId, feldId) : null);
    // Ein blatt-eigenes Feld kommt nur als einzelner Wert: situationFeldSetzen hat die Typ-Wächter von sektorFeldSetzen nicht (Liste, Code-Liste).
    if (def && sitId && (def.typ === 'liste' || def.codeListe)) { verworfeneFelder.push({ name: typeof f.label === 'string' ? f.label : '', grund: 'datensatz-ziel' }); continue; }
    if (!def) { verworfeneFelder.push({ name: typeof f.label === 'string' ? f.label : '', grund: 'datensatz-ziel' }); continue; }
    const offen = [];
    const offenMelden = () => { for (let i = 0; i < offen.length; i++) verworfeneFelder.push({ name: typeof f.label === 'string' ? f.label : '', grund: _refersToInstitution(offen[i]) ? 'verweis-ohne-angaben' : 'person-nicht-zuordenbar', ausDatei: true }); };
    if (def.typ === 'liste') {
      const instrumente = typeof _instrumentZeileGleich === 'function' && bereichFeldHatRolle(sektorId, feldId, 'instrumenteListe');
      const zeilen = Array.isArray(f.roh) ? f.roh.filter((z) => z && typeof z === 'object' && !Array.isArray(z))
        .map((z) => _datensatzVerweiseEinlesen(def, _datensatzZeile(z), names, offen)).map((z) => (instrumente ? Object.assign(z, { _gleicheZeile: true }) : z)) : [];
      offenMelden();
      if (zeilen.length) listen.push({ sektorId, feldId, eintraege: zeilen, ownIds: true });
      continue;
    }
    if (typeof f.roh === 'undefined') continue;
    const wert = _datensatzVerweisEinlesen(def, f.roh, names, offen);
    offenMelden();
    // Named once: what offenMelden has already named does not come a second time.
    if (typeof wert === 'undefined') { if (!offen.length && !_emptyReference(f.roh)) verworfeneFelder.push({ name: typeof f.label === 'string' ? f.label : '', grund: 'verweis-ohne-angaben' }); continue; }
    felder.push({ sektorId, feldId, wert });
  }
  const titel = (ds.anlass && typeof ds.anlass.titel === 'string') ? ds.anlass.titel : '';
  return { felder, listen, verworfeneFelder, quelle: titel };
}
/* Ein Dokument aus einem Datensatz (`dokument: { art: 'dokument', modulId, zeilenId, daten }`) geht an das Dokumentmodul
   (dokumentModulDatensatzUebernehmen, Sub-Depot): es füllt Leeres und lässt Abweichendes stehen; die Abweichungen sieht die Person danach. */
function _einlesenDatensatzDokument(k) {
  const ds = _datensatzHuelle(k.text);
  const d = ds && ds.dokument;
  const herkunft = { quelle: k.nachEinlesen ? 'pdf-anhang' : 'datei', formatKennung: String((ds && ds.formatKennung) || ''),
    erstelltAm: String((ds && ds.erstelltAm) || ''), modulHerkunft: (ds && ds.modulHerkunft) || null };
  const uebernehmen = (typeof dokumentModulDatensatzUebernehmen === 'function') ? dokumentModulDatensatzUebernehmen : null;
  const aufruf = (personen) => {
    if (!(uebernehmen && d && typeof d === 'object' && d.art === 'dokument' && typeof d.modulId === 'string')) return null;
    try { return uebernehmen(d.modulId, d.daten, personen ? { zeilenId: d.zeilenId, herkunft, personen } : { zeilenId: d.zeilenId, herkunft }); }
    catch (e) { return null; }
  };
  const r = aufruf(null);
  if (!r || !r.ok) { ui.toast(importUngueltigNachricht(null), 'fehler'); if (k.ohneDaten) k.ohneDaten(); return; }
  /* Eine Person, die es im Depot noch nicht gibt, legt das Dokumentmodul nicht still an (r.personenOffen); ihr Feld wartet. Die Person
     wählt je Eintrag (p.schluessel, nie je Name: zwei gleichnamige Personen sind zwei Einträge): neu anlegen oder die gleichnamige aus
     dem Depot. Danach derselbe Datensatz noch einmal mit der Wahl; Geschriebenes kommt als „gleich“ zurück. */
  const offen = Array.isArray(r.personenOffen) ? r.personenOffen.filter((p) => p && typeof p.name === 'string' && p.name
    && typeof p.schluessel === 'string' && p.schluessel) : [];
  if (offen.length) {
    _datensatzPersonenWaehlen(offen, (personen) => {
      if (!personen) { _datensatzDokumentFertig(r, k); return; }   // ohne Wahl: Übernommenes bleibt, die Felder der Personen warten
      const r2 = aufruf(personen);
      if (!r2 || !r2.ok) { ui.toast(importUngueltigNachricht(null), 'fehler'); _datensatzDokumentFertig(r, k); return; }
      _datensatzDokumentFertig(r2, k);
    });
    return;
  }
  _datensatzDokumentFertig(r, k);
}
/* Je Eintrag eine Wahl (Schlüssel aus dem Dokumentmodul), nie je Name. Tragen zwei Einträge denselben Namen, nennt jeder seine Angaben
   aus der Datei, damit sie unterscheidbar sind, und keiner ist auf die gleichnamige Person im Depot vorgewählt: sonst würden zwei
   Menschen mit einem Klick still zu einer. */
function _datensatzPersonenWaehlen(offen, weiter) {
  const eintraege = [];
  for (const p of offen) if (!eintraege.some((x) => x.schluessel === p.schluessel)) eintraege.push(p);
  const mehrfach = (name) => eintraege.filter((x) => x.name === name).length > 1;
  const angaben = (p) => Object.keys(p.angaben || {}).filter((k) => k !== 'name' && k !== 'ref')
    .map((k) => p.angaben[k]).filter((w) => (typeof w === 'string' && w.trim()) || typeof w === 'number').map(String).join(' · ');
  const satz = (s, name) => String(s).replace('{name}', () => name);   // per Funktion: kein $-Muster aus dem Namen
  const koerper = eintraege.map((p, i) => {
    const g = p.gleichnamig ? String(p.gleichnamig) : null;
    const zwei = mehrfach(p.name);
    const zusatz = zwei ? angaben(p) : '';
    return '<fieldset class="datensatz-person"><legend>' + escapeHTML(satz(STRINGS.importDatensatzPersonOffen, p.name)) + '</legend>' +
      (zusatz ? textElement('p', 'class="einst-hint"', zusatz) : '') +
      (g ? '<label><input type="radio" name="ds-person-' + i + '" value="' + escapeHTML(g) + '"' + (zwei ? '' : ' checked') + '> ' + escapeHTML(satz(STRINGS.importDatensatzPersonVorhanden, p.name)) + '</label>' : '') +
      '<label><input type="radio" name="ds-person-' + i + '" value="anlegen"' + ((g && !zwei) ? '' : ' checked') + '> ' + escapeHTML(STRINGS.importDatensatzPersonAnlegen) + '</label></fieldset>';
  }).join('');
  ui.modal({ titel: STRINGS.importDatensatzPersonenTitel, koerperHTML: koerper, primaerLabel: STRINGS.dokumentUebernehmen,
    onAbbrechen: () => weiter(null),
    onPrimaer: (schliessen) => {
      const personen = Object.create(null);   // ohne Prototyp: ein Schlüssel wie __proto__ bleibt ein Schlüssel
      eintraege.forEach((p, i) => {
        // Ohne id: das Label umschließt das Feld, gelesen wird die Wahl der Gruppe im offenen Dialog (eine id je Zeile wäre dynamisch).
        const wahl = p.gleichnamig ? document.querySelector('#modal-inhalt input[name="ds-person-' + i + '"]:checked') : null;
        personen[p.schluessel] = (wahl && wahl.value === String(p.gleichnamig)) ? String(p.gleichnamig) : 'anlegen';
      });
      schliessen();
      weiter(personen);
    } });
}
function _datensatzDokumentFertig(r, k) {
  if (Array.isArray(r.gesetzt) && r.gesetzt.length) markiereUngespeichert(1);
  if (typeof renderContent === 'function') renderContent();
  if (k.nachEinlesen) k.nachEinlesen();
  const konflikte = Array.isArray(r.konflikte) ? r.konflikte : [];
  /* Nur „gleich“, nichts gesetzt: nichts Neues aus der Datei. Kein „schon vorhanden“ — eine Zeile kann gleich aussehen, weil die
     Datei nur einen Teil der Unterfelder trägt (Hinweis Sub-Depot/Pro, 30.11.2026). */
  const neu = Array.isArray(r.gesetzt) ? r.gesetzt.length : 0;
  if (!konflikte.length) { if (neu) stillGesichertMelden(STRINGS.importDatensatzDokumentFertig, 'ok'); else ui.toast(STRINGS.importDatensatzDokumentNichtsNeu, 'ok'); return; }
  const zeile = (x) => String(STRINGS.importDatensatzKonfliktZeile).replace(/\{(feld|bisher|datei)\}/g, (_, w) => String(
    w === 'feld' ? (typeof x.label === 'string' ? x.label : '') : w === 'bisher' ? (x.bisher == null ? '' : x.bisher) : (x.neu == null ? (x.datei == null ? '' : x.datei) : x.neu)));
  ui.modal({ titel: STRINGS.importKonfliktTitel, primaerLabel: STRINGS.btnSchliessen,
    koerperHTML: textElement('p', '', STRINGS.importDatensatzDokumentFertig) + '<ul>' + konflikte.map((x) => '<li>' + escapeHTML(zeile(x)) + '</li>').join('') + '</ul>' });
}
/* ── Rückwege der eingebetteten Fachstandard-Dateien (Einbettung, 30.11.2026) ─────────────────────────────────
   Ein PDF eines Wegs trägt die Datei, die sein Datei-Weg im Standard ausgibt; der Einleseweg liest sie zurück. Die
   Umkehrungen (U2-ADR-468, U2-ADR-471) stehen in formats/. Beide Erkenner prüfen das Profil, nicht nur
   „Bundle“, und gehen über den Erkenner-Rang vor fhir-ips, dessen Erkenner jedes Bundle nimmt. Probe:
   tests/einbettung-rueckweg-isik-kbv-pka.test.js. */
/* Die Einlese-Formate kommen aus den Format-Modulen (formatListe), auch die eigenen Formate des Depots: Datensatz, Voll-Depot, Antworten
   auf eigene Blätter, frühere Fassung. Der Kern hält ihre Leser (FORMAT_MECHANIK). */
const IMPORT_FORMAT_BY_ID = Object.freeze(Object.fromEntries(formatListe('import').map(f => [f.id, f])));
/* ══ VERSIONIERTE FORMAT-KENNUNGEN (F2 — Kette, Auftrag 2, Zug 2, 20.08.2026) ══════════════
   Bis heute ist die Kennung eines Formats sein blosser Name (`json`, `fhir-ips`). Eine
   Umbenennung ist damit ein BRUCH: im Übergabe-Protokoll einer Bürgerdatei steht
   `export:vcard-erste`, und nach einer Umbenennung zeigt dieser Eintrag ins Leere. Die Datei
   liegt allein beim Bürger — es gibt keine zweite Stelle, an der sich das nachziehen liesse.

   DIE FORM: `<id>@<version>`. Gespeichert wird ab Stufe 67 immer die versionierte Form; die
   alte, unversionierte bleibt LESBAR (`formatKennungAufloesen`), damit ein Depot, das nie
   durch die Stufe lief, weiter verstanden wird.

   DIE AUFLAGE AUS DER F1-ENTSCHEIDUNG, hier und nicht in einem Kommentar am Rand: Wird der
   dritte Leser gebaut, werden `json` und `vcard-erste` IM SELBEN ZUG mit umbenannt. Danach
   ist es teuer. Eine Umbenennung trägt den alten Namen in `fruehereKennungen` ein — das ist
   der einzige Weg, auf dem sie ohne Bruch möglich ist, und deshalb steht er im Code, nicht
   in einer Notiz. Siehe U2-ADR (Kette, Auftrag 2). */
const FORMAT_KENNUNG_VERSION_STANDARD = 1;
function formatKennung(def) {
  if (!def || typeof def.id !== 'string' || !def.id) return null;
  const v = Number.isInteger(def.kennungVersion) && def.kennungVersion >= 1 ? def.kennungVersion : FORMAT_KENNUNG_VERSION_STANDARD;
  return def.id + '@' + v;
}
/* Löst eine gespeicherte Kennung auf — versioniert, unversioniert oder unter einem früheren
   Namen. Liefert die Definition ODER null; NIE eine erfundene. Sucht in beiden Registern,
   weil ein Übergabe-Eintrag auf einen Export und ein Herkunfts-Vermerk auf einen Import
   zeigen kann — und der Suchraum gehört benannt (Pflicht 5). */
function formatKennungAufloesen(kennung) {
  if (typeof kennung !== 'string' || !kennung.trim()) return null;
  const roh = kennung.trim();
  const at = roh.lastIndexOf('@');
  const name = at > 0 ? roh.slice(0, at) : roh;
  const register = [EXPORT_FORMAT_BY_ID, IMPORT_FORMAT_BY_ID];
  for (const reg of register) if (Object.prototype.hasOwnProperty.call(reg, name)) return reg[name];
  for (const liste of [formatListe('export'), formatListe('import')]) {
    for (const def of liste) {
      const frueher = Array.isArray(def.fruehereKennungen) ? def.fruehereKennungen : [];
      for (const f of frueher) {
        const fn = String(f).split('@')[0];
        if (fn === name) return def;
      }
    }
  }
  return null;
}
// Die heute gültige Kennung eines Formats, auch wenn eine frühere übergeben wird (Vorlagen, Depot-Mitschriften, Protokolle,
// Textsatz-Schlüssel tragen sie noch). Unbekanntes kommt unverändert zurück — nie eine erfundene Kennung.
function formatKennungLesen(id) {
  if (typeof id !== 'string' || Object.prototype.hasOwnProperty.call(EXPORT_FORMAT_BY_ID, id) || Object.prototype.hasOwnProperty.call(IMPORT_FORMAT_BY_ID, id)) return id;
  const d = formatKennungAufloesen(id);
  return d ? d.id : id;
}
