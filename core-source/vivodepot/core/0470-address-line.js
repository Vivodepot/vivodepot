/* Two parts of an address as one line (`parts`: the part of an address -> its text). Their order is that of the legal area: a rule with named groups
   gives it, otherwise the order of the parts in the module of the areas. Between them stands `between` from the rule, otherwise a space. */
function _addressLine(rule, parts, between) {
  const ofLine = (names) => names.filter((part) => Object.keys(parts).includes(part));
  let named = [], sign = ' ';
  try {
    const address = _rechtsraumModulDerZusammenstellung().regeln.anschrift;
    if (between && typeof address[between] === 'string') sign = address[between];
    named = ofLine(Object.keys(new RegExp('|' + address[rule]).exec('').groups || {}));
  } catch (_) { named = []; }
  const order = named.length === 2 ? named : ofLine(Object.keys(ADDRESS_FIELDS));
  return order.map((part) => parts[part]).filter(Boolean).join(sign);
}
const _townLine = (code, town) => _addressLine('plzOrt', { postcode: code, town });
const _streetLine = (street, number) => _addressLine('strasseNr', { street, number }, 'strasseNrTrennzeichen');
/* U2-ADR-467, Punkt 7 auf dem Blatt: eine bisherige Zeile mit `ersetztDurch` (Identität: streetAddress durch Straße und
   Hausnummer, postcodeCity durch Postleitzahl und Ort; Person: adresse durch alle vier Teile) entfällt aus PDF und Zusammenfassung
   erst, wenn JEDER ersetzende Teil eingetragen ist. Ein einzelner Teil (nur der Ort) lässt die alte Zeile stehen, sonst ginge die
   bisherige Anschrift vom Blatt, ohne dass die neue vollständig ist. `wert(k)` liefert den Rohwert des Teils. */
function feldDurchTeileErsetzt(feld, wert) {
  const ersetzt = feld && feld.ersetztDurch;
  if (!Array.isArray(ersetzt) || !ersetzt.length) return false;
  return ersetzt.every((k) => { const v = wert(k); return typeof v === 'string' ? v.trim() !== '' : (v != null && v !== ''); });
}
/* U2-ADR-467: die EINE Leseregel für eine Anschrift in Ausgaben (Exporte, Dokumentsätze, Blätter). Bestätigte Teile gehen
   vor; trägt der Träger keinen einzigen, gilt die bisherige Zeile — so geht auf dem Blatt nichts verloren. Vorschläge
   zählen nie: sie stehen in keinem Feld. Träger: 'identity' (aus `quelle.sektoren.identity`) oder ein Personen-Eintrag.
   `vollstaendig` sagt, ob alle vier Teile da sind — ein Standard, der sie getrennt verlangt, fragt das. */
function anschriftFuerAusgabe(traeger, quelle) {
  const t = (v) => (typeof v === 'string' && v.trim()) ? v.trim() : '';
  const q = quelle || data || {};
  const identitaet = !!traeger && traeger === _BEREICH_ORTE.person;
  const src = identitaet ? ((q.sektoren && q.sektoren[traeger]) || {}) : ((traeger && typeof traeger === 'object') ? traeger : {});
  const teile = {}, A = ADDRESS_FIELDS;
  const streetLine = () => _streetLine(teile[A.street], teile[A.number]);
  const townLine = () => _townLine(teile[A.postcode], teile[A.town]);
  for (const k of ANSCHRIFT_TEILE) if (t(src[k])) teile[k] = t(src[k]);
  /* Rückfall nach `ersetztDurch` an den bisherigen Feldern — dieselbe Angabe, die PDF und Zusammenfassung lesen: eine
     bisherige Zeile gilt, solange einer der Teile fehlt, die sie ersetzen. Identität je ZEILE (streetAddress durch Straße und
     Hausnummer, postcodeCity durch Postleitzahl und Ort); Person als Ganzes (adresse durch alle vier). Nur der Ort lässt so
     nie die bisherige Anschrift fallen. Ohne Angabe am Feld bleibt die Zeile — lieber doppelt als verloren. */
  const bleibt = (feld, alt) => !!alt && !feldDurchTeileErsetzt(feld, (k) => src[k]);
  let strasseNr, plzOrt;
  const zeilen = {};   // die bisherigen Zeilen, die weiter gelten, unter ihrem Feld
  if (identitaet) {
    const [feldStrasse, feldOrt] = _BEREICH_ORTE.anschriftAlt || [];
    const altStrasse = t(src[feldStrasse]), altOrt = t(src[feldOrt]);
    const strasseBleibt = bleibt(_feldDef(traeger, feldStrasse), altStrasse);
    const ortBleibt = bleibt(_feldDef(traeger, feldOrt), altOrt);
    if (strasseBleibt) { delete teile[A.street]; delete teile[A.number]; }
    if (ortBleibt) { delete teile[A.postcode]; delete teile[A.town]; }
    strasseNr = strasseBleibt ? altStrasse : streetLine();
    plzOrt = ortBleibt ? altOrt : townLine();
    if (strasseBleibt) zeilen[feldStrasse] = altStrasse;
    if (ortBleibt) zeilen[feldOrt] = altOrt;
  } else {
    const adresseFeld = MENSCHEN_REGISTER_FELD.unterFelder.find((u) => u.ersetztDurch), former = adresseFeld && adresseFeld.id;   // the former line
    const alt = former ? t(src[former]) : '';
    if (bleibt(adresseFeld, alt)) { for (const k of ANSCHRIFT_TEILE) delete teile[k]; }
    strasseNr = Object.keys(teile).length ? streetLine() : alt;
    plzOrt = Object.keys(teile).length ? townLine() : '';
    if (alt && !Object.keys(teile).length) zeilen[former] = alt;
  }
  return { teile, postcode: teile[A.postcode], town: teile[A.town], getrennt: Object.keys(teile).length > 0, strasseNr, plzOrt, zeile: listedAsData([strasseNr, plzOrt].filter(Boolean)),
    vollstaendig: ANSCHRIFT_TEILE.length > 0 && ANSCHRIFT_TEILE.every((k) => teile[k]), felder: { ...teile, ...zeilen } };   // `felder`: was gilt, je Feld
}
/* Schema 88: alte und neue Schlüssel des Personenregisters (Stufe 87 -> 88, b16-Import, Textkennungs-Rückweg), aus dem Modul
   `bereich-ablauf` (personEntries.previousKeys). Ohne sie hebt der Kern kein älteres Depot (_altbestandVollstaendig). */
const PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88 = PERSON_ENTRIES.previousKeys || Object.freeze([]);

/* ── ALT-LABEL-REGISTER — was ein entferntes Feld hinterlässt ──────────────────────────
   Wird ein Feld aus dem Modell entfernt, bleiben seine WERTE im Depot stehen
   (Verwaisungsregel: Bürgerdaten werden nie gelöscht). Was verschwindet, ist die FRAGE —
   das Label. Und ohne die Frage sagt der Wert nichts.

   Belegt am 23.07.2026 an den fünf `ki_verhalten_*`: Der gespeicherte Code `familie`
   kommt in VIER dieser Felder vor und bedeutet jedes Mal etwas anderes —
   „Familie entscheidet", „die ganze Familie und enge Freunde", „die Familie soll das
   entscheiden". Eine Bürgerin, die viermal `familie` läse, hätte weniger als nichts:
   vier gleich aussehende Einträge mit verschiedener Bedeutung. Darum trägt das Register
   die OPTIONSLABELS je Feld mit, nicht nur das Feld-Label — sonst verschiebt es das
   Problem nur eine Ebene nach oben.

   GEERNTET, SOLANGE DIE QUELLE STAND: Alle zehn Einträge sind aus den noch vorhandenen
   Lese-App-Deklarationen und einem historischen Commit erzeugt, nicht abgetippt. Ab jetzt
   ist es einfach, in Zukunft schwer: Wird ein Feld künftig aus BEIDEN Apps entfernt, ohne
   dass jemand daran denkt, ist sein Label nur noch über `git log -S` beschaffbar — und das
   setzt voraus, dass jemand weiß, dass er suchen muss.

   DIE EINTRÄGE STEHEN IM MODUL (22.12.2026): Inhalts-Modul `fruehere-felder`, je Eintrag Bereich, Tag, ADR und das Feld samt Beschriftung.

   NUR ANWACHSEND. Ein Eintrag wird nie geändert und nie entfernt: Er beschreibt einen
   Zustand der Vergangenheit, und der ändert sich nicht. Ein Feld zu entfernen HEISST,
   seinen Registereintrag zu schreiben (U2-ADR-096, Konformitätsklausel).

   Die Ansicht „Frühere Angaben", die daraus liest, ist bewusst NICHT Teil dieses Schritts
   (Produktentscheidung, 23.07.): Sie wird durch Warten nicht teurer, und der Branch trägt bereits den
   Vorsorge-Umbau und die Lese-App-Parität. Das Register ist die Ernte, die Anzeige folgt. */
