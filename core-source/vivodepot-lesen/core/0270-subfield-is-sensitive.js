function unterfeldIstSensibel(sektorId, listeId, eintrag, unterfeldDef) {
  if (!unterfeldDef) return false;
  const typeKnown = !instrumentKindUnknown(listeId);
  const ziel = sektorId ? _umzugZielSchutzLesen(sektorId, listeId, unterfeldDef.id, typeKnown ? instrumentTypeOf(eintrag) : undefined) : null;
  if (!typeKnown) return feldIstSensibel(unterfeldDef) || !!(ziel && ziel.geschuetzt) || _withdrawnForAnyKind(sektorId, listeId, unterfeldDef.id);
  const type = instrumentTypeOf(eintrag), typWert = (typeof type === 'string' && type) || '*';
  const alsFeld = { id: LISTEN_UNTERFELD_PRAEFIX + listeId + ':' + typWert + ':' + unterfeldDef.id, sensibel: unterfeldDef.sensibel || !!(ziel && ziel.geschuetzt) };
  return feldIstSensibel(alsFeld, sektorId);
}

/* ── Code-Wert (Paket 3): { anzeigeName, code, system } ────────────────────── */
function istCodierterWert(wert) {
  return !!(wert && typeof wert === 'object' && !Array.isArray(wert) &&
    typeof wert.anzeigeName === 'string' && typeof wert.code === 'string' && typeof wert.system === 'string');
}

/* ── Code aus der Liste eines Rechtsraum-Templates (U2-ADR-482, 06.10.2026) ──────────────────────────────────────────────────
   Befund LESE-APP-CODEWERT: seit Schema 93 speichert der Kern ein Codefeld (`codeFields` des Moduls bereich-ablauf, heute identity.nationality)
   als [{ liste, code }]. Hier fiel der Wert bis dahin in den Rückfall String(roh) und erschien als „[object Object]“ — dieselbe
   Klasse wie der Erbschein-Auszug im Kern. Diese App führt keine eigene Liste (keine Länderannahme im Leser) und keine
   Ab-Werk-Saat: die Bezeichnung kommt aus den Rechtsraum-Modulen, die das Depot selbst trägt (`abWerkMitschrift.rechtsraumModule`,
   dann `rechtsraumModule`), NUR zum Anzeigen. Fehlt die Liste dort, steht der Code mit der Liste „<code> (<liste>)“ — nie das
   rohe Array. Ausgegeben wird immer über escapeHTML des Aufrufers: das Modul ist Inhalt der fremden Datei. */
function _rrCodeEintragIst(e) {
  return !!(e && typeof e === 'object' && !Array.isArray(e) && typeof e.liste === 'string' && typeof e.code === 'string');
}
function rechtsraumCodeWertIstLesen(roh) {
  return _rrCodeEintragIst(roh) || (Array.isArray(roh) && roh.length > 0 && roh.every(_rrCodeEintragIst));
}
function _rrListeAusDepot(systemId) {
  const quellen = [];
  const mit = data && data.abWerkMitschrift;
  if (mit && Array.isArray(mit.rechtsraumModule)) quellen.push(...mit.rechtsraumModule);
  if (data && Array.isArray(data.rechtsraumModule)) quellen.push(...data.rechtsraumModule);
  for (const m of quellen) {
    const listen = (m && Array.isArray(m.codeListen)) ? m.codeListen : [];
    const l = listen.find((x) => x && x.systemId === systemId && Array.isArray(x.daten));
    if (l) return l;
  }
  return null;
}
function rechtsraumCodeWertTextLesen(roh) {
  return listed((Array.isArray(roh) ? roh : [roh]).map((w) => {
    const l = _rrListeAusDepot(w.liste);
    const e = l ? l.daten.find((x) => x && x.code === w.code) : null;
    return (e && typeof e.anzeigeName === 'string' && e.anzeigeName.trim()) ? e.anzeigeName : w.code + ' (' + w.liste + ')';
  }));
}

