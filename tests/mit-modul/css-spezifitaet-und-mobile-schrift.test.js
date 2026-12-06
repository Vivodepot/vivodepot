'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Zwei Lehren aus dem toten Token-Satz (27.07.2026, Posten 36)
   ────────────────────────────────────────────────────────────────────────
   Ein `@media (max-width: 760px)`-Block setzte sieben Token an `html`. Sie
   haben NIE gewirkt: `:root` ist eine Pseudoklasse (0-1-0), `html` ein
   Typselektor (0-0-1), und `@media` addiert nichts zur Spezifität. Die
   `:root`-Werte gewannen unabhängig von der Reihenfolge.

   Es fiel weder beim Lesen noch beim Testen auf — die Deklaration stand da
   und sah wirksam aus. Gefunden wurde es erst, als eine Messung über eine
   ECHTE Eigenschaft in px andere Zahlen lieferte als der Quelltext versprach.

   Dieser Test hält zweierlei:
     1. die Klasse — keine `html`-Regel, die `:root` schon setzt;
     2. die ENTSCHEIDUNG, die daraus folgte — mobile Schrift wird nicht
        verkleinert. Sie steht als Prüfung da, nicht als Kommentar.
   ════════════════════════════════════════════════════════════════════════ */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { funde } = require('../../tools/css-tote-html-regeln.js');

const HTML_PATH = path.join(__dirname, '..', '..', 'vivodepot.html');
const { kernMitHeute } = require('../helfer/kern-mit-erscheinungsbild.js');
const HTML = kernMitHeute(fs.readFileSync(HTML_PATH, 'utf8'));   // v894: das Stylesheet kommt mit dem Erscheinungsbild „heute".

/* ── 1 · Die Klasse: tote html-Regeln ─────────────────────────────────── */
/* LAUFZEIT (04.12.2026): funde() ist im Text quadratisch (deklarationen() zählt je Deklaration die Zeilen ab Anfang) und
   brauchte auf dem ganzen Kern, rund 10 MB, 138–144 s je Aufruf; die Datei rief es dreimal auf, etwa 7 Min. Jetzt läuft
   funde() je Datei einmal auf dem ganzen Kern ([Spezifitaet]). Die zwei Kontrollen fügen ihre Regel in das Stylesheet ein,
   das den 760er-Block trägt, und prüfen nur dieses: rund 0,4 MB, etwa 1,5 s. Dass der Marker dort steht, prüft die
   Probe zuerst; sonst bewiese die Kontrolle nichts. */
const MARKER_760 = '@media (max-width: 760px) {';
const STIL_760 = [...HTML.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).filter((c) => c.includes(MARKER_760));

test('[Spezifitaet·Kontrollgrundlage] der 760er-Block steht in genau einem Stylesheet des Kerns', () => {
  assert.equal(STIL_760.length, 1, 'die Kontrollen brauchen genau ein Stylesheet mit „' + MARKER_760 + '“');
});

test('[Spezifitaet] keine Eigenschaft an `html`, die `:root` schon setzt', () => {
  assert.deepEqual(funde(HTML), [],
    'Diese Zeilen wirken NICHT — `:root` (0-1-0) ueberstimmt `html` (0-0-1), und eine\n' +
    '@media-Query addiert keine Spezifitaet. Sie sehen wirksam aus und sind es nicht.');
});

test('[Spezifitaet·Positivkontrolle] eine eingefuegte tote Regel wird gemeldet', () => {
  // Genau der Zustand, der bis zum 27.07. im 760er-Block stand.
  const mit = STIL_760[0].replace(MARKER_760, MARKER_760 + ' html { --space-5: 1.1rem; }');
  assert.notEqual(mit, STIL_760[0], 'die tote Regel muss eingefuegt sein');
  const g = funde(mit);
  assert.equal(g.length, 1, 'die eingebaute tote Regel MUSS gemeldet werden');
  assert.match(g[0], /--space-5/, 'und zwar namentlich');
  assert.match(g[0], /0-1-0 gegen 0-0-1/, 'mit dem Grund, nicht nur mit dem Fund');
});

test('[Spezifitaet·Negativkontrolle] dieselbe Eigenschaft an `html` OHNE :root-Gegenstueck ist still', () => {
  // Ohne sie belegte die Positivkontrolle nur, dass der Detektor feuert — nicht,
  // dass er unterscheidet. Eine Pruefung, die jede `html`-Regel meldet, waere dort
  // ebenso gruen und hier unbrauchbar (§3.5d).
  const mit = STIL_760[0].replace(MARKER_760, MARKER_760 + ' html { --gibt-es-nur-hier-4711: 1rem; }');
  assert.notEqual(mit, STIL_760[0], 'die Regel muss eingefuegt sein');
  assert.deepEqual(funde(mit), [],
    'eine Eigenschaft, die `:root` NICHT setzt, wird von `html` sehr wohl gesetzt — ' +
    'sie darf nicht als tot gemeldet werden');
});

/* ── 2 · Die Entscheidung: mobile Schrift wird nicht verkleinert ───────── */
const GRUND = 'Zielgruppe liest am Handy; mobile Schrift wird nicht verkleinert.';
const SCHRIFT_TOKEN = ['--fs-base', '--fs-lg', '--fs-xl', '--fs-2xl'];

