
/* Die Zusage am Ergebnis (SHL-EINMALIG-OHNE-TRAEGER): „Einmal abrufbar“ nur bei erkannter Ablage, sonst „Nicht einmalig“,
   beide mit dem Datum. Ein Chip über dem Link, kein weiterer Hinweissatz; Knoten mit textContent. */
function _linkPromiseShow(out, einmalig, bis) {
  const chip = document.createElement('p');
  chip.id = 'link-share-einmalig';
  chip.className = 'chip link-share-einmalig-' + (einmalig === 'ja' ? 'ja' : 'nein');
  chip.setAttribute('data-einmalig', einmalig === 'ja' ? 'ja' : 'nein');
  chip.textContent = String((einmalig === 'ja' ? _linkText('zusageEinmalig') : _linkText('zusageNichtEinmalig')) || '').replace('{datum}', _datumDeutsch(bis));   // wie jede Datumsanzeige im Kern (U2-ADR-337: Sprachregel noch nicht gelesen)
  out.insertBefore(chip, out.firstChild || null);
}
// Der Umfang im Vermerk „Herausgegeben“ nennt, wohin der Link zeigt und was er zusagt (V7 des L5-Berichts).
/* Auflage Krypto A2, 18.12.2026: ging das PDF als zweite Datei mit, nennt der Umfang es, damit die Weitergabe-Liste zeigt, was die
   Stelle bekommen hat. Probe: tests/shl-zwei-dateien-kern.test.js [A2]. */
function _linkScope(umfang, teile) {
  const mitPdf = Array.isArray(teile && teile.jwes) ? String(_linkText('vermerkMitPdf') || '') : '';
  return mitPdf ? (umfang ? umfang + ' · ' + mitPdf : mitPdf) : umfang;
}
function _linkNoteScope(umfang, info) {
  if (!info || !info.host) return umfang;
  const zusage = String((info.einmalig === 'ja' ? _linkText('zusageEinmalig') : _linkText('zusageNichtEinmalig')) || '').replace('{datum}', _datumDeutsch(info.bis || ''));
  const zusatz = String(_linkText('vermerkLink') || '').replace('{host}', info.host) + ' · ' + zusage;
  return umfang ? umfang + ' · ' + zusatz : zusatz;
}

/* Die Wahl des Freigabewegs (QP B7, U2-ADR-047 Korrektur Punkt 1): beide Wege aus crypto/health-link.js, der direkte vorgewählt. Sie wirkt erst beim Bauen des Links: die verschlüsselte Datei ist für beide Wege dieselbe, nur das
   Flag im Link folgt der Wahl; wer die Datei schon gesichert hat, sichert sie nicht neu. Ohne Wahl im Dialog gilt die Voreinstellung.
 */
function _linkWayHTML() {
  const teil = (weg, text, an) => '<button type="button" class="' + escapeAttr(an ? 'einst-opt aktiv' : 'einst-opt') + '" id="link-weg-' + weg +
    '" aria-pressed="' + escapeAttr(an ? 'true' : 'false') + '">' + escapeHTML(text) + '</button>';
  let h = '<p id="link-weg-label">' + escapeHTML(_linkText('wegLegende')) + '</p>';
  // Muster 20 verlangt gleich breite Teile: .gleich-breit an der Knopfreihe.
  // Muster 20 verlangt Luft zum Hauptknopf: die Zeile der Einstellungen (.einst-zeile) trägt den Abstand oben und unten.
  h += '<div class="einst-zeile"><div class="einst-knopfreihe gleich-breit" id="link-weg-wahl" role="group" aria-labelledby="link-weg-label">';
  h += teil('direkt', _linkText('wegDirekt'), true);
  h += teil('manifest', _linkText('wegManifest'), false);
  h += '</div></div>';
  // Leitfaden 5.27 (Dezente Erklärung, 14.11.2026): EINE gedämpfte Zeile unter der Wahl, der Halbsatz der gewählten Antwort.
  h += '<p class="einst-hint" id="link-weg-folge">' + escapeHTML(_linkText('wegFolgeDirekt')) + '</p>';
  // Muster 12: die Wahl ist selten nötig und steht zugeklappt hinter „Weitere Angaben ›“, direkt über „Freigabe-Link erzeugen“; zugeklappt gilt Direkt.
  return weitereAngabenHTML('link-weg', _linkText('wegWeitere'), h, false);
}
// Muster 20 der Musterseite (Eins aus 2 bis 4): das Segment der Einstellungen, der gewählte Teil gefüllt.
function _linkWaySet(box, weg) {
  ['direkt', 'manifest'].forEach((w) => {
    const b = box.querySelector('#link-weg-' + w);
    if (!b) return;
    if (b.classList) b.classList.toggle('aktiv', w === weg);
    b.setAttribute('aria-pressed', w === weg ? 'true' : 'false');
  });
  const folge = box.querySelector('#link-weg-folge');
  if (folge) folge.textContent = weg === 'manifest' ? _linkText('wegFolgeManifest') : _linkText('wegFolgeDirekt');
}
function _linkWayChosen(box) {
  if (box && box.querySelector && box.querySelector('#link-weg-fest')) return 'manifest';
  const m = box && box.querySelector ? box.querySelector('#link-weg-manifest') : null;
  return m && m.getAttribute && m.getAttribute('aria-pressed') === 'true' ? 'manifest' : 'direkt';
}

