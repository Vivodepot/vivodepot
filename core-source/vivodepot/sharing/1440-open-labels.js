
/* Zug 3 — die drei Ausgaben entstehen ZUSAMMEN, aus einem Lauf. Nicht drei Wege, die dasselbe
   behaupten: genau daraus entstand der Zustand, den die Probe „kein Feld nur im PDF" aufdeckt. */
// The labels of the open details for the end of the sheet; a label that two areas use carries its area.
function _openLabels(open) {
  const labels = open.map((f) => String(f.label || ''));
  return open.map((f, i) => {
    const area = labels.indexOf(labels[i]) === labels.lastIndexOf(labels[i]) ? null : SEKTOR_BY_ID[f.bereich];
    return area && area.label ? labelledAddition(labels[i], area.label) : labels[i];
  }).filter((l, i, all) => l && all.indexOf(l) === i);
}
function anlassPdfModell(datensatz) {
  if (!datensatz) return null;
  const nachBereich = new Map();
  for (const f of datensatz.felder) {
    if (!nachBereich.has(f.bereich)) nachBereich.set(f.bereich, []);
    nachBereich.get(f.bereich).push({ label: f.label, wert: f.wert + (f.gueltigBis ? ' (' + satzMit(STRINGS.anlassGueltigBis, { datum: _datumDeutsch(String(f.gueltigBis).slice(0, 10)) }) + ')' : '') });
  }
  const bereiche = [];
  for (const [bid, zeilen] of nachBereich) {
    const s = SEKTOR_BY_ID[bid];
    bereiche.push({ id: bid, titel: anzeigeName(s && s.label, STRINGS.anzeigeSammelBereich), leer: false, sektionen: [{ titel: '', zeilen }] });
  }
  return { titel: datensatz.anlass.titel, untertitel: STRINGS.anlassPdfUntertitel, bereiche,
           absenzZurueckgehalten: 0,
           missing: _openLabels(datensatz.fehlend),
           anlassFehlend: datensatz.fehlend.length,
           anlassZurueckgehalten: datensatz.zurueckgehalten.sensibel,
           anlassVertretung: datensatz.vertretung };
}
// Fuß-Metadaten für das Anlass-/Zusammenstellungs-PDF — derselbe Aufbau wie situationPdfMeta/
// vollDepotPdfMeta (Teil 5.3: im Sub-Kontext trägt der Fuß die scharfe Provenienz). Generisch
// über `datensatz.anlass.titel`, weil zusammenstellungDatensatz() denselben Datensatz-Bau
// (_datensatzAusEintraegen) durchläuft wie anlassDatensatz() — ein Titel-Feld für beide Fälle.
function anlassPdfMeta(datensatz, frei) {
  const identName = inhaberNameFreigegeben(data, frei);
  const akteur = aktuellerSitzungsAkteur();
  // U2-ADR-079 (AN-16): der Fuß nennt die vertretende Person nur, wenn der Datensatz sie nennt; ohne `vertretung` (Format-PDF) hat niemand gefragt.
  const ohneNamen = imSubKontext() && !(datensatz && datensatz.vertretung && datensatz.vertretung.handelnd);
  const generierer = ohneNamen ? '' : ((akteur && akteurNameZurAusgabe(akteur.personId, frei)) || (imSubKontext() ? '' : identName) || '');
  const datum = datumAnzeigenAusDate(new Date());
  const forOther = imSubKontext();
  const inhaber = forOther ? subNameZurAusgabe(frei) : '';
  return { anlass: (datensatz && datensatz.anlass && datensatz.anlass.titel) || '',
           generierer, datum, copyright: '© ' + _markeName(), forOther, inhaber, vertretungsArt: _aktuelleVertretungsArt() };
}
// Zeichnet und gibt das PDF-Gegenstück zu einem Anlass-/Zusammenstellungs-Datensatz aus — dieselbe
// Zeichenfunktion wie das Gesamt-/Bereichs-PDF (anlassPdfModell liefert exakt deren Modell-Form:
// {titel, untertitel, bereiche:[{titel, sektionen}]}). „Zug 3" (Kommentar bei anlassPdfModell):
// die drei Ausgaben entstehen aus EINEM Lauf — vorher wurde hier nur `datensatz` in eine JSON-Datei
// geschrieben, `pdfModell` berechnet und nie gezeichnet. Auftrag 14.09.2026 (Herausgabe-
// Vollständigkeit — Produktentscheidung: alles, was herausgegeben wird, wird auch als PDF
// herausgegeben, damit es überprüfbar ist).
/* U-5 Rest (17.11.2026): mit `opt.nurBlob` liefert dieselbe Stelle das geprüfte Blob, ohne es hinauszugeben. „Fertig“ öffnet und
   speichert dann dieses eine Blob; die Abbruch-Wörter ('kein-jspdf', 'kein-modell', 'schrift-luecke') bleiben dieselben. */
/* `opt.zweck` (PDF_ZWECK_AUFBEWAHREN/PDF_ZWECK_HOCHLADEN) gibt die Antwort auf die Einbetten-Frage vor; ohne ihn fragt pdfAusgabeBlob.
   Abbrechen gibt 'abgebrochen' zurück und nichts aus. */
async function anlassPdfAusgeben(datensatz, dateiBasis, opt) {
  if (opt && opt._auswahl) return mitAuswahl(opt._auswahl, () => anlassPdfAusgeben(datensatz, dateiBasis, Object.assign({}, opt, { _auswahl: undefined })));
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) return 'kein-jspdf';
  const modell = anlassPdfModell(datensatz);
  if (!modell) return 'kein-modell';
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: String(modell.titel || _markeName()) });   // Dokumenttitel (18.09.2026)
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  const anlassMeta = anlassPdfMeta(datensatz, !!(opt && opt.sensibel));
  drawFlowSheet(doc, 'depot', modell, anlassMeta);
  const funde = _pdfSchriftLueckenBuendeln(doc);
  if (funde.length) { _pdfSchriftlueckeWarnen(funde); return 'schrift-luecke'; }
  /* Der Anhang ist das Standard-Bündel des Wegs, wenn der Anlass eins ausgibt (`opt.anhang`, z. B. FHIR IPS): dieselbe Datei wie
     der Datei-Weg, unter ihrem Namen. Ohne Standard bleibt es die Datenfassung des Modells (27.11.2026). Die Fuß-Angaben
     (_pdfFussAngaben) gehen nur in die Datenfassung des Modells, nie in ein Standard-Bündel: das bleibt dieselbe Datei. */
  if (opt && opt.anhang && opt.anhang.inhalt) pdfDatenfassungEinbetten(doc, opt.anhang.inhalt, opt.anhang.name, undefined, undefined, opt.anhang.mime);
  else pdfDatenfassungEinbetten(doc, modell, dateiBasis + '.json', undefined, anlassMeta);
  vereinbarungPdfAnhang(doc);   // MyTerms Teil C: die Bedingung reist mit
  const blob = await pdfAusgabeBlob(doc, opt && opt.zweck);
  if (!blob) return 'abgebrochen';
  if (opt && opt.nurBlob) return blob;
  return dateiAusgeben(blob, dateiBasis + '.pdf', 'application/pdf');
}
/* The plain text of a passage of markup. */
function _narrativeKlartext(text) {
  const div = (text && typeof text.div === 'string') ? text.div : '';
  return div.replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
/* The lines of a finished document (`document.lines`, formats/) as the model that the PDF draws. */
function documentLinesModel(bundle) {
  const doc = _calledFormat('document', 'lines')(bundle);
  if (!doc) return null;
  const row = (r) => Object.assign({ label: null, wert: r.value }, r.type !== undefined ? { rowType: r.type } : {}, r.columns ? { spalten: r.columns } : {});
  return { titel: doc.title, titelZusatz: doc.titleNote, untertitel: doc.person, absenzZurueckgehalten: 0,
    bereiche: doc.sections.map((s, i) => ({ id: 'section-' + i, titel: s.title, leer: false,
      sektionen: [Object.assign({ titel: '', zeilen: s.rows.map(row) }, s.head ? { kopf: s.head } : {})] })) };
}
// Zeichnet das PDF zur Patientenkurzakte und gibt es aus. Der Anhang ist das unveränderte Bündel, dieselbe Datenfassung wie die
// JSON-Datei desselben Laufs (Entscheidung 11.11.2026; die Regel vom 09.11.2026 zur fremden Dosis gilt für die sichtbare Zeile).
async function documentPdfOutput(bundle, dateiBasis, opt) {
  const blob = await documentPdfBlob(bundle, dateiBasis, opt);
  if (typeof blob === 'string') return blob;
  if (!blob) return 'abgebrochen';
  return dateiAusgeben(blob, dateiBasis + '.pdf', 'application/pdf');
}
/* Das PDF als Blob, ohne es auszugeben: derselbe Bau wie documentPdfOutput, für den Freigabe-Link mit zweiter Datei (SHL, 18.12.2026).
   Liefert den Blob, null bei Abbruch, sonst den Grund als Text. */
async function documentPdfBlob(bundle, dateiBasis, opt) {
  if (opt && opt._auswahl) return mitAuswahl(opt._auswahl, () => documentPdfBlob(bundle, dateiBasis, Object.assign({}, opt, { _auswahl: undefined })));
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) return 'kein-jspdf';
  // `opt.anzeige`: ein anderes Bündel zum Lesen (ISiK: die Patientenkurzakte im Dokumentenbündel); der Anhang bleibt `bundle`.
  // `opt.modell`: ein fertiges Modell (eingelesenes Dokument aus der Mappe: documentPdfModel); der Anhang bleibt `bundle`.
  // Trägt `opt` ein Modell und ist es leer, gibt es kein PDF: ein fremdes Dokument geht nie als eigene Kurzakte hinaus.
  const modell = (opt && 'modell' in opt) ? opt.modell : documentLinesModel((opt && opt.anzeige) || bundle);
  if (!modell) return 'kein-modell';
  if (opt && opt.titel) modell.titel = String(opt.titel);   // der Name des Wegs, wo das Bündel keinen lesbaren Titel trägt (KBV-PKA)
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: String(modell.titel || _markeName()) });
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  // Die Person im Kopf ist die des Bündels, mit Geburtsdatum (Name · geboren): die Ärztin ordnet die Kurzakte daran zu.
  const metaBasis = vollDepotPdfMeta(opt && opt.anker, !!(opt && opt.sensibel));
  const meta = Object.assign(metaBasis, { anlass: modell.titel, person: modell.untertitel || metaBasis.person });
  // Ein eingelesenes Dokument hat die Person nicht verfasst: kein „Erstellt von <Inhaberin>“; Aussteller und Datum stehen im Modell.
  if (opt && opt.modell && opt.modell.fremdesDokument) meta.generierer = '';
  if (opt && typeof opt._zurueckgehaltenAnzahl === 'number') meta.zurueckgehaltenAnzahl = opt._zurueckgehaltenAnzahl;
  drawFlowSheet(doc, 'depot', modell, meta);
  const funde = _pdfSchriftLueckenBuendeln(doc);
  if (funde.length) { _pdfSchriftlueckeWarnen(funde); return 'schrift-luecke'; }
  /* `opt.anhang` (eingelesenes Dokument aus der Mappe): die Bytes des abgelegten Originals, unter seinem Namen. Befund 30.11.2026: der
     Anhang war das neu serialisierte Bündel, dem der Zeilenumbruch am Ende fehlte. Probe: tests/mappe-med-dokument-pdf.test.js [Mappe·PDF] */
  if (opt && opt.anhang && opt.anhang.inhalt) pdfDatenfassungEinbetten(doc, opt.anhang.inhalt, opt.anhang.name);
  else pdfDatenfassungEinbetten(doc, bundle, dateiBasis + '.json');
  vereinbarungPdfAnhang(doc);   // MyTerms Teil C: die Bedingung reist mit
  return pdfAusgabeBlob(doc, opt && opt.zweck);
}
// Der QR trägt DENSELBEN Datensatz. Mehrteilig, wenn nötig — mit „Teil i von n", nie stumm
// abgeschnitten. Über der Grenze wechselt der Weg zur Datei, und das wird ANGESAGT
// (`ueberGrenze`), nicht stillschweigend getan.
const ANLASS_QR_TEILE_MAX = 12;   // mehr als zwölf Bilder scannt am Tresen niemand ab
function anlassQrTeile(datensatz, opt) {
  const text = JSON.stringify(datensatz);
  const teile = qrTeilePacken(text, (opt && opt.maxNutzlast) || undefined);
  const ueberGrenze = teile.length > ((opt && opt.maxTeile) || ANLASS_QR_TEILE_MAX);
  return { teile, anzahl: teile.length, ueberGrenze, textLaenge: text.length };
}
// EIN Lauf, drei Ausgaben. Wer sie einzeln erzeugt, erzeugt sie aus verschiedenen Zuständen.
function anlassAusgaben(anlassId, optionen) {
  const datensatz = anlassDatensatz(anlassId, optionen);
  if (!datensatz) return null;
  return { datensatz, pdfModell: anlassPdfModell(datensatz), qr: anlassQrTeile(datensatz, optionen) };
}

