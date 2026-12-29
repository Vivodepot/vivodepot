
/* ── QR-Export (Teil 3.3) — Notfall-Kern für die Papier-Karte ───────────────
   Eine knappe ALLOWLIST akuter, nicht-sensibler Felder wird als kompakter, MENSCHEN-
   LESBARER Text in einen QR-Code geschrieben (zum Ausdrucken für die Brieftasche).
   Read-only über die Datenpfade; keine Codes, kein „Bundle". Die Datenschicht
   (cardModel/-Text) ist rein und testbar; das eigentliche Zeichnen nutzt die
   inline qrcode-generator-Bibliothek (Teil 3.2) und ist — wie der PDF-Pfad — im
   Headless/Test-Harness sauber abgesichert (kein Wurf, wenn die Bibliothek fehlt). */
/* Die Erlaubnisliste der Karte (CARD_FIELDS) kommt aus dem Modul card-fields. Je Eintrag Bereich und Feld, dazu Bedingungen
   (`nurWenn`, `nurMit`, `nurMitListe`, `nur`, `maxZeichen`), `gruppe` und `rang` (Reihenfolge der Anzeige), `pflicht` (steht auch leer auf der
   Karte) und `rolle` (was die Kartenmechanik mit der Angabe tut: name, geburtsdatum, blutgruppe, call, place, proxy).
   Ohne Module trägt die Karte nur die Notfallkontakte: Feld und Schalter aus der Rolle `notfallKontakte` des Bereichs ab Werk, und nur, wenn
   genau ein Bereich ab Werk sie trägt. Ein Bereich aus einem Depot bestimmt nie, was auf der Karte steht. */
function _minimalCardPlace() {
  const treffer = [];
  for (const m of AB_WERK_BEREICH_QUELLEN) {
    for (const [sektor, b] of Object.entries((m && m.bereiche) || {})) {
      const r = b && b.rollen && _eigenerWert(b.rollen, _CARD.role);
      if (r && typeof r.feld === 'string' && r.feld && typeof r.schalter === 'string' && r.schalter) treffer.push({ sektor, feld: r.feld, schalter: r.schalter });
    }
  }
  return treffer.length === 1 ? treffer[0] : null;
}
function _cardFields() {
  if (CARD_COMPLETE) return CARD_FIELDS;
  const ort = _minimalCardPlace();
  return ort ? [{ sektor: ort.sektor, feld: ort.feld, gruppe: 'kopf', rang: 0, rolle: 'call' }] : [];
}
function _cardEntry(feld) { return _cardFields().find((e) => e.feld === feld) || null; }
function _cardRole(feld) { const e = _cardEntry(feld); return (e && e.rolle) || ''; }
function _cardEntryWithRole(rolle) { return _cardFields().find((e) => e.rolle === rolle) || null; }
/* U-7 Notfall nach Dummy (16.11.2026, Schema 101): „Was auf der Karte steht“ — die Schalter, die die Person wählt (Modul
   card-switches). Jeder nennt die Felder der Erlaubnisliste, die er an- oder abschaltet; alle anderen bleiben. Die Auswahl steht im
   Depot unter dem Schlüssel des Moduls card (CARD_STORE), Eintrag `auswahl` ({ <id>: true|false }). Fehlt sie oder ein Schalter darin, gilt „an“: das ist der Kartenumfang vor
   Schema 101, ein älteres Depot verliert nichts. Ein neues Depot trägt die Vorgabe (Modul card-default); `null` heißt, sie steht aus.
   Die Auswahl wirkt in cardModel, also auf Sicht, Karte (PDF), QR (nur Kontakte, U2-ADR-077) und jeden Weg aus dem Modell.
   Probe: tests/notfall-karte-auswahl.test.js. */
function cardChoice(d) {
  const roh = _savedCardChoice(d);
  const a = roh === null ? CARD_DEFAULT : roh;
  const aus = {};
  for (const sch of CARD_SWITCHES) aus[sch.id] = !(a && typeof a === 'object' && a[sch.id] === false);
  return aus;
}
function cardFieldChosen(feld, d) {
  if (!CARD_COMPLETE) {
    // Notkarte: die Wahl der Person gilt weiter, gelesen über den Schalter aus der Rolle.
    const ort = _minimalCardPlace();
    const a = _savedCardChoice(d);
    return CARD_STORE !== '' && !!ort && ort.feld === feld && !(a && typeof a === 'object' && a[ort.schalter] === false);
  }
  const sch = CARD_SWITCHES.find((x) => x.felder.includes(feld));
  return !sch || cardChoice(d)[sch.id];
}
async function switchCardField(id, an) {
  if (!data) return;
  if (!CARD_SWITCHES.some((x) => x.id === id)) throw new RangeError(String(id));
  if (!data[CARD_STORE] || typeof data[CARD_STORE] !== 'object') data[CARD_STORE] = {};
  data[CARD_STORE].auswahl = Object.assign(cardChoice(data), { [id]: an === true });
  markiereUngespeichert(1);
  await speichernOderFehlschlagMarkieren();
}
// Notfall nur, wo es ihn gibt (23.10.2026, U2-ADR-243 Nachtrag 02.10.): die Notfall-Sicht liest aus den Bereichen ihrer
// Felder (CARD_FIELDS). Ersetzt das Produkt einen davon (Pro ersetzt Gesundheit und Vorsorge durch die
// Firmen-Bereiche, U2-ADR-348), gibt es keinen Navigationspunkt „Notfall“ — abgeleitet aus dem Bereichsersatz des Produkts,
// nicht aus seinem Namen, ohne Bereichskennung hier; was die Person selbst ausblendet, nimmt den Knopf nicht weg.
// Ersetzt heißt hier (26.10.2026): Der Bereich fehlt UND das Produkt bringt eigene Bereiche mit. Im nackten Gerüst fehlen
// alle Bürger-Bereiche, ohne dass etwas an ihre Stelle tritt; dort bleibt der Notfall erreichbar.
function _cardInProduct() {
  const eigeneBereiche = SEKTOREN.some((s) => !BEREICH_IDS_EINGEBAUT.includes(s.id));
  return !(eigeneBereiche && _cardFields().some((f) => _BEREICH_IDS_ERSETZT.includes(f.sektor)));
}

// Reines Daten-Modell des Notfall-Kerns: nur gefüllte Allowlist-Felder, als {label, wert}.
// W-8 Zug 3 (09.08.2026) — PV_ORGANSPENDE_BRUECKE/_organspendeMitBruecke entfallen ERSATZLOS:
// der BMJ-Organspende-Schritt in pvwiz schreibt die Instrument-Zeile seither DIREKT mit
// (wizardSchrittSetzen, :21222 ff.), kein Lese-Raten mehr nötig. pvwiz-Auftrag (10.08.2026),
// Zug 2 — dieselbe Nicht-Migrations-Entscheidung gilt jetzt symmetrisch für JEDEN pv_*-Schritt,
// nicht nur Organspende: `wizardAbschluss()` legt die Zeile inzwischen generisch an (Zug 1), aber
// nur bei einem NEUEN Abschluss. Bestandsdaten aus einem VOR diesem Auftrag abgeschlossenen
// Assistenten (Flachfelder gefüllt, Zeile fehlt) migrieren NICHT rückwirkend (kein Schema-Bump,
// Verwaisungsregel U2-ADR-050) — ein erneutes Durchlaufen (auch ohne Werte zu ändern) legt die
// Zeile nachträglich an, jeder alte Flachfeld-Wert bleibt in jedem Fall vollständig erhalten.
function shortenForCard(wert, max) {
  const s = String(wert);
  if (s.length <= max) return s;
  const schnitt = s.slice(0, max);
  const wortende = schnitt.lastIndexOf(' ');
  return (wortende > max * 0.6 ? schnitt.slice(0, wortende) : schnitt).replace(/[\s,;.:]+$/, '') + ' … ' + _cardText('moreInFile');
}
/* A value as the card gives it, on the screen, on paper and in the files with it: without the columns the person took back, and without a row that has
   nothing left. Finding KARTE-GANZE-LISTE-OHNE-UNTERFELD-RUECKNAHME (26.12.2026). */
function _cardValue(sektorId, feldId, roh) {
  const wert = _wertOhneZurueckgenommene(sektorId, feldId, roh), feld = feldDefFuer(sektorId, feldId);
  return Array.isArray(wert) && feld && feld.typ === 'liste' ? wert.filter((zeile) => feldEingetragen(feld, [zeile])) : wert;
}
function cardModel(forFile = false) {   // `forFile`: the values go into the fields of a file
  const zeilen = [];
  for (const e of _cardFields()) {
    const sek = SEKTOR_BY_ID[e.sektor];
    // U2-ADR-096 §5a: Instrument-Felder ueber den Selektor, IMMER mit `genauEine` — die
    // Klartext-Menge darf nicht mit der Zahl der Instrument-Zeilen wachsen. Keine Ausnahme.
    const sel = _listenSelektorZerlegen(e.feld);
    const feld = feldDefFuer(e.sektor, e.feld);
    const roh = sel
      ? listenUnterfeldRoh(e.sektor, sel.listeId, sel.typWert, sel.unterfeldId, { genauEine: true, nur: e.nur })[0]
      : _cardValue(e.sektor, e.feld, feldRohwert(e.sektor, e.feld));   // M1 Zug 5/Zug 1 — die EINE Auflösung
    if (!feld) continue;
    // U-7: was die Person unter „Was auf der Karte steht“ abgeschaltet hat, steht weder in Sicht noch Karte noch QR.
    if (!cardFieldChosen(e.feld)) continue;
    // RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE: eine zurückgenommene Angabe steht nicht auf der Karte — das Feld, das Unterfeld
    // am Selektor (dort steht die Instrument-Art) oder die ganze Liste, die es trägt.
    if (angabeZurueckgenommen(e.sektor, e.feld) || (sel && angabeZurueckgenommen(e.sektor, sel.listeId))) continue;
    if (!feldEingetragen(feld, roh)) continue;     // leere Felder raus → kompakt
    if (e.nurWenn !== undefined && roh !== e.nurWenn) continue;   // nur dieser Wert gehört auf die Karte
    if (e.nurMit && feldRohwert(e.sektor, e.nurMit.feld) !== e.nurMit.wert) continue;
    // nurMitListe: dieselbe Bedingung für ein Listen-Unterfeld derselben gewählten Zeile (genauEine wählt beide Male dieselbe Zeile).
    if (e.nurMitListe && sel && listenUnterfeldRoh(e.sektor, sel.listeId, sel.typWert, e.nurMitListe.unterfeld, { genauEine: true })[0] !== e.nurMitListe.wert) continue;
    // N2 Zug 3 („Drei Verdrahtungen", 08.08.2026) — `_wertTextMenschlich` löst ein
    // `refMehrfach`-Feld nur über `personName()` auf (Name, sonst nichts). Für Notfallkontakte
    // ist das Telefon der einzige Grund, warum die Zeile überhaupt auf der Karte steht — ohne
    // Nummer ist „Notfallkontakt: Anna Musterfrau" im Ernstfall wertlos. `_verweisExportZeile`
    // (derselbe Anreicherungspfad wie beim docx-Export) trägt Name/Telefon/Adresse und wird hier
    // NUR für Felder mit deklariertem `verweisZweck` angewandt — ein Feld ohne Zweck bekommt
    // weiterhin die reine `_wertTextMenschlich`-Darstellung, kein stiller Verhaltenswechsel
    // für andere CARD_FIELDS-Einträge.
    let wert = _wertTextMenschlich(feld, roh, { data: forFile });   // die Karte ist eine Ausgabe
    if (feld.verweisZweck) {
      const entitaet = feld.entitaet || 'person';
      const angereichert = Array.isArray(roh)
        ? _groupsLike(forFile ? listedAsData : listed)(roh.map((e) => _verweisExportZeile(entitaet, feld.verweisZweck, e)).filter(Boolean))
        : _verweisExportZeile(entitaet, feld.verweisZweck, roh);
      if (angereichert) wert = angereichert;   // leer (z. B. Freitext-Override ohne Register) → bei der Namensdarstellung bleiben
    }
    // Ein Wert, der sich nicht auflösen lässt (etwa ein Code, den die Liste nicht mehr kennt), ist auf der Karte leer: dort gilt nur die
    // eine graue Leerform, nie „nicht hinterlegt“ in Wertfarbe (GL v1014 Runde 1).
    if (wert === STRINGS.leerZustand) continue;
    // Nr. 8 (Wortlaute zur Freigabe, 09.08.2026) — `ort` ist ein GENERISCHES Unterfeld-Label
    // ("Ablageort"), das mehrere Instrumente teilen (Vorsorgevollmacht, Testament, …). Allein auf
    // der Karte stehend fehlt der Bezug. Bei mehreren Instrumenten trägt jede Zeile das Instrument
    // davor: "Patientenverfügung liegt" statt bloß "Ablageort".
    // U2-ADR-438: ein Freitext auf der A6-Karte ist begrenzt; der volle Text steht in der Datei und in der Angehörigen-Sicht.
    if (e.maxZeichen && typeof wert === 'string' && wert.length > e.maxZeichen) wert = shortenForCard(wert, e.maxZeichen);
    const instrumentLabel = (sel && e.rolle === 'place') ? _listenTypLabel(e.sektor, sel.listeId, sel.typWert) : '';
    // D.1 (Rest-Sichten, 26.08.2026) — `sektor`/`feld` (roh aus CARD_FIELDS, wie im
    // Allowlist-Eintrag) hängen HIER dran, damit renderQuickView Verwaltung/Vorgeschichte
    // (kv_art/kv_nummer/hausarzt) von den akuten Feldern trennen kann, ohne die bestehenden
    // {label,wert}-Konsumenten (Karte/QR/Export) zu berühren — sie ignorieren die Zusatzfelder.
    // 01.11.2026 (Nachtrag U2-ADR-497): `label` bleibt die Eingabe-Beschriftung, `ausgabeLabel` ist die kurze für Karte und Sicht (ohne Klammerzusatz).
    const beschriftung = instrumentLabel ? _cardText('kept').replace('{instrument}', instrumentLabel) : feld.label;
    const zeile = { label: beschriftung, ausgabeLabel: instrumentLabel ? beschriftung : feldAusgabeBeschriftung(feld), wert, sektor: e.sektor, feld: e.feld };
    // Zielbild S6: die Karte zeigt jeden Notfallkontakt mit seiner Nummer groß daneben — Name und Nummer aus dem Register, wie im QR
    // (cardContactsQrText). Die Beziehung geht nicht mit (Bürger-Notiz, s. VERWEIS_ZWECKE).
    // Dieselbe Gestalt für die Bevollmächtigten der Behandlungsvollmacht: je Person Name, Adresse und Nummer, soweit der Verweis-Zweck sie freigibt.
    const istKontakt = e.rolle === 'call';
    const personenZeile = istKontakt || e.rolle === 'proxy';
    if (personenZeile && Array.isArray(roh)) {
      zeile.kontakte = roh.map((k) => {
        const p = (k && k.ref && data && Array.isArray(data.menschen)) ? data.menschen.find((m) => m.id === k.ref) : null;
        // Die Adresse geht mit, soweit der Verweis-Zweck sie freigibt — sie steht im Wert der Zeile und gehört auf die Karte.
        const frei = (p && feld.verweisZweck) ? verweisExportFelder(feld.verweisZweck, feld.entitaet || 'person', p) : null;
        const tel = istKontakt ? ((p && p.tel != null) ? String(p.tel).trim() : '') : ((frei && frei.tel) ? String(frei.tel).trim() : '');
        return { name: personName(k) || '', tel, adresse: (frei && frei.adresse) ? String(frei.adresse) : '' };
      }).filter((k) => k.name || k.tel);
    }
    if (!CARD_COMPLETE) {
      // Notkarte: nur Kontakte mit Nummer, ohne Adresse, wie im QR-Code (U2-ADR-077).
      zeile.kontakte = (zeile.kontakte || []).filter((k) => k.tel).map((k) => ({ name: k.name, tel: k.tel, adresse: '' }));
      if (!zeile.kontakte.length) continue;
      const join = forFile ? listedAsData : listed;
      zeile.wert = _groupsLike(join)(zeile.kontakte.map((k) => join([k.name, k.tel].filter(Boolean))));
    }
    zeilen.push(zeile);
  }
  return zeilen;
}

