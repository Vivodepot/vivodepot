function zusammenstellungenLesen() {
  return (data && Array.isArray(data.zusammenstellungen)) ? data.zusammenstellungen.slice() : [];
}

/* B23 (31.10.2026): die Auswahl EINES Bereichs behalten und wiederfinden. Es ist dieselbe Zusammenstellung wie oben (Name,
   Kennungen, Zeitpunkt), nur auf einen Bereich begrenzt: behalten wird, was ganz in diesem Bereich liegt. Die Oberfläche
   (Zeile „Behalten“ im Auswahldialog, Zeile „Wie beim letzten Mal“) baut eine andere Stelle; Probe:
   tests/herausgabe-auswahl-behalten.test.js. */
function _kennungenImBereich(sektorId, kennungen) {
  return Array.isArray(kennungen) && kennungen.length > 0 && kennungen.every((k) => {
    const sel = kennungZuSelektor(k);
    return !!sel && sel.sektorId === sektorId;
  });
}
function bereichsAuswahlBehalten(sektorId, name, kennungen) {
  if (!_sektorAusKatalog(sektorId)) return { ok: false, grund: 'bereich' };
  if (Array.isArray(kennungen) && kennungen.length && !_kennungenImBereich(sektorId, kennungen)) return { ok: false, grund: 'bereich' };
  return zusammenstellungSpeichern(name, kennungen);
}
function bereichsAuswahlVorschlaege(sektorId) {
  if (!_sektorAusKatalog(sektorId)) return [];
  const gesamt = herausgabeFormatTraegt(sektorId, null).traegt.length;
  return zusammenstellungenLesen()
    .filter((z) => z && _kennungenImBereich(sektorId, z.kennungen))
    .map((z) => ({ id: z.id, name: z.name, anzahl: z.kennungen.length, gesamt }));
}
/* Eine gemerkte Auswahl füllt NUR vor (Bauvorlage Zug 3: „nie stillschweigend angewandt“): die Rückgabe ist die Vorbelegung für
   die Übersicht, und die Funktion endet in ihr — die Übersicht bleibt die Kontrolle vor jeder Ausgabe. Hier ruft nichts die
   Ausgabe selbst; Wächter: tests/herausgabe-auswahl-behalten.test.js. */
function bereichsAuswahlAnwenden(sektorId, zusammenstellungId, opt) {
  const z = zusammenstellungenLesen().find((x) => x && x.id === zusammenstellungId);
  if (!z || !_sektorAusKatalog(sektorId) || !_kennungenImBereich(sektorId, z.kennungen)) return null;
  const vorbelegung = { sektorId, kennungen: z.kennungen.slice() };
  flowExportUebersicht(Object.assign({}, opt || {}, vorbelegung));
  return vorbelegung;
}

/* ══ DIE ANFRAGE VON AUSSEN (Kette, Auftrag 7 — 20.08.2026) ═══════════════════════════════
   *Eine Institution beschreibt ihren Bedarf selbst, ohne dass wir sie kennen.* Das ist die
   Stelle, an der aus einem Ablageprogramm ein Produkt wird, das jemand kauft.

   SIE IST BESCHREIBUNG, KEIN AUSGEFÜLLTES FORMULAR. Eine Anfrage nennt KENNUNGEN — die Form
   aus Auftrag 2 —, niemals Werte. Sie trägt darum KEINE PERSONENDATEN, und das ist hier
   mechanisch statt bloss behauptet: ein Schlüssel, der einen Wert trüge, lässt die ganze
   Anfrage durchfallen (`personendaten`). Der Abgleich BRAUCHT ihn nicht — er läuft gegen das
   Depot, das ohnehin auf dem Gerät liegt. Damit ist die zweite Abbruchklausel des Auftrags
   geprüft und trifft nicht zu.

   LESBAR, NICHT BINÄR: schlichtes JSON mit deutschen Schlüsseln. Ein Justiziar muss
   hineinsehen können, ohne unser Werkzeug zu haben — darum steht der Zweck als Satz da und
   nicht als Kennziffer.

   DIE GRUNDLAGE IST EIN EIGENES FELD (`grundlage`), Pflicht, und der Mensch sieht sie, BEVOR
   er antwortet. Bei einem Pflegeheim ist der Grund offensichtlich; bei einem Arbeitgeber, der
   nach Kindern fragt, nicht. VIVODEPOT PRÜFT SIE NICHT — wir sind keine Aufsichtsbehörde. Was
   das Produkt leistet: die Angabe steht da, sichtbar vorher und nachweisbar hinterher. Wer
   falsch angibt, hat es schriftlich getan.

   DER ZWECK STEHT JE FELD, nicht nur einmal am Kopf. „Wozu brauchen Sie mein Geburtsdatum"
   ist eine andere Frage als „wozu brauchen Sie meine Kontonummer", und ein Sammelzweck
   beantwortet keine von beiden. */
const ANFRAGE_FORMAT_ID = 'vivodepot-anfrage';
const ANFRAGE_FORMAT_VERSION = 1;
// U2-ADR-495: `rechtsraum` sagt, nach welchem Recht gefragt wird — freiwillig, ein Kürzel.
const ANFRAGE_SCHLUESSEL = Object.freeze(['modulTyp', 'format', 'anfrageVersion', 'appVersion',
  'von', 'anbieterId', 'zweck', 'grundlage', 'vorgang', 'gestelltAm', 'gueltigBis', 'felder', 'antwort', 'rechtsraum']);
const ANFRAGE_FELD_SCHLUESSEL = Object.freeze(['kennung', 'zweck', 'pflicht', 'personFelder']);
/* FELDER EINER VERWIESENEN PERSON (06.11.2026). Ein Feld der Anfrage, das auf eine Person
   verweist (Einfach-, Mehrfach- oder Listenverweis mit `entitaet: 'person'`), darf mit `personFelder` Felder dieser Person
   nennen, je als Kennung `people.person/<feld>` (Feldregister). Das ist die eine Ausnahme von der Verweis-Export-Regel D0:
   nur auf ausdrückliche Anfrage einer Stelle, und jedes Feld steht vor dem Senden als eigene, abwählbare Zeile in der
   Übersicht. Exporte ohne Anfrage bleiben unter D0. Erlaubt sind nur die Felder dieser Liste; Beziehung, Institution und
   E-Mail nie (D0, U2-ADR-117). Die Liste steht im Modul `bereich-ablauf` (personEntries.requestable); ohne sie ist kein Feld anfragbar. Eine Anfrage mit einem anderen Feld verliert die Zeile (`person-feld`). Eine Person mit der
   Markierung „Privat“ (`withhold`) gibt keine Felder heraus. Probe: tests/anfrage-verweis-person.test.js. */
const ANFRAGE_PERSON_FELDER = PERSON_ENTRIES.requestable || Object.freeze([]);
function _anfragePersonFelderPruefen(kennung, liste) {
  if (!Array.isArray(liste) || !liste.length || liste.length > ANFRAGE_PERSON_FELDER.length) return null;
  const praefix = PERSON_REGISTER_KENNUNG + '/';
  const aus = [];
  for (const k of liste) {
    if (typeof k !== 'string' || k.indexOf(praefix) !== 0 || aus.indexOf(k) >= 0) return null;
    if (ANFRAGE_PERSON_FELDER.indexOf(k.slice(praefix.length)) < 0) return null;
    aus.push(k);
  }
  const def = kennungFeldDef(kennung);
  if (!def || (def.typ !== 'ref' && def.typ !== 'refMehrfach') || def.entitaet !== 'person') return null;
  return aus;
}
const ANFRAGE_ANTWORT_SCHLUESSEL = Object.freeze(['art', 'an', 'publicKeyJwk', 'format']);
/* Übernahme ohne Abtippen (W2): `antwort.format` nennt das Ausgabe-Format-Modul, in dessen Form die Stelle die Angaben einliest.
   Nur die Kennung, nie das Modul selbst: die Datei entsteht im Kern aus einem Modul, das die Person hat (ab Werk oder angedockt,
   ein fremder Namensraum nur mit geprüfter Signatur), s. `_antwortZieldatei`. */
const ANFRAGE_ANTWORT_FORMAT_FORM = /^[A-Za-z0-9][A-Za-z0-9:._@-]{0,119}$/;
/* Die zwei Verfahren aus Auftrag 8, hier nur BENANNT: die Anfrage sagt, auf welchem Weg die
   Antwort zurückgeht. Gebaut werden sie dort — ein Verfahren, das die Anfrage nicht nennen
   kann, wäre für den Rückweg unerreichbar. */
