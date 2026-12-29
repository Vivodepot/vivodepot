
/* U2-ADR-182 Task 4 — schließt die Lücke aus dem ADR-Kontext: brandingModulPruefen validiert
   farbePrimaer/farbeSekundaer/schriftart, aber bislang wendet niemand die Werte an. EIN
   Anwendungsort für BEIDE Fälle (Vor-Depot UND normal ins Depot eingelassenes Branding-Modul,
   s. verdrahteEinstellungen) — kein zweiter für den Vor-Depot-Fall.
   `brandingAnwenden(null, root)`/ohne Werte ist der RESET-Weg: räumt zuvor gesetzte Werte weg,
   statt nur keine neuen zu setzen — sonst bliebe beim Depot-Wechsel (z. B. privates deutsches +
   Pro-ungarisches Depot auf demselben Gerät) das Branding der vorigen Institution stehen und
   blutete ins nächste Depot durch (28.08.2026; s. Aufruf in
   _depotSpeicherZuruecksetzen weiter unten).
   CSS-Variablennamen bewusst NEU (--vd-branding-*), nicht --akzent/--vm-* wiederverwendet — die
   bestehenden Tokens sind an Sub-Depot-/Tag-Nacht-Logik gebunden (s. setzeSubDepotAkzent), eine
   Vermischung wäre ein zweiter, verdeckter Bedeutungsträger für dieselbe Variable. */
const _VD_BRANDING_CSS_EIGENSCHAFTEN = Object.freeze({
  farbePrimaer: '--vd-branding-primaer',
  farbeSekundaer: '--vd-branding-sekundaer',
  schriftart: '--vd-branding-schriftart',
});
function brandingAnwenden(branding, root) {
  const r = root || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!r || !r.style) return;
  try {
    const b = (branding && typeof branding === 'object') ? branding : {};
    for (const [feld, eigenschaft] of Object.entries(_VD_BRANDING_CSS_EIGENSCHAFTEN)) {
      // Die Schrift als Stapel, der auf sans-serif endet; ohne Datei (auch ein früher gespeichertes Modul) gar nicht.
      const wert = feld === 'schriftart' ? _brandingSchriftStapel(b[feld], _brandingSchriftEb()) : b[feld];
      if (typeof wert === 'string' && wert) r.style.setProperty(eigenschaft, wert);
      else if (typeof r.style.removeProperty === 'function') r.style.removeProperty(eigenschaft);
    }
  } catch (e) { /* defensiv */ }
}

/* U2-ADR-384 (08.09.2026) — Vivodepots eigene Marke wird Ab-Werk-Saat, wie
   Sprache (U2-ADR-367, AB_WERK_TEXTSATZ_DE) und Rechtsraum: „Konfektionieren ist nicht
   Einlassen." Vivodepot backt seine eigene Marke beim BAUEN ein, ohne Signatur; der signierte
   Einlassweg (EINLASS_REGISTER, `nurGeprueft: true`, s. dort) bleibt für FREMDE Module, die
   eine Bürgerin hinzufügt — UNANGETASTET, diese Saat läuft nie durch `modulEinlassen`.

   OHNE SIGNATUR HEISST NICHT UNGEPRÜFT: `brandingModulPruefen` läuft — dieselbe Funktion wie
   für ein fremdes Modul, kein Geruest-Zwilling nötig (anders als bei Sprache/'de':
   `brandingModulPruefen` kennt gar keine reservierte `herkunft`, die Vivodepots eigenen Wert
   ausschlösse — geprüft, nicht angenommen). Ein strukturell kaputtes Ab-Werk-Branding wird
   abgelehnt, nicht angewandt: `_AB_WERK_BRANDING` ist dann `null`, und `_markeName`/`_markeDomain` liefern
   einen leeren Text — s. Rot-Beweis in tests/u2-adr-384-branding-ab-werk-saat.test.js.

   MUSS NACH `brandingModulPruefen` STEHEN: die Prüfung braucht `BRANDING_MODUL_SCHLUESSEL`/
   `_BRANDING_HEX_MUSTER`/… — Konstanten, die erst mit `brandingModulPruefen` selbst
   initialisiert sind. Ein Aufruf von hier aus VOR jener Stelle bräche in der zeitlichen
   Lücke (TDZ), nicht am Inhalt — `_markeName`/`_markeDomain` (weiter oben) lesen
   `_AB_WERK_BRANDING` trotzdem gefahrlos: als Funktionskörper zählt das erst beim
   tatsächlichen AUFRUF, nicht bei der Definition, und der liegt immer nach dem vollständigen
   Laden des Skripts.

   DIE WERTE STEHEN NICHT IM KERN (22.12.2026, Entscheidung 19.12.2026 „Alles raus aus dem Kern“): die Marke kommt
   aus dem Marken-Modul, das jedes Rezept in AB_WERK_BRANDING_PRODUKT setzt. Im Kern ohne Rezept gibt es keine
   Marke, keinen Rückfall. Probe: tests/kern-raus-marke.test.js. */
function _abWerkBrandingErmitteln(modul) {
  try {
    const geprueft = brandingModulPruefen(modul);
    return geprueft.gueltig ? geprueft.branding : null;
  } catch (e) { return null; }
}
/* „Zwei ungebaute Achsen" (10.09.2026) — wörtlicher Spiegel von AB_WERK_SPRACHE_PRODUKT (s. dort): die EINE Stelle der
   Marke ab Werk, für die eigene Marke wie für einen Partner. Der Backschritt ersetzt beim Bauen ausschließlich den Text
   zwischen den Markern (AB_WERK_REGIONEN, modulTyp:'branding'). */
/* AB_WERK_BRANDING_PRODUKT:BEGIN */
const AB_WERK_BRANDING_PRODUKT = null;
/* AB_WERK_BRANDING_PRODUKT:END */
const _AB_WERK_BRANDING = _abWerkBrandingErmitteln(AB_WERK_BRANDING_PRODUKT);
/* White Label ab Werk (05.10.2026, U2-ADR-297-Nachtrag) — die Ab-Werk-Saat ist für ein PARTNER-Branding der dritte
   Transportweg von Fall 2 (U2-ADR-400): Logo, Kopfzeilenfarbe und Palette gehören dem Partner, nicht nur Name und Domain.
   Liest AUSSCHLIESSLICH die Bau-Region `AB_WERK_BRANDING_PRODUKT` (der Konfektionierer füllt sie, nie eine Datei, nie ein
   Einlass); `herkunft` wird nur an DIESEM Regionswert geprüft. Geprüft ist das Branding schon: `_AB_WERK_BRANDING` ist das
   Ergebnis von `brandingModulPruefen` über genau diese Region. Die eigene Vivodepot-Marke (herkunft 'vivodepot', auch in
   der Region) liefert null — sie bleibt ungefärbt wie in U2-ADR-297 entschieden.
   Probe: tests/white-label-ab-werk-partner.test.js. */
function _abWerkPartnerBranding() {
  if (!AB_WERK_BRANDING_PRODUKT || typeof AB_WERK_BRANDING_PRODUKT !== 'object' || !_AB_WERK_BRANDING) return null;
  return (AB_WERK_BRANDING_PRODUKT.herkunft !== 'vivodepot') ? _AB_WERK_BRANDING : null;
}
/* Das Modell einer vertrauenswürdigen Fall-2-Quelle (Bau-Region oder signiertes Bündel, s. _BRANDING_MODELLE): nur
   'white-label' wählt B, alles andere — fehlend, unbekannt — bleibt A, die vorsichtige Vorgabe. */
function _brandingModellAus(roh) {
  return (roh && typeof roh === 'object' && roh.modell === 'white-label') ? 'white-label' : 'branding';
}

/* „White Label bis ins PDF" (10.09.2026) — U2-ADR-297-Nachtrag,
   FEHLER AN EINER ENTSCHIEDENEN SACHE, nicht Entwurfslücke: `brandingAnwenden`/
   `_markeAnzeigeAnwenden`/`_brandingProduktTopbarAnwenden` erhielten an allen drei Aufrufstellen
   NUR das echte, angedockte `data.brandingModule`/`ziel.brandingModule` — nie `_AB_WERK_BRANDING`.
   Für Fall 1 (Beitrag innerhalb eines bestehenden Bürgerdepots) ist das richtig: ein Depot ohne
   eigenes Branding-Modul zeigt Vivodepots eigene Marke, `_AB_WERK_BRANDING` löst dort ohnehin auf
   dieselbe auf. Für Fall 2 (White Label, KONFEKTIONIERT über AB_WERK_BRANDING_PRODUKT) ist es
   falsch: das ganze PRODUKT ist die Marke des Partners, nicht nur ihr Textsatz-Platzhalter — der
   Rückfall MUSS `_AB_WERK_BRANDING` sein, nicht `null`, sonst bleibt die Kopfzeile/das CSS auf dem
   nativen Vivodepot-Look stehen, während `_markeName()`/`{marke}` längst den Partner nennen.
   EIN Helfer, drei Aufrufstellen (Vor-Depot-Weg :25125, Depot-Reset :32428, In-Depot-Andockweg
   Fall 1 :38855) — derselbe Rückfall überall, kein zweiter Ort mit eigener Logik. */
function _letztesBrandingOderAbWerk(liste) {
  if (Array.isArray(liste) && liste.length) return liste[liste.length - 1];
  return _AB_WERK_BRANDING || null;
}

/* „Branding anschließen" (07.09.2026) — gemessen (Fund 1): `name`/`logo` wurden
   von `brandingModulPruefen` geprüft, aber nie gelesen — der Tab-Titel und die Topbar-Wortmarke
   standen als Literal im Kern, ein fremder Anbieter konnte sein Produkt nicht branden. Diese
   Funktion schließt genau diese zwei Stellen an, wörtliches Vorbild `brandingAnwenden` oben:
   dieselbe Reset-Disziplin (`branding` fehlt/leer → nativer Zustand, kein Rest der letzten
   Institution). `.logo-wort` behält seine zweifarbige VIVO/DEPOT-Form nur für den nativen
   Namen — ein fremder Name hat keine bekannte Zweiteilung, darum EIN Textknoten, kein
   `innerHTML` mit fremdem Inhalt (`.textContent`, keine Injektion möglich). */
function _markeAnzeigeAnwenden(branding, root) {
  try {
    /* „White Label bis ins PDF" (10.09.2026) — FUND, seit AB_WERK_BRANDING_PRODUKT
       existiert („Zwei ungebaute Achsen", selber Tag): `nativerName` war zugleich (a) der
       Rückfall-NAME ohne Depot-Modul und (b) der Auslöser für die zweifarbige VIVO/DEPOT-Grafik.
       Beide Fragen fielen zusammen, SOLANGE `_AB_WERK_BRANDING` immer Vivodepots eigener Wert
       war — mit einem konfektionierten Branding-Produkt sind es zwei verschiedene Fragen: der
       Rückfall-Name eines Branding-Produkts IST der Partnername (richtig), aber „ist das die
       ZWEIFARBIGE VIVODEPOT-GRAFIK" darf sich NICHT mehr am Rückfall messen, sonst zeigt jedes
       Produkt ohne eigenes Depot-Modul die VIVO/DEPOT-Grafik für SEINEN Partnernamen — genau der
       Fund aus dem Bericht zwei-ungebaute-achsen-2026-09-10.md. `istEingebauteMarke` fragt darum
       gegen die Marke der Urheberin (HERKUNFTSORT_ANGABEN, nicht `_AB_WERK_BRANDING`: das ist in einem
       Partnerprodukt die Marke des Partners). Ohne Marken-Modul ist der Rückfall-Name leer (22.12.2026). */
    const rueckfallName = (_AB_WERK_BRANDING && _AB_WERK_BRANDING.name) || '';
    const istEingebauteMarke = HERKUNFTSORT_ANGABEN.urheberin.marke;
    const name = (branding && typeof branding.name === 'string' && branding.name.trim())
      ? branding.name.trim() : rueckfallName;
    if (typeof document !== 'undefined') {
      document.title = (name ? name + ' · ' : '') + fassungAnzeige();
      /* „White Label bis ins PDF" (10.09.2026) — Reichweite: die zwei statischen
         <meta>-Tags im <head> (Homescreen-/App-Umschalter-Name auf iOS/Android) werden NIE von
         JS neu gerendert, anders als `document.title` — ohne diese zwei Zeilen bliebe „Vivodepot"
         auf dem Homescreen-Symbol stehen, selbst wenn Titel/Topbar/PDF längst den Partner zeigen. */
      const metaTitel = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (metaTitel) metaTitel.setAttribute('content', name);
      const metaAppName = document.querySelector('meta[name="application-name"]');
      if (metaAppName) metaAppName.setAttribute('content', name);
    }
    const r = root || (typeof document !== 'undefined' ? document.documentElement : null);
    const wortEl = (r && typeof r.querySelector === 'function') ? r.querySelector('.logo-wort') : null;
    if (!wortEl) return;
    if (WORTMARKE && name === istEingebauteMarke) {
      wortEl.innerHTML = _wortmarkeHTML('');
    } else {
      wortEl.textContent = name;
    }
  } catch (e) { /* defensiv, gleiche Kategorie wie brandingAnwenden */ }
}

/* C3 (07.09.2026) — der Kanal für die Erscheinungs-Achse, NUR die Achse ohne
   Zurechnung (Konzept Abschnitt IX: "Erscheinung … keine Zurechnung … keine Signaturhürde").
   Bewusst NICHT dieselben `--vd-branding-*`-Variablen: dieselbe Vermischungs-Gefahr wie im
   Kommentar an brandingAnwenden oben — eine Erscheinungs-Änderung ist keine Behauptung über
   die Herkunft der Anwendung, eine gemeinsame Variable würde die beiden Aussagen verwischen.

   FÜNF ROLLEN, keine der bestehenden Skalen-Stufen (`--fs-xs` … `--fs-logo`) — gemessen vor
   dem Bau: Label/Gruppe/Abschnitt teilten sich `--fs-sm`, Wert/Titel teilten sich `--fs-base`.
   Ein Erscheinungs-Modul, das NUR "Abschnitt" ändern will, träfe sonst zwei weitere Rollen mit.

   ZUG 1 ÖFFNETE NUR DEN KANAL (07.09.2026) — dieser Kommentar stammt aus der Bau-Phase
   VOR dem Einlassweg und war seit C3 Zug 2 (unten, EINLASS_REGISTER-Eintrag „erscheinung") nicht
   mehr wahr: `erscheinungAnwenden` ist seither über `_moduleEinlassWirken`/
   `_depotSpeicherZuruecksetzen` VERDRAHTET UND GEPRÜFT (`tests/c3-zug2-erscheinung-
   einlassweg.test.js` misst die reale CSS-Wirkung nach echtem Einlass, nicht nur die Struktur).
   U2-ADR-388 (08.09.2026): der Kanal trägt heute kein Ab-Werk-Artefakt für Vivodepots eigene
   fünf Rollen — bewusst, nicht aus Versäumnis: der Ab-Werk-Zustand ist die CSS-Kaskaden-
   Beziehung „Rolle erbt von der Basis-Skala" (`--fs-role-label: var(--fs-sm)` u. a., s. u.),
   kein eigenständiger Wert, der sich verlustfrei in ein Modul einfrieren ließe — anders als
   Branding-Farben (Marken-Modul), die absolute Werte sind. */
