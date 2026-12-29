// Feld-Modell-Def -> die von feldZeileHTML gelesene Feld-Form (identisches Markup wie Kern-Felder).
/* ══ DIE EINE ÜBERSETZUNGSSTELLE SCHALTET MIT — A478, 22.08.2026 ═══════════════
   Die ZWEITE der zwei Sperren aus Strang G, und die sichtbare: diese Funktion
   setzte `label: def.label || def.feldId` und rief `textLesen` NICHT. Sie ist
   EINE Stelle, und ZEHN Aufrufer erben sie — gemessen, nicht geschätzt
   (Messung des Mitschalt-Belegs, Zug 1). Genau deshalb reicht ein Griff.

   DIE REIHENFOLGE IST DIESELBE WIE ÜBERALL (`textLesen`): ein angedockter Satz
   der aktiven Sprache zuerst, sonst das, was die Definition selbst mitbringt.
   Sie ist NICHT umgekehrt: ein Textsatz übersetzt, er erfindet nicht. Fehlt der
   Schlüssel, steht dort weiterhin `def.label` — kein leeres Feld, kein
   Platzhalter.

   WAS DIESE STELLE NICHT TUT: prüfen. Der Schlüssel ist beim Einlassen geprüft
   (`textsatzModulPruefen`, `_istModulfeldKennung`) — dieselbe Stelle für alle,
   wie bei den Marken und beim Blatt-Vorschlag. Zwei Prüfungen wären zwei
   Prüfungen mit einer Lücke. */
