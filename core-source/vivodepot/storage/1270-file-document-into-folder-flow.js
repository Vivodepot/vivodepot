// Ins eigene Depot legen (Mappe) — S7/S9-Verbindung: ein selbst erzeugtes Dokument ist ein
// Dokument wie jedes andere, gehört an denselben Ort. Bereich Vorsorge, Label aus dem Modul.
// Umgeht den Datei-Picker-Weg (mappeDateiAufnehmen/flowMappeUpload) bewusst: dort wählt die
// Bürgerin eine vorhandene Datei aus — hier entsteht das Dokument im selben Moment, in dem es
// abgelegt wird, es gibt nichts auszuwählen.
async function flowDokumentInMappeAblegen(modulId, zeilenId) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.exportGesamtPdfFehlt, 'info');
    return 'kein-jspdf';
  }
  const da = _modulOderVorlage(modulId).dokAusgabe;
  let sheet;
  try { sheet = _dokumentPdfMitPruefung(modulId, zeilenId); } catch (e) { _documentBoxesMissing(e); return null; }
  const { doc, funde } = sheet;   // U2-ADR-263
  if (funde.length) { _pdfSchriftlueckeWarnen(funde); return null; }
  const blob = pdfBlobGeprueft(doc);
  const inhalt = await _blobZuDataUrl(blob);
  // Zug 2 (Speichergrenzen, 12.08.2026): auch der Selbst-Ablegen-Weg respektiert die harte
  // Gesamt-Grenze — dieselbe eine Prüfung wie beim Datei-Picker und beim autoritativen Import.
  let id;
  try {
    id = mappeEintragHinzufuegen({
      beschriftung: da.h1, dateiname: _dokumentDateiname(modulId, 'pdf'), erzeugtVonVivodepot: true,
      mime: blob.type, groesse: dataUrlGroesse(inhalt), bereich: da.mappeBereich || _VORSORGE_ORTE.bereich, inhalt,
    });
  } catch (e) {
    if (typeof ui !== 'undefined' && ui.toast) ui.toast((e && e.vdDepotZuGross) ? STRINGS.depotGesamtZuGross : STRINGS.mappeFehler, 'fehler');
    return null;
  }
  stillGesichertMelden(STRINGS.dokumentInMappeAbgelegt, 'ok');
  return id;
}

/* Die Umkehrung der Dokument-PDFs (30.11.2026, Einbettung im Standard, Leseseite). `_dokumentPdfMitPruefung` bettet die Datenfassung
   des Dokuments ein (_dokumentDatenfassung). Diese Funktion legt sie zurück in das richtige Dokument, für jeden Eintrag der Registry:
   PV in die Felder des Bereichs Vorsorge; KI, Vollmacht und Betreuungsverfügung in ihre Zeile der Instrumente (die Vollmacht in die Zeile
   `zeilenId`, wenn es sie gibt); ein Logikmodul (Erbschein, Pro-Auszüge, Berufsmodule) über sein datenSchema an die Stellen, die es liest.
   Gelesen wird nur, was das Dokument selbst trägt: die Felder, die seine Abschnitte lesen (_dokumentGelesenFelder, dieselbe Menge wie die
   Einbettung); Zeilen fremder Instrumente, auf die es nur verweist, bleiben bei ihrem Dokument. Ein leeres Feld wird gefüllt, ein gleiches
   bleibt, ein abweichender Wert bleibt stehen und kommt als Konflikt zurück; überschrieben wird nur mit `ueberschreiben: true`. Jede
   Schreibung trägt die Herkunft (eingabeArt 'import', quelle).
   PERSONEN (30.11.2026): zugeordnet wird über die ref. Fehlt die Person im Depot, wird sie nie still angelegt und nie verworfen: sie
   steht namentlich mit ihren Angaben in `personenOffen`, das Feld wartet. Die Vorschau bietet sie an; der zweite Aufruf nennt die Wahl in
   `personen: { <schluessel>: <personId> | 'anlegen' }`. Die Wahl gilt JE EINTRAG, nie je Name: zwei gleichnamige Personen eines
   Dokuments sind zwei Einträge mit zwei Schlüsseln (_dokumentDatensatzPersonSchluessel) und werden nie still zu einer.
   ZEILEN: Werte, die das Dokument aus mehreren Zeilen zusammensetzt (listenfeldAlle, listenfeldAlleVerbunden, personenNamen je Zeile),
   reisen in `daten._zeilen[<schlüssel>]` als Zeilen (ein Unterstrich: formatSerialisieren lässt „__“-Schlüssel weg); jede kommt als Listenzeile an, eine gleiche bleibt.
   ALLES ODER NICHTS: wirft ein Schreibschritt mitten im Lauf, steht das Depot danach wie vorher (auch angelegte Personen und Stempel);
   Rückgabe { ok: false, grund: 'fehler', zurueckgesetzt: true }. Eine Vollmacht ohne zeilenId, deren Werte schon alle in einer
   vorhandenen stehen, ist dieselbe: keine zweite Zeile.
   Wirft nie. Rückgabe { ok, modulId, zeilenId, gesetzt, gleich, konflikte, verworfen, personenOffen } oder { ok: false, grund }.
   Probe: tests/dokumentmodul-datensatz-rundweg.test.js. */
