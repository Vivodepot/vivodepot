// @ts-check
/* liste-hinzufuegen-inline.spec.js — Konvention „Hinzufügen“ (Produktentscheidung 07.10.2026, v922)
   ─────────────────────────────────────────────────────────────────
   Bei leerer Liste stehen die Eingaben des ersten Eintrags direkt im Bereich; der Eintrag entsteht, wenn der Fokus die Gruppe
   verlässt, und der Fokus steht danach im nächsten Feld. Ab einem Eintrag steht darunter „Weitere(s) <Einzelname> hinzufügen“,
   ohne Plus. Einträge mit mehr als sechs Teilen zeigen nur den benennenden Teil und „Alle Angaben“, das darunter aufklappt
   (Bedienmuster 12, weitereAngabenHTML), ohne Dialog. Die Eingaben des ersten Eintrags tragen einen eigenen Namensraum (data-eintrag-*): sie sind kein Bereichsfeld,
   werden nie als solches gespeichert und kollidieren mit keiner Kennung des Bereichs. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, rubrikOeffnen } = require('./helpers');

async function bereitsicht(page, sektor) {
  await oeffneApp(page);
  await depotAnlegen(page);
  await oeffneSektor(page, sektor);
  await page.evaluate(() => document.querySelectorAll('#content details').forEach((d) => { d.open = true; }));
}

test('[Hinzufügen·Inline] leere kurze Liste: Eingaben im Bereich, Eintrag beim Verlassen, danach „Weiteres … hinzufügen“ ohne Plus', async ({ page }) => {
  await bereitsicht(page, 'identity');
  const editor = page.locator('#content [data-feld-liste="idDocuments"]');
  await expect(editor.locator('[data-eintrag-hinzufuegen]'), 'leer: kein Knopf').toHaveCount(0);
  const inline = editor.locator('[data-liste-inline="idDocuments"]');
  await expect(inline.locator('[data-edit], [data-edit-ref], [data-edit-override], [data-edit-multi]'), 'eigener Namensraum: kein Bereichsfeld-Attribut im ersten Eintrag').toHaveCount(0);
  await inline.locator('[data-eintrag-edit="system"]').fill('Personalausweis');
  await inline.locator('[data-eintrag-edit="documentNumber"]').fill('E2E-INLINE-1');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await expect(editor.locator('.liste-eintraege li')).toHaveCount(1);
  const weitere = editor.locator('[data-eintrag-hinzufuegen="idDocuments"]');
  await expect(weitere).toHaveText('Weiteres Ausweisdokument hinzufügen');
  const daten = await page.evaluate(() => {
    const id = window.__vdOeffentlich.ankerDaten().sektoren.identity;
    return { liste: id.idDocuments, streu: ['system', 'documentNumber'].filter((k) => Object.prototype.hasOwnProperty.call(id, k)) };
  });
  expect(daten.liste.map((e) => e.documentNumber)).toEqual(['E2E-INLINE-1']);
  expect(daten.streu, 'kein Unterfeld als Bereichsfeld gespeichert').toEqual([]);
});

test('[Hinzufügen·Inline·Fokus] per Tastatur aus dem ersten Eintrag heraus: der Fokus steht danach im nächsten Feld', async ({ page }) => {
  await bereitsicht(page, 'finance');
  const inline = page.locator('#content [data-liste-inline="taxIdsTaxNumbers"]');
  await inline.locator('[data-eintrag-edit="system"]').fill('Deutschland');
  const letztes = inline.locator('[data-eintrag-edit]').last();
  await letztes.fill('E2E-STEUER-1');
  await letztes.press('Tab');
  await expect(page.locator('#content [data-feld-liste="taxIdsTaxNumbers"] .liste-eintraege li')).toHaveCount(1);
  const aktiv = await page.evaluate(() => {
    const a = document.activeElement;
    return { imContent: !!(a && a.closest && a.closest('#content')), body: a === document.body };
  });
  expect(aktiv.body, 'der Fokus ist nicht verloren').toBe(false);
  expect(aktiv.imContent, 'der Fokus steht im Bereich').toBe(true);
});

test('[Hinzufügen·Groß] mehr als sechs Teile: nur der benennende Teil und „Alle Angaben“, das darunter aufklappt, ohne Dialog', async ({ page }) => {
  await bereitsicht(page, 'advanceCare');
  const inline = page.locator('#content [data-liste-inline="provisionInstruments"]');
  // Sichtbar heißt auch: nicht im geschlossenen Aufklapper (dort steht ohne eigenes hidden z. B. „Unterschriebenes Dokument“).
  await expect(inline.locator('[data-sub-zeile]:not([hidden])').filter({ visible: true })).toHaveCount(1);
  const kopf = inline.locator('[data-weitere-angaben-kopf="weitere-provisionInstruments"]');
  await expect(kopf).toHaveAttribute('aria-expanded', 'false');
  const art = inline.locator('select').first();
  await art.selectOption('will');
  await kopf.click();
  await expect(kopf).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#modal-rueck.an'), 'kein Dialog').toBeHidden();
  await expect(inline.locator('select').first()).toHaveValue('will');
  await expect(page.locator('#' + (await kopf.getAttribute('aria-controls')))).toBeVisible();
});

/* Befund LISTE-ALLE-ANGABEN-DOPPELT (31.10.2026): der Eintrag entstand schon beim Öffnen von „Alle Angaben“, das Speichern im Dialog
   scheiterte dann als Doppel und die Angaben im Dialog gingen verloren. Jetzt gibt es keinen Dialog: Öffnen legt nichts an, und was im
   Aufklapper eingegeben wird, steht beim Verlassen im selben, einen Eintrag. */
