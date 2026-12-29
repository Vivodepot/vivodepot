
// Die eine Meldung an jeder Sperre.
function vorfuehrungSperreMelden() {
  try { if (typeof ui !== 'undefined' && ui.toast) ui.toast(_vorfuehrungText('gesperrt'), 'info'); } catch (_) {}
}

/* Das Urteil des Validators über genau diese Datei, über ihr (01.10.2026): gezeigt heißt Datei UND Prüfergebnis an derselben Stelle.
   Die Zeile backt der Bau der Demo aus dem Bericht des Validator-Laufs; der Link führt relativ zum vollständigen Bericht. Nur ein
   relativer Pfad wird verlinkt — alles andere bleibt Text. */
function _vorfuehrungPruefungHTML(p) {
  if (!p || typeof p.text !== 'string' || !p.text) return '';
  const href = String(p.href || '');
  const link = (/^[\w./-]+$/.test(href) && !/^\//.test(href) && p.linkText)
    ? ' <a href="' + escapeHTML(href) + '" target="_blank" rel="noopener">' + escapeHTML(p.linkText) + '</a>' : '';
  return '<p class="vorfuehrung-pruefung">' + escapeHTML(p.text) + link + '</p>';
}

/* Eine verschlüsselte Antwort (JWE, Compact Serialization) so, wie sie hinausginge (06.10.2026): lesbar ist allein der geschützte Kopf —
   Verfahren und eine zufällige Kennung je Antwort, kein Aktenzeichen (U2-ADR-520 Nr. 3) —, der Rest ist Chiffrat. Bis dahin zeigte der Dialog bei application/jose nur den Dateinamen, weil der Typ
   nicht auf den Textfilter passte; die Demo bewies damit nicht, dass etwas Verschlüsseltes entsteht. Die Füllung (`pad`) ist Länge, kein
   Inhalt, und steht nur gezählt da. REIN; null, wenn der Text kein JWE ist. */
function vorfuehrungJweAuszug(text) {
  const teile = String(text || '').split('.');
  if (teile.length !== 5) return null;
  let kopf;
  try {
    kopf = JSON.parse(_jwsB64uToString(teile[0]));
  } catch (_) { return null; }
  if (!kopf || typeof kopf !== 'object') return null;
  const lesbar = {};
  /* Gekürzt wird jeder lange Wert, nicht nur `pad` (Wort der Gegenlesung 06.10.2026): ein Kopf mit einem zusätzlichen langen Feld kommt
     nicht ungekürzt in die Anzeige. Der Kopf ist im JWE ohnehin Klartext; entschlüsselt wird hier nichts. */
  const kurz = (v) => { const t = (typeof v === 'string') ? v : JSON.stringify(v); return t.length > 64 ? t.slice(0, 48) + '… (' + t.length + ')' : v; };
  for (const [k, v] of Object.entries(kopf)) lesbar[k] = (k === 'pad') ? '… (' + String(v).length + ')' : kurz(v);
  const ct = teile[3];
  const headed = (name, text) => [_vorfuehrungText(name), text].filter(Boolean);
  return [...headed('ausgabeKopf', ''), JSON.stringify(lesbar, null, 2)].join('\n') + '\n\n'
    + [...headed('ausgabeChiffrat', ''), '(' + ct.length + ')'].join(' ') + '\n' + (ct.length > 160 ? ct.slice(0, 160) + '…' : ct);
}

// Ansehen statt herunterladen: zeigt den Anfang dessen, was hinausginge.
// `link` (optional, 05.11.2026): ein gebauter shlink:/; darunter steht er so, wie „Link senden“ ihn zeigt (kopieren und QR).
async function _vorfuehrungAusgabeZeigen(blob, dateiname, pruefung, link) {
  let text = '';
  try {
    const typ = String((blob && blob.type) || '');
    if ((formatAngaben('showcase').readable || []).some((kind) => typ.includes(kind)) && blob.text) text = await blob.text();
    else if (typ === 'application/jose' && blob.text) text = vorfuehrungJweAuszug(await blob.text()) || '';
  } catch (_) { text = ''; }
  const auszug = text.length > 6000 ? text.slice(0, 6000) + '\n…' : text;
  try {
    ui.modal({
      titel: dateiname || '',
      koerperHTML: '<p class="einst-hint">' + escapeHTML(_vorfuehrungText('gesperrt')) + '</p>'
        + _vorfuehrungPruefungHTML(pruefung)
        + (auszug ? '<pre class="vorfuehrung-auszug">' + escapeHTML(auszug) + '</pre>' : '')
        + (link ? '<div id="vorfuehrung-link" data-link="' + escapeHTML(link) + '"></div>' : ''),
      primaerLabel: _vorfuehrungText('schliessen') || 'OK',
      onPrimaer: (s) => s(), ohneAbbrechen: true,
    });
    const box = link && document.getElementById('modal-inhalt');
    const ziel = box && box.querySelector ? box.querySelector('#vorfuehrung-link') : null;
    if (ziel) _linkCopyAndQr(ziel, link);
  } catch (_) { vorfuehrungSperreMelden(); }
}

// Die Station eines Formats zeigt den Export so, wie er im Produkt hinausginge: Besonders geschützte Angaben gehen nur mit, weil die
// Beispielperson sie in ihrem Depot freigegeben hat (`freigegeben` im Vorführ-Depot, im Kern `sensibelFelder`), wie die Bürgerin es
// selbst tut. Sie gibt nichts am Schritt der Bürgerin vorbei heraus.
function vorfuehrungDatei(format) {
  // Nur im Vorführ-Zustand. In jedem anderen Zustand — echtes Depot, gewöhnliche Vorschau — gibt es
  // keine Datei, also auch keine Freigabe am Bürgerin-Schritt vorbei (Rot-Beweis im Test).
  if (!imVorfuehrung()) return null;
  // Ohne Pauschal-Freigabe (05.11.2026): Wie beim Export im Produkt gehen sensible Angaben nur mit, wenn die
  // Beispielperson sie im Depot freigegeben hat (sensibelFelder); die Probe dazu liegt bei den Demo-Proben.
  return _formatFunction(format + '.baue@1')({});
}

// Was am Stand in den sichtbaren Ausschnitt passen muss: die Einträge, die das Modul nennt, nicht Kopf, Identifier und Zeitstempel, die
// sonst den Rahmen füllen. Ein Auszug aus DERSELBEN Datei, keine zweite Fassung: jeder Eintrag steht unverändert darin.
function vorfuehrungDateiAuszug(view) { return _calledFormat('document', 'excerpt')({ document: vorfuehrungDatei(view.format), kinds: view.excerpt }); }
function _vorfuehrungDateiZeigen(station) {
  const view = _vorfuehrungAngabe('views', station.ansicht);
  if (!view) return null;
  const zeigen = () => {
    const blob = new Blob([JSON.stringify(vorfuehrungDateiAuszug(view), null, 2)], { type: exportFormatFuerId(view.format).mime });
    // Der Dialog steht erst nach dem Lesen des Blobs; die Notiz wartet darauf (_vorfuehrungNotizNachAnsicht).
    return _vorfuehrungAusgabeZeigen(blob, view.name + ' · ' + _vorfuehrungText('auszug'), station.pruefung);
  };
  // Die Vorführung startet beim Booten; die Terminologie der Datei (TERMINOLOGY, Abschnitt Advance Directives) melden
  // erst die @vd-codeliste-Aufrufe am Ende des Kern-Verschlusses an (Region CODE-LISTEN, U2-ADR-494), nach dem Boot. Steht die Seite also gleich auf
  // dieser Station, wartet die Datei, bis das Dokument ganz gelesen ist (01.10.2026, sonst warf der Bau ohne Dialog).
  return (document.readyState === 'loading')
    ? new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true })).then(zeigen)
    : zeigen();
}