function _linkCopyAndQr(out, uri) {
  out.textContent = '';
  const hinweis = document.createElement('p');
  hinweis.textContent = String(_linkText('ergebnisLabel') || '');
  out.appendChild(hinweis);
  const zeile = document.createElement('p');
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'btn';
  knopf.id = 'link-share-kopieren';
  knopf.textContent = String(STRINGS.linkKopierenKnopf || '');
  zeile.appendChild(knopf);
  out.appendChild(zeile);
  let qrBox = null;
  if (typeof window !== 'undefined' && typeof window.qrcode === 'function') {
    try {
      const q = window.qrcode(0, 'M');
      q.addData(uri);
      q.make();
      qrBox = document.createElement('div');
      qrBox.className = 'qr-teil';
      qrBox.id = 'link-share-qr';
      const bild = document.createElement('img');
      bild.src = qrImageAddress(q);
      bild.alt = String(_linkText('ergebnisLabel') || '');
      qrBox.appendChild(bild);
      out.appendChild(qrBox);
    } catch (e) { qrBox = null; /* ohne QR bleiben „Link kopieren“ und „Link anzeigen“ */ }
  }
  const auf = document.createElement('details');
  auf.id = 'link-share-link-anzeigen';
  const kopf = document.createElement('summary');
  kopf.textContent = String(STRINGS.linkAnzeigen || '');
  const link = document.createElement('p');
  link.id = 'link-share-uri';
  link.className = 'einst-hint';
  link.textContent = uri;
  auf.appendChild(kopf);
  auf.appendChild(link);
  out.appendChild(auf);
  const kopiert = () => { if (ui && ui.toast) ui.toast(STRINGS.linkKopiert, 'ok'); };
  const perAuswahl = () => {
    try {
      auf.open = true;
      const bereich = document.createRange();
      bereich.selectNodeContents(link);
      const auswahl = window.getSelection();
      auswahl.removeAllRanges();
      auswahl.addRange(bereich);
      if (document.execCommand && document.execCommand('copy')) kopiert();
    } catch (e) { /* der Link steht aufgeklappt und ausgewählt da */ }
  };
  knopf.onclick = () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(uri).then(kopiert, perAuswahl);
      } else perAuswahl();
    } catch (e) { perAuswahl(); }
  };
}

/* „Link senden“ für eine Ausgabe, die sonst als Datei hinausginge (L1b; Produktverantwortung 19.10.2026: „link senden
   freigegeben“). Verschlüsselt GENAU die Bytes der Datei (crypto/health-link.js bzw. antwortLinkTeile), der Dialog ist derselbe wie bei
   „Sicher weitergeben“. Ohne Einführungssatz und mit dem kurzen Gültig-Satz (Vorschau vom 19.10.2026). */
