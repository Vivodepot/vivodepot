/* Der sprachneutrale Anker (U2-ADR-429 Nr. 4): aus dem Sprachmodul des PRODUKTS, nie aus einem angedockten. Er bleibt so in jeder
   Sprache der Anwendung wortgleich. */
function _spracheAnker() { return _sprachBasis()['strings:spracheAnker.text'] || ''; }
function _sprachWahlHTML() {
  const sprachen = textsatzVolleSprachen();
  if (sprachen.length < 2) return '';
  const aktiv = textsatzSpracheAktiv();
  return '<div class="einst-zeile"><select id="einst-sprache" aria-label="' + escapeAttr(_spracheAnker()) + '">' +
    sprachen.map((sprache) => '<option value="' + escapeHTML(sprache) + '"' + (sprache === aktiv ? ' selected' : '') + '>' +
      escapeHTML(textsatzSprachnameEigen(sprache)) + '</option>').join('') + '</select></div>';
}
/* Die nächste Sprache für den Knopf im Menü: reihum durch die vollen Sprachen, nach der aktiven wieder von vorn. */
function _depotNaechsteSprache() {
  const sprachen = textsatzVolleSprachen();
  if (sprachen.length < 2) return '';
  const i = sprachen.indexOf(textsatzSpracheAktiv());
  return sprachen[(i + 1) % sprachen.length];
}
/* Der Knopf trägt den Namen der Sprache, zu der er schaltet (Intl.DisplayNames, je in der eigenen Sprache — keine Wörter im
   Gerüst), wie vor dem Depot (vorDepotSprachKnopfHTML). Bei weniger als zwei vollen Sprachen gibt es nichts zu wählen. */
function depotSprachKnopfHTML() {
  const ziel = _depotNaechsteSprache();
  if (!ziel) return '';
  return '<button class="nav-item nav-item-klein" id="sb-sprache" data-sprachwechsel="' + escapeAttr(ziel) + '" lang="' + escapeAttr(ziel) + '"><span class="ico">' +
    icon('globe') + '</span><span>' + escapeHTML(textsatzSprachnameEigen(ziel)) + '</span></button>';
}
function textsatzSpracheWaehlen(sprache) {
  if (!data || textsatzVolleSprachen().indexOf(sprache) < 0) return false;
  data.textsprache = sprache;
  markiereUngespeichert();
  textsatzNeuAnwenden();
  textsatzSchreibrichtungAnwenden();
  textsatzSprachkennungAnwenden();
  renderSidebar();
  renderContent();
  renderTopbar();
  staleBandAktualisieren();
  return true;
}

/* Schnitt Glied 4 (23.08.2026, A469, Prüfstein 5) — derselbe Zwilling wie `textsatzSpracheAktiv`,
   aber OHNE eingebauten Ersatzwert: eine Sprache hat immer einen geltenden Stand (die deutsche
   Bürgerin ist der Normalfall), ein Rechtsraum nicht — „kein Rechtsraum angegeben" ist ein
   gültiger, sehr häufiger Zustand, kein Fehlen. Leer bedeutet darum wirklich leer.
   KEIN Umschalter in der Oberfläche, wie bei der Sprache (U2-ADR-141) — nur der Lesepfad. */
function textsatzRechtsraumAktiv() {
  let r = '';
  /* Normalisiert an der QUELLE (26.09.2026): jeder Verbraucher — Textsatz, Stellensatz, Rechtsraum-Katalog —
     sieht denselben Code, und die Module werden unter demselben Code angemeldet (rechtsraumCodeNormalisieren). */
  try { r = data ? rechtsraumKennung(data.rechtsraum) : ''; } catch (_) { r = ''; }   // U2-ADR-477: „UK" gelesen als „GB", nie umgeschrieben
  return r;
}

/* Die eine Leseregel: angedockter Satz der aktiven Sprache UND des aktiven Rechtsraums zuerst,
   dann der sprachweite Satz ohne Rechtsraum-Bindung, sonst der eingebaute. Kennt keiner die
   Kennung, ist das Ergebnis `null` — nie ein erfundener oder leerer Text.

   Schnitt Glied 4 (A469): VORHER war die Registry allein nach `sprache` verschlüsselt — zwei
   Module derselben Sprache, verschiedenen Rechtsraums (Ecuador/Spanien, beide `es`) überschrieben
   einander, und der zuletzt angemeldete gewann samt seiner Währungsregel (Prüfstein 5). Ein Modul
   OHNE erklärten Rechtsraum bleibt der Normalfall (Kammer-Vorlagen für genau ein Land brauchen
   ihn nie) und steht im Fach `''` — es trägt jede Sprache, für die es angemeldet ist, unabhängig
   vom Rechtsraum der Bürgerin. Kein eingebauter Rechtsraum-Katalog hier — derselbe Grundsatz wie
   bei Korb 1 (Glied 3): der Wert ist frei, es gibt keine Länderliste im Kern. */
/* „Branding anschließen" (07.09.2026) — der Marken-Name/-Domain trägt sich über
   {marke}/{marke_domain} in JEDEN Text, der über `textLesen` läuft (Deutsch inline UND jedes
   angedockte Sprachmodul, DE wie EN — eine Ersetzung statt 140 einzelner Aufrufstellen, dieselbe
   Textmenge, die den Fund trug). Ab Werk (kein Branding-Modul angedockt) lösen beide auf die
   heutigen, gemessenen Werte auf — die Bürgerin sieht exakt denselben Text wie vor diesem Zug.
   Getrennt von `{anbieter}` (Modul-Herkunft, z. B. eine Kammer) — dieselbe Verwechslungsgefahr
   wie an `erscheinungAnwenden`/`brandingAnwenden` schon vermerkt: „von {anbieter} — nicht von
   {marke} verfasst" wäre mit demselben Platzhalter für beide Seiten unlesbar. */
/* U2-ADR-384 (08.09.2026): `_AB_WERK_BRANDING`, gesetzt weiter unten (nach
   `brandingModulPruefen` — dieselben Konstanten, die die Prüfung braucht, sind erst dort
   initialisiert; ein `const` vor ihrer Zeile bräche an der zeitlichen Lücke selbst, nicht am
   Inhalt). Referenziert hier als reine Funktionskörper-Lesung, die erst beim tatsächlichen
   Aufruf zählt — zu dem Zeitpunkt ist das ganze Skript längst geladen. */
