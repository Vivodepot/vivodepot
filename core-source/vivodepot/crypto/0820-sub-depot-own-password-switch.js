
/* ── Sub-Depot-Selbstbestimmung — eigenständiger Passwort-Wechsel (Zug 1) ───────────
   U2-ADR „Sub-Depot-Selbstbestimmung statt Re-Key-Ceremony" (01.08.2026). Die Inhaberin
   wechselt ihr eigenes Sub-Depot-Passwort OHNE Anker-Session und OHNE dass die verwaltende
   Person mitwirkt oder ihr Passwort preisgibt. Reine Funktion — arbeitet ausschließlich auf
   dem übergebenen Umschlag, fasst kein globales Sitzungs-Objekt an (anders als
   `passwortWechselDurchfuehren`, das an `data`/`sessionHkdfKey` hängt und darum explizit
   `imSubKontext()` verweigert).
   Mechanik wie beim Anker-Passwort-Wechsel: frischer pbkdf2Salt (16 Byte) UND frischer
   depotSalt (32 Byte), dieselbe depotUUID (Identität des Sub-Depots bleibt stabil, damit
   ein späteres Einhängen/Wiedererkennen unverändert funktioniert).
   Atomarität: wirft bei falschem Alt-Passwort VOR jeder Ableitung fürs neue Passwort — der
   alte Umschlag (Parameter, nicht mutiert) bleibt in jedem Fall unverändert. Der Aufrufer
   trägt den Rest der Zusage: er darf den alten Umschlag erst verwerfen, nachdem der neue
   vollständig gebaut UND als Datei gesichert ist — sonst könnte ein Abbruch mittendrin
   (z. B. abgebrochener Speichern-Dialog) das Sub-Depot mit keinem der beiden Passwörter
   mehr lesbar zurücklassen. */
// U2-ADR-235 (03.09.2026) — sechste Stelle, beim Bauen der fünften gefunden: derselbe
// Rückverschlüsselungs-Fehler wie im NFD-Fallback von `subDepotEntsiegeln`, hier beim
// eigenständigen Sub-Depot-Passwortwechsel. Vor der Korrektur behauptete der Rückgabewert
// `kryptoVersion: umschlag.kryptoVersion` (bei einem V4-Sub-Depot also 4), baute aber
// unbedingt ein `iv`/`ct`-Objekt — ein Umschlag, der die falsche Form für die Version
// behauptet, die er trägt. Dieselbe Regel wie bei Site 5: die Version, die gelesen wurde,
// bestimmt die Form, in der zurückgeschrieben wird.
// Befund SUB-PASSWORTWECHSEL-VERLIERT-FAECHER (07.10.2026, Probe tests/sub-depot-passwortwechsel-erhaelt-faecher.test.js):
// dieser Weg schrieb mit `faecher: []` und `ortHinweis: null` am gemeinsamen Speicherweg vorbei — die Fächer der
// Empfängerkreise und der Ortshinweis der Inhaberin gingen beim Wechsel still verloren, ein V3-Sub blieb V3 mit eigenem
// encryptDepot. Jetzt derselbe Speicherweg wie jedes Depot (U2-ADR-002): `_depotV4Schreiben`, Fächer und Ortshinweis
// aus dem Inhalt, die geprüften Fremdfelder wie beim Neuversiegeln; ein V3-Sub wird dabei V4 wie jedes Depot.
async function subDepotEigenerPasswortWechsel(umschlag, altPasswort, neuPasswort) {
  const r = await subDepotEntsiegeln(umschlag, altPasswort);       // wirft bei Falschpasswort — VOR jeder Mutation
  // Über das Fach eines Empfängerkreises geöffnet: nur ein Ausschnitt. Er darf nie unter derselben depotUUID als ganzes
  // Depot neu entstehen — dieselbe Regel wie beim Neuversiegeln (`platz !== 0` → nichts schreiben).
  if (r.platz !== 0) throw Object.assign(_kennungsFehler('fach-ausschnitt', STRINGS.subSelbstFachAusschnitt), { fachAusschnitt: true });
  const inhalt = r.inhalt;
  if (_istNeuereFassung(inhalt)) _neuereFassungVerweigern();         // Versionstor: keine neuen Bytes für ein neueres Sub
  // Der eine Wechsel-Kern (S6), wie beim Anker; ohne Sitzung leitet depotMasterHkdfKey ab.
  const k = await _passwortWechselKern(neuPasswort, umschlag.depotUUID, false);
  const fremd = _subFremdfelderGeprueft(umschlag, r.bindungBefund);
  const neu = await _depotV4Schreiben(inhalt, { hkdfKey: k.schluessel, pbkdf2Salt: k.pbkdf2Salt, depotSalt: k.depotSalt, depotUUID: k.depotUUID }, fremd);
  return Object.assign(fremd, neu);   // depotUUID bleibt — kein neues Sub-Depot
}

/* ── Vertrauens-Modus — Session/RAM, NIE persistiert (DSGVO-kritische Invariante) ──
   Die verwaltende Person kann das Passwort eines Sub-Depots für die Sitzung eingeben.
   Der abgeleitete (nicht-extrahierbare) Sub-Key und der entschlüsselte Inhalt liegen
   AUSSCHLIESSLICH in dieser Modul-Map. Sie ist nicht Teil von `data`, wird nie
   serialisiert, nie in localStorage geschrieben. Bei Reload/Schließen ist sie weg. */
const sessionSubKeys = new Map();   // depotUUID → { schluessel: CryptoKey, inhalt: object }

function istEntsiegelt(depotUUID) { return sessionSubKeys.has(depotUUID); }

// Legt ein neues Sub-Depot an: versiegelt den (leeren) Inhalt unter dem eigenen
// Passwort und hängt nur Metadaten + Umschlag an die verwaltende Struktur.
// Speichert WEDER das Passwort NOCH einen abgeleiteten Schlüssel.
async function subDepotAnlegen({ bezeichnung, inhaberin, verwaltungsTyp, vertretungsGrundlage, beziehungZu, vorname, nachname, nachname2, familienname_zuerst, akzent, vertreteneRegisterId, vorsorgeAnweisung }, subPasswort) {
  if (!data) throw _keinDepotFehler();
  if (imSubKontext()) throw new Error(STRINGS.subAnlegenNurAnker);   // flaches Modell (B16-ADR-052), s. renderVerwalteteDepots
  if (!Array.isArray(data.verwalteteDepots)) data.verwalteteDepots = [];
  const typ = (verwaltungsTyp === 'delegiert') ? 'delegiert' : 'verwaltet';
  // D35 Commit 4: rechtliche Grundlage als Klartext-Metadatum (Whitelist + Fallback null),
  // analog zur Akzent-Behandlung. Direktaufrufe ohne Feld bleiben gültig (→ null = nicht hinterlegt).
  const grundlage = (vertretungsGrundlage && Object.prototype.hasOwnProperty.call(REPRESENTATION_GROUNDS, vertretungsGrundlage)) ? vertretungsGrundlage : null;
  // D36 (Strang 6): Inhaber-Identität (Vorname/Nachname) als KLARTEXT-Metadaten (Produktentscheidung:
  // Auswahl-Liste muss vor dem Sub-Passwort lesbar/sortierbar sein). Bezeichnung/Inhaberin fallen
  // auf den vollen Namen zurück, wenn nicht ausdrücklich gesetzt (Direktaufrufe bleiben gültig).
  const vn = (typeof vorname === 'string') ? vorname.trim() : '';
  const nn = (typeof nachname === 'string') ? nachname.trim() : '';
  // U2-ADR-256 (04.09.2026): nachname2/familienname_zuerst additiv aufgenommen — vorher nahm diese
  // Funktion nur vorname/nachname entgegen (derselbe A460-Fund wie beim Kontakt der Identität, _releasedIdentity). Kein
  // UI-Weg erfasst sie heute beim Anlegen; die Funktion verwirft sie nur nicht mehr, sobald ein
  // künftiger Aufrufer sie mitgibt.
  const nn2 = (typeof nachname2 === 'string') ? nachname2.trim() : '';
  const vollName = composeName({ first: vn, last: nn, second: nn2, lastFirst: familienname_zuerst });
  const inhalt = leeresDepot();              // ein Sub-Depot ist strukturell ein Depot wie der Anker
  inhalt.verwaltungsTyp = typ;
  /* E1 (Kette, Auftrag 2, Zug 3, 20.08.2026): Die Vertretungsgrundlage geht HINTER das
     Passwort — immer, ohne Schwelle. Sie stand bis heute als Klartext-Metadatum neben dem
     versiegelten Inhalt und war damit für jeden lesbar, der den ANKER öffnet, ohne das
     Sub-Passwort zu kennen. Welche rechtliche Grundlage jemand vertritt, ist eine Aussage über einen Menschen,
     nicht über eine Datei.
     D36 bleibt unberührt: Anzeigename, Akzent und Verwaltungstyp bleiben im Klartext — die
     Auswahlliste ist weiterhin vor dem Sub-Passwort lesbar und sortierbar. */
  inhalt.vertretungsGrundlage = grundlage;
  /* Beziehungscode beim Anlegen (05.11.2026, U2-ADR-079): die Beziehung der Anker-Person zur vertretenen Person wird beim
     Anlegen gefragt, nicht erst am delegierten IPS-Export. Sie ist wie die Grundlage eine Aussage über einen Menschen und
     liegt darum im versiegelten Inhalt (E1). Nur ein Code aus BEZIEHUNGS_CODES; OTH ist der „ohne"-Weg, keine Beziehung. */
  inhalt.beziehungZu = _beziehungsCodeGueltig(beziehungZu) ? beziehungZu : null;
  inhalt.zutatenliste = _zutatenlisteBeiAnlage();   // Spezifikation 9.10: dieselbe Liste wie beim Anlegen eines Depots
  inhalt.releaseManifeste = _releaseManifesteBeiAnlage();
  const umschlag = await subDepotVersiegeln(inhalt, subPasswort);
  const eintrag = {
    depotUUID: umschlag.depotUUID,
    bezeichnung: bezeichnung || vollName || '',
    inhaberin: inhaberin || vollName || '',
    vorname: vn || null,
    nachname: nn || null,
    nachname2: nn2 || null,
    familienname_zuerst: !!familienname_zuerst,
    verwaltungsTyp: typ,
    status: 'aktiv',                         // 'aktiv' | 'uebergeben-archiviert' — Aushäng-Akt (Schritt 2b)
    delegationsGeschichte: [],               // wird ab dem Aushäng-/Abgeben-Akt befüllt (s. subDepotAushaengen)
    akzent: subDepotAkzentToken(akzent),     // Palette-Token-NAME ODER freier Hex (Klartext-Metadaten, 12.09.2026), Default erster Ton der Palette
    // E1 (Kette Auftrag 2, Zug 3): `vertretungsGrundlage` stand hier bis zum 20.08.2026 und
    // liegt jetzt IM versiegelten Inhalt. Der Schlüssel bleibt bewusst UNGESETZT — ein
    // `null` daneben wäre ein zweiter Ort für dieselbe Aussage.
    beziehungZu: null,                       // U2-ADR-079: HL7-V3-RoleCode Anker→Eigentümer — seit 05.11.2026 im versiegelten Inhalt; hier nur noch Bestand (s. _beziehungZuLesen)
    // Muster H (15.07.2026): Verknüpfung zur Kind-Person im Register (data.menschen[].id), NUR
    // gesetzt, wenn die Anlage vom „Sub-Depot für dieses Kind"-Knopf an der kinder-Liste ausging
    // (flowKindSubDepotAnlegen). Löst das an sorgerecht_kind hinterlegte Versprechen ein — vorher
    // gab es dort nur den Hinweistext, keinen echten Link. `beziehungZu` bleibt ein separates Feld
    // (HL7-RoleCode für den delegierten IPS-Export), keine Verwechslung der beiden Zwecke.
    // U2-ADR-109: hiess `kindRegisterId`, solange nur Kinder ein Sub-Depot bekamen. Die Liste
    // traegt jetzt auch betreute Erwachsene — der alte Name waere eine falsche Aussage.
    vertreteneRegisterId: vertreteneRegisterId || null,
    umschlag,                                // versiegelter Inhalt: nur Ciphertext + Parameter
  };
  data.verwalteteDepots.push(eintrag);
  // Vorsorge-Anweisung (31.10.2026): optional schon beim Anlegen, über dieselbe Stelle wie beim Bearbeiten (mit Spur).
  if (vorsorgeAnweisung && String(vorsorgeAnweisung.text || '').trim()) subDepotVorsorgeAnweisungSetzen(eintrag.depotUUID, vorsorgeAnweisung);
  return eintrag;
}

