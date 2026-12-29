
/* ── Demo: die Lese-App als Schritt einer geführten Demo (26.09.2026) ──────────────────────────────
   Das Demo-Werkzeug backt hier eine Antwort (erzeugt über den echten Antwort-Weg des Kerns aus dem Beispiel-Depot),
   die Stationen dieser Seite und ihre Texte. Im ausgelieferten Produkt ist der Block `null` — dann ist kein Weg dieses Abschnitts
   erreichbar (mit eigener Probe). Kein Speicher, kein Netz: Weiter/Zurück über eine andere Seite derselben Demo
   navigiert zur relativen Adresse, die die Station trägt. */
/* AB_WERK_VORFUEHRUNG_LESEN:BEGIN */
const AB_WERK_VORFUEHRUNG_LESEN = null;
/* AB_WERK_VORFUEHRUNG_LESEN:END */
function vorfuehrungLesenGebacken() {
  const n = AB_WERK_VORFUEHRUNG_LESEN;
  return !!(n && typeof n === 'object' && n.antwort && typeof n.antwort === 'object' && Array.isArray(n.stationen) && n.stationen.length && n.texte);
}
let _vorfuehrungLesenIndex = 0;
function _vorfuehrungLesenText(k) { const t = AB_WERK_VORFUEHRUNG_LESEN.texte || {}; return typeof t[k] === 'string' ? t[k] : ''; }
function _vorfuehrungLesenStartIndex() {
  let n = 0;
  try { const m = /[?&]schritt=(\d+)/.exec(String((window.location && window.location.search) || '')); if (m) n = Number(m[1]); } catch (_) { n = 0; }
  const i = n ? AB_WERK_VORFUEHRUNG_LESEN.stationen.findIndex((s) => Number(s.nr) === n) : -1;
  return i >= 0 ? i : 0;
}
function _vorfuehrungLesenZeigen(index, zurueck) {
  const n = AB_WERK_VORFUEHRUNG_LESEN;
  _vorfuehrungLesenIndex = index;
  const st = n.stationen[index];
  if (st.ansicht === 'anfrage') {
    // Die Anfrage der Stelle, bevor es eine Antwort gibt: was sie fragt und wozu (Kalt-Lesetest 26.09.2026, chronologisch).
    const wrap = el('app');
    wrap.className = 'sheet-screen';
    wrap.innerHTML = _vorfuehrungLesenAnfrageHTML(n);
  } else if (st.szene) {
    // Die Szene (26.09.2026): vor der ersten Ansicht wissen, wer die Person ist, was geschehen ist und wer man selbst ist.
    const wrap = el('app');
    wrap.className = 'sheet-screen';
    wrap.innerHTML = '<div class="sheet vorfuehrung-szene-blatt" role="main" id="vorfuehrung-szene-blatt"><p class="vorfuehrung-szene">'
      + escapeHTML(st.szene) + '</p></div>';
  } else {
    renderAntwort(JSON.parse(JSON.stringify(n.antwort)), n.umschlag || { vorgang: '' });
  }
  const blatt = document.getElementById('antwort-blatt');
  if (blatt && st.hervorheben === 'herkunft') blatt.classList.add('vorfuehrung-herkunft');
  // Was die Stelle mit der Antwort tut: die Weitergabe in ihre eigene Software (Kalt-Lesetest 26.09.2026, „Was die Klinik davon hat“).
  // Hervorgehoben wird der eine Knopf, nicht die Leiste — ein Rahmen um die leere Fläche daneben las sich wie ein Eingabefeld.
  if (blatt && st.hervorheben === 'aktionen') { const a = blatt.querySelector('#btn-antwort-weiter'); if (a) a.classList.add('vorfuehrung-hervor'); }
  // Nach der Stelle in der Antwort, nicht nach der Beschriftung: zwei Angaben können gleich heißen („Ablageort").
  const angaben = blatt ? Array.from(blatt.querySelectorAll('[data-antwort-feld]')) : [];
  for (const i of (st.hervorhebenStellen || [])) if (angaben[i]) angaben[i].classList.add('vorfuehrung-hervor');
  // Die erste Ansicht sagt in einer Sekunde, wer schaut, was er sieht und was es ihm bringt (26.09.2026): ein Kopf
  // und, im Fokus, nur die hervorgehobenen Angaben in EINEM Rahmen — keine Textwand, nicht mitten in die Liste gescrollt.
  if (blatt && st.kopf) {
    const kopf = document.createElement('p');
    kopf.className = 'vorfuehrung-kopf';
    kopf.textContent = st.kopf;
    blatt.insertBefore(kopf, blatt.firstChild);
  }
  if (blatt && st.fokus) blatt.classList.add('vorfuehrung-fokus');
  let karte = document.getElementById('vorfuehrung-schleife');
  if (!karte) { karte = document.createElement('div'); karte.id = 'vorfuehrung-schleife'; document.body.appendChild(karte); }
  const gesamt = Number(n.gesamt) || n.stationen.length;
  const nr = Number(st.nr) || (index + 1);
  // Die Spalte „Die Situation" — dieselbe Form wie im Kern (_vorfuehrungSpalteHTML, U2-ADR-413 Nachtrag (3)); die Texte kommen aus der Demo.
  karte.innerHTML = _vorfuehrungLesenSpalteHTML(n, st, nr, gesamt);
  _vorfuehrungLesenNotizSetzen(st);
  // Nach der globalen Nummer, wie im Kern (vorfuehrungSchritt): hier, wenn die Seite den Schritt trägt, sonst seine Adresse.
  // Rückwärts zeigt die Zielseite keine Zwischenkarte (`&zurueck=1`).
  const schritt = (r) => {
    const ziel = nr + r;
    const hier = n.stationen.findIndex((s) => Number(s.nr) === ziel);
    if (hier >= 0) { _vorfuehrungLesenZeigen(hier, r < 0); return; }
    const adresse = (n.schrittAdressen || [])[ziel - 1];
    if (adresse) window.location.href = adresse + (r < 0 ? '&zurueck=1' : '');
  };
  const wurzel = document.documentElement;
  wurzel.classList.add('vorfuehrung-hand');
  el('vorfuehrung-zurueck').onclick = () => schritt(-1);
  if (el('vorfuehrung-vor')) el('vorfuehrung-vor').onclick = () => schritt(1);
  el('vorfuehrung-selbst').onclick = () => {
    if (st.selbst) { window.location.href = st.selbst; return; }
    karte.remove(); wurzel.classList.remove('vorfuehrung-hand'); wurzel.style.removeProperty('--vorfuehrung-oben');
  };
  el('vorfuehrung-ueberblick').onclick = () => {
    const spalte = karte.querySelector('.vorfuehrung-spalte');
    const offen = !spalte.classList.contains('offen');
    spalte.classList.toggle('offen', offen);
    el('vorfuehrung-ueberblick').setAttribute('aria-expanded', String(offen));
  };
  // Breit liegt die Spalte links; schmal schiebt der eingeklappte Block die Antwort nach unten.
  const messen = () => {
    try {
      // Der Streifen wird gemessen, nicht mit 26 px angenommen: ein längerer Text bricht auf dem Handy um (wie im Kern, 01.10.2026).
      const s = document.getElementById('vorfuehrung-streifen');
      const r = s && s.getBoundingClientRect();
      const streifen = r && r.height > 0 ? Math.ceil(r.height) : 26;
      const spalte = karte.querySelector('.vorfuehrung-spalte');
      if (!spalte) { wurzel.style.setProperty('--vorfuehrung-oben', streifen + 'px'); return; }
      if (spalte.classList.contains('offen')) return;
      const breit = uiWidthFrom('threeColumnsFrom');
      wurzel.style.setProperty('--vorfuehrung-oben', (breit ? streifen : streifen + Math.ceil(spalte.getBoundingClientRect().height)) + 'px');
    } catch (_) {}
  };
  messen();
  _vorfuehrungLesenWechsel(st, zurueck);
  if (!_vorfuehrungLesenHorcht) { _vorfuehrungLesenHorcht = true; window.addEventListener('resize', () => { if (document.getElementById('vorfuehrung-schleife')) messen(); }); }
  // Was der Schritt hervorhebt, steht im Blick. Im Fokus und ohne Hervorhebung: von oben.
  const erste = st.fokus ? null : (document.querySelector('#antwort-blatt .vorfuehrung-hervor') || (st.hervorheben === 'herkunft' ? document.querySelector('#antwort-blatt .antwort-herkunft') : null));
  if (erste && erste.scrollIntoView) { try { erste.scrollIntoView({ block: 'center' }); } catch (_) { erste.scrollIntoView(); } }
  else { try { window.scrollTo(0, 0); } catch (_) {} }
  // Im Fokus: der Rahmen ganz zu sehen — auf dem Handy nur so weit gescrollt, dass er unten endet.
  if (st.fokus) {
    try {
      const rahmen = document.getElementById('antwort-felder');
      const unten = rahmen ? rahmen.getBoundingClientRect().bottom : 0;
      const frei = window.innerHeight - 12;
      if (unten > frei) window.scrollBy(0, unten - frei);
    } catch (_) {}
  }
  /* Zuletzt die Notiz: was oben scrollt (Hervorhebung, Fokus), darf sie nicht unter den Kopf der Vorführung schieben (01.10.2026, ein
     langer Fokus-Rahmen schob sie ganz hinaus). Schmal liegt der Kopf fest oben, breit ist er die Spalte links — dann gilt der Rand. */
  try {
    const notiz = document.querySelector('.vorfuehrung-notiz');
    if (notiz) {
      const kopf = karte.getBoundingClientRect();
      const oben = (kopf.top <= 30 && kopf.bottom < window.innerHeight / 2) ? kopf.bottom : 0;
      const r = notiz.getBoundingClientRect();
      if (r.top < oben + 8) window.scrollBy(0, r.top - oben - 8);
      else if (r.bottom > window.innerHeight - 8) window.scrollBy(0, r.bottom - window.innerHeight + 8);
    }
  } catch (_) {}
}
let _vorfuehrungLesenHorcht = false;
/* Die ruhige Zwischenkarte beim Rollenwechsel (Kalt-Lesetest 26.09.2026): „Jetzt wechseln Sie die Seite" und die neue Rolle, über der
   Ansicht; erst „Weiter" gibt die Ansicht frei. Nur vorwärts — wer zurückgeht, kennt die Seite schon. Dieselbe Form im Kern. */
