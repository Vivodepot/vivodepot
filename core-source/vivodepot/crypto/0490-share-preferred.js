
/* ── Zentrale Datei-Ausgabe (Transport-/Ausgabe-Schicht, KEINE Krypto) ───────────
   Gibt einen fertigen Blob an die Person aus. Auf dem Handy — besonders als installierte
   Web-App (Home-Bildschirm/Standalone) — scheitert das klassische `<a download>` auf iOS
   oft lautlos: die Datei landet nirgends Auffindbarem. Darum nutzen wir, wenn der Browser
   das Teilen von DATEIEN beherrscht (navigator.canShare({files})), die Web Share API: die
   Person bekommt das System-Teilen-Blatt und wählt „In Dateien sichern" / AirDrop o. Ä.
   Sonst (Desktop) der bewährte Download-Pfad. Rückgabe sagt dem Aufrufer, welcher Weg lief,
   damit der Bestätigungstext stimmt:
     'geteilt'     — über das Teilen-Blatt ausgegeben (Ziel wählt die Person)
     'abgebrochen' — Teilen-Blatt vom Nutzer abgebrochen (KEINE Datei abgelegt → kein „gespeichert")
     'download'    — klassischer Browser-Download (Desktop)
   Inhalt/Verschlüsselung bleiben unberührt — hier wird nur transportiert. */

// Wann das System-Teilen-Blatt (Web Share) statt des klassischen Downloads? NUR wo `<a download>`
// unzuverlässig ist: installierte Web-App (Standalone) ODER Touch-Primär-Gerät (iOS/Android,
// `pointer: coarse`). Grund (U2-ADR-061): Desktop-WebKit (Safari, DuckDuckGo) meldet
// `canShare({files})=true`, aber sein Teilen-Blatt kennt KEIN „In Dateien sichern" — dort blieb
// die Datei unspeicherbar hängen. Default (Desktop / headless) = false → Download-Pfad. Stil wie
// istStandaloneWebApp(): liest window.matchMedia (nicht bare), wirft nie.
function _teilenBevorzugt() {
  try {
    if (istStandaloneWebApp()) return true;
    if (typeof window !== 'undefined' && window.matchMedia &&
        window.matchMedia('(pointer: coarse)').matches) return true;
  } catch (e) { /* ignorieren → Download-Pfad */ }
  return false;
}

/* Aktive Inhalte in einer Ausgabe (16.10.2026, Befund AUSGABE-AKTIVE-INHALTE-UNGEPRUEFT). Eine reine Prüfung der Bytes, kein
   PDF-Parser: der Typ aus den ersten Bytes gegen den erklärten Typ, in einem PDF die Namen, mit denen es beim Öffnen etwas
   ausführt (auch #xx-maskiert, `/J#61vaScript`), in einem SVG Skripte. `/OpenAction` und `/AA` sind nur aktiv, wenn ihr Wert eine
   Aktion ist; ein Ziel-Array ist erlaubt (jsPDF schreibt `/OpenAction [3 0 R /FitH null]` in jede Datei). Ein Verweis wird
   aufgelöst; geht das nicht, oder trägt die Datei Objekt-Ströme oder eine Verschlüsselung, ist sie „nicht prüfbar“, und das ist
   kein Fund (in fremden Briefen häufig; der Hinweis erscheint nur bei einem echten Fund). */
/* Die Schutzliste (Name im PDF → Art des Fundes) steht im Format-Modul (format-angaben, `pdf.immerAktiv`). Der Kern kennt keinen ihrer
   Namen; er kennt nur, was der Bau in PDF_SCHUTZLISTE_SOLL einsetzt: Anzahl und Prüfsumme (CRC-32) der vollständigen Liste. Fehlt die Liste
   oder die Vorgabe, ist sie leer, fehlt ein Eintrag oder ist einer verändert, gilt JEDES PDF als aktiv, nie umgekehrt. Die Prüfsumme findet
   Beschädigung und Lücken; gegen ein absichtlich anderes Modul steht der Vergleich beim Bauen (_pdfSchutzlisteAufText). */
const PDF_SCHUTZLISTE_SOLL = null;
/* Gemerkt wird nur die vollständige Liste. Bei einem Aufruf während des Ladens stehen die Module noch nicht; ein gemerktes Fehlen ließe jedes
   PDF bis zum Neuladen als aktiv gelten. */
let _pdfSchutzlisteGelesen = null;
function pdfSchutzliste() {
  if (!_pdfSchutzlisteGelesen) {
    let liste = null;
    try { liste = formatAngaben('pdf').immerAktiv; } catch (_) { /* nicht lesbar: wie fehlend */ }
    _pdfSchutzlisteGelesen = _pdfSchutzlistePruefen(liste, PDF_SCHUTZLISTE_SOLL);
  }
  return _pdfSchutzlisteGelesen;
}
function _pdfSchutzlistePruefen(liste, soll) {
  try {
    if (!liste || typeof liste !== 'object' || Array.isArray(liste) || !soll || !(soll.anzahl > 0)) return null;
    const paare = Object.keys(liste).sort().map((name) => [name, liste[name]]);
    if (paare.length !== soll.anzahl || paare.some(([, art]) => typeof art !== 'string' || !art)) return null;
    if (_crc32(new TextEncoder().encode(paare.map((p) => p.join('=')).join('\n'))) !== soll.pruefsumme) return null;
    return new Map(paare);
  } catch (_) { return null; }   // nicht lesbar heißt nicht vollständig
}
const _PDF_HARMLOSE_AKTION = { GoTo: 1, URI: 1, Named: 1 };   // GoToR (Sprung in eine andere Datei) ist nicht dabei
const _PDF_NICHT_PRUEFBAR = { ObjStm: 1, Encrypt: 1 };
const _MIME_ZU_TYP = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
function _pdfName(n) { return n.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); }
/* Nur die Struktur zählt: Datenströme und Text-Literale `( … )` werden vor der Suche geleert. Sonst machte ein Text, den die Person
   selbst schreibt („/JavaScript“ in einer Notiz), ihr eigenes PDF unausgebbar. */
