
// Importierbare Formate eines Bereichs: die sektor-spezifischen PLUS immer die Voll-Wiederherstellung.
function importFormateFuerSektor(sektorId) {
  const alle = alleImportFormate();
  const sektorF = alle.filter(f => f.kategorie === 'sektor' && f.sektor === sektorId);
  const depotF = alle.filter(f => f.kategorie === 'depot');
  return sektorF.concat(depotF);
}

/* ── U2-ADR-045: Autoritative Original-Ablage (eu-lab-Laborbefund verbatim) ────────────
   Ein extern ausgestelltes, konformes type=document-Bündel (HL7 Europe Laboratory Report,
   Bundle-eu-lab) wird NICHT durch formats/fhir-reader.js in flache Bürgerfelder geflacht — das
   verlöre die Provenienz (performer = ausstellendes Labor) und damit die Konformität.
   Stattdessen landet es VERBATIM als autoritativer Mappe-Eintrag (inhalt = Roh-Bündel als
   base64-Data-URL, mime application/fhir+json), read-only (mappeEntfernen sperrt). Ein
   späterer SHL-Share reicht `inhalt` unverändert aus — das erhält den echten performer.
   Kein Krypto-Block-Bezug; die Ablage fährt mit encryptDepot/decryptDepot wie jede Mappe. */
/* THE TYPES OF ORIGINALS COME FROM MODULES (05.12.2026, K-1; 23.12.2026: all of them, the kernel names none). A check module of the kind
   `dokumenttyp@1` carries the rows `dokumenttypen`; the recipe switches it on, the build puts it into the region of the check modules, never the depot.
   Per row: typ, profilMuster (source of a regular expression, case does not matter), paket (package of the target guide), bereich, beschriftung (key in
   the text set), pdf.kurzform, mime and, where a reader for fields exists, uebernahmeFormat. The first row of a type or package counts: a later
   module replaces neither. An invalid row drops only itself. Without any such module nothing is built (tools/lib/produkt-text-erzeugen.js).
   Probes: tests/med-dok-typen-aus-modulen.test.js, tests/original-types-from-module.test.js. */
const _ORIGINAL_TYPE_ID = /^[a-z][a-z0-9-]{0,40}$/;
function _originalTypeOfRow(z, taken) {
  if (!z || typeof z !== 'object') return null;
  if (typeof z.typ !== 'string' || !_ORIGINAL_TYPE_ID.test(z.typ) || taken.types.has(z.typ)) return null;
  if (typeof z.paket !== 'string' || !z.paket.trim() || taken.packages.has(_packageName(z.paket))) return null;
  if (typeof z.profilMuster !== 'string' || !z.profilMuster || z.profilMuster.length > 300) return null;
  let muster; try { muster = new RegExp(z.profilMuster, 'i'); } catch (e) { return null; }
  if (typeof z.beschriftung !== 'string' || !z.beschriftung.trim()) return null;
  if (!z.pdf || typeof z.pdf.kurzform !== 'string' || !z.pdf.kurzform.trim()) return null;
  const mime = typeof z.mime === 'string' && _FORMAT_ABLAGE_MIME.test(z.mime) ? z.mime : null;
  return Object.freeze({ typ: z.typ, muster, package: _packageName(z.paket), mime,
    bereich: (typeof z.bereich === 'string' && z.bereich) ? z.bereich : null,   // without `bereich` or `mime`: that of the first type that names it (_originalDefault)
    ...(typeof z.uebernahmeFormat === 'string' && z.uebernahmeFormat ? { uebernahmeFormat: z.uebernahmeFormat } : {}),
    get label() { const t = textLesen(z.beschriftung); return (typeof t === 'string' && t) ? t : z.pdf.kurzform; },   // without a text the short form of the module, never the label of another type
    pdf: Object.freeze({ kurzform: z.pdf.kurzform }) });
}
// Every known type, in the order of the recipe.
function originalTypes() {
  const taken = { types: new Set(), packages: new Set() }, all = [];
  for (const modul of pruefmoduleDerArt('dokumenttyp@1')) {
    const rows = modul.dokumenttypen;
    for (const row of (Array.isArray(rows) ? rows : [])) {
      const d = _originalTypeOfRow(row, taken);
      if (!d) continue;
      taken.types.add(d.typ); taken.packages.add(d.package); all.push(d);
    }
  }
  return all;
}
function _originalDefault(key) { const d = originalTypes().find((x) => x[key]); return d ? d[key] : null; }

/* EIN TYP ÜBER DIE FASSUNG HINWEG (02.12.2026): am Mappe-Eintrag steht die Kennung so, wie sie beim Einlesen galt
   („paket#fassung“). Eine neue Fassung des Pakets darf einem früher eingelesenen Original weder den Typ noch das Kennzeichen
   „sensibel“ nehmen: verglichen wird darum der Paketname vor „#“, nie die ganze Kennung. Der Eintrag selbst bleibt unverändert.
   Probe: tests/med-dok-typ-ueber-fassung.test.js. */
