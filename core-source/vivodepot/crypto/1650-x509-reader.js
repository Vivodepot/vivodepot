/* X509-LESER:BEGIN */
/* ══ X.509-LESER (Produktteil, nicht geschnitten) ═════════════════════════════════════════════════════════════════════
   Entscheidung 15.10.2026 „eigener Leser, kein pkijs", mit Fremdvektoren als Probe (Wycheproof, x509-limbo) und einer
   Gegenprobe mit openssl außerhalb des Kerns (tools/x509-gegenprobe.js). Proben: tests/x509-leser.test.js,
   tests/x509-limbo.test.js. Der Leser gehört in den Umfang der externen Krypto-Prüfung.
   Inhalt: ein strenger DER-Leser mit festen Grenzen, ein X.509-Leser für genau die Felder, die das Zertifikat einer Stelle
   braucht, die Kettenprüfung gegen eine übergebene Ankerliste, die Bindung client_id ↔ Blatt und die ECDSA-Prüfung.
   Grundsätze (fail-closed): was der Leser nicht versteht, weist er ab. Vertrauen kommt allein aus der Ankerliste, nie aus
   der Anwesenheit eines Zertifikats in x5c. crypto.subtle rechnet eine Signatur nur in _x509EcdsaPruefen nach (genau eine
   Stelle); Schlüssel sind öffentlich und nicht herausholbar.
   GRENZEN (fest, vor jedem Lauf gewählt):
     _DER_HOECHSTENS_BYTES 16384  ein Zertifikat bzw. eine DER-Eingabe; übliche Zertifikate liegen unter 2 KiB. Jede Länge
                                  darüber ist „der-laenge-zu-gross", jede Eingabe darüber „der-zu-gross" — vor dem Lesen.
     Längenfeld höchstens 2 Bytes (Langform 0x81/0x82); 0x83 und mehr ist „der-laenge-zu-gross".
     _DER_HOECHSTENS_TIEFE 10     Verschachtelung konstruierter Elemente; ein Zertifikat braucht 6 (Zertifikat > TBS > [3] >
                                  Erweiterungen > Erweiterung > Wert bzw. TBS > Name > RDN > Attribut > Wert). Darüber
                                  „der-zu-tief". Der Gang ist iterativ, jedes Element kostet mindestens 2 Bytes: höchstens
                                  8192 Elemente je Eingabe, keine Rekursion, nichts kann hängen.
   NAMEN werden byteweise verglichen (Aussteller des Kinds = Inhaber der CA, als ganzes DER). RFC 5280 §7.1 erlaubt mehr
   (Groß/Klein, Leerraum, PrintableString gegen UTF8String); diese Gleichheit wird hier bewusst NICHT hergestellt: ein Name,
   der nur nach RFC 5280 gleich ist, findet seinen Aussteller nicht („zertifikat-unbekannt"). Probe in tests/x509-leser.test.js.
   NICHT PRÜFBAR, darum abgewiesen („nicht-pruefbar"): nameConstraints, policyConstraints, policyMappings, inhibitAnyPolicy und
   eine kritische certificatePolicies, jede unbekannte kritische Erweiterung. Die Teilmenge: basicConstraints, keyUsage,
   subjectAltName (dNSName), extendedKeyUsage, certificatePolicies (nicht kritisch; nur die OIDs).
   BLATT: keyUsage muss stehen und digitalSignature ODER nonRepudiation tragen (fehlt keyUsage, ist das abgewiesen — RFC 5280
   ließe dann jeden Zweck zu, das ist zu weit für das Zertifikat einer Stelle; Wort vom 15.10.2026). extendedKeyUsage darf
   fehlen; steht sie, muss sie eine OID aus _X509_EKU_ERLAUBT tragen, sonst „eku-fremd" (vorläufig, s. dort).
   CA und Anker (jedes Zertifikat, das ein anderes ausstellt): CA:TRUE und keyCertSign, streng; ein leerer Inhaber-Name ist
   „name-leer"; eine EKU an einer Zwischen-CA, wenn sie steht, aus derselben Menge wie am Blatt, sonst „eku-fremd"; ein Anker
   mit irgendeiner EKU ist „anker-eku" (vorläufig abgewiesen, Lesung offen 15.10.). Eine kritische EKU ist „eku-kritisch"
   (EN 319 412-2 V2.5.1 §4.3.10), eine Seriennummer über 20 Oktette „seriennummer-zu-lang" (RFC 5280 §4.1.2.2).
   ZWEI EINGÄNGE: _x509KettePruefen ist die Pfadprüfung mit den Regeln für Blatt und CA (so misst sie x509-limbo, dessen Blätter
   keine Richtlinie tragen). _x509StellePruefen ist der Eingang für das Zertifikat einer Stelle: dieselbe Prüfung und dazu am Blatt
   Pflicht certificatePolicies („policy-fehlt"). Ein Produktaufruf nimmt _x509StellePruefen. */

const _DER_HOECHSTENS_BYTES = 16384;
const _DER_HOECHSTENS_TIEFE = 10;

/* Ein DER-Element (Tag, Länge, Inhalt) ab `pos`, höchstens bis `grenze` (Vorgabe: Pufferende). Abgelehnt mit einem
   Grund-Code: unbestimmte Länge (0x80), eine Länge über das Ende hinaus, eine nicht minimale Länge (Langform, wo die
   Kurzform reicht, oder führende 0x00-Bytes), eine Länge über der Grenze und die Hochtag-Form (Tag & 0x1f === 0x1f). */