// Vertrauens-Modus betreten: Passwort prüfen, Sub-Key + Inhalt in die RAM-Map.
async function subDepotVertrauenOeffnen(depotUUID, subPasswort, belegOpts) {
  const e = verwalteterEintrag(depotUUID);
  if (!e) throw new Error('sub-depot-nicht-gefunden:' + depotUUID);
  /* SUB-SONDERLOCKEN S11 (07.10.2026): ein Eintrag, der die Vertretungsgrundlage noch im Klartext trägt, stammt aus
     einer internen Testfassung vor Stufe 67 (20.08.2026). Er wird nicht geöffnet und nicht verändert — ein definierter
     Fehler VOR jeder Ableitung, der Eintrag bleibt byte-gleich, auch über jedes weitere Sichern des Ankers. Vorher stand
     hier ein händischer Umzug mit Vormerkung: ein Weg, den nur Sub-Depots gingen. */
  if (Object.prototype.hasOwnProperty.call(e, 'vertretungsGrundlage') && e.vertretungsGrundlage != null) {
    const f = new Error('sub-vor-stufe-67'); f.code = f.message; f.vorStufe67 = true; throw f;
  }
  const { inhalt, subKey, reEncryptUmschlag, masterKey, platz, giltBis, vertretung, bindungBefund } = await subDepotEntsiegeln(e.umschlag, subPasswort);   // wirft bei Falschpasswort
  /* WIDERSPRUCH-SELBSTWEG: der Stand der eigenen Widersprüche der Person, SOFORT nach dem Entsiegeln — vor jeder Beleg-Prüfung und
     vor dem Normalisieren beim Betreten. Als Zeichenkette der Normalform: eine tiefe Kopie, die sich mit `inhalt` nicht mitändert.
     subDepotNeuVersiegeln vergleicht dagegen. Am Anker bleibt eine Sicht, damit der Hinweis auch bei geschlossenem Sub steht. */
  const eigeneWiderspruecheBeimOeffnen = _eigeneWiderspruecheNormalform(inhalt && inhalt.eigeneWidersprueche);
  _eigeneWiderspruecheSichtSetzen(e, inhalt && inhalt.eigeneWidersprueche);
  if (reEncryptUmschlag) e.umschlag = reEncryptUmschlag;                          // B1: NFC-Re-Seal → persistiert beim nächsten Anker-Save
  if (bindungBefund) {                                                            // Klartext-Bindung: dieselbe Warnung wie beim Anker
    _klartextBindungBefund = bindungBefund; _klartextBindungHinweisOffen = true;
    klartextBindungHinweisZeigen();
  }
  /* Wahl statt Schalter im Sub-Depot (VD-SEC-009 S5, 16.10.2026): ein Sub ist ein Depot wie jedes andere, seine mitgereisten Module
     wirken erst nach der Wahl. Die Ladeprüfung läuft hier, beim Öffnen des Subs, wie in depotLaden — additiv, ohne die Mengen des
     Ankers zu leeren und ohne dessen Wahl neu zu beginnen. Fällt sie aus, bleibt jedes nicht ab Werk erkannte Modul nicht gewählt. */
  await _checkStoredProofs(inhalt, belegOpts);
  // Vor dem ersten Zugriff markiert; ein älteres Sub noch einmal nach seiner Migration (subKontextBetreten). Eine neuere Fassung bleibt, wie sie ist.
  let pdfNebenOriginal = null;
  if (!_istNeuereFassung(inhalt)) {
    try { pdfNebenOriginal = await _pdfNebenOriginalFinden(inhalt); _pdfMarkierungNachtragen(inhalt, pdfNebenOriginal); } catch (e) { /* Nachtragen darf das Öffnen nie brechen */ }
  }
  // `giltBis`, `vertretung` (U2-ADR-452): Ende und Grundlage des Fachs, über das geöffnet wurde — RAM-only, für die FHIR-Vertretung.
  // `wahlMarkiert`: die Wahl wird je Öffnen einmal gestellt, beim ersten Betreten (subKontextBetreten).
  sessionSubKeys.set(depotUUID, { schluessel: subKey, inhalt, master: masterKey || null, platz: platz || 0, giltBis: giltBis || null,
    vertretung: vertretung || null, bindungBefund: bindungBefund || null, wahlMarkiert: false, eigeneWiderspruecheBeimOeffnen, pdfNebenOriginal });   // RAM-only (NFC-Key nach Fallback)
  return inhalt;
}

// Vertrauens-Modus verlassen: Sub-Key + Inhalt aus dem RAM entfernen.
function subDepotVertrauenSchliessen(depotUUID) {
  sessionSubKeys.delete(depotUUID);
}

/* ── Aktiver Sub-Depot-Kontext (Vollmacht-Sicht, Durchbau T1) ──────────────────
   Die verwaltende Person sieht UND bearbeitet ein geöffnetes Sub-Depot wie ihr
   eigenes: `data` zeigt dann auf den entschlüsselten Sub-Inhalt (RAM, aus
   sessionSubKeys). Beim Verlassen/Speichern wird dieser Inhalt mit dem SITZUNGS-
   Schlüssel re-verschlüsselt — kein Passwort nötig, gleiche depotUUID/pbkdf2Salt/
   depotSalt → die Identität des Sub-Depots bleibt, nur iv/ct sind neu. Der VdCrypto-
   Block wird ausschließlich ANGESTEUERT (VdCrypto.encryptDepot), nie verändert. */
let aktiverSubKontext = null;   // depotUUID des aktiven Sub-Depots | null = Anker
let _ankerData = null;          // hält die Anker-Daten, solange ein Sub-Kontext aktiv ist
let _ankerAkteur = null;        // hält den Anker-Sitzungs-Akteur, solange ein Sub-Kontext aktiv ist
function ankerDaten() { return _ankerData || data; }            // trägt verwalteteDepots
/* Kartenaktionen der Verwaltungsliste (15.10.2026, Befund SUB-DEPOT-EXPORT-KLICKWEG): die Liste zeigt die Karten aus dem
   Anker-Depot (renderVerwalteteDepots). Jede Aktion an einer Karte — Export als verschlüsselte Datei, Aushängen, Wieder-
   aufnehmen, Widerspruch, Vertrauen öffnen — sucht ihren Eintrag am selben Ort. Bis hierher suchten sie in `data`: hatte
   die Person ein Sub-Depot betreten, ist `data` dessen Inhalt, und jede dieser Aktionen fand die Karte nicht („Sub-Depot
   nicht gefunden“, angezeigt als „Das hat nicht geklappt“). Klassenwächter: tests/verwaltung-karten-aus-anker.test.js. */
function verwalteterEintrag(depotUUID) {
  const anker = ankerDaten();
  return ((anker && Array.isArray(anker.verwalteteDepots)) ? anker.verwalteteDepots : []).find((x) => x.depotUUID === depotUUID);
}
function imSubKontext() { return aktiverSubKontext != null; }
/* Die Einführung eines Bereichs, wie sie gezeigt und vorgelesen wird (Befund SUBKONTEXT-ANREDE, 31.10.2026). Im geöffneten Sub-Depot
   gehört das Depot einer anderen Person: dort gilt die Sub-Fassung in der dritten Person (`<bereich>.einfuehrungstextSub`), sonst die
   gewöhnliche. Gewählt wird hier und nicht am Bereichsobjekt, weil der Sub-Kontext die Bereiche aus der Datei neu aufbaut.
   Eine Probe hält, dass im Sub-Kontext keine Einführung die lesende Person anspricht. */
function bereichEinfuehrungImKontext(s) {
  if (!s) return undefined;
  if (imSubKontext()) {
    let t = null;
    try { t = textLesen(s.id + '.einfuehrungstextSub'); } catch (_) { t = null; }
    if (typeof t === 'string' && t.trim()) return t;
  }
  return s.einfuehrungstext;
}
// U2-ADR-508 (18.09.2026, Nachtrag): die Zusage vom 27.07.2026 (Voll-Sicherung nennt
// verwaltete Depots) hatte ihren einzigen Träger im entfernten offenen JSON-Export — dieser
// Helfer bringt sie am verbliebenen Vorgang ("Sicherungskopie erstellen") unter, dort, wo eine
// Bürgerin die echte Voll-Sicherung tatsächlich auslöst. Reine Funktion, eigens für den
// Wächter-Test testbar — die längere Fassung nur, wenn tatsächlich etwas zu nennen ist.
function sicherungskopieToastText() {
  const vd = ankerDaten() && Array.isArray(ankerDaten().verwalteteDepots) ? ankerDaten().verwalteteDepots : [];
  return vd.length > 0 ? STRINGS.sicherungskopieErstelltToastVerwaltete : STRINGS.sicherungskopieErstelltToast;
}

/* ── Sub-Depot-Akzentfarbe (Strang 3 Commit B, Palettentausch 04.08.2026) ──
   Jedes eingehängte Depot trägt einen Palette-Token-NAMEN (nie ein Hex) im Feld
   `akzent` der Klartext-Metadaten. Beim Betreten wird die Laufzeit-Variable
   --vm-chrome auf das gewählte Palette-Token gesetzt; mid/tief werden per
   color-mix aus der gewählten Farbe abgeleitet. Das Entfernen des Overrides
   (beim Verlassen) ist ein EIGENER, farbfreier Weg (`entferneSubDepotAkzentOverride`)
   — keine Palettenfarbe trägt mehr die Zweitbedeutung „kein Akzent" (Zug 3: vorher
   spielte Schiefer beide Rollen zugleich, ein Depot AUF Schiefer sah aus wie eines
   ohne Farbe). Read-time-Fallback deckt Bestands-Sub-Depots ohne Feld ab — kein
   Schema-Bump, kein Schreibzwang. */
// U2-ADR-236 (03.09.2026): schilf/malve angehängt, nicht eingeschoben — Bestands-Sub-Depots mit
// einem der ersten sechs Token-Namen bleiben unverändert; neue Sub-Depots erreichen die beiden
// erst nach dem sechsten (naechsterFreierAkzent, unten).
// Palette 05.10.2026 (Entscheidung Design, U2-ADR-236 Nachtrag): acht Töne, deren Farbton sich klar von Salbei unterscheidet.
// Hafer, Schilf und Flieder wählt kein neues Depot mehr; ein Bestandsdepot trägt seinen Namen in der Datei unverändert weiter und
// wird nur in der ANZEIGE auf den nächsten Ton abgebildet (SUBDEPOT_AKZENTE_FRUEHER) — kein Schreibzugriff, kein Schema-Bump.
const _DEPOT_TONES = inhaltAusModul('depot-tones', 'liste');   // { id, satz }, in the order in which they are given out
const SUBDEPOT_PALETTE = Object.freeze(_DEPOT_TONES.map((t) => t.id));
const SUBDEPOT_AKZENTE_FRUEHER = inhaltAusModul('akzente-frueher', 'objekt');
// The name of a tone (choice of colour, aria-label) stands in the text set under the key the module gives. Read at the call, after the texts are loaded.
function subDepotFarbName(tok) {
  const tone = _DEPOT_TONES.find((t) => t.id === tok);
  return tone ? STRINGS[tone.satz] : String(tok);
}
/* Nutzer-Rückmeldung (12.09.2026): "das Branding des sub-depots wird hoffentlich im Gerüst
   gemacht, so dass es die white labels auch abdeckt?" — GEMESSEN: nein, ein White-Label-Anbieter konnte
   seine Hausfarbe nicht setzen, jeder Wert außerhalb der acht benannten Töne fiel still auf
   'hafer' zurück (kein Fehler, keine Meldung). Auftrag: Vokabular öffnen (ein freier
   Hex-Wert ist erlaubt), Tor geschlossen halten (Form prüfen, nicht Zugehörigkeit — ein
   ungültiger Wert bleibt 'hafer', kann nichts ins Depot schmuggeln). Die acht bleiben als
   benannte Vorauswahl in `farbwahlAuswahlHTML` bestehen — die Bürgerin sieht weiter Namen,
   nicht einen Farbwähler; der freie Wert erreicht `akzent` nur über einen anderen Weg (White-
   Label-Konfiguration), nicht über dieses Dialogfeld. */