const ANFRAGE_ANTWORT_ARTEN = Object.freeze(['einmalpasswort', 'schluesselpaar']);
/* Schlüssel, die einen WERT trügen. Sie stehen NAMENTLICH da, weil „unbekannter Schlüssel"
   (wird verworfen und gemeldet) und „Personendatum" (lässt die Anfrage durchfallen) zwei
   verschiedene Antworten sind — und die zweite ist keine Angleichung, sondern eine Absage. */
const ANFRAGE_WERT_SCHLUESSEL = Object.freeze(['wert', 'werte', 'value', 'inhalt', 'daten', 'betrifft', 'person']);

function _anfrageText(o, k) {
  return (o && typeof o[k] === 'string' && o[k].trim()) ? o[k].trim() : null;
}
/* REIN/testbar. Prüft eine Anfrage und gibt die bereinigte zurück — dieselbe Ergebnisform wie
   `formatModulPruefen` und `textsatzModulPruefen` (gueltig/grund/verworfene), damit sie ohne
   Sonderfall neben ihnen stehen kann. Wirft nie. */
function anfragePruefen(anfrage) {
  const verworfene = [];
  const nein = (grund) => ({ gueltig: false, grund, anfrage: null, verworfene });
  if (!anfrage || typeof anfrage !== 'object' || Array.isArray(anfrage)) return nein('kein-objekt');
  if (anfrage.modulTyp != null && anfrage.modulTyp !== 'anfrage') return nein('modulTyp');
  for (const k of Object.keys(anfrage)) {
    if (ANFRAGE_WERT_SCHLUESSEL.indexOf(k) >= 0) return nein('personendaten');
    if (ANFRAGE_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(anfrage.anfrageVersion) || anfrage.anfrageVersion < 1) return nein('anfrageVersion');
  if (anfrage.anfrageVersion > ANFRAGE_FORMAT_VERSION) return nein('anfrage-zu-neu');
  const von = _anfrageText(anfrage, 'von');               if (!von) return nein('von');
  const zweck = _anfrageText(anfrage, 'zweck');           if (!zweck) return nein('zweck');
  const grundlage = _anfrageText(anfrage, 'grundlage');   if (!grundlage) return nein('grundlage');
  const vorgang = _anfrageText(anfrage, 'vorgang');       if (!vorgang) return nein('vorgang');
  const gueltigBis = _anfrageText(anfrage, 'gueltigBis');
  if (!gueltigBis || isNaN(new Date(gueltigBis).getTime())) return nein('gueltigBis');

  if (!Array.isArray(anfrage.felder) || !anfrage.felder.length) return nein('felder');
  const felder = [];
  for (const f of anfrage.felder) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) { verworfene.push({ grund: 'feld-kein-objekt' }); continue; }
    for (const k of Object.keys(f)) {
      if (ANFRAGE_WERT_SCHLUESSEL.indexOf(k) >= 0) return nein('personendaten');
    }
    let unbekannt = false;
    for (const k of Object.keys(f)) if (ANFRAGE_FELD_SCHLUESSEL.indexOf(k) < 0) { verworfene.push({ schluessel: k, grund: 'feld-schluessel' }); unbekannt = true; }
    if (unbekannt) continue;
    // Feld-Umzüge (U2-ADR-479, Z04): ein älterer Kern fragt nach dem alten Ort (`assets.homeSize`); gesucht und beantwortet wird
    // am heutigen (`housing.homeSize`). Die signierte Anfrage selbst bleibt unverändert, übersetzt wird nur ihre geprüfte Lesart.
    const kennung = _kennungUmgezogen(_anfrageText(f, 'kennung'));
    if (!kennung) { verworfene.push({ grund: 'feld-kennung' }); continue; }
    /* JEDE mit ihrem eigenen Zweck — ein Feld ohne Zweck wird VERWORFEN und gemeldet, nicht
       stillschweigend mit dem Sammelzweck aufgefüllt. */
    const fzweck = _anfrageText(f, 'zweck');
    if (!fzweck) { verworfene.push({ kennung, grund: 'feld-zweck' }); continue; }
    if (felder.some(x => x.kennung === kennung)) { verworfene.push({ kennung, grund: 'feld-doppelt' }); continue; }
    let personFelder = null;
    if (f.personFelder !== undefined) {
      personFelder = _anfragePersonFelderPruefen(kennung, f.personFelder);
      if (!personFelder) { verworfene.push({ kennung, grund: 'person-feld' }); continue; }
    }
    felder.push(Object.assign({ kennung, zweck: fzweck, pflicht: f.pflicht !== false }, personFelder ? { personFelder } : {}));
  }
  if (!felder.length) return nein('felder-leer');

  const a = anfrage.antwort;
  if (!a || typeof a !== 'object' || Array.isArray(a)) return nein('antwort');
  for (const k of Object.keys(a)) {
    if (ANFRAGE_WERT_SCHLUESSEL.indexOf(k) >= 0) return nein('personendaten');
    if (ANFRAGE_ANTWORT_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'antwort-schluessel' });
  }
  if (ANFRAGE_ANTWORT_ARTEN.indexOf(a.art) < 0) return nein('antwort-art');
  if (a.art === 'schluesselpaar') {
    if (!a.publicKeyJwk || typeof a.publicKeyJwk !== 'object' || !a.publicKeyJwk.kty) return nein('antwort-schluessel-fehlt');
  }
  const antwort = { art: a.art };
  if (_anfrageText(a, 'an')) antwort.an = _anfrageText(a, 'an');
  if (a.publicKeyJwk) antwort.publicKeyJwk = a.publicKeyJwk;
  if (a.format !== undefined) {
    if (typeof a.format !== 'string' || !ANFRAGE_ANTWORT_FORMAT_FORM.test(a.format.trim())) return nein('antwort-format');
    antwort.format = a.format.trim();
  }
  /* U2-ADR-495: der Rechtsraum ist freiwillig. Ein Kürzel wird übernommen; etwas anderes wird verworfen und gemeldet,
     die Anfrage bleibt gültig (wie bei jedem unbekannten Schlüssel). */
  const rechtsraum = (typeof anfrage.rechtsraum === 'string' && /^[A-Z]{2,8}$/.test(anfrage.rechtsraum.trim())) ? anfrage.rechtsraum.trim() : null;
  if (anfrage.rechtsraum !== undefined && !rechtsraum) verworfene.push({ schluessel: 'rechtsraum', grund: 'rechtsraum-kuerzel' });

  return {
    gueltig: true, grund: null, verworfene,
    unvollstaendig: verworfene.length > 0,
    anfrage: {
      format: ANFRAGE_FORMAT_ID + '@' + ANFRAGE_FORMAT_VERSION,
      anfrageVersion: anfrage.anfrageVersion,
      von, anbieterId: _anfrageText(anfrage, 'anbieterId'),
      zweck, grundlage, vorgang,
      gestelltAm: _anfrageText(anfrage, 'gestelltAm'),
      gueltigBis, felder, antwort,
      ...(rechtsraum ? { rechtsraum } : {}),
    },
  };
}
/* Gilt sie noch? OHNE JEDE RÜCKVERBINDUNG — das ist der Regelfall offline (Produktentscheidung vom 20.08., Variante C). Ein Tag Genauigkeit reicht: `gueltigBis` ist ein Datum,
   kein Zeitpunkt, und wer am letzten Tag antwortet, antwortet rechtzeitig. */
function anfrageAbgelaufen(anfrage, jetzt) {
  const bis = anfrage && anfrage.gueltigBis;
  if (typeof bis !== 'string' || !bis.trim()) return false;
  const t = new Date(bis).getTime();
  if (isNaN(t)) return false;
  const j = (jetzt instanceof Date) ? jetzt : new Date();
  const tagEnde = (bis.length <= 10) ? (t + 24 * 60 * 60 * 1000 - 1) : t;
  return j.getTime() > tagEnde;
}

/* ══ ZUG 2 — DER ABGLEICH ═════════════════════════════════════════════════════════════════
   *Was habe ich, was fehlt, was ist freigestellt.* Er läuft über `zusammenstellungDatensatz`
   (Auftrag 3, Zug 5) — dieselbe Auskunft, kein zweiter Zähler daneben.

   ER FRAGT MIT `sensibel: true`, und der Grund gehört genannt: die Bestandsaufnahme ist die
   Frage „HABE ich das", nicht „gebe ich das heraus". Ohne diese Unterscheidung verschwände
   ein zurückgehaltenes Pflichtfeld aus BEIDEN Listen — es wäre weder vorhanden noch fehlend,
   und die Anfrage sähe beantwortbar aus, obwohl sie es nicht ist. Was tatsächlich hinausgeht,
   entscheidet `anfrageAntwortDatensatz` mit den Optionen der Bürgerin. */
