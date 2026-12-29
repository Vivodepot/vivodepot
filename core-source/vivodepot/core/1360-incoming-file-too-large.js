/* Klassenschutz Einlesen (30.11.2026, Befund EINLESEN-OHNE-GROESSENGRENZE, Klasse über alle Einlesewege): jede Datei, die die
   Person wählt, wird VOR dem Lesen an der Grenze ihres Wegs gemessen. Eine Depot-Datei (Öffnen, Sub-Depot) an der Grenze der
   Sicherung (sicherungDateiZuGross: das größte zulässige Depot passt immer), jede andere Eingabe an EINGANG_DATEI_MAX_BYTES.
   Darüber: eine Meldung, nichts gelesen, das Depot unverändert. Probe: tests/einlesen-stoerfall.test.js [Einlesen·Weg·…]. */
function eingangDateiZuGross(datei, depotDatei) {
  if (!datei || typeof datei.size !== 'number') return false;
  return depotDatei ? sicherungDateiZuGross(datei) : datei.size > EINGANG_DATEI_MAX_BYTES;
}

// Der freie Platz bis zur harten Gesamtgrenze (Mappe M1, 14.11.2026). Nie negativ.
function mappeFreierPlatzBytes() {
  return Math.max(0, MAPPE_GESAMT_HARTE_GRENZE_BYTES - depotGroesseBytes());
}
// Eine Datei lesen und Bilder verkleinern, ohne Prüfung: der Vorschlag für die Ablage. Browser.
async function _mappeDateiLesen(file) {
  // Klassenschutz Einlesen (30.11.2026): über EINGANG_DATEI_MAX_BYTES wird nicht gelesen (sonst hielte der Speicher die Datei ganz).
  if (eingangDateiZuGross(file)) {
    const e = new Error('datei-zu-gross');   // nur die Kennung: angezeigt wird STRINGS.mappeDateiZuGross über e.code
    e.vdMappeZuGross = true;
    e.code = 'datei-zu-gross';
    throw e;
  }
  const roh = await dateiZuDataUrl(file);
  const { inhalt, mime } = await bildVerkleinern(roh, file.type);
  return {
    beschriftung: file.name || '',
    dateiname: file.name || '',
    mime: mime || file.type || '',
    groesse: dataUrlGroesse(inhalt),
    inhalt,
  };
}
// Eine ausgewählte Datei aufnehmen: lesen, Bilder verkleinern, Vorschlag bauen. Browser.
// Wirft (mit `.vdMappeZuGross = true`), WENN die Datei nach dem Verkleinern nicht mehr in den freien Platz passt — VOR dem
// Ablegen, nicht als Quota-Überraschung beim Speichern danach. `freierPlatz` ist der Platz, den die Prüfung annimmt; ohne Angabe
// der gemessene (mappeFreierPlatzBytes).
async function mappeDateiAufnehmen(file, freierPlatz) {
  const vorschlag = await _mappeDateiLesen(file);
  if (vorschlag.groesse > (freierPlatz == null ? mappeFreierPlatzBytes() : Number(freierPlatz))) {
    const e = _kennungsFehler('datei-zu-gross', '', vorschlag.groesse);
    e.vdMappeZuGross = true;   // `code` ist die Kennung für das Anzeige-Modell der Importe (IMPORT-VERWIRFT-OHNE-ANZEIGE)
    throw e;
  }
  return vorschlag;
}
// Abgelegt werden Bilder und PDFs, wie in der Dateiwahl (accept). Beim Ziehen kommt jede Art an; sie wird genannt, nicht still verworfen.
function _mappeDateiArtPasst(file) {
  const t = String((file && file.type) || '');
  return /^image\//.test(t) || t === 'application/pdf' || /\.pdf$/i.test(String((file && file.name) || ''));
}
/* Mappe M1 (14.11.2026, Befund MAPPE-EINZELDATEI): viele Dateien auf einmal. Jede Datei wird gelesen; was nicht mehr in den freien
   Platz passt, eine andere Art hat oder sich nicht lesen lässt, steht mit Grund in `abgewiesen`. Die übrigen gehen weiter, nichts
   geht still verloren. Der Platz wird über die Liste mitgerechnet: zwei Dateien, die einzeln passen, zusammen aber nicht, ergeben
   einen Vorschlag und eine Abweisung. Browser. */
async function mappeDateienAufnehmen(files, freierPlatz) {
  const vorschlaege = [];
  const abgewiesen = [];
  let rest = freierPlatz == null ? mappeFreierPlatzBytes() : Number(freierPlatz);
  for (const f of Array.from(files || [])) {
    const name = (f && f.name) || '';
    if (!_mappeDateiArtPasst(f)) { abgewiesen.push({ dateiname: name, groesse: Number(f && f.size) || 0, grund: 'art' }); continue; }
    if (eingangDateiZuGross(f)) { abgewiesen.push({ dateiname: name, groesse: Number(f.size) || 0, grund: 'platz', rest }); continue; }
    let v;
    try { v = await _mappeDateiLesen(f); } catch (_) { abgewiesen.push({ dateiname: name, groesse: Number(f && f.size) || 0, grund: 'lesen' }); continue; }
    if (v.groesse > rest) { abgewiesen.push({ dateiname: name, groesse: v.groesse, grund: 'platz', rest }); continue; }
    rest -= v.groesse;
    vorschlaege.push(v);
  }
  return { vorschlaege, abgewiesen };
}
// Der Satz zu einer abgewiesenen Datei, mit Zahl und Weg.
function mappeAbweisungText(a) {
  if (a && a.grund === 'platz') return String(STRINGS.mappeKeinPlatz).replace('{rest}', groesseLesbar(Math.max(0, Number(a.rest) || 0)));
  if (a && a.grund === 'art') return STRINGS.mappeArtNichtAblegbar;
  return STRINGS.mappeFehler;
}

// Metadaten-Modal nach der Datei-Aufnahme: Beschriftung, Bereich (optional), sensibel.
// onAngelegt(id) — optional: der Sektor-Upload (Schritt 4) setzt damit das Feld; aus der
// Mappe heraus bleibt onAngelegt leer und die Übersicht wird neu gerendert.
// verweisfeld (UNTERLAGE-NICHT-LOESCHBAR, 20.11.2026): true, wenn die Datei für ein Verweisfeld abgelegt wird (s. flowMappeUpload).
function flowMappeMetadaten(vorschlag, vorbelegterBereich, onAngelegt, verweisfeld) {
  // POSTEINGANG-HINWEIS-NUR-WOANDERS: ein offener Hinweis schließt, sobald der Dialog aufgeht (er lag sonst über dessen Kopf).
  try { _meldungenBeimSeitenwechsel(null, Infinity); } catch (_) {}
  const _q = /^image\//.test(vorschlag.mime || '') ? _mappeInhaltAlsQuelle(vorschlag.inhalt, 'bild') : null;
  const vorschau = _q ? '<img class="mappe-vorschau" src="' + escapeHTML(_q) + '" alt="">' : '';
  // Gestaltungsleitung 30.10.2026 (Befund UX-DOKUMENT-ABLEGEN): oben die gewählte Datei mit Name und Größe und dem Weg, eine andere zu wählen.
  const dateiZeile = '<p class="einst-hint"><strong>' + escapeHTML(vorschlag.dateiname || '') + '</strong> · ' + escapeHTML(groesseLesbar(vorschlag.groesse || 0)) +
    ' <button type="button" class="btn-dezent" data-mappe-andere-datei>' + escapeHTML(STRINGS.mappeAndereDatei) + '</button></p>';
  const koerperHTML = dateiZeile + vorschau +
    '<label for="mappe-besch">' + STRINGS.mappeBeschriftung + '</label>' +
    // „Dreizehn Reste aus den eigenen Durchgängen " (13.08.2026), Zug 3e: das Feld
    // begann bisher schon mit dem rohen Dateinamen als WERT — ein Klick auf „Ablegen" ohne Tippen
    // übernahm ihn unverändert, und „WINNING-6G 1.pdf" sagt in drei Jahren niemandem etwas. Der
    // Dateiname bleibt als PLATZHALTER sichtbar (wer ihn wirklich behalten will, tippt ihn selbst),
    // blockiert aber nicht — kein Pflichtfeld, keine neue Hürde.
    '<input id="mappe-besch" type="text" value="" placeholder="' + escapeHTML(vorschlag.dateiname || '') + '">' +
    // MAPPE-SENSIBEL-ANGESCHNITTEN (23.11.2026): „Sensibel“ vor der langen Bereichsliste, sonst lag die Zeile am Handy unter dem Rand des
    // Dialogs. Probe: tests/mappe-sensibel-sichtbar.test.js.
    '<label class="mappe-sensibel-zeile"><input id="mappe-sensibel" type="checkbox"> ' + STRINGS.mappeSensibelFrage + '</label>' +
    '<label>' + STRINGS.mappeBereichFrage + '</label>' +
    mappeBereichKnopfreiheHTML(vorbelegterBereich);
  const zu = ui.modal({
    titel: STRINGS.mappeHinzufuegenTitel,
    koerperHTML,
    primaerLabel: STRINGS.mappeAblegen,
    onPrimaer: (schliessen) => {
      const beschriftung = (document.getElementById('mappe-besch').value || '').trim();
      const aktBtn = document.querySelector('#mappe-bereich .mappe-bereich-opt.aktiv');
      const bereich = aktBtn ? aktBtn.getAttribute('data-bereich') : MAPPE_BEREICH_DEFAULT;
      const sensibel = !!(document.getElementById('mappe-sensibel') || {}).checked;
      // Zug 2 (Speichergrenzen, 12.08.2026): über der harten Grenze wirft mappeEintragHinzufuegen
      // jetzt — Modal bleibt offen (kein schliessen()), nichts Eingegebenes geht verloren.
      const _ausFeld = !!verweisfeld && typeof onAngelegt === 'function';
      const neuId = _mappeVorschlagAblegen(vorschlag, _ausFeld ? { beschriftung, bereich, sensibel, ausVerweisfeld: true } : { beschriftung, bereich, sensibel });
      if (neuId == null) return;
      schliessen();
      if (_ausFeld) _verweisfeldSetzen(onAngelegt, neuId);       // Verweisfeld: setzen, ersetzten Eintrag ggf. aufräumen
      else if (typeof onAngelegt === 'function') onAngelegt(neuId);   // Sektor-Anbindung setzt das Feld
      else oeffneMappe();                                        // aus der Mappe heraus: Übersicht neu
    },
  });
  const andere = document.querySelector('[data-mappe-andere-datei]');
  if (andere) andere.onclick = () => { zu(); flowMappeUpload(vorbelegterBereich, onAngelegt, verweisfeld); };
  // Bereichs-Knopfreihe: Einfach-Auswahl (genau ein aktiver Bereich).
  document.querySelectorAll('#mappe-bereich .mappe-bereich-opt').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#mappe-bereich .mappe-bereich-opt').forEach(x => x.classList.remove('aktiv'));
      b.classList.add('aktiv');
    };
  });
}