/* The identifier that a stored original carries: „package#version“ of its document type, or the context of an education credential. The key under which
   depots already in people's hands keep it is named by the check module of the types (`store`); it is saved in depots and never changes. The first module
   that names one counts. Without it nobody can say what an original is: then every original is sensitive, is not shared and gives no fields
   (_originalLocked), and none is taken in (mappeEintragHinzufuegen). The entry itself stays as it is and can be downloaded. */
function _originalStore() {
  const named = pruefmoduleDerArt('dokumenttyp@1').find((m) => typeof m.store === 'string' && m.store !== '');
  return named ? named.store : '';
}
function originalKind(entry) { const key = _originalStore(); return entry && key ? entry[key] : undefined; }
function _originalLocked(entry) { return !!entry && entry.autoritativ === true && _originalStore() === ''; }
function _packageName(kind) { return typeof kind === 'string' ? kind.split('#')[0] : ''; }
function _samePackage(a, b) { const n = _packageName(a); return n !== '' && n === _packageName(b); }
function originalTypeOf(kind) { return originalTypes().find((d) => _samePackage(d.package, kind)) || null; }
/* The identifier for a new entry: „package#version“ of the first check module, of whatever kind, that lists the package as a document; otherwise the
   name of the package. */
function _packageWithVersion(name) {
  for (const module of AB_WERK_PRUEFMODUL_QUELLEN) {
    const row = (module && Array.isArray(module.dokumente) ? module.dokumente : []).find((d) => d && _samePackage(d.paket, name));
    if (row) return row.paket;
  }
  return name;
}

/* Maschine, PDF, QR (29.11.2026): `pdf` ist das Template der PDF-Darstellung je Dokumenttyp — der Titel ist das Label des Typs, die
   Kurzform steht hinter dem Titel der Composition. Ein Typ bekommt damit am Mappe-Eintrag „Als PDF“. Probe: tests/mappe-med-dokument-pdf.test.js. */
/* The type of a file that is kept as an original, or null: the reader names the profiles that a document claims (document.profiles in
   formats/fhir-reader.js), the patterns of the modules decide. No side effect. */
function recognisedOriginal(text) {
  const profiles = _calledFormatIf('document', 'profiles')(String(text == null ? '' : text));
  return (Array.isArray(profiles) && originalTypes().find((d) => profiles.some((p) => d.muster.test(p)))) || null;
}

// U2-ADR-233 — rohe Einlese-Bytes direkt base64-legen, ohne Text-Decode/Encode-Umweg. Geschwister
// von _textZuDataUrl: dort wird ein bereits decodierter String neu kodiert (verliert ein
// führendes BOM, weil der Decoder es beim Einlesen entfernt hat); hier liegen die Bytes noch roh
// vor (aus datei.arrayBuffer(), VOR jeder Decodierung) und gehen unverändert durch — dasselbe
// bytesToBase64, das der eigene-Upload-Pfad (dataUrlZuBlob/base64ToBytes) schon bytegenau fährt.
function _bytesZuDataUrl(bytes, mime) {
  return 'data:' + (mime || 'application/octet-stream') + ';base64,' + bytesToBase64(bytes);
}

/* PRÜFMODULE (02.12.2026, Neuschnitt FHIR-Prüfer): die Regeln, gegen die der Kern ein Dokument prüft, stehen nicht im Kern, sondern
   in Datenmodulen je Standard und Fassung (Kopf: modulTyp „pruefmodul“, kennung, art). Das Rezept schaltet sie ein, der Produktbau
   setzt sie hier ein; das Gerüst trägt keines. Der Kern kennt nur die Prüfer-Arten (art, etwa „fhir-struktur@1“), nie ein Profil,
   eine Fassung oder einen Ressourcennamen. Ohne passendes Modul lautet die Aussage „nicht geprüft“. */
/* AB_WERK_PRUEFMODUL_QUELLEN:BEGIN */
const AB_WERK_PRUEFMODUL_QUELLEN = Object.freeze([]);
/* AB_WERK_PRUEFMODUL_QUELLEN:END */
// Die eingeschalteten Prüfmodule einer Prüfer-Art, in der Reihenfolge des Rezepts.
function pruefmoduleDerArt(art) {
  const liste = Array.isArray(AB_WERK_PRUEFMODUL_QUELLEN) ? AB_WERK_PRUEFMODUL_QUELLEN : [];
  return liste.filter((m) => m && typeof m === 'object' && m.art === art);
}
// Die Prüfmodule mit Lizenzhinweis (13.12.2026, etwa die Einheitentabelle), für die Seite „Über“: nur Daten, nie ein Ziel.
function pruefmoduleMitLizenz() {
  const liste = Array.isArray(AB_WERK_PRUEFMODUL_QUELLEN) ? AB_WERK_PRUEFMODUL_QUELLEN : [];
  return liste.filter((m) => m && m.lizenz && typeof m.lizenz.hinweis === 'string' && m.lizenz.hinweis);
}
/* UNITS (U2-ADR-146, addendum 2026-12-23). The kernel names no unit and reads no table of units: the check is a source file, the table comes from a
   check module of the recipe. einheitPruefen says „gueltig“, „unbekannt“ or „nicht-geprueft“; without the check or without a module for the system it is
   „nicht-geprueft“, never „gueltig“. */
