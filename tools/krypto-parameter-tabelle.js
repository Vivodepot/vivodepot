#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Krypto-Parameter in SECURITY.md — aus dem Code erzeugt (04.10.2026)
   ────────────────────────────────────────────────────────────────────────────
   Die Krypto-Parameter standen verteilt in ADRs, FAQ, STANDARDS.md und auf der
   Website, eine Angabe wich vom Code ab (Salt-Länge), und eine ADR beschrieb
   eine Krypto-Version, die der Code nicht mehr liest. Diese Tabelle wird aus
   `vivodepot.html` und `vivodepot-lesen.html` gelesen, nicht geschrieben.

   Jeder Wert kommt über einen festen Anker aus dem Code. Trifft ein Anker nicht
   (oder nicht genau einmal), bricht der Bau ab — es gibt keinen Leerwert und
   keinen Rückfall auf einen alten Text. Die Code-Stelle steht als Konstante
   bzw. Funktion, nicht als Zeilennummer: sonst wäre der Block nach jedem
   Kern-Commit veraltet.

   Bauform wie `fassungen-register.js`:
     node tools/krypto-parameter-tabelle.js --build    schreibt den Block in SECURITY.md und SECURITY_en.md
     node tools/krypto-parameter-tabelle.js --check    Block ≠ Erzeugung oder Anker fehlt → Exit 1 (beide Dateien)
     --kern <datei> --lesen <datei> --security <datei> --security-en <datei>  prüft andere Dateien (Probe)
   Englisch (08.11.2026): dieselben Anker, die Beschreibung je Sprache geschrieben; die Werte stehen nur einmal hier.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const ANFANG = '<!-- krypto-parameter:anfang — erzeugt von tools/krypto-parameter-tabelle.js --build, nicht von Hand ändern -->';
const ENDE = '<!-- krypto-parameter:ende -->';

// Genau ein Treffer, sonst Abbruch mit dem Namen des Ankers.
function eins(text, muster, name) {
  const alle = [...text.matchAll(new RegExp(muster.source, muster.flags.includes('g') ? muster.flags : muster.flags + 'g'))];
  if (alle.length !== 1) throw new Error('Anker „' + name + '“ trifft ' + alle.length + '-mal statt einmal');
  return alle[0];
}

// Der Rumpf einer Top-Level-Funktion bis zur nächsten Top-Level-Deklaration.
function rumpf(text, name) {
  const m = eins(text, new RegExp('^(?:async )?function ' + name + '\\(', 'm'), 'function ' + name);
  const rest = text.slice(m.index);
  const ende = rest.slice(1).search(/\n(?:async function |function |const |let |\/\*)/);
  return ende < 0 ? rest : rest.slice(0, ende + 1);
}

function zahl(text, muster, name) { return Number(eins(text, muster, name)[1]); }

function gleich(werte, name) {
  if (new Set(werte.map(String)).size !== 1) throw new Error('Anker „' + name + '“ uneinheitlich: ' + werte.join(' / '));
  return werte[0];
}

const c = (s) => '`' + s + '`';

/* Rein: Kern- und Lese-App-Text → Zeilen [Angabe, Wert, Code-Stelle, Auflage], deutsch (SECURITY.md) oder englisch
   (SECURITY_en.md, seit 08.11.2026). Beide Sprachen lesen dieselben Anker; nur die Beschreibung ist je Sprache geschrieben. */