function _pdfNurStruktur(text) {
  const ohneStroeme = text.replace(/\bstream\r?\n[\s\S]*?\bendstream\b/g, '');
  let raus = '', tiefe = 0;
  for (let i = 0; i < ohneStroeme.length; i++) {
    const c = ohneStroeme[i];
    if (tiefe === 0) { if (c === '(') { tiefe = 1; raus += '('; } else raus += c; continue; }
    if (c === '\\') { i++; continue; }
    if (c === '(') tiefe++;
    else if (c === ')') { tiefe--; if (tiefe === 0) raus += ')'; }
  }
  return raus;
}
function _pdfAktionAusWert(text, ab) {
  const rest = text.slice(ab).replace(/^\s+/, '');
  if (rest[0] === '[') return 'harmlos';
  let wert = rest;
  const verweis = /^(\d+)\s+(\d+)\s+R\b/.exec(rest);
  if (verweis) {
    const o = new RegExp('(^|[^0-9])' + verweis[1] + '\\s+' + verweis[2] + '\\s+obj\\b').exec(text);
    if (!o) return 'unbekannt';
    wert = text.slice(o.index + o[0].length).replace(/^\s+/, '');
    if (wert[0] === '[') return 'harmlos';
  }
  if (wert.slice(0, 2) !== '<<') return 'unbekannt';
  const s = /\/S\s*\/([A-Za-z0-9#]+)/.exec(wert.slice(0, 600));
  if (!s) return 'unbekannt';
  return _PDF_HARMLOSE_AKTION[_pdfName(s[1])] ? 'harmlos' : 'aktiv';
}
/* Ein Tag mit Ereignis-Attribut (on…=), linear über den Text: Kommentare werden übersprungen, Anführungszeichen gelten nur innerhalb
   eines Tags, und ihr Inhalt zählt nicht. So beendet ein „>“ im Wert die Suche nicht (title="a>b"), und ein einzelnes Anführungszeichen
   im Fließtext leert keinen Handler weiter hinten (Gegenlesung 16.10.2026, zwei Umgehungen). */
/* Die eigentliche Prüfung eines SVG (Entscheidung 16.10.2026: die Klasse schließen, nicht den Einzelfall): mit dem Parser des
   Browsers die Elemente und Attribute durchgehen. Ein Skript-Element (auch in foreignObject), ein Ereignis-Attribut on… und ein
   href mit javascript: sind ein Fund. null heißt: kein Parser vorhanden (Test-Harness) oder die Datei ist kein wohlgeformtes SVG;
   dann gilt der Tag-Durchgang unten als Rückfall. */
function _svgAktivDom(text) {
  if (typeof DOMParser !== 'function') return null;
  let doc;
  /* parseFromString wirft bei einem SVG nicht, es meldet Fehler als parsererror. Werfen tut es seit U2-ADR-470 (
     17.10.2026) die Vertrauensregel (Trusted Types), wenn der Text einen ausführbaren Anteil trägt (Skript, on…, javascript:,
     meta/link/base …). Das ist ein Fund, kein Rückfall: mit null fiele die Prüfung auf die Textsuche zurück, die sich umgehen
     lässt — ein eingeschmuggeltes <meta> hätte dann die Parser-Prüfung abgeschaltet. */
  try { doc = new DOMParser().parseFromString(text, 'image/svg+xml'); } catch (_) { return true; }
  if (!doc || !doc.documentElement || doc.getElementsByTagName('parsererror').length) return null;
  for (const el of Array.from(doc.getElementsByTagName('*'))) {
    if (String(el.localName).toLowerCase() === 'script') return true;
    for (const at of Array.from(el.attributes || [])) {
      if (/^on/i.test(at.localName)) return true;
      if (/href$/i.test(at.localName) && /^\s*javascript:/i.test(at.value)) return true;
    }
  }
  return false;
}
function _svgTagMitEreignis(text) {
  let i = 0;
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt < 0) return false;
    // Kommentar, CDATA und Verarbeitungsanweisung werden übersprungen; fehlt ihr Ende, zählt das vorsichtshalber als Fund.
    const ueber = text.startsWith('<!--', lt) ? '-->' : (text.startsWith('<![CDATA[', lt) ? ']]>' : (text.startsWith('<?', lt) ? '?>' : null));
    if (ueber) { const e = text.indexOf(ueber, lt + 2); if (e < 0) return true; i = e + ueber.length; continue; }
    let tag = '', zeichen = null, j = lt + 1;
    for (; j < text.length; j++) {
      const c = text[j];
      if (zeichen) { if (c === zeichen) zeichen = null; continue; }
      if (c === '"' || c === "'") { zeichen = c; tag += '_'; continue; }
      if (c === '>') break;
      tag += c;
    }
    if (/\son[a-z]+\s*=/i.test(tag)) return true;
    i = j + 1;
  }
  return false;
}
function ausgabeInhaltPruefen(bytes, erklaerterTyp) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const zeichen = (von, bis) => String.fromCharCode.apply(null, Array.prototype.slice.call(b.subarray(von, bis)));
  let typ = 'unbekannt';
  if (zeichen(0, 5) === '%PDF-') typ = 'pdf';
  else if (b[0] === 0x89 && zeichen(1, 4) === 'PNG') typ = 'png';
  else if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) typ = 'jpeg';
  else if (zeichen(0, 4) === 'GIF8') typ = 'gif';
  else if (zeichen(0, 4) === 'RIFF' && zeichen(8, 12) === 'WEBP') typ = 'webp';
  else if (b[0] === 0x50 && b[1] === 0x4B) typ = 'zip';
  else if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg\b/i.test(zeichen(b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF ? 3 : 0, 2051))) typ = 'svg';   // eine BOM an den ersten drei Bytes zählt nicht
  const erwartet = _MIME_ZU_TYP[String(erklaerterTyp || '').toLowerCase()] || null;
  const typPasst = !erwartet || erwartet === typ;
  const aktiv = new Set();
  let pruefbar = true;
  if (typ === 'pdf') {
    const schutz = pdfSchutzliste();
    if (!schutz) aktiv.add('schutzliste');   // ohne vollständige Liste ist kein PDF als harmlos erkennbar
    const text = _pdfNurStruktur(new TextDecoder('latin1').decode(b));
    for (const m of text.matchAll(/\/([A-Za-z0-9#]+)/g)) {
      const name = _pdfName(m[1]);
      if (schutz && schutz.has(name)) aktiv.add(schutz.get(name));
      else if (name === 'OpenAction' || name === 'AA') {
        const urteil = _pdfAktionAusWert(text, m.index + m[0].length);
        if (urteil === 'aktiv') aktiv.add('aktion');
        else if (urteil === 'unbekannt') pruefbar = false;
      } else if (_PDF_NICHT_PRUEFBAR[name]) pruefbar = false;
    }
  } else if (typ === 'svg') {
    const text = new TextDecoder('utf-8').decode(b);
    // on…= nur in einem Tag (Fließtext in <text> zählt nicht); <foreignObject> allein ist kein Skript.
    const dom = _svgAktivDom(text);
    if (dom === true) aktiv.add('svgSkript');
    else if (dom === null && (/<script\b/i.test(text) || _svgTagMitEreignis(text) || /javascript:/i.test(text))) aktiv.add('svgSkript');
  }
  if (!typPasst) aktiv.add('typ');
  return { typ, typPasst, aktiv: [...aktiv], pruefbar };
}
/* Eigene PDFs, fail closed (Entscheidung 16.10.2026): jede erzeugte PDF geht über diese Stelle statt über `doc.output('blob')`.
   Ein aktiver Inhalt darf nie entstehen; entsteht er doch, ist das ein Fehler mit klarer Meldung, die Datei geht nicht hinaus.
   Ein Wächter in der Suite hält, dass keine rohe PDF-Ausgabe im Anwendungsteil steht. */
function pdfBlobGeprueft(doc) {
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  const r = ausgabeInhaltPruefen(bytes, 'application/pdf');
  if (r.aktiv.length) {
    // Die Aufrufer fangen nicht; ohne diese Meldung bliebe der Abbruch für die Person unsichtbar.
    try { if (typeof ui !== 'undefined' && ui && ui.toast) ui.toast(STRINGS.pdfAusgabeAktivFehler, 'fehler'); } catch (_) { /* Meldung ist Zugabe, der Abbruch nicht */ }
    throw new Error(STRINGS.pdfAusgabeAktivFehler + '\n' + r.aktiv.join(','));
  }
  return new Blob([bytes], { type: 'application/pdf' });
}

async function dateiAusgeben(blob, dateiname, mime, opt = {}) {
  // Vorschau-Gate: jeder Datei-Export (Depot-Speichern, Format-/PDF-/DOCX-/Blackbox-Export)
  // läuft hier zusammen. Im passwortlosen Umsehen darf nichts still „heraus" — stattdessen
  // führen wir zum „Jetzt Depot anlegen"-Schritt (mit Übernahme der Eingaben). Sentinel
  // 'vorschau' signalisiert den Aufrufern: keine Erfolgsmeldung zeigen.
  // Vorführung: ansehen ja, herunterladen nein — VOR dem Vorschau-Gate, das zum Passwort führte.
  // Gewartet wird auf den Dialog (06.10.2026): die Station 'ausgabe' setzt ihre Notiz erst, wenn er steht.
  if (imVorfuehrung()) { await _vorfuehrungAusgabeZeigen(blob, dateiname); return 'vorschau'; }
  if (imVorschau()) { flowDepotAnlegen(); return 'vorschau'; }   // Umschau: kein Schreibrecht, Ausgabe heißt Depot anlegen (06.10.2026)
  const typ = mime || (blob && blob.type) || 'application/octet-stream';
  // 0) Nativer Tauri-Wrapper (Prototyp, Auftrag Krisenvorsorge Zug 0e, 24.08.2026): NUR wenn
  //    window.__TAURI__ existiert (Web-Version bleibt unverändert — kein FSA/Share/Download-Pfad
  //    berührt). Save-Dialog fragt den Zielpfad, fs.writeFile schreibt binär (Blob → Bytes).
  //    Abbruch im Dialog (pfad === null) fällt auf 'abgebrochen' wie die anderen Wege.
  if (typeof window !== 'undefined' && window.__TAURI__) {
    try {
      const pfad = await window.__TAURI__.dialog.save({ defaultPath: dateiname });
      if (!pfad) return 'abgebrochen';
      const bytes = new Uint8Array(await blob.arrayBuffer());
      await window.__TAURI__.fs.writeFile(pfad, bytes);
      return 'nativ';
    } catch (e) { /* auf den Web-Pfad zurückfallen, falls der native Weg scheitert */ }
  }
  // 1) Web Share mit Dateien — NUR auf Touch/Standalone (iOS Safari, installierte Web-App, Android).
  //    Desktop-WebKit (Safari/DuckDuckGo) hat canShare({files})=true, aber kein „In Dateien sichern"
  //    im Teilen-Blatt → dort greift _teilenBevorzugt()=false und der Download-Pfad unten (U2-ADR-061).
  try {
    // `teilen: true` (U-7 „Aufs Handy“): die Person will die Datei aufs Telefon schicken — das Teilen-Blatt auch am Rechner, wo es geht.
    if (typeof navigator !== 'undefined' && navigator.canShare && typeof File === 'function' && ((opt && opt.teilen === true) || _teilenBevorzugt())) {
      const datei = new File([blob], dateiname, { type: typ });
      if (navigator.canShare({ files: [datei] })) {
        try {
          await navigator.share({ files: [datei], title: dateiname });
          return 'geteilt';
        } catch (e) {
          // Nur der ausdrückliche Abbruch zählt als Abbruch; alles andere (z. B. verlorene
          // Nutzer-Aktivierung nach asynchroner Arbeit) fällt sauber auf den Download zurück.
          if (e && e.name === 'AbortError') return 'abgebrochen';
        }
      }
    }
  } catch (e) { /* auf den Download-Pfad zurückfallen */ }
  // 2) Klassischer Download (Desktop / Browser ohne Datei-Teilen).
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = dateiname;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  return 'download';
}

/* ── Stück 3 — Depot-Blob ablegen: Chromium in-place oder geführter Download/Share ──────────
   Depot-SPEZIFISCH (nicht der generische dateiAusgeben, den PDF/JSON-Export nutzen): EINE
   .vivodepot-Datei, in der laufenden Sitzung überschrieben. Chromium: showSaveFilePicker beim
   ersten Mal (aus der Nutzer-Geste des „Jetzt als Datei sichern"-Knopfs), dann createWritable in
   dasselbe Handle. Sonst (iOS/Safari/Firefox): kein in-place möglich → beim ersten Mal Name erfragen
   (neutral, frei wählbar) + ehrlicher Hinweis, danach stabilen Namen wiederverwenden. */
async function _depotBlobSpeichern(blob, target) {
  // Geschrieben wird über das Ziel des Depots, zu dem der Inhalt gehört; die Bindung der Sitzung ändert sich nur, solange es noch offen ist.
  let { handle, name } = target;
  const stillOpen = () => aktuelleDepotUUID === target.depotUUID;
  const bind = () => { if (stillOpen()) { _dateiHandle = handle; _dateiName = name; } };
  let zielverlust = false;   // S11: ein Fehlschlag ist nur dann ein ZIELVERLUST, wenn vorher schon ein Ziel gemerkt war
  /* ERSTE-DATEISICHERUNG-SCHEITERT-STILL (13.10.2026): hat die Nutzerin beim ERSTEN Sichern eine Datei gewählt und
     scheitert das Schreiben dorthin (write/close, etwa bei vollem Speicher), fiel der Weg bisher ohne Ansage auf den
     Download zurück — sie glaubte, an ihrem Ort liege eine Sicherung. Jetzt sagt es eine eigene Ansage, wie S11 beim
     verlorenen Ziel. Ein Picker, der selbst scheitert, hat keine Datei gewählt: dort bleibt der stille Download. */
  let gewaehlteDateiNichtGeschrieben = false;
  if (hatDateiSpeichernPicker()) {
    const hatteSchonEinZiel = !!handle;
    let dateiGewaehlt = hatteSchonEinZiel;
    try {
      if (!handle) {
        handle = await window.showSaveFilePicker({
          suggestedName: name || depotDateiname(),
          types: [{ description: STRINGS.backupFileKind.replace('{name}', () => HERKUNFTSORT_ANGABEN.urheberin.marke), accept: { 'application/octet-stream': ['.vivodepot'] } }],
        });
        name = (handle && handle.name) || name;
        bind();
        dateiGewaehlt = !!handle;
      } else {
        // S11 (Auftrag „Das Stick-Versprechen halten", 09.08.2026) — VORHER prüfen, ob das gemerkte
        // Handle noch trägt, statt es blind zu versuchen und den Fehlschlag erst am Schreiben zu
        // sehen. queryPermission braucht keine Nutzergeste; requestPermission SCHON —
        // _depotBlobSpeichern hängt ausschließlich an echten Klick-Handlern (Sichern-Knopf,
        // Schließen-Dialog-Primärknopf), keine andere aktivierungspflichtige API läuft vorher im
        // selben Klick. Handles ohne Permission-API (ältere Test-Attrappen, ggf. ältere Browser)
        // verhalten sich unverändert: _dateiHandleBerechtigungPruefen liefert dann 'granted'.
        const stand = handle === _refusedFile ? 'denied' : await _dateiHandleBerechtigungPruefen(handle);
        if (stand !== 'granted') { const e = new Error('datei-berechtigung-fehlt'); e.name = '_KeineBerechtigungMehr'; throw e; }
      }
      const schreiber = await handle.createWritable();
      await schreiber.write(blob);
      await schreiber.close();
      if (!hatteSchonEinZiel) setTimeout(() => { if (stillOpen()) _ablageortMerkenAnbieten(handle); }, 0);   // U2-ADR-031 Nachtrag
      return 'datei';                                  // dieselbe Datei in place überschrieben
    } catch (e) {
      if (e && e.name === 'AbortError') return 'abgebrochen';   // Picker abgebrochen → nichts geschrieben
      handle = null; bind();                            // Handle-/Permission-Fehler → Download-Fallback
      // S11: nur ANSAGEN, wenn vorher wirklich ein Ziel bestand — die allererste Sicherung, deren
      // Picker direkt scheitert, verliert nichts (es gab noch kein Ziel), das bleibt der normale,
      // unveränderte Download-Pfad ohne Modal (EINE dateiAusgeben-Aufrufstelle bleibt es, s. u.).
      zielverlust = hatteSchonEinZiel;
      gewaehlteDateiNichtGeschrieben = !hatteSchonEinZiel && dateiGewaehlt;
    }
  }
  // Nicht-FSA ODER FSA-Fehlschlag: stabiler Name (gewählt via UI-Geste über _dateiNameSicherstellen,
  // sonst neutraler Default). KEIN Modal hier für den Normalfall — die Transport-/Datenschicht
  // blockiert NIE auf Nutzer-Interaktion (sonst hängt der Save-Pfad im Test/headless ewig auf
  // einem nie aufgelösten Modal). Die S11-Ansage (Modal) ist eine bewusste Ausnahme NACH dem
  // Schreiben, nicht davor — sie blockiert nichts, sie meldet nur, was schon geschah.
  // Zug 2 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026, S15) — NICHT den (ggf. über die
  // ganze Sitzung gecachten) rohen `_dateiName` wiederverwenden: das erzeugte in Firefox viermal
  // denselben vorgeschlagenen Namen in Folge (Zug 0, gemessen). _dateinameMitUhrzeit() hängt den
  // tatsächlichen Schreibzeitpunkt an, frisch bei JEDEM Aufruf.
  const zielname = _dateinameMitUhrzeit(name || depotDateiname(), new Date());
  const weg = await dateiAusgeben(blob, zielname, 'application/octet-stream');
  if (zielverlust && weg !== 'abgebrochen' && weg !== 'vorschau') { _zielwechselAnsagen(); return 'zielverlust'; }
  if (gewaehlteDateiNichtGeschrieben && weg !== 'abgebrochen' && weg !== 'vorschau') { _schreibfehlerAnsagen(); return 'zielverlust'; }
  return weg;
}

// S11 — prüft, ob ein gemerktes FSA-Handle noch schreibberechtigt ist. Wirft nie.
async function _dateiHandleBerechtigungPruefen(handle) {
  if (!handle || typeof handle.queryPermission !== 'function') return 'granted';
  let stand;
  try { stand = await handle.queryPermission({ mode: 'readwrite' }); } catch (_) { return 'granted'; }
  if (stand === 'granted') return 'granted';
  if (stand === 'prompt' && typeof handle.requestPermission === 'function') {
    try { return await handle.requestPermission({ mode: 'readwrite' }); } catch (_) { return 'denied'; }
  }
  return stand;   // 'denied' (oder ein unbekannter Wert, konservativ als nicht erteilt behandelt)
}

/* ── U2-ADR-031, Nachtrag 01.10.2026 (U2-ADR-463 Teil 3) — den Speicherort merken ─────────────────────────
   Bis hierher galt 1=A: der Handle nur im RAM, nach jedem Neustart der Dateidialog. Neu: in Browsern, die einen
   FileSystemFileHandle behalten und die Freigabe neu erfragen können, darf die Bürgerin den Ort merken lassen —
   NUR mit Zustimmung (ein Knopf im Hinweis nach dem ersten Sichern in eine neue Datei, oder in den Einstellungen),
   sichtbar in den Einstellungen und dort mit einem Klick vergessen. Gemerkt wird je Depot (depotUUID) der Handle mit
   dem Dateinamen; er trägt keinen Pfad und keinen Inhalt. Wer das Gerät benutzt, sieht, dass es eine Depotdatei
   gibt und wie sie heißt — den Inhalt nicht. Ohne Zustimmung bleibt es bei 1=A.
   Eigene Datenbank, getrennt vom internen Stand: Vergessen löscht genau den Ort, nie ein Depot. */
const ABLAGEORT_DB = 'vivodepot-ablageort';
const ABLAGEORT_STORE = 'orte';
let _ablageortAngeboten = false;   // in dieser Sitzung schon angeboten — der Hinweis kommt nicht wieder
let _cryptoHandle = null;          // Handle zur vorbelegten Datei (gemerkter Ort, Doppelklick) — wird nach dem Öffnen das Ziel
function ablageortMerkbar() {
  return hatDateiSpeichernPicker() && typeof indexedDB !== 'undefined' && !!indexedDB
    && typeof FileSystemHandle !== 'undefined' && !!FileSystemHandle.prototype
    && typeof FileSystemHandle.prototype.requestPermission === 'function';
}
function _ablageortDb() {
  return new Promise((ok, fehl) => {
    const r = indexedDB.open(ABLAGEORT_DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(ABLAGEORT_STORE); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fehl(r.error);
  });
}
async function _ablageortTx(modus, fn) {
  const db = await _ablageortDb();
  try {
    return await new Promise((ok, fehl) => {
      const tx = db.transaction(ABLAGEORT_STORE, modus);
      const anfrage = fn(tx.objectStore(ABLAGEORT_STORE));
      tx.oncomplete = () => ok(anfrage ? anfrage.result : undefined);
      tx.onerror = () => fehl(tx.error);
      tx.onabort = () => fehl(tx.error);
    });
  } finally { db.close(); }
}
async function ablageortLesen(depotUUID) {
  if (!depotUUID) return null;
  try { return (await _ablageortTx('readonly', (st) => st.get(depotUUID))) || null; } catch (_) { return null; }
}
async function ablageorteAlle() {
  try { return (await _ablageortTx('readonly', (st) => st.getAll())) || []; } catch (_) { return []; }
}
async function ablageortMerken(depotUUID, handle) {
  if (!depotUUID || !handle) throw new TypeError('depotUUID/handle');
  await _ablageortTx('readwrite', (st) => st.put({ depotUUID, handle, name: handle.name || '', gemerktAm: new Date().toISOString() }, depotUUID));
}
async function ablageortVergessen(depotUUID) {
  if (!depotUUID) return;
  await _ablageortTx('readwrite', (st) => st.delete(depotUUID));
}
// Nach dem ersten Sichern in eine NEUE Datei: einmal je Sitzung ein Hinweis mit Knopf, kein Dialog — ein Dialog
// verdrängte, was gerade offen ist (etwa das Angebot des Wiederherstellungs-Codes nach dem Anlegen).
async function _ablageortMerkenAnbieten(handle) {
  // Die Kennung steht in `aktuelleDepotUUID`; `data` trägt keine.
  if (_ablageortAngeboten || !handle || !data || !aktuelleDepotUUID || !ablageortMerkbar()) return;
  _ablageortAngeboten = true;
  const depotUUID = aktuelleDepotUUID;
  if (await ablageortLesen(depotUUID)) return;   // schon gemerkt: nichts zu fragen
  const zeigen = () => {
    try {
      ui.toast(_ablageortSatz(STRINGS.ablageortAngebot, handle.name), 'info', {
        label: STRINGS.ablageortMerkenKnopf,
        handler: async () => {
          try { await ablageortMerken(depotUUID, handle); ui.toast(STRINGS.ablageortGemerkt, 'ok'); }
          catch (_) { ui.toast(STRINGS.ablageortFehler, 'fehler'); }
        },
      });
    } catch (_) {}
  };
  // Ist gerade ein Dialog offen (nach der ersten Sicherung etwa „So kommen Sie später wieder hinein"), läge der
  // Hinweis hinter ihm und wäre abgelaufen, bevor jemand ihn sieht: er kommt, sobald der Dialog zu ist.
  const host = document.getElementById('modal-rueck');
  if (host && host.classList && host.classList.contains('an') && typeof MutationObserver === 'function') {
    const beobachter = new MutationObserver(() => {
      if (!host.classList.contains('an')) { beobachter.disconnect(); zeigen(); }
    });
    beobachter.observe(host, { attributes: true, attributeFilter: ['class'] });
  } else zeigen();
}
// Nach dem Öffnen aus dem Gerätespeicher: ist für dieses Depot ein Ort gemerkt, sichert die nächste Sicherungskopie
// dorthin, ohne Dateidialog. Die Freigabe fragt der Browser erst beim Sichern (Klick), s. _dateiHandleBerechtigungPruefen.
async function _ablageortGemerktUebernehmen() {
  if (_dateiHandle || !aktuelleDepotUUID || !ablageortMerkbar()) return;
  const depotUUID = aktuelleDepotUUID;
  const gemerkt = await ablageortLesen(depotUUID);
  if (gemerkt && gemerkt.handle && !_dateiHandle && aktuelleDepotUUID === depotUUID) {
    _dateiHandle = gemerkt.handle;
    _dateiName = gemerkt.name || _dateiName;
  }
}
/* Der Dateiname eines gemerkten Orts kommt von außen (Dateisystem, frei wählbar). Er wird als Funktion eingesetzt, damit
   `$&`, `$'` und `$1` im Namen nicht als Ersetzungsmuster gelten, und das Ergebnis geht nur maskiert in die Seite.
   Wächter: tests/ablageort-dateiname.test.js. */
function _ablageortSatz(satz, name) {
  const n = String(name || '');
  return String(satz || '').replace('{datei}', () => n);
}
function _ablageortKnoepfeHTML(alle, oeffnenSatz) {
  return alle.map((e, i) => '<button type="button" class="btn btn-sek" data-ablageort="' + escapeAttr(String(i)) + '">'
    + svgIcon(ICONS.lock, 'iconText') + ' ' + escapeHTML(_ablageortSatz(oeffnenSatz, e.name)) + '</button>').join('');
}
function _ablageortGemerktHTML(name) {
  return '<p class="einst-hint">' + escapeHTML(_ablageortSatz(STRINGS.ablageortGemerktHinweis, name)) + '</p>'
    + '<button type="button" class="btn btn-sek" id="einst-ablageort-vergessen">' + escapeHTML(STRINGS.ablageortVergessenKnopf) + '</button>';
}
// Startschirm: je gemerktem Ort ein Knopf. Die Freigabe fragt der Browser beim Klick (Nutzergeste).
async function _ablageorteAufStartseiteZeigen() {
  const ort = document.getElementById('w-ablageorte');
  if (!ort || !ablageortMerkbar()) return;
  const alle = (await ablageorteAlle()).filter((e) => e && e.handle);
  if (!alle.length) return;
  ort.innerHTML = _ablageortKnoepfeHTML(alle, vorDepotText('ablageortOeffnen'));
  ort.hidden = false;
  ort.querySelectorAll('[data-ablageort]').forEach((knopf) => {
    knopf.onclick = () => { _ablageortOeffnen(alle[Number(knopf.getAttribute('data-ablageort'))]); };
  });
}
async function _ablageortOeffnen(eintrag) {
  const handle = eintrag && eintrag.handle;
  try {
    const stand = await handle.requestPermission({ mode: 'readwrite' });
    if (stand !== 'granted') { ui.toast(vorDepotText('ablageortKeineFreigabe'), 'info'); return; }
    const datei = await handle.getFile();
    renderCryptoOverlay(datei);
    _cryptoHandle = handle;
  } catch (_) {
    try { ui.toast(vorDepotText('ablageortNichtErreichbar'), 'fehler'); } catch (__) {}
  }
}
// Einstellungen: der gemerkte Ort, „vergessen" — oder, wenn eine Datei gehalten wird, „merken".
async function _ablageortEinstellungZeigen() {
  const ort = document.getElementById('einst-ablageort');
  if (!ort || !data || !ablageortMerkbar()) return;
  const depotUUID = aktuelleDepotUUID;
  const gemerkt = await ablageortLesen(depotUUID);
  if (gemerkt) {
    ort.innerHTML = _ablageortGemerktHTML(gemerkt.name);
    document.getElementById('einst-ablageort-vergessen').onclick = async () => {
      try { await ablageortVergessen(depotUUID); ui.toast(STRINGS.ablageortVergessen, 'ok'); } catch (_) { ui.toast(STRINGS.ablageortFehler, 'fehler'); }
      _ablageortEinstellungZeigen();
    };
  } else if (_dateiHandle) {
    ort.innerHTML = textElement('p', 'class="einst-hint"', STRINGS.ablageortNichtGemerktHinweis)
      + '<button type="button" class="btn btn-sek" id="einst-ablageort-merken">' + escapeHTML(STRINGS.ablageortMerkenKnopf) + '</button>';
    const handle = _dateiHandle;
    document.getElementById('einst-ablageort-merken').onclick = async () => {
      try { await ablageortMerken(depotUUID, handle); ui.toast(STRINGS.ablageortGemerkt, 'ok'); } catch (_) { ui.toast(STRINGS.ablageortFehler, 'fehler'); }
      _ablageortEinstellungZeigen();
    };
  } else {
    ort.innerHTML = '';
  }
}

// S11 — die ANSAGE selbst: Modal, kein Toast (der schließt sich, während niemand mehr hinsieht).
// Wortlaut VORLAGE, nicht final — Freigabe in Zug 5 dieses Auftrags ("Was kein Wortlaut
// löst" nennt genau diesen Fall als offen).
// Sagt zwei Dinge: wo die Sicherung stattdessen liegt, und dass der vorherige Ort NICHT mehr aktuell ist.
function _zielwechselAnsagen() {
  try {
    if (typeof ui === 'undefined' || !ui.modal) return;
    ui.modal({
      titel: STRINGS.zielwechselTitel,
      koerperHTML: textElement('p', '', STRINGS.zielwechselText),
      primaerLabel: STRINGS.btnSchliessen, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
    });
  } catch (_) { /* eine Ansage darf den Speicherpfad nie blockieren */ }
}

// ERSTE-DATEISICHERUNG-SCHEITERT-STILL — die Ansage, wenn die gewählte Datei nicht geschrieben wurde. Bauart wie
// _zielwechselAnsagen: Modal, kein Toast; sie meldet nur, was schon geschah, und blockiert den Speicherpfad nie.
function _schreibfehlerAnsagen() {
  try {
    if (typeof ui === 'undefined' || !ui.modal) return;
    ui.modal({
      titel: STRINGS.schreibfehlerTitel,
      koerperHTML: textElement('p', '', STRINGS.schreibfehlerText),
      primaerLabel: STRINGS.btnSchliessen, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
    });
  } catch (_) { /* eine Ansage darf den Speicherpfad nie blockieren */ }
}

// UI-Geste (vor dem Speichern aus einem echten Knopf): auf Nicht-FSA-Plattformen einmal den Namen
// erfragen (+ ehrlicher „selbe Datei ersetzen"-Hinweis) und für die Sitzung merken. Liefert false,
// wenn die Nutzerin abbricht (dann NICHT speichern). Auf Chromium (FSA) entfällt das — der OS-Picker
// übernimmt die Namensvergabe. Wird NUR aus DOM-Event-Handlern gerufen, nie aus dem Save-Pfad.
async function _dateiNameSicherstellen() {
  if (hatDateiSpeichernPicker() || _dateiName) return true;   // FSA-OS-Dialog / schon benannt → nichts zu tun
  const gewaehlt = await _dateiNameErfragen();
  if (gewaehlt === null) return false;                        // abgebrochen
  _dateiName = gewaehlt;
  return true;
}

// Zug 1 (Auftrag „Depot ist Datei", 08.08.2026) — das Dateiziel VOR depotAnlegen() holen, aus der
// echten Anlegen-Geste. FSA: `showSaveFilePicker` direkt (Zug 0 dieses Auftrags, empirisch
// gemessen in dieser Umgebung: 600k-PBKDF2 ≈ 109 ms, verbraucht die Nutzer-Aktivierung NICHT —
// der Picker öffnet real, kein SecurityError). Nicht-FSA: derselbe Namens-Dialog wie beim
// laufenden Speichern (`_dateiNameSicherstellen`). `depotAnlegen()` selbst ruft
// `dateiBindungZuruecksetzen()` und nullt `_dateiHandle`/`_dateiName` — das Ziel wird darum hier
// NICHT sofort in die Globals geschrieben, sondern als Wert zurückgegeben; der Aufrufer setzt es
// nach `depotAnlegen()` erneut. `null` heißt: abgebrochen, kein Depot darf entstehen.
async function _dateizielFuerAnlegenSichern() {
  if (hatDateiSpeichernPicker()) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: depotDateiname(),
        types: [{ description: STRINGS.backupFileKind.replace('{name}', () => HERKUNFTSORT_ANGABEN.urheberin.marke), accept: { 'application/octet-stream': ['.vivodepot'] } }],
      });
      return { art: 'fsa', handle };
    } catch (e) {
      return null;   // AbortError oder jeder andere Picker-Fehler: kein Ziel, kein Depot
    }
  }
  const ok = await _dateiNameSicherstellen();
  return ok ? { art: 'download', dateiName: _dateiName } : null;
}