/* SOURCE-FILE:BEGIN checks/unit-check.js — filled by the build. */
const UNIT_CHECK = null;
/* SOURCE-FILE:END */
// Das System wird ohne Leerzeichen am Rand verglichen (13.12.2026): eine Angabe mit Leerzeichen entgeht der Prüfung nicht.
function _einheitenModul(system) {
  const s = typeof system === 'string' ? system.trim() : '';
  if (!s || !UNIT_CHECK) return null;
  return pruefmoduleDerArt(UNIT_CHECK.kind()).find((m) => typeof m.system === 'string' && m.system.trim() === s && UNIT_CHECK.usable(m)) || null;
}
function einheitPruefen(code, system) {
  const modul = _einheitenModul(system);
  if (!modul) return { aussage: 'nicht-geprueft' };
  return { aussage: UNIT_CHECK.valid(code, modul) ? 'gueltig' : 'unbekannt' };
}
/* DOCUMENT CHECK (U2-ADR-045, addendum 2026-12-23). The check itself is a source file; its rules and its wording come from the check modules of the
   recipe. The kernel shows the result and knows no standard. It is computed on display from the stored original, so nothing is saved at the entry, and
   it blocks nothing. Without the check, or when a module does not name all its texts, the document counts as not checked, never as checked. The word
   for that comes from a check module too; when none names it, the general label of an unchecked file stands in, so the statement never disappears. */
/* SOURCE-FILE:BEGIN checks/fhir-structure-check.js — filled by the build. */
const DOCUMENT_CHECK = null;
/* SOURCE-FILE:END */
const _CHECK_TEXTS = Object.freeze(['passed', 'oneDeviation', 'deviations', 'deviationsTitle', 'notesTitle', 'notChecked', 'limits']);
function _checkWording(id) { const t = typeof id === 'string' ? textLesen(id) : null; return typeof t === 'string' ? t : ''; }
function _notCheckedText() {
  for (const m of AB_WERK_PRUEFMODUL_QUELLEN) { const t = _checkWording(_eigenerWert((m && m.texts) || {}, 'notChecked')); if (t) return t; }
  return STRINGS.anfrageUngeprueftBadge;
}
// null: no module makes a statement about this document. { checked: false }: a statement is not possible.
function _documentCheckResult(text) {
  if (!DOCUMENT_CHECK) return { checked: false };
  let read; try { read = JSON.parse(String(text)); } catch (e) { return null; }
  const result = DOCUMENT_CHECK.firstStatement(read, pruefmoduleDerArt(DOCUMENT_CHECK.kind()));
  if (!result) return null;
  const texts = {}, rules = {};
  for (const name of _CHECK_TEXTS) { texts[name] = _checkWording(_eigenerWert(result.texts || {}, name)); if (!texts[name]) return { checked: false }; }
  for (const f of result.fehler.concat(result.hinweise)) rules[f.regel] = _checkWording(_eigenerWert((result.texts || {}).rules || {}, f.regel)) || f.regel;
  return { checked: true, result, texts, rules };
}
function _documentCheckHTML(text) {
  const c = _documentCheckResult(text);
  if (!c) return '';
  if (!c.checked) return textElement('p', 'class="check-result-titel" data-check-result="ungeprueft"', _notCheckedText());
  const b = c.result;
  const n = b.fehler.length;
  const vorlage = n === 0 ? c.texts.passed : nachZahl(n, c.texts.oneDeviation, c.texts.deviations);
  // Die Fassung bricht nicht um (0.1.0-ballot): eigener Span, der Rest der Vorlage maskiert wie sonst.
  const chip = DOCUMENT_CHECK.headline(vorlage, b).split('{version}').map(escapeHTML)
    .join('<span class="check-version">' + escapeHTML(b.version) + '</span>');
  // Jeder Wert steht maskiert unmittelbar am Tag; fertige Bausteine (Symbol, Chip, Listen) werden nur angehängt,
  // nie neben ein Literal verkettet (Textknoten- und Attribut-Wächter, ohne Grundlinien-Eintrag).
  const zeilen = (liste) => {
    let h = '<ul class="check-result-liste">';
    for (const f of liste) h += '<li><code>' + escapeHTML(f.pfad) + '</code> · ' + escapeHTML(c.rules[f.regel]) + '</li>';
    h += '</ul>';
    return h;
  };
  let h = '<details class="doku-mehr check-result" data-check-result="' + escapeAttr(n ? 'abweichung' : 'ok') + '"><summary><span class="' +
    escapeAttr(n ? 'chip check-chip check-chip-abweichung' : 'chip check-chip') + '">';
  h += svgIcon(n ? ICONS.alertTriangle : ICONS.shield, 'iconNote');
  h += ' <span>';
  h += chip;
  h += '</span></span></summary><div class="check-result-inhalt">';
  if (n) { h += textElement('p', 'class="check-result-titel"', c.texts.deviationsTitle); h += zeilen(b.fehler); }
  if (b.hinweise.length) { h += textElement('p', 'class="check-result-titel"', c.texts.notesTitle); h += zeilen(b.hinweise); }
  h += '<p class="check-result-titel">' + escapeHTML(c.texts.notChecked) + '</p><ul class="check-result-liste"><li>' +
    escapeHTML(c.texts.limits) + '</li>';
  for (const u of b.ohneRegel) h += '<li><code>' + escapeHTML(u) + '</code></li>';
  h += '</ul></div></details>';
  return h;
}

