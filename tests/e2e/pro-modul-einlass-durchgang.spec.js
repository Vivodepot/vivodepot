'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Der automatische Durchgang für den Modul-Einlass (Auftrag „Ein Pro-Modul zum
   Ansehen, Einlassen und Ausprobieren", Zug 1 — 23.08.2026)
   ────────────────────────────────────────────────────────────────────────────
   Ein Browser-Durchgang über den GANZEN Weg, über den einzig gangbaren Einlassweg
   ohne Signatur (U2-ADR-145): Datei einlassen · Bereich erscheint in der Sidebar ·
   der Ungeprüft-Hinweis steht in den Einstellungen · Depot sichern und schließen ·
   die gesicherte Datei wieder öffnen, der Bereich steht noch da · dieselbe Datei
   ein zweites Mal einlassen (kein zweiter Bereich, keine stille Verdopplung).

   VORAB GEMESSEN, GEGEN DEN AUFTRAG (nicht übernommen): der Auftrag verlangt „ein
   Feld ausfüllen und speichern". Ein `modulTyp:'bereich'`-Modul (der einzig
   gangbare, unsignierte Weg) trägt NUR den Bereichs-CONTAINER (Label/Icon) — keine
   Feld-Definitionen. Feld-Definitionen entstehen ausschließlich über die SIGNIERTE
   Feld-Vorlage (Erzeuger + Zertifikator), die der Auftrag selbst als heute nicht
   gangbar ausschließt (`bereichsModulPruefen`/`BEREICH_MODUL_SCHLUESSEL` kennen
   keinen Feld-Schlüssel). Geprüft wird darum die PERSISTENZ DES BEREICHS SELBST
   über einen echten Sichern-und-wieder-öffnen-Zyklus — dieselbe Klasse Beleg wie
   „ein Feld steht noch da", nur am tatsächlich verfügbaren Gegenstand.

   ECHTER FILE-UPLOAD, kein `page.evaluate(() => window.__vdOeffentlich.ankerDaten().bereichsModule = ...)` —
   der Auftrag verlangt den Weg, den eine Bürgerin tatsächlich geht.

   Dieser Durchgang bleibt stehen: er ist ab jetzt der Wächter dafür, dass der
   Einlassweg nicht still kaputtgeht.

   NACHTRAG 30.11.2026 (Einlass nur signiert, U2-ADR-145 und U2-ADR-499, Nachträge
   29.11.2026): der unsignierte Weg ist zu. Das Modul geht signiert über den geprüften
   Weg mit Test-Anker und Proben-Signierstelle (tests/e2e/signiert-einlassen.js); die
   Einstellungen nennen darum seine Prüfstufe, nicht mehr den Ungeprüft-Hinweis. Dass
   ein unsigniertes Modul über den Dateiwähler abgewiesen wird, prüft
   tests/e2e/einlass-nur-signiert.spec.js.
   ════════════════════════════════════════════════════════════════════════════ */
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, einstellungenAbschnittOeffnen } = require('./helpers');
const { signiertEinlassen, probeOpts } = require('./signiert-einlassen');

const PW = 'pro-modul-e2e-passwort-123';
const BEREICH_ID = 'e2e-betriebsuebergabe';
const MODUL = {
  modulTyp: 'bereich', sprache: 'de', moduleVersion: 1, herkunft: 'e2e-pro-modul-durchgang',
  bereiche: { [BEREICH_ID]: { label: 'Betriebsübergabe (Test)', icon: 'landmark' } },
};

// Dieselbe FSA-Attrappe wie tests/e2e/zug5-persistenz-rauchtest.spec.js — NACH oeffneApp()
// registriert (überschreibt dessen Default-Attrappe, sonst Registrierungsreihenfolge-Falle).
async function fsaAttrappeEinrichten(page) {
  await page.evaluate(() => {
    window.__proModulBytes = null;
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => ({
        name: 'pro-modul-e2e-test.vivodepot',
        createWritable: async () => {
          let stueck = '';
          return {
            write: async (chunk) => {
              if (typeof chunk === 'string') { stueck += chunk; }
              else if (chunk && typeof chunk.text === 'function') { stueck += await chunk.text(); }
            },
            close: async () => { window.__proModulBytes = stueck; },
          };
        },
      }),
    });
  });
}

async function sichernUndSchliessen(page) {
  await page.click('#tb-marke');
  await page.locator('#m-ok').waitFor({ state: 'visible' });
  await page.click('#m-ok');
  await page.waitForSelector('#w-anlegen', { state: 'visible', timeout: 10000 });
}

async function oeffneEinstellungen(page) {
  await page.locator('#tb-einstellungen').click();
  // D.4 (Rest-Sichten, 26.08.2026): „Eingelassene Erweiterungen" liegt jetzt hinter <details>,
  // kollabiert per Default — erst aufklappen, dann ist der Einlass-Knopf sichtbar.
  await einstellungenAbschnittOeffnen(page, '#einst-modul-einlassen');
  await expect(page.locator('#einst-modul-einlassen')).toBeVisible();
}

async function modulSigniertEinlassen(page) {
  await oeffneEinstellungen(page);
  const einlass = await signiertEinlassen(page, MODUL);
  expect(einlass.angenommen, 'signiert eingelassen: ' + einlass.grund).toBe(true);
}

async function modulZweitesMalEinlassen(page) {
  await oeffneEinstellungen(page);
  return signiertEinlassen(page, MODUL);
}