/* DIE MARKE VOR DEM ERSTEN DEPOT (16.09.2026, White-Label-Messung „Stadtbank Beispielstadt").
   Alle Marken-Lesestellen (`_markeName`, `_markeDomain`, die Farben, die Schrift) fragten das offene
   Depot und fielen sonst auf die Ab-Werk-Marke zurück. Ein White-Label-Produkt trägt seine Marke
   aber im signierten Vor-Depot-Bündel, und das wirkt, bevor es ein Depot gibt: die Kopfzeile war
   schon Stadtbank-blau, der Willkommensschirm hieß trotzdem „Vivodepot". Gemessen mit
   tools/white-label-greift-messen.js.

   DIESELBE RANGFOLGE WIE DIE SPRACHE (`textsatzSpracheAktiv`): das Depot zuerst, dann die
   Vor-Depot-Konfiguration, zuletzt ab Werk. `_vorDepotZielGecached` hält genau die geprüften,
   zertifikats-validierten Module, die `vorDepotKonfigurationAnwenden` angenommen hat — kein
   zweiter Einlassweg, nur ein zweiter Leser derselben Liste. */
function _brandingModulListeAktiv() {
  try {
    if (data && Array.isArray(data.brandingModule) && _depotModuleWirksam(data.brandingModule, 'brandingModule').length) return _depotModuleWirksam(data.brandingModule, 'brandingModule');
  } catch (_) { /* kein offenes Depot */ }
  try {
    if (_vorDepotZielGecached && Array.isArray(_vorDepotZielGecached.brandingModule)) return _vorDepotZielGecached.brandingModule;
  } catch (_) { /* Vor-Depot-Konfiguration noch nicht gelaufen */ }
  return [];
}
/* v842 (D5): Name und Domain der Marke werden beim LESEN geprüft, nicht nur beim Einlass. Ein Depot bringt seine
   brandingModule-Liste ungeprüft mit (depotLaden prüft sie nicht erneut), und der Einlass speicherte bis hierhin
   auch ein Modul, dessen Name verworfen war. Ein Name, der kein reiner Text ist, gilt als nicht gesetzt. */
function _markeNameGeprueft(n) {
  const t = typeof n === 'string' ? n.trim() : '';
  return (t && t.length <= 200 && _istReinerText(t)) ? t : null;
}
/* Enter sendet ab (UX-Durchsicht 03.10.2026, umgesetzt 18.10.2026): in einem einzeiligen Feld löst Enter die Hauptaktion
   aus, wie in jedem Formular. Nicht während einer IME-Eingabe, nicht mit Umschalt/Strg/Alt/Cmd, nicht wenn das Feld Enter
   selbst behandelt (eigenes onkeydown oder data-eigenes-enter). Benutzt von ui.modal für jedes Feld seines Körpers und von
   den Schirmen außerhalb eines Dialogs (Startschirm, Öffnen mit Code). Probe: tests/enter-sendet-ab.test.js. */
function _enterLoestAus(feld, aktion) {
  if (!feld || typeof feld.addEventListener !== 'function' || typeof aktion !== 'function') return;
  feld.addEventListener('keydown', (ev) => {
    if (!ev || ev.key !== 'Enter' || ev.isComposing || ev.shiftKey || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.defaultPrevented || typeof feld.onkeydown === 'function') return;
    if (feld.getAttribute && feld.getAttribute('data-eigenes-enter') != null) return;
    ev.preventDefault();
    aktion();
  });
}
const _ENTER_FELDTYPEN = new Set(['text', 'password', 'email', 'tel', 'url', 'search', 'number', 'date']);
/* Name des Marken-Knopfs (WCAG 2.5.3 Label in Name, UX-Durchsicht 03.10.2026, umgesetzt 18.10.2026): er beginnt mit dem
   sichtbaren Text der Marke und sagt danach, was der Knopf tut. Gebildet aus dem gerenderten Text, damit er mit jeder Marke
   stimmt; der Markenname nur, wenn er derselbe Text ist (die eingebaute Marke zeigt ihn in Versalien). Ohne sichtbaren Text
   nur die Aufgabe. Probe: tests/marke-knopf-name.test.js. */
function _markeKnopfName(marke) {
  const sichtbar = String((marke && marke.textContent) || '').replace(/\s+/g, ' ').trim();
  if (!sichtbar) return STRINGS.navDepotVerlassen;
  const name = _markeName();
  const gleich = (x) => String(x || '').replace(/\s+/g, '').toLowerCase();
  return ((name && gleich(name) === gleich(sichtbar)) ? name : sichtbar) + ' – ' + STRINGS.navDepotVerlassen;
}
function _markeName() {
  try {
    const liste = _brandingModulListeAktiv();
    const letztes = liste.length ? liste[liste.length - 1] : null;
    const name = letztes ? _markeNameGeprueft(letztes.name) : null;
    if (name) return name;
  } catch (e) { /* kein offenes Depot — Rueckfall gilt */ }
  return (_AB_WERK_BRANDING && _AB_WERK_BRANDING.name) || '';   // ohne Marken-Modul kein Name (22.12.2026)
}
/* White Label, Kontakt im App-Fuß (Entscheidung 16.09.2026, U2-ADR-400 §5). Ohne White Label
   (die Marke ist Vivodepot) gilt die Adresse aus dem Textsatz wie bisher. MIT White Label gilt
   allein die Adresse aus dem Markenbündel — fehlt sie, gibt es keine (null), nie die
   Herkunftsadresse. Dieselbe Rangfolge wie `_markeName`: angedocktes Modul, dann ab Werk. Die
   Herkunftsadresse bleibt am Herkunftsort (einstellungenHTML), der diese Funktion nicht liest. */
