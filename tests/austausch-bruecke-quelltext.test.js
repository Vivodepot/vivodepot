'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Austausch-Brücke: Rand der Seite und Trennung vom Kern (Nachtrag zu U2-ADR-512, 29.11.2026)
   ────────────────────────────────────────────────────────────────────────
   WAS DIESE PROBE HÄLT
     1. share/austausch/bruecke.html trägt genau die CSP der Pod-Brücke, kein Inline-Skript, keinen Inline-Handler, nur eigene Skripte.
     2. Kern und Lese-App bleiben bei connect-src 'none' und laden kein Skript aus austausch/.
     3. Eingebettet läuft die Seite nicht (Gegenlesung Krypto, Bedingung 4): die Prüfung auf window.top steht vor dem ersten Zuhörer.
     4. Kein Speicher (localStorage, sessionStorage, Cookies), keine Krypto des Depots; der Schlüssel entsteht nur mit extractable false.
     5. Die Herkünfte der Anwendung sind dieselben wie bei der Pod-Brücke, aus share/betrieb.json.
   Jede Prüfung hat ihren Rot-Beweis an einer veränderten Kopie im Speicher.
   ════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const W = path.join(__dirname, '..');
const { fertigerOrdner } = require('../tools/lib/seiten-fertigen.js');
// Die Seiten, wie sie ausgeliefert werden: share/ und pod/ aus dem Fertigungsschritt, alles andere aus dem Repo.
const lesen = (d) => { const o = d.split('/')[0]; return fs.readFileSync(o === 'share' || o === 'pod' ? path.join(fertigerOrdner(o), d.slice(o.length + 1)) : path.join(W, d), 'utf8'); };
const JS = ['share/austausch/bruecke.js', 'share/austausch/gegenstelle.js', 'share/austausch/smart-backend.js', 'share/austausch/konfiguration.js'];
const CSP_SOLL = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src https:; img-src 'self'; base-uri 'none'; form-action 'none'";

function cspAus(html) { const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/); return m && m[1].replace(/\s+/g, ' ').trim(); }
function randFehler(html) {
  const f = [];
  if (cspAus(html) !== CSP_SOLL) f.push('csp');
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) f.push('inline-skript');
  for (const m of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)) if (!/^[a-z-]+\.js$/.test(m[1])) f.push('skript-fremd:' + m[1]);
  if (/\son[a-z]+=/.test(html)) f.push('inline-handler');
  if (!/<meta name="referrer" content="no-referrer">/.test(html)) f.push('referrer');
  return f;
}

test('[Austausch-Brücke·Rand] die Seite trägt genau die CSP, kein Inline-Skript, nur eigene Skripte', () => {
  assert.deepEqual(randFehler(lesen('share/austausch/bruecke.html')), []);
});

test('[Austausch-Brücke·Rand·Rot-Beweis] eine weitere Quelle, ein Inline-Skript, ein fremdes Skript, ein Handler fallen auf', () => {
  const h = lesen('share/austausch/bruecke.html');
  assert.ok(randFehler(h.replace("connect-src https:; img-src", "connect-src https: http:; img-src")).includes('csp'));
  assert.ok(randFehler(h.replace('</body>', '<script>1</script></body>')).includes('inline-skript'));
  assert.ok(randFehler(h.replace('</body>', '<script src="https://cdn.example/x.js"></script></body>')).some((x) => x.startsWith('skript-fremd')));
  assert.ok(randFehler(h.replace('<button id="auftrag-ja"', '<button onclick="x()" id="auftrag-ja"')).includes('inline-handler'));
});

test('[Austausch-Brücke·Kern] Kern und Lese-App bleiben bei connect-src none und laden nichts aus austausch/', () => {
  for (const d of ['vivodepot.html', 'vivodepot-lesen.html']) {
    const h = lesen(d);
    const csp = h.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
    assert.ok(csp && /connect-src 'none'/.test(csp[1]), d + ': connect-src none');
    assert.ok(!/<script[^>]*src="[^"]*austausch\//.test(h), d + ': kein Skript aus austausch/');
  }
});

/* Führt bruecke.js in einer Hülle aus, die eine eingebettete Seite spielt, und zählt die Zuhörer. */
function zuhoererBeiEinbettung(quelltext) {
  const zuhoerer = [];
  const doc = { readyState: 'complete', body: { textContent: 'x' }, getElementById: () => ({ hidden: true, textContent: '' }) };
  const fenster = { top: {}, opener: null, VD_GEGENSTELLE: {}, VD_SMART: { FEHLER: {} }, VD_AUSTAUSCH_KONFIG: { herkuenfte: [], texte: {} }, addEventListener: (t) => zuhoerer.push(t) };
  fenster.self = fenster;
  vm.runInNewContext(quelltext, { self: fenster, document: doc, module: undefined, require: undefined });
  return { zuhoerer, leer: doc.body.textContent === '' };
}

test('[Austausch-Brücke·Einbetten] (4) eingebettet nimmt die Seite keine Nachricht an und zeigt nichts', () => {
  const r = zuhoererBeiEinbettung(lesen('share/austausch/bruecke.js'));
  assert.deepEqual(r.zuhoerer, []);
  assert.equal(r.leer, true);
});

test('[Austausch-Brücke·Einbetten·Rot-Beweis] ohne die Prüfung auf window.top hörte die eingebettete Seite zu', () => {
  const ohne = lesen('share/austausch/bruecke.js').replace('if (wurzel.top !== wurzel.self) { document.body.textContent = \'\'; return; }', '');
  assert.notEqual(ohne, lesen('share/austausch/bruecke.js'), 'die Prüfung steht im Quelltext');
  assert.deepEqual(zuhoererBeiEinbettung(ohne).zuhoerer, ['message']);
});

const SPEICHER = /\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/;
// `u.password` ist die Prüfung auf Zugangsdaten in einer Adresse, kein Passwort des Depots.
const DEPOT_KRYPTO = /\b(deriveKey|deriveBits|unwrapKey|kekAbleiten|depotEntschluesseln|passwort)\b|(?<!\.)\bpassword\b|PBKDF2/i;
test('[Austausch-Brücke·Trennung] kein Speicher, keine Krypto des Depots, der Schlüssel nur mit extractable false', () => {
  for (const d of JS) {
    const js = lesen(d);
    assert.ok(!SPEICHER.test(js), d + ': Speicher');
    assert.ok(!DEPOT_KRYPTO.test(js), d + ': Depot-Krypto');
  }
  const sb = lesen('share/austausch/smart-backend.js');
  const erzeugt = [...sb.matchAll(/generateKey\(([^)]*)\)/g)].map((m) => m[1]);
  assert.equal(erzeugt.length, 1);
  assert.match(erzeugt[0], /,\s*false,/);
  assert.ok(SPEICHER.test('x.localStorage.setItem') && DEPOT_KRYPTO.test("deriveKey("), 'Rot-Beweis der Muster');
});

test('[Austausch-Brücke·Herkunft] dieselben Herkünfte der Anwendung wie die Pod-Brücke', () => {
  const lade = (d, name) => { const s = {}; vm.runInNewContext(lesen(d), { self: s }); return s[name].herkuenfte.slice(); };
  assert.equal(lade('pod/konfiguration.js', 'VD_POD_KONFIG').length, 4, 'die vier Herkünfte der Anwendung');
  assert.deepEqual(JSON.parse(JSON.stringify(lade('share/austausch/konfiguration.js', 'VD_AUSTAUSCH_KONFIG'))), JSON.parse(JSON.stringify(lade('pod/konfiguration.js', 'VD_POD_KONFIG'))));
});