test('[Pro-Modul·1] Datei einlassen — der Bereich erscheint in der Sidebar', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { pw: PW });
  await modulSigniertEinlassen(page);
  await page.locator('#m-x').click();   // Einstellungen-Modal schließen (Kreuz), um die Sidebar zu sehen
  await expect(page.locator('.nav-item[data-sektor="' + BEREICH_ID + '"]')).toContainText('Betriebsübergabe (Test)');
});

test('[Pro-Modul·2] die Prüfstufe steht in den Einstellungen, mit Typ und Wortlaut für Menschen', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { pw: PW });
  await modulSigniertEinlassen(page);
  // Die Art in Worten, nie der rohe Typ (Entscheidung 07.10.2026).
  await expect(page.locator('.einst-modulliste')).toContainText('Bereich');
  // Der Wortlaut, den eine Bürgerin tatsächlich liest — nicht der interne Schlüssel „extern-geprueft:…“. Ein signiertes
  // Modul trägt seine Prüfstufe in Worten; der Ungeprüft-Hinweis gehört nur zu Altbestand ohne Signatur. Seit „geprüft“ nur dort
  // steht, wo die Signierstelle die Fassung geprüft hat (modulSignierstelleGeprueftZusatz/-OhneNamen, 30.11.2026), lautet er
  // „von Vivodepot geprüft“, mit der Herausgeberin dahinter, wenn sie einen Namen trägt.
  await expect(page.locator('.einst-modulliste .modul-pruefstufe')).toContainText('von Vivodepot geprüft');
  await expect(page.locator('.einst-modulliste')).not.toContainText('extern-geprueft');
  await expect(page.locator('#modal-inhalt')).not.toContainText('Niemand hat sie geprüft');
});

test('[Pro-Modul·3] Depot sichern und schließen, die gesicherte Datei wieder öffnen — der eingelassene Bereich steht noch da', async ({ page }) => {
  await oeffneApp(page);
  await fsaAttrappeEinrichten(page);
  await depotAnlegen(page, { pw: PW });
  await modulSigniertEinlassen(page);
  await page.locator('#m-x').click();
  await expect(page.locator('.nav-item[data-sektor="' + BEREICH_ID + '"]')).toHaveCount(1, 'Vorbedingung: der Bereich ist da, bevor gesichert wird');

  await sichernUndSchliessen(page);
  const bytes = await page.evaluate(() => window.__proModulBytes);
  expect(bytes, 'die FSA-Attrappe muss Bytes aufgefangen haben (close() lief) — sonst prüft der Test nichts').toBeTruthy();

  const dateiPfad = path.join(os.tmpdir(), 'pro-modul-e2e-depot-' + process.pid + '-' + Date.now() + '.vivodepot');
  fs.writeFileSync(dateiPfad, bytes, 'utf8');
  try {
    await page.click('#w-datei');
    await page.setInputFiles('#co-datei', dateiPfad);
    await page.fill('#co-pw', PW);
    await page.click('#w-oeffnen');
    await page.waitForSelector('#app.an', { state: 'attached' });
    // Die gesicherte Datei trägt das Modul weiter (kein Datenverlust). Die ausgelieferte Anwendung kennt den Test-Anker nicht
    // und lässt es darum nach dem Öffnen nicht wirken; dieselbe Datei mit dem Test-Anker geöffnet zeigt den Bereich wieder.
    const imDepot = await page.evaluate(() => (window.__vdOeffentlich.ankerDaten().bereichsModule || []).length);
    expect(imDepot, 'das Modul liegt nach dem Öffnen noch in der Datei').toBe(1);
    await page.evaluate(async ({ umschlag, pw, opts }) => {
      // Mit dem app-eigenen Leser der Datei (magicStrippen), nicht mit einer Nachbildung.
      await window.__vdOeffentlich.depotLaden(JSON.parse(window.__vdOeffentlich.magicStrippen(umschlag).json), pw, opts);
      window.__vdOeffentlich.renderSidebar();
    }, { umschlag: bytes, pw: PW, opts: await probeOpts() });
    await expect(page.locator('.nav-item[data-sektor="' + BEREICH_ID + '"]')).toContainText('Betriebsübergabe (Test)');
  } finally {
    fs.rmSync(dateiPfad, { force: true });
  }
});

test('[Pro-Modul·4] dasselbe Modul ein zweites Mal einlassen — kein zweiter, kein Absturz, keine stille Meldung', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { pw: PW });
  await modulSigniertEinlassen(page);
  await page.locator('#m-x').click();
  await expect(page.locator('.nav-item[data-sektor="' + BEREICH_ID + '"]')).toHaveCount(1);

  // Zweiter Einlass desselben Moduls, ohne das Depot zu schließen.
  const zweiter = await modulZweitesMalEinlassen(page);
  // Seit dem geprüften Weg sagt der Kern es: dieselbe Fassung ist keine neue (modulFassungEntscheiden, „aeltere-fassung“) und wird
  // nicht ein zweites Mal eingetragen; das Ergebnis nennt den Grund, statt still „eingelassen“ zu sagen.
  expect(zweiter.angenommen, 'dieselbe Fassung wird nicht ein zweites Mal eingelassen').toBe(false);
  expect(zweiter.grund).toBe('aeltere-fassung');
  await page.locator('#m-x').click();
  await expect(page.locator('.nav-item[data-sektor="' + BEREICH_ID + '"]')).toHaveCount(1);
  expect(await page.evaluate(() => (window.__vdOeffentlich.ankerDaten().bereichsModule || []).length), 'ein Eintrag im Depot').toBe(1);
});
