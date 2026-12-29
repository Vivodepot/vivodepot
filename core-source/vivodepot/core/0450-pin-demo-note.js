/* Angeheftet: die Notiz liegt über der rechten oberen Ecke des Ankers, zum größeren Teil außerhalb — sie überlappt nur den Rand,
   nicht den Inhalt. Absolut im Elternelement des Ankers (das dafür positioniert wird), damit sie mit ihm scrollt. */
function _vorfuehrungNotizAnheften(notiz, el) {
  /* Der Platz entsteht über dem BLOCK, in dem der Anker steht: steht er in einem Raster oder einer Flex-Zeile, über der ganzen
     Zeile — sonst läge die Notiz, breiter als der Anker, auf seinem Nachbarn. Der Platz ist ein eigener Platzhalter davor, kein
     Rand: ein oberer Rand fiele im Fluss mit dem des Elternelements zusammen (gefunden von der Verdeckungsprobe der Demo-Journeys,
     01.10.2026; dieselbe Form in der Lese-App). Die Ecke des Ankers bleibt der Punkt, an dem die Notiz klebt. */
  let block = el;
  try {
    // Nie über einen Dialog oder eine fixierte Ebene hinaus: sonst landet die Notiz hinter dem offenen Dialog (gefunden 01.10.2026 an
    // der Station fhir-ips, deren Anker die Überschrift im Modal ist).
    const grenze = (p) => (p.matches && p.matches('[role="dialog"]')) || getComputedStyle(p).position === 'fixed';
    while (block.parentElement && !grenze(block.parentElement) && /grid|flex/.test(getComputedStyle(block.parentElement).display)) block = block.parentElement;
  } catch (_) { block = el; }
  const eltern = block.parentElement;
  if (!eltern) return;
  try { if (getComputedStyle(eltern).position === 'static') eltern.classList.add('vorfuehrung-notiz-eltern'); } catch (_) { /* ohne Stil bleibt es im Fluss */ }
  const platz = document.createElement('div');
  platz.className = 'vorfuehrung-notiz-platz';
  platz.setAttribute('aria-hidden', 'true');
  if (eltern.insertBefore) { eltern.insertBefore(platz, block); eltern.insertBefore(notiz, block); }
  else if (eltern.appendChild) { eltern.appendChild(notiz); }
  const setzen = () => {
    if (!notiz.parentElement || !notiz.getBoundingClientRect) return;
    let innen = 0;
    try { innen = block === el ? (parseFloat(getComputedStyle(el).paddingTop) || 0) : 0; } catch (_) { innen = 0; }
    // Überlappt wird nur der Innenrand, und davon höchstens bis 8 px vor den Inhalt (die Schrägstellung hebt eine Ecke an).
    const ueberlapp = Math.max(-uiMeasure('noteInset'), Math.min(uiMeasure('noteOverlap'), innen - uiMeasure('noteInset')));
    platz.style.height = Math.max(0, notiz.offsetHeight - ueberlapp + uiMeasure('noteGap')) + 'px';
    const e = eltern.getBoundingClientRect();
    const a = el.getBoundingClientRect();
    const b = block.getBoundingClientRect();
    // Nie über die Innenbreite des Elternelements hinaus (4 px Luft für die Schrägstellung): ragte sie heraus, wurde der Dialog
    // seitlich scrollbar, und das Ins-Bild-Holen der Notiz schob in WebKit den ganzen Inhalt nach links (01.10.2026, sub-depot).
    notiz.style.left = Math.max(0, Math.min(a.right - e.left - notiz.offsetWidth + uiMeasure('noteInset'), (eltern.clientWidth || Infinity) - notiz.offsetWidth - uiMeasure('noteEdge'))) + 'px';
    notiz.style.top = (b.top - e.top + (eltern.scrollTop || 0) - notiz.offsetHeight + ueberlapp) + 'px';
  };
  setzen();
  notiz._vorfuehrungSetzen = setzen;
}
function _vorfuehrungNotizSetzen(station, mitTippen) {
  // Die Notiz ist Darstellung, nie ein Grund, die Vorführung zu brechen (wie _vorfuehrungBandMessen).
  try { return _vorfuehrungNotizSetzenInnen(station, mitTippen); } catch (_) { return null; }
}
function _vorfuehrungNotizSetzenInnen(station, mitTippen) {
  const alt = document.querySelectorAll ? document.querySelectorAll('.vorfuehrung-notiz') : [];
  for (const n of alt) if (n.parentNode) n.parentNode.removeChild(n);
  const plaetze = document.querySelectorAll ? document.querySelectorAll('.vorfuehrung-notiz-platz') : [];
  for (const p of plaetze) if (p.parentNode) p.parentNode.removeChild(p);
  if (!station || !station.text) return null;
  const anker = _vorfuehrungNotizAnker(station);
  if (!anker || !anker.el) return null;
  const notiz = document.createElement('aside');
  notiz.className = 'vorfuehrung-notiz';
  notiz.setAttribute('role', 'note');
  notiz.setAttribute('aria-live', 'polite');
  // Ohne sichtbare Überschrift (Abnahme 30.09.2026: „Vorführung“ raus — die Kopfzeile sagt schon, dass es Beispieldaten sind);
  // der Name für Screenreader steht am Element.
  notiz.setAttribute('aria-label', _vorfuehrungText('notizLabel') || '');
  // Aus Knoten gebaut, nicht als HTML-Zeichenkette: der Text kommt aus der Szenen-Datei (keine neue HTML-Senke, vgl. v842).
  const absatz = document.createElement('p');
  absatz.className = 'vorfuehrung-notiz-text';
  if (station.titel) {
    const titel = document.createElement('strong');
    titel.textContent = station.titel;
    absatz.appendChild(titel);
    absatz.appendChild(document.createTextNode(' '));
  }
  absatz.appendChild(document.createTextNode(station.text));
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'vorfuehrung-notiz-mehr';
  knopf.setAttribute('aria-expanded', 'false');
  knopf.hidden = true;
  knopf.textContent = _vorfuehrungText('mehr') || '';
  notiz.appendChild(absatz);
  notiz.appendChild(knopf);
  _vorfuehrungNotizAnheften(notiz, anker.el);
  // „mehr“ nur, wenn der Text über drei Zeilen hinausgeht (gemessen, nicht geschätzt).
  const text = notiz.querySelector('.vorfuehrung-notiz-text');
  const mehr = notiz.querySelector('.vorfuehrung-notiz-mehr');
  if (text && mehr && text.scrollHeight > text.clientHeight + 1) {
    mehr.hidden = false;
    mehr.onclick = (ev) => { try { ev.stopPropagation(); } catch (_) {} _vorfuehrungNotizUmschalten(notiz); };
  }
  if (notiz._vorfuehrungSetzen) notiz._vorfuehrungSetzen();
  // Die Notiz in die Mitte, nicht den Anker: der Anker steht direkt unter ihr, und ein fester Kopf (Dialogtitel) läge sonst über ihr.
  try { if (notiz.scrollIntoView) notiz.scrollIntoView({ block: 'center' }); } catch (_) { /* ohne Scrollen bleibt sie, wo sie ist */ }
  /* Eine Ansicht, die nach dem Öffnen selbst nach oben springt („Sicht beginnt oben“), schob die Notiz wieder aus dem Bild (01.10.2026,
     Anker weit unten in einem Bereich; der Sprung läuft im nächsten Frame). Danach nachsehen — im selben Frame, hinter dem Sprung, und
     noch einmal etwas später: liegt sie über dem Rand, unter dem festen Kopf der Vorführung oder auf der festen Leiste unten (schmal), holen.
     Probe: Demo-Journeys (die Notiz verdeckt keinen Text). */
  const nachsehen = () => {
    try {
      if (!notiz.isConnected || !notiz.getBoundingClientRect) return;
      const kopf = document.querySelector('#vorfuehrung-schleife .vorfuehrung-karte');
      const k = kopf && kopf.getBoundingClientRect();
      // Auch die Kopfleiste der Anwendung liegt fest über dem Inhalt: eine Notiz darunter verdeckt ihre Knöpfe (Air-Rotliste 03.11.2026, „A+“).
      const leiste = document.querySelector('.topbar');
      const l = leiste && leiste.getBoundingClientRect ? leiste.getBoundingClientRect() : null;
      const oben = Math.max((k && k.top <= 30 && k.bottom < window.innerHeight / 2) ? k.bottom : 0, (l && l.top <= 30 && l.bottom < window.innerHeight / 2) ? l.bottom : 0);
      const tabs = _demoTabBar();
      const u = tabs && tabs.getBoundingClientRect ? tabs.getBoundingClientRect() : null;
      const unten = (u && u.height > 0 && u.top > window.innerHeight / 2) ? Math.min(u.top, window.innerHeight) : window.innerHeight;
      const r = notiz.getBoundingClientRect();
      if (r.top < oben || r.bottom > unten) notiz.scrollIntoView({ block: 'center' });
    } catch (_) { /* ohne Scrollen bleibt sie, wo sie ist */ }
  };
  try { if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(nachsehen); } catch (_) { /* dann nur später */ }
  setTimeout(nachsehen, 250);
  if (!_vorfuehrungNotizHorcht && typeof window !== 'undefined' && window.addEventListener) {
    _vorfuehrungNotizHorcht = true;
    window.addEventListener('resize', () => { const n = document.querySelector('.vorfuehrung-notiz'); if (n && n._vorfuehrungSetzen) n._vorfuehrungSetzen(); });
  }
  return notiz;
}
let _vorfuehrungNotizHorcht = false;
function _vorfuehrungNotizUmschalten(notiz) {
  const offen = !notiz.classList.contains('offen');
  notiz.classList.toggle('offen', offen);
  const mehr = notiz.querySelector('.vorfuehrung-notiz-mehr');
  if (mehr) { mehr.setAttribute('aria-expanded', String(offen)); mehr.textContent = _vorfuehrungText(offen ? 'weniger' : 'mehr') || ''; }
  if (notiz._vorfuehrungSetzen) notiz._vorfuehrungSetzen();
}