function _derLesen(bytes, pos, grenze) {
  if (!(bytes instanceof Uint8Array)) throw new Error('der-keine-bytes');
  if (bytes.length > _DER_HOECHSTENS_BYTES) throw new Error('der-zu-gross');
  const ende0 = grenze === undefined ? bytes.length : grenze;
  if (!Number.isInteger(pos) || pos < 0 || pos + 2 > ende0) throw new Error('der-zu-kurz');
  const tag = bytes[pos];
  if ((tag & 0x1f) === 0x1f) throw new Error('der-fremder-tag');
  const l0 = bytes[pos + 1];
  let laenge, kopfLaenge;
  if (l0 < 0x80) { laenge = l0; kopfLaenge = 2; }
  else if (l0 === 0x80) throw new Error('der-unbestimmte-laenge');
  else {
    const n = l0 & 0x7f;
    if (n > 2) throw new Error('der-laenge-zu-gross');
    if (pos + 2 + n > ende0) throw new Error('der-laenge-hinter-ende');
    if (bytes[pos + 2] === 0) throw new Error('der-laenge-nicht-minimal');
    laenge = 0;
    for (let i = 0; i < n; i++) laenge = laenge * 256 + bytes[pos + 2 + i];
    if (laenge < 0x80) throw new Error('der-laenge-nicht-minimal');
    if (laenge > _DER_HOECHSTENS_BYTES) throw new Error('der-laenge-zu-gross');
    kopfLaenge = 2 + n;
  }
  const inhaltStart = pos + kopfLaenge, ende = inhaltStart + laenge;
  if (ende > ende0) throw new Error('der-laenge-hinter-ende');
  return { tag, kopfLaenge, laenge, inhaltStart, ende };
}
// Genau ein Element, das den ganzen Puffer füllt — Bytes dahinter sind „Restbytes".
function _derGanz(bytes) {
  const el = _derLesen(bytes, 0);
  if (el.ende !== bytes.length) throw new Error('der-restbytes');
  return el;
}
function _derKinder(bytes, el) {
  const kinder = [];
  for (let p = el.inhaltStart; p < el.ende;) { const k = _derLesen(bytes, p, el.ende); kinder.push(k); p = k.ende; }
  return kinder;
}
/* Der ganze Baum einmal, iterativ: jedes konstruierte Element (Bit 0x20) wird zerlegt, bis zur Tiefengrenze. Danach ist
   jede Länge im Zertifikat geprüft — auch in Teilen, die der Leser sonst nur roh weitergibt (Namen). */
function _derStrukturPruefen(bytes) {
  const wurzel = _derGanz(bytes);
  const stapel = [[wurzel, 1]];
  while (stapel.length) {
    const [el, tiefe] = stapel.pop();
    if (tiefe > _DER_HOECHSTENS_TIEFE) throw new Error('der-zu-tief');
    if (el.tag & 0x20) for (const k of _derKinder(bytes, el)) stapel.push([k, tiefe + 1]);
  }
  return wurzel;
}
function _derErwarte(el, tag) { if (!el || el.tag !== tag) throw new Error('der-tag-unerwartet'); return el; }
// Das ganze Element samt Kopf, als Kopie — Namen werden byteweise verglichen, nicht gedeutet.
function _derRoh(bytes, el) { return bytes.slice(el.inhaltStart - el.kopfLaenge, el.ende); }
function _derBytesGleich(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function _derOid(bytes, el) {
  _derErwarte(el, 0x06);
  if (el.laenge === 0) throw new Error('der-oid-leer');
  const teile = [];
  let wert = 0, neu = true;
  for (let i = el.inhaltStart; i < el.ende; i++) {
    const b = bytes[i];
    if (neu && b === 0x80) throw new Error('der-oid-nicht-minimal');
    wert = wert * 128 + (b & 0x7f);
    if (wert > 0xffffffff) throw new Error('der-oid-zu-gross');
    neu = !(b & 0x80);
    if (neu) { teile.push(wert); wert = 0; }
  }
  if (!neu) throw new Error('der-oid-abgeschnitten');
  const erstes = teile[0] < 40 ? [0, teile[0]] : teile[0] < 80 ? [1, teile[0] - 40] : [2, teile[0] - 80];
  return erstes.concat(teile.slice(1)).join('.');
}
// Eine kleine nicht negative INTEGER (Version, pathLen), minimal kodiert.
function _derKleineZahl(bytes, el) {
  _derErwarte(el, 0x02);
  if (el.laenge < 1 || el.laenge > 4) throw new Error('der-zahl-form');
  const a = el.inhaltStart;
  if (bytes[a] & 0x80) throw new Error('der-zahl-negativ');
  if (el.laenge > 1 && bytes[a] === 0 && !(bytes[a + 1] & 0x80)) throw new Error('der-zahl-nicht-minimal');
  let z = 0;
  for (let i = a; i < el.ende; i++) z = z * 256 + bytes[i];
  return z;
}
// BOOLEAN in DER: genau ein Byte, 0x00 oder 0xff.
function _derWahr(bytes, el) {
  _derErwarte(el, 0x01);
  if (el.laenge !== 1 || (bytes[el.inhaltStart] !== 0x00 && bytes[el.inhaltStart] !== 0xff)) throw new Error('der-bool-form');
  return bytes[el.inhaltStart] === 0xff;
}
// BIT STRING: das erste Inhaltsbyte zählt die ungenutzten Bits; für Signatur und Schlüssel muss es 0 sein.
function _derBitsGanz(bytes, el) {
  _derErwarte(el, 0x03);
  if (el.laenge < 2 || bytes[el.inhaltStart] !== 0) throw new Error('der-bitstring-form');
  return bytes.slice(el.inhaltStart + 1, el.ende);
}
/* UTCTime (YYMMDDHHMMSSZ, 1950–2049) und GeneralizedTime (YYYYMMDDHHMMSSZ, ab 2050), wie RFC 5280 §4.1.2.5 sie
   vorschreibt: immer mit Sekunden, immer „Z", keine Bruchteile. Rückgabe: Millisekunden seit 1970. */
function _derZeit(bytes, el) {
  let text = '';
  for (let i = el.inhaltStart; i < el.ende; i++) text += String.fromCharCode(bytes[i]);
  let m, jahr;
  if (el.tag === 0x17) {
    m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text);
    if (!m) throw new Error('x509-zeit-form');
    jahr = Number(m[1]); jahr += jahr < 50 ? 2000 : 1900;
  } else if (el.tag === 0x18) {
    m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text);
    if (!m) throw new Error('x509-zeit-form');
    jahr = Number(m[1]);
    if (jahr < 2050) throw new Error('x509-zeit-form');
  } else throw new Error('x509-zeit-form');
  const [mo, ta, st, mi, se] = [m[2], m[3], m[4], m[5], m[6]].map(Number);
  const ms = Date.UTC(jahr, mo - 1, ta, st, mi, se);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== jahr || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== ta || d.getUTCHours() !== st
      || d.getUTCMinutes() !== mi || d.getUTCSeconds() !== se) throw new Error('x509-zeit-form');
  return ms;
}