async function flowLinkSenden(teileBauen, beschriftung, opt) {
  // `opt.amEnde` (optional): läuft, wenn kein Link entstand (nicht freigegeben, Fehler beim Bau, Dialog ohne Link geschlossen); eine Kette geht so weiter.
  const amEnde = () => { if (opt && typeof opt.amEnde === 'function') opt.amEnde(); };
  if (!LINK_SENDEN_FUER_AUSZUEGE) return amEnde();
  const vb = await vereinbarungFreigabeHolen(_linkShare('way'));   // MyTerms Teil D, wie „Sicher weitergeben“
  if (vb === false) return amEnde();
  let teile;
  try { teile = await teileBauen({ label: String(beschriftung || '').slice(0, 80) }); }
  catch (err) { ui.toast(STRINGS.importUngueltig, 'fehler'); return amEnde(); }
  // Herausgegeben (25.10.2026): wie bei „Sicher weitergeben“ erst NACH dem Schließen fragen, und nur, wenn ein Link entstand.
  // `opt.nachfrage` ({ weg, vorbelegung }) nennt der Aufrufer; Weg-Name wie in seiner Sperre.
  const n = (opt && opt.nachfrage) || { weg: 'link-senden' };
  let link = null;   // { host, einmalig, bis, kennung } des zuletzt gebauten Links
  let ablageKennung = null;   // der Eintrag mit dem Lösch-Code, wenn die Ablage einen gab (Nachtrag U2-ADR-183)
  const umfang = (n.vorbelegung && n.vorbelegung.umfang) || String(beschriftung || '');
  _linkDialog(teile, {
    titel: STRINGS.linkSendenKnopf,
    gueltigBis: STRINGS.linkSendenGueltigBis,
    loeschCodeAblegen: (host, loesch, exp) => uebergabeAblageVermerken({ kennung: (vb && vb.kennung) || ablageKennung, host, loesch, umfang, weg: formatHerkunftKennung(n.weg), exp }),
    linkGebaut: (uri, info) => { _weitergabeHinausWenn(vb, 'gesendet'); link = info || {}; if (link.kennung) ablageKennung = link.kennung; if (opt && typeof opt.linkGebaut === 'function') opt.linkGebaut(uri); },
    geschlossen: () => {
      if (!link) return amEnde();
      // TODESFALL B: ein Aufrufer, der nach dem Link weitergeht (das PDF mit dem Link), übernimmt auch die Nachfrage.
      if (opt && typeof opt.nachDemLink === 'function') return opt.nachDemLink();
      const v = Object.assign({}, n.vorbelegung || {}, ablageKennung ? { kennung: ablageKennung } : {});
      v.umfang = _linkNoteScope(v.umfang, link);
      _nachWeitergabeNachfragen(n.weg, 'gesendet', vb, v);
    },
  });
}

/* Die Wahl nach „Antworten“ bzw. „Herausgeben“ (L1b): „Herunterladen“ geht unverändert den bisherigen Weg, „Link senden“ den
   Dialog oben. Im Körper steht nur der Dateiname (Vorschau vom 19.10.2026). Drei Knöpfe passen auf einem Telefon nicht in eine
   Zeile; die Knopfleiste bricht dort um (Erscheinungsbild, `.modal-aktionen`).
   In der Vorführung gibt es keine Wahl: die Station zeigt die Datei (dateiAusgeben zeigt dort an), und ein Link legte Daten
   auf der Ablage ab.
   Der dritte Weg „Als QR zeigen“ (`qrZeigen`, Antwort, 16.11.2026) ist optional; fehlt `linkSenden` (unsignierte Antwort), steht er
   an dessen Stelle.
   TODESFALL B (20.11.2026): mit `pdfAusgeben` (die Antwort) wird „Als PDF“ der zweite Knopf und die QR-Serie der dritte; „Link senden“
   bleibt als Zweitweg der Datei ein Textknopf links (wie B3). Unter dem Dateinamen steht dann, dass das PDF nicht verschlüsselt ist,
   und, wenn `pdfAusgeben.hinweis` gesetzt ist, dass das PDF zuerst einen Link braucht (die Zieldatei passt nicht in den QR). */
/* Alle drei Wege einer Herausgabe (Regel Maschine, PDF, QR; 28.11.2026), an einer Stelle: die Datei, ihr PDF und der Link mit QR-Code,
   der genau die Bytes dieser Datei verschlüsselt (crypto/health-link.js). Jeder Ausgabeweg, der eine Datei herausgibt, ruft diesen Helfer, statt die
   Wahl selbst zu bauen: die Registry-Formate (flowFormatExport), ISiK und KBV-PKA. `weg` ist die Kennung der Herausgabe für die Nachfrage.
   Jeder Aufruf baut seinen eigenen Link aus seinem eigenen Blob (crypto/health-link.js: je Aufruf ein frischer Schlüssel, nie geteilt).
   `linkOpt` (optional) geht an flowLinkSenden: eine Kette (KBV-PKA, ein Bündel nach dem anderen) geht mit `nachDemLink` und `amEnde` erst
   weiter, wenn der Link-Dialog zu ist. Probe: tests/export-drei-wege-alle-formate.test.js. */