/* Handsteuerung (26.09.2026): eine Demo auf der Website führt Schritt für Schritt, die Besucherin schaltet selbst weiter.
   Ein Schritt kann auf einer anderen Seite derselben Demo liegen (die Lese-App der Klinik, das Depot der Mutter) — dann trägt
   die Station die relative Adresse (`vorher`/`nachher`, vom Demo-Werkzeug gesetzt), und Weiter/Zurück navigiert
   dorthin. Kein Speicher, kein Netz: die Seite liest nur `?schritt=` aus ihrer eigenen Adresse. */
function _vorfuehrungKarteHandSetzen(station) {
  let karte = document.getElementById('vorfuehrung-schleife');
  if (!karte) {
    karte = document.createElement('div');
    karte.id = 'vorfuehrung-schleife';
    if (document.body && document.body.appendChild) document.body.appendChild(karte);
  }
  if (document.documentElement && document.documentElement.classList) document.documentElement.classList.add('vorfuehrung-hand');
  const stationen = AB_WERK_SHOWCASE.stationen;
  const i = _vorfuehrungSchleifeIndex;
  const gesamt = Number(AB_WERK_SHOWCASE.gesamt) || stationen.length;
  const nr = Number(station.nr) || (i + 1);
  karte.innerHTML = _vorfuehrungSpalteHTML({
    situation: AB_WERK_SHOWCASE.situation, rolle: station.rolle, titel: AB_WERK_SHOWCASE.schrittTitel, nr, gesamt,
    station, text: _vorfuehrungText,
  }, escapeHTML);
  const z = document.getElementById('vorfuehrung-zurueck');
  const w = document.getElementById('vorfuehrung-vor');
  const s = document.getElementById('vorfuehrung-selbst');
  const u = document.getElementById('vorfuehrung-ueberblick');
  if (z) z.onclick = () => vorfuehrungSchritt(-1);
  if (w) w.onclick = () => vorfuehrungSchritt(1);
  if (s) s.onclick = () => vorfuehrungSchleifeBeenden();
  if (u) u.onclick = () => _vorfuehrungUeberblickUmschalten(karte, u);
  _vorfuehrungBandMessen();
  _vorfuehrungNotizNachAnsicht(Object.assign({}, station, { titel: '' }), false);
  _vorfuehrungWechselSetzen(station, _vorfuehrungRueckwaerts);
  _vorfuehrungRueckwaerts = false;
}
/* Eine Zeile der Notfall-Ansicht zeigen (Frage aus der Durchsicht der Klinik-Demo, 26.09.2026: „woher weiss die Klinik von Anna?"): die
   Zeile, die die Station als `ziel` nennt (eine Kennung), wird in den Blick gescrollt und gerahmt. Gefunden über dasselbe Modell,
   das die Ansicht zeichnet (cardModel), also über dieselbe Beschriftung — keine zweite Zuordnung. */