/* AIR-HÄNGER (04.12.2026, Läufe 47113847379, 47130815263, 47156011374): die volle Suite stand auf dem Air dreimal 20 min ohne
   Ausgabe an dieser Datei. Je Messung startete sie ein eigenes Chromium und lud den ganzen Kern mit seinen Skripten; weder
   evaluate noch close hatten eine Frist. Gemessen wird nur CSS: jetzt ein Browser für die Datei, die Seite ohne Skripte des Kerns,
   jeder Schritt mit Frist. Ein Hänger endet so als rote Meldung mit dem Schritt, nicht als stummer Stillstand.
   Probe: [Mobile Schrift·Frist] unten. */
const FRIST_MS = 30000;
function mitFrist(versprechen, schritt, ms = FRIST_MS) {
  let t;
  const ablauf = new Promise((_, nein) => { t = setTimeout(() => nein(new Error('Frist ' + ms + ' ms überschritten: ' + schritt)), ms); });
  return Promise.race([versprechen, ablauf]).finally(() => clearTimeout(t));
}
let browserVersprechen = null;
function browserHolen() {
  if (!browserVersprechen) {
    const { chromium } = require('playwright');
    browserVersprechen = mitFrist(chromium.launch(require('../../tools/lib/netz-sperre.js').mitSperre()), 'Chromium starten');
  }
  return browserVersprechen;
}
after(async () => {
  if (!browserVersprechen) return;
  try { await mitFrist(browserVersprechen.then((b) => b.close()), 'Chromium schließen', 10000); } catch (_) { /* --test-force-exit beendet den Rest */ }
});

async function schriftGroessen(html, breite, frist = FRIST_MS) {
  const browser = await browserHolen();
  const kontext = await mitFrist(browser.newContext({ viewport: { width: breite, height: 800 }, javaScriptEnabled: false }), 'Kontext', frist);
  const tmpDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vd-schrift-'));
  try {
    const seite = await mitFrist(kontext.newPage(), 'Seite', frist);
    seite.setDefaultTimeout(frist);
    const tmp = path.join(tmpDir, `${breite}-${html.length}.html`);
    fs.writeFileSync(tmp, html);
    await seite.goto('file://' + tmp);
    return await mitFrist(seite.evaluate((toks) => {
      const q = document.createElement('div');
      document.body.appendChild(q);
      const o = {};
      for (const t of toks) { q.style.fontSize = 'var(' + t + ')'; o[t] = parseFloat(getComputedStyle(q).fontSize); }
      q.remove(); return o;
    }, SCHRIFT_TOKEN), 'Messen', frist);
  } finally {
    await mitFrist(kontext.close(), 'Kontext schließen', 10000).catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function kleinerAmHandy(mobil, breit) {
  return SCHRIFT_TOKEN.filter((t) => mobil[t] < breit[t])
    .map((t) => `${t}: ${mobil[t]}px bei 390 px gegen ${breit[t]}px bei 1200 px`);
}

test('[Mobile Schrift] keine Schriftgroesse ist am Handy kleiner als am Desktop', async () => {
  const kleiner = kleinerAmHandy(await schriftGroessen(HTML, 390), await schriftGroessen(HTML, 1200));
  assert.deepEqual(kleiner, [], GRUND + '\n  ' + kleiner.join('\n  '));
});

test('[Mobile Schrift·Positivkontrolle] eine eingebaute Verkleinerung faellt auf', async () => {
  const mit = HTML.replace('@media (max-width: 760px) {',
    '@media (max-width: 760px) { :root { --fs-base: 0.8rem; }');
  const kleiner = kleinerAmHandy(await schriftGroessen(mit, 390), await schriftGroessen(mit, 1200));
  assert.equal(kleiner.length, 1, 'die eingebaute Verkleinerung MUSS auffallen');
  assert.match(kleiner[0], /--fs-base/);
});

test('[Mobile Schrift·Negativkontrolle] am Handy GROESSER gesetzt ist erlaubt', async () => {
  // Die Regel verbietet Verkleinerung, nicht Abweichung. Ohne diese Kontrolle
  // waere sie von „mobil muss gleich sein" nicht zu unterscheiden.
  const mit = HTML.replace('@media (max-width: 760px) {',
    '@media (max-width: 760px) { :root { --fs-base: 1.3rem; }');
  assert.deepEqual(kleinerAmHandy(await schriftGroessen(mit, 390), await schriftGroessen(mit, 1200)), []);
});

test('[Spezifitaet·Rot-Beweis] ein Kommentar vor `:root` verdeckt die Konkurrenz nicht', () => {
  const css = '/* Kopf */\n:root { --x: 1; }\nhtml { --x: 2; }\n';
  assert.equal(funde(css).length, 1, 'die tote html-Regel wird auch hinter einem Kommentar gefunden');
});

/* ROT-BEWEIS der Frist: eine Seite, deren Skript den Hauptfaden festhält, hielt die alte Messung (Skripte an, ohne Frist) an.
   Mit Skripten aus läuft dieselbe Seite durch; die Frist selbst endet als Fehler mit dem Schritt. */
test('[Mobile Schrift·Frist] ein Skript, das den Hauptfaden festhält, hält die Messung nicht an', async () => {
  const haenger = HTML.replace('</body>', '<script>for(;;){}</script></body>');
  const w = await schriftGroessen(haenger, 390);
  assert.ok(SCHRIFT_TOKEN.every((t) => Number.isFinite(w[t])), JSON.stringify(w));
  await assert.rejects(mitFrist(new Promise(() => {}), 'Probe', 50), /Frist 50 ms überschritten: Probe/);
});
