
async function depotAnlegen(password, opts) {
  _bereichsKatalogPflicht();                                       // ohne Bereichs-Katalog kein Depot
  _neuesPasswortPflicht(password, 'depot-passwort-fehlt');         // nie unter fehlendem oder leerem Passwort ableiten
  password = pwNeuForm(password);                                 // B1 L1: Neuanlage NFC, kein Fallback; sechs Wörter in Kanonform
  const pbkdf2Salt = crypto.getRandomValues(new Uint8Array(16));   // 16 Byte (4.2)
  await VdCrypto.setupSession(password, pbkdf2Salt);               // setzt sessionHkdfKey (Master leitet nur ab)
  aktuelleSalt = pbkdf2Salt;
  aktuelleDepotUUID = uuidV4();                                    // einmal, unveränderlich
  aktuelleDepotSalt = crypto.getRandomValues(new Uint8Array(32));  // 32 Byte HKDF-Salt
  data = leeresDepot();
  _ankerNeuereFassung = null; _subNeuereFassung.clear();   // Versionstor: ein neues Depot ist beschreibbar
  _ankerMigrationFehler = null; _subMigrationFehler.clear(); _migrationFehler = null;   // IMPORT A6: ebenso nach einem Migrationswurf
  _ankerUeberFach = false;                                       // ein neues Depot gehört der, die es anlegt
  // Produktentscheidung (01.09.2026): ein vor dem Depot angedocktes Textsatz-Modul
  // erbt die neu angelegte Datei sofort — s. Kommentar an _vorDepotModulInsDepotUebernehmen().
  _vorDepotModulInsDepotUebernehmen();
  if (opts && Array.isArray(opts.bereichssatz)) {
    const eingebaut = new Set(BEREICH_IDS_EINGEBAUT);
    const satz = opts.bereichssatz.filter((id) => eingebaut.has(id));
    if (_BEREICH_ORTE.person && !satz.includes(_BEREICH_ORTE.person)) satz.unshift(_BEREICH_ORTE.person);
    data.bereichssatz = satz;
  }
  // U2-ADR-252 Teil 1 (04.09.2026, Trockenlauf-Fund): sieben Register führen eine eigene
  // Live-Registry (bereich/situation/wizard/ereignisAchse/rechtsraum/textsatz/institutionsArt) —
  // keine davon wurde bislang beim Anlegen zurückgesetzt. War vorher ein anderes Depot mit einem
  // angedockten Modul offen, zeigte die Sitzung dessen Inhalt weiter an, obwohl das neue `data`
  // ihn nirgends trägt (ein Geist, kein gespeicherter Zustand). VOR _sektorIndexNeuBauen(), damit
  // dessen bereicheAlle()-Aufruf schon die frisch aufgebaute Registry liest, nicht die alte.
  _alleModulRegisterAusDepotAnmelden(data);
  // U2-ADR-398 (08.09.2026, „das gekündigte Zimmer") — Struktur, die dieses
  // Produkt ab Werk trägt (Bereich/Logikmodul/Sprache), reist als Mitschrift MIT der Datei,
  // damit sie in einem ANDEREN Produkt (oder nach Kündigung) nicht verwaist. VOR
  // _sektorIndexNeuBauen().
  _abWerkStrukturInsDepot(data);
  data.zutatenliste = _zutatenlisteBeiAnlage();   // Spezifikation 9.10: nur hier und in subDepotAnlegen geschrieben
  data.releaseManifeste = _releaseManifesteBeiAnlage();
  _sektorIndexNeuBauen();   // SEKTOR_BY_ID/bereicheAlle() sofort im Bereichssatz dieses Depots
  dateiBindungZuruecksetzen();   // Stück 3: neues Depot → keine Datei-Bindung aus einer früheren Sitzung
  _aktuellerStandGespeichertAm = null; _internerStandErwartet = null; _eigeneDateiMarken = [];   // auch keine Stand-Marke
  _einstiegsmarke = 'anker-angelegt';   // Nachtrag 08.08.2026 — s. Definition bei fehlermeldungFuer()
}

// Erzeugt den verschlüsselten Umschlag (genau sechs Felder). Schreibt NIE Klartext.
/* ══ DER SCHNITT (19.08.2026, A345) ═══════════════════════════════════════════════
   Ab hier schreibt der Anker in Feld-Einheiten. `depotSerialisieren` ist die eine
   Stelle, an der das Depot entsteht — sie reicht an `depotSerialisierenV4` durch.

   `depotSerialisierenV3` bleibt, und zwar nicht aus Bequemlichkeit: der v3-Lesepfad
   ist der RÜCKWEG (Auflage A2), und ein Rückweg ohne die Fähigkeit, die alte Form zu
   ERZEUGEN, liesse sich nicht proben. Die Rot-Belege der Migrationsstufe brauchen ein
   echtes v3-Bestandsdepot, kein nachgebautes. */
// SUB-SICHERN-FENSTER (02.11.2026): `quelle` ist das Depot, das geschrieben wird — im Sub-Kontext das Anker-Depot.
// Es wird beim Aufruf festgehalten, nie über ein Umhängen von `data`: wer während des Wartens schreibt, schreibt weiter
// ins sichtbare Depot (tests/sub-sichern-fenster.test.js). Nur ein Depot-Objekt zählt; alte Aufrufer reichen hier noch ein
// Passwort durch (wirkungslos, wie bisher) — dann gilt das sichtbare Depot.
function _schreibQuelle(quelle) {
  return (quelle && typeof quelle === 'object' && !Array.isArray(quelle)) ? quelle : data;
}
async function depotSerialisieren(quelle) {
  const inhalt = _schreibQuelle(quelle);
  if (_ankerNurLesen()) _schreibenErlaubtPruefen();   // Versionstor: eine neuere oder nicht gehobene Datei wird nie neu geschrieben
  // Produktentscheidung (01.09.2026): zweiter, redundanter Aufruf zum bei depotAnlegen()
  // — jede Sicherung trägt das vor dem Depot angedockte Modul mit, unabhängig davon, ob es beim
  // Anlegen schon fertig geladen war (async Vor-Depot-Fetch, s. booteEingang()) oder erst
  // danach eintraf. Idempotent, s. Kommentar an der Funktion selbst.
  _vorDepotModulInsDepotUebernehmen(inhalt);
  // U2-ADR-430: die Hülle ist ein bekanntes Feld — nur der Kern schreibt sie, nie der Fremdfeld-Weg
  // (sonst holte der ein entferntes Feld beim nächsten Speichern zurück).
  return _umschlagFremdfelderZurueckschreiben(_whcHuelleSchreiben(await depotSerialisierenV4(inhalt)));
}
/* Merkt beim Öffnen jedes Umschlag-Feld, das diese Fassung nicht selbst schreibt — verbatim (Kopie), an die Depot-UUID gebunden.
   Ein Feld namens `__proto__` (JSON.parse legt es als eigenes Feld an) landet in `felder` als Prototyp, nicht als Schlüssel:
   `Object.keys` beim Zurückschreiben sieht es nicht, der Prototyp des Umschlags bleibt unberührt (tests/umschlag-unbekanntes-geschwisterfeld). */
function _umschlagFremdfelderMerken(umschlag, uuid) {
  const felder = {};
  let n = 0;
  /* A field that an OLDER version wrote in the clear is not one of a newer version: it is dropped (U2-ADR-078). Kept, the next save wrote the old
     cache, with details of health, back beside the ciphertext (finding ALTER-NOTFALLCACHE-BLEIBT-IM-KLARTEXT, 27.12.2026). */
  const former = _eigenerWert(_ALTBESTAND_STUFEN, 'umschlagFelderFrueher') || [];
  for (const k of Object.keys(umschlag)) {
    if (UMSCHLAG_FELDER_BEKANNT.includes(k) || former.includes(k) || k === UMSCHLAG_ART_FELD) continue;   // S8: eine Anker-Datei trägt nie art
    felder[k] = JSON.parse(JSON.stringify(umschlag[k]));
    n++;
  }
  aktuelleUmschlagFremdfelder = n ? { uuid, felder } : null;
}
/* Schreibt die gemerkten Felder in den frisch erzeugten Umschlag zurück — nur für dasselbe Depot, nie über ein Feld, das der Kern
   eben selbst geschrieben hat. */
function _umschlagFremdfelderZurueckschreiben(umschlag) {
  const f = aktuelleUmschlagFremdfelder;
  if (!f || f.uuid !== aktuelleDepotUUID) return umschlag;
  for (const k of Object.keys(f.felder)) {
    if (!Object.prototype.hasOwnProperty.call(umschlag, k)) umschlag[k] = JSON.parse(JSON.stringify(f.felder[k]));
  }
  return umschlag;
}
async function depotSerialisierenV3() {
  if (!VdCrypto.sitzungOffen() || !aktuelleSalt || !aktuelleDepotSalt || !aktuelleDepotUUID) {
    throw new Error('keine-offene-sitzung');
  }
  const subKey = await VdCrypto.depotSchluessel(aktuelleDepotSalt, aktuelleDepotUUID);
  const { iv, ct } = await VdCrypto.encryptDepot(data, subKey, _AAD_DEPOT_V2);
  return _umschlagNachForm({
    kryptoVersion: CRYPTO_VERSION_AKTUELL,                         // = 3
    depotUUID: aktuelleDepotUUID,
    pbkdf2: { salt: bytesToBase64(aktuelleSalt) },                 // 16 Byte
    depotSalt: bytesToBase64(aktuelleDepotSalt),                   // 32 Byte
    iv,                                                            // 12 Byte
    ct,
    // U2-ADR-078: der passwortlose Stufe-1-`notfallCache` ist ERSATZLOS entfernt. Er lag als
    // Klartext-Geschwister neben `ct` und leckte vier Art-9-Felder an jeden Datei-Besitzer; der
    // Sanitäter erreichte ihn am Unfallort nie (kein Gerät/keine App). Deckung: Papier-Karte
    // (ADR-097). „Ohne Passwort nicht lesbar" ist damit wieder wahr. (Historie: ADR-099/109.)
    // U2-ADR-062-Nachtrag / F5 Zug 1 — s. `_ortHinweisFuerUmschlag`.
    angehoerigenOrt: _ortHinweisFuerUmschlag(data),
  });
}

/* ══ ZERFALL IN FELD-EINHEITEN — die Zerlegung, rein und ohne Krypto ═══════════════════
   Die Schnittregel ist DIESELBE, mit der A331/A332 gemessen haben, und das ist Absicht: eine
   zweite Regel hier hiesse, dass die Zahlen der Erhebung nichts über das Gebaute sagen.
   Eine Einheit ist ein Bereichsfeld (`<bereich>.<feld>`) oder ein oberster Schlüssel des
   Depots. Ein oberster Schlüssel trägt nie einen Punkt, ein Bereichsfeld immer — die zwei
   Namensräume können sich nicht überschneiden.

   DIE EINHEIT `sektoren` TRÄGT DIE BEREICHSLISTE, nicht die Werte. Ohne sie verschwände ein
   LEERER Bereich beim Zusammensetzen; er sagt aber etwas („dieser Bereich ist angelegt und
   leer"), und Umzug statt Löschung gilt hier wie überall. */
function _zerfallEinheiten(d) {
  const raus = [];
  const bereiche = [];
  for (const b of Object.keys((d && d.sektoren) || {})) {
    bereiche.push(b);
    const sd = d.sektoren[b];
    for (const f of Object.keys((sd && typeof sd === 'object') ? sd : {})) {
      raus.push({ name: b + '.' + f, wert: sd[f] });
    }
  }
  raus.push({ name: 'sektoren', wert: bereiche });
  for (const k of Object.keys(d || {})) {
    if (k === 'sektoren') continue;
    raus.push({ name: k, wert: d[k] });
  }
  return raus;
}

/* ══ Der Umschlag der Krypto-Generation 4 ═════════════════════════════════════════════
   NACH AUSSEN ÄNDERT SICH NICHTS: ein Passwort, alles sichtbar, dieselbe Bedienung. Das ist
   die Prüfung, nicht die Absicht.

   DIE UMSCHLAGSTABELLE, Form 3 (entschieden am 18.08.2026 nach der Messung A334):
   Im KLARTEXT trägt ein Eintrag `kennung` als NEUTRALEN Index (`Fach 1` … `Fach n`), `kdf`
   und `umschlaege` (Adresse → gewickelter Inhaltsschlüssel). Im VERSCHLÜSSELTEN Teil liegen
   `name`, `ortHinweis` und `stand`.

   WARUM NICHT IM KLARTEXT, wie beim Vorbild `angehoerigen_passwort_ort`: Bei sechs Kreisen
   stünden sechs Namen offen in der Datei — „Erben", „Steuerberater", „Bestatter". Wer sie
   ohne Passwort findet, liest, dass eine Nachlassplanung besteht und wer beteiligt ist. Das
   ist dasselbe Leck, das die pseudonymen Adressen gerade geschlossen haben, an anderer
   Stelle wieder geöffnet — und die Frage „für wen sind die Fächer" ist die sprechendere.

   DER ANKER BEKOMMT DENSELBEN NEUTRALEN INDEX WIE JEDES FACH. Eine leere Belegung wäre
   selbst eine Aussage: ein Eintrag ohne Namen neben gefüllten ist erkennbar die Inhaberin.

   DIE ZUSICHERUNG, die daraus folgt und die belegt gehört: Ohne Passwort gibt die Datei die
   ZAHL der Einträge preis, keinen Namen und keinen Ort-Hinweis. Was sie darüber hinaus zeigt
   (der eigene Eintrag ohne fachSchluessel/tuerSalt, die Größenstufe je Teil, Lücken in den
   Fach-Nummern), nennt U2-ADR-520 Nr. 3; es zu verdecken ist ein eigener Posten (04.11.2026).

   NICHT GEBAUT: kein Empfängerkreis, weder angelegt noch bedient noch widerrufen. Die
   Tabelle trägt einen Eintrag. Sie ist die FÄHIGKEIT, nicht ihr erster Inhalt. */
// Das Wort vor der Nummer kommt aus dem Format-Modul (format-angaben, depotdatei); gelesen wird aus der Kennung nur die Nummer.
const ZERFALL_FACH_KENNUNG = (n) => (formatAngaben('depotdatei').fachKennung || '') + n;

/* ══ DER EINE SCHREIBWEG DER GENERATION 4 ═════════════════════════════════════════════
   Seit den Empfängerkreisen (21.08.2026) entsteht eine v4-Datei an ZWEI Anlässen: das
   eigene Depot und der Ausschnitt für einen Empfänger. Beide gehen durch diese Funktion.
   Sie bekommt alles von aussen — Inhalt, Schlüssel, Salze, UUID —, weil die zweite
   Verwendung die Sitzung der Inhaberin NICHT anfassen darf: `sessionHkdfKey` &Co. gehören
   dem offenen Depot, und ein Ausschnitt wird mit einem FREMDEN Passwort geschrieben.

   DIE POLSTERUNG DES GEHEIMTEILS kommt aus der Vorab-Messung (A414, 21.08.2026):
   AES-GCM polstert nicht, also folgt die Chiffrat-Länge der Klartext-Länge. Gemessen an
   derselben Stelle: `name: null` ergab 112 Zeichen, „Tante Renate" 124, eine Kanzlei mit
   langem Namen 168. **Ein Eintrag mit 168 Zeichen ist keine Tante.** Solange die Tabelle
   EINEN Eintrag trägt, verrät das nichts; sie ist aber genau dafür gebaut, mehrere zu
   tragen. Das Polster schliesst die Klasse, bevor sie sich öffnet — und es kostet ein
   Feld und eine Zeile. */
const ZERFALL_GEHEIM_POLSTER = 512;   // Zeichen des gepolsterten Klartexts, Vielfaches

/* Der Geheimteil eines Eintrags trägt seit dem Anhalt vom 21.08.2026 nicht nur Name, Ort und
   Stand, sondern das VERZEICHNIS der Adressen, die diesem Fach gehören. Der Grund ist ein
   gemessener Fund und nicht die Bequemlichkeit (`tools/faecher-in-der-datei-messen.js`):

   DIE HEUTIGE GLEICHHEITSPRÜFUNG FÄNGT EIN PAAR NICHT. Wird eine Einheit UND ihr Umschlag
   entfernt, bleiben beide Zahlen gleich, die Prüfung schweigt — und das Feld ist fort. Am
   echten `depotLaden` gemessen: 247 Felder vorher, 246 nachher, keine Meldung. Das ist
   dieselbe Klasse wie der stille Feldverlust vom 19.08., nur eine Ebene tiefer.

   EIN VERZEICHNIS IM VERSCHLÜSSELTEN TEIL kann ein Angreifer nicht mitkürzen. Damit wird die
   Prüfung von „gleich viele Umschläge wie Einheiten in der DATEI" zu „jede Adresse MEINES
   Verzeichnisses hat ihren Umschlag und ihre Einheit" — je Eintrag statt je Datei, wie der
   Anhalt es verlangt, und strenger als vorher. */