function _herausgabeDreiWege({ titel, dateiname, blob, mime, weg, herunterladen, pdf, linkOpt, abgebrochen }) {
  const link = !LINK_SENDEN_FUER_AUSZUEGE ? undefined : () => flowLinkSenden((o) => _calledFormat('keyedLink', 'from-file')(blob, Object.assign({ mime }, o)), titel,
    Object.assign({ nachfrage: { weg, vorbelegung: { umfang: titel } } }, linkOpt));
  return _ausgabeWegWaehlen(titel, dateiname, herunterladen, link, undefined, pdf, undefined, abgebrochen);
}
// `abgebrochen` (optional): läuft, wenn die Person die Wahl schließt, ohne einen Weg zu nehmen (Abbrechen, Kreuz, Escape).
// `senden` (optional): „An eine Stelle senden“ als weiterer Textknopf (Nachtrag zu U2-ADR-512).
function _ausgabeWegWaehlen(titel, dateiname, herunterladen, linkSenden, qrZeigen, pdfAusgeben, nebenweg, abgebrochen, senden) {
  if (imVorfuehrung()) return herunterladen();
  const wege = [
    pdfAusgeben && { label: STRINGS.antwortPdfKnopf, tun: pdfAusgeben },
    !pdfAusgeben && linkSenden && { label: STRINGS.linkSendenKnopf, tun: linkSenden },
    qrZeigen && { label: STRINGS.antwortQrKnopf, tun: qrZeigen },
  ].filter(Boolean);
  if (!wege.length && !senden) return herunterladen();
  const aktion = (w) => w && { label: w.label, handler: (s) => { s(); w.tun(); } };
  const linkNeben = !!(pdfAusgeben && linkSenden);
  // „An eine Stelle senden“ (Nachtrag zu U2-ADR-512, 29.11.2026): nur, wenn eine signiert eingelassene Gegenstelle die Art annimmt.
  // Feste IDs je Knopf (keine zur Laufzeit gebaute ID, tools/doppelte-ids-pruefen.js).
  const nebenKnoepfe = (linkNeben ? '<button type="button" class="btn-text" id="ausgabe-link-senden">' + escapeHTML(STRINGS.linkSendenKnopf) + '</button>'
    : (nebenweg ? '<button type="button" class="btn-text" id="ausgabe-nebenweg">' + escapeHTML(nebenweg.label) + '</button>' : ''))
    + (senden ? '<button type="button" class="btn-text" id="ausgabe-senden">' + escapeHTML(STRINGS.austauschSendenKnopf) + '</button>' : '');
  const schliessen = ui.modal({
    titel,
    koerperHTML: '<p class="einst-hint" id="ausgabe-datei">' + escapeHTML(dateiname) + '</p>'
      + (pdfAusgeben ? '<p class="einst-hint" id="ausgabe-pdf-hinweis">' + escapeHTML(STRINGS.antwortPdfUnverschluesselt) + '</p>' : '')
      + ((pdfAusgeben && pdfAusgeben.hinweis) ? '<p class="einst-hint" id="ausgabe-pdf-link-zuerst">' + escapeHTML(String(pdfAusgeben.hinweis)) + '</p>' : ''),
    primaerLabel: STRINGS.herunterladenKnopf,
    onPrimaer: (s) => { s(); herunterladen(); },
    zweitAktion: aktion(wege[0]),
    drittAktion: aktion(wege[1]),
    onAbbrechen: typeof abgebrochen === 'function' ? abgebrochen : undefined,
    nebenwegHTML: nebenKnoepfe || undefined,
  });
  const dok = (typeof document !== 'undefined' && document.getElementById) ? document : null;
  const neben = (linkNeben && dok) ? dok.getElementById('ausgabe-link-senden') : null;
  if (neben) neben.onclick = () => { if (typeof schliessen === 'function') schliessen(); linkSenden(); };
  // `nebenweg` ({ label, tun }, optional): ein weiterer Weg derselben Angaben als Textknopf, wo kein „Link senden“ daneben steht.
  const weiter = (!linkNeben && nebenweg && typeof document !== 'undefined' && document.getElementById) ? document.getElementById('ausgabe-nebenweg') : null;
  if (weiter) weiter.onclick = () => { if (typeof schliessen === 'function') schliessen(); nebenweg.tun(); };
  const sendenKnopf = (senden && dok) ? dok.getElementById('ausgabe-senden') : null;
  if (sendenKnopf) sendenKnopf.onclick = () => { if (typeof schliessen === 'function') schliessen(); senden(); };
}