/* Die Tabellen des Lesers (Signaturverfahren, Kurven, nicht prüfbare Erweiterungen, erlaubte Zwecke, Richtlinien, Basispunkte) stehen im
   Format-Modul (Tabelle format-angaben, `x509`), das der Bau ab Werk einsetzt; ein Depot kann sie nicht ändern. Fail-closed: Fehlt eine
   Tabelle oder ist sie leer, sind ALLE leer. Ohne Signaturverfahren und Kurven weist der Leser dann jedes Zertifikat ab. */
const _X509_TABELLEN = _x509TabellenLesen(formatAngaben('x509'));
function _x509TabellenLesen(roh) {
  const listen = ['ekuErlaubt', 'etsiRichtlinien'], namen = ['signaturen', 'kurven', 'nichtPruefbar', 'kurvenProbe'].concat(listen);
  const ganz = namen.every((n) => !!roh[n] && typeof roh[n] === 'object' && Array.isArray(roh[n]) === listen.includes(n) && Object.keys(roh[n]).length > 0);
  const aus = {};
  for (const n of namen) aus[n] = Object.freeze(ganz ? roh[n] : (listen.includes(n) ? [] : {}));
  if (ganz) Object.values(aus.signaturen).forEach(Object.freeze);
  return Object.freeze(aus);
}
const _X509_SIGNATUR_ALGS = _X509_TABELLEN.signaturen;
const _X509_KURVEN_OID = _X509_TABELLEN.kurven;
// Bytes je Koordinate bzw. je Hälfte von r‖s.
const _X509_KURVEN_BYTES = Object.freeze({ 'P-256': 32, 'P-384': 48, 'P-521': 66 });
// Erweiterungen, deren Inhalt eine Prüfung verlangt, die dieser Leser nicht leistet — stehen sie da, ist das Zertifikat
// nicht prüfbar, kritisch oder nicht (2.5.29.30 nameConstraints, .36 policyConstraints, .33 policyMappings, .54 inhibitAnyPolicy).
const _X509_NICHT_PRUEFBAR = _X509_TABELLEN.nichtPruefbar;
/* extendedKeyUsage am Blatt — zur Entscheidung vorgelegt 15.10.2026, vorläufig: Zugangszertifikate der EU müssen keine EKU
   tragen (das Zertifikat des Referenz-Verifiers trägt keine), darum gilt eine fehlende EKU als angenommen. Steht eine EKU,
   muss sie eine dieser OIDs tragen: serverAuth, clientAuth, ISO/IEC 18013-5 Reader Authentication, anyExtendedKeyUsage.
   Dieselbe Menge gilt für eine EKU an einer CA. Ändert die Entscheidung das, ändert sich diese eine Zeile. */
const _X509_EKU_ERLAUBT = _X509_TABELLEN.ekuErlaubt;
/* Richtlinien der ETSI für Zugangszertifikate (ETSI TS 119 411-8): nur erkannt und am Blatt als etsiRichtlinien zurückgegeben,
   zur Anzeige. Verlangt wird irgendeine certificatePolicies, keine bestimmte OID. */
const _X509_ETSI_RICHTLINIEN = _X509_TABELLEN.etsiRichtlinien;

// AlgorithmIdentifier der Signatur: nur die OID, ohne Parameter (RFC 5758 §3.2, RFC 8410 §3).
function _x509AlgLesen(bytes, el) {
  _derErwarte(el, 0x30);
  const k = _derKinder(bytes, el);
  if (k.length !== 1) throw new Error('x509-alg-parameter');
  const oid = _derOid(bytes, k[0]);
  if (!Object.prototype.hasOwnProperty.call(_X509_SIGNATUR_ALGS, oid)) throw new Error('x509-alg-unbekannt');
  return Object.assign({ oid }, _X509_SIGNATUR_ALGS[oid]);
}
// SubjectPublicKeyInfo: id-ecPublicKey mit benannter Kurve (Punkt unkomprimiert) oder Ed25519 (32 Bytes).
function _x509SpkiLesen(bytes, el) {
  _derErwarte(el, 0x30);
  const k = _derKinder(bytes, el);
  if (k.length !== 2) throw new Error('x509-schluessel-form');
  const alg = _derKinder(bytes, _derErwarte(k[0], 0x30));
  const punkt = _derBitsGanz(bytes, k[1]);
  const algOid = alg.length ? _derOid(bytes, alg[0]) : '';
  if (algOid === '1.2.840.10045.2.1' && alg.length === 2) {
    const kurveOid = _derOid(bytes, alg[1]);
    if (!Object.prototype.hasOwnProperty.call(_X509_KURVEN_OID, kurveOid)) throw new Error('x509-kurve-unbekannt');
    const kurve = _X509_KURVEN_OID[kurveOid];
    if (punkt.length !== 1 + 2 * _X509_KURVEN_BYTES[kurve] || punkt[0] !== 0x04) throw new Error('x509-schluessel-form');
    return { spki: _derRoh(bytes, el), kurve, kurveOid };
  }
  if (algOid === '1.3.101.112' && alg.length === 1) {
    if (punkt.length !== 32) throw new Error('x509-schluessel-form');
    return { spki: _derRoh(bytes, el), kurve: 'Ed25519', kurveOid: algOid };
  }
  throw new Error('x509-schluessel-unbekannt');
}
/* Die Erweiterungen, die der Leser versteht: basicConstraints, keyUsage, subjectAltName, extendedKeyUsage, certificatePolicies
   (nicht kritisch, nur die policyIdentifier). Die aus _X509_NICHT_PRUEFBAR weisen ab; eine kritische certificatePolicies ebenso;
   jede andere darf nur stehen, wenn sie nicht kritisch ist (RFC 5280 §4.2: eine unbekannte kritische Erweiterung heißt ablehnen). */