/* Befund POLSTER-UTF8 (05.10.2026, MITTEL): verschlüsselt wird der UTF-8-Text. Gemessen wurde bis hierher in UTF-16-Zeichen;
   ein Kreisname mit Umlaut machte den Geheimteil seines Fachs länger als die anderen und den Eintrag unterscheidbar.
   Probe: tests/zerfall-polster-utf8.test.js; ohne Passwort prüft es tools/format-pruefen.js (VDF-POLSTER). */
function _geheimBytes(o) { return new TextEncoder().encode(JSON.stringify(o)).length; }
function _zerfallGeheimKlartext(name, ortHinweis, stand, adressen, polsterZiel, giltBis, vertretung, bindung, inhaltHash) {
  const kern = { name: name || null, ortHinweis: (bindung ? bindung.ortHinweis : ortHinweis) || null, stand,
    adressen: Array.isArray(adressen) ? adressen.slice() : [] };
  if (giltBis) kern.giltBis = giltBis;   // U2-ADR-452: nur am Fach, nie am Anker; ohne Datum fehlt der Schlüssel ganz
  if (vertretung) kern.vertretung = vertretung;
  /* Klartext-Bindung (U2-ADR-156-Nachtrag, 05.10.2026): der Ort-Hinweis und der Hash der Felder außerhalb der Basismenge
     stehen in JEDEM Geheimteil, gebunden durch AES-GCM. `ortGebunden` unterscheidet eine gebundene Datei ohne Hinweis von
     einer Altdatei — ohne die Marke wäre ein eingefügter Hinweis nicht von einer Datei vor diesem Tag zu unterscheiden. */
  if (bindung) { kern.ortGebunden = true; kern.fremdHash = bindung.fremdHash; }
  /* Kryptogutachten v1070 K-12 (14.12.2026): auch die Hülle des Wiederherstellungs-Codes (oder ihr Fehlen) ist gebunden. Sie steht in der
     Basismenge und fällt darum nicht unter fremdHash; ohne diese Bindung ließ sich die Hülle einer älteren Fassung einsetzen. */
  if (bindung && bindung.whcHash) kern.whcHash = bindung.whcHash;
  if (inhaltHash) kern.inhaltHash = inhaltHash;   // K-02 (14.12.2026): Abdruck der Einheiten und Umschläge dieses Eintrags
  const laenge = _geheimBytes(kern);   // Befund POLSTER-UTF8 (05.10.2026): in Bytes des UTF-8-Klartexts, nicht in UTF-16-Zeichen
  /* Die Ziel-Länge folgt der GESAMTZAHL der Einheiten, nicht der Länge DIESES Verzeichnisses —
     sonst verriete die Chiffrat-Länge, wie viele Adressen ein Fach führt, und das Leck wäre
     durch die Hintertür zurück. Die Gesamtzahl steht ohnehin offen in `einheiten`. */
  const ziel = polsterZiel || (Math.ceil((laenge + 12) / ZERFALL_GEHEIM_POLSTER) * ZERFALL_GEHEIM_POLSTER);
  kern.polster = '.'.repeat(Math.max(0, ziel - laenge - 12));
  return kern;
}

/* ── Klartext-Bindung (U2-ADR-156-Nachtrag Klartext-Bindung, 05.10.2026) ─────────────────────────────────────────────────
   Der Umschlag trägt Felder im Klartext, die beim Öffnen gelesen werden, bevor ein Schlüssel da ist: den Ort-Hinweis
   (`angehoerigenOrt`, vor dem Passwort angezeigt) und Felder einer neueren Fassung, die diese Fassung unverändert
   weiterträgt. Beide lassen sich in der Datei ändern, ohne dass GCM es merkt. Darum stehen ihr Soll-Wert (Ort, normalisiert
   wie bei der Anzeige) und ein Hash der Felder außerhalb von UMSCHLAG_FELDER_BASIS im Geheimteil jedes Eintrags. */
function _ortHinweisNormal(ort) {
  return angehoerigenOrtAusUmschlag({ angehoerigenOrt: ort });
}
function _umschlagFelderAusserBasis(umschlag) {
  const raus = {};
  for (const k of Object.keys(umschlag || {})) if (!UMSCHLAG_FELDER_BASIS.includes(k)) raus[k] = umschlag[k];
  return raus;
}
async function _kanonHash(o) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON(o)));
  return bytesToBase64(new Uint8Array(buf));
}
async function _umschlagFremdHash(felder) { return _kanonHash(felder || {}); }
// K-12 (14.12.2026): der gebundene Wert der Hülle des Wiederherstellungs-Codes; null heißt „keine Hülle“.
async function _whcBindungHash(feld) { return _kanonHash({ [WHC_FELD]: feld || null }); }
/* Nach dem Öffnen: der gebundene Soll-Wert gegen den Klartext der Datei. Ohne Marke (Altdatei) keine Prüfung und kein
   Befund. Gibt null zurück oder { ortAbweichung, ortGebunden, fremdAbweichung, fremdFelder }. */
async function _klartextBindungPruefen(umschlag, geheim) {
  if (!geheim || geheim.ortGebunden !== true) return null;
  const soll = _ortHinweisNormal(geheim.ortHinweis);
  /* Nur ein ANGEZEIGTER Ort kann täuschen. Fehlt er, ist das kein Befund: die Browser-Kopie lässt ihn absichtlich weg
     (`_umschlagOhneKlartextHinweise`, Entscheidung 16.09.2026), und ein entfernter Hinweis zeigt nichts Falsches an. */
  const ist = angehoerigenOrtAusUmschlag(umschlag);
  const ortAbweichung = ist !== null && ist !== soll;
  const fremd = _umschlagFelderAusserBasis(umschlag);
  const fremdAbweichung = (await _umschlagFremdHash(fremd)) !== geheim.fremdHash;
  /* K-12: ein Geheimteil ohne whcHash stammt von vor dem 14.12.2026 und wird darin nicht geprüft. Verglichen wird die Hülle, die das
     Öffnen übernähme (_whcHuelleMerken): eine ungültige Form zählt wie keine. */
  const whcIst = umschlag ? umschlag[WHC_FELD] : null;
  const whcAbweichung = geheim.whcHash !== undefined
    && (await _whcBindungHash(_whcFeldGueltig(whcIst) ? whcIst : null)) !== geheim.whcHash;
  if (!ortAbweichung && !fremdAbweichung && !whcAbweichung) return null;
  const fremdFelder = fremdAbweichung ? Object.keys(fremd) : [];
  if (whcAbweichung) fremdFelder.push(WHC_FELD);
  return { ortAbweichung, ortGebunden: soll, fremdAbweichung, whcAbweichung, fremdFelder: fremdFelder.sort() };
}

/* Eine ATTRAPPE — ein Umschlag, der zu keinem Schlüssel gehört. Sie ist der Preis dafür, dass
   die Zahl der Umschläge je Eintrag nichts verrät: jeder Eintrag trägt Umschläge für ALLE
   Adressen, und welche davon echt sind, sagt erst der Schlüssel.

   GEMESSEN, nicht geschätzt (`tools/faecher-in-der-datei-messen.js`): 145 Byte je Umschlag,
   bei 301 Einheiten und sechs Fächern wächst die Datei von 92 kB auf 310 kB. Die teurere
   Bauform — die Umschläge IM Geheimteil — verbirgt nichts darüber hinaus (die Adressen stehen
   ohnehin als Schlüssel in `einheiten`), kostet 410 kB und bräche das Dateiformat. */
/* Schutz, fail closed (17.10.2026, Bedingung der Krypto-Prüfung zu ATTRAPPE-LAENGE/POLSTER-UTF8): Nach dem Bauen aller
   Einträge sind alle Geheim-Chiffrate gleich lang und alle Umschläge (echte wie Attrappen) in iv und ct gleich lang. Sonst
   wird geworfen statt geschrieben — eine spätere Formatänderung kann die Fächer so nicht still unterscheidbar machen.
   Probe: tests/zerfall-attrappe-laenge.test.js „[Attrappe·Länge·Schutz]“. */
function _zerfallLaengenPruefen(tabelle) {
  const geheim = new Set();
  const iv = new Set();
  const ct = new Set();
  for (const e of tabelle) {
    if (e && e.geheim && typeof e.geheim.ct === 'string') geheim.add(base64ToBytes(e.geheim.ct).length);
    for (const u of Object.values((e && e.umschlaege) || {})) {
      iv.add(base64ToBytes(u.iv).length);
      ct.add(base64ToBytes(u.ct).length);
    }
  }
  /* Dieselben Felder in jedem Fach-Eintrag hinter Platz 0, auch in `kdf` (04.11.2026, Attrappen-Fächer): sonst wäre eine
     Attrappe an einem fehlenden oder zusätzlichen Feld erkennbar. */
  const formen = new Set(tabelle.slice(1).map((e) => Object.keys(e || {}).sort().join(',') + '|' + Object.keys((e && e.kdf) || {}).filter((k) => e.kdf[k] !== undefined).sort().join(',')));
  if (formen.size > 1) {
    const f = new Error('zerfall-form:' + [...formen].join('/'));
    f.code = 'zerfall-laenge';
    throw f;
  }
  if (geheim.size > 1 || iv.size > 1 || ct.size > 1) {
    // Kennung und Messwerte statt eines Satzes: der Wurf ist intern, Sätze gehören ins Produkt (Träger-Grundlinie).
    const f = new Error('zerfall-laenge:geheim=' + [...geheim].join('/') + ';iv=' + [...iv].join('/') + ';ct=' + [...ct].join('/'));
    f.code = 'zerfall-laenge';
    throw f;
  }
}

/* Befund ATTRAPPE-LAENGE (05.10.2026, HOCH): bis hierher rechnete die Attrappe ihre Länge aus der ZEICHENZAHL des Vorbilds
   zurück (`Math.round(Zeichen * 3 / 4)`). Base64 füllt auf ein Vielfaches von vier Zeichen auf; aus 84 Zeichen eines echten
   Umschlags (62 Byte, endet auf „=") wurden 63 Byte ohne „=". Ohne Passwort war damit je Fach erkennbar, welche und wie viele
   Einheiten es öffnet. Jetzt zählt die BYTE-Länge des echten Chiffrats; der Rückfall ist die Länge eines echten Umschlags:
   der JSON-Text der Base64 von 32 Byte (44 Zeichen + 2 Anführungszeichen) plus 16 Byte GCM-Tag.
   Probe: tests/zerfall-attrappe-laenge.test.js; ohne Passwort prüft es tools/format-pruefen.js (VDF-ATTRAPPE). */
const ZERFALL_UMSCHLAG_CT_BYTES = (Math.ceil((HKDF_KEY_LENGTH_BITS / 8) / 3) * 4 + 2) + 16;
function _zerfallAttrappe(vorbild) {
  const zufall = (n) => bytesToBase64(crypto.getRandomValues(new Uint8Array(n)));
  let ctBytes = ZERFALL_UMSCHLAG_CT_BYTES;
  if (vorbild && typeof vorbild.ct === 'string') {
    try { ctBytes = base64ToBytes(vorbild.ct).length; } catch (_) { /* kein lesbares Vorbild: die Länge eines echten Umschlags */ }
  }
  const ivBytes = (vorbild && typeof vorbild.iv === 'string') ? (() => { try { return base64ToBytes(vorbild.iv).length; } catch (_) { return 12; } })() : 12;
  return { iv: zufall(ivBytes), ct: zufall(Math.max(16, ctBytes)) };
}

/* ATTRAPPEN-FÄCHER (U2-ADR-520 Nr. 3, Posten HUELLE-AUFBAU-VERDECKEN, 04.11.2026). Ohne Passwort zeigte die Tabelle, wie viele
   Empfängerkreise ein Fach in dieser Datei haben und ob Nummern fehlen (ein Kreis behält seine Nummer, die AAD seines
   `fachSchluessel` bindet sie). Jetzt füllen Attrappen jede fehlende Nummer und runden die Zahl der Einträge auf ein
   Vielfaches von ZERFALL_FACH_STUFE auf. Eine Attrappe trägt jedes Feld eines echten Fachs in derselben Länge, aus Zufall,
   bei jedem Speichern neu; zu ihr gehört kein Schlüssel. Der Lesepfad leitet für sie eine Tür ab, die nicht passt, und geht
   weiter wie bei jedem fremden Fach — auch ältere Leser. Preis (gemessen, tools/huelle-lesbar-messen.js --messen): beim
   Öffnen mit dem Passwort eines Empfängers oder einem falschen eine Tür-Ableitung je Attrappe; die Inhaberin öffnet über
   Platz 0 ohne Mehrzeit. Stufe 4 nach dem Wort vom 04.11.2026. */
const ZERFALL_FACH_STUFE = 4;
function _missingCompartmentNumbers(names) {
  const numbers = new Set(names.map((k) => parseInt(String(k).replace(/\D+/g, ''), 10)));
  const highest = Math.max(...numbers);
  const missing = [];
  for (let n = 2; n <= highest; n++) if (!numbers.has(n)) missing.push(n);
  let next = highest + 1;
  while ((names.length + missing.length) % ZERFALL_FACH_STUFE !== 0) missing.push(next++);
  return missing;
}
/* OWN LISTS OF A COMPARTMENT (FACH-NOTFALLKONTAKT-OHNE-PERSON, 23.12.2026). A compartment opens a unit only if its part carries it whole. A list
   that the part shortens (the persons it refers to) therefore stands in a unit of its own. So that the number of compartments and what they open
   stay hidden (U2-ADR-520 no. 3), there is always exactly one per list and per entry behind place 0, for decoys too, all of the same length, in
   random order before the others. If no compartment opens it, it carries the full list. The anchor wraps these units but does not name them in its
   directory: the owner reads the full list only. An old reader without a directory takes the one read last, the full one.
   Where the list of instruments stands comes from the module of the product (_VORSORGE_ORTE), so the number does not depend on the depot. */