// A needed detail that shows neither as present nor as open here and stays back in the answer (`_withheldSilently`).
function _requestedSilently(kennung) {
  const def = kennungFeldDef(kennung), place = def ? kennungZuSelektor(kennung) : null;
  return !!(place && _sektorAusKatalog(place.sektorId) && !_listenSelektorZerlegen(place.feldId) && _withheldSilently(def, place.sektorId, null));
}
function anfrageAbgleich(anfrage, optionen, pruef) {
  const g = anfragePruefen(anfrage);
  if (!g.gueltig) return { ok: false, grund: g.grund, verworfene: g.verworfene };
  const a = g.anfrage;
  const opt = Object.assign({}, optionen || {}, { sensibel: true, privatNurMitRolle: true });
  // Vorlagenfelder nur über die eine Prüfung (U2-ADR-366-Nachtrag); ohne `pruef` bleiben sie unbekannt.
  const z = _anfrageZusammenstellung(a, pruef || null, opt);
  const ds = (z && z.ds) || { felder: [], fehlend: [] };
  const pruefe = (z && z.pruefe) || [];
  const nach = new Map(a.felder.map(f => [f.kennung, f]));
  const anreichern = (e) => {
    const f = nach.get(e.kennung) || {};
    const sensibel = _kennungSensibel(_anfrageInterneKennung(e.kennung, pruefe), e.bereich);
    // `fuellKennung`: wohin ein Nachtrag schreibt — bei einem Vorlagenfeld die interne Kennung, die die Prüfung freigegeben hat.
    return Object.assign({}, e, { zweck: f.zweck || '', pflicht: f.pflicht !== false, sensibel, fuellKennung: _anfrageInterneKennung(e.kennung, pruefe) });
  };
  const vorhanden = ds.felder.map(anreichern);
  const fehlend = ds.fehlend.map(anreichern);
  const unbekannt = ds.unbekannt || [];
  const pflichtFehlend = fehlend.filter(f => f.pflicht);
  const named = new Set(vorhanden.concat(fehlend, unbekannt).map((e) => e.kennung));
  /* A378 — DIE FORM WIRD DER BÜRGERIN GESAGT, BEVOR SIE FREIGIBT. Nicht als Sperre: eine
     Herausgabe zu verweigern, weil ein Code fehlt, wäre das Gegenteil des Hausgrundsatzes —
     der Mensch am Gerät weiss mehr über seinen Fall als eine Liste mit zwölf Einträgen.
     Aber er soll wissen, was hinausgeht: „Ihre Angabe geht als Text hinaus, ohne den Code,
     nach dem gefragt wurde." Das ist die Auskunft, die eine Rückfrage erspart. */
  const nurTextHinaus = vorhanden.filter(f => f.codeForm && f.codeForm.form !== 'codiert');
  return {
    ok: true, anfrage: a,
    vorhanden, fehlend, unbekannt,
    pflichtFehlend, freigestelltFehlend: fehlend.filter(f => !f.pflicht),
    sensibelBetroffen: vorhanden.filter(f => f.sensibel).map(f => f.kennung),
    /* Befund ANFRAGE-SENSIBEL-ERST-IM-EINZELSCHRITT (11.10.2026): `vollstaendig` unten beantwortet „HABE ich alles" und rechnet
       mit `sensibel: true`. Was die Stelle bekommt, wenn die Person an den Vorgaben nichts ändert, ist eine andere Frage: eine
       als nötig bezeichnete Angabe, die als sensibel zurückbleibt, macht die Antwort zur Teilantwort (`zurueckgehalten.pflicht`
       in `_anfrageAntwortDatensatzMitPruefung`). Diese Angabe sagt es schon in der Übersicht, mit demselben Ergebnis wie
       `vollstaendig` der Antwort. Probe: tests/kette-07-die-anfrage.test.js („wie die Antwort mit den Vorgaben"). */
    // Sensibel über das Prädikat (feldIstSensibel, mit der Überschreibung der Inhaberin), nicht über das kopierte Flag.
    vollstaendigMitVorgaben: !pflichtFehlend.length && !unbekannt.length && !vorhanden.some((f) => {
      if (!f.pflicht) return false;
      return _kennungSensibel(f.fuellKennung, f.bereich);
    }) && !a.felder.some((f) => f.pflicht !== false && !named.has(f.kennung) && _requestedSilently(_anfrageInterneKennung(f.kennung, pruefe))),
    /* Die Angaben, die als blosser Text hinausgehen, obwohl ein Code verlangt sein könnte —
       je Kennung mit ihrer Form. Leer heisst: nichts zu sagen, und dann wird nichts gesagt. */
    nurTextHinaus: nurTextHinaus.map(f => ({ kennung: f.kennung, label: f.label, form: f.codeForm.form })),
    abgelaufen: anfrageAbgelaufen(a, optionen && optionen.jetzt),
    /* VOLLSTÄNDIG heisst: kein PFLICHTFELD fehlt UND keine Kennung ist unbekannt. Ein
       freigestelltes Feld darf fehlen — dafür ist es freigestellt. */
    vollstaendig: !pflichtFehlend.length && !unbekannt.length,
  };
}
/* Fehlendes an Ort und Stelle nachtragen — `zusammenstellungFeldFuellen` (Auftrag 4, Zug 2),
   EINMAL gebaut, wie der Auftrag es verlangt. Er steht hier nur mit seinem Namen, damit
   niemand einen zweiten Schreibweg für dieselbe Sache sucht. */
function anfrageFeldNachtragen(kennung, wert, fromEditor) { return zusammenstellungFeldFuellen(kennung, wert, fromEditor); }

/* ══ ZUG 3 — DIE ANTWORT, UND WAS SIE ÜBER SICH SELBST SAGT ═══════════════════════════════
   Nennt eine Anfrage ein Feld, das es nicht gibt, WIRD DAS GESAGT. Sie wird nicht
   stillschweigend um die Zeile erleichtert und gilt nicht als vollständig beantwortet — das
   ist die stille Angleichung an der teuersten Stelle: der Empfänger hält eine Teilantwort für
   eine ganze. `unbekannt` steht darum IMMER im Datensatz, auch leer: ein Schlüssel, auf den
   sich ein Empfänger verlassen kann, ist mehr wert als einer, der mal da ist und mal nicht. */
/* ══ VORLAGEN-FELDER IN ANFRAGEN · U2-ADR-366 Nachtrag (08.10.2026) ═══════════════════════════════════════════════
   Der Rückweg einer ausgefüllten Vorlage an die Einrichtung ist die Antwort auf ihre Anfrage: dieselbe Signatur, dieselbe
   JWE-Hülle (U2-ADR-449), dieselbe Freigabe je Feld. Neu ist nur, dass die Anfrage Felder einer Vorlage nennen darf —
   `bereich.<anbieterId>:tpl_…` oder intern `bereich.tpl_…`.

   DIE EINE PRÜFUNG, DURCH DIE JEDES `tpl_`-FELD EINER ANFRAGE GEHT. Befund ANFRAGE-VORLAGENFELD-ANBIETERUEBERGREIFEND
   (08.10.2026): vorher löste `kennungPruefen` die interne Form für JEDE Anfrage auf, auch eine unsignierte — eine Stelle A
   bekam den Wert aus der Vorlage einer Stelle B, und schon das Fehlen in `unbekannt` verriet, dass die Person eine Vorlage
   von B hat. Jetzt gilt (Krypto-Wort der Gegenlesung, 08.10.):
     · die anfragende Stelle zählt NUR aus `anfrageSignaturPruefen` mit `geprueft === true` — eine Anfrage ohne Zertifikat
       (Variante A) löst nie ein Vorlagenfeld auf;
     · das Prüfergebnis entsteht im SELBEN Aufruf aus demselben Umschlag wie der Datensatz (`anfrageAntwortDatensatzGeprueft`),
       kein Flag am gemerkten Eintrag;
     · auf der Gegenseite zählt nur eine Vorlage, deren aufgehobener Beleg im selben Aufruf NACHGERECHNET wird
       (`anfragePruefenMitVorlagen`: `verifiziereTemplateKette`, Anbieter aus dem signierten Zertifikat, Feld aus dem signierten
       Template) — nie das Feld `beleg` selbst —, die nicht widerrufen ist und deren Felddefinition DIESEM Anbieter gehört;
     · alles andere wird eine Zeile `{ kennung, grund: 'unbekannt' }` — byte-gleich mit einer Kennung, die es nicht gibt. */