// Einstieg: Datei-Picker. `vorbelegterBereich` (optional) — der Sektor-Upload (Schritt 4)
// gibt hier seinen Bereich vorbelegt mit; aus der Mappe heraus bleibt es „Allgemein".
// KEIN `capture` — ein erzwungenes capture öffnet auf dem Handy direkt die Kamera und
// nimmt der Person die Wahl, ein vorhandenes Foto aus „Fotos"/„Dateien" auszuwählen.
// Ohne capture bietet iOS/Android die volle Auswahl (Fotomediathek, Dateien, Kamera).
// verweisfeld (UNTERLAGE-NICHT-LOESCHBAR, 20.11.2026): true bei einem Verweisfeld (ref:mappe, z. B. Profilfoto). Dann wird eine
// Datei mit gleichem Typ und gleichem Inhalt, die schon in der Mappe liegt, wiederverwendet statt ein zweites Mal abgelegt.
function flowMappeUpload(vorbelegterBereich, onAngelegt, verweisfeld) {
  // Mappe M1: aus der Mappe heraus (ohne Rückruf für ein Feld) lassen sich viele Dateien auf einmal wählen. Ein Feld nimmt genau eine.
  const mehrere = (typeof onAngelegt === 'function') ? null : (files) => flowMappeDateienAblegen(files, vorbelegterBereich);
  _mappeDateiWaehlen((vorschlag) => {
    if (verweisfeld && typeof onAngelegt === 'function') {
      const gleich = _mappeGleicherInhalt(vorschlag);
      if (gleich) { _verweisfeldSetzen(onAngelegt, gleich.id); return; }
    }
    flowMappeMetadaten(vorschlag, vorbelegterBereich, onAngelegt, verweisfeld);
  }, mehrere);
}
// Gewählte oder gezogene Dateien ablegen: eine Datei geht in den gewohnten Dialog, mehrere in den Dialog für alle (Mappe M1).
async function flowMappeDateienAblegen(files, vorbelegterBereich) {
  const liste = Array.from(files || []);
  if (!liste.length) return;
  if (liste.length === 1 && _mappeDateiArtPasst(liste[0])) {
    try { flowMappeMetadaten(await mappeDateiAufnehmen(liste[0]), vorbelegterBereich); }
    catch (e) { ui.toast(importAnzeigeText(importAnzeigeModell('mappe-datei', { ok: false, grund: (e && e.code) || 'mappe-fehler' })), 'fehler'); }
    return;
  }
  flowMappeMehrere(await mappeDateienAufnehmen(liste), vorbelegterBereich);
}
// Eine Bereichs-Auswahl je Zeile: dieselben Bereiche wie die Knopfreihe. Den gewählten Bereich setzt flowMappeMehrere nach dem
// Aufbau über .value, nicht über ein Attribut im Text.
function _mappeBereichAuswahlHTML(i) {
  const optionen = [{ id: MAPPE_BEREICH_DEFAULT, label: STRINGS.mappeBereichAllgemein }].concat(bereicheAlle())
    .map((s) => '<option value="' + escapeAttr(s.id) + '">' + escapeHTML(s.label) + '</option>').join('');
  return '<select class="mappe-mehrere-bereich" data-mappe-zeile-bereich="' + escapeAttr(String(i)) + '" aria-label="' +
    escapeHTML(STRINGS.mappeBereichFrage) + '">' + optionen + '</select>';
}

/* Der Dialog für viele Dateien (Mappe M1, 14.11.2026). Oben gelten Bereich und „sensibel“ für alle; jede Zeile trägt Vorschaubild,
   Name, Größe, die Beschriftung (Dateiname als Platzhalter wie im Einzeldialog), ihren Bereich und ihr „sensibel“. Abgewiesene
   Dateien stehen darunter mit Grund. Abgelegt wird in der Reihenfolge der Zeilen; scheitert eine Ablage an der Gesamtgrenze, bleibt
   der Dialog offen und die schon abgelegten stehen in der Mappe. */
function flowMappeMehrere(ergebnis, vorbelegterBereich) {
  const vorschlaege = (ergebnis && ergebnis.vorschlaege) || [];
  const abgewiesen = (ergebnis && ergebnis.abgewiesen) || [];
  if (!vorschlaege.length) {
    ui.toast(abgewiesen.length ? mappeAbweisungText(abgewiesen[0]) : STRINGS.mappeFehler, 'fehler');
    return;
  }
  const bereich0 = vorbelegterBereich || MAPPE_BEREICH_DEFAULT;
  const zeilen = vorschlaege.map((v, i) => {
    const _q = /^image\//.test(v.mime || '') ? _mappeInhaltAlsQuelle(v.inhalt, 'bild') : null;
    const bild = _q ? '<img class="mappe-mehrere-bild" src="' + escapeHTML(_q) + '" alt="">'
      : '<span class="mappe-mehrere-bild mappe-mehrere-symbol">' + svgIcon(ICONS.fileText, 'iconRow') + '</span>';
    return '<li class="mappe-mehrere-zeile" data-mappe-zeile="' + escapeAttr(String(i)) + '">' + bild +
      '<div class="mappe-mehrere-angaben"><p class="mappe-mehrere-name"><strong>' + escapeHTML(v.dateiname || '') + '</strong> · ' + escapeHTML(groesseLesbar(v.groesse || 0)) + '</p>' +
      '<input type="text" class="mappe-mehrere-besch" data-mappe-zeile-besch="' + escapeAttr(String(i)) + '" value="" placeholder="' + escapeHTML(v.dateiname || '') + '" aria-label="' + escapeHTML(STRINGS.mappeBeschriftung) + '">' +
      '<div class="mappe-mehrere-wahl">' + _mappeBereichAuswahlHTML(i) +
      '<label class="mappe-sensibel-zeile"><input type="checkbox" data-mappe-zeile-sensibel="' + escapeAttr(String(i)) + '"> ' + escapeHTML(STRINGS.mappeMehrereSensibel) + '</label></div></div></li>';
  }).join('');
  const abw = abgewiesen.length ? '<p class="mappe-mehrere-abgewiesen-titel">' + escapeHTML(STRINGS.mappeMehrereNichtAbgelegt) + '</p><ul class="mappe-mehrere-liste">' +
    abgewiesen.map((a) => '<li class="mappe-mehrere-abgewiesen" data-mappe-abgewiesen><p class="mappe-mehrere-name"><strong>' + escapeHTML(a.dateiname || '') + '</strong>' +
      escapeHTML(a.groesse ? ' · ' + groesseLesbar(a.groesse) : '') + '</p><p class="einst-hint">' + escapeHTML(mappeAbweisungText(a)) + '</p></li>').join('') + '</ul>' : '';
  const koerperHTML = '<p class="einst-hint">' + escapeHTML(String(STRINGS.mappeMehrereEinfuehrung).replace('{n}', String(vorschlaege.length))) + '</p>' +
    '<label>' + STRINGS.mappeMehrereBereichAlle + '</label>' + mappeBereichKnopfreiheHTML(bereich0) +
    '<label class="mappe-sensibel-zeile"><input id="mappe-mehrere-sensibel" type="checkbox"> ' + STRINGS.mappeSensibelFrage + '</label>' +
    '<ul class="mappe-mehrere-liste">' + zeilen + '</ul>' + abw;
  let abgelegt = 0;
  ui.modal({
    titel: STRINGS.mappeMehrereTitel,
    koerperHTML,
    primaerLabel: String(STRINGS.mappeMehrereAblegen).replace('{n}', String(vorschlaege.length)),
    onPrimaer: (schliessen) => {
      for (let i = abgelegt; i < vorschlaege.length; i++) {
        const feld = (a) => document.querySelector('[' + a + '="' + i + '"]');
        const beschriftung = ((feld('data-mappe-zeile-besch') || {}).value || '').trim();
        const bereich = (feld('data-mappe-zeile-bereich') || {}).value || MAPPE_BEREICH_DEFAULT;
        const sensibel = !!(feld('data-mappe-zeile-sensibel') || {}).checked;
        if (_mappeVorschlagAblegen(vorschlaege[i], { beschriftung, bereich, sensibel }) == null) return;   // Meldung kam; Dialog bleibt offen
        abgelegt = i + 1;
        const z = document.querySelector('[data-mappe-zeile="' + i + '"]');
        if (z) z.hidden = true;
      }
      schliessen();
      oeffneMappe();
      stillGesichertMelden(String(STRINGS.mappeMehrereAbgelegt).replace('{n}', String(abgelegt)), 'ok');
    },
  });
  // Bereich und „sensibel“ oben gelten für alle Zeilen; jede Zeile bleibt danach einzeln änderbar.
  document.querySelectorAll('[data-mappe-zeile-bereich]').forEach((sel) => { sel.value = bereich0; });
  document.querySelectorAll('#mappe-bereich .mappe-bereich-opt').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#mappe-bereich .mappe-bereich-opt').forEach((x) => x.classList.remove('aktiv'));
      b.classList.add('aktiv');
      document.querySelectorAll('[data-mappe-zeile-bereich]').forEach((sel) => { sel.value = b.getAttribute('data-bereich'); });
    };
  });
  const alle = document.getElementById('mappe-mehrere-sensibel');
  if (alle) alle.onchange = () => document.querySelectorAll('[data-mappe-zeile-sensibel]').forEach((k) => { k.checked = alle.checked; });
}
// UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): der Mappe-Eintrag mit gleichem mime und gleichem Inhalt, oder null.
function _mappeGleicherInhalt(vorschlag) {
  const v = vorschlag || {};
  if (!v.inhalt) return null;
  return (data && Array.isArray(data.mappe) ? data.mappe : []).find(m => m && m.mime === String(v.mime || '') && m.inhalt === v.inhalt) || null;
}
// UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): alle Mappe-Ids, auf die ein Wert im Depot zeigt ({ref:id} in Sektor-Feldern, in
// Listen-Einträgen und ihren Unterfeldern, mappeRef an Dokumenten). mappeEntfernen dereferenziert nur die oberste Feldebene,
// darum wird hier das ganze Depot außer der Mappe selbst durchsucht.
function _mappeVerweiseSammeln() {
  const ids = new Set();
  if (!data || !Array.isArray(data.mappe)) return ids;
  const mappeIds = new Set(data.mappe.map(m => m && m.id).filter(Boolean));
  const stapel = Object.keys(data).filter(k => k !== 'mappe').map(k => data[k]);
  const gesehen = new Set();
  while (stapel.length) {
    const v = stapel.pop();
    if (!v || typeof v !== 'object' || gesehen.has(v)) continue;
    gesehen.add(v);
    if (Array.isArray(v)) { for (const x of v) stapel.push(x); continue; }
    if (typeof v.ref === 'string' && mappeIds.has(v.ref)) ids.add(v.ref);
    for (const k of Object.keys(v)) stapel.push(v[k]);
  }
  return ids;
}
// UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): EIN Weg, ein Verweisfeld auf einen Mappe-Eintrag zu setzen. `setzen(neuId)` schreibt das
// Feld (je Aufrufer anders). Danach fällt ein Eintrag weg, auf den vorher etwas zeigte und jetzt nichts mehr, wenn er aus einem
// Verweisfeld stammt (ausVerweisfeld). Was die Person selbst abgelegt hat, bleibt immer. Liefert true, wenn etwas wegfiel.
function _verweisfeldSetzen(setzen, neuId) {
  const vorher = _mappeVerweiseSammeln();
  setzen(neuId);
  const nachher = _mappeVerweiseSammeln();
  let entfernt = false;
  for (const altId of vorher) {
    if (altId === neuId || nachher.has(altId)) continue;
    const alt = mappeEintrag(altId);
    if (alt && alt.ausVerweisfeld === true && mappeEntfernen(altId)) entfernt = true;
  }
  if (entfernt) {
    stillGesichertMelden(STRINGS.mappeEntferntToast, 'ok');
    _mappeAnsichtNeuZeichnen();
  }
  return entfernt;
}
// Die Dateiauswahl der Mappe, gemeinsam für den Ablage-Dialog und den Anhang im Listeneintrag (UX-INSTRUMENT-ANHANG).
// Eine gewählte Datei (Vorschlag aus _mappeDateiWaehlen) mit den Angaben der Person in die Mappe legen. EINE Stelle für den
// Dialog „Dokument ablegen“ und die Ablage im Eintrag: über der harten Grenze wirft mappeEintragHinzufuegen, dann eine Meldung
// und null, und der Aufrufer lässt alles offen, nichts Eingegebenes geht verloren (Speichergrenzen, 12.08.2026).
function _mappeVorschlagAblegen(vorschlag, angaben) {
  try {
    return mappeEintragHinzufuegen(Object.assign({}, vorschlag, angaben));
  } catch (e) {
    ui.toast((e && e.vdDepotZuGross) ? STRINGS.depotGesamtZuGross : STRINGS.mappeFehler, 'fehler');
    return null;
  }
}
/* Ein Dateiwähler, der nicht im Dokument hängt, wird bis zur Antwort festgehalten. Sonst darf die Speicherbereinigung ihn
   entfernen, solange der Dialog geöffnet ist: Seine Auswahl geht dann verloren, und unter Last sieht auch eine Probe den Dialog
   nie. Probe: tests/dateiwaehler-festgehalten.test.js. */