const COMPARTMENT_LISTS = Object.freeze(['menschen', 'institutionen', 'dokumente'].concat(_VORSORGE_ORTE.bereich && _VORSORGE_ORTE.liste ? [_VORSORGE_ORTE.bereich + '.' + _VORSORGE_ORTE.liste] : []));
function _compartmentListUnits(units, compartments) {
  const names = [ZERFALL_FACH_KENNUNG(1)].concat(compartments.map((f) => f.kennung));
  // Matched by place, never by name: after two versions are merged, two circles can carry the same one.
  const places = compartments.concat(_missingCompartmentNumbers(names).map(() => null));
  const out = [];
  for (const name of COMPARTMENT_LISTS) {
    const full = (units.find((e) => e.name === name) || {}).wert;
    const whole = { name, wert: Array.isArray(full) ? full : [] };
    const rows = places.map((f, i) => {
      const own = ((f && f.ownLists) || []).find((e) => e.name === name);
      return { name, wert: own ? own.wert : whole.wert, place: i + 1, opened: !!own };
    });
    const atLeast = Math.max(_unitBytes(whole), ...rows.map(_unitBytes));   // the full list always counts: otherwise the length would tell that every place is taken
    for (const z of rows) out.push(Object.assign(z, { atLeast }));
  }
  for (let i = out.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
function _zerfallFachAttrappenAnhaengen(tabelle, umschlaege, depotSalt) {
  const zufall = (n) => bytesToBase64(crypto.getRandomValues(new Uint8Array(n)));
  const vorbild = tabelle.slice(1).find((e) => e && e.fachSchluessel) || null;
  const laenge = (b64, rueckfall) => { try { return base64ToBytes(b64).length; } catch (_) { return rueckfall; } };
  const fehlend = _missingCompartmentNumbers(tabelle.map((e) => e.kennung));
  const anker = tabelle[0];
  const geheimBytes = laenge(anker.geheim.ct, 16);
  for (const n of fehlend) {
    const fachUmschlaege = {};
    for (const a of Object.keys(umschlaege)) fachUmschlaege[a] = _zerfallAttrappe(umschlaege[a]);
    tabelle.push({
      kennung: ZERFALL_FACH_KENNUNG(n),
      kdf: { salt: zufall(vorbild ? laenge(vorbild.kdf.salt, 16) : 16), iterationen: PBKDF2_ITERATIONS,
        tuerSalt: zufall(depotSalt.length) },
      // Länge eines echten `fachSchluessel`: der Base64-Text des rohen Fach-Schlüssels als JSON-Zeichenkette, plus GCM-Tag.
      fachSchluessel: vorbild ? { iv: zufall(laenge(vorbild.fachSchluessel.iv, 12)), ct: zufall(laenge(vorbild.fachSchluessel.ct, ZERFALL_UMSCHLAG_CT_BYTES)) }
        : { iv: zufall(12), ct: zufall(ZERFALL_UMSCHLAG_CT_BYTES) },
      umschlaege: fachUmschlaege,
      geheim: { iv: zufall(laenge(anker.geheim.iv, 12)), ct: zufall(geheimBytes) },
    });
  }
  tabelle.sort((x, y) => parseInt(String(x.kennung).replace(/\D+/g, ''), 10) - parseInt(String(y.kennung).replace(/\D+/g, ''), 10));
}

/* Ein Fach für einen Empfänger. Sein Schlüssel `K` ist ZUFALL, nicht aus dem Passwort
   abgeleitet — das Passwort öffnet nur die Tür zu `K` (`fachSchluessel`). Der Grund ist
   handfest: die Bürgerin speichert ihr Depot jeden Tag neu, und jeder Save muss die Umschläge
   dieses Fachs neu wickeln. Ohne `K` im Depot ginge das nur mit dem Passwort des Empfängers —
   und das steht hier nie. `K` liegt im verschlüsselten Depot und ist über `EMPFAENGER_NIE`
   von jedem Ausschnitt ausgeschlossen. */
async function _fachSchluesselNeu() {
  const roh = crypto.getRandomValues(new Uint8Array(HKDF_KEY_LENGTH_BITS / 8));
  const key = await crypto.subtle.importKey('raw', roh, { name: 'AES-GCM', length: HKDF_KEY_LENGTH_BITS },
    false, ['encrypt', 'decrypt']);
  return { key, roh };
}

// ZWEI AUFRUFFORMEN (18.09.2026, Krypto-Kapselung Weg A): entweder ein
// expliziter Master (`opt.hkdfKey`, wie bisher — der Weg für Empfängerkreise/Sub-Depots, die
// ihren eigenen, unabhängigen, aus einem FREMDEN Passwort abgeleiteten Master mitbringen, s.
// empfaengerDateiErzeugen/subDepotEntsiegeln/subDepotEigenerPasswortWechsel) ODER bereits
// abgeleitete Schlüssel (`opt.ankerKey`/`opt.adressKey` — der Weg für den Sitzungs-Anker, s.
// depotSerialisierenV4). Genau EINE der beiden Formen pro Aufruf, nie gemischt: der
// Sitzungsschlüssel selbst darf diese Funktion nie als `hkdfKey` erreichen, weil sie ihn dann
// wie jeden anderen Master direkt an `deriveDepotKeyV2` durchreichen würde — genau der Kanal,
// den die Kapselung schließt. `depotSerialisierenV4` leitet darum VOR dem Aufruf selbst ab
// (über `VdCrypto.depotSchluessel()`/`VdCrypto.adressKey()`, beide ohne Master-Parameter) und
// reicht nur die fertigen, opaken CryptoKey-Objekte herein.
/* Auffüllen je Einheit (v860, U2-ADR-464, Befund HUELLEN-METADATEN): die Länge eines Chiffrats verrät, wie viel in einer Einheit
   steht und — über die Versionen bei einem Anbieter — wie viel sich geändert hat. Jede Einheit wird darum auf das
   nächste Vielfache von 1 KiB aufgefüllt (gemessen an echten Fixtures: +6–10 % Dateigröße; Zweierpotenzen kosteten
   ~50 %, weil eine Einheit allein ~710 KB groß ist). Das Füllfeld `_pad` liest kein Leser: `_zerfallZusammensetzen`
   nimmt nur `name` und `wert` — darum öffnet auch eine ältere Fassung die aufgefüllte Einheit (Probe:
   tests/huelle-auffuellen-stand-marke.test.js, gegen v818 und v843). */
const EINHEIT_STUFE_BYTES = 1024;
function _unitBytes(e) { return new TextEncoder().encode(JSON.stringify({ name: e.name, wert: e.wert, _pad: '' })).length; }
function _einheitAufgefuellt(e) {
  const roh = { name: e.name, wert: e.wert, _pad: '' };
  const laenge = _unitBytes(e);
  roh._pad = ' '.repeat(Math.ceil(Math.max(laenge, e.atLeast || 0) / EINHEIT_STUFE_BYTES) * EINHEIT_STUFE_BYTES - laenge);
  return roh;
}
async function _zerfallSchreiben(inhalt, opt) {
  const { hkdfKey, ankerKey: ankerKeyVorgegeben, adressKey: adressKeyVorgegeben, pbkdf2Salt, depotSalt, depotUUID } = opt;
  const ankerKey = ankerKeyVorgegeben || await deriveDepotKeyV2(hkdfKey, depotSalt, depotUUID);
  const adressKey = adressKeyVorgegeben || await deriveAdressKeyV4(hkdfKey, depotSalt, depotUUID);
  /* Klartext-Bindung: `opt.ortHinweis` ist der Ort, den der Aufrufer als `angehoerigenOrt` in den Umschlag schreibt,
     `opt.fremdFelder` die Felder außerhalb der Basismenge, die er dazulegt. Wer später ein Feld außerhalb der Basismenge
     selbst schreibt, gibt es hier mit — sonst ist der Hash falsch und jede Datei warnt.
     Gehasht wird über DIESELBE Menge wie beim Lesen (`_umschlagFelderAusserBasis`): die gemerkten Fremdfelder folgen
     UMSCHLAG_FELDER_BEKANNT und tragen darum die Hüllfelder einer geöffneten heruntergeladenen Datei (`stand_marke`) mit.
     Ungefiltert warnte jedes nächste Öffnen mit leerer Feldliste (Befund KLARTEXT-BINDUNG-HUELLFELD-FEHLALARM). */
  const bindung = { ortHinweis: _ortHinweisNormal(opt.ortHinweis),
    fremdHash: await _umschlagFremdHash(_umschlagFelderAusserBasis(opt.fremdFelder || {})),
    whcHash: await _whcBindungHash(opt.whcFeld || null) };   // K-12: die Hülle, die der Aufrufer danach dazulegt, oder keine
  const einheiten = {};
  const umschlaege = {};
  const rohe = [];                       // Adresse + AAD + rohe Inhaltsbytes, bis alle Fächer gewickelt sind
  const adresseFuerName = Object.create(null);
  let tabelle = null;
  /* Kopien der Inhaltsschlüssel liegen in `rohe`, bis jedes Fach gewickelt hat: im finally überschreiben, auch wenn ein
     Schritt dazwischen wirft (Befund JWE-KDF-ZWISCHENPUFFER, Klasse). */
  try {
    const compartments = Array.isArray(opt.faecher) ? opt.faecher : [], units = _zerfallEinheiten(inhalt), ownAddresses = Object.create(null);
    for (const e of _compartmentListUnits(units, compartments).concat(units)) {
      const adresse = await VdCrypto.feldAdresse(adressKey, e.place ? 'fach:' + e.place + ':' + e.name : e.name);
      const aad = VdCrypto.aadEinheit(depotUUID, adresse);
      const { key: inhaltKey, roh: inhaltRoh } = await VdCrypto.einheitSchluessel();
      try {
        // Der NAME reist MIT — ohne ihn hätte eine Adresse, die der Katalog nicht kennt, kein Urbild.
        einheiten[adresse] = await VdCrypto.encryptDepot(_einheitAufgefuellt(e), inhaltKey, aad);   // v860: auf 1-KiB-Stufen
        if (!e.place) adresseFuerName[e.name] = adresse;
        else if (e.opened) (ownAddresses[e.place] || (ownAddresses[e.place] = [])).push(adresse);
        /* Die rohen Bytes leben, bis JEDES Fach sie gewickelt hat — im Ein-Fach-Fall ist das
           genau ein Mal, wie bisher. Danach werden sie genullt (unten), dieselbe Disziplin wie
           im Kern-Kommentar zu `_einheitSchluesselNeu`. */
        rohe.push({ adresse, aad, roh: Uint8Array.from(inhaltRoh), compartmentOnly: !!e.place });
      } finally { inhaltRoh.fill(0); }
    }
    const alleAdressen = rohe.filter((r) => !r.compartmentOnly).map((r) => r.adresse);
    for (const r of rohe) umschlaege[r.adresse] = await VdCrypto.schluesselWickeln(Uint8Array.from(r.roh), ankerKey, r.aad);

    // Die eine Ziel-Länge für JEDEN Geheimteil — sie folgt der Gesamtzahl, nicht dem Fach.
    const probeKlartext = { name: 'x'.repeat(120), ortHinweis: 'x'.repeat(200), stand: new Date().toISOString(), adressen: alleAdressen,
      giltBis: '0000-00-00', vertretung: 'x'.repeat(24), ortGebunden: true, fremdHash: 'x'.repeat(44) };   // U2-ADR-452: mitgerechnet, damit ein Fach mit Angaben nicht länger ist als eines ohne
    probeKlartext.whcHash = probeKlartext.fremdHash;   // K-12: whcHash hat dieselbe Länge wie fremdHash
    probeKlartext.inhaltHash = probeKlartext.fremdHash;   // K-02: inhaltHash hat dieselbe Länge wie fremdHash
    let polsterZiel = Math.ceil((_geheimBytes(probeKlartext) + 12) / ZERFALL_GEHEIM_POLSTER) * ZERFALL_GEHEIM_POLSTER;
    /* Die Probe rechnet mit ASCII. Ein Name oder Ort-Hinweis mit Mehrbyte-Zeichen kann darüber liegen; dann wächst das Ziel für
       ALLE Einträge gemeinsam, nie für einen allein (gemessen am längsten echten Geheimteil, Verzeichnis als ganze Adressliste). */
    const geheimStand = new Date().toISOString();
    // Das fünfte Argument `1` ist das Polster-Ziel, kein Zähler: gemessen wird ohne Polster (`delete k.polster` unten). Als
    // Adressen geht die volle Liste aller Einheiten mit — die obere Grenze für jeden echten Eintrag, der nur seine trägt.
    for (const k of [_zerfallGeheimKlartext(opt.fachName, null, geheimStand, alleAdressen, 1, null, null, bindung, probeKlartext.fremdHash)]
      .concat((Array.isArray(opt.faecher) ? opt.faecher : []).map((f) => _zerfallGeheimKlartext(f.name, null, geheimStand, alleAdressen, 1, f.giltBis || null, f.vertretung || null, bindung, probeKlartext.fremdHash)))) {
      delete k.polster;
      polsterZiel = Math.max(polsterZiel, Math.ceil((_geheimBytes(k) + 12) / ZERFALL_GEHEIM_POLSTER) * ZERFALL_GEHEIM_POLSTER);
    }

    const kennung = ZERFALL_FACH_KENNUNG(1);
    const eintragAad = VdCrypto.aadEinheit(depotUUID, kennung);
    const geheim = await VdCrypto.encryptDepot(
      _zerfallGeheimKlartext(opt.fachName, null, new Date().toISOString(), alleAdressen, polsterZiel, null, null, bindung,
        await _zerfallInhaltHash(alleAdressen, einheiten, umschlaege)),
      ankerKey, eintragAad);
    tabelle = [{
      kennung,
      kdf: { salt: bytesToBase64(pbkdf2Salt), iterationen: PBKDF2_ITERATIONS },
      umschlaege,
      geheim,
    }];

    /* Die Fächer der Empfängerkreise — IN der Datei der Bürgerin (Anhalt vom 21.08.2026).
       Das Kriterium: welche Datei liegt im entscheidenden Moment in der Hand? Liegt ihr Stick
       da, muss das Fach IN DIESER Datei sein; ein Ausschnitt, den sie vor drei Jahren
       verschickt hat, hilft niemandem, der ihren Stick hält. */
    for (const [i, f] of compartments.entries()) {
      const fachKey = await _fachSchluesselAusRoh(f.fachKeyRoh);
      const meine = new Set(ownAddresses[i + 1] || []);   // its own, shortened lists
      for (const name of (f.namen || [])) {
        const a = adresseFuerName[name];
        if (a) meine.add(a);                     // ein Name ohne Einheit ist ein leeres Feld, kein Fehler
      }
      const fachUmschlaege = {};
      for (const r of rohe) {
        fachUmschlaege[r.adresse] = meine.has(r.adresse)
          ? await VdCrypto.schluesselWickeln(Uint8Array.from(r.roh), fachKey, r.aad)
          : _zerfallAttrappe(umschlaege[r.adresse]);
      }
      const fAad = VdCrypto.aadEinheit(depotUUID, f.kennung);
      tabelle.push({
        kennung: f.kennung,
        // `tuerSalt`: der HKDF-Salt, gegen den die Tür dieses Fachs abgeleitet wurde. Fehlt er
        // (Datei aus der Zeit vor dem 21.08.2026), gilt beim Lesen der Depot-Salt wie bisher.
        // `iterationen` (U2-ADR-230, 03.09.2026): reist für eine KÜNFTIGE Krypto-Version mit, die
        // ihre eigene Ableitung mitbrächte. Unter v3 ist er stets `PBKDF2_ITERATIONS` — die
        // Konstante ändert sich nie an Ort und Stelle (s. ADR), also kann dieser Wert unter v3
        // nie von ihr abweichen. Die Leseseite liest ihn deshalb bewusst nicht zurück.
        // Ohne festgehaltenen Salt (vor dem 21.08.2026) steht der Depot-Salt da, den der Leser ohnehin nähme: so trägt jedes Fach
        // dieselben Felder wie eine Attrappe (04.11.2026).
        kdf: { salt: f.kdfSalt, iterationen: PBKDF2_ITERATIONS, tuerSalt: f.tuerSalt || bytesToBase64(depotSalt) },
        fachSchluessel: f.fachSchluessel,        // `K`, mit dem Passwort des Empfängers verschlossen
        umschlaege: fachUmschlaege,
        geheim: await VdCrypto.encryptDepot(
          _zerfallGeheimKlartext(f.name, null, new Date().toISOString(), Array.from(meine), polsterZiel, f.giltBis || null, f.vertretung || null, bindung,
            await _zerfallInhaltHash(Array.from(meine), einheiten, fachUmschlaege)),
          fachKey, fAad),
      });
    }
    _zerfallFachAttrappenAnhaengen(tabelle, umschlaege, depotSalt);
  } finally { for (const r of rohe) r.roh.fill(0); }
  _zerfallLaengenPruefen(tabelle);   // fail closed: nie eine Datei schreiben, deren Einträge sich in der Länge unterscheiden

  return _umschlagNachForm({
    kryptoVersion: CRYPTO_VERSION_ZERFALL,
    depotUUID,
    pbkdf2: { salt: bytesToBase64(pbkdf2Salt) },
    depotSalt: bytesToBase64(depotSalt),
    einheiten,
    umschlagTabelle: tabelle,
  });
}

/* EIN Speicherweg für JEDES Depot (U2-ADR-002: ein Mechanismus für alle Depots, kein Anker-Sonderfall).
   Anker und eingehängtes Sub-Depot schreiben V4 hierdurch — mit den Fächern der Empfängerkreise und dem
   Ortshinweis AUS DEM JEWEILIGEN INHALT. Befund 23.09.2026 (Probe tests/sub-depot-v4-neuversiegeln.test.js):
   das Sub-Depot versiegelte bis dahin mit einer eigenen V3-Annahme neu — bei einem V4-Umschlag lag das neue
   iv/ct tot neben den alten Einheiten, jede Änderung war beim nächsten Öffnen still fort. */
async function _depotV4Schreiben(inhalt, schluessel, fremdFelder, whcFeld) {
  const ort = _ortHinweisFuerUmschlag(inhalt);
  const umschlag = await _zerfallSchreiben(inhalt, Object.assign({}, schluessel, {
    fachName: null, ortHinweis: ort,                      // gebunden im Geheimteil, Klartext-Bindung
    fremdFelder: fremdFelder || {},                        // die Felder, die der Aufrufer danach dazulegt
    whcFeld: whcFeld || null,                              // K-12: die Hülle, die der Aufrufer danach dazulegt (nur depotSerialisieren)
    faecher: _empfaengerFaecherFuerSchreibweg(inhalt, schluessel && schluessel.depotUUID),   // die Fächer der Empfängerkreise, U2-ADR-156
  }));
  umschlag.angehoerigenOrt = ort;   // F5 Zug 1 — s. dort
  return umschlag;
}
async function depotSerialisierenV4(quelle) {
  const inhalt = _schreibQuelle(quelle);   // vor dem ersten await festgehalten (SUB-SICHERN-FENSTER)
  if (!VdCrypto.sitzungOffen() || !aktuelleSalt || !aktuelleDepotSalt || !aktuelleDepotUUID) {
    throw new Error('keine-offene-sitzung');
  }
  // Vorab abgeleitet (18.09.2026): der Sitzungsschlüssel selbst geht nie an
  // _zerfallSchreiben — nur die fertigen, opaken CryptoKey-Objekte, s. Kommentar dort.
  const ankerKey = await VdCrypto.depotSchluessel(aktuelleDepotSalt, aktuelleDepotUUID);
  const adressKey = await VdCrypto.adressKey(aktuelleDepotSalt, aktuelleDepotUUID);
  // Die Fremdfelder, die depotSerialisieren gleich zurückschreibt — dieselbe Bedingung wie dort (Bindung an die UUID).
  const f = aktuelleUmschlagFremdfelder;
  // K-12: die Hülle, die depotSerialisieren gleich dazulegt (_whcHuelleSchreiben) — dieselbe Bedingung wie dort.
  const whc = whcHuelleVorhanden() ? _whcHuelle.feld : null;
  return _depotV4Schreiben(inhalt, { ankerKey, adressKey, pbkdf2Salt: aktuelleSalt,
    depotSalt: aktuelleDepotSalt, depotUUID: aktuelleDepotUUID }, (f && f.uuid === aktuelleDepotUUID) ? f.felder : {}, whc);
}

/* ══ DER AUSSCHNITT FÜR EINEN EMPFÄNGER — die Datei (U2-ADR-156) ══════════════════════
   Warum eine eigene Datei je Empfänger und nicht ein zweiter Eintrag in der Tabelle der
   Inhaberin: gemessen am 21.08. (A414). Der gebaute Lesepfad nimmt `umschlagTabelle[0]`
   unbedingt, und `depotLaden` holt das Passwort-Salz aus der obersten Ebene. Ein Empfänger
   kann die Datei der Inhaberin darum NICHT öffnen — eine auf ihn zugeschnittene schon, mit
   unverändertem Kern und unveränderter Lese-App. Der zweite Weg hätte die Gleichheitsprüfung
   aus A406/E-9b umbauen müssen, also genau den Wächter, der den stillen Feldverlust hält.

   ER SCHLIESST ZWEI LECKS MIT, die eine mehrfächrige Tabelle erst öffnet: die Zahl der
   Umschläge je Eintrag steht im Klartext (sie verriete den Zuschnitt jedes Empfängers), und
   die Chiffrat-Länge des Geheimteils folgt der Namenslänge. Wo jede Datei einen Eintrag
   trägt, entsteht das erste gar nicht; gegen das zweite steht trotzdem das Polster.

   DER PREIS, und er ist in der Vorlage benannt: eine Datei in fremder Hand ist nicht
   zurückholbar. Was hier entsteht, ist gegeben. Die Anwendung sagt das (siehe
   `strings:kreisEntfernenText`), statt eine Rücknahme zu versprechen, die sie nicht hält.

   PASSWORT-MINIMUM 12 (18.10.2026, Entscheidung Geschäftsführung „Passwortregeln offline nach BSI“): bis dahin 8. Die Datei
   liegt per Bauart in fremder Hand und wird offline geraten; die BSI-Variante „8 Zeichen plus zweiter Faktor“ trägt dort nicht,
   eine Datei hat keinen zweiten Faktor. Darum nie schwächer als das eigene Passwort (`PW_MIN_EIGEN`); die Probe
   „[Passwort·Empfänger nie schwächer]“ in tests/passwort-nfc-klasse.test.js liest beide Zahlen aus dem Kern. Als Zahl, nicht als
   Verweis: `PW_MIN_EIGEN` steht weiter unten im selben Skript und wäre hier noch nicht initialisiert. Gilt nur beim Anlegen —
   eine Empfänger-Datei mit 8 bis 11 Zeichen aus einer früheren Fassung öffnet weiter, weil das Öffnen keine Länge prüft. */
const EMPFAENGER_PW_MIN = 12;

async function empfaengerDateiErzeugen(kreis, passwort) {
  if (!kreis || typeof kreis !== 'object') throw new Error('empfaengerkreis-fehlt');
  if (typeof passwort !== 'string' || passwort.length < EMPFAENGER_PW_MIN) {
    throw new Error('passwort-zu-kurz:' + EMPFAENGER_PW_MIN);
  }
  if (pwWeitergabeFehler(passwort)) throw new Error(STRINGS.kreiseFehlerPwSchwach);   // K-05: nur „stark“ beim Setzen
  const inhalt = empfaengerZuschnittModell(kreis);
  const pw = pwNeuForm(passwort);                                  // wie jeder andere Anlege-Weg: NFC, sechs Wörter in Kanonform
  /* L9 (18.12.2026, Nachtrag zu U2-ADR-156): die Empfängerdatei ist eine JWE (RFC 7516, PBES2-HS512+A256KW, A256GCM), s.
     EMPFÄNGER-JWE-BLOCK. Eigene depotUUID, NICHT die des Ankers; sie liegt im Chiffrat. Kein `angehoerigenCache`, kein
     `angehoerigenOrt`: beide gehören dem Vertrauens-Zugang einer ANDEREN Person. Der alte Leseweg (Kryptoversion 4 mit VIVODEPOT)
     bleibt ohne Frist; geschrieben wird nur noch JWE. */
  const jwe = await empfaengerJweSchreiben(inhalt, pw, {
    depotUUID: uuidV4(), fachName: (typeof kreis.name === 'string' && kreis.name) || null,
  });
  return {
    jwe,
    felder: _zerfallEinheiten(inhalt).length,
    dateiname: empfaengerDateiname(kreis),
  };
}

// Ohne den Namen des Empfängerkreises (28.09.2026, DATEINAME-PERSON): ein Kreis heißt oft wie ein Mensch („Tante Erika“).
function empfaengerDateiname(kreis) {
  return _dateiNamePraefix().toLowerCase() + '-' + _dateinameWort('dateinamefuer') + '-' + heuteLokal() + '-' + (_dateiKurzkennung(kreis && kreis.id) || formatAngaben('depotdatei').kreisOhneKennung) + '.jwe';   // L9: eine JWE (RFC 7516)
}

/* ══ QR-ÜBERGABE (b16-Wiedereinbau, Krisenvorsorge-Auftrag 24.08.2026, Zug 3c) ══════════
   b16 (das öffentliche „beta.16"-Repo, Fundort im Zug 3c, nicht hier — 
   „Eine Adresse, überall", 13.08.2026: dieser Baum nennt nur die eine Repo-Adresse) trug ein
   QR-Verfahren, das am
   14.07.2026 im heutigen Kern ersatzlos entfernt wurde (U2-ADR-077/082/085) — Grund war ein
   eigenes, unbekanntes Rahmenformat (`VDQR|…`), das die native Kamera nicht als Link erkannte
   und stattdessen Klartext an eine Websuche reichte. b16s Verfahren ist STRUKTURELL ANDERS:
   eine echte URL (jede Kamera erkennt „Link, öffnen") mit dem Geheimteil im Fragment (`#…`) —
   ein Fragment erreicht laut Web-Standard nie den Server — und die Nutzlast selbst ist mit
   einem Passwort echt verschlüsselt, kein Klartext. Deshalb hier wiederaufgenommen, nicht die
   entfernte Fassung.

   ANDERS ALS b16, AUF AUSDRÜCKLICHEN WUNSCH („strengere PIN-Anforderung"): dasselbe
   Passwort-Minimum wie die Empfänger-Datei (`EMPFAENGER_PW_MIN`, seit 18.10.2026 12 Zeichen, statt b16s
   vierstelliger PIN) und die heutige KDF-Stärke (`PBKDF2_ITERATIONS`, 600k statt b16s 200k).

   ANDERS ALS DIE EMPFÄNGER-DATEI: die Nutzlast ist KEIN `.vivodepot`-Umschlag (HKDF-Kette,
   `_zerfallSchreiben`) — die passt nicht in einen QR-Code. Eigene, schlanke Form: PBKDF2→AES-
   256-GCM direkt auf dem JSON-Zuschnitt, wie b16 es tat, nur mit heutiger Stärke. Dieselbe
   Feldauswahl wie die Datei (`empfaengerZuschnittModell`) — ein Kreis gibt an beiden Wegen
   genau dasselbe frei, nur die Transportform unterscheidet sich.

   BEFRISTUNG (aus b16 übernommen, nicht aus der Datei — bewusster Unterschied, kein Versehen):
   ein QR-Bild ist fotografierbar/screenshotbar, exponierter als eine Hand-zu-Hand-Datei. 24
   Stunden Gültigkeit als Sicherheitsnetz, von der Lese-App beim Öffnen geprüft.

   GRÖSSENGRENZE, KEIN MEHRTEIL-QR: b16 zerlegte zu große Nutzlasten auf bis zu sechs QR-Codes
   und scannte sie über eine eigene Kamera-Schleife (`jsQR`) ein, die den Zustand über mehrere
   Aufnahmen HINWEG im Speicher hielt. Dieser Kern nutzt bewusst KEINE eigene Kamera-Schleife
   — die Lese-App hat „kein Storage" als Architekturprinzip (s. `entladen()`), und ein Scan
   über die echte URL öffnet bei jedem Teil eine NEUE Seite, die den Zwischenstand verlöre.
   Ist die Nutzlast zu groß für einen einzelnen QR-Code, verweist die App auf die Datei — genau
   der Weg, auf den b16 selbst auswich, wenn seine eigene Sechs-Teile-Grenze nicht reichte. */
const EMPFAENGER_QR_GUELTIG_MS = productLimit('recipientCodeValidHours') * 3600000;   // wie b16; ohne die Angabe entsteht kein Code
const EMPFAENGER_QR_MAX_ZEICHEN = 1800;                  // wie b16s SINGLE_MAX — ein QR-Code, keine Zerlegung
/* Format v2 (U2-ADR-156-Nachtrag QR-Übergabe, 05.10.2026): die Formatversion und der Zweck sind über die AAD gebunden. Ein auf
   `v: 1` umgeschriebener v2-Code läuft in der Lese-App in den v1-Zweig ohne AAD und scheitert an GCM, und umgekehrt. Die
   Zeichenfolge steht zeichengleich in der Lese-App; Probe: tests/empfaenger-qr-aad.test.js. */
const EMPFAENGER_QR_VERSION = 2;
const EMPFAENGER_QR_AAD = 'vivodepot/empfaenger-qr/v2';

async function _empfaengerQrSchluesselVerschluesseln(passwort, saltBytes) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(passwort)),
    { name: 'PBKDF2' }, false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
}

