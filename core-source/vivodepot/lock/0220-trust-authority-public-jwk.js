
/* ====================================================================
   TRUST-AUTHORITY-ANKER (produktiv) + TEST-SENTINEL (nur Test-Injektion)
   --------------------------------------------------------------------
   Die Buerger-App verifiziert ein VivodepotProviderCredential (W3C VC)
   zur LAUFZEIT gegen den produktiven Trust-Authority-Public-Key unten.
   Der zugehoerige PRIVATE-Key liegt im Cold-Storage, NIE im Code/Tests.

   ANKER-ROTATION 23.08.2026 (A285/A353): der vorige Anker
   (kid vivodepot-trust-authority-v1-11052026, Thumbprint
   yJ17sZID3aGXFdfwC_zj9DtAxYr_QqsYsI41CX2rI2E) galt als kompromittiert
   (Wort vom 17.08.2026). Durchgang A (22.08., neuer Anker erzeugt
   und in vier Anteile geteilt) und Durchgang B (23.08., Treuhand-Paar,
   zwei neue Behoerden-Zertifikate, vier neue Basisvorlagen-Signaturen)
   sind beide gefahren. Anker, Zertifikate (STANDARD_VORLAGEN_CERTS) und
   Vorlagen-Signaturen (STANDARD_VORLAGEN[*].templateJws) wurden in einem
   Commit gemeinsam ausgetauscht -- vor dem Einbetten kryptografisch
   gegeneinander geprueft (Zertifikate gegen den neuen Anker, alle vier
   templateJws gegen den im Zertifikat genannten Treuhand-Schluessel).

   JWK-Thumbprint (RFC 7638), bestaetigt 23.08.2026:
     5gB8k3ITpqvDwldkESy9vewQU03F6ddv8UHx3bOAVOs

   TESTS verifizieren stattdessen gegen den Test-Sentinel, injiziert ueber
   opts.ankerJwk -- dessen Private-Key existiert nur in der Testsuite. Der
   Sentinel ist NICHT der Laufzeit-Anker; er bleibt nur als Test-Anker und
   als Stolperdraht im VC-Issuer (rote Markierung) erhalten.
   ==================================================================== */
// KORREKTUR 18.09.2026 (Fund an Produktion, workerd lehnte ab): `alg` trug fälschlich den
// Kurvennamen 'Ed25519' statt des JOSE-Algorithmus-Bezeichners. Nach RFC 8037 heißt der
// Algorithmus für Ed25519-Signaturen 'EdDSA' — der Kurvenname gehört ausschließlich in `crv`.
// Node/lokale Tests nahmen die Inkonsistenz klaglos hin, `crypto.subtle` unter Cloudflares
// workerd-Laufzeit nicht. Seit Commit 842d53a (15.09.2026, Gateway-Schwesterrepo) im Code,
// aber erst sichtbar, seit die Auslieferungskette bis zur Anker-Prüfung durchkommt.
const TRUST_AUTHORITY_PUBLIC_JWK = Object.freeze({
  kty: 'OKP',
  crv: 'Ed25519',
  alg: 'EdDSA',
  x: 'YTLr-GfRPpyM8d_Ldal1_ankpgFyOwT9ly_G-QyJCZc',
  kid: 'vivodepot-trust-authority-v2-22082026',
});