// Motor → Instrument-Typ der Zeile, in die der Datensatz geht (vorsorge-ablauf); ein Motor, der den Bereich liest, schreibt auch dorthin.
const _DOKUMENT_DATENSATZ_ZEILE = Object.freeze(Object.fromEntries(Object.entries(_VORSORGE_ABLAUF.motoren || {})
  .filter(([, e]) => e.source !== 'area').map(([motor, e]) => [motor, e.typ])));
// A field the engine hands to the document as a list of one (`asList`) is one reference in the row.
function _engineSingleReference(name, fieldId) { return (_vorsorgeMotor(name).fields || []).some((f) => f.asList && f.field === fieldId); }
const _DOKUMENT_DATENSATZ_WARTET = Object.freeze({ wartet: true });
// Welche Schlüssel des Datensatzes das Dokument trägt: dieselbe Menge, aus der die Einbettung entsteht (_dokumentGelesenFelder), keine zweite
// Ableitung. `listen` sind Zeilen fremder Instrumente, auf die das Dokument nur verweist (PV Ziffer 2.7); sie gehören ihrem eigenen Dokument.
function _dokumentDatensatzFelder(modul) {
  const g = (modul && Array.isArray(modul.abschnitte)) ? _dokumentGelesenFelder(modul) : { felder: new Set(), listen: [] };
  return { felder: g.felder, listen: new Set(g.listen.map((l) => l.feld).filter((f) => !g.felder.has(f))) };
}
function _dokumentDatensatzLeer(w) {
  return w == null || w === '' || (Array.isArray(w) && !w.length);
}
function _istPersonVerweis(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v) && ('ref' in v || 'override' in v);
}
// Eine Person aus der Einbettung: { ref, name, …gezeigte Angaben } oder nur ein Name (Logikmodule). → { ref } | { override } |
// _DOKUMENT_DATENSATZ_WARTET (steht dann in kontext.offen) | null (weder ref noch Name: nichts anzubieten).
/* Der Schlüssel eines Eintrags, unter dem die Wahl steht: die Kennung des Quelldepots, wenn die Einbettung sie trägt (dieselbe Person in
   zwei Feldern bleibt eine), sonst Feld und laufende Nummer im Dokument. Beide Aufrufe gehen dieselben Werte in derselben Reihenfolge
   durch und bilden dieselben Schlüssel. Nie der Name: zwei gleichnamige Personen bekämen dieselbe Wahl. */
