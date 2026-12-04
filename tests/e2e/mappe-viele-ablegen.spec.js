'use strict';
/* Mappe M1 (14.11.2026, Befund MAPPE-EINZELDATEI): viele Unterlagen in einem Zug ablegen — im echten Browser.
   Die Dateiwahl der Mappe nimmt mehrere Dateien; der Dialog zeigt je Datei eine Zeile mit Beschriftung, Bereich und
   „sensibel“, darunter die Dateien, die nicht abgelegt werden können, mit Grund. Die Mappe nimmt Dateien auch per Ziehen an.
   Die reine Logik (Platz über die Liste mitgerechnet, Gründe, Link-Grenze) prüft tests/mappe-viele-ablegen.test.js. */
const { test, expect } = require('@playwright/test');
const { mappeOeffnen, oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers');

const pdf = (name, text) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + text, 'utf8') });

test.beforeEach(async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await mappeOeffnen(page);
  await page.waitForSelector('#mappe-add', { state: 'visible' });
});

test('[Mappe·viele] mehrere Dateien: eine Zeile je Datei, die Abgewiesene mit Grund, ein Knopf legt alle ab', async ({ page }) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#mappe-add')]);
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([pdf('auszug-1.pdf', 'eins'), pdf('auszug-2.pdf', 'zwei'), pdf('auszug-3.pdf', 'drei'),
    { name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('keine Unterlage') }]);
  await expect(page.locator('[data-mappe-zeile]')).toHaveCount(3);
  await expect(page.locator('[data-mappe-abgewiesen]')).toHaveCount(1);
  await expect(page.locator('[data-mappe-abgewiesen]')).toContainText('notiz.txt');
  // Bereich oben gilt für alle Zeilen.
  const opt = page.locator('#mappe-bereich .mappe-bereich-opt').nth(1);
  const bereich = await opt.getAttribute('data-bereich');
  await opt.click();
  for (let i = 0; i < 3; i++) await expect(page.locator('[data-mappe-zeile-bereich="' + i + '"]')).toHaveValue(bereich);
  await page.fill('[data-mappe-zeile-besch="1"]', 'Kontoauszug Februar');
  await expect(page.locator('#m-ok')).toContainText('3');
  await page.click('#m-ok');
  await expect(page.locator('[data-mappe-id]')).toHaveCount(3);
  await expect(page.locator('#content')).toContainText('Kontoauszug Februar');
});

test('[Mappe·ziehen] Dateien, auf die Mappe gezogen, öffnen denselben Dialog', async ({ page }) => {
  await page.locator('[data-mappe-ziel]').waitFor();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['%PDF-1.4 a'], 'a.pdf', { type: 'application/pdf' }));
    dt.items.add(new File(['%PDF-1.4 b'], 'b.pdf', { type: 'application/pdf' }));
    const ziel = document.querySelector('[data-mappe-ziel]');
    ziel.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    ziel.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('[data-mappe-zeile]')).toHaveCount(2);
  await page.click('#m-ok');
  await expect(page.locator('[data-mappe-id]')).toHaveCount(2);
});

// Wort zur Textknoten-Grundlinie (14.11.2026): Dateiname und Beschriftung, die HTML wären, erzeugen weder im Dialog noch in der
// Mappe ein Element; sie stehen als Text da. Den Rot-Beweis ohne Maskierung führt tests/mappe-viele-ablegen.test.js.
test('[Mappe·Maskierung] Dateiname und Beschriftung wie HTML erzeugen im Dialog und in der Mappe kein Element', async ({ page }) => {
  await page.evaluate(() => { window.__vdMaskierung = 0; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#mappe-add')]);
  await chooser.setFiles([pdf('<img src=x onerror=window.__vdMaskierung++>.pdf', 'a'), pdf('b.pdf', 'b')]);
  await expect(page.locator('[data-mappe-zeile]')).toHaveCount(2);
  await expect(page.locator('#modal-inhalt img')).toHaveCount(0);
  await expect(page.locator('#modal-inhalt')).toContainText('<img src=x onerror=window.__vdMaskierung++>.pdf');
  await page.fill('[data-mappe-zeile-besch="1"]', '"><script>window.__vdMaskierung++</script><img src=x onerror=window.__vdMaskierung++>');
  await page.click('#m-ok');
  await expect(page.locator('[data-mappe-id]')).toHaveCount(2);
  await expect(page.locator('#content')).toContainText('"><script>window.__vdMaskierung++</script>');
  await expect(page.locator('#content [data-mappe-id] img, #content [data-mappe-id] script')).toHaveCount(0);
  expect(await page.evaluate(() => window.__vdMaskierung)).toBe(0);
});