/* ── Entitäts-Auflösung (ref:person / ref:institution / ref:mappe) ─────────── */
function personName(refObj) {
  if (!refObj) return '';
  if (typeof refObj === 'string') return refObj;
  if (typeof refObj.override === 'string' && refObj.override) return refObj.override;
  const p = (data && Array.isArray(data.menschen) ? data.menschen : []).find(m => m.id === refObj.ref);
  return (p && p.name) || '';
}
function institutionName(refObj) {
  if (!refObj) return '';
  if (typeof refObj === 'string') return refObj;
  if (typeof refObj.override === 'string' && refObj.override) return refObj.override;
  const i = (data && Array.isArray(data.institutionen) ? data.institutionen : []).find(x => x.id === refObj.ref);
  return (i && i.name) || '';
}
function mappeEintrag(id) {
  return (data && Array.isArray(data.mappe) ? data.mappe : []).find(m => m.id === id) || null;
}
/* Wortgleicher Spiegel von _mappeInhaltAlsQuelle (Kern, vivodepot.html, U2-ADR-Sicherheit
   16.09.2026). `inhalt` kommt aus der geöffneten, fremden Datei und ging bis hierhin roh in
   ein src= (feldZeileHTML) — maskieren allein reicht nicht, weil src= selbst interpretiert
   wird (Typ, Protokoll), nicht nur als Attributwert. Zugelassen ist nur eine data:-URL mit
   erlaubtem Bildtyp und reiner Base64-Zeichenmenge; alles andere ergibt null, und die Stelle
   zeigt ihr Symbol statt eines Bildes. Die Lese-App zeigt keine Mappen-PDFs, darum nur die
   Bild-Positivliste, keine PDF-Variante wie im Kern. */
const _MAPPE_BILD_DATA_URL_LESEN = /^data:image\/(?:png|jpeg|gif|webp|bmp|avif|heic|heif);base64,[A-Za-z0-9+\/]*={0,2}$/;
function _mappeInhaltAlsQuelleLesen(inhalt) {
  return (typeof inhalt === 'string' && _MAPPE_BILD_DATA_URL_LESEN.test(inhalt)) ? inhalt : null;
}
function mappeName(refObj) {
  if (!refObj) return '';
  if (typeof refObj === 'string') return refObj;
  if (typeof refObj.override === 'string' && refObj.override) return refObj.override;
  const m = mappeEintrag(refObj.ref);
  return (m && (m.beschriftung || m.dateiname)) || '';
}
/* Paritaets-Nachtrag 23.07.2026: Die Lese-App kannte die Entitaet `bankvollmacht` NICHT und fiel
   still auf personName zurueck — der Verweis erschien als „nicht hinterlegt", obwohl er gesetzt war.
   Betroffen ist finance.accounts:bankvollmacht, also ein Unterfeld INNERHALB einer der Listen, die
   noch nachzuziehen sind: Waeren die Listen zuerst gekommen, waere der Defekt mitgeliefert worden
   und haette wie ein Fehler der Umstellung ausgesehen. Wortgleicher Spiegel des Kerns. */
const ROW_REFERENCES = _tiefEingefroren(inhaltAusModul('row-references', 'objekt'));
const _ROW_REFERENCE_KINDS = Object.freeze(Object.keys(ROW_REFERENCES));
function _rowReferenceRows(kind) {
  const def = _eigenerWert(ROW_REFERENCES, kind);
  const area = def && data && data.sektoren && data.sektoren[def.area];
  const rows = area && area[def.list], where = (def && def.where) || {};
  // A reference without a list or without a condition names no row, so a gap never offers the rows of another kind.
  if (!Array.isArray(rows) || !Object.keys(where).length) return [];
  return rows.filter((r) => r && r.id && Object.keys(where).every((f) => r[f] === where[f]));
}
function _rowReferenceLabel(kind, row) {
  const def = _eigenerWert(ROW_REFERENCES, kind);
  if (!row || !def) return '';
  const persons = listed((Array.isArray(row[def.persons]) ? row[def.persons] : []).map((p) => personName(p)).filter(Boolean));
  return [persons].concat((def.details || []).map((f) => row[f])).filter((x) => x && String(x).trim() !== '').join(' · ');
}
function rowReferenceText(refObj, kind) {
  const id = (typeof refObj === 'string') ? refObj : (refObj && refObj.ref) || '';
  return id ? _rowReferenceLabel(kind, _rowReferenceRows(kind).find((r) => r.id === id)) : '';
}
// Bei einer Person aus „Meine Menschen“ steht die Nummer neben dem Namen: wer Hausarzt oder Notfallkontakt ist, soll gleich
// anrufen können (31.10.2026, Befund UX-NOTFALLPAKET-OHNE-MEDIKAMENTE). Jeder Zweck der Verweis-Regel des Kerns erlaubt `tel`.
function _personMitTelefon(refObj, typ) {
  const name = entitaetAnzeige(refObj, typ);
  if (typ !== 'person' || !name || !refObj || typeof refObj !== 'object' || refObj.override) return name;
  const p = (data && Array.isArray(data.menschen) ? data.menschen : []).find(m => m.id === refObj.ref);
  const tel = p && typeof p.tel === 'string' ? p.tel.trim() : '';
  return tel ? name + ' (' + tel + ')' : name;
}
function entitaetAnzeige(refObj, typ) {
  if (typ === 'institution') return institutionName(refObj);
  if (typ === 'mappe') return mappeName(refObj);
  if (_ROW_REFERENCE_KINDS.includes(typ)) return rowReferenceText(refObj, typ);
  return personName(refObj);
}
function akteurName(personId) {
  const p = (data && data.menschen || []).find(m => m.id === personId);
  return (p && p.name) ? p.name : '';
}