const _SUBDEPOT_HEX_MUSTER = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
function subDepotAkzentIstHex(wert) {
  return typeof wert === 'string' && _SUBDEPOT_HEX_MUSTER.test(wert.trim());
}
function _subDepotHexNormalisieren(hex) {
  let h = hex.trim().toLowerCase();
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];   // #abc → #aabbcc
  return h;
}
function subDepotAkzentToken(akzent) {
  if (SUBDEPOT_PALETTE.includes(akzent)) return akzent;
  const abgebildet = _eigenerWert(SUBDEPOT_AKZENTE_FRUEHER, akzent);
  if (abgebildet) return abgebildet;   // Bestandsdepot, nur Anzeige
  if (subDepotAkzentIstHex(akzent)) return _subDepotHexNormalisieren(akzent);
  return SUBDEPOT_PALETTE[0] || '';   // Whitelist/Form ungültig → Fallback (erste Farbe, keine Sonderbedeutung)
}
// Der EINSETZBARE CSS-Farbwert für die Akzentfläche selbst — var(--token) für die acht
// benannten Farben, der Hex-Wert selbst für einen freien White-Label-Wert. `var(--#rrggbb)`
// wäre kein gültiger Custom-Property-Name, darum eigens statt eines rohen `'var(--' + tok + ')'`.
function subDepotAkzentFarbe(akzent) {
  const tok = subDepotAkzentToken(akzent);
  const hex = _subDepotAkzentAlsHexOderNull(tok);
  return hex || 'var(--' + tok + ')';
}
/* Die Töne als echte Hex-Werte statt CSS-Custom-Properties — gebraucht, wo kein Stylesheet mitliest (PDF-Export, jsPDF kennt keine
   CSS-Variablen). Sie kommen aus dem Erscheinungsbild-Modul des Produkts (ERSCHEINUNGSBILD, Ebene `basis`), nicht aus dem Kern: die
   Palette ist Modul-Wert, das Gerüst trägt nur die Mechanik (Entscheidung 05.10.2026). Ohne gültiges Modul: null, der Aufrufer fällt
   zurück wie bei einem unbekannten Ton. Guard: tests/pdf-subdepot-akzent.test.js. */
function _subDepotModulHex(tok) {
  const eb = (typeof ERSCHEINUNGSBILD !== 'undefined' && ERSCHEINUNGSBILD && ERSCHEINUNGSBILD.gueltig && ERSCHEINUNGSBILD.ebenen) ? ERSCHEINUNGSBILD.ebenen.basis : null;
  const roh = eb ? eb['--' + tok] : null;
  return subDepotAkzentIstHex(roh) ? _subDepotHexNormalisieren(roh) : null;
}
/* Marke-Achse-Plan §5/§6 Schritt 6 (14.09.2026, Produktentscheidung „Option A"):
   acht Partner-Töne als EIGENES Konfektionierungsfeld, vom Partner selbst kuratiert — keine
   Ableitung aus nur zwei Markenfarben (zu wenig Unterscheidbarkeit für acht Sub-Depots, s.
   U2-ADR-236-Vorgeschichte). Rangfolge-Vorbau vor der Konstante, GENAU nach dem Muster von
   `AB_WERK_BRANDING_PRODUKT`: eine gebackene Region gewinnt vor dem nativen Rückfall.
   Die Haus-Palette kommt aus dem Erscheinungsbild-Modul (`_subDepotModulHex`).

   DIE AA-PRÜFUNG, GEMESSEN STATT GERATEN: keine der acht Haus-Farben ist heute schon in
   ROHER Form AA-tauglich (alle liegen bei 1.5–2.1:1 gegen Weiß/Papier — Pastelltöne, erst die
   `-linie`/`-papier-linie`/`-text`-Ableitungen erreichen AA, per Bisektion Richtung `--ink`).
   Was die acht HEUTE implizit erfüllen, ist ihr ROHER Mindestabstand zum Hintergrund — unter
   diesem Boden (gemessen: `hafer` liegt am niedrigsten, 1.64/1.58) verschwimmt ein Ton mit der
   Fläche, bevor er überhaupt als Akzent erkennbar ist. Reißt EIN Ton diesen Boden, wird die
   GANZE Partner-Palette verworfen (nicht nur der eine Ton) — dieselbe „reject, nicht darken"-
   Regel wie bei der 16-Rollen-Palette (U2-ADR-408) und dem Topbar-Gate (U2-ADR-297). */
/* Seit 09.10.2026 (Palette vom 05.10.2026, der Ton ist Fläche, nicht Linie): der Boden sinkt von 1,5 auf 1,15, weil die hellen Haus-
   Töne (Pfirsich 1,22/1,18, Hellblau 1,20/1,16, Rosé 1,27/1,22) darunter lägen. Er fängt weiter fast weiße Töne. Dazu das Kriterium, das
   die Fläche wirklich trägt: der Farbabstand Delta-E 2000 ≥ 12 zur Salbei-Leiste des eigenen Depots (#e2eada), gerechnet wie die Pastell-
   Tabelle vom 05.10.2026. Ein blasses Grün mit genug Kontrast fällt daran. Probe: tests/subdepot-partner-palette.test.js. */