// U2-ADR-077: Der Notfall-QR trägt NUR die Anruf-Ziele (Notfallkontakte), KEIN Gesundheitsdatum.
// Der frühere Klartext-QR (entfernt) trug ALLE CARD_FIELDS als Klartext —
// darunter VIER Art.-9-Felder: Blutgruppe, Allergien, laufende Medikamente, kodierte Diagnosen. Am iPhone
// leckte er an die Websuche (die Kamera hat kein Ziel für Klartext → Google). Eine vCard führt am
// Gerät BELEGT in eine OFFLINE Kontakt-Vorschau. EIN Block (iOS nimmt nur den ersten `BEGIN:VCARD`),
// FN mit Patientenname (Bezug, nicht medizinisch), je Kontakt-mit-Nummer eine item{n}.TEL +
// X-ABLabel:Name. Gesundheit steht ausschließlich als lesbarer Text auf der gedruckten Karte
// (drawCardSheet) + im passwortlosen Cache — NIE im QR. Name/Nummer aus dem Register
// (data.menschen[].tel) über die refMehrfach-Kontakte (health.emergencyContacts); Kontakte OHNE
// Nummer erscheinen nicht im QR (stehen weiter als Name auf der Karte). Leer, wenn kein anrufbarer
// Kontakt hinterlegt ist. VERSION:3.0 + X-ABLabel: am iPhone belegt (Namen sichtbar). X-ABLabel ist
// ein Apple-Herstellerfeld — Android NICHT geprüft (benannte offene Verifikation, s. U2-ADR-077).
/* Die Personen einer Liste im Depot für eine Ausgabe: der Name und nur die Angaben aus `needs`; wem eine davon fehlt, fällt heraus. EINE Stelle für
   QR, vCard-Datei und Patient.contact im Notfall-IPS. Eine Liste, die nicht auf der Erlaubnisliste der Notfallkarte steht, bleibt leer. */
function _releasedPersons(sektor, feld, needs) {
  if (!needs.every((k) => _outgoingPersonFields().includes(k))) return [];
  const kontaktFeld = _cardFields().find((e) => e.sektor === sektor && e.feld === feld);
  const roh = kontaktFeld ? ((data && data.sektoren && data.sektoren[kontaktFeld.sektor]) || {})[kontaktFeld.feld] : null;
  // RUECKNAHME-ANGEHOERIGE-UND-NOTFALLKARTE: zurückgenommene Notfallkontakte gehen auch nicht in den QR (Adresse aus der Allowlist).
  // U-7: hat die Person den Notfallkontakt unter „Was auf der Karte steht“ abgeschaltet, trägt auch der QR-Code keinen.
  const arr = (Array.isArray(roh) && !angabeZurueckgenommen(kontaktFeld.sektor, kontaktFeld.feld) && cardFieldChosen(kontaktFeld.feld)) ? roh : [];
  const kontakte = [];
  for (const e of arr) {
    const p = (e && e.ref && data && Array.isArray(data.menschen)) ? data.menschen.find(m => m.id === e.ref) : null;
    const angaben = needs.map((k) => [k, (_eigenerWert(p || {}, k) != null) ? String(p[k]).trim() : '']);
    if (angaben.some(([, wert]) => !wert)) continue;   // ohne Nummer kein Anruf-Ziel → nicht in den QR
    kontakte.push({ name: personName(e) || '', ...Object.fromEntries(angaben) });
  }
  return kontakte;
}
// Die Notfallkontakte der Karte als { name, tel }, nur mit Telefonnummer.
function cardContacts() {
  const ort = _cardEntryWithRole('call');
  return ort ? _releasedPersons(ort.sektor, ort.feld, ['tel']) : [];
}
/* The lists of persons that the module of the format asks for (`lists`: area, field, required details), each under its key from the module. The
   build refuses a list that is not allowed for the format. Of the owner only the parts of the name go along, where they are released; of a
   person on the list the name and the required details. */
function _releasedLists(format) {
  const own = identitaetOhneZurueckgehaltenenNamen(data), owner = inhaberNameFreigegeben(), angaben = formatAngaben(format), texte = angaben.texte || {};
  const details = _releasedDetails(formatZuordnung(format).filter((z) => _namensfelder().includes(z.feld)), own);
  return Object.freeze(Object.fromEntries(Object.entries(angaben.lists || {}).map(([key, list]) => [key, Object.freeze({
    title: [STRINGS[texte[key]], owner].filter(Boolean).join(' · '),
    details,
    entries: Object.freeze(_releasedPersons(list.sektor, list.feld, list.needs).map((p) => Object.freeze({ details: _releasedDetails(_contactRows(format), p) }))),
  })])));
}
// Text of the QR code (formats/vcard.js); empty without a contact that can be called.
function cardContactsQrText() { return _formatInternalText(_cardWay('qr').function); }

// Auslöser: Notfall-Kern als QR-Code anzeigen (zum Ausdrucken). qrcode-generator ist inline
// (Teil 3.2, weiterer Skript-Block); fehlt sie (Headless/Test), gibt es einen sauberen Hinweis.
function flowCardQr() {
  const text = cardContactsQrText();
  if (!text) { if (ui && ui.toast) ui.toast(STRINGS.exportQrLeer, 'info'); return; }
  if (typeof window === 'undefined' || typeof window.qrcode !== 'function') {
    if (ui && ui.toast) ui.toast(STRINGS.exportQrFehlt, 'info');
    return;
  }
  const qr = window.qrcode(0, 'M');     // Typ 0 = automatische Größe, Fehlerkorrektur-Stufe M
  qr.addData(text);
  qr.make();
  const imgTag = qrBildTag(qr, 'qrCellCard', STRINGS.exportQrTitel);
  ui.modal({
    titel: STRINGS.exportQrTitel,
    koerperHTML: '<div class="qr-box">' + imgTag + '</div>' +
      textElement('p', 'class="einst-hint"', STRINGS.exportQrHinweis),
    primaerLabel: STRINGS.btnSchliessen,
    onPrimaer: (s) => s(),
    ohneAbbrechen: true,
  });
}

/* ── Stufe-1-Sanitäter-Cache: ERSATZLOS ENTFERNT (U2-ADR-078) ───────────────────────
   Früher (ADR-099/109) legte depotSerialisieren aus CARD_FIELDS einen Klartext-
   `notfallCache` neben den Ciphertext und eine passwortlose Tür (`flowNotfallAusDatei`)
   zeigte ihn ohne Passwort. Das leckte vier Art-9-Felder an jeden Datei-Besitzer, ohne
   den Sanitäter am Unfallort je zu erreichen (kein Gerät/keine App/keine IT-Freigabe).
   Streichung: `notfallCacheBauen`, `notfallCacheAusUmschlag`, `flowNotfallAusDatei` und
   die passwortlosen Türen (Welcome + crypto-overlay) sind weg. Der Akut-Fall bleibt
   gedeckt durch die Papier-Karte (ADR-097, unten) und die Bürger-Live-Sicht
   (renderQuickView, live aus `cardModel` hinter dem Passwort). */

/* ── Papier-Karte (Teil 4.2) — PDF über die T3-Export-Schicht (jsPDF) + QR ──────
   Kern-Akut-Daten (gleiche Allowlist) als kleine, druckbare A6-Karte fürs Portemonnaie,
   plus QR-Code (qrcode-generator, falls inline). jsPDF ist bereits inline → die Karte
   funktioniert im Browser; der QR ist optional. Datenebene rein/testbar; das Zeichnen
   ist — wie der Situationsblatt-PDF-Pfad — im Headless-Harness abgesichert. */
function cardMeta() {
  // U2-ADR-277: komponierte bis dahin fest [givenName, familyName, secondLastName] — die einzige
  // Namens-Kompositionsstelle, die U2-ADR-256 nicht erfasst hatte. `identitaetAnzeigename()` achtet
  // `identity.displayFamilyNameFirst` — genau das Dokument, das eine fremde Person unter Druck liest,
  // zeigte den Namen sonst in der falschen Reihenfolge, wenn die Bürgerin das Feld gesetzt hatte.
  const name = inhaberNameFreigegeben();
  return { name, datum: datumAnzeigenAusDate(new Date()) };
}

/* The sheet of the card, from the module `card` (`sheet`): `page` with its `format` for a start without an appearance, the smallest type (`minPt`), the names the appearance has for the type (`sizes`) and colours (`colours`) of the drawing, the names in the footer (`footer`), the description
   of its surfaces (`description`: the module sheet-<name>) and `parts`, name → `form` of the value and what goes in: `text` for a heading or caption,
   `roles` of the fields otherwise. The core holds the forms (SHEET_SURFACES), the floor of the type and the parts of the footer. */
const _CARD_SHEET = _eigenerWert(_CARD, 'sheet') || {};
// Every form exactly once, or the parts are not used: then each form has a part without fields, and every entry stands in the rows.
function _cardSheetParts() {
  const forms = Object.values(SHEET_SURFACES).flatMap((s) => Object.values(s).flat()), given = _CARD_SHEET.parts;
  const named = given && typeof given === 'object' ? Object.values(given).map((p) => p && p.form) : [];
  return named.length === forms.length && forms.every((f) => named.includes(f)) ? given : Object.fromEntries(forms.map((f) => [f, { form: f }]));
}
/* What the card shows, finished: the drawing (_sheetSurfaces) reads nothing else. An empty mandatory entry is marked `leer`; a row with
   `numbers` is drawn as a list with large numbers. What no other part has taken stands in the rows, so no entry is lost. */
function cardSheetModel(zeilen, meta, qrDataUrl) {
  const parts = _cardSheetParts(), taken = new Set();
  const take = (part) => (Array.isArray(part.roles) ? part.roles : []).flatMap((rolle) => zeilen.filter((z) => _cardRole(z.feld) === rolle)).map((z) => { taken.add(z); return z; });
  const nummern = (z) => (z.kontakte && z.kontakte.length ? z.kontakte.map((k) => ({ text: k.name, number: k.tel, below: k.adresse })) : null);
  const text = (part) => _cardText(part.text);
  const value = {
    heading: text, caption: text, image: () => qrDataUrl || null,
    text: (part) => { const names = take(part); return meta.name || names.map((z) => z.wert).join(' '); },
    pairs: (part) => take(part).map((z) => ({ label: cardRowLabel(z), wert: z.wert })),
    numbers: (part) => { const calls = take(part); return calls.length ? { label: cardRowLabel(calls[0]), numbers: calls.flatMap((z) => nummern(z) || _groupsApart(z.wert).map((n) => ({ text: n }))) } : null; },
    // Zuerst die Pflichtangaben in fester Reihenfolge, danach alles Übrige in der Reihenfolge des Modells.
    rows: () => {
      const pflicht = _cardRequiredRows(zeilen);
      return cardRowsInOrder(pflicht.concat(zeilen.filter((z) => !taken.has(z) && !pflicht.some((p) => p.feld === z.feld))))
        .map((z) => ({ label: cardRowLabel(z), gruppe: cardRowGroup(z), wert: z.wert, leer: !!z.leer, numbers: z.leer ? null : nummern(z) }));
    },
  };
  // The rows last: they take what the other parts have left.
  const order = Object.keys(parts).sort((a, b) => (parts[a].form === 'rows') - (parts[b].form === 'rows')), done = {};
  for (const n of order) done[n] = { form: parts[n].form, value: value[parts[n].form](parts[n]) };
  return { parts: Object.fromEntries(Object.keys(parts).map((n) => [n, done[n]])), holder: meta.name,
    texts: { note: _cardText('footerNote'), asOf: (_cardText('asOf') || '{datum}').replace('{datum}', meta.datum), noNumber: _cardText('noNumber'), notEntered: _cardText('notEntered'),
      incomplete: CARD_COMPLETE ? '' : _cardIncompleteText() } };
}
// The card into a jsPDF document (mm, A6).
function drawCardSheet(doc, zeilen, meta, qrDataUrl) {
  _sheetSurfaces(doc, cardSheetModel(zeilen, meta, qrDataUrl), { page: _CARD_SHEET.page, minPt: _CARD_SHEET.minPt, sizes: _CARD_SHEET.sizes, colours: _CARD_SHEET.colours, footer: _CARD_SHEET.footer, description: _eigenerWert(_SHEETS, _CARD_SHEET.description) });
}
/* Die Pflichtangaben der Karte (Zielbild S6, Regel 9) in ihrer Reihenfolge: eingetragen die Zeile aus dem Modell, sonst eine leere
   Zeile mit der Beschriftung des Felds. Eine zurückgenommene Angabe bekommt keine Leerzeile — sie ist nicht „nicht eingetragen“. */
// Welche das sind und in welcher Reihenfolge, sagt das Modul card-fields (`pflicht`, `rang`).
const CARD_REQUIRED = Object.freeze(CARD_FIELDS.filter((e) => e.pflicht === true).sort((a, b) => a.rang - b.rang)
  .map((e) => ({ sektor: e.sektor, feld: e.feld })));
/* Die Reihenfolge der Angaben auf Karte und Bildschirm (01.11.2026): oben, abgesetzt, was im Ernstfall über die Behandlung entscheidet;
   darunter die Angaben zur Verwaltung. Eine Reihenfolge für beide Sichten aus `gruppe` und `rang` des Moduls; die Folge der Einträge selbst
   bleibt die des Modells und der Ausgaben, die darauf bauen. */
// 'kopf', 'kritisch', 'versorgung' oder 'uebrig' (interner Gruppenschlüssel; nicht der alte Bereichsname „verwaltung“)
function cardRowGroup(z) {
  const e = _cardEntry(z.feld);
  return (e && e.gruppe) || 'uebrig';
}
function cardRowRank(z) {
  const e = _cardEntry(z.feld);
  return e && typeof e.rang === 'number' ? e.rang : 99;
}
// Stabil sortiert: die übrigen Angaben behalten ihre Reihenfolge aus dem Modell.
function cardRowsInOrder(zeilen) {
  return zeilen.map((z, i) => [z, i]).sort((a, b) => (cardRowRank(a[0]) - cardRowRank(b[0])) || (a[1] - b[1])).map((x) => x[0]);
}
// Die Beschriftung einer Zeile in Ausgaben: die kurze, sonst die Eingabe-Beschriftung (Zeilen älterer Herkunft tragen nur `label`).
function cardRowLabel(z) {
  return String((z && (z.ausgabeLabel || z.label)) || '');
}
function _cardRequiredRows(zeilen) {
  const aus = [];
  for (const p of CARD_REQUIRED) {
    const z = zeilen.find((x) => x.sektor === p.sektor && x.feld === p.feld);
    if (z) { aus.push(z); continue; }
    const sel = _listenSelektorZerlegen(p.feld);
    if (angabeZurueckgenommen(p.sektor, p.feld) || (sel && angabeZurueckgenommen(p.sektor, sel.listeId))) continue;
    const def = feldDefFuer(p.sektor, p.feld);
    if (!def) continue;
    const roh = sel ? undefined : feldRohwert(p.sektor, p.feld);
    if (feldEingetragen(def, roh) && !feldEingetragen(def, _cardValue(p.sektor, p.feld, roh))) continue;   // entered, every column taken back
    const instrument = (sel && _cardRole(p.feld) === 'place') ? _listenTypLabel(p.sektor, sel.listeId, sel.typWert) : '';
    const beschriftung = instrument ? _cardText('kept').replace('{instrument}', instrument) : def.label;
    aus.push({ label: beschriftung, ausgabeLabel: instrument ? beschriftung : feldAusgabeBeschriftung(def), leer: true, sektor: p.sektor, feld: p.feld });
  }
  return aus;
}

// Auslöser: Karte als PDF herunterladen. jsPDF ist inline (Browser); QR optional.
/* Wer auf der Karte steht und keine Telefonnummer hat (30.10.2026, Befund UX-PERSONENWAEHLER-DREIFACH). Gezählt werden die
   Personenfelder der Karte (CARD_FIELDS: Notfallkontakte, Hausarzt, Bevollmächtigte), so wie sie auf der Karte stehen —
   eine zurückgenommene Angabe nicht. Ein Freitext ohne Eintrag in „Meine Menschen“ zählt mit, ohne id. [{ id, name }] */
function cardPeopleWithoutPhone() {
  const out = [];
  const gesehen = new Set();
  for (const e of _cardFields()) {
    if (_listenSelektorZerlegen(e.feld)) continue;
    const feld = feldDefFuer(e.sektor, e.feld);
    if (!feld || (feld.typ !== 'ref' && feld.typ !== 'refMehrfach') || (feld.entitaet || 'person') !== 'person') continue;
    if (angabeZurueckgenommen(e.sektor, e.feld)) continue;
    const roh = feldRohwert(e.sektor, e.feld);
    for (const eintrag of (Array.isArray(roh) ? roh : [roh])) {
      if (!eintrag) continue;
      const p = (eintrag.ref && data && Array.isArray(data.menschen)) ? data.menschen.find(m => m.id === eintrag.ref) : null;
      const name = String((p && p.name) || (typeof eintrag === 'string' ? eintrag : eintrag.override) || '').trim();
      if (!name || (p && String(p.tel || '').trim())) continue;
      const schluessel = p ? p.id : 'frei:' + name.toLowerCase();
      if (gesehen.has(schluessel)) continue;
      gesehen.add(schluessel);
      out.push({ id: p ? p.id : '', name });
    }
  }
  return out;
}
/* NOTFALL-KACHEL-STAND (26.11.2026, Befund an v1073 live: die Kachel „Notfall“ der Übersicht sagte „aktuell · Stand heute“, auch wenn
   nur der Name eingetragen war — die Marke stand ohne jede Bedingung). Die Kachel misst jetzt dieselben Kernangaben wie der Druck:
   mindestens ein Notfallkontakt mit Telefonnummer (cardContactsQrText, dieselbe Regel wie der QR) und, wo eine Person ohne Nummer
   auf der Karte stünde, dieselbe Liste wie die Frage vor dem Druck (cardPeopleWithoutPhone). Eine Marke „vollständig“ gibt es nicht:
   bei 24 Feldern wäre das eine Behauptung ohne Messung. → { zustand: 'erfuellt' | 'kontaktFehlt' | 'nummerFehlt', person, geaendert }.
   Probe: tests/uebersicht-notfall-stand.test.js. */
