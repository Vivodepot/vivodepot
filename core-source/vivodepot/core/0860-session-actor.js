
/* ── Urheberschaft pro Eintrag (U2-ADR-005) — Provenance-Kette ─────────────
   Jeder Datensatz trägt eine anhängende, UNVERÄNDERLICHE Liste von Stempeln.
   Jeder Stempel benennt die KONKRETE handelnde Person (Verweis auf data.menschen[],
   nicht nur eine Rolle), ihre Eigenschaft ('selbst' oder für eine andere Person, dann mit Grundlage)
   und den Zeitpunkt (ISO-8601). So bleibt über Verwalter-Wechsel (B → A → D) hinweg
   nachvollziehbar, wer was eingetragen hat. Die Feldnamen sind so gewählt, dass sie
   später die FHIR-Provenance speisen (akteur → agent.who, zeitpunkt → recorded,
   vollmachtsGrundlage → policy); die FHIR-Abbildung selbst wird hier NICHT gebaut.
   Die Liste lebt innerhalb von `data` — also innerhalb der verschlüsselten Daten,
   nie im Klartext und nie in separater Persistenz. */

// Sitzungs-Akteur: wer in dieser Sitzung handelt. RAM-only (nicht Teil von `data`);
// der Stempel-Verweis (akteur) zeigt auf die id der Person in data.menschen[].
let sitzungsAkteur = null;   // { personId, eigenschaft, vollmachtsGrundlage? } | null
// Acting for another person: the module entries stand at ACTING_PERSON, before the modes.
function actsForOther(entry) {
  const stored = entry && entry.eigenschaft;
  return !!stored && (ACTING_PERSON.storedValue ? stored === ACTING_PERSON.storedValue : stored !== 'selbst');
}
function _actingText(use, kind) {
  const texts = ACTING_PERSON[use] || {};
  const entry = _eigenerWert(texts, kind) || texts.ohne;
  return (entry && STRINGS[entry.satz]) || '';
}

function setzeSitzungsAkteur({ personId, eigenschaft, vollmachtsGrundlage } = {}) {
  if (!personId) throw _kennungsFehler('akteur-ohne-person');
  const forOther = !!eigenschaft && eigenschaft !== 'selbst' && eigenschaft === ACTING_PERSON.storedValue;
  if (eigenschaft !== 'selbst' && !forOther) {
    throw _kennungsFehler('akteur-eigenschaft-unbekannt', '', eigenschaft);
  }
  if (forOther && !vollmachtsGrundlage) {
    throw _kennungsFehler('akteur-ohne-vollmachtsgrundlage');
  }
  sitzungsAkteur = { personId, eigenschaft };
  if (forOther) sitzungsAkteur.vollmachtsGrundlage = vollmachtsGrundlage;
  return sitzungsAkteur;
}

function aktuellerSitzungsAkteur() { return sitzungsAkteur; }

// Stellt eine Person im zentralen Speicher data.menschen[] sicher und liefert ihre id.
// Form eines Eintrags: { id, name } — exakt wie von der ref-Auflösung erwartet.
function personSicherstellen(name, vorhandeneId) {
  if (!data) throw _keinDepotFehler();
  if (!Array.isArray(data.menschen)) data.menschen = [];
  if (vorhandeneId) {
    const treffer = data.menschen.find(m => m.id === vorhandeneId);
    if (treffer) return treffer.id;
  }
  const id = uuidV4();
  data.menschen.push({ id, name: (name || '').trim() });
  return id;
}

// Propagation (U2-ADR-008) — Personen-Mechanik.
// `personHinzufuegen({name, beziehung, birthDate, tel, email, adresse, aufgabe, fachrichtung, notariatsnummer, anmerkung})`
// legt einen Eintrag an. Pflichtfeld ist NUR der Name; alle weiteren Felder sind optional und werden
// nur gesetzt, wenn sie geliefert sind. Damit bleibt die schon vorhandene {id, name}-Form gültig
// (Urheberschaft/`akteur` unbeschadet), und Pflege/Erweiterung kommt additiv obendrauf.
// A1 (U2-ADR-021): KEINE `rolle` mehr am Register-Eintrag — die Rolle steckt im Feld, nicht an der Person.
// Eine übergebene `rolle` wird ignoriert (nicht in die Feld-Liste aufgenommen).
/* U2-ADR-117 (29.07.2026) — `institution` am Personen-Eintrag: WO arbeitet dieser Mensch.
   {ref:'<institutionen[].id>'} (optional zusätzlich `override` für Freitext ohne Register-Eintrag,
   die Form, die die Maske liefert). Zweck ist die Wiederverwendung, die C10 für die Sektorfelder
   hergestellt hat: eine Klinik, an der drei Ärzte hängen, ist EIN Eintrag — Adresse und Nummer
   stehen einmal, nicht dreimal, und eine Korrektur wirkt an allen dreien.

   ES STEHT BEWUSST NICHT IN DER SCHLÜSSELLISTE UNTEN, und das ist der ganze Punkt: die Schleife
   dort zwingt jeden Wert durch `String(...)`. Ein Verweis-Objekt wäre dort zu „[object Object]"
   geworden — genau die Fehlerklasse, die C10 an den vier Sektorfeldern beseitigt hat und gegen die
   `sektorFeldSetzen` seit A43 einen Typwächter trägt. Ein neues Objektfeld in eine
   String-Schleife zu hängen, sähe wie das kürzeste Diff aus und wäre der Fehler.

   Ein roher String wirft — aus demselben Grund und mit derselben Aussage wie dort. */
function _personInstitution(wert) {
  if (wert == null || wert === '') return undefined;      // nicht gesetzt / geleert
  if (typeof wert === 'string') {
    throw _kennungsFehler('person-institution-kein-verweis');
  }
  if (typeof wert !== 'object') throw _kennungsFehler('person-institution-kein-verweis');
  const ref = typeof wert.ref === 'string' ? wert.ref.trim() : '';
  const ov  = typeof wert.override === 'string' ? wert.override.trim() : '';
  if (!ref && !ov) return undefined;                      // leeres Verweis-Objekt = kein Verweis
  const out = {};
  if (ref) out.ref = ref;
  if (ov)  out.override = ov;
  return out;
}
// Der Patch der Inline-Neuanlage (Ref-Feld „+ Neue Person"); eigene Funktion, damit die Probe denselben Patch prüft.
// Seit dem einen Personen-Wähler (30.10.2026, Befund UX-PERSONENWAEHLER-DREIFACH) trägt jede Neuanlage auch das Telefon.
function personPatchAusInlineNeuanlage(name, geburtsdatum, geburtsjahr, tel) {
  const patch = { name: String(name == null ? '' : name).trim() };
  if (geburtsdatum) patch[entryField('born')] = String(geburtsdatum);
  if (geburtsjahr && String(geburtsjahr).trim()) patch[entryField('bornYear')] = String(geburtsjahr).trim();
  if (tel && String(tel).trim()) patch.tel = String(tel).trim();
  return patch;
}
// Die bestehende Person gleichen Namens (getrimmt, case-insensitiv), sonst null. Die Neuanlage bietet sie an, statt still eine
// zweite anzulegen (dasselbe Muster wie institutionFinden, M6).
function personFindenNachName(name) {
  const n = String(name == null ? '' : name).trim().toLowerCase();
  if (!n || !data || !Array.isArray(data.menschen)) return null;
  return data.menschen.find(p => p && typeof p.name === 'string' && p.name.trim().toLowerCase() === n) || null;
}
/* Ein getippter Name im Personen-Wähler (30.10.2026, Befund UX-PERSONENWAEHLER-DREIFACH). Der Usability-Durchlauf v963 tippte
   „Sabine“ in die Notfallkontakte; Enter legte eine zweite „Sabine“ ohne Telefon an, „Sabine Musterfrau“ mit Telefon blieb
   unverknüpft, die Karte stand ohne Nummer da. Jetzt: trifft der Name GENAU EINE Person aus „Meine Menschen“ — gleich, oder
   als Anfang ihres Namens oder eines Namensteils —, ist sie gemeint. Kein oder mehr als ein Treffer: '' (dann wählt die Nutzerin
   aus der Liste oder legt über die Maske mit Telefon an). */
function personAusEingabeFinden(name, selbstbezug) {
  const n = String(name == null ? '' : name).trim().toLowerCase();
  if (!n) return '';
  const alle = personenVorschlag(selbstbezug === undefined ? true : selbstbezug)
    .filter(p => typeof p.name === 'string' && p.name.trim());
  const klein = (p) => p.name.trim().toLowerCase();
  const gleich = alle.filter(p => klein(p) === n);
  if (gleich.length) return gleich.length === 1 ? gleich[0].id : '';
  // Anfang des Namens oder eines Namensteils: der Name wird dafür nicht zerlegt, gesucht wird die Eingabe nach einem Leerraum (U2-ADR-467).
  const anfang = /\s/.test(n) ? [] : alle.filter(p => (' ' + klein(p).replace(/\s+/g, ' ')).indexOf(' ' + n) >= 0);
  return anfang.length === 1 ? anfang[0].id : '';
}
// Die Maske der Neuanlage — EINE für alle Personenfelder: Name, Telefon, bei Kind-Feldern das Geburtsdatum.
function _personNeuMaskeHTML(fid, name, mitGeburt) {
  const geburtHTML = mitGeburt
    ? _datumDreifeldHTML('data-neu-geburtsdatum="' + escapeAttr(fid) + '"', ' aria-label="' + escapeAttr(STRINGS.refmSubGeburtsdatumLabel) + '"', DATUM_JAHR_MIN_GEBURT + '-01-01', _datumHeuteIso(), '', false) + ' ' +
      '<input type="text" inputmode="numeric" maxlength="4" size="6" data-neu-geburtsjahr="' + escapeAttr(fid) + '" placeholder="' + escapeAttr(STRINGS.refmSubGeburtsjahrPlatzhalter) + '"> '
    : '';
  // Beschriftung über jedem Feld, nicht nur als Platzhalter (Gestaltungsleitung 31.10.2026, S1); „Hinzufügen“ ist der Hauptknopf.
  return '<label><span>' + escapeHTML(STRINGS.refNeuePersonName) + '</span><input type="text" data-neu-name="' + escapeAttr(fid) + '" value="' + escapeAttr(name || '') + '"></label> ' +
    '<label><span>' + escapeHTML(STRINGS.refNeuePersonTel) + '</span><input type="tel" autocomplete="off" data-neu-tel="' + escapeAttr(fid) + '"></label> ' +
    geburtHTML +
    '<button type="button" class="btn btn-klein" data-neu-anlegen="' + escapeAttr(fid) + '">' + escapeHTML(STRINGS.btnHinzufuegen) + '</button> ' +
    '<button type="button" class="btn-dezent" data-neu-abbr="' + escapeAttr(fid) + '">' + escapeHTML(STRINGS.btnVerwerfen) + '</button>';
}
/* The keys of an entry that are stored as text, in this order (module `bereich-ablauf`, personEntries.stored). The reference to an institution
   and the two marks are written separately below. Without the list no given text is dropped: every one is stored under its own key. */
