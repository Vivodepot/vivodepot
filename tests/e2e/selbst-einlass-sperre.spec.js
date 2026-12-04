'use strict';
/* Die Wahl statt der Sperre im Browser (Schutz-Wagen; Entscheidungen der Produktverantwortung 04.10.2026: E1 bei jedem
   Öffnen fragen, nichts außerhalb der Datei speichern; E3 Wortlaute). Beide Wege:
   Weg 1: in den Einstellungen steht der Knopf wieder; ein Modul aus einer Datei wird erst nach der Frage eingelesen,
   „Abbrechen“ liest nichts ein.
   Weg 2: eine Depot-Datei mit einem eingebetteten Modul, das nicht ab Werk ist, zeigt beim Öffnen die Wahl, nichts
   vorgewählt; „Ohne diese Erweiterungen öffnen“ lässt den Text des Moduls aus, das angekreuzte Modul wirkt.
   Die Datei entsteht wie in der Node-Probe: ein Kern legt das Depot an, legt das Modul hinein und serialisiert es.
   NACHTRAG 29.11.2026 (Einlass nur geprüft, signiert, zertifiziert; U2-ADR-145/499 Nachtrag): Die Frage vor dem Einlesen und die
   Wahl beim Öffnen sind fort. Die Proben messen jetzt im Browser, dass beide Wege zu sind: der Dateiwähler weist ein unsigniertes
   Modul ohne Rückfrage ab, beim Öffnen erscheint keine Wahl, und das Modul der Datei wirkt nicht und bleibt mit „nicht verwendet“
   genannt, ohne Knopf „Verwenden“. Die Einheitsproben heißen [Sperre·…]. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegen, einstellungenAbschnittOeffnen } = require('./helpers');
const { ladeKern } = require('../load-kern.js');

const PW = 'sperre-e2e-pw-2026-10-04';
const MODUL = { modulTyp: 'textsatz', moduleVersion: 1, sprache: 'fr', texte: { 'strings:fussQuellcode.text': 'FREMD-E2E' } };

async function depotMitFremdemModul() {
  const Q = ladeKern({ produkt: 'privat-de' }).V;
  await Q.depotAnlegen(PW);
  Q.akteurSelbstErklaeren('Fremd');
  const d = JSON.parse(JSON.stringify(Q.getData()));
  d.textsatzModule = (d.textsatzModule || []).concat([JSON.parse(JSON.stringify(MODUL))]);
  d.textsprache = 'fr';
  Q.setData(d);
  return JSON.parse(JSON.stringify(await Q.depotSerialisieren()));
}

/* Der Text des Moduls (fussQuellcode) steht seit 03.11.2026 nicht mehr in einer festen Fußleiste, sondern auf der Seite „Über und Hinweise“:
   dort wird gemessen, ob er wirkt — sonst wäre „nicht enthalten“ auch ohne Sperre erfüllt. */
async function ueberSeite(page) {
  await page.evaluate(() => document.querySelector('[data-ueber-hinweise]').click());
  await expect(page.locator('.ueber-hinweise')).toBeVisible();
}

async function fremdeDateiOeffnen(page) {
  const umschlag = await depotMitFremdemModul();
  await oeffneApp(page);
  await page.evaluate(async ([u, pw]) => { await window.__vdOeffentlich.depotLaden(u, pw); window.__vdOeffentlich.betreteApp(); }, [umschlag, PW]);
  await page.waitForFunction(() => document.querySelectorAll('#sidebar [data-sektor]').length > 0, null, { timeout: 15000 });
  // Eine Wahl käme über die Dialog-Reihe nach dem Betreten; kurz warten, damit ihr Fehlen etwas belegt.
  await page.waitForTimeout(1500);
}

test('[Sperre·E2E·Weg 1] der Knopf steht; ein unsigniertes Modul aus einer Datei wird ohne Rückfrage abgewiesen', async ({ page }) => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'wahl-e2e-'));
  const datei = path.join(ordner, 'fremdes-modul.json');
  fs.writeFileSync(datei, JSON.stringify(MODUL));
  try {
    await oeffneApp(page);
    await depotAnlegen(page);
    await page.locator('#tb-einstellungen').click();
    await einstellungenAbschnittOeffnen(page, '#einst-modul-einlassen');
    await expect(page.locator('#einst-modul-einlassen')).toBeVisible();
    await expect(page.locator('#einst-modul-einlassen-gesperrt')).toHaveCount(0);
    await page.locator('#einst-modul-datei').setInputFiles(datei);
    await page.waitForTimeout(1500);
    await expect(page.locator('#erweiterung-hinzufuegen-frage'), 'keine Rückfrage für ein unsigniertes Modul').toHaveCount(0);
    expect(await page.evaluate(() => (window.__vdOeffentlich.ankerDaten().textsatzModule || []).length), 'nichts eingelesen').toBe(0);
    await expect(page.locator('#toast-host .toast', { hasText: 'Erweiterung eingelesen' })).toHaveCount(0);
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
});

test('[Sperre·E2E·Weg 2] beim Öffnen erscheint keine Wahl; das Modul der Datei wirkt nicht, die Einstellungen nennen es', async ({ page }) => {
  await fremdeDateiOeffnen(page);
  await expect(page.locator('#erweiterung-wahl-liste'), 'keine Wahl beim Öffnen').toHaveCount(0);
  await expect(page.locator('input.erweiterung-wahl')).toHaveCount(0);
  await ueberSeite(page);
  await expect(page.locator('body')).not.toContainText('FREMD-E2E');
  await page.evaluate(() => window.__vdOeffentlich.flowEinstellungen());
  await expect(page.locator('body')).toContainText('nicht verwendet');
  await expect(page.locator('[data-erweiterung-verwenden]'), 'kein Knopf, der ein unsigniertes Modul wirken ließe').toHaveCount(0);
});