test('[Hinzufügen·Groß] „Alle Angaben“ legt beim Öffnen nichts an; beim Verlassen entsteht genau ein Eintrag mit den Angaben aus dem Aufklapper', async ({ page }) => {
  await bereitsicht(page, 'advanceCare');
  const inline = page.locator('#content [data-liste-inline="provisionInstruments"]');
  await inline.locator('select').first().selectOption('living-will');
  await inline.locator('[data-weitere-angaben-kopf="weitere-provisionInstruments"]').click();
  await expect(page.locator('#modal-rueck.an')).toBeHidden();
  const anzahl = () => page.evaluate(() => (((window.__vdOeffentlich.ankerDaten().sektoren.advanceCare || {}).provisionInstruments) || []).length);
  expect(await anzahl(), 'beim Öffnen des Aufklappers entsteht noch kein Eintrag').toBe(0);
  // Das erste sichtbare Feld: bedingte Felder (z. B. die beglaubigende Stelle, nur bei notarieller Form) bleiben verborgen.
  const feld = inline.locator('.weitere-angaben-inhalt textarea, .weitere-angaben-inhalt input[data-eintrag-edit]:not([type=hidden]):not([type=checkbox]):not([type=date])').filter({ visible: true }).first();
  await feld.fill('E2E-ALLE-ANGABEN');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await expect.poll(anzahl).toBe(1);
});