const _SUBDEPOT_PARTNER_MIN_KONTRAST = _gestaltungsGrenze((ERSCHEINUNGSBILD_REGELN.partnerPalette || {}).kontrastMindest);
const _SUBDEPOT_PARTNER_MIN_DELTA_E = _gestaltungsGrenze((ERSCHEINUNGSBILD_REGELN.partnerPalette || {}).farbabstandMindest);
const _SUBDEPOT_SALBEI_LEISTE = _farbwert('leisteEigen');
function _farbeLab(hex) {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const h = _subDepotHexNormalisieren(hex);
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/* CIEDE2000 (Sharma, Wu, Dalal 2005). */
function _farbAbstandDE2000(hexA, hexB) {
  const [L1, a1, b1] = _farbeLab(hexA), [L2, a2, b2] = _farbeLab(hexB);
  const rad = Math.PI / 180, p7 = (c) => Math.pow(c, 7), P25 = Math.pow(25, 7);
  const Cm = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2, G = 0.5 * (1 - Math.sqrt(p7(Cm) / (p7(Cm) + P25)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2, C1 = Math.hypot(a1p, b1), C2 = Math.hypot(a2p, b2);
  const hw = (b, a) => { const w = Math.atan2(b, a) / rad; return w < 0 ? w + 360 : w; };
  const h1 = hw(b1, a1p), h2 = hw(b2, a2p);
  let dh = h2 - h1; if (C1 * C2 === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dL = L2 - L1, dC = C2 - C1, dH = 2 * Math.sqrt(C1 * C2) * Math.sin(dh * rad / 2);
  const Lm = (L1 + L2) / 2, Cp = (C1 + C2) / 2;
  let hm = h1 + h2; if (C1 * C2 !== 0) { if (Math.abs(h1 - h2) > 180) hm += (h1 + h2 < 360) ? 360 : -360; hm /= 2; }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + 0.015 * Math.pow(Lm - 50, 2) / Math.sqrt(20 + Math.pow(Lm - 50, 2)), SC = 1 + 0.045 * Cp, SH = 1 + 0.015 * Cp * T;
  const RT = -Math.sin(2 * 30 * Math.exp(-Math.pow((hm - 275) / 25, 2)) * rad) * 2 * Math.sqrt(p7(Cp) / (p7(Cp) + P25));
  return Math.sqrt(Math.pow(dL / SL, 2) + Math.pow(dC / SC, 2) + Math.pow(dH / SH, 2) + RT * (dC / SC) * (dH / SH));
}
function _subdepotPartnerPaletteGueltig(kandidat) {
  if (!kandidat || typeof kandidat !== 'object') return false;
  const gruende = [_farbwert('flaecheKarte'), _farbwert('flaecheSeite')];
  if (!_SUBDEPOT_SALBEI_LEISTE || gruende.includes(null)) return false;   // ohne Bezugsflächen lässt sich keine Palette prüfen
  for (const tok of SUBDEPOT_PALETTE) {
    const roh = kandidat[tok];
    if (!subDepotAkzentIstHex(roh)) return false;
    const hex = _subDepotHexNormalisieren(roh);
    if (gruende.some((g) => _brandingKontrastVerhaeltnisHex(hex, g) < _SUBDEPOT_PARTNER_MIN_KONTRAST)) return false;
    if (_farbAbstandDE2000(hex, _SUBDEPOT_SALBEI_LEISTE) < _SUBDEPOT_PARTNER_MIN_DELTA_E) return false;
  }
  return true;
}
/* AB_WERK_SUBDEPOT_PALETTE_PRODUKT:BEGIN */
const AB_WERK_SUBDEPOT_PALETTE_PRODUKT = null;
/* AB_WERK_SUBDEPOT_PALETTE_PRODUKT:END */
function _subdepotPaletteAktiv() {
  return _subdepotPartnerPaletteGueltig(AB_WERK_SUBDEPOT_PALETTE_PRODUKT) ? AB_WERK_SUBDEPOT_PALETTE_PRODUKT : null;
}
/* Die EINE Indirektionsstelle, über die alle fünf bestehenden Leser (subDepotAkzentFarbe/
   -TextFarbe/-Stark/-Linie/-PapierLinie) jetzt laufen, statt vier/fünf eigene Abfragen zu
   tragen: liefert einen HEX-Wert, wenn entweder ein freier Hex übergeben wurde ODER eine
   gültige Partner-Palette diesen Token deckt — sonst `null` (natives Token, CSS-Variable
   gewinnt wie bisher, UNVERÄNDERT). */
function _subDepotAkzentAlsHexOderNull(tok) {
  if (subDepotAkzentIstHex(tok)) return tok;
  const partner = _subdepotPaletteAktiv();
  return (partner && subDepotAkzentIstHex(partner[tok])) ? partner[tok] : null;
}
/* Löst EINEN Akzent-Wert (Token-Name oder freier Hex) zu einem echten #rrggbb auf — nie einer
   CSS-Referenz. Ein unbekannter/leerer Wert liefert null, der Aufrufer entscheidet über seinen
   eigenen nativen Rückfall (dieselbe Haltung wie `_hexZuRgb`). */
function _subDepotAkzentHexAufgeloest(akzent) {
  const tok = subDepotAkzentToken(akzent);
  const hex = _subDepotAkzentAlsHexOderNull(tok);
  return hex || _subDepotModulHex(tok);
}
/* PDF-CI im Sub-Kontext (13.09.2026, Auftrag „Kern: Eingabe springt, Sub-Depot-Farbe, PDF-CI"):
   ein Export AUS einem Sub-Depot heraus trug bislang ausschliesslich die Institutions-/native
   Farbe (`_markeFarbePrimaerRgb`, White-Label-bis-ins-PDF, 10.09.2026) — derselbe Befund wie an
   der Bildschirm-Fläche, hier auf den Titel-/Abschnitts-Akzent begrenzt. GOLD/die Wortmarke
   bleiben Institutions-Identität (wer das Dokument herausgibt) und bleiben darum unberührt —
   nur die salbei-farbene Akzentrolle (Titel, Abschnittsüberschriften, die Trennlinie) folgt dem
   Depot, in dem man gerade ist, dieselbe Regel wie U2-ADR-236 („der Rahmen trägt die Farbe des
   Depots, in dem man gerade ist") — hier auf ein Blatt übertragen, das keine Flächen kennt,
   sondern nur Linien/Text: kein Konflikt mit der Rand-statt-Fläche-Entscheidung, dieselbe Rolle
   fortgesetzt. Kein Override ohne echten Sub-Kontext UND eine echte Sub-Depot-Akzentfarbe. */
function _pdfSubAkzentPrimaerRgb(nativRgb) {
  try {
    if (typeof imSubKontext !== 'function' || !imSubKontext()) return nativRgb;
    const eintrag = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find((x) => x.depotUUID === aktiverSubKontext);
    const hex = eintrag && _subDepotAkzentHexAufgeloest(eintrag.akzent);
    return hex ? (_hexZuRgb(hex) || nativRgb) : nativRgb;
  } catch (e) { return nativRgb; }
}
// Zwei feste Textfarb-Kandidaten (Weiß, Ink) — dieselben wie beim White-Label-Produkt-Branding
// der Kopfzeile (_VD_BRANDING_TOPBAR_TEXT_KANDIDATEN). Rechnerisch deckungsgleich: die AA-
// Schwellen von Weiß (Kontrast ≥4,5 bis Leuchtdichte ≤0,1833) und Ink (≥4,5 ab Leuchtdichte
// ≥0,175) überlappen — für JEDEN Hintergrund gewinnt einer der beiden Kandidaten AA, nie eine
// Lücke dazwischen. Anders als die Kopfzeile (harter Boot-Gate, weist unter AA ab) ist dies
// hier reines Chrome — es gewinnt immer der bessere Kandidat, keine Ablehnung nötig.
const _SUBDEPOT_TEXT_KANDIDATEN = _VD_BRANDING_TOPBAR_TEXT_KANDIDATEN;
function _subDepotBesteTextfarbe(hex) {
  let bester = _SUBDEPOT_TEXT_KANDIDATEN[0] || 'var(--ink)', besterVerhaeltnis = 0;
  for (const kandidat of _SUBDEPOT_TEXT_KANDIDATEN) {
    const v = _brandingKontrastVerhaeltnisHex(kandidat, hex);
    if (v > besterVerhaeltnis) { besterVerhaeltnis = v; bester = kandidat; }
  }
  return bester;
}
// Mischt hex in Richtung --ink (#1c2a1e), Kanal für Kanal in Gamma-Raum — dieselbe Mechanik wie
// CSS' `color-mix(in srgb, …)`, hier vorab in JS gerechnet, weil das Ergebnis erst gegen einen
// Kontrast-Schwellwert GEMESSEN werden muss (eine CSS-Regel kann das nicht selbst entscheiden).
function _subDepotHexMitInkMischen(hex, inkAnteil, ink) {
  const a = parseInt(_subDepotHexNormalisieren(hex).slice(1), 16), b = parseInt(ink.slice(1), 16);
  const kanal = (shift) => {
    const ca = (a >> shift) & 255, cb = (b >> shift) & 255;
    return Math.round(ca + (cb - ca) * inkAnteil);
  };
  return '#' + [kanal(16), kanal(8), kanal(0)].map((c) => c.toString(16).padStart(2, '0')).join('');
}
// Verdunkelt hex Richtung --ink, bis der Kontrast gegen gegenHex mindestens minKontrast erreicht.
// Bisektion statt geschlossener Formel: die Leuchtdichte fällt monoton mit steigendem Ink-Anteil
// (Ink ist sehr dunkel), der Kontrast gegen ein HELLERES Ziel steigt also monoton mit — 24
// Schritte Bisektion treffen die Schwelle auf 2^-24 des Mischbereichs genau, weit unter jeder
// sichtbaren Farbabstufung. Liegt hex schon über der Schwelle, bleibt er unverändert (keine
// unnötige Abdunklung einer ohnehin AA-tauglichen Institutionsfarbe).
function _subDepotHexBisAAVerdunkeln(hex, gegenHex, minKontrast) {
  const h = _subDepotHexNormalisieren(hex);
  const ink = _farbwert('textDunkel');
  if (!ink || !gegenHex || _brandingKontrastVerhaeltnisHex(h, gegenHex) >= minKontrast) return h;
  let lo = 0, hi = 1, ergebnis = ink;
  for (let i = 0; i < 24; i++) {
    const mitte = (lo + hi) / 2;
    const kandidat = _subDepotHexMitInkMischen(h, mitte, ink);
    if (_brandingKontrastVerhaeltnisHex(kandidat, gegenHex) >= minKontrast) { ergebnis = kandidat; hi = mitte; }
    else lo = mitte;
  }
  return ergebnis;
}
// Textfarbe AUF der Akzentfläche (Chrome): für die acht benannten Töne die von Hand gerechnete
// Tabelle (--<tok>-text, identisch in allen drei Themes, s. :root-Kommentar); für einen freien
// White-Label-Hex zur LAUFZEIT gerechnet (_subDepotBesteTextfarbe) — die Tabelle kennt den Wert
// nicht, „nachschlagen" ist für ihn keine Option (U2-ADR-297-Vorbild: derselbe Bruch wie beim
// Produkt-Branding der Kopfzeile, dort test-seitig, hier erstmals im Kern selbst gerechnet).
function subDepotTextFarbe(akzent) {
  const tok = subDepotAkzentToken(akzent);
  const hex = _subDepotAkzentAlsHexOderNull(tok);
  if (hex) return _subDepotBesteTextfarbe(hex);
  return 'var(--' + tok + '-text)';
}
// Akzent ALS Text auf der hellen Content-Fläche: die acht benannten Töne nutzen die von Hand
// geprüfte Mischung mit der Textfarbe, deren Anteil das Erscheinungsbild nennt (measures.accentShareInText; erreicht AA auf #f6f5f1, s. Kommentar-Historie); ein freier Hex
// bekommt DIESELBE Zusicherung zur Laufzeit HERGESTELLT statt behauptet — verdunkelt nur so
// weit wie nötig, bis er dieselbe ≥4,5:1-Schwelle gegen #f6f5f1 selbst erreicht. Geltungsbereich
// wie bei den acht Token: gerechnet gegen die HELLE Fassung von --cream — Nacht-/Hochkontrast-
// Modus prüfen das für die acht nicht eigens nach (s. :root-Kommentar „identisch in allen drei
// Themes"), für einen freien Wert ist das darum ein bekannter, nicht eigens geschlossener Rand.
function subDepotAkzentStark(akzent) {
  const tok = subDepotAkzentToken(akzent);
  const hex = _subDepotAkzentAlsHexOderNull(tok);
  if (hex) return _subDepotHexBisAAVerdunkeln(hex, _farbwert('flaecheInhalt'), _gestaltungsGrenze(ERSCHEINUNGSBILD_REGELN.kontrastMindest));
  return 'color-mix(in srgb, var(--' + tok + ') ' + Math.min(100, uiMeasure('accentShareInText')) + '%, var(--ink))';   // without the measure: the colour of text
}
// Gesamtbild-UX-Konzept, Abschnitt C (27.08.2026): eigene, verdunkelte Fassung NUR für die
// Randlinie des "nie betreten"-Zustands — die Flächen-/Text-Töne (subDepotAkzentToken/
// subDepotTextFarbe) bleiben unverändert die hellen Werte. Freier Hex: verdunkelt bis ≥3:1
// gegen Weiß (Content-Karten liegen auf Weiß/Creme, s. Kommentar an den -linie-Token oben).
function subDepotAkzentLinie(akzent) {
  const tok = subDepotAkzentToken(akzent);
  const hex = _subDepotAkzentAlsHexOderNull(tok);
  if (hex) return _subDepotHexBisAAVerdunkeln(hex, _farbwert('flaecheKarte'), _gestaltungsGrenze(ERSCHEINUNGSBILD_REGELN.kontrastMindestFlaeche));
  return 'var(--' + tok + '-linie)';
}
/* S3 (28.11.2026): die Farbe einer Sub-Depot-Karte steht nicht mehr als style= im Markup. Ein Ton der Palette trägt
   data-sd-akzent="<ton>", die Werte setzt die Stilquelle (Regel je Ton, tools/erscheinung/stil/grundlage.css). Ein freier
   White-Label-Wert trägt data-sd-akzent-hex; subDepotHexAnwenden setzt seine vier Werte nach dem Rendern über das CSSOM
   (kein Inline-Stil im Markup). Probe: tests/subdepot-akzent-ohne-inline-stil.test.js. */
function subDepotAkzentAttr(akzent) {
  const tok = subDepotAkzentToken(akzent);
  const hex = _subDepotAkzentAlsHexOderNull(tok);
  if (hex) return ' data-sd-akzent-hex="' + escapeAttr(akzent) + '"';   // freier Wert oder Partner-Palette
  return ' data-sd-akzent="' + escapeAttr(tok) + '"';
}
function subDepotHexAnwenden(wurzel) {
  if (!wurzel || typeof wurzel.querySelectorAll !== 'function') return;
  for (const el of wurzel.querySelectorAll('[data-sd-akzent-hex]')) {
    const a = el.getAttribute('data-sd-akzent-hex');
    el.style.setProperty('--sd-akzent', subDepotAkzentFarbe(a));
    el.style.setProperty('--sd-akzent-text', subDepotTextFarbe(a));
    el.style.setProperty('--sd-akzent-linie', subDepotAkzentLinie(a));
    el.style.setProperty('--sd-akzent-stark', subDepotAkzentStark(a));
  }
}
// Die Papier-Randfassung (`subDepotAkzentPapierLinie`, U2-ADR-236) entfällt mit dem Umbau 13.11.2026: die Oberfläche trägt keine Personenfarbe mehr.
// D47 (2026-06-09): subDepotBalkenFarbe (6px-color-mix-Balken) ENTFÄLLT — ersetzt durch die
// volle-Breite-Kopfleiste (rohes Token, .sd-kopf), siehe renderVerwalteteDepots/CSS.
// Default beim Anlegen: erste freie Farbe in der Vergabe-Reihenfolge (Palettentausch:
// Hafer zuerst, größter Abstand zu Salbei — keine „zuletzt"-Sonderfarbe mehr nötig, da keine
// Farbe mehr den Default-Fall doppelt trägt).
const SUBDEPOT_DEFAULT_REIHENFOLGE = SUBDEPOT_PALETTE;   // Vergabe-Reihenfolge = Palette (05.10.2026)
function naechsterFreierAkzent(verwalteteDepots) {
  const liste = verwalteteDepots || [];
  const vergeben = new Set(liste.map(e => subDepotAkzentToken(e && e.akzent)));
  for (const t of SUBDEPOT_DEFAULT_REIHENFOLGE) if (!vergeben.has(t)) return t;
  // Erschöpfung (>6 Subs): zyklisch nach Anlege-Anzahl durchrotieren — benachbarte Subs bleiben
  // verschieden; keine Farbe ist ein Sonder-Rückfall.
  return SUBDEPOT_DEFAULT_REIHENFOLGE[liste.length % SUBDEPOT_DEFAULT_REIHENFOLGE.length];
}
// §2 (U2-ADR-024): aktiver Sub-Akzent-Basiswert ('var(--hafer)' …) oder null (kein Sub-Kontext).
// Damit der generische `--akzent` auch nach einem späteren Modus-Wechsel (der `--akzent` inline neu
// setzt) wieder auf den Sub-Akzent gezogen wird — reihenfolge-robust (s. Modus._setzeIntern).
var _subAkzentBasis = null;
// Entfernt den Sub-Depot-Akzent-Override vollständig — der EINZIGE Weg zurück zur Anker-Chrome
// (Zug 3: farbfrei, keine Palettenfarbe steht mehr dafür). Aufrufer: subKontextVerlassen.
function entferneSubDepotAkzentOverride() {
  const root = document.documentElement;
  ['--person', '--person-text', '--person-linie'].forEach(p => root.style.removeProperty(p));
  if (root.classList) root.classList.remove('sub-kontext');
  _subAkzentBasis = null;
}
// Setzt den Akzent EINES eingehängten Depots — eine der acht benannten Farben ODER ein freier
// White-Label-Hex (12.09.2026, Nutzer-Rückmeldung/Auftrag), immer mit vollem Override (Zug 3:
// keine Farbe verzweigt mehr in den überschriftlosen Default-Zweig).
function setzeSubDepotAkzent(akzent) {
  const tok = subDepotAkzentToken(akzent);
  const root = document.documentElement;
  /* Die Oberfläche bleibt Salbei (Entscheidung 13.11.2026, Umbau nach dem Desktop-Dummy): im Sub-Kontext wird nichts umgefärbt.
     Die Person zeigt sich nur durch ihre Farbe an drei Stellen — Farbkreis am Depot-Wechsler, 3-px-Streifen oben an der Kopfzeile,
     Kontextzeile unter der Kopfzeile. Dafür genügen drei Variablen (`--person*`, Gruppe `grundwerte.person` der Definition, U2-ADR-525). */
  root.style.setProperty('--person', subDepotAkzentFarbe(tok));
  root.style.setProperty('--person-text', subDepotTextFarbe(tok));
  root.style.setProperty('--person-linie', subDepotAkzentLinie(tok));
  _subAkzentBasis = null;
  if (root.classList) root.classList.add('sub-kontext');
  return tok;
}
// Markup der 6 Farb-Kreise (Anlege-Dialog). Jeder Kreis zeigt „Aa" in der TATSÄCHLICHEN
// Chrome-Textfarbe der jeweiligen Akzentfläche (D28-Vorschau: Farbe MIT Text, nicht nur Fläche).
function farbwahlAuswahlHTML(gewaehlt) {
  const sel = subDepotAkzentToken(gewaehlt);
  let h = '<fieldset class="farbwahl"><legend>' + escapeHTML(STRINGS.subFarbeLabel) + '</legend>' +
    '<div class="farbwahl-reihe" role="radiogroup" aria-label="' + escapeHTML(STRINGS.subFarbeLabel) + '">';
  for (const tok of SUBDEPOT_PALETTE) {
    const an = tok === sel;
    h += '<button type="button" class="farb-kreis" role="radio" data-akzent="' + escapeAttr(tok) + '"' + subDepotAkzentAttr(tok) +
      ' aria-checked="' + (an ? 'true' : 'false') + '" aria-label="' + escapeHTML(subDepotFarbName(tok)) + '"' +
      '>' +
      '<span class="farb-aa" aria-hidden="true">Aa</span></button>';
  }
  return h + '</div></fieldset>';
}

// Re-Versiegelt den RAM-Inhalt eines geöffneten Sub-Depots in seinen Umschlag:
// Sitzungs-Schlüssel, UNVERÄNDERTE depotUUID/pbkdf2Salt/depotSalt, nur neue iv/ct.
// Felder eines Umschlags, die diese Fassung nicht selbst schreibt — beim Neuschreiben mitnehmen, nie still verlieren
// (dieselbe Regel wie UMSCHLAG_FELDER_BEKANNT/_umschlagFremdfelderZurueckschreiben für den Anker).
function _umschlagUnbekannteFelder(u) {
  const raus = {};
  for (const k of Object.keys(u || {})) if (!UMSCHLAG_FELDER_BEKANNT.includes(k)) raus[k] = JSON.parse(JSON.stringify(u[k]));
  return raus;
}
async function subDepotNeuVersiegeln(depotUUID) {
  const e = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === depotUUID);
  const sess = sessionSubKeys.get(depotUUID);
  if (!e || !sess) throw new Error('sub-depot-nicht-offen:' + depotUUID);
  if (_subNeuereFassung.has(depotUUID) || _subMigrationFehler.has(depotUUID)) return e.umschlag;   // Versionstor: ein neueres oder nicht gehobenes Sub bleibt, wie es kam
  // Derselbe Speicherweg wie jedes Depot — ein V3-Bestand wird dabei V4 (gleiche depotUUID und Salze, gleiches Passwort).
  if (sess.platz !== 0 || !sess.master) return e.umschlag;   // über ein Fach geöffnet: nur lesend, nichts zurückschreiben
  /* WIDERSPRUCH-SELBSTWEG: Vivodepot ändert den Widerspruch der Person nicht. Weicht die Normalform vom Stand beim Öffnen ab, wird
     nichts geschrieben und der Umschlag bleibt byte-gleich. GRENZE: eine Regel des Kerns, keine Kryptografie — wer das Sub-Passwort
     kennt, kann mit eigenem Code neu versiegeln. Fehlt der Stand beim Öffnen, wird ebenfalls nichts geschrieben (fail-closed).
     Probe: tests/widerspruch-selbstweg.test.js. */
  if (typeof sess.eigeneWiderspruecheBeimOeffnen !== 'string'
      || _eigeneWiderspruecheNormalform(sess.inhalt && sess.inhalt.eigeneWidersprueche) !== sess.eigeneWiderspruecheBeimOeffnen) {
    const f = new Error('widerspruch-der-person-unveraenderlich'); f.code = f.message; throw f;
  }
  const fremd = _subFremdfelderGeprueft(e.umschlag, sess.bindungBefund);   // Klartext-Bindung: abweichende Fremdfelder nicht waschen
  const neu = await _depotV4Schreiben(sess.inhalt, { hkdfKey: sess.master,
    pbkdf2Salt: base64ToBytes(e.umschlag.pbkdf2.salt), depotSalt: base64ToBytes(e.umschlag.depotSalt), depotUUID }, fremd);
  e.umschlag = Object.assign(fremd, neu);
  return e.umschlag;
}

/* U2-ADR-188 — „Die Registry folgt data": dieselben Register (plus Code-Listen, s. u.), die
   depotLaden() beim Öffnen aus dem geladenen Objekt aufbaut (:16650 ff.), hier gebündelt
   für jede Stelle, die `data` OHNE ein depotLaden() wechselt: Sub-Kontext betreten/
   verlassen (rebuilden aus dem jeweils neuen `data`) und der Depot-Reset (leeren, `d`
   dort bewusst `null`). Die Funktion selbst normalisiert nicht; `subKontextBetreten` ruft
   depotNormalisieren() direkt nach ihr (S5, 23.09.2026: das Betreten eines Subs ist sein Laden,
   U2-ADR-002 — die frühere Annahme „reiner Kontextwechsel" hielt einen älteren Sub-Inhalt auf
   seinem Schema). Bewusst eine eigene Funktion statt eines Umbaus von depotLaden() selbst
   (dort bleibt die bereichsModule-vor-normalisieren-Reihenfolge unangetastet).

   Code-Listen (CODE_LISTEN, :17883) sind die EINE Ausnahme von „folgt data": die
   Funktion registriert nur additiv (codeListeAnmelden() überschreibt per systemId,
   löscht nie), und dieselbe Liste trägt zusätzlich die EINGEBAUTEN @vd-codeliste-Blöcke,
   die nur einmal beim Boot laufen. Ein `d=null`-Aufruf hier räumt darum keine gedockte
   Code-Liste ab — vorbestehend, nicht durch diese Funktion verursacht, hier nur nicht
   verschlimmert (additiv bleibt additiv, wie im bestehenden depotLaden()-Weg auch). */
function _alleModulRegisterAusDepotAnmelden(d) {
  // U2-ADR-387 (Ab-Werk-Rangfolge, 08.09.2026): bei JEDEM Depot-Übergang neu gesät, wie die
  // Registry-Aufbauten daneben — "bei JEDEM Depot-Übergang" ist genau die Zusage, die ein zwei
  // Jahre altes Depot braucht, das im Pro-Produkt geöffnet wird: es wird zu einem Pro-Depot,
  // ohne dass ihre Datei sich ändert (s. Kopf-Kommentar an _logikModuleAlle).
  // REIHENFOLGE GEMESSEN, NICHT ZUFÄLLIG (08.09.2026): Bereiche VOR Logikmodulen —
  // ein Pro-Logikmodul referenziert seinen eigenen Sektor (z. B. 'pro-vertretung-vollmachten'),
  // den erst _bereichsModuleAusDepotAnmelden()/_sektorIndexNeuBauen() in SEKTOR_BY_ID einträgt.
  // Liefe die Logikmodul-Saat zuerst, fiele ein Pro-Modul durch einen Sektor, den es selbst
  // mitbringt — geprüft, nicht angenommen (eine nicht öffentliche Probe).
  _BEREICH_IDS_RUHEND_IMPORT = Object.freeze([]);   // RUHENDE BEREICHE: Einlese-Rest endet am Depot-Übergang
  _BEREICH_IDS_RUHEND_SITZUNG = Object.freeze([]);   // VORLAGEN ERGÄNZEN: endet ebenso
  _FELDER_GEOEFFNET_SITZUNG = Object.freeze([]);     // dito, die geöffneten privaten Felder
  try { _bereichsModuleAusDepotAnmelden(d); } catch (e) { /* Registry-Aufbau darf den Kontextwechsel nie brechen */ }
  try { _abWerkLogikModule = _logikModulAbWerkSeed(d); } catch (e) { /* dito */ }
  try { _situationsModuleAusDepotAnmelden(d); } catch (e) { /* Registry-Aufbau darf den Kontextwechsel nie brechen — U2-ADR-246 */ }
  try { _angehoerigenVorlagenAusDepotAnmelden(d); } catch (e) { /* Registry-Aufbau darf den Kontextwechsel nie brechen — U2-ADR-435 */ }
  try { _wizardsModuleAusDepotAnmelden(d); } catch (e) { /* Registry-Aufbau darf den Kontextwechsel nie brechen — U2-ADR-250 */ }
  try { _ereignisAchseModuleAusDepotAnmelden(d); } catch (e) { /* Registry-Aufbau darf den Kontextwechsel nie brechen — U2-ADR-251 */ }
  try { _codeListenAusDepotAnmelden(d); } catch (e) { /* dito */ }
  try { _rechtsraumModuleAusDepotAnmelden(d); } catch (e) { /* dito */ }
  try { _stellensatzModuleAusDepotAnmelden(d); } catch (e) { /* dito */ }
  try {
    _textsatzModuleAusDepotAnmelden(d); textsatzNeuAnwenden();
    textsatzSchreibrichtungAnwenden();
    textsatzSprachkennungAnwenden();
  } catch (e) {
    /* (06.09.2026, nach U2-ADR-313), derselbe Fund wie an
       `vorDepotKonfigurationAnwenden()`s äußerem catch, hier UNABHÄNGIG wiedergefunden: diese
       Funktion läuft bei JEDEM Depot-Übergang (Vorschau, Anlegen, Laden, Sub-Kontext, Reset,
       s. Kommentar an der Definition) — ein stiller Schluck hier hinterließ dieselben
       „undefined"-Beschriftungen, nur an einem noch häufiger getroffenen Ort. Laut machen,
       dann bestmöglich wiederherstellen (nur der Füll-Lauf, nicht die Rücknahme erneut —
       dieselbe Begründung wie dort). */
    console.error('textsatz-lauf-abgebrochen:_alleModulRegisterAusDepotAnmelden', e);
    try {
      TEXTSATZ_FEHLSTELLEN.length = 0;
      _textsatzOrteBegehen(_TEXTSATZ_FUELLEN);
    } catch (e2) {
      console.error('textsatz-wiederherstellung-gescheitert:_alleModulRegisterAusDepotAnmelden', e2);
    }
  }
  try { _institutionsArtenAusDepotAnmelden(d); } catch (e) { /* dito */ }
  try { _blattformatModuleAusDepotAnmelden(d); } catch (e) { /* dito */ }
  try { _bedingungskatalogModuleAusDepotAnmelden(d); } catch (e) { /* dito */ }
}

// Sub-Kontext betreten: `data` → Sub-Inhalt, Modus 'vollmacht'. Sub-Depot muss entsiegelt sein.
/* ── KONTEXTGEBUNDENER ZUSTAND — EINE Liste (19.09.2026, Fehlerpfad 3/5·B) ───────────────
   Alles, was zur Sicht auf EIN Depot gehört (welche Ansicht, welcher Bereich, welcher Wizard an
   welchem Schritt mit welchem Fehler, was gerade ausgewählt oder in einem Dialog angelegt wird),
   steht HIER. Wer den Kontext wechselt — Sub-Depot betreten, Sub-Depot verlassen — ruft
   kontextZustandZuruecksetzen(), nicht eine handgeschriebene Teilliste: `data` zeigt danach auf
   ein anderes Depot, und ein stehen gebliebener Wizard oder eine Auswahl schriebe die nächste
   Antwort in den falschen Umschlag (gemessen: Wizard des Sub-Depots, „Weiter" nach dem Verlassen
   → Antwort im ANKER-Umschlag). Beim Betreten stand vorher nur `aktiveAnsicht` und `aktiverSektorId`.
   NEUE kontextgebundene Variable: hier eintragen. tests/kontextzustand-registry.test.js findet
   jede `let`-Variable dieser Namensart (aktiv…, wizard…, …Modal…/…Dialog…/…Overlay…/…Zusammenstellung…),
   die weder hier steht noch dort mit Grund als kontextfrei geführt ist. */
const KONTEXT_ZUSTAND = [
  ['aktiverSektorId', () => { aktiverSektorId = (bereicheAlle()[0] && bereicheAlle()[0].id) || null; }],
  ['aktiveAnsicht', () => { aktiveAnsicht = 'sektor'; }],
  ['aktiveSituationId', () => { aktiveSituationId = null; }],
  ['aktiveLageId', () => { aktiveLageId = null; }],
  ['aktiverAngBlattId', () => { aktiverAngBlattId = null; }],
  ['aktiverWizardId', () => { aktiverWizardId = null; }],
  ['wizardSchrittIndex', () => { wizardSchrittIndex = 0; }],
  ['wizardFehlerGrund', () => { wizardFehlerGrund = null; }],
  ['wizardZeilenFehler', () => { wizardZeilenFehler = {}; }],
  ['wizardZeilenEingabe', () => { wizardZeilenEingabe = {}; }],
  ['wizardRueckkehr', () => { wizardRueckkehr = null; }],
  ['_zusammenstellungAuswahl', () => { _zusammenstellungAuswahl = []; }],
  ['_zusammenstellungName', () => { _zusammenstellungName = ''; }],
  ['_zusammenstellungSuche', () => { _zusammenstellungSuche = ''; }],
  ['_zusammenstellungGruppeOffen', () => { _zusammenstellungGruppeOffen = null; }],
  ['_eintragModalNeuePersonen', () => { _eintragModalNeuePersonen = []; }],
  ['_suchtrefferText', () => { _suchtrefferText = ''; }],
  ['_suchtrefferListe', () => { _suchtrefferListe = []; }],
];
function kontextZustandZuruecksetzen() {
  for (const [, setzeZurueck] of KONTEXT_ZUSTAND) setzeZurueck();
}

function subKontextBetreten(depotUUID) {
  const sess = sessionSubKeys.get(depotUUID);
  if (!sess) throw new Error('sub-depot-nicht-entsiegelt:' + depotUUID);
  // Handelnde Person aus dem Anker merken; Anker-Akteur sichern.
  // Beim direkten Wechsel von Sub zu Sub zeigt data auf das vorige Sub; Person und Name kommen auch dann aus dem Anker.
  const ankerAk = aktiverSubKontext ? _ankerAkteur : aktuellerSitzungsAkteur();
  const ankerPerson = ankerAk && ((ankerDaten() || {}).menschen || []).find(m => m && m.id === ankerAk.personId);
  const handelnderName = (ankerPerson && ankerPerson.name) || '';
  const handelnderNameFrei = (handelnderName && personNameZurAusgabe(ankerAk.personId, handelnderName, ankerDaten())) || '';
  if (!aktiverSubKontext) { _ankerData = data; _ankerAkteur = ankerAk; }   // Anker nur beim ersten Eintritt sichern
  aktiverSubKontext = depotUUID;
  data = sess.inhalt;                                           // ab jetzt zeigt data auf den Sub-Inhalt
  _subNurLesendAktiv = sess.platz !== 0;
  /* Wahl statt Schalter (VD-SEC-009 S5, 16.10.2026): markieren VOR dem ersten Register, sonst wirkte ein mitgereistes Modul des Subs
     ohne Wahl. Additiv (ohne `neu`): die Wahl des Ankers bleibt. Nur beim ersten Betreten je Öffnen — ein späteres Betreten
     nähme sonst eine getroffene Wahl und einen Einlass dieser Sitzung zurück. Probe: tests/wahl-sub-depot-betreten.test.js. */
  const _ersteWahl = !sess.wahlMarkiert;
  if (_ersteWahl) _depotModuleNichtGewaehltMarkieren(data);
  // U2-ADR-188: „die Registry folgt data" — der Sub bringt eigene Module mit (eigenes
  // bereichsModule/textsatzModule/… wie jedes strukturell gleiche Depot), die bislang nur
  // in data.* standen, nie in den fünf Laufzeit-Registries. Ohne diese Zeile wirkte ein
  // ins Sub gedocktes Modul nie sichtbar — Fund (01.09.2026), live nachgestellt.
  _alleModulRegisterAusDepotAnmelden(data);
  /* S5 (23.09.2026): ein Sub-Depot ist ein Depot wie jedes andere (U2-ADR-002). Sein Inhalt kommt aus einem
     versiegelten Umschlag, der älter sein kann als dieser Kern, und durchläuft darum dieselben Migrationen wie
     depotLaden() — in derselben Reihenfolge: erst die Register des Subs (oben), dann normalisieren (A389, sonst
     räumte die Rettung angedockte Bereiche des Subs in den Rettungsslot). Steigt die Schemanummer, wird der
     Stand als ungespeichert markiert, damit das Versiegeln beim Verlassen den migrierten Inhalt schreibt.
     Probe: tests/sub-depot-migrationen.test.js. */
  const _schemaVorMigration = (typeof data.schemaVersion === 'number') ? data.schemaVersion : null;
  if (_istNeuereFassung(data)) _subNeuereFassung.set(depotUUID, data.schemaVersion);   // Versionstor: nur lesen, nicht normalisieren
  else {
    try { _vorlagenFelderInBereichUebernehmen(data); } catch (e) { /* eine Übernahme darf das Betreten nie brechen */ }
    /* IMPORT A6: wirft die Migration, gilt der Stand vor ihr, und das Sub ist nur lesend (s. _migrationVersuchen). */
    _chipDepotKennung = depotUUID;   // Altbestand-Chips: Kennung je Depot (Stufe 104), s. _chipKennungenNachtragen
    const _mig = _migrationVersuchen(data, 'sub-betreten');
    if (_mig.ok) _subMigrationFehler.delete(depotUUID); else _subMigrationFehler.set(depotUUID, _mig);
    if (_mig.ok) { try { _pdfMarkierungNachtragen(data, sess.pdfNebenOriginal); } catch (e) { /* Nachtragen darf das Betreten nie brechen */ } }   // gelesen beim Entsiegeln
  }
  // Gehobene Modul-Objekte sind neue Objekte: erneut markieren, wie depotLaden nach depotNormalisieren.
  if (_ersteWahl) { _depotModuleNichtGewaehltMarkieren(data); sess.wahlMarkiert = true; _erweiterungWahlOffen = true; }
  if (_schemaVorMigration != null && typeof data.schemaVersion === 'number' && data.schemaVersion > _schemaVorMigration) {
    _alleModulRegisterAusDepotAnmelden(data);
    data._migrationHinweisNoetig = true;
    markiereUngespeichert(1);
  }
  // Sitzungs-Akteur im Sub-Kontext: dieselbe Person, aber für eine andere handelnd, IM Sub-Depot eingetragen.
  // Ohne das würfe das Stempeln (Bearbeiten ginge nicht) und der Name wäre im Sub nicht auflösbar.
  /* Wiedergefunden wird die handelnde Person an ihrer Kennung in diesem Depot (`handelndeKennung` am Eintrag des Ankers) oder am
     gleichlautenden vollen Namen, nie am gekürzten: „Erika“ träfe auch eine andere Erika. Neu angelegt wird sie mit dem freigegebenen
     Namen, ohne Rest ohne Namen. Ein früher mit vollem Namen angelegter Eintrag bleibt, wie er ist. */
  const _ankerEintrag = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === depotUUID);
  const menschenImSub = data.menschen || [];
  const vorhanden = (_ankerEintrag && _ankerEintrag.handelndeKennung && menschenImSub.find(m => m.id === _ankerEintrag.handelndeKennung))
    || (handelnderName ? menschenImSub.find(m => m.name === handelnderName) : null);
  // Versionstor: in einem neueren Sub wird die handelnde Person nicht angelegt; gelesen wird ohne eigenen Eintrag.
  const subPersonId = vorhanden ? vorhanden.id : ((_subNeuereFassung.has(depotUUID) || _subMigrationFehler.has(depotUUID)) ? null : personSicherstellen(handelnderNameFrei));
  /* Die Kennung steht immer am Eintrag des Ankers: sonst legte ein neuer Name im eigenen Depot hier eine zweite Person an, und die erste
     ginge als Kontakt hinaus (Befund VERTRETUNGSNAME-OHNE-FRAGE). Der nur angelegte Eintrag folgt dem neuen Namen, solange nichts daran
     zurückgehalten ist. */
  if (_ankerEintrag && subPersonId) _ankerEintrag.handelndeKennung = subPersonId;
  if (vorhanden && handelnderName && handelnderName === handelnderNameFrei && vorhanden.name !== handelnderName && _nurKennungUndName(vorhanden)
    && !_subNurLesendAktiv && !_subNeuereFassung.has(depotUUID) && !_subMigrationFehler.has(depotUUID)) vorhanden.name = handelnderName;
  if (subPersonId) setzeSitzungsAkteur({ personId: subPersonId, eigenschaft: ACTING_PERSON.storedValue, vollmachtsGrundlage: depotUUID });
  kontextZustandZuruecksetzen();                                // Sub-Sicht startet beim ersten Bereich, ohne Zustand des Ankers
  // Sub-Depot-Akzentfarbe aus den Anker-Metadaten lesen (Read-time-Fallback via subDepotAkzentToken).
  const _eintrag = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === depotUUID);
  setzeSubDepotAkzent(_eintrag && _eintrag.akzent);
  // Gesamtbild-UX-Konzept, Abschnitt C (27.08.2026): „nie betreten" ist ein ABGELEITETER
  // Zustand (subDepotNieBetreten), kein eigenes Bool-Feld — hier wird beim ERSTEN echten
  // Betreten genau einmal ein Ereignis nachgetragen, dieselbe Provenance-Mechanik wie
  // `eingehaengt` bei subDepotEinhaengen. App ist vor v1 (keine echten Bestandsdepots,
  // Produktentscheidung 27.08.2026) — keine Migration für ältere Einträge nötig.
  // Selbstheilung ergänzt (Code-Review 28.08.2026): dieselbe Absicherung wie die drei
  // Geschwister-Schreibstellen — ein fehlendes Array darf das Betreten-Ereignis nicht
  // lautlos verschlucken.
  if (_eintrag && !Array.isArray(_eintrag.delegationsGeschichte)) _eintrag.delegationsGeschichte = [];
  if (_eintrag && Array.isArray(_eintrag.delegationsGeschichte)
      && !_eintrag.delegationsGeschichte.some(x => x.art === 'betreten')) {
    _eintrag.delegationsGeschichte.push({
      art: 'betreten', zeitpunkt: new Date().toISOString(),
      initiiert_von: 'verwaltend', akteur: (ankerAk && ankerAk.personId) || null,
    });
  }
  Modus._setzeIntern(ACTING_PERSON.mode);                            // färbt + rendert die Sub-Sicht
  if (_subNeuereFassung.has(depotUUID) || _subMigrationFehler.has(depotUUID)) neuereFassungHinweisZeigen();   // Versionstor im Sub
}

// Gesamtbild-UX-Konzept, Abschnitt C (27.08.2026): abgeleiteter Zustand statt gespeichertem
// Bool-Feld — „nie betreten" heisst: kein 'betreten'-Ereignis in der Provenance-Kette.
// `vorabEintrag` optional (Code-Review 28.08.2026): der Verwaltete-Depots-Render hat den
// Eintrag schon in der Hand und kann die erneute O(n)-Suche über alle Aufrufer der
// Renderschleife sparen — ohne den bestehenden depotUUID-Vertrag für andere Aufrufer
// (u.a. Tests) zu ändern.
function subDepotNieBetreten(depotUUID, vorabEintrag) {
  const eintrag = vorabEintrag || ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === depotUUID);
  if (!eintrag) return false;
  return !Array.isArray(eintrag.delegationsGeschichte) || !eintrag.delegationsGeschichte.some(x => x.art === 'betreten');
}