function _vorfuehrungLesenWechsel(st, zurueck) {
  const alt = document.getElementById('vorfuehrung-wechsel');
  if (alt) alt.remove();
  if (!st.wechsel || zurueck || !st.rolle) return;
  const t = _vorfuehrungLesenText;
  const k = document.createElement('div');
  k.id = 'vorfuehrung-wechsel';
  k.className = 'vorfuehrung-wechsel vorfuehrung-spalte--' + (st.rolle.art === 'empfaenger' ? 'empfaenger' : ACTING_PERSON.mode);
  k.setAttribute('role', 'dialog');
  k.setAttribute('aria-modal', 'true');
  const satz = typeof st.wechsel === 'string' ? st.wechsel : t('wechsel');
  k.innerHTML = '<div class="vorfuehrung-wechsel-karte"><p class="vorfuehrung-wechsel-satz">' + escapeHTML(satz) + '</p>'
    + '<p class="vorfuehrung-rolle-text">' + escapeHTML(st.rolle.text) + '</p>'
    + '<button type="button" class="btn vd-knopf--haupt" id="vorfuehrung-wechsel-weiter">' + escapeHTML(t('weiter')) + '</button></div>';
  document.body.appendChild(k);
  el('vorfuehrung-wechsel-weiter').onclick = () => k.remove();
  try { el('vorfuehrung-wechsel-weiter').focus(); } catch (_) {}
}
function _vorfuehrungLesenAnfrageHTML(n) {
  const a = n.anfrage || { von: '', zweck: '', felder: [] };
  const t = _vorfuehrungLesenText;
  const bekannt = {};
  for (const f of ((n.antwort && n.antwort.felder) || []).concat((n.antwort && n.antwort.fehlend) || [])) if (f && f.kennung) bekannt[f.kennung] = f.label || f.kennung;
  for (const f of a.felder || []) if (f && f.kennung && f.label && !bekannt[f.kennung]) bekannt[f.kennung] = f.label;
  const label = (k) => antwortBeschriftung(k) || bekannt[k] || k;
  /* Diese Ansicht ist KEIN Bildschirm des Produkts (28.09.2026): die Lese-App kennt ausgehende Anfragen nicht, die Stelle sieht ihre
     Anfrage nur beim Erzeugen. Darum sagt die Ansicht es zuoberst selbst. */
  return '<div class="sheet vorfuehrung-anfrage-blatt" role="main" id="vorfuehrung-anfrage-blatt">'
    + '<p class="vorfuehrung-nicht-produkt" id="vorfuehrung-nicht-produkt">' + escapeHTML(t('anfrageNichtProdukt')) + '</p>'
    + '<h1 class="vd-h1">' + escapeHTML(t('anfrageTitel')) + '</h1>'
    + '<p class="antwort-person">' + escapeHTML(a.von || '') + '</p>'
    + '<p><strong>' + escapeHTML(STRINGS.antwortZweck) + '</strong> ' + escapeHTML(a.zweck || '') + '</p>'
    // Die Liste bekommt eine Überschrift mit ihrer Länge („Die Klinik fragt: 16 Angaben“, Durchsicht 28.09.2026).
    + '<h2 class="vd-h2 vorfuehrung-anfrage-gefragt">' + escapeHTML(t('anfrageGefragt').replace('{n}', String((a.felder || []).length))) + '</h2>'
    + '<ul class="antwort-felder" id="vorfuehrung-anfrage-felder">'
    + (a.felder || []).map((f) => '<li><strong>' + escapeHTML(label(f.kennung)) + '</strong>'
      + (f.zweck ? '<span class="anfrage-wozu">' + escapeHTML(f.zweck) + '</span>' : '') + '</li>').join('')
    + '</ul></div>';
}
function _vorfuehrungLesenSpalteHTML(n, st, nr, gesamt) {
  const t = _vorfuehrungLesenText;
  const rolle = st.rolle && st.rolle.text ? st.rolle : null;
  const titel = Array.isArray(n.schrittTitel) && n.schrittTitel.length ? n.schrittTitel : null;
  // Der Erklärtext des Schritts steht als Notiz am Element (_vorfuehrungLesenNotizSetzen), die Spalte führt nur — wie im Kern.
  const aktuell = '<p class="vorfuehrung-karte-titel">' + escapeHTML(st.titel || '') + '</p>';
  const liste = titel
    ? titel.map((x, i) => (i + 1 === nr
      ? '<li class="aktiv" aria-current="step"><span class="vorfuehrung-schritt-nr">' + (i + 1) + '</span><div>' + aktuell + '</div></li>'
      : '<li><span class="vorfuehrung-schritt-nr">' + (i + 1) + '</span><span class="vorfuehrung-schritt-titel">' + escapeHTML(x) + '</span></li>')).join('')
    : '<li class="aktiv" aria-current="step"><span class="vorfuehrung-schritt-nr">' + nr + '</span><div>' + aktuell + '</div></li>';
  // Schritt 1: die Situation steht auch eingeklappt da, auf zwei Zeilen gekürzt — die Ansicht bleibt über dem Falz (Kalt-Lesetest 26.09.2026).
  const erster = nr === 1;
  return '<div class="vorfuehrung-karte vorfuehrung-spalte vorfuehrung-spalte--' + (rolle && rolle.art !== 'empfaenger' ? ACTING_PERSON.mode : 'empfaenger')
    + (erster ? ' erster' : '') + '" role="region" aria-live="polite">'
    // Wer man gerade ist, steht zuoberst (Durchsicht 28.09.2026: „Wer bin ich?“), dann erst die Lage — wie im Kern.
    + (rolle ? '<p class="vorfuehrung-rolle-text">' + escapeHTML(rolle.text) + '</p>' : '')
    + (n.situation ? '<p class="vorfuehrung-situation-titel">' + escapeHTML(t('situationTitel')) + '</p><p class="vorfuehrung-situation">' + escapeHTML(n.situation) + '</p>' : '')
    + '<p class="vorfuehrung-schritt"><span id="vorfuehrung-schritt">' + escapeHTML((t('schrittVon') || '{n} / {m}').replace('{n}', String(nr)).replace('{m}', String(gesamt)))
    + '</span> <button type="button" class="vorfuehrung-ueberblick" id="vorfuehrung-ueberblick" aria-expanded="false">' + escapeHTML(t('ueberblick')) + '</button></p>'
    + '<ol class="vorfuehrung-schritte">' + liste + '</ol>'
    + '<div class="vorfuehrung-leiste">'
    + '<button type="button" class="btn btn-sek vd-knopf--neben" id="vorfuehrung-zurueck"' + (nr > 1 ? '' : ' disabled') + '>' + escapeHTML(t('zurueck')) + '</button>'
    + (nr < gesamt ? '<button type="button" class="btn vd-knopf--haupt" id="vorfuehrung-vor">' + escapeHTML(t('weiter')) + '</button>' : '')
    + '<button type="button" class="btn btn-sek vorfuehrung-selbst vd-knopf--neben" id="vorfuehrung-selbst">' + escapeHTML(t('selbstAusprobieren')) + '</button>'
    + '</div></div>';
}
/* Die Notiz eines Schritts (wie _vorfuehrungNotizSetzen im Kern, v843). Anker: `st.anker` (Selektor), sonst die erste
   hervorgehobene Angabe, sonst die Überschrift des Blatts. Aus DOM-Knoten gebaut, keine HTML-Zeichenkette. Darstellung — nie
   ein Grund, die Vorführung zu brechen. */