// Legt ein erkanntes autoritatives med. type=document-Bündel (eu-lab ODER eu-hdr) VERBATIM als Mappe-Eintrag
// ab (nicht durch formats/fhir-reader.js geflacht). Label + Kennung aus dem erkannten Typ. Liefert die Mappe-id
// — oder null, wenn nicht erkannt.
// `rohBytes` (U2-ADR-233, optional): die ungefilterten Einlese-Bytes VOR der Text-Decodierung, wenn der
// Aufrufer sie hat (datei.arrayBuffer(), s. flowImportAuto/flowImportDatei). `text` bleibt die EINZIGE
// Grundlage für Erkennung/Parsen (MUSS decodiert bleiben — s. Kommentar an der fhir-lab-Registry-Stelle:
// ein BOM im Erkennungstext lässt JSON.parse werfen und die Erkennung auf den generischen fhir-ips-
// Fallback abdriften). Nur die ABLAGE wechselt auf die Rohbytes, wenn vorhanden — ohne `rohBytes` (kein
// Aufrufer hat sie, z. B. der 2b-Bundle-Sonderfall, wo `text` ein herausgeschälter Teilstring ist, nicht
// die Rohdatei) bleibt der bisherige Text-Weg unverändert.
function importAutoritativDokument(text, rohBytes, zusatz) {
  const def = recognisedOriginal(text);
  if (!def) return _keepOriginal(text, rohBytes);
  if (!data) throw _keinDepotFehler();
  const issuer = _calledFormat('document', 'issuer-of')(String(text));
  if (issuer === null) throw new Error('original-unreadable');   // a broken entry stops the import, as before; the caller tells the person
  const mime = def.mime || _originalDefault('mime') || 'application/json';
  const dataUrl = rohBytes ? _bytesZuDataUrl(rohBytes, mime) : _textZuDataUrl(text, mime);
  return mappeEintragHinzufuegen({
    beschriftung: def.label,
    bereich: def.bereich || _originalDefault('bereich'),
    dateiname: String(anzeigeName(def.label, STRINGS.prueftermineNamenlos)).replace(/\s+/g, '') + '.json',
    mime,
    groesse: dataUrlGroesse(dataUrl),
    inhalt: dataUrl,
    // Ein eingelesenes Gesundheitsdokument (Entlassbrief, Laborbefund …) ist Gesundheitsdatum nach
    // DSGVO Art. 9 und trägt darum ab dem Import die Sensibel-Markierung (Entscheidung 29.09.2026). Der weite
    // Baustein („erbe“) gibt weiterhin alles frei; die Markierung hält dort nichts zurück.
    sensibel: true,
    autoritativ: true,
    aussteller: issuer,
    importDatum: heuteLokal(),                        // lokaler Kalendertag (Posten 21)
    originalKind: _packageWithVersion(def.package),
    empfangenUeber: zusatz && zusatz.empfangenUeber,   // L6: nur Host und Tag (mappeEintragHinzufuegen prüft die Form)
  });
}

/* ── HELD ORIGINALS (U2-ADR-443, U2-ADR-445) ── A credential issued by someone else is kept as the original: raw bytes (U2-ADR-233), read-only, handed out
   again byte for byte. The app issues none and does not check the seal; whoever is shown the credential does. The kinds come from the format module
   (format-angaben, `bildungsnachweis.arten`): identifier `package`, the function of the format file that reads the original, the format for "take over the
   values" and the text keys. The build stops when a kind is incomplete. `package` records what was recognised, it is no check at run time.
   `content(text)` reads the credential for validity and status; tests/nachweis-gueltigkeit.test.js holds that for the whole list. */
