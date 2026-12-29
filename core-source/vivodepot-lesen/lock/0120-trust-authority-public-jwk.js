
/* ╔════════════════════════════════════════════════════════════════════════╗
   ║  TEST-SENTINEL — Trust-Authority-PUBLIC-KEY (NUR FÜR TESTS)             ║
   ╠════════════════════════════════════════════════════════════════════════╣
   ║  ⚠ DIES IST EIN TEST-SCHLÜSSEL.  Gegen diesen eingebetteten Public-Key  ║
   ║  verifiziert die Bürger-App ein `VivodepotProviderCredential` (W3C VC), ║
   ║  solange noch kein produktiver Trust-Authority-Schlüssel existiert.     ║
   ║                                                                          ║
   ║  VOR PRODUKTIVEM EINSATZ wird dieser Block durch den echten Trust-      ║
   ║  Authority-Public-Key ersetzt — das ist eine EIGENE STRECKE (siehe      ║
   ║  VC-Issuer-Spec, „Nicht im Scope: Produktiv-Key-Austausch”).  Der zu    ║
   ║  diesem Public-Key gehörende PRIVATE-Key liegt NICHT im Auslieferungs-  ║
   ║  code; er existiert nur in der Testsuite (Klasse-A-Roundtrip).          ║
   ║                                                                          ║
   ║  Erkennt der VC-Issuer beim Import diesen Public-Key, markiert er rot:  ║
   ║  „Test-Sentinel-Key erkannt — ausgestellte VCs nur für Tests.”          ║
   ╚════════════════════════════════════════════════════════════════════════╝ */
/* ══ DIE VC-LESE-SCHICHT IST SEIT DEM 20.08.2026 WACH (A318 Zug 2) ═════════════════════
   Bis hierher stand an dieser Stelle „SCHLAFEND": die Prüffunktion wurde von nirgends
   aufgerufen, es gab keinen produktiven Anker, und ein Empfänger konnte nicht feststellen,
   ob eine angedockte Vorlage von einem zertifizierten Anbieter stammt.

   WARUM SIE ERST JETZT WACH WERDEN KONNTE, und nicht früher aus Nachlässigkeit: bis
   Schema 66 (A337/A345) legte der Kern nur das ERGEBNIS seiner Prüfung ab. **Der
   Empfänger hatte nichts nachzuprüfen** — eine Anzeige „geprüft und gültig" ohne
   Prüfgegenstand wäre eine Behauptung gewesen. Seit Schema 66 reist der Beleg mit
   (`importierteVorlagen[].beleg = { templateJws, providerCredentialJws }`), und erst
   damit hat diese Schicht einen Gegenstand.

   DER ANKER IST DERSELBE WIE IM KERN — statisch eingebettet, keine Verbindung im
   Betrieb. Der Sentinel bleibt daneben stehen und ist NICHT der Laufzeit-Anker: er wird
   ausschliesslich über `opts.ankerJwk` injiziert (app-kontrolliert, nie aus dem
   Credential — kein Anker-Injection-Angriff).

   ANKER-ROTATION 23.08.2026 (A285/A353): nachgezogen auf denselben neuen Anker
   wie im Kern (kid vivodepot-trust-authority-v2-22082026, Thumbprint
   5gB8k3ITpqvDwldkESy9vewQU03F6ddv8UHx3bOAVOs).

   KORREKTUR 18.09.2026: `alg` trug fälschlich den Kurvennamen 'Ed25519' statt des
   JOSE-Algorithmus-Bezeichners 'EdDSA' (RFC 8037) — an diesem UND am Kern-Original gleich
   falsch, jetzt an beiden gleich korrigiert (s. vivodepot.html). */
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
const TEST_SENTINEL_PUBLIC_JWK = Object.freeze({
  kty: 'OKP',
  crv: 'Ed25519',
  alg: 'Ed25519',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60',
  // Kennzeichnung im Schlüssel selbst — sticht in Logs/Inspektion sofort hervor.
  kid: 'vivodepot-test-sentinel-do-not-use-in-production',
});
// Issuer-Identifier, den ein Test-VC trägt (Doku-Kontext, nicht produktiv).
const TEST_SENTINEL_ISSUER = 'did:web:vivodepot.de';

// Verifiziert ein Anbieter-Zertifikat (JWS Compact) gegen den Test-Sentinel.
// Liefert das _verifyJWS-Ergebnis, angereichert um istTestSentinel:true.
async function verifiziereProviderCredentialGegenSentinel(jwsCompact, opts) {
  const sentinelKey = await _jwsImportVerifyKey(TEST_SENTINEL_PUBLIC_JWK);
  const res = await _verifyJWS(jwsCompact, sentinelKey, opts);
  res.istTestSentinel = true;
  return res;
}

// Prüft, ob ein importierter Public-Key (JWK) dem Test-Sentinel entspricht
// (Sentinel-Schutz im VC-Issuer: rote Markierung). Vergleich über x + crv.
function istTestSentinelKey(jwk) {
  return !!(jwk && jwk.kty === 'OKP' && jwk.crv === 'Ed25519'
            && jwk.x === TEST_SENTINEL_PUBLIC_JWK.x);
}