// Die gebackene Anfrage einer Demo — einmal gemerkt, dann derselbe Eintrag (Stationen 'anfrage' und 'freigabe').
function _vorfuehrungAnfrageEintrag() {
  const umschlag = AB_WERK_SHOWCASE && AB_WERK_SHOWCASE.anfrage;
  if (!umschlag) return null;
  const vorgang = umschlag.anfrage && umschlag.anfrage.vorgang;
  const da = anfragenListe().find((a) => a && a.anfrage && a.anfrage.vorgang === vorgang);
  if (da) return da;
  const r = anfrageMerken(JSON.parse(JSON.stringify(umschlag)), null);
  return r && r.ok ? r.eintrag : null;
}

function _vorfuehrungModalZu() {
  const host = document.getElementById('modal-rueck');
  const box = document.getElementById('modal-inhalt');
  if (host && host.classList) host.classList.remove('an');
  if (box) box.innerHTML = '';
  _modalHintergrundSetzen(false);
  // schließt am Modal vorbei: die Reihe der Einmal-Dialoge kommt danach dran wie nach ui.modals eigenem Schließen
  _dialogAusReihe = null;
  if (_dialogReihe.length && typeof setTimeout === 'function') setTimeout(_dialogReiheAbarbeiten, 0);
}

/* Der Vorführungsschalter: gesetzt zugleich mit html.vorfuehrung, also ab dem Moment, in dem die Vorführungs-Regeln greifen. */
let _vorfuehrungSchalter = false;
/* Der Passwort-Hinweis trägt data-schutz. Dies ist die EINE Stelle, die sein hidden setzt: sichtbar genau im passwortlosen
   Vorschau-Zustand, in der Vorführung nie — sie zeigt fiktive Depots ohne Passwort-Feld. Ausgeblendet über hidden, nicht nur über
   CSS: die Laufzeitprobe des Erscheinungsbilds überspringt hidden und hielte einen nur per CSS verborgenen Hinweis für versteckt. */