const HELD_ORIGINALS = Object.freeze(Object.values(formatZuordnung('format-angaben')).filter((line) => line && Array.isArray(line.arten)).flatMap((line) => line.arten.map((kind) => Object.freeze({
  area: line.sektor,
  typ: kind.typ, package: kind.package, uebernahmeFormat: kind.uebernahmeFormat,
  original: (text) => _formatInternalOriginal(kind.original, text),
  content: (text) => { const held = _formatInternalOriginal(kind.original, text); return held ? held.content : null; },
  get label() { return STRINGS[kind.texte.label]; },
  get fertig() { return STRINGS[kind.texte.fertig]; },
  get hinweis() { return STRINGS[kind.texte.hinweis]; },
  get pruefstelle() { return STRINGS[kind.texte.pruefstelle]; },
  get uebernahmeHinweis() { return STRINGS[kind.texte.uebernahmeHinweis]; },
}))));
/* ── Gültigkeit und Status gehaltener Nachweise (v867, Befund NACHWEIS-GUELTIGKEIT-UNGELESEN) ───────────────────
   Ein gehaltener Nachweis wurde nur nach Titel und Aussteller gelesen; ein abgelaufener oder widerrufbarer sah aus wie ein
   gültiger. Gelesen werden jetzt die Gültigkeitsangaben des Nachweises selbst (crypto/credential-time.js) und ob er einen
   credentialStatus trägt. Den Status prüft die App NICHT: die Statusliste läge im Netz, und `connect-src 'none'` bleibt
   (U2-ADR-080 nennt das als Lücke der Spezifikation). Darum sagt sie es: geprüft wird bei der empfangenden Stelle.
   Berechnet wird bei jeder Anzeige aus dem verwahrten Original, gegen den Zeitpunkt der Anzeige; gespeichert wird nichts. */
function nachweisGueltigkeit(c, jetzt = new Date()) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const { from: ab, until: bis } = CREDENTIAL_TIME.period(c);
  const st = c.credentialStatus;
  const statusTypen = (Array.isArray(st) ? st : (st ? [st] : []))
    .map((x) => x && x.type).flat().filter((t) => typeof t === 'string');
  const t = jetzt.getTime();
  // A bare date is a calendar day and counts in full, in local time; with a time of day the moment itself counts.
  const tag = (v) => !!_fristDatumGueltig(v);
  return {
    ab, bis,
    abgelaufen: !!(bis && (tag(bis) ? heuteLokal(jetzt) > bis : Date.parse(bis) < t)),
    nochNicht: !!(ab && (tag(ab) ? heuteLokal(jetzt) < ab : Date.parse(ab) > t)),
    status: !!st, statusTypen,
  };
}
// Der Nachweis zu einem Mappe-Eintrag — nur für Typen gehaltener Nachweise, aus dem verwahrten Original.
function mappeNachweisGueltigkeit(e, jetzt) {
  const def = e && e.autoritativ ? heldOriginalOf(originalKind(e)) : null;
  if (!def || !e.inhalt) return null;
  const text = _autoritativKlartext(e);
  return text ? nachweisGueltigkeit(def.content(text), jetzt) : null;
}
// Die Sätze dazu, in der Reihenfolge, in der sie dastehen. warnung: abgelaufen oder noch nicht gültig.
function nachweisGueltigkeitSaetze(g) {
  if (!g) return [];
  const saetze = [];
  if (g.abgelaufen) saetze.push({ text: satzMit(STRINGS.nachweisAbgelaufen, { datum: _datumDeutsch(g.bis) }), warnung: true });
  else if (g.nochNicht) saetze.push({ text: satzMit(STRINGS.nachweisNochNicht, { datum: _datumDeutsch(g.ab) }), warnung: true });
  else if (g.ab || g.bis) {
    saetze.push({ text: [g.ab ? satzMit(STRINGS.nachweisGueltigAb, { datum: _datumDeutsch(g.ab) }) : '', g.bis ? satzMit(STRINGS.nachweisGueltigBis, { datum: _datumDeutsch(g.bis) }) : ''].filter(Boolean).join(' · '), warnung: false });
  } else saetze.push({ text: STRINGS.nachweisKeineGueltigkeit, warnung: false });
  if (g.status) saetze.push({ text: STRINGS.nachweisStatusUngeprueft, warnung: false });
  return saetze;
}
function nachweisGueltigkeitHTML(g) {
  return nachweisGueltigkeitSaetze(g).map((x) => '<p class="' + escapeAttr(x.warnung ? 'hinweis-box' : 'einst-hint')
    + '" data-nachweis-gueltigkeit="' + escapeAttr(x.warnung ? 'warnung' : 'info') + '">' + escapeHTML(x.text) + '</p>').join('');
}
// Bei Ablage und Weitergabe: abgelaufen und Status als Hinweis, nicht als Sperre — die Datei gehört der Person.
function nachweisGueltigkeitMelden(g) {
  if (!g || !(ui && ui.toast)) return;
  for (const x of nachweisGueltigkeitSaetze(g)) {
    if (x.warnung) ui.toast(x.text, 'warn');
    else if (x.text === STRINGS.nachweisStatusUngeprueft) ui.toast(x.text, 'info');
  }
}