function _templateFeldText(def, art, rueckfall) {
  if (!def || typeof def.feldId !== 'string' || !def.feldId) return rueckfall;
  if (typeof def.sektorId !== 'string' || !def.sektorId) return rueckfall;
  let t = null;
  try { t = textLesen(def.sektorId + '.' + def.feldId + '.' + art); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : rueckfall;
}

/* Schnitt Glied 6 (1.4b): die zur aktiven Sprache passende Sprachvariante, sonst der stabile
   `label`-String. Dieselbe Reihenfolge wie überall: ein angedockter TEXTSATZ (die Bürgerin
   selbst) hat in `_templateFeldText` bereits Vorrang; diese Funktion liefert nur den RÜCKFALL,
   wenn kein Textsatz die Kennung kennt — „was die Definition selbst mitbringt", jetzt
   sprachbewusst statt immer nur `def.label`. */
function _templateLabelAktiv(def) {
  const label = def && def.label;
  const beschriftungen = def && def.beschriftungen;
  if (_istSprachvariantenObjekt(beschriftungen)) {
    let s = '';
    try { s = textsatzSpracheAktiv(); } catch (_) { s = ''; }
    if (typeof beschriftungen[s] === 'string' && beschriftungen[s].trim()) return beschriftungen[s];
  }
  return (typeof label === 'string' && label.trim()) || (def && def.feldId) || '';
}

function _templateDefAlsFeld(def) {
  const f = { id: def.feldId, typ: def.typ,
    label: _templateFeldText(def, 'label', _templateLabelAktiv(def)) };
  if (def.mehrzeilig && def.typ === 'text') f.typ = 'textarea';   // mehrzeilig -> textarea (Renderer-Konvention)
  if (def.pflicht) f.pflicht = true;
  if (Array.isArray(def.optionen)) f.optionen = def.optionen;
  if (def.codeSystemId) f.codeListe = def.codeSystemId;            // Code-Andock per systemId (datalist)
  const hint = _templateFeldText(def, 'hint', def.hint);
  if (hint) f.hint = hint;
  // M1 (18.08.2026): die Marke reist mit, damit ein `tpl_`-Feld sie trägt wie ein eingebautes.
  // Geprüft wird sie NICHT hier, sondern an der Leseregel (`feldMarkenPruefen`) — dieselbe
  // Stelle für eingebaute und angedockte Felder, sonst gäbe es zwei Prüfungen mit einer Lücke.
  if (Array.isArray(def.marken)) f.marken = def.marken;
  /* Kette, Auftrag 5, Zug 2: `sensibel` ist die zweite Eigenschaft, die im Kern schon GELESEN
     wurde (`feldIstSensibel(feld, sektorId)` liest `feld.sensibel`) und die trotzdem nie
     ankam — der Erzeuger warf sie weg. Hier reicht sie durch; geprüft wird sie unverändert
     dort, wo sie immer geprüft wurde. Das Sensibel-System selbst bleibt unberührt. */
  if (def.sensibel === true) f.sensibel = true;
  // Zug 1: eine Liste ohne Unterfelder ist ein Name für nichts.
  if (Array.isArray(def.unterFelder) && def.unterFelder.length) f.unterFelder = def.unterFelder;
  if (def.entitaet) f.entitaet = def.entitaet;
  // `verweis` (12.09.2026): die externe Adresse ist DATEN am Feld, wie einheit/referenzbereich
  // unten — der Kern prüft sie nicht hier noch einmal (das tat validateTemplate schon beim
  // Einlass), er zeigt sie. `f.ziel`, NICHT `f.href`/`f.url` — Namenskonvention wie
  // `modulKarteZiel()` an anderer Stelle im Kern (ein Sprungziel heißt hier immer „Ziel").
  if (typeof def.ziel === 'string' && def.ziel) f.ziel = def.ziel;
  // Zug 2: Einheit, Referenzbereich, Warn-Semantik und Messdatum reisen als DATEN am Feld —
  // der Kern rechnet nicht mit ihnen, er zeigt sie. Eine Zahl ohne Einheit ist im Zweifel die
  // falsche Zahl; ein Ja ohne Warn-Semantik steht da wie jede andere Zeile.
  if (def.einheit) f.einheit = def.einheit;
  if (def.referenzbereich) f.referenzbereich = def.referenzbereich;
  if (def.warnWennJa === true) f.warnWennJa = true;
  if (def.mitMessdatum === true) f.mitMessdatum = true;
  // Zug 3: bedingte Sichtbarkeit — dieselbe NEGATIVE Form wie im Kern (U2-ADR-109), nicht
  // eine zweite erfunden. `feldSichtbar` liest sie ohne weiteres Zutun.
  if (def.verborgenWenn && def.verborgenWenn.feld) f.verborgenWenn = def.verborgenWenn;
  /* DER VORSCHLAG (21.08.2026, Auftrag „Ein Modul schlägt vor, die Bürgerin hebt"). Ein
     Modul-Feld darf ERKLÄREN, für welches Angehörigen-Blatt es gedacht ist. Geprüft wird die
     Angabe an der Leseregel `blattVorschlagPruefen` — dieselbe Stelle für alle, wie bei den
     Marken; ein unbekanntes Blatt wird namentlich verworfen.
     EIN VORSCHLAG ÄNDERT NICHTS. Er erzeugt keinen Eintrag auf einem Blatt, keinen Hinweis
     für eine Vertrauensperson, keine Zeile in einer Ausgabe. Sichtbar wird das Feld erst,
     wenn die Bürgerin es hebt — dieselbe Linie wie beim Gültigkeitsbeginn: vorschlagen, nie
     setzen. Das Blatt ist der Ort mit der geringsten Kontrolle durch sie; dort gehört keine
     fremde Feder hinein, die sie nicht selbst gesetzt hat. */
  if (typeof def.blattVorschlag === 'string' && def.blattVorschlag) f.blattVorschlag = def.blattVorschlag;
  /* Drei-Entscheidungen-Auftrag (23.08.2026), Punkt 1 — schliesst die in A425 Zug 0 benannte
     Vorbeugung: bis heute reichte diese Funktion `pruefIntervallMonate` nicht durch, die Angabe
     fiel stumm weg (dieselbe Klasse wie `sensibel` und die Marken vorher). Reine Weitergabe,
     keine eigene Pruefung — geprueft wird an der Stelle, die sie liest (Positivzahl-Test dort). */
  if (Number.isInteger(def.pruefIntervallMonate) && def.pruefIntervallMonate > 0) {
    f.pruefIntervallMonate = def.pruefIntervallMonate;
  }
  /* Die leise Aenderungs-Ansage (U2-ADR-167): gesetzt beim Aktualisieren derselben Definition
     (s. dort), wenn sich der VORSCHLAG geaendert hat. Reist mit, bis eine Bue­rgerin einen
     eigenen Wert setzt (der Weg dafuer existiert fuer Modul-Felder heute noch nicht — nur die
     Erkennung und die Anzeige, wie beauftragt). */
  if (Number.isInteger(def._pruefIntervallVorherigerWert)) {
    f._pruefIntervallVorherigerWert = def._pruefIntervallVorherigerWert;
  }
  return f;
}

/* ══ VORSCHLAG UND HEBEN (U2-ADR-157) ═════════════════════════════════════════════════
   Die geschlossene Werteliste sind die BESTEHENDEN Blätter — nicht mehr, nicht weniger.
   Ein Modul, das ein sechstes Blatt erfände, bekäme hier keins: es ERGÄNZT, es erweitert
   die Bühne nicht. Dieselbe Regel wie bei Bereichen, Institutions-Arten und Textsatz. */
function blattVorschlagPruefen(roh) {
  const erlaubt = _angSituationen().map((s) => s.id);
  if (typeof roh !== 'string' || !roh) return { blatt: null, verworfen: [] };
  if (erlaubt.includes(roh)) return { blatt: roh, verworfen: [] };
  return { blatt: null, verworfen: [roh] };
}

/* Die Vorschläge, die heute im Depot liegen — je mit Bereich, Feld, Blatt und HERKUNFT.
   Der Anbietername gehört dazu: die Bürgerin hebt nicht ein Feld, sie folgt dem Vorschlag
   von jemandem, und ohne den Namen kann sie das nicht abwägen. */
function blattVorschlaege(d) {
  const q = (d && typeof d === 'object') ? d : (typeof data !== 'undefined' ? data : null);
  const defs = (q && Array.isArray(q.feldDefinitionen)) ? q.feldDefinitionen : [];
  const raus = [];
  for (const def of defs) {
    if (!def || typeof def !== 'object') continue;
    if (typeof def.sektorId !== 'string' || typeof def.feldId !== 'string') continue;
    const p = blattVorschlagPruefen(def.blattVorschlag);
    if (!p.blatt) continue;                       // kein Vorschlag oder ein verworfenes Blatt
    raus.push({ sektorId: def.sektorId, feldId: def.feldId, blatt: p.blatt,
      label: def.label, herkunft: def.herkunft || null,
      gehoben: blattFeldGehoben(p.blatt, def.sektorId, def.feldId, q) });
  }
  return raus;
}
function _blattSchluessel(sektorId, feldId) { return String(sektorId) + '.' + String(feldId); }
function blattFeldGehoben(blattId, sektorId, feldId, d) {
  const q = (d && typeof d === 'object') ? d : (typeof data !== 'undefined' ? data : null);
  const tafel = (q && q.blattFelder && typeof q.blattFelder === 'object') ? q.blattFelder : null;
  const liste = tafel && Array.isArray(tafel[blattId]) ? tafel[blattId] : [];
  return liste.includes(_blattSchluessel(sektorId, feldId));
}

/* Das Heben selbst — der Akt der Bürgerin. EINZELN, kein Sammelschalter: sie hebt ein Feld,
   nicht eine Lieferung. */
async function blattFeldHeben(blattId, sektorId, feldId) {
  if (!data) throw _keinDepotFehler();
  const p = blattVorschlagPruefen(blattId);
  if (!p.blatt) throw _kennungsFehler('blatt-unbekannt', '', blattId);
  if (!data.blattFelder || typeof data.blattFelder !== 'object') data.blattFelder = {};
  if (!Array.isArray(data.blattFelder[blattId])) data.blattFelder[blattId] = [];
  const k = _blattSchluessel(sektorId, feldId);
  if (!data.blattFelder[blattId].includes(k)) data.blattFelder[blattId].push(k);
  markiereUngespeichert(1);
  return speichernOderFehlschlagMarkieren();
}
async function blattFeldSenken(blattId, sektorId, feldId) {
  if (!data || !data.blattFelder || !Array.isArray(data.blattFelder[blattId])) return;
  const k = _blattSchluessel(sektorId, feldId);
  data.blattFelder[blattId] = data.blattFelder[blattId].filter((x) => x !== k);
  markiereUngespeichert(1);
  return speichernOderFehlschlagMarkieren();
}

/* Was ein Blatt HEUTE zusätzlich zeigt. Zwei Bedingungen, und beide müssen gelten:
   die Bürgerin hat gehoben UND das Modul liegt noch im Depot.

   ZUG 3 DES AUFTRAGS, die vorsichtigere Form: **verschwindet das Modul, verschwindet das
   Feld vom Blatt.** Die Marke der Bürgerin bleibt stehen — kommt das Modul zurück, ist das
   Feld wieder da, ohne dass sie erneut hebt. Die andere Form (eingefrorene Kopie) ist
   vertretbar und liegt als Vorlage; umschalten ist billiger als eine Waise auf einem
   Notfallblatt. */
function blattGehobeneEintraege(blattId, d) {
  const q = (d && typeof d === 'object') ? d : (typeof data !== 'undefined' ? data : null);
  const raus = [];
  for (const v of blattVorschlaege(q)) {
    if (v.blatt !== blattId || !v.gehoben) continue;
    raus.push({ quelle: v.sektorId, feld: v.feldId, herkunft: v.herkunft });
  }
  return raus;
}
function _templateAbschnittSlug(label) {
  return (umschriftKlein(label)
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')) || 'abschnitt';
}
// Eingewanderte Template-Felder eines Sektors, gruppiert nach `abschnitt` (= sichtbare Abschnitte am
// Bereich-Ende, je mit Anker-id). NUR renderbare Typen — eine Gruppe ganz aus unbekannten Typen
// entsteht gar nicht erst, damit Inhaltsverzeichnis und Render konsistent bleiben.
/* Pro-DE-Fund (15.09.2026): ein angedocktes Feld, das der Bereich SELBST schon führt (hier: die DE-Vorlage
   dockt die Felder an, die der Pro-Bereichsersatz nativ trägt), stand zweimal auf der Seite — beide
   Eingaben mit derselben `data-edit`-Kennung. Das Speichern las beide, das leere zweite Feld überschrieb
   das gefüllte: die Eingabe ging verloren. Das native Feld gewinnt; die angedockte Definition wird für
   Bildschirm, Bereichs-PDF, QR und Voll-Export übersprungen (der Wert liegt ohnehin unter demselben Schlüssel). */
function _angedocktVomBereichVerdeckt(sektorId, feldId) {
  // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
  const s = _sektorAusKatalog(sektorId);
  return !!(s && Array.isArray(s.sektionen) && s.sektionen.some((sek) => (sek.felder || []).some((f) => f && f.id === feldId)));
}
function _templateAbschnitte(sektorId) {
  const defs = (data && Array.isArray(data.feldDefinitionen))
    ? data.feldDefinitionen.filter(d => d && d.sektorId === sektorId && _TEMPLATE_RENDER_TYPEN.has(d.typ)
      && !_angedocktVomBereichVerdeckt(sektorId, d.feldId)) : [];
  const gruppen = [], byLabel = Object.create(null);
  // Two sections whose names leave the same rest are two places on the page (24.12.2026).
  const anker = (label) => { const a = 'sek-tpl-' + _templateAbschnittSlug(label); return NAME_ID ? NAME_ID.free(a, (x) => gruppen.some((g) => g.ankerId === x)) : a; };
  /* Eine Definition ohne Namen (Altbestand einer früher eingelassenen Erweiterung; neue weist das Einlassen ab) steht am Ende
     im Abschnitt mit dem Sammelnamen aus dem Textsatz, ihr Wert sichtbar, bearbeitbar und löschbar wie jeder andere. Nie die Kennung,
     nie ein Platzhalter (07.10.2026): ein Wert, den die Halterin nicht sieht, aber weitergibt, wäre ein verstecktes Datum. */
  const ohneNamen = [];
  for (const d of defs) {
    if (String(d.label || '').trim() === '') { ohneNamen.push(Object.assign({}, d, { label: STRINGS.templateAbschnittDefault })); continue; }
    const label = (d.abschnitt != null && d.abschnitt !== '') ? String(d.abschnitt) : STRINGS.templateAbschnittDefault;
    if (!byLabel[label]) { byLabel[label] = { ankerId: anker(label), label, felder: [] }; gruppen.push(byLabel[label]); }
    byLabel[label].felder.push(d);
  }
  if (ohneNamen.length) {
    const label = STRINGS.templateAbschnittDefault;
    if (!byLabel[label]) { byLabel[label] = { ankerId: anker(label), label, felder: [] }; gruppen.push(byLabel[label]); }
    else { gruppen.splice(gruppen.indexOf(byLabel[label]), 1); gruppen.push(byLabel[label]); }   // am Ende des Bereichs
    for (const d of ohneNamen) byLabel[label].felder.push(d);
  }
  return gruppen;
}
// HTML der Template-Abschnitte (Kern-Look ueber feldZeileHTML). `gruppen` = _templateAbschnitte(sektorId).
function templateAbschnitteHTML(gruppen, sektorId, darf, schreibwegVerdrahtet) {
  if (!Array.isArray(gruppen) || !gruppen.length) return '';
  const sektorDaten = (data && data.sektoren[sektorId]) || {};
  let h = '';
  for (const g of gruppen) {
    // Posten 52 (Nachtrag): h2, nicht h3 — die Bereichs-Überschrift darüber ist seit heute h1
    // (renderSektor), ein h3 hier übersprang eine Ebene (axe heading-order, gemessen 02.08.).
    h += '<div class="sektion sektion--eingabe" id="' + escapeHTML(g.ankerId) + '"><h2 class="sektion-titel">' + escapeHTML(g.label) + '</h2>';
    for (const d of g.felder) {
      h += feldZeileHTML(_templateDefAlsFeld(d), sektorDaten[d.feldId], sektorId, darf, schreibwegVerdrahtet);
      h += _blattVorschlagZeileHTML(sektorId, d, darf);
      h += _templateFieldNamesRowHTML(sektorId, d, darf);
    }
    h += '</div>';
  }
  return h;
}

/* DER ORT, AN DEM DIE BÜRGERIN HEBT (U2-ADR-157, Zug 2 des Auftrags). Er ist GEMESSEN, nicht
   erfunden: ein angedocktes Feld wird an genau einer Stelle gerendert — in seinem Bereich, über
   `templateAbschnitteHTML`. Dort steht es vor ihr, dort steht ihr Wert, und dort gehört die
   Frage hin, ob es auch auf ein Blatt soll. Ein zweiter Ort (eine Sammelliste in den
   Einstellungen) wäre eine Bedienung ohne Gegenstand: sie sähe eine Kennung ohne den Wert
   daneben.

   ZWEI DINGE MUSS DIE ZEILE ZEIGEN, und der Auftrag benennt beide: dass das Feld auf ein Blatt
   KANN, und WER es vorgeschlagen hat. Der Anbietername steht darum im Satz — die Bürgerin hebt
   nicht ein Feld, sie folgt dem Vorschlag von jemandem.

   KEIN SAMMELSCHALTER: die Zeile hängt an EINEM Feld, und jeder Knopf hebt genau dieses. */
function _blattVorschlagZeileHTML(sektorId, def, darf) {
  const p = blattVorschlagPruefen(def && def.blattVorschlag);
  /* EIN VERWORFENER VORSCHLAG WIRD BENANNT, nicht verschluckt — dieselbe Linie wie bei den
     Marken. Ein Modul, das ein Blatt nennt, das es nicht gibt, sähe sonst aus wie eines, das
     gar keines wollte; und die Bürgerin sähe nichts, obwohl ihr jemand etwas anbieten wollte.
     Der Satz steht AM FELD und nicht in einer zweiten Liste: dort steht der Gegenstand. */
  if (!p.blatt && p.verworfen.length) {
    return '<p class="einst-hint blatt-vorschlag-hinweis">' + escapeHTML(
      STRINGS.blattVorschlagVerworfen
        .replace('{anbieter}', (def.herkunft || STRINGS.blattVorschlagOhneAnbieter))
        .replace('{blatt}', p.verworfen[0])) + '</p>';
  }
  if (!p.blatt) return '';
  const blatt = _angSituationById(p.blatt);
  const blattName = (blatt && blatt.titel) || p.blatt;
  const gehoben = blattFeldGehoben(p.blatt, sektorId, def.feldId);
  const marke = '<p class="einst-hint blatt-vorschlag-hinweis">' + escapeHTML(
    gehoben ? STRINGS.blattGehobenMarke.replace('{blatt}', blattName)
            : STRINGS.blattVorschlagHinweis
                .replace('{anbieter}', (def.herkunft || STRINGS.blattVorschlagOhneAnbieter))
                .replace('{blatt}', blattName)) + '</p>';
  if (!darf) return marke;
  const daten = ' data-blatt="' + escapeHTML(p.blatt) + _fieldPlaceHTML(sektorId, def.feldId);
  const knopf = gehoben
    ? '<button type="button" class="btn btn-sek btn-klein" data-blatt-senken="1"' + daten + '>' + escapeHTML(STRINGS.blattSenkenKnopf) + '</button>'
    : '<button type="button" class="btn btn-sek btn-klein" data-blatt-heben="1"' + daten + '>' + escapeHTML(STRINGS.blattHebenKnopf) + '</button>';
  return '<div class="blatt-vorschlag">' + marke + knopf + '</div>';
}

// The area and the field a button belongs to, after an attribute that is still open.
function _fieldPlaceHTML(sektorId, feldId) {
  return '" data-blatt-sektor="' + escapeHTML(sektorId) + '" data-blatt-feld="' + escapeHTML(feldId) + '"';
}
/* Two templates of one office that meant different fields by one identifier (24.12.2026): the content lies under one of the names, and only the person
   knows under which it belongs. The row says so at the field; one button per name (assignTemplateField). */
function _templateFieldNamesRowHTML(sektorId, def, darf) {
  const namen = templateFieldNames(data, sektorId, def.feldId);
  if (namen.length < 2) return '';
  let zeile = '<div class="blatt-vorschlag"><p class="einst-hint blatt-vorschlag-hinweis">' + escapeHTML(satzMit(STRINGS.templateFieldSeveralNames, { namen: listed(namen) })) + '</p>';
  for (const name of darf ? namen : []) {
    zeile += '<button type="button" class="btn btn-sek btn-klein" data-field-name-choice="' + escapeHTML(name)
      + _fieldPlaceHTML(sektorId, def.feldId) + '>' + escapeHTML(satzMit(STRINGS.templateFieldNameChoose, { name })) + '</button>';
  }
  zeile += '</div>';
  return zeile;
}
const FIELD_PLACE = Object.freeze(['data-blatt-sektor', 'data-blatt-feld']);
function connectTemplateFieldNames() {
  for (const el of Array.from(document.querySelectorAll('[data-field-name-choice]') || [])) {
    el.onclick = async () => {
      await assignTemplateField(...FIELD_PLACE.map((a) => el.getAttribute(a)), el.getAttribute('data-field-name-choice'));
      if (aktiverSektorId) renderSektor(aktiverSektorId);
    };
  }
}
/* Die Verdrahtung — an derselben Stelle, an der die Bereichs-Sicht ihre übrigen Knöpfe
   verdrahtet. Jeder Knopf trägt sein Blatt, seinen Bereich und sein Feld an sich; es gibt
   keine geteilte Auswahl, die danebenlaufen könnte. */
function blattVorschlagVerdrahten() {
  for (const el of Array.from(document.querySelectorAll('[data-blatt-heben]') || [])) {
    el.onclick = async () => {
      const gespeichert = await blattFeldHeben(el.getAttribute('data-blatt'), ...FIELD_PLACE.map((a) => el.getAttribute(a)));
      if (gespeichert && ui.toast) ui.toast(STRINGS.blattGehobenToast, 'ok');
      if (typeof renderSektor === 'function' && aktiverSektorId) renderSektor(aktiverSektorId);
    };
  }
  for (const el of Array.from(document.querySelectorAll('[data-blatt-senken]') || [])) {
    el.onclick = async () => {
      const gespeichert = await blattFeldSenken(el.getAttribute('data-blatt'), ...FIELD_PLACE.map((a) => el.getAttribute(a)));
      if (gespeichert && ui.toast) ui.toast(STRINGS.blattGesenktToast, 'ok');
      if (typeof renderSektor === 'function' && aktiverSektorId) renderSektor(aktiverSektorId);
    };
  }
}

// Geteilt von importPlan (synchron, unsigniert) und importPlanGeprueft (Ebene 3a, nach der Prüfung).
/* Die Dokumente eines eingelesenen Formats an die eine Ablagestelle (dokumentMitDateiAblegen): je Dokument die Datei in die Mappe und
   der Datensatz mit mappeRef. Eine Dublette legt nichts neu an. Scheitert eine Ablage, sagt die App den Grund (derselbe Satz wie beim
   Ablegen einer Datei), nichts geht still verloren. Rückgabe: die Ergebnisse je Dokument. */
function _mimeGrundtyp(mime) {
  return String(mime == null ? '' : mime).split(';')[0].trim().toLowerCase();
}
// Fehlt die Dateiart, entscheidet der Inhalt: nur eine Datei, die mit der PDF-Kennung beginnt, gilt als PDF.
function _eingelesenesDokumentMime(d) {
  const typ = _mimeGrundtyp(d && d.mime);
  if (typ) return typ;
  let kopf = '';
  try { kopf = new TextDecoder().decode(base64ToBytes(String(d.inhaltB64).slice(0, 12)).slice(0, 5)); } catch (_) { kopf = ''; }
  return kopf === '%PDF-' ? 'application/pdf' : '';
}
function _eingelesenesDokumentMimeErlaubt(d) {
  const typ = _eingelesenesDokumentMime(d);
  return typ === 'application/pdf' || (/^image\/[a-z0-9.+-]+$/.test(typ) && typ !== 'image/svg+xml');
}
function eingeleseneDokumenteAblegen(dokumente, sektorId) {
  const jetzt = new Date();
  return (Array.isArray(dokumente) ? dokumente : []).map((d) => {
    const mime = d.mime || 'application/pdf';
    const titel = String(d.titel || '').trim();
    const r = dokumentMitDateiAblegen({ typ: d.typ, name: titel, beschriftung: titel, sektorId: d.sektorId || sektorId || '',
      dateiname: (titel || d.typ || _dateinameWort('dateinameErsatzDokument')) + (mime === 'application/pdf' ? '.pdf' : ''), mime,
      inhalt: 'data:' + mime + ';base64,' + d.inhaltB64, gueltigAb: /^\d{4}-\d{2}-\d{2}$/.test(String(d.erstellt || '')) ? d.erstellt : null,
      quelle: 'import' }, jetzt);
    if (!r.ok && typeof ui !== 'undefined' && ui && ui.toast) ui.toast(IMPORT_ABWEISUNG_SATZ['mappe-datei'](r.grund), 'fehler');
    return r;
  });
}
// Steht dieselbe Zeile (jede belegte Angabe gleich, die Kennung zählt nicht) schon in der Liste, legt ein zweites Einlesen keinen Zwilling an.
function _importZeileSteht(feld, zeile) {
  const form = (z) => (_istJsonObjekt(z) ? JSON.stringify(Object.keys(z).filter((k) => k !== 'id' && z[k] != null && z[k] !== '').sort().map((k) => [k, z[k]])) : JSON.stringify(z));
  const da = data ? feldRohwert(feld.sektorId, feld.feldId) : null;
  return Array.isArray(da) && da.some((z) => form(z) === form(zeile));
}
/* The form of a docked field: what its list, its reference or its code entries expect; for the rest, whether it has a code list. sektorFeldSetzen checks
   this only for fields of the catalogue; at a docked field an import replaced the present text by a list without a question (23.12.2026). */
function _dockedForm(field) { return (_isListField(field) || _isRefField(field)) ? field.typ : !!field.codeListe; }
// An entry without a code is free text (chipAusEingabe): at a field with a code list it is no row of a list.
function _dockedFormOfValue(value, field) {
  if (_istPersonVerweis(value)) return 'ref';
  if (!Array.isArray(value) || !value.some(_istJsonObjekt)) return false;
  if (value.every(_istPersonVerweis)) return 'refMehrfach';
  const coded = !!field && _dockedForm(field) === true;
  return value.every((x) => _istJsonObjekt(x) && _isText(x.text) && (coded || x.code !== undefined)) || 'liste';
}
// Two definitions with one identifier are the same field if office and name are the same; otherwise the template gets a field of its own (_separateFieldIds).
function _sameDockedField(a, b) {
  const names = [a, b].map(_namedInTemplate);
  return String(a.anbieterId || '') === String(b.anbieterId || '') && (NAME_ID ? NAME_ID.sameName(...names) : names[0] === names[1]);
}
function _isConflict(z) { return z.status === 'konflikt'; }
/* If the form of the file differs from the one in the depot, nothing is replaced silently and nothing is written in a wrong form. Where the depot holds
   a value, the preview asks; if the person takes the one of the file, its definition comes along (`formOfFile`, see importAnwenden). It also asks
   where a list field already holds something else than a list (an import wrote that until 23.12.2026). If the field is empty, if the file brings no
   definition for it, or if that definition is another field of a template, the field is named as not taken over. Changes `rows`, `lists`, `rejected`.
   Probe: tests/import-angedocktes-feld-formwechsel.test.js. */
function _importMatchForms(formatId, rows, lists, definitions, rejected) {
  const file = { feldDefinitionen: definitions }, whole = _planWholeDepot({ formatId });
  const refuse = (field) => ({ rejected: Object.assign(_wrongForm(field.label), { ausDatei: true }) });
  const check = (e, value, asList) => {
    if (_sitAusNs(e.sektorId) || feldDefFuer(e.sektorId, e.feldId)) return null;
    const here = _angedockteFeldDef(e.sektorId, e.feldId), there = _angedockteFeldDef(e.sektorId, e.feldId, file);
    if (!asList && there && _isListField(there)) {
      if (Array.isArray(value) && !value.length) return {};   // an empty list is no value
      // The file has the field as a list, but its content is none: it fits into no list, not even into a new one.
      if (!Array.isArray(value) || !value.every(_istJsonObjekt)) return refuse(here || there);
    }
    if (!here) return null;
    const ofValue = _dockedFormOfValue(asList ? [{}] : value, there || here), isList = _isListField({ typ: ofValue });
    const formHere = _dockedForm(here), formThere = isList || !there ? ofValue : _dockedForm(there);
    const oldValue = feldRohwert(e.sektorId, e.feldId), filled = feldEingetragen(here, oldValue);
    const noList = filled && _isListField(here) && !Array.isArray(oldValue);
    if (!(noList && isList) && (formThere === formHere || (!there && formThere === false && formHere === true))) return null;
    const sameForm = formThere === formHere;
    if (!sameForm && (!filled || !there || _dockedForm(there) !== formThere)) return refuse(here);
    // Which office the certificate behind the identifier belongs to is asked after the check (_importSiftOtherOffice).
    if (!whole && there && !_sameDockedField(_dockedDefinition(e, data), _dockedDefinition(e, file))) return refuse(here);
    return { row: { sektorId: e.sektorId, feldId: e.feldId, label: here.label, neuWert: value, neuText: _wertTextMenschlich(sameForm ? here : there, value),
      altText: _wertTextMenschlich(noList ? {} : here, oldValue), status: 'konflikt', formOfFile: true } };
  };
  const asked = [];
  const keep = (list, valueOf, asList) => list.splice(0, list.length, ...list.filter((e) => {
    const r = check(e, valueOf(e), asList);
    if (r && r.row) asked.push(r.row); else if (r && r.rejected) rejected.push(r.rejected);
    return !r;
  }));
  keep(rows, (z) => (z.ofFile === undefined ? z.neuWert : z.ofFile), false);
  keep(lists, (l) => l.eintraege, true);
  rows.push(...asked);
}
function _dockedDefinition(e, depot) { return (depot.feldDefinitionen || []).find((d) => d && d.sektorId === e.sektorId && d.feldId === e.feldId); }
/* The person took the value of the file: definition and content of the file replace the present ones. Rows go the way of the lists and get their
   identifier there. A protection of the former definition or of one of its columns then holds for the whole field. Returns the definition taken. */
function _takeFormOfFile(plan, z, extra) {
  const next = _dockedDefinition(z, plan), former = _angedockteFeldDef(z.sektorId, z.feldId), value = feldRohwert(z.sektorId, z.feldId);
  if (next && _dockedForm(_templateDefAlsFeld(next)) !== _dockedForm(former)) {
    const rows = [null].concat(Array.isArray(value) ? value : []);
    const guarded = feldIstSensibel(former) || (former.unterFelder || []).some((u) => feldIstSensibel(u) || rows.some((e) => unterfeldAusgabeSensibel(z.sektorId, z.feldId, e, u, false)));
    data.feldDefinitionen[data.feldDefinitionen.indexOf(_dockedDefinition(z, data))] = Object.assign({}, next, guarded ? { sensibel: true } : {});
  }
  if (!_isListField(_angedockteFeldDef(z.sektorId, z.feldId))) sektorFeldSetzen(z.sektorId, z.feldId, z.neuWert, extra);
  else {
    _listeOder(z.sektorId, z.feldId).length = 0;   // the rows of the file replace the present ones; written and woken is per row
    for (const e of _rowsWithOwnId(z.neuWert)) listenEintragHinzufuegen(z.sektorId, z.feldId, e, extra);
  }
  return next;
}
function _planAusRoh(formatId, def, roh) {
  // quelleLabel = Provenienz-Stempel (eingabeArt:'import', quelle:<…>). Standard ist das Bürger-Label;
  // ein Format kann mit `quelle` eine eigene, präzisere Quellenbezeichnung setzen (z. B. „Vivodepot Beta 16").
  // U2-ADR-030 (Nachtrag): `signiert` reicht den strukturellen „aus geprüftem Credential"-Marker durch.
  // Nur das `provider-credential` (einziges signiert:true) erreicht _planAusRoh über importPlanGeprueft
  // NACH erfolgreicher Signaturprüfung; unsignierte Importe (def.signiert falsy) tragen ihn nie.
  // Eine Quelle, die das Format im Dokument liest (IPS: meta.source oder die Organisation der Composition), steht hinter dem Label.
  const rohQuelle = (roh && typeof roh.quelle === 'string') ? roh.quelle.trim() : '';
  const basis = { formatId, quelleLabel: def.quelle || def.label, sektorId: def.sektor || null, signiert: !!def.signiert };
  if (rohQuelle) basis.quelleLabel += ' · ' + rohQuelle;
  if (roh === null) return Object.assign(basis, { ungueltig: true, zeilen: [], listen: [], register: [] });
  // Benannt abgewiesen (signierter SD-JWT-Nachweis): die Form ist gelesen, die Prüfung fehlt — nichts wird übernommen.
  if (roh && typeof roh.abgewiesen === 'string') return Object.assign(basis, { ungueltig: true, grund: roh.abgewiesen, zeilen: [], listen: [], register: [] });
  // Eine benannte Ablehnung des Formats (17.09.2026): ungültig, mit einem Satz für die Bürgerin.
  if (roh && typeof roh.ablehnung === 'string') return Object.assign(basis, { ungueltig: true, ablehnungText: roh.ablehnung, zeilen: [], listen: [], register: [] },
    (typeof roh.grund === 'string' && roh.grund) ? { grund: roh.grund } : {});
  /* Ein leerer Wert für ein Listenfeld ist kein Wert (07.12.2026, Gegenlesung Krypto 2): _wertAusText gibt für einen Text nur aus
     Leerzeichen '' zurück; der Plan nimmt ihn nicht auf, statt ihn ins Feld zu schreiben. Probe: tests/ips-einlesen-migration.test.js [Einlesen·Alttext]. */
  const alleFelder = (Array.isArray(roh.felder) ? roh.felder : (Array.isArray(roh) ? roh : []))
    .filter((e) => !(e && e.wert === '' && (feldDefFuer(e.sektorId, e.feldId) || {}).typ === 'liste'));
  /* Ein Leser, der ein Listenfeld als Einzelfeld liefert (ein Text, aus dem _wertAusText eine Zeile macht, oder eine ganze Liste),
     gibt Zeilen: sie gehen den Listenweg. Als Einzelfeld wies sektorFeldSetzen sie ab, und die Übernahme brach mitten im Schreiben ab
     (22.12.2026, Befund IMPORT-ALTBESTAND-VERLUST, „impfungen“). Probe: eine nicht öffentliche. */
  const istListenwert = (e) => !!e && Array.isArray(e.wert) && (feldDefFuer(e.sektorId, e.feldId) || {}).typ === 'liste';
  const felder = alleFelder.filter((e) => !istListenwert(e));
  const rohListen = (Array.isArray(roh.listen) ? roh.listen : [])
    .concat(alleFelder.filter(istListenwert).map((e) => ({ sektorId: e.sektorId, feldId: e.feldId, eintraege: e.wert.filter((z) => !_importZeileSteht(e, z)) })));
  _ruhendeZieleWecken(felder.concat(rohListen));
  const register = Array.isArray(roh.register) ? roh.register.filter(p => p && p.id) : [];
  const zeilen = felder.map(e => _importPlanZeile(e.sektorId, e.feldId, e.wert, register));
  const listen = [];
  for (const l of rohListen) {
    const eintraege = Array.isArray(l.eintraege) ? l.eintraege : [];
    if (!eintraege.length) continue;
    const feld = _feldDef(l.sektorId, l.feldId);
    listen.push({ sektorId: l.sektorId, feldId: l.feldId, label: anzeigeName(feld && feld.label, STRINGS.anzeigeSammelFeld), eintraege, anzahl: eintraege.length,
      ownIds: l.ownIds === true, signiert: !!def.signiert });
  }
  // U2-ADR-022: Voll-Depot-Restore trägt das Personen-Register id-erhaltend (nur das JSON-Format
  // liefert `register`, oben gelesen; alle anderen lassen es leer). Wird in importAnwenden by-id gemergt.
  // U2-ADR-037 Stufe 2: uebersetzte Feld-Definitionen + namentlich verworfene Felder durchreichen.
  const feldDefinitionen = Array.isArray(roh.feldDefinitionen) ? roh.feldDefinitionen : [];
  // U2-ADR-246: wörtlicher Spiegel der Zeile darüber, für situationseigene statt Bereichs-Felder.
  const situationFeldDefinitionen = Array.isArray(roh.situationFeldDefinitionen) ? roh.situationFeldDefinitionen : [];
  const verworfeneFelder = Array.isArray(roh.verworfeneFelder) ? roh.verworfeneFelder : [];
  _importMatchForms(formatId, zeilen, listen, feldDefinitionen, verworfeneFelder);
  _importNoneRows(roh, zeilen, listen, verworfeneFelder);
  // U2-ADR-051: mitgereiste Code-Listen (bereits tpl_-namespaced) + namentlich verworfene durchreichen.
  const codeListen = Array.isArray(roh.codeListen) ? roh.codeListen : [];
  const verworfeneCodeListen = Array.isArray(roh.verworfeneCodeListen) ? roh.verworfeneCodeListen : [];
  // Posten „Vollimport ist kein Vollimport" (11.09.2026): die generische wholesale-Kopie der
  // übrigen VOLLIMPORT_MITNEHMEN_SCHLUESSEL ohne eigene Merge-Semantik. Nur der Voll-Depot-JSON-
  // Weg liefert `roh.rest` (s. `_vollDepotFelder`); alle anderen Formate lassen es leer.
  const rest = (roh.rest && typeof roh.rest === 'object' && !Array.isArray(roh.rest)) ? roh.rest : {};
  // K9: wortlaut/wortlautQuelle/anbieterName nur durchgereicht, wenn `felderAusClaims` sie liefert
  // (heute nur `provider-credential`, und dort nur nach bestandener Signaturprüfung, s. dort).
  const ergebnis = Object.assign(basis, { ungueltig: false, zeilen, listen, register, feldDefinitionen, situationFeldDefinitionen, verworfeneFelder, codeListen, verworfeneCodeListen, rest });
  // Ein Leser setzt `traegtSensibles`, wenn er sensible Angaben in ein gewöhnliches Feld gelegt hat (die Sammel-Notiz, s. migrations/earlier-app.js).
  const notiz = felder.find((e) => e && e.traegtSensibles === true);
  if (notiz) ergebnis.notizSensibel = { sektorId: notiz.sektorId, feldId: notiz.feldId };
  // Dokumente mit Datei, die ein Format mitbringt (30.11.2026, Rückweg der Einbettung: die Urschrift der Vollmacht aus einem ISiK-Bündel).
  // Abgelegt wird erst NACH der Übernahme und nur über die eine Ablagestelle dokumentMitDateiAblegen; ohne Übernahme bleibt nichts liegen.
  // Probe: tests/einbettung-rueckweg-isik-kbv-pka.test.js.
  // Die Dateiart wird geprüft, bevor etwas in die Mappe geht: nur PDF und Bilder ohne Skript (kein SVG). Ein Dokument anderer Art wird nicht
  // abgelegt und steht in der Vorschau als nicht abgelegt, nichts verschwindet still. Probe: tests/einbettung-kein-wert-doppelt.test.js.
  const dokumenteRoh = Array.isArray(roh.dokumente) ? roh.dokumente.filter((d) => d && typeof d.inhaltB64 === 'string' && d.inhaltB64) : [];
  const dokumente = dokumenteRoh.filter((d) => _eingelesenesDokumentMimeErlaubt(d)).map((d) => Object.assign({}, d, { mime: _eingelesenesDokumentMime(d) }));
  const nichtAbgelegt = dokumenteRoh.filter((d) => !_eingelesenesDokumentMimeErlaubt(d));
  if (nichtAbgelegt.length) ergebnis.dokumenteNichtAbgelegt = nichtAbgelegt.map((d) => ({ titel: String(d.titel || '') }));
  if (dokumente.length) { ergebnis.dokumente = dokumente; _nachUebernahmeAnhaengen(ergebnis, () => eingeleseneDokumenteAblegen(dokumente, def.sektor)); }
  /* U2-ADR-404-NACHTRAG (12.09.2026) — GEFUNDEN BEIM BAU, NICHT GESUCHT: `felderAusClaims`
     liefert `vorlageId`/`vorlageVersion`/`gueltigBis`/`widerruf`/`dokument`/`anbieterId` (Kette,
     Auftrag 6, s. Kopf-Kommentar dort — „die Angaben, an denen die AKTUALISIERUNG hängt") seit
     dem 20.08.2026 — diese Stelle reichte bis heute NUR `wortlaut`/`wortlautQuelle`/
     `anbieterName` durch. Die Folge, real: JEDER über den echten, signierten Pfad
     (`importPlanGeprueft`) importierte Nachkauf verlor seine Identität (vorlageId+anbieterId)
     UND einen mitgesendeten Widerruf auf dem Weg zu `importAnwenden` — er fiel lautlos auf den
     „Alt-Bestand, unsignierter Weg"-Vergleich (Wortlaut-Dedup) zurück, unabhängig davon, ob das
     Zertifikat eine vorlageId trug. Die 26 bestehenden K9-Tests fanden das nie, weil sie den
     `plan` für Zug 2-4 von Hand bauen (Kette-06-Suite) statt ihn durch `importPlanGeprueft`
     laufen zu lassen — der einzige Test, der wirklich signiert (`k9-fremde-vorlage-dokument.
     test.js`), prüft `plan.wortlaut`/`anbieterName`, nie `plan.vorlageId`. Kein Bestandsschutz
     nötig: eine Zeile mehr durchreichen kann nur reparieren, was vorher nirgends ankam.
     22.10.2026 (Rückweg ohne Wortlaut, U2-ADR-366 Nachtrag): auch eine Vorlage OHNE Wortlaut reicht ihre Identität durch —
     ohne `anbieterId` entstünde kein Eintrag, und die Anfrage derselben Stelle fände ihre Felder nicht. */
  if (roh.wortlaut || roh.anbieterId) {
    Object.assign(ergebnis, {
      wortlaut: roh.wortlaut || null, wortlautQuelle: roh.wortlautQuelle || null, anbieterName: roh.anbieterName || null,
      vorlageId: roh.vorlageId || null, vorlageVersion: roh.vorlageVersion || null,
      gueltigBis: roh.gueltigBis || null, widerruf: roh.widerruf || null, dokument: roh.dokument || null,
      anbieterId: roh.anbieterId || null,
    });
  }
  return ergebnis;
}
/* IMPORT-SYNCHRON-UNGEPRUEFT (21.11.2026): Die kompakte SD-JWT-Form trägt eine Selbst-Signatur und Offenlegungen, die nur über
   `_sd` gebunden sind (RFC 9901 §7.1). Beides prüft nur importPlanGeprueft (async). Der synchrone Weg liest die kompakte Form darum
   nur mit dieser Marke, die allein importPlanGeprueft übergibt; jeder andere Aufrufer (auch kernAPI.importVorschau/importiere)
   bekommt dieselbe Ablehnung wie ein signiertes Format. Wächter: tests/import-synchron-nur-ungesigniert.test.js. */
const _IMPORT_GEPRUEFT = Object.freeze({ marke: 'importPlanGeprueft' });
/* A file may say of a field that there is nothing ("no known allergies", `expresslyNone` of a reader). It becomes a row of the preview (`none`) and, when
   taken over, the same state as the button of the field sets. Where the depot or the file holds an entry for the field, the entry counts and the
   statement is named as not taken over; so it is where the field knows no such state. Changes `rows` and `rejected`. Probe: tests/fhir-reader.test.js. */
function _importNoneRows(found, rows, lists, rejected) {
  if (!_statesNone(found)) return;
  const taken = rows.concat(lists);
  for (const { sektorId, feldId, name } of found.expresslyNone) {
    const same = (e) => e.sektorId === sektorId && e.feldId === feldId;
    if (rows.some((z) => z.none && same(z))) continue;
    const row = _importPlanZeile(sektorId, feldId, null), sentence = _noneSentence(sektorId, feldId);
    if (!_canStateNone(sektorId, feldId) || taken.some(same)) { rejected.push({ name: sentence || name || row.label, ausDatei: true }); continue; }
    const set = ausdruecklichKeineGesetzt(sektorId, feldId);
    rows.push(Object.assign(row, { neuText: sentence || STRINGS.geruestKeine, none: true }, set ? { status: _SAME } : {}));
  }
}
function _noneSentence(sektorId, feldId) { return STRINGS[_eigenerWert(KEINE_ANGABE_FELDER, sektorId + '.' + feldId)] || ''; }
function _canStateNone(sektorId, feldId) { return _ausdruecklichKeineErlaubt(sektorId, feldId) && !_wertGiltAlsBefuellt(feldRohwert(sektorId, feldId)); }
function importPlan(formatId, text, _marke) {
  const def = importFormatFuerId(formatId);
  if (!def) throw _kennungsFehler('import-format-unbekannt', '', formatId);
  // Ebene 3a / fail-closed: signierte Anbieter-Zertifikate werden hier NIE roh geparst — ihre Claims
  // gibt es ausschließlich über den kryptografisch geprüften Pfad (importPlanGeprueft). Synchron =
  // abgelehnt, damit keine ungeprüften Claims über einen direkten importPlan-Aufruf hereinkommen.
  if (def.signiert) {
    return { formatId, quelleLabel: def.quelle || def.label, sektorId: def.sektor || null,
      ungueltig: true, grund: 'signiert-nur-geprueft',
      zeilen: [], listen: [], register: [] };
  }
  const roh = def.parse(text);
  // Eine gelesene kompakte Form ohne Marke: abgelehnt wie ein signiertes Format. Eine benannt abgewiesene (signiert, Key-Binding)
  // behält ihren eigenen Grund; sie bringt ohnehin nichts herein.
  if (_marke !== _IMPORT_GEPRUEFT && roh && typeof roh.abgewiesen !== 'string' && _calledFormat('signedClaims', 'is-compact')(text)) {
    return { formatId, quelleLabel: def.quelle || def.label, sektorId: def.sektor || null,
      ungueltig: true, grund: 'kompakt-nur-geprueft', zeilen: [], listen: [], register: [] };
  }
  return _planAusRoh(formatId, def, roh);
}
/* ── Ebene 3a — eingehende Verifikation eines signierten Anbieter-Zertifikats ──
   Prüft den JWS-Compact VOR jeder Claim-Übernahme gegen den eingebetteten Trust-Authority-Public-
   Key (heute Test-Sentinel). Lehnt ab bei: keinem Compact-Format (blanke JSON-Claims), defekter/
   fehlender Signatur, alg:none bzw. Algorithmus-Confusion (alg-Mismatch im _verifyJWS), manipulierter
   Nutzlast und abgelaufenem Zertifikat — in allen Fällen ein ungültiger Plan, KEINE Claims übernommen.
   Unsignierte Formate (inkl. der Ebene-3b-Fremd-Credentials wie sd-jwt-vc-*) laufen unverändert über
   den synchronen importPlan; deren Prüfung ist eine eigene Strecke (externe Trust-Liste, nicht im Scope). */
/* ── 1C Multi-Typ-Validator (Empfänger-seitig, additiv) ────────────────────
   Dünnes Gate auf das (geprüfte) Template-Objekt {felder:[…]} VOR der Übersetzung.
   L1 Struktur (felder nicht-leeres Array, Grundform) + L3 per-typ (Erzeuger-Regeln
   gespiegelt: feldtyp-Enum, auswahl/mehrfachauswahl -> codeWerte) + Gesamt-Größen-Cap.
   templateType (L2) wird NICHT erzwungen — ein heutiges {felder}-Template läuft durch.
   Liefert null (ok) oder eine Kennung mit Daten (fehlgeformtes Template wird verworfen,
   die attestierten Werte laufen weiter). Empfänger-only: kein Schema/Block-Pin berührt. */
/* ══ DER FELDTYP-SPIEGEL (A376, 20.08.2026) ═══════════════════════════════════════════════
   DER TORWÄCHTER SPIEGELTE DEN ERZEUGER NICHT. Der Kommentar sagte „Erzeuger-Enum
   (submission-schema)" und die Menge nannte SECHS Typen, während der Erzeuger und das
   Einreich-Schema seit Auftrag 5 ZEHN führen. `validateTemplate` verwarf ein Template mit
   einer der vier neuen Feldarten — und zwar ALS GANZES, an der ersten, die es fand.

   DIE FOLGE, gemessen und nicht vermutet: der 56-Feld-Anwaltssatz kam mit NULL Definitionen
   im Depot an. Der Erzeuger baut ihn ohne eine einzige Angleichung, das Zertifikat trägt, die
   Signatur trägt, `_templateFelderUebersetzen` übersetzt alle 56 — und der Torwächter davor
   wirft sie weg. Eine Kammer baut 56 Felder, signiert, liefert an zweitausend Mitglieder aus,
   und niemand merkt, dass nichts ankommt.

   WARUM DIE MENGE JETZT AUS DEM SCHEMA KOMMT UND NICHT AUS EINER HANDLISTE: eine zweite
   Aufzählung derselben Sache ist genau die Fehlerklasse, die diesen Fall erzeugt hat. Der
   Wächter `tools/feldtyp-spiegel-pruefen.js` hält beide Seiten strukturell zusammen —
   Bauart wie `tools/build-feldkatalog.js`. Die Liste hier bleibt lesbar im Quelltext (der Kern
   lädt zur Laufzeit nichts nach), aber sie ist ab jetzt bewacht. */
const _TEMPLATE_FELDTYPEN = new Set(['text', 'textarea', 'zahl', 'datum', 'jaNein', 'auswahl',
  'mehrfachauswahl', 'liste', 'ref', 'refMehrfach', 'verweis']);   // == FELDTYP_IDS des Erzeugers, s. W-feldtyp-spiegel
/* Die Feldarten, die ein LISTEN-Unterfeld tragen darf — eine Liste in einer Liste gibt es
   nicht (submission-schema: `unterFelder.items.feldtyp`). `verweis` bewusst NICHT hier: eine
   externe Adresse ist ein fixer Bestandteil der Feld-Definition (f.ziel), keine sich
   wiederholende Bürgerin-Eingabe — für eine Liste ergibt sie keinen Sinn. */
const _TEMPLATE_UNTERFELD_TYPEN = new Set(['text', 'textarea', 'zahl', 'datum', 'jaNein',
  'auswahl', 'mehrfachauswahl', 'ref', 'refMehrfach']);
const _TEMPLATE_MAX_BYTES = 70 * 1024;     // Größen-Cap auf das Template-Objekt (großzügig; legitime Templates liegen weit darunter)
const _TEMPLATE_FELDNAME_MAX = 300;
const _TEMPLATE_HILFETEXT_MAX = 2000;   // Z32/A112: optionaler Hilfetext je Feld
const VORLAGE_FORMAT_FASSUNG_BEKANNT = 1;              // die höchste Formatfassung einer Vorlage, die dieser Leser kennt
const VORLAGE_NUTZLAST_TYP = 'vivodepot-vorlage';      // Typfeld der signierten Nutzlast; ein Modul trägt es nie
const VORLAGE_GRUND_ZU_NEU = 'vorlage-zu-neu';
/* validateTemplate gibt eine Kennung zurück, dahinter die Daten zum Fall: `feldtyp: ["raumschiff"]`. Die Kennung ist die der Regel in
   docs/pruefregeln/pruefregeln.json (dort „vorlage.feldtyp“); den Satz trägt das Sprachmodul, nicht der Kern. */
const _vorlageDaten = (...daten) => ': ' + JSON.stringify(daten.map((x) => String(x)));
const _TEMPLATE_WORTLAUT_MAX = 60 * 1024;  // 1E: Cap auf den amtlichen Wortlaut-Block (unter dem Objekt-Gesamt-Cap)
/* LIZENZ DER VORLAGE (U2-ADR-514, Entscheidung 22.10.2026). Die geschlossene Liste steht nur in tools/vorlagen-lizenzen.json; der Bau setzt sie ein
   (tools/lib/bibliotheken-einsetzen.js), in der Quelldatei ist sie leer. tests/vorlagen-lizenz.test.js hält Liste, Schema und gebauten Kern gleich.
   Die Angabe sperrt nie: fehlt sie oder ist sie unbekannt, lädt die Vorlage trotzdem und die Vorschau sagt „Lizenz nicht
   erkannt“ (Register, kein Tor, U2-ADR-258). Abweisen ist Sache der Signierstelle, nicht des Lesers. */
const VORLAGEN_LIZENZEN = Object.freeze([]);
const _VORLAGE_RECHTEINHABER_MAX = 200;
function vorlageLizenzAngabe(tpl) {
  const l = tpl && typeof tpl === 'object' ? tpl.lizenz : null;
  if (!l || typeof l !== 'object' || Array.isArray(l)) return Object.freeze({ erkannt: false });
  const r = typeof l.rechteinhaber === 'string' ? l.rechteinhaber.trim() : '';
  if (VORLAGEN_LIZENZEN.indexOf(l.spdx) < 0 || r === '' || r.length > _VORLAGE_RECHTEINHABER_MAX) return Object.freeze({ erkannt: false });
  return Object.freeze({ erkannt: true, spdx: l.spdx, rechteinhaber: r });
}
function validateTemplate(tpl) {
  if (!tpl || typeof tpl !== 'object') return 'kein-objekt';
  let groesse;
  try { groesse = new TextEncoder().encode(JSON.stringify(tpl)).length; } catch (e) { return 'nicht-serialisierbar'; }
  if (groesse > _TEMPLATE_MAX_BYTES) return 'zu-gross' + _vorlageDaten(groesse);
  /* FORMATFASSUNG UND TYPFELD (v929, 12.10.2026; Befund VORLAGE-FASSUNGSUNABHAENGIG-UNGEPRUEFT). Diese Funktion läuft erst NACH
     der Signaturprüfung (einziger Aufrufer: importPlanGeprueft) — die Fassung wird also aus der geprüften Nutzlast gelesen,
     und „zu neu“ entsteht nie aus einer ungeprüften Datei. Fehlt `formatFassung`, gilt 1; der Wert wird NIE in das Objekt
     geschrieben, über dem die Signatur geprüft wurde, und nie in eine gespeicherte Vorlage. Über das Abweisen als Ganzes
     entscheidet nur diese eine Stelle. Sie steht vor der Feldprüfung: eine brechende Fassung trägt ihre Felder unter einem
     anderen Schlüssel, und dieser Leser soll dann „zu neu“ sagen, nicht „felder fehlt“. */
  const _hatFassung = Object.prototype.hasOwnProperty.call(tpl, 'formatFassung');
  if (_hatFassung && !(Number.isInteger(tpl.formatFassung) && tpl.formatFassung >= 1)) return 'formatfassung-ungueltig';
  const _fassung = _hatFassung ? tpl.formatFassung : 1;
  if (_fassung > VORLAGE_FORMAT_FASSUNG_BEKANNT) return 'vorlage-zu-neu';   // wörtlich (== VORLAGE_GRUND_ZU_NEU): der Abgleich der Prüfregeln liest die Gründe als Literale
  const _hatTyp = Object.prototype.hasOwnProperty.call(tpl, 'nutzlastTyp');
  if (_hatTyp) {
    if (tpl.nutzlastTyp !== VORLAGE_NUTZLAST_TYP) return 'nutzlasttyp-widerspruch';
    if (Object.prototype.hasOwnProperty.call(tpl, 'modulTyp')) return 'nutzlasttyp-widerspruch';
  } else if (_fassung >= 2) {
    return 'nutzlasttyp-fehlt';
  } else if (Object.prototype.hasOwnProperty.call(tpl, 'modulTyp')) {
    return 'modul-keine-vorlage';
  }
  if (!Array.isArray(tpl.felder) || tpl.felder.length === 0) return 'felder';   // L1
  for (const f of tpl.felder) {
    if (!f || typeof f !== 'object') return 'feld-kein-objekt';
    /* Schnitt Glied 6 (1.4b): `feldname` ist entweder ein String (Normalfall, unverändert) oder
       Sprachvarianten `{sprache: text,...}` — „ein Modul bringt seine Beschriftungen je Sprache
       mit" statt gestapelter Textsätze (Produktentscheidung, 22.08.2026). */
    if (typeof f.feldname === 'string') {
      if (f.feldname.trim() === '') return 'feldname';
      if (f.feldname.length > _TEMPLATE_FELDNAME_MAX) return 'feldname-zu-lang';
    } else if (_istSprachvariantenObjekt(f.feldname)) {
      for (const v of Object.values(f.feldname)) {
        if (v.length > _TEMPLATE_FELDNAME_MAX) return 'feldname-zu-lang';
      }
    } else {
      return 'feldname';
    }
    if (f.hilfetext != null) {
      if (typeof f.hilfetext !== 'string') return 'hilfetext';
      if (f.hilfetext.length > _TEMPLATE_HILFETEXT_MAX) return 'hilfetext-zu-lang';
    }
    if (typeof f.feldtyp !== 'string' || !_TEMPLATE_FELDTYPEN.has(f.feldtyp)) return 'feldtyp' + _vorlageDaten(String(f.feldtyp));   // L3
    if (f.feldtyp === 'auswahl' || f.feldtyp === 'mehrfachauswahl') {
      /* A447, Zug 3 (21.08.2026) — DIE MELDUNG ZEIGTE AUF DAS FELD, DIE URSACHE LAG WOANDERS.
         Bis heute verlangte diese Stelle `codeWerte` AM FELD und verwarf sonst die GANZE
         Vorlage. Eine Auswahl, deren Werte aus einer MITGEBRACHTEN Liste kommen — genau der
         Fall, für den U2-ADR-051 den `codeListen`-Vertrag gebaut hat —, fiel damit durch,
         obwohl die Werte im selben Bündel lagen. Die Institution las „ohne codeWerte" und
         suchte am Feld; am Feld war nichts falsch.

         GEMESSEN vor dem Bau: ein `auswahl`-Feld mit `codeSystem` und passender
         `codeListen`-Liste wurde abgewiesen; dasselbe Feld mit zusätzlich am Feld
         wiederholten `codeWerte` ging durch. Die Liste zu tragen half nicht.

         BEIDE WEGE GELTEN, und keiner ist ein zweiter Pfad: `codeWerte` ist die Werteliste AM
         Feld, `codeSystem` der Verweis auf eine Liste IM Bündel. Aufgelöst wird gegen die
         `codeListen` DIESES Templates, nicht gegen die App-Registry — geprüft wird die
         Geschlossenheit des Bündels, nicht sein Zusammenspiel mit dem Gerät. */
      const codeWerteDa = Array.isArray(f.codeWerte) && f.codeWerte.length > 0;
      const listeImBuendel = typeof f.codeSystem === 'string' && f.codeSystem !== ''
        && Array.isArray(tpl.codeListen)
        && tpl.codeListen.some((l) => l && l.systemId === f.codeSystem
          && Array.isArray(l.eintraege) && l.eintraege.length > 0);
      if (!codeWerteDa && !listeImBuendel) {
        /* Die Restklasse, die der Auftrag ausdrücklich verlangt: bleibt ein Fall, in dem die
           Meldung eintritt, benennt sie den SCHREIBWEG statt nur das Feld. */
        if (typeof f.codeSystem === 'string' && f.codeSystem !== '') {
          return 'auswahl-codesystem-ohne-liste' + _vorlageDaten(f.codeSystem, f.feldname);
        }
        return 'auswahl-ohne-werte' + _vorlageDaten(f.feldname);
      }
      if (codeWerteDa) {
        for (const c of f.codeWerte) {
          if (!c || typeof c.code !== 'string' || c.code === '' || typeof c.anzeige !== 'string' || c.anzeige === '') return 'codewerte-unvollstaendig';
        }
      }
    }
    /* A376 — die Formprüfung je NEUER Feldart. Sie steht hier und nicht im Übersetzer, weil
       der Torwächter die Stelle ist, an der eine fehlgeformte Vorlage abgewiesen gehört:
       danach ist sie schon übersetzt.
       EINE LISTE OHNE UNTERFELDER IST EIN NAME FÜR NICHTS — der Satz steht wörtlich im
       Einreich-Schema, und hier wird er geprüft. Eine Liste IN einer Liste gibt es nicht. */
    if (f.feldtyp === 'liste' && f.unterFelder != null) {
      /* GEPRÜFT WIRD DIE FORM, WENN SIE DA IST — NICHT IHRE ANWESENHEIT. Das Einreich-Schema
         führt `unterFelder` als OPTIONAL, und der Erzeuger baut Listen auch ohne sie (gemessen
         am Anwalts-Feldsatz: `Mitarbeitende` hat keine). Der Torwächter darf nicht MEHR
         verlangen als der Erzeuger erzeugt — sonst ist er wieder der Spiegel, der nicht
         spiegelt, nur mit anderem Grund.
         Dass eine Liste ohne Unterfelder „ein Name für nichts" ist, bleibt richtig — es ist
         ein Fall für die MELDUNG (Zug 4), nicht für die Sperre. Prüfen, sagen, nicht sperren. */
      if (!Array.isArray(f.unterFelder)) return 'unterfelder-keine-liste' + _vorlageDaten(f.feldname);
      if (f.unterFelder.length > 40) return 'liste-zu-viele-unterfelder' + _vorlageDaten(f.feldname);
      for (const u of f.unterFelder) {
        if (!u || typeof u !== 'object') return 'unterfeld-kein-objekt' + _vorlageDaten(f.feldname);
        if (typeof u.feldname !== 'string' || u.feldname.trim() === '') return 'unterfeld-feldname' + _vorlageDaten(f.feldname);
        if (u.feldname.length > _TEMPLATE_FELDNAME_MAX) return 'unterfeld-feldname-zu-lang' + _vorlageDaten(f.feldname);
        if (typeof u.feldtyp !== 'string' || !_TEMPLATE_UNTERFELD_TYPEN.has(u.feldtyp)) {
          return 'unterfeld-feldtyp' + _vorlageDaten(f.feldname, String(u.feldtyp));
        }
        if (u.feldtyp === 'auswahl' || u.feldtyp === 'mehrfachauswahl') {
          if (!Array.isArray(u.codeWerte) || u.codeWerte.length === 0) return 'unterfeld-auswahl-ohne-werte' + _vorlageDaten(f.feldname, u.feldname);
          for (const c of u.codeWerte) {
            if (!c || typeof c.code !== 'string' || c.code === '' || typeof c.anzeige !== 'string' || c.anzeige === '') return 'unterfeld-codewerte-unvollstaendig' + _vorlageDaten(f.feldname, u.feldname);
          }
        }
      }
    }
    /* `ref`/`refMehrfach` zeigen auf einen EINTRAG (Person, Institution, Dokument). Ihr Ziel
       ergibt sich aus dem `bereich` des Feldes — dieselbe Auflösung, die der Kern für seine
       eigenen Verweis-Felder fährt. Geprüft wird darum die FORM, nicht ein erfundenes
       Ziel-Attribut: ein Verweis ohne Bereich zeigt nirgendwohin. */
    if (f.feldtyp === 'ref' || f.feldtyp === 'refMehrfach') {
      if (typeof f.bereich !== 'string' || f.bereich.trim() === '') return 'verweis-ohne-bereich' + _vorlageDaten(f.feldname);
      if (f.codeWerte != null) return 'verweis-mit-codewerten' + _vorlageDaten(f.feldname);   // ein Verweis ist keine Auswahl
    }
    /* `textarea` ist ein Freitext ohne eigene Formpflicht — er darf nur keine Auswahl-Werte
       tragen, sonst wäre er eine Auswahl mit dem falschen Namen. */
    if (f.feldtyp === 'textarea' && f.codeWerte != null) return 'freitext-mit-codewerten' + _vorlageDaten(f.feldname);
    /* `verweis` (12.09.2026) zeigt auf eine EXTERNE Adresse (Web-URL) — ANDERES Feld als der
       `ref`/`refMehrfach`-„Verweis" direkt darüber (der zeigt auf eine im eigenen Depot
       eingetragene Person/Institution). Geprüft wird die FORM des Ziels, nicht eine Liste
       erlaubter Ziele ("Vokabular öffnen, Tor zu" — jede syntaktisch gültige https-Adresse geht
       durch, keine Positivliste erlaubter Domains). Das Schema bleibt GESCHLOSSEN auf `https:` —
       `javascript:`/`data:`/`file:` u. a. sind Ausführungs- bzw. Lokal-Schemata, keine Adressen;
       ein Feld, das eine Adresse verspricht, darf so etwas nicht durchlassen (die Prüfung ist
       hier bewusst dokumentiert, damit sie nicht wie ein vergessener Fall aussieht). Der Wert
       ist ein FIXER Bestandteil der Feld-Definition (f.ziel) — keine Bürgerin trägt hier einen
       eigenen Wert ein, `feldInputHTML` zeigt für diesen Typ darum kein Eingabefeld. */
    if (f.feldtyp === 'verweis') {
      if (typeof f.ziel !== 'string' || f.ziel.trim() === '') return 'verweis-ohne-ziel' + _vorlageDaten(f.feldname);
      let _zielUrl;
      try { _zielUrl = new URL(f.ziel); } catch (e) { return 'verweis-adresse' + _vorlageDaten(f.feldname); }
      if (_zielUrl.protocol !== 'https:') return 'verweis-nicht-https' + _vorlageDaten(f.feldname);
      if (f.codeWerte != null) return 'verweis-mit-codewerten' + _vorlageDaten(f.feldname);
    }
  }
  // U2-ADR-051: mitgebrachte Code-Listen (optional, additiv) — L3-Formprüfung wie codeWerte.
  // Größe deckelt der Gesamt-Cap oben; hier nur Form: systemId + nicht-leere eintraege {code, anzeige}.
  if (tpl.codeListen != null) {
    if (!Array.isArray(tpl.codeListen)) return 'codelisten-keine-liste';
    if (tpl.codeListen.length > 20) return 'codelisten-zu-viele' + _vorlageDaten(tpl.codeListen.length);
    for (const l of tpl.codeListen) {
      if (!l || typeof l !== 'object') return 'codeliste-kein-objekt';
      if (typeof l.systemId !== 'string' || l.systemId.trim() === '') return 'codeliste-systemid';
      if (l.systemId.length > 120) return 'codeliste-systemid-zu-lang';
      if (!Array.isArray(l.eintraege) || l.eintraege.length === 0) return 'codeliste-ohne-eintraege' + _vorlageDaten(l.systemId);
      for (const c of l.eintraege) {
        if (!c || typeof c.code !== 'string' || c.code === '' || typeof c.anzeige !== 'string' || c.anzeige === '') return 'codeliste-eintraege-unvollstaendig' + _vorlageDaten(l.systemId);
      }
      /* U2-ADR-040-Nachtrag 4b (Stufe 2, A110/Z14, G3-Abweichung 06.08.2026) — Herkunft der
         Code-Werte: die `uri` einer mitgebrachten codeListe muss auf eine bei UNS geführte
         Terminologie zeigen (Abgleich gegen `CODE_LISTEN`, dieselbe Registry, die die App zur
         Laufzeit selbst führt — kein zweiter Statusort, Regel 5). Geprüft wird die HERKUNFT des
         Codes, NICHT seine fachliche Passung (4c) — ein unbekanntes oder fehlendes System wird
         abgelehnt, nicht still durchgelassen. Schließt eine reale Lücke: vorher konnte eine
         Vorlage auf ein frei erfundenes Code-System zeigen und die Formprüfung passieren. */
      if (typeof l.uri !== 'string' || l.uri.trim() === '' || !_GEFUEHRTE_TERMINOLOGIE_URIS().has(kanonischesCodeSystem(l.uri.trim()))) {
        return 'codeliste-herkunft' + _vorlageDaten(l.systemId, JSON.stringify(l.uri || null));
      }
    }
  }
  // 1E: amtlicher Wortlaut (optional, additiv) — getrennt von felder. Wenn gesetzt: String,
  // begrenzt; und wortlautQuelle (Behörde/Titel/Lizenz) ist dann Pflicht (eigene Lizenz-Realität).
  if (tpl.wortlaut != null) {
    if (typeof tpl.wortlaut !== 'string') return 'wortlaut';
    if (tpl.wortlaut.length > _TEMPLATE_WORTLAUT_MAX) return 'wortlaut-zu-lang' + _vorlageDaten(tpl.wortlaut.length);
    const q = tpl.wortlautQuelle;
    if (!q || typeof q !== 'object') return 'wortlaut-ohne-quelle';
    if (typeof q.behoerde !== 'string' || q.behoerde.trim() === '') return 'wortlautquelle-behoerde';
    if (typeof q.titel !== 'string' || q.titel.trim() === '') return 'wortlautquelle-titel';
    if (typeof q.lizenz !== 'string' || q.lizenz.trim() === '') return 'wortlautquelle-lizenz';
  }
  // 1E: optionale zweite Quelle (übergeordnete Broschüre/Portal). Wenn gesetzt: Objekt mit behoerde/titel/url.
  if (tpl.wortlautQuelleBroschuere != null) {
    const bq = tpl.wortlautQuelleBroschuere;
    if (typeof bq !== 'object') return 'broschuere-kein-objekt';
    if (typeof bq.behoerde !== 'string' || bq.behoerde.trim() === '') return 'broschuere-behoerde';
    if (typeof bq.titel !== 'string' || bq.titel.trim() === '') return 'broschuere-titel';
    if (typeof bq.url !== 'string' || bq.url.trim() === '') return 'broschuere-url';
  }
  /* TEMPLATE-URL-SCHEMA-UNGEPRUEFT (05.10.2026): beide Quell-URLs werden als Verweis gesetzt (wortlautVorlageHTML).
     Bis hierher prüfte nichts das Schema, ein `javascript:`-Ziel ging durch. Dieselbe Form wie beim `verweis`-Feld:
     nur https:. Die URL der ersten Quelle ist freiwillig, wird aber geprüft, sobald sie da ist, auch ohne Wortlaut.
     Die Senke prüft noch einmal (_verweisZielGeprueft). Probe: tests/vorlagen-url-schema.test.js. */
  for (const [_qName, _qObj] of [['wortlautQuelle', tpl.wortlautQuelle], ['wortlautQuelleBroschuere', tpl.wortlautQuelleBroschuere]]) {
    if (!_qObj || typeof _qObj !== 'object' || _qObj.url == null) continue;
    let _qUrl;
    try { _qUrl = new URL(String(_qObj.url)); } catch (e) { return _qName + '.url:ungueltig'; }
    if (_qUrl.protocol !== 'https:') return _qName + '.url:schema-nicht-https';
  }
  return null;   // ok (additiv: fehlendes templateType ist erlaubt)
}

/* ── 1E: signierte amtliche Standard-Vorlagen (read-only Wortlaut, § 5 UrhG) ──
   Vier amtliche Dokument-Wortlaute als Vivodepot-eigene Standard-Vorlagen (Patientenverfügung,
   Betreuungsverfügung, Vollmacht, Organspendeausweis). `wortlaut` = unveränderter amtlicher Text
   (EIN Block), `felder` = Vivodepot-Eingabestruktur, `wortlautQuelle` = Herkunft/Lizenz.
   KORREKTUR (Vollmacht/Betreuung-Generatoren, 01.08.2026): dieser Absatz behauptete
   „Drei... die Vorsorgevollmacht ist bewusst NOCH NICHT dabei" — der `enduring-power-of-attorney`-Eintrag
   stand zu diesem Zeitpunkt längst im Array, Klausel/Ankreuz-Zuordnung gegen das BMJ-PDF wurde
   im selben Auftrag geprüft und deckt sich byte-genau. Übernommen ist nicht gemessen — auch bei
   eigenen Kommentaren. Produktiv-Signatur (templateJws mit dem Vivodepot-Anbieter-Key) erfolgt
   — KEY tabu. */

let STANDARD_VORLAGEN = []; // U2-ADR-345: materialisiert aus BUERGERMODUL_BUENDEL

/* U2-ADR-121 \u2014 Rechtsraum-Katalog \u00fcber die Instrument-Typen (Posten 3, Kern-Umbau). Drei
   Felder je Typ (Wortlaut/Textbausteine, Formvorschriften, Fristen-/Vorrangregeln), Deutschland
   der einzige Eintrag. Referenziert bestehende Quellen, verdoppelt sie NICHT: STANDARD_VORLAGEN
   bleibt die signierte Quelle (\u00a7 5 UrhG, templateJws, _BASIS_VERIFY_SCHARF) f\u00fcr enduring-power-of-attorney/
   custodianship-declaration/living-will; der Schrittsatz der KI-Verfügung bleibt die unsignierte Forschungssynthese
   f\u00fcr ki-verfuegung. Testament hat weiterhin KEINEN eigenen Wortlaut (U2-ADR-070, leerer Korpus)
   \u2014 nur Formvorschrift/Fristen sind hier belegt. `spousal-emergency-representation` ist kein Vivodepot-
   Dokument-Typ (kein Eintrag in `standardDokumente`), sondern eine bestehende Vertretungsart
   (`vertretung_art`) mit eigener Frist \u2014 als eigener Katalog-Eintrag gef\u00fchrt, nicht unter einem
   der f\u00fcnf Instrument-Typen erzwungen.
   Ein Land in der VC-Identit\u00e4t (VC-Identit\u00e4t) ist AUSDR\u00dcCKLICH NICHT Teil dieses Katalogs \u2014
   Freigabe-Entscheidung Posten 2 (SP, 01.08.2026): separates Formatfeld, keine Rechtswahl. Seit dem Befund
   SDJWT-COUNTRY-CODE-DE (03.10.2026) schreibt die VC-Identit\u00e4t gar kein Land mehr. */
function _standardVorlage(id) { return STANDARD_VORLAGEN.find((v) => v.id === id) || null; }
/* U2-ADR-121 Posten 7 (Kellerwand 1, U2-ADR-037-Muster): `katalogVersion` ist die Version, GEGEN
   DIE dieser Katalog-Eintrag gebaut wurde \u2014 nicht \u201edie aktuelle Version". Alle sechs Eintr\u00e4ge
   sind hier zum ersten Mal gebaut, darum einheitlich 1. \u00c4ndert sich ein Paragraf sp\u00e4ter (Novelle),
   bekommt NUR der betroffene Eintrag eine neue Zahl; ein zu diesem Zeitpunkt bereits gestempeltes
   Instrument (Zug 4, Punkt 5) bleibt bei der Version, unter der es entstand.
   U2-ADR-121 Posten 3: `zweck` ist RECHTSRAUMUNABH\u00c4NGIG und sitzt darum auf `typ`-Ebene, NICHT
   unter `DE` \u2014 Cross-Jurisdiktions-Matching l\u00e4uft \u00fcber den Zweck, nicht \u00fcber den deutschen Namen.
   Stabile Schl\u00fcssel (kein Freitext): 'vermoegenssorge', 'gesundheitssorge', 'nachlass',
   'postmortalespersoenlichkeitsrecht' (Nachtrag, Freigabe SP 02.08.2026 \u2014 vierter Wert f\u00fcr
   `ki-verfuegung`, s. Kommentar dort). Nur an den f\u00fcnf ECHTEN Instrument-Typen vergeben (nicht an
   `spousal-emergency-representation` \u2014 die ist laut Kommentar unten kein Instrument-Typ, sondern eine
   Vertretungsart). */
/* R1 „Rechtsraum als Modul im Kern“ (09.10.2026, Nachfolge U2-ADR-285/382): das Gerüst trägt kein Rechtsraum-Fach mehr.
   `AB_WERK_RECHTSRAUM_DE` und seine Quelle `AB_WERK_RECHTSRAUM_KATALOG_QUELLE` waren seit dem Gerüst-Schnitt S3 in jedem Produkt
   leer — kein Konfektionierer backte sie; jeder Rechtsraum, auch der deutsche, kommt als Moduldatei in AB_WERK_RECHTSRAUM_PRODUKT. */
/* U2-ADR-121 Posten 7 (Kellerwand 3, U2-ADR-037-Muster): geschuetzter Zugriff auf einen Katalog-
   Wert \u2014 ein unbekannter `typ`, ein unbekannter `rechtsraum` oder ein fehlender Zwischenschritt
   im `pfad` liefert `undefined` statt eine TypeError zu werfen.
   U2-ADR-382: KEIN separater nativer Zweig mehr — `AB_WERK_RECHTSRAUM_DE` IST das Ab-Werk-DE-Modul
   und wird über `_RECHTSRAUM_MODUL_REGISTRY['DE']` gelesen (via `_rechtsraumAbWerkRegistrySeed`,
   s. dort), wie jedes andere Modul auch. Zwei Register bleiben, in derselben Reihenfolge wie
   zuvor: die Gerüst-eigene, TA-verifizierte Registry (Weg A, höhere Vertrauensstufe — ein
   späteres echtes TA-Zertifikat für DE ODER ein echter zweiter Rechtsraum schlägt die Ab-Werk-
   Saat) VOR der Modul-Registry (Weg B/Ab-Werk-Saat). */
function _rechtsraumKatalogLesen(typ, rechtsraumRoh, ...pfad) {
  const rechtsraum = rechtsraumKennung(rechtsraumRoh);   // U2-ADR-477: derselbe Schlüssel wie beim Anmelden
  let knoten;
  const geruestTypen = _RECHTSRAUM_GERUEST_REGISTRY[rechtsraum];
  knoten = geruestTypen ? geruestTypen[typ] : undefined;
  if (knoten == null) {
    const modulTypen = _RECHTSRAUM_MODUL_REGISTRY[rechtsraum];
    knoten = modulTypen ? modulTypen[typ] : undefined;
  }
  for (const schluessel of pfad) {
    if (knoten == null) return undefined;
    knoten = knoten[schluessel];
  }
  return knoten;
}
/* U2-ADR-254 (04.09.2026) — der Vorschlagswert aus ADR-121 Punkt 2: „Ein
   Depot-weites Feld ist höchstens ein Vorschlagswert für neu anzulegende Dokumente, keine Aussage
   über den Inhalt des Depots." Kein Depot-ATTRIBUT (ADR-121 verwirft das ausdrücklich — der
   Mehrfach-Rechtsraum-Fall/Immigration bräuchte sonst mehrere gleichzeitig gültige Depot-Felder),
   sondern eine reine Ableitung aus dem, was gerade angedockt ist. Ist GENAU EIN nicht-deutscher
   Rechtsraum angedockt, ist er der einzig eindeutige Vorschlag; bei keinem oder mehreren
   angedockten bleibt der bisherige DE-Pfad unverändert — kein Ratespiel bei echtem
   Mehrfach-Rechtsraum, für den das bürgersichtbare Auswahlfeld laut ADR-121 weiterhin
   „Ausdrücklich offen" bleibt. */
function _rechtsraumVorschlagswert() {
  /* R1 (09.10.2026): der Vorschlag ist der Rechtsraum der Zusammenstellung (`_rechtsraumDerZusammenstellung`, aus dem Rezept).
     Ohne ihn '' — kein Rückfall auf „DE“. Ein eingelassenes oder mitgereistes Modul schlägt weiterhin nichts vor
     (Selbst-Einlass-Sperre, 04.10.2026); wählbar wird es mit der Rechtsraum-Wahl. */
  return _rechtsraumDerZusammenstellung();
}

/* ══ DIE REGELN EINES RECHTSRAUMS (05.10.2026, Befund SPRACHREGELN-NICHT-ANGEWENDET; zusammengeführt mit U2-ADR-480 am 30.10.2026) ══
   Ein Rechtstext — eine Vollmacht, eine Betreuungsverfügung — steht im Datums- und Zahlformat seines Rechtsraums, nicht in dem
   der Oberfläche: eine englische Oberfläche ändert nicht, wie ein deutsches Gericht ein Geburtsdatum oder einen Betrag liest.
   Darum trägt das Rechtsraum-Modul `regeln` mit `datumsformat`, `dezimaltrenner` und `tausendertrenner` (dieselben Werte wie im
   Sprachmodul) neben `waehrung`. Geprüft wird an EINER Stelle, `_rechtsraumRegelnGrund` (U2-ADR-480): eine unbekannte Regel oder
   ein Wert außerhalb der geschlossenen Liste weist das ganze Modul ab. Ohne Regel gilt das neutrale Format (ISO, Punkt, kein
   Tausendertrenner) — kein deutscher Rückfall. */
// Die geltenden Regeln eines Rechtsraums: das Modul, das ab Werk in diesem Produkt steckt, vor
// einem Modul aus dem Depot — dieselbe Rangfolge wie der Katalog (`_rechtsraumModuleAusDepotAnmelden`,
// 'DE' aus dem Depot nie). Kein Modul mit Regel → leeres Objekt.
function rechtsraumRegeln(rechtsraumRoh) {
  const rr = rechtsraumCodeNormalisieren(rechtsraumRoh);
  if (!rr) return {};
  const kandidaten = [];
  try { for (const m of AB_WERK_RECHTSRAUM_PRODUKT) if (!validateRechtsraumModul(m)) kandidaten.push(m); } catch (_) { /* vor der Saat */ }
  if (!_rechtsraumCodeAbWerk(rr)) {   // R1 (U2-ADR-504 § 3 Nr. 4): reserviert ist jeder Ab-Werk-Code, nicht fest „DE“
    try {
      const liste = (data && Array.isArray(data.rechtsraumModule)) ? _depotModuleWirksam(data.rechtsraumModule, 'rechtsraumModule') : [];
      for (const m of liste) kandidaten.push(m);
    } catch (_) { /* kein Depot */ }
  }
  for (const m of kandidaten) {
    if (!m || rechtsraumCodeNormalisieren(m.rechtsraum) !== rr || !m.regeln || _rechtsraumRegelnGrund(m)) continue;
    const regeln = {};
    for (const k of _RR_FORMAT_REGELN) if (m.regeln[k] !== undefined) regeln[k] = m.regeln[k];
    if (Object.keys(regeln).length) return regeln;
  }
  return {};
}
// Ein Datum in einem Rechtstext: nach der Regel des Rechtsraums, in dem das Dokument entsteht.
function rechtstextDatumAnzeigen(iso, rechtsraum) {
  const r = (rechtsraum != null) ? rechtsraum : _rechtsraumVorschlagswert();
  return datumAnzeigen(iso, { regeln: rechtsraumRegeln(r) });
}

/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-121 Posten 8 (Zug 6) — Rechtsraum-Modul: Payload-Vertrag für einen
   ZWEITEN Rechtsraum
   ────────────────────────────────────────────────────────────────────────
   Schema s. docs/rechtsraum-modul/rechtsraum-modul-schema.json. Geteilte
   Infrastruktur mit dem Feld-Modell (U2-ADR-037): signierter Vertrag (die
   zweistufige JWS-Kette `verifiziereTemplateKette` ist bereits generisch —
   NICHT dupliziert, direkt wiederverwendet), tpl_-Namensraum-Schutz
   (`_TEMPLATE_FELDID_PRAEFIX`), Versionierung, Unbekannt-Skip.

   ZWEI ABWEICHUNGEN vom Feld-Modell-Muster (Entscheidung 8):
     1) Aktualisieren statt Einfrieren — ein Modul mit höherer `moduleVersion`
        ERSETZT den gespeicherten Stand desselben `rechtsraum`-Codes
        (_rechtsraumModulEinbetten). feldDefinitionen/codeListen frieren beim
        Import für immer ein; Rechtsraum-Inhalt soll aktuell bleiben.
     2) Vom Kontrollfluss lesbar — s. _rechtsraumKatalogLesen oben.

   AUSDRÜCKLICH NICHT TEIL DIESES ZUGS (ADR „Ausdrücklich offen"):
   Contributor-Vertrauensweg — wer ein Modul signieren/liefern darf, ist
   unentschieden. Diese Datei baut die VERTRAGSSTRUKTUR (Schema,
   Lade-/Aktualisierungsmechanismus) und die technische Verifikationskette,
   nicht die Frage, welchem Anbieter-Schlüssel die App am Ende vertraut. */

// Größen-Cap, analog _TEMPLATE_MAX_BYTES (Template-Vertrag) — großzügig, legitime Module liegen
// weit darunter.
const _RECHTSRAUM_MODUL_MAX_BYTES = 200 * 1024;
// Bekannt sind die Dokumenttypen des Produkts: die Instrumente aus `vorsorge-dokumente` und die Notvertretung aus `vorsorge-ablauf`. Ein
// Rechtsraum-Modul darf Inhalt zu einem bekannten Typ beitragen, aber keinen neuen ohne tpl_ beanspruchen (Namensraum-Schutz, s.
// _rechtsraumModulUebersetzen). Welche Rechtsräume ab Werk dabei sind, ändert daran nichts: auch ohne einen bringt ein Land sein Modul
// mit. Gelesen werden nur die Module ab Werk, nie `data`: ein eingelassenes Modul macht keinen Typ bekannt. Das Studio liest dieselben
// zwei Module (tools/studio-rechtsraeume-backen.js). Probe: tests/template-generator.test.js [RR-11].
const _RECHTSRAUM_TYPEN = Object.freeze([...new Set(_VORSORGE_DOKUMENTE.map((d) => d && d.instrumentTyp).concat(_VORSORGE_NOTVERTRETUNG))]
  .filter((t) => typeof t === 'string' && t !== ''));
function _rechtsraumTypBekannt(typ) { return _RECHTSRAUM_TYPEN.indexOf(typ) >= 0; }
/* R1 (09.10.2026, Bedingung „Selbst-Einlass“): reserviert ist der Code jedes Rechtsraum-Moduls, das AB WERK in diesem Produkt
   steckt — im DE-Produkt „DE“, in einem anderen Produkt dessen Code, im nackten Gerüst keiner. Ein selbst eingelassenes Modul kann
   den eingebauten Rechtsraum darum nie belegen. Probe mit Rot-Beweis: die Kern-Probe „[R1·Selbst-Einlass]“. */
/* U2-ADR-477 (Geltungsbereich als Liste): verglichen wird der Schlüssel aus `rechtsraumKennung`, und reserviert ist auch jede
   Liste, die einen Ab-Werk-Code als Eintrag nennt oder einen Eintrag einer Ab-Werk-Liste — sonst belegte ["XX", "<Ab-Werk-Code>"]
   den eingebauten Rechtsraum über ein eigenes Fach. Ein Modul mit einem anderen Schlüssel bleibt frei. */
function _rechtsraumCodeAbWerk(roh) {
  const code = rechtsraumKennung(roh);
  if (!code) return false;
  const saat = _rechtsraumAbWerkRegistrySeed();
  if (Object.prototype.hasOwnProperty.call(saat, code)) return true;
  const belegt = Object.keys(saat).join(',').split(',');
  return code.split(',').some((teil) => belegt.indexOf(teil) >= 0);
}

/* U2-ADR-477: `quelle` eines Rechtsraum-Moduls — dieselbe Form wie `wortlautQuelle` einer Vorlage
   ({behoerde, titel, lizenz}, je ein nicht-leerer String; `url` und `stand` wie dort, frei, aber ist `url` da,
   ist sie ein nicht-leerer String; weitere Angaben wie das Abrufdatum frei).
   Fehlt sie, bleibt alles wie bisher; ist sie da, muss sie vollständig sein. Der Kern zeigt sie nicht an,
   er hält nur fest, dass ein übernommener Text seine Herkunft und Lizenz mitbringt. */
function _rechtsraumQuelleGueltig(q) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) return false;
  const pflicht = [q.behoerde, q.titel, q.lizenz].concat(q.url == null ? [] : [q.url]);   // url nur, wenn sie da ist
  return pflicht.every((w) => typeof w === 'string' && w.trim() !== '');
}
// Strukturprüfung EINES bereits JWS-verifizierten Modul-Payloads (Kellerwand-Stil: leerer String =
// gültig, sonst die Kennung des Verwerfungsgrunds, dieselbe wie am Einlass). Prüft NICHT die Signatur — das leistet verifiziereTemplateKette.
function validateRechtsraumModul(modul) {
  if (!modul || typeof modul !== 'object') return 'kein-objekt';
  let groesse;
  try { groesse = new TextEncoder().encode(JSON.stringify(modul)).length; } catch (e) { return 'nicht-serialisierbar'; }
  if (groesse > _RECHTSRAUM_MODUL_MAX_BYTES) return 'zu-gross';
  if (!rechtsraumKennung(modul.rechtsraum)) return 'rechtsraum';   // U2-ADR-477: String oder gültige Liste
  /* R1 (09.10.2026): keine Reservierung mehr an dieser Stelle. Die Ab-Werk-Saat prüft hier ihre eigenen Moduldateien — auch das
     deutsche; reserviert wird am Einlass (EINLASS_REGISTER, `_rechtsraumCodeAbWerk`). */
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return 'moduleVersion';
  if (!modul.typen || typeof modul.typen !== 'object' || Array.isArray(modul.typen)) return 'typen';
  if (!Object.keys(modul.typen).length) return 'typen';
  const listenGrund = _rechtsraumListenGrund(modul);
  if (listenGrund) return listenGrund;   // die Kennung des verletzten Schlüssels ('codeListen' | 'felder')
  const formGrund = _rechtsraumKennungsformGrund(modul);
  if (formGrund) return formGrund;
  if (_rechtsraumRegelnGrund(modul)) return 'regeln';
  if (_rechtsraumKennungsartenGrund(modul)) return 'kennungsarten';
  return '';
}

