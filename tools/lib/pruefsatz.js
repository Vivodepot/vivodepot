'use strict';
/* ════════════════════════════════════════════════════════════════════════════════════════════════
   pruefsatz.js — der signierte Prüfsatz je Fassung und Produkt (15.12.2026)
   ────────────────────────────────────────────────────────────────────────────────────────────────
   WOZU. Eine ausgelieferte Produktdatei trägt keine eigene Signatur. Ihr SHA-256 steht im signierten
   Rezept, und das Rezept bleibt intern (es zeigt die Zusammenstellung des Produkts). Der Prüfsatz ist
   die öffentliche Aussage dazu: Fassung, Produkt, SHA-256 der Produktdatei und der gemeinsamen
   Programmdatei, Ende der Sicherheitsaktualisierungen. Er trägt keine Modulnamen, keine Pfade und
   keine Shop-Kennung. Er entsteht im selben Signierlauf wie die Rezepte, aus den Bytes des Rezepts,
   das der Lauf gerade mit dem Baum abgeglichen hat.

   DIE KETTE (zweistufig, fällt geschlossen aus):
     1. Anker → Ausgabestelle: `ausstellerZertifikatJws` ist vom Anker signiert (nur alg EdDSA),
        `anbieterTyp` ist die Ausgabestelle, `rolle` ist `rezept` (Übergang: ohne `rolle` bis
        OHNE_ROLLE_BIS und nur für die Schlüssel in UEBERGANG_AUSGABESTELLEN).
     2. Ausgabestelle → Prüfsatz: Signatur mit dem Schlüssel aus dem Zertifikat (ES256 oder EdDSA),
        `typ` ist PRUEFSATZ_TYP, `produktPruefsumme` ist der SHA-256 der vorgelegten Datei, bei einer Datei mit
        Manifest-Platz der mit leerem Platz; das Manifest darin wird gegen denselben Schlüssel geprüft.
   Den Anker prüft, wer ihn kennt: sein RFC-7638-Thumbprint steht in SECURITY.md, Abschnitt 1.

   ZEIT. Der Prüfsatz sagt etwas über eine Datei, die sich nicht mehr ändert; er läuft nicht ab.
   Geprüft wird, dass er innerhalb der Gültigkeit des Zertifikats ausgestellt wurde (`validFrom`
   zwischen Beginn und Ende des Zertifikats) und nicht in der Zukunft liegt. Grenze: Wer den
   Ausgabe-Schlüssel nach Ablauf des Zertifikats in die Hand bekäme, könnte ein früheres
   `validFrom` eintragen; dagegen hilft nur ein Widerruf, den dieser Prüfweg heute nicht kennt.

   Keine Abhängigkeit außer node:crypto: das Werkzeug soll jede Stelle nachfahren können.
   ════════════════════════════════════════════════════════════════════════════════════════════════ */
const crypto = require('node:crypto');