const _sectorField = (sektorId, feldId) => sektorId + '.' + feldId;   // the form in which a request names a field
function anfrageVorlagenfeldPruefen(kennung, pruef, d) {
  const z = kennungZerlegen(kennung);
  if (!z) return { art: 'normal' };
  const tpl = (f) => typeof f === 'string' && f.indexOf(_TEMPLATE_FELDID_PRAEFIX) === 0;
  /* Ein `tpl_`-Feld ist nicht immer das Feld einer Stelle: eine eigene Felddefinition (U2-ADR-037) oder ein Feld in einem
     angedockten Bereich trägt denselben Namensraum, aber keine `anbieterId` — und die fragt eine Anfrage wie jedes andere Feld ab
     (Fünferprobe, Baukasten-Kombination; vor dem Rückweg galt das für jedes tpl_-Feld). Gesperrt wird nur, was einer Stelle
     gehört: eine Felddefinition mit `anbieterId` (gesetzt beim Import einer Vorlage, `_templateFeldZuModell`) oder eine Kennung
     mit Anbieter-Präfix. Nur deren Dasein darf eine fremde Stelle nicht erfahren. Alles andere geht den normalen Weg: es löst auf,
     oder es bleibt `unbekannt` — byte-gleich mit einer gesperrten Kennung (P11). */
  const defs = (d && Array.isArray(d.feldDefinitionen)) ? d.feldDefinitionen : [];
  /* Fail-closed (Prüffrage der Gegenlesung, 09.10.2026): `anbieterId` an der Definition gibt es erst seit dem 20.08.2026. Darum
     zählt ein Feld auch dann als Feld einer Stelle, wenn irgendeine importierte Vorlage es in `feldIds` führt — mit oder ohne
     `anbieterId`. Gesperrt ist byte-gleich mit unbekannt, die Antwort verrät also nichts. */
  const vorlagenFelder = (d && Array.isArray(d.importierteVorlagen)) ? d.importierteVorlagen : [];
  const gefragt = _sectorField(z.sektor, z.feld);
  const einerStelle = defs.some((x) => x && x.sektorId === z.sektor && x.feldId === z.feld && x.anbieterId)
    || vorlagenFelder.some((v) => v && Array.isArray(v.feldIds) && v.feldIds.indexOf(z.feld) >= 0)
    || !!(pruef && pruef.vorlagen instanceof Map && [...pruef.vorlagen.values()].some((m) => m.has(gefragt)));
  if (!z.anbieter && ((!tpl(z.feld) && !tpl(z.unterfeld)) || (tpl(z.feld) && !einerStelle))) return { art: 'normal' };
  if (z.eintrag != null) return { art: 'gesperrt' };
  const anbieter = (pruef && pruef.geprueft === true && typeof pruef.anbieterId === 'string' && pruef.anbieterId) || null;
  if (!anbieter || !tpl(z.feld)) return { art: 'gesperrt' };
  if (z.anbieter && z.anbieter !== anbieter) return { art: 'gesperrt' };
  /* The signed template says which name the asked identifier stands for, the depot where that field lies (24.12.2026): the identifier in the depot
     may differ when two fields had the same one. Two templates of the office that mean different fields by it, and a field whose content could belong to
     another name, are locked, equal to the byte with unknown. */
  const vorlagen = (d && Array.isArray(d.importierteVorlagen)) ? d.importierteVorlagen : [];
  const geprueft = (pruef.vorlagen instanceof Map) ? pruef.vorlagen : null;
  const ziele = !geprueft ? [] : vorlagen.filter((v) => v && !vorlageWiderruf(v) && v.anbieterId === anbieter && geprueft.has(v) && geprueft.get(v).has(gefragt))
    .map((v) => ({ vorlage: v, feld: geprueft.get(v).get(gefragt) }));
  if (!ziele.length || ziele.some((x) => x.feld !== ziele[0].feld)) return { art: 'gesperrt' };
  const { vorlage, feld } = ziele[0];
  const def = defs.find((x) => x && x.sektorId === z.sektor && x.feldId === feld);
  /* A template of another key that lists the same field, or one that does not pass the check: whose field it is cannot be said, so neither office gets it. */
  const fragt = _OFFICE_KEYS.get(_REQUEST_OFFICE.get(geprueft));
  if (!def || def.anbieterId !== anbieter || templateFieldNames(d, z.sektor, feld).length > 1
    || _templatesWithField(d, feld).some((v) => _templateMayHaveField(v, z.sektor, fragt))) return { art: 'gesperrt' };
  return { art: 'vorlage', intern: _sectorField(z.sektor, feld), sektor: z.sektor, feld, anbieterId: anbieter, vorlage };
}
/* The fields of a template with the identifiers under which a request may name them: { sektorId, name, kennungen }, without `tpl_`. A field without
   an identifier of its own is found by the short form of its name as before, a further one by the full form (NAME_ID.assign). */
function _templateFieldsWithId(nutzlast) {
  const felder = ((nutzlast && Array.isArray(nutzlast.felder)) ? nutzlast.felder : []).filter(Boolean)
    .map((f) => ({ sektorId: _bereichZuSektorId(f.bereich), name: _tplFieldName(f), given: _tplFeldKennung(f) || '' })).filter((f) => f.name.trim());
  const eigene = NAME_ID ? NAME_ID.assign(felder, umschriftKlein, _TPL_UNNAMED) : felder.map((f) => f.given || _tplSlug(f.name) || _TPL_UNNAMED);
  return felder.map((f, i) => {
    const natuerlich = f.given || _tplSlug(f.name) || _TPL_UNNAMED, voll = NAME_ID ? NAME_ID.full(f.name, umschriftKlein) : '';
    return { sektorId: f.sektorId, name: f.name, natuerlich, kennungen: [eigene[i]].concat(voll && !eigene.includes(voll) ? [voll] : []) };
  });
}
/* Where a field of a template lies in the depot. First the same identifier under the same name, then the same name with the identifier the template gave;
   `sicher: false` when only the identifier fits and it does not say which name the content belongs to. */
function _templateFieldInDepot(d, f, anbieterId, feldIds) {
  const defs = ((d && Array.isArray(d.feldDefinitionen)) ? d.feldDefinitionen : []).filter((x) => x && x.sektorId === f.sektorId
    && String(x.feldId || '').indexOf(_TEMPLATE_FELDID_PRAEFIX) === 0 && String(x.anbieterId || '') === String(anbieterId || '') && (!Array.isArray(feldIds) || feldIds.indexOf(x.feldId) >= 0));
  const gleich = (x) => !NAME_ID || NAME_ID.sameName(x.label, f.name);
  const genau = defs.filter((x) => _tplCore(x.feldId) === f.kennungen[0]);
  const frueher = [f.natuerlich, _tplSlug(f.name) || _TPL_UNNAMED];   // the identifier the template gives, and the one an earlier version gave this name
  const treffer = genau.find(gleich) || (NAME_ID && defs.find((x) => gleich(x) && frueher.includes(_tplCore(x.sourceFieldId || x.feldId))));
  if (treffer) return { feldId: treffer.feldId, sicher: true };
  if (!genau.length) return null;
  return { feldId: genau[0].feldId, sicher: !NAME_ID.uncertain(f.kennungen[0], genau[0].label, f.name, umschriftKlein) };
}
function _templatesWithField(d, feldId) {
  return ((d && Array.isArray(d.importierteVorlagen)) ? d.importierteVorlagen : []).filter((v) => v && Array.isArray(v.feldIds) && v.feldIds.indexOf(feldId) >= 0);
}
// Whether the field may belong to the template `v` of another office than `fragt`. A checked template says in which areas its fields lie; one that is not checked may mean any.
function _templateMayHaveField(v, sektorId, fragt) {
  const g = _TEMPLATE_CHECKED.get(v);
  return !g || (!_officeActsFor(fragt, _OFFICE_KEYS.get(g.anbieter)) && _templateFieldsWithId(g.nutzlast).some((f) => f.sektorId === sektorId));
}
/* The names that the templates in the depot give the content of one field. More than one means that an earlier app let two fields share a place: whose
   content it is, only the person can say (assignTemplateField). The names come from the checked templates. */
function templateFieldNames(d, sektorId, feldId) {
  const namen = [];
  if (!NAME_ID) return namen;
  const nennen = _templatesWithField(d, feldId).filter((v) => _TEMPLATE_CHECKED.has(v));
  if (nennen.length < 2) return namen;
  for (const v of nennen) {
    for (const f of _templateFieldsWithId(_TEMPLATE_CHECKED.get(v).nutzlast)) {
      if (f.sektorId !== sektorId) continue;
      const ort = _templateFieldInDepot(d, f, v.anbieterId, v.feldIds);
      if (ort && ort.feldId === feldId && !namen.some((n) => NAME_ID.sameName(n, f.name))) namen.push(f.name);
    }
  }
  return namen.length > 1 && namen.some((n) => NAME_ID.uncertain(_tplCore(feldId), n, namen[0], umschriftKlein)) ? namen : namen.slice(0, 1);
}
/* The person says to which name the content belongs. The content stays where it is, under that name; each other name gets an empty field of its own,
   and the templates that use it point there. */
