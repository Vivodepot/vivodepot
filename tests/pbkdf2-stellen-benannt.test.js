'use strict';
/* ═════════════════════════════════════════════════════════════════════
   pbkdf2-stellen-benannt.test.js — jede PBKDF2-Stelle in den sechs Trägern des gepinnten Krypto-Blocks ist
   namentlich gezählt und an den einen Pin gebunden (Spezifikation 5.2.8, Invariante I-4; Nachtrag U2-ADR-230
   vom 12.12.2026, mit Verweis auf U2-ADR-249).

   Die Passwort-Ableitung des Depots hat genau eine Stelle: `deriveMasterBits` im gepinnten Block. Daneben
   bestehen benannte Stellen mit eigenem Zweck, die mit bestehenden Codes und Dateien aufgehen müssen und darum
   nicht in den Block wandern: der Empfänger-QR-Code (Kern verschlüsselt, Lese-App entschlüsselt), die Antwort
   als JWE mit PBES2-HS512+A256KW (RFC 7518 §4.8: eigenes Salz aus alg und p2s, SHA-512) und das Öffnen einer
   Antwort im Format v1 in der Lese-App. Alle laufen fest mit dem Pin `PBKDF2_ITERATIONS` des Blocks.

   Gezählt wird jede Nennung von 'PBKDF2' (Import des Passworts als Basisschlüssel und Ableitungs-Parameter) und
   der umgebenden Funktion zugeordnet. Eine neue Stelle, eine fehlende, eine andere Iterationszahl, ein anderer
   Hash oder ein p2c, der nicht die feste Konstante ist, sind rot. Eine neue Stelle braucht einen Eintrag in
   tests/helfer/pbkdf2-stellen.js mit Zweck — und damit die Gegenlesung von Krypto. Dieselbe Liste hält in
   tests/passwort-nfc-klasse.test.js NFC vor jeder Stelle außerhalb des Blocks.

   WAS DIESE PROBE NICHT FÄNGT: eine Ableitung, die den Algorithmusnamen nicht als Zeichenkette 'PBKDF2' nennt
   (zusammengesetzt oder aus einer Variable gelesen). Werkzeuge, Beispiele und tests/ sind nicht Gegenstand.
   ═════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const PIN_QUELLE = 'vivodepot.html';

const { STELLEN, BLOCK, EQR } = require('./helfer/pbkdf2-stellen.js');
const { sourceTexts, textsWithPlanted } = require('./helfer/source-functions.js');

function zeileVon(text, index) { return text.slice(0, index).split('\n').length; }

function umgebendeFunktion(text, index) {
  const re = /(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let name = null; let m;
  while ((m = re.exec(text)) && m.index < index) name = m[1];
  return name;
}

// Jede Nennung von 'PBKDF2'. Steht sie als `name:` in einem Objekt mit `iterations`, ist sie die Ableitung, sonst der Import.
function nennungenErheben(text) {
  const funde = [];
  const re = /['"]PBKDF2['"]/g;
  let m;
  while ((m = re.exec(text))) {
    const funktion = umgebendeFunktion(text, m.index);
    let art = 'import'; let iterationen = null; let hash = null;
    if (/name:\s*$/.test(text.slice(Math.max(0, m.index - 16), m.index))) {
      const auf = text.lastIndexOf('{', m.index);
      const zu = text.indexOf('}', m.index);
      const objekt = text.slice(auf, zu + 1);
      const it = /iterations:\s*([A-Za-z_$][\w$]*|\d[\d_]*)/.exec(objekt);
      if (it) {
        art = 'ableitung';
        iterationen = it[1];
        const h = /hash:\s*['"]([^'"]+)['"]/.exec(objekt);
        hash = h ? h[1] : null;
      }
    }
    funde.push({ funktion, art, iterationen, hash, zeile: zeileVon(text, m.index) });
  }
  return funde;
}

function konstante(text, name) {
  const m = new RegExp('const ' + name + ' = (\\d+);').exec(text);
  return m ? Number(m[1]) : null;
}

// Argumente eines Aufrufs auf oberster Ebene, ab der öffnenden Klammer.
function argumente(text, auf) {
  const teile = []; let tiefe = 0; let start = auf + 1;
  for (let i = auf; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[' || c === '{') tiefe++;
    else if (c === ')' || c === ']' || c === '}') {
      tiefe--;
      if (tiefe === 0) { teile.push(text.slice(start, i).trim()); return teile; }
    } else if (c === ',' && tiefe === 1) { teile.push(text.slice(start, i).trim()); start = i + 1; }
  }
  return teile;
}

function traegerPruefen(datei, text, pin, stellen = STELLEN[datei]) {
  const fehler = [];
  const jeFunktion = new Map();
  for (const n of nennungenErheben(text)) {
    const schluessel = n.funktion || '(außerhalb einer Funktion)';
    if (!jeFunktion.has(schluessel)) jeFunktion.set(schluessel, []);
    jeFunktion.get(schluessel).push(n);
  }
  for (const [funktion, nennungen] of jeFunktion) {
    const soll = stellen[funktion];
    const zeilen = nennungen.map((n) => n.zeile).join(', ');
    if (!soll) { fehler.push(datei + ': unbenannte PBKDF2-Stelle in ' + funktion + ' (Z. ' + zeilen + ')'); continue; }
    const importe = nennungen.filter((n) => n.art === 'import');
    const ableitungen = nennungen.filter((n) => n.art === 'ableitung');
    if (importe.length !== 1 || ableitungen.length !== 1) {
      fehler.push(datei + ': ' + funktion + ' soll genau einen Import und eine Ableitung tragen, trägt '
        + importe.length + ' und ' + ableitungen.length + ' (Z. ' + zeilen + ')');
      continue;
    }
    const a = ableitungen[0];
    if (a.iterationen !== soll.iterationen) fehler.push(datei + ': ' + funktion + ' leitet mit iterations: ' + a.iterationen + ' ab, gebunden ist ' + soll.iterationen);
    if (a.hash !== soll.hash) fehler.push(datei + ': ' + funktion + ' leitet mit ' + a.hash + ' ab, gebunden ist ' + soll.hash);
  }
  for (const funktion of Object.keys(stellen)) {
    if (!jeFunktion.has(funktion)) fehler.push(datei + ': benannte Stelle ' + funktion + ' fehlt (Eintrag in STELLEN entfernen, mit Gegenlesung)');
  }
  // Pin: jede benannte Konstante trägt genau den Wert des Blocks.
  for (const name of new Set(Object.values(stellen).map((s) => s.iterationen).filter((x) => x !== 'p2c'))) {
    const wert = konstante(text, name);
    if (wert !== pin) fehler.push(datei + ': ' + name + ' = ' + wert + ', Pin ist ' + pin);
  }
  // p2c: jeder Aufruf der PBES2-Ableitung reicht die feste Konstante, nie einen Wert aus dem Kopf.
  if (Object.values(stellen).some((s) => s.iterationen === 'p2c')) {
    const wert = konstante(text, 'ANTWORT_JWE_P2C');
    if (wert !== pin) fehler.push(datei + ': ANTWORT_JWE_P2C = ' + wert + ', Pin ist ' + pin);
    const re = /_jwePbes2Schluessel\(/g;
    let m; let aufrufe = 0;
    while ((m = re.exec(text))) {
      if (/function\s+$/.test(text.slice(Math.max(0, m.index - 12), m.index))) continue;
      aufrufe++;
      const args = argumente(text, m.index + m[0].length - 1);
      if (args[2] !== 'ANTWORT_JWE_P2C') fehler.push(datei + ': _jwePbes2Schluessel mit p2c ' + args[2] + ' (Z. ' + zeileVon(text, m.index) + '), gebunden ist ANTWORT_JWE_P2C');
    }
    if (aufrufe === 0) fehler.push(datei + ': kein Aufruf von _jwePbes2Schluessel gefunden');
  }
  return fehler;
}

function pinLesen() {
  const pin = konstante(fs.readFileSync(path.join(REPO, PIN_QUELLE), 'utf8'), 'PBKDF2_ITERATIONS');
  assert.ok(Number.isInteger(pin), 'PBKDF2_ITERATIONS im Kern nicht lesbar');
  return pin;
}

test('[PBKDF2-Stellen] jede PBKDF2-Stelle der sechs Träger ist benannt und an den Pin gebunden', () => {
  const pin = pinLesen();
  assert.equal(pin, 600000, 'der Pin selbst ändert sich nur über einen Sprung der kryptoVersion (U2-ADR-230)');
  const fehler = [];
  for (const datei of Object.keys(STELLEN)) {
    fehler.push(...traegerPruefen(datei, fs.readFileSync(path.join(REPO, datei), 'utf8'), pin));
  }
  // Die Quelldateien (crypto/, formats/ …) tragen keine Stelle; jede Nennung dort ist unbenannt.
  for (const [datei, text] of Object.entries(sourceTexts())) fehler.push(...traegerPruefen(datei, text, pin, {}));
  assert.deepEqual(fehler, []);
});

test('[PBKDF2-Stellen·Quelldatei·Rot-Beweis] eine Ableitung in einer Quelldatei ist rot, mit Datei und Funktion', () => {
  const texte = textsWithPlanted('crypto/answer-key.js',
    "async function added(webCrypto, pw, salt, key) { return webCrypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, key, 256); }");
  const fehler = Object.entries(texte).flatMap(([datei, text]) => traegerPruefen(datei, text, pinLesen(), {}));
  assert.equal(fehler.length, 1);
  assert.match(fehler[0], /^crypto\/answer-key\.js: unbenannte PBKDF2-Stelle in added /);
});

test('[PBKDF2-Stellen] die Passwort-Ableitung des Depots hat genau eine Stelle, die übrigen tragen einen Zweck', () => {
  for (const [datei, stellen] of Object.entries(STELLEN)) {
    assert.equal(Object.values(stellen).filter((s) => s === BLOCK).length, 1, datei + ': genau eine Block-Stelle');
    for (const [funktion, s] of Object.entries(stellen)) assert.ok(s.zweck && s.zweck.length > 10, datei + ': ' + funktion + ' ohne Zweck');
  }
  const zahl = Object.values(STELLEN).reduce((n, s) => n + Object.keys(s).length, 0);
  assert.equal(zahl, 12, 'sechs Block-Stellen und sechs benannte Zweck-Stellen');
});

/* Rot-Beweis: jede Abweichung an einer Kopie des echten Texts, nie am Repo. */
function kopie(datei) { return fs.readFileSync(path.join(REPO, datei), 'utf8'); }
function ersetzt(text, alt, neu) {
  assert.ok(text.includes(alt), 'Testvoraussetzung: ' + alt);
  return text.replace(alt, neu);
}