/* ── Die Prüfkette des Empfängers (A318 Zug 2) ────────────────────────────────────
   ZWEI STUFEN, wie im Kern und aus demselben Grund: das Zertifikat attestiert den
   Anbieter-Schlüssel, das signierte Template attestiert die Feldliste. Der
   Anbieter-Public-Key steckt AUSSCHLIESSLICH im Zertifikat — ohne das Zertifikat ist
   das Template nicht prüfbar, ohne das Template hat das Zertifikat nichts zu
   attestieren (gemessen im Kern, A345).

   DIE WIDERRUFSLISTE (A405 Zug 2, 21.08.2026). Bis heute fehlte sie hier, und die Begründung
   trug: eine zweite, danebengepflegte Kopie liefe auseinander, und eine leere Kopie sähe aus
   wie eine Prüfung. **Beides gilt für eine HANDGEPFLEGTE Kopie. Für eine ERZEUGTE gilt es
   nicht** — sie kann nicht auseinanderlaufen, weil ein `--check` im `pre-commit` das verbietet.
   Dasselbe Muster wie `bereiche.json`, der Torwächter des Empfängers und der JWS-Block.

   Die Liste steht darum unten in einer markierten Region, geschrieben von
   `tools/build-widerrufsliste.js` aus `WIDERRUFS_LISTE` des Kerns. Sie ist heute leer — und das
   ist jetzt eine ERZEUGTE Leere, keine vergessene. */
/* WIDERRUFSLISTE:BEGIN — generierter Bereich (tools/build-widerrufsliste.js); Quelle: vivodepot.html WIDERRUFS_LISTE */
const WIDERRUFS_LISTE = Object.freeze([]);   // RFC-7638-Thumbprints widerrufener Anbieter-Schluessel
/* WIDERRUFSLISTE:END */

/* RFC-7638-Thumbprint eines JWK. WORT FÜR WORT derselbe wie im Kern (`_jwkThumbprint`) — eine
   zweite, hier anders gerechnete Form ergäbe andere Abdrücke, und die Liste ginge ins Leere.
   Er steht hier als CODE und nicht in der erzeugten Region: erzeugt wird die Liste, nicht der
   Weg, sie zu lesen. */
function _kanonischJSON(x) {
  if (Array.isArray(x)) return '[' + x.map(_kanonischJSON).join(',') + ']';
  if (x && typeof x === 'object') {
    return '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + _kanonischJSON(x[k])).join(',') + '}';
  }
  return JSON.stringify(x === undefined ? null : x);
}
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

/* Zwischenstufen der Prüfkette (Spiegel von U2-ADR-172/181 im Kern, 19.09.2026): das Ausgabestellen-/Prüfstellen-Zertifikat reist MIT dem
   Anbieterzertifikat und wird zuerst selbst gegen den Anker geprüft. Ohne diesen Spiegel konnte die Lese-App keine Kette über eine Zwischenstufe
   prüfen — auch die eigene Treuhand läuft über eine —, und ein Sprachmodul mit Zusicherungssätzen blieb hier ohne Prüfstufe. */
const AUSGABESTELLE_ANBIETERTYP = 'vivodepot/ausgabestelle';
const VIVODEPOT_PRUEFSTELLE_ANBIETERTYP = 'vivodepot/pruefstelle';
const VIVODEPOT_KERN_ANBIETERTYP = 'vivodepot/kern';
const VIVODEPOT_INSTITUTION_ANBIETERTYP = 'vivodepot/institution';
const ZWISCHENSTUFEN_ANBIETERTYPEN = Object.freeze([AUSGABESTELLE_ANBIETERTYP, VIVODEPOT_PRUEFSTELLE_ANBIETERTYP, VIVODEPOT_INSTITUTION_ANBIETERTYP]);
const EIGENE_AUSGABESTELLEN = Object.freeze(['vivodepot-ausgabestelle']);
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
/* Prüfstufe aus der Kette, wörtlicher Spiegel von `_istEigeneTreuhandKette` / `_modulPruefstufeAusZertifikat` im Kern. */
function _istEigeneTreuhandKette(certRes, blattSubject) {
  return certRes.ausstellerAnbieterTyp === AUSGABESTELLE_ANBIETERTYP
    && EIGENE_AUSGABESTELLEN.includes(certRes.ausstellerAnbieterId)
    && (!certRes.ausstellerRolle || certRes.ausstellerRolle === 'herausgeber')
    && !!blattSubject && typeof blattSubject.anbieterTyp === 'string' && blattSubject.anbieterTyp.startsWith('vivodepot/')
    && !ZWISCHENSTUFEN_ANBIETERTYPEN.includes(blattSubject.anbieterTyp);
}
/* Prüfer unter der eigenen Treuhand (U2-ADR-441): wortgleich mit dem Kern; ohne diesen Zweig sagte die Lese-App
   „extern-geprueft:herausgeber“, wo der Kern „extern-geprueft:pruefer“ sagt (Probe: tests/lese-app-pruefer-wie-kern.test.js). */