function _dokumentDatensatzPersonSchluessel(p, feldId, kontext) {
  if (typeof p.ref === 'string' && p.ref) return 'ref:' + p.ref;
  const n = kontext.nummer[feldId] || 0;
  kontext.nummer[feldId] = n + 1;
  return 'feld:' + feldId + '#' + n;
}
function _dokumentDatensatzPerson(v, feldId, kontext) {
  const p = (typeof v === 'string') ? { name: v } : v;
  if (!p || typeof p !== 'object') return null;
  if (typeof p.override === 'string' && p.override && !p.ref) return { override: p.override };
  const menschen = (data && Array.isArray(data.menschen)) ? data.menschen : [];
  if (typeof p.ref === 'string' && p.ref && menschen.some((m) => m && m.id === p.ref)) return { ref: p.ref };
  const name = (typeof p.name === 'string') ? p.name.trim() : '';
  if (!name) return null;
  const schluessel = _dokumentDatensatzPersonSchluessel(p, feldId, kontext);
  const wahl = Object.prototype.hasOwnProperty.call(kontext.personen, schluessel) ? kontext.personen[schluessel] : undefined;
  if (typeof wahl === 'string' && wahl !== 'anlegen' && menschen.some((m) => m && m.id === wahl)) return { ref: wahl };
  if (wahl === 'anlegen') {
    if (!kontext.angelegt.has(schluessel)) {
      const angaben = Object.assign({}, p); delete angaben.ref;
      kontext.angelegt.set(schluessel, personHinzufuegen(angaben));
    }
    return { ref: kontext.angelegt.get(schluessel) };
  }
  if (!kontext.offen.some((o) => o.schluessel === schluessel)) {
    const angaben = Object.assign({}, p); delete angaben.ref;
    const gleich = personFindenNachName(name);
    kontext.offen.push({ schluessel, feldId, name, angaben, gleichnamig: gleich ? gleich.id : null });
  }
  return _DOKUMENT_DATENSATZ_WARTET;
}
// Vergleichsform eines Werts: von Hand angelegte und eingelesene Zeilen tragen dieselbe Angabe in verschiedener Form (Verweis
// { ref, override: '' } gegen { ref }, leeres '' gegen fehlend). Leer wird null, ein Verweis { ref } oder sonst { override }; Listen je Element.
function _datensatzVergleichsform(w) {
  if (_dokumentDatensatzLeer(w)) return null;
  if (Array.isArray(w)) return w.map(_datensatzVergleichsform);
  if (_istPersonVerweis(w)) return (typeof w.ref === 'string' && w.ref) ? { ref: w.ref } : { override: w.override || '' };
  return w;
}
// Ein Wert mit Personen darin: wartet eine davon, wartet der ganze Wert (nichts halb Geschriebenes). Gelesen werden trotzdem alle
// Einträge, damit jede offene Person in derselben Runde angeboten wird und die Schlüssel in beiden Aufrufen gleich gezählt sind.
function _dokumentDatensatzWert(w, feldId, kontext) {
  if (Array.isArray(w)) {
    const aus = [];
    let wartet = false;
    for (const e of w) {
      const r = _istPersonVerweis(e) ? _dokumentDatensatzPerson(e, feldId, kontext) : e;
      if (r === _DOKUMENT_DATENSATZ_WARTET) wartet = true;
      else if (r != null) aus.push(r);
    }
    return wartet ? _DOKUMENT_DATENSATZ_WARTET : aus;
  }
  return _istPersonVerweis(w) ? _dokumentDatensatzPerson(w, feldId, kontext) : w;
}
// Das Datenschema eines Logikmoduls (Erbschein, Pro-Auszüge, Berufsmodule): dieselbe geprüfte Fassung, aus der _modulOderVorlage den
// Generator baut. null für Vorsorge-Module und Vorlagen.
function _logikModulSchemaFuer(modulId) {
  if (VORSORGE_MODUL_BY_ID[modulId]) return null;
  const roh = _logikModuleAlle(data).find((m) => m && m.id === modulId);
  if (!roh) return null;
  const g = logikModulPruefen(roh);
  return (g && g.gueltig && g.logik && g.logik.datenSchema && typeof g.logik.datenSchema === 'object') ? g.logik.datenSchema : null;
}
// Ein Logikmodul liest über sein datenSchema. Umkehrbar ist, was genau EINE Stelle liest: 'feld', 'listenfeld' und 'listenfeldPersonenNamen'
// (Unterfeld der Zeile mit der Diskriminante). Was aus mehreren Zeilen zusammengesetzt ist (listenfeldAlle, listenfeldAlleVerbunden,
// personenNamen je Zeile), kommt über `zeilen` (= daten._zeilen) als Zeilen zurück. Nur `verbinden` (Felder zu einem Text) und eine
// Mehrzeilen-Angabe ohne mitgereiste Zeilen bleiben abgeleitet.
function _logikDatensatzUebernehmen(schema, neu, zeilenRoh, entscheiden, extra, aus, kontext) {
  const zeilen = new Map();   // sektor|feld|diskFeld|diskWert → { def, felder: [{ k, unterfeld, wert }] }
  for (const k of Object.keys(neu)) {
    const def = schema[k];
    if (!def || typeof def !== 'object') { aus.verworfen.push({ feldId: k, grund: 'nicht-im-dokument' }); continue; }
    if (def.typ === 'feld' && def.sektor && def.feld) {
      const sek = (data.sektoren && data.sektoren[def.sektor]) || {};
      if (entscheiden(k, sek[def.feld])) sektorFeldSetzen(def.sektor, def.feld, neu[k], extra);
      continue;
    }
    if ((def.typ === 'listenfeld' || def.typ === 'listenfeldPersonenNamen') && def.sektor && def.feld && def.unterfeld
      && def.diskriminante && typeof def.diskriminante.feld === 'string') {
      let w = neu[k];
      if (def.typ === 'listenfeldPersonenNamen') {
        w = _dokumentDatensatzWert((Array.isArray(w) ? w : []).map((n) => (typeof n === 'string') ? { ref: '', name: n } : n), k, kontext);
        if (w === _DOKUMENT_DATENSATZ_WARTET) continue;
      }
      const schl = [def.sektor, def.feld, def.diskriminante.feld, def.diskriminante.wert].join('|');
      const z = zeilen.get(schl) || { def, felder: [] };
      z.felder.push({ k, unterfeld: def.unterfeld, wert: w });
      zeilen.set(schl, z);
      continue;
    }
    const unterfelder = def.typ === 'listenfeldAlleVerbunden' ? (Array.isArray(def.unterfelder) ? def.unterfelder : [])
      : ((def.typ === 'listenfeldAlle' || def.typ === 'personenNamen') && def.unterfeld) ? [def.unterfeld] : null;
    let roh = zeilenRoh && Array.isArray(zeilenRoh[k]) ? zeilenRoh[k] : null;
    // Personen je Zeile reisen schon als Namen: daraus werden Zeilen mit je einer Person.
    if (!roh && def.typ === 'personenNamen' && def.unterfeld && Array.isArray(neu[k])) roh = neu[k].map((n) => ({ [def.unterfeld]: { ref: '', name: n } }));
    if (!unterfelder || !unterfelder.length || !def.sektor || !def.feld || !roh) { aus.verworfen.push({ feldId: k, grund: 'abgeleitet' }); continue; }
    _logikZeilenAblegen(def, unterfelder, roh, k, extra, aus, kontext);
  }
  for (const { def, felder } of zeilen.values()) {
    const liste = _listeOder(def.sektor, def.feld);
    const idx = liste.findIndex((r) => r && r[def.diskriminante.feld] === def.diskriminante.wert);
    const zeile = idx >= 0 ? Object.assign({}, liste[idx]) : { [def.diskriminante.feld]: def.diskriminante.wert };
    let geaendert = false;
    for (const f of felder) {
      neu[f.k] = f.wert;
      if (entscheiden(f.k, zeile[f.unterfeld])) { zeile[f.unterfeld] = f.wert; geaendert = true; }
    }
    if (!geaendert) continue;
    if (idx >= 0) listenEintragAktualisieren(def.sektor, def.feld, idx, zeile, extra);
    else listenEintragHinzufuegen(def.sektor, def.feld, zeile, extra);
  }
  return aus;
}
// Zeilen einer Mehrzeilen-Angabe: je Zeile nur die Unterfelder, die das Schema nennt. Abgeglichen wird nach Vielfachheit: steht eine
// Zeile im Dokument n-mal und im Depot schon m-mal (gleich in diesen Unterfeldern), kommen n−m dazu. Zwei echte gleiche Zeilen (zwei
// Konten bei derselben Bank) bleiben so zwei, und dieselbe Datei ein zweites Mal verdoppelt nichts. Gezählt wird das Depot VOR dem Lauf,
// nicht samt der gerade angehängten Zeilen. Eine Zeile mit einer wartenden Person wartet ganz.
function _logikZeilenAblegen(def, unterfelder, roh, k, extra, aus, kontext) {
  const schluessel = (x) => JSON.stringify(unterfelder.map((u) => _datensatzVergleichsform(x == null ? null : x[u])));
  const vorhanden = new Map();
  for (const x of _listeOder(def.sektor, def.feld)) if (x) vorhanden.set(schluessel(x), (vorhanden.get(schluessel(x)) || 0) + 1);
  let neuAngelegt = 0, schonDa = 0;
  for (const r of roh) {
    if (!r || typeof r !== 'object') continue;
    const zeile = {};
    let wartet = false;
    for (const u of unterfelder) {
      if (_dokumentDatensatzLeer(r[u])) continue;
      const w = _dokumentDatensatzWert(r[u], k, kontext);
      if (w === _DOKUMENT_DATENSATZ_WARTET) wartet = true;   // weiter lesen: jede Person der Zeile wird angeboten, gezählt wie im zweiten Aufruf
      else if (!_dokumentDatensatzLeer(w)) zeile[u] = w;
    }
    if (wartet || !Object.keys(zeile).length) continue;
    const s = schluessel(zeile);
    if ((vorhanden.get(s) || 0) > 0) { vorhanden.set(s, vorhanden.get(s) - 1); schonDa++; continue; }
    listenEintragHinzufuegen(def.sektor, def.feld, zeile, extra);
    neuAngelegt++;
  }
  if (neuAngelegt) aus.gesetzt.push(k); else if (schonDa) aus.gleich.push(k);
}
// Für „alles oder nichts“: eine Kopie der Struktur des Depots (Objekte und Listen neu, Werte geteilt — Texte und Dateiinhalte werden
// nicht verdoppelt). Wirft das Zurückschreiben mitten im Lauf, setzt _depotStrukturZurueck das Depot auf diesen Stand.
function _depotStrukturKopie(o) {
  if (Array.isArray(o)) return o.map(_depotStrukturKopie);
  if (o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype) {
    const k = {};
    for (const s of Object.keys(o)) k[s] = _depotStrukturKopie(o[s]);
    return k;
  }
  return o;
}
function _depotStrukturZurueck(kopie) {
  for (const s of Object.keys(data)) delete data[s];
  Object.assign(data, kopie);
}
function dokumentModulDatensatzUebernehmen(modulId, daten, optionen) {
  let vorLauf = null;
  try {
    if (!data) return { ok: false, grund: 'kein-depot' };
    const opt = (optionen && typeof optionen === 'object') ? optionen : {};
    // Der Eintrag der Registry trägt den Motor und die Abschnitte an seinem Generator (dieselbe Stelle wie _dokumentPdfMitPruefung).
    const reg = _modulOderVorlage(modulId);
    const modul = reg && reg.generator;
    const motor = modul && modul.motor;
    const menge = _dokumentDatensatzFelder(modul);
    const logikSchema = motor ? null : _logikModulSchemaFuer(modulId);
    if (!logikSchema && (!motor || (_vorsorgeMotor(motor).source !== 'area' && !_DOKUMENT_DATENSATZ_ZEILE[motor]))) return { ok: false, grund: 'modul-unbekannt' };
    if (menge.felder.size === 0) return { ok: false, grund: 'modul-unbekannt' };
    if (!daten || typeof daten !== 'object' || Array.isArray(daten)) return { ok: false, grund: 'datensatz-ungueltig' };
    // herkunft: Text oder die Herkunft aus der Hülle des Lesers ({ quelle, formatKennung, erstelltAm, modulHerkunft }).
    const hk = opt.herkunft;
    const quelle = (hk && typeof hk === 'object') ? [hk.formatKennung, hk.quelle, hk.erstelltAm].filter((x) => typeof x === 'string' && x).join(' · ')
      : String(hk || '').trim();
    const extra = { eingabeArt: 'import', quelle: quelle || formatAngaben('pdf').quelleOhneAngabe };
    const kontext = { personen: (opt.personen && typeof opt.personen === 'object') ? opt.personen : {}, angelegt: new Map(), offen: [], nummer: Object.create(null) };
    // Ab hier kann geschrieben werden (schon die Verweis-Auflösung legt gewählte Personen an): alles oder nichts.
    vorLauf = _depotStrukturKopie(data);
    const erlaubt = menge.felder;
    const aus = { ok: true, modulId, zeilenId: null, gesetzt: [], gleich: [], konflikte: [], verworfen: [], personenOffen: kontext.offen };
    // Was ins Ziel kommt: je Feld der Wert nach der Verweis-Auflösung. Fremde Schlüssel (der ganze Bereich, Ids) fallen hier weg.
    const neu = {};
    for (const k of Object.keys(daten)) {
      if (k === '_zeilen') continue;
      if (!erlaubt.has(k)) {
        if (k !== 'id' && k !== instrumentTypeField()) aus.verworfen.push({ feldId: k, grund: menge.listen.has(k) ? 'eigenes-dokument' : 'nicht-im-dokument' });
        continue;
      }
      let w = daten[k];
      if (_engineSingleReference(motor, k) && Array.isArray(w)) w = w.length ? w[0] : null;
      if (_dokumentDatensatzLeer(w)) continue;
      // Ein Logikmodul liest Personen und Zeilen selbst (s. _logikDatensatzUebernehmen); der Wert geht dort roh hinein.
      const r = logikSchema ? w : _dokumentDatensatzWert(w, k, kontext);
      if (r === _DOKUMENT_DATENSATZ_WARTET) continue;
      if (_dokumentDatensatzLeer(r)) { aus.verworfen.push({ feldId: k, grund: 'verweis-ohne-angaben' }); continue; }
      neu[k] = r;
    }
    const gleichWert = (a, b) => JSON.stringify(_datensatzVergleichsform(a)) === JSON.stringify(_datensatzVergleichsform(b));
    const entscheiden = (k, vorher) => {
      if (_dokumentDatensatzLeer(vorher)) { aus.gesetzt.push(k); return true; }
      if (gleichWert(vorher, neu[k])) { aus.gleich.push(k); return false; }
      if (opt.ueberschreiben === true) { aus.gesetzt.push(k); return true; }
      aus.konflikte.push({ feldId: k, vorhanden: vorher, neu: neu[k] });
      return false;
    };
    const zeilenRoh = (daten._zeilen && typeof daten._zeilen === 'object') ? daten._zeilen : null;
    if (logikSchema) return _logikDatensatzUebernehmen(logikSchema, neu, zeilenRoh, entscheiden, extra, aus, kontext);
    // Bereich und Liste der Instrumente über ihre Rolle (instrumenteListe), nicht als Kennung im Kern.
    const vsB = bereichMitRolle('instrumenteListe');
    const vsL = vsB ? bereichRolle(vsB, 'instrumenteListe') : null;
    if (!vsB || !vsL) return { ok: false, grund: 'bereich-fehlt' };   // ohne Bereich der Instrumente nichts still verwerfen
    if (_vorsorgeMotor(motor).source === 'area') {
      const sek = (data.sektoren && vsB && data.sektoren[vsB]) || {};
      for (const k of Object.keys(neu)) if (entscheiden(k, sek[k])) sektorFeldSetzen(vsB, k, neu[k], extra);
      return aus;
    }
    const instrument = _DOKUMENT_DATENSATZ_ZEILE[motor], byId = _vorsorgeMotor(motor).source === 'rowById';
    const liste = _listeOder(vsB, vsL);
    let idx = liste.findIndex((r) => r && instrumentTypeOf(r) === instrument && (!byId || (opt.zeilenId && r.id === opt.zeilenId)));
    // Vollmacht ohne passende zeilenId: trägt eine vorhandene Vollmacht schon alle Werte dieses Dokuments, ist es dieselbe (dieselbe
    // Datei ein zweites Mal); es entsteht keine zweite Zeile.
    if (idx < 0 && byId && Object.keys(neu).length) {
      idx = liste.findIndex((r) => r && instrumentTypeOf(r) === instrument && Object.keys(neu).every((k) => gleichWert(r[k], neu[k])));
    }
    if (idx < 0) {
      const zeile = newInstrumentRow(instrument);
      for (const k of Object.keys(neu)) { zeile[k] = neu[k]; aus.gesetzt.push(k); }
      if (!aus.gesetzt.length) return aus;
      listenEintragHinzufuegen(vsB, vsL, zeile, extra);
      const n = _listeOder(vsB, vsL);
      aus.zeilenId = (n[n.length - 1] && n[n.length - 1].id) || null;
      return aus;
    }
    const zeile = Object.assign({}, liste[idx]);
    aus.zeilenId = zeile.id || null;
    let geaendert = false;
    for (const k of Object.keys(neu)) if (entscheiden(k, zeile[k])) { zeile[k] = neu[k]; geaendert = true; }
    if (geaendert) listenEintragAktualisieren(vsB, vsL, idx, zeile, extra);
    return aus;
  } catch (e) {
    let zurueck = false;
    if (vorLauf && data) { try { _depotStrukturZurueck(vorLauf); zurueck = true; } catch (_) { /* bleibt false */ } }
    return { ok: false, grund: 'fehler', meldung: String((e && e.message) || e), zurueckgesetzt: zurueck };
  }
}