/* ── Anker-Satz (U2-ADR-486 Punkt 2, 07.10.2026) ─────────────────────────────────────────────
   Statt eines einzigen Ankers ein Satz, je Eintrag kid, Algorithmus und Laufzeit. Ein Zertifikat
   wird gegen den Anker geprüft, den der kid in seinem Header nennt; ein unbekannter kid ist
   abgelehnt, ohne Rückfall. Der Algorithmus kommt aus dem Eintrag: weicht der Header ab, ist das
   Zertifikat abgelehnt, bevor eine Signatur geprüft wird.

   OHNE kid gilt genau EIN Anker, der v2-Anker (ANKER_OHNE_KID), als eingefrorene Ausnahme für die
   heute ausgelieferten Zertifikate, die keinen kid tragen. Jeder künftige Anker verlangt einen kid;
   ein Zertifikat ohne kid wird nie gegen einen anderen Anker geprüft. Wird v2 widerrufen, fallen
   damit alle kid-losen Zertifikate — gewollt, die Neuausstellung folgt dann unter einem neuen Anker.

   ZEITBEZUG: nurPruefenBis gilt gegen die lokale Uhr (offline nicht anders lösbar). gueltigBis
   gilt gegen das Ausstelldatum des Zertifikats (validFrom nach VC 2.0, sonst issuanceDate nach VC 1.1,
   sonst iat = Signierzeit nach VC-JOSE-COSE 3.1.3); das ist eine Angabe des Signierenden. Die Prüfung
   fängt Versehen und offen späte Signaturen, aber keinen kompromittierten alten Schlüssel, der
   rückdatiert. Dagegen hilft allein ANKER_WIDERRUFEN, und der greift unabhängig von jedem Datum.
   Test-Injektion über opts.ankerSatz / opts.ankerWiderrufen, app-kontrolliert wie opts.ankerJwk. */
const ANKER_OHNE_KID = 'vivodepot-trust-authority-v2-22082026';
const ANKER_SATZ = Object.freeze([
  Object.freeze({ kid: 'vivodepot-trust-authority-v2-22082026', alg: 'EdDSA', jwk: TRUST_AUTHORITY_PUBLIC_JWK,
    gueltigAb: '2026-08-23', gueltigBis: null, nurPruefenBis: null }),
]);
const ANKER_WIDERRUFEN = Object.freeze([]);   // kids widerrufener Anker; schlägt jedes Datum
// Test-Sentinel: NUR fuer Test-Injektion (opts.ankerJwk), NICHT der Laufzeit-Anker.
// Der zugehoerige Private-Key liegt ausschliesslich in der Testsuite.
const TEST_SENTINEL_PUBLIC_JWK = Object.freeze({
  kty: 'OKP',
  crv: 'Ed25519',
  alg: 'Ed25519',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  kid: 'vivodepot-test-sentinel-do-not-use-in-production',
});
// Issuer-Identifier, den ein Test-VC traegt (Doku-Kontext, nicht produktiv).
const TEST_SENTINEL_ISSUER = 'did:web:vivodepot.de';

/* ── 1F Widerruf (U2-ADR-038 Option D / U2-ADR-040): eingebettete Sperrliste ──────────────
   Ablaufbasiertes Vertrauen (ADR-038) bleibt der Normalfall; diese Liste ist der zusaetzliche
   Notfall-Widerruf fuer den akuten Fall (kompromittierter Anbieter VOR Cert-Ablauf). Eingebettet
   (offline-rein, kein CRL-Server) und LEER — der Mechanismus steht, die Befuellung kommt mit dem
   ersten externen Anbieter. Identifier: RFC-7638-JWK-Thumbprint des Anbieter-Schluessels
   (schluesseltyp-unabhaengig, stabil ueber Kurven-Wechsel). Greift im gemeinsamen Trichter
   verifiziereProviderCredential -> deckt Basis UND extern in einer Stelle.
   Bestand (U2-ADR-499, Nachtrag 13.12.2026): Beim Oeffnen wirkt Eingelassenes nach dem Ablauf weiter. Ein abgelaufener Schluessel wird
   darum vernichtet; ist er verloren oder entwendet, kommt er auch nach dem Ablauf noch in diese Liste. */
// Pflege (K1b Schritt 1b): ein widerrufener Kaufbeleg-Schlüssel bleibt hier, auch nach dem Ende seiner Laufzeit (Zeitbezug an _kaufbelegPruefen).
const WIDERRUFS_LISTE = Object.freeze([]);   // RFC-7638-Thumbprints widerrufener Anbieter-Schluessel

