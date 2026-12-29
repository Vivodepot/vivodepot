'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   T-CROSS-20 (U2-ADR-258) — DIE HERKUNFT ÜBERSTEHT DIE DATEI
   ────────────────────────────────────────────────────────────────────────────
   Die Node-Proben (tests/u2-adr-258-herkunft-sichtbar.test.js) messen beide
   Anwendungen EINZELN, jede in ihrem eigenen Kontext. Was sie NICHT messen
   können, ist die Strecke dazwischen: Modul einlassen → Depot verschlüsseln →
   Datei schreiben → beim Empfänger entschlüsseln → Herkunft anzeigen.

   GENAU DA lag der Befund. Die Marke `ungeprueft` reist AM MODUL mit, im
   verschlüsselten Teil des Depots. Ob sie den Weg durch die Datei wirklich
   übersteht — durch `depotNormalisieren`, durch den Feld-Zerfall, durch die
   Umschlagstabelle — ist eine Frage an den Lauf, nicht an den Quelltext.

   ZWEI BROWSER-KONTEXTE, wie T-CROSS-17 und T-CROSS-01: der Kern baut, die
   Lese-App liest. Das Modul geht durch `modulEinlassen` — den ECHTEN Einlassweg,
   nicht durch ein von Hand gesetztes Feld: sonst prüfte die Probe eine Marke,
   die sie sich selbst geschrieben hat.

   NACHTRAG 30.11.2026 (Einlass nur signiert, U2-ADR-145 und U2-ADR-499, Nachträge 29.11.2026): unsigniert lässt der Kern nichts
   mehr ein. Das Modul geht signiert über den geprüften Weg, mit Test-Anker und Proben-Signierstelle (tests/e2e/signiert-einlassen.js).
   Die Lese-App kennt den Test-Anker nicht und kann den Beleg darum nicht prüfen: beim Empfänger gilt das Modul weiter als ohne
   geprüfte Herkunft, und genau das misst diese Probe.
   ════════════════════════════════════════════════════════════════════════════ */
const { test, expect } = require('@playwright/test');
const H = require('./support/helpers');
const { signiertEinlassen } = require('../e2e/signiert-einlassen');
const { ladeKern } = require('../load-kern.js');
const { leseUrlNachAuslieferung } = require('../helfer/probe-manifest.js');

const PW = 'cross-e2e-herkunft-258';