// Kopf-/Fuß-Metadaten des Gesamt-PDF (rein/testbar). Spiegelt situationPdfMeta: Generierer =
// handelnde Person; im Sub-Kontext trägt der Fuß die scharfe Provenienz (Bevollmächtigte +
// Inhaber). `anlass` = der Gesamt-PDF-Titel (erste Stelle des Fuß-Texts).
// `anker` = die Antwort auf „Wie sollen Sie erscheinen?“ (U2-ADR-079): ohne Namen nennt auch der Fuß keine handelnde Person (AN-16).
function vollDepotPdfMeta(anker, frei) {
  const identName = inhaberNameFreigegeben(data, frei);
  const akteur = aktuellerSitzungsAkteur();
  const ohneNamen = _ohneVertretungsNamen(anker);
  const generierer = ohneNamen ? '' : ((akteur && akteurNameZurAusgabe(akteur.personId, frei)) || (imSubKontext() ? '' : identName) || '');
  const datum = datumAnzeigenAusDate(new Date());
  const forOther = imSubKontext();
  const inhaber = forOther ? subNameZurAusgabe(frei) : '';
  return { anlass: STRINGS.exportGesamtPdfTitel, generierer, datum, copyright: '© ' + _markeName(), forOther, inhaber,
    person: inhaber || identName, vertretungsArt: _aktuelleVertretungsArt() };
}

/* Eine Sektion mit `kopf` als Tabelle (Produktentscheidung 13.11.2026, Herkunft sichtbar getrennt vom Eintrag): je Zeile die Spalten
   aus `zeile.spalten`, der Kopf in der Stufe der Beschriftung, Linien zwischen den Zeilen. Lesbar auch in Schwarzweiß: die Trennung
   tragen Spalten und Linien, keine Farbe. Bricht die Seite, steht der Kopf auf der neuen Seite noch einmal. */
// Die Anteile der Spalten an der Satzbreite, aus dem Modul (pdf.tabelle.spalten); ohne brauchbare Angabe gleich breit.
function _pdfTabelleSpalten(anzahl) {
  const a = _pdfGestaltung('tabelle', 'spalten');
  const gut = Array.isArray(a) && a.length === anzahl && a.every((v) => typeof v === 'number' && v > 0) && a.reduce((s, v) => s + v, 0) <= 1.001;
  return gut ? a : Array.from({ length: anzahl }, () => 1 / anzahl);
}
function _pdfTabelleZeichnen(doc, sek, g) {
  const TA = _pdfBlattMasse(doc, 'tabelle');
  const ABSTAND = TA.laenge('spaltenAbstand'), ZEILE = TA.laenge('zeile');
  const breite = g.SB - 2 * g.RAND;
  const xs = [], bs = [];
  let x = g.RAND;
  for (const anteil of _pdfTabelleSpalten(sek.kopf.length)) { xs.push(x); const b = Math.round(breite * anteil); bs.push(b - ABSTAND); x += b; }
  let y = g.y;
  const linie = (yy, staerke) => {
    _pdfStrich(doc, 'linieZart', staerke);
    doc.line(g.RAND, yy, g.SB - g.RAND, yy);
  };
  const unten = g.SH - g.FUSS + 0.01;
  const kopfZeichnen = () => {
    pdfStufe(doc, 'beschriftung');
    const zl = sek.kopf.map((t, i) => doc.splitTextToSize(String(t || ''), bs[i]));
    const n = Math.max(...zl.map((z) => z.length));
    if (y + n * ZEILE > unten && y > g.RAND) { doc.addPage(); y = g.RAND; }
    for (let r = 0; r < n; r++) { zl.forEach((z, i) => { if (z[r]) doc.text(z[r], xs[i], y); }); y += ZEILE; }
    linie(y - ZEILE + TA.laenge('kopfLinie'), 'tabelleKopf'); y += TA.laenge('nachKopf');
  };
  kopfZeichnen();
  for (const zeile of sek.zeilen) {
    doc._pdfFeldKontext = STRINGS.pdfSchriftDeckungFeldUnbekannt;   // U2-ADR-263
    const spalten = Array.isArray(zeile.spalten) ? zeile.spalten : [zeile.wert, '', ''];
    const zl = spalten.map((t, i) => {
      pdfStufe(doc, i === 2 ? 'neben' : 'wert');
      return t ? pdfWertZeilen(doc, String(t), bs[i]) : [];
    });
    const n = Math.max(1, ...zl.map((z) => z.length));
    if (y + n * ZEILE > g.SH - g.FUSS) { doc.addPage(); y = g.RAND; kopfZeichnen(); }
    for (let r = 0; r < n; r++) {
      if (r && y + ZEILE > unten) { doc.addPage(); y = g.RAND; kopfZeichnen(); }   // a row higher than a page goes on line by line
      zl.forEach((z, i) => { if (z[r]) { pdfStufe(doc, i === 2 ? 'neben' : 'wert'); doc.text(z[r], xs[i], y); } });
      y += ZEILE;
    }
    linie(y - ZEILE + TA.laenge('zeilenLinie'), 'tabelleZeile'); y += TA.laenge('nachZeile');
  }
  return y;
}
/* Telefonnummern brechen nie um (Zielbild S6, Regel 6): die Leerzeichen zwischen den Ziffergruppen einer Nummer, die mit + oder einer Vorwahl aus dem
   Inhalts-Modul `sprach-rahmen` (`phonePrefixes`) beginnt, werden geschützt. Andere Zahlen (Hausnummern, Mengen, Daten) bleiben, wie sie sind. */
const _PHONE_NUMBER = new RegExp('(?:' + ['\\+', ...(_SPRACH_RAHMEN.phonePrefixes || []).filter((p) => /^\d{1,4}$/.test(p)).map((p) => '\\b' + p)].join('|') + ')\\d[\\d\\/-]*(?: \\d[\\d\\/-]*)+', 'g');
function pdfTelefonGeschuetzt(text) {
  return String(text == null ? '' : text).replace(_PHONE_NUMBER, (m) => m.replace(/ /g, ' '));
}
/* Eine Angabe bleibt eine Einheit (Karte, 01.11.2026): Zahl und Maßeinheit („5 mg“, „1000 mg“, „72 kg“, „2 x“) bekommen ein
   geschütztes Leerzeichen, so dass der Umbruch nur an den übrigen Leerzeichen fällt, nie
   mitten in „Ramipril 5 / mg“. Von pdfTelefonGeschuetzt getrennt: das schützt nur Nummern und bleibt, wie es ist. */
/* Zahl und Einheit bleiben zusammen. Kurzzeichen gelten in jeder Sprache; sie und die Wörter nennt
   das Inhalts-Modul `sprach-rahmen`, weitere Wörter die Sprachmodule (`regeln.einheitenwoerter`), alle geladenen zusammen, weil die Angabe einer Person nicht der Sprache der Oberfläche folgt. */
const _UNIT_SIGNS = Object.freeze(_SPRACH_RAHMEN.einheitenkurzzeichen || []);
let _einheitenRegel = { stand: null, re: null };
function _wertEinheitenRe() {
  const woerter = _einheitenwoerterAllerSprachen();
  const stand = woerter.join('|');
  if (_einheitenRegel.stand !== stand) {
    const alle = _UNIT_SIGNS.concat(woerter).map((w) => w.replace(/[.]/g, '\\.')).join('|') || '(?!)';   // without a sign or word nothing matches
    _einheitenRegel = { stand, re: new RegExp('(\\d(?:[.,]\\d+)?) (' + alle + ')(?![\\p{L}\\d])', 'gu') };
  }
  return _einheitenRegel.re;
}
function _einheitenwoerterAllerSprachen() {
  const alle = new Set(_SPRACH_RAHMEN.einheitenwoerter || []);
  for (const nachRechtsraum of Object.values(_TEXTSATZ_MODUL_REGISTRY || {})) for (const m of Object.values(nachRechtsraum)) {
    for (const w of ((m && m._regeln && m._regeln.einheitenwoerter) || [])) alle.add(w);
  }
  return [...alle];
}
function pdfWertEinheitGeschuetzt(text) {
  return String(text == null ? '' : text).replace(_wertEinheitenRe(), '$1\u00a0$2');
}
/* Die Zeilen eines Werts bei gegebener Breite: zuerst Zahl und Einheit schützen, dann an „, “ und „; “ umbrechen, soweit das passt; nur
   ein Stück, das für sich breiter als die Zeile ist, bricht an den übrigen Leerzeichen. Ohne Breitenmessung (kein getTextWidth) bricht
   splitTextToSize wie bisher, mit den geschützten Leerzeichen. */
function pdfWertZeilen(doc, text, breite) {
  const geschuetzt = pdfWertEinheitGeschuetzt(pdfTelefonGeschuetzt(text));
  if (typeof doc.getTextWidth !== 'function') return doc.splitTextToSize(geschuetzt, breite);
  // Getrennt wird nach „, “ und „; “ außerhalb einer Klammer: „Penicillin (Hautausschlag, Atemnot)“ bleibt, wenn es passt, ein Stück.
  const stuecke = [];
  let tiefe = 0, anfang = 0;
  for (let i = 0; i < geschuetzt.length; i++) {
    const c = geschuetzt[i];
    if (c === '(') tiefe++;
    else if (c === ')') tiefe = Math.max(0, tiefe - 1);
    else if (tiefe === 0 && (c === ',' || c === ';') && geschuetzt[i + 1] === ' ') { stuecke.push(geschuetzt.slice(anfang, i + 1)); anfang = i + 2; i++; }
  }
  stuecke.push(geschuetzt.slice(anfang));
  const zeilen = [];
  let zeile = '';
  for (const st of stuecke) {
    if (doc.getTextWidth(st) > breite) {
      if (zeile) { zeilen.push(zeile); zeile = ''; }
      const teile = doc.splitTextToSize(st, breite);
      zeilen.push(...teile.slice(0, -1));
      zeile = teile[teile.length - 1] || '';
      continue;
    }
    if (!zeile) zeile = st;
    else if (doc.getTextWidth(zeile + ' ' + st) <= breite) zeile += ' ' + st;
    else { zeilen.push(zeile); zeile = st; }
  }
  if (zeile) zeilen.push(zeile);
  return zeilen.length ? zeilen : [''];
}