// Ein autoritativer Typ — Gesundheit ODER Bildung — über die in der Mappe stehende Kennung.
function heldOriginalOf(kind) { return HELD_ORIGINALS.find((d) => d.package === kind) || null; }
function _autoritativTypDef(kind) { return originalTypeOf(kind) || heldOriginalOf(kind); }
function _textZuDataUrl(text, mime) {
  const bytes = new TextEncoder().encode(String(text == null ? '' : text));
  return _bytesZuDataUrl(bytes, mime);
}
/* Keeps a credential of any kind as the original; null when the file is none. */
function _keepOriginal(text, rawBytes) {
  for (const kind of HELD_ORIGINALS) {
    const held = kind.original(text);
    if (!held || (held.needsBytes && !rawBytes)) continue;   // an image only with its raw bytes; the way through text would destroy it (U2-ADR-233)
    const content = rawBytes ? _bytesZuDataUrl(rawBytes, held.mime) : _textZuDataUrl(text, held.mime);
    const title = held.title || kind.label;
    return mappeEintragHinzufuegen({
      beschriftung: title,
      bereich: kind.area,
      dateiname: String(title).replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') + held.extension,
      mime: held.mime,
      groesse: dataUrlGroesse(content),
      inhalt: content,
      autoritativ: true,
      aussteller: held.issuer,
      importDatum: heuteLokal(),
      originalKind: kind.package,
    });
  }
  return null;
}

// UI-Zweig: autoritatives Dokument verbatim ablegen, KEINE Feld-Vorschau. Danach Mappe-Übersicht.
// `rohBytes` (U2-ADR-233, optional) — s. Kommentar an importAutoritativDokument.
function flowImportAutoritativ(formatId, text, rohBytes) {
  let id = null, zuGross = false;
  // Zug 2 (Speichergrenzen, 12.08.2026): mappeEintragHinzufuegen wirft jetzt über der harten
  // Gesamt-Grenze — eigene Meldung statt der generischen „ungültig", sonst sieht die Bürgerin
  // nicht, dass ihr Depot voll ist, sondern denkt, das Dokument selbst sei fehlerhaft.
  // U2-ADR-533: ein Kanal aus einem Ablage-Modul legt selbst ab; die eingebauten Typen gehen den bisherigen Weg.
  const _kanal = formatId ? importFormatFuerId(formatId) : null;
  try { id = (_kanal && typeof _kanal.ablegen === 'function') ? _kanal.ablegen(text, rohBytes) : importAutoritativDokument(text, rohBytes); } catch (e) { id = null; zuGross = !!(e && e.vdDepotZuGross); }
  if (!id) { ui.toast(importAnzeigeText(importAnzeigeModell('autoritatives-dokument', zuGross ? { ok: false, grund: 'depot-zu-gross' } : id)), 'fehler'); return null; }
  const _typDef = _autoritativTypDef(originalKind(mappeEintrag(id)));
  // Die Meldung nennt die Art des Dokuments (Befund 30.11.2026: ein Entlassbrief meldete „Laborbefund abgelegt“). Ein Typ mit eigenem
  // `fertig` behält seinen Satz; sonst setzt der Satz des Sprachmoduls die Bezeichnung des Typs ein. Probe: tests/import-autoritativ-meldung-dokumentart.test.js
  stillGesichertMelden((_typDef && _typDef.fertig) || String(STRINGS.importAutoritativFertig).replace('{art}', (_typDef && _typDef.label) || STRINGS.importAutoritativBeschriftung), 'ok');
  nachweisGueltigkeitMelden(mappeNachweisGueltigkeit(mappeEintrag(id)));   // v867: abgelaufen / Status nicht geprüft
  if (typeof oeffneMappe === 'function') oeffneMappe();
  return id;   // Einlesen aus PDF: erst nach dem Ablegen des Originals legt der Eingang die PDF daneben
}

/* ── U2-ADR-047: SHL-Provider (Offline-Teil) — SMART Health Links aus dem autoritativen Original ─────
   Baut aus einem autoritativen Mappe-Eintrag eine verschlüsselte JWE-Datei + den shlink:/-Payload nach
   SMART-Health-Links-Spec (VCI / hl7.org SMART Health Cards & Links). U-Flag = Direkt-GET, KEIN Manifest-
   Server. Klartext = das VERBATIM importierte Bündel (aus `inhalt` decodiert — KEIN Neubau aus Feldern).
   Die Erzeugung ist REIN LOKAL (WebCrypto crypto.subtle/getRandomValues; NICHT der VdCrypto-Pin-Block) —
   kein Netz, `connect-src 'none'` unberührt. Der Ablage-/Upload-Schritt (WER hostet die verschlüsselte
   Datei) ist eine bewusst OFFENE Schnittstelle (linkUploadBlocked, TODO); bis der Host geklärt ist, gibt
   es keinen vollständigen Share-Weg — alles davor ist echter Offline-Kern. NEUE sicherheitskritische
   Krypto → eigene Krypto-Review-Runde empfohlen (separat). */