function _demoShowRow(kennung) {
  try {
    const s = kennungZuSelektor(kennung);
    const z = s && cardModel().find((x) => x.sektor === s.sektorId && x.feld === s.feldId);
    if (!z) return;
    const zeile = [...document.querySelectorAll('.quick-frame .feld-zeile')]
      .find((r) => { const l = r.querySelector('.feld-label'); return l && l.textContent.trim() === z.label; });
    if (!zeile) return;
    zeile.classList.add('vorfuehrung-hervor');
    // Erst nach der Messung der Spalte: sie ändert die Höhe der Ansicht, ein früherer Sprung ginge verloren.
    if (zeile.scrollIntoView) setTimeout(() => { try { zeile.scrollIntoView({ block: 'center' }); } catch (_) {} }, 60);
  } catch (_) { /* Darstellung, nie ein Grund, die Vorführung zu brechen */ }
}
/* Die ruhige Zwischenkarte beim Rollenwechsel (Kalt-Lesetest 26.09.2026): wo ein Schritt die Rolle wechselt (`wechsel`, von
   vom Demo-Werkzeug gesetzt), sagt die Seite beim Ankommen zuerst den Wechsel und die neue Rolle, über der Ansicht; erst „Weiter"
   gibt sie frei. Nur vorwärts. Dieselbe Form in der Lese-App; die Texte kommen aus der Demo. */