/* ════════════════════════════════════════════════════════════════════════
   Eingebettete Datenfassung im PDF (Anhang nach PDF/A-3-Minimum, KEIN
   vollständiges PDF/A-3 — s. Vermerk unten)
   ────────────────────────────────────────────────────────────────────────
   „Die Datei bringt alles mit": ein erzeugtes PDF trägt seine zugrunde-
   liegenden Daten als eingebetteten Anhang mit — ein Mensch liest die
   Seiten, eine Maschine gewinnt aus DENSELBEN Bytes dieselben Felder
   zurück, ohne zweite Datei und ohne Fließtext-Parser. Trägt bei drei der
   sechs PDF-Erzeuger: Voll-Depot/Bereichs-PDF, Situationsblatt-PDF,
   Dokument-PDF (Vollmacht/Patientenverfügung/Betreuungsverfügung/
   KI-Verfügung — alle über denselben Zeichner). Karte (Ausdruck für
   fremde Hände, trägt bereits einen eigenen QR-Kanal) und Widerruf (die
   Rechtslage ist die Aussage; seine Nutzlast steckt schon im QR-Code
   derselben Seite) bekommen bewusst KEINEN Anhang.

   WYSIWYG-PFLICHT — der wichtigste Satz hier: der Anhang serialisiert
   IMMER das bereits gezeichnete Modell (oder die rohen Feldwerte hinter
   einem Dokument), NIE einen frischen Zugriff auf die globalen Laufzeit-
   daten. Ein Teilauszug hält Felder über die ephemere Sensibel-Markierung
   zurück (exportAuswahlEphemerAnwenden markiert, ruft aufFortfahren(opt)
   MIT der Markierung aktiv, stellt sie danach zurück) — nur SOLANGE diese
   Markierung aktiv ist, spiegelt vollDepotModell(opt) sie. Ein Anhang, der
   stattdessen `vollExportJSON()` frisch aufriefe, LÄSE DIE MARKIERUNG
   NICHT: das sichtbare PDF wäre gekürzt, der Anhang vollständig — ein
   Datenleck, das niemandem auffiele, weil beide Seiten für sich richtig
   aussehen. Genau das prüft tests/e2e/pdf-datenfassung-anhang.spec.js aktiv
   (nicht nur behauptet): ein Teilauszug mit einem wirklich zurückgehaltenen
   Feld, das im fertigen, aus den PDF-Bytes zurückgewonnenen Anhang NICHT
   vorkommen darf.

   AUFBAU (PDF/A-3-Anhang-Minimum, ISO 19005-3): ein Filespec-Objekt mit
   /AFRelationship /Data, ein EmbeddedFile-Stream, ein Eintrag im
   /Names/EmbeddedFiles-Baum des Katalogs, das /AF-Array am Katalog. Gebaut
   über jsPDFs EIGENE, öffentliche Erweiterungspunkte (doc.internal.events,
   newObject, out) — die vendorisierte jsPDF-Zeile selbst bleibt unberührt,
   fremder Code bleibt fremder Code. jsPDF baut das gesamte Dokument bei
   JEDEM output()-Aufruf über buildDocument() neu (et/it/rt/nt/at werden auf
   Null zurückgesetzt) — ein Objekt VOR output() imperativ anzulegen würde
   beim nächsten Aufruf wieder verschwinden. Darum zwei PubSub-Abonnements
   statt eines direkten Aufrufs: putAdditionalObjects (Header/Seiten stehen
   bereits, sicherer Zeitpunkt für ein neues Objekt) und putCatalog (dort
   öffnet jsPDF das Katalog-Dictionary bereits und schließt es erst NACH
   dem publish-Aufruf — der vorgesehene Erweiterungspunkt).

   PDF/A-3b: Bis 01.10.2026 stand hier, zur Konformität fehlten XMP,
   Ausgabe-Intent und eingebettete Schriften. Gemessen (veraPDF 1.30.1)
   fehlten nur die ersten beiden — die Schrift des Produkts war eingebettet.
   Beide setzt _pdfArchivfassungInstallieren (unten); mit diesem Anhang ist
   die Datei PDF/A-3b, geprüft von tests/verapdf-lauf.test.js.

   Kein Seiten-Anhang (/AF am Page-Objekt, PDF/A-3 empfiehlt ihn zusätzlich):
   putPage in der vendorisierten jsPDF-Zeile veröffentlicht kein Ereignis,
   an dem sich ohne Eingriff in die fremde Zeile einhängen ließe — nur der
   Katalog-Eintrag (das PDF/A-3-Minimum) steht, die Seiten-Assoziation
   bewusst nicht.
   ════════════════════════════════════════════════════════════════════════ */
// UTF-8-Bytes als Binärstring (ein Zeichen == ein Byte) — dieselbe Konvention, mit der jsPDF
// selbst Bild-Binärdaten in Streams schreibt (__addimage__.arrayBufferToBinaryString), hier neu
// geschrieben statt aus der fremden Zeile importiert (kein Zugriff auf ihre Privat-Namen).
// Bytes (Uint8Array) gehen unverändert hinein: ein abgelegtes Original reist byte-gleich (Befund 30.11.2026, s. documentPdfOutput).
function _pdfUtf8AlsBinaerstring(text) {
  const bytes = ArrayBuffer.isView(text) ? text : new TextEncoder().encode(String(text == null ? '' : text));
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}
/* A text in the PDF (name of an attachment, its description) as UTF-16 in hexadecimal notation, ISO 32000-1 §7.3.4.3 and §7.9.2.2. A literal
   string would lose characters: jsPDF keeps one byte of each character, and a letter whose byte is that of a bracket would end the string.
   Probe: tests/pdf-attachment-name-encoding.test.js */
function _pdfTextString(text) {
  const s = String(text == null ? '' : text);
  let hex = 'FEFF';
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  return '<' + hex + '>';
}
// PDF-Datumsformat (D:JJJJMMTTStStMiMiSsSs+00'00'), UTC — vermeidet Zeitzonen-Mehrdeutigkeit.
function _pdfModDatum(datum) {
  const d = datum || new Date();
  const teil = (n) => String(n).padStart(2, '0');
  return 'D:' + d.getUTCFullYear() + teil(d.getUTCMonth() + 1) + teil(d.getUTCDate())
    + teil(d.getUTCHours()) + teil(d.getUTCMinutes()) + teil(d.getUTCSeconds()) + "+00'00'";
}
// Bettet `datenObjekt` (bereits gezeichnetes Modell oder rohe Feldwerte — NIE ein frischer
// Zugriff auf globale Laufzeitdaten, s. Blockkommentar oben) als eingebettete Datenfassung in
// `doc` ein. `dateiname` trägt die Endung (z. B. '…json'); `beschreibung` ist optional (PDF/Desc,
// selbst optional nach Spezifikation). Rein additiv — zeichnet nichts, ändert keine Seite.
/* DIE FRAGE NACH DEM EINBETTEN (U2-ADR-476, 18.10.2026; seit 30.11.2026 an der
   einen Stelle für alle PDF-Erzeuger). Vor jeder PDF-Ausgabe fragt die App, ob die Angaben zusätzlich als lesbare Datei im PDF
   liegen sollen. „Ja“ (PDF_ZWECK_AUFBEWAHREN) behält die Anhänge (PDF/A-3b), „Nein“ (PDF_ZWECK_HOCHLADEN) nimmt alle heraus, auch
   die Bedingung (PDF/A-2b; _pdfArchivfassungInstallieren wählt den Teil selbst). Die Namen der Konstanten und Textschlüssel stammen
   aus der früheren Zweckfrage (01.10.2026) und bleiben, damit Module und Proben gleich bleiben.
   10 MB ist der Zielwert der Datei ohne Anhänge, keine Zusicherung gegenüber einer Stelle: darüber steht ein sichtbarer Hinweis.
   Eine Vorgabe beantwortet die Frage nur, wo die Person schon gefragt wurde oder ein Werkzeug oder eine Probe aufruft; ohne
   ui.modal gilt „Ja“. Abbrechen löst mit null auf, dann entsteht keine Datei. */
const PDF_ZWECK_AUFBEWAHREN = 'aufbewahren';
const PDF_ZWECK_HOCHLADEN = 'hochladen';
const PDF_HOCHLADEN_ZIEL_BYTES = 10 * 1024 * 1024;
function _pdfZweckErfragen(vorgabe) {
  if (vorgabe === PDF_ZWECK_AUFBEWAHREN || vorgabe === PDF_ZWECK_HOCHLADEN) return Promise.resolve(vorgabe);
  if (typeof ui === 'undefined' || !ui.modal) return Promise.resolve(PDF_ZWECK_AUFBEWAHREN);
  return new Promise((resolve) => {
    ui.modal({
      titel: STRINGS.pdfZweckTitel,
      // Der Nutzen als Aufklapper (18.10.2026: wer nur ausdruckt, braucht es nicht; Muster statt Erklärtext).
      koerperHTML: '<p data-pdf-zweck>' + escapeHTML(STRINGS.pdfZweckText) + '</p>'
        + '<details data-pdf-zweck-nutzen><summary class="vd-aufklapper">' + escapeHTML(STRINGS.pdfZweckNutzenTitel) + '</summary><p>'
        + escapeHTML(STRINGS.pdfZweckNutzenText) + '</p></details>',
      primaerLabel: STRINGS.pdfZweckAufbewahren,
      onPrimaer: (schliessen) => { if (typeof schliessen === 'function') schliessen(); resolve(PDF_ZWECK_AUFBEWAHREN); },
      zweitAktion: { label: STRINGS.pdfZweckHochladen, handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); resolve(PDF_ZWECK_HOCHLADEN); } },
      onAbbrechen: () => resolve(null),
    });
  });
}
function _pdfMitDatenfassung(zweck) { return zweck !== PDF_ZWECK_HOCHLADEN; }
/* Jeder PDF-Erzeuger holt die Bytes seiner Ausgabe HIER, nie direkt über pdfBlobGeprueft (Probe tests/pdf-einbetten-frage.test.js).
   Gefragt wird nur, wenn das PDF etwas eingebettet trägt; sonst gäbe es nichts zu entscheiden.
   EINE FRAGE JE AUSGABEVORGANG (30.11.2026): Entstehen in einem Vorgang mehrere PDF (die KBV-PKA-Kette, im Anlass das Blob zum
   Öffnen und das zum Speichern), gibt der Vorgang statt einer Vorgabe einen pdfAusgabeVorgang() mit. Das erste PDF fragt, jedes
   weitere nimmt dieselbe Antwort, auch ein Abbrechen. */
function pdfAusgabeVorgang(vorgabe) { return { vorgabe, antwort: null }; }
async function pdfAusgabeBlob(doc, vorgabe) {
  const anhaenge = doc && Array.isArray(doc.__vdAnhaenge) ? doc.__vdAnhaenge : [];
  const vorgang = vorgabe && typeof vorgabe === 'object' ? vorgabe : null;
  if (vorgang && !vorgang.antwort && anhaenge.length) vorgang.antwort = _pdfZweckErfragen(vorgang.vorgabe);
  const zweck = !anhaenge.length ? PDF_ZWECK_AUFBEWAHREN : await (vorgang ? vorgang.antwort : _pdfZweckErfragen(vorgabe));
  if (!zweck) return null;
  if (!_pdfMitDatenfassung(zweck)) anhaenge.length = 0;
  if (doc && !_pdfSpaetZeichnen(doc, _pdfMitDatenfassung(zweck))) return null;
  return _pdfHochladenGroessePruefen(pdfBlobGeprueft(doc), zweck);
}
/* Was ein PDF erst nach der Einbett-Frage zeichnet: der QR eines Blatts (pdfQrBlockZeichnen) nur mit der Datenfassung (sagt die
   Person Nein, trägt auch der QR keine Daten), danach ein wartender Fuß. Dasselbe prüft die Schriftprüfung wie vor der Frage
   (PDF/A, U2-ADR-263): bei einer Lücke im spät Gezeichneten false, und es entsteht keine Datei. */