async function empfaengerQrPayloadBauen(kreis, passwort) {
  if (!kreis || typeof kreis !== 'object') throw new Error('empfaengerkreis-fehlt');
  if (typeof passwort !== 'string' || passwort.length < EMPFAENGER_PW_MIN) {
    throw new Error('passwort-zu-kurz:' + EMPFAENGER_PW_MIN);
  }
  if (pwWeitergabeFehler(passwort)) throw new Error(STRINGS.kreiseFehlerPwSchwach);   // K-05: nur „stark“ beim Setzen
  const pw = normalizePassword(passwort);                          // wie jeder andere Anlege-Weg: NFC
  const mitNamen = await _empfaengerQrPayload(kreis, pw, { nurNamen: true, ohneDateien: true });   // ein Code trägt keine Datei
  // Sprengen die Namen den Code, geht er ohne sie hinaus: die Angaben zählen mehr als ihre Beschriftung.
  return (mitNamen.zuGross && mitNamen.inhalt.abWerkMitschrift) ? _empfaengerQrPayload(kreis, pw, { ohneMitschrift: true, ohneDateien: true }) : mitNamen;
}
async function _empfaengerQrPayload(kreis, pw, zuschnittOpt) {
  if (!(EMPFAENGER_QR_GUELTIG_MS > 0)) throw new Error('empfaenger-qr-ohne-frist');
  const inhalt = empfaengerZuschnittModell(kreis, undefined, zuschnittOpt);
  const jetzt = Date.now();
  const ablauf = jetzt + EMPFAENGER_QR_GUELTIG_MS;
  const nutzlast = { v: EMPFAENGER_QR_VERSION, kreis: (kreis.name || null), erzeugt: jetzt, ablauf, inhalt };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await _empfaengerQrSchluesselVerschluesseln(normalizePassword(pw), salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(EMPFAENGER_QR_AAD) }, key,
    new TextEncoder().encode(JSON.stringify(nutzlast)));
  const umschlag = { v: EMPFAENGER_QR_VERSION, s: bytesToBase64(salt), i: bytesToBase64(iv), c: bytesToBase64(new Uint8Array(ct)) };
  const payloadB64 = btoa(JSON.stringify(umschlag)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  return { payloadB64, ablauf, inhalt, zuGross: payloadB64.length > EMPFAENGER_QR_MAX_ZEICHEN };
}

// Ziel-URL: dort, wohin die Lese-App ausgeliefert wird — das Auslieferungswerkzeug legt sie als
// `lesen/index.html` auf register.vivodepot.de ab (`LESEN_OEFFENTLICH`). Bis 23.09.2026 stand hier
// der Dateiname der Lese-App direkt unter vivodepot.de, eine Adresse, die nie jemand belieferte (404): jeder QR
// führte ins Leere. Der Abgleich mit dem Auslieferungswerkzeug steht in einer eigenen Probe,
// jede fest eingetragene https-Adresse in einer Positivliste mit Probe.
// Die Adresse bringt das Marken-Modul (Name empfaengerQrLesen); ohne sie gibt es keinen QR-Weg.
const EMPFAENGER_QR_HASH_PRAEFIX = 'eqr=';

function _empfaengerZuschnittFelderZaehlen(zuschnitt) {
  let n = 0;
  for (const sek of Object.values((zuschnitt && zuschnitt.sektoren) || {})) n += Object.keys(sek || {}).length;
  for (const sit of Object.values((zuschnitt && zuschnitt.situationen) || {})) n += Object.keys(sit || {}).length;
  return n;
}

async function empfaengerQrHerausgeben(kreis, passwort) {
  /* EMPFAENGER-QR-OHNE-SPERRE (26.09.2026): derselbe Auszug wie empfaengerDateiHerausgeben, darum dasselbe Tor mit demselben Weg-Namen —
     bis hierher ging der QR-Code an „erst vereinbaren, dann der Auszug" vorbei. Probe: tests/empfaenger-qr-vereinbarungssperre.test.js */
  const vb = await vereinbarungFreigabeHolen('empfaengerkreis');   // MyTerms Teil D
  if (vb === false) return { abgebrochen: true };
  const leseUrl = _empfaengerQrLeseUrl();
  if (!leseUrl) return { abgebrochen: true };
  const { payloadB64, ablauf, inhalt, zuGross } = await empfaengerQrPayloadBauen(kreis, passwort);
  if (zuGross) return { zuGross: true };
  const url = leseUrl + '#' + EMPFAENGER_QR_HASH_PRAEFIX + payloadB64;
  const felder = _empfaengerZuschnittFelderZaehlen(inhalt);
  await empfaengerkreisAusgabeVermerken(kreis.id, felder, 'qr');
  return { zuGross: false, url, ablauf, felder, vb };
}

/* ══ ZERFALL-LESER-BLOCK — in vivodepot.html und vivodepot-lesen.html zeichengleich ══
   Der Leser der Krypto-Generation 4: Anker auf Platz 0, dann jedes Fach eines Empfängerkreises mit seiner eigenen Tür
   (U2-ADR-156 §1c), die Prüfung je Eintrag über das Verzeichnis im Geheimteil, „gilt bis“ je Fach (U2-ADR-452).
   WARUM EIN BLOCK (Befund LESEAPP-FACH-NUR-ANKER, 19.10.2026): Der Kern bekam am 21.08.2026 den Fach-Pfad und die Prüfung
   je Eintrag; die Lese-App behielt ihren eigenen Leser, der nur Platz 0 las und den alten Vergleich „gleich viele
   Umschläge wie Einheiten“ fuhr. Keine Probe hielt die beiden gegeneinander. Wer die Datei der Inhaberin mit dem
   Passwort eines Fachs in der Lese-App öffnete, bekam sie nicht auf, und ein entferntes Paar fiel dort nicht auf
   (LESEAPP-ZERFALL-ALTER-VERGLEICH). Jetzt gibt es den Leser einmal, in beiden Dateien zeichengleich.
   Gehalten von: tests/zerfall-leser-block.test.js (Spiegel, Klasse Kern ↔ Lese-App mit Rot-Beweis).
   Der Block braucht aus seiner Datei: VdCrypto (decryptDepot, aadEinheit, schluesselEntwickeln), base64ToBytes,
   HKDF_KEY_LENGTH_BITS, normalizePassword, depotMasterHkdfKey, deriveDepotKeyV2, heuteLokal. Er hat keine Schreibwege. */
/* Die Rückrichtung. ZWEI DURCHGÄNGE, und der Grund ist nicht Stil: die Reihenfolge der
   Einheiten in der Datei ist nicht zugesichert (sie folgt den Adressen, also dem HMAC). Käme
   `identity.givenName` vor der Bereichsliste, legte der erste Durchgang den Bereich an, und
   der zweite dürfte ihn nicht wieder leeren. */
/* Befund ZERFALL-BEREICH-PROTOTYP (05.12.2026): Die Namen der Einheiten kommen aus der Datei. Ein Name aus
   `Object.prototype` (`__proto__`, `constructor` …) fand den geerbten Wert vor und schrieb in den Prototyp. Jetzt wird
   ein solcher Name nie Schlüssel, und ein Bereich wird nur als eigene Eigenschaft gefunden. Probe:
   tests/zerfall-prototypname.test.js. */