let _vorfuehrungRueckwaerts = false;
function _vorfuehrungWechselSetzen(station, zurueck) {
  const alt = document.getElementById('vorfuehrung-wechsel');
  if (alt && alt.remove) alt.remove();
  if (!station || !station.wechsel || zurueck || !station.rolle || !station.rolle.text) return;
  const k = document.createElement('div');
  k.id = 'vorfuehrung-wechsel';
  k.className = 'vorfuehrung-wechsel vorfuehrung-spalte--' + (station.rolle.art === 'empfaenger' ? 'empfaenger' : ACTING_PERSON.mode);
  k.setAttribute('role', 'dialog');
  k.setAttribute('aria-modal', 'true');
  k._vorfuehrungKarte = true;   // nie Anker der Notiz (_vorfuehrungNotizAnker)
  const satz = typeof station.wechsel === 'string' ? station.wechsel : _vorfuehrungText('wechsel');
  k.innerHTML = '<div class="vorfuehrung-wechsel-karte"><p class="vorfuehrung-wechsel-satz">' + escapeHTML(satz) + '</p>'
    + '<p class="vorfuehrung-rolle-text">' + escapeHTML(station.rolle.text) + '</p>'
    + '<button type="button" class="btn" id="vorfuehrung-wechsel-weiter">' + escapeHTML(_vorfuehrungText('weiter')) + '</button></div>';
  if (document.body && document.body.appendChild) document.body.appendChild(k);
  const w = document.getElementById('vorfuehrung-wechsel-weiter');
  if (w) { w.onclick = () => { if (k.remove) k.remove(); }; try { w.focus(); } catch (_) {} }
}
/* DIE SITUATION, AN EINER STELLE (26.09.2026, U2-ADR-413 Nachtrag (3)). Rolle oben, Schritte oben rechts und Karte unten waren
   drei Orte für eine Geschichte — „ich kriege das kognitiv nicht zusammen". Jetzt eine Spalte, von oben nach unten: die Situation,
   „Sie sind: …" in der Farbe der Rolle, die Schritte senkrecht (der aktuelle aufgeklappt mit seinem Satz), Zurück/Weiter. Auf
   breiten Bildschirmen links neben der Anwendung, auf schmalen ein Block oben, eingeklappt auf Rolle und aktuellen Schritt.
   Alle Texte kommen aus der Demo (dem Demo-Werkzeug), der Kern setzt nur zusammen. Dieselbe Form in der Lese-App. */