function cardState() {
  const ohneTel = cardPeopleWithoutPhone();
  let geaendert = '';
  for (const e of _cardFields()) {
    const sel = _listenSelektorZerlegen(e.feld);
    const st = _letzterStempel(e.sektor, sel ? sel.listeId : e.feld);
    if (st && st.zeitpunkt && String(st.zeitpunkt) > geaendert) geaendert = String(st.zeitpunkt);
  }
  if (cardContacts().length) return { zustand: 'erfuellt', person: null, geaendert };
  // Nur ein Notfallkontakt zählt hier, nicht eine andere Person der Karte (etwa die Unterstützungsperson).
  const kontaktEintrag = _cardEntryWithRole('call');
  const roh = kontaktEintrag ? feldRohwert(kontaktEintrag.sektor, kontaktEintrag.feld) : null;
  const eintraege = (Array.isArray(roh) ? roh : [roh]).filter(Boolean);
  const refs = new Set(eintraege.map((k) => k && k.ref).filter(Boolean));
  const frei = new Set(eintraege.filter((k) => !(k && k.ref)).map((k) => String(typeof k === 'string' ? k : (k.override || '')).trim().toLowerCase()).filter(Boolean));
  const kontaktOhneNummer = ohneTel.find((p) => (p.id ? refs.has(p.id) : frei.has(p.name.toLowerCase())));
  if (kontaktOhneNummer && cardFieldChosen(kontaktEintrag.feld)) return { zustand: 'nummerFehlt', person: kontaktOhneNummer, geaendert };
  return { zustand: 'kontaktFehlt', person: null, geaendert };
}
// opt.trotzdem: die Nutzerin hat „Trotzdem drucken“ gewählt. Der Klick-Weg ruft ohne Argument; der Vorgabewert hält die Funktion
// nullstellig (length 0), wie jede andere Sicht, die die Abnahme der Sichten aus dem Export-Block öffnet.
/* Rückfall der Registry für die Karte (30.11.2026, „EINBETTUNG, LÜCKEN VERTEILT“ (1)): kein Fachstandard; am PDF hängt
   der Datensatz genau der Zeilen, die auf der Karte stehen (Hülle `vivodepot-anlass@1`, ein Leser für alle). Die Karte hat schon
   gewählt, was sie zeigt (Auswahl „Was auf der Karte steht“, Rücknahme, Torwerte); sensible Felder der Karte gehen darum mit. Ein
   Listen-Selektor geht nur mit, wenn es genau eine solche Zeile gibt: die Karte zeigt nie mehr als eine (U2-ADR-096 §5a), und die
   Einbettung trägt nicht mehr als das PDF. Probe: tests/pdf-einbettung-standard-bereich.test.js. */
function cardRecord(zeilen) {
  const eintraege = [];
  for (const z of (Array.isArray(zeilen) ? zeilen : [])) {
    if (!z || typeof z.sektor !== 'string' || typeof z.feld !== 'string') continue;
    const sel = _listenSelektorZerlegen(z.feld);
    if (sel && listenUnterfeldRoh(z.sektor, sel.listeId, sel.typWert, sel.unterfeldId).length !== 1) continue;
    eintraege.push({ block: '', quelle: z.sektor, feld: z.feld, abgeleitet: false, kennung: kennungAusSelektor(z.sektor, z.feld) });
  }
  if (!eintraege.length) return null;
  // Die Karte gibt ihre Zeilen frei, nicht einen zurückgehaltenen Namensbestandteil: sie selbst zeigt den Namen gefiltert.
  return _mitGefiltertenNamen(() => _datensatzAusEintraegen(eintraege, { id: _CARD.recordId, titel: _cardText('title') }, { sensibel: true, card: true }));
}
/* NOTFALL-AUSGABE (v1075, 28.11.2026; Entscheidung mit drei Bedingungen).
   Drei Wege über den gemeinsamen Ausgang `_ausgabeWegWaehlen`: Maschine (HL7 FHIR R4 IPS), PDF (die Karte, das IPS als Anhang) und
   QR (die vCard der Notfallkontakte wie bisher); die Kontakte zusätzlich als vCard-Datei (4.0; der QR bleibt 3.0) und als Patient.contact im IPS. (a) Datei und Anhang tragen genau die Angaben der Karte: die Auswahl sind die Zeilen
   von cardModel, über den Anlass-Filter der Kurzakte (_releasedCardSummary). (b) Der QR bleibt die vCard der Kontakte; medizinische Angaben gehen
   nicht in den offenen QR. (c) Die Fassung ist die der Kurzakte, eine Pinnung. Das Notfallblatt (Passwortzeile zum
   Handschreiben) hat keinen dieser Wege. Probe: tests/notfall-ausgabe-drei-wege.test.js. */
function flowCardHandOut() {
  const record = _cardWay('record'), contacts = _cardWay('contacts');
  const bundle = cardModel().length ? _formatFunctionIf(record.function)(new Date()) : null;
  if (!bundle) { if (ui && ui.toast) ui.toast(_cardText('empty'), 'info'); return; }
  const dateiname = _dateiNamePraefix() + '_' + _cardFileName('record') + record.extension;
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: record.mime });
  const herunterladen = () => dateiAusgeben(blob, dateiname, record.mime);
  const qrZeigen = cardContactsQrText() ? () => flowCardQr() : null;
  // Die Kontakte zusätzlich als eigene Datei, ein Textknopf neben den Wegen.
  const contactsText = cardContactsFile();
  const contactsFile = contactsText ? { label: _cardText('contactsFileButton'),
    tun: () => dateiAusgeben(new Blob([contactsText], { type: contacts.mime }), _dateiNamePraefix() + '_' + _cardFileName('contacts') + contacts.extension, contacts.mime) } : null;
  return _ausgabeWegWaehlen(_cardText('handOutTitle'), dateiname, herunterladen, null, qrZeigen, () => flowCardPdf(), contactsFile);
}
function flowCardPdf(opt = {}) {
  const zeilen = cardModel();
  if (!zeilen.length) { if (ui && ui.toast) ui.toast(_cardText('empty'), 'info'); return; }
  // Vor dem Druck: im Notfall zählt die Nummer. Fehlt sie bei einer Person auf der Karte, fragt die Anwendung (Befund
  // UX-PERSONENWAEHLER-DREIFACH) — „Jetzt ergänzen“ öffnet die Person in „Meine Menschen“, „Trotzdem drucken“ druckt.
  const ohneTel = (opt && opt.trotzdem === true) ? [] : cardPeopleWithoutPhone();
  if (ohneTel.length) {
    const ersteMitEintrag = ohneTel.find(p => p.id);
    ui.modal({
      titel: _cardText('phoneMissingTitle'),
      koerperHTML: ohneTel.map(p => '<p>' + escapeHTML(_cardText('phoneMissingText').replace('{name}', p.name)) + '</p>').join(''),
      primaerLabel: _cardText('phoneAdd'),
      onPrimaer: (schliessen) => {
        if (typeof schliessen === 'function') schliessen();
        if (ersteMitEintrag) flowPersonRegisterBearbeiten(ersteMitEintrag.id);
        else if (typeof openQuickView === 'function') openQuickView();
      },
      zweitAktion: {
        label: _cardText('printAnyway'),
        handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); flowCardPdf({ trotzdem: true, teilen: !!(opt && opt.teilen), zweck: opt && opt.zweck }); },
      },
    });
    return;
  }
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF || typeof _CARD_SHEET.page !== 'string') {   // without a page there is no measure to draw with
    if (ui && ui.toast) ui.toast(_cardText('unavailable'), 'info'); return;
  }
  // „Die Ausgabewege, an denen die Prüfung vorbeiläuft" (12.08.2026), Befund 2 — die
  // Karte lief bisher direkt vom Klick zur Datei, ohne je eine Unstimmigkeits-Ansage zu
  // sehen. Skaliert auf GENAU die Felder, die auf der Karte landen (CARD_FIELDS) — kein
  // ganzer Sektor-Scan, der wegen eines Feldes warnt, das gar nicht mitgeht.
  _unstimmigWarnenMitFundenDannFortfahren(_unstimmigeFelderAusPaaren(_cardFields()), () => {
    let qrDataUrl = null;
    // Produktentscheidung (23.09.2026): ohne Notfallkontakt mit Telefonnummer gibt es keinen QR (der QR trägt nur Anruf-Ziele).
    // Kein Kontakt → kein addData, kein Bild; drawCardSheet lässt den Platz frei und nutzt die volle Textbreite.
    const contacts = cardContactsQrText();
    if (contacts && typeof window.qrcode === 'function') {
      try { const qr = window.qrcode(0, 'M'); qr.addData(contacts); qr.make(); qrDataUrl = qrImageAddress(qr); }
      catch (e) { qrDataUrl = null; }
    }
    const doc = new window.jspdf.jsPDF(_pdfPage(_CARD_SHEET.page, 'mm', null, _CARD_SHEET.format));
    doc.setProperties({ title: String(_cardText('title')) });   // Dokumenttitel (18.09.2026)
    _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
    _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
    drawCardSheet(doc, zeilen, cardMeta(), qrDataUrl);
    // die Angaben der Karte, wenn die Person es will: als Datensatz (Rückfall der Registry, 30.11.2026), sonst die Zeilen
    const kartenDatensatz = cardRecord(zeilen);
    pdfDatenfassungEinbetten(doc, kartenDatensatz || zeilen, _dateiNamePraefix() + '_' + _cardFileName('card') + '.json');
    // Maschine im PDF (Notfall-Ausgabe, 28.11.2026): genau die Angaben der Karte im Standard, /AFRelationship /Data.
    const way = _cardWay('record'), record = _formatFunctionIf(way.function)(new Date());
    if (record) _pdfAnhangEinbetten(doc, JSON.stringify(record, null, 2), _dateiNamePraefix() + '_' + _cardFileName('record') + way.extension, pdfAnhangBeziehung(), null, way.mime);
    _pdfSchriftDeckungPruefenUndFortfahren(doc, () => {
      pdfAusgabeBlob(doc, opt && opt.zweck).then((blob) => (blob ? dateiAusgeben(blob, _dateiNamePraefix() + '_' + _cardFileName('card') + '.pdf', 'application/pdf', { teilen: !!(opt && opt.teilen) }) : 'abgebrochen')).then((weg) => {
        if (weg !== 'abgebrochen' && weg !== 'vorschau' && ui && ui.toast) ui.toast(_cardText('done'), 'ok');
      });
    });
  });
}

/* ── Format-Profile pro Bereich (Teil 3.5) — Mapping-Gerüst + ein voller Fall ──────
   Jedes Profil ist ein deklaratives Feld→Ziel-Mapping plus ein kleiner Builder, der
   read-only die Klartext-Werte des Bereichs liest (feldWertText: Auswahl→Label, ref→
   Name) und ein strukturiertes Objekt baut. Bereich 1 (Identität, SD-JWT-VC) ist der
   vollständige Muster-Fall (inkl. strukturierter Adresse); Bereich 9 (Verwaltungs-Stammdaten)
   und Bereich 6 (Bildung, EDCI) sind Definition. Sensible/Geheimnis-Felder (Passwort-
   Orte, Einkommen) sind bewusst NICHT gemappt. Kein Signieren — das ist Sache eines
   separaten Aussteller-Moduls; hier entsteht nur der Datensatz. ════════════════════ */

