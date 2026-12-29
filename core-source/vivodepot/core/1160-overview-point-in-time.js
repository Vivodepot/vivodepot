/* Zeitpunkt einer Zeile in „Zuletzt geändert“ (Desktop-Dummy Z. 357–366): heute mit Uhrzeit („heute, 18:20“), gestern als
   „gestern“, sonst das Datum mit vollem Jahr. Gerechnet wird im lokalen Kalendertag; ein gespeicherter Kalendertag ohne Uhrzeit
   bekommt keine erfundene Uhrzeit. Probe: tests/umbau-uebersicht-seite.test.js [D32·Zeit]. */
function uebersichtZeitpunkt(iso, jetzt) {
  const s = String(iso || '');
  const nun = jetzt instanceof Date ? jetzt : new Date();
  const tag = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const mitZeit = /^\d{4}-\d{2}-\d{2}[T ]/.test(s);
  const d = mitZeit ? new Date(s) : null;
  if (d && !isNaN(d.getTime())) {
    const gestern = new Date(nun.getFullYear(), nun.getMonth(), nun.getDate() - 1);
    if (tag(d) === tag(nun)) return STRINGS.uebersichtZeitHeute.replace('{zeit}', () => _uhrzeitNachRegel(d));
    if (tag(d) === tag(gestern)) return STRINGS.uebersichtZeitGestern;
  }
  return datumKurzAnzeige(s);
}
// Kürzel im Kreis der Übersicht: ohne Zerlegen des Namens (U2-ADR-467), der erste Buchstabe wie bei Depot-Wechsler und Kontextzeile.
function _uebersichtKuerzel(name) {
  return _depotInitialen(name);
}
/* Die Kurzzeile der Notfall-Karte in der Übersicht: Vor- und Nachname als ein Name (Leerzeichen), die übrigen Angaben mit „ · “. */
function _tileShortLine(zeilen) {
  const wert = (z) => String((z && z.wert) || '').trim();
  const istName = (z) => { const e = z ? _cardEntry(z.feld) : null; return !!e && e.rolle === 'name' && e.sektor === z.sektor; };
  const name = (zeilen || []).filter(istName).map(wert).filter(Boolean).join(' ');
  const rest = (zeilen || []).filter((z) => !istName(z)).map(wert).filter(Boolean);
  return [name, ...rest].filter(Boolean).join(' · ');
}
/* Die Notfallkontakte der Kachel, je Kontakt eine Zeile unter dem Namen der Person (26.11.2026, Bildabgleich der Notfall-Kachel): „Name · Nummer“,
   die Nummer mit festen Leerzeichen, damit sie nie umbricht; ein Kontakt ohne Nummer steht mit seinem Namen allein. */
function _tileContactLines(zeilen) {
  const out = [];
  for (const z of (zeilen || [])) {
    if (!z || !Array.isArray(z.kontakte)) continue;
    for (const k of z.kontakte) {
      const tel = String((k && k.tel) || '').trim().replace(/\s+/g, '\u00a0');
      const zeile = [String((k && k.name) || '').trim(), tel].filter(Boolean).join(' · ');
      if (zeile) out.push(zeile);
    }
  }
  return out;
}
function _uebersichtHTML() {
  const esc = escapeHTML;
  const zuletzt = uebersichtZuletztGeaendert(3);
  const name = aktuellerAnkerName();
  const unter = [name ? STRINGS.uebersichtDepotVon.replace('{name}', name) : '',
    zuletzt.length ? STRINGS.uebersichtZuletztGeaendert.replace('{datum}', datumKurz(zuletzt[0].stempel.zeitpunkt)) : ''].filter(Boolean).join(' · ');
  const contactEntry = _cardEntryWithRole('call'), contactPlace = contactEntry ? contactEntry.sektor + '|' + contactEntry.feld : '';
  let h = '<div class="content-narrow" data-ansicht="uebersicht">' +
    '<div class="bereich-kopf"><h1>' + esc(STRINGS.navUebersicht) + '</h1></div>';
  if (unter) h += '<p class="sektor-intro uebersicht-unter">' + esc(unter) + '</p>';
  const offen = uebersichtOffeneAnfragen();
  const wartend = posteingangListe();
  if (offen.length || wartend.length) {
    h += '<section class="uebersicht-abschnitt" data-uebersicht-wartet="1"><div class="uebersicht-kopf"><h2>' + esc(STRINGS.uebersichtWartet) + '</h2>' +
      '<span class="uebersicht-marke warten">' + esc(String(offen.length + (wartend.length ? 1 : 0))) + '</span></div><div class="uebersicht-karte">';
    for (const a of offen) {
      const leise = [a.zweck ? String(a.zweck) : '', a.empfangenAm ? STRINGS.uebersichtEingegangen.replace('{datum}', datumKurz(a.empfangenAm)) : ''].filter(Boolean).join(' · ');
      h += '<div class="uebersicht-zeile"><span class="uebersicht-av" aria-hidden="true">' + esc(_uebersichtKuerzel(a.von)) + '</span>' +
        '<div class="uebersicht-zeile-text"><b>' + esc(String(a.von || '')) + '</b> ' + esc(STRINGS.uebersichtFragtAn);
      if (leise) h += '<div class="uebersicht-leise">' + esc(leise) + '</div>';
      h += '</div><button type="button" class="btn btn-klein" data-anfrage-oeffnen="' + escapeAttr(String(a.id || '')) + '">' + esc(STRINGS.uebersichtAnsehen) + '</button></div>';
    }
    /* U-3b (D29): die eingelesenen Dateien, die noch nicht zugeordnet sind, als eine Zeile mit Zahl, Namen und „Zuordnen“ (zur Seite Einlesen). */
    if (wartend.length) {
      const eins = wartend.length === 1;
      const namen = listed(wartend.slice(0, 3).map((e) => String(e.dateiname || '').replace(/\.[A-Za-z0-9]{1,5}$/, '')).filter(Boolean));
      h += '<div class="uebersicht-zeile" data-uebersicht-posteingang="1"><span class="uebersicht-av warten" aria-hidden="true">' + esc(String(wartend.length)) + '</span>' +
        '<div class="uebersicht-zeile-text"><b>' + esc((eins ? STRINGS.uebersichtPosteingangEins : STRINGS.uebersichtPosteingangMehr).replace('{anzahl}', String(wartend.length))) + '</b> ' +
        esc(eins ? STRINGS.uebersichtPosteingangEinsRest : STRINGS.uebersichtPosteingangMehrRest);
      if (namen) h += '<div class="uebersicht-leise">' + esc(namen) + '</div>';
      h += '</div><button type="button" class="btn btn-klein" data-uebersicht-zuordnen="1">' + esc(STRINGS.uebersichtZuordnen) + '</button></div>';
    }
    h += '</div></section>';
  }
  const anlaesse = _anlaesseFuerLeiste(4);
  if (anlaesse.length) {
    h += '<section class="uebersicht-abschnitt"><div class="uebersicht-kopf"><h2>' + esc(STRINGS.gruppeAnlaesse) + '</h2>' +
      '<button type="button" class="btn-text" data-uebersicht-alle-anlaesse="1">' + esc(STRINGS.uebersichtAlleAnlaesse) + '</button></div>' +
      '<div class="uebersicht-anlaesse">';
    for (const a of anlaesse) {
      h += '<button type="button" class="uebersicht-kachel" data-anlass="' + escapeAttr(a.id) + '"><strong>' + esc(a.label) + '</strong>';
      if (a.hint) h += '<span class="uebersicht-leise">' + esc(a.hint) + '</span>';
      h += '</button>';
    }
    h += '</div></section>';
  }
  const withTile = _cardInProduct();
  if (zuletzt.length || withTile) h += '<div class="uebersicht-unten">';
  if (zuletzt.length) {
    h += '<section class="uebersicht-abschnitt" data-uebersicht-zuletzt="1"><div class="uebersicht-kopf"><h2>' + esc(STRINGS.uebersichtZuletztTitel) + '</h2></div><div class="uebersicht-karte">';
    for (const z of zuletzt) {
      const her = uebersichtHerkunft(z.stempel);
      h += '<button type="button" class="uebersicht-zeile" data-uebersicht-feld="' + escapeAttr(z.sektorId + '|' + z.feldId) + '">' +
        // Eine eigene Angabe trägt kein Zeichen (Entscheidung 17.11.2026: eigene Angaben ohne Zeichen, ohne Satz, ohne Initiale); das
        // leere Feld hält die Zeilen bündig.
        '<span class="uebersicht-quelle" aria-hidden="true">' + esc(her.text ? _uebersichtKuerzel(her.wer).charAt(0) : '') + '</span>' +
        '<span class="uebersicht-zeile-text">' + esc(z.feldLabel) + ' <span class="uebersicht-leise">· ' + esc(z.bereichLabel) + '</span></span>' +
        '<span class="uebersicht-rechts">' + esc(uebersichtZeitpunkt(z.stempel.zeitpunkt) + (her.text ? ' · ' + her.text : '')) + '</span></button>';
    }
    h += '</div></section>';
  }
  if (withTile) {
    // NOTFALL-NAME-MIT-KOMMA (23.11.2026): Vor- und Nachname sind zwei Zeilen des Modells; mit Komma verbunden las sich der Name als
    // „Maria, Mustermann“. Der Name steht jetzt als ein Name, die übrigen Angaben mit Mittelpunkt. Probe: tests/uebersicht-notfall-name.test.js.
    const cardRows = cardModel();
    const kurz = _tileShortLine(cardRows.filter((z) => !z.kontakte).slice(0, 3));
    const kontaktZeilen = _tileContactLines(cardRows.filter((z) => _cardRole(z.feld) === 'call'));
    // NOTFALL-KACHEL-STAND (26.11.2026): keine Marke ohne Messung. Sind die Kernangaben da, steht nur, wann sie zuletzt geändert wurden;
    // fehlt etwas, nennt die Kachel es und führt dorthin (cardState, dieselbe Regel wie vor dem Druck).
    const stand = cardState();
    let kopfText = '';
    let kopfMarke = false;
    let weg = '';
    if (stand.zustand === 'erfuellt') {
      if (stand.geaendert) kopfText = _quickText('tileChanged').replace('{datum}', datumKurz(stand.geaendert));
    } else if (stand.zustand === 'nummerFehlt') {
      // Die Marke bleibt einzeilig; der Name des Kontakts steht darunter in seiner Zeile. Derselbe Satz wie die Frage vor dem Druck.
      kopfText = _cardText('phoneMissingTitle');
      kopfMarke = true;
      weg = stand.person.id
        ? '<button type="button" class="btn btn-klein" data-overview-quick-person="' + escapeAttr(stand.person.id) + '">' + esc(_quickText('tileAddNumber')) + '</button>'
        : '<button type="button" class="btn btn-klein" data-uebersicht-feld="' + escapeAttr(contactPlace) + '">' + esc(_quickText('tileAddNumber')) + '</button>';
    } else {
      kopfText = _quickText('tileNoContact');
      kopfMarke = true;
      weg = '<button type="button" class="btn btn-klein" data-uebersicht-feld="' + escapeAttr(contactPlace) + '">' + esc(_quickText('tileAddContact')) + '</button>';
    }
    h += '<section class="uebersicht-abschnitt" data-overview-quick="1" data-quick-as-of="' + escapeAttr(stand.zustand) + '"><div class="uebersicht-kopf"><h2>' + esc(_quickText('title')) + '</h2></div>' +
      '<div class="uebersicht-karte uebersicht-akut">';
    if (kopfText) h += '<div class="uebersicht-akut-kopf"><span class="' + escapeAttr(kopfMarke ? 'uebersicht-marke warten' : 'uebersicht-leise') + '">' + esc(kopfText) + '</span></div>';
    if (kurz) h += '<div class="uebersicht-leise">' + esc(kurz) + '</div>';
    for (const k of kontaktZeilen) h += '<div class="uebersicht-leise" data-quick-contact="1">' + esc(k) + '</div>';
    h += weg + '<button type="button" class="btn btn-sek btn-klein" data-overview-quick-open="1">' + esc(_quickText('tileOpen')) + '</button></div></section>';
  }
  if (zuletzt.length || withTile) h += '</div>';
  return h + renderEintragenKartenraster() + '</div>';
}
function renderEintragenUebersicht() {
  const c = document.getElementById('content');
  c.innerHTML = _uebersichtHTML();
  c.querySelectorAll('.bereich-karte[data-sektor]').forEach(b => {
    b.onclick = () => oeffneSektor(b.getAttribute('data-sektor'));
  });
  c.querySelectorAll('[data-anfrage-oeffnen]').forEach((b) => { b.onclick = () => oeffneAnfrage(b.getAttribute('data-anfrage-oeffnen')); });
  c.querySelectorAll('[data-uebersicht-zuordnen]').forEach((b) => { b.onclick = () => oeffneEinlesen(); });
  c.querySelectorAll('.uebersicht-kachel[data-anlass]').forEach((b) => { b.onclick = () => waehleAnlass(b.getAttribute('data-anlass')); });
  c.querySelectorAll('[data-uebersicht-alle-anlaesse]').forEach((b) => { b.onclick = () => oeffneErledigen(); });
  c.querySelectorAll('[data-uebersicht-feld]').forEach((b) => {
    const [sektorId, feldId] = String(b.getAttribute('data-uebersicht-feld')).split('|');
    b.onclick = () => oeffneSektorFeld(sektorId, feldId);
  });
  c.querySelectorAll('[data-overview-quick-open]').forEach((b) => { b.onclick = () => openQuickView(); });
  c.querySelectorAll('[data-overview-quick-person]').forEach((b) => { b.onclick = () => flowPersonRegisterBearbeiten(b.getAttribute('data-overview-quick-person')); });
}