/* U2-ADR-480: die Regeln eines Rechtsraum-Templates: `waehrung`, ein Code nach ISO 4217 (drei Großbuchstaben, dieselbe Form wie
   TEXTSATZ_REGEL_FORM), und seit U2-ADR-484 die Formatregeln des Rechtstexts (`datumsformat`, `dezimaltrenner`,
   `tausendertrenner`, je nach derselben Formprobe). Ein anderer Schlüssel oder ein anderer Wert weist
   das GANZE Modul ab — eine still verworfene Regel wäre ein Template, das etwas anderes sagt, als es zeigt. Schema:
   docs/rechtsraum-modul/rechtsraum-modul-schema.json (`regeln`). Liefert true bei einem Verstoß. */
const _RR_FORMAT_REGELN = Object.freeze(['datumsformat', 'dezimaltrenner', 'tausendertrenner']);
/* Kern raus: Rechtsraum (19.12.2026): zwei weitere Regeln, die vorher deutsch im Kern standen.
   · `anschrift`: `{ plzOrt, strasseNr }`, je ein regulärer Ausdruck mit genau zwei Gruppen (Postleitzahl und Ort; Straße und
     Hausnummer). Er erkennt nur Eindeutiges, das Ergebnis bleibt ein Vorschlag (U2-ADR-467). Ohne Regel: kein Vorschlag.
     Named groups give the order in which the two parts are written. `strasseNrTrennzeichen` (optional) stands between street and number.
   · `stellenHeute`: `{ <Kurzform aus der Vorlage>: <heutige Kurzform> }` für Stellen, die seit dem Stand einer Vorlage umbenannt
     wurden (Signatursatz). */