// Sub-Kontext verlassen: letzten Stand re-versiegeln, `data` → Anker, Modus 'anker'.
async function subKontextVerlassen() {
  if (!aktiverSubKontext) return;
  const uuid = aktiverSubKontext;
  await subDepotNeuVersiegeln(uuid);                            // Bearbeitung in den Umschlag sichern
  data = _ankerData; _ankerData = null; aktiverSubKontext = null; _subNurLesendAktiv = false;
  // U2-ADR-188: die Hälfte, die man beim Bauen vergisst (01.09.2026) — ohne
  // diese Zeile bliebe die Registry auf dem Stand des VERLASSENEN Sub stehen, und der
  // Anker trüge fortan dessen Beschriftungen. Sähe wie eine Regression aus, ist aber
  // nur die andere Hälfte derselben Zusage wie beim Betreten.
  _alleModulRegisterAusDepotAnmelden(data);
  sitzungsAkteur = _ankerAkteur; _ankerAkteur = null;          // Anker-Akteur wiederherstellen
  /* Der Zustand des VERLASSENEN Sub-Depots darf den Wechsel nicht überleben (Fehlerpfad 3/5·B): ein
     offener Wizard schriebe die nächste Antwort in den ANKER-Umschlag, weil `data` jetzt der Anker
     ist. Alles Kontextgebundene steht in KONTEXT_ZUSTAND. */
  kontextZustandZuruecksetzen();
  entferneSubDepotAkzentOverride();                            // Override entfernen (farbfrei, Zug 3) → Anker-Chrome
  Modus._setzeIntern('anker');
}

