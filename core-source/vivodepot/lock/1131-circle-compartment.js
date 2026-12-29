/* ══ DAS FACH IN DER DATEI DER BÜRGERIN (Anhalt zu Posten 2, 21.08.2026) ══════════════
   Das Kriterium ist nicht „geplant gegen ungeplant", sondern: welche Datei liegt im
   entscheidenden Moment in der Hand? Liegt der Stick der Bürgerin da — in der Schublade, im
   Unfall —, dann muss das Fach IN DIESER Datei sein. Ein Ausschnitt, den sie vor drei Jahren
   verschickt hat, hilft niemandem, der ihren Stick hält.

   DAS PASSWORT WIRD AUCH HIER NICHT GESPEICHERT. Gespeichert wird `K`, der Fach-Schlüssel —
   Zufall, kein Passwort-Derivat —, und daneben `K`, verschlossen mit der Tür des Empfängers.
   Die Bürgerin braucht `K` bei jedem Speichern (die Umschläge werden neu gewickelt); der
   Empfänger braucht die Tür. Wer das Depot öffnet, kann alle Fächer lesen — das ist die
   Inhaberin, und sie könnte es ohnehin. */
async function empfaengerkreisFachEinrichten(kreis, passwort, ortHinweis, giltBis, vertretung) {
  if (!data) throw _keinDepotFehler();
  if (!aktuelleDepotSalt || !aktuelleDepotUUID) throw new Error('keine-offene-sitzung');
  const k = empfaengerkreisFinden(kreis && kreis.id);
  if (!k) throw new Error('empfaengerkreis-nicht-gefunden');
  // Das Fach-Passwort öffnet einen weiteren Schlüssel in DERSELBEN Datei wie das eigene Passwort; darum dieselbe
  // Untergrenze (08.10.2026), PW_MIN_EIGEN (seit 18.10.2026 ist EMPFAENGER_PW_MIN gleich hoch). Nur beim Einrichten — ein
  // bestehendes Fach öffnet weiter.
  if (typeof passwort !== 'string' || passwort.length < PW_MIN_EIGEN) {
    throw new Error('passwort-zu-kurz:' + PW_MIN_EIGEN);
  }
  if (pwWeitergabeFehler(passwort)) throw new Error(STRINGS.kreiseFehlerPwSchwach);   // K-05: nur „stark“ beim Setzen
  // „gilt bis“ (U2-ADR-452): vor jedem Schreiben geprüft, damit ein falsches Datum kein halbes Fach hinterlässt.
  // `undefined` lässt ein bestehendes Datum stehen, ein leerer String löscht es.
  const giltBisNeu = (giltBis === undefined) ? undefined : _fachGiltBisNormal(giltBis);
  const vertretungNeu = (vertretung === undefined) ? undefined : _fachVertretungNormal(vertretung);
  // § 1358 BGB: unter der Notvertretung nur der Bereich Gesundheit — geprüft, bevor etwas geschrieben wird.
  _kreisUmfangPruefen(k.bausteine, vertretungNeu === undefined ? k.vertretung : vertretungNeu);
  const depot = data, ortVorher = data.angehoerigen_passwort_ort;
  const zurueck = _kreisFachStandHalten(k);
  /* Die Kennung bleibt dem Kreis, auch wenn ein anderer entfernt wird. Sie geht in die AAD
     des Fach-Schlüssels; wanderte sie mit der Position, bräche nach jedem Entfernen die
     Bindung — und der Empfänger stünde ohne Tür da, ohne dass jemand es merkte. */
  if (!k.kennung) {
    let hoechste = 1;
    for (const e of empfaengerkreiseListe()) {
      const n = e && typeof e.kennung === 'string' ? parseInt(String(e.kennung).replace(/\D+/g, ''), 10) : 0;
      if (n > hoechste) hoechste = n;
    }
    k.kennung = ZERFALL_FACH_KENNUNG(hoechste + 1);
  }
  const kdfSalt = crypto.getRandomValues(new Uint8Array(16));
  const { roh } = await _fachSchluesselNeu();
  /* Der HKDF-Salt DIESER Tür wird hier festgehalten und reist mit dem Eintrag — s. den Kommentar
     bei `_fachTuerSchluessel`. Beim Einrichten ist er der aktuelle Depot-Salt; nach einem
     Passwortwechsel bleibt er, was er war, sonst stünde der Empfänger ohne Tür da. */
  /* Seit 04.11.2026 (U2-ADR-520 Nr. 3, HUELLE-AUFBAU-VERDECKEN) ein eigener Zufallswert in der Länge des Depot-Salts. War er der
     Depot-Salt, zeigte `tuerSalt == depotSalt` ohne Passwort, ob seit dem Einrichten das Passwort wechselte. Der Leser nimmt den
     festgehaltenen Wert, wie er ist; ältere Fächer behalten ihren. */
  const tuerSalt = crypto.getRandomValues(new Uint8Array(aktuelleDepotSalt.length));
  const tuer = await _fachTuerSchluessel(passwort, kdfSalt, tuerSalt, aktuelleDepotUUID);
  k.tuerSalt = bytesToBase64(tuerSalt);
  k.kdfSalt = bytesToBase64(kdfSalt);
  k.fachSchluessel = await VdCrypto.encryptDepot(bytesToBase64(roh), tuer,
    VdCrypto.aadEinheit(aktuelleDepotUUID, k.kennung));
  k.fachKeyRoh = bytesToBase64(roh);          // bleibt IM verschlüsselten Depot (EMPFAENGER_NIE)
  roh.fill(0);
  k.fachSeit = new Date().toISOString();
  k.fachDepotUUID = aktuelleDepotUUID;        // dieselbe UUID, die die AAD der Tür bindet (s. _FACH_MATERIAL_FELDER)
  if (giltBisNeu) k.giltBis = giltBisNeu; else if (giltBisNeu === null) delete k.giltBis;
  if (vertretungNeu) k.vertretung = vertretungNeu; else if (vertretungNeu === null) delete k.vertretung;
  /* F5 Zug 1 (21.08.2026): der Ort-Hinweis gehört an die Stelle, an der das Passwort gewählt
     wird — sonst wüsste die Bürgerin beim Schreiben nicht, wofür der Satz gilt. Er ist EIN
     Hinweis je Datei (s. `_ortHinweisFuerUmschlag`), kein Feld am einzelnen Fach; `undefined`
     lässt einen bestehenden Hinweis darum ausdrücklich stehen, ein leerer String löscht ihn.
     Dasselbe Feld, dieselbe Grenze wie im Vertrauenspersonen-Weg (200 Zeichen). */
  if (typeof ortHinweis === 'string') {
    data.angehoerigen_passwort_ort = ortHinweis.trim().slice(0, 200);
  }
  const ergebnis = await zugangsAenderungSpeichern(() => {
    zurueck();
    if (ortVorher === undefined) delete depot.angehoerigen_passwort_ort; else depot.angehoerigen_passwort_ort = ortVorher;
  });
  return ergebnis === 'nicht' ? null : k.kennung;   // null: das Fach steht nicht in der Datei und nicht im Depot
}