function _zerfallSchluesselErlaubt(n) {
  return typeof n === 'string' && n !== '' && !(n in Object.prototype);
}
function _zerfallZusammensetzen(einheiten) {
  const d = { sektoren: {} };
  const felder = [];
  const bereichAnlegen = (b) => {
    if (!Object.prototype.hasOwnProperty.call(d.sektoren, b)) d.sektoren[b] = {};
    return d.sektoren[b];
  };
  for (const e of (Array.isArray(einheiten) ? einheiten : [])) {
    if (!e || typeof e.name !== 'string' || !e.name) continue;
    if (e.name === 'sektoren') {
      for (const b of (Array.isArray(e.wert) ? e.wert : [])) if (_zerfallSchluesselErlaubt(b)) bereichAnlegen(b);
      continue;
    }
    const i = e.name.indexOf('.');
    if (i > 0) { felder.push({ b: e.name.slice(0, i), f: e.name.slice(i + 1), wert: e.wert }); continue; }
    if (!_zerfallSchluesselErlaubt(e.name)) continue;
    d[e.name] = e.wert;
  }
  for (const e of felder) {
    if (!_zerfallSchluesselErlaubt(e.b) || !_zerfallSchluesselErlaubt(e.f)) continue;
    bereichAnlegen(e.b)[e.f] = e.wert;
  }
  return d;
}

async function _fachSchluesselAusRoh(rohB64) {
  const roh = base64ToBytes(rohB64);   // der rohe Fachschlüssel: nach dem Import überschreiben (Befund JWE-KDF-ZWISCHENPUFFER, Klasse)
  try {
    return await crypto.subtle.importKey('raw', roh, { name: 'AES-GCM', length: HKDF_KEY_LENGTH_BITS }, false, ['encrypt', 'decrypt']);
  } finally { roh.fill(0); }
}
// Die Tür zu `K`: aus dem Passwort des Empfängers und dem Salz SEINES Eintrags.
/* Die Tür eines Fachs. `tuerSalt` ist der HKDF-Salt, gegen den DIESE Tür abgeleitet wird.

   ER WIRD BEIM EINRICHTEN FESTGEHALTEN und nicht bei jedem Lesen aus der Datei genommen — das
   ist die Reparatur vom 21.08.2026 (gefunden beim Umschreiben der U2-ADR-095-Probe auf den
   Empfängerkreis-Weg, F5 Zug 2). Vorher lief die Ableitung gegen `umschlag.depotSalt`, und
   `passwortWechselDurchfuehren` würfelt genau den neu. Folge, am Lauf gemessen: nach jedem
   Anker-Passwortwechsel öffnete KEIN Fach mehr — still, ohne Meldung, und für die Bürgerin
   unsichtbar, weil ihre eigene Datei weiter aufging. Der Empfänger hätte es im Ernstfall gemerkt.

   NEU ABLEITEN GEHT NICHT: die Tür entsteht aus dem Passwort des Empfängers, und das steht
   nirgends. Ein Wechsel könnte die Fächer also gar nicht nachziehen — der Salt muss stehen
   bleiben. Er ist weiterhin 32 Byte Zufall aus derselben Quelle und je Depot verschieden; die
   Ableitung ist damit unverändert stark, sie hängt nur nicht mehr an einem Wert, den die
   Inhaberin ohne den Empfänger rotiert.

   U2-ADR-095 führt die Zusage „der zweite Zugang überlebt den Wechsel" ausdrücklich. Sie galt für
   die Angehörigen-Abschrift und gilt für ihren Nachfolger weiter.

   `eintrag.kdf.iterationen` WIRD HIER BEWUSST NICHT GELESEN (U2-ADR-230, 03.09.2026). Er reist
   nur für eine künftige Krypto-Version mit; unter v3 kann er nie von `PBKDF2_ITERATIONS`
   abweichen (mit eigenem Wächter). Ihn hier
   zurückzulesen bräuchte eine zweite Stelle, die PBKDF2 aufruft, außerhalb des gepinnten
   Krypto-Blocks — die eine Stelle (`deriveMasterBits`, im Block) bleibt die einzige. */
async function _fachTuerSchluessel(passwort, kdfSaltBytes, tuerSalt, depotUUID) {
  const master = await depotMasterHkdfKey(normalizePassword(passwort), kdfSaltBytes);
  return deriveDepotKeyV2(master, tuerSalt, depotUUID);
}

function fachAbgelaufen(giltBis, heute) {
  // Ein vorhandenes Datum, das nicht JJJJ-MM-TT ist, gilt als abgelaufen, nie als „ohne Ende“ (Gegenlesung K-06, 14.12.2026).
  if (giltBis === undefined || giltBis === null || giltBis === '') return false;
  return typeof giltBis !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(giltBis) || (heute || heuteLokal()) > giltBis;
}

/* ══ DER LESEPFAD ═════════════════════════════════════════════════════════════════════
   Er bekommt den bereits abgeleiteten Anker-Schlüssel von aussen — die Passwort-Ableitung
   gehört nicht hierher, sie ist in `depotLaden` genau einmal geschehen. Das Passwort selbst
   reicht `depotLaden` zusätzlich durch, und nur dafür: die Fächer der Empfängerkreise tragen
   je ein EIGENES Salz, aus dem sich ihre Tür erst ableiten lässt.

   ER PROBIERT ÜBER ALLE EINTRÄGE (Anhalt zu Posten 2, 21.08.2026). Die Inhaberin trifft mit
   dem ersten; ein Empfänger fällt durch, bis sein Fach kommt. Der Preis ist eine
   PBKDF2-Ableitung je übersprungenem Eintrag — gemessen 41 ms (Node) bzw. 37 ms (Chromium),
   bei sechs Fächern 0,2 s im schlechtesten Fall.

   DIE PRÜFUNG IST VON „DATEI" AUF „EINTRAG" UMGESTELLT, und sie ist damit STRENGER als
   vorher, nicht schwächer. Der alte Vergleich („gleich viele Umschläge wie Einheiten") fing
   ein entferntes PAAR nicht — Einheit und Umschlag zusammen weg, beide Zahlen gleich, das
   Feld still fort (am echten Lesepfad gemessen, 247 → 246 Felder ohne Meldung). Das
   Verzeichnis im Geheimteil kann ein Angreifer nicht mitkürzen; fehlt eine seiner Adressen,
   wirft der Leser.

   EINE ALTE DATEI TRÄGT KEIN VERZEICHNIS. Für sie gilt der alte Vergleich weiter — er ist
   schwächer, aber er ist das, was diese Datei hergibt, und ein Bestandsdepot darf nicht
   deshalb unlesbar werden, weil die Prüfung strenger geworden ist. */
async function _zerfallLesen(umschlag, ankerKey, opt) {
  const tabelle = Array.isArray(umschlag.umschlagTabelle) ? umschlag.umschlagTabelle : [];
  if (!tabelle.length || !tabelle[0] || !tabelle[0].umschlaege || typeof tabelle[0].umschlaege !== 'object') {
    throw new Error('laden-umschlagstabelle-fehlt');
  }
  const einheiten = (umschlag.einheiten && typeof umschlag.einheiten === 'object') ? umschlag.einheiten : {};
  const depotUUID = umschlag.depotUUID;

  // Der Anker auf Platz 0 — der Weg der Inhaberin, unverändert der erste Versuch.
  try {
    const r0 = await _zerfallEintragLesen(umschlag, einheiten, tabelle[0], ankerKey, true,
      (g) => { if (opt && opt.bindungGelesen) opt.bindungGelesen(g); });   // Klartext-Bindung: der Geheimteil des geöffneten Eintrags
    if (opt && opt.geoeffnetUeber) opt.geoeffnetUeber(0);   // Platz 0: der ganze Inhalt
    return r0;
  } catch (e) {
    /* Ein Strukturfehler ist KEIN „falsches Fach" und darf nicht ins Weiterprobieren führen —
       sonst verwandelte sich eine kaputte Datei in ein falsches Passwort. Nur ein
       Krypto-Fehlschlag (die Tür passt nicht) führt weiter. */
    if (e && e.__vdStruktur) throw e;
    if (!opt || typeof opt.passwort !== 'string' || tabelle.length < 2) throw e;
  }

  // Die Fächer der Empfängerkreise. Je Eintrag eine eigene Tür, je Tür eine eigene Ableitung.
  const depotSalt = base64ToBytes(umschlag.depotSalt);
  let letzter = null, abgelaufen = null;
  for (let i = 1; i < tabelle.length; i++) {
    const eintrag = tabelle[i];
    if (!eintrag || !eintrag.fachSchluessel || !eintrag.kdf || typeof eintrag.kdf.salt !== 'string') continue;
    try {
      /* Der festgehaltene Tür-Salt, wenn der Eintrag ihn trägt; sonst der Depot-Salt wie bisher —
         eine Datei von vor dem 21.08.2026 darf nicht unlesbar werden, weil die Ableitung ihr Salz
         seither mitführt. */
      const tuerSalt = (typeof eintrag.kdf.tuerSalt === 'string' && eintrag.kdf.tuerSalt)
        ? base64ToBytes(eintrag.kdf.tuerSalt) : depotSalt;
      const tuer = await _fachTuerSchluessel(opt.passwort, base64ToBytes(eintrag.kdf.salt), tuerSalt, depotUUID);
      const rohB64 = await VdCrypto.decryptDepot(eintrag.fachSchluessel, tuer,
        VdCrypto.aadEinheit(depotUUID, eintrag.kennung));
      const fachKey = await _fachSchluesselAusRoh(rohB64);
      let giltBis = null, vertretung = null;
      const rf = await _zerfallEintragLesen(umschlag, einheiten, eintrag, fachKey, false, (g) => {
        if (opt && opt.bindungGelesen) opt.bindungGelesen(g);   // Klartext-Bindung
        giltBis = (typeof g.giltBis === 'string' && g.giltBis) ? g.giltBis : null;
        vertretung = (typeof g.vertretung === 'string' && g.vertretung) ? g.vertretung : null;
        if (fachAbgelaufen(giltBis)) {
          const ab = new Error('fach-abgelaufen'); ab.code = 'fach-abgelaufen'; ab.giltBis = giltBis; ab.__vdAbgelaufen = true;
          throw ab;
        }
      });
      if (opt && opt.geoeffnetUeber) opt.geoeffnetUeber(i, { giltBis, vertretung });   // ein Fach: nur sein Ausschnitt
      return rf;
    } catch (e) {
      if (e && e.__vdStruktur) throw e;
      /* Die Tür passte, das Fach ist abgelaufen (U2-ADR-452). Das ist kein falsches Passwort und wird nicht als
         solches gemeldet — aber ein anderes Fach derselben Datei darf mit diesem Passwort noch aufgehen. */
      if (e && e.__vdAbgelaufen) { abgelaufen = e; continue; }
      letzter = e;
    }
  }
  if (abgelaufen) throw abgelaufen;
  throw letzter || new Error('laden-kein-fach-passt');
}

/* K-02 (14.12.2026): der Abdruck der Einheiten und Umschläge eines Verzeichnisses — SHA-256 über kanonisches JSON der Liste
   [Adresse, Einheit, Umschlag], nach Adresse sortiert. Der Kern schreibt ihn als `inhaltHash` in jeden Geheimteil. */
async function _zerfallInhaltHash(adressen, einheiten, umschlaege) {
  const liste = adressen.slice().sort().map((a) => [a, einheiten[a] || null, umschlaege[a] || null]);
  const buf = await crypto.subtle.digest(HKDF_HASH, new TextEncoder().encode(_kanonischJSON(liste)));
  return bytesToBase64(new Uint8Array(buf));
}
/* K-02: der Leser mit Fassungsprüfung. Die drei Funktionen des Lesepfads bleiben zeichengleich mit v1038 (ältere Leser übergehen
   `inhaltHash`, tests/huelle-aufbau-verdecken.test.js); geprüft wird hier, für den Eintrag, der geöffnet hat, bevor der Inhalt
   zurückgeht. Jeder Aufrufer liest über diese Funktion. Probe: tests/zerfall-manifest-fassungen.test.js. */
async function _zerfallLesenFassung(umschlag, schluessel, opt) {
  const o = Object.assign({}, opt || {});
  let geheim = null, platz = null;
  o.bindungGelesen = (g) => { geheim = g; if (opt && opt.bindungGelesen) opt.bindungGelesen(g); };
  o.geoeffnetUeber = (i, info) => { platz = i; if (opt && opt.geoeffnetUeber) opt.geoeffnetUeber(i, info); };
  const r = await _zerfallLesen(umschlag, schluessel, o);
  // _zerfallLesen hat Tabelle, Umschläge, Einheiten und Verzeichnis schon geprüft; ein inhaltHash, der kein String ist, weicht ab.
  if (geheim && geheim.inhaltHash !== undefined) {
    const eintrag = umschlag.umschlagTabelle[platz];
    if (!Array.isArray(geheim.adressen) || (await _zerfallInhaltHash(geheim.adressen, umschlag.einheiten, eintrag.umschlaege)) !== geheim.inhaltHash) {
      throw Object.assign(new Error(), { __vdStruktur: true });   // Strukturfehler: Einheit oder Umschlag aus einem anderen Stand
    }
  }
  return r;
}
/* Einen EINZELNEN Eintrag lesen. `mitAltPfad` gilt nur für den Anker: eine Datei aus der Zeit
   vor dem Verzeichnis (21.08.2026) wird dort noch über den alten Vergleich gelesen. */
async function _zerfallEintragLesen(umschlag, einheiten, eintrag, fachKey, mitAltPfad, geheimPruefen) {
  const depotUUID = umschlag.depotUUID;
  const struktur = (text) => { const e = new Error(text); e.__vdStruktur = true; return e; };
  const geheimKlar = await VdCrypto.decryptDepot(eintrag.geheim, fachKey,
    VdCrypto.aadEinheit(depotUUID, eintrag.kennung));   // wirft, wenn dieser Schlüssel nicht passt
  // U2-ADR-452: vor dem ersten Inhalt — ein abgelaufenes Fach entschlüsselt keine einzige Einheit.
  if (geheimPruefen) geheimPruefen(geheimKlar || {});

  const verzeichnis = (geheimKlar && Array.isArray(geheimKlar.adressen)) ? geheimKlar.adressen : null;
  const umschlaege = (eintrag.umschlaege && typeof eintrag.umschlaege === 'object') ? eintrag.umschlaege : {};

  let adressen;
  if (verzeichnis) {
    /* DIE PRÜFUNG JE EINTRAG. Sie fängt, was der alte Vergleich nicht fing: ein entferntes
       Paar. Das Verzeichnis liegt im Geheimteil und lässt sich nicht mitkürzen. */
    for (const a of verzeichnis) {
      if (!Object.prototype.hasOwnProperty.call(umschlaege, a)) {
        throw struktur('laden-adresse-ohne-umschlag');
      }
      if (!einheiten[a]) throw struktur('laden-adresse-ohne-einheit');
    }
    adressen = verzeichnis;
  } else {
    if (!mitAltPfad) throw struktur('laden-fach-ohne-verzeichnis');
    /* DER ALTE VERGLEICH — nur für Dateien ohne Verzeichnis. Beide Richtungen, wie seit dem
       19.08.: zu jedem Umschlag eine Einheit UND zu jeder Einheit ein Umschlag. */
    const adrU = Object.keys(umschlaege);
    const adrE = Object.keys(einheiten);
    if (adrE.length !== adrU.length) {
      throw struktur('laden-tabelle-ungleich:' + adrU.length + ':' + adrE.length);
    }
    for (const a of adrE) {
      if (!Object.prototype.hasOwnProperty.call(umschlaege, a)) {
        throw struktur('laden-einheit-ohne-umschlag');
      }
    }
    adressen = adrU;
  }

  const gelesen = [];
  for (const adresse of adressen) {
    const zelle = einheiten[adresse];
    if (!zelle) throw struktur('laden-umschlag-ohne-einheit');
    const aad = VdCrypto.aadEinheit(depotUUID, adresse);
    const inhaltKey = await VdCrypto.schluesselEntwickeln(umschlaege[adresse], fachKey, aad);
    gelesen.push(await VdCrypto.decryptDepot(zelle, inhaltKey, aad));
  }
  return _zerfallZusammensetzen(gelesen);
}
/* ══ ENDE ZERFALL-LESER-BLOCK ══ */

