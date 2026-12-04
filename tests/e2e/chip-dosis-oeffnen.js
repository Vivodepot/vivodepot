'use strict';
/* Der Dosis-Knopf am Medikamenten-Chip, im echten Browser: Der Chip wird eingetragen und sein Dosisfeld geöffnet.
   Ohne das Merkmal am Feld gibt es keinen Knopf, und die Funktion bricht mit einer Zeitüberschreitung ab.
   Genutzt von der Rundgang-Station und von der Browser-Probe der eigenen Dosis. */
async function chipDosisOeffnen(page, { feld = 'medicationOngoing', name = 'Beispielol 5 mg', frist = 8000 } = {}) {
  const wolke = page.locator(`[data-chip-liste="${feld}"]`);
  await wolke.locator('input[data-chip-eingabe]').fill(name);
  await wolke.locator('button[data-chip-uebernehmen]').click();
  const chip = wolke.locator('.chip', { hasText: name });
  await chip.waitFor({ state: 'visible', timeout: frist });
  await chip.locator('[data-chip-dosis]').click({ timeout: frist });
  const eingabe = chip.locator('[data-chip-dosis-eingabe]');
  await eingabe.waitFor({ state: 'visible', timeout: frist });
  return { chip, eingabe };
}
/* Was am offenen Dosisfeld zu sehen ist, gemessen am gerenderten Chip. Der Name ist der erste Text im Chip außerhalb der Feldzeile. */
function chipDosisFeldMessen(chip) {
  return chip.evaluate((el) => {
    const zeile = el.querySelector('.chip-dosis-feld');
    const feld = el.querySelector('[data-chip-dosis-eingabe]');
    const gang = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let knoten = gang.nextNode();
    while (knoten && (!knoten.textContent.trim() || (zeile && zeile.contains(knoten)))) knoten = gang.nextNode();
    const bereich = document.createRange();
    bereich.selectNodeContents(knoten);
    const name = bereich.getBoundingClientRect();
    const hoehe = parseFloat(getComputedStyle(knoten.parentElement).lineHeight) || name.height;
    const beschriftung = zeile && zeile.querySelector('span');
    const farbe = (t) => { const [r, g, b, a = 1] = t.match(/[\d.]+/g).map(Number); return { r, g, b, a }; };
    const chipF = farbe(getComputedStyle(el).backgroundColor);
    const feldF = farbe(getComputedStyle(feld).backgroundColor);
    const hell = (f) => ['r', 'g', 'b'].reduce((n, k) => n + f.a * f[k] + (1 - f.a) * chipF[k], 0);
    return {
      seiteOben: Math.round(el.getBoundingClientRect().top + window.scrollY),
      feldHeller: hell(feldF) > hell(chipF),
      umbruch: getComputedStyle(el).flexWrap,
      nameZeilen: Math.round(name.height / hoehe),
      nameUnten: Math.round(name.bottom),
      feldOben: Math.round(feld.getBoundingClientRect().top),
      beschriftung: beschriftung ? beschriftung.textContent : null,
      beschriftungSichtbar: !!beschriftung && beschriftung.getClientRects().length > 0,
      feldFlaeche: getComputedStyle(feld).backgroundColor,
      chipFlaeche: getComputedStyle(el).backgroundColor,
    };
  });
}
module.exports = { chipDosisOeffnen, chipDosisFeldMessen };
