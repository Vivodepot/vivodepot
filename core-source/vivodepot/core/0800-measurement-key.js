/* Derselbe Messwert, gleich aus welcher Datei (Befund GERAETE-MESSWERT-DOPPELT, 09.12.2026): ein neuer Export trägt die ganze Vorgeschichte.
   Einzelwert mit Kennung der Quelle: Code, Art, Kennung, Zeitraum. Einzelwert ohne Kennung: Code, Art, Zeitraum, Einheit, Quelle (Gerät, App) und der
   Wert, wie die Quelle ihn schreibt. Tageswert: Code, Art, Tag, Einheit, Quelle — ohne Wert, denn ein späterer Export kann den Tag
   vollständiger kennen (dann _messwertErsetzen). Datei und Zeitpunkt des Imports zählen nicht. */
function _messwertSchluessel(e) {
  const h = e.herkunft || {};
  // Mit dem Zeitraum: synchronisiert eine App ihre Historie auf einmal, tragen viele Proben dieselbe Kennung (Gegenlesung Krypto, 09.12.2026).
  if (e.art === 'einzel' && typeof e.kennung === 'string' && e.kennung) return [e.code.system, e.code.code, e.art, 'kennung', e.kennung, e.beginn, e.ende].join('\u0001');
  const kopf = [e.code.system, e.code.code, e.art, e.beginn, e.ende, e.einheit, h.geraet || '', h.app || ''];
  if (e.art === 'tag') return kopf.join('\u0001');
  const wert = Array.isArray(e.komponenten) ? e.komponenten.map((k) => k.code.system + '|' + k.code.code + '=' + k.wert).join(',') : String(e.wert);
  return kopf.concat([wert]).join('\u0001');
}
/* Ein Tageswert aus einem späteren Import ersetzt den vorhandenen nur mit Spur und nur, wenn nichts kleiner wird (Wort der Abstimmung und
   der Gegenlesung Krypto, 09.12.2026): gleicher Schlüssel (also gleiche Quelle), der vorhandene kam selbst aus einer Datei (ein selbst
   eingetragener Wert wird nie ersetzt), beide nennen die Zahl ihrer Einzelwerte und der spätere mindestens so viele, und die Werte
   unterscheiden sich. Der frühere Stand geht mit Wert, Statistik und Herkunft samt Datei in `frueher`; die id bleibt; nie zwei Einträge. */