/* ── Zwischenstufe (U2-ADR-172, 23.08.2026, "Zertifikatsbetrieb"): der Anker
   zertifiziert einen Ausgabe-Schluessel, der Ausgabe-Schluessel zertifiziert die Kunden.
   `anbieterTyp` dieses einen Wertes markiert ein Ausgabestellen-Zertifikat -- die einzige
   Kennung, die verifiziereProviderCredential als Aussteller-Stufe akzeptiert (Schutz gegen
   Rechte-Erweiterung: ein gewoehnliches Institutions-/Behoerden-Zertifikat darf sich nicht
   selbst zur Ausgabestelle erklaeren). Widerruf laeuft ueber DIESELBE WIDERRUFS_LISTE wie bei
   jedem Anbieter -- der Thumbprint des Ausgabe-Schluessels ist kein anderer Mechanismus. */
const AUSGABESTELLE_ANBIETERTYP = 'vivodepot/ausgabestelle';
/* U2-ADR-181 (27.08.2026, Markenneutralitäts-/Prüfstellen-Ausbau): dieselbe Kette wie oben,
   ZWEI weitere anbieterTyp-Werte statt eines Parallelmechanismus.
   `VIVODEPOT_PRUEFSTELLE_ANBIETERTYP` läuft als ZWISCHENSTUFE genau wie AUSGABESTELLE
   (ZWISCHENSTUFEN_ANBIETERTYPEN unten fasst beide für die Mengenprüfung zusammen).
   `VIVODEPOT_KERN_ANBIETERTYP` ist KEINE Zwischenstufe — ein vivodepot/kern-Zertifikat
   verifiziert direkt gegen den Anker, wie jedes Bestandszertifikat; es taucht in
   ZWISCHENSTUFEN_ANBIETERTYPEN absichtlich NICHT auf, sonst könnte sich ein Kern-Zertifikat
   selbst zur Zwischenstufe erklären (derselbe Rechte-Erweiterungs-Schutz wie bei jedem
   gewöhnlichen Zertifikat). */
const VIVODEPOT_PRUEFSTELLE_ANBIETERTYP = 'vivodepot/pruefstelle';
const VIVODEPOT_KERN_ANBIETERTYP = 'vivodepot/kern';
/* U2-ADR-181-Nachtrag (27.08.2026, Behörden-Briefing): ein DRITTER Zwischenstufen-Typ, rein
   technisch — eine Behörde kann damit genauso andocken wie jede Ausgabestelle heute. Das
   Geschäftsmodell (Vertrag/Bezahlung/Kooperation, ob/wann ein solches Zertifikat je ausgestellt
   wird) ist AUSDRÜCKLICH NICHT Teil dieser Ergänzung und bleibt eine Produktentscheidung — der Code
   trifft keine Zulassungsentscheidung, er hält nur denselben Mechanismus für einen dritten Typ
   offen. Keine Sonderbehandlung: fällt wie AUSGABESTELLE/PRUEFSTELLE unter ZWISCHENSTUFEN_
   ANBIETERTYPEN und damit unter `pruefstufe: 'extern-geprueft:<rolle>'`. */
const VIVODEPOT_INSTITUTION_ANBIETERTYP = 'vivodepot/institution';
const ZWISCHENSTUFEN_ANBIETERTYPEN = Object.freeze([AUSGABESTELLE_ANBIETERTYP, VIVODEPOT_PRUEFSTELLE_ANBIETERTYP, VIVODEPOT_INSTITUTION_ANBIETERTYP]);
// RFC 7638: SHA-256 ueber die kanonisch (lexikographisch) sortierten Pflicht-Member des JWK, base64url.
// Nutzt _kanonischJSON (sortiert, hoisted) + den vorhandenen JWS-Block-Encoder (read-use, KEIN Block-Touch).
async function _jwkThumbprint(jwk) {
  if (!jwk || !jwk.kty) return '';
  let m;
  if (jwk.kty === 'OKP')      m = { crv: jwk.crv, kty: jwk.kty, x: jwk.x };
  else if (jwk.kty === 'EC')  m = { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y };
  else if (jwk.kty === 'RSA') m = { e: jwk.e, kty: jwk.kty, n: jwk.n };
  else                        m = { kty: jwk.kty };
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON(m)));
  return _jwsB64uFromBytes(new Uint8Array(buf));
}

