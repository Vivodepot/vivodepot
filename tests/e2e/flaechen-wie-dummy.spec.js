'use strict';
/* Flächen wie im Dummy (Befund FLAECHEN-GRAUGRUEN-NICHT-IM-DUMMY, 18.11.2026), im echten Browser.
   Im Bereich „Identität & Person“ standen grau-grüne Tönungen neben Papier und Leistengrau: Foto-Kreis, Chips, Eingabefelder und der
   Zweitknopf (Akzent mit 7 bzw. 10 % Deckkraft, Chips in --salbei-light), das Suchfeld in der Farbe der Seitenleiste. Der Dummy kennt das nicht:
   Zweitknopf weiß mit Rand --linie (#e3e1d9; das Feld folgt A 1 b, getönt mit --feld-kante), das Suchfeld auf Papier (#f7f6f2), Grün nur an der gewählten Zeile (#eaefe3).
   Gemessen wird die berechnete Farbe je Fläche gegen den Dummy-Wert, bei 1280 und 375 px, und dieselben Flächen in weiteren Bereichen. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, schubfachOeffnen } = require('./helpers');

const WEISS = 'rgb(255, 255, 255)';
const LINIE = 'rgb(227, 225, 217)';
/* 01.12.2026: Ab 768 px steht die gewählte Rubrik in der Seitenleiste (#sidebar .nav-rubrik[aria-current="true"], Bereichsseite Variante 1,
   Entscheidung 24.11.2026); Liste und Inhaltsverzeichnis im Inhalt sind dort aus (grundlage.css @media (min-width: 768px), .eintragebereich).
   Ihre Fläche ist laut Quelle --white, als weiße Karte mit Rahmen ringsum (Elementart abschnitt-zeile-aktiv in tools/erscheinung/definition.json, `background: var(--white)`,
   Bildblatt 25.11.2026; --white: #ffffff in tools/erscheinung/dummy.css). Ein grünes gewähltes Element gibt es seitdem nicht mehr. */
const GEWAEHLT_RUBRIK = WEISS;

// Bedienflächen, die im Dummy weiß mit Rand stehen. Gewählte Zustände sind ausgenommen: dort trägt Grün die Auswahl.
const BEDIEN = [
  // Eingabefelder nicht: für sie gilt A 1 b (Entscheidung 25.11.2026), getönt mit Rahmen --feld-kante; das misst der Test „A 1 b“ unten, die Kante ≥ 3:1 ebenen-kontrast und feldschrift-und-entsperrfeld.
  '.content .btn-sek:not(:disabled)', '.deckblatt-foto', '.deckblatt-platzhalter',
  '.content .btn-mini',
  // Mehrfach-Pille und Inhaltsverzeichnis nicht: der Dummy kennt sie nicht, sie stehen wie am Kanon v1074 (Entscheid 01.12.2026).
  // Das Badge nicht: im Dummy steht es ohne Rand (.marke-s, Z. 89; Entscheid 01.12.2026).
].join(', ');

function flaechen(page, auswahl = BEDIEN) {
  return page.evaluate((sel) => {
    const sichtbar = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className).split(' ').filter(Boolean).slice(0, 2).join('.')) + ' „' + (el.textContent || el.placeholder || '').trim().slice(0, 20) + '“';
    const bedien = [...document.querySelectorAll(sel)].filter(sichtbar).map((el) => {
      const cs = getComputedStyle(el);
      return { name: name(el), flaeche: cs.backgroundColor, rand: cs.borderTopColor, randBreite: cs.borderTopWidth, randUnten: cs.borderBottomColor, randUntenBreite: cs.borderBottomWidth };
    });
    const suche = document.getElementById('suche-eingabe');
    const gewaehlt = document.querySelector('#sidebar .nav-rubrik[aria-current="true"]') || document.querySelector('.bereich-liste-zeile[aria-current="true"]');
    return {
      bedien,
      suche: suche && sichtbar(suche) ? getComputedStyle(suche).backgroundColor : null,
      gewaehlt: gewaehlt && sichtbar(gewaehlt) ? getComputedStyle(gewaehlt).backgroundColor : null,
    };
  }, auswahl);
}

function bedienPruefen(m, wo) {
  expect(m.bedien.length, wo + ': es gibt Bedienflächen zu messen').toBeGreaterThan(0);
  // Rand ringsum, kein Strich unten (Entscheidung 25.11.2026): die Unterkante trägt dieselbe Linie wie die Oberkante.
  const abweichend = m.bedien.filter((b) => b.flaeche !== WEISS || b.rand !== LINIE || b.randBreite !== '1px' || b.randUnten !== LINIE || b.randUntenBreite !== '1px');
  expect(abweichend, wo + ': Bedienflächen weiß mit Rand --linie ringsum wie im Dummy (Z. 50, Z. 130)').toEqual([]);
}

async function anlegen(page, breite) {
  await page.setViewportSize({ width: breite, height: 900 });
  await oeffneApp(page);
  await depotAnlegen(page);
}