const _VD_ERSCHEINUNG_FS_CSS_EIGENSCHAFTEN = Object.freeze({
  label: '--fs-role-label',
  wert: '--fs-role-wert',
  gruppe: '--fs-role-gruppe',
  abschnitt: '--fs-role-abschnitt',
  titel: '--fs-role-titel',
});
function erscheinungAnwenden(erscheinung, root) {
  const r = root || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!r || !r.style) return;
  try {
    const e = (erscheinung && typeof erscheinung === 'object') ? erscheinung : {};
    /* Am Anwendeort noch einmal geprüft (U2-ADR-473 W2): der Wert kommt aus der Depot-Datei, die sich von Hand ändern lässt, und
       der Weg ist unsigniert. Jede Rolle geht einzeln durch den Prüfer des Einlasses — Form und Mindestschrift, keine zweite Regel. */
    const zulaessig = (feld, w) => { const g = erscheinungModulPruefen({ moduleVersion: 1, [feld]: w }); return g.gueltig && !g.verworfene.length; };
    for (const [feld, eigenschaft] of Object.entries(_VD_ERSCHEINUNG_FS_CSS_EIGENSCHAFTEN)) {
      if (typeof e[feld] === 'string' && e[feld] && zulaessig(feld, e[feld])) r.style.setProperty(eigenschaft, e[feld]);
      else if (typeof r.style.removeProperty === 'function') r.style.removeProperty(eigenschaft);
    }
  } catch (e) { /* defensiv */ }
}

/* C3 Zug 2 (07.09.2026) — der Einlassweg für ein Erscheinungs-Modul, zwölftes
   Register in EINLASS_REGISTER. Wörtlicher Spiegel von brandingModulPruefen (U2-ADR-182 Task 4,
   sechstes Register) — dieselbe Bauform, nicht neu erfunden: geschlossene Feld-Erlaubnisliste,
   unbekannte Schlüssel benannt verworfen, jeder Wert einzeln formatgeprüft, optional (jedes
   Feld für sich reicht).

   RIEGEL-MATRIX gegen die Marke-Achse (07.09.2026 — gehört HIERHIN, nicht nur in
   den ADR-Text, sonst liest der nächste "ungeprüft" als "ungeschützt"):

     BLEIBT, weil generisch (gilt für jedes der zwölf Register in modulEinlassen, unabhängig
     von nurGeprueft): Größe/Tiefe (_modulGroesseTiefePruefen, VOR jeder typ-Prüfung),
     Typ-Namensraum (_einlassRegisterFuer, unbekannter modulTyp → benannt verworfen),
     appVersion-Kompatibilität, erzwungene Gruppe (ungeprueft/anbieterIdGeprueft/beleg werden
     IMMER auf die sicheren Werte zurückgesetzt, ein Modul kann sich nie selbst als geprüft
     ausgeben — s. Kommentar an `markiert` in modulEinlassen).

     BLEIBT, hier unten gebaut: die geschlossene Feld-Erlaubnisliste
     (_ERSCHEINUNG_MODUL_SCHLUESSEL) plus Format-Prüfung jedes Werts
     (erscheinungModulPruefen). OHNE SIGNATUR IST SIE DER EINZIGE VERBLEIBENDE RIEGEL — kein
     Zertifikat prüft hier mit, also trägt die Erlaubnisliste allein die ganze Last, ein
     beliebiges JSON-Objekt könnte sonst beliebige Schlüssel/Werte einschleusen.

     FÄLLT WEG: nurGeprueft. Konzept Abschnitt IX ("Erscheinung … keine Zurechnung … keine
     Signaturhürde") UND Bauvorlage (07.09.2026: "ungeprüft reicht") sagen es beide ausdrücklich — anders als bei branding
     bleibt der unsignierte Weg für `erscheinung` offen, s. Rot-Beweis/Gegenprobe in
     tests/c3-zug2-erscheinung-einlassweg.test.js.

   DER STRUKTURELLE RIEGEL GEGEN EIN BÖSARTIGES MODUL (pruefmodul-boesartig-Angriffsklasse:
   `.klartext-warn { display:none }` + Deckfläche über `herkunft-marke`) — NICHT zusätzlich
   geprüft, sondern durch die Bauform ausgeschlossen: erscheinungAnwenden() (oben) nimmt NIE
   rohes CSS und NIE einen Selektor entgegen, nur benannte `setProperty()`-Aufrufe auf genau
   fünf Custom Properties (_VD_ERSCHEINUNG_FS_CSS_EIGENSCHAFTEN). Ein Erscheinungs-Modul hat
   darum GAR KEINEN Kanal, der eine der vier reservierten Zustandsklassen erreichen könnte —
   dieselbe Bauform wie bei brandingAnwenden, kein neuer Angriffsweg. Als Regressionsprobe
   festgehalten (nicht nur behauptet), s. tests/c3-zug2-erscheinung-einlassweg.test.js
   [Struktur-Riegel].

   KENNUNG/KOLLISION — Entscheidung, 07.09.2026, MIT VORBEHALT: (der zuständige
   Design-Strang) war zum Zeitpunkt der Entscheidung nicht mehr erreichbar (Sitzung beendet) —
   diese Entscheidung fiel darum OHNE ihn und ist revidierbar, wenn man sie anders
   sieht. Mit `herkunft`, wie bei branding (nicht singulär/global): "keine Zurechnung" heißt,
   die Erscheinung behauptet nichts über den Absender (keine Signatur nötig) — es heißt nicht,
   dass niemand sie mitbringt. Konkreter Fall: liefert eine Institution ein White-Label-Produkt
   aus, bringt sie Marke UND Erscheinung mit; ohne `herkunft` könnte man beim Wechsel nicht
   sagen, wessen Anordnung gilt, und der Fassungsvergleich (_einbettenMitFassung) hätte nichts,
   woran er vergleicht. */
const _ERSCHEINUNG_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'label', 'wert',
  'gruppe', 'abschnitt', 'titel', 'herkunft', 'appVersion', 'ungeprueft', 'eingelassenAm',
  'anbieterId', 'anbieterIdGeprueft']);
// Sicheres CSS-Längenmaß: Ziffern, optionaler Dezimalpunkt, eine der drei Einheiten, die die
// fünf Rollen-Token heute selbst benutzen (px/rem/em, s. --fs-*-Skala) — kein "calc()", kein
// "!important", kein zweiter Wert, keine Möglichkeit, mehr als EINEN Custom-Property-Wert zu
// schreiben. setProperty() selbst kann syntaktisch nicht aus der Eigenschaft ausbrechen (anders
// als String-Konkatenation in ein <style>-Tag) — dieses Muster ist Verteidigung in der Tiefe,
// nicht die einzige Schranke.
const _ERSCHEINUNG_FS_MUSTER = /^\d+(\.\d+)?(px|rem|em)$/;
function erscheinungModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', erscheinung: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (_ERSCHEINUNG_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) {
    return { gueltig: false, grund: 'moduleVersion', erscheinung: null, verworfene };
  }
  const erscheinung = {};
  for (const feld of ['label', 'wert', 'gruppe', 'abschnitt', 'titel']) {
    const wert = modul[feld];
    if (wert == null) { erscheinung[feld] = null; continue; }
    // Mindestschrift (Befund ERSCHEINUNG-MINDESTSCHRIFT-UNSIGNIERT, 18.10.2026): dieselbe Untergrenze wie für jede --fs-*-Größe eines
    // Erscheinungsbilds (ERSCHEINUNGSBILD_REGELN.schriftMindestPx, U2-ADR-473: „Mindestgrößen: Schrift 10 px …“). em wird wie rem mit
    // 16 px gerechnet (dieselbe Regel „16 px je rem“) — sonst unterliefe ein kleiner em-Wert die Grenze.
    const px = (typeof wert === 'string' && _ERSCHEINUNG_FS_MUSTER.test(wert)) ? _ebPx(wert.replace(/(\d)em$/, '$1rem')) : null;
    // Die Rolle „wert“ (.feld-wert) ist der Fließtext der Anwendung: dort gilt die Fließtext-Grenze (mindestPx --fs-base, „Fließtext 14 px“).
    const grenze = feld === 'wert' ? (ERSCHEINUNGSBILD_REGELN.mindestPx || {})['--fs-base'] : ERSCHEINUNGSBILD_REGELN.schriftMindestPx;
    if (px !== null && px >= grenze) {
      erscheinung[feld] = wert;
    } else if (px !== null) {
      erscheinung[feld] = null;
      verworfene.push({ schluessel: feld, grund: 'mindestgroesse' });
    } else {
      erscheinung[feld] = null;
      verworfene.push({ schluessel: feld, grund: 'ungueltiges-laengenmass' });
    }
  }
  if (Object.values(erscheinung).every((w) => w == null)) {
    return { gueltig: false, grund: 'nichts-gueltiges-gesetzt', erscheinung: null, verworfene };
  }
  return { gueltig: true, grund: null, erscheinung, verworfene };
}
function erscheinungModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.herkunft === neu.herkunft);
}

/* KI-Andockpunkt (U2-ADR-516, 29.10.2026; entschieden 04.09.2026 „KI-Andockpunkt rein", Form 29.10.2026 „a“:
   eigene Modulart). Das Register trägt einen VERWEIS auf eine lokale Modelldatei, sonst nichts —
   keine Modell-Bytes, keine Adresse, keinen Code. Beim Einlass wird nie eine Datei gelesen;
   `modellHash` wird erst beim späteren Andocken gegen eine Datei geprüft, die die Person selbst
   wählt (nicht Teil dieses Registers). Strenger als die übrigen Register: ein unbekannter
   Schlüssel wird nicht nur benannt, er weist den Verweis ab — ein ungenutztes Feld wie
   `downloadUrl` sähe kein Code-Scan, bis es jemand abruft (Beschluss 04.09., „Braucht es einen
   eigenen Wächter?“). Die Feldliste ist darum gepinnt: tests/ki-andockpunkt-einlass.test.js.
   Vom Autor kommen nur `modulTyp` bis `herkunft` (mit `kaufbelegPflicht`, K1b Schritt 1b: signiert, nie Meta); die übrigen Felder sind `_EINLASS_META_FELDER` (plus `appVersion`),
   die der Einlass setzt — nur signiert (`nurGeprueft`), darum überschreibt die Signaturprüfung `pruefstufe` und
   `anbieterId` jedes Mal (VD Krypto, 29.10.2026). `modellHash` ist nie ein Meta-Feld: er steht in den signierten
   Bytes und geht in den Fingerabdruck ein. Form nach U2-ADR-486 Punkt 7: `sha256:` und 64 Hex-Zeichen; eine andere
   Kennung (auch ein späteres `sha384:`) wird benannt verworfen, bis ein neues Wort sie zulässt. */
const _LOKALES_MODELL_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'id', 'label', 'sprache', 'modellHash', 'kaufbelegPflicht',
  'herkunft', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft', 'pruefstufe', 'beleg', 'abWerk', 'kaufKennung']);
const _LOKALES_MODELL_ID_MUSTER = /^[a-z][a-z0-9-]{0,63}$/;
const _LOKALES_MODELL_HASH_MUSTER = /^sha256:[0-9a-f]{64}$/;
const _LOKALES_MODELL_LABEL_MAX = 120;
function lokalesModellModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object' || Array.isArray(modul)) return { gueltig: false, grund: 'kein-objekt', verworfene };
  for (const k of Object.keys(modul)) {
    if (_LOKALES_MODELL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  if (verworfene.length) return { gueltig: false, grund: 'unbekannter-schluessel', verworfene };
  if (!Number.isInteger(modul.moduleVersion) || modul.moduleVersion < 1) return { gueltig: false, grund: 'moduleVersion', verworfene };
  if (typeof modul.id !== 'string' || !_LOKALES_MODELL_ID_MUSTER.test(modul.id)) return { gueltig: false, grund: 'id', verworfene };
  if (typeof modul.label !== 'string' || !modul.label.trim() || modul.label.length > _LOKALES_MODELL_LABEL_MAX) return { gueltig: false, grund: 'label', verworfene };
  if (typeof modul.modellHash !== 'string' || !_LOKALES_MODELL_HASH_MUSTER.test(modul.modellHash)) return { gueltig: false, grund: 'modellHash', verworfene };
  const sprGrund = _modulSpracheGrund(modul);
  if (sprGrund === 'sprache') return { gueltig: false, grund: 'sprache', verworfene };
  if (sprGrund) return { gueltig: false, grund: 'sprache-form', verworfene };
  return { gueltig: true, grund: null, verworfene };
}
function lokalesModellModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.id === neu.id);
}
/* Sichtbar, nicht ausführbar (U2-ADR-516 Punkt 4): je gültigem, gewähltem Verweis eine Zeile für die Einstellungen.
   Die Prüfstufe kommt allein aus modulBelegGeprueft, nie aus einem Feld der Datei; `herkunft` ist reiner Text des
   Verweises und wird nur als solcher genannt. Hier wird keine Datei gelesen und nichts gestartet. */
function lokaleModelleUebersicht(ziel) {
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  const raus = [];
  if (!d || !Array.isArray(d.lokaleModelle)) return raus;
  for (const m of d.lokaleModelle) {
    if (!m || typeof m !== 'object' || _depotModulNichtGewaehlt('lokaleModelle', m)) continue;
    let g = null;
    try { g = lokalesModellModulPruefen(m); } catch (e) { g = null; }
    if (!g || !g.gueltig) continue;
    const beleg = modulBelegGeprueft(m);
    const angabe = m.herkunft;
    raus.push({ id: m.id, name: _modulAnzeigeName('lokalesModell', m), stufe: beleg ? beleg.stufe : null, herausgeberName: beleg ? (beleg.herausgeberName || null) : null,
      angabe: (typeof angabe === 'string' && angabe.trim()) ? angabe.trim() : null });
  }
  return raus;
}