function _messwertErsetzbar(alt, neu) {
  if (!alt || !neu || alt.art !== 'tag' || neu.art !== 'tag' || !_messwertQuelle(alt).datei) return false;
  // Eine gespeicherte Spur, die keine Liste ist, bleibt, wie sie ist: dann wird nicht ersetzt.
  if (alt.frueher != null && !Array.isArray(alt.frueher)) return false;
  const na = neu.statistik && neu.statistik.anzahl, aa = alt.statistik && alt.statistik.anzahl;
  if (typeof na !== 'number' || typeof aa !== 'number' || na < aa) return false;
  return !(alt.wert === neu.wert && JSON.stringify(alt.statistik || {}) === JSON.stringify(neu.statistik || {}));
}
function _messwertErsetzt(alt, neu) {
  const spur = { wert: alt.wert, herkunft: alt.herkunft };
  if (alt.statistik) spur.statistik = alt.statistik;
  const frueher = (Array.isArray(alt.frueher) ? alt.frueher : []).concat([spur]);
  return Object.assign({}, neu, { id: alt.id, frueher });
}
function messwerteAufnehmen(eintraege, d) {
  const ziel = d || data;
  const ergebnis = { neu: 0, schonDa: 0, ersetzt: 0, spurVoll: [], abgewiesen: [], grund: null };
  if (!ziel || typeof ziel !== 'object') { ergebnis.grund = 'messwert-form'; return ergebnis; }
  if (!Array.isArray(ziel.messwerte)) ziel.messwerte = [];
  // Schlüssel → Stelle im Register (ein Wert aus diesem Import: -1; er wird nicht ersetzt, nur einmal genommen).
  const bekannt = new Map();
  ziel.messwerte.forEach((e, i) => { if (e && _messwertCode(e.code)) bekannt.set(_messwertSchluessel(e), i); });
  const neu = [], ersetzen = new Map();
  (Array.isArray(eintraege) ? eintraege : []).forEach((roh, index) => {
    const b = _messwertBereinigt(roh);
    if (b.grund) { ergebnis.abgewiesen.push({ index, grund: b.grund }); return; }
    const s = _messwertSchluessel(b.eintrag);
    if (bekannt.has(s)) {
      const i = bekannt.get(s), alt = i >= 0 ? (ersetzen.get(i) || ziel.messwerte[i]) : null;
      if (alt && _messwertErsetzbar(alt, b.eintrag)) {
        // An der Grenze der Spur wird nicht ersetzt: der bisherige Wert bleibt, nichts fällt aus der Spur (mit Grund in spurVoll).
        if ((Array.isArray(alt.frueher) ? alt.frueher.length : 0) < _MESSWERT_FRUEHER_MAX) { ersetzen.set(i, _messwertErsetzt(alt, b.eintrag)); return; }
        ergebnis.spurVoll.push({ index, grund: 'messwert-spur-voll', id: alt.id });
      }
      ergebnis.schonDa++; return;
    }
    bekannt.set(s, -1);
    neu.push(b.eintrag);
  });
  if (ziel.messwerte.length + neu.length > MESSWERTE_MAX) { ergebnis.grund = 'messwerte-zu-viele'; return ergebnis; }
  for (const [i, e] of ersetzen) ziel.messwerte[i] = e;
  for (const e of neu) ziel.messwerte.push(e);
  ergebnis.neu = neu.length;
  ergebnis.ersetzt = ersetzen.size;
  return ergebnis;
}
/* Posteingang (U-3b, 17.11.2026, U2-ADR-529; Desktop-Dummy D29, D72): Eine Datei auf der Seite „Einlesen“ geht wie bisher in die
   Inhaltserkennung. Was dabei nicht erkannt wird (ein Foto, ein Schreiben ohne lesbare Angaben), ging bisher mit einer Meldung verloren;
   es bleibt jetzt unter „Erkannt“ liegen, bis die Person es zuordnet. Kommen mehrere Dateien auf einmal, wartet jede dort: eine Vorschau je
   Datei hintereinander hätte die Person durch Fenster geschoben, die sie nicht bestellt hat. Die Datei liegt inline im Depot wie in der
   Mappe und wird mit ihm verschlüsselt. Probe: tests/u3b-posteingang.test.js. */
