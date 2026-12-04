'use strict';
/* ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   e2e-platz-sperre.js — kein Browser-Lauf ohne Suite-Platz außerhalb von CI
   ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Befund BELEG-E2E-OHNE-PLATZEINTRAG (20.11.2026, HOCH): ein Werkzeug startete die ganze Browser-Strecke ohne Suite-Platz; sie
   stand nicht in der Platz-Anzeige, drei kleine Läufe liefen zugleich, Last 17,5. Diese Sperre schließt die Klasse: jede
   playwright.config*.js ruft sperren() beim Laden, und ein Lauf ohne gehaltenen Platz bricht dort ab, bevor ein Browser
   startet — gleich welches Werkzeug ihn gestartet hat. Dieselbe Regel wie die Wache vor `npm test` (volllaufPruefen in
   tools/lib/suite-platz.js): außerhalb von CI läuft der schwere Teil nur mit Platz.

   Durch lässt sie nur, was einen Platz hält oder nicht auf diesem Rechner läuft:
     · VD_SUITE_PLATZ_GEHALTEN — voller Platz, geerbt (tools/lib/suite-platz.js, UMGEBUNG_GEHALTEN)
     · VD_KLEIN_GEHALTEN       — kleiner Platz, geerbt (tools/lib/suite-platz.js, UMGEBUNG_KLEIN)
     · CI / GITHUB_ACTIONS     — die vorhandene CI-Erkennung der Konfiguration (öffentliche CI, eigener Runner)
     · `playwright test --list` — zählt nur, startet keinen Browser
     · eine node:test-Testdatei, die die Konfiguration per require liest (NODE_TEST_CONTEXT=child…, argv[1] ist die
       .test.js) — sie startet keinen Browser. Die Vorlade-Datei jedes Testlaufs nimmt die Platz-Variablen aus der
       Testdatei heraus; ein Playwright-Lauf, den eine Probe selbst startet, hat ein anderes argv[1] und bleibt gesperrt.
   Kein Schalter zum Abstellen: die Sperre verschärft nur. */

const AUFRUF = 'den Lauf unter einem gehaltenen Suite-Platz starten (VD_KLEIN_GEHALTEN oder VD_SUITE_PLATZ_GEHALTEN geerbt), oder in CI';

function e2ePlatzPruefen({ env = process.env, argv = process.argv } = {}) {
  if (env.VD_SUITE_PLATZ_GEHALTEN) return { ok: true, wie: 'voll' };
  if (env.VD_KLEIN_GEHALTEN) return { ok: true, wie: 'klein' };
  if (env.CI || env.GITHUB_ACTIONS === 'true') return { ok: true, wie: 'ci' };
  if (argv.includes('--list')) return { ok: true, wie: 'liste' };
  if (/^child/.test(String(env.NODE_TEST_CONTEXT || '')) && /\.test\.[cm]?js$/.test(String(argv[1] || ''))) return { ok: true, wie: 'probe' };
  return { ok: false, grund: '[e2e-platz-sperre] Browser-Lauf ohne Suite-Platz — er stünde nicht in der Platz-Anzeige. Richtig: ' + AUFRUF };
}

function sperren(optionen) {
  const r = e2ePlatzPruefen(optionen);
  if (!r.ok) throw new Error(r.grund);
  return r;
}

module.exports = { e2ePlatzPruefen, sperren, AUFRUF };
