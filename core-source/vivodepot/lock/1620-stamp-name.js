
// Snapshot-Name eines Stempels: bevorzugt eingabeDurchName (5.1), Fallback auf die aktuelle
// Auflösung (alte Stempel ohne Snapshot). '' wenn unbekannt.
function stempelName(stempel) {
  if (!stempel) return '';
  if (stempel.eingabeDurchName && String(stempel.eingabeDurchName).trim()) return String(stempel.eingabeDurchName).trim();
  return akteurName(stempel.akteur) || '';
}

// Teil 5.2 — dezente Feld-Provenienz „von [Name]", aber NUR wenn die eintragende Person vom
// aktuellen Anker abweicht (oder unter Vollmacht handelte). Sonst still (leerer String), Herkunft A2.
function urheberschaftZeileHTML(sektorId, feldId) {
  const liste = (data && data.urheberschaft && data.urheberschaft[sektorId] && data.urheberschaft[sektorId][feldId]) || [];
  if (!liste.length) return '';
  const letzter = liste[liste.length - 1];
  // U2-ADR-017: eigene Identitäts-Namensfelder bleiben STILL — „du selbst, gerade eben" braucht
  // kein „von [Name]" (verwirrend statt hilfreich). NUR Selbst-Stempel; unter Vollmacht (jemand
  // änderte DEINEN Namen) bleibt sichtbar. Datenspeisung/Snapshot/„von [Name]" anderswo unberührt.
  if (bereichFeldHatRolle(sektorId, feldId, 'ankerNameFelder') && letzter.eigenschaft === 'selbst') return '';
  const name = stempelName(letzter);
  const forOther = actsForOther(letzter);
  const eingelesen = letzter.eingabeArt === 'import';            // Import-Provenienz (Welle 1)
  const abweichend = forOther || eingelesen || (!!name && name !== aktuellerAnkerName());
  /* Herkunft A2 (Entscheidung 13.11.2026): Eigenes ohne Zeichen. Was die Person selbst einträgt, trägt am Feld keine Zeile;
     nur Eingelesenes und fremd Eingetragenes zeigen ihre Herkunft. Probe: tests/urheber-anzeige.test.js,
     tests/provenienz-anzeige.test.js. */
  if (!abweichend) return '';                                  // vom Anker selbst, manuell → still
  const anzeige = name || STRINGS.urheberUnbekannt;
  const datum = datumKurz(letzter.zeitpunkt);                  // tt.mm.jj statt ISO
  // „eingelesen" macht nachvollziehbar, dass der Wert importiert (nicht von Hand eingetippt) wurde;
  // optional mit Quelle (Bürger-Label des Formats). Bei abweichendem Namen zusätzlich „von [Name]".
  // Steht die bestätigende Stelle im Stempel (aus dem geprüften Zertifikat), nennt die Zeile sie statt des Format-Etiketts.
  const bestaetigt = eingelesen && letzter.bestaetigtVon && letzter.bestaetigtVon.anbieterName
    ? String(letzter.bestaetigtVon.anbieterName) : '';
  const importMarker = eingelesen
    ? escapeHTML(STRINGS.urheberEingelesen) + (bestaetigt
      ? ' · ' + escapeHTML(satzMit(STRINGS.urheberBestaetigtVon, { name: bestaetigt }))
      : (letzter.quelle ? ' (' + escapeHTML(letzter.quelle) + ')' : ''))
    : '';
  const namensTeil = (!!name && name !== aktuellerAnkerName())
    ? escapeHTML(satzMit(STRINGS.urheberVon, { name: anzeige })) : '';
  const actingMark = forOther ? ' (' + escapeHTML(_actingText('mark')) + ')' : '';
  /* Herkunft A2 (13.11.2026): Eingelesenes trägt EIN Zeichen (aus der Gestaltungsdefinition, --zeichen-herkunft-eingelesen) und
     dahinter die Stelle im Wort; Dokument, wer bestätigt hat, und Datum stehen beim Antippen. Probe: tests/herkunft-zeichen-definition.test.js. */
  if (eingelesen) {
    const stelle = bestaetigt || String(letzter.quelle || '').trim() || STRINGS.urheberEingelesen;
    return '<div class="feld-urheber feld-urheber--eingelesen"><details class="herkunft-stelle"><summary>' +
      '<span class="herkunft-zeichen" role="img" aria-label="' + escapeAttr(STRINGS.urheberEingelesen) + '"></span>' + escapeHTML(stelle) +
      '</summary><span class="herkunft-detail">' +
      importMarker +
      (namensTeil ? ' · ' + namensTeil : '') + actingMark +
      escapeHTML(datum ? ' · ' + datum : '') + '</span></details></div>';
  }
  const kopf = namensTeil || escapeHTML(satzMit(STRINGS.urheberVon, { name: anzeige }));
  return '<div class="feld-urheber">' +
    kopf + actingMark +
    escapeHTML(datum ? ' · ' + datum : '') + '</div>';
}