/* ── D42 — EINE context-aware Datei-Sicherung für ALLE Aufrufer ────────────────────
   Genutzt von: Schließen-Schutz (primärer Weg, U2-ADR-031), Moduswechsel-Konfliktdialog
   ("Erst als Datei sichern"), Sub-Anlegen, und der Sichern-Knopf (Topbar-Status-Pille
   #tb-save-knopf) — dort NUR noch in zwei Fällen (U2-ADR-212): 'keine-datei' (bewusster
   Export, Ebene 2) und wiederholter Fehlschlag (Eskalationsweg). Der Regelfall-Klick im
   internen Modus geht seit U2-ADR-212 über kernAPI.speichern()/depotPersistieren() nach
   depotInternSichern() — keine Datei je Klick mehr (Firefox/Safari-Befund).
   • Anker-Kontext: der normale Weg (depotSerialisieren `data`=Anker mit Anker-Globals).
   • Sub-Kontext: die Krypto-Globals zeigen ohnehin auf den ANKER, nur `data` auf den Sub. Darum
     erst die Sub-Edits mit dem SUB-Key in den Anker-Umschlag versiegeln (subDepotNeuVersiegeln),
     dann den ANKER (`_ankerData`, ausdrücklich übergeben) mit dem Anker-Key serialisieren + schreiben;
     `data` bleibt dabei beim Sub (SUB-SICHERN-FENSTER, 02.11.2026: kein Umhängen mehr). KEINE VdCrypto-Änderung, kein
     Schema-Bump (gleiche Sechs-Felder-Umschläge, gleiche zwei Schlüssel). Behebt den alten
     korrupten Pfad „Sub-Inhalt mit Anker-Key". */