function _pdfSpaetZeichnen(doc, mitDaten) {
  const luecken = (doc._pdfSchriftLuecken || []).length;
  if (mitDaten && Array.isArray(doc.__vdQrSpaeter)) { const letzte = _pdfSeitenZahl(doc); for (const schritt of doc.__vdQrSpaeter) schritt(); doc.setPage(letzte); }
  if (typeof doc.__vdFussSpaeter === 'function') doc.__vdFussSpaeter();
  if (Array.isArray(doc._pdfSchriftLuecken) && doc._pdfSchriftLuecken.length > luecken) { _pdfSchriftlueckeWarnen(_pdfSchriftLueckenBuendeln(doc)); return false; }
  return true;
}
// Der Hinweis über dem Zielwert, nur für die Fassung zum Hochladen; gibt den Blob unverändert zurück.
function _pdfHochladenGroessePruefen(blob, zweck) {
  if (zweck === PDF_ZWECK_HOCHLADEN && blob && blob.size > PDF_HOCHLADEN_ZIEL_BYTES && typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.pdfZweckGross, 'info');
  return blob;
}
// 19.10.2026 — der Dialog sagt „Die Datei enthält Ihre Inhalte noch einmal in maschinenlesbarer Form“. Dazu gehört, was der
// Fuß jeder Seite zeigt: wer die Datei erstellt hat (gegebenenfalls unter Vollmacht für wen) und wann. Ein Weg mit Fuß gibt
// sein `meta` mit; die Angaben stehen dann oben in der Datenfassung, ohne einen gleichnamigen Wert des Modells zu überschreiben.
function _pdfFussAngaben(meta) {
  if (!meta) return null;
  const a = {};
  if (meta.generierer) a.erstelltVon = String(meta.generierer);
  if (meta.forOther && meta.inhaber && ACTING_PERSON.dataField) a[ACTING_PERSON.dataField] = String(meta.inhaber);
  if (meta.datum) a.erstelltAm = String(meta.datum);
  return Object.keys(a).length ? a : null;
}
// Die Beziehung eines Anhangs zum PDF (/AFRelationship), aus dem Format-Modul. Ohne gültigen PDF-Namen fehlt der Eintrag; das PDF entsteht trotzdem.
function pdfAnhangBeziehung() {
  const b = formatAngaben('pdf').anhangBeziehung;
  return typeof b === 'string' && /^[A-Za-z]+$/.test(b) ? b : null;
}
function pdfDatenfassungEinbetten(doc, datenObjekt, dateiname, beschreibung, meta, mime) {
  if (!doc || !doc.internal || !doc.internal.events || datenObjekt == null) return;
  if (doc.__vdDatenfassungInstalliert) return;   // Doppel-Installation auf demselben doc vermeiden
  doc.__vdDatenfassungInstalliert = true;
  _pdfAnhangEinbetten(doc, pdfDatenfassungInhalt(datenObjekt, meta), dateiname, pdfAnhangBeziehung(), beschreibung, mime);
}
/* Der Inhalt der Datenfassung, wie er am PDF hängt: der Fuß der Seiten vorn, dann das Datenobjekt. Eine Stelle für den Anhang und für den
   QR, der dieselbe Datei byte-genau trägt (Situationsblatt, 30.11.2026). formatSerialisieren: derselbe Serialisierungsweg wie der bestehende
   JSON-Exportweg (vollExportJSON/formatExportInhalt) — kein neues Format erfunden, nur ein anderer Gegenstand. */
function pdfDatenfassungInhalt(datenObjekt, meta) {
  const fuss = _pdfFussAngaben(meta);
  const daten = (fuss && typeof datenObjekt === 'object' && !Array.isArray(datenObjekt) && !ArrayBuffer.isView(datenObjekt)) ? Object.assign({}, fuss, datenObjekt) : datenObjekt;
  return ArrayBuffer.isView(daten) ? daten : formatSerialisieren(daten);
}
/* Mehrere Anhänge an EINEM doc (MyTerms v1-Schnitt, Teil C, 16.09.2026): die Datenfassung und daneben die
   Bedingung, unter der sie herausging. Ein Abonnement-Paar je doc schreibt alle Anhänge in der Reihenfolge,
   in der sie angemeldet wurden — die Datenfassung bleibt damit das ERSTE EmbeddedFile-Objekt, das
   tools/pdf-anhang-datenfassung-lesen.js liest. Der Namensbaum wird nach PDF-Regel sortiert. */
/* `kodierung` (18.12.2026, Plan-Ausgabe, Bedingung Krypto K6): 'iso-8859-1' legt einen Text mit Zeichen bis 0xFF als diese Bytes an, nicht als UTF-8. */
function _pdfAnhangEinbetten(doc, inhalt, dateiname, beziehung, beschreibung, mime) {
  if (!doc || !doc.internal || !doc.internal.events) return;
  if (!doc.__vdAnhaenge) {
    doc.__vdAnhaenge = [];
    const modDatum = _pdfModDatum();
    doc.internal.events.subscribe('putAdditionalObjects', () => {
      for (const a of doc.__vdAnhaenge) {
        a.embeddedFileObjId = doc.internal.newObject();
        doc.internal.out('<<');
        doc.internal.out('/Type /EmbeddedFile');
        doc.internal.out('/Subtype /' + String(a.mime || 'application/json').replace(/[^A-Za-z0-9.+-]/g, (z) => '#' + z.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')));   // '/' als #2F (PDF-Namensregel)
        doc.internal.out('/Length ' + a.binaer.length);
        doc.internal.out('/Params << /Size ' + a.binaer.length + ' /ModDate (' + modDatum + ') >>');
        doc.internal.out('>>');
        doc.internal.out('stream');
        doc.internal.out(a.binaer);
        doc.internal.out('endstream');
        doc.internal.out('endobj');

        a.filespecObjId = doc.internal.newObject();
        doc.internal.out('<<');
        doc.internal.out('/Type /Filespec');
        doc.internal.out('/F ' + _pdfTextString(a.dateiname));
        doc.internal.out('/UF ' + _pdfTextString(a.dateiname));
        doc.internal.out('/EF << /F ' + a.embeddedFileObjId + ' 0 R >>');
        if (a.beziehung) doc.internal.out('/AFRelationship /' + (a.beziehung === 'quelle' ? 'Source' : a.beziehung));   // 'quelle': die Datei, aus der das PDF entstand
        if (a.beschreibung) doc.internal.out('/Desc ' + _pdfTextString(a.beschreibung));
        doc.internal.out('>>');
        doc.internal.out('endobj');
      }
    });
    doc.internal.events.subscribe('putCatalog', () => {
      const fertig = doc.__vdAnhaenge.filter((a) => a.filespecObjId != null);
      if (!fertig.length) return;   // Ereignis-Reihenfolge verletzt — nichts Falsches ausgeben
      const sortiert = fertig.slice().sort((x, y) => (x.dateiname < y.dateiname ? -1 : x.dateiname > y.dateiname ? 1 : 0));
      doc.internal.out('/Names << /EmbeddedFiles << /Names [ '
        + sortiert.map((a) => _pdfTextString(a.dateiname) + ' ' + a.filespecObjId + ' 0 R').join(' ') + ' ] >> >>');
      doc.internal.out('/AF [ ' + fertig.map((a) => a.filespecObjId + ' 0 R').join(' ') + ' ]');
    });
  }
  doc.__vdAnhaenge.push({ dateiname: String(dateiname), beziehung: beziehung || null, beschreibung: beschreibung || null,
    binaer: _pdfUtf8AlsBinaerstring(inhalt), mime: mime || null, embeddedFileObjId: null, filespecObjId: null });
}
// Ein Anhang in ISO-8859-1-Bytes (ein Format-Modul mit diesem Zeichensatz, Bedingung Krypto K6). Der Schreiber oben bleibt zeichengleich
// dem der Lese-App; die Bytes werden vorher gebildet, ein Zeichen über 0xFF wirft, bevor etwas angehängt ist.
function _pdfAnhangEinbettenLatin1(doc, text, dateiname, mime) {
  const binaer = _pdfLatin1AlsBinaerstring(text);
  _pdfAnhangEinbetten(doc, '', dateiname, pdfAnhangBeziehung(), null, mime);
  if (doc && Array.isArray(doc.__vdAnhaenge) && doc.__vdAnhaenge.length) doc.__vdAnhaenge[doc.__vdAnhaenge.length - 1].binaer = binaer;
}
function _pdfLatin1AlsBinaerstring(text) {
  const t = String(text == null ? '' : text);
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) > 0xFF) throw new Error('anhang-zeichensatz');
  return t;
}

/* ══ PDF-ANHANG-LESER-BLOCK — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Das Gegenstück zu `_pdfAnhangEinbetten` (Kern): `pdfAnhaengeLesen(bytes)` liest aus den Bytes einer PDF die eingebetteten
   Dateien (Namensbaum /Names /EmbeddedFiles, /AF am Katalog, jede weitere /Filespec mit /EF, auch in Objektströmen) und gibt
   `[{ dateiname, subtype, beziehung, bytes }]` zurück. Ströme ohne Filter und mit /FlateDecode (ohne Prädiktor).
   Er liest JEDE PDF, nicht nur ab Werk erzeugte. Was mit einem Anhang geschieht, entscheidet der Aufrufer: eine .vivodepot geht
   in den bestehenden Öffnen-Weg, der selbst prüft. Rein lesend, ohne Netz, ohne eval, kein Krypto-Aufruf.
   FAIL CLOSED: Die Rückgabe ist immer eine Liste, nie ein Wurf. An ihr steht `grund`: null, wenn alles gelesen wurde, sonst die
   Kennung des ersten Problems. Bei unlesbarer Struktur (keine PDF, verschlüsselt, keine Objekte, kein Katalog, zu viele
   Anhänge) ist die Liste leer; ein einzelner unlesbarer oder zu großer Anhang fällt heraus, die übrigen bleiben.
   GRENZEN (gegen Dekompressionsbomben): je Anhang und für alle Anhänge zusammen höchstens PDF_ANHANG_MAX_BYTES; das ist die Grenze
   einer Depot-Datei (SICHERUNG_DATEI_MAX_BYTES, im Kern 2 × MAPPE_GESAMT_HARTE_GRENZE_BYTES, in der Lese-App aus der erzeugten Region
   LESE-GRENZEN), denn ein Anhang kann ein Depot sein, und was der Kern öffnet, muss auch als Anhang aufgehen. Höchstens
   PDF_ANHANG_HOECHSTZAHL Anhänge; jede gewählte Datei am Eingang, auch die PDF selbst, höchstens EINGANG_DATEI_MAX_BYTES (die Depot-Grenze
   und Platz für die Seiten einer PDF, die ein Depot trägt). Entpackt wird mit
   dem DecompressionStream des Browsers in Stücken, abgebrochen sobald die Grenze überschritten ist (dasselbe Verfahren wie
   `_anfrageInflateBegrenzt` im Kern, hier mit 'deflate', dem zlib-Format von /FlateDecode). Ein Aufrufer (oder eine Probe) kann
   die Grenzen über `grenzen` nur senken, nie heben.
   Spiegel-Probe: tests/pdf-anhaenge-lesen.test.js. */
