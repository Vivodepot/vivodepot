// @ts-check
/* sicherung-pruefen-dateiwahl.spec.js — der Dateiwähler „Sicherung prüfen“ übersteht die Speicherbereinigung (09.11.2026)

   Ein Wähler, der nur als lose Variable lebt, kann der Speicherbereinigung zum Opfer fallen, bevor der Dialog aufgeht:
   Dann kommt keine Dateiwahl, und der Knopf tut scheinbar nichts. Die Probe erzwingt die Bereinigung gleich nach dem Klick.
   Der Rot-Beweis nimmt dem Wähler das Festhalten im Dokument und zeigt, dass die Dateiwahl dann ausbleibt. Wann die Bereinigung
   gegen das Öffnen gewinnt, entscheidet der Browser; unter Last geht der Dialog auch ohne Festhalten manchmal auf. Der Rot-Beweis
   klickt darum bis zu VERSUCHE-mal und verlangt, dass die Dateiwahl mindestens einmal ausbleibt (24.12.2026). */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, einstellungenAbschnittOeffnen } = require('./helpers');

test.use({ launchOptions: { args: ['--js-flags=--expose-gc'] } });

const VERSUCHE = 8;

async function knopfBereit(page) {
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.locator('#tb-einstellungen').click();
  const knopf = page.locator('#einst-sicherung-pruefen');
  await expect(knopf).toBeAttached({ timeout: 10000 });
  await einstellungenAbschnittOeffnen(page, '#einst-sicherung-pruefen');
  await expect(knopf).toBeVisible();
}

test('[Sicherung·Dateiwahl] die Dateiwahl kommt auch nach erzwungener Speicherbereinigung', async ({ page }) => {
  await knopfBereit(page);
  const warte = page.waitForEvent('filechooser', { timeout: 15000 });
  await page.evaluate(() => { document.getElementById('einst-sicherung-pruefen').click(); gc(); gc(); });
  const wahl = await warte;
  expect(wahl.isMultiple()).toBe(false);
});

test('[Sicherung·Dateiwahl·Rot-Beweis] ohne Festhalten im Dokument bleibt die Dateiwahl aus', async ({ page }) => {
  await knopfBereit(page);
  await page.evaluate(() => {
    const original = Node.prototype.appendChild;
    Node.prototype.appendChild = function (kind) {
      return kind instanceof HTMLInputElement && kind.type === 'file' ? kind : original.call(this, kind);
    };
  });
  let ausgeblieben = 0;
  for (let versuch = 0; versuch < VERSUCHE && !ausgeblieben; versuch++) {
    const wahl = page.waitForEvent('filechooser', { timeout: 15000 }).then(() => true, () => false);
    await page.evaluate(() => { document.getElementById('einst-sicherung-pruefen').click(); gc(); gc(); });
    if (!(await wahl)) ausgeblieben++;
  }
  expect(ausgeblieben, 'Dateiwahl in ' + VERSUCHE + ' Versuchen nie ausgeblieben').toBeGreaterThan(0);
});