/* 16.09.2026 (v1-Blocker Sicherheit): maskiert auch beide Anführungszeichen. Vorher nur &, kleiner-
   und größer-als — das reicht für Textknoten, nicht für Attribute: an vielen Stellen steht der Wert in
   `attr="…"`, und ein Anführungszeichen aus einer Datei brach dort aus (Mappen-Vorschau `title`).
   Im Textknoten rendern `&quot;` und `&#39;` unverändert.

   Befund 34.6 (22.09.2026): ohne Sprachmodul liefert STRINGS[x] `undefined` (Proxy-Kommentar oben an
   STRINGS begründet, warum das SO SEIN MUSS — das im ganzen Kern verbreitete Muster `STRINGS[x] || y`
   bräuchte sonst einen echten `undefined`-Wert, nicht einen Ersatztext) — `escapeHTML(undefined)` warf,
   der Aufrufer (renderWelcome, u. a.) fing das nicht ab. Die Stelle, die tolerant wird, ist darum die
   KONSUMIERENDE (hier), nicht die liefernde (STRINGS bleibt unverändert). Vorbild bereits im Kern:
   escapeAttr direkt darunter macht genau das schon (`String(s == null ? '' : s)`) — dieselbe Zeile hier.

   VERDECKUNGSFRAGE, gestellt und beantwortet: könnte ein tolerantes escapeHTML ein fehlendes Sprachmodul
   VERBERGEN statt es zu zeigen? Hier vertretbar, weil der Erzeuger der Produkte mit Wächter 2
   bereits verlangt, dass jedes AUSGELIEFERTE Produkt genau ein Sprachmodul trägt — eine leere
   Beschriftung kann also nur entstehen, wo jemand ABSICHTLICH ohne Modul baut (Werkzeuge, das nackte
   Gerüst selbst). Nimmt jemand später Wächter 2 heraus, fällt diese Begründung — und steht dann
   wenigstens hier geschrieben. */
function escapeHTML(s) {
  if (s == null) s = '';
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
/* Für Text ZWISCHEN zwei Tags, nie in einem Attribut (Befund ANLASS-KACHEL-TITEL-ROH): maskiert, was dort Markup beginnen
   kann (& < >). Anführungszeichen und Apostroph bleiben stehen; zwischen Tags sind sie Text, und die Beschriftungen der
   Anlass-Kacheln (»Doctor's appointment«) bleiben so zeichengleich mit dem Stand davor. */
/* Ein Satz in seinem Element (Absatz, Hinweis, Überschrift): ist der Satz genau leer, entfällt das Element ganz, und kein leerer
   Absatz mit Abstand bleibt stehen. Die EINE Stelle für diese Regel; sonst dieselbe Ausgabe wie '<tag attrs>' + escapeHTML(text) + '</tag>'.
   Probe: tests/text-leer-kein-element.test.js */
function textElement(tag, attrs, text) {
  if (text === '') return '';
  return '<' + tag + (attrs ? ' ' + attrs : '') + '>' + escapeHTML(text) + '</' + tag + '>';
}
function escapeTextknoten(s) {
  if (s == null) s = '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
/* Für einen Wert in einem Attribut (16.09.2026). Dieselbe Maskierung wie escapeHTML, aber ausdrücklich
   benannt und robust gegen Nicht-Zeichenketten: an einer Attribut-Stelle soll man sehen, dass sie
   geschützt ist. tools/attribut-verkettung-pruefen.js findet `attr="' + wert + '"` ohne Maskierung. */
/* Der zugängliche Name eines Knopfs enthält seinen sichtbaren Text (WCAG 2.5.3 „Label in Name“, B16-ADR-033, BITV-Messung
   06.12.2026): wer „Herausgeben klicken“ sagt, trifft den Knopf. Enthält der Zweck den Text schon, ist er der Name; sonst steht
   der sichtbare Text vorn und der Zweck danach. Ohne Zweck ist der Text der Name. */
function nameMitSichtbaremText(sichtbar, zweck) {
  const text = String(sichtbar == null ? '' : sichtbar).trim();
  const z = String(zweck == null ? '' : zweck).trim();
  if (!z) return text;
  if (!text || z.toLocaleLowerCase().includes(text.toLocaleLowerCase())) return z;
  return text + ' ' + z;
}
function escapeAttr(s) {
  return escapeHTML(String(s == null ? '' : s));
}

/* Feldwerte stehen nicht als Attribut im Dokument (15.10.2026, Befund GESICHERTE-KOPIE-TRAEGT-KLARTEXT, zweiter Schritt).
   „Seite speichern“ schreibt das Dokument mit seinen Attributen. Die Feld-Bauer zeichnen einen Wert weiter als `value`,
   `checked`, `selected`, Textarea-Inhalt oder `data-chip`; gleich nach dem Einfügen (MutationObserver, vor jeder neuen
   Aufgabe des Browsers) übernimmt diese Stelle den Wert in die Eigenschaft des Elements und entfernt ihn aus dem Attribut.
   Zwei data-Attribute tragen ebenfalls Werte der Person (`data-chip`, `data-refm-bestand-override`): ihr Inhalt liegt in
   `_WERT_DATEN`, das Attribut bleibt leer als Marke stehen. Gelesen und geschrieben wird nur über `wertDaten` /
   `wertDatenSetzen`; ein Schreiben am Attribut vorbei fängt der Beobachter über `attributeFilter` ab.
   Warum nicht in jedem Bauer einzeln: Code, der direkt nach dem Einfügen `el.value` liest, liest so weiter den Wert, und
   ein neuer Bauer fällt nicht durch. Ausgenommen sind Typen, deren `value` eine feste Angabe der Definition ist (Kästchen,
   Knöpfe) oder an der Eigenschaft hängt (hidden). Gezeichneter Text (Deckblatt, Listen, Überschriften) bleibt im Dokument;
   das ist die benannte Grenze in SECURITY.md 6.9. */
const _WERT_DATEN = new WeakMap();   // Element → { Attributname: Wert }
const _WERT_DATEN_ATTRIBUTE = ['data-chip', 'data-refm-bestand-override'];
function wertDaten(el, attr) {
  const m = el && _WERT_DATEN.get(el);
  if (m && Object.prototype.hasOwnProperty.call(m, attr)) return m[attr];
  return el && el.getAttribute ? el.getAttribute(attr) : null;
}
function wertDatenSetzen(el, attr, wert) {
  let m = _WERT_DATEN.get(el);
  if (!m) { m = {}; _WERT_DATEN.set(el, m); }
  m[attr] = wert == null ? '' : String(wert);
  el.setAttribute(attr, '');   // das Attribut bleibt als Marke, Selektoren wie `.chip[data-chip]` treffen weiter
}
function chipDaten(el) {
  try { return JSON.parse(wertDaten(el, 'data-chip')); } catch (_) { return null; }
}
const _WERT_AUS_DEFINITION = { hidden: 1, checkbox: 1, radio: 1, button: 1, submit: 1, image: 1, file: 1 };   // der Kern hat keine Formulare
const _WERT_TRAEGER = ['input', 'textarea', 'option[selected]', '[data-chip]', '[data-refm-bestand-override]'].join(',');
function feldWerteAusAttributenLoesen(wurzel) {
  if (!wurzel || typeof wurzel.querySelectorAll !== 'function') return;
  const knoten = Array.prototype.slice.call(wurzel.querySelectorAll(_WERT_TRAEGER));
  if (typeof wurzel.matches === 'function' && wurzel.matches(_WERT_TRAEGER)) knoten.unshift(wurzel);
  for (const el of knoten) {
    if (el.tagName === 'INPUT') {
      const typ = String(el.getAttribute('type') || 'text').toLowerCase();
      /* Reihenfolge überall: Wert lesen, Attribut entfernen, Wert als Eigenschaft setzen. Andersherum hob Chromium die
         Auswahl einer Option beim Entfernen von `selected` wieder auf (gemessen 15.10.2026, die Auswahlfelder standen danach
         leer); so hängt das Ergebnis nicht davon ab, wie ein Browser das Entfernen nach einem Setzen behandelt. */
      if ((typ === 'checkbox' || typ === 'radio') && el.hasAttribute('checked')) { el.removeAttribute('checked'); el.checked = true; }
      if (!_WERT_AUS_DEFINITION[typ] && el.hasAttribute('value')) {
        const wert = el.value;
        el.removeAttribute('value');
        el.value = wert;
      }
    } else if (el.tagName === 'TEXTAREA') {
      if (el.firstChild) {
        const wert = el.value;
        el.textContent = '';
        el.value = wert;
      }
    } else if (el.tagName === 'OPTION') {
      el.removeAttribute('selected');
      el.selected = true;
    }
    // Kein `continue` in dieser Schleife (15.10.2026): ein verstecktes Eingabefeld trägt `data-refm-bestand-override` und muss
    // auch hier ankommen (tests/feldwerte-als-eigenschaft-klasse.test.js hält das).
    for (const attr of _WERT_DATEN_ATTRIBUTE) {
      const roh = el.getAttribute(attr);
      if (roh) wertDatenSetzen(el, attr, roh);
    }
  }
}
let _FELDWERTE_BEOBACHTER = null;
function feldWerteAusAttributenBeobachten(doc) {
  if (typeof MutationObserver !== 'function' || !doc || !doc.documentElement) return null;
  feldWerteAusAttributenLoesen(doc.documentElement);
  const mo = new MutationObserver((liste) => {
    for (const m of liste) {
      if (m.type === 'attributes') { const roh = m.target.getAttribute(m.attributeName); if (roh) wertDatenSetzen(m.target, m.attributeName, roh); continue; }
      for (const n of m.addedNodes) if (n.nodeType === 1) feldWerteAusAttributenLoesen(n);
    }
  });
  mo.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: _WERT_DATEN_ATTRIBUTE });
  return mo;
}
try { _FELDWERTE_BEOBACHTER = feldWerteAusAttributenBeobachten(typeof document !== 'undefined' ? document : null); } catch (_) { _FELDWERTE_BEOBACHTER = null; }