/* ── Listen-Eintrag-Zusammenfassung (faithful) ─────────────────────────────── */
/* U2-ADR-102 — „Was untersagt ist, erscheint auf keinem Anzeige- oder Ausgabepfad als
   Bedingung." Der Gate ist NEGATIV und das ist tragend, keine Geschmacksfrage:

   `verborgenWenn: { feld, wert }` unterdrueckt NUR, wenn der Datensatz aktiv WIDERSPRICHT
   — nicht, solange eine Erlaubnis fehlt. Ein Positiv-Gate (`nur zeigen wenn erlaubnis`)
   waere der Fehler aus U2-ADR-100 §6 noch einmal: dort verschwanden beim Spiegeln der
   Kern-Kuerzung sechzehn von dreiundzwanzig Unterfeldern, darunter der Ablageort ALLER
   Instrumente. Felder duerfen nicht aus MANGEL AN INFORMATION verschwinden, nur aus
   ausdruecklicher Ruecknahme. Gemessen: die Zusicherung [ZusVoll] speist Zeilen mit genau
   EINEM gesetzten Feld ein — ohne Grundentscheidung; ein Positiv-Gate haette sie rot gemacht.

   Der Generator behaelt sein Positiv-Gate auf 'erlaubnis' (U2-ADR-102 §3): eine Anzeige
   zeigt, was da ist, eine Urkunde behauptet, was gilt. */
function feldVerborgen(feld, eintrag) {
  const b = feld && feld.verborgenWenn;
  if (!b || typeof b !== 'object') return false;
  const ist = eintrag ? eintrag[b.feld] : undefined;
  return Array.isArray(b.wert) ? b.wert.includes(ist) : ist === b.wert;
}

function listenEintragZusammenfassung(feld, eintrag, sektorId) {
  if (!eintrag || typeof eintrag !== 'object') return '';
  /* KEINE Positivliste, KEINE Unterdrueckung — bewusst, nicht vergessen (23.07.2026).

     Der Kern kuerzt seine Zusammenfassung ueber `zusammenfassungFelder`. Er kann sich das
     leisten, weil daneben die Zeilen-Detailansicht steht: Was die Kurzzeile weglaesst, ist
     einen Klick entfernt. Die Lese-App hat diese Detailansicht NICHT — hier ist die
     Zusammenfassung die einzige Sicht auf den Eintrag.

     Dieselbe Mechanik haette hier deshalb eine andere Wirkung: Beim Versuch, die Kuerzung zu
     spiegeln, verschwanden sechzehn von dreiundzwanzig Unterfeldern — darunter der Ablageort
     ALLER Instrumente und die ZVR-Nummer, ueber die ein Gericht die Vollmacht erst findet.
     Gleiche Regel, ungleiche Information. Die Lese-App zeigt darum alle gefuellten Felder.

     Wer hier kuerzen will, braucht zuerst eine Detailansicht. */
  const teile = [];
  let titel = '';
  for (const uf of (feld.unterFelder || [])) {
    // Befund 2 (12./13.08.2026): sensibles Listen-Unterfeld (z. B. konten.iban) nie in die
    // Lese-App-Zusammenfassung — unbedingt, dieselbe Regel wie beim Trägerfeld oben.
    if (sektorId && unterfeldIstSensibel(sektorId, feld.id, eintrag, uf)) continue;
    const w = eintrag[uf.id];
    if (!feldEingetragen(uf, w)) continue;
    if (feldVerborgen(uf, eintrag)) continue;   // U2-ADR-102: zurueckgenommene Bedingung
    // Option je Zeile (26.10.2026): eine gespeicherte Auswahl, die diese Zeile nicht anbietet, druckt keine Beschriftung; der Prüfhinweis steht im Blatt.
    if (!_wertInUnterfeldVorgesehen(uf, eintrag, w)) continue;
    /* Jedes Unterfeld trägt seine Beschriftung (Befund LESE-APP-UNTERFELD-OHNE-BESCHRIFTUNG, 02.10.2026): Die Lese-App hat keine
       Detailansicht, „Beispielbank · Frau Muster“ sagt der Empfängerin nicht, was Institut und was Vollmacht-Inhaber ist. Bis dahin
       trugen nur ja/nein-Auswahl und Datum die Beschriftung. Ohne Beschriftung (weder Textsatz noch Definition) bleibt der Wert allein. */
    // Das Steuer-Unterfeld `instrument` nennt die Zeile selbst („Testament“), es bekommt keine Beschriftung (wie im Kern).
    const beschriftung = (uf.id === instrumentTypeField()) ? '' : _unterfeldLabelLesen(sektorId, feld.id, uf);
    let text = '';
    if (uf.typ === 'checkbox') {
      // Ein Häkchen ist eine Aussage über sich selbst: die Beschriftung genügt, „true“ stünde roh da.
      if (beschriftung) teile.push(beschriftung);
      continue;
    } else if (uf.typ === 'ref') {
      text = entitaetAnzeige(w, uf.entitaet || 'person');
    } else if (uf.typ === 'refMehrfach') {
      text = listed((Array.isArray(w) ? w : []).map(e => entitaetAnzeige(e, uf.entitaet || 'person')).filter(Boolean));
    } else if (uf.typ === 'mehrfachauswahl') {
      /* Wie `feldWertText` oben: nie die rohen Options-Schlüssel („trauer") zeigen, sondern das Klartext-Label. */
      const opts = Array.isArray(uf.optionen) ? uf.optionen : [];
      const namen = (Array.isArray(w) ? w : [w]).map((x) => { const o = opts.find((y) => y.wert === x); return (o && _optionLabelLesen(sektorId, feld.id, uf.id, o)) || String(x); }).filter(Boolean);
      text = listed(namen);
    } else if (uf.typ === 'auswahl') {
      const opt = (Array.isArray(uf.optionen) ? uf.optionen : []).find(o => o.wert === w);
      text = (opt && _optionLabelLesen(sektorId, feld.id, uf.id, opt)) || String(w);
    } else if (uf.typ === 'datum') {
      /* Wie im Kern (_datumMitBeschriftung): ein Datum steht deutsch (Befund 28.09.2026). */
      text = _datumDeutsch(w);
    } else {
      text = String(w);
    }
    if (!text) continue;
    // Befund VOLLMACHT-ART-DOPPELT (03.11.2026): eine Auswahl, die wörtlich den Titel aus `instrument` sagt („Art der Vollmacht:
    // Vorsorgevollmacht“ unter „Vorsorgevollmacht“), wiederholt nur. Die Probe trägt die Kennung des Befunds.
    if (beschriftung && uf.typ === 'auswahl' && titel && text === titel) continue;
    if (uf.id === instrumentTypeField()) titel = text;
    teile.push(beschriftung ? labelled(beschriftung, text) : text);
  }
  return teile.join(' · ');
}