function zeilen(kern, lesen, sprache = 'de') {
  const iter = zahl(kern, /^const PBKDF2_ITERATIONS = (\d+);/m, 'PBKDF2_ITERATIONS');
  const iterLesen = zahl(lesen, /^const PBKDF2_ITERATIONS = (\d+);/m, 'PBKDF2_ITERATIONS (Lese-App)');
  gleich([iter, iterLesen], 'PBKDF2_ITERATIONS Kern/Lese-App');
  const bits = zahl(kern, /^const HKDF_KEY_LENGTH_BITS = (\d+);/m, 'HKDF_KEY_LENGTH_BITS');
  const hash = eins(rumpf(kern, 'deriveMasterBits'), /name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: '(SHA-\d+)'/, 'deriveMasterBits')[1];
  const hkdfHash = eins(kern, /^const HKDF_HASH = '(SHA-\d+)';/m, 'HKDF_HASH')[1];

  const saltAnlegen = zahl(rumpf(kern, 'depotAnlegen'), /const pbkdf2Salt = crypto\.getRandomValues\(new Uint8Array\((\d+)\)\)/, 'depotAnlegen pbkdf2Salt');
  // S6 (30.10.2026): Anker- und Sub-Wechsel salzen im gemeinsamen Kern.
  const saltWechsel = zahl(rumpf(kern, '_passwortWechselKern'), /const pbkdf2Salt = crypto\.getRandomValues\(new Uint8Array\((\d+)\)\)/, '_passwortWechselKern pbkdf2Salt');
  const pbkdf2Salt = gleich([saltAnlegen, saltWechsel], 'PBKDF2-Salt');

  const depotSalt = zahl(kern, /^const SUBDEPOT_CRYPTO_SALT_LENGTH_BYTES = (\d+);/m, 'SUBDEPOT_CRYPTO_SALT_LENGTH_BYTES');
  const infoDepot = eins(kern, /^const HKDF_INFO_DEPOT_V2_PREFIX = '([^']+)';/m, 'HKDF_INFO_DEPOT_V2_PREFIX')[1];
  const infoAdresse = eins(kern, /^const HKDF_INFO_ADRESSE_V4_PREFIX = '([^']+)';/m, 'HKDF_INFO_ADRESSE_V4_PREFIX')[1];
  const infoHalter = eins(kern, /^const HKDF_INFO_HALTER_SIGNATUR_V4_PREFIX = '([^']+)';/m, 'HKDF_INFO_HALTER_SIGNATUR_V4_PREFIX')[1];
  const infoAntwort = eins(kern, /^const ANTWORT_SCHLUESSEL_INFO_PRAEFIX = '([^']+)';/m, 'ANTWORT_SCHLUESSEL_INFO_PRAEFIX')[1];
  const infoVerzeichnis = eins(kern, /^const HKDF_INFO_AUSSENABLAGE_VERZEICHNIS_V1 = '([^']+)';/m, 'HKDF_INFO_AUSSENABLAGE_VERZEICHNIS_V1')[1];
  // Nachtrag U2-ADR-457 (02.11.2026): der SD-JWT-Export nimmt einen Schlüssel je Ausgabe aus Zufall.
  const jeAusgabeBytes = zahl(rumpf(kern, 'sdjwtSchluesselJeAusgabe'), /crypto\.getRandomValues\(new Uint8Array\((\d+)\)\)/, 'sdjwtSchluesselJeAusgabe Zufall');
  eins(rumpf(kern, 'eudiwSdJwtVcSerialisieren'), /opt\.signatur\(\) : sdjwtSchluesselJeAusgabe\(\)\)/, 'eudiwSdJwtVcSerialisieren je Ausgabe');
  eins(rumpf(kern, 'antwortSignieren'), /const zusatz = aud\.startsWith\('unsigniert:'\) \? abdruckBytes : undefined;/, 'antwortSignieren Abdruck je Anfrage');
  const depotKey = rumpf(kern, 'deriveDepotKeyV2');
  eins(depotKey, /info: enc\.encode\(HKDF_INFO_DEPOT_V2_PREFIX \+ depotUUID\)/, 'deriveDepotKeyV2 Info');
  eins(depotKey, /\{ name: 'AES-GCM', length: HKDF_KEY_LENGTH_BITS \},\s*false,/, 'deriveDepotKeyV2 nicht extrahierbar');

  const enc = rumpf(kern, 'encryptData');
  const iv = zahl(enc, /const iv = crypto\.getRandomValues\(new Uint8Array\((\d+)\)\);/, 'encryptData IV');
  eins(enc, /const params = \{ name: 'AES-GCM', iv \};/, 'encryptData ohne tagLength');

  const allow = (t, n) => eins(t, /^const KRYPTO_VERSION_ALLOWLIST = \[([\d, ]+)\];/m, n)[1].replace(/\s/g, '');
  const versionen = gleich([allow(kern, 'KRYPTO_VERSION_ALLOWLIST'), allow(lesen, 'KRYPTO_VERSION_ALLOWLIST (Lese-App)')], 'Allowlist Kern/Lese-App');

  const aadV3 = eins(kern, /^const _AAD_DEPOT_V2 = Object\.freeze\(\{ ([^}]+) \}\);/m, '_AAD_DEPOT_V2')[1]
    .split(',').map((f) => f.split(':')[0].trim());
  const aadV4 = [...rumpf(kern, '_aadEinheitV4').matchAll(/^\s{4}(\w+):/gm)].map((m) => m[1]);
  if (aadV4.length < 3) throw new Error('Anker „_aadEinheitV4“ liefert zu wenige Felder');

  eins(rumpf(kern, '_einheitSchluesselNeu'), /crypto\.getRandomValues\(new Uint8Array\(HKDF_KEY_LENGTH_BITS \/ 8\)\)/, '_einheitSchluesselNeu');
  const adresseBytes = zahl(kern, /^const ZERFALL_ADRESSE_BYTES = (\d+);/m, 'ZERFALL_ADRESSE_BYTES');
  eins(rumpf(kern, 'deriveAdressKeyV4'), /\{ name: 'HMAC', hash: HKDF_HASH, length: HKDF_KEY_LENGTH_BITS \}/, 'deriveAdressKeyV4 HMAC');

  eins(rumpf(kern, '_fachTuerSchluessel'), /return deriveDepotKeyV2\(master, tuerSalt, depotUUID\);/, '_fachTuerSchluessel');
  rumpf(kern, '_zerfallAttrappe');

  const whcStellen = zahl(kern, /^const WHC_STELLEN = (\d+);/m, 'WHC_STELLEN');
  const whcFrisch = rumpf(kern, '_whcFrisch');
  const whcSalz = zahl(whcFrisch, /salz: crypto\.getRandomValues\(new Uint8Array\((\d+)\)\)/, '_whcFrisch Salz');
  const whcIv = zahl(whcFrisch, /iv: crypto\.getRandomValues\(new Uint8Array\((\d+)\)\)/, '_whcFrisch IV');

  eins(rumpf(kern, '_empfaengerQrSchluesselVerschluesseln'), /iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' \},\s*basis, \{ name: 'AES-GCM', length: 256 \}/, 'QR-Übergabe');
  eins(rumpf(lesen, '_angDeriveKey'), /\{ name: 'PBKDF2', salt: saltBytes, iterations: ANG_PBKDF2_ITERATIONEN, hash: 'SHA-256' \},\s*basis, \{ name: 'AES-GCM', length: 256 \}/, '_angDeriveKey (Lese-App)');
  const p2c = zahl(kern, /^const ANTWORT_JWE_P2C = (\d+);/m, 'ANTWORT_JWE_P2C');
  const pbesHash = eins(rumpf(kern, '_jwePbes2Schluessel'), /hash: '(SHA-\d+)'/, '_jwePbes2Schluessel')[1];
  eins(rumpf(kern, '_jweCompactDir'), /alg: 'dir', enc: 'A256GCM'/, '_jweCompactDir');
  eins(rumpf(kern, '_verzeichnisSchluessel'), /name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array\(0\), info \}, basis, 256\)/, '_verzeichnisSchluessel');
  eins(rumpf(kern, 'antwortJwePasswort'), /generateKey\(\{ name: 'AES-GCM', length: 256 \}, true, \['encrypt'\]\)/, 'antwortJwePasswort Inhaltsschlüssel');

  // Mindestlänge des eigenen Passworts (08.11.2026, Befund SECURITY-PW-MINDESTLAENGE): §6.3 nannte 8, der Code prüft PW_MIN_EIGEN.
  const pwMin = zahl(kern, /^const PW_MIN_EIGEN = (\d+);/m, 'PW_MIN_EIGEN');
  eins(rumpf(kern, 'pwGrundFehler'), /if \(String\(pw\)\.length < PW_MIN_EIGEN\) return 'pwMinFehler';/, 'pwGrundFehler Mindestlänge');
  const tsd = (n) => n.toLocaleString('de-DE');
  if (sprache === 'en') {
    const tsdEn = (n) => n.toLocaleString('en-GB');
    return [
      ['Password derivation', 'PBKDF2-HMAC-' + hash + ', ' + tsdEn(iter) + ' iterations, output ' + bits + ' bits; the output is only the input key for HKDF',
        c('PBKDF2_ITERATIONS') + ', ' + c('deriveMasterBits'), 'U2-ADR-213'],
      ['PBKDF2 salt', pbkdf2Salt + ' bytes, random, new on creation and on every password change',
        c('depotAnlegen') + ', ' + c('_passwortWechselKern'), 'U2-ADR-002'],
      ['Depot key', 'HKDF-' + hkdfHash + ', salt ' + depotSalt + ' bytes per depot, info ' + c(infoDepot) + ' + depot UUID, AES-GCM ' + bits + ' bits, not extractable',
        c('deriveDepotKeyV2') + ', ' + c('SUBDEPOT_CRYPTO_SALT_LENGTH_BYTES'), 'U2-ADR-002, U2-ADR-016 · external review recommended'],
      ['Encryption', 'AES-' + bits + '-GCM, IV ' + iv + ' bytes, new for every encryption via ' + c('crypto.getRandomValues') + ', tag 128 bits (WebCrypto default)',
        c('encryptData'), ''],
      ['Crypto versions', '[' + versionen.replace(/,/g, ', ') + '], checked in the core and the reader app before any derivation from a depot envelope',
        c('KRYPTO_VERSION_ALLOWLIST'), 'U2-ADR-149'],
      ['AAD (version 3)', aadV3.map(c).join(', '), c('_AAD_DEPOT_V2'), 'B16-ADR-085-Nachtrag'],
      ['AAD per field unit (version 4)', aadV4.map(c).join(', '), c('_aadEinheitV4'), 'U2-ADR-149'],
      ['Field units', 'each unit has its own content key of ' + bits / 8 + ' random bytes, wrapped under the depot key',
        c('_einheitSchluesselNeu'), 'U2-ADR-149'],
      ['Field addresses', 'HMAC-' + hkdfHash + ' over the field name, truncated to ' + adresseBytes + ' bytes; key via HKDF, info ' + c(infoAdresse) + ' + depot UUID',
        c('deriveAdressKeyV4') + ', ' + c('ZERFALL_ADRESSE_BYTES'), 'U2-ADR-149'],
      ['Signing key per SD-JWT VC output', 'Ed25519 seed of ' + jeAusgabeBytes + ' random bytes per file output, stored nowhere, overwritten after the import',
        c('sdjwtSchluesselJeAusgabe') + ', ' + c('_ed25519SchluesselAusSeed'), 'U2-ADR-457 (Nachtrag 02.11.2026) · condition: external review'],
      ['Holder signing key (old)', 'Ed25519 seed via HKDF, info ' + c(infoHalter) + ' + depot UUID; without an output path since the supplement of 2026-11-02, to be removed with the next freeze of the crypto envelope',
        c('deriveHalterSignaturV4'), 'U2-ADR-457'],
      ['Signing key per recipient (response)', 'Ed25519 seed via HKDF-SHA-256 from the depot\'s response seed (32 bytes, content of the depot, not from the password), empty salt, info ' + c(infoAntwort) + ' ‖ 0x00 ‖ domain ‖ 0x00 ‖ length (2 bytes) ‖ identifier of the recipient, for an unverified identifier (`unsigniert:`) additionally ‖ SHA-256 of the request; signs every response while ' + c('ANTWORT_SIGNIEREN') + ' is on and the browser supports Ed25519 (otherwise ' + c('unsigniert: \'browser\'') + ')',
        c('antwortSchluesselJeStelle') + ', ' + c('antwortSchluesselInfo'), 'U2-ADR-501 · condition: external review'],
      ['Compartment door (recipient circles)', 'PBKDF2 over the recipient\'s password with its own salt, then HKDF with the same info string as the depot key (' + c(infoDepot) + ')',
        c('_fachTuerSchluessel'), 'U2-ADR-156'],
      ['Compartment access', 'the compartment key wraps only the released units; the others carry decoys of equal length',
        c('_zerfallAttrappe'), 'U2-ADR-156'],
      ['Recovery envelope', 'code of ' + whcStellen + ' Crockford Base32 characters; PBKDF2 (' + tsdEn(iter) + ') with its own ' + whcSalz + '-byte salt, the output serves directly as the AES-GCM key (IV ' + whcIv + ' bytes) and wraps the output of the password derivation',
        c('WHC_STELLEN') + ', ' + c('_whcFrisch') + ', ' + c('_whcEinwickeln'), 'U2-ADR-430'],
      ['QR handover', 'PBKDF2 (' + tsdEn(iter) + ') directly to AES-GCM 256 bits, without HKDF', c('_empfaengerQrSchluesselVerschluesseln'), 'U2-ADR-156 (Nachtrag QR-Übergabe, 04.10.2026)'],
      ['One-time password (reader app)', 'PBKDF2 directly to an AES key, without HKDF', c('_angDeriveKey'), 'U2-ADR-062, U2-ADR-153 · condition: external review'],
      ['Response as JWE, one-time password', 'PBES2-HS512+A256KW, PBKDF2-' + pbesHash + ' with ' + tsdEn(p2c) + ' iterations', c('_jwePbes2Schluessel'), 'U2-ADR-449 · condition: external review'],
      ['SMART Health Link', 'JWE ' + c('alg: dir') + ', A256GCM, random key of ' + bits / 8 + ' bytes', c('_jweCompactDir'), 'U2-ADR-047 · external review recommended (adopted as a condition by U2-ADR-449 and U2-ADR-457)'],
      ['Directory of external stores', 'JWE ' + c('alg: dir') + ', A256GCM, ' + c('typ') + ' in the protected header; key via HKDF-SHA-256 from the depot\'s response seed, empty salt, info ' + c(infoVerzeichnis) + '; only the core holds it, never the pod bridge',
        c('_verzeichnisSchluessel') + ', ' + c('podVerzeichnisVerschluesseln'), 'U2-ADR-520'],
      ['Minimum password length', pwMin + ' characters for the depot password, checked only when it is set or changed; opening checks no length, so a depot with a shorter password from an earlier version still opens',
        c('PW_MIN_EIGEN') + ', ' + c('pwGrundFehler'), ''],
      ['Not extractable', 'secret keys are derived or imported with ' + c('extractable: false') + '; named exception: the content key of the response as JWE (' + c('antwortJwePasswort') + '), which the one-time password wraps. A check in the suite sees every further exception', '—', 'U2-ADR-026'],
    ];
  }
  return [
    ['Passwort-Ableitung', 'PBKDF2-HMAC-' + hash + ', ' + tsd(iter) + ' Iterationen, Ergebnis ' + bits + ' Bit; das Ergebnis ist nur Eingangsschlüssel für HKDF',
      c('PBKDF2_ITERATIONS') + ', ' + c('deriveMasterBits'), 'U2-ADR-213'],
    ['PBKDF2-Salt', pbkdf2Salt + ' Byte, zufällig, neu beim Anlegen und bei jedem Passwortwechsel',
      c('depotAnlegen') + ', ' + c('_passwortWechselKern'), 'U2-ADR-002'],
    ['Depot-Schlüssel', 'HKDF-' + hkdfHash + ', Salt ' + depotSalt + ' Byte je Depot, Info ' + c(infoDepot) + ' + Depot-UUID, AES-GCM ' + bits + ' Bit, nicht extrahierbar',
      c('deriveDepotKeyV2') + ', ' + c('SUBDEPOT_CRYPTO_SALT_LENGTH_BYTES'), 'U2-ADR-002, U2-ADR-016 · externer Review empfohlen'],
    ['Verschlüsselung', 'AES-' + bits + '-GCM, IV ' + iv + ' Byte, je Verschlüsselung neu per ' + c('crypto.getRandomValues') + ', Tag 128 Bit (WebCrypto-Vorgabe)',
      c('encryptData'), ''],
    ['Krypto-Versionen', '[' + versionen.replace(/,/g, ', ') + '], in Kern und Lese-App vor jeder Ableitung aus einem Depot-Umschlag geprüft',
      c('KRYPTO_VERSION_ALLOWLIST'), 'U2-ADR-149'],
    ['AAD (Version 3)', aadV3.map(c).join(', '), c('_AAD_DEPOT_V2'), 'B16-ADR-085-Nachtrag'],
    ['AAD je Feld-Einheit (Version 4)', aadV4.map(c).join(', '), c('_aadEinheitV4'), 'U2-ADR-149'],
    ['Feld-Einheiten', 'je Einheit ein eigener Inhaltsschlüssel aus ' + bits / 8 + ' Zufallsbyte, unter dem Depot-Schlüssel gewickelt',
      c('_einheitSchluesselNeu'), 'U2-ADR-149'],
    ['Feld-Adressen', 'HMAC-' + hkdfHash + ' über den Feldnamen, auf ' + adresseBytes + ' Byte gekürzt; Schlüssel per HKDF, Info ' + c(infoAdresse) + ' + Depot-UUID',
      c('deriveAdressKeyV4') + ', ' + c('ZERFALL_ADRESSE_BYTES'), 'U2-ADR-149'],
    ['Signaturschlüssel je SD-JWT-VC-Ausgabe', 'Ed25519-Seed aus ' + jeAusgabeBytes + ' Zufallsbyte je Datei-Ausgabe, nirgends gespeichert, nach dem Import überschrieben',
      c('sdjwtSchluesselJeAusgabe') + ', ' + c('_ed25519SchluesselAusSeed'), 'U2-ADR-457 (Nachtrag 02.11.2026) · Auflage: externer Review'],
    ['Signaturschlüssel der Halterin (alt)', 'Ed25519-Seed per HKDF, Info ' + c(infoHalter) + ' + Depot-UUID; ohne Ausgabeweg seit dem Nachtrag 02.11.2026, Rückbau mit der nächsten Festschreibung der Krypto-Hülle',
      c('deriveHalterSignaturV4'), 'U2-ADR-457'],
    ['Signaturschlüssel je Stelle (Antwort)', 'Ed25519-Seed per HKDF-SHA-256 aus dem Antwort-Seed des Depots (32 Byte, Inhalt des Depots, nicht aus dem Passwort), Salt leer, Info ' + c(infoAntwort) + ' ‖ 0x00 ‖ Domäne ‖ 0x00 ‖ Länge (2 Byte) ‖ Kennung der Stelle, bei einer ungeprüften Kennung (`unsigniert:`) zusätzlich ‖ SHA-256 der Anfrage; signiert jede Antwort, solange ' + c('ANTWORT_SIGNIEREN') + ' an ist und der Browser Ed25519 kann (sonst ' + c('unsigniert: \'browser\'') + ')',
      c('antwortSchluesselJeStelle') + ', ' + c('antwortSchluesselInfo'), 'U2-ADR-501 · Auflage: externer Review'],
    ['Fach-Tür (Empfängerkreise)', 'PBKDF2 über das Passwort der Empfängerin mit eigenem Salt, danach HKDF mit demselben Info-String wie der Depot-Schlüssel (' + c(infoDepot) + ')',
      c('_fachTuerSchluessel'), 'U2-ADR-156'],
    ['Fach-Zugang', 'der Fach-Schlüssel wickelt nur die freigegebenen Einheiten; für die übrigen stehen Attrappen gleicher Länge',
      c('_zerfallAttrappe'), 'U2-ADR-156'],
    ['Wiederherstellungs-Hülle', 'Code mit ' + whcStellen + ' Stellen Crockford-Base32; PBKDF2 (' + tsd(iter) + ') mit eigenem ' + whcSalz + '-Byte-Salt, das Ergebnis dient direkt als AES-GCM-Schlüssel (IV ' + whcIv + ' Byte) und wickelt das Ergebnis der Passwort-Ableitung',
      c('WHC_STELLEN') + ', ' + c('_whcFrisch') + ', ' + c('_whcEinwickeln'), 'U2-ADR-430'],
    ['QR-Übergabe', 'PBKDF2 (' + tsd(iter) + ') direkt zu AES-GCM 256 Bit, ohne HKDF', c('_empfaengerQrSchluesselVerschluesseln'), 'U2-ADR-156 (Nachtrag QR-Übergabe, 04.10.2026)'],
    ['Einmalpasswort (Lese-App)', 'PBKDF2 direkt zu einem AES-Schlüssel, ohne HKDF', c('_angDeriveKey'), 'U2-ADR-062, U2-ADR-153 · Auflage: externer Review'],
    ['Antwort als JWE, Einmalpasswort', 'PBES2-HS512+A256KW, PBKDF2-' + pbesHash + ' mit ' + tsd(p2c) + ' Iterationen', c('_jwePbes2Schluessel'), 'U2-ADR-449 · Auflage: externer Review'],
    ['SMART Health Link', 'JWE ' + c('alg: dir') + ', A256GCM, zufälliger Schlüssel ' + bits / 8 + ' Byte', c('_jweCompactDir'), 'U2-ADR-047 · externer Review empfohlen (von U2-ADR-449 und U2-ADR-457 als Auflage übernommen)'],
    ['Verzeichnis der Außenablagen', 'JWE ' + c('alg: dir') + ', A256GCM, ' + c('typ') + ' im geschützten Kopf; Schlüssel per HKDF-SHA-256 aus dem Antwort-Seed des Depots, Salt leer, Info ' + c(infoVerzeichnis) + '; nur der Kern hält ihn, die Pod-Brücke nie',
      c('_verzeichnisSchluessel') + ', ' + c('podVerzeichnisVerschluesseln'), 'U2-ADR-520'],
    ['Mindestlänge des Passworts', pwMin + ' Zeichen für das Depot-Passwort, geprüft nur beim Setzen und Ändern; das Öffnen prüft keine Länge, ein Depot mit kürzerem Passwort aus einer früheren Fassung öffnet weiter',
      c('PW_MIN_EIGEN') + ', ' + c('pwGrundFehler'), ''],
    ['Nicht extrahierbar', 'geheime Schlüssel werden mit ' + c('extractable: false') + ' abgeleitet oder importiert; benannte Ausnahme: der Inhaltsschlüssel der Antwort als JWE (' + c('antwortJwePasswort') + '), den das Einmalpasswort wickelt. Eine Prüfung der Suite sieht jede weitere Ausnahme', '—', 'U2-ADR-026'],
  ];
}