test.describe('T-CROSS-20 die Herkunft eines Moduls übersteht die Datei', () => {
  let tmp;
  test.beforeAll(() => { tmp = H.frischerTmp('herkunft258'); });
  test.afterAll(() => H.tmpAufraeumen(tmp));

  test('[U2-ADR-258] ein selbst eingelassenes Modul ist beim Empfänger als ungeprüft erkennbar', async ({ browser }) => {
    test.setTimeout(120000);

    /* ── Kontext A: der Kern legt an, läßt ein Modul ein und sichert ───────── */
    const ctxA = await browser.newContext({ acceptDownloads: true });
    const a = await ctxA.newPage();
    await H.kern.oeffnen(a);
    await H.kern.depotAnlegen(a, { name: 'Herkunft Nachweis', pw: PW });
    await H.kern.oeffneSektor(a, 'identity');
    await H.kern.setzeFeld(a, 'familyName', 'Herkunftsnachweis');

    /* Der geprüfte Einlassweg, signiert (s. Kopf): die Probe schreibt keine Marke, der Kern setzt sie beim Einlass. */
    const eingelassen = await signiertEinlassen(a, { modulTyp: 'textsatz', moduleVersion: 1, sprache: 'fr',   // eine Sprache ohne eingebackene Saat: seit der Rückfall-Reihenfolge Modulsprache → Englisch → Deutsch (19.09.2026, s. tests/textsatz-rueckfall-eigene-sprache.test.js) zeigt ein Zusicherungssatz ohne fr-Fassung jetzt Englisch, sichtbar mit „[English]" markiert — vorher Deutsch
      texte: { 'strings:moduleEinlassenKnopf.text': 'Charger une extension depuis un fichier' } });
    expect(eingelassen.angenommen, 'Modul eingelassen (' + (eingelassen.grund || '') + ')').toBe(true);
    // _moduleEinlassWirken baut die Einstellungen neu auf, wie nach dem Dateiwähler; vor dem Sichern geschlossen.
    // I02: ein Dialog, dessen Hauptknopf nur „Schließen“ hieße, zeigt #m-ok nicht; geschlossen wird über das Kreuz.
    if (await a.locator('#modal-rueck.an').count()) await a.locator('#m-x').click();
    /* Die Zählung im Kern (`modulHerkunftBerechnen`) liegt hinter dem Kern-Verschluss und ist keine öffentliche Fläche;
       ob das Modul als ungeprüft gilt, zeigt der Nachweis beim Empfänger unten — die Marke steht auf „offen“, im Text. */

    const datei = await H.kern.speichernNachTmp(a, tmp);
    await ctxA.close();

    /* ── Kontext B: der Empfänger öffnet die Datei ─────────────────────────── */
    const ctxB = await browser.newContext();
    const b = await ctxB.newPage();
    await H.lesen.oeffnen(b);
    await H.lesen.dateiOeffnen(b, datei, PW);

    // Das Depot ist wirklich angekommen — sonst prüfte alles Weitere eine leere Sicht.
    await b.click('[data-sektor="identity"]');
    await expect(b.locator('#content')).toContainText('Herkunftsnachweis');

    /* DER NACHWEIS: die Marke ist da, sie steht auf „offen", und sie sagt es im
       TEXT — nicht nur in der Farbe. */
    const marke = b.locator('#herkunft-marke');
    await expect(marke).toBeVisible();
    await expect(marke).toHaveClass(/herkunft-marke--offen/);
    /* LESE-APP-MODULE-OHNE-WAHL (17.10.2026): das fr-Modul ohne prüfbaren Beleg wirkt in der Lese-App nicht. Seit dem signierten Einlass
       wirkt es im Kern wie nach dem Dateiwähler, das Depot trägt darum Französisch; die Lese-App hat dafür keine Fassung und zeigt den
       Satz nach der Rückfall-Reihenfolge englisch, mit „[English]“ markiert. Das ist eine Folge des Test-Ankers, den die ausgelieferte
       Lese-App nicht kennt; den Gut-Fall (dasselbe fr-Modul mit gültigem Vermerk wirkt in der Lese-App) hält
       die Einheitsprobe [Einlass·nur-signiert·Lese-App·Sprachmodul], mit Rot-Beweis ohne Vermerk. Die Marke zählt
       das Modul weiter als ungeprüft, und die Zeile darunter nennt es. */
    await expect(marke).toContainText('without a checked origin');
    await expect(marke).toContainText('[English]');
    await expect(marke).not.toContainText('Their origin has been checked');
    await expect(b.locator('#modul-nicht-angewandt li')).not.toHaveCount(0);

    /* Und der Empfänger sieht sie, ohne etwas aufzuklappen: sie steht im ersten
       Bildschirm, nicht hinter einem Knopf. Ein Hinweis, den man suchen muss,
       ist keiner. */
    const sichtbarOhneScroll = await marke.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.top < window.innerHeight;
    });
    expect(sichtbarOhneScroll, 'die Marke steht im ersten Bildschirm').toBe(true);

    await ctxB.close();
  });

  test('[U2-ADR-258] ein Depot ganz ohne Modul sagt das ausdrücklich — der Block verschwindet nie', async ({ browser }) => {
    test.setTimeout(120000);
    const ctxA = await browser.newContext({ acceptDownloads: true });
    const a = await ctxA.newPage();
    await H.kern.oeffnen(a);
    await H.kern.depotAnlegen(a, { name: 'Ohne Modul', pw: PW });
    await H.kern.oeffneSektor(a, 'identity');
    await H.kern.setzeFeld(a, 'familyName', 'Ohnemodul');
    const datei = await H.kern.speichernNachTmp(a, tmp);
    await ctxA.close();

    const ctxB = await browser.newContext();
    const b = await ctxB.newPage();
    // Die eigenen Module kommen aus einem frisch angelegten Depot des Produkts, nicht aus der Datei: ein fremdes Modul in der Datei fiele auf.
    const { V } = ladeKern();
    await V.depotAnlegen(PW);
    await H.lesen.oeffnen(b, await leseUrlNachAuslieferung(JSON.parse(JSON.stringify(V.ankerDaten()))));
    await H.lesen.dateiOeffnen(b, datei, PW);
    const marke = b.locator('#herkunft-marke');
    await expect(marke).toBeVisible();
    await expect(marke).toContainText('Keine Erweiterungen enthalten');

    // Rot-Beweis: ohne gezeichnetes Manifest kennt die Lese-App die Module von heute nicht und sagt den Satz mit den Erweiterungen.
    const c = await ctxB.newPage();
    await H.lesen.oeffnen(c);
    await H.lesen.dateiOeffnen(c, datei, PW);
    await expect(c.locator('#herkunft-marke')).toContainText('stammt aus eingelassenen Erweiterungen');
    await expect(c.locator('#herkunft-marke')).not.toContainText('Keine Erweiterungen enthalten');
    await ctxB.close();
  });
});