/* Die Bildschirm-Zeile eines Listen-Eintrags (Nachtrag U2-ADR-497, 01.11.2026), wie im Kern: dieselben Unterfelder und Formen wie
   listenEintragZusammenfassung oben, als Teile `{ label, text }`. Am Bildschirm steht jede Beschriftung über ihrem Wert, ohne
   Doppelpunkt und ohne Trennpunkt; der Text-Weg (Notfallblatt, Ausdruck) behält den String. `text` leer: ein Häkchen, die Beschriftung
   ist die Aussage. Verbunden (label: text, getrennt durch ' · ') ergeben die Teile genau die Zusammenfassung.
   Wächter: tests/eintragszeilen-beschriftung-ueber-wert.test.js. */
function listenEintragTeile(feld, eintrag, sektorId) {
  if (!eintrag || typeof eintrag !== 'object') return [];
  const teile = [];
  let titel = '';
  for (const uf of (feld.unterFelder || [])) {
    if (sektorId && unterfeldIstSensibel(sektorId, feld.id, eintrag, uf)) continue;
    const w = eintrag[uf.id];
    if (!feldEingetragen(uf, w)) continue;
    if (feldVerborgen(uf, eintrag)) continue;
    if (!_wertInUnterfeldVorgesehen(uf, eintrag, w)) continue;
    const beschriftung = (uf.id === instrumentTypeField()) ? '' : _unterfeldLabelLesen(sektorId, feld.id, uf);
    let text = '';
    if (uf.typ === 'checkbox') {
      if (beschriftung) teile.push({ label: beschriftung, text: '' });
      continue;
    } else if (uf.typ === 'ref') {
      text = entitaetAnzeige(w, uf.entitaet || 'person');
    } else if (uf.typ === 'refMehrfach') {
      text = listed((Array.isArray(w) ? w : []).map(e => entitaetAnzeige(e, uf.entitaet || 'person')).filter(Boolean));
    } else if (uf.typ === 'mehrfachauswahl') {
      const opts = Array.isArray(uf.optionen) ? uf.optionen : [];
      text = listed((Array.isArray(w) ? w : [w]).map((x) => { const o = opts.find((y) => y.wert === x); return (o && _optionLabelLesen(sektorId, feld.id, uf.id, o)) || String(x); }).filter(Boolean));
    } else if (uf.typ === 'auswahl') {
      const opt = (Array.isArray(uf.optionen) ? uf.optionen : []).find(o => o.wert === w);
      text = (opt && _optionLabelLesen(sektorId, feld.id, uf.id, opt)) || String(w);
    } else if (uf.typ === 'datum') {
      text = _datumDeutsch(w);
    } else {
      text = String(w);
    }
    if (!text) continue;
    // Wie listenEintragZusammenfassung (Befund VOLLMACHT-ART-DOPPELT): eine Auswahl, die wörtlich den Titel aus `instrument` sagt, entfällt.
    if (beschriftung && uf.typ === 'auswahl' && titel && text === titel) continue;
    if (uf.id === instrumentTypeField()) titel = text;
    teile.push({ label: beschriftung || '', text });
  }
  return teile;
}
/* HTML der Bildschirm-Zeile: je Teil `.liste-eintrag-feld` mit Beschriftung (`.liste-eintrag-label`) über dem Wert
   (`.liste-eintrag-wert`); ohne Beschriftung nur der Wert, ein Häkchen mit seiner Beschriftung als Wert. Alles maskiert. */