async function depotInDateiSichern(optionen) {
  if (_ankerNurLesen()) { try { _schreibenErlaubtPruefen(); } catch (_) { /* Hinweis gezeigt */ } return; }   // Versionstor (auch Migrationswurf)
  if (imVorschau()) { flowDepotAnlegen(); return; }   // Umschau: kein Schreibrecht, Sichern heißt Depot anlegen (06.10.2026)
  // ── Fixliste Nr. 1, Senke 1: trägt die gebundene Datei einen fremderen Stand als
  //    den, den wir zuletzt geschrieben/geladen haben? Dann NICHT in place schreiben.
  //    Vor dem Wiedereinstiegs-Marker unten, damit ein Konflikt ihn nicht verbraucht.
  if (!(optionen && optionen.ueberschreiben)) {
    const kmD = await _dateiStandKonflikt();
    if (kmD.konflikt && optionen && optionen.still) { markiereSpeichernFehlgeschlagen(); return 'konflikt'; }   // das automatische Schreiben fragt nicht
    if (kmD.konflikt) {
      _speicherKonfliktFragen(kmD, true, (wahl) => {
        if (wahl !== 'ueberschreiben') dateiBindungZuruecksetzen();   // neuer Name → der Picker fragt erneut
        return depotInDateiSichern({ ueberschreiben: true });         // gilt der Datei, nie dem internen Stand
      });
      return 'konflikt';
    }
  }
  // Wiedereinstieg Teil B: erstes BEWUSSTES Datei-Sichern dieses (eigenen) Depots? Den Marker JETZT
  // setzen, damit er in DIESE Datei UND den IDB-Cache mitgeschrieben wird → der Rückweg-Hinweis kommt
  // genau einmal pro Depot, auch über einen Reload hinweg. Nur im Anker-Kontext (kein Sub): der Hinweis
  // erklärt das Wieder-Hineinkommen ins EIGENE Vivodepot. Bei abgebrochenem Save wird der Marker
  // zurückgerollt (s. u.), damit der Hinweis fällig bleibt.
  // S16 („S16 und S18", 09.08.2026) — ein automatischer, stiller Schreibversuch
  // (`optionen.ohneToast`) zählt NICHT als das „erste BEWUSSTE Datei-Sichern": der Rückweg-
  // Hinweis ist ein einmaliger, LEHRENDER Modal-Dialog — ihn während eines unbemerkten
  // Hintergrund-Schreibvorgangs zu zeigen, wäre eine unangekündigte Unterbrechung UND würde
  // den Marker verbrauchen, sodass die Bürgerin die Erklärung bei ihrem ersten ECHTEN,
  // bewussten Sichern nie zu sehen bekäme. Der Marker bleibt darum offen, bis ein Sichern
  // ohne dieses Flag läuft.
  const ersteDateiSicherung = !!(data && !imSubKontext() && !data._wiedereinstiegHinweisGezeigt
    && !(optionen && optionen.ohneToast));
  if (ersteDateiSicherung) data._wiedereinstiegHinweisGezeigt = true;
  // Stück 1: im internen Modus VOR der Datei den IDB-Cache aktuell schreiben (still, kein eigener Toast),
  // damit ein Datei-Save den Komfort-Cache nicht veralten lässt (sonst lädt ein Reload den alten Stand).
  // Im Datei-Modus ist internerSpeicherModus() false → übersprungen.
  // Persistenz Stück 5 (Nachtrag 08.08.2026, Zug 3): dieser Cache-Schreibversuch ist jetzt geschützt
  // — scheitert er, markiert er sich als Fehlschlag (vierter Zustand), blockiert aber NICHT die
  // Datei, die gleich folgt (IDB ist Komfort-Cache, die Datei ist der Verlass, s. o.). Vorher warf
  // ein Fehlschlag hier die ganze Funktion, BEVOR der Download versucht wurde — sichtbar nichts
  // geschah, obwohl genau dieser Knopf laut U2-ADR-031 die ehrliche Datei-Aktion sein soll.
  let weg, aufGeraet = true;
  const mark = _changeCount;                                 // before a sub-depot is sealed: a later change is in neither envelope
  const depotUUID = aktuelleDepotUUID;
  const changed = () => aktuelleDepotUUID !== depotUUID;     // geschlossen oder gewechselt, während das Gerät schrieb
  if (imSubKontext()) {
    const anker = _ankerData;                         // vor dem Warten festgehalten
    await subDepotNeuVersiegeln(aktiverSubKontext);   // Sub-Edits (sess.inhalt, Sub-Key) → Anker-Umschlag
    // SUB-SICHERN-FENSTER: der Anker wird übergeben, `data` bleibt beim Sub-Depot (s. depotInternSichern).
    if (internerSpeicherModus()) aufGeraet = await _internMitschreiben(anker);
    weg = changed() ? null : await depotHerunterladen({ quelle: anker, mark });
  } else {
    if (internerSpeicherModus()) aufGeraet = await _internMitschreiben(null);
    weg = changed() ? null : await depotHerunterladen({ mark });
  }
  if (weg === null) return null;                             // das Depot ist inzwischen zu: keine Marke, keine Meldung, kein Hinweis
  if (weg === 'abgebrochen' || weg === 'vorschau') {         // Teilen abgebrochen / Vorschau → kein „gespeichert"
    if (ersteDateiSicherung && data) data._wiedereinstiegHinweisGezeigt = false;   // Save kam nicht durch → Marker zurück
    return weg;
  }
  // Zug 1 (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — GEMESSEN während des Baus: depotHerunterladen()
  // setzt bei weg==='download' bereits den dritten Zustand (markiereDateiSicherungUnbestaetigt, kein
  // Erfolg). Ohne diese Weiche hätte das darauffolgende, unconditional markiereGespeichert() genau
  // diese Unterscheidung sofort wieder zugedeckt — der Browser-Rauchtest (Zug 5) zeigte das rot: die
  // App schloss trotz unbestätigtem Download, weil DIESE Funktion den Zähler eigenständig nullte.
  if (weg === 'download' || weg === 'zielverlust') {
    if (ersteDateiSicherung && data) data._wiedereinstiegHinweisGezeigt = false;   // unbekannt bleibt unbekannt (S11: auch nach Zielwechsel)
    return weg;
  }
  markiereGespeichert(mark);                                 // Zähler 0 (Datei-Signal wurde in depotHerunterladen gesetzt)
  if (istUngespeichert()) _autoDateiSchreibenAnstossen();    // entered while writing: the next automatic write takes it along
  if (!aufGeraet) markiereSpeichernFehlgeschlagen();         // die Datei ist da, der Gerätestand nicht: das bleibt im Kopf stehen
  // S16 („S16 und S18", 09.08.2026) — `ohneToast`: der automatische Schreibversuch
  // (kein Nutzer-Klick) bleibt still, wie die bestehende „Nur auf diesem Gerät merken"-Sicherung
  // im Schließen-Dialog es für IDB schon tut (dieselbe Begründung: ein Toast bei jedem stillen
  // Zwischen-Save wäre Lärm, die Kopfzeile trägt den Stand ohnehin).
  if (!(optionen && optionen.ohneToast)) ui.toast(STRINGS.saveStatusDateiToast, 'ok');
  if (ersteDateiSicherung) wiedereinstiegHinweisZeigen();    // einmal pro Depot: den App-first-Rückweg vorab setzen
  /* DER WEG GEHT ZURÜCK AN DEN AUFRUFER — gemessen, nicht angenommen (Stick-Mittelweg, 16.09.2026).
     Bis hierher lieferte diese Funktion auf JEDEM Pfad `undefined` (blankes `return;`, kein Wert am
     Ende). Kein Aufrufer las das Ergebnis, also fiel es nie auf. Der Schließen-Weg liest es jetzt,
     um zu entscheiden, ob die Browser-Kopie geräumt werden darf — mit `undefined` hielt er jeden
     Schreibvorgang für gescheitert und räumte nie. Die Einheitsproben sahen das nicht, weil sie das
     Räum-Modell mit ausdrücklichen Werten fütterten; rot wurde erst die Browser-Reise
     tests/e2e/stick-schliessen-raeumt-browser-kopie.spec.js. Wächter am echten Weg:
     die Probe „depotInDateiSichern meldet den Weg". */
  return weg;
}

// Wiedereinstieg Teil B — Rückweg-Hinweis (einmal pro Depot, wegklickbar). Reines Show-once-Modell
// + fire-and-forget-Modal; NIE blockierend (kein await → keine Test-/Save-Verklemmung wie in Stück 3).
function wiedereinstiegHinweisNoetig() {
  return !!(data && !imVorschau() && !data._wiedereinstiegHinweisGezeigt);
}
function wiedereinstiegHinweisZeigen() {
  try {
    if (typeof ui === 'undefined' || !ui.modal) return;
    ui.modal({
      titel: STRINGS.wiedereinstiegHinweisTitel,
      // Stabiler Griff wie beim Angebot eines Blatts (#nfb-angebot): die Einmal-Dialoge
      // treten nacheinander auf, und „welcher steht gerade?" muss ohne Textvergleich
      // beantwortbar sein — sonst raten Tests und klicken den falschen Knopf.
      // U2-ADR-266: zweiter Absatz, eigene id, derselbe Griff-Grundsatz wie oben — Tests finden
      // ihn über #datei-verschluesselung-hinweis, nicht über einen Textvergleich.
      koerperHTML: '<p class="modal-text" id="wiedereinstieg-hinweis">' + escapeHTML(STRINGS.wiedereinstiegHinweisText) + '</p>'
        + '<p class="modal-text" id="datei-verschluesselung-hinweis">' + escapeHTML(whcHuelleVorhanden() ? STRINGS.dateiVerschluesselungHinweisTextMitCode : STRINGS.dateiVerschluesselungHinweisText) + '</p>',
      primaerLabel: STRINGS.wiedereinstiegHinweisOk, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
    });
  } catch (_) { /* defensiv: ein Hinweis darf den Save nie stören */ }
}

/* „Der Migrations-Assistent für Altdepots" (12.08.2026), Zug 2 — ein Depot, das beim
   Öffnen aktualisiert wurde, hat sich verändert, ohne dass jemand es angefasst hat. Bürgersprache
   (nicht „Schema X→Y"), dringende Sicherungs-Empfehlung, kein Zwang: „Später" ist ein
   gleichwertiger Ausweg, kein Assistent, der sich vordrängt (Auftragsvorgabe). Dieselbe
   Modal-belegt-warten-Logik wie `offerHandSheet` — die Einmal-Dialoge treten nacheinander
   auf, ein zweiter `ui.modal()`-Aufruf würde den ersten sonst lautlos überschreiben. */
function migrationsHinweisNoetig() {
  return !!(data && data._migrationHinweisNoetig);
}
/* Wahl beim Öffnen (Schutz-Wagen; Wortlaut von der Produktverantwortung freigegeben, E3): nennt nach dem Öffnen die
   mitgereisten Erweiterungen, die nicht gewählt sind, je mit Kästchen, keines angekreuzt. Einmal je geöffnetem Depot;
   dauerhaft steht der Vermerk mit „Verwenden“ in den Einstellungen. Kein Fehler, kein Abbruch — das Depot öffnet normal,
   und was nicht gewählt wird, bleibt unverändert in der Datei. */
var _erweiterungWahlOffen = false;
/* E4: einmal nach dem Öffnen, wenn alte Ab-Werk-Kopien ersetzt wurden — derselbe Weg wie Meldung A (wartet auf einen freien Dialog). */
var _abWerkErsetztHinweisOffen = false;
function abWerkErsetztHinweisZeigen() {
  try {
    if (!_abWerkErsetztHinweisOffen) return;
    const namen = Array.isArray(_abWerkErsetztNamen) ? _abWerkErsetztNamen : [];
    if (!namen.length) { _abWerkErsetztHinweisOffen = false; return; }
    if (typeof ui === 'undefined' || !ui.modal) return;
    // Die Marke fällt erst beim Zeigen: fällt die Reihe vorher mit dem Depot, bleibt der Hinweis fällig.
    _wennDialogFrei('ab-werk-ersetzt', () => {
      _abWerkErsetztHinweisOffen = false;
      ui.modal({
        titel: STRINGS.abWerkFassungErsetztTitel,
        koerperHTML: '<p class="modal-text" id="abwerk-fassung-ersetzt-hinweis">' + escapeHTML(String(STRINGS.abWerkFassungErsetztText).replace('{namen}', listed(namen))) + '</p>',
        primaerLabel: STRINGS.btnSchliessen,
        onPrimaer: (schliessen) => schliessen(),
        ohneAbbrechen: true,
      });
    });
  } catch (_) { /* ein Hinweis darf das Öffnen nie stören */ }
}
/* Der Körper der Wahl: Fremdwerte (Name, Herkunft) gehen durch escapeHTML; eingesetzt wird über eine Funktion, damit ein
   Name mit „$&“ o. ä. keine Ersetzungsmuster auslöst. */