const ALT_LABEL_REGISTER = inhaltAusModul('fruehere-felder', 'liste');

function leeresDepot() {
  return {
    // Schema 21 (Export-Durchgang): nutzer-gewählte Sensibilität pro Feld in `sensibelFelder`
    // (eigener Datenpunkt, NICHT mit Werten vermischt; liegt INNERHALB der verschlüsselten
    // Depot-Daten). Form: { sektorId: { feldId: true } }. Additiv & rückwärts-kompatibel —
    // Depots ohne das Feld werden bei der Anzeige als „nichts markiert" behandelt.
    // Schema 20 (Teil 5.1): der Urheberschafts-Stempel trägt zusätzlich `eingabeDurchName`
    // (Namens-Snapshot der eintragenden Person, ADR-005-Erweiterung). Additiv & rückwärts-
    // kompatibel — Stempel ohne das Feld werden bei der Anzeige auf akteurName() zurückgeführt.
    schemaVersion: SCHEMA_VERSION_AKTUELL,   // Schema 40 (U2-ADR-096 Block E, 23.07.2026): die KI-Verfuegung wohnt in der Vorsorge-Instrument-Liste, nicht mehr flach in verwaltung
    kryptoVersion: CRYPTO_VERSION_AKTUELL,   // = 3
    menschen: [],                            // data.menschen[] — zentraler Kontakt-Speicher (ADR-095, U2-ADR-008)
    institutionen: [],                       // data.institutionen[] — zentraler Institutionen-Speicher (U2-ADR-008). Adressen leben als String-Feld AUF Person/Institution (keine separate data.adressen[] — eine Adresse pro Entität ist die Norm).
    messwerte: [],                           // data.messwerte[] — Messreihe aus einem Geräte-Export (Schema 110, Bauplan Geräte-Import M1)
    posteingang: [],                         // data.posteingang[] — eingelesene Dateien, die noch auf eine Zuordnung warten (U-3b, U2-ADR-529)
    fragen: [],                              // data.fragen[] — Fragen am Eintrag an einen Menschen oder eine Stelle (U2-ADR-523)
    mappe: [],                               // data.mappe[] — Dokumenten-Mappe (U2-ADR-013): Dateien inline (Data-URL) im Depot, krypto-agnostisch (fährt mit encryptDepot/decryptDepot). ref:mappe ist der dritte Entitätstyp.
    sektoren: {},                            // pro Sektor ein Objekt: { feldId: wert | {ref, override} }
    situationen: {},                         // U2-ADR-012: pro Situation ein Objekt mit den situations-EIGENEN Feldwerten. Sektor-Felder werden zur Laufzeit gezogen (keine Kopie). Urheberschaft/Code-Slots im Namespace 'sit:<id>'.
    /* F5 Zug 2 (21.08.2026): `angehoerigenCache` IST HIER ENTFALLEN — die Abschrift der fünf
       Blätter, verschlüsselt mit einem zweiten Passwort. Sie war ein SCHNAPPSCHUSS: sie veraltete,
       während das Depot weiterlebte, und trug genau dafür ihr `stand`-Feld. Die Empfängerkreise
       (U2-ADR-156) geben keine Kopie, sondern einen Schlüssel — deshalb ersetzt, nicht gelöscht.
       Die Migrationsstufe 72 → 73 TILGT das Feld; ohne sie trügen Bestandsdepots es weiter.
       `angehoerigen_passwort_ort` bleibt: der Klartext-Hinweis, WO ein zweites Passwort physisch
       liegt, hängt seit Zug 1 am zweiten WEG (s. `_ortHinweisFuerUmschlag`) und nicht an der
       Abschrift. Ein Passwort steht hier nach wie vor nie. */
    /* Empfängerkreise (U2-ADR-156, 21.08.2026) — je Eintrag EIN Empfänger mit seinen
       Bausteinen. Das Passwort steht hier NIE: es entsteht beim Erzeugen der Datei und
       verlässt den Bildschirm nur zur Bürgerin. Form:
       { id, name, bausteine: ['notfall'…], ausnahmen: ['sektor.feld'…], freigaben?: ['sektor.feld' | 'sektor.liste:<liste>:*:<uf>' | 'id:<datei>'…],
         stand, letzteAusgabe } */
    empfaengerkreise: [],
    /* Widersprüche, die die Person selbst in ihrer eigenen Kopie festhält (Befund WIDERSPRUCH-SELBSTWEG, 07.11.2026). Sie liegen
       im verschlüsselten Inhalt und reisen so mit jeder Datei. Das Feld steht IMMER da, auch leer: die Zahl der Einheiten ist ohne
       Passwort lesbar und darf nicht verraten, ob die Person widersprochen hat. Form: [{ id, erklaertAm, gegenstand }]. */
    eigeneWidersprueche: [],
    /* Was die Bürgerin selbst auf ein Angehörigen-Blatt gehoben hat (U2-ADR-157).
       Form: { '<blattId>': ['<sektorId>.<feldId>', …] }. Ein Modul schlägt vor, sie hebt. */
    blattFelder: {},
    /* U-7 (Schema 101): was die Person für ein Blatt gewählt hat — { auswahl: { <Schalter>: true|false } }. */
    // Solche Schlüssel meldet ihr Thema selbst an (_depotSchluesselAnmelden), mit dem Stand eines neuen Depots.
    ...Object.fromEntries([..._DEPOT_SCHLUESSEL_THEMEN].map(([k, leer]) => [k, leer()])),
    /* U2-ADR-467 (Schema 91): Anschrift-Teile, die die Stufe 91 aus der bisherigen Zeile VORSCHLÄGT. Form:
       { identity: { street, houseNumber, postalCode, city }, menschen: { <personId>: { … } } }. Kein Feld trägt
       sie, bis die Person speichert; das Formular zeigt sie mit Hinweis vor, Speichern entfernt den Eintrag. */
    anschriftVorschlaege: {},
    angehoerigen_passwort_ort: '',            // Freitext-Hinweis (z. B. „Versiegelter Umschlag im Tresor") — NIE das Passwort
    // Übergabe-Strukturen am Anker — der Kern HÄLT sie nur, das Übergaben-Modul besitzt sie (Architektur-Entwurf U2-ADR-122; frühere Bezeichnung „ADR-081" war eine Falschreferenz)
    bevollmaechtigte: [],
    todUebergangsWege: null,
    ankerWechselEmpfehlung: null,
    schwangerschaften: [],                   // ADR-088
    // Übergaben-Modul Schritt 1 — Verwaltungs-Metadaten pro Depot (ADR-068 v2 Klärung 4–11)
    verwaltungsTyp: 'eigen',                 // 'eigen' | 'delegiert' | 'verwaltet' — jedes Depot trägt seinen Typ; der Anker ist 'eigen'
    // `verselbststaendigungMoeglich` stand hier bis 20.09.2026 — nie gelesen, immer `false`.
    // Die tatsächliche Verselbstständigung eines Sub-Depots läuft über `subDepotAushaengen(...,
    // { absicht: 'abgeben' })`, nicht über ein Flag hier. Entfernt statt nachgerüstet — kein
    // Datenverlust: ein altes Depot, das den Schlüssel noch trägt, läuft unverändert weiter
    // (s. tests/verselbststaendigung-feld-entfernt.test.js).
    delegationsGeschichte: [],               // wird ab dem Aushäng-/Abgeben-Akt befüllt (s. subDepotAushaengen)
    verwalteteDepots: [],                    // Liste versiegelter Sub-Depots dieser verwaltenden Person (Metadaten + Umschlag)
    // Übergabe-Protokoll (U2-ADR-120) — jede Weitergabe eines Dokuments an eine Gegenstelle,
    // gleich auf welchem Weg (Export ODER Nachtrag). EIGENSTÄNDIG neben delegationsGeschichte:
    // die betrifft nur verwaltete Sub-Depots, hier geht es um jede Weitergabe. Eintrag:
    // { kennung, empfaenger, zweck, zeitpunkt, herkunft: 'export:<weg>' | 'manuell' }.
    uebergabeProtokoll: [],
    /* Behaltene Zusammenstellungen (Kette, Auftrag 2, Zug 4 — Schema 67). Auftrag 4 füllt sie;
       der Schlüssel entsteht HIER, damit er nicht eine zweite Migrationsstufe wird. Form je
       Eintrag: { id, name, kennungen: [<Kennungsform Zug 1>], erstelltAm }. Nicht mehr. */
    zusammenstellungen: [],
    /* Schema 68 (Kette, Auftrag 7): empfangene Anfragen. Sie MÜSSEN behalten werden —
       „offen · beantwortet · abgelaufen" sind Aussagen über die Zeit, und eine Anfrage, die
       beim Schliessen verschwindet, kann nie „beantwortet" gewesen sein. */
    anfragen: [],
    // Urheberschaft pro Eintrag (U2-ADR-005) — anhängende, unveränderliche Provenance-Kette.
    // Form: { sektorId: { feldId: [ { akteur, eigenschaft, zeitpunkt, vollmachtsGrundlage? }, … ] } }
    // Liegt INNERHALB der verschlüsselten Depot-Daten; verweist auf eine Person aus data.menschen[].
    urheberschaft: {},
    /* Gültigkeit je Feldwert (M1 generisch, Zug 3, 17.08.2026) — Form:
       { sektorId: { feldId: { von?, bis? } } }. Dieselbe Bauart wie `urheberschaft` und aus
       demselben Grund: ein Zusatzschlüssel im Sektor-Objekt wäre ein zweiter Wert-Slot im
       selben Raum und liefe jedem Export und jedem Zähler als echtes Feld über den Weg.
       Ein Feld ohne Eintrag verhält sich exakt wie vor dem Umbau. */
    feldGueltigkeit: {},
    /* M1 Zug 5 / Zug 2 (18.08.2026), Rettungsfeld nach U2-ADR-050 — Form:
       { sektorId: { feldId: <alter Bereichswert> } }.
       DER EINZIGE FALL, IN DEM ER BELEGT WIRD: Ein Bestandsdepot trägt zu demselben Feld
       gleichzeitig einen Bereichswert UND einen abweichenden Eintrag in `feldGueltigkeit`.
       Die Konfliktregel entscheidet für den Eintrag am ZIELORT — er liegt bereits im
       Zielformat. Der Bereichswert wird deswegen nicht gelöscht, sondern hierher gerettet.
       KEINE MECHANIK DARÜBER HINAUS: kein Dialog, keine Sonderbehandlung, keine Anzeige.
       Er ist ein Aufbewahrungsort, keine zweite Wahrheit. */
    feldGueltigkeitGerettet: {},
    /* Bereichsdaten, deren Bereich die laufende Liste nicht kennt (Zug 3, U2-ADR-050:
       Umzug, keine Löschung). Form: { sektorId: { feldId: wert } }. Sie stehen hier statt in
       `data.sektoren`, damit kein Export und kein Zähler sie für einen gültigen Bereich hält;
       kehrt der Bereich zurück, wandern sie zurück (`_bereicheVerwaisteRetten`). */
    bereicheVerwaist: {},
    /* Felddefinitionen, deren Bereich die laufende Liste nicht kennt (Zug 4). Sie reisen mit
       `bereicheVerwaist` zusammen: der Wert allein, ohne die Definition, wäre gerettet und
       trotzdem unlesbar — niemand wüsste mehr, welches Feld das war. */
    feldDefinitionenVerwaist: [],
    /* U2-ADR-187 (01.09.2026) — Name/Icon eines angedockten Bereichs, laufend geschrieben von
       `_sektorIndexNeuBauen`. Anders als bei Feld-Beschriftungen lässt sich das beim Verwaisen
       selbst nicht mehr beschaffen; der Schnappschuss muss vorher schon dagestanden haben. */
    bereichsIdentitaeten: {},
    /* Derselbe Schnappschuss, mitgewandert, wenn der Bereich verwaist (`_bereicheVerwaisteRetten`)
       — eigener Namensraum, kein Zusatzschlüssel im flachen `bereicheVerwaist`-Raum. */
    bereicheVerwaistIdentitaet: {},
    /* Module, die die Person aus diesem Depot herausgenommen hat (19.12.2026, Befund VORDEPOT-RUECKWEG): je Eintrag Registertyp und
       Kennung, nie ein Inhalt. Der Weg vor dem Depot bettet sie nicht wieder ein (`_istHerausgenommen`). */
    herausgenommeneModule: [],
    // „Ausdrücklich keine" (12.08.2026) — Form: { sektorId: { feldId: { datum } } }.
    // Nur für die fünf IPS-Pflichtbereiche in Gesundheit belegbar (s. KEINE_ANGABE_FELDER).
    ausdruecklichKeine: {},
    // Code-Slots pro skalarem Eintrag (U2-ADR-006 Andock-Vorkehrung). Form: { sektorId: { feldId: null } }.
    // Bleibt null, bis ein zertifiziertes Template den Code setzt. KEINE Code-Tabelle, KEINE Zuordnungs-Logik
    // im Kern; der Slot ist nur die Vorrichtung, an der das Template später andocken kann.
    codes: {},
    // Schema 21 — nutzer-gewählte Sensibilität pro Feld. EIGENER Datenpunkt, getrennt von den
    // Werten (data.sektoren) und von der hartcodierten Schema-Sensibilität (feld.sensibel).
    // Form: { sektorId: { feldId: true } }. Beim Herausgeben werden so markierte Felder
    // standardmäßig zurückgehalten (Opt-in „auch sensible einschließen" in der Übersicht).
    sensibelFelder: {},
    // Dokument-Ebene (U2-ADR-014) — dünnes Register erstklassiger Dokument-Datensätze.
    // Ein Dokument VERWEIST nur auf Felder (data.sektoren) und optional eine Mappe-Datei
    // (mappeRef = ref:mappe, U2-ADR-013) und trägt eigene Metadaten (typ/name/gueltigAb/
    // Prüf-Rhythmus/ablaufDatum). KEIN zweiter Werte-Speicher (Werte bleiben in den Feldern,
    // U2-ADR-010) und KEINE Datei-Bytes (Krypto-Agnostik, Konsequenz 10). Liegt INNERHALB der
    // verschlüsselten Depot-Daten, bewusst NICHT in data.sektoren (Export-Sensibel-Filter,
    // Konsequenz 11) und NICHT als Überladung von data.erinnerungen. Additiv & rückwärts-
    // kompatibel — Depots ohne das Feld werden als „keine Dokumente" behandelt.
    dokumente: [],
    dokumentOrte: {},                        // Bauplan Dokumente L1: Ablageort je Dokument (sensibel), s. dokumentOrteRoot
    _letzterAnlass: null,                    // lokale Anlass-Spur
    // Wiedereinstieg (App-first): einmaliger Rückweg-Hinweis beim ERSTEN bewussten Datei-Sichern.
    // Liegt INNERHALB der verschlüsselten Daten und fährt mit encrypt/decrypt → übersteht Reload
    // (einmal pro Depot). Additiv & rückwärts-kompatibel: Alt-Depots ohne das Feld = „noch nicht gezeigt".
    _wiedereinstiegHinweisGezeigt: false,
    // Inhaber-Person (U2-ADR-005-Folge): die personId der/des Eigentümer*in, beim Anlegen einmal
    // gesetzt. Beim Wiedereintritt (Entsperren/Booten) wird daraus der 'selbst'-Sitzungs-Akteur
    // OHNE Dublette wiederhergestellt. Additiv & rückwärts-kompatibel: Alt-Depots ohne das Feld
    // heilen sich beim ersten Wiedereintritt (Stempel-/Namens-Fallback, s. inhaberAkteurEtablieren).
    inhaberPersonId: null,
    // U2-ADR-037 Stufe 2 (Schema 23): selbst-beschreibende Feld-Definitionen dynamisch angedockter
    // Template-Felder. Form je Element s. docs/template-generator/field-model-schema.json (sektorId,
    // feldId, abschnitt, typ, …). Werte liegen weiter in data.sektoren[sektorId][feldId] → Krypto/
    // Provenienz/Selbstauskunft-Guard feldId-agnostisch unberührt. Additiv & rückwärts-tolerant
    // (Alt-Depots: [] via depotNormalisieren). Definition lebt im Depot → Feld bleibt rendierbar
    // auch ohne das Template (Daten-Verbleib auf Render-Ebene).
    feldDefinitionen: [],
    codeListen: [],                          // data.codeListen[] — mitgereiste Template-Code-Listen (U2-ADR-051, tpl_-Namensraum; Boot-Registrierung via _codeListenAusDepotAnmelden)
    // U2-ADR-121 Posten 8 (Schema 47): mitgereiste Rechtsraum-Module (Reise-als-Daten wie codeListen)
    // — s. docs/rechtsraum-modul/rechtsraum-modul-schema.json. ANDERS als feldDefinitionen/codeListen
    // (die beim Import einfrieren): Aktualisieren-statt-Einfrieren — ein Modul mit höherer
    // moduleVersion ersetzt den gespeicherten Stand desselben rechtsraum-Codes (_rechtsraumModulEinbetten).
    // Boot-Registrierung via _rechtsraumModuleAusDepotAnmelden; vom Kontrollfluss lesbar (Punkt 8,
    // Abweichung vom Feld-Modell) über _rechtsraumKatalogLesen (Fallback, wenn der eingebaute Katalog
    // {typ, rechtsraum} nicht kennt).
    rechtsraumModule: [],
    /* Glied 5 (17.08.2026): die beiden übrigen andockbaren Register standen bis heute NICHT im
       Grundgerüst — sie entstanden erst als Nebenwirkung des ersten Schreibvorgangs. Aufgefallen
       ist das beim Bau des Einlasswegs: die Probe „der Umschlag ändert sich nicht" ging rot,
       weil der Einlass einen Schlüssel ANLEGTE statt ihn zu füllen. Eine deklarierte Form ist
       auch eine Zusage — sie sagt, dass es dieses Register gibt, auch wenn es leer ist. */
    textsatzModule: [],                      // U2-ADR-141 — angedockte Anzeigetexte
    institutionsArten: [],                   // angedockte Institutions-Arten
    formatModule: [],                        // U2-ADR-146 — angedockte Format-Kanäle (Beschreibung, kein Code)
    bereichsModule: [],                      // A389 — angedockte Bereiche (das fünfte Einlass-Register)
    /* U2-ADR-398 (08.09.2026, „das gekündigte Zimmer") — KEIN Einlass-Register:
       eine Mitschrift dessen, was das Produkt beim Anlegen AB WERK eingebacken hatte
       (bereich/logikModul/sprache), damit ein in einem Produkt angelegtes Depot seine Struktur
       nicht verliert, sobald es in einem ANDEREN Produkt geöffnet wird (dort ist die
       Ab-Werk-Konstante leer). Rangfolge beim Lesen (_bereichModulAbWerkSeed/_logikModulAbWerkSeed/
       _textsatzAbWerkRegistrySeed): das LAUFENDE Produkt gewinnt, wenn es selbst etwas ab Werk
       trägt — die Mitschrift greift NUR, wenn die Ab-Werk-Konstante des laufenden Produkts leer
       ist. Damit kommt eine spätere Korrektur am Produkt automatisch an (die Mitschrift gewinnt
       nie gegen ein lebendiges Ab-Werk). Geschrieben von _abWerkStrukturInsDepot() in
       depotAnlegen(), NIE über modulEinlassen (keine `ungeprueft`-Zwangsmarkierung — s. dort).
       Ausdrücklich AUSSERHALB von VOLLEXPORT_STRUKTURELL_SCHLUESSEL zurückgehalten (s. dort):
       das Sprachmodul allein ist ~322 KB, und eine Mitschrift ist kein Wert über die Bürgerin,
       den ein Export tragen müsste. */
    abWerkMitschrift: { bereich: [], sprache: null, logikModul: [], bereichsErsatz: null, rechtsraumKatalogQuelle: null, dokumente: null, basistemplate: null, situationen: [], dokumentModule: [], wizards: [], angehoerigen: [], rechtsraumModule: [], standardVorlagen: [] },
    /* Die Zutatenliste bei Anlage (Spezifikation 9.8 bis 9.11): geschrieben nur von depotAnlegen und subDepotAnlegen, aus AB_WERK_ZUTATENLISTE,
       danach unverändert. null heißt: diese Datei trägt keine Liste (angelegt vor ihr oder in einem Kern ohne Rezept); nichts erfindet eine. */
    zutatenliste: null,
    /* Release-Manifeste (19.12.2026): gültige Manifeste, die belegen, welche Module ab Werk ausgeliefert wurden; nur Prüfsummen, keine
       Angabe über die Person. Geschrieben beim Anlegen (eigener Platz) und beim Öffnen (nur nachgerechnet gültige). */
    releaseManifeste: [],
    situationsModule: [],                    // U2-ADR-246 — angedockte Situationen (das achte Einlass-Register)
    // U2-ADR-246: wörtlicher Spiegel von feldDefinitionen (Zeile darüber im Kommentar) — für
    // situationseigene statt Bereichs-Felder, gleicher Namensraum (tpl_-Präfix, s. dort).
    situationFeldDefinitionen: [],
    wizardsModule: [],                       // U2-ADR-250 — angedockte Assistenten (das neunte Einlass-Register)
    ereignisAchseModule: [],                 // U2-ADR-251 — angedockte Ereignis-Achse (das zehnte Einlass-Register)
    angehoerigenVorlagenModule: [],           // U2-ADR-435 — von der Datei mitgebrachte Angehörigen-Vorlagen
    /* Schnitt Glied 2, Etappe 2g (U2-ADR-160) — der Bereichssatz ist eine Eigenschaft der
       Datei, keine Konstante des Kerns (Produktentscheidung, 21.08.2026). `null` heißt
       „alle zwölf eingebauten" — jedes Bestandsdepot, jede Migration, jeder Aufruf von
       `depotAnlegen(password)` ohne zweites Argument. Additiv & rückwärts-kompatibel wie jedes
       andere Feld hier: ein Depot ohne dieses Feld verhält sich zeichengleich wie vorher.
       Ein gesetztes Array nennt die AKTIVEN eingebauten IDs — Weglassen, nicht Umbelegen: eine
       hier fehlende ID wird nirgends umdefiniert, sie führt nur keine Daten. Angedockte Bereiche
       (`bereichsModule`) bleiben davon unberührt — sie ergänzen, unabhängig vom Bereichssatz. */
    bereichssatz: null,
  };
}