function _x509ErweiterungenLesen(bytes, el, z) {
  const folge = _derKinder(bytes, el);
  if (folge.length !== 1) throw new Error('x509-form');
  const liste = _derKinder(bytes, _derErwarte(folge[0], 0x30));
  if (!liste.length) throw new Error('x509-form');
  const gesehen = new Set();
  for (const erw of liste) {
    const t = _derKinder(bytes, _derErwarte(erw, 0x30));
    if (t.length < 2 || t.length > 3) throw new Error('x509-form');
    const oid = _derOid(bytes, t[0]);
    if (gesehen.has(oid)) throw new Error('x509-erweiterung-doppelt');
    gesehen.add(oid);
    let kritisch = false;
    if (t.length === 3) {
      kritisch = _derWahr(bytes, t[1]);
      if (!kritisch) throw new Error('x509-vorgabe-kodiert');   // DEFAULT FALSE steht in DER nie da
    }
    const huelle = _derErwarte(t[t.length - 1], 0x04);
    const wert = bytes.slice(huelle.inhaltStart, huelle.ende);
    // Jeder extnValue ist selbst striktes DER: genau ein vollständiges Element, keine Restbytes, in den Grenzen — auch bei einer
    // Erweiterung, die der Leser sonst überliest (RFC 5280 §4.1, X.690 DER).
    try { _derStrukturPruefen(wert); } catch (_) { throw new Error('erweiterung-form'); }
    if (Object.prototype.hasOwnProperty.call(_X509_NICHT_PRUEFBAR, oid)) throw new Error(_X509_NICHT_PRUEFBAR[oid]);
    if (oid === '2.5.29.19') {
      const bc = _derStrukturPruefen(wert); _derErwarte(bc, 0x30);
      const k = _derKinder(wert, bc);
      let i = 0;
      z.bcKritisch = kritisch;
      if (k[i] && k[i].tag === 0x01) { z.ca = _derWahr(wert, k[i]); if (!z.ca) throw new Error('x509-vorgabe-kodiert'); i++; }
      if (k[i]) { if (!z.ca) throw new Error('x509-form'); z.pfadLaenge = _derKleineZahl(wert, k[i]); i++; }
      if (i !== k.length) throw new Error('x509-form');
    } else if (oid === '2.5.29.15') {
      const ku = _derGanz(wert); _derErwarte(ku, 0x03);
      if (ku.laenge < 1 || wert[ku.inhaltStart] > 7) throw new Error('x509-form');
      const b1 = ku.laenge >= 2 ? wert[ku.inhaltStart + 1] : 0;
      z.keyUsage = true;
      z.digitalSignature = !!(b1 & 0x80);
      z.nonRepudiation = !!(b1 & 0x40);
      z.keyCertSign = !!(b1 & 0x04);
    } else if (oid === '2.5.29.17') {
      const san = _derStrukturPruefen(wert); _derErwarte(san, 0x30);
      const namen = _derKinder(wert, san);
      if (!namen.length) throw new Error('x509-san-form');
      z.sanKritisch = kritisch;
      for (const n of namen) {
        if (n.tag !== 0x82) continue;
        let name = '';
        for (let i = n.inhaltStart; i < n.ende; i++) {
          if (wert[i] > 0x7e || wert[i] < 0x21) throw new Error('x509-san-form');
          name += String.fromCharCode(wert[i]);
        }
        z.dnsNamen.push(name);
      }
    } else if (oid === '2.5.29.37') {
      // EN 319 412-2 V2.5.1 §4.3.10: extendedKeyUsage „shall not be marked critical".
      if (kritisch) throw new Error('eku-kritisch');
      const eku = _derStrukturPruefen(wert); _derErwarte(eku, 0x30);
      const oids = _derKinder(wert, eku).map((k) => _derOid(wert, k));
      if (!oids.length) throw new Error('x509-eku-form');
      z.eku = oids;
    } else if (oid === '2.5.29.32') {
      if (kritisch) throw new Error('x509-richtlinie');
      const cp = _derStrukturPruefen(wert); _derErwarte(cp, 0x30);
      const infos = _derKinder(wert, cp);
      if (!infos.length) throw new Error('x509-richtlinie-form');
      z.richtlinien = infos.map((pi) => {
        const t = _derKinder(wert, _derErwarte(pi, 0x30));
        if (t.length < 1 || t.length > 2) throw new Error('x509-richtlinie-form');
        return _derOid(wert, t[0]);
      });
    } else if (kritisch) throw new Error('x509-kritisch-unbekannt');
  }
}
/* X.509 v3 — nur die Felder, die das Zertifikat einer Stelle braucht. Namen bleiben roh (DER), verglichen wird byteweise.
   `roh` ist das ganze Zertifikat (für x509_hash). */