function _blattSubject(certRes) {
  return certRes && certRes.nutzlast && (certRes.nutzlast.credentialSubject || (certRes.nutzlast.vc && certRes.nutzlast.vc.credentialSubject)) || null;
}
function _istPrueferUnterTreuhand(certRes) {
  const cs = _blattSubject(certRes);
  return !!cs && cs.rolle === 'pruefer'
    && certRes.ausstellerAnbieterTyp === AUSGABESTELLE_ANBIETERTYP
    && EIGENE_AUSGABESTELLEN.includes(certRes.ausstellerAnbieterId)
    && !certRes.ausstellerRolle
    && typeof cs.anbieterTyp === 'string' && !cs.anbieterTyp.startsWith('vivodepot/');
}
function _modulPruefstufeAusZertifikat(certRes) {
  const cs = certRes.nutzlast && (certRes.nutzlast.credentialSubject || (certRes.nutzlast.vc && certRes.nutzlast.vc.credentialSubject));
  if (certRes.ausstellerAnbieterTyp) {
    if (_istPrueferUnterTreuhand(certRes)) return 'extern-geprueft:pruefer';
    return _istEigeneTreuhandKette(certRes, cs) ? 'intern' : 'extern-geprueft:' + (certRes.ausstellerRolle || 'herausgeber');
  }
  if (cs && cs.anbieterTyp === VIVODEPOT_KERN_ANBIETERTYP) return 'intern';
  return 'extern-ungeprueft';
}
/* GELTUNGSBEREICH DER PRÜFSTELLE UND BINDUNG AN DIE ORIGINALSÄTZE (12.10.2026, Befund LESE-APP-PRUEFER-GELTUNG-UNGEPRUEFT).
   Bis hierher trug die Lese-App die Stufe allein aus dem Zertifikat ein. Der Kern verlangt seit dem 19.09.2026 dazu, dass der
   Geltungsbereich der Prüfstelle Modultyp und Sprache trägt und dass das Modul die Summe der Originalsätze nennt, die die
   Stelle vor sich hatte (`_pruefstufeFuerModul` im Kern). Ohne diese Regel durfte ein Sprachmodul unter einer Prüfstelle,
   deren Geltung es nicht trägt, in der Lese-App Zusicherungssätze übersetzen: die Lese-App urteilte milder als der Kern.

   `_prueferGeltung` und `_geltungPasst` sind wortgleich mit dem Kern. `_pruefstufeFuerModul` weicht an EINER Stelle ab, und
   die ist entschieden: EINE ANWENDUNG VERLANGT DIE SUMME FÜR JEDE SPRACHE, DIE SIE EINGEBAUT FÜHRT. Der Kern führt je Produkt
   eine Basissprache und verlangt eine Summe. Die Lese-App führt Deutsch und Englisch und verlangt beide,
   `originaleSumme.lesen.de` und `originaleSumme.lesen.en`. Fehlt eine oder weicht eine ab, gibt es keine Prüfer-Stufe. Die
   Lese-App lehnt dabei nichts ab (sie liest eine Datei, sie lässt nichts ein): das Modul bleibt, ohne Zusicherungssätze.
   FOLGE: jede Änderung eines deutschen oder englischen Zusicherungssatzes der Lese-App nimmt allen Sprachmodulen von
   Prüfstellen dort die Stufe, bis die Stelle neu gerechnet hat. Der Beleg der Summen im Repository macht das im Diff sichtbar. */
function _prueferGeltung(certRes) {
  if (certRes && certRes.ausstellerRolle === 'pruefer') return certRes.ausstellerGeltung || null;
  const cs = _blattSubject(certRes);
  return _istPrueferUnterTreuhand(certRes) && cs ? (cs.geltung || null) : null;
}
function _geltungPasst(geltung, modul) {
  if (!geltung) return { passt: false, grund: 'geltung-fehlt' };
  const liste = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim() !== '');
  if (typeof geltung !== 'object' || !liste(geltung.modulTypen) || !liste(geltung.sprachen)) return { passt: false, grund: 'geltung-ungueltig' };
  if (!modul || !geltung.modulTypen.includes(modul.modulTyp)) return { passt: false, grund: 'geltung-modultyp' };
  if (typeof modul.sprache === 'string' && !geltung.sprachen.includes(modul.sprache)) return { passt: false, grund: 'geltung-sprache' };
  return { passt: true, grund: null };
}
/* Die Sprachen, die diese Anwendung ab Werk führt: für jede verlangt sie die Summe der Originalsätze. Seit 23.12.2026 die Sprachen
   der Ab-Werk-Textsatz-Module, kein Literal; ohne Ab-Werk-Modul allein die Kennung der Basissprache. */
function _originaleSprachenLesen() {
  const s = _abWerkTextsaetzeLesen().sprachen;
  return s.length ? s.slice() : [_textsatzSpracheEingebaut()];
}
/* Summe der Zusicherungssätze DIESER Anwendung in einer Sprache: SHA-256 (hex) über das kanonische JSON
   { app: 'lesen', sprache, saetze: [{ k, text }] }, Schlüssel sortiert, fehlender Satz als null. Dieselbe Form wie im Kern, dazu
   die Anwendung in den gerechneten Bytes: eine Summe des Kerns trifft hier nie, auch wenn die Satzmengen einmal gleich wären.
   `texte` nur für Proben. Das Werkzeug der Prüfstelle rechnet dieselbe Summe aus dieser Datei; eine Probe hält beide gleich. */
function _originaleTexteLesen(sprache) {
  const satz = sprache ? _abWerkTextsaetzeLesen().saetze[sprache] : null;
  return satz ? satz.texte : null;
}
async function _originaleSummeLesen(sprache, texte) {
  const t = texte || _originaleTexteLesen(sprache) || {};
  const saetze = [...ZUSICHERUNGS_SCHLUESSEL_LESEN].sort().map((k) => ({ k, text: typeof t[k] === 'string' ? t[k] : null }));
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(_kanonischJSON({ app: 'lesen', sprache, saetze })));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function _originaleSummenLesen() {
  const werte = {};
  for (const sprache of _originaleSprachenLesen()) werte[sprache] = await _originaleSummeLesen(sprache);
  return { app: 'lesen', werte };
}
// summen: { app: 'lesen', werte: { de, en } }. → { stufe, grund }
function _pruefstufeFuerModul(certRes, modul, summen) {
  if (!certRes || !certRes.gueltig) return { stufe: 'extern-ungeprueft', grund: 'kette-ungueltig' };
  const stufe = _modulPruefstufeAusZertifikat(certRes);
  if (stufe !== 'extern-geprueft:pruefer') return { stufe, grund: null };
  const g = _geltungPasst(_prueferGeltung(certRes), modul);
  if (!g.passt) return { stufe: 'extern-ungeprueft', grund: g.grund };
  if (modul && modul.modulTyp === 'textsatz') {
    const jeApp = modul.originaleSumme && summen ? modul.originaleSumme[summen.app] : null;
    for (const sprache of _originaleSprachenLesen()) {
      const summe = jeApp && typeof jeApp === 'object' ? jeApp[sprache] : null;
      if (typeof summe !== 'string' || !summe) return { stufe: 'extern-ungeprueft', grund: 'originale-fehlt' };
      if (!summen || !summen.werte || summe !== summen.werte[sprache]) return { stufe: 'extern-ungeprueft', grund: 'originale-geaendert' };
    }
  }
  return { stufe, grund: null };
}