/* ── Speicherformat (4.3 / Fundament-Korrektur) — HKDF-pro-Depot ────────── */
// ADR-068 v2: Der Anker IST ein Depot wie jedes Sub-Depot. Der Master-Schlüssel
// (PBKDF2-600k → sessionHkdfKey) leitet NUR ab und verschlüsselt nichts direkt.
// Der eigentliche Daten-Schlüssel ist ein HKDF-pro-Depot-Sub-Key, abgeleitet aus
// (sessionHkdfKey, depotSalt[32B], depotUUID) via deriveDepotKeyV2. Die Krypto-
// Parameter sind über _AAD_DEPOT_V2 (kdfTyp 'hkdf-sha256') GCM-gebunden. Der Kern
// kennt nur diesen einen Pfad — keine Version-1-Logik, keine Allowlist, keine
// Legacy-/Migrations-Wege. removePassword() existiert nicht; nur Ciphertext geht
// auf den Stick.

// B1 (NFC, 2026-06-11): EINE Hüllen-Funktion — Unicode-NFC-Normalisierung VOR jedem Passwort→
// Block-Übergang. Liegt in Script 2 (Hülle), NICHT im VdCrypto-Block → Block-Hash e0d98065 bleibt
// byte-identisch. Defensiv gegen Nicht-Strings.
function normalizePassword(pw) {
  return (typeof pw === 'string') ? pw.normalize('NFC') : pw;
}
/* Etappe 2g (U2-ADR-160) — `opts.bereichssatz` nennt die beim Anlegen AKTIVEN eingebauten
   Bereiche. Unbekannte IDs werden weggelassen, nicht geraten (dieselbe Regel wie überall sonst
   in dieser Datei) — ein Tippfehler führt so still zu „alle zwölf" statt zu einem Depot mit
   einer nie erreichbaren Kennung. `identitaet` ist STRUKTURELL Pflicht: Ankername,
   Wiedereintritts-Akteur und die Karten-Kopfzeile lesen `data.sektoren.identity`
   direkt, außerhalb jeder Bereichs-Indirektion — ein Depot ohne Identität wäre an diesen
   Stellen nicht falsch befüllt, sondern kaputt. Den ersten Aufrufer bekommt der Mechanismus am
   23.08.2026 (U2-ADR-169): die Bereichssatz-Auswahl im Anker-Anlage-Dialog
   (`_bereichssatzAuswahlHTML`, `flowDepotAnlegen`/`flowEigenesDepotAusSubWunsch`). */