async function assignTemplateField(sektorId, feldId, name) {
  if (!data) throw _keinDepotFehler();
  const namen = templateFieldNames(data, sektorId, feldId), def = data.feldDefinitionen.find((x) => x && x.sektorId === sektorId && x.feldId === feldId);
  if (!def || namen.length < 2 || !namen.some((n) => NAME_ID.sameName(n, name))) return false;
  const anbieterId = def.anbieterId || null, neueIds = [];
  for (const n of namen) {
    if (NAME_ID.sameName(n, name)) continue;
    const neu = NAME_ID.sameName(def.label, n) ? Object.assign({}, def) : _templateFieldFromProof(sektorId, feldId, n, anbieterId);
    if (!neu) continue;
    neu.feldId = NAME_ID.free(_tplFieldIdFull(n, anbieterId), (id) => data.feldDefinitionen.some((x) => x && x.sektorId === sektorId && x.feldId === id));
    neu.sourceFieldId = feldId;
    neueIds.push({ name: n, id: neu.feldId });
    data.feldDefinitionen.push(neu);
  }
  if (!NAME_ID.sameName(def.label, name)) {
    const ausBeleg = _templateFieldFromProof(sektorId, feldId, name, anbieterId);
    if (ausBeleg) { ausBeleg.feldId = feldId; data.feldDefinitionen[data.feldDefinitionen.indexOf(def)] = ausBeleg; }
  }
  for (const v of _templatesWithField(data, feldId)) {
    if (!_TEMPLATE_CHECKED.has(v)) continue;
    const da = _templateFieldsWithId(_TEMPLATE_CHECKED.get(v).nutzlast).filter((f) => f.sektorId === sektorId);
    const bleibt = da.some((f) => NAME_ID.sameName(f.name, name));
    const weitere = neueIds.filter((x) => da.some((f) => NAME_ID.sameName(f.name, x.name))).map((x) => x.id);
    v.feldIds = v.feldIds.filter((id) => bleibt || id !== feldId).concat(weitere.filter((id) => v.feldIds.indexOf(id) < 0));
  }
  markiereUngespeichert(1);
  await speichernOderFehlschlagMarkieren();
  return true;
}
// The definition of one field as its signed template describes it, for the place `feldId`.
function _templateFieldFromProof(sektorId, feldId, name, anbieterId) {
  for (const v of _templatesWithField(data, feldId)) {
    const t = (_TEMPLATE_CHECKED.get(v) || {}).nutzlast;
    const g = ((t && Array.isArray(t.felder)) ? t.felder : []).find((f) => f && _bereichZuSektorId(f.bereich) === sektorId && NAME_ID.sameName(_tplFieldName(f), name));
    const r = g && _templateFeldZuModell(Object.assign({}, g, Number.isInteger(t.version) ? { _vorlageVersion: t.version } : {}), SCHEMA_VERSION_AKTUELL, null, anbieterId);
    if (r && r.def) return r.def;
  }
  return null;
}
/* Die Vorlagen der geprüften Stelle, deren Beleg sich nachrechnen lässt: Zertifikat gegen den Anker, Template-Signatur gegen den
   Anbieter-Schlüssel (`_vorlagenKetteImBestand`). Der Anbieter kommt aus dem signierten Zertifikat, die Feld-Kennungen aus dem
   signierten Template — nicht aus `anbieterId` oder `feldIds` des Eintrags. Ein abgelaufenes Zertifikat der Vorlage löst
   weiter auf (Bestand, U2-ADR-186); ein widerrufenes nur mit einem Eintrag in PRUEFVERMERK_BESTAND. Ergebnis: Map Vorlage → Map der
   Kennungen, unter denen eine Anfrage ihre Felder nennen darf, auf die Kennung im Depot, nur für diesen Aufruf. */
async function _anfrageVorlagenBelegPruefen(d, anbieter, opts, stelle) {
  const raus = new Map(), fragt = await _rememberOffice(stelle, opts);
  if (fragt) _REQUEST_OFFICE.set(raus, stelle);
  const vorlagen = (d && Array.isArray(d.importierteVorlagen)) ? d.importierteVorlagen : [];
  for (const v of vorlagen) {
    const b = v && v.beleg;
    if (!b || typeof b !== 'object' || typeof b.providerCredentialJws !== 'string' || typeof b.templateJws !== 'string') continue;
    let k = null;
    try { k = await _vorlagenKetteImBestand(b.providerCredentialJws, b.templateJws, opts); } catch (e) { k = null; }
    _rememberCheckedTemplate(v, k);
    const dort = k && k.anbieter ? await _rememberOffice(k.anbieter, opts) : null;
    // Bestand: ein abgelaufenes Zertifikat sperrt eine Vorlage des Depots nicht, wenn Kette und Vorlage signiert sind (`templateOk`).
    if (!k || (k.gueltig !== true && !(k.abgelaufen && k.templateOk)) || !k.nutzlast || ((k.anbieter || {}).anbieterId || null) !== anbieter) continue;
    if (!_officeActsFor(fragt, dort)) continue;   // the same identifier with another key: another office
    const felder = new Map();
    for (const f of _templateFieldsWithId(k.nutzlast)) {
      const ort = _templateFieldInDepot(d, f, anbieter, v.feldIds);
      if (!ort || !ort.sicher) continue;
      for (const id of f.kennungen) for (const vorn of ['', _tplSlug(anbieter) + _TPL_AFTER_PROVIDER]) {
        const gefragt = _sectorField(f.sektorId, _TEMPLATE_FELDID_PRAEFIX + vorn + id);
        if (!felder.has(gefragt)) felder.set(gefragt, ort.feldId);
      }
    }
    raus.set(v, felder);
  }
  return raus;
}
/* Die Prüfung der Anfrage plus die nachgerechneten Vorlagen ihrer Stelle — das Ergebnis, das `anfrageVorlagenfeldPruefen` braucht. */
async function anfragePruefenMitVorlagen(umschlag, opts) {
  const p = await anfrageSignaturPruefen(umschlag, opts);
  if (p && p.geprueft === true && p.anbieterId) p.vorlagen = await _anfrageVorlagenBelegPruefen(data, p.anbieterId, opts, _REQUEST_OFFICE.get(p));
  return p;
}
/* Ein Eintrag der Anfragenliste als Umschlag für die Prüfung. Seit dem 16.10.2026 trägt der Eintrag die rohe signierte Anfrage
   (`umschlag.anfrage`); nur gegen sie kann die Signatur stimmen. Ein älterer Eintrag ohne sie bleibt ungeprüft, wie zuvor. */
function _anfrageUmschlagAusEintrag(eintrag) {
  const u = (eintrag && eintrag.umschlag) || {};
  const roh = (u.anfrage && typeof u.anfrage === 'object' && !Array.isArray(u.anfrage)) ? u.anfrage : null;
  return { anfrage: roh || (eintrag && eintrag.anfrage), zertifikat: u.zertifikat || null, anfrageJws: u.anfrageJws || null };
}
/* Die Kennungen, die die Auswahl VOR dem Herausgeben zeigt: Vorlagenfelder in ihrer internen Form, gesperrte gar nicht —
   die Person soll nicht ein Feld sehen, das nie hinausgeht. Entscheiden tut der Datensatz, nicht diese Liste. */
async function anfrageAuswahlKennungen(umschlag) {
  let pruef = null;
  try { pruef = await anfragePruefenMitVorlagen(umschlag); } catch (e) { pruef = null; }
  const a = umschlag && umschlag.anfrage;
  return ((a && a.felder) || []).map((f) => {
    const r = anfrageVorlagenfeldPruefen(f.kennung, pruef, data);
    return r.art === 'vorlage' ? r.intern : (r.art === 'gesperrt' ? null : f.kennung);
  }).filter(Boolean);
}
async function anfrageAntwortDatensatzGeprueft(umschlag, optionen) {
  const u = (umschlag && umschlag.anfrage) ? umschlag : { anfrage: umschlag };
  // Ohne signierten Umschlag gibt es nichts zu prüfen: derselbe Weg wie ohne Prüfung, Vorlagenfelder bleiben unbekannt.
  if (!u.zertifikat || !u.anfrageJws) return anfrageAntwortDatensatz(u.anfrage, optionen);
  let pruef = null;
  try { pruef = await anfragePruefenMitVorlagen(u, optionen && optionen.pruefOpts); } catch (e) { pruef = null; }
  return _anfrageAntwortDatensatzMitPruefung(u.anfrage, pruef, optionen);
}
/* Die Kennungen einer Anfrage als Datensatz — durch die eine Prüfung oben. Geteilt von Antwort, Abgleich und Einstieg, damit
   keiner der drei Wege ein Vorlagenfeld auf eigene Faust auflöst. */