function storedRecordKeys(patch) {
  if (Array.isArray(PERSON_ENTRIES.stored) && PERSON_ENTRIES.stored.length) return PERSON_ENTRIES.stored;
  const marks = ['withhold', 'deceased'].map(recordMarkField);
  return Object.keys(patch).filter((k) => !['id', 'institution', ...marks].includes(k) && typeof patch[k] !== 'object');
}
function personHinzufuegen(patch) {
  _bearbeitenErlaubtPruefen();
  if (!data) throw _keinDepotFehler();
  if (!Array.isArray(data.menschen)) data.menschen = [];
  const id = uuidV4();
  const eintrag = { id, name: ((patch && patch.name) || '').trim() };
  if (patch) for (const k of storedRecordKeys(patch)) {
    if (k !== 'name' && patch[k] != null && patch[k] !== '') eintrag[k] = String(patch[k]);
  }
  const _inst = _personInstitution(patch && patch.institution);   // U2-ADR-117 — Objekt, nicht String
  if (_inst) eintrag.institution = _inst;
  // „Die Mappe bleibt drin — und der Kontakt bekommt eine Markierung" (13.08.2026),
  // Zug 2: Boolean, nicht String — aus demselben Grund NICHT in der Schleife oben. Nur `true`
  // wird gespeichert; Abwesenheit ist die Norm (kein `false` in jedem Eintrag).
  const withhold = recordMarkField('withhold');
  if (patch && withhold && patch[withhold] === true) eintrag[withhold] = true;
  const deceased = recordMarkField('deceased');   // a new person is not named in a power of attorney yet: no event needed
  if (patch && deceased && patch[deceased] === true) eintrag[deceased] = true;
  data.menschen.push(eintrag);
  markiereUngespeichert(1);   // an der Quelle
  return id;
}

// U2-ADR-065-Nachlauf (Bug 1): getippten Namen ins Register auflösen — bestehende Person
// (case-insensitiv, getrimmter Namensvergleich) wiederverwenden, sonst neu anlegen. Liefert die id.
// Gleicher Name = gleiche Person (bewusst; wer verschiedene Menschen gleichen Namens trennen will,
// wählt die bestehende Person explizit im Register-Select).
function personFindenOderAnlegen(name) {
  const n = String((name == null ? '' : name)).trim();
  if (!n) return '';
  if (!data) throw _keinDepotFehler();
  if (!Array.isArray(data.menschen)) data.menschen = [];
  const nl = n.toLowerCase();
  const vorhanden = data.menschen.find(p => p && typeof p.name === 'string' && p.name.trim().toLowerCase() === nl);
  if (vorhanden) return vorhanden.id;
  return personHinzufuegen({ name: n });
}
// Append-only auf konkrete Felder; wirft, wenn die Person nicht existiert. Pflegt OPTIONALE
// Felder (Telefon, E-Mail, Adresse, Fachrichtung, Notariatsnummer, Anmerkung). Der Name
// bleibt der Anker — wird er hier mit-aktualisiert, wirkt das in JEDEM Feld, das via ref auf
// diese Person verweist (Propagation). Andere Felder bleiben unangetastet.
// A1 (U2-ADR-021): kein `rolle`-Update mehr — rollenloses Register.
function personAktualisieren(id, patch) {
  _bearbeitenErlaubtPruefen();
  if (!data) throw _keinDepotFehler();
  const p = (data.menschen || []).find(m => m.id === id);
  if (!p) throw _kennungsFehler('person-nicht-gefunden', '', id);
  /* U2-ADR-467 (c): wer die alte Anschriftzeile ändert, hat eine andere Anschrift gemeint — ein Vorschlag, der aus der
     früheren Zeile stammt, wird verworfen statt still weiter angeboten. */
  const former = (MENSCHEN_REGISTER_FELD.unterFelder.find((u) => u.ersetztDurch) || {}).id;
  if (patch && former && patch[former] != null && String(patch[former]) !== String(p[former] == null ? '' : p[former])) anschriftVorschlagErledigen(p.id);
  if (patch) for (const k of storedRecordKeys(patch)) {
    if (patch[k] != null) p[k] = String(patch[k]);
  }
  /* U2-ADR-117 — s. `_personInstitution`. Hier gilt dieselbe Append-only-Semantik wie oben: ein
     NICHT übergebenes `institution` lässt den bestehenden Verweis stehen; ein übergebenes leeres
     (`''`, `null`, `{}`) LÖSCHT ihn. Ohne die zweite Hälfte wäre der Verweis einmal gesetzt und
     nie mehr wegzubekommen — dieselbe Überlegung, aus der `sektorFeldSetzen` das Leeren mit `''`
     ausdrücklich erlaubt. */
  if (patch && 'institution' in patch) {
    const _inst = _personInstitution(patch.institution);
    if (_inst) p.institution = _inst; else delete p.institution;
  }
  // „Die Mappe bleibt drin — und der Kontakt bekommt eine Markierung" (13.08.2026),
  // Zug 2: dieselbe Append-only-Semantik wie institution — `true` setzt,
  // `false`/fehlender Wert im übergebenen Schlüssel NIMMT ZURÜCK (löscht die
  // Eigenschaft, kein `false` stehen lassen — Abwesenheit ist die Norm).
  const withhold = recordMarkField('withhold');
  if (patch && withhold && withhold in patch) {
    if (patch[withhold] === true) p[withhold] = true; else delete p[withhold];
  }
  /* ══ „VERSTORBEN" — der fehlende Auslöser (U2-ADR-158, 21.08.2026) ══════════════════
     Die Achse, die Marken, die Verweise und der Anzeigetext standen seit dem 15.08.; was
     fehlte, war die Hand, die sie auslöst. `strings:ereignisAnlassTod.text` lag fertig und
     ungenutzt im Textsatz — „Eine hier eingetragene Person gilt als verstorben."

     DER SACHGRUND, und er ist der stärkste dieser Woche: Stirbt der Bevollmächtigte, ist die
     Vollmacht gegenstandslos. Das Produkt sagt das an anderer Stelle selbst — und meldete sich
     nicht.

     STRIKT GETRENNT VOM TOD DER INHABERIN. Dafür gibt es die Lebenslage Todesfall und die
     Depot-Übernahme; dieser Weg fasst sie nicht an, und der Wächter darunter hält das fest.

     DAS ZURÜCKNEHMEN LÖSCHT DIE ANLÄSSE NICHT. Ein Anlass ist die Aufzeichnung eines
     Ereignisses, keine Anzeige eines Zustands; die Bürgerin schliesst ihn dort, wo er steht
     (`data-prtm-ereignis-schliessen`). Ihn beim Zurücknehmen mitzulöschen hiesse, eine
     Prüfung stillzulegen, die sie vielleicht schon begonnen hat. */
  const deceased = recordMarkField('deceased');
  if (patch && deceased && deceased in patch) {
    const vorher = p[deceased] === true;
    if (patch[deceased] === true) {
      if (_inhaberPersonIdFinden() === p.id) {
        throw _kennungsFehler('inhaberin-nicht-verstorben');
      }
      p[deceased] = true;
      if (!vorher) ereignisMarkieren(_EVENT_ROLES.death, p.id, new Date());
    } else {
      delete p[deceased];
    }
  }
  markiereUngespeichert(1);   // an der Quelle
  return p;
}
// Personen-Vereinheitlichung (U2-ADR-022): Person aus dem Register entfernen. Refs auf diese
// Person werden NICHT mitgelöscht — `personName` toleriert unbekannte Refs (liefert '') → das
// referenzierende Feld zeigt leer (Entscheidung B: tolerieren). Der benennende Hinweis VOR dem
// Löschen kommt aus `personReferenzStellen`. Wirft, wenn die Person nicht existiert.
// „M5 und M6", Zug 1 (09.08.2026) — M5: die Inhaberin ist der Urheberschafts-Anker
// jedes Stempels (inhaberAkteurEtablieren) — würde sie gelöscht, verlören alle gestempelten
// Einträge ihren Bezugspunkt. Nutzt dieselbe Drei-Stufen-Auflösung wie der Wiedereintritt
// (_inhaberPersonIdFinden), nicht nur das oft ungesetzte data.inhaberPersonId direkt — geprüft:
// kein legitimer Weg im laufenden Depot ersetzt die Inhaberin (Eigentümerwechsel bedeutet in
// diesem Modell ein neues Depot, keine Mutation des laufenden).
function personLoeschen(id) {
  _bearbeitenErlaubtPruefen();
  if (!data) throw _keinDepotFehler();
  if (id && id === _inhaberPersonIdFinden()) throw _kennungsFehler('inhaberin-nicht-entfernbar');
  const vorher = (data.menschen || []).length;
  data.menschen = (data.menschen || []).filter(m => m.id !== id);
  if (data.menschen.length === vorher) throw _kennungsFehler('person-nicht-gefunden', '', id);
  anschriftVorschlagErledigen(id);   // U2-ADR-467: kein Vorschlag für eine Person, die es nicht mehr gibt
  markiereUngespeichert(1);   // an der Quelle
  return id;
}
/* ── U2-ADR-467: Anschrift-Vorschläge der Stufe 91 ────────────────────────────────────────────────────
   Die Stufe 91 legt aus einer bisherigen Anschriftzeile (identity.streetAddress/postcodeCity, menschen[].adresse)
   die Teile nur VOR, in `data.anschriftVorschlaege` — die Felder selbst bleiben leer. Ein Vorschlag verschwindet,
   sobald die Person ihn bestätigt (übernehmen, oder im Formular speichern) oder ablehnt (verwerfen), und wenn sie
   die alte Zeile ändert, aus der er stammt. Es bleibt kein Altbestand liegen.
   Träger: 'identity' oder die id einer Person. */