const _RR_ANSCHRIFT_SCHLUESSEL = Object.freeze(['plzOrt', 'strasseNr', 'strasseNrTrennzeichen']);
const _RR_STELLE_KURZ = /^[^()\s,]{2,8}$/;
const _RR_REGELN_SCHLUESSEL = Object.freeze(['waehrung', ..._RR_FORMAT_REGELN, 'anschrift', 'stellenHeute', 'volljaehrigAb', 'kindAblage', 'arbeitsfreieWochentage']);
/* `volljaehrigAb`: das Alter in Jahren, mit dem eine Person volljährig ist. `kindAblage`: { fristJahre, quelle }, wie viele Jahre danach die
   Datei des Kindes im Pod bleibt, und worauf die Frist beruht. `arbeitsfreieWochentage`: die Wochentage, die bei einer Frist in Werktagen
   nicht zählen, nach ISO 8601 (1 Montag bis 7 Sonntag). Gelesen werden sie nur aus dem Ab-Werk-Modul (_volljaehrigAb, _kindPodFristJahre,
   _arbeitsfreieWochentage). */
function _rrAlterRegelFalsch(r) {
  const ganz = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
  if (r.volljaehrigAb !== undefined && !ganz(r.volljaehrigAb, 1, 30)) return true;
  const frei = r.arbeitsfreieWochentage;
  if (frei !== undefined && !(Array.isArray(frei) && frei.length < 7 && new Set(frei).size === frei.length && frei.every((x) => ganz(x, 1, 7)))) return true;
  if (r.kindAblage === undefined) return false;
  const k = r.kindAblage;
  return !k || typeof k !== 'object' || Array.isArray(k) || Object.keys(k).some((x) => x !== 'fristJahre' && x !== 'quelle')
    || !ganz(k.fristJahre, 0, 99) || typeof k.quelle !== 'string' || !k.quelle.trim();
}
function _rrZweiGruppenMusterFalsch(m) {
  if (typeof m !== 'string' || !m || m.length > 200) return true;
  try { const r = new RegExp('|' + m).exec(''); return r.groups ? !Object.keys(r.groups).every((part) => _eigenerWert(ADDRESS_FIELDS, part)) : r.length !== 3; } catch (_) { return true; }
}
function _rechtsraumRegelnGrund(modul) {
  if (modul.regeln === undefined) return false;
  const r = modul.regeln;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return true;
  for (const k of Object.keys(r)) if (_RR_REGELN_SCHLUESSEL.indexOf(k) < 0) return true;
  if (_rrAlterRegelFalsch(r)) return true;
  if (r.anschrift !== undefined) {
    const a = r.anschrift;
    if (!a || typeof a !== 'object' || Array.isArray(a) || !Object.keys(a).length) return true;
    if (Object.keys(a).some((k) => _RR_ANSCHRIFT_SCHLUESSEL.indexOf(k) < 0 || (k === 'strasseNrTrennzeichen' ? !(typeof a[k] === 'string' && /^[^\p{L}\p{N}\p{C}]{1,3}$/u.test(a[k])) : _rrZweiGruppenMusterFalsch(a[k])))) return true;
  }
  if (r.stellenHeute !== undefined) {
    const st = r.stellenHeute;
    if (!st || typeof st !== 'object' || Array.isArray(st) || Object.keys(st).length > 64) return true;
    if (Object.keys(st).some((k) => !_RR_STELLE_KURZ.test(k) || typeof st[k] !== 'string' || !st[k].trim() || st[k].length > 40)) return true;
  }
  for (const k of _RR_FORMAT_REGELN) {
    if (r[k] !== undefined && !_textsatzRegelWertGut(k, r[k])) return true;
  }
  return r.waehrung !== undefined && !(typeof r.waehrung === 'string' && TEXTSATZ_REGEL_FORM.waehrung.test(r.waehrung));
}