async function empfaengerkreisFachEntfernen(id) {
  const k = empfaengerkreisFinden(id);
  if (!k) return 'nicht';
  const zurueck = _kreisFachStandHalten(k);
  _kreisFachMaterialEntfernen(k);
  return zugangsAenderungSpeichern(zurueck);
}
// Hält das Fach-Material und die Angaben zum Fach fest; der Aufruf des Ergebnisses stellt genau diese Felder wieder her.
function _kreisFachStandHalten(k) {
  const felder = _circleAccessFields();
  const vorher = {};
  for (const f of felder) if (Object.prototype.hasOwnProperty.call(k, f)) vorher[f] = k[f];
  return () => { for (const f of felder) { if (Object.prototype.hasOwnProperty.call(vorher, f)) k[f] = vorher[f]; else delete k[f]; } };
}

/* „GILT BIS“ JE FACH (U2-ADR-452). Ein Fach kann ein Enddatum tragen — etwa das Ende einer befristeten
   Vollmacht (`advanceCare.provisionInstruments/timeLimitedUntilIfAgreed`, dasselbe Feld, das den Prüftermin
   speist) oder das gesetzliche Ende der Ehegattennotvertretung (§ 1358 Abs. 3 Nr. 4 BGB). Das Datum reist im
   Geheimteil des Fachs (`_zerfallGeheimKlartext`), verschlüsselt mit dem Fach-Schlüssel und durch GCM gegen
   Änderung geschützt; lesbar erst, wenn die Tür schon aufgeht. Nach dem Tag öffnet Vivodepot das Fach nicht
   mehr. DAS IST EIN BEDIENSCHUTZ, KEINE KRYPTOGRAPHISCHE SPERRE: wer die Datei und das Fachpasswort hat, hat
   den Schlüssel; eine veränderte App könnte das Datum übergehen. Der ehrliche Satz steht so in der Oberfläche.
   Der Tag selbst gilt noch (Vergleich der Kalendertage, lokal). */
function _fachGiltBisNormal(wert) {
  if (wert == null || wert === '') return null;
  const s = String(wert).trim();
  // Gültig ist ein Tag, den es gibt (kein 30.02.). Geprüft über die Teile, nicht über toISOString: das hier ist kein „heute“,
  // sondern die Frage, ob Jahr, Monat und Tag zusammen einen Kalendertag ergeben.
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = t ? new Date(Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3]))) : null;
  if (!d || d.getUTCFullYear() !== Number(t[1]) || d.getUTCMonth() !== Number(t[2]) - 1 || d.getUTCDate() !== Number(t[3])) {
    const e = new Error('gilt-bis-ungueltig'); e.code = 'gilt-bis-ungueltig'; throw e;
  }
  return s;
}
function _fachAbgelaufenText(e) {
  return String(vorDepotText('fachAbgelaufen') || '').replace('{datum}', datumKurz((e && e.giltBis) || ''));
}
/* Die Vertretungsgrundlage am Fach (U2-ADR-452): die Inhaberin sagt beim Einrichten, unter welchem Recht der Kreis
   für sie handelt (Vorsorgevollmacht, Gesundheitsvollmacht …). Sie reist wie „gilt bis“ im Geheimteil und wird in FHIR
   zur Rolle der RelatedPerson. Nur wählbare Grundlagen; ohne Angabe gibt es keine Rolle, keine geratene. */