function _anfrageZusammenstellung(a, pruef, optionen) {
  const pruefe = a.felder.map(f => ({ f, r: anfrageVorlagenfeldPruefen(f.kennung, pruef, data) }));
  const intern = new Map();
  for (const x of pruefe) if (x.r.art === 'vorlage') intern.set(x.r.intern, (intern.get(x.r.intern) || []).concat(x.f.kennung));
  const ds = zusammenstellungDatensatz([...new Set(pruefe.filter(x => x.r.art !== 'gesperrt').map(x => x.r.art === 'vorlage' ? x.r.intern : x.f.kennung))],
    { id: 'anfrage', titel: a.zweck }, Object.assign({}, optionen, { anker: VERTRETUNG_MIT_NAMEN }));
  if (!ds) return null;
  /* Die Einrichtung liest ihre Kennung zurück, nicht die interne — und jede Form, in der sie gefragt hat, bekommt ihre
     Zeile (dieselbe Angabe als `bereich.<anbieter>:tpl_x` und als `bereich.tpl_x` gefragt: zwei Zeilen, ein Wert). */
  const zurueck = (liste) => liste.flatMap(e => intern.has(e.kennung) ? intern.get(e.kennung).map(k => Object.assign({}, e, { kennung: k })) : [e]);
  ds.felder = zurueck(ds.felder);
  if (Array.isArray(ds.fehlend)) ds.fehlend = zurueck(ds.fehlend);
  // „unbekannt“ in der Reihenfolge der Anfrage; eine gesperrte Kennung sieht aus wie eine, die es nicht gibt.
  const zUnbekannt = new Map((ds.unbekannt || []).map(e => [e.kennung, e]));
  const unbekannt = [];
  for (const x of pruefe) {
    if (x.r.art === 'gesperrt') unbekannt.push({ kennung: String(x.f.kennung), grund: 'unbekannt' });
    else if (zUnbekannt.has(x.f.kennung)) unbekannt.push(zUnbekannt.get(x.f.kennung));
  }
  if (unbekannt.length) ds.unbekannt = unbekannt; else delete ds.unbekannt;
  return { ds, pruefe };
}
function _anfrageInterneKennung(kennung, pruefe) {
  const x = pruefe.find(y => y.f.kennung === kennung);
  return (x && x.r.art === 'vorlage') ? x.r.intern : kennung;
}
/* Ohne Umschlag ist nichts geprüft: Vorlagenfelder bleiben `unbekannt`. Wer sie beantworten will, geht über
   `anfrageAntwortDatensatzGeprueft`. */
function anfrageAntwortDatensatz(anfrage, optionen) {
  return _anfrageAntwortDatensatzMitPruefung(anfrage, null, optionen);
}
function _anfrageAntwortDatensatzMitPruefung(anfrage, pruef, optionen) {
  const g = anfragePruefen(anfrage);
  if (!g.gueltig) return null;
  const a = g.anfrage;
  const z = _anfrageZusammenstellung(a, pruef, optionen);
  if (!z) return null;
  const { ds, pruefe } = z;
  const nach = new Map(a.felder.map(f => [f.kennung, f]));
  for (const e of ds.felder.concat(ds.fehlend)) {
    const f = nach.get(e.kennung);
    if (f) { e.zweck = f.zweck; e.pflicht = f.pflicht; }
  }
  ds.anfrage = {
    von: a.von, anbieterId: a.anbieterId, zweck: a.zweck, grundlage: a.grundlage,
    vorgang: a.vorgang, gueltigBis: a.gueltigBis,
  };
  const absender = anfrageAbsender(!!(optionen && optionen.sensibel));   // die Freigabe für diese Antwort gilt auch dem Namen
  if (absender) ds.absender = absender;
  ds.unbekannt = ds.unbekannt || [];
  /* DER FUND AUS AUFTRAG 8, und er gehört hierher, nicht in den Abgleich: ein Feld, das die
     Sensibel-Prüfung zurückhält, steht WEDER in `felder` NOCH in `fehlend` — es wird nur
     gezählt. War es ein PFLICHTFELD der Anfrage, sah die Antwort damit vollständig aus,
     obwohl die verlangte Angabe nicht mitging. Das ist die stille Teilantwort an der Stelle,
     an der Auftrag 7 sie gerade abgeschafft hatte, nur eine Ebene tiefer.

     BENANNT WIRD SIE NICHT, und das ist Absicht: „Sie haben danach gefragt, es ist nicht
     dabei" sagt der Zähler bereits, und der Empfänger weiss ohnehin, wonach er gefragt hat.
     Zu sagen, WELCHE Angabe zurückgehalten wurde, wäre eine Aussage über die Bürgerin, die
     sie mit dem Zurückhalten gerade nicht machen wollte. */
  /* Befund ANFRAGE-BISHERIGE-ZEILE-STILL (05.11.2026): gezählt wird nur, was die Sensibel-Prüfung zurückhielt. Ein Feld, das die
     Zusammenstellung aus einem anderen Grund weglässt (ein Tor verbirgt es, DATENSATZ-VERBORGENE-WERTE), ist nicht
     zurückgehalten; als solches gezählt, sah die Antwort an die Stelle unvollständig aus, während der Abgleich der Bürgerin
     „vollständig“ sagte (Klasse über alle Felder). */
  const sensibelZurueck = new Set(_DATENSATZ_SENSIBEL_ZURUECK.get(z.ds) || []);
  const intern = new Map(pruefe.filter(x => x.r.art === 'vorlage').map(x => [x.f.kennung, x.r.intern]));
  const zurueckgehaltenPflicht = a.felder.filter(f => f.pflicht && sensibelZurueck.has(intern.get(f.kennung) || f.kennung)).length;
  ds.zurueckgehalten = Object.assign({}, ds.zurueckgehalten, { pflicht: zurueckgehaltenPflicht });
  ds.vollstaendig = !ds.unbekannt.length
    && !ds.fehlend.some(f => f.pflicht !== false)
    && zurueckgehaltenPflicht === 0;
  /* U2-ADR-366 Teil 2, hier gebaut: die Antwort ist maschinell als Antwort auf GENAU diese Vorlage lesbar — je Vorlage ein
     Block mit den vier Zuständen aus `antwortAufTemplateErzeugen`. Freigegeben ist, was die Auswahl durchgelassen hat. */
  const freigegeben = new Set(ds.felder.concat(ds.fehlend).map(e => e.kennung));
  const jeVorlage = new Map();
  for (const x of pruefe) {
    if (x.r.art !== 'vorlage') continue;
    const v = x.r.vorlage;
    if (!jeVorlage.has(v)) jeVorlage.set(v, { id: v.vorlageId || v.id, moduleVersion: v.vorlageVersion, herkunft: x.r.anbieterId, datenSchema: {} });
    jeVorlage.get(v).datenSchema[x.f.kennung] = { typ: 'feld', sektor: x.r.sektor, feld: x.r.feld };
  }
  const bloecke = [];
  for (const lm of jeVorlage.values()) {
    const b = antwortAufTemplateErzeugen(lm, data, [...freigegeben].filter(k => lm.datenSchema[k]),
      { anfrageId: a.vorgang, feldBekannt: (def) => !!kennungFeldDef(def.sektor + '.' + def.feld) });
    if (antwortPasstZuTemplate(b, lm).passt) bloecke.push(b);
  }
  if (bloecke.length) ds.antwortAuf = bloecke;
  _antwortVerweiseAufloesen(ds, a.felder, optionen && optionen.personFelderAus, !!(optionen && optionen.sensibel));
  if (a.antwort && a.antwort.format) ds.zieldatei = _antwortZieldatei(a.antwort.format, ds, pruefe,
    Object.assign({}, optionen, { asksForChoice: _answerAsksFor(a, _answerQuestion(a.antwort.format)) }));   // a choice counts only if the request asks for the field
  // Without a named format the answer goes out in the standard of the format module (S-6a), the same way as every target file.
  else { const file = answerFile(ds); if (file) ds.zieldatei = file; }
  return ds;
}
/* ÜBERNAHME OHNE ABTIPPEN (W2, Entscheidung 03.11.2026: Zieldatei im Kern erzeugen und einbetten). Nennt die Anfrage ein
   Format (`antwort.format`), trägt die Antwort die fertige Datei in diesem Format, damit die Stelle sie einliest. Die Lese-App
   packt sie nur aus; Schreiber und Signaturprüfung bleiben im Kern.
   Grenzen, jede aus einer bestehenden Regel:
   · Nur ein Ausgabe-Format-MODUL (ab Werk oder angedockt). Ein eingebautes Ausgabeformat baut aus dem ganzen Depot und kennt
     die Auswahl der Anfrage nicht. Ein fremder Namensraum nur mit geprüfter Signatur (`formatModulZuExportKanal`, U2-ADR-465).
   · In die Datei geht nur, was die Antwort trägt: `nurKennungen` sind die Kennungen aus `felder`, gebaut durch denselben
     Filter wie jeder Export (`baueAusMapping`). Was die Übersicht vor dem Senden nicht nennt, geht nicht hinaus.
   · Ein Modul mit Anhang oder Vertreter-Feld nimmt die Antwort nicht: beide lesen am Filter vorbei.
   Geht es nicht, steht `grund` statt `inhalt` da, und die Antwort bleibt sonst unverändert.
   Probe: tests/mit-modul/antwort-zieldatei.test.js. */