function _vorfuehrungSpalteHTML(m, esc) {
  const t = (k) => m.text(k) || '';
  const rolle = m.rolle && m.rolle.text ? m.rolle : null;
  const titel = Array.isArray(m.titel) && m.titel.length ? m.titel : null;
  // Der Erklärtext des Schritts steht seit 30.09.2026 als Notiz am Element (_vorfuehrungNotizSetzen), die Spalte führt nur.
  const aktuell = '<p class="vorfuehrung-karte-titel">' + esc(m.station.titel || '') + '</p>';
  const liste = titel
    ? titel.map((x, i) => (i + 1 === m.nr
      ? '<li class="aktiv" aria-current="step"><span class="vorfuehrung-schritt-nr">' + (i + 1) + '</span><div>' + aktuell + '</div></li>'
      : '<li><span class="vorfuehrung-schritt-nr">' + (i + 1) + '</span><span class="vorfuehrung-schritt-titel">' + esc(x) + '</span></li>')).join('')
    : '<li class="aktiv" aria-current="step"><span class="vorfuehrung-schritt-nr">' + m.nr + '</span><div>' + aktuell + '</div></li>';
  // Schritt 1: die Situation steht auch eingeklappt da, auf zwei Zeilen gekürzt — die Ansicht bleibt über dem Falz (Kalt-Lesetest 26.09.2026).
  const erster = m.nr === 1;
  // Klassen als Liste, nicht als Satzbruchstück (der Gerüst-Wächter zählt ' erster' sonst als Satz).
  const klassen = ['vorfuehrung-karte', 'vorfuehrung-spalte', 'vorfuehrung-spalte--' + (rolle && rolle.art !== 'empfaenger' ? ACTING_PERSON.mode : 'empfaenger')]
    .concat(erster ? ['erster'] : []).join(' ');
  return '<div class="' + escapeAttr(klassen) + '" role="region" aria-live="polite">'
    // Wer man gerade ist, steht zuoberst (Durchsicht 28.09.2026: „immer noch verwirrend“ — „Wer bin ich?“), dann erst die Lage.
    + (rolle ? '<p class="vorfuehrung-rolle-text">' + esc(rolle.text) + '</p>' : '')
    + (m.situation ? '<p class="vorfuehrung-situation-titel">' + esc(t('situationTitel')) + '</p><p class="vorfuehrung-situation">' + esc(m.situation) + '</p>' : '')
    + '<p class="vorfuehrung-schritt"><span id="vorfuehrung-schritt">' + esc((t('schrittVon') || '{n} / {m}').replace('{n}', String(m.nr)).replace('{m}', String(m.gesamt)))
    + '</span> <button type="button" class="vorfuehrung-ueberblick" id="vorfuehrung-ueberblick" aria-expanded="false">' + esc(t('ueberblick')) + '</button></p>'
    + '<ol class="vorfuehrung-schritte">' + liste + '</ol>'
    + '<div class="vorfuehrung-leiste">'
    + '<button type="button" class="btn btn-sek" id="vorfuehrung-zurueck"' + (m.nr > 1 ? '' : ' disabled=""') + '>' + esc(t('zurueck')) + '</button>'
    + (m.nr < m.gesamt ? '<button type="button" class="btn" id="vorfuehrung-vor">' + esc(t('weiter')) + '</button>' : '')
    + '<button type="button" class="' + escapeAttr(m.nr < m.gesamt ? 'btn btn-sek vorfuehrung-selbst' : 'btn vorfuehrung-selbst') + '" id="vorfuehrung-selbst">' + esc(t('selbstAusprobieren')) + '</button>'
    + '</div></div>';
}
// Auf schmalen Bildschirmen: die ganze Spalte aufklappen und wieder zu. Aufgeklappt liegt sie über der Ansicht; eingeklappt schiebt
// sie die Ansicht nach unten (gemessen in _vorfuehrungBandMessen).
function _vorfuehrungUeberblickUmschalten(karte, knopf) {
  const spalte = karte && karte.querySelector && karte.querySelector('.vorfuehrung-spalte');
  if (!spalte || !spalte.classList) return;
  const offen = !spalte.classList.contains('offen');
  spalte.classList.toggle('offen', offen);
  if (knopf && knopf.setAttribute) knopf.setAttribute('aria-expanded', String(offen));
}
// Ein Schritt vor oder zurück — nach der GLOBALEN Nummer, nicht nach der Reihenfolge auf dieser Seite: eine Seite kann Schritt 1, 2
// und 5 tragen, und nach 2 kommt 3 auf einer anderen Seite. Liegt das Ziel hier, wird es gezeigt, sonst geht es zur Adresse,
// die das Werkzeug für jede Nummer mitgibt (`schrittAdressen`, relativ zu dieser Seite).
function vorfuehrungSchritt(richtung) {
  const stationen = AB_WERK_SHOWCASE.stationen;
  const station = stationen[_vorfuehrungSchleifeIndex];
  const nr = (Number(station && station.nr) || (_vorfuehrungSchleifeIndex + 1)) + richtung;
  const hier = stationen.findIndex((s) => Number(s.nr) === nr);
  _vorfuehrungRueckwaerts = richtung < 0;
  if (hier >= 0) { _vorfuehrungStationZeigen(hier); return; }
  if (!station || !station.nr) { if (nr - 1 >= 0 && nr - 1 < stationen.length) _vorfuehrungStationZeigen(nr - 1); return; }
  const adressen = AB_WERK_SHOWCASE.schrittAdressen || [];
  const adresse = adressen[nr - 1];
  if (adresse && typeof window !== 'undefined' && window.location) window.location.href = adresse + (richtung < 0 ? '&zurueck=1' : '');
}
function _vorfuehrungStationZeigen(index) {
  const stationen = AB_WERK_SHOWCASE.stationen;
  _vorfuehrungSchleifeIndex = index;
  const station = stationen[index];
  try { _vorfuehrungAnsichtZeigen(station); } catch (e) { console.error('vorfuehrung', station.ansicht, e); }
  _vorfuehrungKarteSetzen(station);
}
// Die Station, mit der diese Seite beginnt: die aus `?schritt=` (globale Nummer), sonst die erste.
function _vorfuehrungStartIndex() {
  let n = 0;
  try { const m = /[?&]schritt=(\d+)/.exec(String((window.location && window.location.search) || '')); if (m) n = Number(m[1]); } catch (_) { n = 0; }
  const i = n ? AB_WERK_SHOWCASE.stationen.findIndex((s) => Number(s.nr) === n) : -1;
  return i >= 0 ? i : 0;
}