/* ══ U2-ADR-398 (08.09.2026, „das gekündigte Zimmer") ═══════════════════════
   Produktentscheidung: „Wenn man das Zimmer gekündigt hat, ist sie ganz verschlossen." Eine
   Bürgerin, die das Pro-Produkt genutzt hat und aufhört, darf an ihre EIGENEN Daten nicht
   mehr herankommen, nur weil die Struktur (Bereich/Logikmodul/Sprache) im Programm lag und
   nicht in ihrer Datei — genau das schließt der Maßstab „Akte im Schrank" aus. Der
   Rettungspfad (A389, `_bereicheVerwaisteRetten`) allein reicht nicht: er verwaist korrekt
   (Umzug, keine Löschung), aber sein Ziel ist ein SPÄTER wiederkehrendes Modul — er löst nicht,
   dass ein Depot, das NIE in seinem heutigen Produkt geöffnet wird, seine Struktur nie zu
   sehen bekommt.

   DIE MITSCHRIFT IST KEIN VIERTES EINLASS-REGISTER: sie reist NICHT über `modulEinlassen`
   (keine `ungeprueft`-Zwangsmarkierung — das wäre falsch: die Bürgerin hat nichts angedockt,
   das Vertrauen kommt aus der Datei, die man ausliefert, genau wie bei AB_WERK_BRANDING_PRODUKT).
   Validiert wird sie DIREKT gegen den jeweiligen Gerüst-eigenen Prüfweg (bereichsModulPruefen/
   logikModulPruefen/den Textsatz-Gerüstprüfer) — durch die SEED-Funktionen selbst, beim
   Lesen (s. _bereichModulAbWerkSeed/_logikModulAbWerkSeed/_textsatzAbWerkRegistrySeed), nicht
   hier beim Schreiben. Ein ECHTES Fremdmodul, das die Bürgerin selbst andockt, bleibt
   unverändert `ungeprueft` — dieser Weg hier ist NICHT der Einlassweg, berührt ihn nicht. */