// Nutzer-Rückmeldung (v1.0-rc.501, 12.09.2026): „Ich dachte, dass ich in der Maske ‚Notfall'
// auch die Möglichkeit hätte, etwas zu ändern […] man muss an die Stelle gehen, wo man es
// ursprünglich eingetragen hat." Produktentscheidung: die Notfall-Sicht bleibt eine Lesesicht
// (sie soll NICHT bearbeitbar werden) — aber jede Zeile bekommt einen Verweis zur Eingabestelle.
// `oeffneSektorFeld` existiert bereits (Instrument-Zeilen-Click-Through) und verlässt den
// Notfall-Modus selbst korrekt (oeffneSektor prüft `quickViewOpen()`, T13-Muster) —
// kein neuer Verlass-Pfad nötig.
function rowToEntryHTML(z) {
  const bezeichnung = escapeHTML(labelled(STRINGS.btnBearbeiten, String(z.label || '')));
  return '<button type="button" class="btn-mini quick-edit" data-quick-section="' + escapeHTML(z.sektor) +
    '" data-quick-field="' + escapeHTML(z.feld) + '" aria-label="' + bezeichnung + '" title="' + bezeichnung + '">' +
    svgIcon(ICONS.chevronRight) + '</button>';
}

/* Die Betriebs-Seite der Ansicht in einem Produkt, das eingebaute Bereiche ersetzt (Pro; B01, 01.11.2026): wer vertritt, wer wird zuerst angerufen,
   wo die Schlüssel sind — nie aus der persönlichen Gesundheitskarte. Welche Listen das sind, sagt die Bereichsrolle `notfallBetrieb` der
   Vorlagen im Rezept (18.12.2026; vorher standen Bereiche und Felder hier im Kern). Rein, wirft nie; eine leere Angabe bleibt eine Zeile ohne
   Wert (die Anzeige schreibt „nicht hinterlegt“). */