function _fachVertretungNormal(wert) {
  if (wert == null || wert === '') return null;
  const def = _eigenerWert(REPRESENTATION_GROUNDS, String(wert));
  if (!def || !def.asGround) { const e = new Error('vertretung-ungueltig'); e.code = 'vertretung-ungueltig'; throw e; }
  return String(wert);
}
// Das Info-Zeichen an der Grundlage des Fachs: die Sperre, dann der Hilfetext, den eine Grundlage im Modul `representation-grounds` nennt (`hintKey`;
// U2-ADR-433, gehalten von [Notvertretung·Wächter]) — kein zweiter Satz, der auseinanderlaufen kann.
function kreiseFachVertretungHinweis() {
  const hints = Object.values(REPRESENTATION_GROUNDS).filter((g) => g.asGround && g.hintKey).map((g) => _textLesenOderRueckfall(g.hintKey, ''));
  return textFolge(STRINGS.kreiseFachVertretungHint, ...hints);
}
/* Vorschläge aus der Vorsorge: jede Vollmacht mit „befristet bis“, mit den Namen ihrer Bevollmächtigten.
   Ein Vorschlag, keine Zuordnung — welcher Kreis zu welcher Vollmacht gehört, weiß nur die Inhaberin. */
function empfaengerkreisGiltBisVorschlaege(d) {
  const quelle = d || data;
  const raus = [];
  for (const rec of _vorsorgeZeilen((quelle || {}).sektoren || {})) {
    let bis = null;
    try { bis = _fachGiltBisNormal(rec && rec[(REPRESENTATION_RULES.document || {}).until]); } catch (e) { bis = null; }
    if (!bis) continue;
    const personen = _representedBy(rec)
      .map((p) => personName(p, true)).filter(Boolean);
    raus.push({ giltBis: bis, personen });
  }
  return raus;
}

/* DAS FACH-MATERIAL GEHÖRT ZU DER DATEI, IN DER ES ENTSTAND (Befund FACH-IMPORT-MATERIAL-UEBERNOMMEN, 05.10.2026).
   Die Tür eines Fachs ist an die Depot-UUID gebunden (AAD von `fachSchluessel`). Ein Import trug das Material bisher in ein
   anderes Depot: dort öffnete das Fach nie, und ein K aus einer fremden Datei wurde still zum Schlüssel, unter dem dieses
   Depot die Einheiten des Fachs schrieb. Der Import entfernt das Material darum aus jedem Kreis (`importAnwenden`), der
   Kreis selbst bleibt. `fachDepotUUID` hält beim Einrichten die UUID fest, die die AAD der Tür bindet; ein Fach mit einer
   anderen UUID ist verwaist: es wird nicht mehr geschrieben und in der Zeile des Kreises so benannt (Tiefenverteidigung,
   die Marke liegt im verschlüsselten Depot). Fächer ohne Marke stammen aus der Zeit davor und gelten weiter. */
const _FACH_MATERIAL_FELDER = Object.freeze(['kdfSalt', 'tuerSalt', 'fachSchluessel', 'fachKeyRoh', 'fachSeit', 'fachDepotUUID']);
const _CIRCLE_ACCESS_DETAILS = Object.freeze(['kennung', 'giltBis', 'vertretung']);   // set with the access, they stay when it is removed
function _kreisFachMaterialEntfernen(k) {
  let hatte = false;
  if (!k || typeof k !== 'object') return hatte;
  for (const f of _FACH_MATERIAL_FELDER) if (Object.prototype.hasOwnProperty.call(k, f)) { delete k[f]; hatte = true; }
  return hatte;
}
function _kreisTraegtFachMaterial(kreis) {
  return !!(kreis && kreis.fachKeyRoh && kreis.fachSchluessel && kreis.kdfSalt && kreis.kennung);
}
/* `depotUUID`: die Datei, für die gefragt wird (der Schreibweg nennt sie). Ohne Angabe die geöffnete: im Sub-Depot dessen
   UUID, sonst die des Ankers. */
function empfaengerkreisFachVerwaist(kreis, depotUUID) {
  const ziel = depotUUID || aktiverSubKontext || aktuelleDepotUUID;
  return _kreisTraegtFachMaterial(kreis) && typeof kreis.fachDepotUUID === 'string' && !!ziel && kreis.fachDepotUUID !== ziel;
}