/* DIE ZUTATENLISTE LESEN (Spezifikation 9.8 bis 9.11, Gegenlesung Krypto 09.12.2026). Formprüfung wie beim Bau
   (tools/lib/produkt-text-erzeugen.js, zutatenlisteFormFehler; tests/zutatenliste-im-depot.test.js hält beide zusammen): genau die Felder
   { geruest: { stand, pruefsumme }, zutaten: [ { art, pfad, pruefsumme } ] }, feste Muster. Die Art prüft der Kern nur auf ihre Form; welche
   Arten es gibt, weiß der Bau. Wer sie anzeigt, maskiert sie und schlägt sie nicht als Schlüssel in einem Objekt nach. Eine Liste, die
   davon abweicht, gilt als fehlend (null) und wird nirgends gezeigt. Die Liste ist eine Selbstauskunft der Datei, kein Beleg für Echtheit:
   aus ihr folgt kein Ab-Werk-, Herkunfts- oder Vertrauensurteil. Sie beschreibt die Datei bei Anlage (Stand vNNN); nach einem Update
   trägt die Datei andere Bausteine. */
function zutatenlisteGeprueft(liste) {
  const objekt = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const genau = (o, schluessel) => objekt(o) && Object.keys(o).length === schluessel.length && schluessel.every((k) => Object.prototype.hasOwnProperty.call(o, k));
  const text = (w, muster) => typeof w === 'string' && w.length <= 256 && muster.test(w);
  const HEX = /^[0-9a-f]{64}$/;
  if (!genau(liste, ['geruest', 'zutaten'])) return null;
  const g = liste.geruest;
  if (!genau(g, ['stand', 'pruefsumme']) || !text(g.stand, /^kern\/v[0-9]+\.html$/) || !text(g.pruefsumme, HEX)) return null;
  if (!Array.isArray(liste.zutaten) || liste.zutaten.length > 500) return null;
  const zutaten = [];
  for (const z of liste.zutaten) {
    if (!genau(z, ['art', 'pfad', 'pruefsumme'])) return null;
    if (!text(z.art, /^[A-Za-z][A-Za-z0-9-]{0,63}$/) || !text(z.pfad, /^[A-Za-z0-9._\/-]+$/) || !text(z.pruefsumme, HEX)) return null;
    zutaten.push({ art: z.art, pfad: z.pfad, pruefsumme: z.pruefsumme });
  }
  return { geruest: { stand: g.stand, pruefsumme: g.pruefsumme }, zutaten };
}
// Die Liste dieses Produkts für ein neues Depot: eine eigene Kopie, nie ein Verweis auf die Konstante.
// Beim Anlegen: der eigene Platz, ungeprüft übernommen (geprüft wird bei jedem Öffnen); leer, wenn die Datei keinen trägt.
function _releaseManifesteBeiAnlage() {
  const e = _releaseManifestEigenerPlatz();
  return e ? [e] : [];
}
function _zutatenlisteBeiAnlage() {
  try { return zutatenlisteGeprueft(AB_WERK_ZUTATENLISTE); } catch (_) { return null; }
}
function _abWerkMitschriftErzeugen() {
  /* VIERTES FACH (16.09.2026) — DER BEREICHSERSATZ. U2-ADR-398 sichert zu, dass die
     eingebackene Struktur mit der Datei reist; geschrieben wurden aber nur die drei Fächer,
     die es am 08.09. vormittags gab. Am Nachmittag desselben Tages bekam Pro eine VIERTE
     Ab-Werk-Region (`AB_WERK_BEREICHS_ERSATZ`, U2-ADR-421): seither kommen die
     Pro-Bereiche nicht mehr über `AB_WERK_BEREICH_QUELLEN`, sondern als `bereichsErsatz` am
     Bündel — und liefen damit an der Mitschrift vorbei. Gemessen am 16.09.2026: `pro-de`
     backt 15 KB Bereichsersatz ein, von dem NICHTS in der Datei stand. Ausgerechnet der Fall,
     für den ADR-398 geschrieben wurde (die Bürgerin kündigt Pro und will ihre Pro-Sektoren
     weiter benennen können), war der eine, den die Mitschrift nicht trug.

     GANZ, NICHT NUR DAS BELEGTE: mitgeschrieben wird der volle Ersatz, nicht nur die
     Bereiche, in denen heute ein Wert steht. Ein Feld, das die Bürgerin erst nach der
     Kündigung füllt, hätte sonst keine Definition mehr — und die Ersparnis wäre klein.

     SCHNITT (17.09.2026): `BUERGERMODUL_BUENDEL` entfernt, Pro bekommt seine eigenen
     Firmenbereiche seither über `AB_WERK_BEREICH_QUELLEN`/modulPfade wie jedes Produkt (`bereichsErsatzPfad:
     null` überall) — `bereichsErsatz` ist ein toter, nicht gelöschter Eingang, s. Schnitt-Bericht. */
  /* Die ERSETZTE MENGE (01.12.2026): Welche der eingebauten Bereiche dieses Produkt nicht trägt (`_BEREICH_IDS_ERSETZT`), reist als
     Kennungsliste mit, ohne Definitionen (`neu` bleibt leer, kein neuer Abdruck). Nur die Lese-App liest sie, und nur zum Ausblenden
     eines solchen Bereichs, solange er keinen Wert trägt; der Kern wendet `ersetzt` aus einer Datei weiter nicht an (Stufe 4 unten). */
  let bereichsErsatz = null;
  try {
    if (Array.isArray(_BEREICH_IDS_ERSETZT) && _BEREICH_IDS_ERSETZT.length) {
      bereichsErsatz = { modulTyp: 'bereichsErsatz', ersetzt: _BEREICH_IDS_ERSETZT.slice(), neu: {} };
    }
  } catch (_) { bereichsErsatz = null; }
  /* FÜNFTES/SECHSTES/SIEBTES FACH (17.09.2026) — Rechtsraum-Katalog-Quelle,
     Dokumente, Basistemplate (Basistemplate: U2-ADR-505). Alle drei sind eigene Ab-Werk-Slots (Muster AB_WERK_RECHTSRAUM_DE),
     Die Dokumente-Region hat seit dem Gerüst-Schnitt S2/S6 (20.09.2026) eine Konfektionierer-Variable (modulTyp
     'dokumente', Leerform null); Rechtsraum-Katalog-Quelle und Basistemplate noch nicht. Rechtsraum ist eine der vier geplanten
     Modul-Achsen dieses Umbaus, ein zweiter Rechtsraum ist das Ziel, nicht Spekulation (Gegenprobe
     zur ersten, verworfenen Fassung dieses Zugs: „produkt-unabhängig" hielt der Messung gegen
     AB_WERK_TEXTSATZ_EN nicht stand — dieselbe Achsen-Logik gilt hier). Mitgeschrieben wird darum
     GENAUSO wie bereich/logikModul/sprache oben, kein Sonderfall. TDZ-Fang wie bei bereichsErsatz:
     alle drei sind `const` weiter unten in der Datei. */
  let rechtsraumKatalogQuelle = null, dokumente = null, basistemplate = null;
  // R1 (09.10.2026): die Region AB_WERK_RECHTSRAUM_KATALOG_QUELLE ist entfallen; das Fach bleibt im Depot-Schema und ist stets null
  // (jeder Rechtsraum reist über `rechtsraumModule`, unten).
  try { dokumente = _documentTextsAbWerk(); } catch (_) { dokumente = null; }   // TDZ: die Region steht weiter unten
  // U2-ADR-505 Nachtrag 29.10.2026: die Region AB_WERK_BASISTEMPLATE_DE ist entfallen; das Fach bleibt im Depot-Schema und ist stets null
  // (die vier Standardvorlagen reisen über `standardVorlagen`, unten).
  // Alle Dokumente der Region reisen in einem Fach, je Dokument ein Schlüssel, den die Moduldatei nennt; das Depot-Schema bleibt. Die Schritte
  // eines Bauplans reisen im Fach `rechtsraumModule`.
  /* ACHTES/NEUNTES FACH (18.09.2026, Schnitt-Nachtrag, Fund `-d2`) — Situationen-Quellen und
     Dokument-Module. Beide aus dem heutigen Schnitt (VDM1-Auftrag 17.09.2026 bzw. DoD-Register-
     Umbau 17.09.2026) und bis heute nicht mitgeschrieben — dieselbe Lücke wie bei bereichsErsatz/
     rechtsraumKatalogQuelle/dokumente/basistemplate: eingebacken, aber nie ins vierte Fach
     gegangen. Für Situationen steht das WÖRTLICH im Kopf-Kommentar an `_situationModulAbWerkSeed`
     weiter unten: „OFFEN, NICHT GEBAUT: die Mitschrift-Tragfläche selbst". Kein neuer Mechanismus,
     kein neuer Leseweg — nur das Fach, genau wie die vorigen vier.
     `AB_WERK_SITUATIONEN_QUELLEN` ist ein `const` weit VOR dieser Funktion (Z. 14161) — kein
     TDZ-Risiko, direkter Zugriff wie bei bereich/logikModul. `AB_WERK_DOKUMENT_MODULE` ist ein
     `const` weit NACH dieser Funktion (Z. 50934) — TDZ-Fang wie bei rechtsraumKatalogQuelle/
     dokumente/basistemplate oben, hier zusätzlich mit Array.isArray, weil die Region (anders als
     die drei genannten) eine LISTE ist, kein Einzelwert. */
  let situationen = [];
  try { situationen = (Array.isArray(AB_WERK_SITUATIONEN_QUELLEN) ? AB_WERK_SITUATIONEN_QUELLEN.slice() : []); } catch (_) { situationen = []; }
  let standardVorlagen = [];
  try { standardVorlagen = Array.isArray(AB_WERK_STANDARD_VORLAGEN) ? AB_WERK_STANDARD_VORLAGEN.slice() : []; } catch (_) { standardVorlagen = []; }
  let rechtsraumModule = [];
  try { rechtsraumModule = Array.isArray(AB_WERK_RECHTSRAUM_PRODUKT) ? AB_WERK_RECHTSRAUM_PRODUKT.slice() : []; } catch (_) { rechtsraumModule = []; }
  // Die Texte des Rechtsraums je Sprache reisen im selben Fach mit der Datei (03.12.2026): so trägt sie Name und Hinweise wie zuvor im Modul.
  // Die Texte eines Format-Moduls (Feld formatModul, 14.12.2026) gehören wie das Format-Modul zum Produkt, nicht zum Depot: sie reisen nicht mit.
  try { if (Array.isArray(AB_WERK_RECHTSRAUM_TEXTSATZ)) rechtsraumModule = rechtsraumModule.concat(AB_WERK_RECHTSRAUM_TEXTSATZ.filter((m) => !(m && m.formatModul !== undefined))); } catch (_) { /* Kern ohne die Region */ }
  let dokumentModule = [];
  try { dokumentModule = (typeof AB_WERK_DOKUMENT_MODULE !== 'undefined' && Array.isArray(AB_WERK_DOKUMENT_MODULE)) ? AB_WERK_DOKUMENT_MODULE.slice() : []; } catch (_) { dokumentModule = []; }
  /* ZEHNTES FACH (18.09.2026, Schnitt-Nachtrag, dritter Fund derselben Klasse) — Wizard-Quellen.
     Derselbe „OFFEN, NICHT GEBAUT"-Kommentar an `_wizardModulAbWerkSeed` weiter unten nennt
     `d.abWerkMitschrift.wizards` seit dem VDM1-Auftrag (17.09.2026) als fehlend, GENAU wie bei
     Situationen — beide standen im selben Satz. pro-de UND privat-en backen echten Wizard-Inhalt
     ein (gemessen, nicht angenommen: 4 KB, zehn Assistenten), der bis heute nicht mitreist.
     `AB_WERK_WIZARD_QUELLEN` ist ein `const` weit VOR dieser Funktion (Z. 14164) — kein TDZ-Risiko,
     direkter Zugriff wie bei bereich/logikModul/situationen. */
  const wizards = AB_WERK_WIZARD_QUELLEN.slice();
  /* ELFTES FACH (19.09.2026, ANG1 Stufe c) — Angehörigen-Vorlagen. Die fünf Angehörigen-Blätter
     sind ein Template (kein Gerüst-Inhalt) und gehören darum wie die übrigen Ab-Werk-Regionen
     in die Mitschrift: ein anderes Programm, das die Datei liest (die Lese-App), kennt die
     Blätter nur, wenn die Datei sie mitbringt. `AB_WERK_ANGEHOERIGEN_QUELLEN` ist ein `const`
     weit VOR dieser Funktion — direkter Zugriff wie bei wizards. */
  const angehoerigen = AB_WERK_ANGEHOERIGEN_QUELLEN.slice();
  /* BEREICHS-NAMEN REISEN MIT (19.09.2026, Golden-Master-Fund). Die Ab-Werk-Bereiche tragen
     KEIN Inline-Label — der Name kommt aus dem Textsatz (`<id>.label`). Ein deutsches Produkt
     reist aber ohne Sprachmodul (U2-ADR-361: DE ist der eingebaute Rückfall), also kannte ein
     ANDERES Programm, das die Datei liest (die Lese-App), den Namen nirgends — ihr Prüfer
     verwarf jeden dieser Bereiche als `kein-label`, samt der Werte darin (gemessen: alle sechs
     Pro-Bereiche von pro-de unsichtbar). Die Mitschrift ist ein Schnappschuss FÜR fremde Leser;
     der Name des Bereichs steht darum hier als Rückfall-Inline, in der Sprache des Produkts.
     Ein lebender Textsatz-Eintrag beim Leser gewinnt weiterhin (pro-en: Sprachmodul reist mit) —
     `_bereichLabelText` liest zuerst den Satz, dieses Inline zuletzt. Eine bereits vorhandene
     Inline-Beschriftung bleibt unangetastet. */
  /* NICHT NUR DER BEREICHSNAME, DAS GANZE TEMPLATE (19.09.2026, Entscheidung aus den
     Grundsätzen „Die Datei bringt alles mit" und „Inhalte ins Template, Mechanismus ins
     Gerüst"): die deutschen Sektions-, Feld-, Unterfeld- und Options-Namen sind INHALT des
     Pro-Bereichs-Templates, kein Sprachmodul (U2-ADR-361 bleibt unberührt). Dieselben Schlüssel,
     die die Lese-App liest (`_templateSektionenPruefenLesen`/`_templateFeldMitTextenLesen`):
       <id>.label · <id>#<sektion>.label|.hint · <id>.<feld>.label|.hint
       <id>.<feld>/<unterfeld>.label · <id>.<feld>/<optionswert>.label
     Was der Textsatz des Produkts kennt, steht danach als Inline im Schnappschuss; eine bereits
     vorhandene Inline-Beschriftung bleibt unangetastet, ein Schlüssel, den der Textsatz nicht
     kennt, bleibt leer (kein Erfinden). Ein lebender Textsatz beim Leser gewinnt weiter
     (pro-en: das Sprachmodul reist mit) — die Getter lesen zuerst den Satz, dieses Inline zuletzt. */
  const _textsatzInline = (kennung) => { let t = null; try { t = textLesen(kennung); } catch (_) { t = null; } return (typeof t === 'string' && t.trim()) ? t : null; };
  const _inlineSetzen = (o, feld, kennung) => {
    if (!o || typeof o !== 'object' || (typeof o[feld] === 'string' && o[feld].trim())) return;
    const t = _textsatzInline(kennung);
    if (t !== null) o[feld] = t;
  };
  const bereichMitBeschriftungen = AB_WERK_BEREICH_QUELLEN.map((modul) => {
    if (!modul || typeof modul !== 'object' || !modul.bereiche || typeof modul.bereiche !== 'object') return modul;
    const bereiche = {};
    for (const id of Object.keys(modul.bereiche)) {
      const roh = modul.bereiche[id];
      if (!roh || typeof roh !== 'object') { bereiche[id] = roh; continue; }
      const kopie = JSON.parse(JSON.stringify(roh));
      _inlineSetzen(kopie, 'label', id + '.label');
      // Die Einführung des Bereichs reist wie sein Name mit: ein deutsches Produkt trägt kein Sprachmodul in der Datei (U2-ADR-361).
      _inlineSetzen(kopie, 'einfuehrungstext', id + '.einfuehrungstext');
      for (const sek of (Array.isArray(kopie.sektionen) ? kopie.sektionen : [])) {
        if (!sek || typeof sek !== 'object') continue;
        _inlineSetzen(sek, 'label', id + '#' + sek.id + '.label');
        _inlineSetzen(sek, 'hint', id + '#' + sek.id + '.hint');
        for (const f of (Array.isArray(sek.felder) ? sek.felder : [])) {
          if (!f || typeof f !== 'object') continue;
          const fk = id + '.' + f.id;
          _inlineSetzen(f, 'label', fk + '.label');
          _inlineSetzen(f, 'hint', fk + '.hint');
          for (const uf of (Array.isArray(f.unterFelder) ? f.unterFelder : [])) _inlineSetzen(uf, 'label', fk + '/' + (uf && uf.id) + '.label');
          for (const o of (Array.isArray(f.optionen) ? f.optionen : [])) _inlineSetzen(o, 'label', fk + '/' + (o && o.wert) + '.label');
        }
      }
      bereiche[id] = kopie;
    }
    return Object.assign({}, modul, { bereiche });
  });
  /* EINE KOPIE, KEIN VERWEIS (08.12.2026, Befund ABWERK-MITSCHRIFT-VERWEIS-STATT-KOPIE, HOCH). Die Fächer hielten die Ab-Werk-Konstanten
     selbst (`.slice()` kopiert nur die äußere Liste); ein späterer Textsatz-Lauf schreibt diese Konstanten an Ort und Stelle um, und
     damit änderte sich das Depot der Person ohne ihr Zutun. Die Mitschrift reist als JSON in der Datei; dieselbe Form entsteht hier
     schon beim Erzeugen. Alle Schreiber der Mitschrift lesen hier. Probe: tests/abwerk-mitschrift-kopie.test.js. */
  return JSON.parse(JSON.stringify({
    bereich: _markeAufgeloestZuruecksetzen(bereichMitBeschriftungen),   // {marke} bleibt in der Datei ein Platzhalter (Marken-Fund 19.09.2026)
    sprache: AB_WERK_SPRACHE_PRODUKT || null,
    logikModul: AB_WERK_LOGIK_MODUL_QUELLEN.slice(),
    bereichsErsatz,
    rechtsraumKatalogQuelle,
    dokumente,
    basistemplate,
    situationen,
    dokumentModule,
    wizards,
    angehoerigen,
    rechtsraumModule,   // 12 (Gerüst-Schnitt S3, 20.09.2026): der deutsche Katalog ist Moduldatei des Produkts, nicht mehr im Gerüst
    standardVorlagen,   // 13 (Gerüst-Schnitt S4, 21.09.2026): die amtlichen Standardvorlagen sind Moduldateien des Produkts, nicht mehr im Gerüst
  }));
}