function anschriftVorschlag(traeger, quelle) {
  const v = (quelle || data || {}).anschriftVorschlaege;
  if (!v || typeof v !== 'object' || !traeger) return null;
  const e = traeger === _BEREICH_ORTE.person ? v[traeger] : (v.menschen && typeof v.menschen === 'object' ? v.menschen[traeger] : null);
  return (e && typeof e === 'object' && Object.keys(e).length) ? e : null;
}
// Entfernt den Vorschlag eines Trägers ganz, oder nur die genannten Teile. Leere Behälter verschwinden mit.
function anschriftVorschlagErledigen(traeger, teile) {
  const v = data && data.anschriftVorschlaege;
  if (!v || typeof v !== 'object' || !traeger) return;
  const istId = traeger === _BEREICH_ORTE.person;
  const e = istId ? v[traeger] : (v.menschen && v.menschen[traeger]);
  if (!e || typeof e !== 'object') return;
  if (Array.isArray(teile)) for (const t of teile) delete e[t];
  if (!Array.isArray(teile) || !Object.keys(e).length) {
    if (istId) delete v[traeger]; else delete v.menschen[traeger];
  }
  if (v.menschen && typeof v.menschen === 'object' && !Object.keys(v.menschen).length) delete v.menschen;
  markiereUngespeichert(1);
}
// Bestätigen: die vorgeschlagenen Teile gehen in die (noch leeren) Felder, der Vorschlag verschwindet.
function anschriftVorschlagUebernehmen(traeger) {
  _bearbeitenErlaubtPruefen();
  const e = anschriftVorschlag(traeger);
  if (!e) return false;
  const teile = Object.assign({}, e);
  if (traeger === _BEREICH_ORTE.person) {
    const id = _personDaten();
    // Herkunft: die eigene frühere Anschriftzeile der Person, von ihr bestätigt — also ihre Angabe, kein Einlesen.
    for (const [t, w] of Object.entries(teile)) if (ANSCHRIFT_TEILE.includes(t) && !(typeof id[t] === 'string' && id[t].trim())) sektorFeldSetzen(traeger, t, w, { eingabeArt: 'manuell' });
  } else {
    const p = (data.menschen || []).find((m) => m && m.id === traeger);
    if (!p) { anschriftVorschlagErledigen(traeger); return false; }
    const patch = {};
    for (const [t, w] of Object.entries(teile)) if (ANSCHRIFT_TEILE.includes(t) && !(typeof p[t] === 'string' && p[t].trim())) patch[t] = w;
    personAktualisieren(traeger, patch);
  }
  anschriftVorschlagErledigen(traeger);
  return true;
}
// Ablehnen: der Vorschlag verschwindet, kein Feld wird geschrieben.
function anschriftVorschlagVerwerfen(traeger) {
  _bearbeitenErlaubtPruefen();
  anschriftVorschlagErledigen(traeger);
}
// Wo wird diese Person referenziert? Liefert lesbare Fundstellen { sektor, feld } für den
// benennenden Lösch-Hinweis (Entscheidung B). Scannt Sektor-Person-Refs + ref:person-Unterfelder
// in Listen. Override-Strings zählen NICHT (eigenständiger Text, kein Lookup auf die id).
// Generischer Kern hinter personReferenzStellen — nach Entitätstyp parametrisiert (A210,
// Auftragskette 14.08.2026, Glied 9: institutionReferenzStellen braucht dieselbe Suche, nur für
// 'institution' statt 'person'; ein zweites, fast identisches 40-Zeilen-Original wäre Dopplung).
function _referenzStellen(id, entitaet) {
  const stellen = [];
  if (!data || !data.sektoren) return stellen;
  for (const sek of Object.values(SEKTOR_BY_ID)) {
    const sd = data.sektoren[sek.id]; if (!sd) continue;
    for (const sektion of (sek.sektionen || [])) {
      for (const feld of (sektion.felder || [])) {
        if (feld.typ === 'ref' && feld.entitaet === entitaet) {
          const r = sd[feld.id];
          if (r && typeof r === 'object' && r.ref === id) stellen.push({ sektor: sek.id, sektorLabel: sek.label, feld: feld.label });
        } else if (feld.typ === 'refMehrfach' && (feld.entitaet || 'person') === entitaet) {
          // M3 (M3/M4, 09.08.2026): bisher NICHT erfasst (s. Kommentar unten an
          // _personIrgendwoReferenziert — dort bewusst breiter für den Rollback-Wächter). Diese
          // Funktion ist die LESBARE Fundstellen-Liste; refMehrfach-Felder (erben,
          // bevollmaechtigter, Notfallkontakte, KI-Personen) sind genauso lesbare Fundstellen.
          const arr = Array.isArray(sd[feld.id]) ? sd[feld.id] : [];
          if (arr.some(e => e && typeof e === 'object' && e.ref === id)) {
            stellen.push({ sektor: sek.id, sektorLabel: sek.label, feld: feld.label });
          }
        } else if (feld.typ === 'liste' && Array.isArray(feld.unterFelder)) {
          const refSubs = feld.unterFelder.filter(u => u.typ === 'ref' && u.entitaet === entitaet);
          // M3: refMehrfach-Unterfelder in Listen (z. B. vorsorge_instrumente.bevollmaechtigter,
          // .ki_berechtigte_personen, .ki_nachlassverwalter — die drei häufigsten Vollmacht-/
          // Verfügungs-Personenverweise) — ohne diese wären genau die BMJ-Kernfelder unerfasst.
          const refMehrfachSubs = feld.unterFelder.filter(u => u.typ === 'refMehrfach' && (u.entitaet || 'person') === entitaet);
          if (!refSubs.length && !refMehrfachSubs.length) continue;
          for (const eintrag of (Array.isArray(sd[feld.id]) ? sd[feld.id] : [])) {
            for (const us of refSubs) {
              const r = eintrag && eintrag[us.id];
              if (r && typeof r === 'object' && r.ref === id) stellen.push({ sektor: sek.id, sektorLabel: sek.label, feld: uiPath([feld.label, us.label]) });
            }
            for (const us of refMehrfachSubs) {
              const arr = eintrag && Array.isArray(eintrag[us.id]) ? eintrag[us.id] : [];
              if (arr.some(e => e && typeof e === 'object' && e.ref === id)) {
                stellen.push({ sektor: sek.id, sektorLabel: sek.label, feld: uiPath([feld.label, us.label]) });
              }
            }
          }
        }
      }
    }
  }
  return stellen;
}
function personReferenzStellen(id) { return _referenzStellen(id, 'person'); }
// A210 (Auftragskette 14.08.2026, Glied 9) — dieselbe Suche für Institutionen, PLUS das
// Menschen-Register (U2-ADR-022, außerhalb von data.sektoren): 'institution' auf
// MENSCHEN_REGISTER_FELD ist die achte der acht lebendigen Fundstellen (Zug 0 des Auftrags löste
// den Widerspruch „7 vs. 8" in der Erhebung vom 13.08. auf — es sind 8). Generisch über
// unterFelder gesucht, kein hartkodiertes 'institution', damit ein künftiges zweites
// Institutions-Feld im Register automatisch mitgezählt wird.
function institutionReferenzStellen(id) {
  const stellen = _referenzStellen(id, 'institution');
  const institutionSubs = MENSCHEN_REGISTER_FELD.unterFelder.filter(u => u.typ === 'ref' && u.entitaet === 'institution');
  const menschenSek = SEKTOR_BY_ID[_BEREICH_ORTE.menschen];
  for (const m of (data && Array.isArray(data.menschen) ? data.menschen : [])) {
    for (const us of institutionSubs) {
      const r = m && m[us.id];
      if (r && typeof r === 'object' && r.ref === id) {
        stellen.push({ sektor: _BEREICH_ORTE.menschen, sektorLabel: menschenSek ? menschenSek.label : _bereichLabelText(_BEREICH_ORTE.menschen, ''), feld: uiPath([MENSCHEN_REGISTER_FELD.label, us.label]) });
      }
    }
  }
  return stellen;
}
// Karteileiche-Rollback (Vorgabe, keine tragende ADR — U2-ADR-091 nennt den Fall nur als
// offenen Verdachtsfall): „Wird diese Person IRGENDWO referenziert?" — der Wächter für den
// Karteileiche-Rollback beim Eintrags-Modal-Abbruch. BEWUSST breiter als personReferenzStellen:
// jenes sammelt nur lesbare Fundstellen aus `ref`/`liste›ref`-Feldern (für den Lösch-Hinweis) und
// erfasst refMehrfach (erben, bevollmaechtigter, Notfallkontakte, KI-Personen) NICHT. Hier zählt
// Die verschärfte Grenze: eine irgendwo verwendete Person wird NIE gelöscht, auch nicht, wenn
// sie in dieser Sitzung neu angelegt wurde. Darum ein struktur-generischer Tiefendurchlauf über den
// GESAMTEN Datensatz (außer den Registern selbst, wo die Person als {id}, nie als {ref} steht), der
// jedes {ref: id} findet — unabhängig davon, in welchem Feldtyp der Verweis wohnt (heutig oder künftig).
function _personIrgendwoReferenziert(id) {
  if (!id || !data || typeof data !== 'object') return false;
  const gesehen = new Set();
  let treffer = false;
  const geh = (o) => {
    if (treffer || !o || typeof o !== 'object' || gesehen.has(o)) return;
    gesehen.add(o);
    if (Array.isArray(o)) { o.forEach(geh); return; }
    if (o.ref === id) { treffer = true; return; }   // Verweis-Objekt {ref[, override]}
    for (const k in o) if (Object.prototype.hasOwnProperty.call(o, k)) geh(o[k]);
  };
  for (const k in data) {
    if (k === 'menschen' || k === 'institutionen') continue;   // Register: Entität als {id}, kein {ref}
    if (Object.prototype.hasOwnProperty.call(data, k)) geh(data[k]);
  }
  return treffer;
}
// Render-Helper: liefert den aktuellen ANZEIGE-Namen aus einem Ref-Objekt. `override` (String)
// hat Vorrang vor der Auflösung. Leere/unbekannte Refs liefern '' — der Render-Pfad zeigt dann
// die eine Leer-Phrase. Keine HTML-Escape hier (passiert beim Rendern).
// `voll`: die Anzeige in der eigenen App und die eigenen Erklärungen; ohne die Angabe gefiltert (s. personNameZurAusgabe).
// Gesetzt, während eine Ausgabe an andere gezeichnet wird: dann gilt kein `voll`.
let _nurFreigegebeneNamen = false;
// Läuft `fn` so, dass eine Freigabe (`voll`, `frei`, `sensibel`) für den zurückgehaltenen Namen nicht gilt.
function _mitGefiltertenNamen(fn) {
  const vorher = _nurFreigegebeneNamen;
  _nurFreigegebeneNamen = true;
  try { return fn(); } finally { _nurFreigegebeneNamen = vorher; }
}
/* The depot an output is drawn from. While the sheet for a circle is drawn it is the part for this circle, never the open depot: names, files, end
   dates and "explicitly none" were looked up in the open one, and the sheet named what the circle does not get (finding
   KREIS-PDF-NENNT-AUSDRUECKLICH-KEINE, 27.12.2026). Only around drawing without waiting. Test: tests/circle-sheet-draws-only-its-part.test.js. */
var _drawnDepot = null;
function _shownDepot() { return _drawnDepot || data; }
function _drawFrom(depot, fn) {
  const before = _drawnDepot;
  _drawnDepot = depot;
  try { return fn(); } finally { _drawnDepot = before; }
}
function _entryById(entries, id) { return (Array.isArray(entries) ? entries : []).find((m) => m && m.id === id); }
function _nameOfEntry(entries, id) { const p = _entryById(entries, id); return (p && p.name) || ''; }
function personName(refObj, voll) {
  if (!refObj) return '';
  if (typeof refObj === 'string') return refObj;            // toleranter Fallback: blanker String wirkt wie override
  if (typeof refObj.override === 'string' && refObj.override) return refObj.override;
  const shown = _shownDepot(), name = _nameOfEntry(shown && shown.menschen, refObj.ref);
  return ((voll === true && !_nurFreigegebeneNamen) || !name) ? name : personNameZurAusgabe(refObj.ref, name);
}
/* ── „Volle Personalie" (F8, die Freigabe 10.08.2026) ─────────────────────────────────────
   Mehrere amtliche Wortlaute (Vorsorgevollmacht, Betreuungsverfügung) verlangen für Vollmacht-
   geber/in UND jede referenzierte Person Name/Vorname, Geburtsdatum, Geburtsort, Adresse,
   Telefon/Telefax/E-Mail — bisher gab jede Stelle nur den bloßen Namen aus (personName()).
   Fehlende Teile werden im Satz OHNE sichtbare Lücke übersprungen — derselbe Weg wie
   _engineOpeningSentence, bewusst kein zweiter (die Produktentscheidung: eine gedruckte
   Leerzeile auf einem zu unterschreibenden Blatt ist ein Nachtragsrisiko, kein Service). Die
   Ausnahme (Name/Geburtsdatum fehlen der EIGENEN Partei ganz) sitzt nicht hier, sondern an den
   Dokument-Öffnern (_identitaetKernVollstaendig(), s. dort). */
/* Ein Satzstück der Personalien aus dem Modul `vorsorge-texte` (`personalien`), mit der Angabe an der Stelle {wert}. Der Wortlaut gehört zum
   deutschen Dokument und bleibt in jeder Sprache der Oberfläche gleich. Ohne Modul steht die Angabe allein. */
