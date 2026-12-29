function _schaleFingerabdruckEintragen() {
  _schaleFingerabdruck().then((hex) => {
    if (!hex) return;
    for (const el of document.querySelectorAll('[data-schale-fingerabdruck]')) el.textContent = hex.replace(/(.{4})(?!$)/g, '$1 ');
  }).catch(() => undefined);
}
function fassungAnzeige() {
  return BUILD_VERSION + '.' + String(SCHALEN_STAND).replace(/^v/, '');
}
// (18.09.2026): beide Linien brachten ihre eigene Erhöhung unabhängig voneinander (Schnitt v734,
// Verschluss v743) — hier zur gemeinsamen v744 zusammengeführt, Zuteilung.
// Vorige (Schnitt-Linie, v734): v731 doppelt vergeben (vdm4-lese-app-trennung-2026-09-17), hier
// hochgezählt statt Commits umgeschrieben. Die Ab-Werk-Auszüge (Erbschein, Beratungshilfe) liefen damals über eine eigene
// Konstante im Kern; beide sind seit Schema 87 Templates im Rezept (Historie: git log der Region).
// Der eigentliche Schnitt (BUERGERMODUL_BUENDEL/BEREICH_QUELLEN_EINGEBAUT entfernt) trägt v735.
// Vorige (Verschluß-Linie, v743): Sitzungskürzel
// angeglichen (10.09.2026): 26 Sitzungskürzel-Stellen und drei Rollen-Nennungen
// kamen mit der älteren Basis eines Zweigs zurück, nachdem der Kern sie am selben Tag verloren hatte.
// Präfix weg, Titel und Datum bleiben — dieselbe Regel wie im ganzen übrigen Kern.
// Der Namens-Wächter fängt Personenname und Rollenbezeichnung, aber KEINE Sitzungskürzel:
// deshalb kamen sie unbemerkt durch, und deshalb braucht er sie als eigene Achse.
// Vorige: v660.   // ⚠ mit sw.js CACHE gemeinsam hochzählen — „White
// Label bis ins PDF" (10.09.2026): Transportweg-Fix (_letztesBrandingOderAbWerk,
// AB_WERK_BRANDING_PRODUKT/AB_WERK_RECHTSRAUM_PRODUKT nehmen jetzt denselben Lesepfad wie die
// Vor-Depot-Konfiguration), Reichweite bis ins PDF/ICS/Dateinamen (_markeFarbePrimaerHex/
// _markeFarbeSekundaerHex/_dateiNamePraefix, drawFlowSheet zeigt jetzt
// _markeName()+Markenfarben statt des Literals 'VIVODEPOT'), Herkunftsort (Einstellungen → Recht,
// data-herkunftsort — der einzige erlaubte Ort für die Wortmarke, EUPL-Art.-5-Hinweis + Impressums-
// link, HERKUNFT_LINK). fussFirma entfernt (an den Herkunftsort konsolidiert). Gemessen,
// nicht behoben: 122 verbleibende blanke „Vivodepot"-Stellen ehrlich als REST-OFFEN geführt (Bericht
// white-label-reichweite-2026-09-10.md), darunter .welcome-wort (dokumentierte Ausnahme, UX-Konzept
// §9/§12) und die Lese-App (bekam im selben Auftrag Branding nachgezogen, s. u.). Vorige: v659.
// „Produkt ist eine Datei" (10.09.2026): _vorDepotSkriptLaden nutzt
// window.__vorDepotKonfiguration direkt, wenn es bereits ein Array ist (ein eingebackenes
// Inline-<script id="vor-depot-konfiguration"> hat es dann gesetzt), statt es unter file://
// unbedingt zu verwerfen — der Konfektionierer bäckt die Vor-Depot-Konfiguration seitdem in
// eine neue AB_WERK_VOR_DEPOT_KONFIGURATION-Region, keine Begleitdatei mehr. Vorige: v658.
// „notiz bleibt Notiz" (10.09.2026): vierter Kennung-Prüfer _istBereichsErsatzFeldKennung,
// Vorige (v652, 10.09.2026): „zwei ungebaute Achsen" — die zwei Ab-Werk-Regionen oben
// ungebaute Achsen" (10.09.2026): zwei neue Ab-Werk-Regionen, wörtlicher Spiegel
// von AB_WERK_SPRACHE_PRODUKT — `AB_WERK_BRANDING_PRODUKT` (die Marke ab Werk,
// s. dort) und `AB_WERK_RECHTSRAUM_PRODUKT` (zweites, nicht-deutsches Fach in
// _RECHTSRAUM_MODUL_REGISTRY; reserviert ist der Code jedes Ab-Werk-Moduls, kein fester — R1, 09.10.2026 —
// Rot-Beweis in der Probe zur Rechtsraum-Achse). Beide Regionen sind `null` im
// nativen Gerüst, wirken nur in einem konfektionierten Produkt. Befund, gemeldet, nicht behoben:
// die Branding-Achse kommt textlich an (_markeName/_markeDomain), aber NICHT visuell —
// brandingAnwenden/_markeAnzeigeAnwenden lesen nie aus der Ab-Werk-Saat, nur aus einem echten
// Depot-Modul; _markeAnzeigeAnwendens `name === nativerName`-Zweig hält seither JEDES Produkt
// ohne Depot-Modul für "die eingebaute Vivodepot-Marke" — s. Bericht
// zwei-ungebaute-achsen-2026-09-10.md.
// wörtlicher Spiegel der drei bestehenden (_istBereichLabelKennung/_istSektionLabelKennung/
// _istModulfeldKennung) — öffnet <bereichId>.<feldId>.label für ein fest benanntes, nicht
// tpl_-präfigiertes bereichsErsatz-Feld (notiz, alle sieben Pro-Bereiche).
// Vorige: v649 (10.09.2026) — „Die
// 56 Pro-Felder in die sieben Pro-Bereiche" (10.09.2026): 56 Felder + 18 Sektionen
// strukturell in die sieben Pro-Bereiche eingebaut (vorher nur die Vorlage, ein Feld je Bereich
// sichtbar); navUnterzeile-Getter in fertigerBereich UND in _bereichAusBuendelErzeugen (zwei
// verschiedene Andock-Wege); lebendiger Textsatz-Getter für Sektion/Feld/UnterFeld/Option eines
// bereichsErsatz-Sektors (_bereichsErsatzFelderLebendigMachen, vorher gar nicht vorhanden); die
// geteilte Modul-Einlass-Validierung (_MODULFELD_KENNUNG/_MODULOPTION_KENNUNG/
// _istSektionLabelKennung) um Sektion-/UnterFeld-/Options-Kennungen erweitert, mit derselben
// Grenze wie beim Bereichs-Label (BEREICH_IDS_EINGEBAUT) — nur an der NEUEN, schrägstrich-
// tragenden Form, die Basisform bleibt unverändert offen (A491, Wizard-tpl_-Felder). Ein
// latenter TDZ-Fund (zweiter Fall nach _BEREICH_ID_FORM, 08.09.2026): TEXTSATZ_ARTEN_ASSISTENT/
// _FELD standen ~500 Zeilen nach ihren Verbraucherinnen — ein gebackenes Sprachmodul mit eigener
// tpl_-Feldkennung hätte den TOP-LEVEL-Boot-Seed real erreicht, ReferenceError; jetzt davor.
// IM SELBEN ZUG (10.09.2026, „367 ADRs"): sieben interne
// Pfad-/Ablageort-Verweise in Kommentaren durch die Beschreibung des Befunds ersetzt — kein
// Pfad mehr im öffentlichen Repo-Inhalt, kein Verhalten geändert. Beide Züge trugen
// unabhängig v648; beim Bündeln zusammengeführt und gemeinsam auf v649 gehoben (
// 10.09.2026 nachts) — die Standzahl wird beim LANDEN genommen, nicht beim Schreiben.
// „Bereichsschnitt und Unterzeilen" (09.09.2026): Bereichsschnitt (krisenvorsorge →
// alltag, sozialversicherung → gesundheit-krisen), 26 neue navUnterzeile-Textsatz-Kennungen
// DE+EN, .nav-item-sub auf --fs-xs, fünf Gruppentitel neu (Vorlage
// navigations-unterzeilen-entwurf-2026-09-09.md). Vorige: v645 → v646 — W-8-Doppelerfassung (08.09.2026): finanzen.steuerid.label DE+EN auf Plural ("Steuer-IDs / Steuernummern" / "Tax IDs / tax numbers"), unterscheidet sich jetzt vom Unterfeld finanzen.steuerid/nr.label (v642); Rebase-Zusammenführung (08.09.2026, Standzahl-Kollision v639 aufgelöst, s. tools/standzahl-frei-pruefen.js): U2-ADR-398 (kanon-Zweig, "das gekuendigte Zimmer"): data.abWerkMitschrift schreibt Bereich/Logikmodul/Sprache beim Anlegen mit (Rangfolge: lebendiges Ab-Werk gewinnt immer, Mitschrift nur ohne es), _abWerkStrukturInsDepot() in depotAnlegen(), unbedingter Export-Ausschluss (auch bei sensibel:true); "Pro-EN-Rubriken-Ruecknahme" (08.09.2026): `_bereichAusBuendelErzeugen` haengt bereichsErsatz.neu-Sektoren jetzt denselben lebendigen `_bereichLabelText`-Getter an wie der Andock-Weg (bereichsModulPruefen) — ein Schnappschuss (JSON.parse(JSON.stringify)) trug bisher nur den deutschen Fixture-Text, EN-Rubriken-Kennungen im bereits vorhandenen EN-Sprachmodul blieben unerreichbar (Pro-en zeigte 0/6 englisch statt 6/6, der Auftrag "Pro-Achse englisch" war still zurueckgedreht). NICHT die sechs pro-*.label-Kennungen in AB_WERK_TEXTSATZ_DE gelegt (ausdruecklich ausgeschlossen — Modulwissen gehoert nicht in den Kern), sondern nur der bereits bestehende Mechanismus wiederverwendet. Nur fuer bereichsErsatz-Sektoren, native Sektoren unangetastet; (08.09.2026): "Pro-Achse

  // englisch" (08.09.2026): `_BEREICH_ID_FORM`/`BEREICH_IDS_EINGEBAUT` von ihrer alten Stelle (rund
  // 2500 Zeilen weiter unten) direkt vor `_istBereichLabelKennung` gezogen — ein gebackenes
  // Sprachmodul mit einer `<bereichId>.label`-Kennung ließ den TOP-LEVEL-Boot-Seed
  // (`_textsatzAbWerkRegistrySeed()`) diese Funktion VOR der alten Stelle erreichen, ReferenceError
  // in der temporalen Totzone. Reiner Ortswechsel, keine Verhaltensänderung für jeden bestehenden
  // Aufrufer (v638); U2-ADR-421-Nachtrag (08.09.2026, „Pro-Produkt ersetzt statt ergänzt"): vierte Ab-Werk-Region AB_WERK_BEREICHS_ERSATZ (Zuweisung an BUERGERMODUL_BUENDEL.bereichsErsatz, Identität gewahrt) + Funktion _abWerkVorlagenInsDepot (speist _templateFelderUebersetzen, Struktur gehört zur Datei — Aufruf/Verdrahtung in depotAnlegen() liegt bei e2s Zweig/dem, nicht hier) (v638); U2-ADR-421-Nachtrag Fund aus dem echten Browser: _bereichAusBuendelErzeugen übernimmt jetzt roh.sektionen[].label (Rückfall auf die Sektions-ID) — eine Sektions-Hülle ohne Label brach renderSektor(), seit dem 07.09. ausgeliefert und nie aufgefallen, weil bis heute niemand einen bereichsErsatz-Sektor tatsächlich gerendert hat (v639); U2-ADR-421-Nachtrag-Korrektur: derselbe Rückfall lief zuerst VOR _textsatzAufSektorenAnwenden und traf darum ALLE dreizehn nativen Sektoren (_bereichAusBuendelErzeugen ist der geteilte Boot-Erzeuger, nicht bereichsErsatz-exklusiv) — jede Sektions-Beschriftung fiel auf ihre rohe ID zurück, vom vollen Suite-Lauf gefangen (textsatz-eingebaut-lesen-generator/-mechanismus/identitaet-sektor). Rückfall jetzt NACH dem Textsatz-Lauf, nur wenn dieser nichts gefüllt hat (v640); U2-ADR-375: der zweite Einlass desselben Moduls zieht ein neues pruefIntervallMonate nach, ausser die Buergerin hat abgeschaltet — die 0 gewinnt gegen jede Modulfassung (v631); 8: Deutsch wird ein Sprachmodul wie Englisch (U2-ADR-359), Einlassweg fuer ein Erscheinungs-Modul (U2-ADR-351 §8), produkt-konfektionieren.js und die vier Produkte VD Privat/Pro DE/EN real erzeugt (U2-ADR-360 §8), v515-Grundlinie + Vergleich + Testdepot der DoD-Abnahme (U2-ADR-361), die scharfe Baukasten-Abnahme konfektioniert gegen nativ, der umgedrehte Waechter (Modulnutzlast muss Produkte unterscheiden) (v628); U2-ADR-370: 'modul' als DOKUMENT_QUELLE, zwei optionale Modulfelder für den periodischen Prüftermin, eine neue, bewusst unverdrahtete Anwendefunktion (s. deren eigener Kopf-Kommentar) (v626); U2-ADR-337: EN-Sprachmodul bekommt Regeln-Kopf; U2-ADR-338: STEP_SETS.vm-Schluesselweg; U2-ADR-343: 39 amtlich uebernehmbare Wortlaute mechanisch belegt; U2-ADR-344: BMJ-Dokumente hinter der Buendel-Anwendung; U2-ADR-345: vier Dokumentmodule + STANDARD_VORLAGEN verlassen den nativen Block; U2-ADR-346: fünf WIZARDS real ins Buendel (v610), vier rohe C1-Steuerzeichen im Buendel-Merge auf \u-Escape nachgezogen (v611); U2-ADR-348: bereichsErsatz — Struktur-Achse, Tausch statt Ergänzung (v613): sechs Züge in einem Gate, Umbenennung „Bereiche" wiederhergestellt (v614); U2-ADR-250-Nachtrag: Wizard-Feld gegen Situations-Erlaubnisliste (v615); U2-ADR-351: fünf Schriftgrad-Rollen-Token + eine neue, bewusst unverdrahtete Anwendefunktion (s. deren eigener Kopf-Kommentar), .sektion-titel an allen vierzehn Abschnitts-Überschriften (v616, Standzahl provisorisch — löst beim final auf); U2-ADR-354: „Weitere Bereiche" — eigenes Template-Verzeichnis in der Seitenleiste (v620); U2-ADR-351 Zug 2: Einlassweg für ein Erscheinungs-Modul, EINLASS_REGISTER-Eintrag „erscheinung" verdrahtet; U2-ADR-353/357: die zwei Ab-Werk-Vorlagen bekommen Textsatz-Kennungen, Lese-App-Erzeuger; 5: vier Züge in einem Gate (v621); „blattformat": dreizehntes EINLASS_REGISTER (nach `erscheinung`), fünf Blatt-Zeichenfunktionen lesen es (v622); U2-ADR-363 (Zug 2, 07.09.2026): textLesen() faellt nicht mehr auf TEXTSATZ_EINGEBAUT zurueck, Ab-Werk-Saat fuer DE (aus TEXTSATZ_EINGEBAUT abgeleitet, keine Kopie) und EN-Vordepot, PRE_DEPOT_EN entfernt, 151 amtliche OFFEN_JURISTISCH-Kennungen in beiden Sprachmodulen auf Deutsch, sichtbarer Vermerk + AMTLICHE_UEBERSETZUNG_FESTSTELLUNG (alle vier Dokumente heute ohne Beleg) (v623); nach Geschaeftsstrang-Fund (BMJ liefert PV/VV selbst zweisprachig): „ohne Feststellung kein Vermerk, kein Vorgabewert" jetzt explizit im Kopf-Kommentar an AMTLICHE_UEBERSETZUNG_FESTSTELLUNG (v624): ICS-PRODID und PDF-Titel nennen das erzeugende Produkt (RFC 5545), der Marken-Platzhalter wird nie mehr gebeugt — exportBereichPdfUntertitel nennt die Marke gar nicht mehr, DE und EN gleichgezogen (v625); U2-ADR-367 (Zug 3, Besitz-Zug): AB_WERK_TEXTSATZ_DE (vormals TEXTSATZ_EINGEBAUT) wird selbst zum deutschen Sprachmodul (modulTyp/sprache/moduleVersion/anbieterId/regeln/texte statt einer flachen Tabelle, aus der eines abgeleitet wurde) — Kern, Werkzeuge und Proben lesen Werte jetzt ausschließlich über .texte, kein Ableiten mehr zur Laufzeit (v629); U2-ADR-371 + U2-ADR-374: identitaet.einfuehrungstext/profilfoto.hint von „Ihres Vivodepots" (Genitiv, gebeugtes Literal) auf „Ihres Depots" (generisch, markenunabhängig) — DE+EN+Lese-App, dazu ein Bestands-Wächter gegen künftige gebeugte Marke-Literale (v630); Ab-Werk-Rangfolge (U2-ADR-387, 08.09.2026): logikModul bekommt dieselbe Drei-Stufen-Ordnung wie textsatz — Saat, dann signiertes Vor-Depot-Buendel, dann die Wahl der Buergerin. _abWerkLogikModule ist ein eigener Script-Global neben data, nie Teil des Depots; sieben Inline-Lesestellen auf _logikModuleAlle() gezogen, Waechter gegen die achte (v632); U2-ADR-384 (08.09.2026): Vivodepots eigene Marke wird AB_WERK_BRANDING — dieselbe Ab-Werk-Saat wie Sprache und Rechtsraum, durch dieselbe brandingModulPruefen wie eine fremde Marke, ohne Signatur (konfektionieren ist nicht einlassen). Der hartcodierte Rueckfall ist damit nachweislich unerreichbar, nicht nur unwahrscheinlich (v633); U2-ADR-382 (Besitz-Zug, wie U2-ADR-367 für Sprache): RECHTSRAUM_KATALOG wird selbst das deutsche Rechtsraum-Modul (modulTyp/rechtsraum/moduleVersion/anbieterId/typen statt einer instrument-geschluesselten Tabelle), ab Werk ohne Signatur in _RECHTSRAUM_MODUL_REGISTRY['DE'] gesaet, Weg A (TA-signiert) unangetastet — zwei Funde beim Bau behoben: DE-Reservierung an der Depot-Anmelde-Schreibstelle, _rechtsraumVorschlagswert zaehlt die Ab-Werk-Saat nicht mehr mit (v634); U2-ADR-382-Nachtrag: RECHTSRAUM_KATALOG auf e2s Ab-Werk-Namenskonvention umbenannt (AB_WERK_RECHTSRAUM_DE) — sein Wächter erkennt Ab-Werk-Konstanten nur ueber das Namensmuster, keine Ausnahmeliste; totes Migrationswerkzeug rechtsraum-katalog-ins-buendel-schreiben.js entfernt (warf seit seiner eigenen U2-ADR-352-Ausfuehrung) (v635); U2-ADR-388: UX/Erscheinung gemessen vollstaendig — Mechanismus verdrahtet und gewirkungsgeprueft, kein Ab-Werk-Artefakt aus sachlichem Grund (Rolle erbt von der Basis-Skala, kein absoluter Wert wie Branding-Farben), stale Kopf-Kommentar an erscheinungAnwenden korrigiert (v636); U2-ADR-387-Nachtrag (08.09.2026, "Antwort ist (d)"): das Einbacken selbst — AB_WERK_SPRACHE_PRODUKT/AB_WERK_BEREICH_QUELLEN/AB_WERK_LOGIK_MODUL_QUELLEN als markierte Regionen in produkt-konfektionieren.js gebacken statt als Begleitdatei kopiert, Bereichs-Saat läuft VOR Logikmodul-Saat (ein Pro-Logikmodul referenziert seinen eigenen Sektor), TDZ-Fang für den allerersten _logikModulAbWerkSeed()-Aufruf (v634)