/* Eine Anlege-Aufforderung je Ansicht: steht im Inhalt schon ein Weg zum Anlegen (die Karte „Sie sehen sich gerade um" oder der
   Knopf in „Sub-Depots"; gesetzt, wo er entsteht, zurückgesetzt in renderContent), fällt der obere Hinweis weg. Sonst bleibt er der einzige Weg. */
let _anlegenKarteImInhalt = false;
let _seitenleisteRubriken = null;   // Rubriken des offenen Bereichs für die Seitenleiste (Bereichsseite, setzt eintragebereichHTML)
/* Der Hinweis kann nach dem Aufbau der Kopfleiste erscheinen oder weichen (renderContent, ohne renderTopbar). Die Kopfleiste
   misst ihren Platz darum hier neu, sobald sich hidden ändert: sonst steht der Hinweis in voller Breite in einer Leiste, die
   für ihn nie gemessen wurde (10.10.2026: 13 px Überlauf bei 375 px, 68 px bei 320 px in „Sub-Depots“). */
/* Der eine Zugriff auf den Hinweis im Kern; wer ihn sonst braucht (die Zeile unter dem Kopf am Handy), liest _pwHinweisElement. */
let _pwHinweisElement = null;
function _pwHinweisStellen() {
  const el = document.getElementById('tb-pw-hinweis');
  _pwHinweisElement = el;
  if (!el) return el;
  const vorher = el.hidden;
  el.hidden = !(imVorschau() && !_vorfuehrungSchalter) || _anlegenKarteImInhalt;
  if (el.hidden !== vorher) topbarPlatzAnpassen();
  return el;
}

function _vorfuehrungStreifenSetzen() {
  if (document.getElementById('vorfuehrung-streifen')) return;
  const el = document.createElement('div');
  el.id = 'vorfuehrung-streifen';
  el.setAttribute('role', 'note');
  el.textContent = _vorfuehrungText('streifen');
  if (document.body && document.body.appendChild) document.body.appendChild(el);
  if (document.documentElement && document.documentElement.classList) document.documentElement.classList.add('vorfuehrung');
  _vorfuehrungSchalter = true;
  _pwHinweisStellen();
  _vorfuehrungStreifenMessen();
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', _vorfuehrungStreifenMessen);
}
/* Die Höhe des Streifens gemessen, nicht mit 26 px angenommen (01.10.2026): ein längerer Text bricht auf dem Handy um, und der Platz
   oben war fest — der Streifen lag über der Kopfleiste. Sie gilt überall, wo --vorfuehrung-oben nicht eigens gesetzt ist. */