async function _verifiziereTemplateSignatur(certNutzlast, templateJws, opts) {
  const cs = (certNutzlast && (certNutzlast.credentialSubject || (certNutzlast.vc && certNutzlast.vc.credentialSubject))) || {};
  const anbieterJwk = cs.publicKeyJwk;
  if (!anbieterJwk) return { gueltig: false, grund: 'template-ohne-anbieterschluessel' };
  let tRes;
  try {
    const anbieterKey = await _jwsImportVerifyKey(anbieterJwk);
    tRes = await _verifyJWS(templateJws, anbieterKey, opts);
  } catch (e) {
    return { gueltig: false, grund: 'template-pruef-fehler:' + e.message };
  }
  if (!tRes || !tRes.gueltig) {
    return { gueltig: false, grund: 'template-signatur-ungueltig:' + ((tRes && tRes.grund) || '') };
  }
  return { gueltig: true, nutzlast: tRes.nutzlast, anbieter: cs };
}

/* Die ganze Kette. Ergebnisform wie im Kern: `gueltig`, `abgelaufen`, `templateOk`.
   DIE SCHONFRIST DES KERNS IST HIER NICHT NACHGEBAUT: dort entscheidet der Aufrufer
   (nur für die eingebauten Basis-Vorlagen) über einen Marker. Der Empfänger hat diesen
   Fall nicht — er bekommt fertige Belege und sagt, was er sieht. Ein abgelaufenes
   Zertifikat wird darum als ABGELAUFEN gemeldet und nicht als gültig, und die
   Template-Stufe wird trotzdem gerechnet, damit „abgelaufen" nicht mit „manipuliert"
   zusammenfällt. */
async function verifiziereTemplateKette(certJws, templateJws, opts) {
  let certRes;
  try { certRes = await verifiziereProviderCredential(certJws, opts); }
  catch (e) { return { gueltig: false, grund: 'zertifikat-pruef-fehler:' + e.message }; }
  const certAblauf = CREDENTIAL_TIME.endDate(certRes && certRes.nutzlast);
  // 1F/b2 Schonfrist: Cert ABGELAUFEN, aber Signatur war gültig (_verifyJWS prüft Signatur VOR Ablauf)
  // UND nicht widerrufen → Stufe 2 trotzdem rechnen; templateOk + abgelaufen melden. Der Aufrufer
  // (basisVorlagenVerifizieren, nur Basis) entscheidet über den Marker. Externe (importPlanGeprueft)
  // sehen weiter ein hartes gueltig:false und bleiben abgelaufen.
  if (certRes && !certRes.gueltig && certRes.abgelaufen && !certRes.widerrufen && certRes.nutzlast) {
    const t = await _verifiziereTemplateSignatur(certRes.nutzlast, templateJws, opts);
    return Object.assign({}, t, { gueltig: false, abgelaufen: true, templateOk: !!t.gueltig, certAblauf: certAblauf });
  }
  if (!certRes || !certRes.gueltig) {
    return { gueltig: false, grund: 'zertifikat-ungueltig:' + ((certRes && certRes.grund) || ''),
             abgelaufen: !!(certRes && certRes.abgelaufen), widerrufen: !!(certRes && certRes.widerrufen) };
  }
  return Object.assign({}, await _verifiziereTemplateSignatur(certRes.nutzlast, templateJws, opts), { certAblauf: certAblauf });
}

/* ── Der Prüfstand: welcher Zustand gilt für welches angedockte Feld ───────────────
   VIER ZUSTÄNDE, und der Auftrag nennt den Grund für den vierten: „nicht prüfbar" darf
   weder wie „gültig" noch wie „ungültig" aussehen. Ein Bestandseintrag ohne Beleg ist
   nicht verdächtig — er stammt aus einer Zeit vor Schema 66. Ein manipulierter Beleg
   dagegen ist eine Aussage, und sie muss anders lauten.

     'gueltig'      — Zertifikat und Template-Signatur tragen.
     'abgelaufen'   — Signatur trägt, das Zertifikat ist über seine Gültigkeit hinaus.
     'ungueltig'    — die Signatur trägt NICHT (manipuliert, falscher Anker, kaputt).
     'nicht-pruefbar' — kein Beleg im Depot (Bestandseintrag) oder kein Eintrag zum Feld.

   Rein und ohne UI; wirft nie. Der Rückgabewert ist eine Karte feldId -> Stand, damit
   die Anzeige sie ohne zweite Auflösung lesen kann. */
/* Der angezeigte Anbieter kommt aus dem geprüften Zertifikat (`anbieter` = sein credentialSubject), nie aus einem Feld, das
   das Depot über sich selbst trägt (`importierteVorlagen[].anbieterName` ist Selbstauskunft). Ohne Namen im Zertifikat: null,
   die Anzeige nimmt dann die Fassung „ohne Namen“. */
function _anbieterNameAusKette(r) {
  const a = r && r.anbieter;
  return (a && (a.name || a.anbieterName)) || null;
}
/* Does the signed template name this field as the depot shows it: name, form, answers, columns, link, section and area? `feldIds` is written by the file
   about itself and the definition is not signed, so only this comparison lets a field carry the mark (finding LESE-APP-MARKE-SIGNIERT-FALSCH,
   27.12.2026). A protection that the app added is no difference. Test: tests/lese-app-marke-nur-fuer-signiertes.test.js. */