function listenEintragZeileHTML(feld, eintrag, sektorId) {
  let h = '';
  for (const t of listenEintragTeile(feld, eintrag, sektorId)) {
    h += '<span class="liste-eintrag-feld">' +
      (t.label && t.text ? '<span class="liste-eintrag-label">' + escapeHTML(t.label) + '</span>' : '') +
      '<span class="liste-eintrag-wert">' + escapeHTML(t.text || t.label) + '</span></span>';
  }
  return h;
}

/* ── feldWertText — read-only Anzeige eines Feldwerts (faithful) ───────────── */
/* Wortgleicher Spiegel des Kerns (vivodepot.html, _datumDeutsch / _wertTextMenschlich).

   ANLASS 23.07.2026: Die Lese-App kannte BEIDE Funktionen nicht. Jedes Datum erschien roh als
   ISO — auf dem Notfallblatt, in der Bereichsansicht, in den Situationsblättern. Am schwersten
   auf dem Notfallblatt: der einen Oberfläche, die unter Zeitdruck von Menschen gelesen wird,
   die das Produkt nicht kennen.

   WARUM ZWEI FUNKTIONEN UND NICHT EIN ZWEIG IN feldWertText: Der Kern hält `feldWertText`
   bewusst maschinenlesbar (ISO) — sie ist mit den Export-Mappern geteilt, die ISO brauchen.
   Die menschliche Aufbereitung liegt als eigene Schicht darüber. Die Lese-App bekommt denselben
   Aufbau, damit ein späterer Export-Pfad hier nicht still deutsches Datum trägt; das fiele erst
   beim Empfänger auf.

   Nicht parsbar → roher String, nie stumm leer: Ein Wert, den die Aufbereitung nicht deuten
   kann, gehört der Bürgerin und darf nicht verschwinden. */
// Spiegel des Kerns (05.10.2026): nach der Regel der Datei, nicht mehr fest TT.MM.JJJJ; der Name ist geblieben.
function _datumDeutsch(iso) {
  const raus = datumAnzeigen(iso);
  return raus == null ? String(iso || '') : raus;
}
function _wertTextMenschlich(feld, roh, sektorId) {
  if (feld && feld.typ === 'datum' && feldEingetragen(feld, roh)) return _datumDeutsch(roh);
  if (feld && feld.typ === 'zahl' && feldEingetragen(feld, roh)) { const z = zahlAnzeigen(roh); if (z != null) return z; }
  return feldWertText(feld, roh, sektorId);
}
/* Auswahl-Werte im Klartext, aus dem Sprachmodul, sonst der Katalog-Text: Kennungsformen wie im Kern
   (`<bereich>.<feld>/<wert>.label`, `<bereich>.<feld>/<unterfeld>/<wert>.label`, `<bereich>.<feld>/<unterfeld>.label`).
   Nur für Bereiche, die diese App kennt; die angedockten tragen den Text schon über ihre Getter. */
/* Der Textsatz-Stamm eines Felds: `<bereich>.<feld>`, außer das Feld trägt eine eigene Kennung aus dem Erzeuger
   (tools/build-sektoren-lesen.js). So beim Personenregister `menschenRegister`, wie im Kern (_textsatzFeldFuellen): ohne diesen Stamm
   fand ein Sprachmodul die Überschrift „Menschen, die mir wichtig sind“ und ihre Unterfelder nicht, sie blieben deutsch. */
