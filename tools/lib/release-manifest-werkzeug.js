'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   release-manifest-werkzeug.js — das Release-Manifest auf der Seite des Auslieferungslaufs (19.12.2026)
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Ab Werk über die eigene Signatur (Entscheidung 17.12.2026) mit einer Bestätigung je Release (19.12.2026: „Mir ist einmal Touch
   deutlich lieber.“). Nach dem Muster einer InRelease-Datei:
     1  Vor dem Signieren steht das Manifest fest: Fassung, SHA-256 der drei Kerne (Anwendung, Lese-App, Studio), die
        Fingerabdrücke aller Rezept-Module (dieselben wie REZEPT_FINGERABDRUECKE_KERN) und das BUILD_DATUM.
     2  Jedes vorgebaute Produkt hat genau einen Platz (tools/lib/release-manifest.js). `produktPruefsumme` im Rezept ist die
        Prüfsumme mit LEEREM Platz, `manifestPruefsumme` die der Manifest-Nutzlast, `rezeptFormat` 2.
     3  Manifest, Rezepte und Prüfsätze gehen in EINE Liste an den Signierer (Hardware-Helfer unverändert).
     4  Danach schreibt der Auslieferungslauf das Manifest-JWS samt Ausgabestellen-Zertifikat in den Platz jedes Produkts.
   Den Platz selbst (leeren, lesen) regelt tools/lib/release-manifest.js; jene Datei wird ganz ins Gateway gespiegelt
   (src/kanon/release-manifest.js) und hat darum weder Buffer noch Kryptografie. Hier steht, was nur der Lauf braucht; die Nutzlast für einen Baum baut der Auslieferungslauf selbst.
   Proben stehen neben dem Auslieferungslauf.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const crypto = require('node:crypto');
const PLATZ = require('./release-manifest.js');

const { PLATZ_OEFFNER, PLATZ_SCHLIESSER, MANIFEST_TYP, MANIFEST_JWS_TYP } = PLATZ;
const MANIFEST_VERSION = 1;
const JWS_FORM = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;

function sha256Hex(x) {
  return crypto.createHash('sha256').update(x).digest('hex');
}

/* Wörtlicher Spiegel von `_kanonischJSON` im Kern (wie die Fingerabdruck-Erhebung). */
function kanonischJSON(x) {
  if (Array.isArray(x)) return '[' + x.map(kanonischJSON).join(',') + ']';
  if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + kanonischJSON(x[k])).join(',') + '}';
  return JSON.stringify(x === undefined ? null : x);
}

const _text = (x) => (Buffer.isBuffer(x) ? x.toString('utf8') : String(x));
const _wieEingabe = (ein, text) => (Buffer.isBuffer(ein) ? Buffer.from(text, 'utf8') : text);

/* Das Produkt mit leerem Platz (Text oder Buffer hinein, dieselbe Art hinaus). */
function platzLeeren(produkt) {
  return _wieEingabe(produkt, PLATZ.platzLeeren(_text(produkt)));
}

/* Für Prüfer, die auch Produkte vor dem Platz sehen (Fassungen bis v1094): ohne Platz bleibt die Datei, wie sie ist. */
function platzLeerenFallsDa(produkt) {
  return _text(produkt).includes(PLATZ_OEFFNER) ? platzLeeren(produkt) : produkt;
}

/* SHA-256 des Produkts mit leerem Platz — der Wert, den Rezept und Prüfsatz als `produktPruefsumme` tragen. */
function produktPruefsummeOhnePlatz(produkt) {
  return sha256Hex(Buffer.from(PLATZ.platzLeeren(_text(produkt)), 'utf8'));
}

function platzInhalt({ manifestJws, zertifikatJws }) {
  if (!JWS_FORM.test(String(manifestJws || '')) || !JWS_FORM.test(String(zertifikatJws || ''))) {
    throw new Error('release-manifest: Manifest und Zertifikat müssen kompakte JWS sein');
  }
  return kanonischJSON({ manifestJws, zertifikatJws });
}