let _dateiwaehlerOffen = null;
function _dateiwaehlerOeffnen(input) {
  _dateiwaehlerOffen = input;
  const loesen = () => { if (_dateiwaehlerOffen === input) _dateiwaehlerOffen = null; };
  input.addEventListener('change', loesen, { once: true });
  input.addEventListener('cancel', loesen, { once: true });
  input.click();
}

function _mappeDateiWaehlen(weiter, mehrere, foto) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*,application/pdf';
  // D1 (30.11.2026): der Weg „Foto aufnehmen“ nimmt nur Bilder und öffnet die Kamera (s. flowDokumentHinzufuegen).
  if (foto === true) { input.accept = input.accept.split(',')[0]; input.setAttribute('capture', 'environment'); }
  if (typeof mehrere === 'function') input.multiple = true;   // Mappe M1: viele auf einmal, nur wo kein Feld genau eine erwartet
  input.onchange = async () => {
    if (typeof mehrere === 'function' && input.files && input.files.length > 1) { mehrere(Array.from(input.files)); return; }
    const f = input.files && input.files[0];
    if (!f) return;
    try {
      const vorschlag = await mappeDateiAufnehmen(f);
      weiter(vorschlag);
    } catch (e) { ui.toast(importAnzeigeText(importAnzeigeModell('mappe-datei', { ok: false, grund: (e && e.code) || 'mappe-fehler' })), 'fehler'); }
  };
  _dateiwaehlerOeffnen(input);
}

// Vorschlags-Liste für den ref:mappe-Picker: alle Mappen-Einträge als {id, name}.
function mappeVorschlag() {
  return (data && Array.isArray(data.mappe) ? data.mappe : []).map(m => ({ id: m.id, name: m.beschriftung || m.dateiname || m.id }));
}
// Lese-Anzeige eines ref:mappe-Feldwerts: Thumbnail (Bild) bzw. Datei-Symbol + Beschriftung.
// Fehlender/gelöschter Verweis → Leer-Phrase (kein toter Verweis).
function mappeRefAnzeigeHTML(roh) {
  const id = (roh && typeof roh === 'object') ? roh.ref : '';
  const e = mappeEintrag(id);
  if (!e) return '<span class="leer">' + STRINGS.leerZustand + '</span>';
  const _q = /^image\//.test(e.mime || '') ? _mappeInhaltAlsQuelle(e.inhalt, 'bild') : null;
  const thumb = _q
    ? '<img class="mappe-ref-thumb" src="' + escapeHTML(_q) + '" alt="">'
    : '<span class="ico">' + svgIcon(ICONS.fileText, 'iconButton') + '</span>';
  return '<span class="mappe-ref">' + thumb + '<span>' + escapeHTML(e.beschriftung || e.dateiname || '') + '</span></span>';
}