function _personalienStueck(schluessel, wert) {
  const vorlage = (_VORSORGE_TEXTE.personalien || {})[schluessel];
  return typeof vorlage === 'string' ? vorlage.replace('{wert}', () => wert) : wert;
}
function _personalienSatz(teile) {
  const roh = (v) => (typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()));
  const gebTeile = [];
  if (roh(teile.geburtsdatum)) gebTeile.push(_personalienStueck('am', _pvDatumLesbar(teile.geburtsdatum)));
  else if (/^\d{4}$/.test(roh(teile.geburtsjahr))) gebTeile.push(roh(teile.geburtsjahr));
  if (roh(teile.geburtsort)) gebTeile.push(_personalienStueck('in', roh(teile.geburtsort)));
  const geb = gebTeile.length ? _personalienStueck('geboren', gebTeile.join(' ')) : '';
  const kontakt = listedInDocument([roh(teile.telefon), roh(teile.email)].filter(Boolean));
  const stuecke = [
    roh(teile.name),
    geb,
    roh(teile.adresse) ? _personalienStueck('wohnhaft', roh(teile.adresse)) : '',
    kontakt,
  ].filter(Boolean);
  return listedInDocument(stuecke);
}
// Volle Personalie einer referenzierten Person aus data.menschen[] — wie personName(), aber mit
// allen im Register geführten Angaben statt nur dem Namen. `adresse` ist dort EIN Freitextfeld
// (kein strasse/plz_ort-Split wie bei identitaet).
function personVollzeile(refObj) {
  if (!refObj) return '';
  if (typeof refObj === 'string') return refObj;
  if (typeof refObj.override === 'string' && refObj.override) return refObj.override.trim();
  const p = (data && Array.isArray(data.menschen) ? data.menschen : []).find(m => m.id === refObj.ref);
  if (!p) return '';
  return _personalienSatz({ name: p.name, geburtsdatum: entryValue(p, 'born'), geburtsjahr: entryValue(p, 'bornYear'),
    geburtsort: entryValue(p, 'bornIn'), adresse: anschriftFuerAusgabe(p).zeile, telefon: p.tel, email: p.email });   // U2-ADR-467: Teile, sonst die Zeile
}
// Volle Personalie der eigenen Partei aus identitaet (Vollmachtgeber/in, Betreute/r) — gleiche
// Satzform wie personVollzeile(), andere Feldquelle (strasse+plz_ort statt adresse, telefon/email
// statt tel/email).
function _identitaetPersonalienSatz() {
  const id = _personDaten();
  const roh = (v) => (typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()));
  const name = identitaetAnzeigename(id);
  const adresse = anschriftFuerAusgabe(_BEREICH_ORTE.person, { sektoren: { [_BEREICH_ORTE.person]: id } }).zeile;   // U2-ADR-467: Teile, sonst die Zeilen
  return _personalienSatz({ name, geburtsdatum: personValue(id, 'born'), geburtsjahr: personValue(id, 'bornYear'), geburtsort: personValue(id, 'bornIn'),
    adresse, telefon: personValue(id, 'reachPhone'), email: personValue(id, 'reachMail') });
}
// Welche Kern-/Nebenangaben der eigenen Partei fehlen? `benoetigt` wählt die für das jeweilige
// Dokument relevante Teilmenge (PV nennt z. B. weder Geburtsort noch Telefon/E-Mail im Wortlaut).
function _identitaetLuecken(benoetigt) {
  const id = _personDaten();
  const roh = (v) => (typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()));
  // Welche Angaben zählen und wie sie heißen, nennt das Modul `bereich-ablauf` (`personGaps`). Ein Geburtsjahr ohne Tag zählt als vorhanden (`orYear`),
  // dasselbe Rückfall-Kriterium wie _personalienSatz.
  const there = (g) => (g.anyOf || []).some((m) => roh(personValue(id, m))) || (!!g.orYear && /^\d{4}$/.test(roh(personValue(id, g.orYear))))
    || (g.address === true && !!anschriftFuerAusgabe(_BEREICH_ORTE.person, { sektoren: { [_BEREICH_ORTE.person]: id } }).zeile);   // U2-ADR-467
  // A detail the module does not name counts as missing (the stricter side).
  return benoetigt.filter((k) => !_eigenerWert(_PERSON_GAPS, k) || !there(_PERSON_GAPS[k])).map((k) => STRINGS[(_eigenerWert(_PERSON_GAPS, k) || {}).text] || k);
}
const _PERSON_GAPS = _BEREICH_ABLAUF.personGaps || Object.freeze({});
// Kern-Gate (die Produktentscheidung, F8-Klärung 10.08.2026): fehlen Name UND/ODER Geburtsdatum der
// eigenen Partei, verliert das Blatt seine Aussage — die Dokument-Öffner erzeugen dann GAR NICHTS
// (statt mit Lücke). Telefon/Telefax/E-Mail gehören ausdrücklich NICHT zum Kern.
function _identitaetKernVollstaendig(needed) {
  // `needed`: what the document itself names (`kernGate` as a list); a detail that the module does not describe counts as missing.
  const core = [...new Set(Object.keys(_PERSON_GAPS).filter((k) => _PERSON_GAPS[k].core === true).concat(Array.isArray(needed) ? needed : []))];
  return core.length > 0 && _identitaetLuecken(core).length === 0;   // without the core details named, no document
}
// Hinweis-Absatz (gleicher Ort/gleiche Klasse wie der bestehende „Zum Wirksamwerden ausdrucken"-
// Hinweis in den *DokumentOeffnen()-Funktionen) für fehlende NEBEN-Angaben — kein Blocker, das
// Dokument wird trotzdem erzeugt, die Lücke bleibt im Satz stillschweigend weg (s. o.).
function _identitaetLueckenHinweisHTML(benoetigt) {
  const fehlt = _identitaetLuecken(benoetigt);
  if (!fehlt.length) return '';
  // Durchklick-Befund P-EN-8: STRINGS.identitaetLueckenHinweis trägt einen {felder}-Platzhalter
  // (kein amtlicher Wortlaut, keine Verwechslung mit {marke} — eigener, hier aufgelöster
  // Platzhalter) statt den bekannten Feldnamen fest einzubauen.
  return STRINGS.identitaetLueckenHinweis.replace('{felder}', escapeHTML(listed(fehlt)));
}
// Vorschlag für die Inline-Anlage/Dropdown: liefert Personen aus data.menschen[] als
// {id, name}-Paare. A1 (U2-ADR-021): rollenloses Register — KEIN Rollen-Filter mehr. Die
// Rolle ist Eigenschaft des FELDS, in dem die Person referenziert wird, nicht der Person.
// E2 D4 (15.07.2026): Die Inhaberin (`sitzungsAkteur.personId`) ist an der AUFRUFSTELLE
// ausgeschlossen, nicht im Register selbst (ADR-021 bleibt unberührt, Register bleibt
// rollenlos, bleibt vollständig — z. B. für den vCard-Gesamtexport). Grund: ein Verweis
// zeigt fast immer auf eine ANDERE Person (Gegenpartei) — die Erhebung zu den 27 Verweis-
// Feldern (Selbstbezug 15.07.) fand KEIN Feld, bei dem die Inhaberin selbst die
// legitime Antwort ist. `selbstbezug: true` (heute an keinem echten Feld gesetzt) hebt den
// Ausschluss für ein Feld auf, sobald ein solches Feld entsteht (z. B. ein künftiges
// Eigentümer-/Halter-/Kontoinhaber-Feld) — der Mechanismus steht, bevor er gebraucht wird.
function personenVorschlag(selbstbezug) {
  const liste = (data && Array.isArray(data.menschen) ? data.menschen : []);
  const eigeneId = sitzungsAkteur && sitzungsAkteur.personId;
  const gefiltert = selbstbezug ? liste : liste.filter(p => p.id !== eigeneId);
  return gefiltert.map(p => ({ id: p.id, name: p.name }));
}

/* ── Rechenbares Alter / abgeleitete Minderjährigkeit (U2-ADR-023) ───────────────
   Alter und Minderjährigkeit werden aus `birthDate` (bzw. dem Rückfall `yearOfBirthIfTheExactDayIs`)
   ABGELEITET, nie als Status gespeichert — ein gespeicherter Status könnte dem Datum
   widersprechen (Anti-Silo, eine Ebene tiefer als U2-ADR-021/022). Volles ISO-Datum →
   exaktes Alter; nur Geburtsjahr → Näherung, als `unsicher` markiert; nichts → unbekannt.
   `heute` ist injizierbar (Testbarkeit): Date | ISO-String | leer (= laufender Tag). Datums-
   Komponenten werden aus dem ISO-String GEPARST (keine TZ-Verschiebung über new Date(str)). */
function _datumTeile(wert) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(wert == null ? '' : wert));
  return m ? { y: +m[1], mo: +m[2], d: +m[3] } : null;
}
function _heuteTeile(heute) {
  if (typeof heute === 'string') { const t = _datumTeile(heute); if (t) return t; }
  /* `instanceof Date` NICHT verwenden (26.07.2026): der Kern laeuft im Test in einem eigenen
     VM-Kontext, und ein dort erzeugtes Date stammt aus einem anderen Realm — `instanceof` ist dann
     FALSCH. Die Funktion fiel still auf „heute" zurueck, und zwar OHNE Fehler.
     WARUM DAS SCHWERER WIEGT ALS EIN FALSCHER WERT: hier haengt die Altersrechnung dran. Ein Test,
     der ein festes Datum uebergibt, um eine Volljaehrigkeits-Grenze zu pruefen, haette gegen das
     echte Heute gemessen — und waere GRUEN GEWESEN, aus dem falschen Grund. Nicht rot, gruen. Das
     ist die Vakuum-Gruen-Form, und sie faellt nicht auf.
     Die heutigen Tests entgehen dem nur, weil sie STRINGS uebergeben (der Zweig darueber). Das ist
     Glueck, keine Absicht. Entenprobe statt Realm-Pruefung — dieselbe Form wie in `_exportTime`. */
  const d = (heute && typeof heute.getTime === 'function' && !isNaN(heute.getTime())) ? heute : new Date();
  return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate() };
}
// Geburtsjahr eines Eintrags: aus vollem Geburtsdatum, sonst aus dem Rückfall-Feld `yearOfBirthIfTheExactDayIs`.
function personGeburtsjahr(person) {
  if (!person) return null;
  const voll = _datumTeile(entryValue(person, 'born')), nurJahr = entryValue(person, 'bornYear');
  if (voll) return voll.y;
  const jr = /^(\d{4})$/.exec(String(nurJahr == null ? '' : nurJahr).trim());
  return jr ? +jr[1] : null;
}
// Exaktes Alter in Jahren — NUR bei vollem Geburtsdatum; sonst null (Näherung steckt in minderjaehrigkeit).
function personAlter(person, heute) {
  const g = person ? _datumTeile(entryValue(person, 'born')) : null;
  if (!g) return null;
  const h = _heuteTeile(heute);
  let alter = h.y - g.y;
  if (h.mo < g.mo || (h.mo === g.mo && h.d < g.d)) alter -= 1;   // Geburtstag dieses Jahr noch nicht erreicht
  return alter;
}
/* Das Alter der Volljährigkeit aus dem Ab-Werk-Modul des Rechtsraums (`regeln.volljaehrigAb`), nie aus einem Modul des Depots; sonst null.
   Die eine Quelle für Kinder-Liste, Übergabe-Termin und Ablage der Kind-Datei. */