function _feldKennungStammLesen(sektorId, feldId) {
  const sek = (typeof sektorId === 'string') ? SEKTOR_BY_ID[sektorId] : null;
  for (const sektion of ((sek && sek.sektionen) || [])) {
    for (const f of (sektion.felder || [])) {
      if (f && f.id === feldId && typeof f.kennung === 'string' && f.kennung) return f.kennung;
    }
  }
  return sektorId + '.' + feldId;
}
function _optionLabelLesen(sektorId, feldId, unterfeldId, opt) {
  const rueckfall = opt && (opt.label || opt.wert);
  if (!opt || typeof sektorId !== 'string' || typeof feldId !== 'string' || !SEKTOR_BY_ID[sektorId]) return rueckfall;
  const kennung = _feldKennungStammLesen(sektorId, feldId) + '/' + (unterfeldId ? unterfeldId + '/' : '') + opt.wert + '.label';
  let t = null; try { t = _textLesenBekannt(kennung); } catch (_) { t = null; }
  return (typeof t === 'string' && t.trim()) ? t : rueckfall;
}
function _unterfeldLabelLesen(sektorId, feldId, uf) {
  // Wie feldAusgabeBeschriftung im Kern: zuerst die kurze Ausgabe-Beschriftung (U2-ADR-497), dann die Eingabe-Beschriftung.
  const gut = (x) => typeof x === 'string' && x.trim();
  const rueckfall = uf && (gut(uf.ausgabeLabel) ? uf.ausgabeLabel : uf.label);
  if (!uf || typeof sektorId !== 'string' || typeof feldId !== 'string' || !SEKTOR_BY_ID[sektorId]) return rueckfall;
  const kennung = _feldKennungStammLesen(sektorId, feldId) + '/' + uf.id;
  for (const art of ['.ausgabeLabel', '.label']) {
    let t = null; try { t = _textLesenBekannt(kennung + art); } catch (_) { t = null; }
    if (gut(t)) return t;
    if (art === '.ausgabeLabel' && gut(uf.ausgabeLabel)) return uf.ausgabeLabel;
  }
  return rueckfall;
}
/* Die Zeile eines Eintrags mit Einzelangaben (U2-ADR-524, Nachtrag 30.11.): die Menge gehört zur Angabe und steht in jeder lesbaren Ausgabe, auch aus
   einem fremden IPS; eine Angabe, die schon als Abschnitt im Chip-Text steht, steht nicht doppelt da. Jede Angabe trägt ihre Beschriftung
   aus dem Sprachmodul unter der Kennung des Kerns (`<register>/<name>.label`, 04.12.2026), nach dem Muster der Unterangaben:
   „Hinweise nach dem Essen“. Ohne Eintrag steht der Wert allein. Gehalten von tests/lese-app-dosis.test.js.
   Which details an entry carries is described by the content module `entry-kinds`, the same as in the kernel (23.12.2026). */
const _ENTRY_KIND_LIST = Object.freeze(Object.values(_tiefEingefroren(inhaltAusModul('entry-kinds', 'objekt'))));
const ENTRY_DETAILS = Object.freeze(Array.from(new Set(_ENTRY_KIND_LIST.flatMap((k) => Object.keys(k.details)))));
const ENTRY_AMOUNTS = Object.freeze(_ENTRY_KIND_LIST.map((k) => k.amount));
// Rückfall ohne Sprachmodul: der Text aus dem Kern-Textsatz in der erzeugten Tabelle (tools/build-textsatz-eingebaut-lesen.js), wie der Katalog-Text der Unterangaben.
function _entryDetailLabel(detail) {
  const kind = _ENTRY_KIND_LIST.find((k) => Object.prototype.hasOwnProperty.call(k.details, detail));
  if (!kind) return '';
  const kennung = kind.register + '/' + kind.details[detail] + '.label';
  let t = null; try { t = _textLesenBekannt(kennung); } catch (_) { t = null; }
  if (typeof t === 'string' && t.trim()) return t;
  const ab = _textsatzKennungEingebautLesen(kennung) ? TEXTSATZ_EINGEBAUT_LESEN[kennung] : '';
  return (typeof ab === 'string' && ab.trim()) ? ab : '';
}
function _chipFeldText(chip, feld) {
  const wert = chip ? chip[feld] : '';
  return typeof wert === 'string' ? wert.trim() : '';
}
function _chipNichtImText(text, werte) {
  const abschnitte = String(text || '').split(' · ').map(t => t.trim().toLowerCase());
  return werte.filter(w => w && abschnitte.indexOf(w.toLowerCase()) < 0);
}
function chipAusgabeZeile(chip, klartext) {
  if (!klartext) return '';
  const bez = _chipFeldText(chip, 'name');
  const name = (bez && !chip.code) ? bez : klartext;
  const werte = ENTRY_DETAILS.map((f) => [f, _chipFeldText(chip, f)]);
  const zeigen = new Set(_chipNichtImText(name, werte.map(([, w]) => w)));
  const teile = werte.filter(([, w]) => w && zeigen.has(w)).map(([f, w]) => {
    const label = _entryDetailLabel(f);
    return (label ? label + ' ' : '') + w;
  });
  return [name].concat(teile).join(' · ');
}
/* Die Unterangaben am Chip (Schema 109: Beginn, Stand, Sicherheit an Diagnose und Allergie), wortgleich mit chipUnterangabenAnzeige im
   Kern: nur, was die Person gesetzt hat, in der Reihenfolge des Templates (feld.chipAngaben). Die Beschriftungen kommen aus dem Sprachmodul
   unter den Kennungen des Kerns (`<bereich>.<feld>/chip-<id>.label`, `…/chip-<id>/<wert>.label`); ohne Eintrag gilt der Katalog-Text.
 */