// Read-only Klartext-Wert eines Sektor-Feldes; undefined, wenn leer/unbekannt.
function _liesListenUnterfeldWerte(sektorId, sel, uf, sprachfrei) {
  const roh = listenUnterfeldRoh(sektorId, sel.listeId, sel.typWert, sel.unterfeldId);
  const werte = roh.map((v) => (!uf ? String(v) : (sprachfrei && Array.isArray(uf.optionen)) ? String(v) : feldWertText(uf, v, { data: true })))
    .filter((t) => t !== undefined && t !== null && t !== '');
  if (!werte.length) return undefined;
  return (sel.typWert === '*' || werte.length > 1) ? werte : werte[0];
}
function _liesSektorWertText(sektorId, feldId, frei) {
  const sek = SEKTOR_BY_ID[sektorId];
  const feld = sek && sek.sektionen.flatMap(s => s.felder || []).find(f => f.id === feldId);
  if (!feld) return undefined;
  /* Befund DATENSATZ-VERBORGENE-WERTE (Nachtrag 03.11.2026, U2-ADR-102 §1): ein Feld, das sein Tor verbirgt, hat keinen
     Ausgabewert. Hier geprüft, damit jeder Leser (Mapping-Formate, SD-JWT-Anschrift, FIM/XÖV, vCard) dasselbe Tor fragt. */
  if (!feldSichtbar(feld, (data && data.sektoren && data.sektoren[sektorId]) || {}, bereichFelder(sektorId))) return undefined;
  const roh = feldRohwert(sektorId, feldId);   // M1 Zug 5/Zug 1 — die EINE Auflösung
  if (!feldEingetragen(feld, roh)) return undefined;
  return feldWertText(feld, roh, { data: true, inklSensibel: !!frei, feldFreigabe: feldFreigabeTraegtUnterfelder(feld, sektorId) });   // eine Ausgabe: voller Eigenname nur mit Freigabe
}
// Wie _liesSektorWertText, hinter denselben Toren — aber der Optionswert (bzw. die Liste der Optionswerte) statt der
// Beschriftung: der Schlüssel hängt nicht an der Sprache der Oberfläche (Befund FIM-STAMMDATEN-SPRACHABHAENGIG).
// Nur für Felder mit Optionen; sonst undefined.
function _liesSektorOptionswert(sektorId, feldId) {
  const sek = _sektorAusKatalog(sektorId);
  const feld = sek && sek.sektionen.flatMap(s => s.felder || []).find(f => f.id === feldId);
  if (!feld || !Array.isArray(feld.optionen)) return undefined;
  if (!feldSichtbar(feld, (data && data.sektoren && data.sektoren[sektorId]) || {}, bereichFelder(sektorId))) return undefined;
  const roh = feldRohwert(sektorId, feldId);
  if (!feldEingetragen(feld, roh)) return undefined;
  return Array.isArray(roh) ? roh.map(String) : String(roh);
}
// Generischer Mapper: aus [{feld, ziel, transform?, sensibel?}] ein Objekt; leere Felder fallen weg.
// Sensibel-markierte Mapping-Einträge erscheinen NUR, wenn optionen.sensibel === true (aktive
// Zustimmung der Person) — sonst bleiben sie aus dem automatisierten Export draußen.
// „Die Sensibel-Architektur", Zug 4 (09.08.2026) — W-13-Fund: dieser Weg prüfte
// bislang `m.sensibel`, eine HAND-GEPFLEGTE Kopie des Schema-Flags auf der Mapping-Zeile, statt
// des echten `feld.sensibel`. Zug 3 setzte 75 weitere Schema-Flags; zwanzig Mapping-Zeilen
// (u. a. `geburtsname`, `pflegekasse*`, `gdb*`) hatten `m.sensibel` nie nachgezogen — ein reales,
// erreichbares Datenleck über SD-JWT-VC/Verwaltungs-Stammdaten/EDCI, während derselbe Wert im JSON-/DOCX-/PDF-Export
// längst zurückgehalten wurde. Jetzt: derselbe EINE Prüfpfad wie überall (feldIstSensibel am
// über feldDefFuer aufgelösten Feld) — `m.sensibel` wird nicht mehr gelesen.
function baueAusMapping(sektorId, mapping, optionen) {
  const sensibelOk = !!(optionen && optionen.sensibel);
  const mitFilter = !(optionen && optionen.ohneWahrheitsFilter === true);   // Wahrheits-Filter, s. unten (U2-ADR-030 Nachtrag)
  const out = {};
  for (const m of mapping) {
    const def = feldDefFuer(sektorId, m.feld);
    /* Befund DATENSATZ-VERBORGENE-WERTE (03.11.2026, U2-ADR-102 §1): ein Abschnittsfeld, das sein Tor verbirgt, geht nicht ins
       Format (Beispiel: Pflegegeld-Betrag bei „Sachleistung“). Dieselbe Prüfung wie die Übersicht vor dem Senden; ein
       Listen-Selektor prüft je Zeile in `listenUnterfeldRoh`. Der gespeicherte Wert bleibt (§4). */
    if (def && !_listenSelektorZerlegen(m.feld) && SEKTOR_BY_ID[sektorId]
      && !feldSichtbar(def, (data && data.sektoren && data.sektoren[sektorId]) || {}, bereichFelder(sektorId))) continue;
    if (!sensibelOk && angabeNachKennungSensibel(def, sektorId, m.feld)) continue;
    /* Übernahme ohne Abtippen (W2): baut der Kern die Zieldatei einer Antwort, gehen nur die Angaben hinein, die die Antwort
       trägt (`nurKennungen`, freigegeben in der Übersicht vor dem Senden). Ein Feld, das das Modul abbildet, die Person aber
       nicht herausgegeben hat, fehlt in der Datei — hier, an derselben einen Stelle wie die Sensibel-Prüfung. */
    if (optionen && optionen.nurKennungen && !optionen.nurKennungen.has(sektorId + '.' + m.feld)) continue;
    // Befund FIM-STAMMDATEN-SPRACHABHAENGIG: ein Maschinenformat (`sprachfrei`) bekommt bei einer Auswahl den Optionswert,
    // nicht die Beschriftung in der Sprache der Oberfläche.
    /* Nachtrag 02.12.2026: ein Listen-Unterfeld (`liste:<liste>:<typ>:<unterfeld>`, `*` = jede Zeile) liest nur, wer es
       ausdrücklich verlangt (`m.listenwerte`, der Format-Weg). Die Werte gehen je Zeile durch das Tor des Unterfelds
       (`listenUnterfeldRoh`); mit `*` oder mehreren Zeilen eine Liste. Alle anderen Wege lesen wie bisher. */
    const lsel = m.listenwerte ? _listenSelektorZerlegen(m.feld) : null;
    let w = lsel ? _liesListenUnterfeldWerte(sektorId, lsel, def, !!(optionen && optionen.sprachfrei))
      : (optionen && optionen.sprachfrei && def && Array.isArray(def.optionen))
      ? _liesSektorOptionswert(sektorId, m.feld) : _liesSektorWertText(sektorId, m.feld, sensibelOk);
    if (w === undefined || w === '') continue;
    // U2-ADR-030 (Nachtrag) — Wahrheits-Filter: „selbstauskunft" ist die sichere Default-Wahrheit.
    // Ein signiert-verifiziert-stämmiger Wert (Weg 2) darf NICHT in einem iss:'selbstauskunft'-Credential
    // als selbst erscheinen → ausschließen und (falls Sammler übergeben) sichtbar zurückmelden. Weg-1-
    // Selbst-Round-Trip (eingabeArt:'import' ohne verifiziert) bleibt drin — er ist wahr selbst.
    // Der Filter gilt für Selbstauskunft-Exporte. Eine Antwort an eine Stelle, die die Person selbst freigibt, trägt die Angabe
    // so, wie sie im Depot steht, auch eine aus einem signierten Nachweis: der Aufruf wählt das ausdrücklich
    // (nur im Kern gesetzt, am Kanal einer Antwort; Wächter in dessen Probe; U2-ADR-030 Nachtrag 20.11.2026).
    if (mitFilter
      && typeof _feldVerifiziertStaemmig === 'function' && _feldVerifiziertStaemmig(sektorId, m.feld)) {
      if (optionen && Array.isArray(optionen._zurueck)) optionen._zurueck.push({ feld: m.feld, ziel: m.ziel });
      continue;
    }
    /* Wahrheits-Filter je Eintrag (05.12.2026): der Stempel oben ist der jüngste des Felds. Eine Liste oder Chip-Liste trägt je
       Eintrag einen eigenen Stempel (`eintragId`, Herkunft je Chip); eine Zeile aus einem geprüften Nachweis bleibt draußen, auch
       wenn nach ihr eine eigene kam. Gemeldet wird sie mit ihrer Kennung; die übrigen Einträge gehen hinaus, über denselben Weg. */
    let rohGefiltert;
    if (mitFilter) {
      const roh = feldRohwert(sektorId, m.feld);
      if (Array.isArray(roh)) {
        const weg = [];
        const bleib = roh.filter((r) => {
          const id = r && typeof r === 'object' && typeof r.id === 'string' ? r.id : '';
          if (!id || !_feldVerifiziertStaemmig(sektorId, m.feld, { eintragId: id })) return true;
          weg.push(id);
          return false;
        });
        if (weg.length) {
          if (optionen && Array.isArray(optionen._zurueck)) for (const id of weg) optionen._zurueck.push({ feld: m.feld, ziel: m.ziel, eintragId: id });
          if (!feldEingetragen(def, bleib)) continue;
          rohGefiltert = bleib;
          w = (optionen && optionen.sprachfrei && def && Array.isArray(def.optionen)) ? bleib.map(String) : feldWertText(def, bleib, { data: true, inklSensibel: sensibelOk, feldFreigabe: feldFreigabeTraegtUnterfelder(def, sektorId) });
        }
      }
    }
    /* Verschachtelte Ziele (21.08.2026, Auftrag „Verschachtelte Exportziele"). Die Zeile stand
       vorher als `out[m.ziel] = …` — EINE flache Ebene, und damit konnte Vivodepot Verwaltungs-Stammdaten,
       XRechnung, UBL und alles tief Verschachtelte lesen, aber nicht schreiben.

       DER FILTER BLEIBT, WO ER IST: die Sensibel-Prüfung und der Wahrheits-Filter stehen
       unverändert ÜBER dieser Zeile. Ein verschachteltes Ziel läuft durch dieselbe eine
       Prüfung — an dieser Stelle bestand schon einmal ein erreichbares Datenleck (s. Kommentar
       oben), und ein zweiter Schreibweg hätte es wieder aufgemacht. */
    // `ausRohwert` (Staatsangehörigkeit Teil B): die Zeile bildet den gespeicherten Wert ab, nicht seinen Anzeigetext. Liefert
    // die Abbildung `undefined`, entfällt das Ziel (die Abbildung meldet selbst, was nicht übernommen wurde). NUR für diese
    // Zeilen: bei allen anderen bleibt ein `undefined` stehen, daran erkennt die Format-Ausgabe einen nicht abbildbaren
    // Rohwert und meldet ihn (`unabgebildetMelden`, U2-ADR-465).
    const wert = m.ausRohwert ? m.transform(rohGefiltert || feldRohwert(sektorId, m.feld), optionen) : (m.transform ? (m.mitOptionen ? m.transform(w, optionen) : m.transform(w)) : w);
    if (m.ausRohwert && wert === undefined) continue;
    _formatPfadSchreiben(out, m.ziel, wert);
  }
  return out;
}

/* ══ Codes of countries out of a code list (04.10.2026) ═══════════════════════════════════════════════════════════════
   For a target that takes ISO 3166-1 alpha-2 codes and a closed set of special values (COUNTRY_VALUES_BESIDE_ISO, from the format modules).
   `countryCodesOfList(values, list)` is PURE: it reads the stored entries and the given list only, no language of the interface, no depot. Per entry:
     · the special value of the list entry when it is in the closed set, else
     · `iso3166Alpha2` when the entry is in force (no `gueltigBis`) and the code is not in the user-assigned range of ISO 3166-1
       (format-angaben, `country-codes`, `userAssigned`), else not taken over, with its name.
   ALL OR NONE (counter-reading B(1), 04.10.2026): one entry without a code takes the whole detail out; a partial list would be an incomplete
   statement about the person. An old free text from before the list is never mapped (counter-reading B(2)). */
/* True for a code of the user-assigned range; without the range in the module for every code, so that none goes out. */
function _countryUserAssigned(code) {
  const range = formatAngaben('country-codes').userAssigned;
  if (typeof range !== 'string' || !range) return true;
  try { return new RegExp(range).test(code); } catch (_) { return true; }
}
function countryCodesOfList(values, list) {
  const out = { codes: null, notTaken: [] };
  if (values == null || values === '' || (Array.isArray(values) && !values.length)) return out;
  if (!Array.isArray(values)) {
    out.notTaken.push({ bezeichnung: String(values), grund: 'altwert' });
    return out;
  }
  const codes = [];
  for (const w of values) {
    const e = (w && typeof w === 'object' && list && w.liste === list.systemId && Array.isArray(list.daten))
      ? list.daten.find((x) => x.code === w.code) : null;
    let c = null;
    if (e && typeof e.pidSonderwert === 'string' && COUNTRY_VALUES_BESIDE_ISO.indexOf(e.pidSonderwert) >= 0) c = e.pidSonderwert;
    else if (e && !e.gueltigBis && typeof e.iso3166Alpha2 === 'string' && /^[A-Z]{2}$/.test(e.iso3166Alpha2) && !_countryUserAssigned(e.iso3166Alpha2)) c = e.iso3166Alpha2;
    if (c) { if (codes.indexOf(c) < 0) codes.push(c); continue; }
    out.notTaken.push({ bezeichnung: e ? e.anzeigeName : String((w && w.code) || w), grund: e ? 'kein-iso-code' : 'unbekannt' });
  }
  if (!out.notTaken.length && codes.length) out.codes = codes;
  return out;
}
// Outward: the list that the product binds to the field; what is not taken over goes to the collector, the app names it at the export. Without a
// binding nothing goes out and a stored value counts as not taken over.
function countryCodesOut(field, raw, opt) {
  const bound = rechtsraumFeldBindung(field);
  const found = countryCodesOfList(raw, bound ? bound.liste : null);
  if (found.notTaken.length && opt && Array.isArray(opt._nichtUebernommen)) opt._nichtUebernommen.push({ feld: field, eintraege: found.notTaken });
  return found.codes || undefined;
}
// Back: per code exactly one entry in force with this code or special value, else nothing; no guessing, all or none.
function countryCodesBack(field, v) {
  const bound = rechtsraumFeldBindung(field);
  const codes = Array.isArray(v) ? v : (typeof v === 'string' && v ? [v] : []);
  if (!bound || !codes.length) return '';
  const out = [];
  for (const c of codes) {
    const hits = bound.liste.daten.filter((e) => !e.gueltigBis && (e.pidSonderwert === c || (!e.pidSonderwert && e.iso3166Alpha2 === c && !_countryUserAssigned(c))));
    if (hits.length !== 1) return '';
    out.push({ liste: bound.liste.systemId, code: hits[0].code });
  }
  return out;
}

// Der Familienname der Identitäts-Abbildung, mit zweitem Nachnamen. Ein zurückgehaltener zweiter Nachname geht nur mit Freigabe der
// Person mit und nur, wenn die Auswahl der Ausgabe ihn nennt (nurKennungen). Die Tabelle unten verweist nur auf diese Funktion.
function familienNameMitZweitem(w, opt) {
  const b = bereichMitRolle('ankerNameFelder') || '';
  const darf = (!opt || !opt.nurKennungen || opt.nurKennungen.has(b + '.' + personField('second')))
    && (!!(opt && opt.sensibel) || !_personFieldWithheld(b, personField('second')));
  return [w, darf ? _liesSektorWertText(b, personField('second'), !!(opt && opt.sensibel)) : ''].filter(Boolean).join(' ');
}

// Bereich 9 — Verwaltungs-Stammdaten (Definition). Der Name der Konstante ist historisch, kein Standard dahinter. Passwort-/Geheimnis-Orte
// sind bewusst NICHT enthalten.
// Topf B, 12.08.2026 (dieselbe Recherche wie oben, FIM-Kernkatalog fimportal.de/api/v1/fields
// per Volltextsuche geprüft, kein Treffer trotz mehrerer Suchbegriffe je Feld): pw_manager,
// pw_masterkey_ort, pw_backup_ort, computer_pw_ort, smartphone_pin_ort, computer, smartphone,
// cloud_dienst, social_media, alarm_code_ort, umzug_versorger, tresor_ort, tresor_code_ort,
// schliessf_ort, schliessf_schluessel, krypto, krypto_seed_ort, krypto_hardware, krypto_legacy
// (19 Felder) — der FIM-Kernkatalog kennt keine Geräte-Inventare, Passwort-/Schlüssel-Ablageorte
// oder Krypto-Wallet-Angaben. Bewusst NICHT ankreuzbar für dieses Format (Zug 3 desselben
// Auftrags) statt weiterhin zugesagt und nie geliefert. Volle Herleitung je Feld: interner
// Bericht „Export-Lücken" vom 12.08.2026.
// Bis 17.12.2026 schrieb `xoevVerwaltung` hier das eigene JSON `vivodepot.verwaltung.0001` (mit `_codeStand` der STUB-Liste
// xoev-rollencode). Seit 18.12.2026 gibt der Export `xoev-verwaltung` FIM aus (Aufbau im Format-Modul); die frühere Form liest
// es weiter.
/* A table of references: { stand, zeilen }, each row a depot field and the building block of a standard it refers to. The format module names the
   table (an `inhalt` module) and the key under which the reference stands in the file; the build stops when the table is missing. */
function _referenceTable(name) {
  const table = typeof name === 'string' && name ? _tiefEingefroren(inhaltAusModul(name, 'objekt')) : {};
  return Array.isArray(table.zeilen) ? table : null;
}
// Die Werte mit Bezug auf einen Baustein — dieselben zwei Filter wie baueAusMapping (sensibel nur auf Wunsch, verifiziert-stämmige Werte nie
// als Selbstauskunft), dieselbe Lesefunktion. Eine Zeile je Depot-Feld und Bezug.
function _referencedValues(table, key, optionen) {
  const sensibelOk = !!(optionen && optionen.sensibel);
  const out = [];
  for (const z of table.zeilen) {
    const punkt = z.kennung.indexOf('.');
    const sektorId = z.kennung.slice(0, punkt);
    const feldId = z.kennung.slice(punkt + 1);
    if (!sensibelOk && feldIstSensibel(feldDefFuer(sektorId, feldId), sektorId)) continue;
    if (auswahlBotNichtAn(sektorId, feldId)) continue;   // etwa das PDF des Bereichs, dessen Übersicht nur seine eigenen Angaben zeigt
    // Befund FIM-WERT-SPRACHABHAENGIG: eine Auswahl geht als Code ihrer Liste hinaus, nie als Beschriftung in der Sprache der
    // Oberfläche. Ohne Code für den gewählten Wert entfällt der Eintrag.
    const w = (z.codes || z.wertart) ? _referencedValueAsCode(z, sektorId, feldId, sensibelOk) : _liesSektorWertText(sektorId, feldId);
    if (w === undefined || w === '') continue;
    if (typeof _feldVerifiziertStaemmig === 'function' && _feldVerifiziertStaemmig(sektorId, feldId)) {
      if (optionen && Array.isArray(optionen._zurueck)) optionen._zurueck.push({ feld: feldId, ziel: z.id });
      continue;
    }
    const reference = { id: z.id, fassung: z.fassung, freigabestatus: z.freigabestatus, fest: z.fest };
    if (z.name) reference.name = z.name;
    const ohneCode = (w && typeof w === 'object' && !Array.isArray(w) && 'ohneCode' in w);
    const eintrag = { kennung: z.kennung, wert: ohneCode ? w.ohneCode : w, grad: z.grad, [key]: reference };
    if (ohneCode) eintrag.wertHerkunft = 'optionswert-ohne-code';   // kein Code der Liste für diesen Wert
    else if (z.codeliste) eintrag.codeliste = z.codeliste;
    out.push(eintrag);
  }
  return out;
}
/* What a format carries from areas other than its own, each field once: the rows of its reference tables and the summary in it. The overview before the export offers them
   as well (exportUebersichtModell); otherwise name and address would leave without ever having been up for choice.
   Probe: tests/weitergabe-nur-gewaehltes.test.js. */