// Render eines Sektors. Akzeptiert entweder eine sektorId (String, Lookup in SEKTOR_BY_ID) oder
// eine vollständige Sektor-Definition (für Tests und für Template-gestellte Sektoren nach U2-ADR-009).
// Die Maschine bleibt rein generisch — kein Sektor-Name im Code; alle Variabilität läuft über die Daten.
// Deckblatt (data-driven, s.deckblatt): Profilfoto als Thumbnail oder Platzhalter + Name, oben im
// Bereich. Generisch — kein Sektor-Name im Code; das Foto-Feld wird unten nicht doppelt als Zeile gezeigt.
// Der Name im Deckblatt. Identitätsförmige Daten gehen über identitaetAnzeigename (U2-ADR-256, Reihenfolge und zweiter Nachname),
// erkannt an den Namensfeldern, die das Modul nennt (13.11.2026: die Prüfung fragte noch vorname/nachname und griff seit den
// englischen Feldnamen nie). Sonst der generische Feldlisten-Join über deckblatt.nameFelder.
function deckblattName(s, sektorDaten) {
  const db = s.deckblatt || {};
  const d = sektorDaten || {};
  // Nur die Frage, ob die Schlüssel da sind; gelesen wird allein in identitaetAnzeigename (Zählung der Lesestellen, A460).
  const istIdentitaetsfoermig = ['first', 'last'].some((k) => typeof personValue(d, k) !== 'undefined');
  return istIdentitaetsfoermig
    ? identitaetAnzeigename(d)
    : (db.nameFelder || []).map(f => String(d[f] || '').trim()).filter(Boolean).join(' ');
}
// Zieht den Namen in einer schon gerenderten Kopfzeile nach, ohne HTML zusammenzusetzen (Text oder Platzhalter-Span).
function deckblattNameNachziehen(kopf, s, sektorDaten) {
  const name = deckblattName(s, sektorDaten);
  if (name) { kopf.textContent = name; return; }
  const leer = document.createElement('span');
  leer.className = 'leer';
  // Dieselbe Wahl wie in deckblattHTML (im Sub-Kontext ohne Anrede); dort steht sie wörtlich, die Sub-Anrede-Probe misst sie dort.
  leer.textContent = STRINGS[imSubKontext() ? 'deckblattNamePlatzhalterSub' : 'deckblattNamePlatzhalter'];
  kopf.textContent = '';
  kopf.appendChild(leer);
}
function deckblattHTML(s, sektorDaten) {
  const db = s.deckblatt;
  const fotoWert = sektorDaten[db.fotoFeld];
  const e = (fotoWert && fotoWert.ref) ? mappeEintrag(fotoWert.ref) : null;
  const _q = (e && /^image\//.test(e.mime || '')) ? _mappeInhaltAlsQuelle(e.inhalt, 'bild') : null;
  const fotoInner = _q
    ? '<img class="deckblatt-bild" src="' + escapeHTML(_q) + '" alt="' + escapeHTML(STRINGS.deckblattFotoAlt) + '">'
    : '<span class="deckblatt-platzhalter">' + svgIcon(ICONS.camera, 'iconPhoto') + '<span>' + escapeHTML(STRINGS.deckblattFotoHinzufuegen) + '</span></span>';
  // Der Name kommt aus deckblattName (U2-ADR-256, Reihenfolge und zweiter Nachname; Feldlisten-Join als Rückfall).
  const name = deckblattName(s, sektorDaten);
  return '<div class="deckblatt">' +
    '<button type="button" class="deckblatt-foto" id="deckblatt-foto" aria-label="' + escapeHTML(STRINGS.deckblattFotoAlt) + '">' + fotoInner + '</button>' +
    '<div class="deckblatt-name">' + (name ? escapeHTML(name) : '<span class="leer">' + escapeHTML(imSubKontext() ? STRINGS.deckblattNamePlatzhalterSub : STRINGS.deckblattNamePlatzhalter) + '</span>') + '</div>' +
    '</div>';
}

/* F6 Zug 3 (10.08.2026) — Bedarfsrechnung nach den Regeln des Moduls `bereich-ablauf` (`supplies`: je Vorrat Menge je Person und Tag, Zahl der
   Tage, die Texte und der Platzhalter der Menge im Satz). Grenze aus dem Auftrag: Vivodepot RECHNET diese Empfehlung nur aus, es gibt keine
   eigene Einschätzung darüber hinaus ab — deshalb bleibt die Formel wörtlich sichtbar, statt
   nur das Ergebnis zu zeigen.

   PERSONENZAHL WIRD ABGELEITET, NICHT ERNEUT ERFRAGT: 1 (die Depot-Inhaberin selbst) + 1, wenn
   `people.spouseOrCivilPartner` gesetzt ist, + die Zahl der Einträge in `people.childrenAndDependants`.
   Das ist eine Näherung (erwachsene, ausgezogene Kinder zählen mit) — deshalb überschreibbar
   über `numberOfPeopleForTheSupply`, ein gewöhnliches Textfeld im selben Bereich. */
function _supplyHeadcount(sektorDaten) {
  const override = parseInt(String(sektorDaten[_BEREICH_ABLAUF.supplyHeadcountField] || '').trim(), 10);
  if (Number.isInteger(override) && override > 0) return { anzahl: override, ueberschrieben: true };
  const partner = _bereichOrtDaten('menschen')[_BEREICH_ORTE.partner];
  const ehepartnerGesetzt = !!(partner && (partner.ref || partner.override));
  const kinderZahl = _bereichOrtKinder().length;
  return { anzahl: 1 + (ehepartnerGesetzt ? 1 : 0) + kinderZahl, ueberschrieben: false };
}

function _suppliesHTML(sektorDaten) { return (_BEREICH_ABLAUF.supplies || []).map((rule) => _supplyHTML(rule, sektorDaten)).join(''); }
function _supplyHTML(rule, sektorDaten) {
  if (!rule || !(rule.perPersonAndDay > 0) || !(rule.days > 0)) return '';   // without a rule nothing is recommended
  const say = (name) => { const t = STRINGS[_eigenerWert(rule.texts || {}, name)]; return typeof t === 'string' ? t : ''; };
  if (!say('sentence')) return '';
  const { anzahl, ueberschrieben } = _supplyHeadcount(sektorDaten);
  const text = say('sentence')
    .replace('{personen}', String(anzahl))
    .replace('{personenWort}', nachZahl(anzahl, say('person'), say('persons')))
    .replace('{' + rule.amountPlaceholder + '}', String(anzahl * rule.perPersonAndDay * rule.days));
  return '<div class="hinweis-box" data-krisenvorsorge-bedarf>' +
    '<p><strong>' + escapeHTML(say('title')) + '</strong></p>' +
    '<p>' + escapeHTML(text) + '</p>' +
    '<p class="feld-hint">' + escapeHTML(say(ueberschrieben ? 'entered' : 'derived')) + '</p>' +
    '<p class="feld-hint">' + escapeHTML(say('source')) + '</p>' +
    '</div>';
}

// Datenlage eines Bereichs: trägt IRGENDEIN Feld einen eingetragenen Wert? Steuert die
// datenlage-adaptiven Zusatz-Aktionen (Exporte erst zeigen, wenn es etwas herauszugeben gibt —
// analog zur Wizard-„erstellen/bearbeiten"-Logik über wizardHatDaten()). Vollständig defensiv.
/* ── DER MELDEWEG FÜR KATALOGFREMDE FELDER (U2-ADR-150, die Kern-Seite) ──────────────
   ENTSCHIEDEN am 19.08.2026 (`…_Katalogbindung_Gegenrichtung_ERGEBNIS_…`, Möglichkeit A):
   „Ein unbekannter Fall wird benannt, nicht angeglichen" gilt in BEIDE Richtungen. Was der
   Katalog nicht kennt, wird beim Zurückhalten zurückgehalten — UND sein Verschwinden wird
   gemeldet.

   WARUM ZUERST DER MELDEWEG UND NICHT DIE VIER BAUWEGE: A350 hat vier Stellen gemessen, an
   denen ein angedocktes Feld auf dem Weg nach draussen verschwindet (Gesamt-PDF,
   Vollsicherungs-Rundlauf, Herausgabe-Auswahl, Lese-App). Alle vier brauchen dieselbe
   Auskunft — „welche Felder dieses Bereichs kennt der Katalog nicht?". Vier Mal einzeln
   gebaut wären vier Gelegenheiten, sie verschieden zu beantworten.

   ER MELDET ÜBER DEN RÜCKGABEWERT, nicht über einen Seiteneffekt — dieselbe Bauart wie im
   Vorlagen-Erzeuger (A351). Wer melden will, ruft ihn; wer nicht, ändert sich nicht.

   SEINE GRENZE, ausdrücklich benannt statt stillschweigend gezogen: gemeldet werden Felder,
   die über `data.feldDefinitionen` ANGEDOCKT sind (der additive Namensraum aus U2-ADR-037).
   Ein blanker, nirgends deklarierter Schlüssel in `data.sektoren[…]` wird NICHT gemeldet —
   dort stehen auch Listen und interne Ablagen, und ein Melder, der sie mitnennt, meldet bei
   jedem Depot etwas und wird weggeklickt. Der gemessene Gegenstand aus A350 sind die
   angedockten Felder; wenn ein Fall ausserhalb davon auftritt, ist er ein eigener Befund.

   NICHT gefiltert wird nach `_TEMPLATE_RENDER_TYPEN`: ein Feld, dessen Typ die Bereich-Ansicht
   nicht rendert, TRÄGT trotzdem einen Wert und verschwindet auf demselben Weg — es zu
   verschweigen, wäre genau die stille Angleichung, gegen die die Regel steht. */
function katalogFremdeFelder(sektorId, d) {
  const q = (d && typeof d === 'object') ? d : data;
  const s = (typeof SEKTOR_BY_ID === 'object' && SEKTOR_BY_ID) ? SEKTOR_BY_ID[sektorId] : null;
  if (!s || !Array.isArray(s.sektionen)) return [];
  const bekannt = new Set();
  for (const sek of s.sektionen) for (const f of (sek.felder || [])) bekannt.add(f.id);
  const defs = (q && Array.isArray(q.feldDefinitionen)) ? q.feldDefinitionen : [];
  const daten = (q && q.sektoren && q.sektoren[sektorId]) || {};
  const treffer = [];
  for (const def of defs) {
    if (!def || def.sektorId !== sektorId || !def.feldId) continue;
    // Eine Definition, die auf ein KATALOG-Feld zeigt, ist nicht fremd — sie geht keinen
    // der vier Wege verloren, und eine Meldung darüber wäre falsch.
    if (bekannt.has(def.feldId)) continue;
    const feld = _templateDefAlsFeld(def);
    if (!feldEingetragen(feld, daten[def.feldId])) continue;   // ohne Wert geht nichts verloren
    treffer.push({
      sektorId, feldId: def.feldId, label: def.label,
      typ: def.typ || null, renderbar: _TEMPLATE_RENDER_TYPEN.has(def.typ),
    });
  }
  return treffer;
}
/* Der Satz dazu — er nennt Namen, weil eine Zahl niemandem sagt, WELCHE Angabe fehlt
   (U2-ADR-150). Bei vielen Meldungen die ersten fünf, der Rest gezählt: eine Meldung, die
   den Bildschirm füllt, wird weggeklickt statt gelesen. Rein — kein DOM, kein Seiteneffekt. */
const KATALOG_FREMD_NENNUNGEN_MAX = 5;
function katalogFremdSatz(liste, wo) {
  const a = Array.isArray(liste) ? liste.filter(Boolean) : [];
  if (!a.length) return '';
  const kopf = nachZahl(a.length, STRINGS.katalogFremdEinzahl, STRINGS.katalogFremdMehrzahl).replace('{n}', String(a.length));
  // M-EN-KATALOGFREMD (04.11.2026): Anführungszeichen nach Sprache, nicht fest deutsch (anfuehrungszeichen).
  const [auf, zu] = anfuehrungszeichen(textsatzSpracheAktiv() || _sprachBasisSprache());
  const namen = a.slice(0, KATALOG_FREMD_NENNUNGEN_MAX).map(e => auf + (e.label) + zu);
  const rest = (a.length > KATALOG_FREMD_NENNUNGEN_MAX)
    ? String(STRINGS.katalogFremdWeitere).replace('{n}', String(a.length - KATALOG_FREMD_NENNUNGEN_MAX))
    : '';
  return textFolge(sentenceEnd(labelled(textFolge(kopf, wo), listed(namen))), rest);
}

function sektorHatDaten(s, sektorDaten) {
  if (!s || !Array.isArray(s.sektionen)) return false;
  const daten = sektorDaten || {};
  // M1 Zug 5/Zug 1: über die EINE Auflösung — sonst gälte ein Bereich, in dem NUR ein
  // umgezogenes Ablaufdatum steht, als leer und verlöre seine Exporte.
  if (s.sektionen.some(sek =>
    (sek.felder || []).some(f => feldEingetragen(f, feldRohwert(s.id, f.id, daten))))) return true;
  /* FUND 3 aus A350 (19.08.2026), entschieden am selben Tag: ein Bereich, in dem AUSSCHLIESSLICH
     ein angedocktes Feld ausgefüllt ist, galt als leer — und erschien darum in KEINER
     Herausgabe-Auswahl. Für eine Kammer-Vorlage, die einen ganzen Bereich füllt, existierte er
     für die Herausgabe nicht. Der Kommentar oben belegt, dass die Klasse schon einmal auffiel:
     für umgezogene Ablaufdaten wurde sie behandelt, für angedockte Felder nicht. */
  return katalogFremdeFelder(s.id, { sektoren: { [s.id]: daten },
    feldDefinitionen: (data && data.feldDefinitionen) || [] }).length > 0;
}

/* ── A62 · STUFE 1 — die Aktions-Verdrahtung, aus `renderSektor` herausgelöst ────────────
   WARUM ÜBERHAUPT: `renderSektor` erzeugt das HTML UND verdrahtet es — 157 Zeilen nach
   `c.innerHTML = html`. Der generische Ausführer (A58) rendert dieselben Feldzeilen über
   `feldZeileHTML` und braucht dieselbe Verdrahtung; ohne Herauslösen müsste er sie kopieren,
   und eine Kopie ist die nächste Gelegenheit, dass eine Fassung einen Selektor nicht kennt.

   IN STUFEN, NICHT IN EINEM ZUG (Produktentscheidung, 30.07.): nach JEDER Stufe laufen BEIDE Aufnahmen —
   die HTML-Aufnahme (Render-Charakterisierung) und die Verdrahtungs-Aufnahme
   (`tests/e2e/10-verdrahtung-charakterisierung.spec.js`). Fällt eine nach Stufe 3, ist der
   Suchraum ein Block; fällt sie nach dem ganzen Zug, sind es 157 Zeilen.

   REINE VERSCHIEBUNG, und der Aufruf steht genau dort, wo der Block stand — die REIHENFOLGE
   der Handler-Zuweisungen bleibt damit unverändert. Das ist nicht Kosmetik: eine später
   verdrahtete Stelle kann eine früher gesetzte überschreiben, und eine Umsortierung wäre eine
   Verhaltensänderung, die KEINE der beiden Aufnahmen als solche ausweisen würde.

   GRÜN BEI BEIDEN BELEGT UNVERÄNDERTHEIT, NICHT RICHTIGKEIT. Kommt beim Verschieben ein
   Fehler ans Licht, den es vorher schon gab, ist er ein eigener Fund — kein Regressionsbefund. 
   ── DIE REIHENFOLGE ZU DER ANDEREN IST GLEICHGÜLTIG — GEMESSEN, NICHT ANGENOMMEN ────────
   `verdrahteSektorAktionen` und `verdrahteSektorEingaben` greifen auf VOLLSTÄNDIG DISJUNKTE
   Anker, auch über die je zwei Funktionen, die sie ihrerseits rufen ⟦M⟧. Darum darf jede
   Aufrufstelle sie in beliebiger Ordnung rufen, und der Ausführer aus A58 braucht keinen
   Wrapper, der eine Ordnung erzwingt, die keine Rolle spielt.

   BEWACHT IST DER GRUND, NICHT DIE ORDNUNG: eine Probe
   wird rot, sobald ein Anker in beiden Mengen vorkommt — dann hängt das Ergebnis plötzlich
   an der Reihenfolge, und die Entscheidung (Überschneidung auflösen ODER eine feste Ordnung
   einführen) muss fallen, statt sich still zu ergeben. Ein Wrapper hätte die Ordnung
   festgeschrieben und diese Frage offengelassen.
*/
/* The buttons that open the document of an engine, in the order of the module (`section`: only those of the section, only the others, or all): empty while there are no answers or the recipe carries no document module
   (dokumentModulImRezept). Text and place come from `button` (vorsorge-ablauf), the attribute from the document (dokAusgabe.knopfAttr). */
function _engineButton(name, rowId) {
  const def = _vorsorgeMotor(name), button = def.button, attr = ((VORSORGE_MODUL_BY_ID[def.modul] || {}).dokAusgabe || {}).knopfAttr;
  if (!button || !button.satz || !LOGIK_KNOPF_ATTR_MUSTER.test(attr || '') || !dokumentModulImRezept(def.modul) || !_engineHasData(name, rowId)) return null;
  return { attr, text: STRINGS[button.satz] };
}
function _engineButtonsHTML(section) {
  return _ENGINE_NAMES.filter((n) => { const p = (_vorsorgeMotor(n).button || {}).place; return p !== 'row' && (section === undefined || section === (p === 'section')); }).map((n) => {
    const b = _engineButton(n);
    return b ? '<div class="' + escapeAttr(['bereich-aktionen', b.attr + '-block'].join(' ')) + '">' + '<button class="btn btn-sek" data-' + b.attr + '>'
      + svgIcon(ICONS.fileText) + ' ' + escapeHTML(b.text) + '</button></div>' : '';
  }).join('');
}
function _engineRowButtonHTML(row) {
  const name = row && row.id && instrumentTypeOf(row) ? _ENGINE_NAMES.find((n) => (_vorsorgeMotor(n).button || {}).place === 'row' && _vorsorgeMotor(n).typ === instrumentTypeOf(row)) : null;
  const b = name ? _engineButton(name, row.id) : null;
  return b ? ' <button type="button" class="btn-mini" data-' + b.attr + '="' + escapeHTML(String(row.id)) + '">' + escapeHTML(b.text) + '</button>' : '';
}
function verdrahteSektorAktionen(c, sektorId, s, darf) {
  // Bereichs-Dokumente klickbar (gleiche Vorschau wie in der Mappe) — in Lese- und Edit-Sicht.
  verdrahteMappeListe(c);
  verdrahteDokumenteKarte(c);   // Wagen D2: Reihe „Dokumente“ (Tafel 9)
  // Dokument-Panel (U2-ADR-014, Einheit 3) verdrahten — Standard übernehmen / eigenes anlegen /
  // bearbeiten / als geprüft / löschen (Lösch-Bestätigung über ui.modal).
  if (darf) verdrahteDokumentPanel(c, sektorId);

  // K9 — „Dokument erzeugen"-Knopf einer importierten Vorlage öffnet dieselbe Ausgabeschicht
  // wie PV/Vollmacht/Betreuung/KI (dokumentOeffnen, s. _modulOderVorlage).
  c.querySelectorAll('[data-k9-vorlage-dokument]').forEach(b => {
    b.onclick = () => dokumentOeffnen(b.getAttribute('data-k9-vorlage-dokument'), null);
  });

  // Deckblatt-Foto: Klick öffnet den Mappe-Upload und setzt das Foto-Feld (Lese- und Edit-Sicht).
  const _dbBtn = document.getElementById('deckblatt-foto');
  if (_dbBtn && s.deckblatt) _dbBtn.onclick = () => flowMappeUpload(sektorId, (neuId) => {
    sektorFeldSetzen(sektorId, s.deckblatt.fotoFeld, { ref: neuId });
    renderContent();
  }, true);   // UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): Verweisfeld
  // „Herausgeben"-Knopf pro Bereich (Chooser: PDF / maschinenlesbar / QR).
  // Gesundheit (Bereich mit dem IPS-Format) führt in den Anlass-Weg der Patientenkurzakte; „Nur diesen Bereich“ bleibt daneben.
  c.querySelectorAll('[data-herausgeben]').forEach(b => {
    b.onclick = () => {
      const sid = b.getAttribute('data-herausgeben');
      const anlass = summaryOccasionForArea(sid);
      // Im Sub-Kontext entscheidet die vertretende Person am Export, ob ihr Name im Dokument steht (U2-ADR-079). Diese Wahl trägt
      // der Bereichsweg; Herausgeben für eine vertretene Person führt darum dorthin. Der Anlass-Weg stellt dieselbe Frage, wenn er
      // über „Herausgeben für einen Anlass“ betreten wird (flowAnlassExport).
      if (!anlass || imSubKontext()) return flowHerausgeben(sid);
      bearbeitungSpeichern();   // offene Eingaben, auch getippter Chip-Text, gehören dazu
      return flowAnlassExport(anlass);
    };
  });
  c.querySelectorAll('[data-bereich-nur]').forEach(b => {
    b.onclick = () => flowHerausgeben(b.getAttribute('data-bereich-nur'));
  });
  // K8 (K8/S9, 09.08.2026): EINE Verdrahtungs-Schleife über die Registry statt vier
  // hartkodierter querySelectorAll-Blöcke — jedes mehrfach:false-Modul mit Generator trägt seinen
  // Knopf-Attributnamen deklarativ in dokAusgabe.knopfAttr. Vollmacht (einziges mehrfach:true)
  // bleibt zeilenscharf, eigener Weg — sie hat keinen einzelnen „der eine Knopf"-Aufruf wie die
  // übrigen, sondern eine Record-id je Zeile.
  for (const reg of moduleMitGenerator()) {
    if (reg.mehrfach) continue;
    c.querySelectorAll('[data-' + reg.dokAusgabe.knopfAttr + ']').forEach(b => {
      b.onclick = () => dokumentOeffnen(reg.id);
    });
  }
  // Generische Regal-Karte für ein eingelassenes logikModul ("Generische Andockstelle
  // für Fremdmodule", 29.08.2026) — eigener, kleiner Loop statt Wiederverwendung der K8-Schleife
  // oben: dokAusgabe.knopfAttr kann mit einem bundle-eigenen Knopf kollidieren (Erbschein setzt es
  // explizit auf seinen bestehenden Knopf), `data-modul-karte` gehört dagegen der Karte allein.
  for (const roh of _logikModuleAlle(data)) {
    if (!roh || typeof roh.id !== 'string') continue;
    const karte = c.querySelector('[data-modul-karte="' + roh.id + '"]');
    if (karte) karte.onclick = () => dokumentOeffnen(roh.id);
  }
  c.querySelectorAll('[data-vorlage-ergaenzen]').forEach((b) => {   // VORLAGEN ERGÄNZEN, s. dort
    b.onclick = () => vorlageAngabenErgaenzen(b.getAttribute('data-vorlage'), b.getAttribute('data-vorlage-ergaenzen'));
  });
  // Vollmacht (mehrfach:true, 01.08.2026): zeilenscharf — jede Zeile trägt ihre eigene
  // Record-id im Attribut ihres Knopfs (dokAusgabe.knopfAttr), kein gemeinsamer „die eine Vollmacht"-Aufruf wie bei PV/KI.
  for (const n of _ENGINE_NAMES.filter((x) => (_vorsorgeMotor(x).button || {}).place === 'row')) {
    const id = _vorsorgeMotor(n).modul, name = ((VORSORGE_MODUL_BY_ID[id] || {}).dokAusgabe || {}).knopfAttr;
    if (!LOGIK_KNOPF_ATTR_MUSTER.test(name || '')) continue;
    c.querySelectorAll('[data-' + name + ']').forEach(b => { b.onclick = () => dokumentOeffnen(id, b.getAttribute('data-' + name)); });
  }
  // Zug 1b (-Nachtrag 27.08.2026): eigener Knopf, kein Eintrag in der K8-Schleife oben —
  // die maschinenlesbare XML-Ausgabe ist heute ein Alleinstellungsmerkmal dieses EINEN Moduls, kein
  // zweites `dokAusgabe`-Feld für eine Fähigkeit, die sonst niemand hat.
  for (const line of extractLines()) c.querySelectorAll('[data-' + line.format + ']').forEach((b) => { b.onclick = () => flowExtractXml(line); });
  // Bild C — Verweis-Karten (Weg 2): Antippen springt zum Heimat-Record (rec-<id>-Feinsprung); „zurück" führt zurück.
  c.querySelectorAll('[data-verweis-anker]').forEach(b => {
    b.onclick = () => flowVerweisOeffnen(b.getAttribute('data-verweis-sektor'), b.getAttribute('data-verweis-von'), b.getAttribute('data-verweis-anker'));
  });
  c.querySelectorAll('[data-verweis-zurueck]').forEach(b => {
    b.onclick = () => flowVerweisZurueck();
  });
  // Bild C — Regal-Fremd-Karte (KI): Sprung IN den Heimatsektor (mit Rückweg), von = aktueller Sektor.
  c.querySelectorAll('[data-regal-sprung-sektor]').forEach(b => {
    b.onclick = () => flowVerweisOeffnen(b.getAttribute('data-regal-sprung-sektor'), aktiverSektorId, b.getAttribute('data-regal-sprung-anker'));
  });
  // „Dokument ablegen (PDF, Foto)“ je Bereich (Befund UX-DOKUMENT-ABLEGEN): der Ablage-Dialog aus „Meine Dokumente“ mit diesem
  // Bereich vorgewählt; danach steht der Bereich wieder da.
  c.querySelectorAll('[data-dokument-ablegen]').forEach(b => {
    const ziel = b.getAttribute('data-dokument-ablegen');
    b.onclick = () => (imVorschau() ? umschauEinrichten(ziel, null) : flowMappeUpload(ziel, () => oeffneSektor(ziel)));
  });
  // „Daten einlesen"-Knopf pro Bereich (Import-Welle 1) verdrahten.
  c.querySelectorAll('[data-einlesen]').forEach(b => {
    // Umschau: erst das Depot, dann einlesen (derselbe Weg wie jedes Eintragen ohne Depot).
    b.onclick = () => (imVorschau() ? umschauEinrichten(b.getAttribute('data-einlesen'), null) : flowEinlesen(b.getAttribute('data-einlesen')));
  });
  // (Knopf-Flut-Inventur 05.07.: die freistehenden Sektor-Export-/docx-Knöpfe sind entfallen — die
  //  maschinenlesbaren Formate + Word leben jetzt im Herausgeben-Chooser, dort verdrahtet. Kein
  //  data-export-format/data-export-docx mehr in renderSektor.)
  // Geführter Einstieg (Schnitt 2.2): Startknopf → Wizard starten.
  c.querySelectorAll('[data-wizard-start]').forEach(b => {
    b.onclick = () => wizardLauf(b.getAttribute('data-wizard-start'));
  });
}

/* ── A62 · STUFE 2 — die EINGABE-Verdrahtung, aus `renderSektor` herausgelöst ────────────
   Der zweite und letzte Block: Listen-Editor, Ref-Picker, Chip-Felder, „Neue Institution
   anlegen", Mappen-Upload. Er hing als ein `if (darf) { … }` am Ende von `renderSektor`.

   VOR DEM VERSCHIEBEN GEMESSEN, welche lokalen Namen er braucht: `c` · `darf` · `s` ·
   `sektorId` — und sonst keine. Eine erste, GROBE Erhebung meldete zusätzlich `f` und `sek`,
   also Schleifenvariablen des Render-Teils; das wäre eine Abhängigkeit an durchgesickerten
   Werten gewesen und hätte ein Herausziehen still gebrochen. Nachgesehen sind beide
   PARAMETER einer Arrow-Funktion in `findeFeld` (`:20941`) und keine Leihgaben von aussen.
   Der Unterschied entscheidet, ob dieser Zug eine Verschiebung oder ein Umbau ist.

   Das `if (darf)` ist MITGEWANDERT statt am Aufrufer geblieben: so trägt die Funktion ihre
   eigene Vorbedingung, und der Aufruf ist unbedingt — semantisch identisch, aber es gibt
   keine zweite Stelle, an der jemand die Bedingung vergessen kann. 
   ── DIE REIHENFOLGE ZU DER ANDEREN IST GLEICHGÜLTIG — GEMESSEN, NICHT ANGENOMMEN ────────
   `verdrahteSektorAktionen` und `verdrahteSektorEingaben` greifen auf VOLLSTÄNDIG DISJUNKTE
   Anker, auch über die je zwei Funktionen, die sie ihrerseits rufen ⟦M⟧. Darum darf jede
   Aufrufstelle sie in beliebiger Ordnung rufen, und der Ausführer aus A58 braucht keinen
   Wrapper, der eine Ordnung erzwingt, die keine Rolle spielt.

   BEWACHT IST DER GRUND, NICHT DIE ORDNUNG: eine Probe
   wird rot, sobald ein Anker in beiden Mengen vorkommt — dann hängt das Ergebnis plötzlich
   an der Reihenfolge, und die Entscheidung (Überschneidung auflösen ODER eine feste Ordnung
   einführen) muss fallen, statt sich still zu ergeben. Ein Wrapper hätte die Ordnung
   festgeschrieben und diese Frage offengelassen.
*/
function verdrahteSektorEingaben(c, sektorId, s, darf) {
  // Umbau „immer editierbar": kein b-bearb/b-fertig mehr. Die Listen-Editor- und Ref-Picker-
  // Verdrahtung läuft jetzt bei jedem Schreibrecht (darf), nicht mehr nur im Bearbeiten-Modus.
  if (darf) {
    // U2-ADR-010 Render-Schicht — Listen-Editor-Knöpfe an die Modal-Flows binden. Hilfsfunktion
    // findet die Felddefinition über sektorId+feldId (im SEKTOR-Closure-`s`).
    const findeFeld = (feldId) =>
      (s.sektionen || []).flatMap(sek => sek.felder || []).find(f => f.id === feldId);

    c.querySelectorAll('[data-eintrag-bearbeiten]').forEach(btn => {
      btn.onclick = () => {
        const wrap = btn.closest ? btn.closest('[data-feld-liste]') : null;
        const fid = wrap && wrap.getAttribute('data-feld-liste');
        const idx = parseInt(btn.getAttribute('data-eintrag-bearbeiten'), 10);
        const feld = findeFeld(fid);
        if (feld) flowListenEintragBearbeiten(sektorId, feld, idx);
      };
    });
    c.querySelectorAll('[data-eintrag-entfernen]').forEach(btn => {
      btn.onclick = () => {
        const wrap = btn.closest ? btn.closest('[data-feld-liste]') : null;
        const fid = wrap && wrap.getAttribute('data-feld-liste');
        const idx = parseInt(btn.getAttribute('data-eintrag-entfernen'), 10);
        const feld = findeFeld(fid);
        if (feld) flowListenEintragEntfernen(sektorId, feld, idx);
      };
    });
    c.querySelectorAll('[data-eintrag-hinzufuegen]').forEach(btn => {
      btn.onclick = () => {
        const fid = btn.getAttribute('data-eintrag-hinzufuegen');
        const feld = findeFeld(fid);
        if (!feld) return;
        // D39: in einer gefüllten Liste eines Bereichs öffnet sich die Zeile unter den Einträgen, kein Dialog.
        if (sektorId && btn.classList && btn.classList.contains('liste-weitere')) {
          LISTE_NEUE_ZEILE.add(fid);
          renderContent();
          const inhalt = document.getElementById('content');
          const neueZeile = inhalt && inhalt.querySelector('[data-liste-neu]');
          const erstes = neueZeile && neueZeile.querySelector('[data-eintrag-edit],[data-eintrag-edit-ref],button');
          if (erstes && erstes.focus) { try { erstes.focus({ preventScroll: false }); } catch (_) { erstes.focus(); } }
          return;
        }
        flowListenEintragHinzufuegen(sektorId, feld);
      };
    });
    c.querySelectorAll('[data-liste-neu-speichern]').forEach(btn => {
      btn.onclick = () => {
        const fid = btn.getAttribute('data-liste-neu-speichern');
        const feld = findeFeld(fid);
        const box = btn.closest ? btn.closest('[data-liste-neu]') : null;
        if (!feld || !box) return;
        try {
          if (!_listeInlineUebernehmen(sektorId, feld, box)) return;   // nichts oder Ungültiges: die Zeile bleibt offen, der Hinweis steht da
          LISTE_NEUE_ZEILE.delete(fid);
          renderContent();
          const inhalt = document.getElementById('content');
          const weiter = inhalt && inhalt.querySelector('[data-eintrag-hinzufuegen="' + String(fid).replace(/["\\]/g, '\\$&') + '"]');
          if (weiter && weiter.focus) weiter.focus();
        } catch (e) { zeigeKernFehler(e); }
      };
    });
    c.querySelectorAll('[data-liste-neu-abbrechen]').forEach(btn => {
      btn.onclick = () => {
        const fid = btn.getAttribute('data-liste-neu-abbrechen');
        LISTE_NEUE_ZEILE.delete(fid);
        _eintragModalAbbruchRollback(fid, btn.closest ? btn.closest('[data-liste-neu]') : null);   // eine in der Zeile angelegte Person ohne Eintrag geht zurück (keine Karteileiche)
        renderContent();
        const inhalt = document.getElementById('content');
        const weiter = inhalt && inhalt.querySelector('[data-eintrag-hinzufuegen="' + String(fid).replace(/["\\]/g, '\\$&') + '"]');
        if (weiter && weiter.focus) weiter.focus();
      };
    });
    // „Ausdrücklich keine" (12.08.2026) — Setzen/Zurücknehmen des dritten Zustands.
    c.querySelectorAll('[data-ausdruecklich-keine-setzen]').forEach(btn => {
      btn.onclick = () => {
        const teile = (btn.getAttribute('data-ausdruecklich-keine-setzen') || '').split('.');
        try {
          if (teile[0] && teile[1]) { ausdruecklichKeineSetzen(teile[0], teile[1], true); renderContent(); }
        } catch (e) { zeigeKernFehler(e); }
      };
    });
    c.querySelectorAll('[data-ausdruecklich-keine-zuruecknehmen]').forEach(btn => {
      btn.onclick = () => {
        const teile = (btn.getAttribute('data-ausdruecklich-keine-zuruecknehmen') || '').split('.');
        try {
          if (teile[0] && teile[1]) { ausdruecklichKeineSetzen(teile[0], teile[1], false); renderContent(); }
        } catch (e) { zeigeKernFehler(e); }
      };
    });
    // Bereichsgerüst: Info-Zeichen klappt den Erklärtext am Feld auf und zu; eine Fristzeile in E springt zum Feld ihres Gegenstands.
    c.querySelectorAll('[data-geruest-info]').forEach(btn => {
      btn.onclick = () => {
        const text = c.querySelector('#' + btn.getAttribute('aria-controls'));
        if (!text) return;
        const auf = text.hasAttribute('hidden');
        if (auf) text.removeAttribute('hidden'); else text.setAttribute('hidden', '');
        btn.setAttribute('aria-expanded', auf ? 'true' : 'false');
      };
    });
    c.querySelectorAll('[data-geruest-gehe-zu]').forEach(btn => {
      btn.onclick = () => {
        const ziel = c.querySelector('.feld-wert[data-feld="' + String(btn.getAttribute('data-geruest-gehe-zu')).replace(/["\\]/g, '\\$&') + '"]');
        for (let el = ziel && ziel.closest ? ziel.closest('details') : null; el; el = el.parentElement && el.parentElement.closest ? el.parentElement.closest('details') : null) el.open = true;
        if (ziel && ziel.scrollIntoView) ziel.scrollIntoView({ block: 'center' });
      };
    });
    /* M1 Zug 4 (18.08.2026) — DER SCHREIBWEG. `feldGueltigkeitSetzen` hatte bis heute genau
       eine Fundstelle: seine eigene Deklaration. Hier bekommt er seinen Aufrufer im Produkt.
       Gespeichert wird auf `change`, nicht auf jeden Tastendruck — ein halb getipptes Datum
       ist kein Wert, den die Bürgerin gemeint hat. */
    const _gueltigSchreiben = (bezug, welche, wert) => {
      const teile = String(bezug || '').split('.');
      if (!teile[0] || !teile[1]) return;
      try {
        const alt = feldGueltigkeitLesen(teile[0], teile[1]) || { von: null, bis: null };
        const von = (welche === 'von') ? wert : alt.von;
        const bis = (welche === 'bis') ? wert : alt.bis;
        feldGueltigkeitSetzen(teile[0], teile[1], von, bis);
        markiereUngespeichert(1);   // derselbe Weg wie ausdruecklichKeineSetzen — kein zweiter Speicher-Anstoss
        renderContent();
      } catch (e) { zeigeKernFehler(e); }
    };
    c.querySelectorAll('[data-gueltig-von]').forEach(el => {
      el.onchange = () => _gueltigSchreiben(el.getAttribute('data-gueltig-von'), 'von', el.value);
    });
    c.querySelectorAll('[data-gueltig-bis]').forEach(el => {
      el.onchange = () => _gueltigSchreiben(el.getAttribute('data-gueltig-bis'), 'bis', el.value);
    });
    /* VORSCHLAGEN, NIE SETZEN: der Knopf füllt das Eingabefeld und schreibt NICHT. Erst das
       `change` darauf — also die Bestätigung der Bürgerin — legt einen Eintrag an. */
    c.querySelectorAll('[data-gueltig-vorschlag]').forEach(btn => {
      btn.onclick = () => {
        const bezug = btn.getAttribute('data-gueltig-vorschlag');
        const wert = btn.getAttribute('data-gueltig-vorschlag-wert') || '';
        /* M1 Zug 5/Zug 1: wo die Marke sitzt, gibt es kein eigenes `bis`-Eingabefeld mehr —
           der Vorschlag füllt dann das FELD selbst (`data-edit="<feldId>"`), das seit dem Umzug
           der Träger des `bis` ist. Reihenfolge: erst das eigene Feld, dann der Fallback. */
        const feldId0 = String(bezug || '').split('.').slice(1).join('.');
        const ziel = c.querySelector('[data-gueltig-bis="' + bezug + '"]')
          || (feldId0 ? c.querySelector('[data-edit="' + feldId0 + '"]') : null);
        if (ziel) { _datumDreifeldWertSetzen(ziel, wert); const fokus = _feldSichtbareTeile(ziel)[0]; if (fokus && fokus.focus) fokus.focus(); }
      };
    });
    // Muster H (15.07.2026): „Sub-Depot für dieses Kind anlegen" an der kinder-Liste.
    c.querySelectorAll('[data-kind-subdepot]').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.getAttribute('data-kind-subdepot'), 10);
        const feld = findeFeld(bereichRolle(sektorId, 'schutzbefohleneListe'));
        if (feld) flowKindSubDepotAnlegen(sektorId, feld, idx);
      };
    });
    // U2-ADR-065: Listen-Einträge umsortieren (↑/↓) — persistente Reihenfolge via listenEintragVerschieben.
    // Nachtrag (Gesamtumbau 08.08.2026, Zug 3): listenEintragVerschieben() wirft dieselbe
    // „Kein offenes Depot."-Wächterklasse wie andere direkte Knopf-Handler — derselbe ungefangene
    // Direkt-Knopf-Klick wie der gemeldete Sensibel-Bug, hier bloß noch nicht gemeldet.
    c.querySelectorAll('[data-eintrag-hoch]').forEach(btn => {
      btn.onclick = () => {
        const wrap = btn.closest ? btn.closest('[data-feld-liste]') : null;
        const fid = wrap && wrap.getAttribute('data-feld-liste');
        const idx = parseInt(btn.getAttribute('data-eintrag-hoch'), 10);
        try {
          if (fid && listenEintragVerschieben(sektorId, fid, idx, -1)) renderContent();
        } catch (e) {
          try { console.error('eintrag-verschieben-fehlgeschlagen', e); } catch (_) {}
          zeigeKernFehler(e);
        }
      };
    });
    c.querySelectorAll('[data-eintrag-runter]').forEach(btn => {
      btn.onclick = () => {
        const wrap = btn.closest ? btn.closest('[data-feld-liste]') : null;
        const fid = wrap && wrap.getAttribute('data-feld-liste');
        const idx = parseInt(btn.getAttribute('data-eintrag-runter'), 10);
        try {
          if (fid && listenEintragVerschieben(sektorId, fid, idx, +1)) renderContent();
        } catch (e) {
          try { console.error('eintrag-verschieben-fehlgeschlagen', e); } catch (_) {}
          zeigeKernFehler(e);
        }
      };
    });
    // U2-ADR-065: refMehrfach-Widgets im Sektor-Edit-Modus verdrahten (Add/Entfernen/↑↓/„+ Neu").
    _refMehrfachVerdrahten(c, findeFeld);
    // Chip-Mechanik (E1 Option C): Code-Slot-Felder (allergien/medikamente/krankheiten) im Sektor-Edit.
    _chipFelderVerdrahten(c);

    // Ref-Picker im Sektor-Edit-Modus: „__neu__"-Auswahl öffnet Inline-Anlage und setzt das Feld
    // direkt (mit Stempel). Bei normaler Auswahl wird der Wert per Auto-Save (blur/change) übernommen.
    // (Inline-Anlage für ref-Sub-Felder im Listen-Eintrag-Modal verdrahten die Modal-Flows selbst —
    //  Nachzug, sobald der erste Sektor reale Listen mit ref-Sub-Feldern braucht.)
    c.querySelectorAll('[data-edit-ref]').forEach(sel => {
      sel.onchange = () => {
        const fid = sel.getAttribute('data-edit-ref');
        // ref:mappe — „+ Dokument hochladen": Upload mit dem Sektor als vorbelegtem Bereich,
        // dann das Feld auf den neuen Eintrag setzen (U2-ADR-013 Schritt 4).
        if (sel.getAttribute('data-entitaet') === 'mappe') {
          if (sel.value !== '__upload__') return;
          sel.value = '';
          flowMappeUpload(sektorId, (neuId) => {
            sektorFeldSetzen(sektorId, fid, { ref: neuId });
            renderContent();
          }, true);   // UNTERLAGE-NICHT-LOESCHBAR (20.11.2026): Verweisfeld
          return;
        }
        if (sel.value !== '__neu__') return;
        const feld = findeFeld(fid);
        if (!feld) return;
        sel.value = '';     // Zurücksetzen, bis Inline-Anlage durch ist
        flowRefNeueEntitaet(feld, (newId) => {
          sektorFeldSetzen(sektorId, fid, { ref: newId, override: '' });
          renderContent();
        });
      };
    });

    // U2-ADR-022: Register-Liste (Bereich 2 „Meine Menschen") — Anlegen/Bearbeiten/Entfernen.
    c.querySelectorAll('[data-person-hinzufuegen]').forEach(b => { b.onclick = () => (imVorschau() ? umschauEinrichten(b.getAttribute('data-sektor'), null) : flowPersonRegisterNeu()); });   // M09: Vorschau erst zum Depot
    c.querySelectorAll('[data-stelle-hinzufuegen]').forEach(b => { b.onclick = () => flowStelleRegisterNeu(); });   // Glied 2
    c.querySelectorAll('[data-person-bearbeiten]').forEach(b => { b.onclick = () => flowPersonRegisterBearbeiten(b.getAttribute('data-person-bearbeiten')); });
    c.querySelectorAll('[data-person-entfernen]').forEach(b => { b.onclick = () => flowPersonRegisterEntfernen(b.getAttribute('data-person-entfernen')); });
    // Hinzufügen (07.10.2026): der erste Eintrag einer leeren Liste steht als Eingaben im Bereich. Bedingungen und Auswahlen werden
    // wie im Dialog verdrahtet, nur am eigenen Behälter. Verlässt der Fokus den Behälter und ist etwas ausgefüllt, entsteht der Eintrag.
    c.querySelectorAll('[data-liste-inline]').forEach((box) => {
      const feld = findeFeld(box.getAttribute('data-liste-inline'));
      if (!feld) return;
      // Kopf und Aufklapper („Alle Angaben“, Muster 12) stehen im selben Behälter: verdrahtet wird jedes Unterfeld.
      _refSubPickerVerdrahten(feld, box, 'eintrag-');
      _refMehrfachVerdrahten(box, (fid) => (feld.unterFelder || []).find((u) => u.id === fid));
      const neuBewerten = _listenEintragBedingungVerdrahten(feld, box, 'eintrag-');
      weitereAngabenVerdrahten(box, (offen) => {
        // Ist „Alle Angaben“ einmal offen, zeigt der Eintrag ohne gewählte Art jedes Unterfeld (Nachtrag U2-ADR-109); das bleibt auch nach dem
        // Zuklappen, damit das Eingegebene beim Verlassen des Eintrags gelesen wird.
        const form = box.querySelector('.liste-eintrag-form');
        if (offen && form && form.setAttribute) form.setAttribute('data-alle-angaben', '1');
        if (typeof neuBewerten === 'function') neuBewerten();
      });
      // E3: ein bestehender Eintrag trägt seinen Übernehmer; Zurück, Tab-Wechsel und Schließen rufen ihn (_listeInlineOffeneUebernehmen).
      if (box.hasAttribute('data-liste-index')) box._vdUebernehmen = () => _listeInlineAendern(sektorId, feld, box, parseInt(box.getAttribute('data-liste-index'), 10));
      box.addEventListener('focusout', (ev) => {
        if (box.hasAttribute('data-liste-neu')) return;   // D39: die Zeile in einer gefüllten Liste legt erst mit „Speichern“ an
        if (ev.relatedTarget && box.contains(ev.relatedTarget)) return;   // innerhalb des Eintrags weiter
        const verlassen = ev.target;
        setTimeout(() => {
          // E3: ein bestehender Eintrag wird beim Verlassen geschrieben, ohne Neuzeichnen — der Fokus bleibt, wo er hingegangen ist. Auch
          // wenn der Klick, der ihn verlassen hat, den Bereich schon neu gezeichnet hat: der alte Behälter trägt die Eingaben noch.
          if (box.hasAttribute('data-liste-index')) {
            if (box.isConnected && box.contains(document.activeElement)) return;
            try { box._vdUebernehmen(); } catch (e) { zeigeKernFehler(e); }
            return;
          }
          if (!box.isConnected || box.contains(document.activeElement)) return;
          // Das Element mit dem Fokus ist im Eintrag selbst verschwunden (die Anlage einer neuen Person schließt ihre kleine Maske):
          // das ist kein Verlassen. Der Fokus geht an die Auswahl dieses Feldes zurück, der Eintrag bleibt offen.
          if (verlassen && !verlassen.isConnected && (!document.activeElement || document.activeElement === document.body)) {
            const fid = verlassen.getAttribute && (verlassen.getAttribute('data-neu-anlegen') || verlassen.getAttribute('data-neu-name'));
            const zurueck = (fid && box.querySelector('[data-eintrag-edit-ref="' + String(fid).replace(/["\\]/g, '\\$&') + '"]')) || box.querySelector('[data-eintrag-edit],[data-eintrag-edit-ref]');
            if (zurueck && zurueck.focus) { try { zurueck.focus({ preventScroll: true }); } catch (_) { zurueck.focus(); } }
            return;
          }
          const zustand = _scrollUndFokusMerken();
          // Wohin der Fokus ging (das nächste Feld), wird nach dem Neuzeichnen wieder gefunden; sonst steht er am neuen Zweitknopf.
          const ziel = document.activeElement;
          const attr = ziel && ziel.getAttribute && ['data-edit', 'data-edit-ref', 'data-edit-override', 'data-edit-multi', 'data-chip-eingabe']
            .find((x) => ziel.hasAttribute(x));
          const zielWahl = attr ? '[' + attr + '="' + String(ziel.getAttribute(attr)).replace(/["\\]/g, '\\$&') + '"]' : null;
          const inhalt = document.getElementById('content');
          try {
            if (_listeInlineUebernehmen(sektorId, feld, box)) {
              renderContent(); _scrollUndFokusWiederherstellen(zustand);
              const neu = (inhalt && zielWahl && inhalt.querySelector(zielWahl))
                || (inhalt && inhalt.querySelector('[data-eintrag-hinzufuegen="' + String(feld.id).replace(/["\\]/g, '\\$&') + '"]'));
              if (neu && neu.focus) { try { neu.focus({ preventScroll: true }); } catch (_) { neu.focus(); } }
            }
          } catch (e) { zeigeKernFehler(e); }
        }, 0);
      });
    });
    c.querySelectorAll('[data-liste-vorschlaege-uebernehmen]').forEach((btn) => {
      btn.onclick = () => {
        const feld = findeFeld(btn.getAttribute('data-liste-vorschlaege-uebernehmen'));
        if (!feld) return;
        try { if (listenVorschlaegeUebernehmen(sektorId, feld)) renderContent(); } catch (e) { zeigeKernFehler(e); }
      };
    });
    // Fund 11: die Kopfzeile einer Gruppenkarte ist ein Knopf (aria-expanded) und folgt dem Zustand der Karte, wie immer er sich ändert
    // (Klick, Taste, Eintrag in der Gruppe, der sie öffnet). `toggle` bubbelt nicht, darum je Karte.
    _kartenKoepfeVerdrahten(c);
    // Weitere Aufklapper (Muster 12) außerhalb des ersten Eintrags einer leeren Liste und die Info-Zeichen-Blätter (Muster 26) dieser Sicht.
    weitereAngabenVerdrahten(c);
    infoblaetterVerdrahten(c);
  }
}

/* U2-ADR-467: der offene Anschrift-Vorschlag der Identität, als Karte über den Feldern der Sektion, die die Anschriftsteile
   trägt. Sie nennt jeden vorgeschlagenen Teil mit seiner Beschriftung und sagt, woher er stammt; „Übernehmen“ schreibt ihn
   in die leeren Felder, „Verwerfen“ lehnt ab. Ohne Schreibrecht nur der Hinweis, keine Knöpfe. */
function anschriftVorschlagKarteHTML(sektorId, sek, darf) {
  if (!bereichKann(sektorId, 'ankerIdentitaet') || !sek) return '';
  const v = anschriftVorschlag(_BEREICH_ORTE.person);
  const felder = (sek.felder || []).filter((f) => bereichFeldHatRolle(sektorId, f.id, 'adresseFelder'));
  if (!v || !felder.length) return '';
  let h = '<div class="hinweis-box" data-anschrift-vorschlag="' + escapeHTML(_BEREICH_ORTE.person) + '"><p>' + escapeHTML(STRINGS.anschriftVorschlagHinweis) + '</p><dl>';
  for (const f of felder) if (v[f.id]) h += '<dt>' + escapeHTML(f.label) + '</dt><dd>' + escapeHTML(String(v[f.id])) + '</dd>';
  h += '</dl>';
  if (darf) {
    h += '<button type="button" class="btn btn-sek" data-anschrift-vorschlag-uebernehmen="' + escapeHTML(_BEREICH_ORTE.person) + '">' + escapeHTML(STRINGS.anschriftVorschlagUebernehmen) + '</button> '
      + '<button type="button" class="btn-mini" data-anschrift-vorschlag-ablehnen="' + escapeHTML(_BEREICH_ORTE.person) + '">' + escapeHTML(STRINGS.anschriftVorschlagVerwerfen) + '</button>';
  }
  return h + '</div>';
}
/* ══ LESEN JA, GELTEN NEIN IM KERN (Befund DATEI-BEREICH-AUSGEBLENDET, geschlossen mit „Einlass nur geprüft“, 29.11.2026) ══════════
   Ein Bereich mit Angaben, den nur ein nicht wirksames Bereichsmodul der Datei beschreibt, steht lesend da: unter seiner Kennung,
   je Feld Kennung und Wert, wie sie in der Datei stehen, mit der vorhandenen Zeile „nicht verwendet“. Das Modul bestimmt weder
   Beschriftung noch Typ noch Reihenfolge, und es gibt kein Eingabefeld. Gelöscht wird nichts. Dieselbe Bauweise wie die Lese-App
   (`_bereicheNichtAngewandtLesen`, vivodepot-lesen.html); im Kern ohne Zurückhalten, denn die Person sieht ihre eigenen Angaben. */
function _bereicheNichtWirksam(depot) {
  const raus = [];
  try {
    const d = (depot && typeof depot === 'object') ? depot : (typeof data !== 'undefined' ? data : null);
    const sekt = d && d.sektoren;
    if (!sekt || typeof sekt !== 'object') return raus;
    const beschrieben = Object.create(null);
    for (const m of (Array.isArray(d.bereichsModule) ? d.bereichsModule : [])) {
      if (!_depotModulNichtGewaehlt('bereichsModule', m) || !m.bereiche || typeof m.bereiche !== 'object' || Array.isArray(m.bereiche)) continue;
      for (const id of Object.keys(m.bereiche)) {
        if (!beschrieben[id]) beschrieben[id] = new Set();
        const def = m.bereiche[id];
        for (const se of ((def && Array.isArray(def.sektionen)) ? def.sektionen : [])) {
          for (const f of ((se && Array.isArray(se.felder)) ? se.felder : [])) if (f && typeof f.id === 'string' && f.sensibel === true) beschrieben[id].add(f.id);
        }
      }
    }
    for (const id of Object.keys(sekt)) {
      if (!beschrieben[id] || SEKTOR_BY_ID[id]) continue;
      const werte = sekt[id];
      if (!werte || typeof werte !== 'object' || Array.isArray(werte) || !Object.keys(werte).length) continue;
      raus.push({ id, werte, sensibelAusModul: beschrieben[id] });
    }
  } catch (e) { /* eine Ansicht darf der Person nie ihr Depot nehmen */ }
  return raus;
}
function _wertFlach(w) {
  if (w === null || w === undefined) return '';
  if (typeof w === 'object') {
    const inside = (x) => (x && typeof x === 'object') ? '(' + _wertFlach(x) + ')' : _wertFlach(x);
    return Array.isArray(w) ? listedGroups(w.map(inside)) : listed(Object.keys(w).map((k) => labelled(k, inside(w[k]))));
  }
  return String(w);
}
function _bereichNichtWirksamHTML(sektorId) {
  const b = _bereicheNichtWirksam(data).find((x) => x.id === sektorId);
  if (!b) return '';
  let html = '<div class="content-narrow" data-sektor-id="' + escapeHTML(b.id) + '"><div class="bereich-kopf"><h1>' + escapeHTML(b.id)
    + ' <span class="modul-nicht-gewaehlt">· ' + escapeHTML(STRINGS.erweiterungNichtVerwendetVermerk) + '</span></h1></div><dl class="mappe-detail-felder">';
  for (const k of Object.keys(b.werte)) html += '<dt>' + escapeHTML(k) + '</dt><dd>' + escapeHTML(_wertFlach(b.werte[k])) + '</dd>';
  html += '</dl></div>';
  return html;
}