test('[PBKDF2-Stellen·Rot-Beweis] eine neue, unbenannte Ableitung ist rot', () => {
  const pin = pinLesen();
  const neu = kopie('vivodepot.html') + "\nasync function _neueAbleitung(p, s) {\n  const b = await crypto.subtle.importKey('raw', p, 'PBKDF2', false, ['deriveBits']);\n"
    + "  return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: s, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, b, 256);\n}\n";
  const f = traegerPruefen('vivodepot.html', neu, pin);
  assert.equal(f.length, 1);
  assert.match(f[0], /unbenannte PBKDF2-Stelle in _neueAbleitung/);
});

test('[PBKDF2-Stellen·Rot-Beweis] eine kleinere Iterationszahl, ein anderer Hash und eine fehlende Stelle sind rot', () => {
  const pin = pinLesen();
  const kern = kopie('vivodepot.html');
  const schwach = ersetzt(kern, "salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256'", "salt: saltBytes, iterations: 1000, hash: 'SHA-256'");
  assert.match(traegerPruefen('vivodepot.html', schwach, pin).join('\n'), /_empfaengerQrSchluesselVerschluesseln leitet mit iterations: 1000 ab/);
  const sha1 = ersetzt(kern, "iterations: p2c, hash: 'SHA-512'", "iterations: p2c, hash: 'SHA-1'");
  assert.match(traegerPruefen('vivodepot.html', sha1, pin).join('\n'), /_jwePbes2Schluessel leitet mit SHA-1 ab/);
  const ohne = { ...STELLEN['vivodepot.html'], _wegGefallen: EQR };
  assert.match(traegerPruefen('vivodepot.html', kern, pin, ohne).join('\n'), /benannte Stelle _wegGefallen fehlt/);
});