/* Schreibt das Manifest in den leeren Platz. Ein schon gefüllter Platz wird nicht überschrieben; das Ergebnis muss
   platzLesen genau so zurückgeben (dieselbe Regel wie im Gateway). */
function platzFuellen(produkt, { manifestJws, zertifikatJws }) {
  const text = _text(produkt);
  if (PLATZ.platzLesen(text) !== null) throw new Error('release-manifest: der Platz ist schon gefüllt');
  const i = text.indexOf(PLATZ_OEFFNER) + PLATZ_OEFFNER.length;
  const neu = text.slice(0, i) + platzInhalt({ manifestJws, zertifikatJws }) + text.slice(i);
  const zurueck = PLATZ.platzLesen(neu);
  if (!zurueck || zurueck.manifestJws !== manifestJws || zurueck.zertifikatJws !== zertifikatJws) {
    throw new Error('release-manifest: der gefüllte Platz liest sich nicht zurück');
  }
  return _wieEingabe(produkt, neu);
}

function platzLesen(produkt) {
  return PLATZ.platzLesen(_text(produkt));
}

/* Die Nutzlast des Manifests — rein aus ihren Eingaben, also in Vorprüfung, Signieren und Hochladen byte-gleich. */
const KERN_DATEIEN = Object.freeze({ kern: 'vivodepot.html', lesen: 'vivodepot-lesen.html', studio: 'vivodepot-studio.html' });
function manifestNutzlast({ standzahl, kerne, module, buildDatum }) {
  if (!/^\d+$/.test(String(standzahl))) throw new Error('release-manifest: Standzahl fehlt');
  if (!kerne || typeof kerne !== 'object' || Object.keys(kerne).sort().join(',') !== Object.keys(KERN_DATEIEN).sort().join(',')
    || Object.values(kerne).some((h) => !SHA256_HEX.test(String(h)))) {
    throw new Error('release-manifest: die Prüfsummen der drei Kerne (kern, lesen, studio) fehlen');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(buildDatum || ''))) throw new Error('release-manifest: BUILD_DATUM fehlt');
  if (!Array.isArray(module) || !module.length || module.some((m) => !SHA256_HEX.test(String(m)))) {
    throw new Error('release-manifest: die Modul-Fingerabdrücke fehlen oder sind kein SHA-256');
  }
  return {
    typ: MANIFEST_TYP, version: MANIFEST_VERSION, fassung: 'v' + standzahl, kerne: { kern: kerne.kern, lesen: kerne.lesen, studio: kerne.studio },
    module: [...new Set(module)].sort(), erstellt: buildDatum,
  };
}

/* Die Bytes, die signiert werden (Nutzlast des JWS), und ihre Prüfsumme (`manifestPruefsumme` im Rezept). */
function manifestBytes(nutzlast) {
  return Buffer.from(kanonischJSON(nutzlast), 'utf8');
}
function manifestPruefsumme(nutzlast) {
  return sha256Hex(manifestBytes(nutzlast));
}

/* Die Signier-Eingabe (Kopf.Nutzlast) in der Form, die der Signierer nimmt. */
function signierEingabe(nutzlast) {
  const b64u = (b) => Buffer.from(b).toString('base64url');
  return b64u(JSON.stringify({ alg: 'ES256', typ: MANIFEST_JWS_TYP })) + '.' + b64u(manifestBytes(nutzlast));
}

/* Liest Kopf und Nutzlast eines Manifest-JWS ohne Signaturprüfung (die macht der Aufrufer gegen das Zertifikat). Gibt
   { kopf, nutzlast, nutzlastBytes } oder wirft. */
function manifestJwsLesen(jws) {
  if (!JWS_FORM.test(String(jws || ''))) throw new Error('release-manifest: kein kompaktes JWS');
  const [k, n] = String(jws).split('.');
  const kopf = JSON.parse(Buffer.from(k, 'base64url').toString('utf8'));
  const nutzlastBytes = Buffer.from(n, 'base64url');
  const nutzlast = JSON.parse(nutzlastBytes.toString('utf8'));
  if (!kopf || kopf.typ !== MANIFEST_JWS_TYP || kopf.alg !== 'ES256') throw new Error('release-manifest: Kopf ist kein Manifest-Kopf');
  if (!nutzlast || nutzlast.typ !== MANIFEST_TYP || nutzlast.version !== MANIFEST_VERSION) throw new Error('release-manifest: Nutzlast ist kein Manifest');
  return { kopf, nutzlast, nutzlastBytes };
}