function _vorfuehrungLesenNotizSetzen(st) {
  try {
    for (const alt of document.querySelectorAll('.vorfuehrung-notiz')) alt.remove();
    for (const platz of document.querySelectorAll('.vorfuehrung-notiz-platz')) platz.remove();
    if (!st || !st.text) return null;
    const app = document.getElementById('app');
    let anker = null;
    if (st.anker) { try { anker = document.querySelector(st.anker); } catch (_) { anker = null; } }
    if (!anker && app) anker = app.querySelector('.vorfuehrung-hervor') || app.querySelector('h1, h2');
    if (!anker || !anker.parentElement) return null;
    const notiz = document.createElement('aside');
    notiz.className = 'vorfuehrung-notiz';
    notiz.setAttribute('role', 'note');
    notiz.setAttribute('aria-live', 'polite');
    notiz.setAttribute('aria-label', _vorfuehrungLesenText('notizLabel'));
    const absatz = document.createElement('p');
    absatz.className = 'vorfuehrung-notiz-text';
    absatz.textContent = st.text;
    const knopf = document.createElement('button');
    knopf.type = 'button';
    knopf.className = 'vorfuehrung-notiz-mehr';
    knopf.setAttribute('aria-expanded', 'false');
    knopf.hidden = true;
    knopf.textContent = _vorfuehrungLesenText('mehr');
    notiz.appendChild(absatz);
    notiz.appendChild(knopf);
    /* Der Platz entsteht über dem BLOCK, in dem der Anker steht: steht er in einem Raster oder einer Flex-Zeile (ein Knopf in der
       Aktionsleiste), über der ganzen Zeile — sonst läge die Notiz, breiter als der Knopf, auf seinem Nachbarn. Der Platz ist ein
       eigener Platzhalter davor, kein Rand: ein oberer Rand fiele im Fluss mit dem des Elternelements zusammen (gefunden von der
       Verdeckungsprobe der Demo-Journeys, 01.10.2026). Die Ecke des Ankers bleibt der Punkt, an dem die Notiz klebt. */
    let block = anker;
    // Nie über einen Dialog oder eine fixierte Ebene hinaus: sonst landet die Notiz hinter dem offenen Dialog (gefunden 01.10.2026 an
    // der Station fhir-ips, deren Anker die Überschrift im Modal ist).
    const grenze = (p) => (p.matches && p.matches('[role="dialog"]')) || getComputedStyle(p).position === 'fixed';
    while (block.parentElement && !grenze(block.parentElement) && /grid|flex/.test(getComputedStyle(block.parentElement).display)) block = block.parentElement;
    const eltern = block.parentElement;
    if (!eltern) return null;
    if (getComputedStyle(eltern).position === 'static') eltern.classList.add('vorfuehrung-notiz-eltern');
    const platz = document.createElement('div');
    platz.className = 'vorfuehrung-notiz-platz';
    // Steht der Anker in einem Flex-Dialog, würde der Platz sonst gestaucht (01.10.2026: 95 px gesetzt, 34 px gezeichnet —
    // die Notiz lag halb unter dem Kopf der Vorführung).
    platz.setAttribute('aria-hidden', 'true');
    eltern.insertBefore(platz, block);
    eltern.insertBefore(notiz, block);
    const setzen = () => {
      if (!notiz.parentElement) return;
      const innen = block === anker ? (parseFloat(getComputedStyle(anker).paddingTop) || 0) : 0;
      // Überlappt wird nur der Innenrand, und davon höchstens bis 8 px vor den Inhalt (die Schrägstellung hebt eine Ecke an);
      // ohne Innenrand (eine Überschrift) bleibt Luft.
      const ueberlapp = Math.max(-uiMeasure('noteInset'), Math.min(uiMeasure('noteOverlap'), innen - uiMeasure('noteInset')));
      platz.style.height = Math.max(0, notiz.offsetHeight - ueberlapp + uiMeasure('noteGap')) + 'px';
      const e = eltern.getBoundingClientRect();
      const a = anker.getBoundingClientRect();
      const b = block.getBoundingClientRect();
      // Nie über die Innenbreite des Elternelements hinaus (4 px Luft für die Schrägstellung): ragte sie heraus, wurde der Dialog
      // seitlich scrollbar, und das Ins-Bild-Holen der Notiz schob in WebKit den ganzen Inhalt nach links (01.10.2026, sub-depot).
      notiz.style.left = Math.max(0, Math.min(a.right - e.left - notiz.offsetWidth + uiMeasure('noteInset'), (eltern.clientWidth || Infinity) - notiz.offsetWidth - uiMeasure('noteEdge'))) + 'px';
      notiz.style.top = (b.top - e.top + eltern.scrollTop - notiz.offsetHeight + ueberlapp) + 'px';
    };
    setzen();
    if (absatz.scrollHeight > absatz.clientHeight + 1) {
      knopf.hidden = false;
      knopf.onclick = () => {
        const offen = !notiz.classList.contains('offen');
        notiz.classList.toggle('offen', offen);
        knopf.setAttribute('aria-expanded', String(offen));
        knopf.textContent = _vorfuehrungLesenText(offen ? 'weniger' : 'mehr');
        setzen();
      };
    }
    setzen();   // erst jetzt steht fest, ob „mehr“ sichtbar ist — die Höhe der Notiz ändert sich damit
    // Die Notiz in die Mitte, nicht den Anker: der Anker steht direkt unter ihr, und ein fester Kopf läge sonst über ihr.
    try { notiz.scrollIntoView({ block: 'center' }); } catch (_) { /* ohne Scrollen bleibt sie, wo sie ist */ }
    return notiz;
  } catch (_) { return null; }
}
function vorfuehrungLesenStarten() {
  // Die Demo spricht die Sprache, in der sie gebaut ist — nicht die des Browsers (wie der Umschlag, nur im Speicher).
  if (_abWerkTextsaetzeLesen().sprachen.includes(AB_WERK_VORFUEHRUNG_LESEN.sprache)) _vorSprache = AB_WERK_VORFUEHRUNG_LESEN.sprache;
  const s = document.createElement('div');
  s.id = 'vorfuehrung-streifen'; s.setAttribute('role', 'note'); s.textContent = _vorfuehrungLesenText('streifen');
  document.body.appendChild(s);
  document.documentElement.classList.add('vorfuehrung');
  // Die Höhe des Streifens gemessen, nicht mit 26 px angenommen (wie im Kern, 01.10.2026).
  const streifenMessen = () => { try { const r = s.getBoundingClientRect(); if (r.height > 0) document.documentElement.style.setProperty('--vorfuehrung-streifen', Math.ceil(r.height) + 'px'); } catch (_) {} };
  streifenMessen();
  window.addEventListener('resize', streifenMessen);
  _vorfuehrungLesenZeigen(_vorfuehrungLesenStartIndex(), /[?&]zurueck=1/.test(String((window.location && window.location.search) || '')));
}