/* Gegenstelle (Nachtrag zu U2-ADR-512, „An eine Stelle senden“, 29.11.2026). Eine Stelle, die FHIR-Dokumente annimmt, ist ein
   Modul, nie eine Adresse im Kern: Name, Basis (https), Anmeldung (SMART Backend Services), Registrierungspfad, Scope, Transport
   (IHE MHD ITI-105) und die Dokumentarten. Jede Dokumentart bringt das Modul selbst mit: Code, Anzeige und die Profile, an denen ein
   FHIR-Dokument der Art erkannt wird (Wort der Abstimmung 13.12.2026: kein Inhalt im Kern); Kern und Brücke prüfen nur die Form. Hinaus geht
   ein Dokument nur, wenn es ein FHIR-Dokument ist, ein Profil der Art trägt und die Person bestätigt. Nur signiert (`nurGeprueft`), weil an diese Adresse ein lesbares
   Gesundheitsdokument geht. Wie beim KI-Andockpunkt weist ein unbekannter Schlüssel ab. Dieselben Regeln prüft die Austausch-Brücke
   noch einmal; dass beide dieselben Module annehmen und abweisen, hält eine Gleichlauf-Probe. Gesendet wird nur über die Brücke (austauschSenden), der Kern bleibt ohne Netz. */
// kaufbelegPflicht kommt signiert vom Autor, kaufKennung setzt der Einlass (K1b, wie beim lokalen Modell); beide gehen nie an die Brücke.
const _GEGENSTELLE_SCHLUESSEL = Object.freeze(['modulTyp', 'moduleVersion', 'id', 'name', 'basis', 'anmeldung', 'registrierung', 'scope',
  'transport', 'dokumentarten', 'kaufbelegPflicht', 'herkunft', 'sprache', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft', 'pruefstufe', 'beleg', 'abWerk', 'kaufKennung']);
/* Die Felder, die an die Brücke gehen: genau die des Autors, ohne Herkunft, Sprache und die Marken des Einlasses (tief kopiert,
   _gegenstelleAuftragsStelle). */
const GEGENSTELLE_AUFTRAG_FELDER = Object.freeze(['modulTyp', 'moduleVersion', 'id', 'name', 'basis', 'anmeldung', 'registrierung', 'scope', 'transport', 'dokumentarten']);
/* Which ways of signing in, ways of sending and permissions a remote station may name: the row `remote-station` of format-angaben, always the one of the
   build. Without the row no station is let in. */
function _remoteStationKnows(kind, name) { const list = _eigenerWert(formatAngaben('remote-station'), kind); return Array.isArray(list) && typeof name === 'string' && list.includes(name); }
/* Der Trenner der Scopes nach RFC 6749 Abschnitt 3.3: genau ein Leerzeichen, kein Name. */
const GEGENSTELLE_SCOPE_TRENNER = ' ';
/* Die Form einer Dokumentart im Modul: genau code, anzeige, profile. code in der Form eines Dokumentart-Codes (Ziffern, Strich, Prüfziffer), anzeige ein kurzer Text,
   profile die kanonischen Adressen der StructureDefinition, an denen das Dokument erkannt wird. Dieselbe Form prüft die Brücke
   (artenPruefen in share/austausch/gegenstelle.js). */
const GEGENSTELLE_ART_FELDER = Object.freeze(['anzeige', 'code', 'profile']);
const GEGENSTELLE_ARTEN_MAX = 16;
const GEGENSTELLE_PROFILE_MAX = 8;
function _gegenstelleProfilForm(p) {
  return typeof p === 'string' && p.length <= 300 && /^https?:\/\/[^\s|"'<>\\]+$/.test(p) && p.indexOf('/StructureDefinition/') > 0;
}
function _gegenstelleArtenPruefen(arten) {
  if (!Array.isArray(arten) || !arten.length || arten.length > GEGENSTELLE_ARTEN_MAX) return false;
  const codes = [];
  for (const a of arten) {
    if (!a || typeof a !== 'object' || Array.isArray(a) || Object.keys(a).sort().join() !== GEGENSTELLE_ART_FELDER.join()) return false;
    if (typeof a.code !== 'string' || !/^[0-9]{1,7}-[0-9]$/.test(a.code) || codes.indexOf(a.code) >= 0) return false;
    if (typeof a.anzeige !== 'string' || !a.anzeige.trim() || a.anzeige.length > 120 || /[\u0000-\u001f<>]/.test(a.anzeige)) return false;
    if (!Array.isArray(a.profile) || !a.profile.length || a.profile.length > GEGENSTELLE_PROFILE_MAX || !a.profile.every(_gegenstelleProfilForm)) return false;
    codes.push(a.code);
  }
  return true;
}
function _gegenstelleBasisPruefen(s) {
  if (typeof s !== 'string' || s.length > 512 || /[\u0000- \u007f-\u009f]/.test(s)) return null;
  let u;
  try { u = new URL(s); } catch (_) { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) return null;
  return u;
}
function gegenstelleModulPruefen(modul) {
  const verworfene = [];
  const nein = (grund) => ({ gueltig: false, grund, verworfene });
  if (!modul || typeof modul !== 'object' || Array.isArray(modul)) return nein('kein-objekt');
  for (const k of Object.keys(modul)) if (_GEGENSTELLE_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  if (verworfene.length) return nein('unbekannter-schluessel');
  if (modul.moduleVersion !== 1) return nein('moduleVersion');
  if (typeof modul.id !== 'string' || modul.id.length > 120 || !/^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/.test(modul.id)) return nein('id');
  if (typeof modul.name !== 'string' || !modul.name.trim() || modul.name.length > 120 || /[\u0000-\u001f<>]/.test(modul.name)) return nein('name');
  if (!_gegenstelleBasisPruefen(modul.basis)) return nein('basis');
  if (!_remoteStationKnows('signIn', modul.anmeldung)) return nein('anmeldung');
  if (typeof modul.registrierung !== 'string' || !/^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/.test(modul.registrierung)) return nein('registrierung');
  const scopes = typeof modul.scope === 'string' ? modul.scope.split(GEGENSTELLE_SCOPE_TRENNER) : [];
  if (!scopes.length || scopes.some((s) => !_remoteStationKnows('scopes', s))) return nein('scope');
  if (!_remoteStationKnows('transport', modul.transport)) return nein('transport');
  if (!_gegenstelleArtenPruefen(modul.dokumentarten)) return nein('dokumentarten');
  const sprGrund = modul.sprache == null ? null : _modulSpracheGrund(modul);
  if (sprGrund) return nein(sprGrund === 'sprache' ? 'sprache' : 'sprache-form');
  return { gueltig: true, grund: null, verworfene };
}
function gegenstelleModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.id === neu.id);
}
/* The profiles that a document claims, without the version after "|", or null; the format reads them (formats/). */
function gegenstelleDokumentProfile(text) {
  const claimed = _calledFormat('document', 'profiles')(_formatText(text));
  return claimed && claimed.map((p) => p.split('|')[0]);
}
/* Der Code der ersten Dokumentart der Gegenstelle, deren Profil das Dokument trägt, oder null. */
function _gegenstelleArtZuProfilen(arten, profile) {
  if (!Array.isArray(arten) || !profile) return null;
  for (const a of arten) if (a && Array.isArray(a.profile) && a.profile.some((p) => profile.indexOf(p) >= 0)) return typeof a.code === 'string' ? a.code : null;
  return null;
}
function gegenstelleArt(gegenstelle, text) {
  return gegenstelle ? _gegenstelleArtZuProfilen(gegenstelle.dokumentarten, gegenstelleDokumentProfile(text)) : null;
}
function _gegenstelleAuftragsStelle(m) {
  const stelle = {};
  for (const k of GEGENSTELLE_AUFTRAG_FELDER) stelle[k] = (m[k] && typeof m[k] === 'object') ? JSON.parse(JSON.stringify(m[k])) : m[k];
  return stelle;
}
/* Die Gegenstellen, die ein Dokument annehmen (text; ohne Text alle): gültig, gewählt und mit geprüftem Beleg; je Stelle nur die
   Felder für die Brücke. Eine gewählte Stelle für dieses Dokument, die beim Öffnen an Prüfung oder Beleg scheitert (Widerruf, Datei von einem anderen Gerät,
   neuere Prüfregel), steht danach in GEGENSTELLEN_VERWORFEN; die Ausgabe nennt sie (austauschStelleNichtGeprueft). Jeder Aufruf
   setzt die Liste neu. */
const GEGENSTELLEN_VERWORFEN = [];
function gegenstellenFuer(text, ziel) {
  GEGENSTELLEN_VERWORFEN.length = 0;
  const profile = text == null ? null : gegenstelleDokumentProfile(text);
  if (text != null && !profile) return [];
  const d = (ziel && typeof ziel === 'object') ? ziel : (typeof data !== 'undefined' ? data : null);
  if (!d || !Array.isArray(d.gegenstellenModule)) return [];
  const raus = [];
  for (const m of d.gegenstellenModule) {
    if (!m || typeof m !== 'object' || _depotModulNichtGewaehlt('gegenstellenModule', m)) continue;
    let g = null;
    try { g = gegenstelleModulPruefen(m); } catch (_) { g = null; }
    if (!g || !g.gueltig || !modulBelegGeprueft(m)) {   // angeboten allein nach der Belegprüfung, kein Feld der Datei
      if (!profile || !Array.isArray(m.dokumentarten) || _gegenstelleArtZuProfilen(m.dokumentarten, profile)) GEGENSTELLEN_VERWORFEN.push({ id: typeof m.id === 'string' ? m.id : null, grund: (g && !g.gueltig) ? (g.grund || 'ungueltig') : 'belegpruefung' });
      continue;
    }
    if (profile && !_gegenstelleArtZuProfilen(m.dokumentarten, profile)) continue;
    raus.push(_gegenstelleAuftragsStelle(m));
  }
  return raus;
}

/* U2-ADR-297 (05.09.2026) — Fall 2, Kopfzeile folgt dem PRODUKT, nicht dem Beitrag.
   `subDepotTextFarbe` (Vorbild aus dem Auftrag) ist KEINE Kontraströchnung — eine reine
   Tabellen-Rückgabe auf eine geschlossene, acht Farben umfassende Palette, deren Text-Gegenwert
   je einmal von Hand gerechnet und fest verdrahtet ist (s. dort). Eine Institutionsfarbe ist
   beliebiger Hex, nicht Teil dieser Palette — dafür gibt es im Kern zur Laufzeit keine
   Kontrastrechnung, nur test-seitig (`tools/lib/kontrast.js`, nie in vivodepot.html
   eingebunden). Darum hier neu, aber klein: dieselbe WCAG-Relativleuchtdichte-Formel
   (rein Hex-Arithmetik, kein CSS-Parser nötig — farbePrimaer ist über _BRANDING_HEX_MUSTER
   bereits auf #RRGGBB geprüft), zwischen genau zwei Text-Kandidaten (Weiß, und das bestehende
   Dunkel-Token-Äquivalent #1c2a1e, s. --hafer-text u. a.) entschieden. */
function _brandingSrgbKanalLinear(kanal) {
  const c = kanal / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function _brandingRelativeLeuchtdichteHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = _brandingSrgbKanalLinear((n >> 16) & 255);
  const g = _brandingSrgbKanalLinear((n >> 8) & 255);
  const b = _brandingSrgbKanalLinear(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function _brandingKontrastVerhaeltnisHex(hexA, hexB) {
  const la = _brandingRelativeLeuchtdichteHex(hexA), lb = _brandingRelativeLeuchtdichteHex(hexB);
  const hell = Math.max(la, lb), dunkel = Math.min(la, lb);
  return (hell + 0.05) / (dunkel + 0.05);
}
/* Feste Farben, gegen die der Kern rechnet (Textfarbe auf einer Marken- oder Sub-Depot-Farbe, Bezugsflächen, Strichcode auf dem
   Bildschirm): sie stehen im Abschnitt `farbwerte` des Erscheinungsbild-Moduls (Quelle tools/erscheinung/farbwerte.json). Der Kern
   behält nur die Rechnung; fehlt eine Angabe, ist sie null und die Rechnung wählt keine Farbe. */
function _farbwert(name) {
  const w = (typeof ERSCHEINUNGSBILD !== 'undefined' && ERSCHEINUNGSBILD && ERSCHEINUNGSBILD.farbwerte) ? ERSCHEINUNGSBILD.farbwerte[name] : null;
  return typeof w === 'string' && /^#[0-9a-f]{6}$/.test(w) ? w : null;
}
const _VD_BRANDING_TOPBAR_TEXT_KANDIDATEN = Object.freeze([_farbwert('textHell'), _farbwert('textDunkel')].filter(Boolean));
/* Die Mindestkontraste stehen in den Schutzregeln der Gestaltung (`kontrastMindest` Schrift, `kontrastMindestFlaeche` Linie und große
   Schrift, `partnerPalette` Töne einer Partner-Palette), nicht im Kern. Fehlt eine Angabe, erreicht keine Farbe die Grenze. */
function _gestaltungsGrenze(wert) { return typeof wert === 'number' && isFinite(wert) && wert > 0 ? wert : Infinity; }
// Kein Ausnahme-Wert für Großtext — die Kopfzeile trägt Logo/Name in gewöhnlicher Schriftgröße, kein 18pt-Sonderfall bekannt.
const _VD_BRANDING_TOPBAR_MIN_KONTRAST = _gestaltungsGrenze(ERSCHEINUNGSBILD_REGELN.kontrastMindest);
// Weist die Farbe zurück (kein Kandidat gewinnt), statt einen Kandidaten unter dem AA-Maß
// durchzulassen — „Eine Marke, die das axe-Gate reißt, muss abgewiesen werden, nicht
// durchgelassen" (Produktentscheidung, vermittelt über, 05.09.2026). Die Ablehnung trifft NUR die
// Kopfzeilen-Fläche dieses einen Boot-Vorgangs (Fallback: Salbei/--auf-akzent, wie ohne
// Branding-Modul) — Schriftart/Name/Logo dieses Moduls bleiben unberührt, kein Rundum-Verwurf
// eines sonst gültigen Moduls wegen eines einzelnen Farbfeldes.
function _brandingTopbarKontrastText(farbePrimaerHex) {
  let bester = null, besterVerhaeltnis = 0;
  for (const kandidat of _VD_BRANDING_TOPBAR_TEXT_KANDIDATEN) {
    const v = _brandingKontrastVerhaeltnisHex(kandidat, farbePrimaerHex);
    if (v > besterVerhaeltnis) { besterVerhaeltnis = v; bester = kandidat; }
  }
  return besterVerhaeltnis >= _VD_BRANDING_TOPBAR_MIN_KONTRAST ? bester : null;
}
const _VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN = Object.freeze({
  primaer: '--vd-branding-topbar-primaer',
  sekundaer: '--vd-branding-topbar-sekundaer',
  text: '--vd-branding-topbar-text',
});
// Eigene CSS-Variablen, NICHT --vd-branding-primaer/-sekundaer wiederverwendet — dieselbe
// Vermischungs-Gefahr wie bei --akzent (s. Kommentar oben brandingAnwenden): eine In-Depot
// angedockte Fall-1-Marke (_moduleEinlassWirken, ruft diese Funktion NIE) darf die Kopfzeile nie einfärben,
// nur der Vor-Depot-Weg (:vorDepotKonfigurationAnwenden) tut das — der Aufrufort trägt die
// Trennung, kein Herkunfts-Vergleich nötig (s. Block-Kommentar über dem Einlass-Register oben).
// Marke-Achse-Plan §8a (14.09.2026, Produktentscheidung): „bei white label muss das
// branding komplett das des kunden sein" — die Wortmarke tauscht ihren TEXT bereits über
// `_markeAnzeigeAnwenden`. Das Icon fehlte: das `logo`-Feld existiert in `brandingModulPruefen`
// bereits (data:image/png|jpeg;base64, ≤200 KB), wurde aber nirgends konsumiert. Derselbe
// Aufrufort wie die Topbar-Farbe (NUR Fall 2, s. Kommentar oben) ist auch hier das Gate — kein
// zweites Feld, kein neues Gate, nur eine additive Zeile am bestehenden Ort.
// Zwei Modelle (05.10.2026, U2-ADR-297-Nachtrag): A 'branding' zeigt das Partner-Logo NEBEN der Vivodepot-Bildmarke,
// B 'white-label' zeigt keine Vivodepot-Bildmarke. Der Stand gilt für alle Stellen, die die Bildmarke zeichnen
// (`_vdBildmarkeHTML`: Kopfzeile, Willkommen, Dialoge) — gesetzt NUR hier, also nur vom Fall-2-Aufrufort.
let _fall2Marke = { modell: 'branding', logo: null };
const _VD_BILDMARKE_SVG = (klasse) => '<svg class="' + escapeAttr(klasse) + '" aria-hidden="true" focusable="false"><use href="#vd-logo"/></svg>';
/* Genau zwei Formen (Probe tests/white-label-bildmarke-formen.test.js): das feste Vivodepot-SVG oder, nur in Modell B
   mit zulässigem Logo der Bau-Region, ein <img> mit diesem data:-URL. Ein unzulässiges Logo fällt auf die Vivodepot-Form. */
function _vdBildmarkeHTML(klasse) {
  if (_fall2Marke.modell !== 'white-label' || !_brandingLogoZulaessig(_fall2Marke.logo)) return _VD_BILDMARKE_SVG(klasse);
  return '<img class="' + escapeAttr(klasse) + '" src="' + escapeAttr(_fall2Marke.logo) + '" alt="" aria-hidden="true">';
}
function _brandingProduktIconAnwenden(b, r, modell) {
  const logo = _brandingLogoZulaessig(b.logo) ? b.logo : null;
  _fall2Marke = { modell: modell === 'white-label' ? 'white-label' : 'branding', logo };
  const logoMark = (typeof r.querySelector === 'function') ? r.querySelector('.logo-mark') : null;
  if (!logoMark) return;
  const bild = logo ? '<img src="' + escapeAttr(logo) + '" alt="" aria-hidden="true"' + uiSizeAttrs('brandMark', 'brandMark') + '>' : '';
  logoMark.innerHTML = (_fall2Marke.modell === 'white-label' && bild) ? bild : bild + _VD_BILDMARKE_SVG('logo-svg');
}
/* Ist ein Branding-Modul inhaltlich die eigene, eingebaute Marke des Hauses? Verglichen werden die sichtbaren Werte gegen das Marken-Modul der
   Bau-Region (der eingebaute Fingerabdruck), nie ein Herkunftsfeld allein: ein Modul, das sich nur so ausgibt, ist keine eigene Marke. Daraus
   folgt nur die Darstellung, nie Herkunft, Prüfstand oder Vertrauen. Trägt die Region keine oder eine Partnermarke, ist keine Marke die eigene. */
// Diese Angaben kamen später ins Marken-Modul; ein Bündel aus einem älteren Stand trägt sie nicht und bleibt trotzdem die eigene Marke.
const _EIGENE_MARKE_SPAETER = Object.freeze(['farbeSekundaer', 'aktualisierungen', 'adressen']);
function _istEigeneMarkeInhalt(modul) {
  if (!modul || Object(modul) !== modul || !_AB_WERK_BRANDING || _abWerkPartnerBranding()) return false;
  for (const k of Object.keys(AB_WERK_BRANDING_PRODUKT)) {   // die Werte, die das Marken-Modul trägt
    if (_EIGENE_MARKE_SPAETER.includes(k)) continue;
    const sollWert = _eigenerWert(AB_WERK_BRANDING_PRODUKT, k);
    const soll = sollWert == null ? null : String(sollWert).toLowerCase();
    const ist = modul[k] == null ? null : String(modul[k]).toLowerCase();
    if (soll !== ist) return false;
  }
  return true;
}
function _brandingProduktTopbarAnwenden(branding, root, modell) {
  const r = root || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!r || !r.style) return;
  try {
    const b = (branding && typeof branding === 'object') ? branding : {};
    const primaer = (typeof b.farbePrimaer === 'string' && b.farbePrimaer) ? b.farbePrimaer : null;
    const text = primaer ? _brandingTopbarKontrastText(primaer) : null;
    if (primaer && text) {
      r.style.setProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.primaer, primaer);
      r.style.setProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.text, text);
      if (typeof b.farbeSekundaer === 'string' && b.farbeSekundaer) {
        r.style.setProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.sekundaer, b.farbeSekundaer);
      } else if (typeof r.style.removeProperty === 'function') {
        r.style.removeProperty(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN.sekundaer);
      }
    } else {
      for (const eigenschaft of Object.values(_VD_BRANDING_TOPBAR_CSS_EIGENSCHAFTEN)) {
        if (typeof r.style.removeProperty === 'function') r.style.removeProperty(eigenschaft);
      }
    }
    _brandingProduktIconAnwenden(b, r, branding ? modell : 'branding');
  } catch (e) { /* defensiv, gleiche Kategorie wie brandingAnwenden */ }
}