// Jede genannte Entscheidung muss als ADR-Datei unter docs/adr/ liegen.
function adrFehlend(z, adrNamen) {
  const fehlt = [];
  for (const r of z) for (const m of r[3].matchAll(/\b(U2|B16)-ADR-(\d+)(-Nachtrag)?/g)) {
    const muster = new RegExp('^vivodepot-' + m[1] + '-ADR-' + m[2] + (m[3] ? '-Nachtrag' : '-'), 'i');
    if (!adrNamen.some((n) => muster.test(n))) fehlt.push(m[0]);
  }
  return fehlt;
}

const EINLEITUNG = {
  de: 'Die Zahlen, Längen, Namen und Info-Präfixe in der Spalte „Wert“ sind aus `vivodepot.html` und `vivodepot-lesen.html` gelesen; die übrige Beschreibung und die Spalte „Entscheidung“ sind geschrieben und werden mit derselben Prüfung gehalten (jede genannte ADR muss als Datei vorliegen). „Auflage: externer Review“ heißt: die Entscheidung verlangt vor Produktivschaltung eine externe kryptographische Prüfung dieses Wegs; „externer Review empfohlen“ heißt: sie empfiehlt sie.',
  en: 'The numbers, lengths, names and info prefixes in the column “Value” are read from `vivodepot.html` and `vivodepot-lesen.html`; the remaining description and the column “Decision” are written and kept by the same check (every ADR named must exist as a file). The ADRs are written in German. “Condition: external review” means the decision requires an external cryptographic review of this path before production use; “external review recommended” means it recommends one.',
};
const KOPF = {
  de: '| Angabe | Wert | Code-Stelle | Entscheidung |\n|---|---|---|---|\n',
  en: '| Item | Value | Code location | Decision |\n|---|---|---|---|\n',
};