function _fieldsOfOtherAreas(format, own) {
  const tables = (format && typeof format.baue === 'function' && format.baue.referenceTables) || [];
  const summary = format ? _summaryFormatOf(format.id) : '';
  return new Set(tables.flatMap((t) => _referenceTable(t).zeilen.map((z) => z.kennung)).concat(summary ? [..._summaryCarries(summary)] : []).filter((k) => k.split('.')[0] !== own));
}
// Whether a list answers the question if there is an entry: only with an entry of which something goes out. An entry whose details all stay back
// would otherwise say that it exists. An entry without any detail holds nothing back and counts as before.
function _entryGoesOut(def, rows, area, sensitive) {
  if (!Array.isArray(rows)) return false;
  const filled = (row) => !!row && (def.unterFelder || []).some((u) => row[u.id] != null && feldEingetragen(u, row[u.id]));
  const out = _rohFuerAusgabe(def, rows, area, sensitive, feldFreigabeTraegtUnterfelder(def, area));
  return rows.some((row, i) => !filled(row) || filled(out[i]));
}
// Der Wert eines Bezugs mit Code-Weg (Spalten `codes`/`wertart` der Tabelle):
// gelesen wird der Optionswert, nicht seine Beschriftung — hinter denselben Toren wie _liesSektorWertText.
function _referencedValueAsCode(z, sektorId, feldId, sensitive) {
  const sek = _sektorAusKatalog(sektorId);
  const feld = sek && sek.sektionen.flatMap(s => s.felder || []).find(f => f.id === feldId);
  if (!feld) return undefined;
  if (!feldSichtbar(feld, (data && data.sektoren && data.sektoren[sektorId]) || {}, bereichFelder(sektorId))) return undefined;
  const roh = feldRohwert(sektorId, feldId);
  if (!feldEingetragen(feld, roh)) return undefined;
  if (z.wertart === 'vorhanden') return _entryGoesOut(feld, roh, sektorId, sensitive) ? z.code : undefined;
  const werte = (Array.isArray(roh) ? roh : [roh]).map(String);
  if (z.wertart === 'bool') return werte.length === 1 ? (z.wahr || []).includes(werte[0]) : undefined;
  if (z.wertart === 'zahl') { const n = Number(werte[0]); return werte.length === 1 && Number.isFinite(n) ? n : undefined; }
  if (werte.length > 1 && !z.mehrfach) return undefined;
  const codes = [];
  for (const v of werte) {
    const c = Object.prototype.hasOwnProperty.call(z.codes, v) ? z.codes[v] : undefined;
    if (c !== undefined && !codes.includes(c)) codes.push(c);
  }
  // `ohneCode: "wert"`: hat die Liste für den gewählten Wert keinen Code, geht der Optionswert selbst hinaus (ohne Codeliste,
  // als solcher gekennzeichnet), statt dass die Angabe verschwindet. Der Optionswert ist sprachfrei, keine Beschriftung.
  if (!codes.length) return (z.ohneCode === 'wert' && werte.length === 1) ? { ohneCode: werte[0] } : undefined;
  return z.mehrfach ? codes : codes[0];
}
// Bereich 6 — Bildungsangaben der Person (Definition; früher als EDCI-orientiert beschrieben, s. oben). Einkommen ist
// bewusst NICHT enthalten (gehört nicht zu Bildungsnachweisen und ist sensibel).
// Topf B, 12.08.2026 (ELM.ttl-Suche, kein Treffer): schulabschluss_frueher/studium_frueher
// (reine Migrations-Rettungsfelder, kein Bildungsfakt), dok_abschluss/gehaltsnachweis_ort/
// zeugnis_schule_ort/zeugnis_ausbildung_ort/zeugnis_studium_ort/zeugnis_arbeit_ort (ELM kennt
// nur elm:supplementaryDocument als Web-Ressource, keinen physischen Ablageort),
// arbeitsvertrag_befristet_bis (kein Arbeitsvertrags-Konzept in ELM), einkommensart/
// einkommensart_frueher/brutto_monat/netto_monat (kein Einkommens-Element — deckt sich mit dem
// bereits bestehenden Code-Kommentar oben, hier unabhängig gegen ELM verifiziert). 13 Felder.
// Bewusst NICHT ankreuzbar für dieses Format (Zug 3 desselben Auftrags). Volle Herleitung je
// Feld: interner Bericht „Export-Lücken" vom 12.08.2026.
// Bildungsangaben (01.10.2026): die Datei nennt keinen Standard, den sie nicht spricht — kein EDCI, kein Europass, und ESCO erst,
// wenn ESCO wirklich kodiert wird (bis dahin war `_codeStand.esco` ein Platzhalter). Früheres Format: `edci-1.0-vivodepot`,
// gelesen wird es weiter (Erkenner im Format-Modul). Den Aufbau der Datei nennt das Format-Modul `bildungsangaben`.

/* ── Weitere Format-Exporte (Welle 1+2) ───────────────────────────────────────────
   Jeweils ein read-only Builder; angedockt über formatListe('export'). Bürger-Sprache in der UI,
   nie die Format-Abkürzung. Sensible Felder nur mit aktiver Zustimmung (optionen.sensibel). */

/* Listen im Nachweis (U2-ADR-161 hatte sie ausgeklammert, weil feste Einzelfelder sie nicht tragen; ein SD-JWT VC trägt Arrays).
   Jede Spalte hat einen festen Claim-Namen. In beide Richtungen gehen nur die benannten Spalten, eine Zeile nur mit dem Land entfällt. */
function _svListe(spalten) {
  const zeileKopieren = (zeile, paare) => {
    const out = {};
    if (!zeile || typeof zeile !== 'object' || Array.isArray(zeile)) return out;
    for (const [von, nach] of paare) if (typeof zeile[von] === 'string' && zeile[von].trim()) out[nach] = zeile[von].trim();
    return out;
  };
  const hin = Object.entries(spalten);
  const her = hin.map(([feld, claim]) => [claim, feld]);
  const mitInhalt = (z, landSchluessel) => Object.keys(z).some((k) => k !== landSchluessel);
  return {
    ausRohwert: true, alsListe: true,
    transform: (roh, optionen) => {
      // Die Liste selbst trägt am Feld kein Sensibel-Flag, ihre Nummern und Ablageorte schon. Ohne Freigabe geht sie darum nicht hinaus.
      if (!(optionen && optionen.sensibel)) return undefined;
      const zeilen = (Array.isArray(roh) ? roh : []).map((z) => zeileKopieren(z, hin)).filter((z) => mitInhalt(z, spalten.system));
      return zeilen.length ? zeilen : undefined;
    },
    rueck: (claim) => (Array.isArray(claim) ? claim : []).map((z) => zeileKopieren(z, her)).filter((z) => mitInhalt(z, 'system')),
  };
}

// U2-ADR-256 (04.09.2026): EINE Anzeige-Komposition für alle Stellen, die vorname/nachname/
// nachname2 zu einem Namen zusammensetzen — vorher 21 unabhängige Kopien derselben festen
// Vorname-zuerst-Reihenfolge (Befund: Belastungsprobe mit chinesischem Modul, Auftrag „Andere
// Textrichtung"). Reihenfolge kommt AUSSCHLIESSLICH aus `quelle.familienname_zuerst` (an der
// Person selbst gespeichert) — nie aus Textsatz/Sprache oder Rechtsraum: ein abgeleiteter statt
// gespeicherter Wert könnte je Sitzung/Gerät verschieden ausfallen und den Akteur-Abgleich gegen
// data.menschen[] (s. _inhaberPersonIdFinden) still auseinanderlaufen lassen. Unausgefüllt/false
// = heutige Reihenfolge, bytegleich — keine Migration nötig. NICHT für die bereits strukturierten
// vCard-/FHIR-Felder (N:, HumanName.family/given) — die sind kultur-neutral richtig (Familienname/
// Vorname als getrennte Rollen, keine Anzeige-Reihenfolge) und bleiben unangetastet.
/* Die getrennt eingetragenen Namensteile der Identität (Vornamen, Familienname, zweiter Nachname, Anzeigefolge), getrimmt. EINE Lesestelle
   für Anzeigename und Initialen (Zug 2, direkte Lesestellen gezählt in tools/schicht2-additiv-oder-stufe-messen.js). */
function identitaetNamensteile(quelle) {
  const q = quelle || {};
  const roh = (v) => (typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()));
  return { vn: roh(personValue(q, 'first')), nn: roh(personValue(q, 'last')), nn2: roh(personValue(q, 'second')), familieZuerst: !!personValue(q, 'lastFirst') };
}
// The same composition for names that do not come from the area of the person: an entry of the register, an import, a form.
function composeName({ first, last, second, lastFirst } = {}) {
  const roh = (v) => (v == null ? '' : String(v).trim());
  return (lastFirst ? [last, second, first] : [first, last, second]).map(roh).filter(Boolean).join(' ').trim();
}
function identitaetAnzeigename(quelle) {
  const { vn, nn, nn2, familieZuerst } = identitaetNamensteile(quelle);
  return composeName({ first: vn, last: nn, second: nn2, lastFirst: familieZuerst });
}
// Die Anschriftsfelder der Identität über einen Leser, der die Sensibel-Regel schon anwendet (f in vcard/SD-JWT).
function _identitaetAnschriftFelder(f) {
  const o = {};
  for (const k of ANSCHRIFT_TEILE.concat(_BEREICH_ORTE.anschriftAlt || [])) { const w = f(k); if (w) o[k] = w; }
  return o;
}
/* The own contact details for a format file, filtered by the kernel. The mapping table of the format names the field for each property;
   a field marked as sensitive stays out. The order of FN follows the display setting; family and given name keep their roles in N. */
function _releasedIdentity(format) {
  const B = formatBereich(format), T = formatZuordnung(format);
  const f = (k) => (_personFieldWithheld(B, k) ? '' : (_liesSektorWertText(B, k) || ''));
  const parts = { [personField('lastFirst')]: !!(((data && data.sektoren && data.sektoren[B]) || {})[personField('lastFirst')]) };
  for (const k of _abbildungFelder(T, 'FN')) parts[k] = f(k);
  return Object.freeze({
    fullName: identitaetAnzeigename(parts) || (_dateiNamePraefix() + '-' + _dateinameWort('dateinameKontakt')),
    details: _releasedDetails(T, _withAddressRule(Object.fromEntries(T.map((z) => [z.feld, f(z.feld)])),
      (_BEREICH_ORTE.anschriftAlt || []), anschriftFuerAusgabe(B, { sektoren: { [B]: _identitaetAnschriftFelder(f) } }))),
  });
}
/* What a format file gets of a person: one entry per row of a mapping table that has a value. The table comes from a module and names the
   property; the kernel names none. `record` holds only what the kernel has released. A value without a row does not go out.
   `labelOf` gives the label of a field, where the PDF shows one; it gets the name under which to look the label up, never a text to show.
   Street and number that go to the same property are one detail, written as the legal area writes them. */
function _releasedDetails(allRows, record, labelOf) {
  const [street, number] = [ADDRESS_FIELDS.street, ADDRESS_FIELDS.number].map((field) => allRows.find((z) => field && z.feld === field));
  const oneLine = !!street && !!number && street.ziel === number.ziel && street.teil === number.teil && !!_eigenerWert(record, street.feld) && !!_eigenerWert(record, number.feld);
  const rows = oneLine ? allRows.filter((z) => z !== number) : allRows;
  if (oneLine) record = { ...record, [street.feld]: _streetLine(record[street.feld], record[number.feld]) };
  return Object.freeze(rows.map((z) => Object.freeze({ target: z.ziel, part: z.teil || '', value: _eigenerWert(record, z.feld) || '',
    ...(labelOf ? { label: labelOf(z.label ? z.label : z.feld) } : {}) })).filter((d) => d.value));
}
// The mapping of an entry of the contacts, from the module of the format.
function _contactRows(format) { const rows = formatAngaben(format).contacts; return Array.isArray(rows) ? rows : []; }
/* A record with the address as the rule of U2-ADR-467 lets it out: the separate parts, or the lines as the person wrote them. `lines` are the
   fields of such lines. Nothing is split here. */
function _withAddressRule(record, lines, address) {
  const released = { ...record };
  for (const k of ANSCHRIFT_TEILE.concat(lines)) delete released[k];
  return Object.assign(released, address.felder);
}
/* The contacts of the depot (data.menschen[]) that go into an export: not the person who works with the depot (U2-ADR-022), nobody with the
   mark `withhold`, nobody without a name. `label` is the label of the field, for the PDF. */
function _otherPeople() {
  const akteur = aktuellerSitzungsAkteur();
  const ownId = akteur && akteur.personId, nurAngelegt = _nurFuerVertretungAngelegt();
  return (data && Array.isArray(data.menschen) ? data.menschen : []).filter((e) => e && e.id !== ownId && !nurAngelegt(e) && e.name);
}
/* The details of a contact that may leave the depot: only those the register marks with `inContacts`, never a sensitive one. The table of a
   format chooses among them; the register comes with the product (`bereich-ablauf`, personEntries.formFields), no loaded module changes it. */
function _outgoingPersonFields() { return MENSCHEN_REGISTER_FELD.unterFelder.filter((u) => u.inContacts === true && !feldIstSensibel(u)).map((u) => u.id); }
function _withheldPeople() { return _otherPeople().filter((e) => personWithheld(e) || !personZurAusgabe(e).name); }
// The people whom the person left out in the overview before (`opt.personenAus`, ids); without an overview nobody.
function _personLeftOut(opt, m) { return !!(opt && opt.personenAus instanceof Set && opt.personenAus.has(m.id)); }
function _releasedPeople(format, opt) {
  return Object.freeze(_otherPeople().filter((e) => !personWithheld(e) && !_personLeftOut(opt, e)).map((e) => personZurAusgabe(e)).filter((e) => e.name).map((e) => {
    const own = Object.fromEntries(_outgoingPersonFields().map((k) => [k, _eigenerWert(e, k)]));
    const released = _withAddressRule(own, MENSCHEN_REGISTER_FELD.unterFelder.filter((u) => u.ersetztDurch).map((u) => u.id), anschriftFuerAusgabe(e));
    return Object.freeze({ details: _releasedDetails(_contactRows(format), released, _menschFeldLabel) });
  }));
}
// The emergency contacts as a file (vCard 4.0); the QR code stays vCard 3.0.
function cardContactsFile() { return _formatInternalText(_cardWay('contacts').function); }

/* Kontakte und Termine auch als PDF (Regel Maschine, PDF, QR; 28.11.2026). Das PDF zeigt dieselben Angaben wie die Datei, eine Zeile
   je Angabe; die Datei hängt byte-gleich als Quelle am PDF (ISO 32000-1 §7.11.4, AFRelationship Source). Den Weg in der Ausgabewahl
   gibt `_formatExportDownload` über `pdf(optionen, aus, dateiname)` an der Format-Definition. Probe: tests/format-pdf-vcard-ics.test.js */
function _menschFeldLabel(id) {
  const f = MENSCHEN_REGISTER_FELD.unterFelder.find((u) => u.id === id);
  return anzeigeName(f && f.label, STRINGS.anzeigeSammelFeld);   // ohne Beschriftung der Sammelname, nie die Kennung
}
// Zeichnet das PDF eines Registry-Formats aus seinem Modell und hängt die fertige Datei `aus.inhalt` an. Ohne Modell kein leeres PDF.
function _formatPdfAusgeben(def, aus, dateiname, modell, opt) {
  if (!modell) { if (ui && ui.toast) ui.toast(def.toastLeer || STRINGS.exportFertig, 'info'); return Promise.resolve(undefined); }
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    if (ui && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info'); return Promise.resolve(undefined);
  }
  const doc = new window.jspdf.jsPDF(_pdfPage('seite', 'pt', blattformat()));
  doc.setProperties({ title: modell.titel });
  _pdfSchriftPruefungInstallieren(doc);   // U2-ADR-263
  _pdfArchivfassungInstallieren(doc);   // PDF/A-2b, mit eingebetteter Datei PDF/A-3b
  drawFlowSheet(doc, 'depot', modell, anlassPdfMeta({ anlass: { titel: modell.titel } }));
  const funde = _pdfSchriftLueckenBuendeln(doc);
  if (funde.length) { _pdfSchriftlueckeWarnen(funde); return Promise.resolve(undefined); }
  _pdfAnhangEinbetten(doc, aus.inhalt, dateiname, 'quelle', null, aus.mime);   // die Datei byte-gleich am PDF
  vereinbarungPdfAnhang(doc);   // MyTerms Teil C: die Bedingung reist mit
  return pdfAusgabeBlob(doc, opt && opt.zweck).then((blob) => (blob ? dateiAusgeben(blob, String(dateiname).replace(/\.[^.]+$/, '') + '.pdf', 'application/pdf') : 'abgebrochen'));
}

/* DER WORD-EXPORT IST AM 21.08.2026 ENTFALLEN (Entscheidung „Drei Zwecke, drei Ausgabewege",
   Zug 3). Hier standen `flowDocxExport` und die Zeichenstelle, die `window.docx` las.

   WARUM DAS KEIN VERLUST IST, sondern eine Buchführung: `window.docx` wurde NIE zugewiesen —
   Befund C-4 vom 26.07.2026, wörtlich „fünfmal gelesen und nie zugewiesen"; die Bibliothek stand
   in `THIRD_PARTY_LICENSES` bis heute als `pending-inline`. Der Zwei-Schritt-Dialog wurde am
   25.07. gebaut, die Bibliothek nie. **Der Weg war seit Wochen faktisch dasselbe wie
   herausgenommen — es fehlte die Entscheidung.**

   WAS BLEIBT UND WARUM: `docxBereichModell` steht weiter unten. Es ist das DATENMODELL, nicht das
   Zeichnen, und es ist der einzige Ort, an dem die Verweis-Anreicherung
   (`_verweisExportZeile`, E2 D0) über einen GANZEN Bereich läuft — der Notfallkern wendet sie
   allein auf seine Allowlist an. Fünfzehn Proben hängen daran. Ob es umbenannt, umgehängt oder
   gestrichen wird, ist gemessen und vorgelegt, nicht hier entschieden.

   DER VIERTE ZWECK ENTFÄLLT NICHT, ER WANDERT: angepasst wird im Generator, bevor das Dokument
   herauskommt — das gehört in die Anwendung, nicht in ein zweites Programm. */