/* ══ DIE PALETTE FOLGT DER MARKE — Fall 2, bis zum letzten Grünton ═══════════════════════
   Die Produktentscheidung, wörtlich (13.09.2026): „White label ist, wenn kein VD Design
   übrig bleibt, sondern alles das Design des Kunden ist." U2-ADR-400 sagt dasselbe schon
   („alles Sichtbare gehört dem Partner"), gebaut war bis heute nur die Kopfzeilenfläche.

   GEMESSEN, WAS ÜBRIG BLIEB (13.09.2026, am konfektionierten Sparkassen-Produkt): die
   Kopfzeile wurde blau, der Rest blieb Salbei — `--akzent` #4F6539 unverändert, die
   Unterkante der Kopfzeile grün, Seitenleiste und Links grün. 58 Farb-Tokens trägt der
   Kern; 16 davon sind die Erscheinung des Hauses, nicht Bedeutung.

   HELLIGKEIT UND SÄTTIGUNG KOMMEN VON DER ROLLE, DER TON VON DER MARKE. Eine Mischung
   „Markenfarbe plus Weiß" wäre der naheliegende Weg und der falsche: sie hängt die
   Lesbarkeit an die Helligkeit der Marke. Ein helles Marken-Gelb ergäbe ein `--ink3`, das
   auf `--cream` nicht mehr lesbar ist. Darum wird nur der TON (Farbwinkel) übernommen;
   Helligkeit und Sättigungsdeckel jeder Rolle sind fest und stammen aus den eigenen
   Werten des Hauses — die Rolle behält damit genau die Leuchtdichte, mit der sie heute das
   Kontrast-Gate besteht.

   DIE LATTE IST GEMESSEN, NICHT GEWÄHLT: das eigene `--ink3` des Hauses auf `--cream` liegt
   bei 4.50 — exakt auf dem AA-Maß. Jede abgeleitete Palette wird gegen dieselben Paare
   geprüft; reißt eines, wird die GANZE Ableitung verworfen und es bleibt bei der Palette des Hauses, wie die Kopfzeile es seit U2-ADR-297 hält („Eine Marke, die das axe-Gate
   reißt, muss abgewiesen werden, nicht durchgelassen").

   WAS AUSDRÜCKLICH NICHT MITGEFÄRBT WIRD, und das ist der eigentliche Schnitt:
     · BEDEUTUNG, nicht Marke — `--error`, `--warning`, `--info`, die fünf `--ampel-*`,
       `--modus-notfall/-vollmacht/-angehoerigen`, Fehler- und Notfallflächen. Ein Warnrot
       ist Konvention, kein Vivodepot-Design. Färbte man sie mit, verlöre die Kundin die
       Ampel.
     · EIGENE ACHSE — `--hafer`/`--schilf` und Familie (Sub-Depot-Palette).
     · ECHTE NEUTRALE — `--white`, `--dok-*` (#111/#333/#444/#555/#ccc).

   EIN FUND, DER DEN SCHNITT ERZWANG: `--success: var(--salbei-dunkel)`. „Geschafft" ist
   heute an den Markenton geschweißt. Ohne Eingriff würde die Erfolgsmeldung eines
   Sparkassen-Produkts ROT — dieselbe Farbe wie der Fehler. `--success` wird darum beim
   Anwenden vom Markenton gelöst und auf den semantischen Grünton (`--ampel-gruen`)
   gesetzt, der ohnehin im Haus ist; kein zweiter Literalwert, er wird zur Laufzeit
   gelesen.

   NUR AM FALL-2-AUFRUFORT, wie `_brandingProduktTopbarAnwenden`: eine IN-Depot angedockte
   Fremdmarke (Fall 1, `_moduleEinlassWirken`) ruft diese Funktion nie und färbt darum
   weiter nur ihren Rand. Der Aufrufort trägt die Trennung. */
function _brandingHexZuHsl(hex) {
  const rgb = _hexZuRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((k) => k / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function _brandingHslZuHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const kanal = (n) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))));
  };
  const zwei = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return '#' + zwei(kanal(0)) + zwei(kanal(8)) + zwei(kanal(4));
}
/* [Token, Quelle, Sättigungsdeckel (null = ungedeckelt), Ziel-Helligkeit (null = wie die
   Marke)]. Die Ziel-Helligkeiten sind die eigenen des Hauses, aus seinen Tokens gerechnet —
   darum besteht die abgeleitete Palette dieselben Kontrast-Paare wie die native. */
const _VD_BRANDING_PALETTE_ROLLEN = _tiefEingefroren((ERSCHEINUNGSBILD_REGELN.markenPalette || {}).rollen || []);
/* The text on the surface of the brand (`auf` on `token`) and the place of the green for "done" (`erledigt`). Without them no palette is derived. */
const _VD_BRANDING_PALETTE_SCHRIFT = _tiefEingefroren((ERSCHEINUNGSBILD_REGELN.markenPalette || {}).schrift || {});
/* Dieselben Paare, an denen die eigene Palette des Hauses heute gemessen ist (13.09.2026):
   13.76 · 6.41 · 4.50 · 14.52 · 4.75 · 6.46. Das Minimum liegt bei `--ink3`/`--cream`
   auf genau 4.50 — die Latte ist erhoben, nicht gesetzt. */
const _VD_BRANDING_PALETTE_PAARE = _tiefEingefroren((ERSCHEINUNGSBILD_REGELN.markenPalette || {}).paare || []);
const _VD_BRANDING_PALETTE_MIN_KONTRAST = _gestaltungsGrenze(ERSCHEINUNGSBILD_REGELN.kontrastMindest);
/* Der Wert von `--ampel-gruen` — der semantische Gruenton des Hauses, nicht der Markenton.
   Ein Waechter haelt ihn gegen die CSS-Deklaration, damit die zwei nicht auseinanderlaufen. */
const _VD_BRANDING_SEMANTISCHES_GRUEN = _farbwert('erledigt');
/* EINE ENTSCHEIDUNG JE MODUL, NICHT ZWEI. Diese Funktion fragt genau das, was die Kopfzeile
   fragt (`_brandingTopbarKontrastText`), und antwortet genauso: traegt einer der zwei
   Textkandidaten das AA-Mass, gilt die Farbe — sonst gar nicht.

   DIE ERSTE FASSUNG DUNKELTE STATTDESSEN AB, bis ein Kandidat trug, und das war falsch. Sie
   schrieb die abgedunkelte Farbe in `--salbei-dunkel`; die Kopfzeile faellt aber genau darauf
   zurueck (`var(--vd-branding-topbar-primaer, var(--salbei-dunkel))`). Eine Farbe, die die
   Kopfzeile ABGEWIESEN hatte, erschien damit doch dort — nur ueber einen anderen Weg. Gefangen
   hat es der bestehende E2E-Waechter (marke-e2e-abnahme, „Kontrast-Gegenprobe"): erwartet
   rgb(79,101,57), gemessen rgb(118,118,118).

   Die Produktentscheidung dazu steht seit U2-ADR-297 und gilt unveraendert: „Eine Marke, die
   das axe-Gate reisst, muss abgewiesen werden, nicht durchgelassen." Abdunkeln ist Durchlassen
   mit einem anderen Wert. Eine helle Marke (Gelb, Sand) wird darum weiterhin NICHT
   abgedunkelt — sie traegt mit dunkler Schrift und gilt; abgewiesen werden nur die mittleren
   Toene, die gegen beide Seiten zu wenig Abstand haben. */