/* DER VERTEILER, EINMAL AUS depotAnlegen() GERUFEN. Reihenfolge (08.09.2026): Bereich
   zuerst (alles Weitere referenziert Sektor-IDs), dann Logikmodul (referenziert seinen eigenen
   Sektor), dann Sprache, zuletzt ein GERIEGELTER Aufruf von einem parallelen Strang `_abWerkVorlagenInsDepot(d)`
   (Feld-Definitionen, eigener, hier NICHT gebauter Zug) — der `typeof`-Riegel ist Pflicht,
   nicht Vorsicht: landet Zug zuerst oder später, bricht keiner der beiden am anderen. */
function _abWerkStrukturInsDepot(d) {
  if (!d || typeof d !== 'object') return;
  const m = _abWerkMitschriftErzeugen();
  if (!d.abWerkMitschrift || typeof d.abWerkMitschrift !== 'object') d.abWerkMitschrift = {};
  d.abWerkMitschrift.bereich = m.bereich;         // 1 — Bereich zuerst
  for (const [, definition] of _mitschriftBereichsDefinitionen({ abWerkMitschrift: { bereich: m.bereich } })) _bereichsDefinitionVomProduktGeschrieben(definition);
  d.abWerkMitschrift.logikModul = m.logikModul;   // 2 — referenziert seinen eigenen Sektor
  d.abWerkMitschrift.sprache = m.sprache;          // 3 — Sprache
  d.abWerkMitschrift.bereichsErsatz = m.bereichsErsatz;   // 4 — der Bereichsersatz (16.09.2026)
  d.abWerkMitschrift.rechtsraumKatalogQuelle = m.rechtsraumKatalogQuelle;   // 5
  d.abWerkMitschrift.dokumente = m.dokumente;                              // 6
  d.abWerkMitschrift.basistemplate = m.basistemplate;                      // 7 (U2-ADR-505)
  d.abWerkMitschrift.situationen = m.situationen;                          // 8 (18.09.2026, Fund `-d2`)
  d.abWerkMitschrift.dokumentModule = m.dokumentModule;                    // 9 (18.09.2026, Fund `-d2`)
  d.abWerkMitschrift.wizards = m.wizards;                                  // 10 (18.09.2026, Schnitt-Nachtrag)
  d.abWerkMitschrift.angehoerigen = m.angehoerigen;                        // 11 (19.09.2026, ANG1)
  d.abWerkMitschrift.rechtsraumModule = m.rechtsraumModule;                // 12 (Gerüst-Schnitt S3)
  d.abWerkMitschrift.standardVorlagen = m.standardVorlagen;                // 13 (Gerüst-Schnitt S4)
  if (typeof _abWerkVorlagenInsDepot === 'function') _abWerkVorlagenInsDepot(d);   // 4 —
}