function _signedFieldAgrees(signed, def) {
  const names = typeof signed.feldname === 'string' ? [signed.feldname] : Object.values(signed.feldname || {}), yesNo = signed.feldtyp === 'jaNein';
  if (!names.includes(def.label) || (yesNo ? 'auswahl' : String(signed.feldtyp || 'text')) !== def.typ) return false;
  const answers = (signed.codeWerte || []).map((c) => [String(c.code), String(c.anzeige != null ? c.anzeige : c.code)]);
  if (!yesNo && Array.isArray(def.optionen) && _kanonischJSON(def.optionen.map((o) => [o.wert, o.label])) !== _kanonischJSON(answers)) return false;
  const columns = signed.unterFelder || [], held = def.unterFelder || [];
  return String(signed.ziel || '').trim() === String(def.ziel || '') && columns.length === held.length && columns.every((c, i) => _signedFieldAgrees(c, held[i]));
}
function _definitionIsSigned(template, def) {
  try {
    return template.felder.some((f) => _signedFieldAgrees(f, def) && (def.abschnitt == null || def.abschnitt === String(f.gruppe || def.label))
      && (!SEKTOR_BY_ID[f.bereich] || f.bereich === def.sektorId));
  } catch (_) { return false; }
}
const _NOT_COVERED = Object.freeze({ zustand: 'nicht-pruefbar', grund: 'nicht-signiert', anbieter: null });
async function vorlagenPruefstandBerechnen(depot, opts) {
  const karte = Object.create(null);
  const definitions = (depot && Array.isArray(depot.feldDefinitionen)) ? depot.feldDefinitionen : [];
  const eintraege = (depot && Array.isArray(depot.importierteVorlagen)) ? depot.importierteVorlagen : [];
  for (const v of eintraege) {
    if (!v || typeof v !== 'object') continue;
    const felder = Array.isArray(v.feldIds) ? v.feldIds : [];
    let stand, template = null;
    if (!v.beleg || !v.beleg.providerCredentialJws || !v.beleg.templateJws) {
      stand = { zustand: 'nicht-pruefbar', grund: 'kein-beleg', anbieter: null };
    } else {
      let r = null;
      try { r = await verifiziereTemplateKette(v.beleg.providerCredentialJws, v.beleg.templateJws, opts); }
      catch (e) { r = { gueltig: false, grund: 'pruef-fehler:' + (e && e.message) }; }
      const anbieter = _anbieterNameAusKette(r);
      if (r && (r.gueltig || r.templateOk)) template = r.nutzlast || {};
      if (r && r.gueltig) stand = { zustand: 'gueltig', anbieter: anbieter, bis: r.certAblauf || null };
      else if (r && r.widerrufen) stand = { zustand: 'widerrufen', anbieter: anbieter };
      else if (r && r.abgelaufen && r.templateOk) stand = { zustand: 'abgelaufen', anbieter: anbieter, bis: r.certAblauf || null };
      else stand = { zustand: 'ungueltig', anbieter: anbieter, grund: (r && r.grund) || null };
    }
    for (const fid of felder) {
      const covered = !template || definitions.every((d) => !d || d.feldId !== fid || _definitionIsSigned(template, d));
      if (covered) karte[fid] = stand;
      else if (!karte[fid]) karte[fid] = _NOT_COVERED;
    }
    if (v.id) karte['vorlage:' + v.id] = stand;
  }
  return karte;
}

/* ── C1 (06.09.2026, "Der Beleg bleibt im Depot") — derselbe Prüfstand für logikModule ──────
   Wörtlicher Nachbau von `vorlagenPruefstandBerechnen` oben, EIN Unterschied: ein logikModul
   ist ein ganzes Dokument, keine Feldgruppe — der Schlüssel der Karte ist darum `m.id`, nicht
   jedes einzelne Feld. Dieselbe Kette (`verifiziereTemplateKette`), unverändert — sie nimmt
   zwei JWS-Strings und einen Zertifikatspfad entgegen, ihr ist gleichgültig, ob die Signatur
   ursprünglich über einer Vorlage oder einem logikModul geleistet wurde.

   DIES IST DER ZWEITE WEG, den U2-ADR-335 verlangt: `modulHerkunftStand` bleibt UNVERÄNDERT
   und sagt weiterhin nie „geprüft" — dieser Prüfstand behauptet nichts aus einem Depot-Feld,
   er PRÜFT eine Signaturkette gegen den eingebetteten Anker. Fällt die Probe „die Lese-App
   sagt HEUTE zu keinem Modul geprüft" (U2-ADR-335 §Konformität) für ein Depot mit gültigem
   Beleg, ist das nach dieser Regel kein Rätsel, sondern das erwartete Ereignis. */