/* Navigation A (05.10.2026): bis zu so vielen angezeigten Bereichen steht die Seitenleiste flach, ohne Themen-Cluster. */
const NAV_FLACH_BIS = 9;
/* Seitenleiste, Zahl am Bereich (U-3): die Zahl der eingetragenen Angaben des Bereichs; ohne Angabe keine Zahl, ohne Depot auch keine. */
function sektorAngabenZahl(s) {
  try {
    const daten = (data && data.sektoren && data.sektoren[s.id]) || null;
    if (!daten || !Array.isArray(s.sektionen)) return 0;
    let n = 0;
    for (const sek of s.sektionen) for (const f of (sek.felder || [])) if (feldEingetragen(f, feldRohwert(s.id, f.id, daten))) n++;
    return n;
  } catch (_) { return 0; }
}
function _bereichZahlHTML(s) {
  const n = sektorAngabenZahl(s);
  return n > 0 ? '<span class="z">'.concat(n, '</span>') : '';
}
/* Anlässe der Übersicht und der Seitenleiste (17.11.2026): nach dem, was ausgefüllt und benutzt ist (entschieden 17.11.2026). Die Reihenfolge steht nur hier;
   die Übersicht zeigt die ersten vier, die Seitenleiste die ersten drei. Zuerst der zuletzt gewählte Anlass (data._letzterAnlass), dann die
   Anlässe mit den meisten eigenen Angaben (dieselbe Zählung wie „Herausgeben mit Anlass“, _anlassEigeneAngaben: Name, Geburtsdatum
   und Personenregister zählen nicht), bei Gleichstand in der Reihenfolge der Seite „Erledigen“, dann die feste Startauswahl
   des Moduls (`bereich-ablauf`, occasions.start; „Vorsorge treffen“ als vierter, entschieden 17.11.2026). Gezählt wird aus allen Anlässen: Katalog, Situationen aus Vorlagen
   und Anwendungen, über kernAPI.registriereAnlass angemeldete. Nie ein Anlass ohne konkreten Anlass (Klasse 0) und nie einer aus
   occasions.neverSuggested (fehlt die Liste, erscheint keiner); ausgeblendete (nicht übersetzt und leer) bleiben draußen. Ein Merkmal „benutzt“ je Anlass gibt es noch nicht. */
function _anlaesseFuerLeiste(max) {
  const alle = anlaesseAlle().concat(_dynamischeAnlaesse), never = _OCCASIONS.neverSuggested;
  if (!Array.isArray(never)) return [];
  const zulaessig = (a) => !!a && Number.isInteger(a.klasse) && a.klasse >= 1 && a.klasse <= 3 && !never.includes(a.id) && _anlassSichtbar(a);
  const aus = [];
  const dazu = (a) => { if (zulaessig(a) && !aus.some((x) => x.id === a.id)) aus.push(a); };
  const nachId = (id) => alle.find((x) => x.id === id);
  if (data && typeof data._letzterAnlass === 'string') dazu(nachId(data._letzterAnlass));
  alle.map((a, i) => ({ a, i, n: _anlassEigeneAngaben(a.id) })).filter((x) => x.n > 0)
    .sort((x, y) => (y.n - x.n) || (x.i - y.i)).forEach((x) => dazu(x.a));
  for (const id of (_OCCASIONS.start || [])) dazu(nachId(id));
  return aus.slice(0, max);
}

/* Umbau nach dem Desktop-Dummy (U-3, Schritt 3): das Suchfeld sitzt oben in der Kopfleiste, auf dem Handy (bis 767 px) oben in der Seitenleiste.
   Es ist EIN Element, das hierher und dorthin umzieht — die Kennungen und die Verdrahtung bleiben. */
/* Die Plätze entstehen zur Laufzeit (kein neues statisches Element im Kopf); die Kennungen der Plätze: id="tb-aktionen" und id="tb-suche-platz" (die Proben ohne Browser kennen Kennungen nur aus der Quelle). */
function _kopfPlatz(id, klasse, vorDem) {
  if (!document.getElementById(id)) {
    const nach = document.querySelector('.topbar ' + vorDem) || document.querySelector('.topbar .tb-save-status');   // am Handy steht der Anlege-Hinweis unter dem Kopf
    if (nach) {
      nach.insertAdjacentHTML('beforebegin', '<div></div>');
      const neu = nach.previousElementSibling;
      neu.id = id; neu.className = klasse;
    }
  }
  return document.getElementById(id);
}
/* Kopfleiste am Handy (Desktop-Dummy Z. 199–212, 17.11.2026): bis 767 px trägt der Kopf Marke, Depot, Lupe, den Speicher-Status (U2-ADR-211:
   Info-Zeichen im Kopf, bei Enge nur das Symbol) und den Knopf „Darstellung“. Der Anlege-Hinweis der Vorschau steht dann in einer eigenen Zeile unter
   dem Kopf, sichtbar ohne Antippen (der Dummy regelt ihn nicht). Ab 768 px kehrt er an seinen Platz vor dem Speicher-Status zurück.
   Die Kennung der Zeile: id="kopf-unterzeile". */
function _kopfUnterzeileOrdnen() {
  const tb = document.querySelector('.topbar');
  const pw = _pwHinweisElement;   // gestellt von _pwHinweisStellen (renderTopbar ruft sie vorher); kein zweiter Zugriff
  const st = document.getElementById('tb-save-status');
  if (!tb || !pw || !st || !tb.parentNode || typeof tb.insertBefore !== 'function') return;
  let zeile = document.getElementById('kopf-unterzeile');
  if (!zeile) {
    zeile = document.createElement('div');
    zeile.id = 'kopf-unterzeile'; zeile.className = 'kopf-unterzeile';
    tb.parentNode.insertBefore(zeile, tb.nextSibling);   // die Zeile steht neben dem Kopf, nicht in ihm
  }
  const schmal = uiWidthUpTo('narrowTo');
  if (schmal) { if (pw.parentElement !== zeile) zeile.appendChild(pw); }
  else if (pw.parentElement !== tb && st.parentElement === tb) tb.insertBefore(pw, st);
  zeile.hidden = !(schmal && !pw.hidden);
  const app = document.getElementById('app');
  if (app) app.classList.toggle('mit-kopf-unterzeile', !zeile.hidden);   // eigene Rasterzeile „auto“ (grundlage.css)
  const darst = document.getElementById('tb-darstellung');
  if (darst) darst.hidden = !schmal;   // ab 768 px aus, auch ohne Modul-CSS (Erscheinungsbild-Rückfall)
}
/* Der Knopf „Darstellung“ (17.11.2026): bis 767 px zeigt er mit einem Antippen Schriftgröße, Kontrast und Nachtansicht unter dem Kopf; die
   drei Schalter bleiben dieselben Knöpfe (#tb-a11y). Ab 768 px stehen sie wie bisher einzeln im Kopf, der Knopf ist dort ausgeblendet.
   Zeichen: das übliche Zeichen für Barrierefreiheit; der Name für Vorleseprogramme kommt aus STRINGS.darstellungKnopf.
   Die Kennung des Knopfs: id="tb-darstellung". */