function _brandingMarkentonTragfaehig(hex) {
  if (!_brandingHexZuHsl(hex)) return null;
  return _brandingTopbarKontrastText(hex) ? hex : null;
}
function _brandingPaletteAbleiten(farbePrimaerHex, farbeSekundaerHex) {
  const primaer = _brandingMarkentonTragfaehig(farbePrimaerHex);
  if (!primaer || !_VD_BRANDING_PALETTE_ROLLEN.length || !_VD_BRANDING_PALETTE_PAARE.length) return null;   // ohne Rollen und Kontrastpaare keine Palette
  const { token: flaeche, auf, erledigt } = _VD_BRANDING_PALETTE_SCHRIFT;
  if (!flaeche || !auf || !erledigt) return null;
  const hslP = _brandingHexZuHsl(primaer);
  const hslS = _brandingHexZuHsl(farbeSekundaerHex) || hslP;
  const roh = {};
  for (const [token, quelle, deckel, zielHelligkeit] of _VD_BRANDING_PALETTE_ROLLEN) {
    const [h, s, l] = (quelle === 'sekundaer') ? hslS : hslP;
    roh[token] = [h, (deckel == null) ? s : Math.min(s, deckel), (zielHelligkeit == null) ? l : zielHelligkeit];
  }
  const hex = (token) => _brandingHslZuHex(roh[token][0], roh[token][1], roh[token][2]);
  for (const [vorne, hinten] of _VD_BRANDING_PALETTE_PAARE) {
    for (let i = 0; i < 100; i++) {
      if (_brandingKontrastVerhaeltnisHex(hex(vorne), hex(hinten)) >= _VD_BRANDING_PALETTE_MIN_KONTRAST) break;
      if (roh[vorne][2] <= 0) break;
      roh[vorne][2] = Math.max(0, roh[vorne][2] - 0.01);
    }
  }
  const palette = {};
  for (const token of Object.keys(roh)) palette[token] = hex(token);
  /* Die Schrift AUF der Markenflaeche folgt der Marke mit — sonst stuende weisse Schrift auf
     einer hellen Marke. Dieselbe Wahl wie an der Kopfzeile, dieselbe Funktion. */
  const aufAkzent = _brandingTopbarKontrastText(palette[flaeche]);
  if (!aufAkzent) return null;
  palette[auf] = aufAkzent;
  for (const [vorne, hinten] of _VD_BRANDING_PALETTE_PAARE) {
    if (_brandingKontrastVerhaeltnisHex(palette[vorne], palette[hinten]) < _VD_BRANDING_PALETTE_MIN_KONTRAST) return null;
  }
  return palette;
}
function _brandingPaletteAnwenden(branding, root) {
  const r = root || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!r || !r.style) return;
  const raeumen = () => {
    for (const [token] of _VD_BRANDING_PALETTE_ROLLEN) {
      if (typeof r.style.removeProperty === 'function') r.style.removeProperty(token);
    }
    for (const token of [_VD_BRANDING_PALETTE_SCHRIFT.auf, _VD_BRANDING_PALETTE_SCHRIFT.erledigt]) {
      if (token && typeof r.style.removeProperty === 'function') r.style.removeProperty(token);
    }
  };
  try {
    const b = (branding && typeof branding === 'object') ? branding : {};
    const primaer = (typeof b.farbePrimaer === 'string' && b.farbePrimaer) ? b.farbePrimaer : null;
    if (!primaer) { raeumen(); return; }
    const palette = _brandingPaletteAbleiten(primaer, (typeof b.farbeSekundaer === 'string' && b.farbeSekundaer) ? b.farbeSekundaer : null);
    if (!palette) { raeumen(); return; }
    for (const [token, wert] of Object.entries(palette)) r.style.setProperty(token, wert);
    /* `--success: var(--salbei-dunkel)` — s. Kopf-Kommentar. Gesetzt wird der semantische
       Gruenton, NICHT der Markenton. Der Wert steht als Konstante und nicht als
       Laufzeit-Lesung von `--ampel-gruen`: eine Lesung braeuchte `getComputedStyle` und waere
       in den Kern-Proben (kein echtes Dokument) nicht pruefbar — die Konstante haelt stattdessen
       ein Waechter gegen die CSS-Deklaration (tests/branding-palette-folgt-marke.test.js). */
    if (_VD_BRANDING_SEMANTISCHES_GRUEN) r.style.setProperty(_VD_BRANDING_PALETTE_SCHRIFT.erledigt, _VD_BRANDING_SEMANTISCHES_GRUEN);
  } catch (e) { /* defensiv, gleiche Kategorie wie brandingAnwenden */ }
}

/* ══ U2-ADR-339 (vorläufig, Nummer beim Landen zu bestätigen) — DESIGN-NAMENSRAUM: TYPPRÜFUNG
   STATT NAMENSLISTE (06.09.2026) ═══════════════════════════════════════════════════════
   Die Produktentscheidung, zum Einfrieren: „maximal flexibel, auch was das Design betrifft — wenn sich in
   20 Jahren rausstellt, daß Design und UX gar nicht passen, muß das mit dem Gerüst anpaßbar
   sein." Zwanzig Jahre Design lassen sich nicht aufzählen — eingefroren wird darum ein
   MECHANISMUS (Farbe/Länge/Zahl/Schrift/Schatten, an der FORM geprüft), nicht eine Namensliste,
   die bei jedem neuen Token nachgezogen werden müsste.

   GEMESSEN, nicht angenommen (06.09.2026, gegen den EINEN `:root`-Block, vivodepot.html
   Zeile 66ff., klammerbalanciert ermittelt): 73 global deklarierte Tokens. Andere Vorkommen
   derselben Präfixe (weitere `--fs-*`/`--space-*`/`--radius-*`-Stufen) sind lokal in einzelnen
   Selektoren deklariert, nicht global — sonst zählte man Komponenten-Detail als Design-Token.

   VIER SIND KERN-BERECHNET UND BLEIBEN DAS, TROTZ STATISCHEM `:root`-FALLBACK — ihr Wert ist eine
   Zusicherung (Kontrastformel bzw. Sub-Depot-Ableitung aus `setzeSubDepotAkzent`), kein Startwert:
   `--akzent`, `--akzent-papier`, `--vm-chrome`, `--vm-chrome-text`.

   FÜNF WEITERE SIND RESERVIERT, OBWOHL SIE NICHT IN DEN 73 STEHEN — reine Laufzeit-Tokens ohne
   `:root`-Fallback (`--vm-chrome-mid`, `--vm-chrome-tief`, `--vm-akzent-stark`, `--vm-linie`,
   `--vd-branding-topbar-text`). Eine Erlaubnisliste, die nur `:root` abgeht, übersähe sie — ein
   Modul bekäme den Namen „erfolgreich" gesetzt, der zur Laufzeit nie ankommt (derselbe
   `setProperty`-Aufruf aus `setzeSubDepotAkzent`/`_brandingProduktTopbarAnwenden` gewinnt immer).
   Stilles No-op, nicht anders als ein unbekannter Motorname, der nichts rendert und Erfolg
   meldet — darum benannt hier festgehalten, sonst räumt sie der Nächste als „nicht in `:root`,
   also kein Token" wieder weg. `--vd-branding-topbar-text` ist zusätzlich lehrreich:
   `_brandingTopbarKontrastText()` WEIST AB, statt einen Kandidaten unter dem WCAG-AA-Maß
   durchzulassen — das ist die Bauform, an der sich diese Typprüfung orientiert (Form prüfen
   reicht bei einer Kontrast-Zusicherung nicht, das Ergebnis muss stimmen; ein Modul, das einen
   dieser fünf Namen nennt, wird darum wie ein reservierter Name benannt verworfen, nicht wegen
   eines Formfehlers, sondern weil der Name selbst dem Modul nicht gehört).

   DIE FÜNF BRANDING-EIGENEN VARIABLEN (`--vd-branding-primaer/-sekundaer/-schriftart/
   -topbar-primaer/-topbar-sekundaer`) sind ebenfalls reserviert — nicht weil sie berechnet
   würden, sondern weil sie bereits einen eigenen Schreibweg mit eigener Prüfung haben
   (`brandingModulPruefen`/`brandingAnwenden`, drei Eingabefelder, die auf fünf CSS-Variablen
   auffächern). Ein zweiter Weg für dieselbe Variable wäre der „zweite Motor daneben", den
   U2-ADR-146 §6 ausdrücklich ablehnt.

   DIE VIER ZUSTANDSKLASSEN (`klartext-warn`/`herkunft-marke`/`stand-marke`/`vorlage-marke`)
   stehen NICHT im Kern, sondern in der Lese-App (`vivodepot-lesen.html`), mit einem EIGENEN,
   von diesem Namensraum unabhängigen `:root`. Geprüft (06.09.2026): die Lese-App liest weder
   `--vd-branding-*` noch ruft sie `brandingAnwenden` — heute existiert kein Kanal, über den ein
   hier gesetzter Design-Token dorthin durchschlägt. Die vier Klassennamen sind darum KEIN Teil
   dieser Reserviert-Liste (Selektoren, kein CSS-Namensraum-Konflikt) — Beleg, keine Behauptung;
   entsteht künftig eine Übertragung von Kern-Tokens in die Lese-App, ist diese Prüfung zu
   wiederholen.

   WAS DIESER MECHANISMUS NICHT TUT: er verdrahtet keinen Einlassweg (kein `EINLASS_REGISTER`-
   Slot, keine Persistenz) — das ist eine eigene Entscheidung (Feldname, Verhältnis zu
   `BRANDING_MODUL`, Speicherschema) und nicht Teil dieses Zugs. Er prüft und wendet an, mehr
   nicht — dieselbe Grenze wie bei `buergermodul-erzeugen.js`. Auch die Sichtbarkeits-Zusicherung
   (ein Design darf eine Warnung nicht ausblenden) ist ausdrücklich nicht Teil dieses Zugs. */
// Die Namen stehen in den Schutzregeln der Gestaltung (`geschuetzt`), je Gruppe: vom Kern berechnet, eigener Schreibweg der Marke, eigener Schreibweg der Erscheinung.
const DESIGN_TOKEN_RESERVIERT = Object.freeze(ERSCHEINUNGSBILD_REGELN.geschuetzt || []);

/* Die 69 verbleibenden globalen `:root`-Tokens, nach FORM klassifiziert — gemessen gegen den
   heutigen Wert jedes Tokens (58 Hex-Farben, 6 Längen, 2 Schriftstapel, 3 Schatten), nicht
   nach Namen geraten: `--dok-schrift`/`--dok-schrift-zart`/-`hand`/-`gedaempft`/`--dok-linie`
   heißen "Schrift"/"Linie", tragen aber Hex-Farbwerte (Text-/Linienfarbe) — Kategorie „farbe". */
/* Nicht in der Liste, mit Absicht: `--notiz-*` (der Zettel der Vorführung ist fest, auch im dunklen Modus) und die fünf `--fs-role-*`, sie haben
   ihren eigenen Schreibweg (Erscheinungs-Modul, U2-ADR-351) und stehen oben unter RESERVIERT. Ein Token ohne Eintrag wird abgewiesen. */
/* TOKEN-KATEGORIEN-KERN:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (tokenKategorien) */
const DESIGN_TOKEN_KATEGORIE = Object.freeze({
});
/* TOKEN-KATEGORIEN-KERN:END */
/* Kategorie „wort" (U2-ADR-473): ein CSS-Schlüsselwort aus einer FESTEN Auswahl je Token. Eine
   Form-Prüfung reicht hier nicht — `text-transform` kennt `full-width`, das kein Profil braucht,
   und ein freies Wort wäre ein Kanal für beliebiges CSS. Die Auswahl ist die Grenze. */
const DESIGN_TOKEN_WORT = Object.freeze({
  '--label-schreibung': Object.freeze(['none', 'uppercase']),
});
/* Fünf 3-stellige Hex-Kurzformen (`--dok-schrift` u. a. = `#111` usw.) stehen unter den 69 —
   dieselbe `_BRANDING_HEX_MUSTER`-Form wie `farbePrimaer` (nur 6-stellig) gilt trotzdem: EIN
   Farbmuster im ganzen Kern, kein zweites nur für diese fünf. Ein Modul, das `--dok-schrift`
   setzen will, schreibt `#111111` statt `#111` — funktional identisch, formal eindeutig. */