function _x509Lesen(derBytes) {
  const b = derBytes instanceof Uint8Array ? derBytes : new Uint8Array(derBytes);
  if (b.length > _DER_HOECHSTENS_BYTES) throw new Error('der-zu-gross');
  const zert = _derErwarte(_derStrukturPruefen(b), 0x30);
  const oben = _derKinder(b, zert);
  if (oben.length !== 3) throw new Error('x509-form');
  const [tbs, sigAlg, sigWert] = oben;
  _derErwarte(tbs, 0x30);
  const signaturAlgorithmus = _x509AlgLesen(b, sigAlg);
  const signaturWert = _derBitsGanz(b, sigWert);
  const t = _derKinder(b, tbs);
  // version [0] EXPLICIT — nur v3 (Wert 2).
  if (!t[0] || t[0].tag !== 0xa0) throw new Error('x509-nicht-v3');
  const v = _derKinder(b, t[0]);
  if (v.length !== 1 || _derKleineZahl(b, v[0]) !== 2) throw new Error('x509-nicht-v3');
  // serialNumber: höchstens 20 Oktette (RFC 5280 §4.1.2.2), gezählt ohne das Vorzeichen-Nullbyte. 0 wird angenommen (bewusst).
  const seriell = _derErwarte(t[1], 0x02);
  if (seriell.laenge < 1) throw new Error('x509-form');
  if (seriell.laenge - (seriell.laenge > 1 && b[seriell.inhaltStart] === 0 ? 1 : 0) > 20) throw new Error('seriennummer-zu-lang');
  // Der Algorithmus innen muss dem außen gleichen (RFC 5280 §4.1.1.2), byteweise.
  if (!t[2] || !_derBytesGleich(_derRoh(b, t[2]), _derRoh(b, sigAlg))) throw new Error('x509-alg-ungleich');
  const aussteller = _derRoh(b, _derErwarte(t[3], 0x30));
  const gueltig = _derKinder(b, _derErwarte(t[4], 0x30));
  if (gueltig.length !== 2) throw new Error('x509-form');
  const inhaber = _derRoh(b, _derErwarte(t[5], 0x30));
  const schluessel = _x509SpkiLesen(b, t[6]);
  const z = {
    roh: b.slice(), tbs: _derRoh(b, tbs), signaturAlgorithmus, signaturWert, aussteller, inhaber,
    nichtVor: _derZeit(b, gueltig[0]), nichtNach: _derZeit(b, gueltig[1]),
    spki: schluessel.spki, kurve: schluessel.kurve, kurveOid: schluessel.kurveOid,
    ca: false, bcKritisch: false, sanKritisch: false, pfadLaenge: null, keyUsage: false, keyCertSign: false, digitalSignature: false, nonRepudiation: false,
    dnsNamen: [], eku: null, richtlinien: null, etsiRichtlinien: [],
  };
  // issuerUniqueID/subjectUniqueID ([1]/[2]) gibt es hier nicht; nach [3] steht nichts mehr.
  if (t.length > 8) throw new Error('x509-form');
  if (t.length === 8) _x509ErweiterungenLesen(b, _derErwarte(t[7], 0xa3), z);
  // RFC 5280 §4.1.2.6/§4.2.1.6: ein leerer Inhaber verlangt einen subjectAltName, als kritisch markiert.
  if (inhaber.length === 2 && !z.sanKritisch) throw new Error('san-bei-leerem-subject');
  // RFC 5280 §4.2.1.9: in einer CA ist basicConstraints kritisch — für Zwischen-CAs und Anker.
  if (z.ca && !z.bcKritisch) throw new Error('ca-bc-nicht-kritisch');
  // RFC 5280 §4.2.1.3: keyCertSign nur mit basicConstraints cA=TRUE.
  if (z.keyCertSign && !z.ca) throw new Error('keycertsign-ohne-ca');
  if (z.richtlinien) z.etsiRichtlinien = z.richtlinien.filter((o) => _X509_ETSI_RICHTLINIEN.includes(o));
  return z;
}

/* DER-ECDSA-Sig-Value (SEQUENCE { r INTEGER, s INTEGER }) → r‖s fester Länge je Kurve (32/48/66 Bytes je Hälfte), wie
   WebCrypto und JOSE ihn erwarten. Abgelehnt: falsche Zahl von Elementen, negative, zu große oder nicht minimal
   kodierte INTEGER, jede DER-Abweichung, die der Leser darunter findet. */
function _ecdsaDerZuRs(sigDer, kurve) {
  if (!Object.prototype.hasOwnProperty.call(_X509_KURVEN_BYTES, kurve)) throw new Error('ecdsa-kurve-unbekannt');
  const n = _X509_KURVEN_BYTES[kurve];
  const b = sigDer instanceof Uint8Array ? sigDer : new Uint8Array(sigDer);
  const folge = _derGanz(b);
  if (folge.tag !== 0x30) throw new Error('ecdsa-keine-folge');
  const zahlen = _derKinder(b, folge);
  if (zahlen.length !== 2) throw new Error('ecdsa-zwei-zahlen');
  const rs = new Uint8Array(2 * n);
  zahlen.forEach((el, k) => {
    if (el.tag !== 0x02) throw new Error('ecdsa-keine-zahl');
    let a = el.inhaltStart;
    if (el.ende === a) throw new Error('ecdsa-zahl-leer');
    if (b[a] & 0x80) throw new Error('ecdsa-zahl-negativ');
    if (b[a] === 0 && el.ende - a > 1) {
      if (!(b[a + 1] & 0x80)) throw new Error('ecdsa-zahl-nicht-minimal');
      a++;
    }
    if (el.ende - a > n) throw new Error('ecdsa-zahl-zu-gross');
    rs.set(b.subarray(a, el.ende), k * n + n - (el.ende - a));
  });
  return rs;
}