const PDF_ANHANG_HOECHSTZAHL = 32;
const PDF_ANHANG_MAX_BYTES = SICHERUNG_DATEI_MAX_BYTES;
const EINGANG_DATEI_MAX_BYTES = SICHERUNG_DATEI_MAX_BYTES + 32 * 1024 * 1024;
const _PDF_ANHANG_TIEFE = 32;
const _PDF_ANHANG_FEHLER = Object.freeze({});
function _pdfAnhangGrenzen(grenzen) {
  const g = grenzen || {};
  const senken = (wert, max) => (Number.isInteger(wert) && wert >= 0 && wert < max ? wert : max);
  return { anzahl: senken(g.anzahl, PDF_ANHANG_HOECHSTZAHL), bytes: senken(g.bytes, PDF_ANHANG_MAX_BYTES) };
}
// Die EINE Stelle, an der eine Größe gegen die Grenze geht: für den rohen Strom, das Entpackte und die Summe.
function _pdfAnhangZuGross(n, max) { return n > max; }
function _pdfAnhangErgebnis(liste, grund) { liste.grund = grund || null; return liste; }
function _pdfAnhangBytes(eingang) {
  if (!eingang || typeof eingang !== 'object') return null;
  if (ArrayBuffer.isView(eingang)) return new Uint8Array(eingang.buffer, eingang.byteOffset, eingang.byteLength);
  if (typeof eingang.byteLength === 'number' && typeof eingang.slice === 'function') {
    try { return new Uint8Array(eingang); } catch (e) { return null; }
  }
  return null;
}
// Byte für Byte ein Zeichen (0–255): die Versätze im Text sind die Versätze in der Datei.
function _pdfAnhangAlsText(u8) {
  const teile = [];
  for (let i = 0; i < u8.length; i += 0x8000) teile.push(String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)));
  return teile.join('');
}
function _pdfAnhangTextBytes(s) {
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i) & 0xff;
  return u8;
}
async function _pdfAnhangEntpacken(roh, max) {
  if (typeof DecompressionStream !== 'function' || typeof ReadableStream !== 'function') return { grund: 'entpacken-fehlt' };
  let leser;
  try {
    const quelle = new ReadableStream({ start(c) { c.enqueue(roh); c.close(); } });
    leser = quelle.pipeThrough(new DecompressionStream('deflate')).getReader();
  } catch (e) { return { grund: 'anhang-unlesbar' }; }
  const teile = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      n += value.length;
      if (_pdfAnhangZuGross(n, max)) { try { await leser.cancel(); } catch (e) { /* schon zu */ } return { grund: 'anhang-zu-gross' }; }
      teile.push(value);
    }
  } catch (e) { return { grund: 'anhang-unlesbar' }; }
  const aus = new Uint8Array(n);
  let o = 0;
  for (const t of teile) { aus.set(t, o); o += t.length; }
  return { bytes: aus };
}
/* Der Objekt-Leser. Werte: Zahl, true/false/null, Name `{ n }`, Zeichenkette `{ s }` (Bytes als Zeichen 0–255), Verweis `{ r }`,
   Feld (Array), Wörterbuch `{ d }` (ohne Prototyp, Schlüssel ohne den Schrägstrich). Ein Fehler wirft `_PDF_ANHANG_FEHLER`, den
   nur dieser Block fängt. */
