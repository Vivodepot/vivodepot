'use strict';
/* PBKDF2 in Unit-Tests abgesenkt, das Produkt bleibt bei 600.000 (entschieden 02.12.2026).
   Die Hülle: tests/lib/pbkdf2-testabsenkung.js, eingehängt in ladeKern (tests/load-kern.js).
   P1 kein Schalter im Produkt, die Hülle senkt genau den Wert der Träger ab, kein Browser-Lauf lädt sie.
   P2 mit echtem Wert trägt jede Ableitung und jeder Container 600.000.
   P3 die Absenkung wirkt nur im Test und nur auf 600.000; ein gehüllter Container öffnet im echten Kern nicht.
   Rot-Beweise je Probe an einer veränderten Kopie bzw. mit eingeschalteter Hülle. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const H = require('./lib/pbkdf2-testabsenkung.js');

const REPO = path.join(__dirname, '..');
const PW = 'Pbkdf2-Huelle-Probe-7';
// Die Träger der Konstante (RbB, gemessen am Kanon): jede ausgelieferte Seite, der portierte Krypto-Kern und die Demo-Szenarien.
const TRAEGER = fs.readdirSync(REPO).filter((n) => /^vivodepot[\w-]*\.(html|js)$/.test(n))
  // Die Demo-Depots tragen Container mit dem Zählwert. Gelesen wird, was im Ordner liegt (im öffentlichen Zuschnitt weniger), ohne
  // einen einzelnen Dateinamen zu nennen.
  .concat(fs.existsSync(path.join(REPO, 'tools', 'demo-szenarien'))
    ? fs.readdirSync(path.join(REPO, 'tools', 'demo-szenarien')).filter((n) => n.endsWith('.json')).map((n) => 'tools/demo-szenarien/' + n)
    : []).sort();
const SCHALTER = /pbkdf2-testabsenkung|echteIterationen|VD_PBKDF2|pbkdf2Beobachten/;
const KONSTANTE = /\w*PBKDF2\w*ITERATION\w*["']?\s*[:=]\s*(\d+)/g;

// P1 als Funktion über Texte, damit der Rot-Beweis dieselbe Prüfung an einer veränderten Kopie fährt.
function p1Funde(texte) {
  const funde = [];
  for (const [name, text] of Object.entries(texte)) {
    if (SCHALTER.test(text)) funde.push(name + ': nennt die Test-Hülle oder ihren Schalter');
    for (const m of text.matchAll(KONSTANTE)) {
      const wert = Number(m[1]);
      if (wert !== H.PRODUKT_ITERATIONEN) funde.push(name + ': PBKDF2-Zahl ' + wert + ' statt ' + H.PRODUKT_ITERATIONEN);
    }
  }
  return funde;
}
const traegerTexte = () => Object.fromEntries(TRAEGER.map((n) => [n, fs.readFileSync(path.join(REPO, n), 'utf8')]));

// P2 als Funktion über die beobachteten Aufrufe und den Container.
function p2Funde(aufrufe, umschlag) {
  const funde = [];
  const pbkdf2 = aufrufe.filter((a) => String(a.alg.name).toUpperCase() === 'PBKDF2');
  if (!pbkdf2.length) funde.push('keine PBKDF2-Ableitung beobachtet');
  for (const a of pbkdf2) {
    if (a.alg.iterations !== H.PRODUKT_ITERATIONEN) funde.push(a.weg + ': Kern verlangt ' + a.alg.iterations);
    if (a.gesendet.iterations !== H.PRODUKT_ITERATIONEN) funde.push(a.weg + ': an WebCrypto ging ' + a.gesendet.iterations);
  }
  const zahlen = [...JSON.stringify(umschlag).matchAll(/"iterationen":(\d+)/g)].map((m) => Number(m[1]));
  if (!zahlen.length) funde.push('Container trägt keine kdf.iterationen');
  for (const z of zahlen) if (z !== H.PRODUKT_ITERATIONEN) funde.push('Container trägt iterationen ' + z);
  return funde;
}

async function rundweg(opts) {
  const aufrufe = [];
  const { V } = ladeKern({ ...opts, pbkdf2Beobachten: (alg, gesendet, weg) => aufrufe.push({ alg, gesendet, weg }) });
  await V.depotAnlegen(PW);
  const umschlag = await V.depotSerialisieren();
  await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
  await V.deriveKey(PW, webcrypto.getRandomValues(new Uint8Array(16)));
  return { V, aufrufe, umschlag };
}

test('[PBKDF2·Hülle·P1] kein Träger nennt die Hülle oder ihren Schalter, jede PBKDF2-Zahl der Träger ist die, die die Hülle absenkt', () => {
  assert.ok(TRAEGER.includes('vivodepot.html') && TRAEGER.includes('vivodepot-lesen.html'), 'Positivkontrolle: Kern und Lese-App sind dabei');
  assert.deepEqual(p1Funde(traegerTexte()), []);
  const { V } = ladeKern({ echteIterationen: true });
  assert.equal(V.PBKDF2_ITERATIONS, H.PRODUKT_ITERATIONEN, 'die Hülle senkt genau die Zahl des Kerns ab');
  assert.notEqual(H.TEST_ITERATIONEN, H.PRODUKT_ITERATIONEN);
});

test('[PBKDF2·Hülle·P1·Browser] jede Playwright-Konfiguration beginnt den Lauf über playwrightLaufBeginnen, und der setzt VD_PBKDF2_ECHT=1', () => {
  // Specs laden tests/load-kern.js in Node, um Depots für den Browser zu schreiben oder vom Browser geschriebene zu lesen: dort gilt
  // der echte Wert wie im Browser, und der Browser selbst fährt die ausgelieferten Bytes ohne Hülle.
  const konfigs = fs.readdirSync(REPO).filter((n) => /^playwright\.config.*\.js$/.test(n));
  assert.ok(konfigs.includes('playwright.config.js') && konfigs.length >= 2, 'Positivkontrolle: die Konfigurationen sind gefunden');
  const ohne = konfigs.filter((n) => !/require\('\.\/tools\/lib\/test-lauf\.js'\)\.playwrightLaufBeginnen\(\)/.test(fs.readFileSync(path.join(REPO, n), 'utf8')));
  assert.deepEqual(ohne, []);
  const TL = require('../tools/lib/test-lauf.js');
  const env = { [TL.UMGEBUNG_LAUF]: require('node:os').tmpdir() };
  TL.playwrightLaufBeginnen({ env });
  assert.equal(env.VD_PBKDF2_ECHT, '1');
  const vorher = process.env.VD_PBKDF2_ECHT;
  try { process.env.VD_PBKDF2_ECHT = env.VD_PBKDF2_ECHT; assert.equal(H.kernCrypto({}), webcrypto, 'mit der Umgebung des Laufs rechnet ladeKern echt'); }
  finally { if (vorher === undefined) delete process.env.VD_PBKDF2_ECHT; else process.env.VD_PBKDF2_ECHT = vorher; }
});

test('[PBKDF2·Hülle·P1·Rot-Beweis] eine Kernkopie mit 1000 und eine, die VD_PBKDF2 nennt, werden erkannt', () => {
  const texte = traegerTexte();
  const zahl = { ...texte, 'vivodepot.html': texte['vivodepot.html'].replace('const PBKDF2_ITERATIONS = 600000;', 'const PBKDF2_ITERATIONS = 1000;') };
  assert.notEqual(zahl['vivodepot.html'], texte['vivodepot.html'], 'die Ersetzung greift');
  assert.ok(p1Funde(zahl).some((f) => /vivodepot\.html: PBKDF2-Zahl 1000/.test(f)));
  const schalter = { ...texte, 'vivodepot.html': texte['vivodepot.html'] + '\n<!-- process.env.VD_PBKDF2_ECHT -->\n' };
  assert.ok(p1Funde(schalter).some((f) => /vivodepot\.html: nennt die Test-Hülle/.test(f)));
});

test('[PBKDF2·Hülle·P2] mit echtem Wert: Anlegen, Speichern, Öffnen mit Passwort und Übergabe-Ableitung tragen 600.000, der Container auch', async () => {
  const { aufrufe, umschlag } = await rundweg({ echteIterationen: true });
  assert.deepEqual(p2Funde(aufrufe, umschlag), []);
  assert.ok(aufrufe.some((a) => a.weg === 'deriveBits') && aufrufe.some((a) => a.weg === 'deriveKey'), 'beide Ableitungswege beobachtet');
});

test('[PBKDF2·Hülle·P2·Rot-Beweis] derselbe Weg mit eingeschalteter Hülle fällt durch P2', async () => {
  const { aufrufe, umschlag } = await rundweg({});
  assert.ok(p2Funde(aufrufe, umschlag).some((f) => /an WebCrypto ging 1000/.test(f)));
});

test('[PBKDF2·Hülle·P3] gehüllt: WebCrypto sieht 1000, der Container trägt 600.000, eine andere Zahl geht unverändert durch', async () => {
  const { aufrufe, umschlag } = await rundweg({});
  const pbkdf2 = aufrufe.filter((a) => a.alg.name === 'PBKDF2');
  assert.ok(pbkdf2.length >= 2);
  // Gesenkt wird genau dann, wenn das Salz aus der Hülle kam (Anlegen, Speichern, Öffnen derselben Datei); ein fest eingebautes Salz geht echt.
  const gesenkt = pbkdf2.filter((a) => a.gesendet.iterations === H.TEST_ITERATIONEN);
  assert.ok(gesenkt.length >= 2, 'Anlegen und Öffnen laufen gesenkt');
  for (const a of pbkdf2) {
    assert.equal(a.alg.iterations, H.PRODUKT_ITERATIONEN);
    assert.equal(a.gesendet.iterations, H.salzVonHuelle(a.alg) ? H.TEST_ITERATIONEN : H.PRODUKT_ITERATIONEN);
  }
  assert.ok(/"iterationen":600000/.test(JSON.stringify(umschlag)));
  // Eine andere Zahl (abgelehnte, fremde, ältere) geht unverändert an WebCrypto.
  const gesehen = [];
  const c = H.pbkdf2Huelle({ beobachten: (alg, gesendet) => gesehen.push(gesendet.iterations) });
  const km = await c.subtle.importKey('raw', new TextEncoder().encode(PW), 'PBKDF2', false, ['deriveBits']);
  const salz = new Uint8Array(16);
  const a = await c.subtle.deriveBits({ name: 'PBKDF2', salt: salz, iterations: 2000, hash: 'SHA-256' }, km, 256);
  const kmE = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(PW), 'PBKDF2', false, ['deriveBits']);
  const b = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', salt: salz, iterations: 2000, hash: 'SHA-256' }, kmE, 256);
  assert.deepEqual(gesehen, [2000]);
  assert.deepEqual(Buffer.from(a), Buffer.from(b), 'gleiches Ergebnis wie ungehüllt');
});

test('[PBKDF2·Hülle·P3·Fremdsalz] ein Salz, das nicht aus der Hülle kam (Fixture, ältere Datei), läuft mit 600.000 und gleichem Ergebnis', async () => {
  const gesehen = [];
  const c = H.pbkdf2Huelle({ beobachten: (alg, gesendet) => gesehen.push(gesendet.iterations) });
  const salz = new Uint8Array(16).fill(7);
  const alg = { name: 'PBKDF2', salt: salz, iterations: H.PRODUKT_ITERATIONEN, hash: 'SHA-256' };
  const km = await c.subtle.importKey('raw', new TextEncoder().encode(PW), 'PBKDF2', false, ['deriveBits']);
  const a = await c.subtle.deriveBits(alg, km, 256);
  const kmE = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(PW), 'PBKDF2', false, ['deriveBits']);
  const b = await webcrypto.subtle.deriveBits(alg, kmE, 256);
  assert.deepEqual(gesehen, [H.PRODUKT_ITERATIONEN]);
  assert.deepEqual(Buffer.from(a), Buffer.from(b));
  // Gegenprobe: dasselbe Salz, von der Hülle ausgegeben, wird gesenkt.
  const eigen = c.getRandomValues(new Uint8Array(16));
  await c.subtle.deriveBits(Object.assign({}, alg, { salt: eigen }), km, 256);
  assert.deepEqual(gesehen, [H.PRODUKT_ITERATIONEN, H.TEST_ITERATIONEN]);
});

test('[PBKDF2·Hülle·P3·Grenze] ein im gehüllten Kern geschriebener Container öffnet im echten Kern nicht (falsches Passwort, kein Absturz)', async () => {
  const { umschlag } = await rundweg({});
  const echt = ladeKern({ echteIterationen: true });
  await assert.rejects(() => echt.V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW), (e) => {
    assert.ok(e instanceof Error, 'ein Fehler, kein Absturz ohne Fehlerobjekt');
    assert.ok(/passwort|entschl|decrypt|operation/i.test(String(e.message || e.name)), 'Meldung: ' + (e.message || e.name));
    return true;
  });
});

test('[PBKDF2·Hülle·Werkzeug] außerhalb eines Testprozesses gibt es keine Absenkung: ein Werkzeug schützt mit 600.000', () => {
  const { execFileSync } = require('node:child_process');
  const os = require('node:os');
  const lib = path.join(__dirname, 'lib', 'pbkdf2-testabsenkung.js');
  const frage = 'process.stdout.write(String(require(' + JSON.stringify(lib) + ').kernCrypto() === require("node:crypto").webcrypto))';
  const ohneSchalter = Object.assign({}, process.env); delete ohneSchalter.VD_PBKDF2_ECHT;
  // node -e (kein Hauptmodul) und ein Hauptmodul außerhalb von tests/ (wie tools/modul-erzeugen.js von der Kommandozeile).
  assert.equal(execFileSync(process.execPath, ['-e', frage], { env: ohneSchalter, encoding: 'utf8' }), 'true');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pbkdf2-werkzeug-'));
  try {
    const haupt = path.join(tmp, 'werkzeug.js');
    fs.writeFileSync(haupt, frage, 'utf8');
    assert.equal(execFileSync(process.execPath, [haupt], { env: ohneSchalter, encoding: 'utf8' }), 'true');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  // In dieser Testdatei gilt die Hülle.
  assert.equal(H.imTestprozess(), true);
});

test('[PBKDF2·Hülle·Werkzeug·Rot-Beweis] die Erkennung unterscheidet Testdatei, Werkzeug und fehlendes Hauptmodul', () => {
  assert.equal(H.imTestprozess(path.join(__dirname, 'x.test.js')), true);
  assert.equal(H.imTestprozess(path.join(REPO, 'tools', 'modul-erzeugen.js')), false);
  assert.equal(H.imTestprozess(path.join(REPO, 'tests-nachbar', 'x.js')), false);
  assert.equal(H.imTestprozess(''), false);
  assert.equal(H.imTestprozess(null), false);
});

test('[PBKDF2·Hülle·Schalter] VD_PBKDF2_ECHT=1 liefert das echte webcrypto, ohne Schalter die Hülle', () => {
  const vorher = process.env.VD_PBKDF2_ECHT;
  try {
    process.env.VD_PBKDF2_ECHT = '1';
    assert.equal(H.kernCrypto({}), webcrypto);
    delete process.env.VD_PBKDF2_ECHT;
    assert.notEqual(H.kernCrypto({}), webcrypto);
    assert.equal(H.kernCrypto({ echteIterationen: true }), webcrypto);
  } finally {
    if (vorher === undefined) delete process.env.VD_PBKDF2_ECHT; else process.env.VD_PBKDF2_ECHT = vorher;
  }
});