function _vorfuehrungStreifenMessen() {
  try {
    const s = document.getElementById('vorfuehrung-streifen');
    const r = s && s.getBoundingClientRect();
    if (r && r.height > 0) document.documentElement.style.setProperty('--vorfuehrung-streifen', Math.ceil(r.height) + 'px');
  } catch (_) { /* ohne Messung bleiben 26 px */ }
}

/* ── Schleife: steuert ECHTE Ansichten an, keine Bilder ────────────────────────────────────── */
let _vorfuehrungSchleifeTimer = null;
let _vorfuehrungSchleifeIndex = -1;
let _vorfuehrungLeerlaufTimer = null;
let _vorfuehrungWarnTimer = null;
let _vorfuehrungStartLaeuft = false;

function vorfuehrungSchleifeLaeuft() { return _vorfuehrungSchleifeTimer !== null || _vorfuehrungSchleifeIndex >= 0; }

let _vorfuehrungAnsichtWartet = null;
function _vorfuehrungAnsichtZeigen(station) {
  _vorfuehrungAnsichtWartet = null;
  _vorfuehrungModalZu();
  if (Modus.aktuell() !== 'anker') Modus._setzeIntern('anker');
  if (!vorfuehrungAnsichten().includes(station.ansicht)) return;   // the same list the build of a demo checks; an unknown station shows nothing
  switch (station.ansicht) {
    case 'uebersicht':
      oeffneEintragenUebersicht(); break;   // der bestehende Navigationsweg, keine eigene Sprungstelle
    case 'bereich':
      oeffneSektor(station.ziel); break;
    case 'mappe': {
      oeffneMappe();   // „Meine Dokumente“ ist die Produktansicht selbst, keine Vorführ-Hülle
      // Ziel 'original' (06.11.2026, Demo Italien Schritt 10): öffnet das verwahrte Original über denselben Weg wie ein Klick
      // in der Liste, damit die Herkunftszeile (Aussteller, Tag des Einlesens) zu sehen ist.
      if (station.ziel === 'original') {
        const _orig = ((data && data.mappe) || []).find((e) => e && e.autoritativ);
        if (_orig) flowMappeVorschau(_orig.id);
      }
      break;
    }
    case 'anlass':
      flowAnlassExport(station.ziel); break;
    case _QUICK_VIEW.station:
      Modus._setzeIntern(QUICK_VIEW_MODE);
      if (station.ziel) _demoShowRow(station.ziel);
      break;
    case 'schluss':
      oeffneEintragenUebersicht(); break;
    case 'anfrage': {
      const a = _vorfuehrungAnfrageEintrag();
      if (a) oeffneAnfrage(a.id);
      break;
    }
    case 'freigabe': {
      const a = _vorfuehrungAnfrageEintrag();
      if (!a) break;
      oeffneAnfrage(a.id);
      // 'bestaetigen' (06.10.2026): der Schritt nach der Auswahl — das Einmalpasswort und „Antworten“. Ohne ihn geht nichts hinaus.
      // Beide Wege öffnen ihren Dialog erst nach der Prüfung der Anfrage (asynchron, U2-ADR-366-Nachtrag); die Notiz wartet
      // darauf (_vorfuehrungNotizNachAnsicht), sonst stünde sie an der Ansicht davor und läge danach über der Dialog-Überschrift.
      _vorfuehrungAnsichtWartet = (station.ziel === 'bestaetigen')
        ? anfrageAntwortDatensatzGeprueft(_anfrageUmschlagAusEintrag(a)).then((ds) => { _anfrageAntwortAusgeben(a, ds); })
        : _anfrageHerausgeben(a);
      break;
    }
    case 'ausgabe': {
      const weg = _eigenerWert(vorfuehrungAusgaben(), station.ziel);   // eigener Schlüssel, kein geerbter (Konstanten-Lookup-Klasse)
      // Der Dialog steht erst nach dem Verschlüsseln; die Notiz wartet darauf (_vorfuehrungNotizNachAnsicht).
      if (weg) _vorfuehrungAnsichtWartet = weg(station);
      break;
    }
    case 'blatt':
      oeffneAngehoerigenBlatt(station.ziel);
      break;
    case 'question-sheet':
      if (station.ziel === 'freigabe') _demoQuestionSheetRelease(station);
      else _vorfuehrungAnsichtWartet = _demoQuestionSheet(station);   // die Notiz wartet auf das Fenster
      break;
    case 'frage': {
      /* Fragen am Eintrag (U2-ADR-523): 'antworten' öffnet den Fragen-Dialog des Felds und klappt bei der ersten offenen Frage
         „Antwort eintragen“ auf, vorbelegt mit der Antwort aus der Geschichte. Gespeichert wird nichts; das bleibt der Klick. */
      oeffneSektor(station.bereich);
      flowFragenDialog(station.bereich, station.feld);
      const box = document.getElementById('modal-inhalt');
      const frage = box && box.querySelector && box.querySelector('[data-frage-offen="ja"]');
      const offen = frage && frage.querySelector('details.frage-antwort-form');
      if (offen) {
        offen.open = true;
        const feld = offen.querySelector('[data-frage-antwort]');
        if (feld) feld.value = _vorfuehrungText('antwortBeispiel');
      }
      break;
    }
    case 'kreise': {
      _einstOffenSchluessel.add('kreise');
      flowEinstellungen();
      const zeile = document.querySelector && document.querySelector('.kreis-zeile');
      if (zeile && zeile.scrollIntoView) { try { zeile.scrollIntoView({ block: 'center' }); } catch (_) { zeile.scrollIntoView(); } }
      break;
    }
    default:   // the file of a format, when the module names this station
      _vorfuehrungAnsichtWartet = _vorfuehrungDateiZeigen(station);
  }
}

