'use strict';
/* PBKDF2 in Unit-Tests absenken, das Produkt bleibt bei 600.000 (entschieden 02.12.2026).

   Eine WebCrypto-Hülle für genau eine Kern-Instanz aus tests/load-kern.js (ladeKern). Sie reicht alles an das echte
   webcrypto durch. Nur deriveBits und deriveKey mit name PBKDF2, genau der Produktzahl PRODUKT_ITERATIONEN und einem Salz,
   das eine Hülle in diesem Prozess selbst erzeugt hat, setzt sie auf TEST_ITERATIONEN. Jede andere Zahl geht unverändert
   durch: Proben auf abgelehnte oder fremde Zahlen bleiben echt, und eine falsche Zahl im Produkt bleibt sichtbar.
   Ein fremdes Salz (eine Fixture-Datei, ein Depot einer früheren Fassung, ein fest eingebautes Salz) geht mit dem echten Wert
   durch, darum öffnen echte Dateien weiter. Container und AAD schreibt der Kern weiter mit seiner eigenen Konstante.
   Kern (load-kern.js) und Lese-App (load-lesen.js) teilen die Salz-Liste, weil Node das Modul je Prozess einmal lädt; ein im
   gehüllten Kern geschriebener Container öffnet darum in der gehüllten Lese-App, in einem echten Kern aber nicht.

   Kein Träger nennt diese Datei, keine Playwright-Konfiguration und keine e2e-Datei lädt sie: der Browser fährt die
   ausgelieferten Bytes mit echtem Wert. Abschalten: ladeKern({ echteIterationen: true }) je Aufruf, VD_PBKDF2_ECHT=1 je Lauf.
   NUR IM TESTPROZESS (12.12.2026): Werkzeuge laden dieselben Lader (Zertifikate ausstellen, Module und Vorlagen erzeugen, Fixtures
   ziehen). Abgesenkt wird darum nur, wenn der Prozess eine Testdatei ausführt (require.main liegt in tests/). Ein Werkzeug von der
   Kommandozeile, ein `node -e` und jeder andere Prozess bekommen das echte webcrypto: ein dort geschützter Schlüssel trägt 600.000
   und öffnet in jedem anderen Prozess. Ein Werkzeug, das eine Probe im eigenen Prozess aufruft, teilt die Hülle der Probe.
   Probe: tests/pbkdf2-testabsenkung.test.js. */
const { webcrypto } = require('node:crypto');
const path = require('node:path');

const PRODUKT_ITERATIONEN = 600000;
const TEST_ITERATIONEN = 1000;

// Die Salze, die eine Hülle in diesem Prozess über getRandomValues ausgegeben hat (hex). Nur Puffer von 8 bis 64 Byte.
const EIGENE_SALZE = new Set();
const alsHex = (q) => {
  if (!q) return '';
  const u = ArrayBuffer.isView(q) ? new Uint8Array(q.buffer, q.byteOffset, q.byteLength) : (q instanceof ArrayBuffer ? new Uint8Array(q) : null);
  return u ? Buffer.from(u).toString('hex') : '';
};
function salzVonHuelle(alg) { return !!alg && EIGENE_SALZE.has(alsHex(alg.salt)); }

function istProduktPbkdf2(alg) {
  return !!alg && typeof alg === 'object' && String(alg.name).toUpperCase() === 'PBKDF2' && alg.iterations === PRODUKT_ITERATIONEN;
}

// echt: das durchgereichte crypto (Vorgabe webcrypto); beobachten(alg, gesendet): optional, für Proben, sieht jeden
// deriveBits/deriveKey-Aufruf mit dem Algorithmus des Kerns und dem, was an WebCrypto ging; absenken: false reicht auch
// die Produktzahl durch (nur beobachten).
function pbkdf2Huelle(opts) {
  const echt = (opts && opts.echt) || webcrypto;
  const beobachten = opts && opts.beobachten;
  const absenken = !(opts && opts.absenken === false);
  const s = echt.subtle;
  const ableiten = (name) => (alg, ...rest) => {
    const gesendet = absenken && istProduktPbkdf2(alg) && salzVonHuelle(alg) ? { ...alg, iterations: TEST_ITERATIONEN } : alg;
    if (beobachten) beobachten(alg, gesendet, name);
    return s[name](gesendet, ...rest);
  };
  // Ein eigenes Objekt, kein Proxy: ersetzt eine Probe eine Methode (subtle.deriveBits = …), bleibt das echte webcrypto
  // unberührt. Jede Methode liest das echte subtle erst beim Aufruf, damit Proben, die den Prototyp von webcrypto.subtle
  // umhängen, auch hier mitzählen.
  const subtle = {};
  for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(s))) {
    if (k === 'constructor' || typeof s[k] !== 'function') continue;
    subtle[k] = (k === 'deriveBits' || k === 'deriveKey') ? ableiten(k) : (...args) => s[k](...args);
  }
  return {
    subtle,
    getRandomValues: (a) => {
      const z = echt.getRandomValues(a);
      if (absenken && z && z.byteLength >= 8 && z.byteLength <= 64) EIGENE_SALZE.add(alsHex(z));
      return z;
    },
    randomUUID: () => echt.randomUUID(),
  };
}

// Läuft dieser Prozess eine Testdatei? hauptDatei: nur für Proben (Vorgabe require.main.filename).
const TESTS = path.resolve(__dirname, '..');
function imTestprozess(hauptDatei) {
  const f = hauptDatei !== undefined ? hauptDatei : (require.main && require.main.filename);
  return typeof f === 'string' && f !== '' && path.resolve(f).startsWith(TESTS + path.sep);
}
// Für ladeKern: die Hülle, außer echteIterationen ist gesetzt, VD_PBKDF2_ECHT=1 oder der Prozess ist kein Testprozess.
// pbkdf2Beobachten: optional, wie beobachten oben (auch mit echtem Wert).
function kernCrypto(opts) {
  const echt = (opts && opts.echteIterationen) || process.env.VD_PBKDF2_ECHT === '1' || !imTestprozess();
  const beobachten = opts && opts.pbkdf2Beobachten;
  if (echt && !beobachten) return webcrypto;
  return pbkdf2Huelle({ absenken: !echt, beobachten });
}

module.exports = { pbkdf2Huelle, kernCrypto, imTestprozess, istProduktPbkdf2, salzVonHuelle, PRODUKT_ITERATIONEN, TEST_ITERATIONEN };