const _DESIGN_TOKEN_LAENGE_MUSTER = /^-?[0-9]+(\.[0-9]+)?(px|rem|em)$/;
const _DESIGN_TOKEN_ZAHL_MUSTER = /^-?[0-9]+(\.[0-9]+)?$/;
// Schatten: 2-3 Längen (x/y[/blur]) gefolgt von rgb(a)(...) — dieselbe enge CSS-Untermenge wie
// die drei eingebauten `--shadow-*`, kein `calc()`, kein `url()`, keine Keyword-Farbe. Ein
// führendes `0` OHNE Einheit ist gültiges CSS und kommt in allen drei eingebauten Werten vor
// (`0 1px 2px rgba(...)` usw.) — ein Muster, das `px` an JEDER Stelle verlangt, wiese den
// eigenen Kern-Wert ab (gemessen, Fehlschlag beim ersten Testlauf, 06.09.2026).
// U2-ADR-473: bis vier Längen — die vierte ist die Ausbreitung (`0 0 0 3px rgba(…)`, der Hof um
// den Ampelpunkt, der Puls des Vorlese-Knopfs). Weiterhin ein einzelner Schatten, keine Liste.
const _DESIGN_TOKEN_SCHATTEN_MUSTER = /^((?:0|-?[0-9]+(?:\.[0-9]+)?px)\s+){2,4}rgba?\([0-9]{1,3}\s*,\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}(\s*,\s*(0|1|0?\.[0-9]+))?\)$/;
// Schleier (U2-ADR-473): eine Farbe mit Deckkraft, `rgba(r, g, b, a)` — die halbdurchsichtigen
// Flächen auf Chrome und Grund. Hex bleibt die eine Form für deckende Farben („farbe").
const _DESIGN_TOKEN_SCHLEIER_MUSTER = /^rgba\(\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}\s*,\s*(0|1|0?\.[0-9]+)\s*\)$/;
// Rahmen (U2-ADR-473): `none` oder Breite, Stil, deckende Farbe — ein randloses Profil setzt `none`.
const _DESIGN_TOKEN_RAHMEN_MUSTER = /^(none|(0|[0-9]+(\.[0-9]+)?px)\s+(solid|dashed|dotted)\s+#[0-9a-fA-F]{6})$/;
// Schrift: dieselbe Kategorie-Deckung wie `schriftart` in `brandingModulPruefen` — keine feste
// Zeichenmenge (Schriftstapel tragen Kommas, Anführungszeichen, Leerzeichen), nur nicht-leer
// nach Trim und dieselbe Obergrenze.
const _DESIGN_TOKEN_SCHRIFT_MAX_LAENGE = _BRANDING_SCHRIFTART_MAX_LAENGE;

function designTokenWertGueltig(kategorie, wert, name) {
  if (typeof wert !== 'string') return false;
  if (kategorie === 'wort') {
    const auswahl = name ? _eigenerWert(DESIGN_TOKEN_WORT, name) : null;
    return !!auswahl && auswahl.indexOf(wert) >= 0;
  }
  if (kategorie === 'schleier') return _DESIGN_TOKEN_SCHLEIER_MUSTER.test(wert);
  if (kategorie === 'rahmen') return _DESIGN_TOKEN_RAHMEN_MUSTER.test(wert);
  if (kategorie === 'schrift') {
    const t = wert.trim();
    return !!t && t.length <= _DESIGN_TOKEN_SCHRIFT_MAX_LAENGE;
  }
  if (kategorie === 'farbe') return _BRANDING_HEX_MUSTER.test(wert);
  if (kategorie === 'laenge') return _DESIGN_TOKEN_LAENGE_MUSTER.test(wert);
  if (kategorie === 'zahl') return _DESIGN_TOKEN_ZAHL_MUSTER.test(wert);
  if (kategorie === 'schatten') return _DESIGN_TOKEN_SCHATTEN_MUSTER.test(wert);
  return false;
}

/* Prüft ein Design-Modul: `{ tokens: { '--name': wert, ... } }`. Auflage „reserviert wie
   unbekannt wie falsche Form": JEDER verworfene Eintrag wird BENANNT gemeldet, nicht still
   übergangen — dieselbe Form wie `TEXTSATZ_REGELN_ERLAUBT`/`brandingModulPruefen`. Ein
   verworfener Eintrag kostet nur SICH SELBST, nicht das ganze Modul (Auflage 2: „ein Wert
   falscher Form verliert genau diesen Token — nicht das ganze Modul"), symmetrisch auch für
   reservierte/unbekannte Namen angewandt. */
function designModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', tokens: null, verworfene };
  const roh = modul.tokens;
  if (roh == null) return { gueltig: false, grund: 'keine-tokens', tokens: null, verworfene };
  if (typeof roh !== 'object' || Array.isArray(roh)) return { gueltig: false, grund: 'tokens-kein-objekt', tokens: null, verworfene };
  const angenommen = {};
  for (const [name, wert] of Object.entries(roh)) {
    if (typeof name !== 'string' || name.slice(0, 2) !== '--') { verworfene.push({ schluessel: name, grund: 'kein-token-name' }); continue; }
    if (DESIGN_TOKEN_RESERVIERT.indexOf(name) >= 0) { verworfene.push({ schluessel: name, grund: 'reserviert' }); continue; }
    const kategorie = _eigenerWert(DESIGN_TOKEN_KATEGORIE, name);
    if (!kategorie) { verworfene.push({ schluessel: name, grund: 'unbekannt' }); continue; }
    if (!designTokenWertGueltig(kategorie, wert, name)) { verworfene.push({ schluessel: name, grund: 'ungueltige-form' }); continue; }
    angenommen[name] = wert;
  }
  if (!Object.keys(angenommen).length) return { gueltig: false, grund: 'nichts-gueltiges-gesetzt', tokens: null, verworfene };
  return { gueltig: true, grund: null, tokens: angenommen, verworfene };
}

/* Wendet ein geprüftes `tokens`-Objekt (aus `designModulPruefen(...).tokens`) an — nur über
   `DESIGN_TOKEN_KATEGORIE.keys()`, damit ein Reset (Modul entfernt/gewechselt) jeden vormals
   gesetzten Token zurücknimmt, nicht nur die im neuen Aufruf genannten (gleiche Reset-Form wie
   `brandingAnwenden`/`_brandingProduktTopbarAnwenden`). */
function designTokenAnwenden(tokens, root) {
  const r = root || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!r || !r.style) return;
  try {
    for (const name of Object.keys(DESIGN_TOKEN_KATEGORIE)) {
      if (tokens && typeof tokens === 'object' && Object.prototype.hasOwnProperty.call(tokens, name)) {
        r.style.setProperty(name, tokens[name]);
      } else if (typeof r.style.removeProperty === 'function') {
        r.style.removeProperty(name);
      }
    }
  } catch (e) { /* defensiv, gleiche Kategorie wie brandingAnwenden */ }
}

/* Siebtes Register (Auftrag „Siebtes Register — deklarative Vorlagen-Sprache für Logik-Module",
   27.08.2026, Zug 1): das erste Register, das ein LOGIK-Modul einlässt (Frage-Antwort-/
   Auswertungslogik, nicht nur Daten). Bleibt trotzdem ein reines Datenformat — geprüft wird
   HIER, dass jeder `typ` aus einem festen, geschlossenen Enum kommt (Bedingungs-/Formatierungs-/
   Datenlesen-Schema, s. `bedingungAuswerten`/`formatSchemaAnwenden`/`datenSchemaLesen` weiter
   unten im Kern). Ein Bundle, das einen unbekannten `typ` mitbringt, wird HIER zurückgewiesen —
   nicht erst beim Rendern zur Laufzeit still ignoriert (dort degradieren die Interpreter zwar
   sicher, aber ein Einlass-Fehler soll benannt werden, kein Verwerfen unter der Haube).

   SENSIBEL-SCHRANKE (04.09.2026, s. Kommentar an der Prüfstelle unten): ein `datenSchema`-
   Eintrag, der ein schema-seitig `sensibel: true`-Feld adressiert, braucht dafür das
   ausdrückliche `sensibelErlaubt: true` an genau diesem Eintrag — sonst wird das GANZE Bundle
   zurückgewiesen. */
const LOGIK_MODUL_SCHLUESSEL = Object.freeze(['modulTyp', 'id', 'titel', 'sektor', 'moduleVersion', 'datenSchema',
  'abschnitte', 'dokAusgabe', 'herkunft', 'appVersion', 'ungeprueft', 'eingelassenAm', 'anbieterId', 'anbieterIdGeprueft',
  'pruefstufe', 'sprache', 'beleg', 'pruefIntervallMonate', 'bezugsquelle']);
/* U2-ADR-370 (08.09.2026): die zwei optionalen Modulfelder für einen periodischen Prüftermin —
   `pruefIntervallMonate` (die Zahl selbst, gültig nur als positive ganze Zahl) und `bezugsquelle`
   (ein Klartext-Satz, WORAUS die Pflicht stammt, z. B. eine Leitlinie — reine Anzeige-Information,
   der Kern liest sie nicht aus). Fehlt/ist ungültig eines der beiden: weder Fehler noch
   Bundle-Ablehnung, das Feld bleibt einfach leer — dieselbe defensive Bauart wie `sprache`/
   `eingelassenAm` oben. Kein eingebauter Bestand: Vivodepots eigene Module tragen dieselben zwei
   Felder wie jedes fremde, keine Sonderrolle. */
const LOGIK_DATEN_TYPEN = Object.freeze(['feld', 'verbinden', 'listenfeld', 'personenNamen', 'listenfeldPersonenNamen', 'listenfeldAlle', 'listenfeldAlleVerbunden']);
const LOGIK_BEDINGUNG_TYPEN = Object.freeze(['feldGleich', 'feldIn', 'listeEnthaeltTyp', 'und', 'oder', 'nicht']);
const LOGIK_FORMAT_TYPEN = Object.freeze(['liste', 'codeListeLabel', 'zeilen']);
const LOGIK_DOK_AUSGABE_SCHLUESSEL = Object.freeze(['h1', 'klasse', 'herkunftText', 'unterschrift', 'unterschriftErsatzHinweis', 'fussText', 'knopfAttr', 'dateiBasis', 'toolbarHinweis', 'karte', 'leereFragen', 'sheet', 'signedByPerson']);
/* U2-ADR-326 — `karte` beschreibt das Kaertchen, mit dem ein Auszug IM Bereich angeboten wird.
   Die Texte reisen als TEXTSATZ-KENNUNGEN, nicht als Klartext: ein Auszug verloere sonst seine
   Uebersetzbarkeit, sobald ein Sprachmodul andockt (dieselbe Trennung wie ueberall — Struktur im
   Bereichs-Modul, Text im Textsatz). Eine Kennung, die der Satz nicht kennt, liefert Leerstring;
   sie kann nichts anderes erreichen als STRINGS-eigene Schluessel. */
const LOGIK_KARTE_SCHLUESSEL = Object.freeze(['klasse', 'hinweisKennung', 'knopfKennung', 'zusatzKnoepfe']);
const LOGIK_KARTE_KLASSE_MUSTER = /^[a-z][a-z0-9-]*$/;
// v842 (D5): dokAusgabe.klasse eines Logikmoduls — ein oder mehrere Klassennamen, durch Leerzeichen getrennt.
const LOGIK_DOK_KLASSE_MUSTER = /^[a-z][a-z0-9-]*( [a-z][a-z0-9-]*)*$/;
const LOGIK_KARTE_KENNUNG_MUSTER = /^[A-Za-z][A-Za-z0-9_]*$/;
function _logikKarteLesen(da) {
  const k = da && da.karte;
  if (!k || typeof k !== 'object' || Array.isArray(k)) return null;
  if (typeof k.klasse !== 'string' || !LOGIK_KARTE_KLASSE_MUSTER.test(k.klasse)) return null;
  if (typeof k.knopfKennung !== 'string' || !LOGIK_KARTE_KENNUNG_MUSTER.test(k.knopfKennung)) return null;
  const hinweisKennung = (typeof k.hinweisKennung === 'string' && LOGIK_KARTE_KENNUNG_MUSTER.test(k.hinweisKennung))
    ? k.hinweisKennung : '';
  const zusatz = [];
  for (const z of (Array.isArray(k.zusatzKnoepfe) ? k.zusatzKnoepfe : [])) {
    if (!z || typeof z !== 'object') continue;
    if (typeof z.attr !== 'string' || !LOGIK_KNOPF_ATTR_MUSTER.test(z.attr)) continue;
    if (typeof z.kennung !== 'string' || !LOGIK_KARTE_KENNUNG_MUSTER.test(z.kennung)) continue;
    const klasse = (typeof z.klasse === 'string' && LOGIK_KARTE_KLASSE_MUSTER.test(z.klasse)) ? z.klasse : '';
    zusatz.push({ attr: z.attr, kennung: z.kennung, klasse: klasse });
  }
  return { klasse: k.klasse, hinweisKennung: hinweisKennung, knopfKennung: k.knopfKennung, zusatzKnoepfe: zusatz };
}
// knopfAttr landet ungeprueft in einem querySelectorAll-Attributselektor ('[data-' + knopfAttr + ']',
// s. Klickweg-Verdrahtung) — darum ein enger, sicherer Zeichensatz statt freiem String.
const LOGIK_KNOPF_ATTR_MUSTER = /^[a-z][a-z0-9-]*$/;
/* Die Kennung eines Logikmoduls (Befund LOGIK-KENNUNG-ROH-IM-TAG): sie steht als Teil eines Attributnamens im Markup der Karte
   und in einem Selektor, wenn das Modul kein eigenes knopfAttr nennt. Erlaubt ist, was dort nichts öffnen oder schließen kann:
   Buchstaben, Ziffern, Bindestrich, Unterstrich. Groß- und Kleinbuchstaben bleiben beide erlaubt, weil das Studio die Kennung
   als freien Text annimmt und Module mit solchen Kennungen im Umlauf sein können; Leerraum, Anführungszeichen, spitze Klammern,
   Gleichheitszeichen, Schrägstrich und Punkt nie (mit ihnen entstand schon bisher kein gültiger Attributname oder Selektor). */
const LOGIK_KENNUNG_MUSTER = /^[A-Za-z][A-Za-z0-9_-]*$/;
function _logikBedingungGueltig(bed, tiefe) {
  if (tiefe > 6) return false;   // gegen künstlich verschachtelte Bedingungsbäume, dieselbe Grössenordnung wie _MODUL_EINLASS_MAX_TIEFE
  if (!bed || typeof bed !== 'object' || LOGIK_BEDINGUNG_TYPEN.indexOf(bed.typ) < 0) return false;
  if (bed.typ === 'und' || bed.typ === 'oder') {
    return Array.isArray(bed.bedingungen) && bed.bedingungen.length > 0
      && bed.bedingungen.every((b) => _logikBedingungGueltig(b, tiefe + 1));
  }
  if (bed.typ === 'nicht') return _logikBedingungGueltig(bed.bedingung, tiefe + 1);
  if (bed.typ === 'feldGleich') return typeof bed.feld === 'string' && bed.feld;
  if (bed.typ === 'feldIn') return typeof bed.feld === 'string' && bed.feld && Array.isArray(bed.werte);
  if (bed.typ === 'listeEnthaeltTyp') return typeof bed.feld === 'string' && bed.feld && typeof bed.wertFeld === 'string' && bed.wertFeld;
  return false;
}
/* Kennt der KATALOG diesen Bereich? Anzeige-Index, volle Sektorenliste oder eingebaute Kennung —
   ein in DIESEM Produkt ersetzter Bereich zählt als vorhanden. Gilt an drei Stellen der
   Modul-Prüfung: der Zielbereich des Moduls und die Bereiche, auf die sein datenSchema zeigt
   (auch in `verbinden`-Teilen). Vorher fragten alle drei den Anzeige-Index — in Pro fiel damit der
   eigene Erbschein-Auszug durch, weil sein Schema auf advanceCare und people zeigt. */
function _sektorImKatalog(id) {
  if (_sektorAusKatalog(id)) return true;
  return BEREICH_IDS_EINGEBAUT.indexOf(id) >= 0;
}
/* Dieselbe Frage, mit der DEFINITION als Antwort statt einem Ja/Nein — die eine Auflösung, die
   „kennt dieses Produkt den Bereich?" von „zeigt dieses Produkt den Bereich?" trennt. Drei
   Quellen in der Reihenfolge ihrer Häufigkeit: der Anzeige-Index (Regelfall, eine Objektsuche),
   die volle Sektorenliste und die Bereichs-Registry. Die beiden letzten tragen genau die
   Bereiche, die der Anzeige-Filter eines Produkts aussortiert (U2-ADR-348: `bereichsErsatz`
   ersetzt die Bürger-Bereiche im Regal, entfernt sie aber nie aus dem Katalog).

   WER DIESE FUNKTION FRAGT, FRAGT NACH DATEN. Wer nach der Anzeige fragt, ruft `bereicheAlle()`
   oder liest `SEKTOR_BY_ID` — das bleibt der Index der Anzeige und wird hier nicht ersetzt. */