function _vorfuehrungKarteSetzen(station) {
  if (vorfuehrungHand()) return _vorfuehrungKarteHandSetzen(station);
  let karte = document.getElementById('vorfuehrung-schleife');
  if (!karte) {
    karte = document.createElement('div');
    karte.id = 'vorfuehrung-schleife';
    // Die ganze Fläche fängt die erste Berührung — darunter liegende Knöpfe werden nicht ausgelöst.
    karte.onclick = (ev) => {
      try { ev.preventDefault(); ev.stopPropagation(); } catch (_) {}
      // Die Fläche liegt über allem; trifft der Tipp den „mehr“-Knopf einer Notiz darunter, klappt er sie auf, statt zu beenden.
      let unten = [];
      try { unten = document.elementsFromPoint ? document.elementsFromPoint(ev.clientX, ev.clientY) : []; } catch (_) { unten = []; }
      const mehr = unten.find((el) => el.classList && el.classList.contains('vorfuehrung-notiz-mehr') && !el.hidden);
      if (mehr) { _vorfuehrungNotizUmschalten(mehr.closest('.vorfuehrung-notiz')); return; }
      vorfuehrungSchleifeBeenden();
    };
    if (document.body && document.body.appendChild) document.body.appendChild(karte);
  }
  // Die Fläche bleibt (sie fängt die Berührung), trägt aber keine Karte mehr: der Text steht als Notiz am Element.
  karte.innerHTML = '';
  _vorfuehrungBandLoesen();
  _vorfuehrungNotizNachAnsicht(station, true);
}
// Steht die Ansicht erst später (ein Dialog nach async Lesen), kommt die Notiz nach — nur wenn die Station dann noch dieselbe ist.
function _vorfuehrungNotizNachAnsicht(station, mitTippen) {
  const warte = _vorfuehrungAnsichtWartet;
  _vorfuehrungNotizSetzen(station, mitTippen);
  if (warte && typeof warte.then === 'function') {
    const index = _vorfuehrungSchleifeIndex;
    warte.then(() => { if (_vorfuehrungSchleifeIndex === index) _vorfuehrungNotizSetzen(station, mitTippen); }, () => {});
  }
}