function _kopfDarstellung() {
  const leiste = document.getElementById('tb-a11y');
  if (!leiste || typeof leiste.insertAdjacentHTML !== 'function') return;
  let k = document.getElementById('tb-darstellung');
  if (!k) {
    leiste.insertAdjacentHTML('beforebegin', '<button></button>');
    k = leiste.previousElementSibling;
    k.id = 'tb-darstellung'; k.type = 'button'; k.className = 'a11y-btn tb-darstellung';
    k.setAttribute('aria-controls', 'tb-a11y');
    k.setAttribute('aria-expanded', 'false');
    const zu = () => { const tb = document.querySelector('.topbar'); if (tb) tb.classList.remove('darstellung-auf'); k.setAttribute('aria-expanded', 'false'); };
    k.onclick = (ev) => {
      ev.stopPropagation();
      const tb = document.querySelector('.topbar');
      if (!tb) return;
      const auf = !tb.classList.contains('darstellung-auf');
      tb.classList.toggle('darstellung-auf', auf);
      k.setAttribute('aria-expanded', auf ? 'true' : 'false');
    };
    document.addEventListener('click', (ev) => { if (!leiste.contains(ev.target) && ev.target !== k) zu(); });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && k.getAttribute('aria-expanded') === 'true') { zu(); k.focus(); } });
  }
  k.hidden = !uiWidthUpTo('narrowTo');   // in der breiten Ansicht aus
  k.setAttribute('aria-label', STRINGS.darstellungKnopf);
  const sym = _svgIconElement(ICONS.barrierefrei, uiMeasure('iconRow'));
  if (sym) k.replaceChildren(sym); else k.textContent = '';
}
/* Das Symbol als DOM-Element statt als HTML-Text: dieselben Maße und Striche wie svgIcon(), die Formen kommen aus der festen
   Konstante ICONS (nur leere Elemente mit Attributen: circle, path …). Ohne createElementNS (Test-Harness) gibt es null. */
function _svgIconElement(pfad, groesse) {
  if (!pfad || typeof document === 'undefined' || typeof document.createElementNS !== 'function') return null;
  const NS = 'http://www.w3.org/2000/svg';
  const f = uiFrame(''), g = String(groesse || f.size);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', g); svg.setAttribute('height', g); svg.setAttribute('viewBox', '0 0 ' + f.grid + ' ' + f.grid);
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', String(f.stroke));
  svg.setAttribute('stroke-linecap', f.cap); svg.setAttribute('stroke-linejoin', f.join);
  const form = /<([a-z]+)((?:\s+[a-z-]+="[^"]*")*)\s*\/>/g;
  let m;
  while ((m = form.exec(String(pfad)))) {
    const el = document.createElementNS(NS, m[1]);
    const at = /([a-z-]+)="([^"]*)"/g;
    let a;
    while ((a = at.exec(m[2]))) el.setAttribute(a[1], a[2]);
    svg.appendChild(el);
  }
  return svg;
}
/* Schmale Ansicht (Handy): die Suche steht im Kopf immer als Lupe. */
function _kopfSchmal() { return uiWidthUpTo('narrowTo'); }
function _kopfSucheOrdnen() {
  const f = document.querySelector('.suche-feld');
  const platz = document.getElementById('tb-suche-platz');
  const sb = document.getElementById('sidebar');
  if (!f || !platz || !sb) return;
  const _tb = document.querySelector('.topbar');
  const tbEng = !!(_tb && (_tb.classList.contains('tb-eng-0') || _tb.classList.contains('tb-eng-1')));   // zu enge Kopfleiste: die Suche steht wie am Handy oben in der Seitenleiste
  const schmal = tbEng || _kopfSchmal();
  const lupeAuf = document.documentElement.classList.contains('suche-lupe-auf');   // die Lupe hat das Feld in den Kopf geholt
  if (_tb) _tb.classList.toggle('tb-suche-lupe', schmal);
  if (schmal && !lupeAuf) { if (f.parentElement !== sb) sb.insertAdjacentElement('afterbegin', f); }
  else if (f.parentElement !== platz) platz.appendChild(f);
}
/* Die Lupe im Kopf (U-8a, 17.11.2026, Desktop-Dummy D87, Handy M06): bei schmaler Kopfleiste steht sie statt des Suchfelds im Kopf. Ein Tipp holt
   das Feld in den Kopf und öffnet es als Palette; verlässt der Fokus das Feld, schließt sie und das Feld geht zurück in die Seitenleiste.
   Die Kennung des Knopfs: id="tb-lupe". */
function _kopfLupe() {
  const platz = document.getElementById('tb-suche-platz');
  if (!platz || document.getElementById('tb-lupe')) return;
  platz.insertAdjacentHTML('afterend', '<button></button>');
  const k = platz.nextElementSibling;
  k.id = 'tb-lupe'; k.type = 'button'; k.className = 'a11y-btn tb-lupe';
  k.setAttribute('aria-label', STRINGS.sucheLabel);
  k.innerHTML = svgIcon(ICONS.search, 'iconRow');
  k.onclick = sucheLupeOeffnen;
}
function sucheLupeOeffnen() {
  document.documentElement.classList.add('suche-lupe-auf');
  _kopfSucheOrdnen();
  const e = document.getElementById('suche-eingabe');
  if (e && e.focus) e.focus();
}
function sucheLupeSchliessen() {
  if (!document.documentElement.classList.contains('suche-lupe-auf')) return;
  document.documentElement.classList.remove('suche-lupe-auf');
  _kopfSucheOrdnen();
}
if (typeof window !== 'undefined' && window.matchMedia && !window.__vdKopfSucheMq && uiMeasure('narrowTo') > 0) {
  window.__vdKopfSucheMq = window.matchMedia('(max-width:' + uiMeasure('narrowTo') + 'px)');
  const _mq = window.__vdKopfSucheMq;
  if (_mq.addEventListener) _mq.addEventListener('change', _kopfSucheOrdnen);
}

/* Label in der Anwendung (16.11.2026, Desktop-Dummy „Label mit (i)“): das Bild des Labels steht im Fuß der Seitenleiste über Notfall und
   Einstellungen, auf jeder Seite ohne Klick; am Handy ist die Leiste das Menü, das Bild steht dort unter den Bereichen. Daneben ein Info-Zeichen
   (Muster 26, infoblattVerdrahten), das Blatt nennt Label, Herausgeber und Zeit, wofür es steht, und verlinkt die Seite des Labels.
   LABEL_ANZEIGE ist die eine Stelle, an der die Anzeige hängt, Vorgabe aus. Umgelegt wird sie erst, wenn der Herausgeber das Label öffentlich
   genannt hat, als eigener, freigegebener Commit. LABEL_BILD trägt die eingebettete Bilddatei (data:image/…, kein Nachladen von
   außen) und bleibt leer, bis die freigegebene Fassung vorliegt; LABEL_SEITE ist die Seite des Labels beim Herausgeber, nur https. Die Texte (labelTitel …)
   sind neutrale Platzhalter; Wortlaut, Bild und Seite kommen mit dem Commit, der die Anzeige einschaltet. Aus, ohne Bild oder ohne Seite steht
   nichts davon im DOM.
   Probe: tests/label-in-anwendung.test.js. */
const LABEL_ANZEIGE = false;
const LABEL_BILD = '';
const LABEL_SEITE = '';
function labelSeitenleisteHTML() {
  const ziel = _verweisZielGeprueft(LABEL_SEITE);   // nur https:, sonst kein Label
  if (!LABEL_ANZEIGE || !LABEL_BILD || !ziel) return '';
  const bildHTML = '<img class="nav-label-bild" src="' + escapeAttr(LABEL_BILD) + '" alt="' + escapeAttr(STRINGS.labelBildAlt) + '">';
  // Knopf und Blatt aus dem Baustein (Muster 26): Kennungen nav-label-knopf, -blatt, -text, -verstanden.
  return infoBeschriftungHTML('nav-label', bildHTML, STRINGS.labelTitel, STRINGS.labelText,
    { huelle: 'nav-label', wer: STRINGS.labelWer, werKlasse: 'nav-label-wer', link: { ziel, text: STRINGS.labelLink } });
}