function _sektorAusKatalog(id) {
  if (!_datenSchluesselErlaubt(id)) return null;
  if (_eigenerWert(SEKTOR_BY_ID, id)) return SEKTOR_BY_ID[id];
  if (Array.isArray(SEKTOREN)) {
    const s = SEKTOREN.find((x) => x && x.id === id);
    if (s) return s;
  }
  if (Array.isArray(_BEREICHS_MODUL_REGISTRY)) {
    const r = _BEREICHS_MODUL_REGISTRY.find((x) => x && x.id === id);
    if (r) return r;
  }
  /* B12-Reparatur (19.09.2026), vierte Quelle: ein nativer Bereich, den DIESES Produkt gar
     nicht einbäckt (Pro bis auf `identity`), steht in keiner der drei Quellen oben, solange
     er nicht geweckt ist (s. Kopf-Kommentar an `_BEREICH_IDS_RUHEND`) — „entfernt sie aber nie
     aus dem Katalog" (Kommentar oben) stimmt seit dem additiven Modell nur noch mit dieser
     Quelle. `BEREICHE_NATIV_KATALOG` kennt nur die dreizehn nativen IDs, die Frage bleibt also
     auf sie beschränkt, keine neue Öffnung für andere IDs. */
  if (_BEREICHE_NATIV_DEFINITIONEN[id]) return _BEREICHE_NATIV_DEFINITIONEN[id];
  return null;
}
function logikModulPruefen(modul) {
  const verworfene = [];
  if (!modul || typeof modul !== 'object') return { gueltig: false, grund: 'kein-objekt', logik: null, verworfene };
  for (const k of Object.keys(modul)) {
    if (LOGIK_MODUL_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: k, grund: 'unbekannt' });
  }
  // Form der Kennung: LOGIK_KENNUNG_MUSTER (Befund LOGIK-KENNUNG-ROH-IM-TAG).
  if (typeof modul.id !== 'string' || !modul.id.trim() || modul.id.length > 100 || !LOGIK_KENNUNG_MUSTER.test(modul.id)) {
    return { gueltig: false, grund: 'id', logik: null, verworfene };
  }
  if (typeof modul.titel !== 'string' || !modul.titel.trim()) {
    return { gueltig: false, grund: 'titel', logik: null, verworfene };
  }
  /* VORHANDENSEIN IST EINE DATENFRAGE, SICHTBARKEIT EINE ANZEIGEFRAGE (Produktentscheidung
     16.09.2026: „alles muss drin sein"). Geprüft wird gegen den KATALOG (SEKTOREN, in dem eine
     ersetzte Bereichs-Definition weiter steht), nicht gegen den Anzeige-Index SEKTOR_BY_ID, den ein
     Produkt filtert. Sonst lehnte Pro die eigenen Ab-Werk-Auszüge des Hauses ab, weil ihr
     Zielbereich dort ersetzt ist — und die Bürgerin verlor sie beim Sichern, obwohl sie in ihrer
     Datei standen (Code-Review 16.09.2026, B13 und R1). Ein Modul auf einen Bereich, den es
     NIRGENDS gibt, wird weiterhin abgelehnt. */
  if (typeof modul.sektor !== 'string' || !_sektorImKatalog(modul.sektor)) {
    return { gueltig: false, grund: 'sektor', logik: null, verworfene };
  }
  if (typeof modul.herkunft !== 'string' || !modul.herkunft.trim()) {
    return { gueltig: false, grund: 'herkunft', logik: null, verworfene };
  }
  // Datenlesen-Schema: jeder Eintrag ein geschlossener typ, jeder genannte Sektor ein echter.
  // ANDERS als eine unbekannte Top-Level-/dokAusgabe-Schluessel (harmlos, wird nur gestrichen):
  // ein struktureller Fehler HIER weist das GANZE Bundle zurueck — genau die Enums, die
  // garantieren, dass ein Bundle niemals Code, nur Daten mitbringt, duerfen nicht mit
  // „teilweise angenommen" durchrutschen.
  let strukturFehler = false;
  const ds = modul.datenSchema;
  if (!ds || typeof ds !== 'object' || Array.isArray(ds)) return { gueltig: false, grund: 'datenSchema', logik: null, verworfene };
  for (const [schluessel, def] of Object.entries(ds)) {
    if (!def || typeof def !== 'object' || LOGIK_DATEN_TYPEN.indexOf(def.typ) < 0) {
      verworfene.push({ schluessel: 'datenSchema.' + schluessel, grund: 'typ' }); strukturFehler = true; continue;
    }
    let eintragOk = true;
    if (def.typ === 'verbinden') {
      if (!Array.isArray(def.teile) || !def.teile.length || def.teile.some((t) => !t || !_sektorImKatalog(t.sektor) || typeof t.feld !== 'string')) {
        verworfene.push({ schluessel: 'datenSchema.' + schluessel, grund: 'teile' }); strukturFehler = true; eintragOk = false;
      }
    } else if (!_sektorImKatalog(def.sektor) || typeof def.feld !== 'string') {
      verworfene.push({ schluessel: 'datenSchema.' + schluessel, grund: 'sektor-oder-feld' }); strukturFehler = true; eintragOk = false;
    }
    if ((def.typ === 'listenfeld' || def.typ === 'listenfeldPersonenNamen')
      && (!def.diskriminante || typeof def.diskriminante.feld !== 'string' || typeof def.diskriminante.wert !== 'string')) {
      verworfene.push({ schluessel: 'datenSchema.' + schluessel, grund: 'diskriminante' }); strukturFehler = true; eintragOk = false;
    }
    if (def.typ === 'listenfeldAlleVerbunden' && !_unterfelderGueltig(def.unterfelder)) {
      verworfene.push({ schluessel: 'datenSchema.' + schluessel, grund: 'unterfelder' }); strukturFehler = true; eintragOk = false;
    }
    // Jeder Name, der beim Zurücklegen eines Datensatzes zum Schlüssel wird (Feld, Teile, Unterfeld, Unterfelder,
    // Diskriminante), geht durch dieselbe Schlüsselprüfung wie der Bereich (LOGIKMODUL-ZIELBEREICH-PROTOTYP, Gegenlesung 05.12.).
    if (eintragOk) {
      const namen = [def.feld, def.unterfeld, def.diskriminante && def.diskriminante.feld]
        .concat(Array.isArray(def.teile) ? def.teile.map((t) => t && t.feld) : [])
        .concat(Array.isArray(def.unterfelder) ? def.unterfelder : [])
        .filter((n) => n !== undefined && n !== null && n !== '');
      if (namen.some((n) => !_datenSchluesselErlaubt(n))) {
        verworfene.push({ schluessel: 'datenSchema.' + schluessel, grund: 'schluessel' }); strukturFehler = true; eintragOk = false;
      }
    }
    // SENSIBEL-SCHRANKE (04.09.2026 — Nebenfund zur logikModul-vs-Konzept-
    // Messung). Bis hierhin prüfte kein Schritt, ob ein referenziertes Feld schema-seitig
    // `sensibel: true` trägt — anders als praktisch jeder andere Export-/Anzeige-Pfad im Kern
    // (`optionen.sensibel`-Gate, s. `feldIstSensibel`). Ein fremder Herausgeber konnte damit
    // still jedes sensible Feld in ein generiertes, druckbares Dokument ziehen.
    // GEMESSEN, nicht vermutet: der real genutzte Erbschein-Vorbereitungsauszug liest
    // `identity.nationality` (sensibel: true) — ein Rückbau auf „nie sensibel" hätte die
    // ausgelieferte Funktion gebrochen. Die Antwort ist darum ein AUSDRÜCKLICHES, geprüftes
    // Recht JE EINTRAG (`sensibelErlaubt: true`), kein stillschweigendes auf alle: ein Bundle
    // muss benennen, dass es weiß, was es liest — dieselbe Bauart wie eine Klausel, die einen
    // Zustand behauptet und dafür geprüft wird, statt ihn nur zu beanspruchen.
    // Geprüft wird der SCHEMA-Standardwert (`feld.sensibel`), NICHT `feldIstSensibel()`/eine
    // individuelle Bürger-Übersteuerung — die lebt in `data.sensibelFelder` des GERADE
    // geladenen Depots und macht die Prüfung eines Bundles sonst vom Zufall abhängig, welches
    // Depot beim Einlass gerade offen ist. `personenNamen`/`listenfeldPersonenNamen` bleiben
    // aussen vor: sie lösen Personen-Verweise zu NAMEN auf, keine Sachwerte — dieselbe Grenze,
    // die der Kern überall sonst zieht (Namen gelten nicht als sensibel). `listenfeldAlle`
    // (U2-ADR-287) liest dagegen einen ROHEN Feldwert je Zeile — dieselbe Gefahr wie `listenfeld`,
    // darum dieselbe Prüfstelle, nicht die Namens-Ausnahme. `listenfeldAlleVerbunden` liest mehrere
    // solche Werte je Zeile: geprüft wird jedes seiner Unterfelder.
    if (eintragOk && def.sensibelErlaubt !== true) {
      const felddefs = def.typ === 'verbinden' ? def.teile.map((t) => feldDefFuer(t.sektor, t.feld))
        : (def.typ === 'listenfeld' || def.typ === 'listenfeldAlle') ? [_listenUnterfeldDef(def.sektor, def.feld, def.unterfeld)]
        : (def.typ === 'listenfeldAlleVerbunden') ? def.unterfelder.map((u) => _listenUnterfeldDef(def.sektor, def.feld, u))
        : (def.typ === 'feld') ? [feldDefFuer(def.sektor, def.feld)] : [];
      if (felddefs.some((f) => f && f.sensibel === true)) {
        verworfene.push({ schluessel: 'datenSchema.' + schluessel, grund: 'sensibel-ohne-erlaubnis' });
        strukturFehler = true;
      }
    }
  }
  // Abschnitte/Blöcke: jeder Blocktyp muss der Kern kennen (MODUL_BLOCK_HANDLER), jede Bedingung/
  // Formatierung darin ein geschlossener typ.
  if (!Array.isArray(modul.abschnitte) || !modul.abschnitte.length) {
    return { gueltig: false, grund: 'abschnitte', logik: null, verworfene };
  }
  for (const [ai, abschnitt] of modul.abschnitte.entries()) {
    if (abschnitt && abschnitt.eingangsformel) continue;
    if (!abschnitt || !Array.isArray(abschnitt.bloecke)) { verworfene.push({ schluessel: 'abschnitte[' + ai + ']', grund: 'bloecke' }); strukturFehler = true; continue; }
    for (const [bi, blk] of abschnitt.bloecke.entries()) {
      const pfad = 'abschnitte[' + ai + '].bloecke[' + bi + ']';
      if (!blk || !_eigenerWert(MODUL_BLOCK_HANDLER, blk.typ)) { verworfene.push({ schluessel: pfad, grund: 'blocktyp' }); strukturFehler = true; continue; }
      if (blk.bedingung && !_logikBedingungGueltig(blk.bedingung, 0)) { verworfene.push({ schluessel: pfad + '.bedingung', grund: 'typ' }); strukturFehler = true; }
      if (blk.format && LOGIK_FORMAT_TYPEN.indexOf(blk.format.typ) < 0) { verworfene.push({ schluessel: pfad + '.format', grund: 'typ' }); strukturFehler = true; }
    }
  }
  if (strukturFehler) return { gueltig: false, grund: 'blockstruktur', logik: null, verworfene };
  // dokAusgabe: geschlossene Schlüsselmenge, KEIN extraHTML — das ist ein Funktions-Slot bei
  // internen Modulen (`da.extraHTML && da.extraHTML()`); ein Bundle kann keine Funktion liefern,
  // ein truthy Nicht-Funktions-Wert dort würde beim Rendern abstürzen. Bewusst verworfen, nicht
  // stillschweigend durchgereicht.
  const da = modul.dokAusgabe;
  if (!da || typeof da !== 'object' || typeof da.h1 !== 'string' || !da.h1.trim()) {
    return { gueltig: false, grund: 'dokAusgabe', logik: null, verworfene };
  }
  const sheet = _sheetDescription(da.sheet);
  if (da.sheet !== undefined && !sheet) verworfene.push({ schluessel: 'dokAusgabe.sheet', grund: 'form' });
  for (const k of Object.keys(da)) {
    if (LOGIK_DOK_AUSGABE_SCHLUESSEL.indexOf(k) < 0) verworfene.push({ schluessel: 'dokAusgabe.' + k, grund: 'unbekannt' });
  }
  if (da.unterschrift === false && (typeof da.unterschriftErsatzHinweis !== 'string' || !da.unterschriftErsatzHinweis.trim())) {
    return { gueltig: false, grund: 'unterschriftErsatzHinweis', logik: null, verworfene };
  }
  const logik = {
    id: modul.id.trim(), titel: modul.titel.trim(), sektor: modul.sektor,
    /* U2-ADR-326 — Name · Herkunft · Stand reisen MIT dem gepruesften Auszug, nicht nur im rohen
       Datensatz. Ein Verzeichnis, das eingelassene Templates auflistet, muss alle drei aus dem
       Template selbst lesen koennen; laegen sie nur im rohen Bestand, muesste jeder Leser den
       ungepruesften Datensatz anfassen — oder der Kern eine Liste fuehren, und dann kostete ein
       neues Template eine Zeile im Kern. Genau das soll es nicht. */
    herkunft: (typeof modul.herkunft === 'string' && modul.herkunft.trim()) || '',
    moduleVersion: Number.isInteger(modul.moduleVersion) ? modul.moduleVersion : null,
    eingelassenAm: (typeof modul.eingelassenAm === 'string' && modul.eingelassenAm.trim()) || '',
    sprache: (typeof modul.sprache === 'string' && modul.sprache.trim()) || '',
    // U2-ADR-370: pruefIntervallMonate/bezugsquelle reisen NUR strukturell geprüft mit — was
    // damit geschieht (Prüftermin anlegen), entscheidet logikModulPruefterminAnlegen, nicht hier.
    pruefIntervallMonate: (Number.isInteger(modul.pruefIntervallMonate) && modul.pruefIntervallMonate > 0)
      ? modul.pruefIntervallMonate : null,
    bezugsquelle: (typeof modul.bezugsquelle === 'string' && modul.bezugsquelle.trim()) || '',
    datenSchema: ds, abschnitte: modul.abschnitte,
    dokAusgabe: {
      // v842 (D5): klasse landet im class-Attribut des Dokuments — nur Klassennamen, sonst leer (vorher roh, ein
      // Anführungszeichen brach aus dem Attribut aus). fussText wird an der Senke maskiert (dokumentHTML).
      h1: da.h1.trim(), klasse: (typeof da.klasse === 'string' && LOGIK_DOK_KLASSE_MUSTER.test(da.klasse)) ? da.klasse : '',
      herkunftText: (typeof da.herkunftText === 'string' && da.herkunftText) || '',
      unterschrift: da.unterschrift !== false,
      unterschriftErsatzHinweis: (typeof da.unterschriftErsatzHinweis === 'string' && da.unterschriftErsatzHinweis) || '',
      extraHTML: null, fussText: (typeof da.fussText === 'string' && da.fussText) || '',
      // toolbarHinweisHTML wird NIE vom Bundle uebernommen (roh, landet unescaped in innerHTML —
      // s. dokumentOeffnen) — nur der Klartext-Schluessel toolbarHinweis, escaped hier eingebettet.
      toolbarHinweisHTML: (typeof da.toolbarHinweis === 'string' && da.toolbarHinweis.trim())
        ? '<p class="pv-dok-hinweis">' + escapeHTML(da.toolbarHinweis.trim()) + '</p>' : '',
      knopfAttr: (typeof da.knopfAttr === 'string' && LOGIK_KNOPF_ATTR_MUSTER.test(da.knopfAttr))
        ? da.knopfAttr : (modul.id.trim() + '-dokument'),
      dateiBasis: (typeof da.dateiBasis === 'string' && da.dateiBasis.trim()) || modul.id.trim(),
      karte: _logikKarteLesen(da),
      // P06 (04.11.2026): `leereFragen: 'sammeln'` — der Auszug druckt nur beantwortete Fragen und nennt die übrigen in einer
      // Zeile darunter (modulDokumentAbschnitte). Jeder andere Wert: wie bisher eine Lücke je Frage.
      leereFragen: da.leereFragen === 'sammeln' ? 'sammeln' : '',
      signedByPerson: da.signedByPerson === true,   // a document the person signs herself, not an extract (_logikModulGenerator)
      ...(sheet ? { sheet } : {}),   // without one of its own the document has the common sheet
    },
  };
  return { gueltig: true, grund: null, logik, verworfene };
}
function logikModulEinbetten(bestehende, neu) {
  return _einbettenMitFassung(bestehende, neu, (m) => m && m.id === neu.id);
}