function docxBereichModell(sektorId, optionen) {
  // Katalog, nicht Anzeige — B2, 16.09.2026: in Pro ruht ein Bürger-Bereich ohne Werte; die Frage hier ist eine Datenfrage (tests/privat-pro-daten-antworten.test.js).
  const sek = _sektorAusKatalog(sektorId);
  if (!sek) return null;
  const inklSensibel = !!(optionen && optionen.sensibel);
  const daten = (data && data.sektoren[sektorId]) || {};
  const zeilen = [];
  let ohneNamen = false;
  /* EINE ZEILENREGEL FÜR EINGEBAUTE UND ANGEDOCKTE FELDER (A446, Zug 1 — 21.08.2026).
     Sie stand bis heute inline in der Sektionsschleife. Herausgezogen ist sie aus demselben
     Grund wie beim PDF-Zwilling: der angedockte Durchgang unten darf NICHT über einen zweiten
     Pfad laufen, sonst gäbe es eine zweite Stelle, an der die Sensibel-Prüfung anders ausfallen
     kann. Der Rumpf ist unverändert übernommen — `continue` wird zu `return`, sonst nichts. */
  const zeileFuer = (f, geschw) => {   // geschw: Geltungsbereich der Tore (SICHTBARKEIT-KASKADE)
      /* TOR-IN-DER-DEFINITION (26.09.2026): ein Feld hinter dem Tor seiner Definition (`verborgenWenn`, die Negativ-Form der
         Assistenten) steht hier nicht — wie am Bildschirm. Bewusst NUR das negative Tor: `sichtbarWenn` ohne beantwortete Diskriminante
         prüft dieses Modell weiter nicht (tests/verweis-export-regel.test.js hängt daran); das ist eine eigene Frage. Der Word-Export
         selbst ist seit 21.08. entfallen (s. oben) — geschlossen, damit das Modell nicht mit der Lücke wieder angehängt wird
         (WORD-OHNE-TOR, NIEDRIG). Probe: tests/tor-in-der-definition.test.js [G4·Word]. */
      if (f.verborgenWenn && verborgenWennTrifft(f.verborgenWenn, daten)) return;
      if (!inklSensibel && feldIstSensibel(f, sektorId)) {   // schema- ODER nutzer-sensibel zurückhalten; Opt-in schaltet frei
        // Dieselbe Aussage wie im PDF-Zwilling (`_bereichSektionenModell`): vorhanden, aber zurückgehalten.
        if (feldSichtbar(f, daten, geschw) && feldEingetragen(f, feldRohwert(sektorId, f.id, daten))) {
          if (feldDaseinIstInhalt(sektorId, f.id)) ohneNamen = true;   // wie im PDF-Zwilling: nie der Name, am Ende eine neutrale Zeile
          else zeilen.push({ label: f.label, wert: STRINGS.zurueckgehaltenVorhanden });
        }
        return;
      }
      const gespeichert = feldRohwert(sektorId, f.id, daten);   // M1 Zug 5/Zug 1 — die EINE Auflösung
      const roh = inklSensibel ? gespeichert : _ohnePrivateMitRolle(sektorId, f.id, gespeichert);
      if (!feldEingetragen(f, roh)) {
        /* Kette Auftrag 1, Zug 1 (20.08.2026): Das DOCX trug die ausdrückliche Verneinung BISHER
           NIE — auch nicht mit sensiblen Daten (A366, Zug 3: „keine Zurückhaltung, sondern eine
           Auslassung"). Ein Feld, das nur die dritte Aussage trägt, ist für `feldEingetragen`
           schlicht leer. Dieselbe Zeile und dieselbe Bedingung wie im PDF-Zwilling
           (`_bereichSektionenModell`), damit die zwei Wege dasselbe sagen. */
        if (_ausdruecklichKeineErlaubt(sektorId, f.id) && ausdruecklichKeineGesetzt(sektorId, f.id)) {
          const datumAK = (ausdruecklichKeineDatum(sektorId, f.id) || '').slice(0, 10);
          zeilen.push({ label: f.label, wert: satzMit(STRINGS.ausdruecklichKeinePdfZeile, { datum: datumAK }) });
        }
        return;
      }
      // E2 D0 (15.07.2026): Verweis-Export-Regel — Felder mit `verweisZweck` (Top-Level ref/
      // refMehrfach) bzw. Listen-Unterfelder mit `verweisZweck` (z. B. fachaerzte.arzt,
      // vollmachten.bevollmaechtigter) reichern den bisherigen bloßen Namen um die für ihren
      // Zweck erlaubten Register-Felder an (s. verweisExportFelder). Andere Felder unverändert.
      /* Teil C, Weg DOCX (08.11.2026): wie im Bereichs-PDF trägt die Freigabe der Person an einem von sich aus geschützten
         Listenfeld die Unterfelder; eine engere Rücknahme am Unterfeld gilt weiter. */
      const feldFreigabe = feldFreigabeTraegtUnterfelder(f, sektorId);
      let wert;
      if (f.verweisZweck && f.typ === 'ref') {
        wert = _verweisExportZeile(f.entitaet || 'person', f.verweisZweck, roh) || feldWertText(f, roh);
      } else if (f.verweisZweck && f.typ === 'refMehrfach') {
        const arr = Array.isArray(roh) ? roh : [];
        wert = listedGroups(arr.map(e => _verweisExportZeile(f.entitaet || 'person', f.verweisZweck, e)).filter(Boolean)) || feldWertText(f, roh);
      } else if (f.typ === 'liste' && Array.isArray(f.unterFelder) && f.unterFelder.some(u => u.verweisZweck)) {
        const liste = Array.isArray(roh) ? roh : [];
        wert = listedGroups(liste.map(e => _verweisListenEintragZusammenfassung(f, e, { sektorId, inklSensibel, feldFreigabe })).filter(Boolean)) || STRINGS.leerZustand;
      } else {
        wert = feldWertText(f, roh, { sektorId, inklSensibel, feldFreigabe });
      }
      zeilen.push({ label: f.label, wert });
  };
  for (const s of (sek.sektionen || [])) {
    for (const f of (s.felder || [])) zeileFuer(f, bereichFelder(sek));
  }
  /* ── DER WEG INS WORD-DOKUMENT für angedockte Felder (A446, Zug 1) ─────────────────────
     DER BEFUND, gemessen am 21.08. mit `tools/andock-papierweg-messen.js` und mit
     Positivkontrolle je Ausgabe: Von den drei Ausgaben trugen ZWEI den angedockten Weg
     bereits — das Gesamt-PDF seit A389 Zug 3, der JSON-Vollexport ohnehin. **Allein das
     DOCX war leer**, und zwar vollständig: ein angedockter Bereich lieferte ein Word-
     Dokument mit Überschrift und ohne eine einzige Zeile.

     WARUM DAS NIEMANDEM AUFFIEL: der Kommentar über dieser Funktion sagt seit dem 20.08.
     „dieselbe Zeile und dieselbe Bedingung wie im PDF-Zwilling (`_bereichSektionenModell`),
     damit die zwei Wege dasselbe sagen" — und meinte damit die ausdrückliche Verneinung.
     Der Zwilling bekam am selben Tag den angedockten Durchgang, dieser hier nicht. Zwei
     Hälften gebaut, das verbindende Stück fehlt, beide Seiten sehen für sich in Ordnung aus.

     ÜBER DIESELBE AUFLÖSUNG wie beim Zwilling, nicht über eine zweite: `_templateAbschnitte`
     gruppiert wie am Bildschirm, `_templateDefAlsFeld` macht daraus die Feld-Form — und
     `zeileFuer` oben ist dieselbe Regel wie für ein eingebautes Feld. Die Sensibel-
     Zurückhaltung gilt damit unverändert, sie hängt an `feldIstSensibel(feld, sektorId)`.

     KEINE ABSCHNITTS-ÜBERSCHRIFTEN: das DOCX-Modell trägt EINE Zeilenliste je Bereich und
     kennt Sektionen auch für eingebaute Felder nicht (`{ titel, zeilen }`). Die Gruppierung
     wird hier nicht erfunden — sie wäre eine Formänderung am Word-Dokument und gehört
     nicht in eine Reparatur. Die Reihenfolge ist die des Bildschirms: Kern-Felder, dann
     die angedockten Abschnitte in ihrer Gruppenfolge. */
  for (const gruppe of _templateAbschnitte(sektorId)) {
    // Angedockte Kopie (`_templateDefAlsFeld`): ohne Geltungsbereich, ihre Tore lesen den Rohwert wie bisher.
    for (const def of gruppe.felder) zeileFuer(_templateDefAlsFeld(def), null);
  }
  if (ohneNamen) zeilen.push({ label: STRINGS.exportNichtMitgeschicktLabel, wert: STRINGS.zurueckgehaltenVorhanden });
  return { titel: sek.label, zeilen };
}
/* KATALOG, NICHT ANZEIGE-INDEX (16.09.2026, Katalog-Schnitt K2) — die Definition eines Feldes
   ist eine Datenfrage: sie sagt, wie ein Wert zu lesen, zu formatieren und einzuordnen ist.
   Ein Produkt, das den Bereich nicht ZEIGT, hat darüber nichts zu sagen. Vorher lieferte diese
   Auflösung in Pro `undefined` für jedes Feld der ruhenden Bürger-Bereiche — Werte, die in der
   geöffneten Datei stehen, wurden dort als „unbekanntes Feld" behandelt. Dieselbe Trennung wie
   bei der Modul-Prüfung (`_sektorImKatalog`) und beim Katalog-Lookup in `depotNormalisieren`. */
function _feldDef(sektorId, feldId) {
  const sek = _sektorAusKatalog(sektorId);
  if (!sek) return undefined;
  return (sek.sektionen || []).flatMap(s => s.felder || []).find(f => f.id === feldId);
}

// Kehrt feldWertText für SKALARE Feldtypen um: Anzeige-Text/Roh-Eingabe → gespeicherter Wert.
// text/textarea/datum → getrimmter String; auswahl → Options-Wert (über Label ODER Wert
// gefunden, damit Export-Label UND maschineller Schlüssel akzeptiert werden). ref/liste laufen
// nicht hierüber (Listen über den eigenen Pfad). Bereits-Objekt (Voll-Depot) bleibt unberührt.
function _wertAusText(feld, eingabe) {
  if (eingabe == null) return '';
  if (typeof eingabe === 'object') return eingabe;                 // schon gespeicherte Form (Voll-Depot / Array)
  if (feld && feld.typ === 'mehrfachauswahl') {
    // Importierter „Label, Label"-String → Array der Werte (Label ODER Schlüssel akzeptiert). Unbekanntes
    // bleibt als Freitext erhalten (verlustfrei). Bereits-Array käme oben als object durch.
    const opts = Array.isArray(feld.optionen) ? feld.optionen : [];
    return String(eingabe).split(',').map(t => t.trim()).filter(Boolean).map(t => {
      const o = opts.find(x => x.wert === t || (x.label && String(x.label).toLowerCase() === t.toLowerCase()));
      return o ? o.wert : t;
    });
  }
  // Ein Feld, das von Text zur Liste wurde (Schema 111): ein Text aus einem älteren Format wird Zeile 1, wie in der Migration.
  const _zuListe = _listenUnterfeldFuerText(feld);
  if (_zuListe) { const s = String(eingabe).trim(); return s ? [{ id: uuidV4(), [_zuListe]: s }] : ''; }
  if (feld && feld.typ === 'auswahl') {
    const s = String(eingabe).trim();
    const opt = (Array.isArray(feld.optionen) ? feld.optionen : [])
      .find(o => o.wert === s || (o.label && String(o.label).toLowerCase() === s.toLowerCase()));
    return opt ? opt.wert : s;
  }
  /* A43 (29.07.2026) — codeListe: Freitext wird ein CHIP, nie ein String.
     GEMESSEN ⟦M⟧: `B16_FELDER` zielt mit drei Einträgen auf Code-Listen-Felder, und
     der Altimport schrieb über diesen Zweig Strings hinein — `allergien: "Penicillin"`,
     `krankheiten: "Diabetes mellitus Typ 2"`, `medikamente: "Ramipril 5 mg morgens"`. Der Wert
     stand danach im Depot und am Bildschirm, WÄHREND das FHIR-Dokument „Keine Allergien
     hinterlegt" behauptete (U2-ADR-105, dreifach). Bei einer Allergie ist die Folge nicht
     Datenverlust, sondern eine Verneinung, auf die sich jemand verlässt.

     KEIN ERFUNDENER CODE. Der Chip trägt nur `text`; ein `code`-Slot entsteht ausschliesslich
     dort, wo ein echter Listen-Treffer bestätigt ist (`chipAusEingabe`). Eine Zuordnung zu
     raten waere schlimmer als keine — ein falscher klinischer Code liest sich wie eine Diagnose.

     NICHT AM KOMMA GESPLITTET, anders als `mehrfachauswahl`. Dort ist die Wertemenge bekannt
     und ein Komma trennt sicher; hier ist der Text frei, und „Ramipril 5 mg, morgens" oder
     „Diabetes mellitus, Typ 2" zerfiele in zwei erfundene Einträge. Verlustfrei heisst hier:
     EIN Eintrag, genau der Text, der kam. Wer ihn teilen will, teilt ihn am Bildschirm.

     `codeListe` IST EIN ATTRIBUT, KEIN TYP — die drei Felder tragen `typ: 'text'` und daneben
     ein `codeListe`-Attribut, das die zustaendige Liste benennt. Eine erste Fassung dieses
     Zweigs prüfte `feld.typ === 'codeListe'` und hätte nie gegriffen; gefunden nur, weil die
     Felddefinition nachgelesen wurde statt der Auftragsformulierung geglaubt.
     (Die Listen-Namen stehen bewusst NICHT in diesem Kommentar: der Andock-Waechter sucht sie
     im Kern und unterscheidet Kommentar nicht von Daten.)

     ÜBER `chipAusEingabe`, den Weg der manuellen Eingabe — kein zweiter Erzeuger daneben.
     `codeWertAus` matcht EXAKT gegen `anzeigeName` und Synonyme (gemessen, kein Fuzzy): ein
     Treffer bekommt seinen echten Code, alles andere wird ein reiner Text-Chip. Damit ist
     „kein erfundener Code" nicht bloss zugesichert, sondern von der Mechanik getragen. */
  if (feld && feld.codeListe) {
    const chip = chipAusEingabe(feld.codeListe, eingabe);
    return chip ? [chip] : [];
  }
  // refMehrfach-Feld (U2-ADR-072): ein importierter Klartext-Name → EIN Listen-Eintrag {override} im Array
  // (derselbe override-Mechanismus wie ref, nur als Array — Grundlage des B16-Import-Nachzugs für Notfallkontakte).
  if (feld && feld.typ === 'refMehrfach') return [{ override: String(eingabe).trim() }];
  // ref-Feld: ein importierter (Klartext-)Name ohne passende Entität wird als Freitext-„override"
  // gesetzt — derselbe Mechanismus wie eine manuelle Namens-Eingabe (U2-ADR-008). Kein erfundenes ref.
  if (feld && feld.typ === 'ref') return { override: String(eingabe).trim() };
  return String(eingabe).trim();
}