function _pdfAnhangLeer(c) { return c === 0 || c === 9 || c === 10 || c === 12 || c === 13 || c === 32; }
function _pdfAnhangTrenner(c) { return c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37; }
function _pdfAnhangUeberspringen(t, p) {
  for (;;) {
    while (p < t.length && _pdfAnhangLeer(t.charCodeAt(p))) p++;
    if (t.charCodeAt(p) !== 37) return p;
    while (p < t.length && t.charCodeAt(p) !== 10 && t.charCodeAt(p) !== 13) p++;
  }
}
function _pdfAnhangName(t, p) {
  let q = p;
  while (q < t.length && !_pdfAnhangLeer(t.charCodeAt(q)) && !_pdfAnhangTrenner(t.charCodeAt(q))) q++;
  const roh = t.slice(p, q).replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return [{ n: roh }, q];
}
function _pdfAnhangLiteral(t, p) {
  let tiefe = 1;
  let aus = '';
  while (p < t.length) {
    const c = t.charCodeAt(p);
    if (c === 92) {
      const d = t.charCodeAt(p + 1);
      if (d >= 48 && d <= 55) {
        const m = /^[0-7]{1,3}/.exec(t.slice(p + 1, p + 4));
        aus += String.fromCharCode(parseInt(m[0], 8) & 0xff); p += 1 + m[0].length; continue;
      }
      if (d === 13) { p += t.charCodeAt(p + 2) === 10 ? 3 : 2; continue; }
      if (d === 10) { p += 2; continue; }
      const ersatz = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[d];
      aus += String.fromCharCode(ersatz !== undefined ? ersatz : d); p += 2; continue;
    }
    if (c === 40) tiefe++;
    else if (c === 41 && --tiefe === 0) return [{ s: aus }, p + 1];
    aus += t[p]; p++;
  }
  throw _PDF_ANHANG_FEHLER;
}
function _pdfAnhangHex(t, p) {
  const e = t.indexOf('>', p);
  if (e < 0) throw _PDF_ANHANG_FEHLER;
  let h = t.slice(p, e).replace(/[\0\t\n\f\r ]/g, '');
  if (/[^0-9A-Fa-f]/.test(h)) throw _PDF_ANHANG_FEHLER;
  if (h.length % 2) h += '0';
  let aus = '';
  for (let i = 0; i < h.length; i += 2) aus += String.fromCharCode(parseInt(h.slice(i, i + 2), 16));
  return [{ s: aus }, e + 1];
}
function _pdfAnhangWert(t, p, tiefe) {
  if (tiefe > _PDF_ANHANG_TIEFE) throw _PDF_ANHANG_FEHLER;
  p = _pdfAnhangUeberspringen(t, p);
  const c = t.charCodeAt(p);
  if (c === 47) return _pdfAnhangName(t, p + 1);
  if (c === 40) return _pdfAnhangLiteral(t, p + 1);
  if (c === 60 && t.charCodeAt(p + 1) === 60) {
    const d = Object.create(null);
    p += 2;
    for (;;) {
      p = _pdfAnhangUeberspringen(t, p);
      if (t.charCodeAt(p) === 62 && t.charCodeAt(p + 1) === 62) return [{ d }, p + 2];
      if (t.charCodeAt(p) !== 47) throw _PDF_ANHANG_FEHLER;
      const [schluessel, q] = _pdfAnhangName(t, p + 1);
      const [wert, r] = _pdfAnhangWert(t, q, tiefe + 1);
      d[schluessel.n] = wert; p = r;
    }
  }
  if (c === 60) return _pdfAnhangHex(t, p + 1);
  if (c === 91) {
    const feld = [];
    p += 1;
    for (;;) {
      p = _pdfAnhangUeberspringen(t, p);
      if (t.charCodeAt(p) === 93) return [feld, p + 1];
      if (p >= t.length) throw _PDF_ANHANG_FEHLER;
      const [wert, q] = _pdfAnhangWert(t, p, tiefe + 1);
      feld.push(wert); p = q;
    }
  }
  const verweis = /(\d{1,10})[\0\t\n\f\r ]+(\d{1,5})[\0\t\n\f\r ]+R(?![\w])/y;
  verweis.lastIndex = p;
  const v = verweis.exec(t);
  if (v) return [{ r: Number(v[1]) }, verweis.lastIndex];
  const zahl = /[+-]?(?:\d+\.?\d*|\.\d+)/y;
  zahl.lastIndex = p;
  const z = zahl.exec(t);
  if (z) return [Number(z[0]), zahl.lastIndex];
  const wort = /(?:(true)|(false)|null)(?![\w])/y;
  wort.lastIndex = p;
  const w = wort.exec(t);
  if (w) return [w[1] ? true : (w[2] ? false : null), wort.lastIndex];
  throw _PDF_ANHANG_FEHLER;
}
function _pdfAnhangIstName(v, muster) { return !!v && typeof v === 'object' && typeof v.n === 'string' && muster.test(v.n); }
function _pdfAnhangText(v) {
  if (!v || typeof v !== 'object' || typeof v.s !== 'string') return null;
  const s = v.s;
  if (s.charCodeAt(0) === 0xfe && s.charCodeAt(1) === 0xff) {
    let aus = '';
    for (let i = 2; i + 1 < s.length; i += 2) aus += String.fromCharCode((s.charCodeAt(i) << 8) | s.charCodeAt(i + 1));
    return aus;
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(_pdfAnhangTextBytes(s.charCodeAt(0) === 0xef && s.charCodeAt(1) === 0xbb && s.charCodeAt(2) === 0xbf ? s.slice(3) : s)); }
  catch (e) { return s; }
}
// Alle indirekten Objekte `n g obj … endobj` der Reihe nach; ein späteres mit derselben Nummer gilt (inkrementelle Fassungen).
// Ein Strom wird übersprungen, damit seine Bytes nicht als Objekte gelesen werden.
function _pdfAnhangObjekteSammeln(t) {
  const objekte = new Map();
  const kopf = /(?:^|[^\d])(\d{1,10})[\0\t\n\f\r ]+(\d{1,5})[\0\t\n\f\r ]+obj(?![\w])/g;
  const stromKopf = /[\0\t\n\f\r ]*stream(?:\r\n|\n|\r)/y;
  let m;
  while ((m = kopf.exec(t))) {
    const nr = Number(m[1]);
    let eintrag;
    try {
      const [wert, p] = _pdfAnhangWert(t, kopf.lastIndex, 0);
      eintrag = { wert, strom: -1 };
      stromKopf.lastIndex = p;
      if (wert && wert.d && stromKopf.test(t)) {
        eintrag.strom = stromKopf.lastIndex;
        const laenge = wert.d.Length;
        const ende = (Number.isInteger(laenge) && laenge >= 0 && eintrag.strom + laenge <= t.length)
          ? eintrag.strom + laenge : t.indexOf('endstream', eintrag.strom);
        if (ende > kopf.lastIndex) kopf.lastIndex = ende;
      } else kopf.lastIndex = p;
    } catch (e) { continue; }
    objekte.set(nr, eintrag);
  }
  return objekte;
}
function _pdfAnhangAufloesen(objekte, v) {
  for (let i = 0; i < _PDF_ANHANG_TIEFE && v && typeof v === 'object' && typeof v.r === 'number'; i++) {
    const o = objekte.get(v.r);
    v = o ? o.wert : null;
  }
  return (v && typeof v === 'object' && typeof v.r === 'number') ? null : v;
}
function _pdfAnhangDict(objekte, v) { const w = _pdfAnhangAufloesen(objekte, v); return w && w.d ? w.d : null; }
// Die Rohbytes eines Stroms; null, wenn /Length nicht stimmt (kein Raten über das Ende hinaus).
function _pdfAnhangStromRoh(t, objekte, eintrag) {
  if (!eintrag || eintrag.strom < 0) return null;
  const laenge = _pdfAnhangAufloesen(objekte, eintrag.wert.d.Length);
  if (!Number.isInteger(laenge) || laenge < 0 || eintrag.strom + laenge > t.length) return null;
  const ende = /[\0\t\n\f\r ]*endstream/y;
  ende.lastIndex = eintrag.strom + laenge;
  if (!ende.test(t)) return null;
  return { anfang: eintrag.strom, laenge };
}
async function _pdfAnhangStromDaten(t, objekte, eintrag, max) {
  const roh = _pdfAnhangStromRoh(t, objekte, eintrag);
  if (!roh) return { grund: 'anhang-unlesbar' };
  if (_pdfAnhangZuGross(roh.laenge, max)) return { grund: 'anhang-zu-gross' };
  const d = eintrag.wert.d;
  let filter = _pdfAnhangAufloesen(objekte, d.Filter);
  if (Array.isArray(filter)) {
    if (filter.length > 1) return { grund: 'filter-unbekannt' };
    filter = _pdfAnhangAufloesen(objekte, filter[0]);
  }
  let parm = _pdfAnhangAufloesen(objekte, d.DecodeParms);
  if (Array.isArray(parm)) parm = _pdfAnhangAufloesen(objekte, parm[0]);
  const praediktor = parm && parm.d ? _pdfAnhangAufloesen(objekte, parm.d.Predictor) : null;
  const bytes = _pdfAnhangTextBytes(t.slice(roh.anfang, roh.anfang + roh.laenge));
  if (filter == null) return { bytes };
  if (!_pdfAnhangIstName(filter, /^FlateDecode$/) || (praediktor != null && praediktor !== 1)) return { grund: 'filter-unbekannt' };
  return _pdfAnhangEntpacken(bytes, max);
}
// Objektströme (/Type /ObjStm): die darin liegenden Objekte füllen nur Nummern, die kein gewöhnliches Objekt trägt.
async function _pdfAnhangObjektstroemeLesen(t, objekte, budget) {
  const zusatz = new Map();
  for (const eintrag of objekte.values()) {
    if (eintrag.strom < 0 || !_pdfAnhangIstName(eintrag.wert.d.Type, /^ObjStm$/)) continue;
    const r = await _pdfAnhangStromDaten(t, objekte, eintrag, budget.rest);
    if (!r.bytes) { budget.grund = budget.grund || r.grund; continue; }
    budget.rest -= r.bytes.length;
    const innen = _pdfAnhangAlsText(r.bytes);
    const anzahl = _pdfAnhangAufloesen(objekte, eintrag.wert.d.N);
    const erstes = _pdfAnhangAufloesen(objekte, eintrag.wert.d.First);
    if (!Number.isInteger(anzahl) || !Number.isInteger(erstes) || anzahl < 0 || erstes < 0) continue;
    try {
      let p = 0;
      for (let i = 0; i < anzahl; i++) {
        const [nr, q] = _pdfAnhangWert(innen, p, 0);
        const [ort, s] = _pdfAnhangWert(innen, q, 0);
        p = s;
        if (!Number.isInteger(nr) || !Number.isInteger(ort) || objekte.has(nr) || zusatz.has(nr)) continue;
        zusatz.set(nr, { wert: _pdfAnhangWert(innen, erstes + ort, 0)[0], strom: -1 });
      }
    } catch (e) { budget.grund = budget.grund || 'struktur-unlesbar'; }
  }
  for (const [nr, e] of zusatz) objekte.set(nr, e);
}
// Der Katalog: über /Root der Anhänge (trailer oder Querverweis-Strom), sonst das letzte /Type /Catalog.
function _pdfAnhangKatalog(t, objekte) {
  let wurzel = null;
  const anhang = /trailer[\0\t\n\f\r ]*(?=<<)/g;
  let m;
  while ((m = anhang.exec(t))) {
    try { const [w] = _pdfAnhangWert(t, anhang.lastIndex, 0); if (w && w.d && w.d.Root) wurzel = w.d.Root; } catch (e) { /* nächster */ }
  }
  let katalog = wurzel ? _pdfAnhangDict(objekte, wurzel) : null;
  if (!katalog) {
    for (const e of objekte.values()) if (e.wert && e.wert.d && _pdfAnhangIstName(e.wert.d.Type, /^Catalog$/)) katalog = e.wert.d;
  }
  return katalog;
}
function _pdfAnhangVerschluesselt(t, objekte) {
  const anhang = /trailer[\0\t\n\f\r ]*(?=<<)/g;
  let m;
  while ((m = anhang.exec(t))) {
    try { const [w] = _pdfAnhangWert(t, anhang.lastIndex, 0); if (w && w.d && w.d.Encrypt) return true; } catch (e) { /* nächster */ }
  }
  for (const e of objekte.values()) if (e.wert && e.wert.d && _pdfAnhangIstName(e.wert.d.Type, /^XRef$/) && e.wert.d.Encrypt) return true;
  return false;
}
// Die Dateibeschreibungen in fester Reihenfolge: /AF am Katalog, dann der Namensbaum, dann jede weitere /Filespec mit /EF.
function _pdfAnhangBeschreibungen(objekte, katalog) {
  const liste = [];
  const gesehen = new Set();
  const aufnehmen = (v, schluessel) => {
    const spec = _pdfAnhangDict(objekte, v);
    const ef = spec ? _pdfAnhangDict(objekte, spec.EF) : null;
    const strom = ef ? (ef.UF || ef.F) : null;
    if (!strom || typeof strom.r !== 'number' || gesehen.has(strom.r)) return;
    gesehen.add(strom.r);
    liste.push({ spec, strom: strom.r, schluessel: schluessel || null });
  };
  if (katalog) {
    const af = _pdfAnhangAufloesen(objekte, katalog.AF);
    if (Array.isArray(af)) for (const v of af) aufnehmen(v);
    const namen = _pdfAnhangDict(objekte, katalog.Names);
    const besucht = new Set();
    const baum = (v, tiefe) => {
      if (tiefe > _PDF_ANHANG_TIEFE) return;
      if (v && typeof v.r === 'number') { if (besucht.has(v.r)) return; besucht.add(v.r); }
      const knoten = _pdfAnhangDict(objekte, v);
      if (!knoten) return;
      const paare = _pdfAnhangAufloesen(objekte, knoten.Names);
      if (Array.isArray(paare)) for (let i = 0; i + 1 < paare.length; i += 2) aufnehmen(paare[i + 1], _pdfAnhangText(_pdfAnhangAufloesen(objekte, paare[i])));
      const kinder = _pdfAnhangAufloesen(objekte, knoten.Kids);
      if (Array.isArray(kinder)) for (const k of kinder) baum(k, tiefe + 1);
    };
    if (namen) baum(namen.EmbeddedFiles, 0);
  }
  const nummern = [...objekte.keys()].sort((a, b) => a - b);
  for (const nr of nummern) {
    const w = objekte.get(nr).wert;
    if (w && w.d && w.d.EF && (w.d.Type == null || _pdfAnhangIstName(w.d.Type, /^Filespec$/))) aufnehmen({ r: nr });   // /Type ist bei /Filespec freiwillig
  }
  return liste;
}
async function pdfAnhaengeLesen(eingang, grenzen) {
  try {
    const grenze = _pdfAnhangGrenzen(grenzen);
    const u8 = _pdfAnhangBytes(eingang);
    if (!u8) return _pdfAnhangErgebnis([], 'kein-pdf');
    if (_pdfAnhangZuGross(u8.length, EINGANG_DATEI_MAX_BYTES)) return _pdfAnhangErgebnis([], 'eingang-zu-gross');
    const t = _pdfAnhangAlsText(u8);
    if (!/%PDF-\d/.test(t.slice(0, 1024))) return _pdfAnhangErgebnis([], 'kein-pdf');
    const objekte = _pdfAnhangObjekteSammeln(t);
    if (!objekte.size) return _pdfAnhangErgebnis([], 'struktur-unlesbar');
    if (_pdfAnhangVerschluesselt(t, objekte)) return _pdfAnhangErgebnis([], 'pdf-verschluesselt');
    const budget = { rest: grenze.bytes, grund: null };
    await _pdfAnhangObjektstroemeLesen(t, objekte, budget);
    const katalog = _pdfAnhangKatalog(t, objekte);
    if (!katalog) return _pdfAnhangErgebnis([], 'struktur-unlesbar');   // abgeschnitten oder kein Dokument: nichts aus Resten
    const beschreibungen = _pdfAnhangBeschreibungen(objekte, katalog);
    if (beschreibungen.length > grenze.anzahl) return _pdfAnhangErgebnis([], 'zu-viele-anhaenge');
    let grund = budget.grund;
    let summe = 0;
    const liste = [];
    for (const b of beschreibungen) {
      const eintrag = objekte.get(b.strom);
      const r = (eintrag && eintrag.strom >= 0) ? await _pdfAnhangStromDaten(t, objekte, eintrag, grenze.bytes - summe) : { grund: 'anhang-unlesbar' };   // nur das, was von der Summe noch frei ist
      if (r.bytes && _pdfAnhangZuGross(summe + r.bytes.length, grenze.bytes)) r.grund = 'anhang-zu-gross';
      if (r.grund) { grund = grund || r.grund; continue; }
      summe += r.bytes.length;
      const subtype = _pdfAnhangAufloesen(objekte, eintrag.wert.d.Subtype);
      const beziehung = _pdfAnhangAufloesen(objekte, b.spec.AFRelationship);
      liste.push({
        dateiname: _pdfAnhangText(_pdfAnhangAufloesen(objekte, b.spec.UF)) || _pdfAnhangText(_pdfAnhangAufloesen(objekte, b.spec.F)) || b.schluessel,
        subtype: subtype && typeof subtype.n === 'string' ? subtype.n : null,
        beziehung: beziehung && typeof beziehung.n === 'string' ? beziehung.n : null,
        bytes: r.bytes,
      });
    }
    return _pdfAnhangErgebnis(liste, grund);
  } catch (e) {
    return _pdfAnhangErgebnis([], 'struktur-unlesbar');
  }
}
/* ══ ENDE PDF-ANHANG-LESER-BLOCK ══ */

/* ── PDF/A für jede Ausgabe: OutputIntent und XMP (01.10.2026, Report-before-Build PDF-Upload-Fassung) ──────────────
   veraPDF 1.30.1 maß an den echten Kern-PDFs (tools/kern-pdfs-erzeugen.mjs) genau zwei Lücken zu PDF/A: Klausel 6.2.4.3
   (geräteabhängige Farbe ohne Ausgabe-Intent) und 6.6.2.1 (keine XMP-Metadaten). Die Schriften sind eingebettet (die Produktschrift, s. _pdfSchriftPruefungInstallieren).
   Diese Funktion schließt beide über dieselben jsPDF-Erweiterungspunkte wie _pdfAnhangEinbetten, ohne die fremde Zeile
   anzufassen. Welcher Teil, entscheidet die Ausgabe selbst: trägt das doc eine eingebettete Datei (doc.__vdAnhaenge),
   ist es PDF/A-3b, sonst PDF/A-2b — die Fassung zum Hochladen (ERVB 2025: „kein eingebundenes Objekt“; Landesarchiv BW:
   PDF/A-2b ja, PDF/A-3 nein). Geprüft von tests/verapdf-lauf.test.js (Flavour 3b und 2b).

   Das XMP entsteht erst bei der Ausgabe (postPutResources) aus denselben Werten, die jsPDF ins Info-Dictionary schreibt
   (Producer, Titel, Erstellungsdatum) — PDF/A verlangt, dass beide übereinstimmen (Klausel 6.6.2.3.1).

   Farbprofil: sRGB2014.icc des International Color Consortium, unverändert (sha256 384b832d…5c6e0a, Manifest
   tools/standards-artefakte.json › icc-srgb2014). Lizenz laut ICC: „may be copied, distributed, embedded, made, used, and
   sold without restriction“ (registry.color.org/profile-library, Abschnitt Licensing); die Copyright-Kennung bleibt im Profil. */
/* PDF-ICC-B64:BEGIN */
const _PDF_ICC_SRGB2014_B64 = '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';
/* PDF-ICC-B64:END */
// PDF-Datum (D:JJJJMMTTHHmmSS, optional Zone +HH'mm' oder Z) → XMP-Datum (ISO 8601).
function _pdfDatumAlsXmp(pdfDatum) {
  const m = /^D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:([+-])(\d{2})'?(\d{2})'?|Z)?/.exec(String(pdfDatum || ''));
  if (!m) return null;
  const zone = m[7] ? m[7] + m[8] + ':' + m[9] : 'Z';
  return m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + m[6] + zone;
}
/* XML 1.0 erlaubt von den Steuerzeichen nur Tab, Zeilenvorschub und Wagenrücklauf, dazu weder U+FFFE, U+FFFF noch ein einzelnes
   Surrogat (Abschnitt 2.2, Char). Ein Titel mit U+0001 oder U+000B machte das XMP ungültig; herausgenommen wird vor dem Schreiben, für XMP und Info-Wörterbuch gleich
   (PDF/A Klausel 6.6.2.3: beide stimmen überein). */