/* ══ DER ORT-HINWEIS AM UMSCHLAG (U2-ADR-062-Nachtrag; F5 Zug 1, 21.08.2026) ══════════
   Der Ort-Hinweis zum zweiten Passwort („wo liegt es physisch?") liegt bewusst als
   KLARTEXT-Geschwister neben `ct`. Das ist eine getroffene Offenlegung, keine Nachlässigkeit:
   Wer mit einem zweiten Passwort in diese Datei kommt, soll ihn VOR der Eingabe lesen können —
   dafür muss er ohne jedes Passwort aus der Datei lesbar sein. Er ist NIE das Passwort selbst,
   nur der Verweis darauf.

   F5 ZUG 1 — WARUM DIESE FUNKTION ENTSTANDEN IST. Bis heute stand die Bedingung zweimal
   ausgeschrieben in den beiden Serialisierern, und sie hing an `data.angehoerigenCache`. Die
   Messung vom 21.08. (`tools/angehoerigen-cache-messen.js`, Bericht Angehoerigen_Cache_Messung)
   hat gezeigt, dass genau daran eine ZWEITE, eigenständig entschiedene Zusage hängt — und dass
   das in keiner der 62 Fundstellen als Abhängigkeit geschrieben steht. Fiele die Abschrift,
   fiele der Ort-Hinweis stillschweigend mit.

   DARUM HÄNGT ER JETZT AM ZWEITEN WEG, NICHT AN DER ABSCHRIFT. Ein zweiter Weg ist der
   Vertrauens-Cache ODER ein eingerichtetes Fach eines Empfängerkreises (U2-ADR-156). Gibt es
   keinen, wird auch nichts offengelegt — die Zurückhaltung von 2026 bleibt, sie hängt nur nicht
   mehr an einer einzigen Bauform.

   EIN HINWEIS JE DATEI, NICHT JE FACH. Ein Hinweis am einzelnen Fach stünde im Klartext neben
   seiner Kennung und verriete das Paar „dieses Fach — dieser Ort"; das ist genau das Leck, das
   U2-ADR-156 mit den verschlüsselten Namen geschlossen hat. Der Hinweis sagt, wo ein Passwort
   liegt, nicht wessen.

   Reine Projektion aus `data` beim Serialisieren, EINE Richtung. Bestandsdepots tragen den Wert
   automatisch in den Umschlag, sobald sie das nächste Mal gespeichert werden — ohne
   Migrationsschritt und ohne Zutun der Nutzerin. */
function _ortHinweisFuerUmschlag(d) {
  const ort = (d && typeof d.angehoerigen_passwort_ort === 'string' && d.angehoerigen_passwort_ort) || '';
  if (!ort) return null;
  /* F5 Zug 2: der Zweig „oder eine eingerichtete Abschrift" ist mit ihr entfallen. Es bleibt der
     eine zweite Weg, den es noch gibt. */
  const kreise = (d && Array.isArray(d.empfaengerkreise)) ? d.empfaengerkreise : [];
  return kreise.some(empfaengerkreisHatFach) ? ort : null;
}

// Liest den Ort-Hinweis aus einem Umschlag — OHNE jedes Passwort, das ist der Zweck (U2-ADR-062-Nachtrag).
// Defensiv: fremde/alte Dateien tragen das Feld nicht, das ist kein Fehler, sondern der Normalfall.
function angehoerigenOrtAusUmschlag(umschlag) {
  const o = umschlag && umschlag.angehoerigenOrt;
  return (typeof o === 'string' && o.trim()) ? o.trim().slice(0, 200) : null;
}

// D34 — Struktur-/Format-Prüfung VOR dem Entschlüsseln (reine Hülle, außerhalb des VdCrypto-Blocks).
// Trennt „Datei kaputt / kein Vivodepot" (Pflichtfelder fehlen) vom späteren GCM-Fehler („Passwort
// stimmt nicht"). Prüft NUR die Schema-v2-Pflichtfelder als Strings — keine Krypto, keine Inhalte.
function istGueltigerUmschlag(umschlag) {
  const rumpf = !!umschlag && typeof umschlag === 'object'
    && !!umschlag.pbkdf2 && typeof umschlag.pbkdf2 === 'object' && typeof umschlag.pbkdf2.salt === 'string'
    && typeof umschlag.depotSalt === 'string'
    && typeof umschlag.depotUUID === 'string';
  if (!rumpf) return false;
  /* Zerfall (18.08.2026): die Generation 4 trägt statt EINEM `ct` viele Einheiten und die
     Umschlagstabelle. Der Rumpf ist derselbe — die Prüfung unterscheidet erst danach, und
     zwar an der STRUKTUR, nicht an der Versionsnummer: eine Datei, die beides oder keines
     trägt, ist kaputt, egal was in `kryptoVersion` steht. */
  const v3 = typeof umschlag.iv === 'string' && typeof umschlag.ct === 'string';
  const v4 = !!umschlag.einheiten && typeof umschlag.einheiten === 'object'
    && Array.isArray(umschlag.umschlagTabelle) && umschlag.umschlagTabelle.length > 0;
  return v3 !== v4;   // genau eine der beiden Formen
}

/* U2-ADR-124 Zug 2 — der Lesepfad lernt eine zweite Hüllen-Form, das Exportformat ändert sich
   nicht. Eine Übergabe-Datei bis v969 (heute `depotDateiAusUmschlag`, ohne Hülle) trug ihre fünf Krypto-Felder
   verschachtelt unter `.umschlag`, mit `dateiTyp` der Hülle (UMSCHLAG_HUELLE_ALT) als Wrapper. Diese
   reine Funktion hebt sie auf die oberste Ebene, bevor `istGueltigerUmschlag`/`depotLaden` sie
   prüfen — kein Re-Encrypt, `ct`/`iv`/beide Salts verbatim. Jede andere Form (bereits eine reguläre
   Hülle, `null`, kaputtes JSON) kommt unverändert zurück; die nachfolgende Prüfung entscheidet. */
function umschlagEntpacken(roh) {
  if (roh && typeof roh === 'object' && roh.dateiTyp === UMSCHLAG_HUELLE_ALT
      && roh.umschlag && typeof roh.umschlag === 'object') {
    return roh.umschlag;
  }
  return roh;
}

/* ── Datei-Magic-Bytes (U2-ADR-043) ─────────────────────────────────────────
   Feste Format-Kennung + Versions-Byte am ANFANG der .vivodepot-Datei: Format-Identität +
   Versions-/Manipulations-Marke („Bedrohung 3", Datei-Manipulation). REINE Datei-Hülle — der
   Integritäts-/Vertraulichkeitsschutz bleibt AES-GCM (Auth-Tag); Magic Bytes ersetzen ihn NICHT.
   Beim Lesen TOLERANT: fehlt die Kennung, ist es eine Alt-Datei (bare JSON) und lädt verlustfrei.
   Außerhalb des VdCrypto-Blocks; berührt nur die Datei-Hülle, nie den IndexedDB-Speicher. */
const DATEI_MAGIC = 'VIVODEPOT';                                   // 9-Zeichen-Kennung am Datei-Anfang
const DATEI_MAGIC_VERSION = 1;                                     // Format-Version (ein Byte danach)
const DATEI_MAGIC_PREFIX = DATEI_MAGIC + String.fromCharCode(DATEI_MAGIC_VERSION);   // 'VIVODEPOT' + Version-Byte (0x01)
function dateiMitMagic(jsonText) { return DATEI_MAGIC_PREFIX + String(jsonText == null ? '' : jsonText); }
function magicStrippen(text) {
  const s = String(text == null ? '' : text);
  if (!s.startsWith(DATEI_MAGIC)) return { json: s, magic: false, version: 0 };   // Alt-Datei: bare JSON, verlustfrei
  return { json: s.slice(DATEI_MAGIC.length + 1), magic: true, version: s.charCodeAt(DATEI_MAGIC.length) };
}

/* Die eben geschriebene Datei zur Probe zurücklesen (S1). null heißt: hier nicht lesbar — kein gemerkter Ablageort, keine
   Leseschnittstelle, das Lesen verweigert, oder ein Sub-Depot ist offen (seine Sitzung ist nicht die der Anker-Datei, die gerade
   geschrieben wurde). Dann bleibt es beim Schreibbeleg von close(); ein Fehlalarm wäre schlechter als keine Probe. */
async function _sicherungZuruecklesen() {
  if (imSubKontext() || !_dateiHandle || typeof _dateiHandle.getFile !== 'function') return null;
  let text;
  try { text = await (await _dateiHandle.getFile()).text(); } catch (_) { return null; }
  const e = await sicherungPruefen(text);
  /* SICHERUNG-PROBE-OHNE-CODE (28.11.2026): sicherungPruefen öffnet über den Sitzungsschlüssel, also auf dem Weg des Passworts.
     Trägt die Sitzung einen Wiederherstellungs-Code, muss die eben geschriebene Datei dessen Feld unverändert tragen; sonst öffnet
     der Code sie nicht, und „gesichert“ wäre für jemanden, der nur den Code hat, falsch. Nur hier, nicht in sicherungPruefen: eine ältere,
     von Hand gewählte Sicherung von vor dem Einrichten trägt zu Recht kein Feld. */
  if (e && e.gehtAuf === true && whcHuelleVorhanden()) {
    let feld = null;
    try { feld = umschlagEntpacken(JSON.parse(magicStrippen(text).json))[WHC_FELD] || null; } catch (_) { feld = null; }
    if (!feld || _kanonischJSON(feld) !== _kanonischJSON(_whcHuelle.feld)) return { gehtAuf: false, grund: 'code-feld', stand: e.stand, aelter: e.aelter };
  }
  return e;
}
function _sicherungNichtBestaetigtAnsagen() {
  try {
    if (typeof ui === 'undefined' || !ui.modal) return;
    ui.modal({
      titel: STRINGS.sicherungNichtBestaetigtTitel,
      koerperHTML: '<p class="modal-text" id="sicherung-nicht-bestaetigt">' + escapeHTML(STRINGS.sicherungNichtBestaetigtText) + '</p>',
      primaerLabel: STRINGS.btnSchliessen, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
    });
  } catch (_) { /* eine Ansage darf den Speicherpfad nie blockieren */ }
}
/* Der Satz zum Ergebnis von sicherungPruefen. Ein Ergebnis mit gehtAuf null ist kein „geprüft“: derselbe neutrale Satzbau, keine
   eigene Farbe, kein Häkchen (Wort der Krypto-Prüfung, 17.10.2026). */
function sicherungPruefenErgebnisText(e) {
  if (!e) return STRINGS.sicherungPruefenBeschaedigt;
  if (e.gehtAuf === true) return e.aelter ? STRINGS.sicherungPruefenAelter : STRINGS.sicherungPruefenAktuell;
  if (e.grund === 'anderes-depot') return STRINGS.sicherungPruefenAnderesDepot;
  if (e.grund === 'anderer-zugang') return STRINGS.sicherungPruefenAndererZugang;
  if (e.grund === 'fassung') return STRINGS.sicherungPruefenFassung;
  return STRINGS.sicherungPruefenBeschaedigt;
}
/* Das Angebot „Sicherung prüfen“: die Person wählt eine Sicherung, die Anwendung öffnet sie nur im Speicher und sagt das Ergebnis. */
async function flowSicherungPruefen() {
  if (!data || typeof document === 'undefined') return;
  const wahl = document.createElement('input');
  wahl.type = 'file';
  wahl.accept = '.vivodepot';
  wahl.hidden = true;
  document.body.appendChild(wahl);   // Im Dokument bis zur Antwort: Ein losgelöster Wähler kann der Speicherbereinigung zum Opfer fallen, solange der Dialog offen ist.
  const datei = await new Promise((resolve) => {
    wahl.onchange = () => resolve(wahl.files && wahl.files[0]);
    wahl.oncancel = () => resolve(null);
    wahl.click();
  });
  wahl.remove();
  if (!datei) return;
  let e;
  if (!sicherungDateiZuGross(datei)) { try { e = await sicherungPruefen(await datei.text()); } catch (_) { e = null; } }
  if (typeof ui === 'undefined' || !ui.modal) return;
  ui.modal({
    titel: STRINGS.sicherungPruefenTitel,
    koerperHTML: '<p class="modal-text" id="sicherung-pruefen-ergebnis">' + escapeHTML(sicherungPruefenErgebnisText(e)) + '</p>',
    primaerLabel: STRINGS.btnSchliessen, onPrimaer: (schliessen) => schliessen(), ohneAbbrechen: true,
  });
}

/* Die Sicherung zur Probe öffnen (S1, 17.10.2026; Befund SICHERUNG-NIE-ZUR-PROBE-GEOEFFNET). Öffnet den Text einer Sicherung NUR
   im Speicher, mit dem Schlüssel der offenen Sitzung: kein setupSession, kein Übernehmen (_depotGeoeffnetUebernehmen), nichts
   gehalten, nichts geschrieben. Der Klartext lebt nur in dieser Funktion; das Ergebnis trägt nur { gehtAuf, grund, stand, aelter }:
     true                    geht auf; stand = Stempel der Datei (gespeichert_am, sonst stand_marke), aelter = der Inhalt weicht vom
                             offenen Stand ab (ein Inhaltsvergleich, kein Datum — der Inhalt trägt keinen Zeitstempel)
     false 'anderes-depot'   die Datei eines anderen Depots
     false 'beschaedigt'     leer, kein Umschlag, oder GCM/JSON scheitert bei einer Fassung, die diese Funktion öffnet, und der
                             Schlüssel der Sitzung ist sicher der der Inhaberin
     null  'anderer-zugang'  dasselbe Depot, mit einem früheren Zugang gesichert (anderes Salz: Passwortwechsel oder Code-Weg); ob sie
                             aufgeht, prüft nur das damalige Passwort — nie als Schaden, nie als falsches Passwort. Ebenso, wenn
                             das Entschlüsseln scheitert und die Sitzung über ein Fach oder den NFD-Rückfall geöffnet wurde
     null  'fassung'         eine kryptoVersion, die diese Funktion nicht öffnet — nie als Schaden
   Wort der Krypto-Prüfung (17.10.2026): die Gründe, die Grenze des Ergebnisses, der Schlüssel aus der Sitzung. */
let _sitzungSchluesselUngewiss = false;   // true: der Sitzungsschlüssel ist nicht der, unter dem die Dateien der Inhaberin liegen (Fach, NFD-Rückfall)
async function sicherungPruefen(text) {
  const ergebnis = (gehtAuf, grund, stand, aelter) => ({ gehtAuf, grund: grund || null, stand: stand || null, aelter: !!aelter });
  let umschlag;
  try { umschlag = umschlagEntpacken(JSON.parse(magicStrippen(text).json)); } catch (_) { return ergebnis(false, 'beschaedigt'); }
  if (!umschlag || typeof umschlag !== 'object') return ergebnis(false, 'beschaedigt');
  if (typeof umschlag.depotUUID === 'string' && umschlag.depotUUID !== aktuelleDepotUUID) return ergebnis(false, 'anderes-depot');
  if (Number.isInteger(umschlag.kryptoVersion) && !KRYPTO_VERSION_ALLOWLIST.includes(umschlag.kryptoVersion)) return ergebnis(null, 'fassung');
  if (!Number.isInteger(umschlag.kryptoVersion) || typeof umschlag.depotUUID !== 'string') return ergebnis(false, 'beschaedigt');
  let salz, depotSalt;
  try { salz = base64ToBytes(umschlag.pbkdf2.salt); depotSalt = base64ToBytes(umschlag.depotSalt); }
  catch (_) { return ergebnis(false, 'beschaedigt'); }
  const gleichesSalz = !!aktuelleSalt && salz.length === aktuelleSalt.length && salz.every((b, i) => b === aktuelleSalt[i]);
  if (!gleichesSalz) return ergebnis(null, 'anderer-zugang');
  let obj;
  try {
    const subKey = await VdCrypto.depotSchluessel(depotSalt, umschlag.depotUUID);   // aus dem schon gesetzten Sitzungsschlüssel
    obj = umschlag.kryptoVersion === CRYPTO_VERSION_ZERFALL
      ? await _zerfallLesenFassung(umschlag, subKey, {})                                    // über den Anker, ohne Passwort, ohne Fächer
      : await VdCrypto.decryptDepot({ iv: umschlag.iv, ct: umschlag.ct }, subKey, _AAD_DEPOT_V2);
  } catch (_) { return _sitzungSchluesselUngewiss ? ergebnis(null, 'anderer-zugang') : ergebnis(false, 'beschaedigt'); }
  const stand = (typeof umschlag.gespeichert_am === 'string' && umschlag.gespeichert_am)
    || (typeof umschlag.stand_marke === 'string' && umschlag.stand_marke) || null;
  return ergebnis(true, null, stand, _sicherungInhaltKanonisch(obj) !== _sicherungInhaltKanonisch(imSubKontext() ? _ankerData : data));   // Sub-Depots haben keine eigene Datei: verglichen wird mit dem Anker
}
/* Der Inhalt für den Vergleich „älter?“ — ohne `sicherungsStand`: das ist die Buchführung über das Sichern selbst
   (U2-ADR-211), und markiereAlsDateiGesichert setzt sie erst NACH dem Schreiben. Mit ihr hieße jede eben geschriebene
   Sicherung „älter“ (gemessen 17.10.2026 im Browser beim Bau von S1). */
function _sicherungInhaltKanonisch(d) {
  const kopie = JSON.parse(JSON.stringify(d || {}));
  delete kopie.sicherungsStand;
  return _kanonischJSON(kopie);
}