// The fixed bar at the bottom of a narrow screen; the note and the band of the demo both keep clear of it.
function _demoTabBar() { return document.querySelector('.bottom-tabs'); }
/* Der eigene Platz der Karte (VORFUEHRUNGSKARTE-VERDECKT, 24.09.2026): die Höhe des Bands und der Tab-Leiste darunter werden je
   Station gemessen und als Variablen gesetzt; die CSS lässt #app darüber enden. Beim Beenden der Schleife fällt alles zurück. */
function _vorfuehrungBandMessen() {
  const wurzel = document.documentElement;
  const karte = document.querySelector && document.querySelector('#vorfuehrung-schleife .vorfuehrung-karte');
  if (!wurzel || !wurzel.style || !karte || !karte.getBoundingClientRect) return;
  // Die Messung ist Darstellung, nie ein Grund, die Vorführung zu brechen: ohne messbares Rechteck bleibt alles, wie es ist.
  try {
    const band = karte.getBoundingClientRect();
    if (!band || !(band.height > 0)) return;
    const tabs = _demoTabBar();
    let unten = 0;
    try { const r = tabs && getComputedStyle(tabs).display !== 'none' && tabs.getBoundingClientRect(); if (r && r.height > 0) unten = r.height; } catch (_) { unten = 0; }
    wurzel.style.setProperty('--vorfuehrung-unten', Math.ceil(unten) + 'px');
    /* Der Streifen oben wird gemessen, nicht mit 26 px angenommen: ein längerer Streifen-Text bricht auf dem Handy um, und die feste
       Höhe ließ ihn über der Kopfleiste liegen (01.10.2026, gefunden am Vorschau-Satz der Vorführung Betreuungsverein). */
    let streifen = 26;
    try { const s = document.getElementById('vorfuehrung-streifen'); const r = s && s.getBoundingClientRect(); if (r && r.height > 0) streifen = Math.ceil(r.height); } catch (_) { streifen = 26; }
    /* Handsteuerung: die Spalte liegt links (breit) oder oben (schmal), nie unten — kein Band. Schmal schiebt der eingeklappte
       Block die Ansicht nach unten; aufgeklappt liegt er darüber und misst nicht neu. */
    const spalte = karte.classList && karte.classList.contains('vorfuehrung-spalte');
    if (spalte) {
      const breit = uiWidthFrom('threeColumnsFrom');
      if (!karte.classList.contains('offen')) wurzel.style.setProperty('--vorfuehrung-oben', (breit ? streifen : streifen + Math.ceil(band.height)) + 'px');
    } else {
      wurzel.style.setProperty('--vorfuehrung-oben', streifen + 'px');
    }
    wurzel.style.setProperty('--vorfuehrung-band', (spalte ? 0 : Math.ceil(band.height)) + 'px');
    if (wurzel.classList) wurzel.classList.add('vorfuehrung-band');
  } catch (_) { return; }
  const nachmessen = () => { if (document.getElementById('vorfuehrung-schleife')) _vorfuehrungBandMessen(); };
  if (!_vorfuehrungBandHorcht && typeof window !== 'undefined' && window.addEventListener) {
    _vorfuehrungBandHorcht = true;
    window.addEventListener('resize', nachmessen);
  }
  /* KARTE-LINUX-CHROMIUM (26.09.2026): Tab-Leiste und Karte können NACH der Messung wachsen, ohne dass das Fenster seine Größe
     ändert — eine Schrift lädt später, ein Label bricht anders um. Auf einem Linux-Läufer lag darum in Station 0 die Tab-Leiste
     unter der Karte. Ein ResizeObserver misst nach, sobald eines von beiden seine Größe ändert (border-box: auch Innenabstand und
     Rand, nicht nur der Inhalt). Die Messung setzt nur Variablen, die #app betreffen, nicht Karte oder Leiste — kein Kreislauf. */
  try {
    if (!_vorfuehrungBandBeobachter && typeof ResizeObserver === 'function') _vorfuehrungBandBeobachter = new ResizeObserver(nachmessen);
    const kasten = { box: 'border-box' };
    for (const el of [karte, document.querySelector('.bottom-tabs')]) if (el && _vorfuehrungBandBeobachter) _vorfuehrungBandBeobachter.observe(el, kasten);
  } catch (_) { /* ohne Beobachter bleibt es beim Messen je Station und bei resize */ }
}
let _vorfuehrungBandHorcht = false;
let _vorfuehrungBandBeobachter = null;
function _vorfuehrungBandLoesen() {
  const wurzel = document.documentElement;
  if (!wurzel || !wurzel.style) return;
  if (_vorfuehrungBandBeobachter) { try { _vorfuehrungBandBeobachter.disconnect(); } catch (_) { /* egal */ } _vorfuehrungBandBeobachter = null; }
  if (wurzel.classList) wurzel.classList.remove('vorfuehrung-band');
  wurzel.style.removeProperty('--vorfuehrung-band');
  wurzel.style.removeProperty('--vorfuehrung-unten');
  wurzel.style.removeProperty('--vorfuehrung-oben');
}