async function logikModulPruefstandBerechnen(depot, opts) {
  const karte = Object.create(null);
  const eintraege = (depot && Array.isArray(depot.logikModule)) ? depot.logikModule : [];
  for (const m of eintraege) {
    if (!m || typeof m !== 'object' || !m.id) continue;
    let stand;
    if (!m.beleg || !m.beleg.providerCredentialJws || !m.beleg.modulSignaturJws) {
      stand = { zustand: 'nicht-pruefbar', grund: 'kein-beleg', anbieter: null };
    } else {
      let r = null;
      try { r = await verifiziereTemplateKette(m.beleg.providerCredentialJws, m.beleg.modulSignaturJws, opts); }
      catch (e) { r = { gueltig: false, grund: 'pruef-fehler:' + (e && e.message) }; }
      const anbieter = _anbieterNameAusKette(r);
      // The signature covers one content. `content` keeps it, so that no other entry with the same identifier shows this mark.
      const content = r && (r.gueltig || r.templateOk) ? _modulFingerabdruck(r.nutzlast) : null;
      if (content && content !== _modulFingerabdruck(m)) stand = _NOT_COVERED;
      else if (r && r.gueltig) stand = { zustand: 'gueltig', anbieter: anbieter, bis: r.certAblauf || null, content };
      else if (r && r.widerrufen) stand = { zustand: 'widerrufen', anbieter: anbieter };
      else if (r && r.abgelaufen && r.templateOk) stand = { zustand: 'abgelaufen', anbieter: anbieter, bis: r.certAblauf || null, content };
      else stand = { zustand: 'ungueltig', anbieter: anbieter, grund: (r && r.grund) || null };
    }
    karte[m.id] = stand;
  }
  return karte;
}

/* ── STRINGS — die Kennungen der Lese-Sicht, ohne Wortlaut ──────────────────────────────────────────────
   Die Texte stehen nicht im Kern. Sie kommen als Ab-Werk-Textsatz-Module (modulTyp `textsatz-lese-app`, Felder sprache, texte, regeln), die der
   Bau aus dem Rezept in den Platz AB_WERK_TEXTSATZ_LESE_APP setzt (U2-ADR-423 Nr. 4: „app-eigen“ heißt ab Werk). Der Kern behält den KENNUNGSRAUM: welche Schlüssel die Lese-App kennt, prüft und anbietet. Ein Modul, das
   einen Schlüssel außerhalb dieser Liste bringt, bekommt `unbekannt` (textsatzModulPruefen). Fehlt ein Text in allen Quellen, steht
   seine Kennung da, kein Wurf. Gleichlauf Liste ↔ Modul: tests/lese-app-sprache-nur-aus-modul.test.js. */
/* LESE-TEXT-SCHLUESSEL:BEGIN — in der Quelldatei leer; vom Bau gefüllt aus tools/ab-werk-listen-modul.json (leseTextSchluessel) */
const LESE_TEXT_SCHLUESSEL = Object.freeze([
]);
/* LESE-TEXT-SCHLUESSEL:END */
const _LESE_TEXT_SCHLUESSEL_MENGE = new Set(LESE_TEXT_SCHLUESSEL);
/* Der Platz für die Textsätze der Lese-App (Liste, je Sprache ein Modul). Hier leer; der Bau setzt die Module des Rezepts ein
   (tools/lib/lese-fertigen.js für die allgemeine Lese-App, tools/produkt-konfektionieren.js je Produkt), unter demselben CSP-Hash und
   derselben Prüfsumme wie der Code. */
/* AB_WERK_TEXTSATZ_LESE_APP:BEGIN */
const AB_WERK_TEXTSATZ_LESE_APP = [];
/* AB_WERK_TEXTSATZ_LESE_APP:END */
/* Die Ab-Werk-Textsätze, je Sprache zusammengeführt: { basis, sprachen, saetze: { <sprache>: { texte, regeln } } }. Reihenfolge wie im
   Rezept; die Sprache des ersten Satzes ist die Basissprache, und je Schlüssel gilt der erste Satz, der ihn trägt. Schlüssel stehen bloß
   (`appName`) oder als Kennung (`strings:appName.text`). OHNE Ab-Werk-Modul (nackter Kern im Repo): kein Satz, jeder Text zeigt seine
   Kennung, damit eine Datei lesbar und jeder Knopf bedienbar bleibt. Die Basissprache ist dann 'de' — nicht als Sprache eines Textes,
   sondern als Kennung des Kennungsraums: der Riegel `reserviert` (textsatzModulPruefen) hält sie frei. */
const _ABWERK_TEXTSATZ_LESEN = { stand: null };
/* Die Signatur der Ab-Werk-Textsätze DIESER Anwendung (19.12.2026): `textsatz-lese-app`, nicht `textsatz`. Unter
   `textsatz` liefert dasselbe Rezept die Sätze der Haupt-App und des Studios ab Werk; die Lese-App nimmt sie nicht. Sprachmodule aus
   einem Depot oder Bündel bleiben `textsatz` (textsatzModulPruefen, _pruefstufeFuerModul). */