/* ── xShare Yellow Button — das Programmzeichen an der Funktion (Nachtrag U2-ADR-400, 16.09.2026) ─────
   Produktentscheidung 16.09.2026: das Zeichen sitzt am Knopf der Funktion, die dem Yellow-Button-
   Standard folgt — Herunterladen (Original), Hochladen (Labor-/Entlassbefund), einmaliges Teilen (SHL).
   Es sagt, WELCHEM STANDARD die Funktion folgt, nicht WER spricht — darum bleibt es bei White Label
   stehen wie die Herkunft (U2-ADR-400), statt unter „alles Sichtbare gehört dem Partner" zu fallen.
   Quelle: xShare Yellow Button Visual Identity Kit (xshare-project.eu, Stand 22.07.2026), je Funktion
   die Variante „Full – light background", auf 136×64 px verkleinert, sonst unverändert. Das Kit
   enthält keine Nutzungsbedingungen; Nachweis s. NOTICE.md und docs/fremdquellen.md.
   Die Bilder stehen im Abschnitt `zeichen` des Erscheinungsbild-Moduls (Quelle tools/erscheinung/zeichen.json), nicht im Marken-Modul:
   so bleiben sie auch unter fremder Marke. data:-URI (CSP img-src data: — kein Netz, Offline-Zusage unberührt). */
function ybZeichenHTML(funktion) {
  const eb = (typeof ERSCHEINUNGSBILD !== 'undefined' && ERSCHEINUNGSBILD) ? ERSCHEINUNGSBILD.zeichen : null;
  const src = eb ? _eigenerWert(eb, funktion) : null, alt = eb ? _eigenerWert(eb, 'alt') : null;   // no picture without the name read out for it
  if (typeof alt !== 'string' || !alt) return '';
  if (typeof src !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(src)) return '';
  return '<img class="yb-zeichen" data-yb-zeichen="' + escapeAttr(funktion) + '" src="' + escapeAttr(src) + '" alt="' + escapeAttr(alt) + '"' + uiSizeAttrs('standardSignWidth', 'standardSignHeight') + '>';
}
/* Das Zeichen gehört NUR zu Gesundheit (Produktentscheidung 13.10.2026: „xShare ist ausdrücklich nur Gesundheit"). Der Yellow-Button-Standard
   deckt die Gesundheitsdokumente ab (IPS, Labor, Entlassbericht = originalTypes); ein Bildungsnachweis oder ein anderes autoritatives
   Original trägt es nicht. Befund: ybZeichenHTML hing an `autoritativ`/`autoritativDoc` ohne Bereichsprüfung, darum trugen auch
   Bildungsnachweise das Zeichen (Mappe-Herunterladen, Verwahrung, Hochladen).
   DIE EINE PRÜFUNG: ybGesundheitStandard mit einer Quelle — ein Mappe-Eintrag (originalKind) oder ein Import-Format (sektor).
   DIE EINE TÜR: Aufrufer rufen ybZeichenFuerQuelle mit Funktion und Quelle, nie den Baustein selbst; der Wächter
   dieser Funktionen zählt, dass der Baustein ybZeichenHTML nur in seiner Definition und in ybZeichenFuerQuelle aufgerufen wird. */
function ybGesundheitStandard(quelle) {
  if (!quelle || typeof quelle !== 'object' || _originalLocked(quelle)) return false;
  const kind = originalKind(quelle);
  if (typeof kind === 'string' && kind) return originalTypeOf(kind) !== null;
  if (typeof quelle.sektor === 'string') return quelle.sektor === _originalDefault('bereich');   // Import-Format
  // Älteres autoritatives Original ohne IG und ohne eigenen Bereich: vor den Bildungsnachweisen (U2-ADR-443) war jedes autoritative
  // Original medizinisch, und sein Weg bleibt (A==B-Abnahme U2-ADR-321). Ein Mappe-Eintrag ohne Bereich trägt den Standardbereich.
  return quelle.autoritativ === true && (quelle.bereich === undefined || quelle.bereich === MAPPE_BEREICH_DEFAULT);
}
function ybZeichenFuerQuelle(funktion, quelle) {
  return ybGesundheitStandard(quelle) ? ybZeichenHTML(funktion) : '';
}


/* Ableitung mit einem FREMDEN Passwort (U2-ADR-062): `ANG_PBKDF2_ITERATIONEN` und `_angDeriveKey` sind seit 05.10.2026
   aus dem Kern entfernt. Entstanden für den Stufe-2-Angehörigen-Cache (entfallen 21.08.2026, F5 Zug 2), trugen sie danach
   nur noch den Antwort-Umschlag v1, der mit ihnen ging. Die Lese-App behält beide zum Öffnen alter Antworten; dort bindet
   tools/pbkdf2-staerke-pruefen.js die Konstante an PBKDF2_ITERATIONS. Im Kern leitet kein Weg mehr mit einer eigenen
   Iterationszahl ab: tests/kern-antwort-v1-entfernt.test.js. */