/* P-384 und P-521 nur nach Messung je Engine. Gemessen ist bisher keine WebKit-Fassung (Safari, jeder Browser unter iOS):
   dort weist der Leser beide Kurven sichtbar ab („kurve-nicht-gemessen"), bis die Messung hier eingetragen ist. Erkannt wird
   WebKit an einer Fähigkeit, nicht am Namen (_webkitEngine, kein UA-Muster, U2-ADR-097 §12). Überall sonst entscheidet eine
   Fähigkeitsprobe: importKey des Basispunkts G der Kurve (SEC 2, als SPKI; öffentlich, kein Schlüssel von irgendwem). Scheitert
   sie, „kurve-nicht-unterstuetzt". P-256 gilt überall (Bestand: der JWS-Block prüft ES256 seit v865 in allen Engines). */
const _X509_KURVEN_WEBKIT_GEMESSEN = Object.freeze({ 'P-384': false, 'P-521': false });
const _X509_KURVEN_PROBE_SPKI = _X509_TABELLEN.kurvenProbe;
const _x509KurvenFaehig = new Map();
// null, wenn die Kurve hier geprüft werden darf; sonst der Grund-Code.
async function _x509KurvePruefen(kurve) {
  if (kurve === 'P-256') return null;
  if (!Object.prototype.hasOwnProperty.call(_X509_KURVEN_PROBE_SPKI, kurve)) return 'kurve-nicht-unterstuetzt';
  if (_webkitEngine() && !_X509_KURVEN_WEBKIT_GEMESSEN[kurve]) return 'kurve-nicht-gemessen';
  if (!_x509KurvenFaehig.has(kurve)) {
    const hex = _X509_KURVEN_PROBE_SPKI[kurve];
    const spki = new Uint8Array(hex.length / 2);
    for (let i = 0; i < spki.length; i++) spki[i] = parseInt(hex.substr(2 * i, 2), 16);
    let ok = false;
    try { await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: kurve }, false, ['verify']); ok = true; } catch (_) { ok = false; }
    _x509KurvenFaehig.set(kurve, ok);
  }
  return _x509KurvenFaehig.get(kurve) ? null : 'kurve-nicht-unterstuetzt';
}

/* Die einzige Stelle des Kerns außerhalb des JWS-Blocks, die WebCrypto eine ECDSA-Signatur nachrechnen lässt: öffentlicher
   Schlüssel aus SPKI, nicht herausholbar. Eine Kurve ohne Freigabe (s. _x509KurvePruefen) wirft ihren Grund-Code. */
async function _x509EcdsaPruefen(spkiDer, kurve, hash, daten, rs) {
  const kurveGrund = await _x509KurvePruefen(kurve);
  if (kurveGrund) throw new Error(kurveGrund);
  const schluessel = await crypto.subtle.importKey('spki', spkiDer, { name: 'ECDSA', namedCurve: kurve }, false, ['verify']);
  return crypto.subtle.verify({ name: 'ECDSA', hash }, schluessel, rs, daten);
}