// Klassenprobe: für jede Liste jedes Bereichs, deren erster Eintrag „Alle Angaben“ zeigt, legt das Aufklappen nichts an und öffnet keinen Dialog.
test('[Hinzufügen·Groß·Klasse] in keinem Bereich legt „Alle Angaben“ beim Öffnen einen Eintrag an oder öffnet einen Dialog', async ({ page }) => {
  test.setTimeout(180000);
  await oeffneApp(page);
  await depotAnlegen(page);
  const lange = await page.evaluate(() => window.__vdOeffentlich.bereicheAlle().flatMap((b) =>
    [].concat(...(b.sektionen || []).map((s) => s.felder || []), b.felder || [])
      .filter((f) => f && f.typ === 'liste' && (f.unterFelder || []).length > 6).map((f) => ({ sektor: b.id, feld: f.id }))));
  let geprueft = 0;
  for (const { sektor, feld } of lange) {
    await page.evaluate((s) => window.__vdOeffentlich.oeffneSektor(s), sektor);
    await rubrikOeffnen(page, '[data-liste-inline="' + feld + '"]');
    await page.evaluate(() => document.querySelectorAll('#content details').forEach((d) => { d.open = true; }));
    const inline = page.locator('#content [data-liste-inline="' + feld + '"]');
    if (!(await inline.count())) continue;
    const erste = inline.locator('select[data-eintrag-edit], textarea[data-eintrag-edit], input[data-eintrag-edit]:not([type=hidden]):not([type=checkbox]):not([type=date])').filter({ visible: true }).first();
    if (!(await erste.count())) { /* der benennende Teil ist keine Eingabe zum Tippen: „Alle Angaben“ ohne Vorbelegung */ }
    else if (await erste.evaluate((el) => el.tagName === 'SELECT')) {
      const wert = await erste.evaluate((el) => [...el.options].map((o) => o.value).find((v) => v && v !== '__neu__') || '');
      if (wert) await erste.selectOption(wert);
    } else await erste.fill('Probe');
    const kopf = inline.locator('[data-weitere-angaben-kopf="weitere-' + feld + '"]');
    await kopf.click();
    await expect(kopf).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#modal-rueck.an'), sektor + '.' + feld + ': kein Dialog').toBeHidden();
    const n = await page.evaluate(({ s, f }) => (((window.__vdOeffentlich.ankerDaten().sektoren[s] || {})[f]) || []).length, { s: sektor, f: feld });
    expect(n, sektor + '.' + feld + ': beim Öffnen von „Alle Angaben“ entsteht kein Eintrag').toBe(0);
    await kopf.click();
    await expect(kopf).toHaveAttribute('aria-expanded', 'false');
    geprueft++;
  }
  expect(geprueft, 'mindestens die Vorsorge-Instrumente').toBeGreaterThanOrEqual(1);
});

/* Der erste Eintrag hat keinen „Abbrechen“: wer darin eine Person anlegt und die Auswahl wieder leert, verlässt die Gruppe ohne Eintrag.
   Die angelegte Person, auf die dann nichts verweist, geht zurück wie beim Abbrechen des Dialogs — keine Karteileiche im Register.
   Gegenprobe: wird der Eintrag übernommen, bleibt die Person (sie ist referenziert). */
async function registerNamen(page) {
  return page.evaluate(() => (window.__vdOeffentlich.ankerDaten().menschen || []).map((p) => p.name));
}
async function inlinePersonAnlegen(page, name) {
  const inline = page.locator('#content [data-liste-inline="pets"]');
  await inline.locator('[data-eintrag-edit-ref="emergencyCarePersonContact"]').selectOption('__neu__');
  const nameInp = page.locator('#content [data-neu-name="emergencyCarePersonContact"]');
  await expect(nameInp).toBeVisible();
  await nameInp.fill(name);
  await page.click('#content [data-neu-anlegen="emergencyCarePersonContact"]');
  await expect(inline.locator('[data-eintrag-edit-ref="emergencyCarePersonContact"]')).toHaveValue(/.+/);
  return inline;
}

test('[Hinzufügen·Inline·Karteileiche] Person im ersten Eintrag angelegt, Auswahl geleert, Gruppe verlassen → keine Karteileiche', async ({ page }) => {
  await bereitsicht(page, 'pets');
  const name = 'Inline Leer Eins';
  const inline = await inlinePersonAnlegen(page, name);
  expect(await registerNamen(page), 'Voraussetzung: die Person steht nach dem Anlegen im Register').toContain(name);
  // Seit M21 (03.11.2026) leert der Eintrag „Auswahl entfernen“ die Auswahl; der Platzhalter „Bitte wählen“ ist nicht wählbar.
  await inline.locator('[data-eintrag-edit-ref="emergencyCarePersonContact"]').selectOption({ label: 'Auswahl entfernen' });
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await expect.poll(() => registerNamen(page)).not.toContain(name);
  await expect(page.locator('#content [data-feld-liste="pets"] .liste-eintraege li')).toHaveCount(0);
});

test('[Hinzufügen·Inline·Karteileiche·Gegenprobe] wird der erste Eintrag übernommen, bleibt die angelegte Person', async ({ page }) => {
  await bereitsicht(page, 'pets');
  const name = 'Inline Bleibt Zwei';
  await inlinePersonAnlegen(page, name);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await expect(page.locator('#content [data-feld-liste="pets"] .liste-eintraege li')).toHaveCount(1);
  expect(await registerNamen(page)).toContain(name);
});