/* F5 Zug 2 (21.08.2026): `angehoerigenCacheVerschluesseln` / `…Entschluesseln` / `…AusUmschlag`
   SIND HIER ENTFALLEN. Sie hatten ohne das persistierte Feld keinen Gegenstand.
   `angehoerigenCacheModell()` bleibt: es ist nicht die Abschrift, sondern ihr ZUSCHNITT, und
   der ist weiterhin Maßstab für `w13-ausgabeweg-ohne-sensibel-pruefen`, `zuschnitt-messen` und
   `pro-durchstich-messen` (gemessen: 32 von 145 Fundstellen überleben den Wegfall). */

/* ── ZWEI GEGENSTÄNDE, ZWEI LISTEN ───────────────────────────────────────────────────
   „Die Heimaufnahme entkoppeln und vervollständigen" (Entscheidungsrunde 20.08.2026,
   Punkt 2), erster und tragender Teil.

   BIS HIERHER SPEISTE EINE REGISTRY BEIDES: die Angehörigen-Blätter beschrieben den ANLASS (welche
   Felder gehören auf das Blatt „Pflegeheim-Aufnahme"?) UND bestimmte zugleich, was in den
   ANGEHÖRIGEN-CACHE wandert (welche Felder sieht jemand ohne das Depot-Passwort?). Das sind
   zwei verschiedene Fragen an dieselbe Liste.

   DIE FOLGE WAR KEIN URTEIL, SONDERN EINE NEBENWIRKUNG: die Heimaufnahme blieb unvollständig,
   weil jedes Feld, das man ihr gab, ungefragt in die Angehörigen-Sicht wanderte. Wer das Blatt
   vervollständigen wollte, erweiterte damit unausgesprochen den Kreis dessen, was ein
   Angehöriger sieht — und darum tat es niemand.

   AB HIER FÜHRT DIE ANGEHÖRIGEN-SICHT IHRE EIGENE LISTE. Sie ist beim Schnitt (20.08.2026)
   ZEICHENGLEICH mit dem, was die Ableitung an diesem Tag ergab — 75 Tripel, gemessen, nicht
   geschätzt. Sie WÄCHST NICHT MIT: ein neuer Eintrag auf einem Blatt erscheint hier nicht von
   selbst. Was in die Angehörigen-Sicht gehört, ist eine eigene Frage und am 20.08. ausdrücklich
   NICHT entschieden worden.

   WARUM TRIPEL UND NICHT PAARE: `meine-menschen|menschen` steht auf vier Blättern. Ein Paar
   könnte nur „ja oder nein für alle" sagen; das Tripel erlaubt, es auf dem einen Blatt zu führen
   und auf dem anderen nicht — genau die Feinheit, die eine eigene Liste erst nützlich macht.

   DER WÄCHTER DAZU ist `tests/a383-heimaufnahme-entkopplung.test.js`: er hält fest, dass ein
   neues Blatt-Feld NICHT im Cache landet. Er verlangt NICHT Gleichheit der beiden Listen — das
   wäre die Kopplung zurück, nur mit mehr Schritten. */
/* A438 (21.08.2026, Produktentscheidung, Gesamtstrecke Posten 2) — DIE VIERTE SPERRE
   IST KEINE: `Object.freeze` auf einem `Set` friert nur die EIGENSCHAFTEN des Set-Objekts ein
   (es hat kaum welche — `add`/`delete`/`clear`/`has`/`size` leben auf `Set.prototype`), NICHT
   den internen Set-Inhalt. Gemessen (21.08.2026): `_ANG_CACHE_ERLAUBT.add(...)` lief trotz
   `Object.freeze` klaglos durch, die Liste wuchs von 75 auf 76 Eintraege. Kein Loch im Produkt
   (kein Weg ruft `add` auf), aber eine Zusicherung, die nicht gilt, ist schlimmer als eine
   fehlende — niemand sieht mehr hin, weil `Object.freeze` im Kommentar steht.

   DIE ECHTE SPERRE (kein Einzeiler, wie gefordert): die drei mutierenden Methoden werden als
   EIGENE, werfende Instanz-Eigenschaften ueberschrieben — ein Aufruf wie `_ANG_CACHE_ERLAUBT.
   add(x)` findet dann zuerst die eigene, geworfene Fassung, nicht die von `Set.prototype`.
   ERST DANACH sperrt `Object.freeze()` diese drei Eigenschaften selbst gegen erneutes
   Ueberschreiben (sonst koennte man `.add = frueheresAdd` einfach wieder einsetzen). Lesen
   (`has`, `size`, Iteration/Spread) ist von alldem unberuehrt — diese Sperre betrifft nur
   Schreibversuche, die es nie geben sollte (kein Produktweg ruft sie). */
const _ANG_CACHE_ERLAUBT = (() => {
  const s = new Set((CARD_COMPLETE ? _CARD_MODULES['relatives-view'] : []).map((e) => e.blatt + '|' + e.quelle + '|' + e.feld));
  const werfen = (name) => () => {
    throw Object.assign(new TypeError('ang-cache-gesperrt:' + name), { code: 'ang-cache-gesperrt' });
  };
  s.add = werfen('add'); s.delete = werfen('delete'); s.clear = werfen('clear');
  return Object.freeze(s);
})();