function chipUnterangabenAnzeigeLesen(chip, defs, sektorId, feldId) {
  const teile = [];
  for (const a of (Array.isArray(defs) ? defs : [])) {
    if (!a || typeof a.id !== 'string') continue;
    // Ein Verweis auf die Mappe (17.12.2026) zeigt die Beschriftung des Eintrags, wie mappeName im Kern.
    const verweis = (a.typ === 'ref' && a.entitaet === 'mappe' && chip && chip[a.id] && typeof chip[a.id] === 'object') ? chip[a.id] : null;
    const w = verweis ? mappeName(verweis) : _chipFeldText(chip, a.id);
    if (!w) continue;
    const kette = 'chip-' + a.id;
    if (a.typ === 'auswahl') {
      const o = (Array.isArray(a.optionen) ? a.optionen : []).find((x) => x && x.wert === w);
      if (o) teile.push(String(_optionLabelLesen(sektorId, feldId, kette, o) || o.wert));
    } else {
      const label = _unterfeldLabelLesen(sektorId, feldId, Object.assign({}, a, { id: kette }));
      teile.push((label ? label + ' ' : '') + w);
    }
  }
  return teile.join(' · ');
}
/* If an amount contains the sign of the enumeration, the one between groups joins the entries; „1,5 mg“ would otherwise read as two medicines. */
function chipsListed(chips, texts, join = listed) {
  const sign = join(['', '']).trim();
  return sign && (Array.isArray(chips) ? chips : []).some((c) => ENTRY_AMOUNTS.some((f) => _chipFeldText(c, f).includes(sign))) ? listedGroups(texts) : join(texts);
}
function feldWertText(feld, roh, sektorId) {
  if (!feldEingetragen(feld, roh)) return STRINGS.leerZustand;
  if (istCodierterWert(roh)) return roh.anzeigeName;
  if (rechtsraumCodeWertIstLesen(roh)) return rechtsraumCodeWertTextLesen(roh);   // U2-ADR-482, Befund LESE-APP-CODEWERT
  // Chip-Mechanik (E1 Option C, 13.07.2026): Code-Slot-Felder (feld.codeListe) tragen seither
  // einen Chip-Array [{text, code}, …] statt eines Skalars — ohne diesen Zweig zeigte die Lese-
  // App "[object Object]" (Fund T-CROSS-01, 15.07.2026). Reiner Text, keine Code-Annotation
  // (konsistent mit dem istCodierterWert-Zweig oben, der ebenfalls nur den Anzeigenamen zeigt).
  if (feld.codeListe) {
    const arr = Array.isArray(roh) ? roh : [];
    // Anzeige in der Sprache der Leserin, gespeicherter Text unverändert (U2-ADR-480, wie im Kern): gleiche Kennung
    // `codeliste:<systemId>/<Code>.anzeige`; ohne Eintrag im Sprachmodul (ICD, ATC, kein Modul) bleibt der gespeicherte Text.
    const namen = arr.map(c => {
      if (!c || typeof c !== 'object') return '';
      const code = c.code && typeof c.code.code === 'string' ? c.code.code : null;
      const t = code ? _textLesenBekannt('codeliste:' + feld.codeListe + '/' + code + '.anzeige') : null;
      const klartext = (typeof t === 'string' && t.trim()) ? t : (typeof c.text === 'string' ? c.text : '');
      const zeile = chipAusgabeZeile(c, klartext);
      const unter = zeile ? chipUnterangabenAnzeigeLesen(c, feld.chipAngaben, sektorId, feld.id) : '';
      return zeile && unter ? zeile + ' · ' + unter : zeile;
    }).filter(Boolean);
    return namen.length ? chipsListed(arr, namen) : STRINGS.leerZustand;
  }
  if (feld.typ === 'mehrfachauswahl') {
    /* Paritaets-Nachtrag, typgetriebene Pruefung 23.07.2026 — dieser Zweig FEHLTE. Ein
       mehrfachauswahl-Wert (Array von Options-Schluesseln) fiel in den String-Zweig und erschien
       als „trauer" / „schriftverkehr" statt als Klartext-Label. Betroffen sind die KI-Unterfelder
       ki_zweck und ki_datenarten — die Institution las interne Optionsschluessel.
       Wortgleicher Spiegel des Kerns: NIE das rohe Array anzeigen. */
    const werte = Array.isArray(roh) ? roh : [roh];
    const opts = Array.isArray(feld.optionen) ? feld.optionen : [];
    // Wie im Kern (28.09.2026, U2-ADR-440): ein Optionstext, der selbst auf ein Satzzeichen der Aufzählung endet (die amtlichen
    // Situationen der Patientenverfügung), bekäme sonst ein zweites — „befinde,, ich …". Gekürzt nur für die Aufzählung.
    return listed(werte.map(w => { const o = opts.find(x => x.wert === w); return (o && _optionLabelLesen(sektorId, feld.id, null, o)) || String(w); })
      .map(t => String(t).replace(/(?:\s*(?:\.\.\.|…))?[\s,;]*$/, '')).filter(Boolean));
  }
  if (feld.typ === 'refMehrfach') {
    /* Paritaets-Nachtrag Klasse (a), 23.07.2026 — dieser Zweig FEHLTE. Ein refMehrfach-Wert
       (Array von {ref,override}) lief in den String-Zweig unten und wurde zu „[object Object]";
       je nach Renderpfad erschien gar nichts. Betroffen waren BEIDE refMehrfach-Felder der
       Lese-App: hauptpflegeperson (Notfallkontakte) und erben. Die Institution sah an der
       Stelle, an der die Notfallkontakte stehen sollten, entweder nichts oder Kauderwelsch.
       Wortgleicher Spiegel des Kerns (U2-ADR-065). */
    const arr = Array.isArray(roh) ? roh : [];
    return listed(arr.map(e => _personMitTelefon(e, feld.entitaet || 'person')).filter(Boolean))
      || STRINGS.leerZustand;
  }
  if (feld.typ === 'ref') {
    if ((feld.entitaet || 'person') === 'mappe') {
      const e = mappeEintrag(roh && roh.ref);
      return (e && (e.beschriftung || e.dateiname)) || STRINGS.leerZustand;
    }
    return _personMitTelefon(roh, feld.entitaet || 'person') || STRINGS.leerZustand;
  }
  if (feld.typ === 'auswahl') {
    const opt = (Array.isArray(feld.optionen) ? feld.optionen : []).find(o => o.wert === roh);
    return (opt && _optionLabelLesen(sektorId, feld.id, null, opt)) || String(roh);
  }
  if (feld.typ === 'liste') {
    // Beide Schemastufen (07.12.2026): ein Feld, das von Text zur Liste wurde (Schema 111, Impfungen), zeigt einen Text aus einer älteren Datei
    // unverändert. Probe: tests/ips-einlesen-migration.test.js [Lese-App·Text].
    if (typeof roh === 'string' && roh.trim()) return roh;
    if (!Array.isArray(roh) || roh.length === 0) return STRINGS.leerZustand;
    if (!Array.isArray(feld.unterFelder) || !feld.unterFelder.length) {
      return satzMit(nachZahl(roh.length, STRINGS.listenEintragSg, STRINGS.listenEintragPl), { n: roh.length });
    }
    return listedGroups(roh.map(e => listenEintragZusammenfassung(feld, e, sektorId)).filter(Boolean));
  }
  if (feld.typ === 'verweis') {
    // Kern-Spiegel (12.09.2026): fixer Definitions-Wert (feld.ziel), kein Bürgerin-Eintrag.
    // Diese App baut nirgends einen <a>-Link aus Feldwerten (nur escapeHTML(Klartext), s.
    // Aufrufer unten) — bleibt bei dieser Konvention, zeigt die geprüfte Adresse als Text.
    if (typeof feld.ziel !== 'string' || feld.ziel === '') return STRINGS.leerZustand;
    let url;
    try { url = new URL(feld.ziel); } catch (e) { return STRINGS.leerZustand; }
    return url.protocol === 'https:' ? feld.ziel : STRINGS.leerZustand;
  }
  return String(roh);
}

// U2-ADR-256 (04.09.2026): Spiegel von identitaetAnzeigename() aus vivodepot.html — eigene Kopie,
// da diese Begleit-App kein Laufzeit-Modul mit dem Kern teilt (derselbe Grund, aus dem auch
// magicStrippen/_jwkThumbprint hier eigene Kopien tragen). Reihenfolge kommt ausschließlich aus
// `quelle.familienname_zuerst` — nie aus Textsatz/Sprache oder Rechtsraum, s. Kommentar im Kern.
function identitaetAnzeigename(quelle) {
  const q = quelle || {};
  const roh = (v) => (typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()));
  const f = _PERSON_FIELDS_LESEN;   // the fields of the person by meaning, as in the core
  const vn = roh(q[f.first]), nn = roh(q[f.last]), nn2 = roh(q[f.second]);
  const teile = q[f.lastFirst] ? [nn, nn2, vn] : [vn, nn, nn2];
  return teile.filter(Boolean).join(' ').trim();
}