/* Eine Stelle für ein eingelesenes Dokument mit Datei (30.11.2026): die Datei in die Mappe, der Datensatz in data.dokumente mit
   mappeRef auf sie. Für die Leseseite der Dokument-PDFs und für die Urschrift aus einem ISiK-Bündel. Scheitert der
   Datensatz, nimmt die Funktion den Mappe-Eintrag zurück. Liegt dieselbe Datei (gleicher Inhalt) schon mit einem Datensatz
   gleichen Typs in der Mappe, entsteht nichts Neues und die vorhandenen Ids kommen zurück. Wirft nie.
   Rückgabe { ok, mappeId, dokId, neu } oder { ok: false, grund }. Probe: tests/dokumentmodul-datensatz-rundweg.test.js. */
function dokumentMitDateiAblegen(obj, jetzt) {
  try {
    if (!data) return { ok: false, grund: 'kein-depot' };
    const o = (obj && typeof obj === 'object') ? obj : {};
    const inhalt = String(o.inhalt || '');
    if (!inhalt) return { ok: false, grund: 'ohne-datei' };
    const typ = (typeof o.typ === 'string') ? o.typ : '';
    const doks = (data && Array.isArray(data.dokumente)) ? data.dokumente : [];
    const vorhanden = doks.find((d) => d && d.typ === typ && d.mappeRef && d.mappeRef.ref
      && (mappeEintrag(d.mappeRef.ref) || {}).inhalt === inhalt);
    if (vorhanden) return { ok: true, mappeId: vorhanden.mappeRef.ref, dokId: vorhanden.id, neu: false };
    let mappeId;
    try {
      mappeId = mappeEintragHinzufuegen({
        beschriftung: o.beschriftung || o.name || o.dateiname, dateiname: o.dateiname, mime: o.mime,
        groesse: dataUrlGroesse(inhalt), bereich: o.sektorId || undefined, inhalt,
        aussteller: o.aussteller, importDatum: heuteLokal(),
      });
    } catch (e) {
      return { ok: false, grund: (e && e.vdDepotZuGross) ? 'depot-zu-gross' : 'mappe-fehler' };
    }
    const dok = dokumentAnlegen({
      typ, name: o.name || o.beschriftung || '', sektorId: o.sektorId || '', gueltigAb: o.gueltigAb || null,
      mappeRef: { ref: mappeId, override: null }, quelle: 'import',
    }, jetzt || new Date(), data);   // die Ablage in der Mappe hat schon markiert
    if (!dok) { mappeEntfernen(mappeId); return { ok: false, grund: 'datensatz-fehler' }; }
    return { ok: true, mappeId, dokId: dok.id, neu: true };
  } catch (e) {
    return { ok: false, grund: 'fehler', meldung: String((e && e.message) || e) };
  }
}