// Kernpruefung: ein Zertifikat (JWS Compact) gegen EINEN gegebenen oeffentlichen Schluessel,
// plus Widerrufspruefung. Ausgelagert aus verifiziereProviderCredential (23.08.2026, Zwischen-
// stufe), damit dieselbe Pruefung sowohl direkt gegen den Anker als auch gegen den aus einem
// Ausgabestellen-Zertifikat gewonnenen Schluessel laeuft -- eine Pruefung, zwei Aufrufer.
async function _verifiziereZertifikatGegenSchluessel(jwsCompact, pubJwk, opts) {
  const schluesselKey = await _jwsImportVerifyKey(pubJwk);
  const res = await _verifyJWS(jwsCompact, schluesselKey, opts);
  res.istTestAnker = (pubJwk.x === TEST_SENTINEL_PUBLIC_JWK.x);   // true nur bei injiziertem Test-Sentinel
  // 1F Widerruf: Anbieter-Schluessel gegen die Sperrliste. Laeuft auch bei abgelaufenen Certs
  // (Signatur war gueltig — _verifyJWS prueft Signatur VOR Ablauf), damit ein widerrufenes UND
  // abgelaufenes Cert nicht ueber die b2-Schonfrist zurueckkommt: Widerruf schlaegt Schonfrist.
  // opts.widerrufsListe ist app-kontrolliert (wie opts.ankerJwk, nie aus dem Credential) — Test-Injektion.
  const _wListe = (opts && opts.widerrufsListe) || WIDERRUFS_LISTE;
  if (_wListe.length && (res.gueltig || res.abgelaufen) && res.nutzlast) {
    const cs = res.nutzlast.credentialSubject || (res.nutzlast.vc && res.nutzlast.vc.credentialSubject) || {};
    if (cs.publicKeyJwk) {
      const tp = await _jwkThumbprint(cs.publicKeyJwk);
      if (tp && _wListe.indexOf(tp) !== -1) { res.gueltig = false; res.widerrufen = true; res.grund = 'anbieter-widerrufen'; }
    }
  }
  return res;
}

// Wählt den Anker für einen Zertifikats-Header aus dem Anker-Satz (U2-ADR-486 Punkt 2), oder nennt als Kennung, warum keiner gilt.
// Mit ankerJetzt ist der Zeitpunkt für nurPruefenBis genannt, wenn die Zertifikate zu einem früheren geprüft werden (_zertifikatFuerBestand).
// bestandGelistet (nur _zertifikatFuerBestand setzt es, für eine Fassung in PRUEFVERMERK_BESTAND): Ankerwiderruf und nurPruefenBis treffen
// diese Fassung nicht. kid, Schlüssel und paarPflicht des Anker-Satzes gelten weiter.
// `gefunden`: der Eintrag zum kid, auch wenn er nicht gilt; daraus liest _ankerEnde das Ankerende.
function _ankerWaehlen(header, o) {
  const satz = o.ankerSatz || ANKER_SATZ;
  const widerrufen = o.bestandGelistet ? [] : (o.ankerWiderrufen || ANKER_WIDERRUFEN);
  const jetzt = o.ankerJetzt || o.jetzt ? new Date(o.ankerJetzt || o.jetzt) : new Date();
  const kid = (header && typeof header.kid === 'string') ? header.kid : null;
  const eintrag = satz.find((a) => a.kid === (kid || ANKER_OHNE_KID));
  if (!eintrag) return { grund: kid ? 'anker-unbekannt' : 'anker-ohne-kid-fehlt' };
  if (widerrufen.indexOf(eintrag.kid) !== -1) return { grund: 'anker-widerrufen', widerrufen: true, gefunden: eintrag };
  if (!header || header.alg !== eintrag.alg) {
    return { grund: 'anker-alg', gefunden: eintrag };
  }
  // Ein unlesbares nurPruefenBis gilt als erreicht (Befund ZERTIFIKAT-ENDE-UNLESBAR-VERLAENGERT, 14.12.2026): !(jetzt <= Ende) ist bei NaN wahr.
  if (!o.bestandGelistet && eintrag.nurPruefenBis && !(jetzt.getTime() <= new Date(eintrag.nurPruefenBis).getTime())) {
    return { grund: 'anker-nur-pruefend-abgelaufen', ankerAbgelaufen: true, gefunden: eintrag };
  }
  return { eintrag, gefunden: eintrag };
}