/* ── Boot ─────────────────────────────────────────────────────────────────── */
/* Nacht nach der Systemeinstellung (30.11.2026): die Lese-App hat keinen eigenen Schalter; sie folgt prefers-color-scheme
   und setzt dieselbe Klasse wie der Kern (html.dark-mode). Die Werte stehen in LESEN-NACHT und VD-FORMATE. */
function _nachtNachSystem() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const setzen = () => document.documentElement.classList.toggle('dark-mode', !!mq.matches);
  setzen();
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', setzen);
}
function boot() {
  _nachtNachSystem();
  _lesenGestaltungAnwenden();
  _markeAnzeigeAnwenden();   // der Fenstertitel; im Quelltext steht keiner
  /* Vor-Depot-Sprachmodule zuerst prüfen (offline, Millisekunden), damit der erste Schirm das Angebot schon trägt. */
  if (_vorDepotBuendelLesen().length) {
    Promise.all([vorDepotTextsatzPruefenLesen().catch(() => []), vorDepotAusgabePruefenLesen().catch(() => [])]).then(() => _bootWeiter());
    return;
  }
  _bootWeiter();
}
function _bootWeiter() {
  // Defensive: niemals persistente Speicher anfassen. (Es gibt im Code keinen Zugriff;
  // dieser Block dokumentiert die Invariante und ist ein no-op.)
  const qrPayload = _empfaengerQrHashLesen();
  if (qrPayload) { renderEmpfaengerQrPasswort(qrPayload); return; }
  if (vorfuehrungLesenGebacken()) { vorfuehrungLesenStarten(); return; }
  renderWelcome();
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('DOMContentLoaded', boot);
}
