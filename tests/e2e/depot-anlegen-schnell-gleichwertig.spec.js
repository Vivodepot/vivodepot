'use strict';
/* depotAnlegenSchnell stellt denselben Endzustand her wie der Klickweg depotAnlegen (Entscheid 02.12.2026, E2E-Laufzeit).
   Reisen ohne Erststart-Bezug legen ihr Depot über depotAnlegenSchnell an (tests/e2e/helpers.js). Diese Probe legt je ein Depot auf beiden
   Wegen an und vergleicht: #app.an, keine Umschau mehr, Onboarding-Hinweis weg, kein offener Dialog, Ansicht und Sektor, Seitenleiste,
   gezeichneter Inhalt, Status-Pille und Speicherzustand, Inhaberin und Namen in den Daten, Rückgabewert. Die Dateibindung: beide Wege fragen
   den Picker gleich oft (je nach Speicher-Modus der Umgebung), und das Sichern danach schreibt gleich, ohne neu zu fragen.
   Dass der schnelle Weg wirklich ohne den Anlege-Dialog lief, belegt ein Beobachter: #id-vorname erscheint nur im Klickweg.
   Rot-Beweis: der Zustand der Umschau (nur „Erst umsehen“, nicht angelegt) weicht vom Klickweg ab; der Vergleich sieht also einen fehlenden Schritt. */
const { test, expect } = require('@playwright/test');
const h = require('./helpers.js');

const NAME = 'Gerda Gleichwertig';
const PW = 'e2e-passwort-123';

// Zählende Picker-Attrappe (derselbe Schreibweg wie die Standard-Attrappe aus oeffneApp) und ein Beobachter für den Anlege-Dialog.
async function beobachtenEinrichten(page) {
  await page.evaluate(() => {
    window.__probePicker = { aufrufe: 0, schreiben: 0 };
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => {
        window.__probePicker.aufrufe += 1;
        return {
          name: 'probe-gleichwertig.vivodepot',
          createWritable: async () => ({ write: async () => { window.__probePicker.schreiben += 1; }, close: async () => {} }),
        };
      },
    });
    window.__probeAnkerDialog = false;
    new MutationObserver(() => { if (document.getElementById('id-vorname')) window.__probeAnkerDialog = true; })
      .observe(document.body, { childList: true, subtree: true });
  });
}

async function anlegenUndMessen(browser, weg) {
  const page = await browser.newPage();
  try {
    await h.oeffneApp(page);
    await beobachtenEinrichten(page);
    const rueckgabe = await (weg === 'klick' ? h.depotAnlegen : h.depotAnlegenSchnell)(page, { name: NAME, pw: PW });
    const zustand = await h.anlegeEndzustand(page, rueckgabe);
    const vorher = await page.evaluate(() => ({ ...window.__probePicker, ankerDialog: window.__probeAnkerDialog }));
    await h.inDateiSichern(page).catch(() => {});
    const geschrieben = await expect.poll(() => page.evaluate(() => window.__probePicker.schreiben), { timeout: 10000 })
      .toBeGreaterThan(vorher.schreiben).then(() => true, () => false);
    const pickerNachSichern = await page.evaluate(() => window.__probePicker.aufrufe);
    return { rueckgabe, zustand, picker: vorher.aufrufe, pickerNachSichern, geschrieben, ankerDialog: vorher.ankerDialog };
  } finally {
    await page.close();
  }
}

test('[Anlegen·schnell] derselbe Endzustand wie der Klickweg, auch die Dateibindung', async ({ browser }) => {
  const klick = await anlegenUndMessen(browser, 'klick');
  const schnell = await anlegenUndMessen(browser, 'schnell');

  expect(klick.ankerDialog, 'der Klickweg geht durch den Anlege-Dialog').toBe(true);
  expect(schnell.ankerDialog, 'der schnelle Weg geht nicht durch den Anlege-Dialog (sonst wäre er der Klickweg)').toBe(false);

  expect(klick.zustand).toMatchObject({
    appAn: true, umschau: false, pwHinweisVerborgen: true, dialogOffen: false, inhaltGezeichnet: true,
    pilleSichtbar: true, inhaberinGesetzt: true, namenInDaten: true,
  });
  expect(schnell.zustand).toEqual(klick.zustand);
  expect(schnell.rueckgabe).toEqual(klick.rueckgabe);

  // Wie oft der Picker gefragt wird, hängt am Speicher-Modus der Umgebung (intern oder Datei); verglichen wird, dass beide Wege gleich fragen.
  expect(schnell.picker, 'beide Wege fragen den Picker gleich oft').toBe(klick.picker);
  expect(schnell.pickerNachSichern, 'Sichern fragt nicht neu: die Datei ist gebunden').toBe(klick.pickerNachSichern);
  expect(schnell.geschrieben).toBe(klick.geschrieben);
});

test('[Anlegen·schnell·Rot-Beweis] ohne das Anlegen (nur Umschau) weicht der Zustand vom Klickweg ab', async ({ browser }) => {
  const klick = await anlegenUndMessen(browser, 'klick');
  const page = await browser.newPage();
  try {
    await h.oeffneApp(page);
    await page.click('#w-anfangen');
    await page.waitForSelector('#app.an', { state: 'attached' });
    const umschau = await h.anlegeEndzustand(page, klick.rueckgabe);
    expect(umschau.umschau).toBe(true);
    expect(umschau).not.toEqual(klick.zustand);
  } finally {
    await page.close();
  }
});