/* Der Host der Ablage, sichtbar vor dem Link (Befund SHL-ABLAGE-URL-UNGEPRUEFT, 07.10.2026). Ohne innerHTML: Knoten mit
   textContent. Ist der Host nicht die Ablage dieser Fassung (_depositPage, Branding-Wert ablageHost), steht ein Hinweis dabei. */
function _linkHostConfirm(out, host, weiter) {
  out.textContent = '';
  const zeile = document.createElement('p');
  zeile.textContent = String(_linkText('hostBestaetigen') || '').replace('{host}', host);
  out.appendChild(zeile);
  let erwartet = null;
  try { erwartet = new URL(_depositPage()).host; } catch (e) { erwartet = null; }
  if (host !== erwartet) {
    const hinweis = document.createElement('p');
    hinweis.className = 'einst-hint';
    hinweis.textContent = String(_linkText('hostFremd') || '');
    out.appendChild(hinweis);
  }
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'btn';
  knopf.id = 'link-share-host-ok';
  knopf.textContent = String(_linkText('hostKnopf') || '');
  knopf.onclick = weiter;
  out.appendChild(knopf);
  knopf.focus();
}

/* ── Mappe Upload-Flow (U2-ADR-013 Schritt 3) ────────────────────────────────────
   capture-Input → Datei lesen → Bilder verkleinern (1600 px lange Kante, JPEG 0,85;
   PDFs roh) → Metadaten-Modal (Beschriftung, optionale Bereichs-Knopfreihe + „Allgemein",
   sensibel) → mappeEintragHinzufuegen → Übersicht neu. Bild-Skalierung/FileReader sind
   browser-only; die Maße-Mathematik und die Knopfreihe sind reine, testbare Funktionen. */
const MAPPE_MAX_KANTE = 1600;
const MAPPE_JPEG_QUALITAET = 0.85;

// Reine Funktion: Zielmaße für die Begrenzung der langen Kante (kein Hochskalieren).
function bildSkalierungsMasse(breite, hoehe, maxKante) {
  const max = maxKante || MAPPE_MAX_KANTE;
  const b = Number(breite) || 0, h = Number(hoehe) || 0;
  const lang = Math.max(b, h);
  if (lang === 0 || lang <= max) return { breite: b, hoehe: h };
  const f = max / lang;
  return { breite: Math.round(b * f), hoehe: Math.round(h * f) };
}
// Rohe Bytegröße einer Data-URL (aus dem Base64-Anteil). Reine Funktion.
function dataUrlGroesse(dataUrl) {
  const s = String(dataUrl || '');
  const i = s.indexOf(',');
  const b64 = i >= 0 ? s.slice(i + 1) : '';
  const pad = (b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0));
  return b64.length ? Math.floor(b64.length * 3 / 4) - pad : 0;
}
// Zug 4b (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — Data-URL → Blob, OHNE `fetch()` (im eigenen
// Kern verboten, U2-ADR-009/G11-Netzcode-Wächter) — reiner String-/Byte-Umbau wie `base64ToBytes`.
// `null` bei unlesbarer Form, statt zu werfen — Aufrufer entscheiden selbst über den Fehlerweg.
function dataUrlZuBlob(dataUrl) {
  const m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const mime = m[1] || 'application/octet-stream';
  try {
    const bytes = m[2] ? base64ToBytes(m[3]) : new TextEncoder().encode(decodeURIComponent(m[3]));
    return new Blob([bytes], { type: mime });
  } catch (e) { return null; }
}
// Bereichs-Knopfreihe: alle Bereiche plus „Allgemein" (Default). Reine HTML-Funktion.
function mappeBereichKnopfreiheHTML(aktiv) {
  const akt = aktiv || MAPPE_BEREICH_DEFAULT;
  let h = '<div class="mappe-bereich-wahl" id="mappe-bereich">';
  h += '<button type="button" class="mappe-bereich-opt' + (akt === MAPPE_BEREICH_DEFAULT ? ' aktiv' : '') +
    '" data-bereich="' + MAPPE_BEREICH_DEFAULT + '">' + escapeHTML(STRINGS.mappeBereichAllgemein) + '</button>';
  for (const s of bereicheAlle()) {   // A389: die Mappe-Bereichswahl bietet angedockte Bereiche an
    h += '<button type="button" class="mappe-bereich-opt' + (akt === s.id ? ' aktiv' : '') +
      '" data-bereich="' + escapeHTML(s.id) + '">' + escapeHTML(s.label) + '</button>';
  }
  return h + '</div>';
}