/* ── heuteLokal — die eine Zeitquelle für Kalendertage ────────────────────────
   REGEL: Ein Kalendertag für Menschen ist LOKAL. Nur Zeitpunkt-Vergleiche gehören
   nach UTC. Und Kalendertage werden als ZEICHENKETTE verglichen (ISO ist dafür
   sortierbar gebaut), nie als Date gegen Date.now() — sonst kommt die Zone durch
   die Hintertür zurück.

   WARUM: `new Date().toISOString().slice(0,10)` liefert den Tag in UTC. Berlin liegt
   auf UTC+2 — zwischen 00:00 und 02:00 Ortszeit ist das der VORTAG. Wandert der Wert
   in ein gespeichertes Feld, trägt das Depot der Bürgerin ein falsches Datum, und
   niemand merkt es je. Zwei Zeugen, also eine Klasse: die Geräterunde v76 fand
   denselben Fehler als Speicher-Blocker (nachts 0–2 Uhr galt der heutige Tag als
   Zukunft und wurde abgelehnt), und der BUILD_DATUM-Wächter vom 26.07. trug ihn erneut.

   ⚠ DIES IST EINE BENANNTE KOPIE von `heuteLokal` aus scripts/build-datum-kern.js.
   Sie ist unvermeidbar: vivodepot.html ist eine Single-File-App ohne Bauschritt und
   kann nichts importieren — dieselbe Lage wie bei CRYPTO_VERSION_AKTUELL, das in sechs
   Dateien als eigenes Literal liegt. Was vermeidbar ist, ist ihr Auseinanderlaufen:
   Eine Probe prüft beide Fassungen auf Zeichengleichheit.
   Wer eine ändert, ändert beide.
   ──────────────────────────────────────────────────────────────────────────── */
function heuteLokal(d = new Date()) {
  return [d.getFullYear(),
          String(d.getMonth() + 1).padStart(2, '0'),
          String(d.getDate()).padStart(2, '0')].join('-');
}