const PRUEFSATZ_TYP = 'vivodepot/pruefsatz';
const AUSGABESTELLE_ANBIETERTYP = 'vivodepot/ausgabestelle';
const REZEPT_ROLLE = 'rezept';
const OHNE_ROLLE_BIS = '2027-08-23T00:00:00Z';
const UEBERGANG_AUSGABESTELLEN = Object.freeze(['2Q91vXXeMOVkMUxt7ELScUslvZ-xVU8ImTxzGnyryK4']);
const ANKER_ALG = 'EdDSA';
const UHR_VERSATZ_MS = 5 * 60 * 1000;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const SLUG_MUSTER = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function sha256Hex(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

/* RFC 7638: SHA-256 über die Pflicht-Member in lexikografischer Reihenfolge, base64url. */
function jwkThumbprint(jwk) {
  if (!jwk || typeof jwk !== 'object') return '';
  let kanon;
  if (jwk.kty === 'OKP') kanon = { crv: jwk.crv, kty: jwk.kty, x: jwk.x };
  else if (jwk.kty === 'EC') kanon = { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y };
  else return '';
  return crypto.createHash('sha256').update(JSON.stringify(kanon)).digest('base64url');
}

/* Der Thumbprint des Ankers, wie SECURITY.md ihn in Abschnitt 1 nennt, oder null. */
function ankerThumbprintAusSecurity(text) {
  const m = /\*\*Fingerprint \(RFC-7638 JWK-Thumbprint, base64url\):\*\*\s*`([A-Za-z0-9_-]{43})`/.exec(String(text || ''));
  return m ? m[1] : null;
}

/* Der Anker, wie die App ihn trägt (vivodepot.html, TRUST_AUTHORITY_PUBLIC_JWK), oder null. */
function ankerAusKern(html) {
  const m = /const TRUST_AUTHORITY_PUBLIC_JWK = Object\.freeze\(\{([\s\S]*?)\}\);/.exec(String(html || ''));
  if (!m) return null;
  const feld = (n) => { const f = new RegExp(n + ":\\s*'([^']*)'").exec(m[1]); return f ? f[1] : undefined; };
  const jwk = { kty: feld('kty'), crv: feld('crv'), x: feld('x') };
  return jwk.kty === 'OKP' && jwk.crv === 'Ed25519' && jwk.x ? jwk : null;
}

function _b64uJson(teil) {
  return JSON.parse(Buffer.from(String(teil), 'base64url').toString('utf8'));
}

/* Prüft ein JWS in Kompaktform gegen einen öffentlichen JWK. Gibt { gueltig, kopf, nutzlast, grund }. */
function jwsPruefen(jws, jwk, { erlaubteAlgs }) {
  const teile = typeof jws === 'string' ? jws.trim().split('.') : [];
  if (teile.length !== 3 || teile.some((t) => !/^[A-Za-z0-9_-]*$/.test(t))) return { gueltig: false, grund: 'kein JWS in Kompaktform' };
  let kopf; let nutzlast;
  try { kopf = _b64uJson(teile[0]); nutzlast = _b64uJson(teile[1]); } catch { return { gueltig: false, grund: 'Kopf oder Nutzlast nicht lesbar' }; }
  if (!kopf || typeof kopf !== 'object' || !nutzlast || typeof nutzlast !== 'object') return { gueltig: false, grund: 'Kopf oder Nutzlast nicht lesbar' };
  if (Object.prototype.hasOwnProperty.call(kopf, 'crit')) return { gueltig: false, grund: 'crit im Kopf wird nicht angenommen' };
  if (!erlaubteAlgs.includes(kopf.alg)) return { gueltig: false, grund: 'alg „' + kopf.alg + '“ ist hier nicht zugelassen' };
  if (!teile[2]) return { gueltig: false, grund: 'die Signatur fehlt' };
  let schluessel;
  try {
    if (kopf.alg === 'EdDSA' && !(jwk.kty === 'OKP' && jwk.crv === 'Ed25519')) return { gueltig: false, grund: 'alg EdDSA passt nicht zum Schlüssel' };
    if (kopf.alg === 'ES256' && !(jwk.kty === 'EC' && jwk.crv === 'P-256')) return { gueltig: false, grund: 'alg ES256 passt nicht zum Schlüssel' };
    const oeffentlich = jwk.kty === 'OKP' ? { kty: 'OKP', crv: jwk.crv, x: jwk.x } : { kty: 'EC', crv: jwk.crv, x: jwk.x, y: jwk.y };
    schluessel = crypto.createPublicKey({ key: oeffentlich, format: 'jwk' });
  } catch { return { gueltig: false, grund: 'Schlüssel nicht lesbar' }; }
  const daten = Buffer.from(teile[0] + '.' + teile[1], 'ascii');
  const signatur = Buffer.from(teile[2], 'base64url');
  let ok = false;
  try {
    ok = kopf.alg === 'EdDSA'
      ? crypto.verify(null, daten, schluessel, signatur)
      : signatur.length === 64 && crypto.verify('sha256', daten, { key: schluessel, dsaEncoding: 'ieee-p1363' }, signatur);
  } catch { ok = false; }
  if (!ok) return { gueltig: false, grund: 'Signatur ungültig' };
  return { gueltig: true, kopf, nutzlast };
}

function _zeit(wert) {
  return typeof wert === 'string' ? Date.parse(wert) : NaN;
}

/* Die Nutzlast eines Prüfsatzes aus den Bytes eines (abgeglichenen) Rezepts, oder null, wenn das Rezept
   kein vorgebautes Produkt nennt (dann gibt es keine Produktdatei, deren Prüfsumme der Satz trüge). */
function pruefsatzNutzlast(rezeptBytes, { jetzt, ausstellerZertifikatJws }) {
  const r = JSON.parse(Buffer.from(rezeptBytes).toString('utf8'));
  if (r.lieferart !== 'vorgebaut' || !SHA256_HEX.test(String(r.produktPruefsumme || ''))) return null;
  const stand = /^kern\/v(\d{1,6})\.html$/.exec(String(r.kernStand || ''));
  if (!stand) throw new Error('Rezept „' + r.slug + '“: kernStand „' + r.kernStand + '“ nennt keine Fassung — kein Prüfsatz.');
  if (!SLUG_MUSTER.test(String(r.slug || ''))) throw new Error('Rezept ohne gültigen Slug — kein Prüfsatz.');
  if (!SHA256_HEX.test(String(r.kernPruefsumme || ''))) throw new Error('Rezept „' + r.slug + '“ ohne kernPruefsumme — kein Prüfsatz.');
  return {
    typ: PRUEFSATZ_TYP,
    fassung: 'v1.0.' + stand[1],
    slug: r.slug,
    produktPruefsumme: r.produktPruefsumme,
    kernPruefsumme: r.kernPruefsumme,
    sicherheitBis: r.sicherheitBis || null,
    validFrom: jetzt.toISOString(),
    ausstellerZertifikatJws,
  };
}

/* Im Platz des Release-Manifests steht nichts oder das Manifest genau dieser Fassung, signiert von der Stelle des Prüfsatzes (beide
   entstehen im selben Lauf, unter einem Zertifikat).
   Gibt den Grund der Abweisung oder null; ein Platz in falscher Form wirft. */
function _platzGrund(datei, { zertifikatJws, publicKeyJwk, fassung }) {
  const RM = require('./release-manifest-werkzeug.js');
  const text = datei.toString('utf8');
  if (!text.includes(RM.PLATZ_OEFFNER)) return null;   // Fassungen ohne Platz
  if (!Buffer.from(text, 'utf8').equals(datei)) return 'die Datei ist kein gültiges UTF-8';
  const platz = RM.platzLesen(text);
  if (platz === null) return null;
  if (platz.zertifikatJws !== zertifikatJws) return 'das Manifest im Platz nennt nicht das Zertifikat des Prüfsatzes';
  const m = jwsPruefen(platz.manifestJws, publicKeyJwk, { erlaubteAlgs: ['ES256'] });
  if (!m.gueltig) return 'das Manifest im Platz trägt nicht: ' + m.grund;
  const { nutzlast } = RM.manifestJwsLesen(platz.manifestJws);
  if ('v1.0.' + String(nutzlast.fassung).slice(1) !== fassung) return 'das Manifest im Platz nennt eine andere Fassung (' + nutzlast.fassung + ')';
  return null;
}

/* Prüft einen Prüfsatz gegen den Anker und, wenn gegeben, gegen die Bytes einer Datei. Wirft nie.
   Ergebnis: { gueltig: true, nutzlast, stelle } oder { gueltig: false, grund }. */
function pruefsatzPruefen({ jwsText, dateiBytes = null, ankerJwk, jetzt = new Date(), uebergangAusgabestellen = UEBERGANG_AUSGABESTELLEN }) {
  if (!ankerJwk) return { gueltig: false, grund: 'kein Anker angegeben' };
  let roh;
  try { roh = _b64uJson(String(jwsText || '').trim().split('.')[1]); } catch { return { gueltig: false, grund: 'der Prüfsatz ist kein lesbares JWS' }; }
  if (!roh || typeof roh.ausstellerZertifikatJws !== 'string') return { gueltig: false, grund: 'der Prüfsatz trägt kein Ausgabestellen-Zertifikat' };

  const zert = jwsPruefen(roh.ausstellerZertifikatJws, ankerJwk, { erlaubteAlgs: [ANKER_ALG] });
  if (!zert.gueltig) return { gueltig: false, grund: 'Ausgabestellen-Zertifikat trägt nicht am Anker: ' + zert.grund };
  const z = zert.nutzlast;
  const cs = z.credentialSubject || {};
  if (cs.anbieterTyp !== AUSGABESTELLE_ANBIETERTYP) return { gueltig: false, grund: 'das Zertifikat ist keine Ausgabestelle' };

  const satz = jwsPruefen(jwsText, cs.publicKeyJwk || {}, { erlaubteAlgs: ['ES256', 'EdDSA'] });
  if (!satz.gueltig) return { gueltig: false, grund: 'Prüfsatz-Signatur trägt nicht: ' + satz.grund };
  const n = satz.nutzlast;
  if (n.typ !== PRUEFSATZ_TYP) return { gueltig: false, grund: 'typ „' + n.typ + '“ ist kein Prüfsatz' };
  if (n.ausstellerZertifikatJws !== roh.ausstellerZertifikatJws) return { gueltig: false, grund: 'Zertifikat in der Nutzlast weicht ab' };
  if (!/^v1\.0\.\d{1,6}$/.test(String(n.fassung)) || !SLUG_MUSTER.test(String(n.slug))
    || !SHA256_HEX.test(String(n.produktPruefsumme)) || !SHA256_HEX.test(String(n.kernPruefsumme))) {
    return { gueltig: false, grund: 'Fassung, Produkt oder Prüfsumme fehlt oder ist nicht lesbar' };
  }

  const ausgestellt = _zeit(n.validFrom);
  const beginn = _zeit(z.validFrom !== undefined ? z.validFrom : z.issuanceDate);
  const ende = _zeit(z.expirationDate !== undefined ? z.expirationDate : z.validUntil);
  if (Number.isNaN(ausgestellt)) return { gueltig: false, grund: 'der Prüfsatz nennt kein lesbares Ausstellungsdatum (validFrom)' };
  if (Number.isNaN(ende)) return { gueltig: false, grund: 'das Zertifikat nennt kein lesbares Ende' };
  if (ausgestellt > jetzt.getTime() + UHR_VERSATZ_MS) return { gueltig: false, grund: 'der Prüfsatz ist in der Zukunft ausgestellt (' + n.validFrom + ')' };
  if (!Number.isNaN(beginn) && ausgestellt < beginn) return { gueltig: false, grund: 'der Prüfsatz ist vor Beginn des Zertifikats ausgestellt' };
  if (ausgestellt > ende) return { gueltig: false, grund: 'der Prüfsatz ist nach Ende des Zertifikats ausgestellt' };

  const imUebergang = cs.rolle === undefined && ausgestellt < Date.parse(OHNE_ROLLE_BIS)
    && uebergangAusgabestellen.includes(jwkThumbprint(cs.publicKeyJwk));
  if (cs.rolle !== REZEPT_ROLLE && !imUebergang) return { gueltig: false, grund: 'das Zertifikat trägt rolle „' + cs.rolle + '“, nicht „' + REZEPT_ROLLE + '“' };

  // Release-Manifest (19.12.2026, tools/lib/release-manifest.js): eine Produktdatei trägt das Manifest im Platz, der Prüfsatz nennt
  // die Prüfsumme mit LEEREM Platz. Ein Platz in falscher Form ist keine Datei dieser Fassung, und sein Inhalt wird für sich geprüft.
  if (dateiBytes !== null) {
    let ohnePlatz;
    try {
      const datei = Buffer.from(dateiBytes);
      ohnePlatz = require('./release-manifest-werkzeug.js').platzLeerenFallsDa(datei);
      const grund = _platzGrund(datei, { zertifikatJws: roh.ausstellerZertifikatJws, publicKeyJwk: cs.publicKeyJwk, fassung: n.fassung });
      if (grund) return { gueltig: false, grund };
    } catch (e) {
      return { gueltig: false, grund: 'der Manifest-Platz der Datei ist nicht lesbar (' + (e && e.message) + ')' };
    }
    if (sha256Hex(ohnePlatz) !== n.produktPruefsumme) {
      return { gueltig: false, grund: 'die Datei hat einen anderen SHA-256 als der Prüfsatz nennt (' + sha256Hex(ohnePlatz).slice(0, 16) + '… statt ' + n.produktPruefsumme.slice(0, 16) + '…)' };
    }
  }
  return { gueltig: true, nutzlast: n, stelle: { thumbprint: jwkThumbprint(cs.publicKeyJwk), bis: z.expirationDate || z.validUntil } };
}

module.exports = {
  PRUEFSATZ_TYP, AUSGABESTELLE_ANBIETERTYP, REZEPT_ROLLE, OHNE_ROLLE_BIS, UEBERGANG_AUSGABESTELLEN,
  sha256Hex, jwkThumbprint, ankerThumbprintAusSecurity, ankerAusKern, jwsPruefen, pruefsatzNutzlast, pruefsatzPruefen,
};