/* `belegOpts` nur für Proben (Test-Anker über opts.ankerJwk, wie modulEinlassenGeprueft); produktiv fehlt es, geprüft wird gegen den eingebauten Anker. */
async function depotLaden(umschlag, password, belegOpts) {
  _bereichsKatalogPflicht();   // ohne Bereichs-Katalog wird nichts entschlüsselt und nichts angezeigt
  // B2/v3 — Harte Versions-Allowlist VOR jeder Ableitung (SOLL #2): v3-only Release,
  // keine Lese-Pfade für v1/v2. Wirft, BEVOR ~600k PBKDF2 laufen → ein v1/v2-Container
  // erreicht den B1-NFD-Retry nie (kein Konflikt mit den Trennungs-Negativtests).
  if (!umschlag || !KRYPTO_VERSION_ALLOWLIST.includes(umschlag.kryptoVersion)) {
    // KRYPTO-FASSUNG-HEISST-FALSCHES-PASSWORT (13.10.2026): der Wurf trägt seinen Grund als Code — die Oberfläche
    // nennt ihn (oeffnenAbweisungText), statt ein falsches Passwort zu behaupten.
    const e = new Error('krypto-fassung');
    e.code = 'krypto-fassung';
    throw e;
  }
  const pbkdf2Salt = base64ToBytes(umschlag.pbkdf2.salt);         // 16 Byte → masterBits
  const depotSalt = base64ToBytes(umschlag.depotSalt);           // 32 Byte → HKDF-Salt
  const depotUUID = umschlag.depotUUID;
  // B1 L2 (NFC, Variante B): erst NFC; bei GCM-Fehler GENAU EIN zweiter Versuch mit der NFD-
  // Normalform — nur wenn das rohe Passwort nicht ohnehin schon NFC ist (sonst identisch =
  // reine ~600k-Wartezeit). Gelingt der NFD-Versuch (Bestandsdepot unter Roh-/NFD-Schlüssel),
  // wird die Session sofort auf den NFC-Schlüssel umgeschlüsselt → der NÄCHSTE reguläre Save
  // schreibt transparent NFC-Ciphertext (Re-Encrypt ohne Sonder-Schreibvorgang).
  let gelesenerGeheimteil = null;                                // Klartext-Bindung: Geheimteil des Eintrags, der öffnete
  // Die Marken „über ein Fach“ und „Schlüssel ungewiss“ werden erst nach dem Erfolg gesetzt (unten): ein gescheiterter Versuch
  // lässt die offene Sitzung, wie sie war — sonst machte ein falsches Passwort eine Fach-Sitzung wieder beschreibbar.
  /* SITZUNG-SCHLUESSEL-NACH-FEHLVERSUCH (24.11.2026): ist schon eine Sitzung offen (etwa im Konflikt-Dialog, wenn „Stand auf dem Gerät“ nach dem Öffnen der Datei scheitert), wird erst
     OHNE Sitzung entschlüsselt (depotMasterHkdfKey, wie subDepotEntsiegeln) und die Sitzung erst nach dem Erfolg übernommen.
     Vorher setzte setupSession den Schlüssel aus dem eingegebenen Passwort vor dem Erfolg; nach einem Fehlversuch schrieb der
     nächste stille Save das offene Depot unter diesem Schlüssel, und das Passwort der Inhaberin öffnete es nicht mehr. Der
     gepinnte Krypto-Block kann eine Sitzung nicht zurückdrehen. Kosten: nur in diesem Fall eine zweite Ableitung. Ohne offene
     Sitzung bleibt es bei einer; scheitert das Öffnen dann, wird die Sitzung beendet (kein Schlüssel aus einem falschen Passwort).
     Probe: tests/sitzung-schluessel-nach-fehlversuch.test.js. */
  const sitzungVorher = VdCrypto.sitzungOffen();
  /* Die Form, unter der die Sitzung nach dem Erfolg steht: NFC im Haupt- und im NFD-Weg (umgeschlüsselt), die Kanonform im
     Kanon-Rückfall. Bei offener Sitzung wird sie erst nach dem Erfolg und genau einmal gesetzt — auch im NFD-Weg stünde sonst
     während der zweiten Ableitung ein neuer Schlüssel neben den alten Salzen. */
  let sitzungsForm = normalizePassword(password);
  let schluesselUngewiss = false;                                // Fach oder NFD-Rückfall: gilt nach dem Übernehmen für sicherungPruefen
  let ueberFach = false;                                         // ein Fach (Platz > 0) öffnete: nur lesen (FACH-SITZUNG-SCHREIBT-INHABER-DATEI)
  const entschluessleMit = async (pw) => {
    let subKey;
    if (sitzungVorher) {
      subKey = await deriveDepotKeyV2(await depotMasterHkdfKey(pw, pbkdf2Salt), depotSalt, depotUUID);   // die offene Sitzung bleibt
    } else {
      await VdCrypto.setupSession(pw, pbkdf2Salt);               // setzt sessionHkdfKey
      subKey = await VdCrypto.depotSchluessel(depotSalt, depotUUID);
    }
    const obj = await entschluesseln(pw, subKey);
    sitzungsForm = pw;                                           // die Form, die geöffnet hat; bei offener Sitzung übernimmt der Kern sie erst unten, genau einmal
    return obj;
  };
  const entschluesseln = async (pw, subKey) => {
    // Zerfall (18.08.2026): zwei Formen, EIN Passwort-Weg. Die Ableitung oben ist für beide
    // dieselbe; erst hier trennt sich, ob ein `ct` oder viele Einheiten gelesen werden.
    // Das Passwort reist mit — NUR damit die Fächer der Empfängerkreise ihre eigene Tür
    // ableiten können (jedes Fach trägt sein eigenes Salz). Der Anker braucht es nicht.
    if (umschlag.kryptoVersion === CRYPTO_VERSION_ZERFALL) {
      return _zerfallLesenFassung(umschlag, subKey, { passwort: pw, bindungGelesen: (g) => { gelesenerGeheimteil = g; }, geoeffnetUeber: (platz) => { if (platz > 0) { schluesselUngewiss = true; ueberFach = true; } } });
    }
    return VdCrypto.decryptDepot({ iv: umschlag.iv, ct: umschlag.ct }, subKey, _AAD_DEPOT_V2);
  };
  const nfc = normalizePassword(password);
  let obj;
  try {
    try {
      obj = await entschluessleMit(nfc);                          // Versuch 1 (NFC)
    } catch (e1) {
      if (e1 && e1.code === 'fach-abgelaufen') throw e1;            // die Tür passte — kein zweiter Versuch (U2-ADR-452)
      /* Der NFD-Versuch hängt NICHT daran, in welcher Form getippt wurde (Entscheid 18.10.2026, Kryptografie): ein Bestand von vor B1, mit
         NFD abgeleitet, öffnet auch mit einer NFC-Eingabe. Kosten: ein zweites PBKDF2 nur bei einem Fehlschlag mit zerlegbaren
         Zeichen. Eine vor B1 gemischt getippte Eingabe (weder NFC noch NFD) öffnet weiterhin nicht — bekannte Grenze. Probe:
         tests/passwort-nfc-klasse.test.js „[Passwort-NFC·Kern·NFD-Bestand]“. */
      if (typeof password !== 'string') throw e1;
      const nfd = password.normalize('NFD');
      if (nfd === nfc) {
        // PASSWORT-TRENNZEICHEN: die sechs Wörter, wie angezeigt getippt — ein Versuch mit der Kanonform. Gelingt er, ist der
        // Sitzungsschlüssel der des Depots; nichts wird umgeschlüsselt.
        obj = await _pwKanonRueckfall(nfc, e1, entschluessleMit);
      } else {
        obj = await entschluessleMit(nfd);                        // Versuch 2 (NFD) — wirft bei echtem Falschpasswort
        // Session auf NFC umschlüsseln (Re-Encrypt beim nächsten Save); bei offener Sitzung geschieht das unten.
        if (!sitzungVorher) await VdCrypto.setupSession(nfc, pbkdf2Salt);
        sitzungsForm = nfc;
        schluesselUngewiss = true;
      }
    }
  } catch (e) {
    if (!sitzungVorher) VdCrypto.sitzungBeenden();              // kein Schlüssel aus einem Passwort, das nichts geöffnet hat
    throw e;
  }
  if (sitzungVorher) await VdCrypto.setupSession(sitzungsForm, pbkdf2Salt);   // erst nach dem Erfolg, genau einmal
  _ankerUeberFach = ueberFach;                                   // vor dem Übernehmen: schon die Normalisierung schreibt nichts
  const ergebnis = await _depotGeoeffnetUebernehmen(umschlag, obj, pbkdf2Salt, depotSalt, belegOpts);
  _sitzungSchluesselUngewiss = schluesselUngewiss;
  await _klartextBindungAnwenden(umschlag, gelesenerGeheimteil);
  return ergebnis;
}

/* Klartext-Bindung nach dem Öffnen (U2-ADR-156-Nachtrag, 05.10.2026). Weicht der Ort ab, sagt die Warnung den gebundenen
   Ort. Weichen die Felder außerhalb der Basismenge ab, werden sie NICHT weitergetragen (die gemerkten Fremdfelder fallen weg)
   und die Warnung nennt ihre Namen. Ohne Marke im Geheimteil (Altdatei): nichts. */
let _klartextBindungBefund = null;
let _klartextBindungHinweisOffen = false;
async function _klartextBindungAnwenden(umschlag, geheim) {
  _klartextBindungBefund = await _klartextBindungPruefen(umschlag, geheim);
  _klartextBindungHinweisOffen = !!_klartextBindungBefund;
  if (_klartextBindungBefund && _klartextBindungBefund.fremdAbweichung) aktuelleUmschlagFremdfelder = null;
  // K-12: eine abweichende Hülle gilt nicht als eingerichteter Code und reist beim Speichern nicht weiter.
  if (_klartextBindungBefund && _klartextBindungBefund.whcAbweichung) _whcHuelle = null;
}
function klartextBindungHinweisText(b) {
  if (!b) return '';
  const teile = [];
  if (b.ortAbweichung) {
    teile.push(b.ortGebunden
      ? String(STRINGS.klartextBindungOrtText).replace('{ort}', b.ortGebunden)
      : String(STRINGS.klartextBindungOrtKeinText));
  }
  if (b.fremdAbweichung || b.whcAbweichung) {
    /* Die Feldnamen stammen aus der Datei, also von dem, der sie verändert hat: begrenzt (höchstens fünf, je 40 Zeichen) und in
       Anführung. Angezeigt wird der Text nur escaped (klartextBindungHinweisZeigen). */
    const [auf, zu] = anfuehrungszeichen(textsatzSpracheAktiv() || _sprachBasisSprache());
    const namen = b.fremdFelder.slice(0, 5).map((n) => auf + String(n).slice(0, 40) + zu);
    if (b.fremdFelder.length > 5) namen.push('…');
    teile.push(String(STRINGS.klartextBindungFremdText).replace('{felder}', namen.length ? listed(namen) : '–'));
  }
  return teile.join(' ');
}
function klartextBindungHinweisZeigen() {
  try {
    if (!_klartextBindungHinweisOffen || !_klartextBindungBefund) return;
    if (typeof ui === 'undefined' || !ui.modal) return;
    // In der Reihe der Einmal-Dialoge (_wennDialogFrei); die Marke fällt erst beim Zeigen.
    _wennDialogFrei('klartext-bindung', () => {
      if (!_klartextBindungBefund) return;
      _klartextBindungHinweisOffen = false;
      ui.modal({
        titel: STRINGS.klartextBindungTitel,
        koerperHTML: '<p class="modal-text" id="klartext-bindung-hinweis">' + escapeHTML(klartextBindungHinweisText(_klartextBindungBefund)) + '</p>',
        primaerLabel: STRINGS.btnSchliessen,
        onPrimaer: (schliessen) => schliessen(),
        ohneAbbrechen: true,
      });
    });
  } catch (_) { /* ein Hinweis darf den Eintritt nie blockieren */ }
}

/* Alles nach dem Entschlüsseln — geteilt vom Öffnen mit dem Passwort (depotLaden) und dem Öffnen mit
   dem Wiederherstellungs-Code (depotMitCodeLaden, U2-ADR-430). Die Salze sind die der Sitzung, die
   gerade aufgesetzt wurde: beim Code-Weg die frischen des neuen Passworts, nicht die der Datei. */