/* ── Bild C — Regal + Cross-Sektor-Sichtbarkeit (Weg β, Liste-Projektion; U2-Auftrag 11.07.) ───
   Regal = oberste Karten-Schicht PRO Sektor. Cross-Sektor-Sichtbarkeit entsteht NICHT über die
   zwei bestehenden Filter (dokumentPanelHTML/erkennungsVorschlaege bleiben byte-gleich), sondern
   über eine additive Projektion, die die LISTE-Records liest (dort lebt `art`). Verweis-Karte =
   Zeiger auf den Heimat-Record (single source of truth, PRINCIPLES Wurzel 1) — keine Kopie. */

// Karten-Anzeige-Metadaten je Instrument (Status-Gate + Herkunft-Etikett). Rein Anzeige, deshalb
// in der Render-Schicht (nicht im Modul-Vertrag). „amtlich" = BMJ-Formulare mit gebautem Generator
// (PV, seit 01.08.2026 auch Vollmacht und Betreuungsverfügung); „eigenhändig" = § 2247 / selbst
// verfasst bzw. noch kein Generator gebaut (Testament, KI, Sorgerecht).
// U2-ADR-096 / Block H: KEIN `gateFeld` mehr. Alle sechs Gate-Felder sind entfallen; der Pfad
// las nur noch `undefined` und fiel auf den Record zurueck. Mit ihm entfallen die unerreichbaren
// Zweige „in Vorbereitung" (`plant`, mit den Gates gestrichen) und `ki_grundentscheidung ===
// 'erlaubnis'`. Der Status kommt jetzt ausschliesslich aus dem Record.
// K4 Zug 4 (10.08.2026): Etikett war „amtlich" — kein Rechtsfehler (die Bausteine SIND
// amtlicher Wortlaut, § 1827 BGB fordert für die Patientenverfügung ohnehin Schriftform,
// nicht Amtlichkeit), aber ein Anzeigeproblem: „amtlich" allein klingt für die Bürgerin nach
// „amtliches Dokument" — Vivodepot stellt nur zusammen, es gibt kein amtliches Dokument.
// STRINGS.amtlicherWortlautBadge (schon an der Wortlaut-Box selbst verwendet) sagt es richtig:
// der WORTLAUT ist amtlich, nicht die Sache.
/* Phase 2 (28.08.2026, "Laufzeit-Audit Sprachmodule") — Fund NEBENBEI, nicht Teil der
   47 gemeldeten (kein Umlaut in "amtlicher Wortlaut", darum vom Laufzeit-Audit nicht gefangen):
   `herkunft` trug bislang `STRINGS.amtlicherWortlautBadge` DIREKT im Objekt-Literal — ausgewertet
   EINMAL beim Skript-Parse (vor jeder Sprachumschaltung), dann `Object.freeze`d. Live-Beleg: bei
   aktivem Englisch lieferte STRINGS.amtlicherWortlautBadge korrekt "official wording", aber
   modulKarteHerkunft() weiterhin "amtlicher Wortlaut" — derselbe Fehler, den dieser Auftrag sonst
   überall behebt, hier nur zufällig gefunden. Fix: `herkunft` trägt jetzt eine STABILE, sprach-
   neutrale Marke; modulKarteHerkunft() löst sie ERST BEIM AUFRUF gegen STRINGS auf (live, wie
   überall sonst). */
// Schlüssel = Modul-Id (m.id), nicht der Typ-Code; die Angabe steht je Eintrag im Inhalts-Modul `vorsorge-dokumente` (karte).
// U2-ADR-332 (06.09.2026): die Herkunft eines Logikmoduls steht im Modul selbst und wird dort gelesen, s. modulKarteHerkunft() unten.
const _MODUL_KARTE = Object.freeze(Object.fromEntries(_VORSORGE_DOKUMENTE.filter((e) => e.karte).map((e) => [e.id, e.karte])));