// Umkehrung von baueAusMapping: liest aus dem Quell-Objekt (Format-Feld → Wert) die Sektor-Felder
// zurück. Nutzt DIESELBE Mapping-Tabelle wie der Export; ein optionales `rueck` kehrt eine
// `transform`-Funktion um (z. B. [v] → v). Liefert [{ sektorId, feldId, wert }] in gespeicherter Form.
function _ausMappingZurueck(sektorId, mapping, quelle) {
  const out = [];
  if (!quelle || typeof quelle !== 'object') return out;
  for (const m of mapping) {
    if (!Object.prototype.hasOwnProperty.call(quelle, m.ziel)) continue;
    /* Schnitt Glied 2, Etappe 2f (22.08.2026) — „Weglassen, nicht Umbelegen". Ohne diese Zeile
       liefe ein totes Ziel-Feld (m.feld existiert nicht mehr im Katalog von sektorId) klaglos
       durch: _wertAusText(undefined, roh) gibt den Rohwert unverändert zurück, und der Aufrufer
       (sektorFeldSetzen) schreibt ihn in einen für niemanden sichtbaren Phantom-Slot — dieselbe
       Fehlerklasse wie B16_FELDER vor Etappe 2b. Dieser EINE Funnel bedient sechs Mapping-
       Tabellen (formatZuordnung('vc-identitaet'), formatZuordnung('vc-finanzen'), formatZuordnung('vc-sozialversicherung'),
       formatZuordnung('xoev-verwaltung'), formatZuordnung('edci-bildung'), formatZuordnung('xmeld-identitaet')) UND jede benutzer-
       definierte Format-Zuordnung (U2-ADR-146) — ein Wächter hier schließt die Lücke für alle
       zugleich. Heute kein einziger Eintrag tot (s. Bericht) — der Wächter ist rein vorbeugend. */
    if (!_feldDef(sektorId, m.feld)) continue;
    let roh = quelle[m.ziel];
    /* Kette, Auftrag 5, Zug 1: `alsListe` bildet die GANZE Liste ab. Der Verlust-Zähler reist
       am Eintrag mit (`verloren`), damit der Einlassweg ihn benennen kann, statt ihn zu
       schlucken. `rueck` (der alte Weg) bleibt für Mappings ohne `alsListe` unverändert. */
    if (m.alsListe) {
      const r = _formatListeAufFeld(typeof m.rueck === 'function' ? m.rueck(roh) : roh, _feldDef(sektorId, m.feld));
      if (r.wert === undefined) continue;
      const eintrag = { sektorId, feldId: m.feld, wert: r.wert };
      if (r.verloren > 0) eintrag.verloren = r.verloren;
      out.push(eintrag);
      continue;
    }
    if (typeof m.rueck === 'function') roh = m.rueck(roh);
    if (roh == null || roh === '') continue;
    out.push({ sektorId, feldId: m.feld, wert: _wertAusText(_feldDef(sektorId, m.feld), roh) });
  }
  return out;
}

/* ── ICS-Import ENTFERNT (C7/U2-ADR-118, Weg 1) ───────────────────────────────
   `parseICS` + `_icsDatumZuIso` + `_icsFelder` lasen einen Kalender zurück in
   `vorsorge.testament_datum` (ein Flachfeld, mit U2-ADR-096 abgeschafft). Ein Kalender-
   eintrag ist ein ABKÖMMLING des Depots, keine Quelle — der Reimport hielt nur den
   Round-Trip eines toten Feldes am Leben. ICS ist jetzt REINER EXPORT (`nurExport`, s.
   formatListe('export')); das Import-Format `ics-vorsorge` und `STRINGS.importIcsLabel` sind
   entfallen. NICHT betroffen: der FHIR-Import (xShare Deliverable 4) — ein anderer Pfad. */


/* The area whose template carries the field `feldId`; null when no loaded area does. */
function _areaWithField(feldId, opt) {
  const fuehrt = (sek) => !!(sek && (sek.sektionen || []).some((s) => (s.felder || []).some((f) => f && f.id === feldId)));
  const ausDatei = (sek) => _BEREICHS_MODUL_HERKUNFT[sek.id] === 'datei';   // ein Bereich „aus der Datei“ gewinnt keine Suche gegen einen Bereich des Produkts oder seines Katalogs
  const geladen = Object.values(SEKTOR_BY_ID).filter(fuehrt);
  const eigener = geladen.find((sek) => !ausDatei(sek));
  if (eigener) return eigener.id;
  /* `opt.katalog`: wer nach DATEN fragt (die Ausgabe), sucht nach dem Anzeige-Index im Katalog weiter, in der Reihenfolge von
     _sektorAusKatalog. Ein ruhender Bereich (Pro, bis er geweckt ist) steht nur dort; seine Angaben gehen trotzdem hinaus. Der
     Einleser fragt ohne `katalog` nach den geladenen Bereichen (A5). Probe: [IPS·Ruhender Bereich]. */
  if (opt && opt.katalog) {
    const weitere = [].concat(Array.isArray(SEKTOREN) ? SEKTOREN : [], Array.isArray(_BEREICHS_MODUL_REGISTRY) ? _BEREICHS_MODUL_REGISTRY : []);
    for (const sek of weitere) if (fuehrt(sek) && !ausDatei(sek)) return sek.id;
    for (const [id, sek] of Object.entries(_BEREICHE_NATIV_DEFINITIONEN)) if (fuehrt(sek)) return id;
  }
  if (geladen.length) return geladen[0].id;
  return null;
}
/* ── Mini-XML-Parser (Import-Welle 2, dependency-frei, Namensraum-agnostisch) ──────
   Welle 2 liest externe XML-Standards (CAMT.053-Kontoauszug, XMeld-Meldewesen). Der
   Offline-Test-Harness (und manche Browser-Kontexte) haben keinen DOMParser; daher ein
   kleiner, reiner JS-Parser — dieselbe Linie wie der vCard-Leser in formats/vcard.js (Text rein,
   Struktur raus). KEINE externe Bibliothek (Netz blockiert). Liefert einen Knoten
   { name (localName ohne Präfix), attrs, kinder[], text, inhalt[] } oder null bei nicht-XML.
   `inhalt[]` = GEORDNETE Kind-Folge ({t:'t',s} Text | {t:'e',el} Element) — additiv neben `text`
   (konkateniert) und `kinder` (nur Elemente), damit Misch-Inhalt (Text ⇄ Element) treu bleibt;
   bestehende Konsumenten (CAMT/XMeld über _xText/_xKind) unberührt.
   Krypto-Pfad NIE berührt. */
function _xmlLocalName(n) { const i = n.indexOf(':'); return i >= 0 ? n.slice(i + 1) : n; }
function _xmlDecode(s) {
  return String(s == null ? '' : s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&amp;/g, '&');
}
function parseXML(text, streng) {
  const src = String(text == null ? '' : text);
  const len = src.length;
  let i = 0;
  // Härtung (U2-ADR-076): fremde/malformte Eingabe darf NICHT hängen. Zwei Backstops zusätzlich
  // zum Fortschritts-Wächter je Zweig: (a) harte Iterations-Obergrenze an die Eingabelänge
  // gebunden, endlich; (b) Verschachtelungs-Obergrenze (Stack-Schutz). Überschreitung wirft →
  // unten gefangen → null („nicht parsebar", der Aufrufer zeigt den ehrlichen Hinweis).
  // streng=true (Alles-oder-nichts, U2-ADR-076): JEDE Abweichung von wohlgeformtem XML — Stray-
  // Zeichen im Tag, unbeendetes Anführungszeichen/CDATA/Kommentar, nicht geschlossenes Tag/Element,
  // Inhalt nach der Wurzel — wirft → null. „Nicht sauber-vollständig parsebar heißt nicht darstellbar."
  // Verhindert das stille Rendern von Bruchstücken (verlorener Fließtext). Der lenient-Pfad (ohne
  // streng, z. B. CAMT/XMeld) bleibt unverändert — alle streng-Prüfungen sind gated.
  let ops = 0;
  const OPS_MAX = (len + 1) * 16 + 1024;
  const TIEFE_MAX = 512;
  function grenze() { if (++ops > OPS_MAX) throw new Error('xml-iterationsgrenze'); }
  function streit(m) { if (streng) throw new Error('xml-form:' + m); }
  function skipMisc() {
    while (i < len) {
      grenze();
      if (src.startsWith('<?', i)) { const e = src.indexOf('?>', i); if (e < 0) streit('pi-unbeendet'); i = e < 0 ? len : e + 2; }
      else if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i); if (e < 0) streit('kommentar-unbeendet'); i = e < 0 ? len : e + 3; }
      else if (src.startsWith('<!', i)) { const e = src.indexOf('>', i); if (e < 0) streit('deklaration-unbeendet'); i = e < 0 ? len : e + 1; }
      else if (/\s/.test(src[i])) i++;
      else break;
    }
  }
  function parseNode(tiefe) {
    if (tiefe > TIEFE_MAX) throw new Error('xml-verschachtelungsgrenze');
    i++;                                                  // '<'
    let ne = i;
    while (ne < len && !/[\s/>]/.test(src[ne])) { grenze(); ne++; }
    const node = { name: _xmlLocalName(src.slice(i, ne)), attrs: {}, kinder: [], text: '', inhalt: [] };
    i = ne;
    while (i < len && src[i] !== '>' && !src.startsWith('/>', i)) {
      grenze();
      const vorAttr = i;                                  // Fortschritts-Wächter: kein Zweig lässt i stehen
      if (/\s/.test(src[i])) { i++; continue; }
      let an = i; while (an < len && !/[\s=/>]/.test(src[an])) { grenze(); an++; }
      const aName = src.slice(i, an); i = an;
      while (i < len && /\s/.test(src[i])) { grenze(); i++; }
      if (src[i] === '=') {
        i++; while (i < len && /\s/.test(src[i])) { grenze(); i++; }
        const q = src[i];
        if (q === '"' || q === "'") { const e = src.indexOf(q, i + 1); if (e < 0) streit('attributwert-unbeendet'); node.attrs[_xmlLocalName(aName)] = _xmlDecode(src.slice(i + 1, e < 0 ? len : e)); i = e < 0 ? len : e + 1; }
        else { let ve = i; while (ve < len && !/[\s/>]/.test(src[ve])) { grenze(); ve++; } node.attrs[_xmlLocalName(aName)] = _xmlDecode(src.slice(i, ve)); i = ve; }
      }
      if (i === vorAttr) { streit('zeichen-im-tag'); i++; }  // malformed (einzelnes '/' o. Ä.): Zeichen überspringen statt Endlosschleife
    }
    if (i >= len) streit('tag-offen');
    if (src.startsWith('/>', i)) { i += 2; return node; }  // selbstschließend
    i++;                                                  // '>'
    let geschlossen = false;
    while (i < len) {
      grenze();
      if (src.startsWith('</', i)) { const e = src.indexOf('>', i); if (e < 0) streit('endtag-unbeendet'); i = e < 0 ? len : e + 1; geschlossen = true; break; }
      if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i); if (e < 0) streit('kommentar-unbeendet'); i = e < 0 ? len : e + 3; continue; }
      if (src.startsWith('<![CDATA[', i)) { const e = src.indexOf(']]>', i); if (e < 0) streit('cdata-unbeendet'); const cd = src.slice(i + 9, e < 0 ? len : e); node.text += cd; node.inhalt.push({ t: 't', s: cd }); i = e < 0 ? len : e + 3; continue; }
      if (src[i] === '<') { const kind = parseNode(tiefe + 1); node.kinder.push(kind); node.inhalt.push({ t: 'e', el: kind }); continue; }
      let e = src.indexOf('<', i); if (e < 0) e = len; const tx = _xmlDecode(src.slice(i, e)); node.text += tx; node.inhalt.push({ t: 't', s: tx }); i = e;
    }
    if (!geschlossen) streit('element-offen');
    return node;
  }
  // Abbruch (Grenze überschritten, Stack, malformed) ist ein sauberer Zustand: null, kein Absturz.
  try {
    skipMisc();
    if (i >= len || src[i] !== '<') return null;
    const wurzel = parseNode(0);
    if (streng) { let j = i; while (j < len && /\s/.test(src[j])) j++; if (j < len) throw new Error('xml-nach-der-wurzel'); }
    return wurzel;
  } catch (e) { return null; }
}
// Navigations-Helfer (alle Namensraum-agnostisch über localName).
function _xKind(node, name) { return (node && node.kinder) ? node.kinder.find(k => k.name === name) : undefined; }
function _xKinder(node, name) { return (node && node.kinder) ? node.kinder.filter(k => k.name === name) : []; }
function _xText(node) { return node ? String(node.text || '').trim() : ''; }
function _xTief(node, name) {                              // erster Nachfahre beliebiger Tiefe
  if (!node || !node.kinder) return undefined;
  for (const k of node.kinder) { if (k.name === name) return k; const t = _xTief(k, name); if (t) return t; }
  return undefined;
}
function _xAlleTief(node, name, aus) {                     // alle Nachfahren dieses Namens, in Dokumentfolge
  const r = aus || [];
  if (!node || !node.kinder) return r;
  for (const k of node.kinder) { if (k.name === name) r.push(k); else _xAlleTief(k, name, r); }
  return r;
}
// Datum aus XML (ISO YYYY-MM-DD oder YYYY-MM-DDThh:mm:ss) → reines ISO-Datum (Datum-Feld-Form).
// CC-02: gilt für Geburtsdatum (Verwaltung) UND Buchungsdatum (CAMT) — geteilter Aufrufer, deshalb ein
// optionaler `jahrMin` (Aufrufer entscheidet den Kontext); ohne Angabe der weite Default. Kein
// keineZukunft (Buchungsdatum kann je nach Kontostand-Export knapp in der Zukunft liegen).
function _xmlDatumIso(d, jahrMin) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '').trim());
  const iso = m ? m[1] + '-' + m[2] + '-' + m[3] : String(d || '').trim();
  return _datumPlausibel(iso, false, jahrMin) ? iso : '';
}

/* ── Parser: Voll-Depot-JSON (Wiederherstellung — Umkehrung von vollExportJSON) ── */
// Akzeptiert die Voll-Export-Hülle { _typ:'vivodepot-klartext-export', depot } ODER direkt ein
// Depot-Objekt (mit .sektoren). null, wenn nichts Brauchbares.
function _vollDepotParsen(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { return null; }
  let d = null;
  if (obj && obj._typ === 'vivodepot-klartext-export' && obj.depot && obj.depot.sektoren) d = obj.depot;
  else if (obj && obj.sektoren && typeof obj.sektoren === 'object') d = obj;
  if (!d) return null;
  /* A4 (IMPORT-VERWIRFT-OHNE-ANZEIGE, 04.11.2026) — ein Depot aus einer neueren Fassung wird nicht gelesen. _vollDepotFelder
     kennt nur die Bereiche und Felder DIESER Fassung; was die neuere dazu brachte, fiele still weg. Ein Grund, keine Felder. */
  if (typeof d.schemaVersion === 'number' && d.schemaVersion > SCHEMA_VERSION_AKTUELL) return { abgewiesen: 'depot-zu-neu' };
  /* Kennungs-Umbau 15.09.2026: ein Export aus einem älteren Stand trägt die Sektoren unter den
     alten (deutschen) Kennungen. Beim Öffnen einer Datei hebt depotNormalisieren() ihn über die
     Schema-Kette (Stufe 81) auf den heutigen Stand — der Einlese-Weg „Ganzes Depot" muss dieselbe
     Kette gehen, sonst findet _vollDepotFelder keine einzige Kennung und die Bürgerin bekommt
     „keine Angaben" für ihr eigenes altes Depot (gefunden an tests/e2e/v515-testdepot-browser-
     rundlauf.spec.js). Ohne schemaVersion wird nichts angehoben — dann ist es kein Voll-Export. */
  /* IMPORT A6 (07.11.2026): wirft die Migration, wird nichts eingelesen — nicht der halb gehobene Stand. Statt des Depots
     kommt dann { migrationFehler: <Ergebnis> } zurück; der Einlese-Weg „Ganzes Depot“ weist die Datei mit eigenem Satz ab. */
  if (typeof d.schemaVersion === 'number' && d.schemaVersion < SCHEMA_VERSION_AKTUELL) {
    const kopie = JSON.parse(JSON.stringify(d));
    const mig = _migrationVersuchen(kopie);
    if (!mig.ok) return { migrationFehler: mig };
    d = kopie;
  }
  /* Feld-Umzüge (U2-ADR-479, U2-ADR-517) auch bei gleicher Schemanummer: ein Export, der noch Werte am alten Ort trägt, findet sie
     sonst nicht. Die Funktion ist idempotent; nach der Schema-Kette gibt es nichts mehr zu ziehen. */
  _feldUmzuegeAnwenden(d, FELD_UMZUEGE);
  return d;
}
/* ══ VOLLIMPORT-SCHLÜSSEL-KLASSIFIKATION (Auftrag „Vollimport ist kein Vollimport",
   11.09.2026, nach dem Befund einer anderen Sitzung: derselbe echte Umzug-Test — Depot füllen,
   exportieren, in eine frische Datei einlesen, vergleichen — fand 45 von 48 Schlüsseln verloren). ═

   Export entscheidet über PREISGABE (welche Bürgerdaten dürfen eine verschlüsselte Datei
   verlassen). Import entscheidet über PORTABILITÄT (welche Schlüssel gehören zur Bürgerin und
   reisen mit ihr, welche gehören zu DIESER Datei/Sitzung und bleiben zurück). Zwei verschiedene
   Fragen — darum zwei eigene Register, keine Wiederverwendung der VOLLEXPORT_*-Listen.

   BIAS, ausdrücklich von der Produktentscheidung gesetzt: im Zweifel MITNEHMEN. Ein Datum zu
   viel ist heilbar (die Bürgerin löscht es); ein verlorenes ist es nicht.

   Jeder Schlüssel aus `leeresDepot()` steht in GENAU einer der beiden Listen — der Wächter
   `tests/vollimport-schluessel-abdeckung.test.js` erzwingt das für jeden NEUEN Schlüssel; ohne
   ihn wiederholt sich, was seit dem 20.08.2026 passiert ist (derselbe Befund für
   `feldDefinitionen` allein behoben, das Muster dahinter nie angesehen). */