function block(kern, lesen, adrNamen = fs.readdirSync(path.join(REPO, 'docs', 'adr')), sprache = 'de') {
  const z = zeilen(kern, lesen, sprache);
  const fehlt = adrFehlend(z, adrNamen);
  if (fehlt.length) throw new Error('Entscheidung ohne ADR-Datei: ' + fehlt.join(', '));
  const rumpfText = z.map((z) => '| ' + z.map((x) => x || '—').join(' | ') + ' |').join('\n');
  return ANFANG + '\n\n' + EINLEITUNG[sprache] + '\n\n' + KOPF[sprache] + rumpfText + '\n\n' + ENDE;
}

function ersetzen(security, neu) {
  const a = security.indexOf(ANFANG);
  const e = security.indexOf(ENDE);
  if (a < 0 || e < a) throw new Error('die Datei trägt die Marken des Krypto-Blocks nicht');
  return security.slice(0, a) + neu + security.slice(e + ENDE.length);
}

function pruefen({ kern, lesen, security, securityEn }) {
  const befunde = [];
  const je = [['SECURITY.md', security, 'de']];
  if (securityEn !== undefined) je.push(['SECURITY_en.md', securityEn, 'en']);
  for (const [name, text, sprache] of je) {
    const soll = block(kern, lesen, undefined, sprache);
    const a = text.indexOf(ANFANG);
    const e = text.indexOf(ENDE);
    if (a < 0 || e < a) { befunde.push(name + ' trägt die Marken des Krypto-Blocks nicht'); continue; }
    if (text.slice(a, e + ENDE.length) !== soll) befunde.push('Der Krypto-Block in ' + name + ' entspricht nicht dem Code — node tools/krypto-parameter-tabelle.js --build');
  }
  return befunde;
}