/* ── Einsetzen in eine Datei, die erst nach dem Auslieferungslauf gebaut wird (Studio und Lese-App im Register) ──────────────
   Dasselbe signierte Paar wie in den Produkten, keine zweite Signatur. `art` ist der Schlüssel in `kerne`. */

/* Das signierte Paar aus einem Ordner: `manifest.jws` und das eine Ausgabestellen-Zertifikat, das die Rezept-Signaturen daneben nennen. */
function manifestPaarLesen(ordner) {
  const fs = require('node:fs');
  const path = require('node:path');
  const manifestJws = fs.readFileSync(path.join(ordner, 'manifest.jws'), 'utf8').trim();
  const zertifikate = new Set();
  for (const n of fs.readdirSync(ordner).filter((x) => x.endsWith('.jws') && x !== 'manifest.jws').sort()) {
    const teil = fs.readFileSync(path.join(ordner, n), 'utf8').trim().split('.')[1] || '';
    const z = JSON.parse(Buffer.from(teil, 'base64url').toString('utf8')).ausstellerZertifikatJws;
    if (z) zertifikate.add(z);
  }
  if (zertifikate.size !== 1) throw new Error('release-manifest: die Signaturen nennen nicht genau ein Ausgabestellen-Zertifikat');
  return { manifestJws, zertifikatJws: [...zertifikate][0] };
}

/* Vor jeder Ausgabe: die Unterschrift gilt bis zum Anker und das Manifest nennt diese Fassung. Die Prüfung der Unterschrift gibt der
   Aufrufer mit (die Auslieferung: die des Kerns). Ohne sie bricht es ab, statt durchzulassen. */
async function manifestGueltigPruefen(eintrag, { standzahl, gueltigFn }) {
  if (typeof gueltigFn !== 'function') throw new Error('release-manifest: ohne Prüfung der Unterschrift geht kein Manifest hinaus');
  const r = await gueltigFn(eintrag);
  if (!r || r.gueltig !== true) throw new Error('release-manifest: die Unterschrift des Manifests gilt nicht' + (r && r.grund ? ' (' + r.grund + ')' : ''));
  const { fassung } = manifestJwsLesen(eintrag.manifestJws).nutzlast;
  if (fassung !== 'v' + standzahl) throw new Error('release-manifest: das Manifest ist von ' + fassung + ', nicht von v' + standzahl);
}

/* Schreibt das Manifest in den leeren Platz. Vorher geprüft: es nennt die Summe genau dieser Datei mit leerem Platz. */
function manifestEinsetzen(text, eintrag, { art }) {
  const { kerne } = manifestJwsLesen(eintrag.manifestJws).nutzlast;
  if (!Object.keys(KERN_DATEIEN).includes(art) || !kerne || !SHA256_HEX.test(String(kerne[art]))) throw new Error('release-manifest: unbekannte Art ' + art);
  if (kerne[art] !== produktPruefsummeOhnePlatz(text)) throw new Error('release-manifest: das Manifest ist nicht das dieser Datei (' + art + ', Prüfsumme weicht ab)');
  return platzFuellen(text, eintrag);
}


module.exports = {
  PLATZ_OEFFNER, PLATZ_SCHLIESSER, KERN_DATEIEN, MANIFEST_TYP, MANIFEST_JWS_TYP, MANIFEST_VERSION,
  sha256Hex, kanonischJSON, platzLeeren, platzLeerenFallsDa, platzFuellen, platzLesen, platzInhalt, produktPruefsummeOhnePlatz,
  manifestNutzlast, manifestBytes, manifestPruefsumme, signierEingabe, manifestJwsLesen,
  manifestPaarLesen, manifestGueltigPruefen, manifestEinsetzen,
};