function _antwortZieldatei(format, ds, pruefe, optionen) {
  const nein = (grund) => ({ format, grund });
  const wahl = _antwortZieldateiKanal(format);
  if (wahl.grund) return nein(wahl.grund);
  const kanal = wahl.kanal;
  const nurKennungen = new Set((ds.felder || []).map(e => _anfrageInterneKennung(e.kennung, pruefe))
    .map(k => { const sel = kennungZuSelektor(k); return sel ? sel.sektorId + '.' + sel.feldId : null; }).filter(Boolean));
  let inhalt = null;
  const answerChoice = (optionen && optionen.answerChoice && optionen.asksForChoice) ? optionen.answerChoice : undefined;
  try { inhalt = kanal.baue({ sensibel: !!(optionen && optionen.sensibel), nurKennungen, answerChoice }); } catch (e) { inhalt = null; }
  if (inhalt && typeof inhalt === 'object' && typeof inhalt.grund === 'string') return nein(inhalt.grund);
  if (typeof inhalt !== 'string') return nein('format-ohne-ergebnis');
  return { format, mime: kanal.mime, endung: kanal.endung, dateiname: _antwortZieldateiWort(kanal) + '.' + kanal.endung, inhalt };
}
/* Das Wort im Namen der Zieldatei: der Schlüssel aus dem Sprachmodul, wenn der Kanal einen nennt, sonst seine `dateibasis`. Wie die
   Datei heißt, ist Mechanik, kein Zweck (tests/ausgabewege-nach-zweck.test.js). */
function _antwortZieldateiWort(kanal) {
  const schluessel = kanal.dateiname;
  if (schluessel) return _dateinameWort(schluessel);
  return kanal.dateibasis;
}
/* FILE OF AN ANSWER THAT THE KERNEL WRITES (decided 20.11.2026; from the format module since 23.12.2026). Besides the admitted format modules an
   answer takes the formats of the table `format-angaben` that carry an `answer`. Only the modules built into the product fill this table; a module
   of a depot cannot add a line, and it cannot set the mark `antwortZieldatei` (no key of its description): the channel is made here.
   Every channel of an answer reads only `nurKennungen` and no attachments. `answer` names file (`mime`, `ending`, `fileName`), the question for a
   missing mandatory detail (`question`), numbers from a list (`counts`) and the sections of the PDF (`sections`).
   The probe of this channel holds which formats the factory modules carry. */
function answerFileChannels() {
  return Object.freeze(Object.entries(formatZuordnung('format-angaben')).filter(([, line]) => line && line.answer).map(([id, { answer }]) => Object.freeze({
    id, antwortZieldatei: true, mime: answer.mime, endung: answer.ending, dateibasis: answer.fileBase, dateiname: answer.fileName, baue: (opt) => _answerFileXml(id, opt) })));
}
/* Wählt den Kanal einer Antwort-Zieldatei: { kanal } oder { grund }. `liste` nur für die Probe (Rot-Beweise mit einer
   anderen Liste); der Kern ruft ohne sie. Ein Kanal der Liste gewinnt vor einem gleichnamigen Modul. */
function _antwortZieldateiKanal(format, liste) {
  const id = typeof format === 'string' ? format.trim() : '';
  const eingebaut = (Array.isArray(liste) ? liste : answerFileChannels()).find(k => k && k.id === id);
  let kanal = null;
  if (eingebaut) kanal = eingebaut.antwortZieldatei === true ? eingebaut : null;
  else { const m = exportFormatFuerId(id); kanal = (m && m.eingelassen) ? m : null; }
  if (!kanal) return { grund: 'format-fehlt' };
  if ((kanal.anhaenge && kanal.anhaenge.length) || kanal.vertreter) return { grund: 'format-liest-am-filter-vorbei' };
  return { kanal };
}
/* The file of an answer as XML. Envelope, namespaces, order, code list and mandatory details come from the format module. It is read through
   baueAusMapping: the same filters as every export (visible, sensitive, nurKennungen, provenance). If a mandatory detail is missing there is no
   file but a reason. This is an answer to an office, not a self-declaration: a detail from a signed credential goes with it (U2-ADR-030). */
function _answerFileXml(format, opt) {
  const line = formatAngaben(format), q = _answerQuestion(format), counts = {};
  for (const [name, source] of Object.entries(line.answer.counts || {})) counts[name] = source === 'ageGroups' ? _answerAgeGroups(opt || {}) : null;
  return _formatWriteXml(line, Object.assign({}, opt || {}, { ohneWahrheitsFilter: true }), {
    sektorId: bereichMitRolle('ankerNameFelder'),
    // If the depot has no value with a code, the choice of the person for this answer counts, but only one of the codes; nothing is recoded.
    ergaenzen: (w) => { if (q && !w[q.target] && opt && opt.answerChoice) w[q.target] = _eigenerWert(q.codes, String(opt.answerChoice)) || undefined; },
    werte: counts,
  });
}
/* THE QUESTION FOR A MISSING DETAIL (decided 21.11.2026). A format can need a sensitive detail as mandatory. The overview of the answer then says
   what happens without it:
   · `note`: the depot has a value with a code; if it is not ticked, the answer goes out without the file.
   · `choice`: the depot has no value with a code. The person chooses one code for this answer; nothing is guessed or set silently. The detail in
     the depot stays, unless the person takes the choice over expressly (default: no).
   Field, codes and sentences come from the module (`answer.question`). null if the format has no question or the request does not ask for the field. */
function _answerQuestion(format) {
  const q = (formatAngaben(typeof format === 'string' ? format.trim() : '').answer || {}).question;
  return q ? { ...q, codes: formatAngaben(q.codes.format)[q.codes.name] || {} } : null;
}
function _answerAsksFor(request, q) {
  const area = q ? bereichMitRolle('ankerNameFelder') : null;
  const id = area ? kennungAusSelektor(area, q.field) : null;
  return !!id && (Array.isArray(request.felder) ? request.felder : []).some((f) => f && f.kennung === id);
}
function answerQuestionModel(anfrage) {
  const a = (anfrage && anfrage.anfrage) ? anfrage.anfrage : anfrage;
  const q = a && a.antwort ? _answerQuestion(a.antwort.format) : null;
  if (!q || !_answerAsksFor(a, q)) return null;   // without the area nothing is said about the field (fail-closed)
  const area = bereichMitRolle('ankerNameFelder');
  if (_eigenerWert(q.codes, String(feldRohwert(area, q.field) || '').toLowerCase())) return { kind: 'note', text: STRINGS[q.texts.note] };
  const def = feldDefFuer(area, q.field);
  const options = (def && Array.isArray(def.optionen)) ? def.optionen : [];
  return { kind: 'choice', text: STRINGS[q.texts.choice], label: STRINGS[q.texts.label], format: a.antwort.format,
    values: Object.keys(q.codes).map((wert) => ({ wert, label: (options.find((x) => x && x.wert === wert) || {}).label || wert })),
    // The box for taking it over only where the person may edit.
    keep: _answerChoiceMayBeKept() ? STRINGS[q.texts.keep] : null };
}
/* Taking the choice over into the depot: only where the person may edit, and not in the preview. */
function _answerChoiceMayBeKept() {
  if (imVorschau()) return false;
  return Modus.darfBearbeiten();
}
/* Takes the choice over into the depot, only on the express wish of the person and only one of the codes. true if written. */
function answerChoiceKeep(format, wert) {
  const q = _answerQuestion(format);
  const w = q ? _eigenerWert(q.codes, String(wert || '')) : null;
  if (!w || !_answerChoiceMayBeKept()) return false;
  sektorFeldSetzen(bereichMitRolle('ankerNameFelder'), q.field, w, { eingabeArt: 'manuell' });   // the choice of the person, no import
  return true;
}
/* Numbers of adults and minors from the list of children: only the two numbers go out, no date of birth. The reference day is the day of the
   answer; the file names it. Counted only if the request names the list and every entry is clear: a whole date of birth, or a year that decides
   alone (any age but that of the majority itself, _volljaehrigAb). Otherwise neither number goes out. */