test('1280, Identität & Person: Bedienflächen weiß mit Rand, Suchfeld auf Papier, gewählte Rubrik in der Seitenleiste als weiße Karte', async ({ page }) => {
  await anlegen(page, 1280);
  await oeffneSektor(page, 'identity');
  const m = await flaechen(page);
  bedienPruefen(m, 'identity 1280');
  expect(m.bedien.some((b) => b.name.startsWith('button.deckblatt-foto') || b.name.startsWith('span.deckblatt-platzhalter')), 'der Foto-Kreis ist gemessen').toBe(true);
  // 01.12.2026: Das Suchfeld ist ein Eingabefeld; es folgt A 1 b (Entscheid 25.11.2026, Vorlage feld-eingabe schließt .suche-feld ein), nicht dem Papier des Dummy (Z. 47).
  expect(m.suche, 'Suchfeld getönt wie jedes Feld (A 1 b, --feld-flaeche)').toBe(FELD_FLAECHE);
  expect(m.gewaehlt, 'die gewählte Rubrik in der Seitenleiste ist weiß (grundlage.css .nav-rubrik[aria-current], Bildblatt 25.11.2026)').toBe(GEWAEHLT_RUBRIK);
});

test('375, Identität & Person: Bedienflächen weiß mit Rand', async ({ page }) => {
  await anlegen(page, 375);
  await schubfachOeffnen(page);
  await oeffneSektor(page, 'identity');
  const m = await flaechen(page);
  bedienPruefen(m, 'identity 375');
});

test('1280, weitere Bereiche: dieselben Bedienflächen weiß mit Rand', async ({ page }) => {
  await anlegen(page, 1280);
  for (const sektor of ['people', 'health', 'finance', 'housing', 'mobility']) {
    await oeffneSektor(page, sektor);
    bedienPruefen(await flaechen(page), sektor + ' 1280');
  }
});

/* A 1 b (Entscheidung 25.11.2026, Bildblatt): das Eingabefeld ist getönt, mit Rahmen --feld-kante ringsum. Die Feldfläche bleibt gemessen,
   gegen die Werte aus tools/erscheinung/dummy.css (:root, --feld-flaeche und --feld-kante), nicht gegen eine Abschrift. */
const fs = require('node:fs');
const path = require('node:path');
const DUMMY_CSS = fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'erscheinung', 'dummy.css'), 'utf8');
function rootWert(name) {
  const m = DUMMY_CSS.match(new RegExp('--' + name + ':\\s*([^;]+);'));
  if (!m) throw new Error('dummy.css trägt --' + name + ' nicht');
  return m[1].trim();
}
// Schreibweise wie getComputedStyle: #73856a → rgb(115, 133, 106); rgba(79,101,57,.07) → rgba(79, 101, 57, 0.07).
function alsBerechnet(w) {
  const hex = w.match(/^#([0-9a-f]{6})$/i);
  if (hex) return 'rgb(' + [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).join(', ') + ')';
  const rgba = w.match(/^rgba\(([^)]*)\)$/);
  if (rgba) { const t = rgba[1].split(',').map((x) => Number(x.trim())); return 'rgba(' + t.slice(0, 3).join(', ') + ', ' + t[3] + ')'; }
  throw new Error('unerwartete Schreibweise: ' + w);
}
const FELD_FLAECHE = alsBerechnet(rootWert('feld-flaeche'));
const FELD_KANTE = alsBerechnet(rootWert('feld-kante'));
const FELDER = [
  '.content input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="color"]):not([type="hidden"])',
  '.content select', '.content textarea',
].join(', ');
function feldAbweichend(liste) {
  return liste.filter((f) => f.flaeche !== FELD_FLAECHE || f.rand !== FELD_KANTE || f.randBreite !== '1px' || f.randUnten !== FELD_KANTE || f.randUntenBreite !== '1px');
}

test('A 1 b, 1280, Identität und Gesundheit: Eingabefelder getönt (--feld-flaeche) mit Rahmen --feld-kante ringsum', async ({ page }) => {
  await anlegen(page, 1280);
  for (const sektor of ['identity', 'health']) {
    await oeffneSektor(page, sektor);
    const m = await flaechen(page, FELDER);
    expect(m.bedien.length, sektor + ': es gibt Eingabefelder zu messen').toBeGreaterThan(0);
    expect(feldAbweichend(m.bedien), sektor + ': Feld wie A 1 b, Fläche ' + FELD_FLAECHE + ', Rand ' + FELD_KANTE).toEqual([]);
  }
});

test('A 1 b · Rot-Beweis: ein weißes Feld mit Rand --linie fällt auf, das getönte nicht', () => {
  const feld = (flaeche, rand) => ({ name: 'x', flaeche, rand, randBreite: '1px', randUnten: rand, randUntenBreite: '1px' });
  expect(FELD_FLAECHE).toBe('rgba(79, 101, 57, 0.07)');
  expect(feldAbweichend([feld(WEISS, LINIE)])).toHaveLength(1);
  expect(feldAbweichend([feld(FELD_FLAECHE, LINIE)])).toHaveLength(1);
  expect(feldAbweichend([feld(FELD_FLAECHE, FELD_KANTE)])).toHaveLength(0);
});