/* Alt-Depots (Schema 84): die Mitschrift wird nur beim ANLEGEN geschrieben — ein Depot aus einer Zeit, in der es die
   Fächer `situationen` und `angehoerigen` noch nicht gab, trägt sie nicht, und die Lese-App (sie hat kein Produkt, aus
   dem sie Situationen oder Blätter nehmen könnte) zeigt sie ihm nicht. Diese Funktion füllt ein FEHLENDES oder leeres
   Fach aus dem lebenden Template des öffnenden Produkts nach. Idempotent; ein vorhandenes Fach bleibt unangetastet
   (nichts geht verloren, nichts wird überschrieben). Bewusst nur diese zwei Fächer: bei `sprache` ist `null` ein
   gültiger Wert, dort wäre „fehlt" nicht von „deutsch" zu unterscheiden. Gibt die Namen der gefüllten Fächer zurück. */
/* POSTEN 54 (Entscheidung 23.09.2026) — fehlende Feldbeschreibungen werden beim Öffnen in die Mitschrift NACHGETRAGEN. Die Mitschrift
   (`abWerkMitschrift.bereich`) entsteht nur beim Anlegen und ist für die Lese-App die einzige Quelle der Bereichsdefinitionen; bekam ein
   Bereich später ein Feld, füllte der Kern es, die Lese-App derselben Datei kannte es nicht. Nachgetragen wird aus dem öffnenden Produkt
   (`_abWerkMitschriftErzeugen().bereich`, mit Beschriftungen).
   SEIT 11.10.2026 (Befund MITSCHRIFT-AB-WERK-NACH-POSITION) ERSETZT das Nachtragen, statt anzuhängen. Bis v923 hängte es eine fehlende
   Sektion oder ein fehlendes Feld an die vorhandene Definition an; das Ergebnis war eine Definition, die kein Produkt je so
   ausgeliefert hat. Jetzt gilt: eine Definition der Datei, die nach INHALT als ausgeliefert erkannt ist (_bereichsDefinitionAusgeliefert),
   in der Sprache des öffnenden Produkts steht und deren Felder die Form des Produkts alle führt, wird GANZ durch die Form des Produkts
   ersetzt. Jede andere bleibt unverändert stehen — nicht erkannt, andere Sprache, oder sie führt ein Feld, das die Form des Produkts
   nicht kennt. Damit trägt die Datei nach dem Speichern immer eine Form, die ein Produkt so schreibt. Die Angaben der Person stehen in
   `sektoren` und werden hier nie angefasst. Ein Bereich, den die Mitschrift nicht führt, kommt wie bisher nur hinzu, wenn die Datei
   Werte in ihm trägt — eine Datei aus einem anderen Produkt bekommt sonst nicht dessen ganze Struktur. Idempotent.
   FEHLT DAS FACH (23.12.2026): eine Datei aus einem Produkt vor der Mitschrift trägt es nicht, und ohne es blieben ihre Angaben in jedem
   anderen Produkt namenlos. Das öffnende Produkt legt es an, wenn die Datei Angaben in einem Bereich trägt, den es führt und der nicht
   eingebaut ist; die eingebauten (BEREICH_IDS_EINGEBAUT) kennt jedes Produkt selbst, für sie allein entsteht kein Fach.
   Probe: tests/mitschrift-felder-nachtragen.test.js. Keine Zeichenkette hier (tools/geruest-waechter-pruefen.js). */