function _erweiterungWahlKoerperHTML(liste) {
  return textElement('p', 'class="modal-text"', STRINGS.erweiterungWahlText)
    + textElement('p', 'class="modal-text"', STRINGS.erweiterungWahlSchutz)
    + '<ul class="erweiterung-wahl-liste" id="erweiterung-wahl-liste">' + liste.map((g, i) => {
      const zeile = String(STRINGS.erweiterungWahlZeile).replace('{name}', () => _nichtGewaehltName(g)).replace('{herkunft}', () => _nichtGewaehltHerkunft(g.modul));
      return '<li><label><input type="checkbox" class="erweiterung-wahl" data-erweiterung-wahl="' + escapeAttr(String(i)) + '"> ' + escapeHTML(zeile)
        + ' <span class="erweiterung-wirkung">· ' + escapeHTML(g.wirkung) + '</span></label></li>';
    }).join('') + '</ul>';
}
function erweiterungenWahlZeigen() {
  try {
    if (EINLASS_NUR_GEPRUEFT) { _erweiterungWahlOffen = false; return; }   // keine Wahl mehr (29.11.2026)
    if (!_erweiterungWahlOffen) return;
    const liste = _erweiterungWahlMoeglich() ? nichtGewaehlteDepotModule() : [];
    if (!liste.length) { _erweiterungWahlOffen = false; return; }
    if (typeof ui === 'undefined' || !ui.modal) return;
    // Die Marke fällt erst beim Zeigen: fällt die Reihe vorher mit dem Depot, bleibt die Wahl fällig. Die Liste wird beim
    // Zeigen gelesen, nicht beim Einreihen — sie zeigt genau, was dann noch zur Wahl steht.
    _wennDialogFrei('erweiterungen-wahl', () => {
      _erweiterungWahlOffen = false;
      const liste = _erweiterungWahlMoeglich() ? nichtGewaehlteDepotModule() : [];
      if (!liste.length) return;
      ui.modal({
        titel: STRINGS.erweiterungWahlTitel,
        koerperHTML: _erweiterungWahlKoerperHTML(liste),
        primaerLabel: STRINGS.erweiterungWahlOk,
        onPrimaer: (schliessen) => {
          const gewaehlt = [];
          for (const el of Array.from(document.querySelectorAll('input.erweiterung-wahl') || [])) {
            const g = el.checked ? liste[Number(el.getAttribute('data-erweiterung-wahl'))] : null;
            if (g && g.modul) gewaehlt.push(g.modul);
          }
          schliessen();
          if (gewaehlt.length) depotModuleWaehlen(gewaehlt);
        },
        ohneAbbrechen: true,
        zweitAktion: { label: STRINGS.erweiterungWahlOhne, handler: (schliessen) => schliessen() },
      });
    });
  } catch (_) { /* eine Wahl darf das Öffnen nie stören */ }
}
function migrationsHinweisZeigen() {
  try {
    if (!migrationsHinweisNoetig()) return;
    if (typeof ui === 'undefined' || !ui.modal) return;
    // Die Marke liegt im Depot und reist mit der Datei: sie fällt erst beim Zeigen, sonst ginge der Hinweis verloren,
    // wenn die Reihe vorher mit dem Depot fällt. Ein überschriebener und wieder angestellter Eintrag prüft sie nicht erneut.
    _wennDialogFrei('migration', () => {
      if (data) data._migrationHinweisNoetig = false;   // genau einmal — auch wenn ui.modal danach wirft
      /* Auslieferungsprobe v1094 (18.12.2026): die Marke stand mit true im internen Stand (beim Öffnen geschrieben) und fiel
         nur im Speicher; nach dem Neuladen kam der Hinweis wieder. Still sichern, ohne den Stand als geändert zu zählen.
         Probe: tests/migrationsassistent-altdepots.test.js [Migrationshinweis·Neuladen]. */
      try { _internAutoSpeichern(); } catch (_) { /* ein Schreibversuch darf den Hinweis nie stören */ }
      ui.modal({
        titel: STRINGS.migrationsHinweisTitel,
        koerperHTML: '<p class="modal-text" id="migrations-hinweis">' + escapeHTML(STRINGS.migrationsHinweisText) + '</p>',
        primaerLabel: STRINGS.migrationsHinweisSichernKnopf,
        onPrimaer: (schliessen) => { schliessen(); depotHerunterladen(); },
        zweitAktion: { label: STRINGS.migrationsHinweisSpaeter, handler: (schliessen) => schliessen() },
        ohneAbbrechen: true,   // „Später" IST der Ausweg — kein zweiter Abbruch-Knopf nötig
      });
    });
  } catch (_) { /* ein Hinweis darf das Öffnen nie stören */ }
}

/* A534 (25.08.2026, Befund) — `inhaberAkteurEtablieren` (betreteApp) kann an einem
   konkreten Depot scheitern; bisher lief das lautlos, die App rendert dann vollständig
   schreibgeschützt ohne jede Meldung. Dieselbe Modal-belegt-warten-Logik wie der
   Migrations-Hinweis daneben — Einmal-Dialog, wegklickbar, kein Zwang. */
function akteurBootstrapFehlerNoetig() {
  return !!(data && data._akteurBootstrapFehlerNoetig);
}
function akteurBootstrapFehlerHinweisZeigen() {
  try {
    if (!akteurBootstrapFehlerNoetig()) return;
    if (typeof ui === 'undefined' || !ui.modal) return;
    // Marke im Depot, fällt erst beim Zeigen (wie beim Migrations-Hinweis).
    _wennDialogFrei('akteur-bootstrap-fehler', () => {
      if (data) data._akteurBootstrapFehlerNoetig = false;   // genau einmal — auch wenn ui.modal danach wirft
      ui.modal({
        titel: STRINGS.akteurBootstrapFehlerTitel,
        koerperHTML: '<p class="modal-text" id="akteur-bootstrap-fehler-hinweis">' + escapeHTML(STRINGS.akteurBootstrapFehlerText) + '</p>',
        primaerLabel: STRINGS.akteurBootstrapFehlerOk, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
      });
    });
  } catch (_) { /* ein Hinweis darf das Öffnen nie stören */ }
}

// Name des aktiven Sub-Depots (für Pille/Banner) — aus der Anker-Verwaltungsliste.
function aktiverSubName() {
  if (!aktiverSubKontext) return '';
  const e = ((ankerDaten() && ankerDaten().verwalteteDepots) || []).find(x => x.depotUUID === aktiverSubKontext);
  return e ? (e.inhaberin || e.bezeichnung || '') : '';
}


// Flow: ein entsiegeltes Sub-Depot als aktiven Kontext betreten (sonst erst entsiegeln).
async function flowSubKontextBetreten(depotUUID) {
  if (!istEntsiegelt(depotUUID)) { flowSubDepotEntsiegeln(depotUUID); return; }
  // D40: Moduswechsel-Save. NOCH im Anker-Kontext (aktiverSubKontext null) → offene Anker-Edits
  // falten und, falls ungespeichert, die Anker-Datei sichern, BEVOR data auf den Sub zeigt.
  bearbeitungSpeichern();
  if (istUngespeichert() && !imSubKontext()) { await speichernOderFehlschlagMarkieren(); }
  subKontextBetreten(depotUUID);
  erweiterungenWahlZeigen();   // die Wahl für die mitgereisten Module des Subs (VD-SEC-009 S5)
}

// Flow: Sub-Kontext verlassen (re-versiegelt mit dem Sitzungs-Schlüssel, zurück zum Anker).
async function flowSubKontextVerlassen() {
  await subKontextVerlassen();   // re-versiegelt Sub in den Anker-Umschlag, data → Anker (Anker-Kontext)
  // D40: Moduswechsel-Save. Jetzt wieder im Anker-Kontext → ungespeicherte (Sub-)Änderungen in
  // die Anker-Datei sichern. Nur bei tatsächlich ungespeicherten Edits (kein Teilen-Blatt fürs Nur-Ansehen).
  if (istUngespeichert()) { await speichernOderFehlschlagMarkieren(); }
  if (typeof ui !== 'undefined' && ui.toast) ui.toast(STRINGS.subKontextVerlassen, 'ok');
}

/* ── Blackbox-Export (U2-ADR-002 / Übergaben-Modul Schritt 2) ──────────────
   Die verwaltende Person exportiert ein verwaltetes Sub-Depot als verschlüsselte
   Datei, OHNE es zu öffnen. Der bestehende Sechs-Felder-Umschlag wird VERBATIM
   übernommen: der Ciphertext (ct) wird nie neu erzeugt, kein Schlüssel abgeleitet,
   kein Klartext-Zwischenpuffer. Der Empfänger öffnet die Datei später mit dem
   Passwort der Inhaberin (Schritt 3); der Sub-Schlüssel ist NICHT in der Datei.
   Das ist die krypto-kritische Eigenschaft: keine Re-Verschlüsselung. */

// Baut die Export-Datei aus einem bestehenden Umschlag — reine Datenkopie, KEINE Krypto.
// Übernimmt genau die sechs Umschlag-Felder verbatim; fügt nichts Geheimes hinzu.
// U2-ADR-235: dritte der drei benannten Stellen — trug dieselbe unbedingte V3-Feldwahl wie
// `umschlagAusDatei`/`pruefeBlackboxUmschlag`, nie erreicht, weil ihr Eingang
// (`eintrag.umschlag`) bislang ausschließlich aus `subDepotAnlegen`/`subDepotVersiegeln`
// stammte — und die sind fest auf V3 verdrahtet (eigene, produktseitige Entscheidung, hier
// nicht angefasst). Sobald `eintrag.umschlag` selbst V4 tragen kann (nach dem Fix an den
// anderen drei Stellen), muss dieser Export-Wrapper es auch verstehen.
function depotDateiAusUmschlag(umschlag) {
  if (!umschlag || !KRYPTO_VERSION_ALLOWLIST.includes(umschlag.kryptoVersion)) {
    throw new TypeError();   // nur für die kryptoVersionen der KRYPTO_VERSION_ALLOWLIST
  }
  const form = umschlag.kryptoVersion === CRYPTO_VERSION_ZERFALL
    ? { einheiten: umschlag.einheiten, umschlagTabelle: umschlag.umschlagTabelle, ..._ortHinweisFeld(umschlag) }   // VERBATIM
    : { iv: umschlag.iv, ct: umschlag.ct };                                                                          // VERBATIM
  return JSON.parse(JSON.stringify(Object.assign({
    kryptoVersion: umschlag.kryptoVersion,
    depotUUID: umschlag.depotUUID,
    pbkdf2: { salt: umschlag.pbkdf2.salt },   // 16 Byte — der Empfänger leitet daraus ab
    depotSalt: umschlag.depotSalt,            // 32 Byte
  }, form, umschlag[UMSCHLAG_ART_FELD] === UMSCHLAG_ART_SUB ? { [UMSCHLAG_ART_FELD]: UMSCHLAG_ART_SUB } : {})));   // das gebundene Kennzeichen reist mit (S8); andere Felder außerhalb der Basis wie bisher nicht
}

// Exportiert ein verwaltetes Sub-Depot als Blackbox: liest den PERSISTIERTEN Umschlag,
// baut die Datei (ohne Krypto) und protokolliert die Übergabe NUR im Anker. Synchron —
// es läuft keine Entschlüsselung, kein Schlüssel wird berührt, kein Klartext entsteht.
function subDepotBlackboxExportieren(depotUUID) {
  if (!data) throw _keinDepotFehler();
  const eintrag = verwalteterEintrag(depotUUID);
  if (!eintrag) throw _kennungsFehler('sub-depot-nicht-gefunden', '', depotUUID);
  // Aus dem Archiv ist kein Re-Export möglich, bis ausdrücklich reaktiviert wurde
  // (verhindert, dass eine veraltete Blackbox unbemerkt die Kette entlangwandert).
  if (!verwaltungAktiv(eintrag)) {
    throw _kennungsFehler('sub-depot-archiviert');
  }

  const datei = depotDateiAusUmschlag(eintrag.umschlag);   // verbatim, keine Krypto

  // Audit-Trail NUR im Anker (in der verwaltenden Struktur), NICHT in der Export-Datei.
  if (!Array.isArray(eintrag.delegationsGeschichte)) eintrag.delegationsGeschichte = [];
  eintrag.delegationsGeschichte.push({
    art: 'blackbox-export',
    zeitpunkt: new Date().toISOString(),
    initiiert_von: 'verwaltend',
  });

  markiereUngespeichert(1);   // der Eintrag in der Geschichte ist eine Änderung am Anker
  return datei;
}