function _operationsSections() {
  const aus = [];
  const nameListe = (x) => (Array.isArray(x) ? x.filter((n) => typeof n === 'string' && n) : []);
  for (const s of (Array.isArray(SEKTOREN) ? SEKTOREN : [])) {
    const r = s && s.id ? bereichRolle(s.id, _QUICK_VIEW.operationsRole) : null;
    if (!Array.isArray(r)) continue;
    for (const e of r) {
      if (!e || typeof e !== 'object' || typeof e.feld !== 'string' || !e.feld || typeof e.titel !== 'string') continue;
      aus.push({ sektor: s.id, feld: e.feld, titel: e.titel, label: nameListe(e.label), wert: nameListe(e.wert), rang: Number.isFinite(e.rang) ? e.rang : 0 });
    }
  }
  return aus.sort((a, b) => a.rang - b.rang);
}
function operationsModel() {
  const liste = (bereich, feld) => {
    const sd = data && data.sektoren && data.sektoren[bereich];
    return sd && Array.isArray(sd[feld]) ? sd[feld] : [];
  };
  // Eine Zahl ist ein gesetzter Wert (auch 0), nie „nicht hinterlegt“ (Zusicherungs-Anker, tests/zusicherungs-anker-ig-notfall.test.js).
  const t = (w) => (typeof w === 'string' ? w.trim() : (typeof w === 'number' && Number.isFinite(w) ? String(w) : ''));
  const mit = (z, namen) => namen.map((n) => t(z && z[n])).filter(Boolean).join(' · ');
  try {
    return _operationsSections().map((a) => ({
      titel: _eigenerWert(STRINGS, a.titel) ? STRINGS[a.titel] : a.titel, sektor: a.sektor, feld: a.feld,
      zeilen: liste(a.sektor, a.feld).map((z) => ({ label: mit(z, a.label), wert: mit(z, a.wert) })).filter((z) => z.label || z.wert),
    }));
  } catch (e) { return []; }
}
function operationsHTML() {
  let html = '';
  for (const b of operationsModel()) {
    html += '<div class="sektion"><h3 class="sektion-titel">' + escapeHTML(String(b.titel || '')) + '</h3>';
    // Wert und Knopf sind fertiges, maskiertes Markup; sie werden einzeln angehängt, nicht zwischen Tags verkettet.
    const leer = textElement('span', 'class="leer"', STRINGS.leerZustand);
    if (!b.zeilen.length) {
      html += '<div class="feld-zeile"><div class="feld-label"></div><div class="feld-wert">';
      html += leer;
      html += '</div>';
      html += rowToEntryHTML({ sektor: b.sektor, feld: b.feld, label: String(b.titel || '') });
      html += '</div>';
    }
    for (const z of b.zeilen) {
      html += '<div class="feld-zeile"><div class="feld-label">' + escapeHTML(z.label) + '</div><div class="feld-wert">';
      html += z.wert ? escapeHTML(z.wert) : leer;
      html += '</div>';
      html += rowToEntryHTML({ sektor: b.sektor, feld: b.feld, label: z.label || String(b.titel || '') });
      html += '</div>';
    }
    html += '</div>';
  }
  return html;
}

// Die EINE Notfall-Sicht (4.5) — nur lesen. Ruhig statt rot (Zielbild 06, 05.11.2026): der Name als Titel, „Notfall“ und „Nur zum
// Lesen“ als kleine Etiketten statt eines Hinweissatzes; darunter zuerst die Menschen mit ihren Nummern zum Antippen, dann Gesundheit,
// dann Vorsorge. Alle Angaben aus cardModel (eine Quelle für Sicht, Karte und QR, U2-ADR-059); die Reihenfolge innerhalb der
// Gruppen folgt cardRowsInOrder, wie auf der Karte.
/* Das Ziel zum Antippen ist immer `tel:` mit höchstens einem führenden „+“ und mindestens einer Ziffer; ohne Ziffer gibt es keinen
   Link, und die Nummer steht als Text da. Kein anderes Schema, keine fremde Adresse. Probe: tests/notfall-tel-verweis.test.js. */