function main() {
  const argv = process.argv.slice(2);
  const wert = (n, v) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : path.join(REPO, v); };
  const dateien = { kern: wert('--kern', 'vivodepot.html'), lesen: wert('--lesen', 'vivodepot-lesen.html'), security: wert('--security', 'SECURITY.md'),
    securityEn: wert('--security-en', 'SECURITY_en.md') };
  const t = Object.fromEntries(Object.entries(dateien).map(([k, p]) => [k, fs.readFileSync(p, 'utf8')]));
  if (argv.includes('--check')) {
    let befunde;
    try { befunde = pruefen(t); } catch (err) { befunde = [err.message]; }
    if (befunde.length) { for (const b of befunde) console.error('[krypto-parameter] ROT — ' + b); process.exit(1); }
    console.log('[krypto-parameter] grün — der Block in SECURITY.md und SECURITY_en.md entspricht dem Code.');
    return;
  }
  fs.writeFileSync(dateien.security, ersetzen(t.security, block(t.kern, t.lesen)));
  fs.writeFileSync(dateien.securityEn, ersetzen(t.securityEn, block(t.kern, t.lesen, undefined, 'en')));
  console.log('[krypto-parameter] Block geschrieben: ' + dateien.security + ', ' + dateien.securityEn);
}

if (require.main === module) main();
module.exports = { zeilen, block, ersetzen, pruefen, adrFehlend, ANFANG, ENDE, EINLEITUNG, KOPF };