/* ── Doppelte Signatur (U2-ADR-486, A3): klassisch UND ML-DSA-65 müssen gelten ──────────────
   Umschlag: JWS JSON General Serialization (RFC 7515 §7.2.1), die Nutzlast einmal, zwei Einträge in signatures. alg und kid
   stehen je im geschützten Kopf; ein ungeschützter Kopf und jedes crit (RFC 7515 §4.1.11, hier ist keine Erweiterung bekannt)
   führen zur Ablehnung. RFC 7515 §5.2 ließe eine gültige Signatur genügen; „beide“ ist die Regel dieses Prüfers.
   Ein Paar steht im Anker-Satz: zwei Einträge, die einander unter paar nennen, einer mit alg ML-DSA-65 (JWK kty AKP nach
   RFC 9964), einer klassisch. paarPflicht an einem Eintrag heißt: unter diesem kid gilt nie eine einzelne Signatur
   (verifiziereProviderCredential lehnt die Kompaktform ab), sonst ließe sich die ML-DSA-Signatur abstreifen.
   Je Anker gelten Widerruf, nurPruefenBis (_ankerWaehlen) und gueltigBis (_ankerNachEndeAusgestellt); fällt einer, fällt das
   Zertifikat. Die klassische Hälfte prüft _verifiziereZertifikatGegenSchluessel in der Kompaktform protected.payload.signature
   (Signatur, Ablauf, Beginn, Widerruf des Anbieters); die ML-DSA-Hälfte _mlDsaVerifizieren über protected.payload. */