test('[PBKDF2-Stellen·Rot-Beweis] eine abweichende Konstante und ein p2c aus dem Kopf sind rot', () => {
  const pin = pinLesen();
  const lesen = kopie('vivodepot-lesen.html');
  const ang = ersetzt(lesen, 'const ANG_PBKDF2_ITERATIONEN = 600000;', 'const ANG_PBKDF2_ITERATIONEN = 1000;');
  assert.match(traegerPruefen('vivodepot-lesen.html', ang, pin).join('\n'), /ANG_PBKDF2_ITERATIONEN = 1000, Pin ist 600000/);
  const kopfP2c = ersetzt(lesen, '_jwePbes2Schluessel(s.passwort, _jweAusB64u(kopf.p2s), ANTWORT_JWE_P2C)',
    '_jwePbes2Schluessel(s.passwort, _jweAusB64u(kopf.p2s), kopf.p2c)');
  assert.match(traegerPruefen('vivodepot-lesen.html', kopfP2c, pin).join('\n'), /_jwePbes2Schluessel mit p2c kopf\.p2c/);
  const p2cKlein = ersetzt(kopie('vivodepot-studio.html'), 'const ANTWORT_JWE_P2C = 600000;', 'const ANTWORT_JWE_P2C = 1000;');
  assert.match(traegerPruefen('vivodepot-studio.html', p2cKlein, pin).join('\n'), /ANTWORT_JWE_P2C = 1000, Pin ist 600000/);
});

/* PROBEN-Deklaration (Prüfstand, tests/pruefstand-bindung.js): der Wächter hängt an der Diskriminante traegerPruefen
   (assert.deepEqual(fehler, [])); der Aufruf-Nachweis ersetzt ihren Rumpf und erwartet Rot. */
module.exports = {
  PROBEN: [
    { fuer: '[PBKDF2-Stellen] jede PBKDF2-Stelle der sechs Träger ist benannt und an den Pin gebunden', diskriminante: traegerPruefen },
  ],
};