function _abWerkMitschriftFelderNachtragen(d) {
  const reinesObjekt = (w) => !!w && w.constructor === Object;
  const nachgetragen = [];
  if (!reinesObjekt(d)) return nachgetragen;
  const traegtWerte = (id) => reinesObjekt(d.sektoren) && reinesObjekt(d.sektoren[id]) && Object.keys(d.sektoren[id]).length > 0;
  const ausProdukt = _abWerkMitschriftErzeugen().bereich || [];
  if (d.abWerkMitschrift == null || (reinesObjekt(d.abWerkMitschrift) && d.abWerkMitschrift.bereich == null)) {
    const fremd = (id) => BEREICH_IDS_EINGEBAUT.indexOf(id) < 0 && traegtWerte(id);
    if (!ausProdukt.some((m) => m && reinesObjekt(m.bereiche) && Object.keys(m.bereiche).some(fremd))) return nachgetragen;
    d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift, { bereich: [] });
  }
  if (!reinesObjekt(d.abWerkMitschrift) || !Array.isArray(d.abWerkMitschrift.bereich)) return nachgetragen;
  const mitschrift = d.abWerkMitschrift.bereich;
  const kopie = (w) => JSON.parse(JSON.stringify(w));
  const inMitschrift = (id) => {
    for (const m of mitschrift) if (m && reinesObjekt(m.bereiche) && reinesObjekt(m.bereiche[id])) return m;
    return null;
  };
  /* Die Feldkennungen einer Definition, Unterfelder unter ihrem Feld. */
  const feldKennungen = (def) => {
    const raus = new Set();
    for (const s of (Array.isArray(def.sektionen) ? def.sektionen : [])) for (const f of ((s && Array.isArray(s.felder)) ? s.felder : [])) {
      if (!f) continue;
      raus.add(JSON.stringify([f.id]));
      for (const u of (Array.isArray(f.unterFelder) ? f.unterFelder : [])) if (u) raus.add(JSON.stringify([f.id, u.id]));
    }
    return raus;
  };
  /* Ein Feld, das in einen anderen Bereich umgezogen ist (`FELD_UMZUEGE`), fehlt der Form des Produkts zu
     Recht: die Werte stehen am neuen Ort. Es hält die alte Definition nicht fest. */
  const umgezogen = new Set(FELD_UMZUEGE.map((u) => u.von));
  const fuehrtAlleFelder = (id, lebend, alt) => {
    const hat = feldKennungen(lebend);
    for (const k of feldKennungen(alt)) if (!hat.has(k) && !umgezogen.has(id + '.' + JSON.parse(k)[0])) return false;
    return true;
  };
  for (const modul of ausProdukt) {
    if (!modul || !reinesObjekt(modul.bereiche)) continue;
    for (const id of Object.keys(modul.bereiche)) {
      const lebend = modul.bereiche[id];
      const traeger = inMitschrift(id);
      if (!traeger) {
        if (!traegtWerte(id)) continue;
        const neu = Object.assign({}, modul, { bereiche: { [id]: kopie(lebend) } });
        _bereichsDefinitionVomProduktGeschrieben(neu.bereiche[id]);
        mitschrift.push(neu);
        nachgetragen.push(id);
        continue;
      }
      const alt = traeger.bereiche[id];
      if (!reinesObjekt(lebend) || !_bereichsDefinitionAusgeliefert(alt)) continue;   // nicht erkannt: bleibt stehen
      if (traeger.sprache !== modul.sprache) continue;                                // andere Sprache: bleibt stehen
      if (!fuehrtAlleFelder(id, lebend, alt)) continue;                                   // führt ein Feld, das die Form des Produkts nicht kennt
      if (_kanonischJSON(alt) === _kanonischJSON(lebend)) continue;                   // schon die Form des Produkts
      traeger.bereiche[id] = kopie(lebend);
      _bereichsDefinitionVomProduktGeschrieben(traeger.bereiche[id]);
      nachgetragen.push(id);
    }
  }
  return nachgetragen;
}
const _MITSCHRIFT_NACHFUELL_FAECHER = Object.freeze(['situationen', 'angehoerigen']);
function _abWerkMitschriftAusLebendemTemplateFuellen(ziel) {
  const gefuellt = [];
  if (!ziel || typeof ziel !== 'object') return gefuellt;
  const m = _abWerkMitschriftErzeugen();
  for (const fach of _MITSCHRIFT_NACHFUELL_FAECHER) {
    const lebend = m[fach];
    if (!Array.isArray(lebend) || !lebend.length) continue;
    const vorhanden = ziel.abWerkMitschrift && typeof ziel.abWerkMitschrift === 'object' ? ziel.abWerkMitschrift[fach] : undefined;
    if (!(vorhanden === undefined || vorhanden === null || (Array.isArray(vorhanden) && !vorhanden.length))) continue;
    if (!ziel.abWerkMitschrift || typeof ziel.abWerkMitschrift !== 'object') ziel.abWerkMitschrift = {};
    ziel.abWerkMitschrift[fach] = lebend;
    gefuellt.push(fach);
  }
  return gefuellt;
}