test('[Hinzufügen·Zeile] gefüllte Liste: „Weiteres … hinzufügen“ öffnet eine Zeile unter den Einträgen, kein Dialog; Speichern legt an, Abbrechen nicht', async ({ page }) => {
  await bereitsicht(page, 'identity');
  const editor = page.locator('#content [data-feld-liste="idDocuments"]');
  const inline = editor.locator('[data-liste-inline="idDocuments"]');
  await inline.locator('[data-eintrag-edit="system"]').fill('Personalausweis');
  await inline.locator('[data-eintrag-edit="documentNumber"]').fill('E2E-ZEILE-1');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await expect(editor.locator('.liste-eintraege li')).toHaveCount(1);
  await rubrikOeffnen(page, '[data-eintrag-hinzufuegen="idDocuments"]');   // nach dem ersten Eintrag zeichnet der Bereich neu: die Rubrik der Liste öffnen
  await editor.locator('[data-eintrag-hinzufuegen="idDocuments"]').click();
  const zeile = editor.locator('[data-liste-neu]');
  await expect(zeile, 'die Zeile steht unter den Einträgen').toHaveCount(1);
  await expect(page.locator('.modal, [role="dialog"]').filter({ visible: true }), 'kein Dialog').toHaveCount(0);
  await zeile.locator('[data-eintrag-edit="system"]').fill('Reisepass');
  await zeile.locator('[data-eintrag-edit="documentNumber"]').fill('E2E-ZEILE-2');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await expect(editor.locator('.liste-eintraege li'), 'Verlassen legt nichts an').toHaveCount(1);
  await zeile.locator('[data-liste-neu-speichern="idDocuments"]').click();
  await expect(editor.locator('.liste-eintraege li')).toHaveCount(2);
  await expect(editor.locator('[data-liste-neu]')).toHaveCount(0);
  await rubrikOeffnen(page, '[data-eintrag-hinzufuegen="idDocuments"]');
  await editor.locator('[data-eintrag-hinzufuegen="idDocuments"]').click();
  await editor.locator('[data-liste-neu] [data-eintrag-edit="documentNumber"]').fill('E2E-ZEILE-VERWORFEN');
  await editor.locator('[data-liste-neu-abbrechen="idDocuments"]').click();
  await expect(editor.locator('.liste-eintraege li')).toHaveCount(2);
  const nummern = await page.evaluate(() => window.__vdOeffentlich.ankerDaten().sektoren.identity.idDocuments.map((e) => e.documentNumber));
  expect(nummern).toEqual(['E2E-ZEILE-1', 'E2E-ZEILE-2']);
});

test('[Hinzufügen·Chip] Medikamente: leer die Zeile, ab einem Medikament „Weiteres Medikament hinzufügen“, der Klick zeigt die Zeile', async ({ page }) => {
  // Medikation ist eine Liste mit Medikament, Stärke und Wann je Zeile (Desktop-Dummy „Medikation“); die neue Zeile tritt an die Stelle der Chip-Eingabe.
  await bereitsicht(page, 'health');
  const feld = page.locator('#content [data-medikation-liste]');
  const neu = feld.locator('[data-med-neu-zeile]');
  const weiter = feld.locator('[data-med-hinzufuegen]');
  await expect(weiter, 'leer: kein Zweitknopf').toBeHidden();
  await expect(neu, 'leer: die Zeile steht offen').toBeVisible();
  await neu.locator('[data-med-neu="name"]').fill('Beispielol');
  await neu.locator('[data-med-neu-speichern]').click();
  await oeffneSektor(page, 'identity');
  await oeffneSektor(page, 'health');
  await page.evaluate(() => document.querySelectorAll('#content details').forEach((d) => { d.open = true; }));
  await expect(weiter).toHaveText('Weiteres Medikament hinzufügen');
  await expect(neu).toBeHidden();
  await weiter.click();
  await expect(neu).toBeVisible();
  await expect(neu.locator('[data-med-neu="name"]')).toBeFocused();
});