const ABWERK_TEXTSATZ_TYP_LESEN = 'textsatz-lese-app';
function _abWerkTextsaetzeLesen() {
  if (_ABWERK_TEXTSATZ_LESEN.stand) return _ABWERK_TEXTSATZ_LESEN.stand;
  const liste = Array.isArray(AB_WERK_TEXTSATZ_LESE_APP) ? AB_WERK_TEXTSATZ_LESE_APP : [];
  const saetze = Object.create(null), sprachen = [];
  let rueckfall = null;
  for (const m of liste) {
    if (!m || typeof m !== 'object' || m.modulTyp !== ABWERK_TEXTSATZ_TYP_LESEN || typeof m.sprache !== 'string' || !m.sprache.trim()) continue;
    if (!m.texte || typeof m.texte !== 'object' || Array.isArray(m.texte)) continue;
    const sprache = m.sprache.trim();
    if (m.rueckfallsprache === true && rueckfall === null) rueckfall = sprache;
    if (!saetze[sprache]) { saetze[sprache] = { texte: Object.create(null), regeln: Object.create(null) }; sprachen.push(sprache); }
    const satz = saetze[sprache];
    for (const k of Object.keys(m.texte)) {
      const form = /^strings:([A-Za-z0-9_]+)\.text$/.exec(k);
      const schluessel = form ? form[1] : k;
      if (!Object.prototype.hasOwnProperty.call(satz.texte, schluessel)) satz.texte[schluessel] = m.texte[k];
    }
    if (m.regeln && typeof m.regeln === 'object' && !Array.isArray(m.regeln)) {
      for (const k of Object.keys(m.regeln)) if (!Object.prototype.hasOwnProperty.call(satz.regeln, k)) satz.regeln[k] = m.regeln[k];
    }
  }
  for (const s of sprachen) { Object.freeze(saetze[s].texte); Object.freeze(saetze[s].regeln); Object.freeze(saetze[s]); }
  const stand = Object.freeze({ rueckfall, basis: sprachen.length ? sprachen[0] : 'und', sprachen: Object.freeze(sprachen.slice()), saetze: Object.freeze(saetze) });
  _ABWERK_TEXTSATZ_LESEN.stand = stand;
  return stand;
}
/* Die Basissprache dieser Anwendung (vormals eine Konstante mit dem Literal 'de'): die Sprache des ersten Ab-Werk-Textsatzes. */
function _textsatzSpracheEingebaut() { return _abWerkTextsaetzeLesen().basis; }
/* Ihre Sprachkennung mit Land, wie der Ab-Werk-Textsatz sie in seinen Regeln nennt; ohne Angabe der Sprachcode. */
function _textsatzSprachkennungAbWerk() {
  const stand = _abWerkTextsaetzeLesen(), satz = stand.saetze[stand.basis];
  return (satz && typeof satz.regeln.sprachkennung === 'string' && satz.regeln.sprachkennung) || stand.basis;
}
/* Die Sprache, die für jede andere einspringt, bevor die Basissprache gilt: der Ab-Werk-Satz mit `rueckfallsprache: true`; null ohne. */
function _textsatzRueckfallspracheLesen() { return _abWerkTextsaetzeLesen().rueckfall; }
/* Ein Text des Ab-Werk-Satzes einer Sprache, bloßer Schlüssel; null, wenn der Satz ihn nicht trägt. */
function _abWerkTextLesen(sprache, schluessel) {
  const satz = sprache ? _abWerkTextsaetzeLesen().saetze[sprache] : null;
  return satz && Object.prototype.hasOwnProperty.call(satz.texte, schluessel) ? satz.texte[schluessel] : null;
}

/* ── Der Textsatz erreicht den Empfänger (Glied 8 · U2-ADR-141 auf der Lese-Seite) ──────
   DER BEFUND, gemessen vor dem Bau: von den fünf andockbaren Registern erreichte GENAU EINES
   die Lese-App — `feldDefinitionen` (U2-ADR-037, seit A276/A277 auch unbeschädigt).
   `textsatzModule`, `rechtsraumModule`, `institutionsArten` und `importierteVorlagen` kamen im
   ganzen Empfänger NULL Mal vor. Ein Depot, dessen Beschriftungen die Bürgerin ausgetauscht hat,
   sprach beim Empfänger wieder die eingebaute Sprache — ohne Hinweis, ohne Fehler.

   WAS HIER GEBAUT IST UND WAS NICHT: die LEITUNG, nicht das Heben. Die Kennungen, die dieser
   Satz heute bedienen kann, sind die der Zeichenketten-Tabelle (`strings:<schlüssel>.text`) —
   genau der Raum, den auch der Kern heute bedient. Die Beschriftungen der Bereiche, Sektionen
   und Felder tragen in BEIDEN Anwendungen noch keine Kennung; das ist Gegenstand des Hebens in
   Tranchen und wird hier nicht vorweggenommen.

   WARUM DIE PRÜFUNG NICHT AUS DEM KERN KOPIERT IST: die Lese-App hat keinen eingebauten
   Textsatz-Katalog. Ihr bekannter Kennungsraum ist ihre EIGENE Tabelle — eine kopierte
   Katalogliste wäre ein zweites Register über dieselbe Sache und liefe auseinander. */
let _TEXTSATZ_MODUL_REGISTRY = Object.create(null);
let _TEXTSATZ_MODUL_SPRACHE = null;
// A479 — die Regeln je Sprache, getrennt von der Text-Registry (dieselbe Trennung wie im Kern
// vor Glied 4: ein zweiter, flacher Namensraum statt einer Umformung der bestehenden Struktur).
let _TEXTSATZ_MODUL_REGELN = Object.create(null);

/* Welche Kennungen dieser Empfänger überhaupt bedienen kann. Aus der eigenen Tabelle
   abgeleitet, nicht danebengepflegt: ein Text, den die Lese-App nicht führt, kann sie auch
   nicht ersetzen — und ein Modul, das ihn mitbringt, bekommt das NAMENTLICH gesagt. */
/* ZUSICHERUNGS-SCHLUESSEL:BEGIN — generierter Bereich (tools/zusicherungs-schluessel-erheben.js) */
/* ERZEUGT, nicht von Hand gepflegt — und der Grund dafür ist der Gegenstand selbst.
   Eine von Hand gepflegte Sperrliste bewacht die Landkarte ihres Erbauers: sie schützt, woran er
   gedacht hat, und schweigt über den Satz, der morgen dazukommt. Beim ersten Lauf standen sechs
   `vorlage*`-Schlüssel in der erhobenen Menge, an die niemand gedacht hatte.

   ABGELEITET AUS DEM BAU, nicht aus einem Urteil über Wortlaute: die Anwendung markiert ihre
   Zustands-Aussagen im Markup selbst — sie stehen in Blöcken mit eigener Klasse
   (`klartext-warn`, `herkunft-marke`, `stand-marke`, `vorlage-marke`, `logikmodul-marke`). Die
   Klasse ist da, WEIL
   der Block über den Zustand spricht.

   DIE GRENZE DER ERHEBUNG, benannt statt verschwiegen: eine NEUE Zustands-Klasse fände sie nicht
   von selbst. Dagegen steht ihre Gegenprobe — jede Klasse, die die Warn-Farbvariablen trägt, muss
   im Anker stehen. Der Anker ist bewacht, nicht geglaubt. */