/* Staatsangehörigkeit Teil B (04.10.2026): Codelisten und Feldbindungen eines Rechtsraum-Moduls. Die Liste ist Inhalt des
   Templates, nicht des Gerüsts (DE: die DESTATIS-Staatsangehörigkeitsliste in tools/rechtsraum-de-modul.json). Dieselben
   Feldnamen wie die Dateien in code-listen/. Ein Verstoß weist das GANZE Modul ab, nicht nur die Liste: eine Bindung, die ins Leere
   zeigt, oder eine Liste ohne eindeutige systemId wäre eine stille Teil-Annahme. Schema: docs/rechtsraum-modul/
   rechtsraum-modul-schema.json (`codeListen`, `felder`), Gleichlauf in tests/mit-modul/modul-schema-rechtsraum.test.js.
   Liefert '' oder den Grund ('codeListen' | 'felder'). */
const _RR_LISTE_SCHLUESSEL = Object.freeze(['systemId', 'uri', 'version', 'kuerzel', 'lizenz', 'status', 'hinweis', 'daten']);
const _RR_LISTENEINTRAG_SCHLUESSEL = Object.freeze(['code', 'anzeigeName', 'iso3166Alpha2', 'hinweis', 'gueltigBis', 'pidSonderwert', 'lesehilfeSchluessel']);
/* Die Werte, die in einer Liste von Ländercodes neben ISO 3166-1 stehen dürfen, geschlossen; das Format-Modul nennt sie samt Quelle. Keine Länderannahme: WELCHER Listeneintrag ihn trägt, steht im
   Template (`pidSonderwert` am Eintrag). Ein anderer Wert weist das ganze Modul ab. */