function phoneHref(tel) {
  const s = String(tel || '').trim();
  const ziffern = s.replace(/\D/g, '');
  return ziffern ? 'tel:' + (s.startsWith('+') ? '+' : '') + ziffern : '';
}
function quickPersonHTML(k, rolle) {
  const nummer = !k.tel
    ? textElement('span', 'class="quick-phone-empty"', _cardText('noNumber'))
    : phoneHref(k.tel)
      ? '<a class="quick-phone" href="' + escapeAttr(phoneHref(k.tel)) + '">' + escapeHTML(k.tel) + '</a>'
      : '<span class="quick-phone">' + escapeHTML(k.tel) + '</span>';
  const unter = [rolle, k.adresse].filter(Boolean).join(' · ');
  return '<div class="quick-person"><div class="quick-who"><strong>' + escapeHTML(k.name || '') + '</strong>' +
    (unter ? '<span class="quick-who-role">' + escapeHTML(unter) + '</span>' : '') + '</div>' + nummer + '</div>';
}
function renderQuickView() {
  const c = document.getElementById('content');
  // U2-ADR-078: LIVE aus dem offenen Depot (hinter dem Passwort) — kein passwortloser Datei-Cache mehr.
  const zeilen = cardModel();
  const geordnet = cardRowsInOrder(zeilen);
  const zeileMit = (rolle) => geordnet.find((z) => _cardRole(z.feld) === rolle);
  const name = cardMeta().name;
  // Name and, beside it, one more row stand in the head (module quick-view); everything else stands below.
  const head = Array.isArray(_QUICK_VIEW.head) ? _QUICK_VIEW.head : [];
  const geburt = head.map(zeileMit).filter(Boolean).find((z) => _cardRole(z.feld) !== 'name');
  // U-7 Notfall nach Dummy (16.11.2026): Titel „Notfall“ mit einem Satz darunter; links die Karte, wie Rettungsdienst und Klinik sie
  // sehen (rotes Band mit Stand, Name, die Angaben), darunter Drucken, QR-Code und „Aufs Handy“; rechts „Was auf der Karte steht“ mit
  // den sieben Schaltern und dem Hinweis. Die Angaben in Gruppen (anrufen, Gesundheit, Vorsorge) folgen darunter, zugeklappt.
  const imKopf = (z) => head.includes(_cardRole(z.feld));
  const auswahl = cardChoice();
  const stand = cardMeta().datum;
  const kartenWert = (z) => (z.kontakte && z.kontakte.length)
    ? listedGroups(z.kontakte.map((k) => listed([k.name, k.tel].filter(Boolean))))
    : pdfWertEinheitGeschuetzt(z.wert);
  const kartenZeilen = geordnet.filter((z) => !imKopf(z));
  let karte = '<div class="quick-card-preview" data-quick-card>' +
    '<div class="quick-card-band"><span>' + escapeHTML(_cardText('band')) + '</span>' +
    '<span class="quick-card-as-of">' + escapeHTML(stand ? _cardText('asOf').replace('{datum}', stand) : '') + '</span></div>' +
    '<dl class="quick-card-list">';
  if (name) {
    karte += '<dt>' + escapeHTML(_cardText('name')) + '</dt><dd>' +
      listedHTML(['<strong>' + escapeHTML(name) + '</strong>'].concat(geburt ? escapeHTML(geburt.wert) : [])) + '</dd>';
  }
  karte += kartenZeilen.map((z) => '<dt>' + escapeHTML(cardRowLabel(z)) + '</dt><dd>' + escapeHTML(kartenWert(z)) + '</dd>').join('');
  karte += '</dl>';
  if (!kartenZeilen.length) karte += textElement('p', 'class="quick-card-empty"', _cardText('empty'));
  if (!CARD_COMPLETE || !_QUICK_VIEW.mode) karte += textElement('p', 'class="quick-card-empty"', _cardIncompleteText());
  karte += '</div>';
  const knoepfe = '<div class="quick-card-buttons">' +
    '<button type="button" class="btn" id="n-karte" title="' + escapeAttr(_cardText('printTip')) + '">' + escapeHTML(_cardText('print')) + '</button>' +
    ((typeof window !== 'undefined' && typeof window.qrcode === 'function') ? '<button type="button" class="btn btn-sek" id="n-qr" title="' + escapeAttr(STRINGS.exportQrLabel) + '">' + escapeHTML(_cardText('showQr')) + '</button>' : '') +
    '<button type="button" class="btn btn-sek" id="n-handy">' + escapeHTML(_cardText('toPhone')) + '</button>' +
    '<button type="button" class="btn btn-sek" id="n-aendern">' + escapeHTML(_cardText('change')) + '</button></div>';
  const schalter = '<section class="quick-choice" aria-labelledby="quick-choice-title"><h2 class="quick-group-title" id="quick-choice-title">' +
    escapeHTML(_quickText('choiceTitle')) + '</h2><div class="quick-choice-list">' +
    CARD_SWITCHES.map((sch) => { const an = auswahl[sch.id] ? 'true' : 'false';
      return '<div class="quick-choice-row"><span class="quick-choice-name" aria-hidden="true">' +
      escapeHTML(sch.etikett()) + '</span><button type="button" class="einst-schalter quick-switch" role="switch" aria-checked="' +
      escapeAttr(an) + '" aria-label="' + escapeAttr(sch.etikett()) +
      '" data-quick-switch="' + escapeAttr(sch.id) + '"><span class="einst-schalter-spur"><span class="einst-schalter-knopf"></span></span></button></div>'; }).join('') +
    '</div><p class="quick-choice-hint">' + escapeHTML(_quickText('choiceHint')) + '</p></section>';
  let html = '<div class="content-narrow quick-frame" data-schutz>' +
    '<div class="quick-head"><h1 class="quick-title">' + escapeHTML(_quickText('title')) + '</h1>' +
    '<p class="quick-intro">' + escapeHTML(_quickText('intro')) + '</p></div>';
  /* Ein Produkt, das eingebaute Bereiche ersetzt (Pro), beginnt mit dem Betrieb (B01, 01.11.2026, in die Notfall-Sicht nach Zielbild 06
     gesetzt 30.11.2026); die persönliche Karte der Inhaberin folgt als eigener Abschnitt „Für Sie persönlich“ und nur, wenn sie Angaben trägt.
     Privat bleibt, wie es war. */
  const betriebVoran = _BEREICH_IDS_ERSETZT.length > 0;
  const persoenlich = !betriebVoran || kartenZeilen.length > 0;
  if (betriebVoran) {
    html += operationsHTML();
    if (persoenlich) html += textElement('h3', 'class="sektion-titel"', STRINGS.bereichPersoenlichTitel);
  }
  if (persoenlich) {
    html += '<div class="quick-card-grid"><div class="quick-card-column">';
    // Die drei Bausteine sind fertiges, oben maskiertes Markup; sie werden einzeln angehängt, nicht zwischen Tags verkettet.
    html += karte;
    html += knoepfe;
    html += '</div>';
    if (CARD_SWITCHES.length) html += schalter;
    html += '</div>';
  }
  // Offen, nicht eingeklappt (Zielbild 06): Krankenkasse, Hausarzt und die übrigen Angaben stehen unter der Karte.
  const _vorAlle = html.length;   // ohne persönliche Angaben (Pro) entfällt der Abschnitt ganz
  html += '<section class="quick-all" aria-labelledby="quick-all-title"><h2 class="quick-group-title" id="quick-all-title">' + escapeHTML(_quickText('all')) + '</h2>' +
    '<div class="quick-all-head"><span class="quick-tag quick-tag--urgent">' + escapeHTML(_quickText('title')) + '</span><span class="quick-tag">' +
    escapeHTML(_quickText('readOnly')) + '</span><p class="quick-name">' + escapeHTML(name || _quickText('unnamed')) + '</p>' +
    (geburt ? '<p class="quick-intro">' + escapeHTML(_quickText('born').replace('{datum}', geburt.wert)) + '</p>' : '') + '</div>';
  // Zahl und Einheit eines Werts werden nicht getrennt (geschütztes Leerzeichen); umbrochen wird bevorzugt nach „; “.
  const zeileHTML = (z) => '<div class="feld-zeile"><div class="feld-label">' + escapeHTML(cardRowLabel(z)) + '</div>' +
    '<div class="feld-wert">' + escapeHTML(pdfWertEinheitGeschuetzt(z.wert)) + '</div>' + rowToEntryHTML(z) + '</div>';
  const gruppeHTML = (schluessel, titel, inhalt, verweis) => '<section class="quick-group" data-quick-group="' + escapeAttr(schluessel) +
    '"><div class="quick-group-head"><h2 class="quick-group-title">' + escapeHTML(titel) + '</h2>' + (verweis || '') + '</div>' + inhalt + '</section>';
  if (!geordnet.some((z) => !imKopf(z))) {
    if (!betriebVoran) html += textElement('div', 'class="hinweis-box"', _cardText('empty'));
  } else {
    // Bitte zuerst anrufen: die Notfallkontakte mit Name und Nummer. Wer zugleich die Vollmacht für die Behandlung hat, trägt deren
    // Beschriftung als Rolle darunter (aus dem Modell, keine Beziehungsangabe: die geht nicht mit, s. VERWEIS_ZWECKE).
    const kontaktZeile = zeileMit('call');
    const proxy = zeileMit('proxy');
    const proxyNames = new Set(((proxy && proxy.kontakte) || []).map((k) => k.name).filter(Boolean));
    let anrufen = '';
    if (kontaktZeile) {
      anrufen = (kontaktZeile.kontakte && kontaktZeile.kontakte.length)
        ? kontaktZeile.kontakte.map((k) => quickPersonHTML(k, proxyNames.has(k.name) ? cardRowLabel(proxy) : '')).join('')
        : zeileHTML(kontaktZeile);
    }
    /* The groups of the module, in its order. Each takes the rows of one kind: `calls` (the people to call), `areaOf` (the area that holds the row
       with this role) or `rest`. `order` says what stands first inside: an entry fits by role or by group of the card, an empty one takes the
       others. Rows no group takes and `omit` does not name stand at the end, so that a gap in the module never hides a detail. */
    const areaOf = (role) => (_cardEntryWithRole(role) || {}).sektor;
    const omitted = new Set((_QUICK_VIEW.omit || []).map(areaOf).filter(Boolean));
    let left = geordnet.filter((z) => _cardRole(z.feld) !== 'call');
    const take = (test) => { const taken = left.filter(test); left = left.filter((z) => !test(z)); return taken; };
    const sorted = (rows, order) => {
      if (!Array.isArray(order) || !order.length) return rows;
      const fits = (o, z) => (o.role && o.role === _cardRole(z.feld)) || (o.group && o.group === cardRowGroup(z));
      const others = Math.max(order.findIndex((o) => !o.role && !o.group), 0);
      const rank = (z) => { const i = order.findIndex((o) => fits(o, z)); return i < 0 ? others : i; };
      return rows.map((z, i) => [z, i]).sort((x, y) => (rank(x[0]) - rank(y[0])) || (x[1] - y[1])).map((x) => x[0]);
    };
    const groups = Array.isArray(_QUICK_VIEW.groups) ? _QUICK_VIEW.groups : [];
    const known = groups.filter((g) => g.areaOf).map((g) => areaOf(g.areaOf));
    const beside = [], below = [];
    const add = (g, content, link) => { if (content) (g.wide ? below : beside).push(gruppeHTML(g.key, STRINGS[g.title] || '', content, link)); };
    const calls = groups.find((g) => g.kind === 'calls') || { key: 'calls' };
    if (!groups.includes(calls)) add(calls, anrufen, '');
    for (const g of groups) {
      if (g === calls) add(g, anrufen, kontaktZeile && kontaktZeile.kontakte && kontaktZeile.kontakte.length ? rowToEntryHTML(kontaktZeile) : '');
      else if (g.areaOf) { const area = areaOf(g.areaOf); add(g, sorted(take((z) => z.sektor === area), g.order).map(zeileHTML).join('')); }
      else if (g.kind === 'rest') add(g, take((z) => !known.includes(z.sektor) && !omitted.has(z.sektor)).map(zeileHTML).join(''));
    }
    const missed = left.filter((z) => !omitted.has(z.sektor));
    if (missed.length) add({ key: 'rest', wide: true }, missed.map(zeileHTML).join(''));
    html += (beside.length > 1 ? '<div class="quick-grid">' : '<div class="quick-grid quick-grid--one">') + beside.join('') + '</div>';
    html += below.join('');
  }
  html += '</section>';
  if (!persoenlich) html = html.slice(0, _vorAlle);
  // Karte + QR hängen an der Live-Sicht — beide aus DEMSELBEN `cardModel` (offenes `data`, nach der Auswahl). Die Knöpfe
  // stehen unter der Karte (oben); QR nur bei inline-qrcode-Lib (kein toter Knopf). Hier bleibt nur „Schließen“.
  html += '<div class="bereich-aktionen quick-actions">';
  html += '<button type="button" class="btn btn-sek" id="n-schliessen">' + STRINGS.btnSchliessen + '</button></div>';
  // Für Dritte, die das Blatt lesen: wer die Angaben eingetragen hat. Der Satz nennt die Herkunft und wertet die Angabe nicht ab
  // (Probe: tests/notfall-herkunft-ohne-abwertung.test.js).
  if (name) html += '<p class="quick-foot">' + escapeHTML(_quickText('entered').replace('{name}', name)) + '</p>';
  html += '</div>';
  c.innerHTML = html;
  // „Schließen" verlässt NUR die Notfall-Sicht (leaveQuickView) — nicht das ganze Depot.
  const b = document.getElementById('n-schliessen');
  if (b) b.onclick = leaveQuickView;
  const bk = document.getElementById('n-karte'); if (bk) bk.onclick = () => flowCardHandOut();   // Datei, PDF und QR (Notfall-Ausgabe)
  const bq = document.getElementById('n-qr'); if (bq) bq.onclick = () => flowCardQr();
  // „Aufs Handy“ (16.11.2026, im Rahmen von U2-ADR-077): die Karte als PDF über das Teilen-Blatt, wo es eines gibt, sonst als Datei.
  // Der QR-Code bleibt die Kontakt-vCard (Knopf daneben); Gesundheitsangaben gehen nie in einen QR.
  const bh = document.getElementById('n-handy'); if (bh) bh.onclick = () => flowCardPdf({ teilen: true });
  // „Angaben ändern“ (Mobil-Dummy): führt in den Bereich Gesundheit, zur Blutgruppe; dort stehen die Angaben der Karte.
  const ba = document.getElementById('n-aendern'); if (ba) ba.onclick = () => { leaveQuickView(); const ziel = (_QUICK_VIEW.changeAt || ['call']).map(_cardEntryWithRole).find(Boolean); if (ziel) oeffneSektorFeld(ziel.sektor, ziel.feld); };
  c.querySelectorAll('[data-quick-switch]').forEach((knopf) => {
    knopf.onclick = async () => {
      const an = knopf.getAttribute('aria-checked') !== 'true';
      await switchCardField(knopf.getAttribute('data-quick-switch'), an);
      renderQuickView();
      const neu = document.querySelector('[data-quick-switch="' + knopf.getAttribute('data-quick-switch') + '"]');
      if (neu) neu.focus();
    };
  });
  // Zur-Eingabe-Verweise je Zeile (s. rowToEntryHTML) — Notfall bleibt reine
  // Lesesicht, der Knopf führt NUR zur Bearbeitungsstelle, ändert hier selbst nichts.
  c.querySelectorAll('.quick-edit').forEach((knopf) => {
    knopf.onclick = () => oeffneSektorFeld(knopf.getAttribute('data-quick-section'), knopf.getAttribute('data-quick-field'));
  });
}