function _xmlSteuerzeichenEntfernen(text) {
  return String(text == null ? '' : text)
    // Ein gültiges Surrogatpaar wird zuerst als Ganzes erkannt und bleibt; ohne Lookbehind, damit ältere Browser das Skript starten.
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\uD800-\uDFFF]/g, (z) => (z.length === 2 ? z : ''));
}
function _xmlEscape(text) {
  return String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
/* REIN/testbar: das XMP-Paket für einen Teil (2 oder 3) und die Info-Werte, die jsPDF schreibt.
   PDF- und XMP-Syntax wird aus Teilen ohne Leerzeichen zusammengesetzt (_pdfSyntax): sie trägt keinen Satz, und der
   Gerüst-Wächter zählt jede Zeichenkette mit Leerzeichen und Wort als Satz. */
const _pdfSyntax = (...teile) => teile.join(' ');
function pdfArchivXmp(teil, info) {
  const i = info || {};
  const zeilen = ['<pdfaid:part>' + _xmlEscape(teil) + '</pdfaid:part>', '<pdfaid:conformance>B</pdfaid:conformance>',
    '<pdf:Producer>' + _xmlEscape(i.producer) + '</pdf:Producer>'];
  const erstellt = _pdfDatumAlsXmp(i.creationDate);
  if (erstellt) zeilen.push('<xmp:CreateDate>' + _xmlEscape(erstellt) + '</xmp:CreateDate>');
  if (i.title) zeilen.push('<dc:title><rdf:Alt>' + _pdfSyntax('<rdf:li', 'xml:lang="x-default">') + _xmlEscape(i.title) + '</rdf:li></rdf:Alt></dc:title>');
  if (i.author) zeilen.push('<dc:creator><rdf:Seq><rdf:li>' + _xmlEscape(i.author) + '</rdf:li></rdf:Seq></dc:creator>');
  if (i.subject) zeilen.push('<dc:description><rdf:Alt>' + _pdfSyntax('<rdf:li', 'xml:lang="x-default">') + _xmlEscape(i.subject) + '</rdf:li></rdf:Alt></dc:description>');
  if (i.keywords) zeilen.push('<pdf:Keywords>' + _xmlEscape(i.keywords) + '</pdf:Keywords>');
  if (i.creator) zeilen.push('<xmp:CreatorTool>' + _xmlEscape(i.creator) + '</xmp:CreatorTool>');
  return _pdfSyntax('<?xpacket', 'begin="\ufeff"', 'id="W5M0MpCehiHzreSzNTczkc9d"?>')
    + _pdfSyntax('<x:xmpmeta', 'xmlns:x="adobe:ns:meta/">') + _pdfSyntax('<rdf:RDF', 'xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">')
    + _pdfSyntax('<rdf:Description', 'rdf:about=""', 'xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"', 'xmlns:pdf="http://ns.adobe.com/pdf/1.3/"',
      'xmlns:xmp="http://ns.adobe.com/xap/1.0/"', 'xmlns:dc="http://purl.org/dc/elements/1.1/">')
    + zeilen.join('') + '</rdf:Description></rdf:RDF></x:xmpmeta>' + _pdfSyntax('<?xpacket', 'end="w"?>');
}
function _pdfArchivfassungInstallieren(doc) {
  if (!doc || !doc.internal || !doc.internal.events || doc.__vdArchiv) return;
  const archiv = doc.__vdArchiv = { teil: null, metadataObjId: null, iccObjId: null };
  const strom = (kopf, inhalt) => {
    doc.internal.out(_pdfSyntax('<<', ...kopf, '/Length', String(inhalt.length), '>>'));
    doc.internal.out('stream'); doc.internal.out(inhalt); doc.internal.out('endstream'); doc.internal.out('endobj');
  };
  doc.internal.events.subscribe('postPutResources', () => {
    archiv.teil = doc.__vdAnhaenge && doc.__vdAnhaenge.length ? 3 : 2;
    archiv.iccObjId = doc.internal.newObject();
    strom(['/N', '3'], atob(_PDF_ICC_SRGB2014_B64));
    // jsPDF 2.x legt getDocumentProperty nur unter __private__ ab; ein Aufruf am Dokument warf und ließ das XMP ohne
    // Titel, Autor und Creator (Info hatte sie trotzdem).
    const eigenschaft = (n) => { try { return (doc.__private__ || doc).getDocumentProperty(n) || ''; } catch (_) { return ''; } };
    // Vor putInfo: der bereinigte Wert geht ins Info-Wörterbuch und ins XMP, beide lesen dieselbe Eigenschaft.
    for (const n of ['title', 'author', 'subject', 'keywords', 'creator']) {
      const w = eigenschaft(n), sauber = _xmlSteuerzeichenEntfernen(w);
      if (sauber !== w) { try { doc.setDocumentProperties({ [n]: sauber || ' ' }); } catch (_) { /* jsPDF ohne Properties */ } }
    }
    // Merkmal „von Vivodepot erzeugt“ (Zusage an den ISiK-Export, 01.10.2026): Info /Creator und xmp:CreatorTool
    // tragen vivodepot-kern/<Fassung>, sofern kein Creator gesetzt ist. postPutResources läuft vor putInfo, also
    // schreibt jsPDF denselben Wert in das Info-Wörterbuch, den das XMP spiegelt (veraPDF Klausel 6.6.2.3).
    if (!eigenschaft('creator')) { try { doc.setDocumentProperties({ creator: 'vivodepot-kern/' + SCHALEN_STAND }); } catch (_) { /* jsPDF ohne Properties */ } }
    const jsPdfVersion = (typeof window !== 'undefined' && window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.version) || '';
    const xmp = _pdfUtf8AlsBinaerstring(pdfArchivXmp(archiv.teil, {
      producer: _pdfSyntax('jsPDF', jsPdfVersion), creationDate: doc.getCreationDate(), title: eigenschaft('title'),
      author: eigenschaft('author'), subject: eigenschaft('subject'), keywords: eigenschaft('keywords'), creator: eigenschaft('creator'),
    }));
    archiv.metadataObjId = doc.internal.newObject();
    strom(['/Type', '/Metadata', '/Subtype', '/XML'], xmp);
  });
  doc.internal.events.subscribe('putCatalog', () => {
    if (archiv.metadataObjId == null) return;   // Ereignis-Reihenfolge verletzt — nichts Falsches ausgeben
    const bedingung = _pdfSyntax('(sRGB', 'IEC61966-2.1)');
    doc.internal.out(_pdfSyntax('/Metadata', String(archiv.metadataObjId), '0', 'R'));
    doc.internal.out(_pdfSyntax('/OutputIntents', '[', '<<', '/Type', '/OutputIntent', '/S', '/GTS_PDFA1', '/OutputConditionIdentifier', bedingung,
      '/Info', bedingung, '/DestOutputProfile', String(archiv.iccObjId), '0', 'R', '>>', ']'));
  });
}

/* Einbettung im Standard (30.11.2026, „Einbettseite nur mit dem Registry-Standardformat je Bereich“; „EINBETTUNG, LÜCKEN
   VERTEILT“ (1)): je Bereich die Datei, die sein Datei-Weg ausgibt — der erste Standard, den sein Herausgabe-Dialog anbietet
   (_herausgabeFormateFuerBereich) und der ohne weiteren Schritt der Person entsteht. Wo kein Standard eingetragen ist oder keiner ohne
   diesen Schritt entsteht, ist der RÜCKFALL DER REGISTRY der Datensatz des Bereichs (bereichDatensatz: dieselbe Hülle wie Anlass und
   Zusammenstellung, `vivodepot-anlass@1`, mit Herkunft; dieselbe Auswahl und Freigabe; kein Vollexport, U2-ADR-508). Ein Format mit
   eigener Frage (Antrag, Anhang, Vorprüfung) oder eigenem Tor (Eigenschaft `eigenesTor` am Format-Eintrag) und ein Credential ohne Angaben geben
   hier keine Datei. Gebaut wird synchron, solange die Auswahl der Übersicht gilt (exportAuswahlEphemerAnwenden stellt sie im finally
   zurück); signiert wird danach. Kommt später ein Standard für einen Bereich, ersetzt ihn ein Modul-Eintrag, ohne Eingriff hier.
   Probe: tests/pdf-einbettung-standard-bereich.test.js. */
/* Neben dem Datensatz geht ein Format mit `einbettenWennTorOffen` mit, wenn sein Tor offen ist (der Erzeuger gibt Bündel statt
   null); je Bündel eine Datei wie auf seinem Datei-Weg. Ein Format mit `ohneAuswahl` (ICS) geht nie mit (U2-ADR-118). */
function bereichDatensatz(sektorId, optionen) {
  const s = _sektorAusKatalog(sektorId);
  if (!s) return null;
  const eintraege = bereichFelder(sektorId).filter((f) => f && typeof f.id === 'string')
    .map((f) => ({ block: '', quelle: sektorId, feld: f.id, abgeleitet: false, kennung: kennungAusSelektor(sektorId, f.id) }));
  // Die Personenliste reist im Datensatz des Bereichs mit, mit derselben Auswahl wie auf den Seiten.
  const personen = bereichRolle(sektorId, 'personenListe');
  if (_personenFuerDatensatz(sektorId, !!(optionen && optionen.sensibel)).length) {
    eintraege.push({ block: '', quelle: sektorId, feld: personen, abgeleitet: false, kennung: kennungAusSelektor(sektorId, personen) });
  }
  const ds = _datensatzAusEintraegen(eintraege, { id: 'bereich:' + sektorId, titel: anzeigeName(s.label, STRINGS.anzeigeSammelBereich) }, optionen);
  return (ds && Array.isArray(ds.felder) && ds.felder.length) ? ds : null;
}
function _bereichAusgabeRoh(sektorId, opt) {
  const o = Object.assign({}, opt || {}, { _ausgabeWahl: undefined, _anhang: undefined });
  for (const ex of _herausgabeFormateFuerBereich(sektorId)) {
    const def = exportFormatFuerId(ex.format);
    if (!def || def.ohneAuswahl || def.sektor !== sektorId || def.eigenesTor || !_exportFormatImProdukt(def)) continue;
    if (def.vorpruefung || (def.anhaenge && def.anhaenge.length) || (def.antragsfragen && def.antragsfragen.length) || (def.uebergabeFelder && def.uebergabeFelder.length) || (def.leerFelder && def.leerFelder.length)) continue;
    let r = null;
    try { r = def.baue(Object.assign({}, o)); } catch (_) { r = null; }
    if (r == null || _credentialOhneClaims(r)) continue;
    return { def, roh: r };
  }
  const ds = bereichDatensatz(sektorId, o);
  return ds ? { datensatz: ds, sektorId } : null;
}
function _bereichZusatzRoh(sektorId, opt) {
  const o = Object.assign({}, opt || {}, { _ausgabeWahl: undefined, _anhang: undefined });
  const raus = [];
  for (const ex of _herausgabeFormateFuerBereich(sektorId)) {
    const def = exportFormatFuerId(ex.format);
    if (!def || !def.einbettenWennTorOffen || def.ohneAuswahl || def.sektor !== sektorId || !_exportFormatImProdukt(def)) continue;
    let r = null;
    try { r = def.baue(Object.assign({}, o)); } catch (_) { r = null; }
    if (r == null) continue;   // Tor geschlossen
    (Array.isArray(r) ? r : [r]).forEach((roh, i, alle) => raus.push({ def, roh, nr: alle.length > 1 ? i + 1 : 0 }));
  }
  return raus;
}
function _bereichDatensatzZweiteDatei(sektorId, opt) {
  const ds = bereichDatensatz(sektorId, Object.assign({}, opt || {}, { _ausgabeWahl: undefined, _anhang: undefined }));
  return ds ? { datensatz: ds, sektorId } : null;
}
function _bereicheAusgabeRoh(sektorIds, opt) {
  const raus = [];
  for (const id of sektorIds) {
    const r = _bereichAusgabeRoh(id, opt);
    if (r) raus.push(r);
    // Ist die erste Datei die im Standard, folgt als zweite der Datensatz des Bereichs (eigenes Format, ein Leser): er trägt jeden Wert
    // der Seiten, auch jede Listenzeile, die der Standard nicht fasst. Nie das Zeichen-Modell. Probe [Anhang vollständig].
    if (r && r.def) {
      const ds = _bereichDatensatzZweiteDatei(id, opt);
      if (ds) raus.push(ds);
    }
    for (const z of _bereichZusatzRoh(id, opt)) raus.push(z);
  }
  return raus;
}
async function _bereichDateienEinbetten(doc, roh, meta) {
  const dateien = [];
  // Der Fuß jeder Seite (wer, wann) steht oben im Datensatz, wie in der Datenfassung des Modells; eine Datei im Standard bleibt byte-gleich.
  const fuss = _pdfFussAngaben(meta);
  for (const x of roh) {
    try {
      if (x.datensatz) {
        const s = _sektorAusKatalog(x.sektorId);
        const safe = (String(anzeigeName(s && s.label, STRINGS.anzeigeSammelBereich)).replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '')) || STRINGS.anzeigeSammelBereich;   // ohne Bezeichnung der Sammelname, nie die Kennung
        dateien.push({ inhalt: fuss ? Object.assign({}, fuss, x.datensatz) : x.datensatz, name: _dateiNamePraefix() + '_' + safe + '.json', mime: 'application/json' });
        continue;
      }
      const aus = await formatAusgabeErzeugen(x.def, x.roh);
      const endung = aus.endung;   // formatAusgabeErzeugen setzt die Endung immer; sie wird nur angehängt, sie entscheidet nichts
      const name = x.def.dateibasis ? exportDateiname(x.def, endung)
        : _dateiNamePraefix() + '_' + x.def.id + (x.nr ? '_' + x.nr : '') + '.' + endung;
      if (aus && aus.inhalt != null) dateien.push({ inhalt: aus.inhalt, name, mime: aus.mime });
    } catch (_) { /* ohne Datei dieses Bereichs, wie sein Datei-Weg */ }
  }
  if (!dateien.length) return false;
  doc.__vdDatenfassungInstalliert = true;
  for (const d of dateien) _pdfAnhangEinbetten(doc, ArrayBuffer.isView(d.inhalt) ? d.inhalt : formatSerialisieren(d.inhalt), d.name, pdfAnhangBeziehung(), null, d.mime);
  return true;
}