const COUNTRY_VALUES_BESIDE_ISO = Object.freeze([...(formatAngaben('country-codes').special || [])]);
/* Nachtrag U2-ADR-307/309 (13.12.2026): ein Feld-Eintrag trägt eine Codeliste ODER eine Frist (`fristRegel`) ODER einen
   Gültigkeits-Vorschlag (`gueltigkeitVorschlag`), auch mehreres davon. Frist und Vorschlag laufen durch denselben Prüfer wie am
   Feld; jede trägt eine Fundstelle (`quelle`). Ein Verstoß weist das ganze Modul ab (Grund 'felder'). */
const _RR_BINDUNG_SCHLUESSEL = Object.freeze(['codeListe', 'mehrfach', 'fristRegel', 'gueltigkeitVorschlag']);
/* Nachtrag 02.12.2026: `kennungsformen` — die Form einer amtlichen Kennung dieses Rechtsraums (etwa der Steuer-Identifikationsnummer),
   an der ein Format-Modul die passenden Zeilen einer Liste erkennt, ohne einen Freitext zu vergleichen. `muster` (regulärer Ausdruck,
   nach dem Entfernen der Zeichen aus `entfernen`), wahlweise `pruefziffer`: die Beschreibung des Verfahrens (Nachtrag 18.12.2026).
   Wahlweise `melden`: die Felder, an denen eine falsche Prüfziffer beim Eintragen gemeldet wird (prüfen, sagen, nicht sperren). */