// Datei → Data-URL (FileReader). Browser.
function dateiZuDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error || new Error('FileReader'));
    r.readAsDataURL(file);
  });
}
// Bild verkleinern (lange Kante MAPPE_MAX_KANTE → JPEG). Nicht-Bilder (PDF) roh zurück. Browser.
function bildVerkleinern(dataUrl, mime) {
  if (!/^image\//.test(mime || '')) return Promise.resolve({ inhalt: dataUrl, mime: mime || '' });
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const z = bildSkalierungsMasse(img.naturalWidth || img.width, img.naturalHeight || img.height, MAPPE_MAX_KANTE);
        const cv = document.createElement('canvas');
        cv.width = z.breite; cv.height = z.hoehe;
        cv.getContext('2d').drawImage(img, 0, 0, z.breite, z.hoehe);
        resolve({ inhalt: cv.toDataURL('image/jpeg', MAPPE_JPEG_QUALITAET), mime: 'image/jpeg' });
      } catch (e) { resolve({ inhalt: dataUrl, mime: mime || '' }); }   // Fallback: roh
    };
    img.onerror = () => resolve({ inhalt: dataUrl, mime: mime || '' });
    img.src = dataUrl;
  });
}
// Mappe M1 (14.11.2026, Befund MAPPE-5MB-JE-ABLAGE): eine Grenze je Ablage gibt es nicht mehr. Ein mehrseitiger Farbscan, ein
// Jahresauszug oder ein Gutachten als PDF liegt oft über 5 MB; die Person bekam nur „zu groß“ und keinen Weg weiter. Es gilt der
// Rest bis zur Gesamtgrenze unten (mappeFreierPlatzBytes); wer darüber liegt, liest die Zahl und den Weg „Platz schaffen“.
// Die 5 MB bleiben nur für den Link-Weg (LINK_MAX_BYTES). Die Pod-Brücke nimmt für einen Link eine verschlüsselte Datei bis
// 8 MB an (pod/chiffrat-pruefen.js, GRENZE.link); ein Eintrag von 5 MB ist als JWE in base64url etwa 6,7 MB groß. Die Ablage auf
// share.vivodepot.de (U2-ADR-183) nimmt je Datei höchstens 512 KB an (ihre Seite upload.js); größere Einträge gehen dort nicht durch.
const LINK_MAX_BYTES = 5 * 1024 * 1024;   // 5 MB je Link

// Gesamt-Depot-Obergrenze („Speichergrenzen", 12.08.2026, Zug 0+2). GEMESSEN, nicht
// geschätzt: `_bytesAlsBinaerstring` (S17-Chunking) und der Serialisierungspfad scheitern in
// Chromium/Node real ab ~510–520 MB (`RangeError: Invalid string length` — V8s String-Länge-Limit,
// 2^29 Zeichen ≈ 512 MB), in Firefox erst deutlich später (≥ 800 MB, nicht mehr erreicht). Chromium
// ist damit der bindende, strengere Fall. Ein Textdepot ohne Mappe-Anhänge ist verschwindend klein
// (vollständig ausgefülltes Referenzdepot ≈ 80 KB) — praktisch die GESAMTE Depotgröße kommt aus
// Mappe-Anhängen. Sicherheitsabstand zum gemessenen Kipppunkt (≈ 510 MB): der Umschlag verdoppelt
// die Nutzlast (Base64 + JSON-Hülle, Faktor ~1,35) und der Browser hält beim Verschlüsseln
// zeitweise Klartext UND Chiffrat gleichzeitig im Speicher — beides frisst vom selben
// String-Längen-Spielraum, bevor überhaupt die IndexedDB-Quota (separat, browser-/geräteabhängig,
// s. Zug 3) ins Spiel kommt. HARTE GRENZE 200 MB lässt gut das Zweieinhalbfache Luft; WARNSCHWELLE
// 150 MB (75 % der harten Grenze) gibt Zeit zu handeln, bevor die Ablage verweigert wird — kein
// Wert für sich, sondern aus derselben Messung abgeleitet. Neuverschlüsselungsdauer bei diesen
// Größen bleibt unauffällig (S16, 09.08.2026: ~20 ms/MB, linear, keine eigene Bremsschwelle nötig).
const MAPPE_GESAMT_WARNSCHWELLE_BYTES = 150 * 1024 * 1024;
const MAPPE_GESAMT_HARTE_GRENZE_BYTES = 200 * 1024 * 1024;