// Auslöser: Gesamt-PDF herunterladen. jsPDF ist der inline 3. Skript-Block (immer vorhanden im
// Browser); fehlt es (Headless/Test), gibt es einen sauberen Hinweis. Die Ausgabe läuft über
// dateiAusgeben (Share/Download); im Vorschau-Modus gatet diese zentral zum Anlege-Schritt.
function flowVollDepotPdf(optionen) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    if (ui && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info'); return;
  }
  const bauen = (opt, zweckVorgabe) => {
    const modell = vollDepotModell(opt);
    const meta = vollDepotPdfMeta(opt && opt.anker);
    // Zug 1 (s. o.): nur gesetzt, wenn der Herausgabe-Dialog tatsächlich lief (nicht bei
    // Direktaufruf/Test) — undefined bleibt undefined, kein erfundener Vermerk.
    if (opt && typeof opt._zurueckgehaltenAnzahl === 'number') meta.zurueckgehaltenAnzahl = _pdfFehlendeAnzahl(opt, modell);
    const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
    doc.setProperties({ title: String(meta.anlass || _markeName()) });   // Dokumenttitel (18.09.2026)
    _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
    _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
    drawFlowSheet(doc, 'depot', modell, meta);
    const standardRoh = _bereicheAusgabeRoh(bereicheAlle().map((s) => s.id), opt);   // jetzt, solange die Auswahl gilt
    _pdfSchriftDeckungPruefenUndFortfahren(doc, () => {
      _bereichDateienEinbetten(doc, standardRoh, meta).then((mitDatei) => {
        // Ein leeres Depot gibt keine Bereichsdatei; dann trägt das PDF die Datenfassung des Modells wie bisher.
        if (!mitDatei) pdfDatenfassungEinbetten(doc, modell, _dateiNamePraefix() + '_' + _dateinameWort('dateinameAlleDaten') + '_' + meta.datum.replace(/\./g, '') + '.json', undefined, meta);
        return pdfAusgabeBlob(doc, zweckVorgabe);
      }).then((blob) => (blob ? dateiAusgeben(blob, _dateiNamePraefix() + '_' + _dateinameWort('dateinameAlleDaten') + '_' + meta.datum.replace(/\./g, '') + '.pdf', 'application/pdf') : 'abgebrochen')).then((weg) => {
        if (weg !== 'abgebrochen' && weg !== 'vorschau' && ui && ui.toast) ui.toast(STRINGS.exportGesamtPdfFertig, 'ok');
      });
    });
  };
  // Transparenz: vor dem Ausgeben die „Das wird herausgegeben"-Übersicht (sensibel zurückgehalten,
  // Opt-in). Wird `optionen` direkt übergeben (Test/Direktaufruf), überspringen wir beide Dialoge;
  // die Einbetten-Frage beantwortet dann `optionen.zweck`; ohne ihn stellt pdfAusgabeBlob sie (30.11.2026).
  if (optionen !== undefined) { bauen(optionen, optionen && optionen.zweck); return; }
  mitVertretungsFrage((anker) => flowExportUebersicht({ sektorId: null, titel: STRINGS.exportGesamtPdfTitel,
    aufFortfahren: anker ? (opt, zweck) => bauen(Object.assign({}, opt, { anker }), zweck) : bauen }));
}

/* ════════════════════════════════════════════════════════════════════════
   Export-Durchgang — „Das wird herausgegeben"-Übersicht (Transparenz) + Pro-Bereich-Export
   ────────────────────────────────────────────────────────────────────────
   die Regeln: (1) vor JEDEM Export sieht die Nutzerin transparent, was rausgeht;
   als sensibel markierte Felder werden standardmäßig ZURÜCKGEHALTEN (Opt-in „auch sensible
   einschließen"). (2) Jeder Bereich ist als PDF, maschinenlesbar UND QR herausgebbar.
   Die Notfall-Karte/QR (Akut-Allowlist) bleibt davon GETRENNT (eigene Logik, eigener Pfad).
   ════════════════════════════════════════════════════════════════════════ */

/* Felder ohne Ziel in einem Format („Topf B“, U2-ADR-241 Nachtrag 22.12.2026): abgeleitet, nicht aufgezählt. Ein Format trägt ein
   Feld seines Bereichs nicht, wenn seine Mapping-Tabelle es nicht abbildet und der Baustein es nicht neben der Tabelle mitträgt. Ein
   neues Feld im Template steht damit von selbst als „nicht enthalten“ in der Übersicht, bis die Tabelle es abbildet. Beides sagt der
   Eintrag des Formats, also sein Format-Modul: `feldTabelle` die Zuordnung, aus der sein Baustein schreibt (`xoev-verwaltung` und `fim-json` aus derselben),
   `danebenGetragen`, was er daneben mitträgt; bei der Identität geht der zweite Familienname in family_name, die Anschrift aus ihren
   Teilen in address (U2-ADR-467). Listen gelten nicht als Lücke (W-10). Die Grenze gilt dem Format: PDF, Voll-Export und andere
   Formate führen das Feld weiter. Ein Format ohne `feldTabelle` trägt alles. Wächter: tests/export-topf-b-gleich-w10.test.js. */

/* B23 (31.10.2026): DIE EINE Zuordnung „dieses Format trägt dieses Feld nicht" (Topf B). Die Übersicht nach der Formatwahl
   (`exportUebersichtModell`, `flowExportUebersicht`) und die Folgen vor der Wahl (`herausgabeFormatTraegt`) lesen sie von hier;
   Wächter: tests/herausgabe-formatfolgen.test.js. */
function _formatTraegtFeldNicht(formatId, feldId) {
  const eintrag = formatId ? _eigenerWert(EXPORT_FORMAT_BY_ID, formatId) : null;
  if (_carriesPeople(eintrag)) return !String(feldId).startsWith(PERSON_AUSWAHL_PRAEFIX);   // only the list of people, no field of the area
  const istDokument = String(feldId).startsWith(DOKUMENT_AUSWAHL_PRAEFIX), traegtTermine = _carriesDueDates(eintrag);
  if (istDokument || traegtTermine) return !!formatId && !(istDokument && traegtTermine);   // the PDF names no format and carries the documents
  if (!eintrag || !eintrag.feldTabelle || _listenSelektorZerlegen(feldId)) return false;
  const f = feldDefFuer(eintrag.sektor, feldId);
  if (!f || f.typ === 'liste') return false;
  return !formatZuordnung(eintrag.feldTabelle).some((m) => m.feld === feldId) && !(eintrag.danebenGetragen || []).includes(feldId);
}
/* B23 (31.10.2026): was ein Format von einem Bereich trägt und was nicht — alle Felder des Bereichs, jedes in genau einer Liste
   (Beschriftungen). Reine Funktion über den Katalog; die Oberfläche vor der Formatwahl liest sie. */
function herausgabeFormatTraegt(sektorId, formatId) {
  const traegt = [], nicht = [];
  const s = _sektorAusKatalog(sektorId);
  if (!s) return { traegt, nicht };
  for (const sek of (s.sektionen || [])) {
    for (const f of (sek.felder || [])) {
      (_formatTraegtFeldNicht(formatId, f.id) ? nicht : traegt).push(f.label);
    }
  }
  return { traegt, nicht };
}

// Reines Modell der Export-Übersicht: welche ausgefüllten Felder sind enthalten, welche werden
// (als sensibel markiert) zurückgehalten. sektorId === null → das ganze Depot; sonst ein Bereich.
// formatId (optional) markiert Topf-B-Felder dieses Formats zusätzlich als formatOhneZiel — nur
// gesetzt, wenn ein konkretes Zielformat (flowFormatExport) den Dialog öffnet, nicht bei PDF/
// Voll-Export (dort gilt keine Format-Grenze). Read-only über die bestehenden Datenpfade.
// Sektor-Reihenfolge = Katalog.
// Vermerkt am Übersichts-Eintrag die Beschriftungen der Unterfelder, die zurückbleiben, wenn er mitgeht (für die Person),
// und ihren Namen für den Kasten „Nicht mitgeschickt“, einmal mit der Liste davor (unterfelderMitListeName).
function _unterfelderZurueckVermerken(eintrag, unterfelder, listenDef) {
  if (!unterfelder.length) return;
  eintrag.zurueckUnterfelder = unterfelder.map(feldAusgabeBeschriftung);
  eintrag.zurueckUnterfelderName = unterfelderMitListeName(listenDef, unterfelder);
  // Für den Kasten einer Übersicht, die einzelne Unterfelder selbst zum Anhaken anbietet (Kennungs-Weg, etwa KBV-PKA): ohne diese.
  eintrag.zurueckUnterfelderOhne = (angeboten) => {
    const rest = unterfelder.filter((u) => !angeboten.has(u.id));
    return { anzahl: rest.length, name: rest.length ? unterfelderMitListeName(listenDef, rest) : '' };
  };
  eintrag.teilweiseZurueckgehalten = true;
}