const _RR_KENNUNGSFORM_SCHLUESSEL = Object.freeze(['muster', 'entfernen', 'pruefziffer', 'melden', 'rechtsgrundlage', 'hinweis']);
const _RR_KENNUNGSFORM_ID = /^[a-z][a-z0-9-]{0,63}$/;
const _RR_MELDEN_SCHLUESSEL = Object.freeze(['felder', 'art', 'muster']);
const _RR_MELDEN_FELD = /^[A-Za-z][A-Za-z0-9_]{0,63}(\.[A-Za-z][A-Za-z0-9_]{0,63}){1,2}$/;
const _RR_MELDEN_ART = /^[a-z][a-z0-9-]{0,31}$/;
// Die Bausteine der Prüfziffern (_PZ_VERFAHREN) stehen vor den Lesern der Formate, die sie beim Laden schon brauchen.
// true, wenn die Beschreibung eines Prüfziffer-Verfahrens nicht trägt (unbekanntes Verfahren, fremder Schlüssel, Wert außerhalb der Grenzen).
function _pruefzifferBeschreibungFalsch(pz) {
  if (!pz || typeof pz !== 'object' || Array.isArray(pz)) return true;
  const v = _eigenerWert(_PZ_VERFAHREN, pz.verfahren);
  if (!v || Object.keys(pz).some((k) => k !== 'verfahren' && k !== 'modulus' && v.schluessel.indexOf(k) < 0)) return true;
  if (pz.buchstaben !== undefined && !_eigenerWert(_PZ_BUCHSTABEN, pz.buchstaben)) return true;
  return v.falsch(pz);
}
// Die Stellen eines Werts als Ziffern: eine Ziffer bleibt sie selbst, ein Buchstabe A–Z wird nach `buchstaben` zur Zahl und geht mit
// ihren Ziffern ein. Ohne `buchstaben` oder bei einem anderen Zeichen: null.
function _pzStellen(t, buchstaben) {
  const start = buchstaben ? _eigenerWert(_PZ_BUCHSTABEN, buchstaben) : 0;
  const aus = [];
  for (const c of t) {
    if (c >= '0' && c <= '9') { aus.push(+c); continue; }
    if (!start || c < 'A' || c > 'Z') return null;
    for (const d of String(c.charCodeAt(0) - 65 + start).padStart(2, '0')) aus.push(+d);
  }
  return aus;
}
// REIN. Trägt `wert` (schon in der Form der Kennung) die Prüfziffer nach der Beschreibung `pz`? Eine Beschreibung, die nicht trägt: false.
function pruefzifferStimmt(pz, wert) {
  if (typeof wert !== 'string' || wert.length < 2 || _pruefzifferBeschreibungFalsch(pz)) return false;
  return _PZ_VERFAHREN[pz.verfahren].rechne(pz, wert);
}
function _rechtsraumMeldenFalsch(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || Object.keys(m).some((x) => _RR_MELDEN_SCHLUESSEL.indexOf(x) < 0)) return true;
  if (!Array.isArray(m.felder) || !m.felder.length || m.felder.length > 16 || !m.felder.every((f) => typeof f === 'string' && _RR_MELDEN_FELD.test(f))) return true;
  if (typeof m.art !== 'string' || !_RR_MELDEN_ART.test(m.art)) return true;
  if (m.muster === undefined) return false;
  if (typeof m.muster !== 'string' || !m.muster || m.muster.length > 200) return true;
  try { new RegExp(m.muster); } catch (_) { return true; }
  return false;
}
function _rechtsraumKennungsformGrund(modul) {
  if (modul.kennungsformen === undefined) return '';
  const k = modul.kennungsformen;
  if (!k || typeof k !== 'object' || Array.isArray(k)) return 'kennungsformen';
  for (const id of Object.keys(k)) {
    const f = k[id];
    if (!_RR_KENNUNGSFORM_ID.test(id) || !f || typeof f !== 'object' || Array.isArray(f) || Object.keys(f).some((x) => _RR_KENNUNGSFORM_SCHLUESSEL.indexOf(x) < 0)) return 'kennungsformen';
    if (typeof f.muster !== 'string' || !f.muster || f.muster.length > 200) return 'kennungsformen';
    try { new RegExp(f.muster); } catch (_) { return 'kennungsformen'; }
    if (f.entfernen !== undefined && !(typeof f.entfernen === 'string' && f.entfernen.length <= 8)) return 'kennungsformen';
    if (f.pruefziffer !== undefined && _pruefzifferBeschreibungFalsch(f.pruefziffer)) return 'kennungsformen';
    if (f.melden !== undefined && (f.pruefziffer === undefined || _rechtsraumMeldenFalsch(f.melden))) return 'kennungsformen';
    for (const x of ['rechtsgrundlage', 'hinweis']) if (f[x] !== undefined && typeof f[x] !== 'string') return 'kennungsformen';
  }
  return '';
}
function _rechtsraumListenGrund(modul) {
  const nichtLeer = (x) => typeof x === 'string' && x.trim() !== '';
  const nurBekannte = (o, erlaubt) => Object.keys(o).every((k) => erlaubt.indexOf(k) >= 0);
  const ids = [];
  if (modul.codeListen !== undefined) {
    if (!Array.isArray(modul.codeListen)) return 'codeListen';
    for (const l of modul.codeListen) {
      if (!l || typeof l !== 'object' || Array.isArray(l) || !nurBekannte(l, _RR_LISTE_SCHLUESSEL)) return 'codeListen';
      if (!nichtLeer(l.systemId) || ids.indexOf(l.systemId) >= 0) return 'codeListen';
      for (const k of ['uri', 'version', 'kuerzel', 'lizenz', 'status', 'hinweis']) if (l[k] !== undefined && typeof l[k] !== 'string') return 'codeListen';
      if (!Array.isArray(l.daten) || !l.daten.length) return 'codeListen';
      for (const e of l.daten) {
        if (!e || typeof e !== 'object' || Array.isArray(e) || !nurBekannte(e, _RR_LISTENEINTRAG_SCHLUESSEL)) return 'codeListen';
        if (!nichtLeer(e.code) || !nichtLeer(e.anzeigeName)) return 'codeListen';
        if (e.iso3166Alpha2 !== undefined && !(typeof e.iso3166Alpha2 === 'string' && /^[A-Z]{2}$/.test(e.iso3166Alpha2))) return 'codeListen';
        if (e.hinweis !== undefined && typeof e.hinweis !== 'string') return 'codeListen';
        if (e.gueltigBis !== undefined && !(typeof e.gueltigBis === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.gueltigBis))) return 'codeListen';
        if (e.pidSonderwert !== undefined && COUNTRY_VALUES_BESIDE_ISO.indexOf(e.pidSonderwert) < 0) return 'codeListen';
        if (e.lesehilfeSchluessel !== undefined && !(typeof e.lesehilfeSchluessel === 'string' && /^[A-Za-z][A-Za-z0-9]*$/.test(e.lesehilfeSchluessel))) return 'codeListen';
      }
      ids.push(l.systemId);
    }
  }
  if (modul.felder !== undefined) {
    if (!modul.felder || typeof modul.felder !== 'object' || Array.isArray(modul.felder)) return 'felder';
    for (const kennung of Object.keys(modul.felder)) {
      const b = modul.felder[kennung];
      if (!b || typeof b !== 'object' || Array.isArray(b) || !nurBekannte(b, _RR_BINDUNG_SCHLUESSEL)) return 'felder';
      if (b.codeListe === undefined && b.fristRegel === undefined && b.gueltigkeitVorschlag === undefined) return 'felder';
      if (b.codeListe !== undefined && (!nichtLeer(b.codeListe) || ids.indexOf(b.codeListe) < 0)) return 'felder';   // nur eine Liste DIESES Moduls
      if (b.mehrfach !== undefined && (typeof b.mehrfach !== 'boolean' || b.codeListe === undefined)) return 'felder';
      if (b.fristRegel !== undefined && (!b.fristRegel || !nichtLeer(b.fristRegel.quelle) || !feldFristRegelPruefen(b.fristRegel).regel)) return 'felder';
      if (b.gueltigkeitVorschlag !== undefined && !feldGueltigkeitVorschlagPruefen(b.gueltigkeitVorschlag).regel) return 'felder';
    }
  }
  return '';
}
// Die interne Form, nur für ein bereits gültiges Modul: { codeListen: {systemId → Liste}, felder: {kennung → Bindung} }.
function _rechtsraumListenUebersetzen(modul) {
  const codeListen = Object.create(null), felder = Object.create(null);
  for (const l of (Array.isArray(modul.codeListen) ? modul.codeListen : [])) {
    codeListen[l.systemId] = Object.freeze(Object.assign({}, l, { daten: Object.freeze(l.daten.map((e) => Object.freeze(Object.assign({}, e)))) }));
  }
  const fRoh = (modul.felder && typeof modul.felder === 'object') ? modul.felder : {};
  for (const k of Object.keys(fRoh)) {
    if (fRoh[k].codeListe === undefined) continue;   // Frist und Vorschlag liest die Überlagerung (_rechtsraumUeberlagerungModul), nicht die Codelisten
    felder[k] = Object.freeze({ codeListe: fRoh[k].codeListe, mehrfach: fRoh[k].mehrfach === true });
  }
  const kennungsformen = Object.create(null);
  const kRoh = (modul.kennungsformen && typeof modul.kennungsformen === 'object') ? modul.kennungsformen : {};
  const melden = Object.create(null);   // Feld → { art, muster, pruefziffer }; das erste Modul-Wort je Feld gilt
  for (const id of Object.keys(kRoh)) {
    kennungsformen[id] = Object.freeze(Object.assign({}, kRoh[id]));
    const m = kRoh[id].melden;
    if (!m) continue;
    const eintrag = Object.freeze({ art: m.art, muster: m.muster || kRoh[id].muster, pruefziffer: kRoh[id].pruefziffer });
    for (const f of m.felder) if (!melden[f]) melden[f] = eintrag;
  }
  return { codeListen: Object.freeze(codeListen), felder: Object.freeze(felder), kennungsformen: Object.freeze(kennungsformen), melden: Object.freeze(melden) };
}