function _vorfuehrungStationWeiter() {
  const stationen = AB_WERK_SHOWCASE.stationen;
  if (!stationen.length) return;
  _vorfuehrungSchleifeIndex = (_vorfuehrungSchleifeIndex + 1) % stationen.length;
  const station = stationen[_vorfuehrungSchleifeIndex];
  try { _vorfuehrungAnsichtZeigen(station); } catch (e) { console.error('vorfuehrung-station', station.ansicht, e); }
  _vorfuehrungKarteSetzen(station);
  const sek = Number(station.sekunden || AB_WERK_SHOWCASE.stationSekunden) || 8;
  _vorfuehrungSchleifeTimer = setTimeout(_vorfuehrungStationWeiter, sek * 1000);
}

function vorfuehrungSchleifeStarten() {
  _vorfuehrungLeerlaufStoppen();
  if (_vorfuehrungSchleifeTimer) clearTimeout(_vorfuehrungSchleifeTimer);
  _vorfuehrungSchleifeTimer = null;
  _vorfuehrungSchleifeIndex = -1;
  if (vorfuehrungHand()) {
    try { _vorfuehrungRueckwaerts = /[?&]zurueck=1/.test(String((window.location && window.location.search) || '')); } catch (_) { _vorfuehrungRueckwaerts = false; }
    _vorfuehrungStationZeigen(_vorfuehrungStartIndex());
    return;
  }
  _vorfuehrungStationWeiter();
}