/* U2-ADR-370 (08.09.2026, Produktentscheidung "modul prüftermin ja"): ein Modul MIT
   pruefIntervallMonate erzeugt bei Aufruf einen Dokument-Datensatz (quelle:'modul'), eines
   ohne erzeugt keinen. Kein Nachbau: reiner Aufruf von dokumentAnlegen, dieselbe Dedup-by-typ-
   Bauform wie dokumentAusErkennung — `typ` wird 'modul:' + Modul-Id, ein Namensraum, den kein
   Bestandstyp heute belegt. Felder werden nur aus 'feld'-Einträgen des datenSchema gezogen
   (Referenzen, keine Werte — dieselbe Regel wie überall am Dokument-Register). Wirft nie.
   `bezugsquelle` wird NICHT auf den Dokument-Datensatz übertragen — er hat kein passendes Feld
   dafür (DOKUMENT_FELDER_SETZBAR), das ist reine Modul-Anzeige-Information, kein Kern-Wissen.

   U2-ADR-373 (08.09.2026): DER AUFRUFORT ist `modulEinlassen` — „Annahme" IST der Einlass, es
   gibt in diesem Kern keinen zweiten, späteren Zustimmungsschritt für ein logikModul. Vor dem
   Einlass existiert das Modul im Depot nicht, also existiert auch kein Prüftermin dafür (Punkt 1
: nichts zu verbergen, nichts abzuschalten). Optionales drittes Argument `d` —
   dieselbe Migrations-Sicherheit wie `dokumentAnlegen`/`_dokumenteRoot`: `modulEinlassen` kann
   mit einem fremden `ziel` laufen (Ab-Werk-Nachlieferung während einer Migration, noch nicht das
   globale `data`), der Dedup-Check muss also GEGEN DASSELBE ZIEL prüfen, nicht global. Punkt 3
   (abschalten, nicht löschen: „pruefen, sagen, nicht sperren") braucht KEINEN
   eigenen Mechanismus — `dokumentSetzen(id, 'pruefIntervallMonate', 0)` entfernt den Rhythmus
   bereits generisch, der Datensatz (quelle/typ/felder) bleibt unverändert stehen.

   U2-ADR-375 (08.09.2026): EIN ZWEITER EINLASS DESSELBEN MODULS zog vorher NIE nach — der reine
   Dedup-by-typ oben liess einen bestehenden Termin unangetastet, auch wenn die neuere
   Modulfassung ein anderes `pruefIntervallMonate` mitbrachte (Gesetzesänderung, 12→6 Monate
   z. B.). „Das Modul bestimmt das WAS, die Bürgerin das OB": ein noch AKTIVER Termin (>0) zieht
   das neue Intervall nach; ein von der Bürgerin ABGESCHALTETER (0) bleibt abgeschaltet, IMMER —
   die 0 ist keine vergessene Zahl, sondern ihre Entscheidung, und die gewinnt gegen jede
   Modulfassung, ausnahmslos. S. den Riegel im Code unten für die Umsetzung. */
function logikModulPruefterminAnlegen(modul, jetzt, d) {
  try {
    if (!modul || typeof modul !== 'object' || typeof modul.id !== 'string' || !modul.id.trim()) return null;
    const iv = parseInt(modul.pruefIntervallMonate, 10);
    if (!(iv > 0)) return null;
    const typ = 'modul:' + modul.id.trim();
    const ziel = (d && typeof d === 'object') ? d : (typeof data !== 'undefined' ? data : null);
    if (!ziel) return null;
    const bestehende = Array.isArray(ziel.dokumente) ? ziel.dokumente : [];
    const vorhanden = bestehende.find((doc) => doc && doc.typ === typ);
    if (vorhanden) {
      // U2-ADR-375 (08.09.2026, nach Produktentscheidung): die 0 ist HIER kein
      // Zahlwert, sondern die Entscheidung der Bürgerin, den Termin abzuschalten — und diese
      // Entscheidung gewinnt gegen JEDE neuere Modulfassung, ausnahmslos. Nur ein noch AKTIVER
      // Rhythmus (>0) zieht das Intervall einer neueren Fassung nach ("das Modul bestimmt das
      // WAS, die Bürgerin das OB"); ein abgeschalteter bleibt abgeschaltet. Kein neuer
      // Datensatz entsteht hier — Aktualisierung geschieht IN PLACE am bestehenden. Eine ÄLTERE
      // Fassung erreicht diese Funktion gar nicht erst (modulEinlassen ruft sie nur bei
      // 'neu'/'aktualisiert' auf), darum kein zusätzlicher Riegel dafür nötig.
      if (parseInt(vorhanden.pruefIntervallMonate, 10) > 0) vorhanden.pruefIntervallMonate = iv;
      return null;
    }
    const felder = [];
    const ds = modul.datenSchema;
    if (ds && typeof ds === 'object') {
      for (const def of Object.values(ds)) {
        if (def && def.typ === 'feld' && typeof def.sektor === 'string' && typeof def.feld === 'string') {
          felder.push({ sektorId: def.sektor, feldId: def.feld });
        }
      }
    }
    return dokumentAnlegen({
      typ, name: (typeof modul.titel === 'string' && modul.titel.trim()) || typ,
      sektorId: (typeof modul.sektor === 'string' && modul.sektor) || '',
      pruefIntervallMonate: iv, felder, quelle: 'modul',
    }, jetzt, ziel);
  } catch (e) { return null; }
}

function _institutionsArtenAusDepotAnmelden(d) {
  let ziel = null;
  try { ziel = d || data; } catch (_) { ziel = d || null; }
  const liste = _depotModuleWirksam((ziel && Array.isArray(ziel.institutionsArten)) ? ziel.institutionsArten : [], 'institutionsArten');
  const registry = Object.create(null);
  INSTITUTION_ART_VERWORFEN.length = 0;
  let n = 0;
  for (const m of liste) {
    const geprueft = institutionsArtModulPruefen(m);
    if (!geprueft.gueltig) continue;
    for (const v of geprueft.verworfene) INSTITUTION_ART_VERWORFEN.push(v);
    for (const k of Object.keys(geprueft.arten)) registry[k] = geprueft.arten[k];
    n++;
  }
  _INSTITUTION_ART_MODUL_REGISTRY = registry;
  return n;
}

/* Die eine Leseregel für ein Label: eingebauter Satz zuerst (er ist nicht
   überschreibbar), sonst die Registry, sonst `null` — nie ein erfundener Text.
   Der eingebaute Text kommt aus dem Textsatz (U2-ADR-141). */
function institutionsArtLabel(kennung) {
  const ausSatz = textLesen('institutionsArt:' + kennung + '.label');
  if (ausSatz !== null) return ausSatz;
  const ausModul = _INSTITUTION_ART_MODUL_REGISTRY[kennung];
  return (typeof ausModul === 'string') ? ausModul : null;
}

/* Alle wählbaren Arten: die zwölf eingebauten, danach die angedockten in
   Registrierungs-Reihenfolge. Genau das, was die Auswahlmaske anbietet. */
function institutionsArtenAlle() {
  const raus = INSTITUTION_ART_EINGEBAUT.map((k) => ({ wert: k, label: institutionsArtLabel(k) || k }));
  for (const k of Object.keys(_INSTITUTION_ART_MODUL_REGISTRY)) {
    raus.push({ wert: k, label: institutionsArtLabel(k) || k });
  }
  return raus;
}

// Bürger-Labels zu den Institutions-Arten (E2 D3) — nur für die Auswahl in der Institutions-Eingabemaske.
// Seit 17.08.2026 (U2-ADR-142) liegen die Texte im Textsatz; dieses Objekt bleibt als
// Lese-Sicht für Bestandsaufrufer und wird AUS dem Satz gebaut, nicht daneben gepflegt.
const INSTITUTION_ART_LABEL = Object.freeze(Object.fromEntries(
  INSTITUTION_ART_EINGEBAUT.map((k) => [k, _textLesenOderRueckfall('institutionsArt:' + k + '.label', k)])));
/* NOTFALLKARTE UND ZUSCHNITT AUS MODULEN (23.12.2026, Entscheidung 19.12.2026). Welche Angaben auf der Karte stehen, welche Schalter es gibt,
   welches Blatt den Sensibel-Filter nicht braucht, was die Angehörigen-Sicht führt und wo Name, Personen und Instrumente wohnen, steht in
   den Modulen card-*. Sie haben eine eigene Region: Der Bau füllt sie allein mit den Moduldateien fester Pfade und bricht ab, wenn
   ein Rezept etwas anderes mitbringt (tools/lib/notfall-karte-module.js). Gelesen wird nur sie: nie AB_WERK_INHALT_QUELLEN, Depot,
   Mitschrift, Import oder Link. Sie macht kein Modul zu einem ab Werk.
   Alle Module gelten gemeinsam oder keines, je Kennung genau eines. Sonst gilt die Notkarte: Name und Notfallkontakte mit Nummer (Feld und
   Schalter nennt die Rolle `notfallKontakte` des Bereichs ab Werk), jedes Blatt mit Sensibel-Filter, die Angehörigen-Sicht leer.
   Probe: tests/notfall-karte-module.test.js. */
/* AB_WERK_CARD:BEGIN */
const AB_WERK_CARD = Object.freeze([]);
/* AB_WERK_CARD:END */
const _CARD_MODULES = _tiefEingefroren(((quellen) => {
  const formen = { fields: 'liste', switches: 'liste', default: 'objekt', 'recipient-sheet': 'liste', 'relatives-view': 'liste', places: 'objekt' };
  const aus = {};
  for (const k of Object.keys(formen)) {
    const treffer = quellen.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'card-' + k);
    const e = treffer.length === 1 ? treffer[0].eintraege : null;
    if (!e || typeof e !== 'object' || Array.isArray(e) !== (formen[k] === 'liste') || !Object.keys(e).length) return null;
    aus[k] = JSON.parse(JSON.stringify(e));
  }
  return quellen.length === Object.keys(formen).length ? aus : null;
})(AB_WERK_CARD));
/* The module `card` (2026-12-23) names the key under which a depot keeps the choice of the person (`store`), the texts, the names of the files and
   the id of the record. The key is saved in depots and never changes. Without it the choice cannot be read: then the card counts as incomplete,
   shows nothing the person may have switched off, and says that it is incomplete. */
const _CARD = Object.freeze(inhaltAusModul('card', 'objekt'));
const CARD_STORE = typeof _CARD.store === 'string' ? _CARD.store : '';
function _cardText(name) { const s = STRINGS[_eigenerWert(_CARD.texts || {}, name)]; return typeof s === 'string' ? s : ''; }
function _cardFileName(name) { const k = _eigenerWert(_CARD.files || {}, name); return k ? _dateinameWort(k) : ''; }
// How the card is handed out: per way the function of the format, the media type and the extension of the file.
function _cardWay(name) { return _eigenerWert(_CARD.ways || {}, name) || {}; }
function _cardIncompleteText() { return _cardText('incomplete') || STRINGS.anwendungUnvollstaendig; }
// The choice as saved: undefined = none saved, null = the default is still to come.
function _savedCardChoice(d) {
  const source = d === undefined ? (typeof data !== 'undefined' ? data : null) : d;
  return CARD_STORE && source && source[CARD_STORE] ? source[CARD_STORE].auswahl : undefined;
}
const CARD_COMPLETE = _CARD_MODULES !== null && CARD_STORE !== '';
const CARD_FIELDS = CARD_COMPLETE ? _CARD_MODULES.fields : Object.freeze([]);
const CARD_SWITCHES = Object.freeze((CARD_COMPLETE ? _CARD_MODULES.switches : [])
  .map((sch) => Object.freeze({ id: sch.id, etikett: () => STRINGS[sch.textSchluessel], felder: sch.felder })));
const CARD_DEFAULT = CARD_COMPLETE ? _CARD_MODULES.default : null;
// Ohne Module `null`: Es gilt die Vorgabe, sobald die Module da sind (cardChoice). Eine fehlende Auswahl heißt weiter „alles an“.
if (CARD_STORE) _depotSchluesselAnmelden(CARD_STORE, () => ({ auswahl: CARD_DEFAULT ? Object.assign({}, CARD_DEFAULT) : null }));