// Übersetzt einen bereits STRUKTURELL gültigen (validateRechtsraumModul === '') Modul-Payload in die
// interne Form. PRO TYP tolerant (Unbekannt-Skip-Geist dieses ADR, wie _templateFelderUebersetzen):
// ein einzelner defekter/namensraum-verletzender Typ-Eintrag verwirft nur SICH SELBST, nicht das
// ganze Modul. Namensraum-Schutz (Kellerwand 2, U2-ADR-037-Muster): ein NEUER Typ (den der
// eingebaute Katalog nicht kennt) muss den tpl_-Namensraum tragen — sonst könnte ein künftiger
// eingebauter Typ mit demselben Namen von einem alten Modul beschattet werden. Ein Modul DARF
// dagegen Inhalt zu einem BEKANNTEN Typ beitragen (z. B. französischer Inhalt zu 'enduring-power-of-attorney'
// unter rechtsraum 'FR') — das beschattet nichts, weil der Slot ohnehin nach {typ, rechtsraum} liegt.
function _rechtsraumModulUebersetzen(modul) {
  const typen = {}, verworfeneTypen = [];
  const roh = (modul && modul.typen && typeof modul.typen === 'object') ? modul.typen : {};
  for (const typ of Object.keys(roh)) {
    const eintrag = roh[typ];
    if (!eintrag || typeof eintrag !== 'object') { verworfeneTypen.push({ typ, grund: 'kein-objekt' }); continue; }
    if (!Number.isInteger(eintrag.katalogVersion) || eintrag.katalogVersion < 1) {
      verworfeneTypen.push({ typ, grund: 'katalogVersion' }); continue;
    }
    if (!_rechtsraumTypBekannt(typ) && typ.indexOf(_TEMPLATE_FELDID_PRAEFIX) !== 0) {
      verworfeneTypen.push({ typ, grund: 'namensraum' }); continue;
    }
    typen[typ] = Object.freeze({
      katalogVersion: eintrag.katalogVersion,
      wortlaut: (typeof eintrag.wortlaut === 'string') ? eintrag.wortlaut : null,
      formvorschriften: (eintrag.formvorschriften && typeof eintrag.formvorschriften === 'object') ? eintrag.formvorschriften : null,
      fristenVorrang: (eintrag.fristenVorrang && typeof eintrag.fristenVorrang === 'object') ? eintrag.fristenVorrang : null,
      zweck: Array.isArray(eintrag.zweck) ? Object.freeze(eintrag.zweck.filter(z => typeof z === 'string')) : null,
      // L1 (U2-ADR-466): die Norm des Instruments mit der Adresse ihres Gesetzestexts, für Consent.policy im IPS-Export
      ...((eintrag.rechtsgrundlage && typeof eintrag.rechtsgrundlage === 'object' && typeof eintrag.rechtsgrundlage.uri === 'string')
        ? { rechtsgrundlage: Object.freeze({ paragraf: String(eintrag.rechtsgrundlage.paragraf || ''), uri: eintrag.rechtsgrundlage.uri }) } : {}),
    });
  }
  return { typen, verworfeneTypen };
}

// Aktualisieren-statt-Einfrieren (Entscheidung 8, Abweichung 1): `neu` (Form {rechtsraum,
// moduleVersion, typen}) ERSETZT einen bestehenden Eintrag DESSELBEN rechtsraum-Codes, wenn seine
// moduleVersion höher ist — sonst (gleich/niedriger, kein Rückschritt) bleibt der Bestand
// unverändert. Ein neuer rechtsraum-Code wird angehängt. Reine Funktion (kein data-Zugriff) —
// der Aufrufer entscheidet, wo das Ergebnis landet (data.rechtsraumModule).
function _rechtsraumModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && rechtsraumKennung(m.rechtsraum) === rechtsraumKennung(neu.rechtsraum));
}

/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-285 — Gerüst-eigener Ladeweg für "DE" (Umkehr der Reservierung aus
   ADR-121 Punkt 8, NICHT ihre Aufhebung)
   ────────────────────────────────────────────────────────────────────────
   ADR-121 reservierte "DE" ausnahmslos, weil damals kein Weg existierte, ein
   Gerüst-eigenes Modul von einem fremden zu unterscheiden, außer einem Feld
   IM Modul selbst — und das wäre kein Nachweis (jedes Modul könnte es
   behaupten). Seit dem 23.08.2026 hat der Kern genau diese Unterscheidung
   bereits einmal gebaut und bewiesen: die Basistemplate-Signatur (1E,
   U2-ADR-040, STANDARD_VORLAGEN_CERTS/basisVorlagenVerifizieren, oben) hält
   TA-signierte Behörden-Zertifikate als GERÜST-KONSTANTE, nicht in `data` —
   ein fremdes Dokument erreicht diesen Weg nie, weil es nie aus `data`
   gelesen wird, nicht weil ein Nachweis fehlt. Dieselbe Form, hier für den
   Rechtsraum wiederverwendet, nicht neu erfunden (Absprache mit
   05.09.2026 — ihre Aufrufstellen-Bindung für
   tpl_-Feld-IDs trägt hier nicht direkt, weil ein JSON-Schema keine
   Aufrufstelle hat und diese Zone anders als ihre nicht schlafend bleiben
   darf; die Basistemplate-Form hat dieselbe Eigenschaft — der Weg ist die
   Grenze, nicht eine Behauptung im Modul — aber lebend statt schlafend).

   LEER BIS ZUR ECHTEN AUSSTELLUNG: `_RECHTSRAUM_GERUEST_MODUL_CERTS` trägt
   heute kein Zertifikat. Ein echtes „Vivodepot ist der Anbieter für DE"-
   Zertifikat auszustellen braucht den TA-Anker-Schlüssel — ein eigener Akt
, wie die Anker-Rotation A285/A353, nicht etwas, das dieser
   Commit tut. Bewiesen ist hier NUR der Mechanismus, mit einem Test-
   Schlüssel (tests/u2-adr-285-rechtsraum-geruest-modul.test.js): ein korrekt
   gegen einen Test-Anker signiertes Modul mit rechtsraum:'DE' wird
   angenommen, ein fremd signiertes oder unsigniertes nicht.

   VERDRAHTET, ABER TOT („Rechtsraum DE als Modul",
   07.09.2026): `_rechtsraumGeruestModulBooten()` (unten) hängt am selben
   feuer-und-vergiss-Boot-Aufruf wie `basisVorlagenVerifizieren` — nicht mehr
   „heute nur direkt aufrufbar". Sie bleibt trotzdem folgenlos: die Cert-
   Tabelle ist leer UND die Nutzlast-Konstante `_RECHTSRAUM_GERUEST_
   MODUL_JWS` ist `null` (derselbe Platzhalter-Begriff wie
   `templateJws: null` bei STANDARD_VORLAGEN, s. u.) — zwei unabhängige
   Leerstellen, jede für sich reicht, den Boot-Aufruf ins Nichts laufen zu
   lassen. Jetzt fehlt NUR NOCH EIN Akt: das echte TA-
   Zertifikat ausstellen UND die Nutzlast damit signieren (beides derselbe
   Akt, derselbe Schlüssel) — kein zweiter Code-Zug nötig, nur diese eine
   Konstante befüllen. Der Umschalt-Zug, der das tut, ist dokumentiert in
   docs/adr/ (s. ADR zu diesem Auftrag).

   GETRENNTE REGISTRY, NICHT GETEILTE: `_RECHTSRAUM_GERUEST_REGISTRY` wird
   NIE aus `data` befüllt, und `_RECHTSRAUM_MODUL_REGISTRY` (Einlassweg) kann
   "DE" strukturell nie enthalten (EINLASS_REGISTER lehnt es unverändert ab,
   s. u.) — die zwei Wege haben keine gemeinsame beschreibbare Fläche, ein
   ungeprüftes Modul kann ein geprüftes darum nicht überholen, unabhängig
   von der Lesereihenfolge in _rechtsraumKatalogLesen. */
const _RECHTSRAUM_GERUEST_MODUL_CERTS = Object.freeze({});
let _RECHTSRAUM_GERUEST_REGISTRY = Object.freeze({});

// `certs` optional (Default: die eingebaute, heute leere Konstante) — wörtlich dieselbe
// Injektions-Form wie basisVorlagenVerifizieren(vorlagen, certs, opts): Tests reichen eine eigene
// Cert-Tabelle mit Test-Anker durch, ohne die eingefrorene Konstante anzufassen.
// R1 (09.10.2026): ohne das Flag `erlaubtGeruestEigenesDE` — die Strukturprüfung reserviert keinen Code mehr.
async function _rechtsraumGeruestModulLaden(anbieterId, modulJws, opts, certs) {
  const tabelle = certs || _RECHTSRAUM_GERUEST_MODUL_CERTS;
  const cert = tabelle[anbieterId];
  if (!cert) return { geladen: false, grund: 'kein-cert-fuer-anbieter' };
  const kette = await verifiziereTemplateKette(cert, modulJws, opts);
  if (!kette.gueltig) return { geladen: false, grund: kette.grund };
  const fehler = validateRechtsraumModul(kette.nutzlast);
  if (fehler) return { geladen: false, grund: fehler };
  const { typen } = _rechtsraumModulUebersetzen(kette.nutzlast);
  _RECHTSRAUM_GERUEST_REGISTRY = Object.freeze(Object.assign({}, _RECHTSRAUM_GERUEST_REGISTRY, { [rechtsraumKennung(kette.nutzlast.rechtsraum)]: typen }));
  return { geladen: true, grund: null };
}


// Platzhalter bis zur echten Ausstellung — derselbe Begriff wie `templateJws: null` bei den
// STANDARD_VORLAGEN (s. u.): ein `null`-Eintrag wird von der aufrufenden Seite übersprungen,
// nicht als Fehler behandelt. Man befüllt diese EINE Konstante, sonst nichts, wenn
// das echte Zertifikat/die echte Signatur vorliegt (s. Kommentar an _RECHTSRAUM_GERUEST_MODUL_CERTS).
// R1 (09.10.2026): ohne Rechtsraum im Namen (vormals `…_VIVODEPOT_DE_JWS`) — welcher Rechtsraum, sagt die Nutzlast.
const _RECHTSRAUM_GERUEST_MODUL_JWS = null;

// Feuer-und-vergiss-Boot-Aufruf, wörtlich derselben Form wie basisVorlagenVerifizieren (s. u.):
// bricht still ab (leerer JWS-Platzhalter ODER leere Cert-Tabelle), wirft nie, verdrahtet den
// Weg aber tatsächlich in die Boot-Sequenz — nicht mehr „nur direkt aufrufbar".
async function _rechtsraumGeruestModulBooten() {
  const provider = Object.keys(_RECHTSRAUM_GERUEST_MODUL_CERTS);   // the one whose certificate is built in
  if (!_RECHTSRAUM_GERUEST_MODUL_JWS || provider.length !== 1) return { geladen: false, grund: 'keine-nutzlast-eingebettet' };
  return _rechtsraumGeruestModulLaden(provider[0], _RECHTSRAUM_GERUEST_MODUL_JWS);
}