function _volljaehrigAb() {
  try {
    const m = _rechtsraumModulDerZusammenstellung(), j = m && m.regeln && m.regeln.volljaehrigAb;
    return Number.isInteger(j) ? j : null;
  } catch (_) { return null; }
}
// { minderjaehrig: true|false|null, alter: <Jahre>|null, unsicher: bool }. `null` = nicht feststellbar, auch ohne Altersgrenze im Rechtsraum.
function minderjaehrigkeit(person, heute) {
  const grenze = _volljaehrigAb();
  const unter = (a) => (grenze == null ? null : a < grenze);
  const alter = personAlter(person, heute);
  if (alter != null) return { minderjaehrig: unter(alter), alter, unsicher: false };
  // Rückfall: nur Geburtsjahr bekannt → Näherung übers Kalenderjahr (Tag/Monat fehlen → unsicher).
  const jahr = personGeburtsjahr(person);
  if (jahr != null) {
    const naeh = _heuteTeile(heute).y - jahr;
    return { minderjaehrig: unter(naeh), alter: naeh, unsicher: true };
  }
  return { minderjaehrig: null, alter: null, unsicher: true };
}
// Kinder-Liste mit abgeleitetem Status je Zeile (Live-Filter-Substrat, U2-ADR-023). Löst die Kind-
// Referenz der Zeile (`kind.ref`) auf die Register-Person auf und leitet minderjährig/volljährig ab —
// KEIN gespeicherter Status. `heute` injizierbar. So liefert die minderjährig-gefilterte Sicht „unter 18"
// automatisch, ohne zweiten Topf.
function kinderMitStatus(heute) {
  const liste = _bereichOrtKinder();
  const menschen = (data && Array.isArray(data.menschen)) ? data.menschen : [];
  return liste.map((zeile, index) => {
    const ref = zeile && zeile.person && zeile.person.ref;
    const person = ref ? menschen.find(m => m.id === ref) : null;
    return { index, zeile, person, status: minderjaehrigkeit(person, heute) };
  });
}
// Live-Filter über die EINE Kinder-Liste: 'minderjaehrig' | 'volljaehrig' | 'alle'.
function kinderGefiltert(modus, heute) {
  const alle = kinderMitStatus(heute);
  if (modus === 'minderjaehrig') return alle.filter(x => x.status.minderjaehrig === true);
  if (modus === 'volljaehrig')   return alle.filter(x => x.status.minderjaehrig === false);
  return alle;
}

// U2-ADR-036 (C): Read-only Roll-up der gesetzlichen Vertretung. Leitet sie PRO minderjährigem Kind
// aus der Kinder-Liste ab (sorgerecht_kind) — die einzige Quelle; das frühere globale Feld entfiel.
// Reine Anzeige (keine Eingabe-Affordanz, keine zweite Schreibquelle). Leer → '' (kein Block).
// Die Wörter je Angabe stehen im Modul `vorsorge-texte` (`sorgerecht`, `vertretung`); welche Angabe je Art gezeigt wird, sagt `representation-rules`.
// U2-ADR-109 — Anzeige-Labels der Vertretungs-Grundlage bei betreuten Erwachsenen. Die
// Paragrafen stehen dabei, weil sie den Umfang bestimmen: eine Betreuung reicht nur so weit,
// wie das Gericht sie gesetzt hat (§ 1815), eine Notvertretung nur auf Gesundheit und sechs
// Monate (§ 1358).
/* U2-ADR-109 (Weg A) — der Minderjährigkeits-Filter ist WEG. Er stand hier, solange die Liste nur
   Kinder trug. Jetzt trägt sie auch betreute Erwachsene, und eine Übersicht mit der Überschrift
   „Gesetzliche Vertretung", die einen betreuten Elternteil verschweigt, wäre eine Lücke ohne
   Hinweis — dieselbe Klasse wie die Medizinprodukte-Sektion, die „nichts hinterlegt" behauptete.
   Je Zeile zeigt sie die Angabe, die zur Art passt: elterliche Sorge bei Kindern, Grundlage der
   Vertretung bei Erwachsenen. `minderjaehrigkeit()` wird weiterhin gebraucht — aber nicht mehr als
   Türsteher der ganzen Übersicht. */
function schutzbefohleneRollupHTML(heute) {
  const alle = kinderMitStatus(heute);
  if (!alle.length) return '';
  // Posten 52 (Nachtrag): h3 statt h4 — der umgebende Sektions-Titel ist seit heute h2
  // (renderSektor-Aufruf :23015, innerhalb sek.id 'kinder-sek'), ein h4 hier übersprang keine
  // Ebene mehr direkt, aber die relative Tiefe verschob sich mit — h2 → h4 wäre der neue Sprung.
  let h = '<div class="schutzbefohlene-rollup"><h3>' + escapeHTML(STRINGS.schutzbefohleneRollupTitel) + '</h3>';
  h += textElement('p', 'class="sektion-hint"', STRINGS.schutzbefohleneRollupHint);
  h += '<ul class="rollup-liste">';
  for (const x of alle) {
    const name = (x.person && x.person.name) || STRINGS.leerZustand;
    const z = x.zeile || {};
    const shown = (REPRESENTATION_RULES.overview || []).find((o) => Object.keys(o.when || {}).every((f) => z[f] === o.when[f]));
    const value = shown && z[shown.field];
    const text = value ? (_eigenerWert(_VORSORGE_TEXTE[shown.labels] || {}, value) || String(value)) : STRINGS.schutzbefohleneRollupOffen;
    // Ehegattennotvertretung: der berechnete Ablauf steht MIT in der Übersicht — ein stiller
    // abgelaufener Eintrag in einem Notfall-Dokument wäre eine Falschaussage (U2-ADR-109).
    const ablauf = representationExpiryText(z, heute);
    // „Drei Nachzüge" (14.08.2026), Zug 2: die Reichweiten-Beschränkung (§ 1358 Abs. 1
    // BGB — nur Gesundheitsangelegenheiten) ist eine Rechtsauskunft über die GEWÄHLTE Grundlage,
    // unabhängig davon, ob ein Datum eingetragen ist und der Ablauf berechnet werden konnte.
    const expiry = _representationExpiry(z);
    const nurGesundheit = (expiry && STRINGS[expiry.note.satz]) || '';
    h += '<li>' + escapeHTML(name) + ' — ' + escapeHTML(text)
       + (ablauf ? ' <span class="vd-stand">(' + escapeHTML(ablauf) + ')</span>' : '')
       + (nurGesundheit ? ' <span class="vd-stand">' + escapeHTML(nurGesundheit) + '</span>' : '')
       + '</li>';
  }
  return h + '</ul></div>';
}

/* U2-ADR-109 — § 1358 BGB Abs. 3 Nr. 4: die Ehegattennotvertretung ERLISCHT, wenn mehr als sechs
   Monate seit dem ärztlich festgestellten Zeitpunkt vergangen sind. Sie deckt zudem nur
   Gesundheitsangelegenheiten (Abs. 1).
   BERECHNET, NIE GESPEICHERT — U2-ADR-023 bleibt unberührt: ein abgelegtes Ablaufdatum veraltete
   in dem Moment, in dem es abgelegt wird. Ohne diesen Hinweis darf das Feld nicht gebaut werden:
   ein stiller abgelaufener Eintrag in einem Notfall-Dokument ist schlimmer als kein Eintrag.
   Gibt '' zurück, wenn die Zeile keine Notvertretung ist oder kein Datum trägt.
   Which ground expires, from which date, by which entry of the Rechtsraum catalogue and with which texts is named by the module
   `representation-rules` (expiry, 23.12.2026). */
function _representationExpiry(row) {
  const rule = REPRESENTATION_RULES.expiry;
  return (rule && row && _eigenerWert(rule.grounds, row[rule.field])) || null;
}
function representationExpiryText(zeile, heute) {
  const expiry = _representationExpiry(zeile);
  if (!expiry) return '';
  const since = zeile[REPRESENTATION_RULES.expiry.sinceField];
  const roh = typeof since === 'string' ? since.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(roh)) return '';
  const start = new Date(roh + 'T00:00:00Z');
  if (isNaN(start)) return '';
  // U2-ADR-121 (Posten 3): die Sechsmonatsfrist kommt aus dem Rechtsraum-Katalog, nicht mehr aus
  // einem festen Literal — derselbe Wert wie zuvor, jetzt an einer Stelle geführt.
  // U2-ADR-121 (Posten 7, Unbekannt-Skip): geschützter Zugriff statt Punkt-Notation — fehlt der
  // Katalog-Wert, gibt es keinen Ablauf-Hinweis statt eine TypeError/Invalid-Date-Falschaussage.
  // U2-ADR-254 (04.09.2026): `zeile` trägt seit ADR-121 Punkt 5 ihren eigenen
  // gestempelten Rechtsraum — diese Stelle fragte ihn bisher nie ab, sondern immer 'DE', selbst
  // wenn das Instrument als anderer Rechtsraum gestempelt war (Fund „ankommt, wirkt nicht").
  // Fehlt das Feld (Alt-Daten vor dem Stempel), gilt der Rechtsraum der Zusammenstellung — U2-ADR-121 Punkt 6, R1 (09.10.2026):
  // kein fester Rückfall auf 'DE'; ohne Rechtsraum der Zusammenstellung gibt es keinen Ablauf-Hinweis.
  const rechtsraum = (zeile.rechtsraum == null) ? _rechtsraumDerZusammenstellung() : zeile.rechtsraum;
  const monate = _rechtsraumKatalogLesen(expiry.instrument, rechtsraum, ...expiry.months);
  if (typeof monate !== 'number') return '';
  const ende = new Date(start);
  ende.setUTCMonth(ende.getUTCMonth() + monate);
  /* `instanceof Date` NICHT verwenden: der Kern laeuft im Test in einem eigenen VM-Kontext, und
     ein dort uebergebenes Date stammt aus einem anderen Realm — `instanceof` ist dann FALSCH, und
     die Funktion faellt stillschweigend auf „heute" zurueck. Ein Ablauf-Hinweis, der immer das
     aktuelle Datum nimmt, waere genau die Falschaussage, gegen die er gebaut ist. Entenprobe
     stattdessen — dieselbe Form, die `_exportTime` schon benutzt. */
  const jetzt = (heute && typeof heute.getTime === 'function' && !isNaN(heute.getTime())) ? heute : new Date();
  const letzterTag = ende.toISOString().slice(0, 10);
  // Eine Frist aus dem Recht des Rechtsraums, im Datumsformat desselben Rechtsraums (05.10.2026).
  const datum = rechtstextDatumAnzeigen(letzterTag, rechtsraum);
  return satzMit(STRINGS[(heuteLokal(jetzt) > letzterTag ? expiry.expired : expiry.running).satz], { datum });
}

/* ── W-7, vier Fristen („W-7 und W-12", 09.08.2026, Zug 3) ─────────────────────────
   Dieselbe Linie wie representationExpiryText oben (U2-ADR-109): BERECHNET, NIE GESPEICHERT. Ein
   abgelegtes Ablaufdatum veraltete in dem Moment, in dem es abgelegt wird — U2-ADR-023 bleibt
   unberührt. Jede der vier Funktionen liest ein einziges Bezugsdatum und gibt '' zurück, wenn
   es fehlt oder ungültig ist — kein Erfinden eines Datums, das niemand eingetragen hat. */