/* ── Verwaltete Sub-Depots (Übergaben-Modul Schritt 1): Versiegelungs-Anzeige ──
   Ohne Session-Passwort → nur Metadaten (versiegelte Einheit). Mit Session-
   Passwort (Vertrauens-Modus) → der Inhalt für die Sitzung. */
function metaZeile(label, wertHTML) {
  return '<div class="feld-zeile"><div class="feld-label">' + label + '</div><div class="feld-wert">' +
    (wertHTML != null && wertHTML !== '' ? wertHTML : '<span class="leer">' + STRINGS.leerZustand + '</span>') +
    '</div></div>';
}
function verwaltungsTypLabel(typ) {
  if (typ === 'delegiert') return STRINGS.verwaltungsTypDelegiert;
  if (typ === 'verwaltet') return STRINGS.verwaltungsTypVerwaltet;
  return STRINGS.verwaltungsTypEigen;
}

/* Bruch D — Vertretungs-Grundlage (rechtliche Grundlage des Handelns).
   Zwei Klassen: erteilte Vollmacht (vom Inhaber gegeben) und gesetzliche Vertretung
   (kraft Gesetzes). Das Anzeige-Vokabular steht fest; das Datenmodell trägt die
   Grundlage HEUTE NOCH NICHT (verwalteteDepots-Eintrag kennt nur depotUUID, bezeichnung,
   inhaberin, verwaltungsTyp, status, …). Befüllt wird ein optionales `vertretungsGrundlage`
   erst über den Vorsorge-Wizard (T2). Bis dahin: reine Anzeige-Schicht, Leerwert
   „nicht hinterlegt". KEIN Schema auf Verdacht schreiben. */