// x5c ist base64 (nicht base64url), RFC 7515 §4.1.6 — streng gelesen, die Größe vor dem Dekodieren begrenzt.
function _x5cB64Bytes(text) {
  if (typeof text !== 'string' || !text.length || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) throw new Error('x5c-form');
  if (text.length > Math.ceil(_DER_HOECHSTENS_BYTES / 3) * 4) throw new Error('der-zu-gross');
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
function _x509Zeitpunkt(jetzt) {
  const ms = jetzt instanceof Date ? jetzt.getTime() : jetzt === undefined ? Date.now() : new Date(jetzt).getTime();
  if (!Number.isFinite(ms)) throw new Error('jetzt-form');
  return ms;
}
const _X509_KETTE_HOECHSTENS = 3;   // Blatt + höchstens zwei Zwischen-CAs, der Anker zählt nicht mit
// Lesefehler, die nicht an der Form liegen, sondern an einer Prüfung, die der Leser nicht leistet.
const _X509_GRUND_NICHT_PRUEFBAR = Object.freeze(['x509-kritisch-unbekannt', 'x509-namensbeschraenkung', 'x509-richtlinie']);
// Lesefehler, die als eigener Grund-Code zurückgehen (eine benannte Regel, nicht bloß eine Formabweichung).
const _X509_GRUND_EIGEN = Object.freeze(['eku-kritisch', 'seriennummer-zu-lang', 'san-bei-leerem-subject', 'ca-bc-nicht-kritisch',
  'keycertsign-ohne-ca', 'erweiterung-form']);

// Hat `aus` `z` ausgestellt? Name byteweise, Befugnis, Name nicht leer, EKU der CA, dann die Signatur. Ed25519 als Aussteller
// ist „zertifikat-form".
async function _x509AusgestelltVon(z, aus) {
  if (!_derBytesGleich(z.aussteller, aus.inhaber)) return 'zertifikat-unbekannt';
  if (!aus.ca || !aus.keyCertSign) return 'ca-ohne-befugnis';
  if (aus.inhaber.length === 2) return 'name-leer';   // 30 00: ein Name ohne RDN
  if (aus.eku && !aus.eku.some((o) => _X509_EKU_ERLAUBT.includes(o))) return 'eku-fremd';
  if (!z.signaturAlgorithmus.hash || aus.kurve === 'Ed25519') return 'zertifikat-form';
  let rs;
  try { rs = _ecdsaDerZuRs(z.signaturWert, aus.kurve); } catch (_) { return 'signatur-ungueltig'; }
  let ok = false;
  try { ok = await _x509EcdsaPruefen(aus.spki, aus.kurve, z.signaturAlgorithmus.hash, z.tbs, rs); } catch (e) {
    if (e && (e.message === 'kurve-nicht-gemessen' || e.message === 'kurve-nicht-unterstuetzt')) return e.message;
    ok = false;
  }
  return ok ? null : 'signatur-ungueltig';
}

/* Die x5c-Kette gegen eine übergebene Ankerliste (DER-Zertifikate). x5c[0] ist das Blatt, danach die Zwischen-CAs. Steht
   ein Anker am Ende von x5c, wird er geduldet und abgestreift — Vertrauen begründet er nicht.
   Rückgabe { gueltig: true, blatt } oder { gueltig: false, grund, detail? } mit den Codes zertifikat-unbekannt,
   signatur-ungueltig, zertifikat-zeit, zertifikat-form, nicht-pruefbar, kette-zu-lang, ca-ohne-befugnis, name-leer, blatt-zweck,
   eku-fremd, eku-kritisch, anker-eku, seriennummer-zu-lang, san-bei-leerem-subject, ca-bc-nicht-kritisch, keycertsign-ohne-ca,
   blatt-ist-ca, cn-mehrfach, cn-form, cn-hostname-nicht-im-san, erweiterung-form, kurve-nicht-gemessen, kurve-nicht-unterstuetzt.
   Produktaufrufer rufen diese Funktion nicht direkt, sondern _x509StellePruefen (Klassenprobe in tests/x509-leser.test.js). */
async function _x509KettePruefen(x5cB64Liste, anker, jetzt) {
  const nein = (grund, detail) => (detail ? { gueltig: false, grund, detail } : { gueltig: false, grund });
  let zeit;
  try { zeit = _x509Zeitpunkt(jetzt); } catch (_) { return nein('zertifikat-form'); }
  if (!Array.isArray(x5cB64Liste) || !x5cB64Liste.length || !Array.isArray(anker)) return nein('zertifikat-form');
  if (x5cB64Liste.length > _X509_KETTE_HOECHSTENS + 1) return nein('kette-zu-lang');
  let roh, kette, anz;
  try {
    roh = x5cB64Liste.map(_x5cB64Bytes);
    anz = anker.map((a) => ({ roh: a instanceof Uint8Array ? a : new Uint8Array(a) }));
    for (const a of anz) a.z = _x509Lesen(a.roh);
    if (roh.length > 1 && anz.some((a) => _derBytesGleich(a.roh, roh[roh.length - 1]))) roh = roh.slice(0, -1);
    kette = roh.map(_x509Lesen);
  } catch (e) {
    const m = e && e.message;
    if (_X509_GRUND_EIGEN.includes(m)) return nein(m);
    return _X509_GRUND_NICHT_PRUEFBAR.includes(m) ? nein('nicht-pruefbar', m) : nein('zertifikat-form', m);
  }
  if (kette.length > _X509_KETTE_HOECHSTENS) return nein('kette-zu-lang');
  for (const z of kette) if (zeit < z.nichtVor || zeit > z.nichtNach) return nein('zertifikat-zeit');
  for (let i = 0; i + 1 < kette.length; i++) {
    const aus = kette[i + 1];
    // pathLen: unter einer CA dürfen höchstens pfadLaenge weitere CAs folgen (hier: i Zwischen-CAs unter `aus`).
    if (aus.pfadLaenge !== null && i > aus.pfadLaenge) return nein('ca-ohne-befugnis');
    const fehler = await _x509AusgestelltVon(kette[i], aus);
    if (fehler) return nein(fehler);
  }
  // Vertrauen kommt allein aus der Ankerliste — nie aus der Anwesenheit eines Zertifikats in x5c.
  const ankerGrund = await _x509AnkerPruefen(kette[kette.length - 1], kette.length - 1, anz, zeit);
  if (ankerGrund) return nein(ankerGrund);
  // Das Blatt: keyUsage Pflicht, mit digitalSignature oder nonRepudiation; eine EKU, wenn sie steht, aus der erlaubten Menge.
  const blatt = kette[0];
  // Ein Blatt ist keine CA (das Zertifikat einer Stelle stellt nichts aus).
  if (blatt.ca) return nein('blatt-ist-ca');
  const cnGrund = _x509BlattCnPruefen(blatt);
  if (cnGrund) return nein(cnGrund);
  if (!blatt.keyUsage) return nein('blatt-zweck', 'keyusage-fehlt');
  if (!blatt.digitalSignature && !blatt.nonRepudiation) return nein('blatt-zweck', 'keyusage-ohne-signatur');
  if (blatt.eku && !blatt.eku.some((o) => _X509_EKU_ERLAUBT.includes(o))) return nein('eku-fremd');
  return { gueltig: true, blatt };
}
/* Der Eingang für das Zertifikat einer Stelle (ETSI-Profil der Zugangszertifikate): die Pfadprüfung oben und dazu am Blatt
   Pflicht certificatePolicies, irgendeine OID („policy-fehlt"). Rückgabe wie _x509KettePruefen, dazu stelle { anzeige, kennung }
   aus organizationName/organizationIdentifier (nie aus dem CN); blatt.etsiRichtlinien nennt erkannte ETSI-Richtlinien. */
async function _x509StellePruefen(x5cB64Liste, anker, jetzt) {
  const r = await _x509KettePruefen(x5cB64Liste, anker, jetzt);
  if (!r.gueltig) return r;
  if (!r.blatt.richtlinien) return { gueltig: false, grund: 'policy-fehlt' };
  return { gueltig: true, blatt: r.blatt, stelle: _x509StelleAnzeige(r.blatt) };
}
/* Hat ein Anker der Liste das letzte Kettenglied ausgestellt? `unterAnker` zählt die CAs zwischen Anker und Blatt (für
   pathLen des Ankers). Rückgabe null oder der Grund-Code; mehrere Anker mit gleichem Namen werden alle versucht. Ein Anker
   ohne CA:TRUE und keyCertSign stellt nichts aus („ca-ohne-befugnis") — auch als Anker, streng. */
async function _x509AnkerPruefen(letztes, unterAnker, anz, zeit) {
  const passend = anz.filter((a) => _derBytesGleich(a.z.inhaber, letztes.aussteller));
  if (!passend.length) return 'zertifikat-unbekannt';
  let grund = null;
  for (const a of passend) {
    // Ein Anker mit irgendeiner extendedKeyUsage: vorläufig abgewiesen, Lesung offen 15.10. (Zwischen-CAs: Regel in _x509AusgestelltVon).
    if (a.z.eku) { grund = 'anker-eku'; continue; }
    if (zeit < a.z.nichtVor || zeit > a.z.nichtNach) { grund = grund || 'zertifikat-zeit'; continue; }
    if (a.z.pfadLaenge !== null && unterAnker > a.z.pfadLaenge) { grund = 'ca-ohne-befugnis'; continue; }
    const fehler = await _x509AusgestelltVon(letztes, a.z);
    if (!fehler) return null;
    grund = fehler;
  }
  return grund;
}

const _X509_OID_CN = '2.5.4.3';
const _X509_OID_ORGANISATION = '2.5.4.10';
const _X509_OID_ORG_KENNUNG = '2.5.4.97';
/* Alle Werte eines Attributs (OID) im Namen (DER) als Text. Nur UTF8String (streng dekodiert) und PrintableString (nur ihre
   Zeichen) — jede andere Kodierung eines gesuchten Attributs wirft „name-wert-form"; ein kaputter Name „name-form". */
function _x509NamensWerte(nameDer, oid) {
  const werte = [];
  const name = _derErwarte(_derGanz(nameDer), 0x30);
  for (const rdn of _derKinder(nameDer, name)) {
    for (const atv of _derKinder(nameDer, _derErwarte(rdn, 0x31))) {
      const t = _derKinder(nameDer, _derErwarte(atv, 0x30));
      if (t.length !== 2) throw new Error('name-form');
      if (_derOid(nameDer, t[0]) !== oid) continue;
      const w = t[1];
      const roh = nameDer.slice(w.inhaltStart, w.ende);
      let text;
      if (w.tag === 0x0c) {
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(roh); } catch (_) { throw new Error('name-wert-form'); }
      } else if (w.tag === 0x13) {
        text = String.fromCharCode(...roh);
        if (!/^[A-Za-z0-9 '()+,\-./:=?]*$/.test(text)) throw new Error('name-wert-form');
      } else throw new Error('name-wert-form');
      werte.push(text);
    }
  }
  return werte;
}

/* Die Kennung der Stelle im Inhaber des Blatts: organizationIdentifier (2.5.4.97), genau einmal, als UTF8String oder
   PrintableString (ETSI TS 119 411-8 V1.1.1, GEN-6.6.1-05). Rückgabe der Text oder ein Grund-Code (kennung-fehlt,
   kennung-mehrdeutig, kennung-form). Nie aus dem CN. */
function _x509OrganisationsKennung(blatt) {
  let werte;
  try { werte = _x509NamensWerte(blatt.inhaber, _X509_OID_ORG_KENNUNG); } catch (_) { return { grund: 'kennung-form' }; }
  if (!werte.length) return { grund: 'kennung-fehlt' };
  if (werte.length > 1) return { grund: 'kennung-mehrdeutig' };
  if (!werte[0].length) return { grund: 'kennung-form' };
  return { kennung: werte[0] };
}

/* Der CN des Blatts. Er wird weder als Kennung noch als Anzeige ausgewertet (beides kommt aus organizationName und
   organizationIdentifier); geprüft wird nur, dass er nichts Falsches behauptet. Im Zugangszertifikat ist der CN ein freier
   Handels- oder Dienstname (ETSI TS 119 411-8 GEN-6.1.1-04) — „Stadt Musterstadt Bürgeramt" und „verifier" bleiben angenommen.
   Abgewiesen: mehr als ein CN („cn-mehrfach"), ein CN in anderer Kodierung als UTF8String/PrintableString („cn-form"), und ein
   CN in Gestalt eines Rechnernamens (Buchstaben/Ziffern/Bindestrich, mindestens ein Punkt, kein Leerraum; ASCII oder IDN), der
   keinem dNSName im SAN byte-gleich ist („cn-hostname-nicht-im-san"). Rückgabe null oder der Grund-Code. */
function _x509BlattCnPruefen(blatt) {
  let werte;
  try { werte = _x509NamensWerte(blatt.inhaber, _X509_OID_CN); } catch (_) { return 'cn-form'; }
  if (werte.length > 1) return 'cn-mehrfach';
  if (werte.length === 1 && /^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+\.?$/u.test(werte[0]) && !blatt.dnsNamen.includes(werte[0])) {
    return 'cn-hostname-nicht-im-san';
  }
  return null;
}

/* Anzeige und Kennung der Stelle — allein aus organizationName (2.5.4.10, genau einer) und organizationIdentifier, nie aus dem
   CN. Ohne organizationName ist die Anzeige der organizationIdentifier; fehlt beides, null. */
function _x509StelleAnzeige(blatt) {
  let namen = [];
  try { namen = _x509NamensWerte(blatt.inhaber, _X509_OID_ORGANISATION); } catch (_) { namen = []; }
  const k = _x509OrganisationsKennung(blatt);
  const kennung = k.kennung || null;
  const anzeige = namen.length === 1 && namen[0].length ? namen[0] : kennung;
  return { anzeige, kennung };
}

/* X509-LESER:END */