// Reine Datumsarithmetik, UTC (keine Zeitzonen-Verschiebung durch lokale DST-Regeln).
function _fristDatumGueltig(roh) {
  if (typeof roh !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(roh)) return null;
  const d = new Date(roh + 'T00:00:00Z');
  return isNaN(d) ? null : d;
}
function _fristPlusTage(roh, tage) {   // Kalender-Arithmetik auf einem gespeicherten Datum, UTC hinein und heraus
  const d = _fristDatumGueltig(roh); if (!d) return null;
  d.setUTCDate(d.getUTCDate() + tage);
  const zwei = (n) => String(n).padStart(2, '0');
  return String(d.getUTCFullYear()).padStart(4, '0') + '-' + zwei(d.getUTCMonth() + 1) + '-' + zwei(d.getUTCDate());
}
function _fristPlusWochen(roh, wochen) {
  const d = _fristDatumGueltig(roh); if (!d) return null;
  d.setUTCDate(d.getUTCDate() + wochen * 7);
  return d.toISOString().slice(0, 10);
}
// Monate und Jahre: derselbe Tag im Zielmonat; fehlt er (31.01. + 1 Monat, 29.02. + 1 Jahr), gilt das Monatsende, kein Überlauf
// in den Folgemonat. Reine Kalenderrechnung.
function _fristPlusMonate(roh, monate) {
  const d = _fristDatumGueltig(roh); if (!d) return null;
  const tag = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + monate);
  d.setUTCDate(Math.min(tag, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString().slice(0, 10);
}
function _fristPlusJahre(roh, jahre) { return _fristPlusMonate(roh, 12 * jahre); }
// Werktage: welche Wochentage nicht mitzählen, sagt das Rechtsraum-Modul (`regeln.arbeitsfreieWochentage`); ohne die Angabe gibt es kein
// Datum. Gesetzliche Feiertage sind hier NICHT abgebildet
// (kein Feiertagskalender im Kern); die berechnete Frist kann darum an einem Feiertag liegen und ist
// in diesem Randfall zu großzügig (später als die echte Frist).
function _arbeitsfreieWochentage() {
  const m = _rechtsraumModulDerZusammenstellung(), frei = m && m.regeln && m.regeln.arbeitsfreieWochentage;
  return Array.isArray(frei) ? frei : null;
}
function _fristPlusWerktage(roh, anzahl) {
  const d = _fristDatumGueltig(roh), frei = _arbeitsfreieWochentage(); if (!d || !frei) return null;
  let verbleibend = anzahl;
  while (verbleibend > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (!frei.includes(d.getUTCDay() || 7)) verbleibend--;
  }
  return d.toISOString().slice(0, 10);
}
function _fristFaelligkeitText(faelligIso, heute) {
  if (!faelligIso) return '';
  const jetzt = (heute && typeof heute.getTime === 'function' && !isNaN(heute.getTime())) ? heute : new Date();
  // The last day counts in full: calendar days are compared, today in local time.
  return satzMit(heuteLokal(jetzt) > faelligIso ? STRINGS.fristAbgelaufen : STRINGS.fristFaelligAm, { datum: datumAnzeigen(faelligIso) || faelligIso });
}
/* A419 Weg 2 (21.08.2026): die vier hart verdrahteten Fristfunktionen sind ENTFALLEN. Ihre
   Rechtsgrundlagen stehen jetzt als `fristRegel` an den Felddefinitionen selbst — such nach
   `fristRegel:` im Katalog. Was hier bleibt, ist die Arithmetik darüber (`_fristPlus*`,
   `_fristFaelligkeitText`), die von der geschlossenen Dauer-Grammatik `FELD_FRIST_DAUER_FORM` benutzt wird.

   EIN OFFENER PUNKT WANDERT MIT und ist NICHT gelöst: § 1944 BGB kennt bei Auslandsbezug sechs
   MONATE statt sechs Wochen. Die App kennt keinen Auslandsbezug-Indikator; der Sechs-Wochen-Wert
   ist im Auslandsfall zu KURZ — die gefährlichere Richtung. Bleibt eine Produktentscheidung, nicht
   stillschweigend gelöst. */
/* Nachfolge-ADR zu U2-ADR-314 (12.12.2026): DER GÜLTIGKEITS-VORSCHLAG TRÄGT SEINE ZAHLEN AM FELD.
   Der Kern kennt keine Ausweis- oder Passdauer mehr. Die Regel steht als Zahlen mit Fundstelle
   an der Felddefinition im Bereich-Template (`gueltigkeitVorschlag`), ein Rechtsraum-Modul kann
   sie über denselben Slot wie die Fristen überlagern:

     { ausFeld, monate, quelle }                                  unbedingte Dauer
     { ausFeld, monate, altersgrenzeJahre, monateUnterGrenze, quelle }
                                                                  bedingt: unter der Altersgrenze
                                                                  BEI AUSSTELLUNG gilt monateUnterGrenze

   Die Bedingung ist keine Bedingungssprache. Das Modul bringt nur Zahlen; das Alter rechnet der
   Kern selbst, immer gegen das Geburtsdatum der Person (`identity.birthDate`). Kein Modul kann ein
   anderes Feld als Bezug nennen, also auch nicht über Bereiche hinweg lesen.

   VORSCHLAGEN, NIE SETZEN. Fehlt ein Datum, das die Regel braucht, gibt es keinen Vorschlag —
   kein Erfinden eines Bezugsdatums, kein Raten der Altersstufe. */
function _gueltigkeitGeburtsdatum() {
  return _personDaten()[_BEREICH_ORTE.geburtsdatum] || '';
}

function feldGueltigkeitVorschlagPruefen(roh) {
  if (!roh || typeof roh !== 'object') return { regel: null, verworfen: null };
  if (typeof roh.ausFeld !== 'string' || !roh.ausFeld.trim()) return { regel: null, verworfen: '(ohne ausFeld)' };
  if (!Number.isInteger(roh.monate) || roh.monate < 1 || roh.monate > 1200) {
    return { regel: null, verworfen: (roh.monate == null ? '(ohne monate)' : String(roh.monate)) };
  }
  /* Die Altersstufe kommt nur ganz: Grenze UND Dauer darunter, beide ganze Zahlen im Rahmen.
     Eine halbe Angabe wird verworfen, nicht zur unbedingten Regel umgedeutet — sonst bekäme
     eine Person unter der Grenze still die längere Dauer. */
  const hatGrenze = roh.altersgrenzeJahre != null;
  const hatUnter = roh.monateUnterGrenze != null;
  if (hatGrenze !== hatUnter) return { regel: null, verworfen: '(altersstufe)' };
  if (hatGrenze) {
    if (!Number.isInteger(roh.altersgrenzeJahre) || roh.altersgrenzeJahre < 1 || roh.altersgrenzeJahre > 130) {
      return { regel: null, verworfen: String(roh.altersgrenzeJahre) };
    }
    if (!Number.isInteger(roh.monateUnterGrenze) || roh.monateUnterGrenze < 1 || roh.monateUnterGrenze > 1200) {
      return { regel: null, verworfen: String(roh.monateUnterGrenze) };
    }
  }
  /* Ohne Fundstelle keine Dauer. Der Kern kann die Quelle nicht PRÜFEN, aber er kann
     verlangen, dass eine dasteht. Wer keine hat, lässt die Angabe weg. */
  if (typeof roh.quelle !== 'string' || !roh.quelle.trim()) return { regel: null, verworfen: '(ohne quelle)' };
  return { regel: roh, verworfen: null };
}

/* Wie viele Monate gelten für DIESES Ausstellungsdatum? 0 heißt: kein Vorschlag. */
function _gueltigkeitVorschlagMonate(regel, ausstellung) {
  if (!regel) return 0;
  if (regel.altersgrenzeJahre == null) return regel.monate;
  const aus = _fristDatumGueltig(ausstellung);
  const geb = _fristDatumGueltig(_gueltigkeitGeburtsdatum());
  if (!aus || !geb) return 0;
  let alterBeiAusstellung = aus.getUTCFullYear() - geb.getUTCFullYear();
  const vorGeburtstag = (aus.getUTCMonth() < geb.getUTCMonth())
    || (aus.getUTCMonth() === geb.getUTCMonth() && aus.getUTCDate() < geb.getUTCDate());
  if (vorGeburtstag) alterBeiAusstellung--;
  return alterBeiAusstellung < regel.altersgrenzeJahre ? regel.monateUnterGrenze : regel.monate;
}

/* U2-ADR-314 — die Rechtsraum-Überlagerung für den Gültigkeits-Vorschlag, aus DEMSELBEN Slot
   wie `_rechtsraumFristRegel` (U2-ADR-307): ein Rechtsraum ist EINE Sache, nicht zwei Module. */
function _rechtsraumGueltigkeitVorschlag(kennung) {
  const u = _rechtsraumUeberlagerungModul();
  if (!u || typeof u !== 'object' || !u.felder || typeof kennung !== 'string' || !kennung) return null;
  const roh = u.felder[kennung];
  if (!roh || typeof roh !== 'object') return null;
  const geprueft = feldGueltigkeitVorschlagPruefen(roh.gueltigkeitVorschlag);
  return geprueft.regel || null;
}

/* Die geltende Regel eines Felds: zuerst die Überlagerung des Rechtsraums, sonst die
   Felddefinition. Beide laufen durch denselben Prüfer. */
function _feldGueltigkeitRegel(sektorId, feldId) {
  const ueber = _rechtsraumGueltigkeitVorschlag(sektorId + '.' + feldId);
  if (ueber) return ueber;
  const f = (typeof feldDefFuer === 'function') ? feldDefFuer(sektorId, feldId) : null;
  return feldGueltigkeitVorschlagPruefen(f && f.gueltigkeitVorschlag).regel;
}

function feldGueltigkeitVorschlag(sektorId, feldId) {
  try {
    const regel = _feldGueltigkeitRegel(sektorId, feldId);
    if (!regel) return '';
    const sd = (data && data.sektoren && data.sektoren[sektorId]) || {};
    // Schnitt Glied 1 (22.08.2026): trägt `ausFeld` selbst `giltAb`, liegt der Wert in
    // `feldGueltigkeit…von`, nicht mehr im Bereich — dieselbe Auflösung wie überall im Kern.
    const ausstellung = feldRohwert(sektorId, regel.ausFeld, sd);
    const monate = _gueltigkeitVorschlagMonate(regel, ausstellung);
    if (!monate) return '';
    return _fristPlusMonate(ausstellung, monate) || '';
  } catch (e) { return ''; }
}

/* Derselbe Rechenweg, andere Ausgabe: der Text sagt es der Person, `feldGueltigkeitVorschlag`
   füllt das Eingabefeld vor. Eine Dauer, die keine ganzen Jahre ergibt, bekommt keinen Text,
   weil der Satz in Jahren spricht; der Vorschlagswert bleibt davon unberührt. */
function _gueltigkeitVorschlagText(sektorId, feldId, sektorDaten) {
  const regel = _feldGueltigkeitRegel(sektorId, feldId);
  if (!regel) return '';
  const ausstellung = feldRohwert(sektorId, regel.ausFeld, sektorDaten);
  const monate = _gueltigkeitVorschlagMonate(regel, ausstellung);
  if (!monate || monate % 12 !== 0) return '';
  const vorschlag = _fristPlusMonate(ausstellung, monate);
  if (!vorschlag) return '';
  return STRINGS.ausweisGueltigkeitVorschlagText
    .replace('{jahre}', String(monate / 12)).replace('{datum}', _datumDeutsch(vorschlag));
}

/* ── A419 Weg 2 (21.08.2026): die Rechtsfrist steht AM FELD, nicht in einem Namens-`switch` ──
   Der Vorgänger-Dispatcher verzweigte über die Feld-KENNUNG. Das ging gut, solange jede der sechs
   Kennungen im Katalog genau einmal vorkam — gemessen in A419. Es geht nicht mehr gut, sobald ein
   künftiges Feld eine davon in einem anderen Bereich trägt: es erbte stillschweigend eine fremde
   Rechtsfrist. Und ein angedocktes Modul-Feld erreichte der `switch` ohnehin nie.

   Bauart wie `gueltigkeitVorschlag` (A294-Linie) und die Feld-Marken: eine GESCHLOSSENE Werteliste
   für die Dauer, eine unbekannte Dauer erfindet keine Frist, sondern gibt keinen Hinweis — und
   wird benannt statt verschluckt. Die Fundstelle des Gesetzes steht als `quelle` daneben; sie wird
   nicht gerendert, sie belegt die Zahl an der Stelle, an der die Zahl steht.

   `abFeld` ist OPTIONAL, und darin liegt Weg 2. Fehlt es, rechnet die Regel auf dem EIGENEN Wert
   des Feldes — der Fall „das Feld speichert den ANFANG der Frist, nicht ihr Ende“, den Weg 1
   (A420, Marke `frist` auf Endedaten) nicht erreicht. Steht `abFeld`, hängt der Hinweis an dem
   Feld, an dem die Frist fachlich sichtbar gehört, und liest das Datum aus einem Nachbarfeld
   DESSELBEN Datensatzes — kein bereichsübergreifender Griff, kein Bereichsname im Vergleich. */
/* Nachtrag 13.12.2026: die Dauer ist eine GESCHLOSSENE GRAMMATIK statt einer Liste —
   P<n>D (Kalendertage), P<n>W (Wochen), P<n>M (Monate), P<n>Y (Jahre, Nachtrag 19.12.2026), P<n>WERKTAGE, mit n von 1 bis 99. Welche
   Norm eine Dauer trägt, steht im Template (`quelle` an der Regel), nicht im Kern; der Kern kennt
   nur die Rechnung. Was nicht in die Grammatik passt, gibt keinen Hinweis und wird benannt.
   `FELD_FRIST_DAUER_FORM` und `_FRIST_EINHEIT_RECHNER` stehen am Anfang des Skripts (nach `_eigenerWert`):
   die Ab-Werk-Saat prüft Rechtsraum-Module schon beim Laden, hier stünden sie in der TDZ (RR-FRIST-KERNSTART). */
function _fristDauerRechner(dauer) {
  const m = typeof dauer === 'string' ? FELD_FRIST_DAUER_FORM.exec(dauer) : null;
  if (!m) return null;
  const rechne = _eigenerWert(_FRIST_EINHEIT_RECHNER, m[2]);
  const n = Number(m[1]);
  return (roh) => rechne(roh, n);
}
/* Verworfenes wird BENANNT, nicht verschluckt — dieselbe Zusage wie `feldMarkenPruefen`. Rein und
   ohne UI, damit ein Modul mit einem Tippfehler in der Dauer nicht aussieht wie eines ohne Regel. */
function feldFristRegelPruefen(roh) {
  if (!roh || typeof roh !== 'object') return { regel: null, verworfen: null };
  if (!_fristDauerRechner(roh.dauer)) {
    return { regel: null, verworfen: (roh.dauer == null ? '(ohne Dauer)' : String(roh.dauer)) };
  }
  return { regel: roh, verworfen: null };
}
/* Dispatcher: EIN Aufrufpunkt für beide Renderer. Nimmt die FELDDEFINITION — dann gilt die
   deklarative Regel, gleich ob eingebaut oder angedockt. Die Zeichenketten-Form bleibt für die
   zwei Gültigkeits-VORSCHLÄGE, die keine Fristen sind. */
/* ══════════════════════════════════════════════════════════════════════════
   U2-ADR-307 — die Rechtsraum-Ueberlagerung fuer Feld-Fristen.

   WARUM SIE NOETIG IST: eine Frist steht heute IM FELD (`feldOderId.fristRegel`),
   also ist der Fristhinweis so rechtsraum-blind wie das Feld. Das ist kein
   Versehen, sondern die Bauart — und sie traegt, solange es nur einen Rechtsraum
   gibt. Das Produktmodell sieht aber vor:

     Geruest + VD Privat + VD dt. Rechtsraum + Sprache de
     Geruest + VD Privat + VD IT Rechtsraum  + Sprache it

   Ein Rechtsraum-Modul, das keine Frist aendern kann, waere dekorativ. In einem
   italienischen Rechtsraum bliebe sonst die deutsche Sechs-Wochen-Frist fuer die
   Erbausschlagung stehen — und eine FALSCHE Frist ist schlimmer als eine fehlende:
   die Buergerin verlaesst sich darauf. (Die Norm selbst steht am Feld, wo sie
   hingehoert; sie hier im Kommentar zu wiederholen liesse nur die
   BGB-Verweis-Grundlinie wachsen, ohne dass ein Verweis dazukaeme.)

   ADDITIV, NIE ERSETZEND IM LEERFALL: ohne geladenes Modul gilt die Feldregel
   unveraendert, Byte fuer Byte wie heute. Der Slot ist `null`, `_rechtsraumFristRegel`
   liefert dann `null`, und `_fristHinweisFuerFeld` nimmt denselben Weg wie zuvor.
   Eine eigene Probe haelt genau das fest — dasselbe Rueckfall-Prinzip wie beim
   Branding.

   ZWEI KENNUNGSFORMEN, NICHT EINE:

     <sektorId>.<feldId>            renderSektor · feldgruppenKarteHTML
     situation:<sitId>.<feldId>     renderSituation — eigener Kennungsraum

   Eine Form allein ueber `feldId` faellt AUS, und der Beleg ist gemessen: unter
   den 182 UnterFeldern sind 17 IDs doppelt vergeben (system, nr, gueltig, ort,
   person, art, aktenzeichen, anmerkung, ausgestellt, behoerde, name, betrag,
   richtung, notiz, typ, datum, gueltig_bis). `art` allein traefe die
   Unterhaltsarten UND die Kontoarten. Wer das hier spaeter zu einer Form
   vereinfacht, baut dieselbe Mehrdeutigkeit ein, an der `feld.art.vorschlaege`
   schon gescheitert ist. */
let RECHTSRAUM_FRIST_UEBERLAGERUNG = null;

/* Der EINZIGE Schreiber. `let` statt `const` nach dem Vorbild von
   `_RECHTSRAUM_GERUEST_REGISTRY` (U2-ADR-285): ein Modul-Registerstand muss
   gesetzt werden koennen, und der Weg dorthin ist eine eng benannte Funktion im
   Geruest, kein Feld in einem Modul. Ein fremdes Modul erreicht sie nie — es gibt
   keinen eval-Pfad, und der Einlassweg ruft sie nicht.

   NIMMT NUR EIN OBJEKT MIT `felder`. Alles andere setzt auf `null` zurueck, statt
   einen halben Stand stehen zu lassen: ein ungueltiges Modul darf nicht dazu
   fuehren, dass die vorige Ueberlagerung weiterwirkt. */
/* Nachtrag U2-ADR-307/309 (13.12.2026) — die Überlagerung hängt am Einlass. Ohne gesetzten Slot liest sie das Rechtsraum-Modul
   des Rechtsraums der Person (`data.rechtsraum`), sonst des Rechtsraums der Zusammenstellung: zuerst das Ab-Werk-Modul dieses
   Codes, sonst das erste wirksame eingelassene Modul desselben Codes (dieselbe Reihenfolge wie die Typen-Registry,
   `_rechtsraumModuleAusDepotAnmelden`: das zuerst verarbeitete behält). Gelesen wird bei jedem Aufruf, kein Zwischenstand: wer den
   Rechtsraum wechselt oder das Modul entfernt, sieht sofort wieder den eingebauten Stand. Die Überlagerung ändert nur Hinweise und
   Vorschläge, nie eine gespeicherte Angabe. Der Slot bleibt für die Proben (A/B-Beweis, U2-ADR-309). */
function _rechtsraumUeberlagerungModul() {
  if (RECHTSRAUM_FRIST_UEBERLAGERUNG) return RECHTSRAUM_FRIST_UEBERLAGERUNG;
  const hatFelder = (m) => !!(m && m.felder && typeof m.felder === 'object' && !Array.isArray(m.felder));
  let rr = '';
  try { rr = textsatzRechtsraumAktiv(); } catch (_) { return null; }
  if (!rr) {   // ohne eigenen Rechtsraum der Person: das Modul der Zusammenstellung (ohne Rechtsraum der Zusammenstellung: null)
    let z = null;
    try { z = _rechtsraumModulDerZusammenstellung(); } catch (_) { return null; }
    return hatFelder(z) ? z : null;
  }
  const abWerk = _rechtsraumAbWerkModul(rr);
  if (abWerk) return hatFelder(abWerk) ? abWerk : null;
  let liste = [];
  try { liste = _depotModuleWirksam((data && Array.isArray(data.rechtsraumModule)) ? data.rechtsraumModule : [], 'rechtsraumModule'); } catch (_) { return null; }
  for (const m of liste) {
    if (m && rechtsraumKennung(m.rechtsraum) === rr && !validateRechtsraumModul(m)) return hatFelder(m) ? m : null;
  }
  return null;
}
function rechtsraumFristUeberlagerungSetzen(modul) {
  const gueltig = !!(modul && typeof modul === 'object' && modul.felder && typeof modul.felder === 'object');
  RECHTSRAUM_FRIST_UEBERLAGERUNG = gueltig ? modul : null;
  return { gesetzt: gueltig, felder: gueltig ? Object.keys(modul.felder).length : 0 };
}

/* Liefert die ueberlagernde Regel zu einer Kennung — oder `null`, wenn keine
   geladen ist oder keine zu dieser Kennung passt. Die Regel laeuft durch
   DENSELBEN Pruefer wie eine eingebaute (`feldFristRegelPruefen`): ein Modul mit
   einem Tippfehler in der Dauer wird verworfen, nicht angezeigt. */
function _rechtsraumFristRegel(kennung) {
  const u = _rechtsraumUeberlagerungModul();
  if (!u || typeof u !== 'object' || !u.felder || typeof kennung !== 'string' || !kennung) return null;
  const roh = u.felder[kennung];
  if (!roh || typeof roh !== 'object') return null;
  const geprueft = feldFristRegelPruefen(roh.fristRegel);
  return geprueft.regel || null;
}

function _fristHinweisFuerFeld(feldOderId, eigeneDaten, sektorDaten, heute, kennung) {
  if (feldOderId && typeof feldOderId === 'object') {
    /* U2-ADR-307: die Ueberlagerung geht VOR die Feldregel — aber nur, wenn es eine
       gibt. Ohne Modul ist `ueber` null und der Weg unten ist der von heute. */
    const ueber = _rechtsraumFristRegel(kennung);
    if (ueber) {
      const quellFeldU = ueber.abFeld || feldOderId.id;
      const datenU = eigeneDaten || sektorDaten || null;
      return _fristFaelligkeitText(_fristDauerRechner(ueber.dauer)(datenU && datenU[quellFeldU]), heute);
    }
    const geprueft = feldFristRegelPruefen(feldOderId.fristRegel);
    if (geprueft.regel) {
      const quellFeld = geprueft.regel.abFeld || feldOderId.id;
      const daten = eigeneDaten || sektorDaten || null;
      return _fristFaelligkeitText(_fristDauerRechner(geprueft.regel.dauer)(daten && daten[quellFeld]), heute);
    }
  }
  /* M1 Zug 1, Gruppe „Ausweisdokumente“ (10.08.2026): Vorschlag, nie gesetzt (§6 PAuswG/§5 PassG). KEINE Frist — eine abgelaufene Gültigkeit
     erneuert man, die Sache besteht weiter; darum steht sie nicht in `fristRegel`. Welches Feld einen Vorschlag trägt, sagt seine Eigenschaft
     `gueltigkeitVorschlag` (oder die Überlagerung des Rechtsraums), gelesen über _feldGueltigkeitRegel; ohne Regel bleibt der Text leer. */
  const ort = typeof kennung === 'string' ? /^([^.:]+)\.([^.]+)$/.exec(kennung) : null;
  return ort ? _gueltigkeitVorschlagText(ort[1], ort[2], sektorDaten) : '';
}

/* U2-ADR-284 — Geschwister von `_fristHinweisFuerFeld`, NICHT dessen Ersatz: eigene Funktion,
   damit kein bestehender Aufrufer eine geänderte Rückgabeform erbt. Liest `feldOderId.fristRegel.
   stelle` (falls vorhanden) über `stelleLesen()` auf — dieselbe Felddefinition, dasselbe
   `fristRegel`-Objekt wie beim Frist-Hinweis, EIN Eintrag, zwei Facetten. Kein eigener Fallback
   auf eine Feld-ID-Schaltung wie beim Frist-Dispatcher: eine Stelle ohne Kennung zu erfinden wäre
   eine Behauptung, die niemand geprüft hat. `null`, wenn das Feld keine Stelle nennt ODER die
   genannte Kennung (weder eingebaut noch angedockt) nirgends eine Stelle liefert. */
function _stelleFuerFeld(feldOderId) {
  if (!feldOderId || typeof feldOderId !== 'object') return null;
  const geprueft = feldFristRegelPruefen(feldOderId.fristRegel);
  if (!geprueft.regel || typeof geprueft.regel.stelle !== 'string' || !geprueft.regel.stelle.trim()) return null;
  return stelleLesen(geprueft.regel.stelle.trim());
}

// „M5 und M6", Zug 2 (09.08.2026) — M6: dieselbe Existenzprüfung wie
// `personFindenOderAnlegen` (case-insensitiv, getrimmter Namensvergleich), aber OHNE die zweite
// Hälfte (automatisch anlegen). Bewusster Unterschied zu Personen: Institutionen kommen legitim
// doppelt vor (dieselbe Bank mit zwei Filialen, dieselbe Kasse in zwei Rollen) — eine gefundene
// Übereinstimmung wird darum in `flowRefNeueEntitaet` ANGEBOTEN (bewusste Wahl, zwei Knöpfe),
// nie stillschweigend erzwungen. Ein rein case-insensitiver Vergleich fängt Namensvarianten
// („Praxis Dr. Meier" vs. „Dr. Meier") nicht — bewusst NICHT weiter gegangen: eine automatische
// Zusammenführung bei bloß ähnlichen Namen ist ausgeschlossen (Auftragswortlaut), nur der exakte
// (getrimmt, case-insensitiv) Treffer zählt als Fund.
function institutionFinden(name) {
  const n = String((name == null ? '' : name)).trim();
  if (!n || !data || !Array.isArray(data.institutionen)) return null;
  const nl = n.toLowerCase();
  return data.institutionen.find(i => i && typeof i.name === 'string' && i.name.trim().toLowerCase() === nl) || null;
}
// Institutionen-Mechanik — identisches Muster (eigener Speicher, eigenes Schema; Personen passen
// strukturell nicht in dieselbe Form). Adressen leben als String-Feld AUF Person/Institution.
function institutionHinzufuegen(patch) {
  if (!data) throw _keinDepotFehler();
  if (!Array.isArray(data.institutionen)) data.institutionen = [];
  const id = uuidV4();
  const eintrag = { id, name: ((patch && patch.name) || '').trim() };
  if (patch) for (const k of ['art','tel','email','adresse','anmerkung']) {
    if (patch[k] != null && patch[k] !== '') eintrag[k] = String(patch[k]);
  }
  data.institutionen.push(eintrag);
  markiereUngespeichert(1);   // an der Quelle
  return id;
}
function institutionAktualisieren(id, patch) {
  if (!data) throw _keinDepotFehler();
  const inst = (data.institutionen || []).find(i => i.id === id);
  if (!inst) throw _kennungsFehler('institution-nicht-gefunden', '', id);
  if (patch) for (const k of ['name','art','tel','email','adresse','anmerkung']) {
    if (patch[k] != null) inst[k] = String(patch[k]);
  }
  markiereUngespeichert(1);   // an der Quelle
  return inst;
}
function institutionName(refObj) {
  if (!refObj) return '';
  if (typeof refObj === 'string') return refObj;
  if (typeof refObj.override === 'string' && refObj.override) return refObj.override;
  const shown = _shownDepot();
  return _nameOfEntry(shown && shown.institutionen, refObj.ref);
}

/* ══ FRAGEN AM EINTRAG (U2-ADR-523, 06.11.2026) ═══════════════════════════════════════════════════════════════════════
   Ein Gespräch vorbereiten: an einem Eintrag des Depots steht eine Frage an einen Menschen oder eine Stelle, das Blatt für
   genau dieses Gespräch nimmt die Person mit, die Antwort trägt sie mit Quelle und Datum ein. Der Kern verschickt nichts.
   EIN Register `data.fragen[]` (Muster der Register aus U2-ADR-008), keine Liste in einer Liste: je Frage
     { id, ziel: { bereich, feld, eintragId? }, frage, an: {ref}, gestellt, antwort?, antwortVon?: {ref}, antwortAm? }.
   `an` und `antwortVon` verweisen auf `data.menschen` oder `data.institutionen` (ein Verweis, kein Freitext).
   Ziel darf nur ein Feld aus QUESTION_TARGETS sein; bei einer Liste nennt `eintragId` den Eintrag (U2-ADR-463), sonst
   gilt die Frage dem ganzen Feld. Eine Antwort ohne Quelle oder Datum wird abgewiesen.
   Ein entfernter Eintrag nimmt seine Fragen nicht still mit: die Oberfläche fragt vorher (fragenZuEintrag), und was
   trotzdem verwaist (Zusammenführen, Einlesen), steht sichtbar als verwaist da (fragenVerwaist).
   Probe: tests/eintrag-fragen.test.js. */
// The module `question-sheet` (U2-ADR-523, 2026-12-23) names the target fields, the default details per kind of recipient, the texts and the name of the
// file. A target it does not name takes no question; without the module there is none, and questions already in the depot stay where they are.
const _QUESTION_SHEET = Object.freeze(inhaltAusModul('question-sheet', 'objekt'));
const QUESTION_TARGETS = Object.freeze(Array.isArray(_QUESTION_SHEET.targets) ? _QUESTION_SHEET.targets.map(String) : []);
function _questionSheetText(name) { const s = STRINGS[_eigenerWert(_QUESTION_SHEET.texts || {}, name)]; return typeof s === 'string' ? s : ''; }
const _FRAGE_DATUM = /^\d{4}-\d{2}-\d{2}$/;

function _fragenRegister(d) {
  const quelle = d || data;
  if (!quelle) throw new Error('fragen:kein-depot');
  if (!Array.isArray(quelle.fragen)) quelle.fragen = [];
  return quelle.fragen;
}
// Ein Verweis auf einen Menschen oder eine Stelle des Depots → { ref } oder null.
function _frageVerweis(v) {
  const id = v && typeof v === 'object' && typeof v.ref === 'string' ? v.ref : '';
  if (!id || !data) return null;
  const da = (data.menschen || []).some((m) => m && m.id === id) || (data.institutionen || []).some((i) => i && i.id === id);
  return da ? { ref: id } : null;
}
function frageVerweisName(v) {
  return institutionName(v) || personName(v) || '';
}
function _frageEintragDa(bereich, feld, eintragId) {
  const liste = data && data.sektoren && data.sektoren[bereich] && data.sektoren[bereich][feld];
  return Array.isArray(liste) && liste.some((e) => e && e.id === eintragId);
}
function frageAnlegen(patch) {
  const fragen = _fragenRegister();
  const z = (patch && patch.ziel) || {};
  const bereich = String(z.bereich || ''), feld = String(z.feld || '');
  if (!QUESTION_TARGETS.includes(bereich + '.' + feld)) throw new Error('frage:ziel-unzulaessig:' + bereich + '.' + feld);
  const ziel = { bereich, feld };
  if (z.eintragId != null && z.eintragId !== '') {
    if (!_frageEintragDa(bereich, feld, String(z.eintragId))) throw new Error('frage:eintrag-unbekannt');
    ziel.eintragId = String(z.eintragId);
  }
  const frage = String((patch && patch.frage) || '').trim();
  if (!frage) throw new Error('frage:text-leer');
  const an = _frageVerweis(patch && patch.an);
  if (!an) throw new Error('frage:an-ohne-verweis');
  const gestellt = String((patch && patch.gestellt) || heuteLokal());
  if (!_FRAGE_DATUM.test(gestellt)) throw new Error('frage:gestellt-ungueltig');
  const id = uuidV4();
  fragen.push({ id, ziel, frage, an, gestellt });
  markiereUngespeichert(1);
  return id;
}
function frageBeantworten(id, patch) {
  const f = _fragenRegister().find((x) => x && x.id === id);
  if (!f) throw new Error('frage:unbekannt:' + id);
  const antwort = String((patch && patch.antwort) || '').trim();
  if (!antwort) throw new Error('antwort:text-leer');
  const von = _frageVerweis(patch && patch.antwortVon);
  if (!von) throw new Error('antwort:antwortVon-ohne-verweis');
  const am = String((patch && patch.antwortAm) || '');
  if (!_FRAGE_DATUM.test(am)) throw new Error('antwort:antwortAm-ungueltig');
  Object.assign(f, { antwort, antwortVon: von, antwortAm: am });
  markiereUngespeichert(1);
  return f;
}
function frageEntfernen(id) {
  const fragen = _fragenRegister();
  const i = fragen.findIndex((x) => x && x.id === id);
  if (i < 0) return false;
  fragen.splice(i, 1);
  markiereUngespeichert(1);
  return true;
}
const _frageOffen = (f) => !!f && !(typeof f.antwort === 'string' && f.antwort.trim());
// Offene Fragen; filter: { bereich?, feld?, eintragId?, an? (ref-Kennung) }.
function fragenOffen(filter) {
  const fl = filter || {};
  return _fragenRegister().filter((f) => _frageOffen(f)
    && (!fl.bereich || (f.ziel && f.ziel.bereich === fl.bereich))
    && (!fl.feld || (f.ziel && f.ziel.feld === fl.feld))
    && (!fl.eintragId || (f.ziel && f.ziel.eintragId === fl.eintragId))
    && (!fl.an || (f.an && f.an.ref === fl.an)));
}
// Alle Fragen an einem Eintrag — die Oberfläche fragt damit, bevor sie einen Eintrag entfernt.
function fragenZuEintrag(bereich, feld, eintragId) {
  return _fragenRegister().filter((f) => f && f.ziel && f.ziel.bereich === bereich && f.ziel.feld === feld && f.ziel.eintragId === eintragId);
}