// Codes, Anzeigen und Systeme stehen im Format-Modul (Tabelle format-angaben: `beziehungen`, `vertretung`); ohne Modul leer.
// U2-ADR-079 — Beziehungs-Codierung Anker→Sub-Depot-Eigentümer (HL7-V3-RoleCode), Wiedereinbau
// des in ADR-064 entschiedenen, im Clean-Slate verlorenen Feldsatzes. Deutsche Klartext-UI aus
// Anker-Sicht → interner HL7-V3-Code; OTH aus dem v3-NullFlavor-System. Verifizierte Strings
// (HL7 Terminology v2.2.0): ADOPT→CHLDADOPT (retired), NIENE→NIENEPH, OTH→NullFlavor.
const _BEZIEHUNGS_ANGABEN = formatAngaben('beziehungen');
const BEZIEHUNG_ROLECODE_SYSTEM   = _BEZIEHUNGS_ANGABEN.rollensystem;
const BEZIEHUNG_NULLFLAVOR_SYSTEM = _BEZIEHUNGS_ANGABEN.ohneAngabeSystem;
/* U2-ADR-452 — die Vertretungsgrundlage als Rolle in FHIR (`RelatedPerson.relationship`), neben der Verwandtschaft.
   Codes aus HL7 v3-RoleCode 4.0.0 (HL7 Terminology), am 29.09.2026 gegen das Codesystem geprüft; im Export stehen nur system
   und code, die Displays nennt U2-ADR-452. Die Bankvollmacht ist auf Bankgeschäfte beschränkt, darum SPOWATT (special), nicht
   POWATT. Die elterliche Sorge ist RESPRSN (rechtliche Verantwortung), nicht GUARD — GUARD ist der Vormund bzw. die
   gerichtlich bestellte Betreuung; die Beziehung „Elternteil“ trägt schon BEZIEHUNGS_CODES (PRN). Die frühere
   „Betreuungsvollmacht“ (`betreuung`) ist kein Rechtsbegriff und hat laut U2-ADR-129 kein sicheres Ziel; sie bekommt keinen
   Code — lieber keine Rolle als eine geratene. Begründung je Zeile mit Fundstelle: U2-ADR-452.
   Jede wählbare Grundlage steht hier, mit Code oder mit `code: null` und einem Grund: Die Notvertretung durch Ehegatten
   hat in v3-RoleCode keinen Code; die Beziehung „Ehegatte“ trägt schon SPS (BEZIEHUNGS_CODES). */