// Einmal-Modal (Promise): neutraler, frei wählbarer Name + ehrlicher Hinweis, dass JEDE Sicherung
// eine eigene Datei anlegt (U2-ADR-220 — der frühere Satz versprach „künftig dieselbe Datei
// ersetzen", was an genau dieser Stelle nie zutraf, s. u.).
// S12 (Auftrag „Das Stick-Versprechen halten", 09.08.2026) — der Default trägt jetzt DASSELBE
// Namensschema wie depotDateiname() (mit Datum), statt eines eigenen, datumslosen zweiten Schemas.
// Genau dieser Dialog ist der Weg, auf dem Firefox/Safari/Touch JEDES Sichern eine neue Datei
// anlegen — ohne Datum lagen `Mein-Vivodepot`, `Mein-Vivodepot (1)`, `Mein-Vivodepot (2)`
// nebeneinander, ununterscheidbar, welche gilt.
// U2-ADR-220: der einzige Aufrufer (_dateiNameSicherstellen()) erreicht diese Funktion NUR im
// hatDateiSpeichernPicker()===false-Zweig — eine zusätzliche Prüfung hier wäre ein Zweig, der nie
// den anderen Wert annimmt, keine echte Bedingung. Der Hinweistext gilt darum unbedingt, ohne
// eigene Verzweigung; die Fähigkeitsprüfung sitzt bereits beim Aufrufer.
function _dateiNameErfragen() {
  return new Promise((resolve) => {
    const vorschlag = depotDateiname().replace(/\.vivodepot$/i, '');
    if (typeof ui === 'undefined' || !ui.modal) { resolve(vorschlag + '.vivodepot'); return; }
    ui.modal({
      titel: STRINGS.dateiNameTitel,
      koerperHTML: '<label for="datei-name">' + escapeHTML(STRINGS.dateiNameLabel) + '</label>' +
        '<input id="datei-name" type="text" autocomplete="off" value="' + escapeHTML(vorschlag) + '">' +
        textElement('p', 'class="vd-hinweis"', STRINGS.dateiNameHinweis),
      primaerLabel: STRINGS.dateiNamePrimaer,
      onPrimaer: (schliessen) => {
        const roh = (document.getElementById('datei-name') || {}).value || '';
        let name = String(roh).trim().replace(/\.vivodepot$/i, '').replace(/[^\p{L}\p{N}_ -]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
        if (!name) name = vorschlag;
        if (typeof schliessen === 'function') schliessen();
        resolve(name + '.vivodepot');
      },
      zweitAktion: { label: STRINGS.btnAbbrechen, handler: (schliessen) => { if (typeof schliessen === 'function') schliessen(); resolve(null); } },
      /* PFLICHT hier, nicht Kosmetik (Geräte-Befund 21.07.2026, v71): ui.modal setzt seinen
         eingebauten „Abbrechen" ZUSÄTZLICH zur zweitAktion. Der Dialog zeigte dadurch zweimal
         „Abbrechen" — und der eingebaute schließt nur, ohne dieses Promise aufzulösen. Wer ihn
         traf, ließ `_dateiNameSicherstellen()` für immer warten: der Speichervorgang lief nie
         weiter, ohne Fehler, ohne Spur. Betroffen war ausschließlich der Nicht-FSA-Weg
         (iOS/Safari/Firefox) — also genau die Plattformen, auf denen dieser Dialog überhaupt
         erscheint. Ein Dialog, der eine Zusage schuldet, darf keinen Ausgang haben, der sie
         nicht einlöst. */
      ohneAbbrechen: true, beimSchliessen: 'zweit',
    });
  });
}

// Datei-Download des verschlüsselten Umschlags (Stick). Nur Ciphertext + Parameter.
async function depotHerunterladen(optionen) {
  const { mark = _changeCount } = optionen || {};   // before the first wait: later changes are not in this file
  const quelle = _schreibQuelle(optionen && optionen.quelle);   // SUB-SICHERN-FENSTER: im Sub-Kontext das Anker-Depot
  const target = { depotUUID: aktuelleDepotUUID, handle: _dateiHandle, name: _dateiName };   // vor dem ersten Warten festgehalten
  const changed = () => aktuelleDepotUUID !== target.depotUUID;
  const umschlag = await depotSerialisieren(quelle);
  // U2-ADR-185: der frisch geschriebene Stand löst den zuletzt gehaltenen ab. Ohne diese Zeile
  // hielte ein späterer Wipe den ÜBERHOLTEN Ladestand — „Es ist nichts verlorengegangen" wäre
  // still falsch. Vor jedem Abbruch-/Fehlerzweig unten: der Umschlag beschreibt den Stand im
  // RAM, ganz gleich, ob die Datei danach wirklich ankam (s. `_depotBlobSpeichern`-Rückgabewerte).
  // Auch nach dem Sperren, solange noch ein Umschlag desselben Depots gehalten wird; nie nach dem Schließen oder in einem anderen Depot.
  if (!changed() || (_gehaltenerUmschlag && _gehaltenerUmschlag.depotUUID === target.depotUUID)) _umschlagMerken(umschlag);
  // Etappe 5: `gespeichert_am` als KLARTEXT-Geschwisterfeld neben das Chiffrat (NIE in der AAD;
  // AAD bleibt _AAD_DEPOT_V2). Format identisch zur IDB-Senke. Bei unverändertem Stand die interne
  // Zeitmarke übernehmen → Boot erkennt „gleich" (kein Dialog); sonst frisch stempeln.
  const ts = (!istUngespeichert() && _aktuellerStandGespeichertAm) ? _aktuellerStandGespeichertAm : new Date().toISOString();
  // v860: außen nur die Marke, kein Zeitpunkt (s. standMarkeFuer). `gespeichert_am` fällt aus dem Klartext.
  const marke = await standMarkeFuer(ts);
  const dateiInhalt = Object.assign({}, umschlag, marke ? { stand_marke: marke } : { gespeichert_am: ts });
  // Neutraler MIME — die Endung .vivodepot trägt die Bedeutung. Inneres Krypto-Format unverändert.
  const blob = new Blob([dateiMitMagic(JSON.stringify(dateiInhalt, null, 2))], { type: 'application/octet-stream' });
  let weg = await _depotBlobSpeichern(blob, target);   // Stück 3: in-place (Chromium) oder geführter Download/Share
  // Ist das Depot inzwischen geschlossen oder ein anderes offen, sagt diese Datei nichts über den jetzigen Stand: null statt eines Wegs,
  // damit kein Aufrufer (Sichern, Schließen, Passwortwechsel) das nächste Depot als gesichert führt.
  if (changed()) return null;
  /* S1 (17.10.2026, Befund SICHERUNG-NIE-ZUR-PROBE-GEOEFFNET): wo die Anwendung die eben geschriebene Datei selbst wieder lesen
     kann (gemerkter Ablageort), öffnet sie sie still zur Probe. Geht sie nicht auf, gilt die Sicherung nicht als geschrieben:
     derselbe Zweig wie ein Zielverlust (unbestätigt, kein „gespeichert“), dazu die Ansage. */
  if (weg === 'datei') {
    const probe = await _sicherungZuruecklesen();
    if (changed()) return null;
    if (probe && probe.gehtAuf === false) { _sicherungNichtBestaetigtAnsagen(); weg = 'zielverlust'; }
  }
  // Etappe 4: erfolgreiche Sicherungskopie-Datei speist die Export-Erinnerung; Etappe 5: Marke merken.
  //
  // Zug 1 (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — DREI Rückgabewerte, nicht zwei: 'datei' (FSA
  // `createWritable().close()`, echte Schreibbestätigung) und 'geteilt' (`navigator.share()` löst
  // per Spezifikation nur bei erfolgreicher Übergabe auf) sind Erfolge. 'download' (`<a download>`)
  // ist KEINER — ein per Anker ausgelöster Download gibt dem Skript nie eine Rückmeldung, ob die
  // Datei auf der Platte ankam. Vorher fielen alle drei in denselben Zweig; ein blockierter oder
  // vom Nutzer verworfener Anker-Download meldete damit „gespeichert". Das war der Zustand am Abend
  // des 08.08., in dem das Passwort-Erinnerungsblatt gedruckt wurde und beim Wiedereinstieg nichts
  // vorlag. `_aktuellerStandGespeichertAm` speist ebenfalls nur den bestätigten Zweig — sonst
  // würde der Boot-Konflikterkennung eine Zeitmarke vorgespiegelt, die die Datei nie bekommen hat.
  // U2-ADR-211: `data.sicherungsStand` (der persistierte Sicherungsstand) wird gleich in
  // markiereAlsDateiGesichert() gesetzt, unten — derselbe bestätigte Zweig, eine Stelle.
  if (weg === 'datei' || weg === 'geteilt') {
    _aktuellerStandGespeichertAm = ts;
    _eigeneDateiMarken = [marke || ts];
    /* B7a (29.07.2026) — HIER, und nicht nur `_aktuelleDateiSicherung = true`.
       GEMESSEN: `markiereAlsDateiGesichert` hatte NULL Aufrufer im Produkt, obwohl ihr
       Kommentar seit jeher „aufgerufen vom erfolgreichen .vivodepot-Export" behauptete.
       Der echte Weg setzte stattdessen das Datei-Signal hier und nullte den Zähler
       80 Zeilen entfernt in `flowDepotSichern` — zwei Hälften eines Zustands, die nur
       zusammen „gespeichert" bedeuten, an zwei Stellen.

       DAS TRUG DIE PRÜFUNG, NICHT DAS VERHALTEN: die Persistenz-Probe
       stellte „aktuelle Datei liegt vor" ausschliesslich über die tote Funktion her und
       fuhr damit über einen Pfad, den das Produkt nie nahm. Die beiden realen Aufrufer
       sind gegen `abgebrochen`/`vorschau` abgesichert — der Zustand war korrekt, aber
       kein Test hat ihn je auf dem echten Weg gesehen. */
    // U2-ADR-222 (02.09.2026, Auftrag /Produktentscheidung): ein leeres Depot ist keine Sicherung.
    // `optionen.istAnlegen` kommt NUR vom einen Aufrufer, der eine gerade erst angelegte,
    // inhaltlich leere Datei schreibt (_depotAusPasswortFinalisieren — „Leeres... Depot sofort
    // schreiben"). Gemessen (Chromium/FSA): ohne diese Weiche setzte GENAU dieser Schreibversuch
    // bereits das Häkchen „Als Sicherungsdatei gesichert" UND data.sicherungsStand.letzteDateiIso
    // — U2-ADR-211s 14-Tage-Erinnerung hätte ab einem leeren Stand gezählt, bis zu 14 Tage
    // schweigend, während die Bürgerin ihr Depot befüllt. Flag statt Inhalts-Heuristik (
    // Wahl): der Anlege-Fluss WEISS, dass er anlegt — kein Raten an data.identitaet o. ä., das ein
    // Depot mit einem einzigen echten Feld fälschlich träfe. Die Datei wird trotzdem geschrieben
    // (der Ort/Name-Zweck bleibt), sie zählt nur nicht als bestätigter Sicherungsstand.
    if (optionen && optionen.istAnlegen) { markiereGespeichert(mark); }               // Zähler 0, KEIN Datei-Signal
    else { markiereAlsDateiGesichert(quelle, mark); }             // Zähler 0 UND Datei-Signal, in einem Schritt
  } else if (weg === 'download' || weg === 'zielverlust') {
    markiereDateiSicherungUnbestaetigt(mark);                  // dritter Zustand: angestoßen, Ergebnis unbekannt (S11: auch nach Zielverlust-Fallback)
  }
  return weg;
}

/* ════════════════════════════════════════════════════════════════════════════
   U2-ADR-095 — Passwort-Wechsel (Beschluss A). Datenschicht.
   ────────────────────────────────────────────────────────────────────────────
   Der Wechsel ist KEINE Krypto-Versions-Migration: kryptoVersion bleibt 3, die
   AAD-Konstanten und die Iterationszahl bleiben unverändert, der Verbatim-Block
   bleibt unberührt. Gewechselt werden ausschließlich die beiden Salts — daraus
   ergibt sich ein anderer Master- und ein anderer Depot-Schlüssel.

   Die `depotUUID` bleibt bewusst STEHEN. Sie ist die Identität des Depots (Info-
   String der HKDF-Ableitung, Bezugspunkt der Verwaltungs-Einträge), nicht ein
   Geheimnis; ein neuer depotSalt trennt die Schlüssel bereits vollständig.

   Drei Auflagen aus der Stufe-1-Klärung vom 21.07.2026 sind hier eingebaut:
   1. Der neue Container entsteht über depotSerialisieren() (via depotHerunterladen),
      NIE von Hand — bei eingerichtetem Vertrauens-Zugang trägt der Umschlag ein
      siebtes Feld neben `ct` (U2-ADR-062), das ein handgebauter Umschlag still
      verlöre. Es hängt am Vertrauens-Passwort und wird hier nicht angefasst.
   2. Nur im Anker-Kontext. Im Sub-Kontext zeigt `data` auf den Sub-Inhalt, während
      die Krypto-Globals dem Anker gehören — der Wechsel wird dort gar nicht erst
      angeboten (die konservative der beiden im Auftrag genannten Varianten).
   3. NFC wird hier selbst angewandt (normalizePassword), für die Prüfung des alten
      wie für die Ableitung des neuen Passworts — beim Anlegen geschieht es erst
      in depotAnlegen.
   ════════════════════════════════════════════════════════════════════════════ */

// Prüft das aktuelle Passwort durch einen VOLLSTÄNDIGEN Entschlüsselungs-Roundtrip —
// kein Hash-Vergleich, keine Abkürzung. Serialisiert den laufenden Stand unter der
// offenen Session und öffnet ihn mit einem Schlüssel, der allein aus dem EINGEGEBENEN
// Passwort abgeleitet wird. Stimmt es nicht, scheitert GCM und die Funktion wirft.
// Läuft über depotMasterHkdfKey (wie die Sub-Depots) und rührt die Anker-Session-
// Globals daher NICHT an — ein Fehlversuch verändert nichts.
/* ═════════════════════════════════════════════════════════════════════════════
   U2-ADR-430 — Wiederherstellungs-Code: eine zweite Hülle, abwählbar (Bau 27.09.2026)
   ─────────────────────────────────────────────────────────────────────────────
   WAS EINGEWICKELT WIRD. Der Depot-Schlüssel ist abgeleitet, nicht umhüllt — es gibt keinen
   Datenschlüssel, den das Passwort einwickelt. Die Hülle trägt darum die MASTER-BITS des
   Passworts (das PBKDF2-Ergebnis): AES-GCM unter einem Schlüssel, der aus dem Code durch
   DIESELBE Ableitung entsteht wie aus einem Passwort (`deriveMasterBits`, Ziffer 4 — kein
   dritter Ableitungsweg; eigenes 32-Byte-Salz, keine eigene Iterationszahl im Feld).

   ÖFFNEN OHNE BYTES (Bedingung zu A, aus der Gegenlesung). Ausgepackt wird mit `unwrapKey` direkt in einen
   HKDF-Schlüssel, nicht exportierbar — die Master-Bits liegen beim Öffnen nie als Bytes vor.
   Eingewickelt wird mit `encrypt` (byte-gleich zu `wrapKey('raw')`, das hier nicht geht: ein
   HKDF-Schlüssel ist nie exportierbar). Beim Einwickeln liegen Master- und Code-Bits kurz als
   Bytes vor; beide werden im `finally` genullt, auch wenn das Einwickeln wirft.

   AAD = feste Kennung + depotUUID + kryptoVersion: eine Hülle aus Depot A öffnet im Umschlag
   von Depot B nichts, und eine Hülle unter einer anderen Krypto-Version auch nicht.

   KEIN PIN-WECHSEL. Der gepinnte Block bleibt unberührt; eine Sitzung entsteht wie immer nur
   aus einem Passwort. Wer mit dem Code öffnet, setzt darum im selben Schritt ein neues
   Passwort (entschieden 27.09.2026, A1). Die Hülle wird dabei mit DEMSELBEN Code neu gewickelt.

   DER CODE STEHT NIRGENDS (Ziffer 3, Nachtrag 27.09.2026): nicht in `data`, nicht im Umschlag,
   in keinem Blatt, keinem PDF, keinem Export. Er lebt als lokale Variable im Dialog, der ihn
   zeigt, und in keinem Zustand dieses Moduls. Das Code-Blatt wird leer gedruckt.

   Proben: tests/wiederherstellungs-code.test.js (#7, #10, #17–#21, #5, #11),
   tests/krypto-aufrufer-grundlinie.test.js (#9), tests/e2e/wiederherstellungs-code.spec.js
   (#6, #12, #22, #23). */
const WHC_FELD = 'wiederherstellung';                          // das Umschlag-Geschwisterfeld
const WHC_FORM = 1;
const WHC_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';       // Crockford-Base32: ohne I, L, O, U
const WHC_STELLEN = 27;                                        // 27 × 5 Bit = 135 Bit (Ziffer 3: ≥ 128)
const WHC_GRUPPE = 4;                                          // 27 Stellen + 1 Prüfzeichen = 7 Vierergruppen
const WHC_AAD_KENNUNG = 'vivodepot-wiederherstellung-1';

// `_whcHuelle` (die Hülle für das nächste Speichern) steht bei `aktuelleSalt`: die Rücksetz-Stellen weiter oben nennen sie.

function whcHuelleVorhanden() {
  return !!(_whcHuelle && _whcHuelle.uuid === aktuelleDepotUUID);
}

// Prüfzeichen gegen Abschreibfehler: gewichtete Summe mit ungeraden Gewichten modulo 32 — jede
// einzelne vertauschte Stelle ändert die Summe (ein ungerades Gewicht ist modulo 32 umkehrbar).
function _whcPruefzeichen(stellen) {
  let summe = 0;
  for (let i = 0; i < stellen.length; i++) summe += (2 * i + 1) * WHC_ALPHABET.indexOf(stellen[i]);
  return WHC_ALPHABET[summe & 31];
}

// Erzeugt, nicht gewählt (Ziffer 3). 256 ist ein Vielfaches von 32: `& 31` ist gleichverteilt.
function whcCodeErzeugen(zufall) {
  const bytes = zufall ? zufall(WHC_STELLEN) : crypto.getRandomValues(new Uint8Array(WHC_STELLEN));
  let stellen = '';
  for (let i = 0; i < WHC_STELLEN; i++) stellen += WHC_ALPHABET[bytes[i] & 31];
  bytes.fill(0);
  return stellen + _whcPruefzeichen(stellen);
}

function whcCodeGruppiert(code) {
  const g = [];
  for (let i = 0; i < code.length; i += WHC_GRUPPE) g.push(code.slice(i, i + WHC_GRUPPE));
  return g.join('-');
}

/* Wie ein abgeschriebener Code gelesen wird, an EINER Stelle (24.11.2026; vorher dreimal dieselbe Regel in whcCodeLesen,
   whcProbeStelle und whcKontrolleHinweis): Groß/klein egal; Leerraum, Bindestrich, Unterstrich, Punkt, Komma, Semikolon und
   Schrägstrich fallen weg (dieselben Trenner wie bei den sechs Wörtern, pwWoerterKanon); O zählt als 0, I und L als 1 (Crockford).
   Wächter: tests/whc-code-lesen-eine-stelle.test.js. */
function whcCodeNormalisieren(eingabe) {
  return String(eingabe == null ? '' : eingabe).toUpperCase().replace(/[\s\-_.,;/]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

/* Liest einen abgeschriebenen Code (whcCodeNormalisieren). Liefert die 27 Stellen ohne Prüfzeichen — oder null, wenn Länge,
   Zeichen oder Prüfzeichen nicht stimmen (dann ist der Code falsch ABGESCHRIEBEN, nicht falsch). */
function whcCodeLesen(eingabe) {
  if (typeof eingabe !== 'string') return null;
  const s = whcCodeNormalisieren(eingabe);
  if (s.length !== WHC_STELLEN + 1) return null;
  for (const z of s) if (WHC_ALPHABET.indexOf(z) < 0) return null;
  const stellen = s.slice(0, WHC_STELLEN);
  return _whcPruefzeichen(stellen) === s[WHC_STELLEN] ? stellen : null;
}

function _whcAad(depotUUID, kryptoVersion) {
  return new TextEncoder().encode(JSON.stringify([WHC_AAD_KENNUNG, String(depotUUID), kryptoVersion]));
}

// Code → Code-Bits: dieselbe Ableitung wie ein Passwort, mit denselben Parametern (Ziffer 4).
function _whcCodeBits(stellen, salz) {
  return deriveMasterBits(stellen, salz);
}

/* Der Code-Schlüssel — die eine Stelle, an der Code-Bits zu einem Schlüssel werden, für beide
   Richtungen. Die Code-Bits werden im `finally` genullt, auch wenn der Import wirft. */
async function _whcCodeSchluessel(codeBits, ops) {
  try {
    return await (ops || crypto.subtle).importKey('raw', codeBits, { name: 'AES-GCM' }, false, ['encrypt', 'unwrapKey']);
  } finally {
    new Uint8Array(codeBits).fill(0);
  }
}

/* Einwickeln. `ops` ist nur für die Probe da (#18: ein `encrypt`, das wirft); im Produkt immer
   `crypto.subtle`. Die Nullung beider Puffer steht im `finally` — auch der Wurf-Weg lässt keine
   Bytes stehen. */
async function _whcEinwickeln(masterBits, codeBits, iv, aad, ops) {
  const o = ops || crypto.subtle;
  try {
    const codeKey = await _whcCodeSchluessel(codeBits, o);
    return new Uint8Array(await o.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, codeKey, masterBits));
  } finally {
    new Uint8Array(masterBits).fill(0);
    new Uint8Array(codeBits).fill(0);
  }
}

/* Auspacken: der einzige Weg, die Hülle zu öffnen. Ergebnis ist ein HKDF-Schlüssel, nicht
   exportierbar (#17) — es gibt hier kein `decrypt` der Hülle. Ein falscher Code, eine fremde
   Depot-UUID oder eine andere Krypto-Version scheitern am GCM-Tag. */
async function _whcAuspacken(feld, stellen, depotUUID, kryptoVersion) {
  const codeKey = await _whcCodeSchluessel(await _whcCodeBits(stellen, base64ToBytes(feld.salz)));
  return crypto.subtle.unwrapKey('raw', base64ToBytes(feld.huelle), codeKey,
    { name: 'AES-GCM', iv: base64ToBytes(feld.iv), additionalData: _whcAad(depotUUID, kryptoVersion) },
    'HKDF', false, ['deriveKey', 'deriveBits']);
}

// Frisches Salz (32 Byte) und frischer IV (12 Byte) — bei jedem Wickeln neu, nie abgeleitet (#19, #21).
function _whcFrisch() {
  return { salz: crypto.getRandomValues(new Uint8Array(32)), iv: crypto.getRandomValues(new Uint8Array(12)) };
}

// Die Form des Feldes, wie diese Fassung sie schreibt. Eine andere Form ist keine Hülle, die sie öffnet.
function _whcFeldGueltig(f) {
  if (!f || typeof f !== 'object' || f.form !== WHC_FORM) return false;
  // Genau diese vier Schlüssel: ein Feld mit eigener Iterationszahl o. ä. ist keine Hülle dieser Fassung (Ziffer 4).
  if (Object.keys(f).sort().join(',') !== 'form,huelle,iv,salz') return false;
  try {
    return base64ToBytes(f.salz).length === 32 && base64ToBytes(f.iv).length === 12 && base64ToBytes(f.huelle).length === 48;
  } catch (e) { return false; }
}

// Beim Öffnen: die Hülle der Datei merken, damit das Speichern sie weiterträgt.
function _whcHuelleMerken(umschlag, depotUUID) {
  const f = umschlag ? umschlag[WHC_FELD] : null;
  _whcHuelle = _whcFeldGueltig(f) ? { uuid: depotUUID, feld: JSON.parse(JSON.stringify(f)) } : null;
}

// Beim Speichern: die Hülle in den Umschlag — nur für dasselbe Depot.
function _whcHuelleSchreiben(umschlag) {
  if (whcHuelleVorhanden()) umschlag[WHC_FELD] = JSON.parse(JSON.stringify(_whcHuelle.feld));
  return umschlag;
}

/* Wickelt die Hülle für das offene Depot, mit dem Passwort der Sitzung. Frisches Salz und frischer
   IV bei jedem Wickeln, auch mit demselben Code (#19, #21). Ohne `geprueft` wird das Passwort erst
   gegen das Depot geprüft: eine Hülle um die Bits eines FALSCHEN Passworts öffnete später nichts,
   und die Nutzerin hielte sich für abgesichert. */
async function whcHuelleWickeln(passwort, stellen, opt) {
  if (!aktuelleSalt || !aktuelleDepotSalt || !aktuelleDepotUUID || !VdCrypto.sitzungOffen()) {
    throw new Error('whc:kein-offenes-depot');
  }
  // geprueft: ein eben gesetztes neues Passwort, also dieselbe Form wie beim Anlegen (pwNeuForm); sonst die passende Form des Einlasses.
  if (opt && opt.geprueft) _neuesPasswortPflicht(passwort, 'whc-passwort-fehlt');   // ein neues Passwort: nie aus nichts
  let pwNfc = (opt && opt.geprueft) ? pwNeuForm(passwort) : normalizePassword(passwort);
  if (!(opt && opt.geprueft)) pwNfc = await _passwortProbeMitKanon(pwNfc);   // wirft bei falschem Passwort; liefert die passende Form
  const { salz, iv } = _whcFrisch();
  const masterBits = await deriveMasterBits(pwNfc, aktuelleSalt);
  let codeBits;
  try {
    codeBits = await _whcCodeBits(stellen, salz);
  } catch (e) {
    new Uint8Array(masterBits).fill(0);
    throw e;
  }
  const huelle = await _whcEinwickeln(masterBits, codeBits, iv, _whcAad(aktuelleDepotUUID, CRYPTO_VERSION_ZERFALL));
  _whcHuelle = { uuid: aktuelleDepotUUID,
    feld: { form: WHC_FORM, salz: bytesToBase64(salz), iv: bytesToBase64(iv), huelle: bytesToBase64(huelle) } };
}

// Prüft einen Code gegen die Hülle des offenen Depots, ohne etwas zu öffnen (Passwortwechsel).
async function whcCodePasst(stellen) {
  if (!whcHuelleVorhanden() || !stellen) return false;
  try { await _whcAuspacken(_whcHuelle.feld, stellen, aktuelleDepotUUID, CRYPTO_VERSION_ZERFALL); return true; }
  catch (e) { return false; }
}

// Entfernen wirkt auf die Datei, die dabei geschrieben wird — ältere Kopien tragen die Hülle weiter.
function whcHuelleEntfernen() {
  _whcHuelle = null;
}
// Hält die Hülle vor einer Änderung fest. Der Aufruf des Ergebnisses stellt sie wieder her (ein Speichern kam nicht an), nur für dasselbe Depot.
function _whcHuelleHalten() {
  const huelle = _whcHuelle, uuid = aktuelleDepotUUID;
  return () => { if (aktuelleDepotUUID === uuid) _whcHuelle = huelle; };
}

function _whcFehler(grund) { const e = new Error('whc:' + grund); e.whc = grund; return e; }

/* Öffnen mit dem Code (A1): Hülle auspacken → Anker-Schlüssel → Inhalt. Dann, im selben Schritt,
   ein neues Passwort mit frischen Salzen — die Sitzung entsteht wie immer aus einem Passwort —,
   und die Hülle wird mit demselben Code um die Bits des neuen Passworts neu gewickelt.
   Wirft mit `e.whc` = 'abgeschrieben' | 'keine-huelle' | 'passt-nicht'. */
async function depotMitCodeLaden(umschlag, codeEingabe, pwNeu) {
  _bereichsKatalogPflicht();   // wie depotLaden: ohne Bereichs-Katalog wird nichts entschlüsselt
  _neuesPasswortPflicht(pwNeu, 'code-passwort-fehlt');             // vor dem Auspacken: ohne neues Passwort entsteht keine Sitzung
  if (!umschlag || umschlag.kryptoVersion !== CRYPTO_VERSION_ZERFALL || !_whcFeldGueltig(umschlag[WHC_FELD])) {
    throw _whcFehler('keine-huelle');
  }
  const stellen = whcCodeLesen(codeEingabe);
  if (!stellen) throw _whcFehler('abgeschrieben');
  let obj;
  let gelesenerGeheimteil = null;                                     // Klartext-Bindung: Geheimteil des Ankers
  let adressKey;                                                      // der bisherige; die Sitzung unten steht schon unter dem neuen Passwort
  try {
    const master = await _whcAuspacken(umschlag[WHC_FELD], stellen, umschlag.depotUUID, umschlag.kryptoVersion);
    const ankerKey = await deriveDepotKeyV2(master, base64ToBytes(umschlag.depotSalt), umschlag.depotUUID);
    obj = await _zerfallLesenFassung(umschlag, ankerKey, { bindungGelesen: (g) => { gelesenerGeheimteil = g; } });   // ohne Passwort: nur der Anker, nie ein Fach
    adressKey = await deriveAdressKeyV4(master, base64ToBytes(umschlag.depotSalt), umschlag.depotUUID);
  } catch (e) {
    if (e && e.__vdStruktur) throw e;
    throw _whcFehler('passt-nicht');
  }
  const pwNfc = pwNeuForm(pwNeu);
  const pbkdf2Salt = crypto.getRandomValues(new Uint8Array(16));
  const depotSalt = crypto.getRandomValues(new Uint8Array(32));
  await VdCrypto.setupSession(pwNfc, pbkdf2Salt);
  _ankerUeberFach = false;                                       // der Wiederherstellungs-Code öffnet den Anker, kein Fach
  await _depotGeoeffnetUebernehmen(umschlag, obj, pbkdf2Salt, depotSalt);
  await _internMarkeNachOeffnen(umschlag, adressKey);            // unter der neuen Sitzung allein ist der Stand der Datei nicht erkennbar
  await _klartextBindungAnwenden(umschlag, gelesenerGeheimteil);   // Klartext-Bindung, wie in depotLaden
  await whcHuelleWickeln(pwNfc, stellen, { geprueft: true });
  markiereUngespeichert(1);
  return obj;
}

/* ══ ANTWORT-SEED — Plan „signierte Antwort und Zertifikat der Stelle", Wagen V2a (15.10.2026) ═══════════════════════
   Ein Zufallswert je Depot (32 Byte), aus dem der nächste Wagen (V2) den Schlüssel je Stelle ableitet. Entschieden in
   der Lesung des Plans: die Ableitung nimmt NICHT den passwortabgeleiteten Halter-Seed — sonst wechselte jeder
   Passwortwechsel den Schlüssel bei allen Stellen. Der Seed ist darum INHALT des Depots, kein Sitzungsmaterial:
   - er liegt im verschlüsselten Teil (eine Zerfall-Einheit wie jeder oberste Schlüssel), nie im Klartext-Umschlag;
   - er reist mit jeder Sicherung, jedem Passwortwechsel und jeder Wiederherstellung, denn sie schreiben `data` ganz;
   - er geht in KEINE Ausgabe: vollExportJSON löscht ihn unbedingt (auch beim Umzug), EMPFAENGER_NIE sperrt ihn für
     jeden Ausschnitt, alle übrigen Wege lesen benannte Felder. Gehalten von der Sicherbarkeits-Probe des Antwort-Seeds.
   KEIN Schema-Sprung: der Schlüssel ist additiv, ein Depot ohne ihn heißt „noch keiner angelegt" und braucht keine
   Migration. Ein Sprung machte zudem jede neue Datei für einen Kern von vor dem Wagen zur „neueren Fassung" (nur lesen).
   NICHT in leeresDepot(): angelegt wird er beim ersten Bedarf, genau einmal je Depot (`_antwortSeedHolen`). Ein
   vorhandener, aber unlesbarer Eintrag wird nie still ersetzt — ein neuer Seed hieße neue Schlüssel bei allen Stellen. */
const ANTWORT_SEED_FELD = 'antwortSeed';
const ANTWORT_SEED_FORM = 1;
const ANTWORT_SEED_BYTES = 32;
function _antwortSeedB64u(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function _antwortSeedAusB64u(text) {
  const b64 = String(text).replace(/-/g, '+').replace(/_/g, '/');
  return base64ToBytes(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
}
// Genau diese zwei Schlüssel, Form 1, 43 Zeichen base64url = 32 Byte. Alles andere ist kein Seed dieser Fassung.
function _antwortSeedGueltig(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f) || f.form !== ANTWORT_SEED_FORM) return false;
  if (Object.keys(f).sort().join(',') !== 'form,wert') return false;
  if (typeof f.wert !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(f.wert)) return false;
  let s = null;   // die Kopie des Seeds dient nur der Längenprüfung: danach überschreiben
  try { s = _antwortSeedAusB64u(f.wert); return s.length === ANTWORT_SEED_BYTES; } catch (e) { return false; } finally { if (s) s.fill(0); }
}
/* Der eine Zugang. Liefert den Seed als frische Kopie (32 Byte; der Aufrufer darf sie nullen). Fehlt er, entsteht er hier
   und wird mit dem nächsten Speichern geschrieben; ein zweiter Aufruf liefert dieselben Bytes. `ziel` ist für Proben und
   für ein Depot-Objekt außerhalb der offenen Sitzung; ohne `ziel` gilt das offene Depot. */
function _antwortSeedHolen(ziel) {
  const d = ziel || data;
  if (!d || typeof d !== 'object') throw new Error('antwort-seed:kein-depot');
  if (Object.prototype.hasOwnProperty.call(d, ANTWORT_SEED_FELD)) {
    if (!_antwortSeedGueltig(d[ANTWORT_SEED_FELD])) throw new Error('antwort-seed:ungueltig');
    return _antwortSeedAusB64u(d[ANTWORT_SEED_FELD].wert);
  }
  if (d === data && neuereFassungNurLesen()) throw new Error('antwort-seed:nur-lesen');   // Versionstor: nichts anlegen, was nicht gespeichert werden darf
  const roh = crypto.getRandomValues(new Uint8Array(ANTWORT_SEED_BYTES));
  d[ANTWORT_SEED_FELD] = { form: ANTWORT_SEED_FORM, wert: _antwortSeedB64u(roh) };
  roh.fill(0);
  if (d === data) markiereUngespeichert(1);
  return _antwortSeedAusB64u(d[ANTWORT_SEED_FELD].wert);
}

/* Liefert die Form, die das Depot öffnet: die Eingabe selbst oder, nach PASSWORT-TRENNZEICHEN, ihre Kanonform. Die Aufrufer
   rechnen mit DIESER Form weiter (Hülle wickeln, Zurückdrehen beim Passwortwechsel), nicht mit der getippten. */
async function _passwortProbeMitKanon(pwNfc) {
  try {
    await _passwortProbeRoundtrip(pwNfc);
    return pwNfc;
  } catch (e) {
    return _pwKanonRueckfall(pwNfc, e, async (kanon) => { await _passwortProbeRoundtrip(kanon); return kanon; });
  }
}
async function _passwortProbeRoundtrip(pwNfc) {
  const umschlag = await depotSerialisieren();
  const master = await depotMasterHkdfKey(pwNfc, aktuelleSalt);                       // 600k, Bits werden dort genullt
  const subKey = await deriveDepotKeyV2(master, aktuelleDepotSalt, aktuelleDepotUUID);
  /* Seit dem Schnitt auf Generation 4 (A345) trägt der Umschlag kein einzelnes `ct`
     mehr. Die Probe bleibt, was sie war — ein VOLLSTÄNDIGER Entschlüsselungs-Roundtrip,
     kein Hash-Vergleich — und nimmt dieselbe Verzweigung wie `depotLaden`. Sie über eine
     einzelne Einheit laufen zu lassen wäre eine Abkürzung: sie prüfte dann den
     Anker-Schlüssel, nicht den Weg. */
  if (umschlag.kryptoVersion === CRYPTO_VERSION_ZERFALL) {
    await _zerfallLesenFassung(umschlag, subKey);
    return;
  }
  await VdCrypto.decryptDepot({ iv: umschlag.iv, ct: umschlag.ct }, subKey, _AAD_DEPOT_V2);
}

/* S6 (SUB-SONDERLOCKEN, 30.10.2026): EIN Passwortwechsel für jede Stellung (U2-ADR-002). Der Kern macht für Anker und Sub
   dasselbe: das neue Passwort in NFC (ohne Rückfall: kein Text, kein Wechsel), frische Salze (16 Byte PBKDF2, 32 Byte HKDF),
   dieselbe depotUUID, GENAU EINE Ableitung. Welche, sagt der Aufrufer mit mitSitzung: beim Anker setupSession (der
   Sitzungsschlüssel), beim Sub depotMasterHkdfKey (keine Sitzung). Beide stehen hier hinter dem NFC, sichtbar für den NFC-Wächter. Wiederherstellungs-Hülle, Zurückdrehen und IDB-Spiegel bleiben beim Anker-Aufrufer;
   die Fremdfelder des Subs kommen geprüft aus _subFremdfelderGeprueft. */
async function _passwortWechselKern(neuPasswort, depotUUID, mitSitzung) {
  if (!neuPasswort || neuPasswort !== String(neuPasswort) || !depotUUID || depotUUID !== String(depotUUID)) throw new TypeError();
  const neuNfc = pwNeuForm(neuPasswort);
  const pbkdf2Salt = crypto.getRandomValues(new Uint8Array(16));
  const depotSalt = crypto.getRandomValues(new Uint8Array(32));
  const schluessel = mitSitzung ? await VdCrypto.setupSession(neuNfc, pbkdf2Salt) : await depotMasterHkdfKey(neuNfc, pbkdf2Salt);   // die eine Ableitung
  return { neuNfc, pbkdf2Salt, depotSalt, depotUUID, schluessel };
}

// Session + Salts auf den alten Stand zurückdrehen (Abbruch-/Fehlerweg). Kostet eine
// dritte Ableitung — bewusst, damit ein abgebrochener Speicherdialog die Sitzung nicht
// unter einem Passwort zurücklässt, das auf keiner Datei steht.
async function _passwortSessionZurueckdrehen(pwAltNfc, altSalt, altDepotSalt) {
  aktuelleSalt = altSalt;
  aktuelleDepotSalt = altDepotSalt;
  await VdCrypto.setupSession(pwAltNfc, altSalt);
}

// Der Wechsel selbst. Liefert 'gewechselt', 'gewechselt-nur-datei' (auf dem Gerät gilt noch das alte Passwort), 'gewechselt-unbestaetigt'
// (ebenso, und ob die heruntergeladene Datei ankam, ist unbekannt), 'abgebrochen',
// 'nicht-lesbar', 'konflikt-intern' oder 'konflikt-datei'; wirft bei falschem altem Passwort und in jedem Fehlerfall — dann ist NICHTS geändert.
// null: das Depot wurde währenddessen geschlossen oder gewechselt; an dem jetzt offenen wird nichts geändert und nichts gemeldet.
// `opt.dateiWahl` ist die Antwort auf 'konflikt-datei': 'ueberschreiben' oder 'ausweichen' (neue Datei, der Speicherdialog fragt).
// `opt.whcStellen` (U2-ADR-430, Frage B): der geprüfte Wiederherstellungs-Code. Mit ihm wird die Hülle um das neue
// Passwort neu gewickelt; ohne ihn fällt sie weg — nie bleibt eine Hülle um das alte Passwort stehen, die nichts mehr öffnet.
async function passwortWechselDurchfuehren(pwAlt, pwNeu, opt) {
  if (imVorschau()) throw new Error('passwortwechsel-vorschau');
  if (imSubKontext()) throw new Error('passwortwechsel-nur-anker');
  if (!VdCrypto.sitzungOffen() || !aktuelleSalt || !aktuelleDepotSalt || !aktuelleDepotUUID) {
    throw new Error('keine-offene-sitzung');
  }
  const altNfc = await _passwortProbeMitKanon(normalizePassword(pwAlt));   // Schritt 1 — wirft bei falschem Passwort; die passende Form
  // Der Wechsel schreibt Datei und internen Stand. Trägt eines davon Eingaben eines anderen Fensters, beginnt er nicht.
  try { if (internerSpeicherModus() && (await internerStandKonflikt()).konflikt) return 'konflikt-intern'; } catch (_) { return 'nicht-lesbar'; }
  const dateiWahl = opt && opt.dateiWahl;
  if (!dateiWahl && (await _dateiStandKonflikt()).konflikt) return 'konflikt-datei';
  const bindung = [_dateiHandle, _dateiName];
  if (dateiWahl === 'ausweichen') dateiBindungZuruecksetzen();

  const altSalt = aktuelleSalt, altDepotSalt = aktuelleDepotSalt;
  const depotUUID = aktuelleDepotUUID;
  // Geschlossen oder gewechselt, während abgeleitet oder geschrieben wurde. Ist gar kein Depot offen, endet auch die Sitzung, die eine
  // Ableitung nach dem Sperren noch gesetzt hat.
  const left = () => {
    if (aktuelleDepotUUID === depotUUID) return false;
    if (!aktuelleDepotUUID) VdCrypto.sitzungBeenden();
    return true;
  };
  // Schritt 2 — der eine Wechsel-Kern (S6): beim Anker leitet die Sitzung ab (600k, Bits werden genullt). Die Salze gelten erst,
  // wenn die Ableitung gelungen ist — scheitert sie, ist nichts geändert.
  const k = await _passwortWechselKern(pwNeu, aktuelleDepotUUID, true);
  if (left()) return null;
  aktuelleSalt = k.pbkdf2Salt;
  aktuelleDepotSalt = k.depotSalt;
  const neuNfc = k.neuNfc;
  const altHuelle = _whcHuelle;
  const zurueckdrehen = async () => {
    if (left()) return;
    _whcHuelle = altHuelle; [_dateiHandle, _dateiName] = bindung;
    await _passwortSessionZurueckdrehen(altNfc, altSalt, altDepotSalt);
    left();
  };
  if (whcHuelleVorhanden()) {
    try {
      if (opt && opt.whcStellen) await whcHuelleWickeln(neuNfc, opt.whcStellen, { geprueft: true });
      else whcHuelleEntfernen();
    } catch (e) { await zurueckdrehen(); throw e; }
  }
  if (left()) return null;

  // Schritt 3 — erst den VOLLSTÄNDIGEN neuen Container serialisieren, dann schreiben
  // (depotHerunterladen tut genau das in dieser Reihenfolge). Es gibt keinen Zustand, in
  // dem Teile alt und Teile neu verschlüsselt wären. Datei VOR internem Speicher: bricht
  // der Speicherdialog ab, bleibt auch der interne Stand auf dem alten Passwort.
  let weg;
  const mark = _changeCount;
  try {
    weg = await depotHerunterladen({ mark });
  } catch (e) {
    await zurueckdrehen();
    throw e;
  }
  if (weg === null) return null;
  if (weg === 'abgebrochen' || weg === 'vorschau') {
    await zurueckdrehen();
    return left() ? null : 'abgebrochen';
  }
  // Reihenfolge ist tragend: ERST markiereGespeichert() für die geschriebene Datei (räumt einen
  // etwaigen alten Fehlschlag ab), DANACH der IDB-Mirror-Versuch — ein Fehlschlag DORT darf nicht
  // vom unmittelbar vorangehenden Erfolg überschrieben werden. Ein Download ist unbestätigt: die Frage „Datei angekommen?“ bleibt stehen.
  if (weg === 'datei' || weg === 'geteilt') { try { markiereGespeichert(mark); } catch (_) {} }
  // Persistenz Stück 5 (Nachtrag 08.08.2026): „Datei ist geschrieben" reicht als Begründung NICHT —
  // scheitert dieser Mirror-Schreibversuch, bleibt im internen Speicher ein Stand unter dem ALTEN
  // Passwort zurück, während die Datei schon das neue trägt. Ein späterer Boot-Wiedereinstieg böte
  // dann den falschen Stand an. Sichtbar machen statt stillschweigend hinnehmen.
  if (internerSpeicherModus() && !(await _internMitschreiben(null))) return (weg === 'datei' || weg === 'geteilt') ? 'gewechselt-nur-datei' : 'gewechselt-unbestaetigt';
  return 'gewechselt';
}

/* ════════════════════════════════════════════════════════════════════════════
   D43 / U2-ADR-015 — Etappe 0: Capability-Gerüst + Speicher-Abstraktion (VdStore)
   ────────────────────────────────────────────────────────────────────────────
   Zwei-Ebenen-Persistenz (U2-ADR-015): der laufende Arbeitsstand lebt intern,
   verschlüsselt in IndexedDB; die `.vivodepot`-Datei ist bewusster Export/Backup.
   Diese Etappe legt NUR die Fundamente — KEINE Funktionsänderung, keine Senke ist
   noch umgelenkt (das ist Etappe 1). Sie liefert:
     • Fähigkeits-Erkennung (IndexedDB / Service Worker / File-System-Access),
       NIE Geräte-/UA-Schnüffeln (ADR-Auflage 5);
     • die Modus-Weiche „interner Speicher (gehostet)" vs. „Datei-Modus (Desktop)";
     • die schmale Speicher-Abstraktion VdStore hinter EINER Schnittstelle, mit
       zwei capability-gewählten Backends: echtes IndexedDB im Browser, ein
       In-Memory-Backend (RAM) als Rückfall (Node-Test / Privatmodus / kein IDB).
   KEINE Krypto hier: der `cipherBlob` ist der fertige v3-Umschlag aus
   depotSerialisieren() — byte-identisch, nur das Transportmittel wechselt. */

// — Fähigkeits-Erkennung — defensiv (wirft nie), reine Feature-Detektion —
function hatIndexedDB() {
  try { return typeof indexedDB !== 'undefined' && indexedDB != null; } catch (_) { return false; }
}
function hatServiceWorker() {
  try { return typeof navigator !== 'undefined' && !!navigator && 'serviceWorker' in navigator; } catch (_) { return false; }
}
function hatDateiSpeichernPicker() {
  try { return typeof window !== 'undefined' && !!window && 'showSaveFilePicker' in window; } catch (_) { return false; }
}
// file:// ist Protokoll-/Origin-Detektion (Capability), KEIN UA-Sniffing. Auf
// file:// ist IndexedDB je nach Browser gesperrt/unzuverlässig → Datei-Modus.
function _istDateiHerkunft() {
  try {
    var loc = (typeof location !== 'undefined' && location) ? location
            : (typeof window !== 'undefined' && window && window.location) ? window.location : null;
    return !!loc && loc.protocol === 'file:';
  } catch (_) { return false; }
}
// Nachtrag (Gesamtumbau 08.08.2026, Zug 2) — echte Funktionsprobe statt reiner Existenzprüfung.
// `hatIndexedDB()` prüft nur, ob das Objekt existiert — nicht, ob ein Schreibversuch tatsächlich
// gelingt (die Safari-förmige Lücke aus dem Nachtrag-Bericht 08.08.: IndexedDB vorhanden,
// `open()` scheitert trotzdem). Der Knoten synchron↔asynchron wird NICHT durch einen Umbau von
// `internerSpeicherModus()` selbst gelöst (das bliebe synchron, jeder bestehende Aufrufer
// unverändert), sondern dadurch, dass die Probe EINMAL im Hintergrund läuft und ihr Ergebnis in
// dieser Variable ablegt. `internerSpeicherModus()` liest sie synchron mit — null (noch keine
// Rückmeldung) ändert nichts am heutigen Verhalten; erst ein bestätigtes `false` kippt die Weiche.
let _internSpeicherProbeErgebnis = null;   // null=ausstehend · true=funktionsfähig · false=bestätigt kaputt
let _internSpeicherHinweisSichtbar = false;   // Probe meldet: kein automatisches Speichern; der Willkommensschirm zeigt den Hinweis im Fluss
let _internSpeicherProbeGelaufen = false;  // Einmal pro Sitzung (Memoisierung wie persistAnfragen)
// Modus-Weiche: interner verschlüsselter Speicher, wenn IndexedDB nutzbar UND die
// Funktionsprobe (falls schon zurück) keinen bestätigten Fehlschlag meldet.
// Auftrag „die pauschale Flagge weicht der Probe" (12.09.2026, gemessen gegen
// file://: tests/e2e/dieselbe Messung wie im Bericht sichern-je-browser-je-lauf) — vorher
// stand hier zusätzlich `&& !_istDateiHerkunft()`: ein `file://`-Ursprung wurde PAUSCHAL
// abgewiesen, OHNE dass die Funktionsprobe ihn je gesehen hätte (sie selbst hatte
// denselben pauschalen Fang, s. internSpeicherFunktionsprobe()). Live gemessen (Playwright,
// Chromium/Firefox/WebKit, echter Prozess-Neustart mit demselben Profil): IndexedDB
// funktioniert unter `file://` in allen drei Engines UND übersteht einen echten Neustart —
// die Annahme "file:// ⇒ IndexedDB unbrauchbar" hielt der Messung nicht stand. Jetzt
// entscheidet allein die Probe (unten), nicht das Protokoll in der Adresszeile.
function internerSpeicherModus() {
  if (_internSpeicherProbeErgebnis === false) return false;
  return hatIndexedDB();
}
// Der Probe-Testrecord trägt eine Sentinel-ID, die nie mit einer echten depotUUID (v4) kollidiert.
const _INTERN_PROBE_ID = '__funktionsprobe__';
// Öffnen, schreiben, zurücklesen, löschen — über dieselbe VdStore-Abstraktion, die auch ein echter
// Depot-Save nutzt (kein separater Prüfpfad, der etwas anderes misst als den echten). Best-effort:
// wirft nie, räumt sich selbst auf (auch im Fehlerfall, damit kein Test-Record liegen bleibt).
// Test-Zugriff: Boot ruft die Probe unbedingt an (internSpeicherProbeStarten aus booteEingang) —
// ein Test, der die Probe gezielt gegen eine ANDERE Senke erneut stellen will, muss die Memoisierung
// zurücksetzen können, sonst gewinnt der Boot-Aufruf immer (er lief zuerst, synchron vor jedem Await).
function _internSpeicherProbeZuruecksetzen() { _internSpeicherProbeGelaufen = false; _internSpeicherProbeErgebnis = null; }
// Gemessen (Nachtrag 08.08.2026, während des Baus): die Probe darf NICHT über VdStore/VDSTORE_DB
// laufen. `internerStandMeta()`/`VdStore.liste()` lesen densel­ben Object Store 'depots' und sortieren
// nach `gespeichert_am` — läuft die Probe (schreiben → lesen → löschen) NEBENHER, während ein
// Boot-Vorgang genau diese Liste abfragt, kann er auf den Probe-Datensatz treffen, bevor er wieder
// gelöscht ist: `cipherBlob: 'probe'` ist kein gültiger v3-Umschlag → „Interner Stand beschädigt".
// Das ist kein Test-Artefakt, sondern dieselbe Race auch in einer echten Sitzung denkbar. Die Probe
// bekommt darum eine EIGENE, von VDSTORE_DB komplett getrennte Datenbank — sie prüft damit weiterhin
// ehrlich, ob dieser Browser IndexedDB tatsächlich öffnen/schreiben/lesen/löschen kann (dieselbe
// Fähigkeit, dasselbe Backend-Verhalten), nur ohne jede Berührung des echten Depot-Bestands.
var _PROBE_DB = 'vivodepot-funktionsprobe';
function _probeOeffnen() {
  return new Promise(function (resolve, reject) {
    var req;
    try { req = indexedDB.open(_PROBE_DB, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains('probe')) db.createObjectStore('probe', { keyPath: 'id' });
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('funktionsprobe-oeffnen')); };
    req.onblocked = function () { reject(new Error('funktionsprobe-blockiert')); };
  });
}
async function internSpeicherFunktionsprobe() {
  if (_internSpeicherProbeGelaufen) return _internSpeicherProbeErgebnis;
  _internSpeicherProbeGelaufen = true;
  // Auftrag (12.09.2026): kein pauschaler `_istDateiHerkunft()`-Fang mehr hier — die
  // Probe soll GENAU DAS live prüfen, was der Name verspricht, auch unter `file://`. S.
  // Kopf-Kommentar an internerSpeicherModus().
  if (!hatIndexedDB()) { _internSpeicherProbeErgebnis = false; return false; }
  let db;
  try {
    db = await _probeOeffnen();
    const gelesen = await new Promise(function (resolve, reject) {
      var tx = db.transaction('probe', 'readwrite');
      tx.onabort = function () { reject(tx.error || new Error('funktionsprobe-abgebrochen')); };
      tx.onerror = function () { reject(tx.error || new Error('funktionsprobe-schreiben')); };
      var store = tx.objectStore('probe');
      store.put({ id: _INTERN_PROBE_ID, stempel: Date.now() });
      var rq = store.get(_INTERN_PROBE_ID);
      rq.onsuccess = function () { store.delete(_INTERN_PROBE_ID); resolve(rq.result); };
      rq.onerror = function () { reject(rq.error || new Error('funktionsprobe-lesen')); };
    });
    _internSpeicherProbeErgebnis = !!(gelesen && gelesen.id === _INTERN_PROBE_ID);
  } catch (_) {
    _internSpeicherProbeErgebnis = false;
  } finally {
    try { if (db && db.close) db.close(); } catch (_) {}
  }
  return _internSpeicherProbeErgebnis;
}