/* Die Notiz einer Station (30.09.2026): hinter das Element, von dem der Text spricht. `station.anker` nennt es (ein Selektor); ohne
   Anker ist es die Überschrift der geöffneten Ansicht — im Dialog, wenn einer offen ist, sonst im Inhalt. Eine Notiz je Station. */
function _vorfuehrungNotizAnker(station) {
  const q = (wurzel, sel) => { try { return wurzel && wurzel.querySelector ? wurzel.querySelector(sel) : null; } catch (_) { return null; } };
  // Ein offener Dialog (der Modal-Dialog oder ein Assistent mit role=dialog) ist die Ansicht, von der die Station spricht.
  let dialog = null;
  try {
    /* Nie eine Karte der Vorführung selbst (Befund DEMO-ITALIEN-NOTIZ-NICHT-SICHTBAR, 16.10.2026): nach einem Seitenwechsel steht die
       Zwischenkarte (role=dialog) über der Ansicht; die Notiz landete darin und ging mit ihrem „Weiter“. Die Karte trägt dafür die
       Eigenschaft _vorfuehrungKarte (gesetzt in _vorfuehrungWechselSetzen). */
    const offen = [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.offsetWidth > 0 && d.offsetHeight > 0 && !d._vorfuehrungKarte);
    dialog = offen.length ? offen[offen.length - 1] : null;
  } catch (_) { dialog = null; }
  const wurzel = dialog || document.getElementById('content');
  if (station.anker) {
    const a = _vorfuehrungAnkerFinden(wurzel, station.anker) || _vorfuehrungAnkerFinden(document, station.anker);
    if (a) return { el: a };
  }
  // Ohne Anker: die Überschrift der Ansicht, sonst ihr erstes sichtbares Element (die Übersicht hat keine Überschrift).
  const kopf = q(wurzel, '#modal-titel, h1, h2');
  if (kopf) return { el: kopf };
  let erstes = wurzel && wurzel.firstElementChild;
  while (erstes && erstes.firstElementChild && !(erstes.offsetHeight > 0 && erstes.offsetHeight < 400)) erstes = erstes.firstElementChild;
  return erstes ? { el: erstes } : null;
}
/* Ein Anker ist ein Selektor oder `feld:<kennung>` — die Zeile des Feldes, gefunden über dieselbe Beschriftung, die die Ansicht
   zeichnet (wie _demoShowRow), keine zweite Zuordnung. */
function _vorfuehrungAnkerFinden(wurzel, anker) {
  if (!wurzel || !wurzel.querySelector) return null;
  if (String(anker).indexOf('feld:') === 0) {
    let def = null;
    try { def = kennungFeldDef(String(anker).slice(5)); } catch (_) { def = null; }
    const label = def && def.label;
    if (!label) return null;
    for (const z of wurzel.querySelectorAll('.feld-zeile')) {
      const l = z.querySelector('.feld-label');
      if (l && String(l.textContent || '').trim().indexOf(label) === 0) {
        /* Eintragebereich (U-4): das Detail zeigt nur die gewählte Rubrik. Liegt die Zeile in einer anderen, öffnet der gemeinsame
           Helfer deren Rubrik, und die Zeile wird neu gesucht — sonst klebt die Notiz an einer unsichtbaren Zeile
           (gefunden 16.11.2026 von den Demo-Journeys, Schritt „Vorgeschichte“). */
        if (!_vorfuehrungAnkerFinden.inWahl && eintragRubrikDesFeldesOeffnen(z)) {
          _vorfuehrungAnkerFinden.inWahl = true;
          try { return _vorfuehrungAnkerFinden(document, anker); } finally { _vorfuehrungAnkerFinden.inWahl = false; }
        }
        for (let k = z.closest('details:not([open])'); k; k = k.parentElement && k.parentElement.closest('details:not([open])')) k.open = true;
        return z;
      }
    }
    return null;
  }
  try { return wurzel.querySelector(anker); } catch (_) { return null; }
}