// Navpunkt „Vertretung auf einen Blick“: fertiges Markup Stück für Stück, der Titel maskiert aus STRINGS.navVertretung.
function navVertretungHTML() {
  let h = '<button class="nav-item" data-vertretung="1"><span class="ico">';
  h += icon('users');
  h += '</span><span>';
  h += escapeHTML(STRINGS.navVertretung);
  h += '</span></button>';
  return h;
}
function renderSidebar() {
  const sb = document.getElementById('sidebar');
  // In der Notfall-Sicht ist „Notfall“ der aktive Eintrag, nicht der Bereich, aus dem sie betreten wurde (der bleibt im Zustand,
  // „Schließen“ kehrt dorthin zurück; markiert wird er erst wieder danach).
  const inQuickView = quickViewOpen();
  const _ansicht = inQuickView ? QUICK_VIEW_MODE : aktiveAnsicht;
  const _sektorAktiv = inQuickView ? null : aktiverSektorId;
  // Navigations-Suche (Suchfunktion-Nachtrag, 02.08.2026) — von der Welcome-Seite
  // hierher verschoben: dort deckten die vorhandenen Einstiege die Orientierung schon ab,
  // hier — im offenen, laufend ergänzten Depot — fehlte die Suche bisher ganz. Ganz oben,
  // noch vor „Depot verlassen": sichtbar ohne Entdecken (kein Icon-Muster), gleiche Vorgabe
  // wie am alten Ort. Gleicher Katalog, gleiche Zielfunktionen (_sucheVerdrahten unten),
  // kein zweiter Suchmechanismus.
  const sucheHtml = '<div class="suche-feld">' +
      // Lupe im Suchfeld (Umbau U-3, Desktop-Dummy): Zeichen ohne Text, das Feld trägt seine Beschriftung selbst.
      svgSymbol('searchField', 'suche-lupe', 'iconText') +
      '<input type="text" id="suche-eingabe" role="combobox" aria-autocomplete="list" aria-expanded="false"' +
      ' aria-controls="suche-vorschlaege" aria-label="' + escapeHTML(STRINGS.sucheLabel) + '" autocomplete="off"' +
      ' placeholder="' + escapeHTML(STRINGS.suchePlatzhalter) + '">' +
      '<ul class="suche-vorschlaege" id="suche-vorschlaege" role="listbox" hidden></ul>' +
      '<kbd class="suche-kurz" aria-hidden="true">' + svgSymbol('commandKey', 'suche-kurz-cmd', 'iconKey') + ' K</kbd>' +
    '</div>';
  let html = '';
  // Umbau nach dem Desktop-Dummy (U-3, Schritt 2, 15.11.2026): oben stehen Übersicht und „Herausgegeben“, darunter die Bereiche, die Anlässe,
  // „Mehr“, unten Notfall und die Einstellungen. Anlass-Auswahl, Notfall, Hilfe und Sprache behalten ihre Kennungen und Wege, nur der Platz ändert sich.
  html += '<button class="nav-item" data-uebersicht="1">'.replace('nav-item"', (_ansicht === 'kartenraster' ? ['nav-item', 'aktiv'].join(' ') : 'nav-item') + '"') +
    '<span class="ico">'.concat(icon('home'), '</span><span>', STRINGS.navUebersicht, '</span>', uebersichtOffeneAnfragen().length ? '<span class="punkt" data-uebersicht-punkt="1"></span>' : '', '</button>');
  html += '<button class="nav-item' + (_ansicht === 'uebergabe-protokoll' ? ' aktiv' : '') + '" data-uebergabe-protokoll="1">' +
    '<span class="ico">' + icon('fileDown') + '</span><span>' + STRINGS.navUebergabeProtokoll + '</span></button>';
  // Sprachwahl (A5, Entscheid 11.11.2026): bleibt oben im Blickfeld, ohne Aufklappen; sie erscheint nur, wenn mindestens zwei volle Sprachen vorliegen.
  html += depotSprachKnopfHTML();
  // "Weitermachen" (Fortsetzen-Fokus, 26.08.2026) ENTFERNT (28.08.2026, Entscheidung,
  // bereits vor dem Bau grundsätzlich abgelehnt — "Leute tragen nicht kontinuierlich Sachen ein,
  // wo sie vorher waren ist vollkommen egal"): keine Besuchs-Historie mehr, kein Tracking-State.
  // Der Umschalter "Alle Bereiche zeigen" bleibt (eigenständig entschieden, U2-ADR-171 hängt
  // NICHT an Weitermachen — breite E2E-/Unit-Test-Abhängigkeit auf .bereiche-umschalter geprüft,
  // s. Commit) — offen, sobald ein Bereich aktiv ist, sonst würde die aktive Markierung hinter
  // einem geschlossenen <details> verschwinden (kein flacher Weitermachen-Knopf zeigt sie mehr
  // außerhalb). Ohne aktiven Bereich (z. B. Anlass-/Situationsansicht) bleibt er zu.
  // EINTRAGEN — die Bereiche (gleichwertiger Bereichs-Weg, kein Nebenweg), seit U2-ADR-171
  // (25.08.2026) in Themen-Clustern + Auffangbecken „Module", jedes Cluster kollabierbar.
  // Navigation A (Produktentscheidung 05.10.2026): die Bereiche stehen wieder SICHTBAR in der
  // Seitenleiste, nicht mehr hinter „Alle Bereiche zeigen" (26.08.2026) — ein Titel, darunter die
  // Cluster. Das Cluster mit dem aktiven Bereich ist offen, die übrigen zu.
  html += '<div class="gruppe-titel">' + STRINGS.gruppeBereiche + '</div>';
  if (_nichtUebersetzteZeigen || _nichtUebersetztesAusgeblendet()) {
    html += '<button class="nav-item nav-umschalter" data-nicht-uebersetzt-zeigen="1" aria-pressed="' + escapeAttr(_nichtUebersetzteZeigen ? 'true' : 'false') + '">' +
      escapeHTML(STRINGS.navNichtUebersetzteZeigen) + '</button>';
  }
  /* Navigation A, ruhige Fassung (Produktentscheidung 05.10.2026: „Viel zuviel Kleinscheiss“): je Bereich EINE Zeile, der
     Name ohne Unterzeile — die Unterzeilen (`navUnterzeile`, 09.09.2026) bleiben im Katalog und auf den Karten, nicht in der
     Leiste. Gruppiert wird nur, wo es viele Bereiche gibt: bis NAV_FLACH_BIS Bereiche (Pro: sieben, mit Tieren acht) steht
     eine flache Liste, darüber die Themen-Cluster (U2-ADR-171). Gemessen wird die angezeigte Menge, nicht das Produkt. */
  const _gruppen = bereicheNachClusterSichtbar();   // A389: die Navigation zeigt angedockte Bereiche neben den eingebauten
  const _flach = _gruppen.reduce((n, g) => n + g.bereiche.length, 0) <= NAV_FLACH_BIS;
  /* `nurKennung`: Bereich eines nicht wirksamen Moduls der Datei — derselbe Bereichs-Knopf, ohne Zeichen und Zahl, unter seiner Kennung. */
  const _bereichKnopf = (s, nurKennung) => {
    const aktiv = (_ansicht === 'sektor' && s.id === _sektorAktiv);
    return '<button class="nav-item' + (aktiv ? ' aktiv' : '') + '" data-sektor="' + escapeAttr(s.id) + '">' +
      (nurKennung ? '' : '<span class="ico">' + icon(s.icon) + '</span>') + '<span>' + escapeHTML(s.label) + '</span>'.concat(nurKennung ? '' : _bereichZahlHTML(s), '</button>');
  };
  /* Lesen ja, gelten nein: Bereiche eines nicht wirksamen Moduls der Datei, unter ihrer Kennung (29.11.2026). */
  const _nichtWirksam = _bereicheNichtWirksam(data).map((b) => _bereichKnopf({ id: b.id, label: b.id }, true)).join('');
  for (const gruppe of _gruppen) {
    if (_flach) { for (const s of gruppe.bereiche) html += _bereichKnopf(s); continue; }
    const enthaeltAktiv = gruppe.bereiche.some((s) => _ansicht === 'sektor' && s.id === _sektorAktiv);
    html += '<details class="nav-gruppe"' + (enthaeltAktiv ? ' open' : '') + '><summary>' + gruppe.titel + '</summary>';
    for (const s of gruppe.bereiche) html += _bereichKnopf(s);
    html += '</details>';
  }
  html += _nichtWirksam;
  // WEITERE BEREICHE — das Template-Verzeichnis (C2, 07.09.2026, Entwurf „Ort für Templates").
  // KEIN vierzehnter Bereich: hält keine eigenen Daten, zeigt nur den Einstieg zu bereits
  // eingelassenen Templates (logikModuleAlsKarten() — dieselbe Quelle wie das Vorsorge-Regal,
  // keine zweite Erhebung). Erscheint NUR, wenn mindestens eines angedockt ist — kein
  // Platzhalter, kein Hinweis, wenn keins da ist (Hausregel, s. sektorHatDaten/_engineHasData).
  // Der Render-Anker jedes Templates bleibt unverändert (dokumentOeffnen); dieser Ort ist ein
  // zweiter Einstieg zum selben Ziel, kein zweiter Datenweg.
  // EIGENES Attribut `data-modul-verzeichnis`, NICHT `data-modul-karte` (-Fund
  // 07.09.2026): `data-modul-karte` gehört ausschließlich der Regal-Karte in
  // vorsorgeRegalHTML()/logikModuleAlsKarten() — dieselbe Kennung an zwei Elementen bricht
  // Playwright mit „strict mode violation: resolved to 2 elements". S. Wächter
  // tests/data-modul-karte-exklusiv-regal.test.js.
  // Nutzer-Rückmeldung v1.0-rc.501 (12.09.2026), Entscheidung wörtlich: „es sind ja
  // Bereiche, und nicht nachsehen … könnten als Weitere Bereiche extra gekennzeichnet sein,
  // also als nicht nativ dazugehörend … aber bei Nachschauen haben sie nichts zu suchen." Bisher
  // eine offene Flachliste zwischen den Bereichen und NACHSEHEN — dadurch immer sichtbarer als
  // die dreizehn echten, klappenden Bereiche. Jetzt dieselbe Klapp-Struktur (.nav-gruppe), ein
  // eigenes Icon (package, sonst nirgends in der Sidebar) markiert die Gruppe als nicht-nativ,
  // ohne neuen Text zu erfinden — die vorhandene modulKarteHerkunft()-Unterzeile je Eintrag
  // bleibt zusätzlich stehen.
  const _weitereBereiche = logikModuleAlsKarten().filter((k) => k.selbstEingelassen);   // nur selbst geladene (17.09.2026)
  if (_weitereBereiche.length) {
    html += '<details class="nav-gruppe nav-gruppe-fremd"><summary><span class="ico">' + ZEICHEN_VORLAGE_HTML + '</span> ' + STRINGS.gruppeWeitereBereiche + '</summary>';
    for (const m of _weitereBereiche) {
      const _titel = _dokumentTextsatzText(_typFuerModulId(m.id), 'name', m.titel);
      const _herkunft = modulKarteHerkunft(m);
      html += '<button class="nav-item" data-modul-verzeichnis="' + escapeHTML(m.id) + '">' +
        '<span class="ico">' + icon('fileText') + '</span><span class="nav-item-text"><span>' + escapeHTML(_titel) + '</span>' +
        (_herkunft ? '<span class="nav-item-sub">' + escapeHTML(_herkunft) + '</span>' : '') + '</span></button>';
    }
    html += '</details>';
  }
  // ANLÄSSE (U-3, Schritt 2): die ersten Anlässe der Auswahl einzeln, am Ende der Weg zur ganzen Auswahl (die Frage der Startseite,
  // `data-anlass-auswahl`, derselbe Eintrag wie bisher). Jeder Anlass führt wie seine Kachel ins Situationsblatt (waehleAnlass).
  html += '<div class="gruppe-titel">' + STRINGS.gruppeAnlaesse + '</div>';
  for (const a of _anlaesseFuerLeiste(3)) {
    html += '<button class="nav-item" data-anlass-nav="' + escapeAttr(a.id) + '"><span class="ico">'.concat(icon('fileText'), '</span><span>', escapeHTML(a.label), '</span></button>');
  }
  html += '<button class="nav-item' + ((_ansicht === 'situation' || _ansicht === 'erledigen') ? ' aktiv' : '') + '" data-anlass-auswahl="1">' +
    '<span class="ico">' + icon('fileText') + '</span><span>' + STRINGS.navFuerEinenAnlass + '</span></button>';
  // „Vertretung auf einen Blick“ (Gestaltungsleitung, 01.11.2026): wo das Produkt Bereiche ersetzt (Pro) und der Punkt „Notfall“ deshalb fehlt,
  // steht dieselbe Ansicht (openQuickView) unter eigenem Namen direkt unter dem Einstieg; die Seitenleiste ist am Handy zugleich das Menü.
  // Der Titel steht im Klartext an der Quelle (strings:navVertretung im Sprachmodul, Pro: textsatz-pro-startseite); navVertretungHTML maskiert ihn.
  if (_BEREICH_IDS_ERSETZT.length > 0 && !_cardInProduct()) html += navVertretungHTML();
  // AUSTAUSCH UND ÜBERBLICK (Navigation A, Produktentscheidung 05.10.2026: „Austausch und Überblick,
  // und da ist alles drin"). EIN eingeklappter Punkt unter den Bereichen statt der zwei Gruppen
  // NACHSEHEN (Zug 1, 10.08.2026) und AUSTAUSCH (Zug 1) — die beiden trugen zum Teil dieselben
  // Wege („Daten herausgeben" und „Herausgegeben" in getrennten Gruppen). Jeder Eintrag steht
  // hier genau einmal. Reihenfolge (Produktentscheidung 05.10.2026): erst die Handlungen (Daten einlesen, Daten herausgeben),
  // direkt darunter „Herausgegeben“ (das Protokoll dazu), dann Meine Dokumente, Prüftermine, Sub-Depots. Offen, solange eine seiner Sichten aktiv ist — sonst
  // verschwände die aktive Markierung hinter einem geschlossenen <details>.
  // Einlesen/Herausgeben sind BEREICH-NEUTRAL: `flowEinlesenZentral` → „Wohin einlesen?"
  // (U2-ADR-056), `flowHerausgebenZentral` → „Woraus herausgeben?" (U2-ADR-057). An
  // darfBearbeiten gebunden wie bisher (kein Sub-Depot-Handling in Notfall/Angehörigen-Sicht);
  // „Verwaltete Depots" ebenso (Zug 5, 09.08.2026: Titel identisch mit der Sicht selbst).
  // Der Punkt steht offen, wenn einer seiner Einträge aktiv ist — abgelesen an den Einträgen selbst, keine zweite Liste.
  let austausch = '';
  let kopfAktionen = '';
  // Umschau (06.10.2026): „Daten einlesen“ und „Sub-Depots“ stehen auch ohne Depot da und führen zu „Depot anlegen“
  // (umschauEinrichten bzw. D35), statt still zu fehlen. „Daten herausgeben“ bleibt weg: ohne Depot gibt es nichts herauszugeben.
  const _umschauWege = imVorschau() && !imVorfuehrung();
  if (Modus.darfBearbeiten() || _umschauWege) {
    kopfAktionen += '<button type="button" class="btn btn-sek tb-aktion" data-einlesen-zentral="1" aria-label="' + escapeAttr(nameMitSichtbaremText(STRINGS.kopfEinlesen, STRINGS.einlesenKnopf)) + '">' + escapeHTML(STRINGS.kopfEinlesen) + '</button>';
    austausch += '<button class="' + escapeAttr(_ansicht === 'einlesen' ? 'nav-item aktiv' : 'nav-item') + '" data-einlesen-schmal="1"><span class="ico">' + icon('fileText') + '</span><span>' + STRINGS.einlesenKnopf + '</span></button>';
  }
  if (Modus.darfBearbeiten()) {
    kopfAktionen += '<button type="button" class="btn tb-aktion tb-aktion-haupt" data-weitergeben-zentral="1" aria-label="' + escapeAttr(nameMitSichtbaremText(STRINGS.kopfHerausgeben)) + '">' + escapeHTML(STRINGS.kopfHerausgeben) + '</button>';
    austausch += '<button class="nav-item" data-weitergeben-schmal="1"><span class="ico">' + icon('fileDown') + '</span><span>' + STRINGS.navWeitergeben + '</span></button>';
  }
  // D3 (30.11.2026): der Eintrag führt auf die Seite „Dokumente“ (Wagen D2); die Mappe der Dateien bleibt von dort erreichbar.
  austausch += '<button class="nav-item' + ((_ansicht === 'dokumente' || _ansicht === 'mappe') ? ' aktiv' : '') + '" data-mappe="1">' +
    '<span class="ico">' + icon('folder') + '</span><span>' + STRINGS.navMappe + '</span></button>';
  // Auszüge und Vorlagen (01.11.2026, Befund P11): wo kein Bereich das Regal trägt (Pro), stehen dessen Karten hier, nicht oben in „Vollmachten“.
  const navAktiv = (ansicht) => (_ansicht === ansicht ? ' aktiv' : '');
  if (auszuegeEintragAngezeigt()) {
    austausch += '<button class="nav-item' + navAktiv('auszuege') + '" data-auszuege="1"><span class="ico">';   // Fertiges, oben maskiertes Markup wird einzeln angehängt, nicht zwischen Tags verkettet.
    austausch += icon('fileDown');
    austausch += '</span><span>' + STRINGS.navAuszuege + '</span></button>';
  }
  austausch += '<button class="nav-item' + navAktiv('prueftermine') + '" data-prueftermine="1">' +
    '<span class="ico">' + icon('clock') + '</span><span>' + STRINGS.navPrueftermine + '</span></button>';
  if (Modus.darfBearbeiten() || _umschauWege) {
    const verwaltungKnopf = (aktiveAnsicht === 'verwaltung' ? ' aktiv' : '') + '" data-verwaltete-depots="1"><span class="ico">';
    austausch += '<button class="nav-item' + (inQuickView ? verwaltungKnopf.replace(/^ aktiv/, '') : verwaltungKnopf) + icon('users') + '</span><span>' + STRINGS.verwalteteTitel + '</span></button>';
  }
  html += '<details class="nav-gruppe nav-gruppe-austausch"' + (austausch.includes('nav-item aktiv') ? ' open' : '') + '><summary>' + STRINGS.gruppeAustausch + '</summary>';
  html += austausch;
  html += '</details>';
  // Nachtrag (Gesamtumbau 08.08.2026, Zug 5, Testprotokoll 08.08.): ans UNTERE Ende der
  // Navigation verschoben, nicht mehr ganz oben — ein Ausgang gehört ans Ende eines Wegs, nicht an
  // dessen Anfang. Struktur-Spec §4 galt bislang „oben, nach der Suche"; diese Zeile löst das ab.
  // Über und Hinweise (Entscheidung 07.10.2026, U2-ADR-496 Nr. 6 Nachtrag 30.10.2026): der Eintrag steht unten, und beim Eintrag steht leise „Bereitgestellt
  // mit …“ (Anker data-herkunft-hinweis="app", derselbe Schlüssel wie am Herkunftsort). Am Handy ist diese Leiste das Menü. Abschalten kann den Hinweis allein
  // der Schalter im signierten Branding v2 (`_herkunftHinweisAppAus`, U2-ADR-473 W2); den Eintrag trifft er nie.
  // Unten (U-3, Schritt 2; D13): Notfall, Hilfe, „Einstellungen“, „Depot verlassen“; „Über und Hinweise“ mit dem
  // Herkunftshinweis bleibt sichtbar am Fuß. Notfall (U2-ADR-059): Bürger-Sicht der Akut-Angaben, Read-only, daher nicht an darfBearbeiten gebunden;
  // ohne die Bereiche der Notfall-Sicht (Pro) entfällt der Knopf ganz (`data-schutz` erzwingt die Anzeige, verbergen reicht nicht).
  html += labelSeitenleisteHTML();   // Label mit Info-Zeichen über Notfall und Einstellungen (LABEL_ANZEIGE)
  html += '<div class="nav-unten">';
  if (_cardInProduct()) html += '<button class="nav-item" data-quick="1" data-schutz>'.replace('nav-item"', (inQuickView ? ['nav-item', 'aktiv'].join(' ') : 'nav-item') + '"') +
    '<span class="ico">' + icon('alertTriangle') + '</span><span>' + escapeHTML(_quickText('title')) + '</span></button>';
  // D13 (17.11.2026): Hilfe, „Einstellungen“ und „Depot verlassen“ stehen sichtbar als eigene Punkte neben Notfall, in keiner Gruppe.
  // Hilfe (U2-ADR-425): Overlay wie Notfall, read-only.
  html += '<button class="nav-item" data-hilfe="1"><span class="ico">' + icon('helpCircle') + '</span><span>' + STRINGS.navHilfe + '</span></button>';
  // „Einstellungen“ öffnet die Einstellungen, am Rechner und am Handy (dort ist diese Leiste das Menü); das Zahnrad im Kopf bleibt daneben.
  html += '<button class="nav-item" data-einstellungen="1"><span class="ico">' + icon('settings') + '</span><span>' + STRINGS.einstTitel + '</span></button>';
  html += '<button class="nav-item nav-item-klein" data-verlassen="1"><span class="ico">' + icon('home') + '</span><span>' + STRINGS.navDepotVerlassen + '</span></button>';
  html += '</div>';
  html += '<div class="nav-fuss-ort"><button class="' + escapeAttr(['nav-item', _ansicht === 'ueber-hinweise' && 'aktiv'].filter(Boolean).join(' ')) + '" data-ueber-hinweise="1"><span>' + escapeHTML(STRINGS.ueberHinweiseTitel) + '</span></button>' +
    (_herkunftHinweisAppAus() ? '' : '<p class="nav-hinweis-app" data-herkunft-hinweis="app">' + escapeHTML(_herkunftsortAusgabe('herkunftPoweredBy', STRINGS.herkunftPoweredBy)) + '</p>') + '</div>';
  sb.innerHTML = html;
  // Umbau nach dem Desktop-Dummy (U-3, Schritt 3): Suche und die beiden Handlungen oben in der Kopfleiste; ohne Platz bleiben sie in der Seitenleiste.
  const _platzAktionen = _kopfPlatz('tb-aktionen', 'tb-aktionen', '.a11y-leiste');
  _kopfPlatz('tb-suche-platz', 'tb-suche-platz', '.tb-pw-hinweis');
  _kopfLupe();
  _kopfDarstellung();
  const _altesSuchfeld = document.getElementById('tb-suche-platz');
  if (_altesSuchfeld) _altesSuchfeld.textContent = '';   // das beim letzten Zeichnen hierher gezogene Feld weicht dem neuen
  sb.insertAdjacentHTML('afterbegin', sucheHtml);
  _kopfSucheOrdnen();
  if (_platzAktionen) _platzAktionen.innerHTML = kopfAktionen; else if (kopfAktionen) sb.insertAdjacentHTML('afterbegin', kopfAktionen.replace(/ tb-aktion[a-z-]*/g, ''));
  // Glied 9 (Auftragskette Nacht Andockbarkeit, 16.08.2026): Das Haupt-`nav` steht in fünf Sichten
  // neben bis zu zwei weiteren `nav`-Landmarks (`.regal`, `.regal-sprungliste`/`.toc`) — beide
  // tragen längst einen `aria-label`, dieses nicht. Für eine Screenreader-Nutzerin heißen dann
  // zwei Landmarks gleich („Navigation"). `landmark-unique` ist axe-`best-practice`, nicht
  // WCAG-AA — deshalb war es bis heute kein Verstoß, nur eine Unschärfe. Der Name kommt aus
  // STRINGS statt als Attribut ins statische Gerüst: dort ist er austauschbar.
  sb.setAttribute('aria-label', STRINGS.navHauptLabel);
  // WCAG 1.3.1/2.4.8 (B16-ADR-033, BITV-Messung 06.12.2026): der Ort steht nicht nur in der Klasse „aktiv“, sondern auch für
  // Vorlese-Programme — jeder aktive Eintrag trägt aria-current="page", jeder andere keines.
  sb.querySelectorAll('.nav-item').forEach((b) => { if (b.classList.contains('aktiv')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  _sucheVerdrahten();   // Navigations-Suche (Suchfunktion-Nachtrag, 02.08.2026)
  sb.querySelectorAll('[data-verlassen]').forEach(b => {
    b.onclick = geheZuZuhause;
  });
  sb.querySelectorAll('[data-sprachwechsel]').forEach(b => {
    b.onclick = () => textsatzSpracheWaehlen(b.getAttribute('data-sprachwechsel'));
  });
  sb.querySelectorAll('[data-quick]').forEach(b => {
    b.onclick = openQuickView;   // U2-ADR-059: Bürger-Notfall-Sicht (live), getrennt vom Sanitäter-Weg
  });
  infoblattVerdrahten('nav-label-knopf', 'nav-label-blatt', 'nav-label-verstanden');
  sb.querySelectorAll('[data-ueber-hinweise]').forEach(b => {
    b.onclick = oeffneUeberHinweise;   // Seite statt Fußzeile
  });
  sb.querySelectorAll('[data-einstellungen]').forEach((b) => { b.onclick = () => { schliesseMenue(); flowEinstellungen(); }; });
  sb.querySelectorAll('[data-vertretung]').forEach(b => {
    b.onclick = openQuickView;
  });
  sb.querySelectorAll('[data-hilfe]').forEach(b => {
    b.onclick = () => hilfeOeffnen();   // U2-ADR-425: Bedienungsanleitung, Overlay-Mechanik wie Notfall
  });
  sb.querySelectorAll('[data-sektor]').forEach(b => {
    b.onclick = () => oeffneSektor(b.getAttribute('data-sektor'));
  });
  // WEITERE BEREICHE — derselbe Öffnungsweg wie die Regal-Karte im Bereich selbst
  // (dokumentOeffnen, s. verdrahteSektorAktionen), hier nur ein zweiter Auslöser zum selben Ziel.
  sb.querySelectorAll('[data-modul-verzeichnis]').forEach(b => {
    b.onclick = () => dokumentOeffnen(b.getAttribute('data-modul-verzeichnis'));
  });
  sb.querySelectorAll('[data-uebersicht]').forEach(b => {
    b.onclick = oeffneEintragenUebersicht;   // U-3: bis zum Umbau der Übersicht (Schritt 4) die Eintragen-Übersicht
  });
  sb.querySelectorAll('[data-anlass-nav]').forEach(b => {
    b.onclick = () => waehleAnlass(b.getAttribute('data-anlass-nav'));
  });
  sb.querySelectorAll('[data-anlass-auswahl]').forEach(b => {
    b.onclick = oeffneErledigen;   // Zielbild 04: die Seite im App-Rahmen, nicht mehr der Schirm über der App
  });
  sb.querySelectorAll('[data-nicht-uebersetzt-zeigen]').forEach(b => {
    b.onclick = () => { nichtUebersetzteZeigenSetzen(!_nichtUebersetzteZeigen); renderSidebar(); if (aktiveAnsicht === 'kartenraster') renderEintragenUebersicht(); };
  });
  sb.querySelectorAll('[data-mappe]').forEach(b => {
    b.onclick = () => oeffneDokumente();
  });
  sb.querySelectorAll('[data-auszuege]').forEach(b => {
    b.onclick = oeffneAuszuege;
  });
  sb.querySelectorAll('[data-prueftermine]').forEach(b => {
    b.onclick = oeffnePrueftermine;
  });
  sb.querySelectorAll('[data-uebergabe-protokoll]').forEach(b => {
    b.onclick = oeffneUebergabeProtokoll;
  });
  document.querySelectorAll('[data-weitergeben-zentral],[data-weitergeben-schmal]').forEach(b => {
    b.onclick = () => flowHerausgebenZentral();   // bereich-neutral: „Woraus herausgeben?" (U2-ADR-057)
  });
  sb.querySelectorAll('[data-verwaltete-depots]').forEach(b => {
    b.onclick = oeffneVerwaltung;   // Zug 5 — derselbe Übergang wie bisher aus der Depot-Pille
  });
  document.querySelectorAll('[data-einlesen-zentral],[data-einlesen-schmal]').forEach(b => {
    b.onclick = () => (imVorschau() ? umschauEinrichten(null, null) : oeffneEinlesen());   // bereich-neutral: „Wohin einlesen?" (U2-ADR-056); Umschau: erst das Depot
  });
  try { _seitenleisteRubrikenZeichnen(); } catch (_) {}   // AP 3: die Rubriken des offenen Bereichs überdauern ein Neuzeichnen der Seitenleiste
}

// Datums-Plausibilität für den generischen Sektor-/Situations-Speicherpfad (Nachbesserung
// 20.07.2026, Geräte-Befund file://): prüft gegen die min/max-Attribute, die feldInputHTML bereits
// am <input> gesetzt hat (Format + Jahresbereich + evtl. keineZukunft). Bewusst NICHT über
// _datumPlausibel(feld.keineZukunft, feld.datumJahrMin) — im Situations-Zweig sind manche Felder
// inline definiert und nicht über _feldDef(sektorId, fid) auflösbar; die DOM-min/max-Attribute
// sind hier die verlässliche, aufrufer-unabhängige Quelle (identisch mit dem, was gerendert wurde).
/* Die Meldung zu einem abgelehnten Datum nennt den Grund (Durchgang als fremde Nutzerin, 24.11.2026, I4): Zeichen, die keine Ziffern
   sind; ein Tag, den es im Kalender nicht gibt (31.02.); sonst bleibt „Bitte prüfen Sie Tag, Monat und Jahr.“ Ein Feld ohne Teile
   (ISO-Eingabe) behält seinen Satz. */
function _datumFehlerText(inp, v) {
  if (!(inp && inp.hasAttribute && inp.hasAttribute('data-datum-iso'))) return STRINGS.feldFehlerDatum;
  if (inp.getAttribute('data-datum-nichtziffern') === '1') return STRINGS.feldFehlerDatumZiffern;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
  if (m && +m[1] > 0 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCDate() !== +m[3]) {
      return String(STRINGS.feldFehlerDatumGibtEsNicht).replace('{tag}', m[3]).replace('{monat}', m[2]).replace('{jahr}', m[1]);
    }
  }
  return STRINGS.feldFehlerDatumTeile;
}
function _datumEingabePlausibel(inp, v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const j = +v.slice(0, 4), m = +v.slice(5, 7), t = +v.slice(8, 10);
  const d = new Date(Date.UTC(j, m - 1, t));
  if (d.getUTCFullYear() !== j || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== t) return false;   // 31.02. rollt sonst still in den März
  if (inp.min && v < inp.min) return false;
  if (inp.max && v > inp.max) return false;
  return true;
}
/* M21 der Gestaltungsleitung (03.11.2026): eine Auswahl zeigt leer den hellen Platzhalter „Bitte wählen“; er steht nicht in der
   offenen Liste (hidden, disabled). Ist ein Wert gewählt, steht unter einer Trennlinie „Auswahl entfernen“ in zurückhaltender
   Schrift: eine Handlung, keine Antwort (auch neben einer Option „keine Angabe“, die eine Aussage ist). Beide tragen den Wert ""
   — die Speicherwege sehen wie bisher ein leeres Feld. Nach dem Entfernen zeigt das Feld wieder den Platzhalter. */
/* Befund PLATZHALTER-WIE-WERT (03.11.2026): ein Beispielwert im leeren Feld sah aus wie ein eingetragener Wert. Er beginnt darum
   immer mit „z. B. “ / „e.g. “; ein Beispiel, das den Vorsatz schon trägt, bleibt unverändert. Probe: tests/platzhalter-beispiel-vorsatz.test.js */
function _beispielPlatzhalter(beispiel) {
  const b = String(beispiel), vorlage = STRINGS.beispielVorsatz || '', vor = vorlage.split(/\{/)[0];
  return (!vorlage || (vor && b.indexOf(vor) === 0)) ? b : satzMit(vorlage, { beispiel: b });
}
/* Stored entries of a choice field that its options do not know (the template dropped an option, or the file comes from a product with
   other templates). They stay selected and visible until the person picks something else. Test: tests/auswahl-behaelt-unbekanntes.test.js */
function _auswahlUnbekannt(feld, wert) {
  if (!feld || !Array.isArray(feld.optionen)) return [];
  return [].concat(wert).filter((w, i, alle) => w && Object(w) !== w && alle.indexOf(w) === i && !feld.optionen.some((o) => o.wert === w));
}
function _nichtVorgesehenText(label) { return String(label) + ' — ' + STRINGS.optionHierNichtVorgesehen; }
// The options of a field, followed by its unknown stored entries.
function _auswahlOptionen(feld, wert) {
  return (Array.isArray(feld.optionen) ? feld.optionen : []).concat(_auswahlUnbekannt(feld, wert).map((w) => ({ wert: w, label: _nichtVorgesehenText(w) })));
}
// Input that misses the options only because of an unknown entry already stored is accepted.
function _auswahlPruefen(feld, wert, bisher) {
  const r = feldValidieren(feld, wert);
  const neu = r.ok ? [] : _auswahlUnbekannt(feld, wert);
  const alt = _auswahlUnbekannt(feld, bisher);
  return neu.length && neu.every((w) => alt.indexOf(w) >= 0) ? { ok: true } : r;
}
function _auswahlPlatzhalterHTML(leer) {
  return '<option value=""' + ' disabled=""' + ' hidden=""' + (leer ? ' selected=""' : '') + ' data-platzhalter="1">' + escapeHTML(STRINGS.auswahlPlatzhalter) + '</option>';
}
function _auswahlEntfernenHTML(leer) {
  return leer ? '' : '<hr><option value="" data-auswahl-entfernen="1">' + escapeHTML(STRINGS.auswahlEntfernen) + '</option>';
}
/* Steht ein Wert in der Auswahl, ohne dass die Seite neu zeichnet (gewählt oder per „+ Neue Person“ gesetzt): „Auswahl entfernen“
   steht sofort als letzter Eintrag da (M21). Als Knoten gebaut, nicht als HTML: der Text kommt über textContent hinein.
   Aufrufer: der Wechsel-Hörer unten und die drei Stellen, die nach „+ Neue Person“ den Wert setzen. */
function _auswahlEntfernenNachziehen(sel) {
  if (!sel || !sel.querySelector || typeof document === 'undefined') return;
  const v = String(sel.value || '');
  if (!v || v.indexOf('__') === 0 || !sel.querySelector('option[data-platzhalter]') || sel.querySelector('option[data-auswahl-entfernen]')) return;
  const entf = document.createElement('option');
  entf.value = ''; entf.setAttribute('data-auswahl-entfernen', '1'); entf.textContent = STRINGS.auswahlEntfernen;
  sel.appendChild(document.createElement('hr')); sel.appendChild(entf);
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('change', (e) => {
    const sel = e.target;
    if (!sel || sel.tagName !== 'SELECT' || !sel.querySelector) return;
    const opt = sel.options && sel.options[sel.selectedIndex];
    if (!opt || !opt.hasAttribute) return;
    // Ein Wert wird gewählt, ohne dass die Seite neu zeichnet: „Auswahl entfernen“ steht sofort als letzter Eintrag da.
    if (!opt.hasAttribute('data-auswahl-entfernen')) { _auswahlEntfernenNachziehen(sel); return; }
    const platz = sel.querySelector('option[data-platzhalter]');
    if (platz) platz.selected = true;   // der Wert bleibt "", das Feld zeigt wieder „Bitte wählen“
    opt.remove();
    const hr = sel.querySelector('hr'); if (hr) hr.remove();
  });
}
/* Datum in drei Feldern (Zielbild S4, Abnahme v979 Nr. 5): Tag, Monat und Jahr je ein schmales Zahlenfeld mit eigener
   Beschriftung, statt des Kalenders des Browsers, dessen Form je Browser und Sprache wechselt. Der Wert, den alle Speicherwege
   lesen, bleibt EIN verstecktes Feld mit data-edit und ISO-Wert (JJJJ-MM-TT), dieselben min/max wie zuvor. Die Teile setzen ihn
   bei jeder Eingabe still zusammen und melden ihn beim Verlassen eines Teils als „change“ — so laufen Autosave, Wizard und
   Plausibilität unverändert. Ein Wert, der kein ISO-Datum ist (Altbestand), steht nicht in den Teilen und bleibt unberührt,
   bis die Person einen Teil ändert. Ein unvollständiges Datum wird als unvollständiges ISO gebaut und von der Prüfung abgewiesen,
   nie zu einem anderen Tag ergänzt. Probe: tests/datum-dreifeld.test.js */
function _datumDreifeldHTML(wertAttr, al, min, max, v, geb) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const teil = (k, name, wert, laenge, auto) => '<label class="' + escapeAttr(['datum-teil', 'datum-teil--' + k].join(' ')) + '"><span class="datum-teil-name">' +
    escapeHTML(name) + '</span><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="' + escapeAttr(String(laenge)) + '" data-datum-teil="' + escapeAttr(k) +
    '" autocomplete="' + escapeAttr(geb ? auto : 'off') + '" value="' + escapeAttr(wert) + '"></label>';
  return '<div class="datum-dreifeld" role="group"' + al + '>' +
    '<input type="text"' + ' hidden=""' + ' tabindex="-1" ' + 'aria-hidden="true" ' + 'data-datum-iso="1" ' + wertAttr + ' min="' + escapeAttr(min) + '" max="' + escapeAttr(max) +
    '" value="' + escapeAttr(v) + '">' +
    // Mit führender Null (Entscheidung vom 30.10.2026: „03“ — das Datum steht als 14.03.1980).
    // Die Felder stehen in der Folge des Datums in der Anzeige (`datumsformat`).
    _datumsregel(textsatzRegeln()).datum.map((t) => (t.feld === 'd' ? teil('t', STRINGS.datumTeilTag, m ? m[3] : '', 2, 'bday-day')
      : t.feld === 'M' ? teil('m', STRINGS.datumTeilMonat, m ? m[2] : '', 2, 'bday-month')
        : t.feld === 'y' ? teil('j', STRINGS.datumTeilJahr, m ? m[1] : '', 4, 'bday-year') : '')).join('') + '</div>';
}
function _datumDreifeldZusammensetzen(gruppe, melden) {
  const h = gruppe && gruppe.querySelector('[data-datum-iso]');
  if (!h) return;
  const w = (k) => { const e = gruppe.querySelector('[data-datum-teil="' + k + '"]'); return e ? String(e.value || '').replace(/\D/g, '') : ''; };
  const t = w('t'), mo = w('m'), j = w('j');
  // Beim Verlassen stehen Tag und Monat mit führender Null da (14.03.1958), wie sie danach auch neu gezeichnet werden.
  if (melden) for (const [k, v] of [['t', t], ['m', mo]]) { const e = gruppe.querySelector('[data-datum-teil="' + k + '"]'); if (e && v.length === 1) e.value = '0' + v; }
  const iso = (t || mo || j) ? (j.padStart(4, '0') + '-' + mo.padStart(2, '0') + '-' + t.padStart(2, '0')) : '';
  h.value = iso;
  // Andere Zeichen als Ziffern fallen beim Zusammensetzen weg; das versteckte Feld merkt sich, dass welche dastanden (I4, 24.11.2026).
  const _roh = ['t', 'm', 'j'].map((k) => { const e = gruppe.querySelector('[data-datum-teil="' + k + '"]'); return e ? String(e.value || '') : ''; });
  if (h.setAttribute && h.removeAttribute) { if (_roh.some((x) => /\D/.test(x))) h.setAttribute('data-datum-nichtziffern', '1'); else h.removeAttribute('data-datum-nichtziffern'); }
  // Beim Verlassen eines Teils immer melden: die stille Zusammensetzung beim Tippen hat den Wert schon gesetzt, ein Vergleich
  // hier sähe keine Änderung mehr. Ob sich etwas geändert hat, entscheidet der Speicherweg (vorher/nachher).
  // melden 'auffuellen': nur die führende Null, ohne Meldung (der Fokus wandert innerhalb des Datums weiter).
  if (melden === true) h.dispatchEvent(new Event('change', { bubbles: true }));
}
/* Einen Wert programmatisch in ein Datum in drei Feldern schreiben (z. B. ein Vorschlag): das versteckte ISO-Feld trägt ihn, die drei
   Teile zeigen ihn. Ein Feld ohne Teile (anderer Typ) bekommt nur den Wert. */
function _datumDreifeldWertSetzen(feld, iso) {
  feld.value = iso;
  const g = feld.closest && feld.hasAttribute && feld.hasAttribute('data-datum-iso') && feld.closest('.datum-dreifeld');
  if (!g) return;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  for (const [k, i] of [['t', 3], ['m', 2], ['j', 1]]) { const e = g.querySelector('[data-datum-teil="' + k + '"]'); if (e) e.value = m ? m[i] : ''; }
}
/* Die sichtbaren Ziele eines Felds für Fehlermarkierung und Fokus: beim Datum in drei Feldern die drei Teile, sonst das Feld. */
function _feldSichtbareTeile(feld) {
  const g = feld && feld.hasAttribute && feld.hasAttribute('data-datum-iso') && feld.closest && feld.closest('.datum-dreifeld');
  return g ? Array.from(g.querySelectorAll('[data-datum-teil]')) : [feld];
}
if (typeof document !== 'undefined' && document.addEventListener) {
  const teilVon = (e) => { const t = e.target; return (t && t.getAttribute && t.getAttribute('data-datum-teil') && t.closest) ? t.closest('.datum-dreifeld') : null; };
  document.addEventListener('input', (e) => { const g = teilVon(e); if (g) _datumDreifeldZusammensetzen(g, false); }, true);
  // Gemeldet wird erst, wenn der Fokus das Datum verlässt: ein Zwischenstand beim Wechsel von Tag zu Monat (Monat noch alt)
  // wäre sonst schon gespeichert, auch wenn das fertige Datum danach abgelehnt wird.
  document.addEventListener('change', (e) => { const g = teilVon(e); if (g) { _datumDreifeldZusammensetzen(g, 'auffuellen'); setTimeout(() => { if (!g.contains(document.activeElement)) _datumDreifeldZusammensetzen(g, true); }, 0); } }, true);
}
// F7 Zug1 (F7/K7, 09.08.2026) — dieselbe Prüfung, die der Wizard-Pfad seit langem hat
// (feldValidieren), jetzt auch am generischen Sektor-/Situations-Speicherpfad. Aus demselben Grund
// wie bei _datumEingabePlausibel: im Situations-Zweig sind manche Felder inline definiert und über
// feldDefFuer(sektorId, fid) nicht auflösbar, darum liest diese Funktion die reflektierten DOM-
// Properties, die feldInputHTML bereits gesetzt hat (dataset.typ, min/max, maxLength, options), statt
// den Feld-Definition-Baum erneut zu durchsuchen. datum bleibt bei _datumEingabePlausibel — eigener,
// bereits bewährter Pfad, hier nicht angerührt. ref/refMehrfach/chip-Felder laufen über eigene
// Schreibwege (b/c/d/e in _faltContainer) und werden hier bewusst nicht behandelt (liefern ok:true).
function _feldEingabePlausibel(inp, v) {
  const typ = (inp && inp.dataset && inp.dataset.typ) || '';
  if (typ === 'zahl') {
    const min = (inp.min != null && inp.min !== '') ? Number(inp.min) : null;
    const max = (inp.max != null && inp.max !== '') ? Number(inp.max) : null;
    return feldValidieren({ typ: 'zahl', min, max }, v);
  }
  if (typ === 'auswahl') {
    const opts = inp.options ? Array.prototype.map.call(inp.options, (o) => o.value).filter((w) => w !== '') : [];
    return feldValidieren({ typ: 'auswahl', optionen: opts.map((w) => ({ wert: w })) }, v);
  }
  if (typ === 'text' || typ === 'textarea') {
    const maxLength = (inp.maxLength != null && inp.maxLength > 0) ? inp.maxLength : null;
    return feldValidieren({ typ: 'text', maxLength }, v);
  }
  return { ok: true };
}
// F7 Zug1 — Normalisierung NUR für Felder mit objektiv feststehendem Format (Telefon/E-Mail/IBAN,
// markiert über feld.eingabeTyp → data-eingabetyp im DOM, s. feldInputHTML). Läuft vor der
// Plausibilitäts-Prüfung, sichtbar (der Aufrufer schreibt das Ergebnis zurück ins Feld) und
// rücknehmbar (die Nutzerin kann den normalisierten Wert einfach weiter bearbeiten). Postleitzahl
// (vom Auftrag ebenfalls genannt) hat im Modell kein eigenes Feld — Adresse ist ein einziges
// Freitextfeld ("Straße Hausnummer, PLZ Ort") — darum hier nicht behandelt, s. Bericht.
function _feldWertNormalisiert(eingabetyp, v) {
  // How each kind of input is written comes from the content module (`inputTypes`: spaces keep/single/none, letters keep/lower/upper).
  // No product is built without a line for every kind (tests/person-fields-from-module.test.js).
  const rule = typeof v === 'string' && v ? _eigenerWert(_BEREICH_ABLAUF.inputTypes || {}, eingabetyp) : null;
  if (!rule) return v;
  const spaced = rule.spaces === 'none' ? v.replace(/\s+/g, '') : rule.spaces === 'single' ? v.replace(/\s+/g, ' ').trim() : v;
  return rule.letters === 'lower' ? spaced.toLowerCase() : rule.letters === 'upper' ? spaced.toUpperCase() : spaced;
}
/* 4. Fund (Erhebung `_autoSaveWennFeld`/`bearbeitungSpeichern`, 22.07.2026) — die Wizard-Delegation
   des Chokepoints. Ein FREMDER Ausstieg aus einem laufenden Wizard (Sidebar, „Jetzt sichern",
   Schließen, Notfall, Modus-Wechsel) soll den offenen Schritt über den WIZARD-EIGENEN, override-treuen
   Pfad sichern, statt ihn fallenzulassen.

   Warum hier im Chokepoint und nicht an den einzelnen Ausstiegen: Es gibt 17 direkte Aufrufer von
   bearbeitungSpeichern. Jeden einzeln zu verdrahten hieße, eine zweite Allowlist zu schaffen — genau
   die Bauform, die in dieser Woche dreimal gebrochen ist. Hier ist jeder heutige UND künftige
   Aufrufer automatisch gedeckt.

   Die Unterscheidung „wer muss sichern, wer hat schon" liegt bereits im ZUSTAND, es braucht keine
   Liste: wizardSchrittSpeichern beginnt mit `if (!aktiverWizardId) return null`, und die
   wizard-eigenen Ausstiege (wizardAbschluss/wizardAbbrechen) löschen diese ID, BEVOR sie oeffneSektor
   rufen. Also:
     · fremder Ausstieg → aktiverWizardId gesetzt → sichert (das ist die geschlossene Lücke)
     · Abschluss/Abbruch → aktiverWizardId schon null → No-op (dort wurde eine Zeile vorher gesichert)
     · Weiter/Zurück → rufen bearbeitungSpeichern gar nicht → unberührt
   Kein Doppel-Schreibvorgang, kein Ins-Leere-Laufen. (Test 11 prüft „genau ein Urheberschafts-Stempel".)

   Die drei Ergebnisse (Produktentscheidung 22.07., Weg A — „verwerfen, aber sagen"):
     · gültig → gesichert, am Override-Ort (Test 09 sichert die ziel-Treue weiter ab)
     · leer + Pflichtfeld → STUMM. Es wurde nichts eingegeben, es geht nichts verloren, und eine
                            Nutzerin darf einen Wizard unvollständig verlassen (UX-Spec: pausierbar).
                            Ausdrücklich KEIN Hinweis und KEINE Blockade. (Anmerkung: heute trägt KEIN
                            Wizard-Schritt `pflicht` — 0 von 94 — dieser Zweig ist also vorsorglich;
                            ein leeres optionales Feld liefert ohnehin null und ist ebenso stumm.)
     · eingegeben, aber ungültig → kein Write, aber ein Hinweis — sonst glaubt die Nutzerin, es sei
                            gesichert. Format bewusst wie im Sektor-Pfad (ui.toast(…, 'info'), s. das
                            unplausible Datum in bearbeitungSpeichern Abschnitt a) mit dem bereits
                            bestehenden Text-Mapper wizardFehlerText — kein neues Hinweis-Format, keine
                            neuen STRINGS. Der getippte Wert bleibt im Feld stehen (anders als im
                            Sektor-Pfad, der zurücksetzt): Bei „Jetzt sichern" bleibt die Sicht im
                            Wizard, die Nutzerin soll ihn korrigieren können. Kein Re-Render — der
                            Vertrag dieser Funktion ist „nur falten, NICHT neu rendern".

   Persistenz-Markierung bewusst NICHT ergänzt: Der Wizard-Schreibweg (wizardZielSetzen →
   sektorFeldSetzen) ruft markiereUngespeichert auch bei „Weiter" nicht. Hier zu markieren, dort nicht,
   wäre eine neue Inkonsistenz — die Delegation verhält sich exakt wie ein normaler Schritt-Save.
   (Dass der Wizard-Pfad generell nicht markiert, ist ein eigener, vorbestehender Punkt.) */
function _wizardSchrittFalten() {
  let r = null;
  try {
    r = wizardSchrittSpeichern();
  } catch (e) {
    // Ein Fehler hier darf die Navigation NIE blockieren (sonst sitzt die Nutzerin fest), aber auch
    // nicht spurlos verschwinden — sonst wäre der nächste Fund wieder ein Zufallsfund.
    try { console.error('wizard-schritt-fehlgeschlagen', e); } catch (_) {}
    return false;
  }
  if (!r) return false;                                   // nichts einzutragen (leer + optional, o. ä.)
  if (r.ok === false) {
    if (r.grund !== 'pflicht') {                          // 'pflicht' = leer → stumm, s. o.
      try { ui.toast(wizardFehlerText(r.grund), 'info'); } catch (_) {}
    }
    return false;
  }
  return true;
}