function _jwsJsonLesen(text) {
  let j;
  try { j = JSON.parse(text); } catch (e) { return { grund: 'doppel-json-unlesbar' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { grund: 'doppel-json-unlesbar' };
  if (Object.keys(j).length !== 2 || typeof j.payload !== 'string' || !Array.isArray(j.signatures)) return { grund: 'doppel-form' };
  const signaturen = [];
  for (const s of j.signatures) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return { grund: 'doppel-form' };
    if (Object.prototype.hasOwnProperty.call(s, 'header')) return { grund: 'doppel-kopf-ungeschuetzt' };
    if (Object.keys(s).length !== 2 || typeof s.protected !== 'string' || typeof s.signature !== 'string') return { grund: 'doppel-form' };
    let kopf = null;
    try { kopf = JSON.parse(_jwsB64uToString(s.protected)); } catch (e) { kopf = null; }
    if (!kopf || typeof kopf !== 'object' || Array.isArray(kopf)) return { grund: 'doppel-kopf-unlesbar' };
    if (Object.prototype.hasOwnProperty.call(kopf, 'crit')) return { grund: 'doppel-crit-unbekannt' };
    if (typeof kopf.kid !== 'string' || !kopf.kid) return { grund: 'doppel-kid-fehlt' };
    signaturen.push({ kopf, geschuetzt: s.protected, signatur: s.signature });
  }
  return { nutzlast: j.payload, signaturen };
}

// ML-DSA-65 (FIPS 204) über öffentliche Daten: WebCrypto, wo der Browser es kann, sonst die eingebettete @noble/post-quantum
// (nach außen nur verify). Schlüssel nur als JWK kty AKP, alg ML-DSA-65, pub (RFC 9964 §3), ohne privaten Teil.
async function _mlDsaVerifizieren(jwk, signatur, eingabe) {
  if (!jwk || jwk.kty !== 'AKP' || jwk.alg !== 'ML-DSA-65' || typeof jwk.pub !== 'string') return false;
  if (Object.prototype.hasOwnProperty.call(jwk, 'priv') || Object.prototype.hasOwnProperty.call(jwk, 'd')) return false;
  const pub = _jwsB64uToBytes(jwk.pub);
  if (pub.length !== 1952 || signatur.length !== 3309) return false;   // Größen für ML-DSA-65 nach FIPS 204, Tabelle 2
  let key = null;
  try {
    key = await crypto.subtle.importKey('jwk', { kty: 'AKP', alg: 'ML-DSA-65', pub: jwk.pub }, { name: 'ML-DSA-65' }, false, ['verify']);
  } catch (e) { key = null; }
  if (key) return (await crypto.subtle.verify({ name: 'ML-DSA-65' }, key, signatur, eingabe)) === true;
  const noble = globalThis.vdNobleMlDsa65;
  if (!noble || typeof noble.verify !== 'function') throw new Error('ml-dsa-nicht-verfuegbar');
  return noble.verify(signatur, eingabe, pub) === true;
}

// gueltigBis eines Ankers gegen das Ausstelldatum (validFrom, issuanceDate oder iat; s. Anker-Satz): wer nach dem Ende eines
// Ankers unter ihm signiert, ist abgelehnt; ohne Ausstelldatum ebenso.
function _ankerNachEndeAusgestellt(nutzlast, eintrag) {
  if (!eintrag.gueltigBis) return false;
  const n = nutzlast || {};
  const ausgestellt = CREDENTIAL_TIME.issued(n);
  return !ausgestellt || !(new Date(ausgestellt).getTime() <= new Date(eintrag.gueltigBis).getTime());
}

async function verifiziereDoppelsignatur(text, opts) {
  const o = opts || {};
  const r = { gueltig: false, grund: '', header: null, nutzlast: null, doppelt: true };
  const j = _jwsJsonLesen(text);
  if (!j.signaturen) { r.grund = j.grund; return r; }
  if (j.signaturen.length !== 2) { r.grund = 'doppel-anzahl'; return r; }
  const [s1, s2] = j.signaturen;
  if (s1.kopf.kid === s2.kopf.kid) { r.grund = 'doppel-kid-doppelt'; return r; }
  const w1 = _ankerWaehlen(s1.kopf, o);
  const w2 = _ankerWaehlen(s2.kopf, o);
  for (const w of [w1, w2]) {
    if (!w.eintrag) return Object.assign(r, { grund: w.grund, widerrufen: !!w.widerrufen, ankerAbgelaufen: !!w.ankerAbgelaufen });
  }
  if (w1.eintrag.paar !== w2.eintrag.kid || w2.eintrag.paar !== w1.eintrag.kid
    || (w1.eintrag.alg === 'ML-DSA-65') === (w2.eintrag.alg === 'ML-DSA-65')) { r.grund = 'doppel-kein-paar'; return r; }
  const [pq, kl] = w1.eintrag.alg === 'ML-DSA-65' ? [[s1, w1.eintrag], [s2, w2.eintrag]] : [[s2, w2.eintrag], [s1, w1.eintrag]];
  const res = await _verifiziereZertifikatGegenSchluessel(kl[0].geschuetzt + '.' + j.nutzlast + '.' + kl[0].signatur, kl[1].jwk, o);
  let pqGueltig = false;
  try {
    pqGueltig = await _mlDsaVerifizieren(pq[1].jwk, _jwsB64uToBytes(pq[0].signatur), new TextEncoder().encode(pq[0].geschuetzt + '.' + j.nutzlast));
  } catch (e) { pqGueltig = false; }
  res.doppelt = true;
  res.ankerKid = kl[1].kid;
  res.ankerKidPq = pq[1].kid;
  const beide = [res.gueltig === true, pqGueltig === true];
  res.gueltig = beide.every((g) => g);
  // Ohne gültige ML-DSA-Signatur zählt kein „abgelaufen“ oder „noch nicht gültig“ als echt (die Wege für abgelaufene, echte
  // Zertifikate lesen diese Felder). Der Grund der klassischen Hälfte bleibt aber sichtbar: in gruende, in grund (mit Komma
  // angehängt) und in klassisch*. Kein neues Satz-Literal im Kern (Gerüst-Wächter).
  if (!pqGueltig) {
    res.gruende = ['doppel-mldsa-ungueltig'];
    if (!beide[0] && res.grund) res.gruende.push(res.grund);
    res.grund = res.gruende.join();
    res.klassischAbgelaufen = !!res.abgelaufen; res.klassischVorGueltigkeit = !!res.vorGueltigkeit;
    res.abgelaufen = false; res.vorGueltigkeit = false;
  }
  if (res.gueltig && (_ankerNachEndeAusgestellt(res.nutzlast, kl[1]) || _ankerNachEndeAusgestellt(res.nutzlast, pq[1]))) {
    res.gueltig = false;
    res.grund = 'anker-nach-ende-ausgestellt';
  }
  return res;
}

/* Verifiziert ein Anbieter-Zertifikat (JWS Compact) gegen den Trust-Authority-Anker — oder,
   ueber die Zwischenstufe, gegen ein Ausgabestellen-Zertifikat, das seinerseits gegen den Anker
   verifiziert. Laufzeit-Default: TRUST_AUTHORITY_PUBLIC_JWK. Tests injizieren den Sentinel via
   opts.ankerJwk (opts ist app-kontrolliert, nie aus dem Credential -> kein Anker-Injection-Angriff).

   opts.ausstellerZertifikatJws (23.08.2026, U2-ADR-172): reist MIT dem Kundenzertifikat (die
   Zwischenstufe ist nicht im Kern eingebettet, anders als der Anker) und wird zuerst selbst
   direkt gegen den Anker geprueft -- inklusive Ablauf und Widerruf. Nur wenn das gelingt UND
   sein credentialSubject.anbieterTyp exakt AUSGABESTELLE_ANBIETERTYP nennt (sonst koennte JEDES
   Institutions-Zertifikat sich selbst zur Ausgabestelle erklaeren), wird das Kundenzertifikat
   gegen den darin genannten publicKeyJwk geprueft statt gegen den Anker direkt.

   KASKADIERENDER WIDERRUF DURCH KONSTRUKTION, keine zweite Buchfuehrung: laeuft der Ausgabe-
   Schluessel ab oder wird er widerrufen, scheitert die Aussteller-Pruefung bei JEDER kuenftigen
   Kundenzertifikat-Pruefung erneut -- ein Kundenzertifikat ist nie guenstiger als sein
   Aussteller im Moment der Pruefung. Ein Bestandszertifikat (Behoerde), das direkt vom Anker
   signiert ist, durchlaeuft diesen Zweig nie -- "kein Bruch mit dem Bestand". */
async function verifiziereProviderCredential(jwsCompact, opts) {
  const o = opts || {};
  if (o.ausstellerZertifikatJws) {
    const ausstellerOpts = { ankerJwk: o.ankerJwk, ankerSatz: o.ankerSatz, ankerWiderrufen: o.ankerWiderrufen, widerrufsListe: o.widerrufsListe, jetzt: o.jetzt, ankerJetzt: o.ankerJetzt, bestandGelistet: o.bestandGelistet };
    const ausstellerRes = await verifiziereProviderCredential(o.ausstellerZertifikatJws, ausstellerOpts);
    const cs = ausstellerRes.nutzlast && (ausstellerRes.nutzlast.credentialSubject ||
      (ausstellerRes.nutzlast.vc && ausstellerRes.nutzlast.vc.credentialSubject));
    if (!ausstellerRes.gueltig || !cs || !ZWISCHENSTUFEN_ANBIETERTYPEN.includes(cs.anbieterTyp) || !cs.publicKeyJwk) {
      return {
        gueltig: false,
        grund: 'ausstellerzertifikat-ungueltig:' + (ausstellerRes.grund || 'ausstellerzertifikat-fehlt'),
        abgelaufen: !!ausstellerRes.abgelaufen, widerrufen: !!ausstellerRes.widerrufen,
      };
    }
    const blattRes = await _verifiziereZertifikatGegenSchluessel(jwsCompact, cs.publicKeyJwk, o);
    // U2-ADR-181 (27.08.2026): reicht den Zwischenstufen-Typ + seine `rolle` durch — der
    // einzige Ort, an dem beide je zusammen bekannt sind (die Aussteller-Nutzlast wird nach
    // dieser Funktion nicht mehr gehalten). modulEinlassenGeprueft leitet `pruefstufe` daraus
    // ab, ohne selbst je ein JWS zu parsen.
    if (blattRes.gueltig) { blattRes.ausstellerAnbieterTyp = cs.anbieterTyp; blattRes.ausstellerRolle = cs.rolle || null; blattRes.ausstellerAnbieterId = cs.anbieterId || null; blattRes.ausstellerGeltung = cs.geltung || null; }
    return blattRes;
  }
  // Test-Injektion, wie bisher; nicht unter nurAnkerSatz (Zertifikat der Signierstelle: nur der Anker-Satz mit paarPflicht gilt).
  if (o.ankerJwk && !o.nurAnkerSatz) return _verifiziereZertifikatGegenSchluessel(jwsCompact, o.ankerJwk, o);
  // JWS JSON (das erste Zeichen öffnet ein Objekt, Zeichencode 123): doppelte Signatur, beide müssen gelten. Sonst Kompaktform.
  if (typeof jwsCompact === 'string' && jwsCompact.charCodeAt(0) === 123) return verifiziereDoppelsignatur(jwsCompact, o);
  // Kein String oder kein lesbarer Header: die Grundprüfung meldet das selbst, ohne dass eine Signatur geprüft wird.
  let header = null;
  try { header = JSON.parse(_jwsB64uToString(String(jwsCompact).split('.')[0])); } catch (e) { header = null; }
  if (typeof jwsCompact !== 'string' || !header) return _verifiziereZertifikatGegenSchluessel(jwsCompact, TRUST_AUTHORITY_PUBLIC_JWK, o);
  const wahl = _ankerWaehlen(header, o);
  if (!wahl.eintrag) {
    return { gueltig: false, grund: wahl.grund, widerrufen: !!wahl.widerrufen, ankerAbgelaufen: !!wahl.ankerAbgelaufen, header, nutzlast: null };
  }
  // paarPflicht: unter diesem kid gilt nur die doppelte Signatur; eine einzelne in Kompaktform ist abgestreift.
  if (wahl.eintrag.paarPflicht) return { gueltig: false, grund: 'anker-paar-pflicht', header, nutzlast: null };
  const res = await _verifiziereZertifikatGegenSchluessel(jwsCompact, wahl.eintrag.jwk, o);
  res.ankerKid = wahl.eintrag.kid;
  if (res.gueltig && _ankerNachEndeAusgestellt(res.nutzlast, wahl.eintrag)) {
    res.gueltig = false;
    res.grund = 'anker-nach-ende-ausgestellt';
  }
  return res;
}