const _VERTRETUNGS_ANGABEN = formatAngaben('vertretung');
const VERTRETUNG_ROLECODES = Object.freeze(Object.fromEntries(Object.entries(_VERTRETUNGS_ANGABEN.rollen || {}).map(([k, v]) => [k, Object.freeze(v)])));
/* Die Art der Vertretung bestimmt den Satz in Export und PDF-Fuß. Eine Grundlage ohne Eintrag gilt als „ohne“: dann steht „in Vertretung“. */
function _vertretungsArt(grundlage) {
  const eintrag = _eigenerWert(VERTRETUNG_ROLECODES, grundlage);
  return (eintrag && eintrag.art) || 'ohne';
}
// Die Beschriftung jeder Beziehung kommt aus dem Textsatz (EN-BEZIEHUNGSLISTE-DEUTSCH, 18.11.2026): vorher stand sie hier als
// displayDe und blieb in der englischen Fassung deutsch. displayEn ist die Anzeige des Codes nach HL7, keine Beschriftung.
const BEZIEHUNGS_CODES = Object.freeze(Object.fromEntries(Object.entries(_BEZIEHUNGS_ANGABEN.codes || {}).map(([code, e]) => [code,
  { ...e, get text() { return STRINGS[(_BEZIEHUNGS_ANGABEN.texte || {})[code]]; } }])));
function _beziehungsText(code) { const e = _eigenerWert(BEZIEHUNGS_CODES, code); return (e && e.text) || ''; }

// ── Rechtsgrundlagen der Vertretung — EIN Katalog, ZWEI Verwendungsorte („F3",
// 09.08.2026, Zug 1+2). Vorher: `vorsorge_instrumente.art`-Optionen und das hier ehemals
// stehende VERTRETUNGS_GRUNDLAGEN waren zwei Kopien desselben Fünfer-Katalogs — ein W-8-Fall,
// der dem mechanischen Wächter aber entgeht (er prüft Schema-Felder/Situationsfelder/Wizard-
// Ziele, keine freien JS-Objektkonstanten). `asInstrument`/`asGround` kennzeichnen,
// an welcher der beiden Stellen ein Wert wählbar ist — `art` (ein besessenes INSTRUMENT) und
// `vertretungsGrundlage` (woraus sich die Befugnis ableitet, ein fremdes Depot zu führen) meinen
// nicht dasselbe, auch wenn sie sich überschneiden (eine Vollmacht kann beides sein, eine
// Betreuerbestellung nur das zweite). `art`s Options-Liste (vivodepot_instrumente) leitet sich
// aus `asInstrument` ab (Zug 3).
// Die Beschriftungen kommen aus dem Textsatz (strings:grundlageLabel<Schlüssel>), damit das englische Produkt sie nicht
// deutsch zeigt (Befund 01.11.2026); der Getter liest sie erst beim Zugriff, also in der aktiven Sprache. Das Modul nennt
// den Schlüssel unter `satz`; so sieht der Wächter gegen tote Texte ihn als benutzt.
/* Seit 23.12.2026 steht der Katalog im Inhalts-Modul `representation-grounds` (Rechtsraum), nicht im Kern. Per ground: `satz` (key of its text),
   `asInstrument`, `asGround` and `scope`. `scope` is either 'all' or the list of blocks (Bausteine) a circle acting under this ground may
   carry; § 1358 BGB covers health only (Entscheidung 23.09.2026). The scope is always stated: A ground without a scope, or a ground the
   module does not name, allows nothing. The build stops if a scope is missing (tools/lib/produkt-text-erzeugen.js). Every key ever stored
   stays in the module, also those no longer selectable (`betreuung`). Only modules ab Werk are read, never a depot or a loaded module.
   Das Sub-Depot sperrt nichts: es ist die ganze Datei der vertretenen Person; die Grenzen nennt dort das Info-Zeichen
   (strings:subGrundlageHint). */
const REPRESENTATION_GROUNDS = Object.freeze(Object.fromEntries(Object.entries(_tiefEingefroren(inhaltAusModul('representation-grounds', 'objekt')))
  .filter(([, g]) => g && typeof g === 'object').map(([key, g]) => [key, Object.freeze({ get label() { return STRINGS[g.satz]; },
    asInstrument: g.asInstrument === true, asGround: g.asGround === true, scope: g.scope, hintKey: typeof g.hintKey === 'string' ? g.hintKey : '' })])));