const ZUSICHERUNGS_SCHLUESSEL_LESEN = Object.freeze([
]);
/* ZUSICHERUNGS-SCHLUESSEL:END */
/* SCHUTZ-SCHLUESSEL-LESEN:BEGIN — generierter Bereich (tools/schutz-schluessel-erheben.js) */
const SCHUTZ_SCHLUESSEL_LESEN = new Set([
]);
/* SCHUTZ-SCHLUESSEL-LESEN:END */
/* REZEPT-FINGERABDRUECKE-LESEN:BEGIN — generierter Bereich (tools/rezept-fingerabdruecke-erheben.js) */
const REZEPT_FINGERABDRUECKE_LESEN = new Set([
]);
/* REZEPT-FINGERABDRUECKE-LESEN:END */
/* ABWERK-FRUEHERE-FASSUNGEN-LESEN:BEGIN — generierter Bereich (Erzeuger der früher ausgelieferten Fassungen) */
const ABWERK_FRUEHERE_FASSUNGEN_LESEN = new Set([
]);
/* ABWERK-FRUEHERE-FASSUNGEN-LESEN:END */
/* BEREICHSSTRUKTUREN-AUSGELIEFERT-LESEN:BEGIN — generierter Bereich (Erzeuger der ausgelieferten Bereichsdefinitionen) */
const BEREICHSSTRUKTUREN_AUSGELIEFERT_LESEN = new Set([
]);
/* BEREICHSSTRUKTUREN-AUSGELIEFERT-LESEN:END */
/* BEREICHSTEXTE-AUSGELIEFERT-LESEN:BEGIN — generierter Bereich (Erzeuger der ausgelieferten Bereichsdefinitionen) */
const BEREICHSTEXTE_AUSGELIEFERT_LESEN = new Set([
]);
/* BEREICHSTEXTE-AUSGELIEFERT-LESEN:END */
/* ABWERK-SCHUTZ-ZURUECKGEZOGEN-LESEN:BEGIN — generierter Bereich (Rücknahme-Wächter der früher ausgelieferten Schutztexte) */
const ABWERK_SCHUTZ_ZURUECKGEZOGEN_LESEN = new Map([
]);
/* ABWERK-SCHUTZ-ZURUECKGEZOGEN-LESEN:END */

/* Ein Satz, mit dem die Anwendung etwas über ihren EIGENEN ZUSTAND aussagt, ist kein Inhalt —
   er ist Verhalten, und Verhalten gehört dem Gerüst (Grenze Gestaltung/Fachlichkeit: „das Modul
   liefert Werte und Bedeutung, das Gerüst besitzt Rollen und Verhalten").

   GEMESSEN, warum das nötig wurde (06.09.2026): ein fremdes Textsatz-Modul mit `sprache: 'en'`
   setzte `strings:klartextHinweis.text` und `strings:herkunftSatzTeilweise.text` — beide wurden
   übernommen. Der englischsprachige Empfänger las danach „This file is securely encrypted." über
   einer unverschlüsselten Datei und „All entries come from verified sources." über ungeprüften
   Erweiterungen. Er hat kein Original, gegen das er das halten könnte.

   Der bestehende Riegel trug nur die halbe Strecke: `sprache === 'de'` wird als `reserviert`
   abgewiesen, die eingebaute deutsche Fassung ist unantastbar. Für jede ANDERE Sprache galt das
   nicht — also für genau die, um die es bei einer offenen Sprachachse geht: Englisch, Arabisch,
   Georgisch, Chinesisch, afrikanische Sprachen.

   DIE FOLGE (Stand bis 19.09.2026, bewusst in Kauf genommen): ein Zusicherungs-Satz bleibt
   deutsch, wenn die App für die Sprache des Depots keine eigene Fassung trägt. Richtig ist eine
   falsche Sprache; falsch wäre eine falsche Aussage. Englisch trägt die App selbst
   (englisches Ab-Werk-Textsatz-Modul); jede weitere Sprache wäre dort eine Ergänzung, nie eine des
   Moduls.

   KORREKTUR 19./20.09.2026 (Rückfall-Reihenfolge Modulsprache → Englisch → Deutsch, s.
   STRINGS-Proxy get() und tests/textsatz-rueckfall-eigene-sprache.test.js): die obige Folge gilt
   nicht mehr uneingeschränkt. Ohne eigene Fassung der Depot-Sprache zeigt auch ein
   Zusicherungs-Satz zuerst Englisch (sichtbar mit „[English]" markiert, s. Kommentar an
   `_textsatzRueckfallMarkieren`), erst wenn auch das fehlt Deutsch. Die falsche Aussage bleibt
   ausgeschlossen — jetzt durch die sichtbare Sprachmarke, nicht mehr durch den Ausschluss von
   Englisch als Zwischenstufe. */
function _istZusicherungsKennung(kennung) {
  if (typeof kennung !== 'string') return false;
  if (!kennung.startsWith('strings:') || !kennung.endsWith('.text')) return false;
  // Die Liste steht nicht in der Quelldatei, der Bau setzt sie ein. Ohne sie gilt jeder Satz als Zusicherung, nie keiner.
  if (!ZUSICHERUNGS_SCHLUESSEL_LESEN.length) return true;
  return ZUSICHERUNGS_SCHLUESSEL_LESEN.indexOf(kennung.slice('strings:'.length, -'.text'.length)) >= 0;
}