// Erste Berührung: Schleife aus, Bedienung frei, ab jetzt zählt der Leerlauf.
function vorfuehrungSchleifeBeenden() {
  if (_vorfuehrungSchleifeTimer) clearTimeout(_vorfuehrungSchleifeTimer);
  _vorfuehrungSchleifeTimer = null;
  _vorfuehrungSchleifeIndex = -1;
  const karte = document.getElementById('vorfuehrung-schleife');
  if (karte && karte.remove) karte.remove();
  _vorfuehrungNotizSetzen(null);   // die Notiz und der für sie geschaffene Platz gehen mit
  _vorfuehrungWechselSetzen(null);
  if (document.documentElement && document.documentElement.classList) document.documentElement.classList.remove('vorfuehrung-hand');
  _vorfuehrungBandLoesen();
  _vorfuehrungModalZu();
  if (Modus.aktuell() !== 'anker') Modus._setzeIntern('anker');
  try { oeffneEintragenUebersicht(); } catch (_) {}
  vorfuehrungBeruehrt();
}

/* ── Leerlauf: ohne Berührung zurück auf den gebackenen Ausgangszustand ────────────────────── */
function _vorfuehrungLeerlaufStoppen() {
  if (_vorfuehrungLeerlaufTimer) clearTimeout(_vorfuehrungLeerlaufTimer);
  if (_vorfuehrungWarnTimer) clearTimeout(_vorfuehrungWarnTimer);
  _vorfuehrungLeerlaufTimer = null; _vorfuehrungWarnTimer = null;
  const w = document.getElementById('vorfuehrung-warnung');
  if (w && w.remove) w.remove();
}

function vorfuehrungBeruehrt() {
  if (!imVorfuehrung() || vorfuehrungSchleifeLaeuft()) return;
  _vorfuehrungLeerlaufStoppen();
  const gesamt = Number(AB_WERK_SHOWCASE.leerlaufSekunden) || 90;
  const warn = Math.min(Number(AB_WERK_SHOWCASE.warnSekunden) || 10, gesamt);
  _vorfuehrungWarnTimer = setTimeout(_vorfuehrungWarnungZeigen, (gesamt - warn) * 1000);
  _vorfuehrungLeerlaufTimer = setTimeout(vorfuehrungZuruecksetzen, gesamt * 1000);
}

function _vorfuehrungWarnungZeigen() {
  if (document.getElementById('vorfuehrung-warnung')) return;
  const el = document.createElement('div');
  el.id = 'vorfuehrung-warnung';
  el.setAttribute('role', 'alertdialog');
  el.innerHTML = '<div class="vorfuehrung-karte"><p class="vorfuehrung-karte-text">' + escapeHTML(_vorfuehrungText('leerlaufHinweis'))
    + '</p><button type="button" class="btn" id="vorfuehrung-weiter">' + escapeHTML(_vorfuehrungText('weiterAnsehen')) + '</button></div>';
  if (document.body && document.body.appendChild) document.body.appendChild(el);
  const k = document.getElementById('vorfuehrung-weiter');
  if (k) k.onclick = () => vorfuehrungBeruehrt();
}

function vorfuehrungZuruecksetzen() {
  _vorfuehrungLeerlaufStoppen();
  _vorfuehrungModalZu();
  vorfuehrungDepotErzeugen();
  _appBereitsBetreten = false;
  betreteApp();
  vorfuehrungSchleifeStarten();
}

let _vorfuehrungHorcherGesetzt = false;
function _vorfuehrungBeruehrungHorchen() {
  if (_vorfuehrungHorcherGesetzt || typeof document.addEventListener !== 'function') return;
  _vorfuehrungHorcherGesetzt = true;
  const h = () => { if (imVorfuehrung() && !vorfuehrungSchleifeLaeuft()) vorfuehrungBeruehrt(); };
  for (const art of ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll']) {
    document.addEventListener(art, h, { capture: true, passive: true });
  }
}

// Einstieg statt Willkommensschirm (booteEingang, renderWelcome).
function vorfuehrungStarten() {
  if (_vorfuehrungStartLaeuft) return;
  _vorfuehrungStartLaeuft = true;
  try {
    _vorfuehrungStreifenSetzen();
    _vorfuehrungBeruehrungHorchen();
    vorfuehrungDepotErzeugen();
    betreteApp();
    vorfuehrungSchleifeStarten();
  } finally {
    _vorfuehrungStartLaeuft = false;
  }
}