function _markeIstEingebaut(name) {
  // Gegen die Marke der Urheberin (Herkunftsort, U2-ADR-400), wie `istEingebauteMarke` in _markeAnzeigeAnwenden: sie gilt auch
  // in einem Partnerprodukt, dessen Bau-Region die Marke des Partners trägt.
  return !name || String(name).toLowerCase() === HERKUNFTSORT_ANGABEN.urheberin.marke.toLowerCase();
}
function _markeKontakt() {
  if (_markeIstEingebaut(_markeName())) return STRINGS.fussKontakt;
  const gueltig = (k) => (typeof k === 'string' && k.trim() && k.trim().length <= _BRANDING_KONTAKT_MAX_LAENGE
    && _BRANDING_KONTAKT_MUSTER.test(k.trim())) ? k.trim() : null;
  try {
    const liste = _brandingModulListeAktiv();
    const letztes = liste.length ? liste[liste.length - 1] : null;
    if (letztes && _markeNameGeprueft(letztes.name)) return gueltig(letztes.kontakt);
  } catch (e) { /* kein offenes Depot — ab Werk gilt */ }
  return (_AB_WERK_BRANDING && gueltig(_AB_WERK_BRANDING.kontakt)) || null;
}
/* Dieselbe Regel für den Aktualisierungs-Link (Entscheidung 16.09.2026, U2-ADR-400 §5): ohne
   White Label die Adresse der eingebackenen Marke; mit White Label allein die Adresse aus dem
   Markenbündel — fehlt sie, gibt es keinen Link (null) und keinen Knopf. */
function _markeAktualisierungen() {
  if (_markeIstEingebaut(_markeName())) return (_AB_WERK_BRANDING && _AB_WERK_BRANDING.aktualisierungen) || null;
  const gueltig = (a) => (typeof a === 'string' && a.trim() && a.trim().length <= _BRANDING_AKTUALISIERUNGEN_MAX_LAENGE
    && _BRANDING_AKTUALISIERUNGEN_MUSTER.test(a.trim())) ? a.trim() : null;
  try {
    const liste = _brandingModulListeAktiv();
    const letztes = liste.length ? liste[liste.length - 1] : null;
    if (letztes && _markeNameGeprueft(letztes.name)) return gueltig(letztes.aktualisierungen);
  } catch (e) { /* kein offenes Depot — ab Werk gilt */ }
  return (_AB_WERK_BRANDING && gueltig(_AB_WERK_BRANDING.aktualisierungen)) || null;
}
/* Die Adresse der signierten Fassungsdatei (Versions-Check, U2-ADR-097 §1, 09.12.2026). Allein aus der Bau-Region des Produkts
   (AB_WERK_BRANDING_PRODUKT, über _AB_WERK_BRANDING): genau dort liest sie auch der Service Worker (sw.js, fassungsquelleAusSchale),
   die Nachricht an ihn trägt keine Adresse (Einwand Krypto 09.12.). Ein Markenbündel im Depot gibt darum keine Quelle und keinen
   Knopf (White Label vorerst ohne Versions-Check). Der Kern trägt keine Adresse; fehlt sie, gibt es keinen Knopf (null). */