function _answerAgeGroups(opt, heute) {
  const sektorId = bereichMitRolle('schutzbefohleneListe');
  const feldId = sektorId ? bereichRolle(sektorId, 'schutzbefohleneListe') : null;
  if (!feldId || !opt.nurKennungen || !opt.nurKennungen.has(kennungAusSelektor(sektorId, feldId))) return null;
  if (!opt.sensibel && feldIstSensibel(feldDefFuer(sektorId, feldId), sektorId)) return null;
  const liste = kinderMitStatus(heute);
  if (!liste.length) return null;
  let adults = 0, minors = 0;
  for (const { status } of liste) {
    if (status.minderjaehrig == null) return null;
    if (status.unsicher && status.alter === _volljaehrigAb()) return null;
    if (status.minderjaehrig) minors += 1; else adults += 1;
  }
  const h = _heuteTeile(heute), two = (n) => String(n).padStart(2, '0');
  return { adults, minors, date: h.y + '-' + two(h.mo) + '-' + two(h.d) };
}
/* ÜBERNAHME OHNE ABTIPPEN (W1, Wort der Abstimmung vom 04.11.2026). Ein Verweis in `roh` ({ref: <id>}) zeigt auf das
   Personen- oder Institutionsregister des Depots, und das hat der Empfänger nicht. Je Verweis steht darum ein Eintrag in
   `personen` (ref und die Namensteile) oder `institutionen` (ref und Name). Mehr nicht: die Antwort zeigt von einer Person
   nur den Namen (`wert`), und die Übersicht vor dem Senden nennt nichts darüber hinaus. Geburtsdatum, Geburtsort und
   Anschrift einer verwiesenen Person gehen nach der Verweis-Export-Regel (D0) nie mit. Braucht ein Empfänger mehr, ist
   das ein eigener Zuschnitt mit Übersicht. Probe: tests/mit-modul/antwort-uebernahme.test.js. */
/* Nennt ein Feld der Anfrage `personFelder` (s. ANFRAGE_PERSON_FELDER), bekommt der Eintrag jeder Person, auf
   die dieses Feld verweist, genau diese Felder dazu, ohne die Zeilen, die die Person in der Übersicht abgewählt hat
   (`aus`: '<kennung>|people.person/<feld>'). Die Anschrift über die eine Leseregel (`anschriftFuerAusgabe`), nie die frühere
   Zeile. Was die Person nicht führt, steht in `fehlend`. Ein zurückgehaltenes Verweisfeld steht nicht in `felder` und gibt
   darum keine Personenfelder heraus. */
function _antwortVerweiseAufloesen(ds, anfrageFelder, aus, frei) {
  const refs = [];
  const sammelnIn = (x, ziel) => {
    if (Array.isArray(x)) { for (const y of x) sammelnIn(y, ziel); return; }
    if (!x || typeof x !== 'object') return;
    if (typeof x.ref === 'string' && x.ref && !ziel.includes(x.ref)) ziel.push(x.ref);
    for (const v of Object.values(x)) if (v && typeof v === 'object') sammelnIn(v, ziel);
  };
  const sammeln = (x) => sammelnIn(x, refs);
  for (const e of (ds.felder || [])) sammeln(e.roh);
  const abgewaehlt = (aus instanceof Set) ? aus : new Set(Array.isArray(aus) ? aus : []);
  const nachFeld = new Map((anfrageFelder || []).filter(f => f && Array.isArray(f.personFelder)).map(f => [f.kennung, f.personFelder]));
  const verlangt = new Map();   // ref → Kennungen der Personenfelder
  for (const e of (ds.felder || [])) {
    const pf = nachFeld.get(e.kennung);
    if (!pf) continue;
    const r = [];
    sammelnIn(e.roh, r);
    /* Abgewählt wird je Person ('<kennung>|<personenfeld>|<ref>') oder für alle Personen des Felds ('<kennung>|<personenfeld>').
       Die abgewählte bisherige Anschrift nimmt die vier Teile mit. */
    const aus = (k, ref) => abgewaehlt.has(e.kennung + '|' + k) || abgewaehlt.has(e.kennung + '|' + k + '|' + ref);
    const anschriftK = PERSON_REGISTER_KENNUNG + '/anschrift';
    for (const ref of r) {
      for (const k of pf) {
        if (aus(k, ref)) continue;
        if (aus(anschriftK, ref) && ANSCHRIFT_TEILE.indexOf(k.slice(PERSON_REGISTER_KENNUNG.length + 1)) >= 0) continue;
        if (!verlangt.has(ref)) verlangt.set(ref, []);
        if (!verlangt.get(ref).includes(k)) verlangt.get(ref).push(k);
      }
    }
  }
  const menschen = (data && Array.isArray(data.menschen)) ? data.menschen : [];
  const institutionen = (data && Array.isArray(data.institutionen)) ? data.institutionen : [];
  const text = (v) => (typeof v === 'string' && v.trim()) ? v.trim() : '';
  const personen = [], inst = [];
  for (const ref of refs) {
    const m = personZurAusgabe(menschen.find(x => x && x.id === ref), undefined, frei);
    if (m) {
      const p = { ref };
      for (const k of ['name', entryField('last'), entryField('first')]) if (k && text(m[k])) p[k] = text(m[k]);
      if (verlangt.has(ref) && !personWithheld(m)) _antwortPersonFelder(p, m, verlangt.get(ref));
      personen.push(p);
      continue;
    }
    const i = institutionen.find(x => x && x.id === ref);
    if (i) inst.push({ ref, name: text(i.name) });
  }
  // Ein zweiter Lauf (Antwort auf eine Anfrage nach dem Datensatz) ersetzt die Blöcke ganz; nichts aus dem ersten bleibt stehen.
  delete ds.personen; delete ds.institutionen;
  if (personen.length) ds.personen = personen;
  if (inst.length) ds.institutionen = inst;
}
// Die Werte der verlangten Personenfelder, unter dem Namen aus dem Feldregister (PERSON_REGISTER_UNTERFELDER).
function _antwortPersonFelder(p, m, kennungen) {
  const kernId = {};
  for (const [id, name] of Object.entries(PERSON_REGISTER_UNTERFELDER)) kernId[name] = id;
  const deceased = recordMarkField('deceased'), kernNameOf = (id) => _eigenerWert(PERSON_REGISTER_UNTERFELDER, id);
  const leseregel = anschriftFuerAusgabe(m);
  const anschrift = leseregel.teile;
  /* Gilt nach der Leseregel noch die bisherige Zeile, geht sie als `anschrift` mit, aber nur, wenn alle vier Teile verlangt
     und keiner abgewählt ist. Sonst bleiben die Teile fehlend; nichts geht über das Verlangte hinaus. */
  const alleTeile = ANSCHRIFT_TEILE.length > 0 && ANSCHRIFT_TEILE.every((t) => kennungen.indexOf(PERSON_REGISTER_KENNUNG + '/' + t) >= 0);
  const alteZeile = alleTeile && !leseregel.getrennt && !!leseregel.zeile;
  if (alteZeile) p.anschrift = leseregel.zeile;
  const fehlend = [];
  for (const k of kennungen) {
    const name = k.slice(PERSON_REGISTER_KENNUNG.length + 1);
    if (alteZeile && ANSCHRIFT_TEILE.indexOf(name) >= 0) continue;
    let wert;
    if (ANSCHRIFT_TEILE.indexOf(name) >= 0) wert = anschrift[name];
    else if (deceased && name === kernNameOf(deceased)) wert = m[deceased] === true;
    else wert = (typeof m[kernId[name]] === 'string' && m[kernId[name]].trim()) ? m[kernId[name]].trim() : undefined;
    if (wert === undefined || wert === '') fehlend.push(k); else p[name] = wert;
  }
  if (fehlend.length) p.fehlend = fehlend;
}