async function _depotGeoeffnetUebernehmen(umschlag, obj, pbkdf2Salt, depotSalt, belegOpts) {
  const depotUUID = umschlag.depotUUID;
  aktuelleSalt = pbkdf2Salt;
  aktuelleDepotSalt = depotSalt;
  aktuelleDepotUUID = depotUUID;
  _umschlagFremdfelderMerken(umschlag, depotUUID);
  _whcHuelleMerken(umschlag, depotUUID);   // U2-ADR-430: die Hülle reist beim Speichern weiter
  data = obj;
  /* Wahl statt Schalter: was diese Datei an Modulen mitbringt, wird hier als „nicht gewählt“ markiert, BEVOR irgendein
     Register sie anmeldet — Belege vorher nachgeprüft, damit ein signiertes Modul nicht zur Wahl steht. Jedes Öffnen
     beginnt neu: eine Wahl aus einer früheren Sitzung gibt es nicht. */
  try { _TEXTSATZ_BELEGT.clear(); _TEXTSATZ_INTERN_VOLL.clear(); _TEXTSATZ_SIGNIERT_VOLL.clear(); await _textsatzModuleBelegPruefen(data, belegOpts); } catch (e) { /* ein Beleg, der nicht prüfbar ist, bleibt ungeprüft */ }
  try { await _depotModuleBelegPruefen(data, true, belegOpts); } catch (e) { /* ohne nachgeprüften Beleg gilt kein Modul als signiert */ }
  try { await _vorlagenWiderrufPruefen(data, true, belegOpts); } catch (e) { /* nicht prüfbar: kein Widerruf festgestellt */ }
  await _depotModuleAbWerkPruefen(data, true, belegOpts);
  _depotModuleNichtGewaehltMarkieren(data, true);
  _erweiterungWahlOffen = true;   // die Wahl, einmal nach diesem Öffnen (erweiterungenWahlZeigen)
  _abWerkErsetztNamen = []; _abWerkErsetztHinweisOffen = true;   // E4: Vermerk über ersetzte Ab-Werk-Fassungen, einmal nach diesem Öffnen
  // U2-ADR-185: der eine Trichter hinter allen drei Öffnen-Wegen ist auch der eine Ort, an dem
  // der Umschlag für einen späteren Wiedereintritt gemerkt wird — verschlüsselt, ohne Schlüssel.
  _umschlagMerken(umschlag);
  dateiBindungZuruecksetzen();   // Stück 3: geladenes Depot → erste Sicherung wählt die Datei neu (kein Alt-Handle)
  // Dokument-Ebene (U2-ADR-014): der eine Pfad, durch den jedes geladene Depot geht.
  // Idempotent/additiv/verlustfrei — migriert data.erinnerungen → data.dokumente[],
  // ohne data.erinnerungen zu löschen. Arbeitet auf dem bereits entschlüsselten obj.
  // „Der Migrations-Assistent für Altdepots" (12.08.2026), Zug 2: die Schema-Version
  // VOR der Normalisierung merken — steigt sie danach wirklich, wurde real migriert (nicht nur
  // ein bereits aktuelles Depot erneut geladen). Einziger Ort: depotLaden() ist die geteilte
  // Funktion hinter allen drei Öffnen-Wegen (Kommentar weiter unten).
  const _schemaVorMigration = (data && typeof data.schemaVersion === 'number') ? data.schemaVersion : null;
  /* A389: die Bereichs-Module VOR der Normalisierung anmelden, nicht danach. `depotNormalisieren`
     fährt `_bereicheVerwaisteRetten`; wären die angedockten Bereiche zu diesem Zeitpunkt noch
     unbekannt, räumte die Rettung ihre Werte in den Rettungsslot — bei jedem Öffnen, und die
     Bürgerin sähe einen leeren Bereich. Die Rettung selbst liest zusätzlich direkt aus dem
     Depot (s. dort), damit auch jeder ANDERE Aufrufer von `depotNormalisieren` richtig liegt. */
  try { _bereichsModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  /* Die Ab-Werk-Logikmodule NACH den Bereichen neu säen (17.09.2026, gemessen): die Saat beim
     Skript-Start läuft, bevor die Bereiche eines Produkts stehen, und fällt für ein Modul mit
     eigenem Bereich durch. Beim Anlegen holt `_alleModulRegisterAusDepotAnmelden` sie nach, beim
     Öffnen einer Datei tat das niemand — pro-de verlor nach dem Wiederöffnen seine Notfallmappe. */
  try { _abWerkLogikModule = _logikModulAbWerkSeed(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  try { _vorlagenFelderInBereichUebernehmen(data); } catch (e) { /* eine Übernahme darf das Laden nie brechen */ }
  try { _situationsModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen — U2-ADR-246 */ }
  try { if (!_istNeuereFassung(data)) _abWerkMitschriftFelderNachtragen(data); } catch (e) { /* Nachtragen darf das Laden nie brechen — POSTEN 54, s. dort */ }
  try { _ruhendeSituationenWecken(data); } catch (e) { /* Wecken darf das Laden nie brechen — RUHENDE SITUATIONEN, s. dort */ }
  try { _angehoerigenVorlagenAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen — U2-ADR-435 */ }
  try { _wizardsModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen — U2-ADR-250 */ }
  try { _ereignisAchseModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen — U2-ADR-251 */ }
  _ankerNeuereFassung = _istNeuereFassung(data) ? data.schemaVersion : null;   // Versionstor: eine neuere Datei wird nicht normalisiert
  _subNeuereFassung.clear(); _subMigrationFehler.clear();
  _ankerMigrationFehler = null; _migrationFehler = null;
  /* IMPORT A6: wirft die Migration, gilt wieder der Stand vor ihr, und das Depot ist nur lesend (s. _migrationVersuchen). */
  if (_ankerNeuereFassung == null) {
    _chipDepotKennung = aktuelleDepotUUID;   // Altbestand-Chips: Kennung je Depot (Stufe 104), s. _chipKennungenNachtragen
    const _mig = _migrationVersuchen(data, 'datei-oeffnen');
    /* V-06 (14.12.2026, Kryptogutachten v1070): nach einem Wurf ist der Stand davor eine JSON-Kopie, also neue Modul-Objekte ohne
       Markierung. Wie im Sub-Weg (subKontextBetreten) neu als „nicht gewählt“ markieren. Probe: tests/migrationswurf-module-nicht-gewaehlt.test.js. */
    if (!_mig.ok) { _ankerMigrationFehler = _mig; _depotModuleNichtGewaehltMarkieren(data); }
  }
  if (_ankerNeuereFassung == null && _ankerMigrationFehler == null) {
    // Wahl: gehobene Modul-Objekte sind neue Objekte — erneut gegen die Rezepte prüfen und markieren.
    try { _abWerkErsetztNamen = (await _alteAbWerkKopienErsetzen(data)).map((x) => x.name); } catch (e) { _abWerkErsetztNamen = []; }
    try { await _depotModuleBelegPruefen(data, false, belegOpts); } catch (e) { /* nicht prüfbar: ohne Beleg */ }
    try { await _depotModuleAbWerkPruefen(data, false, belegOpts); } catch (e) { /* nicht prüfbar: nicht ab Werk */ }
    _depotModuleNichtGewaehltMarkieren(data);
    try { _pdfMarkierungNachtragen(data, await _pdfNebenOriginalFinden(data)); } catch (e) { /* Nachtragen darf das Laden nie brechen */ }
  }
  if (_schemaVorMigration != null && typeof data.schemaVersion === 'number' && data.schemaVersion > _schemaVorMigration) {
    data._migrationHinweisNoetig = true;   // einmalig gezeigt, s. migrationsHinweisZeigen()
  }
  // U2-ADR-051: mitgereiste Template-Code-Listen in die Laufzeit-Registry heben (tpl_-Namensraum).
  try { _codeListenAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  // U2-ADR-121 Posten 8: mitgereiste Rechtsraum-Module in die Laufzeit-Registry heben.
  try { _rechtsraumModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  // U2-ADR-284: mitgereiste Stellensatz-Module in die Laufzeit-Registry heben, wörtlicher
  // Spiegel der Zeile darüber.
  try { _stellensatzModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  // U2-ADR-141: mitgereiste Textsatz-Module heben und die Beschriftungen neu auflösen. Genau
  // hier, in derselben Reihe wie Code-Listen und Rechtsraum-Module — ein Andockweg, der erst
  // beim Öffnen eines Depots greift, gehört an die Stelle, an der ein Depot geöffnet wird.
  try {
    /* U2-ADR-189 (01.09.2026): NICHT mehr auf "dieses Depot bringt eigene
       Module mit" gegated — die falsche Bedingung. Die richtige ist "die aktive Sprache
       könnte sich geändert haben", und die kennt dieser Aufruf nicht im Voraus. Beleg,
       dass ein Zähler-Gate hier nie nötig war: die zwei Zeilen direkt darunter
       (Schreibrichtung, Sprachkennung) liefen an genau dieser Stelle schon immer
       unbedingt — nur die Fill-Runde (SEKTOREN-Beschriftungen) hing am Zähler. Ohne den
       Fix blieb SEKTOREN auf dem Stand VOR dem Laden stehen, wann immer die aktive
       Sprache aus einem VOR-Depot-Modul oder einer vorherigen Sitzung kam und DIESES
       Depot selbst keine eigenen Textsatz-Module mitbrachte. */
    _TEXTSATZ_BELEGT.clear(); _TEXTSATZ_INTERN_VOLL.clear(); _TEXTSATZ_SIGNIERT_VOLL.clear();   // ein Depot-Wechsel oder ein neuer Widerruf darf kein altes Vertrauen mitschleppen
    await _textsatzModuleBelegPruefen(data, belegOpts);
    _textsatzModuleAusDepotAnmelden(data);
    // Der Sprachschalter vor dem Depot gilt für ein Depot ohne eigene Sprache, wenn dessen Registry sie voll trägt.
    if (!data.textsprache && _vorDepotSprache !== TEXTSATZ_SPRACHE_EINGEBAUT && textsatzVolleSprachen().indexOf(_vorDepotSprache) >= 0) data.textsprache = _vorDepotSprache;
    textsatzNeuAnwenden();
    /* Zug 2 (17.08.2026): die Schreibrichtung ist die eine Wirkung des Modul-Kopfes, die
       nicht ueber einen Text laeuft. Sie hier zu setzen und nicht beim Rendern ist Absicht —
       `dir` gehoert an das Wurzelelement, einmal, nicht an jede Sicht. */
    textsatzSchreibrichtungAnwenden();
    // Nachtrag 17.08.: dieselbe Stelle, dieselbe Begründung — die Sprachkennung
    // gehört ans Wurzelelement, einmal, nicht an jede Sicht.
    textsatzSprachkennungAnwenden();
  } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  // U2-ADR-142: mitgereiste Institutions-Arten heben — fuenfter Andockweg, dieselbe Reihe.
  try { _institutionsArtenAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  try { _blattformatModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  try { _bedingungskatalogModuleAusDepotAnmelden(data); } catch (e) { /* Registry-Aufbau darf das Laden nie brechen */ }
  /* RUHENDE BEREICHE, zweiter Aufbau — Code-Review 16.09.2026, B12. Die Ursache hat ZWEI Hälften,
     und nur beide zusammen erklären den Fehler (gemessen: Zähler an _sektorIndexNeuBauen und
     _ruhendeBereichIds, dazu die Browser-Spur des Code-Reviews `v515-pro-weckung-spur.json`):
       1. Der EINZIGE vorhandene Aufbau läuft oben in _bereichsModuleAusDepotAnmelden, also VOR
          depotNormalisieren. Eine Datei von vor dem Kennungs-Umbau trägt dort noch die alten
          Bereichs-Ids; _ruhendeBereichIds sucht die ersetzten unter ihren heutigen Namen und gibt
          darum leer zurück — der Aufruf ist da, er kann nur nichts erkennen.
       2. NACH der Migration (Stufe 81 schreibt die Kennungen um) kommt kein Aufruf mehr, weder
          Index noch Weckung.
     Folge in pro-de/pro-en: die Akte liegt vollständig in data.sektoren und ist unsichtbar.
     DARUM EIN ZWEITER AUFBAU UND KEIN VERSCHOBENER: Wer nur Hälfte 1 liest, verschöbe den frühen
     Aufruf nach hinten — und bräche damit jede Datei, die gar nicht migriert wird (sie braucht den
     frühen). Zwei Index-Neubauten sind billig, es ist ein reiner Index. */
  try { _sektorIndexNeuBauen(); } catch (e) { /* Index-Aufbau darf das Laden nie brechen */ }
  // Etappe 5: der geladene Stand trägt seine Klartext-Zeitmarke (Datei: Geschwisterfeld;
  // interner Stand: wird in depotAusIdbLaden aus dem Record überschrieben).
  _aktuellerStandGespeichertAm = (umschlag && typeof umschlag.gespeichert_am === 'string') ? umschlag.gespeichert_am : null;
  // v860: eine neue Datei trägt statt der Zeit die Marke — sie ist der erwartete Stand für die nächste Speicherung.
  _eigeneDateiMarken = [_dateiMarkeAus(umschlag)];
  await _internMarkeNachOeffnen(umschlag);   // hier, weil jeder Öffnungsweg hier durchgeht
  // U2-ADR-078 — Migrations-Nudge: trägt der geladene Umschlag noch den passwortlosen Alt-Cache
  // (`umschlagFelderFrueher` im Modul `altbestand-stufen`), wird das Depot als ungespeichert markiert, damit der NÄCHSTE Speichervorgang
  // einen sauberen Umschlag ohne Klartext-Geschwister schreibt. KEINE rückwirkende Tilgung: die App
  // säubert nur, was sie neu schreibt — Kopien/Backups/iOS-Exportduplikate am Ruheort erreicht sie
  // nicht (siehe ADR). Best-Effort-Anstoß, keine Garantie.
  try { if (umschlag && (_eigenerWert(_ALTBESTAND_STUFEN, 'umschlagFelderFrueher') || []).some((k) => _eigenerWert(umschlag, k))) markiereUngespeichert(1); } catch (_) {}
  // Einstiegsmarke NICHT hier gesetzt (Nachtrag 08.08.2026): depotLaden() ist die GETEILTE Funktion
  // hinter drei verschiedenen Wegen (Datei öffnen, interner Wiedereinstieg, Konflikt-Dialog „Aus
  // der Datei") — nur die Aufrufer wissen, welcher Weg es war. Jeder setzt seine eigene Marke.
  return obj;
}

// Neutraler Default-Dateiname `<Vorsatz aus dem Sprachmodul>-Vivodepot_<JJJJ-MM-TT>.vivodepot` — nur das Datum (kein Zeitstempel),
// damit wiederholtes Speichern in derselben Sitzung denselben Namen ergibt (kein Kopien-Wildwuchs). Das
// innere Format bleibt der verschlüsselte JSON-Umschlag; die Endung trägt die Bedeutung, nicht der MIME.
// Persistenz Stück 3 (U2-ADR-031): Datei-Speichern ohne Müll. Auf Chromium überschreibt ein gehaltenes
// FileSystemFileHandle dieselbe Datei in place; der gewählte Name wird gemerkt (auch für den Nicht-FSA-
// Pfad). BEIDES nur im RAM/Sitzung — NIE in IndexedDB persistiert (Entscheidung 1=A, keine Handle-Persistenz).
let _dateiHandle = null;   // FileSystemFileHandle | null
let _dateiName = null;     // gewählter Dateiname (Sitzung) | null
// Setzt die Sitzungs-Datei-Bindung zurück (neuer/anderer Depot-Kontext, Schließen).
function dateiBindungZuruecksetzen() { _dateiHandle = null; _dateiName = null; }

function depotDateiname(jetzt) {
  // Stück 3 (Produktentscheidung): NEUTRALER Default-Name — KEIN automatischer Vorname/Nachname. Eine
  // verschlüsselte Datei soll von außen nichts preisgeben (gleiche Linie wie der UUID-Ausschluss). Der
  // Name der Bürgerin landet nur im Titel, wenn SIE ihn beim Speichern selbst hineinschreibt.
  // Duck-typing statt instanceof: realm-sicher (Date aus der Test-Sandbox).
  const d = (jetzt && typeof jetzt.getDate === 'function' && !isNaN(jetzt)) ? jetzt : new Date();
  const datum = String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const vorsatz = _depotDateinameVorsatz();
  return (vorsatz ? vorsatz + '-' : '') + _dateiNamePraefix() + '_' + datum + '.vivodepot';
}
/* Der Vorsatz des Dateinamens („Mein“, „My“) kommt aus dem Sprachmodul des Produkts (strings:depotDateinameVorsatz.text), wie jede
   andere Beschriftung. Ohne Modul trägt der Name keinen Vorsatz; der Kern hält keinen Satz einer Sprache. Bereinigt wie die Marke: ein Modul setzt keinen Pfadtrenner in den Namen.
   Öffnen und Erkennen einer Datei hängen nicht am Namen. */
/* Das Wort eines Dateinamens („Gesundheit_IPS“, im englischen Produkt „Health_IPS“) kommt aus dem Sprachmodul des Produkts
   (strings:dateiname<Wort>.text), wie der Vorsatz unten. Der Kern übergibt den Schlüssel selbst ('dateinameGesundheitIPS'); so
   steht jeder Schlüssel wörtlich im Kern. Eine Dateibasis aus einem eigenen Modul oder ein Formatname ist kein Schlüssel: für sie
   gilt der Schlüssel aus der Basis ohne Trenner, und trägt das Modul ihn nicht, steht die Basis selbst im Namen.
   Der Name ist ASCII-gefaltet (ä → ae, ß → ss) und trägt '_' statt Leerzeichen: ein Modul schreibt das Wort als Wort
   („Patientenverfügung“, „Living Will“), der Dateiname bleibt wie bisher („Patientenverfuegung“, „Living_Will“).
   Bereinigt wie die Marke: ein Modul setzt keinen Pfadtrenner in den Namen. */
function _dateinameUmschrift(z) {
  const klein = z.toLowerCase(), um = _eigenerWert(_UMSCHRIFT, klein);
  return !um ? z : z === klein ? um : um.charAt(0).toUpperCase() + um.slice(1);
}
function _dateinameWort(kennung) {
  const k = String(kennung == null ? '' : kennung);
  const istSchluessel = /^dateiname[A-Za-z0-9]+$/.test(k);
  const schluessel = istSchluessel ? k : 'dateiname' + k.replace(/[^A-Za-z0-9]/g, '');
  const roh = (k && schluessel in STRINGS) ? STRINGS[schluessel] : null;
  const ersatz = istSchluessel ? k.slice('dateiname'.length) : k;
  const wert = (typeof roh === 'string' && !/^strings:/.test(roh) && roh.trim()) ? roh.trim() : ersatz;
  return Array.from(wert, _dateinameUmschrift).join('').replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
}
function _depotDateinameVorsatz() {
  const roh = STRINGS.depotDateinameVorsatz;
  const bereinigt = (typeof roh === 'string' && !/^strings:/.test(roh)) ? roh.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') : '';
  return bereinigt;
}

// Zug 2 (Auftrag „Speicherweg ohne Datei-Picker", 09.08.2026, S15) — auf dem Weg OHNE Picker
// überschreibt nichts: JEDES Sichern legt beim Browser eine NEUE Datei an (Zug 0 dieses Auftrags,
// Firefox: derselbe vorgeschlagene Name viermal in Folge). depotDateiname()s Tagesgenauigkeit
// unterscheidet dort nichts mehr, oft mehrmals am selben Tag — hier kommt der Zeitpunkt des
// tatsächlichen SCHREIBENS dazu (nicht der des Anlegens). `basisName` trägt ggf. schon ein Datum
// (Default ODER von der Bürgerin im Namensdialog übernommen/geändert, S12: EIN Namensschema) —
// das wird abgestreift, damit hier genau EIN frischer Zeitstempel steht, kein zweiter daneben.
// Grenze (Auftrag): depotDateiname() selbst bleibt unverändert (Picker-Weg, S12) — das ist kein
// Rückfall in zwei Schemata, sondern die Unterscheidung, die S12 gefehlt hat.
// Modul-Zustand für die Kollisions-Absicherung unten — dieselbe Art Sitzungs-Zustand wie
// `_dateiName` (zurückgesetzt gibt es hier nichts, ein neuer Stempel entwertet den alten von selbst).
let _letzterDateinameStempel = null;
let _dateinameStempelWiederholung = 0;
function _dateinameMitUhrzeit(basisName, jetzt) {
  const d = (jetzt && typeof jetzt.getDate === 'function' && !isNaN(jetzt)) ? jetzt : new Date();
  const datum = String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const uhrzeit = String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + String(d.getSeconds()).padStart(2, '0');
  let stempel = datum + '_' + uhrzeit;
  // Browser-Abnahme (Zug 7, 09.08.2026, real dreimal reproduziert): Anlegen + sofortiges Sichern
  // danach landen leicht in DERSELBEN Sekunde — Sekunden-Auflösung allein verschiebt die Kollision
  // nur, löst sie nicht. Ein Wiederholungs-Zähler garantiert Eindeutigkeit unabhängig von der
  // Uhr-Auflösung; er greift NUR im Kollisionsfall — der Regelfall bleibt Datum_Uhrzeit, ohne Zahl.
  if (stempel === _letzterDateinameStempel) {
    _dateinameStempelWiederholung += 1;
    stempel += '-' + (_dateinameStempelWiederholung + 1);
  } else {
    _letzterDateinameStempel = stempel;
    _dateinameStempelWiederholung = 0;
  }
  const stamm = String(basisName).replace(/\.vivodepot$/i, '').replace(/_\d{4}-\d{2}-\d{2}(_\d{4,6}(-\d+)?)?$/, '');
  return stamm + '_' + stempel + '.vivodepot';
}