const _FASSUNGSQUELLE_MAX_LAENGE = 300;
const _FASSUNGSQUELLE_MUSTER = /^https:\/\/[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+\/[^\s"'<>?#\\]*$/;
// Die feste Form, gleichlautend im Service Worker (fassungsquelleForm in sw.js): https, Host in Kleinschrift, ein Pfad, ohne
// Anmeldedaten, Abfrage und Fragment, schon in der Form, die URL selbst schreibt.
function _fassungsquelleForm(a) {
  if (typeof a !== 'string' || a.length > _FASSUNGSQUELLE_MAX_LAENGE || !_FASSUNGSQUELLE_MUSTER.test(a)) return null;
  try { const normal = new URL(a).href; return normal === a ? a : null; } catch (e) { return null; }
}
function _markeFassungsquelle() {
  return (_AB_WERK_BRANDING && _fassungsquelleForm(_AB_WERK_BRANDING.fassungsquelle)) || null;
}
/* Eine Adresse der Marke nach Namen (MARKEN_ADRESS_NAMEN), dieselbe Rangfolge wie _markeAktualisierungen: ohne White Label
   die eingebackene Marke, mit White Label allein das Markenbündel. Ein Bündel aus dem Depot zählt nur mit geprüfter Herkunft
   (_ablageModulGeprueft, wie die Ablage-Angaben, Gegenlesung 04.12.2026): eine Adresse lenkt Fenster und Nachrichten (Pod-Brücke,
   Abholseite), ein ungeprüft mitgebrachtes Bündel darf sie nicht umlenken. null heißt: diesen Weg gibt es nicht. */
function _markeAdresse(name) {
  if (MARKEN_ADRESS_NAMEN.indexOf(name) < 0) return null;
  const aus = (b) => (b && b.adressen && b.adressen[name]) || null;
  if (_markeIstEingebaut(_markeName())) return aus(_AB_WERK_BRANDING);
  try {
    const geprueft = _brandingModulListeAktiv().filter(_ablageModulGeprueft);
    const letztes = geprueft.length ? geprueft[geprueft.length - 1] : null;
    if (letztes && _markeNameGeprueft(letztes.name)) {
      const g = brandingModulPruefen(Object.assign({ moduleVersion: 1 }, { adressen: letztes.adressen }));
      return aus(g.gueltig ? g.branding : null);
    }
  } catch (e) { /* kein offenes Depot — ab Werk gilt */ }
  return aus(_AB_WERK_BRANDING);
}
function _markeDomain() {
  try {
    const liste = _brandingModulListeAktiv();
    const letztes = liste.length ? liste[liste.length - 1] : null;
    const d = (letztes && typeof letztes.domain === 'string') ? letztes.domain.trim() : '';
    if (d && d.length <= _BRANDING_DOMAIN_MAX_LAENGE && _BRANDING_DOMAIN_MUSTER.test(d)) return d;   // v842 (D5): beim Lesen geprüft
  } catch (e) { /* dito */ }
  return (_AB_WERK_BRANDING && _AB_WERK_BRANDING.domain) || '';   // ohne Marken-Modul keine Domain (22.12.2026)
}
/* Ablage zum Teilen (04.12.2026): dieselbe Rangfolge wie _markeDomain (aktives Modul > _AB_WERK_BRANDING), aber nur aus einem Modul
   mit geprüfter Herkunft: Vor-Depot-Konfiguration (_vorDepotGleich) oder beim Öffnen nachgeprüfte Kette (modulBelegGeprueft). Die
   Angabe lenkt den Knopf „Sicher weitergeben“ und den erwarteten Host der Link-Warnung; ein beim Öffnen gewähltes, unsigniertes Modul
   darf beides nicht umlenken (Gegenlesung 04.12.2026). Sonst gilt die Ablage ab Werk. Probe: tests/share-einwilligung-kern-saetze.test.js. */
function _ablageModulGeprueft(m) {
  try { return !!(m && typeof m === 'object' && (_vorDepotGleich(m) || modulBelegGeprueft(m))); } catch (e) { return false; }
}
function _ablageAngabe(feld, gueltig) {
  try {
    const liste = _brandingModulListeAktiv().filter(_ablageModulGeprueft);
    const letztes = liste.length ? liste[liste.length - 1] : null;
    const v = (letztes && typeof letztes[feld] === 'string') ? letztes[feld].trim() : '';
    if (v && gueltig(v)) return v;
  } catch (e) { /* kein offenes Depot — ab Werk gilt */ }
  return (_AB_WERK_BRANDING && _AB_WERK_BRANDING[feld]) || _ablageAbWerk(feld);
}
/* Ab Werk betreibt die Urheberin die Ablage unter der Adresse der Marke (_depositAddress, Marken-Modul): kein eigenes Literal. */
function _ablageAbWerk(feld) {
  if (feld === 'ablageBetreiberin') return HERKUNFTSORT_ANGABEN.urheberin.name;
  if (feld === 'ablageHost') { try { return new URL(_depositAddress()).host; } catch (e) { return ''; } }
  return '';
}
function _ablageBetreiberin() { return _ablageAngabe('ablageBetreiberin', (v) => v.length <= 200 && _istReinerText(v)); }
function _ablageHost() { return _ablageAngabe('ablageHost', (v) => v.length <= _BRANDING_DOMAIN_MAX_LAENGE && _BRANDING_DOMAIN_MUSTER.test(v)); }
/* Die Ablage-Seite für den Knopf im Dialog „Sicher weitergeben“ (04.12.2026): derselbe Branding-Wert wie {ablageHost}, damit der Knopf
   auf den Host führt, den sein Text nennt. Ab Werk ist das die Ablage-Adresse der Marke (_ablageAbWerk liest den Host daraus).
   Bringt die Marke keine Ablage-Adresse, gibt es keine Seite und keinen Knopf (null). */
function _depositPage() {
  const ablage = _depositAddress();
  if (!ablage) return null;
  const host = _ablageHost();
  try { if (new URL(ablage).host === host) return ablage; } catch (e) {}
  if (!host) return ablage;
  try { const u = new URL(ablage); u.host = host; return u.href; } catch (e) { return ablage; }
}
/* „White Label bis ins PDF" (10.09.2026) — Reichweite: dieselbe Rangfolge, dasselbe
   Muster wie `_markeName`/`_markeDomain` (echtes Depot-Modul > `_AB_WERK_BRANDING` > nativer
   Rückfall), aber für die drei Werte, die CSS heute allein trägt (`brandingAnwenden`) und ein
   PDF nicht per CSS bekommt: Primär-/Sekundärfarbe, Schriftart. EIN Ort für alle Ausgabewege
   (PDF-Zeichner, künftige Lese-App-Anbindung), kein zweiter Rückfall-Ausdruck je Aufrufstelle. */
function _markeFarbePrimaerHex() {
  try {
    const liste = _brandingModulListeAktiv();
    const letztes = liste.length ? liste[liste.length - 1] : null;
    if (letztes && typeof letztes.farbePrimaer === 'string' && letztes.farbePrimaer) return letztes.farbePrimaer;
  } catch (e) { /* kein offenes Depot — Rueckfall gilt */ }
  return (_AB_WERK_BRANDING && _AB_WERK_BRANDING.farbePrimaer) || null;
}
function _markeFarbeSekundaerHex() {
  try {
    const liste = _brandingModulListeAktiv();
    const letztes = liste.length ? liste[liste.length - 1] : null;
    if (letztes && typeof letztes.farbeSekundaer === 'string' && letztes.farbeSekundaer) return letztes.farbeSekundaer;
  } catch (e) { /* dito */ }
  return (_AB_WERK_BRANDING && _AB_WERK_BRANDING.farbeSekundaer) || null;
}
/* Die PDF-Schrift der Marke (v896): kein eigener Accessor mehr. Sie kommt als TTF aus dem Erscheinungsbild (`schriften[]`, `pdf: true`,
   s. _PDF_SCHRIFTEN); die Region und der Behälter für vendorte Partner-Schriften entfallen. */
/* „White Label bis ins PDF" (10.09.2026) — KEIN `_markeSchriftart()`-Accessor:
   A253 (die Probe „nur vom Test erreicht") fand ihn unverdrahtet und zu Recht. Die
   Schriftart erreicht CSS bereits real (brandingAnwenden(branding, root) liest `.schriftart`
   direkt vom übergebenen Objekt, dieselbe Ab-Werk-Rangfolge über _letztesBrandingOderAbWerk),
   ohne einen zweiten, eigenen Lesepfad zu brauchen. Ins PDF reicht die Schriftart bewusst
   NICHT: jsPDF kennt nur seine eingebauten Schriftfamilien (helvetica/times/courier) ohne
   Font-Embedding — ein beliebiger `schriftart`-Wert (z. B. "Inter") liefe ins Leere. Gemessen,
   nicht stillschweigend versucht — s. Bericht white-label-reichweite-2026-09-10.md. */
/* `#RRGGBB` → `[r,g,b]`, dieselbe Musterprüfung wie `brandingModulPruefen` (_BRANDING_HEX_MUSTER,
   weiter unten definiert — Funktionskörper-Lesung, erst beim Aufruf fällig, s. Kommentar an
   _AB_WERK_BRANDING). Ein ungültiger/fehlender Hex-Wert liefert null, nie eine geratene Farbe —
   der Aufrufer entscheidet dann selbst über seinen nativen Rückfall (jeder Ausgabeweg hat
   heute einen eigenen, historisch gewachsenen). */
function _hexZuRgb(hex) {
  if (typeof hex !== 'string' || typeof _BRANDING_HEX_MUSTER === 'undefined' || !_BRANDING_HEX_MUSTER.test(hex)) return null;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function _markeFarbePrimaerRgb(nativRgb) { return _hexZuRgb(_markeFarbePrimaerHex()) || nativRgb; }
function _markeFarbeSekundaerRgb(nativRgb) { return _hexZuRgb(_markeFarbeSekundaerHex()) || nativRgb; }
/* „White Label bis ins PDF" (10.09.2026) — Reichweite bis in den Dateinamen: ein
   heruntergeladenes Export-/PDF-Blatt trägt heute überall den Literal-Präfix 'Vivodepot_…', auch
   wenn Name/Farben/Fuß längst den Partner nennen. Dateisystem-sicher (kein '/', kein führender/
   folgender Bindestrich) — derselbe Bereinigungs-Ausdruck wie exportDateiname()s Vorname-Slug. */
function _dateiNamePraefix() {
  const bereinigt = _markeName().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
  return bereinigt || HERKUNFTSORT_ANGABEN.urheberin.marke;
}
/* Die Textsatz-Schlüssel des Herkunftsorts (HERKUNFTSORT_ANGABEN.schluessel, erzeugter Block oben): `'strings:herkunftPoweredBy.text'` → `'herkunftPoweredBy'`, sonst null. */
function _herkunftsortSchluessel(kennung) {
  const m = typeof kennung === 'string' ? /^strings:([A-Za-z0-9_]+)\.text$/.exec(kennung) : null;
  return m && Object.prototype.hasOwnProperty.call(HERKUNFTSORT_ANGABEN.schluessel, m[1]) ? m[1] : null;
}
/* Spezifikation 34.7 (md5 aa468bfa): eine unersetzbare Angabe DARF NICHT aus einer ersetzbaren Quelle aufgelöst werden. In den Schlüsseln des Herkunftsorts
   lösen darum NUR `{urheberin}` und `{lizenz}` auf, aus der Konstante HERKUNFTSORT_ANGABEN; `{marke}`/`{marke_domain}` (die Marke des Branding-Moduls, unsigniert,
   U2-ADR-384) bleiben dort sichtbar stehen — wie `{beschriftung:…}` mit unbekanntem Ziel. Schlüsselgenau, nicht pauschal: fünf andere Zusicherungs-Sätze nutzen
   `{marke}` zu Recht als Namen der Anbieterin. `kennung` ist der zweite Parameter; ohne ihn gilt die alte Auflösung. */
function _markePlatzhalterAufloesen(text, kennung) {
  if (typeof text !== 'string') return text;
  if (_herkunftsortSchluessel(kennung)) {
    return text.split('{urheberin}').join(HERKUNFTSORT_ANGABEN.urheberin.marke).split('{lizenz}').join(HERKUNFTSORT_ANGABEN.lizenz);
  }
  if (text.indexOf('{marke_domain}') < 0 && text.indexOf('{marke}') < 0 && text.indexOf('{ablage') < 0) return text;
  // v842 (D5): in den Sätzen, die HTML sein dürfen (Werkzeugleisten-Hinweise), wird die Marke maskiert eingesetzt.
  const html = !!kennung && _TEXTSATZ_HTML_ERLAUBT.has(kennung);
  const w = (x) => (html ? escapeHTML(String(x)) : x);
  if (text.indexOf('{ablage') >= 0) text = text.split('{ablageBetreiberin}').join(w(_ablageBetreiberin())).split('{ablageHost}').join(w(_ablageHost()));
  return text.split('{marke_domain}').join(w(_markeDomain())).split('{marke}').join(w(_markeName()));
}
/* Marken-Fund (19.09.2026): {marke}/{marke_domain} werden beim LESEN aufgelöst, nie in der Datei.
   Der Text-Sweep (`_textsatzKnotenFuellen`) schreibt den aufgelösten Satz aber direkt in die
   Feld-Objekte, aus denen die Ab-Werk-Mitschrift kopiert wird — eine aktive Vor-Depot-Marke
   landete so für immer im gespeicherten Depot, unter jeder späteren Marke sichtbar. Diese
   Funktion setzt in einer KOPIE jeden Text, der genau einer unter der aktiven Marke aufgelösten
   Katalogzeile gleicht, auf die Rohzeile mit Platzhalter zurück. Zeilen, die außer dem
   Platzhalter kaum Text tragen (< 8 Zeichen), bleiben unberührt — sonst träfe jedes „Vivodepot"
   die Zeile `{marke}`. Rot-Beweis: tests/marke-in-abwerk-mitschrift-gefroren.test.js. */
function _markeAufgeloestZuruecksetzen(baum) {
  const zurueck = new Map();
  for (const sprache of Object.keys(_TEXTSATZ_MODUL_REGISTRY)) {
    const nachRechtsraum = _TEXTSATZ_MODUL_REGISTRY[sprache] || {};
    for (const rr of Object.keys(nachRechtsraum)) {
      const satz = nachRechtsraum[rr] || {};
      for (const k of Object.keys(satz)) {
        const roh = satz[k];
        if (typeof roh !== 'string' || (roh.indexOf('{marke}') < 0 && roh.indexOf('{marke_domain}') < 0)) continue;
        if (roh.split('{marke_domain}').join('').split('{marke}').join('').trim().length < 8) continue;
        const auf = _markePlatzhalterAufloesen(roh);
        if (auf !== roh && !zurueck.has(auf)) zurueck.set(auf, roh);
      }
    }
  }
  if (!zurueck.size) return baum;
  const gehe = (k) => {
    if (!k || typeof k !== 'object') return;
    for (const key of Object.keys(k)) {
      const w = k[key];
      if (typeof w === 'string') { if (zurueck.has(w)) k[key] = zurueck.get(w); } else gehe(w);
    }
  };
  gehe(baum);
  return baum;
}
/* Befund PLATZHALTER-NACH-REINTEXT-PRUEFUNG: die Reiner-Text-Regel prüft beim Einlass den Satz, wie er im Modul steht. Die
   Platzhalter ({marke}, {beschriftung:x}) werden erst beim Lesen eingesetzt; aus zwei Texten, die einzeln reiner Text sind
   (»<{beschriftung:x}« und »img src=q onerror=…>«), entstand so ein Tag. Darum gilt dieselbe Regel noch einmal für das
   ERGEBNIS, an dieser einen Stelle für beide Leser (aktives Modul und Rückfall): besteht der aufgelöste Text sie nicht,
   bleibt der Satz mit sichtbarem Platzhalter stehen, so wie er im Modul steht. Einen ungeprüften Ausgang gibt es nicht:
   zurück geht ein Ergebnis, das reiner Text ist, oder der Satz selbst. In den wenigen Sätzen, die HTML sein dürfen
   (_TEXTSATZ_HTML_ERLAUBT), wird stattdessen jeder eingesetzte Text maskiert eingesetzt, die Marke wie die Beschriftung.
   Probe: tests/textsatz-platzhalter-reiner-text.test.js. */
function _textsatzAufgeloest(roh, kennung, geschuetzt) {
  const html = !!kennung && _TEXTSATZ_HTML_ERLAUBT.has(kennung);
  const text = _beschriftungPlatzhalterAufloesen(_markePlatzhalterAufloesen(roh, kennung), 0, geschuetzt, html);
  if (html || text === roh || _istReinerText(text)) return text;
  return roh;
}
function textLesen(kennung) {
  // U2-ADR-363 (Zug 2): KEIN Rueckfall auf AB_WERK_TEXTSATZ_DE mehr - das Geruest selbst kennt
  // keine Sprache. Was heute noch denselben Text liefert wie vor diesem Umbau, liefert ihn
  // ueber die ab-Werk-Saat (s. _textsatzAbWerkRegistrySeed, seit U2-ADR-367 direkt aus dem
  // Modul AB_WERK_TEXTSATZ_DE), nicht mehr ueber diese Funktion.
  // Kennt KEIN Modul die Kennung - auch das ab-Werk-Modul nicht -, liefert diese Funktion null,
  // wie sie es fuer eine unbekannte Kennung schon immer tat; SICHTBAR wird daraus die Kennung
  // selbst erst an der Verbrauchsstelle (STRINGS-Proxy, vorDepotText), nicht hier - sonst wuerde
  // aus jedem bestehenden ===null-Vergleich im Kern (TEXTSATZ_FEHLSTELLEN, importKlartextFuer,
  // _dokumentUnuebersetzteStellen) eine stille Falschaussage.
  const nachSprache = _TEXTSATZ_MODUL_REGISTRY[textsatzSpracheAktiv()];
  const rechtsraum = nachSprache ? textsatzRechtsraumAktiv() : '';
  const satz = nachSprache && ((rechtsraum && nachSprache[rechtsraum]) || nachSprache['']);
  if (satz && typeof satz[kennung] === 'string') return _textsatzAufgeloest(satz[kennung], kennung, _istZusicherungsKennung(kennung));
  // Die Texte der ab Werk bekannten Bereiche bringt das Rezept mit (AB_WERK_BEREICHE_BEKANNT.texte), nicht der Satz: eine Datei
  // aus einem anderen Produkt zeigt ihre Bereiche so mit Namen. Nur wenn kein Modul die Kennung kennt.
  return _bereicheBekanntText(kennung);
}
/* Beschriftungs-Platzhalter (19.09.2026) — `{beschriftung:schluessel}` setzt beim LESEN die aktuelle Beschriftung eines ANDEREN Textes ein (in der aktiven
   Sprache), statt sie abzuschreiben. Anlass: der Rückweg-Hinweis zitierte „Schon ein Vivodepot? Datei öffnen“, der Startknopf hieß längst „Schon ein Depot? …“
   (tools/zitierte-beschriftung-pruefen.js findet die Klasse, eine Probe hält den Weg). Ein unbekannter Schlüssel bleibt SICHTBAR
   als Platzhalter stehen (kein stilles Leer); Tiefe 3, damit ein Zirkel nicht hängt.
   ZUSICHERUNGS-SÄTZE (U2-ADR-331, `geschuetzt`): in einem geschützten Satz löst der Platzhalter NUR auf einen ebenfalls geschützten Schlüssel auf. Sonst könnte
   ein Fremdmodul den Satz über die ungeschützte Beschriftung ändern, auf die er zeigt (der Platzhalter liest die ganze Registry der aktiven Sprache, auch Module).
   Ein Verweis auf einen ungeschützten Schlüssel bleibt sichtbar stehen, und eine Probe hält, dass es ihn nicht gibt. */
function _beschriftungZielText(kennung) {
  const sprache = textsatzSpracheAktiv();
  if (!sprache) return null;
  const rechtsraum = textsatzRechtsraumAktiv();
  for (const registry of [_TEXTSATZ_MODUL_REGISTRY, _TEXTSATZ_RUECKFALL_REGISTRY]) {
    const nachSprache = registry && registry[sprache];
    const satz = nachSprache && ((rechtsraum && nachSprache[rechtsraum]) || nachSprache['']);
    if (satz && typeof satz[kennung] === 'string') return satz[kennung];
  }
  return null;
}
function _beschriftungPlatzhalterAufloesen(text, tiefe, geschuetzt, maskiert) {
  if (typeof text !== 'string' || text.indexOf('{beschriftung:') < 0 || tiefe > 3) return text;
  return text.replace(/\{beschriftung:([A-Za-z0-9_]+)\}/g, (voll, schluessel) => {
    if (geschuetzt && !_istZusicherungsKennung('strings:' + schluessel + '.text')) return voll;
    // Erst das aktive Modul, dann der Rückfall (Ab-Werk-Saat): trägt ein Fremdmodul den Zielschlüssel nicht, kommt er aus dem Rückfall, wie der Satz selbst.
    const roh = _beschriftungZielText('strings:' + schluessel + '.text');
    if (typeof roh !== 'string') return voll;
    // `maskiert` (nur der äußere Satz darf HTML sein): die eingesetzte Beschriftung ist Text und wird als Text eingesetzt.
    const ziel = _beschriftungPlatzhalterAufloesen(_markePlatzhalterAufloesen(roh, 'strings:' + schluessel + '.text'), tiefe + 1, geschuetzt, false);
    return maskiert ? escapeHTML(ziel) : ziel;
  });
}
/* U2-ADR-303 (05.09.2026) — der Hinweis für den Sammelgrund `'leer'`: alle Einträge eines
   Einlass-Registers wurden verworfen, der Sammelgrund selbst sagt nicht, warum. Die echten
   Gründe stehen in `verworfene[].grund` — hier eingesammelt und angehängt, statt sie den
   Aufrufer selbst suchen zu lassen (genau die Verwechslung, die zu diesem ADR führte:
   `grund: 'leer'` gelesen, `verworfene: [{grund:'bloecke'}]` übersehen). */
function _einlassHinweisFuerLeer(verworfene) {
  if (!Array.isArray(verworfene) || !verworfene.length) return null;
  const basis = STRINGS.einlassHinweisLeer || '';
  const gruende = Array.from(new Set(verworfene.map((v) => v && v.grund).filter(Boolean)));
  return gruende.length ? (basis + ' (' + listed(gruende) + ')') : basis;
}

/* ── importKlartextFuer — die Lese-Stelle des einen verschachtelten Schluessels ──────
   A361 (20.08.2026). Der Proxy loest FLACHE Schluessel auf (`STRINGS.foo` →
   `strings:foo.text`); ein verschachtelter Wert hat dort keine Form. Statt den Proxy um einen
   zweiten Proxy zu erweitern — eine Mechanik fuer genau einen Fall — bekommt der eine Fall
   eine benannte Lese-Stelle.

   OHNE TREFFER LIEFERT SIE null, NICHT einen Ersatztext. Der eine Aufrufer hat bereits seinen
   eigenen Rueckfall (`plan.quelleLabel`), und der ist besser als alles, was hier stuende: er
   nennt die Datei, die die Buergerin gerade gewaehlt hat. */
function importKlartextFuer(formatId) {
  if (typeof formatId !== 'string' || !formatId) return null;
  return textLesen('strings:importKlartext.' + formatKennungLesen(formatId) + '.text');
}

/* Welche Schluessel der Satz fuehrt, die die Tabelle selbst nicht mehr hat. Ein Schluessel,
   der in den Satz gezogen wurde, verschwindet sonst aus `Object.keys(STRINGS)` — und die
   Tabelle waere nach dem vollstaendigen Heben leer, ohne dass ein Wert fehlte. Gemessen beim
   ersten Bau: 929 statt 930, nach dem Heben EINES Schluessels. */
function _stringsAusSatz() {
  const satz = _stringsAusSatzJeBasis();
  return satz ? satz.liste.slice() : [];
}
/* Je Sprachbasis einmal gebaut (11.12.2026): die Proxy-Fallen unten fragen für jeden Schlüssel, ob der Satz ihn führt. Baute jede
   Frage die Liste neu, kostete `Object.keys(STRINGS)` (etwa beim Suchen des Dialogtitels in _dialogSpurSchluessel) quadratisch viel,
   gemessen 1,4 s je Dialog auf einem langsamen Gerät. Gemerkt wird je Basis-Objekt und nur bis zum Ende des laufenden Schritts: die
   nächste Mikroaufgabe verwirft die Liste. Innerhalb eines Schritts (etwa eines Object.keys(STRINGS)) ändert keine Falle die Basis;
   ein anderes Basis-Objekt baut sofort neu, eine Änderung an Ort und Stelle wird im nächsten Schritt gesehen. Die Werte liest die
   get-Falle weiter jedes Mal aus dem aktiven Satz (Sprachwechsel, Einlass). Probe: tests/strings-schluessel-einmal-je-basis.test.js. */
let _STRINGS_AUS_SATZ_GEMERKT = null;
function _stringsAusSatzVerwerfenSpaeter() {
  const verwerfen = () => { _STRINGS_AUS_SATZ_GEMERKT = null; };
  if (typeof queueMicrotask === 'function') queueMicrotask(verwerfen);
  else Promise.resolve().then(verwerfen);
}
function _stringsAusSatzJeBasis() {
  let basis;
  try { basis = _sprachBasis(); } catch (e) { return null; /* Textsatz noch nicht initialisiert */ }
  if (_STRINGS_AUS_SATZ_GEMERKT && _STRINGS_AUS_SATZ_GEMERKT.basis === basis) return _STRINGS_AUS_SATZ_GEMERKT;
  const liste = [];
  for (const kennung of Object.keys(basis)) {
    if (kennung.startsWith('strings:') && kennung.endsWith('.text')) liste.push(kennung.slice('strings:'.length, -'.text'.length));
  }
  _STRINGS_AUS_SATZ_GEMERKT = { basis, liste, menge: new Set(liste) };
  _stringsAusSatzVerwerfenSpaeter();
  return _STRINGS_AUS_SATZ_GEMERKT;
}
function _stringsImSatz(schluessel) {
  const satz = _stringsAusSatzJeBasis();
  return !!satz && satz.menge.has(schluessel);
}

/* DAS ZIEL IST NICHT EINGEFROREN, und das ist erzwungen, nicht bequem: ein Proxy darf
   ueber ein NICHT-erweiterbares Ziel keine zusaetzlichen Schluessel melden — die
   Sprache verbietet es („trap returned extra keys but proxy target is non-extensible",
   gemessen am 17.08.2026). Ein Schluessel, der in den Satz gezogen ist, muss aber
   weiterhin in `Object.keys(STRINGS)` erscheinen, sonst waere die Tabelle nach dem
   vollstaendigen Heben leer, ohne dass ein Wert fehlte.

   Die Unveraenderlichkeit geht dadurch NICHT verloren, sie wandert nur eine Ebene nach
   aussen: der Proxy weist jedes Schreiben, Definieren und Loeschen zurueck. Das ist
   strenger als `Object.freeze` im sloppy mode, wo ein Schreibversuch still scheitert —
   hier wirft er. */
const STRINGS = new Proxy(_STRINGS_EINGEBAUT, {
  set(ziel, schluessel) {
    throw Object.assign(new TypeError('strings-unveraenderlich:' + String(schluessel)), { code: 'strings-unveraenderlich' });
  },
  defineProperty(ziel, schluessel) {
    throw Object.assign(new TypeError('strings-unveraenderlich:' + String(schluessel)), { code: 'strings-unveraenderlich' });
  },
  deleteProperty(ziel, schluessel) {
    throw Object.assign(new TypeError('strings-unveraenderlich:' + String(schluessel)), { code: 'strings-unveraenderlich' });
  },
  get(ziel, schluessel) {
    // U2-ADR-363: ziel (_STRINGS_EINGEBAUT) traegt seit Zug 2 keine Werte mehr (s. dort) - der
    // Rueckfall fuer eine bekannte, aber vom aktiven Modul nicht getragene Kennung ist die
    // Kennung selbst. Eine fehlende Uebersetzung soll auffallen, nicht heimlich Deutsch/
    // Englisch zeigen.
    //
    // FUND (07.09.2026, volle Suite): dieser Rueckfall gilt NUR, wenn die
    // Kennung ueberhaupt existiert (AB_WERK_TEXTSATZ_DE fuehrt sie) — sonst bricht das im ganzen
    // Kern verbreitete Muster `STRINGS[x] || ersatzwert`: eine erfundene/geloeschte/undefined
    // Kennung lieferte VOR Zug 2 `undefined` (echter JS-Wert, macht `||` greifen), lieferte nach
    // dem ersten Bau dieses Zugs aber die REKONSTRUIERTE (erfundene) Kennung — ein truthy
    // String, der den `||`-Ersatzwert des Aufrufers stillschweigend unterdrueckt. Gemessen an
    // einer echten Stelle: `STRINGS[art] || STRINGS.keinOffenesDepotFehlerUnbekannt` zeigte
    // `strings:undefined.text` statt der echten Fehlermeldung.
    if (typeof schluessel === 'string') {
      try {
        const aus = textLesen('strings:' + schluessel + '.text');
        if (aus !== null) return _textsatzZusicherungMitHerkunft('strings:' + schluessel + '.text', aus);
        if (typeof _sprachBasis()['strings:' + schluessel + '.text'] === 'string') {
          return _textsatzRueckfall('strings:' + schluessel + '.text');
        }
      } catch (e) { /* Textsatz noch nicht initialisiert */ }
    }
    return ziel[schluessel];
  },
  has(ziel, schluessel) {
    return schluessel in ziel || _stringsImSatz(schluessel);
  },
  ownKeys(ziel) {
    const eigen = Reflect.ownKeys(ziel);
    const schon = new Set(eigen);
    for (const k of _stringsAusSatz()) if (!schon.has(k)) eigen.push(k);
    return eigen;
  },
  getOwnPropertyDescriptor(ziel, schluessel) {
    const eigen = Reflect.getOwnPropertyDescriptor(ziel, schluessel);
    if (eigen) return eigen;
    if (typeof schluessel === 'string' && _stringsImSatz(schluessel)) {
      return { value: textLesen('strings:' + schluessel + '.text'),
        writable: false, enumerable: true, configurable: true };
    }
    return undefined;
  },
});

/* ── VOR-DEPOT-SPRACHSCHALTER („Bürgersatz englisch andocken", Strang 4,
   27.08.2026 — U2-ADR-363, Zug 2, 07.09.2026: PRE_DEPOT_EN entfernt) ──────────────────────
   BEFUND (Produktentscheidung, gegengeprüft): der Textsatz-Modul-Mechanismus lebt IM Depot
   (data.textsatzModule, gefüllt erst nach _textsatzModuleAusDepotAnmelden beim Laden EINES
   Depots) — renderWelcome()/renderCryptoOverlay() laufen aber, BEVOR irgendein Depot
   existiert. Wer die Willkommens-/Datei-öffnen-Seite selbst nicht lesen kann, erreicht darum
   nie die Stelle, an der ein Sprachmodul überhaupt wirken könnte.

   BEWUSST KEIN localStorage: derselbe Verzicht wie bei Kontrast/Nachtmodus (toggleHtmlKlasse).
   Ein Neustart der Seite setzt diesen Schalter auf den Standard zurück.

   U2-ADR-363 KORRIGIERT DIE EIGENE BEGRUENDUNG DIESES BLOCKS: bis heute war PRE_DEPOT_EN ein
   NATIVES Objekt-Literal, an vorDepotText vorbei am Textsatz-Modul-Mechanismus — exakt dieselbe
   Bauart wie der jetzt entfernte AB_WERK_TEXTSATZ_DE-Rueckfall in textLesen, nur fuer Englisch
   statt Deutsch. Ersetzt durch ein echtes, geprueftes Sprachmodul (zunaechst eine Konstante im Kern, seit U2-ADR-428 die Region
   AB_WERK_SPRACHANGEBOT_QUELLEN, vom Rezept befuellt), ab Werk in _TEXTSATZ_MODUL_REGISTRY gesaet.

   FUND (07.09.2026, volle Suite): eine ERSTE Fassung dieses Umbaus vereinigte
   `_vorDepotSprache` (den manuellen Schalter) und `_vorDepotSpracheAktiv` (die Sprache eines
   ECHTEN, vor dem Depot geladenen Moduls) zu EINER Variable. Das zerstoert genau den Fall, den
   U2-ADR-260 selbst als "dritten Sprachfall" haelt: ein Depot mit einem echten ungarischen
   Vor-Depot-Modul, EINMAL auf Englisch geschaltet und wieder zurueck, landete nicht wieder bei
   Ungarisch, sondern beim eingebauten Deutsch — der Schalter hatte den echten Modul-Zustand
   ueberschrieben statt ihn nur zu UeBERLAGERN. Die zwei Variablen bleiben darum GETRENNT, genau
   wie vor diesem Zug — nur dass die 'en'-Stellung des Schalters jetzt _TEXTSATZ_MODUL_REGISTRY['en']
   liest (das Ab-Werk-Vordepot-Modul oder ein bereits geladenes echtes EN-Modul), statt das
   native PRE_DEPOT_EN. */
let _vorDepotSprache = TEXTSATZ_SPRACHE_EINGEBAUT;   // reiner Laufzeit-Zustand, kein localStorage (s. Kommentar oben)