function posteingangListe() {
  return (data && Array.isArray(data.posteingang)) ? data.posteingang : [];
}
function posteingangEintrag(id) {
  return posteingangListe().find((e) => e && e.id === id) || null;
}
function posteingangAufnehmen(p) {
  if (!data) throw new Error('posteingang-ohne-depot');
  if (!Array.isArray(data.posteingang)) data.posteingang = [];
  const q = p || {};
  const groesse = Number(q.groesse) || 0;
  if (depotGroesseBytes() + groesse > MAPPE_GESAMT_HARTE_GRENZE_BYTES) { const e = new Error('posteingang-depot-zu-gross'); e.vdDepotZuGross = true; throw e; }
  const id = uuidV4();
  data.posteingang.push({ id, dateiname: String(q.dateiname || ''), mime: String(q.mime || ''), groesse, inhalt: String(q.inhalt || ''),
    eingelesenAm: new Date().toISOString(), quelle: String(q.quelle || 'einlesen') });
  return id;
}
function posteingangEntfernen(id) {
  if (!data || !Array.isArray(data.posteingang)) return false;
  const vorher = data.posteingang.length;
  data.posteingang = data.posteingang.filter((e) => !e || e.id !== id);
  return data.posteingang.length < vorher;
}
/* Ein PDF oder ein Bild wird eine Unterlage in der Mappe; alles andere geht beim Übernehmen in die Inhaltserkennung. */
function posteingangIstUnterlage(e) {
  return !!e && (/^image\//.test(String(e.mime || '')) || e.mime === 'application/pdf');
}
/* POSTEINGANG-WOERTER (Produktentscheidung 23.11.2026, Abweichung vom Dummy D72): „Übernehmen“ heißt Angaben in Felder und steht nur, wo der Kern den
   Inhalt der Datei liest (dieselbe Erkennung wie beim Einlesen einer Datei). Gemerkt je Eintrag, weil die Seite oft neu zeichnet.
   Probe: tests/u3b-posteingang.test.js [U-3b·Wörter]. */
const _posteingangLesbarMerk = new Map();
function posteingangInhaltLesbar(e) {
  if (!e || posteingangIstUnterlage(e)) return false;
  const schl = String(e.id || '') + ':' + String(e.groesse || 0);
  if (_posteingangLesbarMerk.has(schl)) return _posteingangLesbarMerk.get(schl);
  let ja = false;
  try {
    const roh = String(e.inhalt || '');
    const k = roh.indexOf(',');
    const text = new TextDecoder().decode(k >= 0 ? base64ToBytes(roh.slice(k + 1)) : new Uint8Array(0));
    ja = !!importFormatErkennen(_importEingabeAufteilen(text).text, null);
  } catch (_) { ja = false; }
  _posteingangLesbarMerk.set(schl, ja);
  return ja;
}
async function _posteingangAusDatei(datei, rohBytes) {
  let bytes = rohBytes;
  // Wie die Mappe (Mappe M1): keine Grenze je Datei, nur der freie Platz im Depot. Was nicht passt, wird abgewiesen, bevor es
  // eingelesen wird (derselbe Fehler wie in posteingangAufnehmen).
  if (!bytes && datei && datei.size > mappeFreierPlatzBytes()) { const e = new Error('posteingang-depot-zu-gross'); e.vdDepotZuGross = true; throw e; }
  if (!bytes) bytes = new Uint8Array(await datei.arrayBuffer());
  let mime = _istPdfBytes(bytes) ? 'application/pdf' : String((datei && datei.type) || 'application/octet-stream');
  let inhalt = _bytesZuDataUrl(bytes, mime);
  if (/^image\//.test(mime)) { const v = await bildVerkleinern(inhalt, mime); inhalt = v.inhalt; mime = v.mime || mime; }
  return posteingangAufnehmen({ dateiname: (datei && datei.name) || '', mime, groesse: dataUrlGroesse(inhalt), inhalt, quelle: 'einlesen' });
}
// Der Satz kommt aus dem Anzeige-Modell der Art „mappe-datei“, wie an jeder Stelle, die eine Datei für die Ablage abweist
// (tests/import-anzeige-satz-unveraendert.test.js); die Stelle wählt ihn nicht selbst.
function _posteingangFehlerZeigen(e) {
  const grund = (e && e.vdDepotZuGross) ? 'depot-zu-gross' : ((e && e.vdMappeZuGross) ? 'datei-zu-gross' : 'mappe-fehler');
  ui.toast(importAnzeigeText(importAnzeigeModell('mappe-datei', { ok: false, grund })), 'fehler');
}
/* POSTEINGANG-HINWEIS-NUR-WOANDERS (Produktentscheidung 23.11.2026): auf der Seite Einlesen sagt die Überschrift „Eingelesene Dateien“
   mit der Marke „n zuzuordnen“ schon, dass Dateien warten; dort deckte der Hinweis am Handy den Knopf „Als Dokument ablegen“ ab.
   Er erscheint darum nur, wenn die Person woanders ist. */
function _aufEinlesenSeite(docArg) {
  const d = docArg || (typeof document !== 'undefined' ? document : null);
  const inhalt = d && typeof d.getElementById === 'function' ? d.getElementById('content') : null;
  return !!(inhalt && inhalt.querySelector('[data-ansicht="einlesen"]'));
}
function _posteingangHinweisZeigen(text, docArg) {
  if (_aufEinlesenSeite(docArg)) return false;
  ui.toast(text, 'info');
  return true;
}
async function einlesenDateienAnnehmen(liste) {
  const dateien = Array.from(liste || []).filter(Boolean);
  if (!dateien.length) return;
  if (dateien.length === 1) { await importAutoDatei(dateien[0], null, () => {}, { posteingang: true }); return; }
  let neu = 0;
  for (const f of dateien) {
    try { await _posteingangAusDatei(f, null); neu++; } catch (e) { _posteingangFehlerZeigen(e); }
  }
  if (!neu) return;
  markiereUngespeichert(neu);
  _posteingangHinweisZeigen(STRINGS.posteingangAufgenommen);
  if (typeof renderContent === 'function') renderContent();
}
/* „Eingelesene Dateien“ auf der Seite Einlesen (D72; Überschrift und Wörter seit 23.11.2026 nach POSTEINGANG-WOERTER): je wartende Datei
   eine Zeile mit Name, Art und Tag, dazu „Als Dokument ablegen“ (Mappe mit Bereich), „Übernehmen“ (nur bei lesbarem Inhalt) und „Entfernen“. Die Marke zählt, was noch zuzuordnen ist. */
function _einlesenPosteingangHTML() {
  const liste = posteingangListe();
  if (!liste.length) return '';
  const esc = escapeHTML;
  let h = '<section class="uebersicht-abschnitt" data-einlesen-posteingang="1"><div class="uebersicht-kopf"><h2>' + esc(STRINGS.einlesenErkanntTitel) + '</h2>' +
    '<span class="uebersicht-marke warten" data-posteingang-marke="1">' + esc(STRINGS.einlesenZuzuordnen.replace('{anzahl}', String(liste.length))) + '</span></div>' +
    '<div class="uebersicht-karte">';
  for (const e of liste) {
    const leise = [e.dateiname ? String(e.dateiname) : '', e.groesse ? groesseLesbar(e.groesse) : '',
      e.eingelesenAm ? STRINGS.posteingangEingelesenAm.replace('{datum}', datumKurz(e.eingelesenAm)) : ''].filter(Boolean).join(' · ');
    const titel = String(e.dateiname || '').replace(/\.[A-Za-z0-9]{1,5}$/, '') || STRINGS.posteingangOhneName;
    const unterlage = posteingangIstUnterlage(e);
    const lesbar = !unterlage && posteingangInhaltLesbar(e);
    h += '<div class="uebersicht-zeile" data-posteingang-eintrag="' + escapeAttr(String(e.id || '')) + '"><div class="uebersicht-zeile-text"><b>' + esc(titel) + '</b>' +
      '<div class="uebersicht-leise">' + esc(leise) + '</div></div>' +
      '<button type="button" class="btn-text" data-posteingang-entfernen="' + escapeAttr(String(e.id || '')) + '">' + esc(STRINGS.posteingangEntfernen) + '</button>' +
      // POSTEINGANG-SACKGASSE (23.11.2026): eine Datei, die der Kern nicht liest (etwa eine Notiz als Text), hatte nur „Entfernen“ als
      // Ausweg. Jede Datei trägt darum „Als Dokument ablegen“; „Übernehmen“ (Angaben in Felder) nur, wo der Kern den Inhalt liest
      // (POSTEINGANG-WOERTER). Probe: tests/u3b-posteingang.test.js.
      (unterlage ? '' : (lesbar ? '<button type="button" class="btn btn-sek btn-klein" data-posteingang-unterlage="' : '<button type="button" class="btn btn-klein" data-posteingang-unterlage="') + escapeAttr(String(e.id || '')) + '">' + esc(STRINGS.posteingangAlsUnterlage) + '</button>') +
      (unterlage || lesbar ? '<button type="button" class="btn btn-klein" data-posteingang-uebernehmen="' + escapeAttr(String(e.id || '')) + '">' +
        esc(unterlage ? STRINGS.posteingangAlsUnterlage : STRINGS.posteingangUebernehmen) + '</button>' : '') + '</div>';
  }
  h += '</div></section>';
  return h;
}
function posteingangUebernehmen(id, opt) {
  const e = posteingangEintrag(id);
  if (!e) return;
  const fertig = () => {
    if (posteingangEntfernen(id)) markiereUngespeichert(1);
    if (typeof renderContent === 'function') renderContent();
  };
  if (posteingangIstUnterlage(e) || (opt && opt.alsUnterlage)) {
    // POSTEINGANG-ABLEGEN-RUECKMELDUNG (23.11.2026): nach „Ablegen“ derselbe Sprung wie beim PDF (_pdfAblegenAnbieten ohne Bereich →
    // flowMappeMetadaten → oeffneMappe): die Person sieht die Datei in der Mappe statt einer leeren Seite Einlesen.
    // Probe: tests/u3b-posteingang.test.js [U-3b·Rückmeldung].
    flowMappeMetadaten({ beschriftung: String(e.dateiname || '').replace(/\.[A-Za-z0-9]{1,5}$/, ''), dateiname: e.dateiname, mime: e.mime,
      groesse: e.groesse, inhalt: e.inhalt }, null, () => {
      if (posteingangEntfernen(id)) markiereUngespeichert(1);
      oeffneMappe();
    });
    return;
  }
  const komma = String(e.inhalt || '').indexOf(',');
  const bytes = komma >= 0 ? base64ToBytes(String(e.inhalt).slice(komma + 1)) : new Uint8Array(0);
  const datei = new File([bytes], String(e.dateiname || _dateinameWort('dateinameErsatzDatei')), { type: e.mime || 'application/octet-stream' });
  importAutoDatei(datei, null, () => {}, { nachUebernahme: fertig });
}
function flowPosteingangEntfernen(id) {
  const e = posteingangEintrag(id);
  if (!e) return;
  rueckfrageUnumkehrbar({
    titel: STRINGS.posteingangEntfernenTitel,
    koerperHTML: '<p>' + escapeHTML(STRINGS.posteingangEntfernenText.replace('{datei}', String(e.dateiname || STRINGS.posteingangOhneName))) + '</p>',
    bestaetigenLabel: STRINGS.posteingangEntfernen,
    onBestaetigen: (zu) => {
      zu();
      if (posteingangEntfernen(id)) markiereUngespeichert(1);
      if (typeof renderContent === 'function') renderContent();
    },
  });
}
function renderEinlesen() {
  const c = document.getElementById('content');
  if (!c) return;
  const esc = escapeHTML;
  const ziehen = '<strong>' + esc(STRINGS.einlesenAblageZiehen) + '</strong>';
  const knopf = '<button type="button" class="btn btn-sek" id="einlesen-waehlen" data-einlesen-waehlen="1">' + esc(STRINGS.einlesenDateienWaehlen) + '</button>';
  c.innerHTML = '<div class="content-narrow einlesen-seite" data-ansicht="einlesen">' +
    '<div class="bereich-kopf"><h1>' + esc(STRINGS.einlesenSeiteTitel) + '</h1></div>' +
    textElement('p', 'class="sektor-intro"', STRINGS.einlesenSeiteUnter) +
    '<div class="einlesen-ablage" id="einlesen-ablage"><p>' + satzMit(esc(STRINGS.einlesenAblageSatz), { ziehen, knopf }) + '</p>' +
    '<p class="einst-hint">' + esc(STRINGS.einlesenFormate) + '</p></div>' +
    // Freigabe-Link einer Stelle (L6): eine eigene Zeile neben „Dateien auswählen“, keine Datei, darum nicht in der Ablagefläche.
    '<p class="einlesen-zeile"><button type="button" class="btn btn-sek" id="einlesen-freigabe-link" data-iz-link-pickup="1">' + esc(_linkText('empfangTitel')) + '</button></p>';
  // U-3b (D72): „Erkannt“ mit den wartenden Dateien unter der Ablage; die Teile werden gefügt, damit kein Bauer-Ausdruck vor dem Schluss-Tag steht.
  c.innerHTML = [c.innerHTML, _einlesenPosteingangHTML(), '</div>'].join('');
  c.querySelectorAll('[data-posteingang-uebernehmen]').forEach((b) => { b.onclick = () => posteingangUebernehmen(b.getAttribute('data-posteingang-uebernehmen')); });
  c.querySelectorAll('[data-posteingang-unterlage]').forEach((b) => { b.onclick = () => posteingangUebernehmen(b.getAttribute('data-posteingang-unterlage'), { alsUnterlage: true }); });
  c.querySelectorAll('[data-posteingang-entfernen]').forEach((b) => { b.onclick = () => flowPosteingangEntfernen(b.getAttribute('data-posteingang-entfernen')); });
  const verdrahteEintritt = (id, handler) => { const el = document.getElementById(id); if (el) el.onclick = () => handler(); };
  verdrahteEintritt('einlesen-waehlen', () => einlesenDateiWaehlen());
  verdrahteEintritt('einlesen-freigabe-link', () => flowLinkReceive(''));
  const ablage = document.getElementById('einlesen-ablage');
  if (ablage && ablage.addEventListener) {
    ablage.addEventListener('dragover', (e) => { e.preventDefault(); ablage.classList.add('ueber'); });
    ablage.addEventListener('dragleave', () => ablage.classList.remove('ueber'));
    ablage.addEventListener('drop', (e) => {
      e.preventDefault();
      ablage.classList.remove('ueber');
      const g = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
      const f = g[0];
      if (g.length > 1) einlesenDateienAnnehmen(g);   // mehrere: alle in den Posteingang (U-3b)
      else if (f) einlesenDateiWaehlen(f);             // eine: derselbe Weg wie der Knopf „Datei wählen“ (b16-033)
    });
  }
}
function oeffneEinlesen() {
  if (imVorfuehrung()) { vorfuehrungSperreMelden(); return; }   // Vorführung: kein Übergang
  leaveQuickViewIfOpen();
  bearbeitungSpeichern();
  aktiveAnsicht = 'einlesen';
  renderSidebar();
  renderContent(true);
}

// Zentrale Tür (Hauptnavigation) — BEREICH-NEUTRAL (U2-ADR-056). Fragt „Wohin einlesen?", statt fix
// nach Gesundheit zu routen. Angeboten werden die Bereiche mit EIGENEM (kategorie:'sektor') Einlese-
// Format als Ziele — dort ist „in diesen Bereich" ehrlich — plus „Automatisch am Inhalt erkennen",
// das alles Übrige abdeckt (json-Sicherung, b16-Migration, geprüftes Provider-Dokument): die
// Inhalts-Erkennung routet jedes Format über seine eigene f.sektor-Zuordnung, ohne Bereichs-Vorwahl.
function flowEinlesenZentral() {
  const zielSektoren = bereicheAlle().filter(s => alleImportFormate().some(f => f.kategorie === 'sektor' && f.sektor === s.id));   // Etappe 2g: nur Bereiche, die dieses Depot führt
  let koerper = '<p class="einst-hint">' + escapeHTML(STRINGS.einlesenWohinHinweis) + '</p><div class="herausgeben-chooser">';
  // „Ganzes Depot" IMMER zuerst — die Auto-Erkennung ohne Bereichs-Vorwahl (json-Sicherung,
  // Migration, Provider-Dokument). Spiegel zu „Ganzes Depot" in der Herausgeben-Tür (U2-ADR-058, 4a §4).
  koerper += '<button type="button" class="btn btn-sek" data-iz-ganzes="1">' +
    svgIcon(ICONS.fileText) + ' ' + escapeHTML(STRINGS.einlesenGanzesDepot) + '</button>';
  // B16-Migration (Bestandsnutzerin der alten Beta-App): eigener, benannter Knopf statt nur über
  // die Inhaltserkennung erreichbar. Das Format mit der Rolle „earlier-app“ trägt fachpfad:true und ist darum bewusst aus
  // JEDEM Bereichs-Chooser gefiltert (U2-ADR-059) — hier an der einen zentralen, bereich-neutralen
  // Tür ist der richtige (und einzige) Ort dafür, direkt hinter „Ganzes Depot". Ruft denselben
  // Parser/Vorschau-Weg wie die Auto-Erkennung, nur benannt statt versteckt (
  // „B16-Migrationsassistent — Erhebung + Vorschlag", 30.08.2026).
  const earlierApp = importFormatWithRole('earlier-app');
  if (earlierApp) koerper += '<button type="button" class="btn btn-sek" data-iz-beta="1">' +
    svgIcon(ICONS.fileText) + ' ' + escapeHTML(earlierApp.label) + '</button>';
  for (const s of zielSektoren) {
    koerper += '<button type="button" class="btn btn-sek" data-iz-sektor="' + escapeHTML(s.id) + '">' +
      icon(s.icon, 'iconButton') + ' ' + escapeHTML(s.label) + '</button>';
  }
  // L6 (02.11.2026, Nachtrag U2-ADR-183): einen fremden Freigabe-Link hier einlesen. Die Abhol-Seite holt nur das Chiffrat,
  // der Kern entschlüsselt (flowLinkReceive). Ersetzt den Wegweiser „erst abholen und speichern, dann einlesen“ (SHL C);
  // der Weg über die gespeicherte Datei steht im Dialog als Rückfall.
  koerper += '<button type="button" class="btn btn-sek" data-iz-link-pickup="1">' +
    svgIcon(ICONS.link) + ' ' + escapeHTML(_linkText('empfangTitel')) + '</button>';
  koerper += '</div>';
  ui.modal({
    titel: STRINGS.einlesenWohinTitel,
    koerperHTML: koerper, primaerLabel: STRINGS.btnSchliessen, onPrimaer: (s) => s(), ohneAbbrechen: true,
  });
  const box = document.getElementById('modal-inhalt');
  if (box && box.querySelectorAll) {
    // „Ganzes Depot" → Inhalts-Erkennung OHNE Bereichs-Vorwahl (self-routing über die Format-Zuordnung).
    const gz = box.querySelector ? box.querySelector('[data-iz-ganzes]') : null;
    if (gz) gz.onclick = () => flowImportAuto();
    const se = box.querySelector ? box.querySelector('[data-iz-link-pickup]') : null;
    if (se) se.onclick = () => flowLinkReceive('');
    // B16-Migration → direkt der bestehende Datei-Wahl/Vorschau-Weg für dieses eine Format,
    // nicht die generische Inhaltserkennung (die träfe zufällig dasselbe Format, aber unbenannt).
    const beta = box.querySelector ? box.querySelector('[data-iz-beta]') : null;
    if (beta && earlierApp) beta.onclick = () => flowImportDatei(earlierApp.id);
    // Bereich gewählt → dessen Einlese-Chooser (Formate + Auto) öffnen (überschreibt denselben Modal-Körper).
    box.querySelectorAll('[data-iz-sektor]').forEach(b => { b.onclick = () => flowEinlesen(b.getAttribute('data-iz-sektor')); });
  }
}
