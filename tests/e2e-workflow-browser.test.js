'use strict';
/* ════════════════════════════════════════════════════════════════════════
   e2e-workflow-browser.test.js — der öffentliche Job E2E-Reisen installiert jeden Browser, den seine Konfiguration startet (17.10.2026)
   ────────────────────────────────────────────────────────────────────────
   Von v928 bis v930 war der Workflow „E2E-Reisen“ im öffentlichen Repo rot, für jeden sichtbar: der Job installierte nur chromium,
   aber drei Specs der Standardkonfiguration starten WebKit selbst (`webkit.launch(`), und Playwright meldete „Executable doesn't
   exist … webkit“. Geprüft: die Browser aus den Projekten von playwright.config.js und aus den Specs, die einen Browser selbst
   starten, stehen alle in der Installationszeile des Jobs e2e-reisen. Rot-Beweis an eingesetztem Text. Die Erhebung liegt in
   tools/lib/e2e-workflow-browser.js; der öffentliche Lauf (tools/oeffentlicher-lauf-beleg.js) liest dieselbe.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const REPO = path.join(__dirname, '..');

const { selbstGestartet, installiert, abgleich } = require('../tools/lib/e2e-workflow-browser.js');

test('[E2E-Workflow·Browser] der Job e2e-reisen installiert jeden Browser, den die Standardkonfiguration startet', () => {
  const r = abgleich(REPO);
  assert.ok(r.specs > 50, 'Vorbedingung: die Specs sind gelesen');
  assert.ok(r.ausSpecs.includes('webkit'), 'Vorbedingung: mindestens eine Spec startet WebKit selbst');
  assert.ok(r.installiert, 'Vorbedingung: der Job e2e-reisen steht im Workflow');
  assert.deepEqual(r.fehlend, [], 'Browser fehlt in der Installation des Jobs e2e-reisen');
});

test('[E2E-Workflow·Browser·Rot-Beweis] ein fehlender Browser fällt auf, ein vorhandener nicht', () => {
  const wf = (zeile) => 'jobs:\n  schicht1-unit:\n    steps:\n      - run: npx playwright install chromium firefox webkit\n'
    + '  e2e-reisen:\n    steps:\n      - run: ' + zeile + '\n      - run: npm run test:e2e\n';
  assert.deepEqual(installiert(wf('npx playwright install --with-deps chromium'), 'e2e-reisen'), ['chromium'], 'nur der eigene Job zählt, nicht der Nachbar');
  assert.deepEqual(installiert(wf('npx playwright install --with-deps chromium webkit'), 'e2e-reisen'), ['chromium', 'webkit']);
  assert.deepEqual(selbstGestartet("const b = await webkit.launch();\nawait firefox.launchPersistentContext(d);"), ['webkit', 'firefox']);
  assert.deepEqual(selbstGestartet("// webkit\nconst { webkit } = require('@playwright/test');"), [], 'ein Import allein startet nichts');
});

/* DIE UMGEBUNG BLEIBT (12.12.2026): der öffentliche Lauf liest die Konfiguration vor `npm test`. playwright.config.js setzt beim
   Laden VD_PBKDF2_ECHT=1 (dazu TMPDIR, NODE_OPTIONS, Laufverzeichnis); die Unit-Proben erbten das, und die PBKDF2-Absenkung der
   Proben blieb im öffentlichen Lauf aus. Nachgestellt wie dort: eine Umgebung ohne Schalter und ohne Laufverzeichnis. */
function mitUmgebungWieImLauf(fn) {
  const TL = require('../tools/lib/test-lauf.js');
  const gesichert = { ...process.env };
  for (const k of ['VD_PBKDF2_ECHT', TL.UMGEBUNG_LAUF, TL.UMGEBUNG_BESITZER]) delete process.env[k];
  try { return fn(TL); } finally {
    for (const k of Object.keys(process.env)) if (!(k in gesichert)) delete process.env[k];
    for (const [k, v] of Object.entries(gesichert)) if (process.env[k] !== v) process.env[k] = v;
  }
}

test('[E2E-Workflow·Browser·Umgebung] der Abgleich liest die Konfiguration, ohne die Umgebung des Prozesses zu ändern; die PBKDF2-Absenkung bleibt', () => {
  const { webcrypto } = require('node:crypto');
  const H = require('./lib/pbkdf2-testabsenkung.js');
  mitUmgebungWieImLauf(() => {
    const vorher = { ...process.env };
    const r = abgleich(REPO);
    assert.ok(r.specs > 50, 'Vorbedingung: die Konfiguration ist gelesen');
    assert.deepEqual({ ...process.env }, vorher, 'die Umgebung nach dem Abgleich ist die von vorher');
    assert.equal(process.env.VD_PBKDF2_ECHT, undefined);
    assert.notEqual(H.kernCrypto({}), webcrypto, 'ein danach geladener Kern bekommt die Hülle');
  });
});

test('[E2E-Workflow·Browser·Umgebung·Rot-Beweis] die Konfiguration selbst setzt den Schalter beim Laden; ohne den Leser erbte ihn jeder Kindprozess', () => {
  mitUmgebungWieImLauf((TL) => {
    const konfigPfad = path.join(REPO, 'playwright.config.js');
    delete require.cache[require.resolve(konfigPfad)];
    require(konfigPfad);
    try {
      assert.equal(process.env.VD_PBKDF2_ECHT, '1', 'direkt geladen steht der Schalter in process.env');
      assert.ok(process.env[TL.UMGEBUNG_LAUF], 'und ein Laufverzeichnis');
    } finally { TL.playwrightLaufBeenden({ env: process.env }); }
  });
});