// Fünf Schlüssel tragen bereits eine EIGENE Merge-Semantik (id-erhaltendes Register, Namensraum-
// geschützte Definitionen …) und laufen NICHT über die generische `rest`-Kopie unten — hier nur
// zur VOLLSTÄNDIGKEIT der Abdeckung mit aufgeführt, nicht zur erneuten Verarbeitung.
const VOLLIMPORT_MITNEHMEN_SCHLUESSEL = Object.freeze([
  'sektoren', 'feldDefinitionen', 'menschen', 'situationFeldDefinitionen', 'codeListen',
  // Priorität 1: das schwerste Einzelstück — die hochgeladenen Dateien selbst (U2-ADR-013).
  'mappe',
  // Priorität 2: ohne sie zeigt jedes `ref:institution`-Feld aus den bereits mitwandernden
  // Sektoren ins Leere — eine Referenz, kein leeres Feld (U2-ADR-008).
  'institutionen',
  'dokumente',                 // Prüftermine/Ablauf-Erinnerungen — echte Bürgerdaten (U2-ADR-014)
  'bevollmaechtigte',          // Vollmachts-Verwaltung am Anker — echte Bürgerdaten (U2-ADR-122)
  'verwalteteDepots',          // Sub-Depot-Verwaltung dieser Person — echte Bürgerdaten
  'empfaengerkreise',          // Nachlassplanung selbst, nicht nur ein Feld daneben (U2-ADR-156)
  'blattFelder',                // welche Angaben im Ernstfall sichtbar sein sollen — Vorsorge-Absicht (U2-ADR-157)
  ..._DEPOT_SCHLUESSEL_THEMEN.keys(),   // was ein Thema anmeldet: die Auswahl der Person für ein Blatt (Schema 101, U-7)
  'uebergabeProtokoll',        // jede tatsächliche Weitergabe eines Dokuments — Aussage über die Bürgerin (U2-ADR-120)
  'urheberschaft',             // wer wann eingetragen hat — ohne sie nach dem Umzug nicht mehr feststellbar (U2-ADR-005)
  'situationen',                // Notfall-/Anlass-Feldwerte der Bürgerin — echte Bürgerdaten (U2-ADR-012)
  'zusammenstellungen',        // WOFÜR die Bürgerin bündelt — Aussage über eine Lebenslage
  'anfragen',                   // wer sie wonach gefragt hat — Aussage über eine Lebenslage
  'todUebergangsWege',         // ihre eigene Übergangs-Entscheidung
  'ankerWechselEmpfehlung',    // an SIE gerichtete Empfehlung, nicht an die Datei
  'schwangerschaften',         // echte Bürgerdaten (ADR-088)
  'delegationsGeschichte',     // ihre eigene Delegations-Historie
  'angehoerigen_passwort_ort', // ihr eigener Klartext-Hinweis (nie das Passwort selbst)
  'bereicheVerwaist',          // echte Feldwerte — nur ihr Bereich ist der laufenden Liste unbekannt (U2-ADR-050)
  'feldDefinitionenVerwaist',  // reist MIT `bereicheVerwaist`: der Wert ohne Definition wäre gerettet und unlesbar
  'bereicheVerwaistIdentitaet', // der einzige Schnappschuss von Name/Icon des verwaisten Bereichs — nicht neu beschaffbar
  'ausdruecklichKeine',        // feldweise wie ihr Feld daneben: reist mit, was heute schon mitgeht (A363)
  'feldGueltigkeit',           // feldweise wie ihr Feld daneben — „gültig bis" ist eine Angabe über die Bürgerin
  // Angedockte Module/Register: dieselbe Einordnung wie am Export (VOLLEXPORT_STRUKTURELL_SCHLUESSEL)
  // — was DORT als „Struktur, kein Wert über die Bürgerin, aber nötig, damit das Depot nicht
  // plötzlich anders spricht" begründet ist, gilt am Import genauso: ohne sie kommt ein Depot an,
  // das seine eigenen bereits mitgewanderten Einträge nicht mehr einordnen kann.
  'rechtsraumModule', 'bereichsModule', 'situationsModule', 'wizardsModule', 'ereignisAchseModule',
  'angehoerigenVorlagenModule',   // U2-ADR-435 (ANG1): wie `situationsModule` — Beschreibung der Datei, reist mit
  'formatModule', 'institutionsArten', 'textsatzModule', 'bereichsIdentitaeten', 'bereichssatz',
  'herausgenommeneModule',   // Befund VORDEPOT-RUECKWEG: ohne ihn käme ein herausgenommenes Modul nach dem Umzug zurück
  'codes',            // Code-Andock-Vorrichtung je Feld — leer bis ein Template setzt, reist mit dem Feld
  'sensibelFelder',   // IHRE eigene Sensibilitäts-Entscheidung je Feld — eine Wahl der Bürgerin, keine Datei-Eigenschaft
  // Verweist per id auf `data.menschen[]`, und dieses Register wandert id-erhaltend mit
  // (U2-ADR-022) — die Referenz bleibt also gültig. Ohne sie verliert das Zieldepot, FÜR WEN es
  // steht, obwohl die Person selbst längst mitgewandert ist — derselbe Referenz-Fehler wie bei
  // `institutionen`, nur einen Schlüssel weiter.
  'inhaberPersonId',
  'anschriftVorschlaege',      // U2-ADR-467: offene Anschrift-Vorschläge — ohne sie entfiele die Prüfung, um die die Person gebeten wird
  'fragen',                    // U2-ADR-523: ihre Fragen an Menschen und Stellen samt Antworten — wie `anfragen` eine Aussage über eine Lebenslage
  'posteingang',               // U2-ADR-529: eingelesene Dateien vor der Zuordnung — Dateien wie die Mappe, sonst gingen sie beim Umzug verloren
  'messwerte',                 // Schema 110: die Messreihe ihrer Geräte — ohne sie gingen die Werte beim Umzug verloren
  'dokumentOrte',              // Bauplan Dokumente L1: die Ablageorte ihrer Dokumente — ohne sie stünde ein Dokument ohne seinen Ort da
  'eigeneWidersprueche',       // ihre eigenen Widersprüche gegen eine Vertretung — am Export beim Umzug mit (`{sensibel: true}`), am Import ebenso
]);
// U2-ADR-402 trägt die Begründung für jeden der folgenden acht Schlüssel als eigene
// Entscheidung nach — nicht nur als Code-Kommentar.
const VOLLIMPORT_DRAUSSEN_SCHLUESSEL = Object.freeze([
  // Datei-/Sitzungszustand, nicht Bürgerdatum — genau die Klasse, die die Entscheidung ausdrücklich ausnahm
  // („Sitzungszustand, Gerätebindung, Zeitstempel, Zähler, alles was an DIESER Datei hängt").
  'schemaVersion',   // beschreibt DIESE Datei-Struktur; ein frisches Zieldepot trägt bereits die eigene (ggf. neuere) — eine ältere fremde zu übernehmen wäre falsch, nicht nur überflüssig
  'kryptoVersion',   // beschreibt DIESES Datei-Kryptoschema; muss zur tatsächlichen Verschlüsselung des Zieldepots passen, nicht zur Quelle
  // ADR-068 v2, Klärung 4–11: „jedes Depot trägt seinen Typ" — die Verwaltungs-Rolle ist eine
  // Eigenschaft DIESER Datei in EINER Hierarchie (Anker/delegiert/verwaltet), keine portable
  // Eigenschaft der Bürgerin. Ein umgezogenes Depot beginnt als eigener Anker und bestimmt seine
  // Rolle selbst — es erbt sie nicht still von der Quelldatei.
  'verwaltungsTyp',
  '_letzterAnlass',                 // lokale Anlass-Spur dieser Sitzung
  '_wiedereinstiegHinweisGezeigt', // ob DIESES Depot den einmaligen Rückweg-Hinweis schon zeigte
  // Laut eigenem Kommentar an `leeresDepot()` „nirgends gelesen und nirgends angezeigt" — ein
  // überholter Rettungswert, den mitzugeben hieße, etwas Totes in eine Übergabe zu schreiben,
  // die niemand erwartet.
  'feldGueltigkeitGerettet',
  // U2-ADR-398: reist bereits am EXPORT nie mit (nicht einmal mit `{sensibel:true}`) — ein
  // reiner Produkt-Spiegel ohne Wert über die Bürgerin. Konsequent auch am Import nie erreichbar.
  'abWerkMitschrift',
  // Die Zutatenliste beschreibt DIESE Datei bei ihrer Anlage (Spezifikation 9.10); eine Liste aus fremden Daten wird nie übernommen.
  'zutatenliste',
  // Release-Manifeste gelten nur nachgerechnet; aus fremden Daten übernimmt sie nur das Öffnen der eigenen Datei, nie ein Import.
  'releaseManifeste',
]);
// Schlüssel, die eine EIGENE Merge-Semantik weiter unten in `_vollDepotFelder`/`importAnwenden`
// haben und darum NICHT nochmal wholesale über `rest` kopiert werden dürfen (sonst liefe die
// generische Kopie gegen die bereits spezialisierte Behandlung).
const VOLLIMPORT_REST_AUSGENOMMEN = Object.freeze(['sektoren', 'feldDefinitionen', 'menschen', 'situationFeldDefinitionen', 'codeListen']);
// Depot → { felder, listen, register }: alle eingetragenen Sektor-Felder (skalar in gespeicherter
// Form, Listen separat) PLUS das Personen-Register (data.menschen[]). Iteriert über die SEKTOREN-
// Definition (nur bekannte Felder; keine Fremd-Schlüssel). U2-ADR-022: Kontakte sind kein Sektor-
// Listenfeld mehr — das EINE Register wird id-erhaltend mit-restauriert, damit ref:person-Verweise
// aus den Sektoren über den JSON-Voll-Round-Trip gültig bleiben (kein Neu-Würfeln von ids).
function _vollDepotFelder(depot) {
  const felder = [], listen = [];
  const register = (depot && Array.isArray(depot.menschen)) ? depot.menschen : [];
  if (!depot || !depot.sektoren) return { felder, listen, register };
  const _ruhendNeu = _ruhendeBereichIds(depot).filter((id) => !_BEREICH_IDS_RUHEND.includes(id));   // RUHENDE BEREICHE, s. dort
  if (_ruhendNeu.length) { _BEREICH_IDS_RUHEND_IMPORT = Object.freeze(_BEREICH_IDS_RUHEND_IMPORT.concat(_ruhendNeu)); _sektorIndexNeuBauen(); }
  for (const s of bereicheAlle()) {   // A389: _vollDepotFelder — der Vollsicherungs-Rundlauf sieht angedockte Bereiche
    /* M1 Zug 5/Zug 1: ein Bereich kann nach dem Umzug LEER sein und trotzdem Werte tragen —
       die vierzehn Ablauf-Felder liegen in `depot.feldGueltigkeit`. Der frühere `continue` auf
       einen fehlenden Bereich hätte sie aus jedem Voll-Export fallen lassen. */
    const sd = (depot.sektoren[s.id] && typeof depot.sektoren[s.id] === 'object') ? depot.sektoren[s.id] : {};
    for (const sek of (s.sektionen || [])) {
      for (const f of (sek.felder || [])) {
        const roh = feldRohwert(s.id, f.id, sd, depot);   // die EINE Auflösung, auf DIESEM Depot
        if (roh === undefined) continue;
        if (!feldEingetragen(f, roh)) continue;
        if (_isListField(f)) listen.push({ sektorId: s.id, feldId: f.id, eintraege: Array.isArray(roh) ? roh : [], ownIds: true });
        else felder.push({ sektorId: s.id, feldId: f.id, wert: roh });
      }
    }
  }
  /* ══ DER RUNDLAUF TRÄGT AUCH DIE ANGEDOCKTEN FELDER (A359, Bauweg 1 — 20.08.2026) ═══════
     DER BEFUND, gemessen seit A350 und bis heute offen: die Vollsicherung SCHREIBT Wert und
     Definition eines angedockten Feldes (`vollExportJSON` kopiert das ganze Depot) — und beim
     Wiederherstellen warf diese Funktion **beide** ab. Still: kein Meldefeld, kein Zähler.
     Wer sein Depot aus der eigenen Sicherung zurückholte, verlor jedes Feld, das aus einer
     angedockten Vorlage stammte, und erfuhr es nicht.

     Das ist der einzige der fünf A350-Funde, bei dem Daten wirklich VERSCHWINDEN — die
     übrigen sind Anzeige- oder Offenlegungslücken. Er steht darum zuerst.

     ÜBER DIE EINE AUFLÖSUNG, wie überall: `_templateDefAlsFeld` macht aus der Definition die
     Feld-Form, `feldRohwert` liest den Wert aus dem ÜBERGEBENEN Depot. Nicht über
     `_templateAbschnitte` — die läuft über das GELADENE `data` und wüsste vom fremden Depot
     nichts. Dieselbe Auflösung, andere Quelle; genau der Unterschied, den A389 im Bericht
     benannt und nicht gebaut hat.

     JEDE Definition mit Wert reist mit, nicht nur die renderbaren Typen: eine Sicherung, die
     zurückspielt, was sie anzeigen kann, ist keine Sicherung. */
  const angedockteDefs = Array.isArray(depot.feldDefinitionen) ? depot.feldDefinitionen : [];
  for (const def of angedockteDefs) {
    if (!def || typeof def !== 'object') continue;
    if (typeof def.sektorId !== 'string' || typeof def.feldId !== 'string') continue;
    if (_angedocktVomBereichVerdeckt(def.sektorId, def.feldId)) continue;   // das native Feld reist schon mit
    const sd = (depot.sektoren[def.sektorId] && typeof depot.sektoren[def.sektorId] === 'object')
      ? depot.sektoren[def.sektorId] : {};
    let feld;
    try { feld = _templateDefAlsFeld(def); } catch (e) { continue; }
    const roh = feldRohwert(def.sektorId, feld.id, sd, depot);
    if (roh === undefined) continue;
    const filled = feldEingetragen(feld, roh);   // false for a row of bare texts in a list
    if (!filled && !(_isListField(feld) && Array.isArray(roh))) continue;
    if (!_isListField(feld)) { felder.push({ sektorId: def.sektorId, feldId: feld.id, wert: roh }); continue; }
    // Rows of a list are objects. What else stands in a list goes into the plan as a single value: _importMatchForms names the field.
    const rows = Array.isArray(roh) ? roh.filter(_istJsonObjekt) : [];
    const other = Array.isArray(roh) ? roh.filter((z) => !_istJsonObjekt(z) && z != null && z !== '') : roh;
    if (filled && rows.length) listen.push({ sektorId: def.sektorId, feldId: feld.id, eintraege: rows, ownIds: true });
    if (!Array.isArray(other) || other.length) felder.push({ sektorId: def.sektorId, feldId: feld.id, wert: other });
  }
  /* Und die DEFINITIONEN reisen mit den Werten — sonst käme der Wert in einem Slot an, den
     niemand mehr benennen kann (A293: Wert und Definition reisen gemeinsam). `_planAusRoh`
     reicht `feldDefinitionen` bereits durch; hier fehlte allein die Quelle. */
  /* ══ POSTEN „VOLLIMPORT IST KEIN VOLLIMPORT" (11.09.2026) ════════════════════════════════
     Bis hierher trug der Rundlauf nur DREI der 48 Depot-Schlüssel zurück (sektoren,
     feldDefinitionen, menschen) — 45 gingen beim Umzug verloren, ohne Meldung (s. Bericht
     „vollimport-ist-kein-vollimport-2026-09-11.md"). `situationFeldDefinitionen`/`codeListen`
     reisen jetzt NAMENTLICH mit derselben Bauart wie `feldDefinitionen` (beide bereits von
     `_planAusRoh`/`importAnwenden` unterstützt); alle übrigen `VOLLIMPORT_MITNEHMEN_SCHLUESSEL`
     ohne eigene Merge-Semantik reisen wholesale in `rest` — s. `importAnwenden` für die
     „nur füllen, was am Ziel noch leer ist"-Regel, die vorhandene Bürgerdaten nie überschreibt. */
  const situationFeldDefinitionenMit = Array.isArray(depot.situationFeldDefinitionen) ? depot.situationFeldDefinitionen : [];
  const codeListenMit = Array.isArray(depot.codeListen) ? depot.codeListen : [];
  const rest = {};
  for (const schluessel of VOLLIMPORT_MITNEHMEN_SCHLUESSEL) {
    if (VOLLIMPORT_REST_AUSGENOMMEN.includes(schluessel)) continue;
    if (!Object.prototype.hasOwnProperty.call(depot, schluessel)) continue;
    rest[schluessel] = tiefKopie(depot[schluessel]);
  }
  return {
    felder, listen, register, feldDefinitionen: angedockteDefs,
    situationFeldDefinitionen: situationFeldDefinitionenMit, codeListen: codeListenMit, rest,
  };
}
