'use strict';
/* Der Speicherstatus in der Kopfzeile bleibt lesbar, in jedem Erscheinungsbild — Befund ERSCHEINUNGSBILD-RUECKFALL-SPEICHERSTATUS (07.10.2026)
   ─────────────────────────────────────────────────────────────────
   Der Fund: Das Glas-Erscheinungsbild deutet --auf-akzent in der Kopfzeile auf dunkle Tinte um (helle Glasfläche). Der geschützte
   Speicherstatus malte beide Zustände mit --auf-akzent: „Sicherung fehlgeschlagen“ stand dunkel auf --error (2,95:1), „gespeichert“ auf
   einer Marken-Kopfzeile dunkel auf der Markenfarbe (1,76 bzw. 2,28:1). Die Laufzeitprobe des Kerns fiel darum aufs nackte Gerüst zurück:
   genau dann, wenn das Speichern fehlschlägt, verschwand das ganze Erscheinungsbild.
   Die Abhilfe: Die Fehler-Plakette malt mit --auf-fehler-kern, das der Schutz-Stil an :root aus --auf-akzent ableitet (dort hält die
   Paarprüfung [--auf-akzent, --error]); in der Kopfzeile folgt --auf-akzent einer Marke (--vd-branding-topbar-text).
   Gehalten je Zustand (fehlgeschlagen, gespeichert) in Hell, Nacht und mit Fremdmarke: kein Rückfall und Schrift ≥ 4,5:1 gegen die
   Fläche hinter ihr. Dazu: die Tinte der Fehler-Plakette ist das --auf-akzent der Wurzel, und ein Wurzel-Token zu schwach gegen --error
   führt zum Rückfall (Rot-Beweis). */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers.js');

const FREMDMARKE = '#8b1a2b';

async function vorbereiten(page, { zustand, ebene, marke }) {
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  if (marke) await page.evaluate((f) => window.__vdOeffentlich._brandingProduktTopbarAnwenden({ farbePrimaer: f }, document.documentElement, 'branding'), marke);
  if (ebene === 'nacht') await page.evaluate(() => document.querySelector('#tb-nacht').click());
  await page.evaluate((z) => {
    const s = document.querySelector('#tb-save-status');
    for (const k of ['ist-fehlgeschlagen', 'ist-ungespeichert', 'ist-unbestaetigt', 'ist-keine-datei', 'ist-gespeichert']) s.classList.remove(k);
    s.hidden = false; s.classList.add(z === 'fehlgeschlagen' ? 'ist-fehlgeschlagen' : 'ist-gespeichert');
  }, zustand);
  await page.waitForTimeout(700);
}

/* Schrift gegen die zusammengesetzte Fläche hinter ihr, wie der Ebenen-Finder rechnet; dazu der Zustand des Erscheinungsbilds. */
const messen = (page, sel = '#tb-save-status') => page.evaluate((q) => {
  const roh = (s) => { const m = String(s).match(/^rgba?\(([^)]+)\)$/); const a = m[1].split(/[ ,/]+/).map(Number); return { r: a[0], g: a[1], b: a[2], a: a[3] == null ? 1 : a[3] }; };
  const ueber = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const grund = (e0) => { const k = []; for (let x = e0; x; x = x.parentElement) { const c = roh(getComputedStyle(x).backgroundColor); if (c.a > 0) { k.push(c); if (c.a >= 0.99) break; } }
    let b = { r: 255, g: 255, b: 255, a: 1 }; for (let i = k.length - 1; i >= 0; i--) b = ueber(k[i], b); return b; };
  const s = document.querySelector(q); const g = grund(s); const f = ueber(roh(getComputedStyle(s).color), g);
  const x = lum(f), y = lum(g);
  return { rueckfall: document.documentElement.getAttribute('data-erscheinungsbild'), kontrast: (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05),
    farbe: getComputedStyle(s).color };
}, sel);

async function haelt(page, art) {
  const m = await messen(page);
  expect(m.rueckfall, art + ': kein Rückfall aufs nackte Gerüst').toBeNull();
  expect(m.kontrast, art + ': Schrift des Speicherstatus ≥ 4,5:1').toBeGreaterThanOrEqual(4.5);
}

test('[Speicherstatus] fehlgeschlagen, Hell: lesbar, kein Rückfall', async ({ page }) => {
  await vorbereiten(page, { zustand: 'fehlgeschlagen', ebene: 'hell' }); await haelt(page, 'fehlgeschlagen · hell');
});
test('[Speicherstatus] fehlgeschlagen, Nacht: lesbar, kein Rückfall', async ({ page }) => {
  await vorbereiten(page, { zustand: 'fehlgeschlagen', ebene: 'nacht' }); await haelt(page, 'fehlgeschlagen · nacht');
});
test('[Speicherstatus] fehlgeschlagen, Fremdmarke: lesbar, kein Rückfall', async ({ page }) => {
  await vorbereiten(page, { zustand: 'fehlgeschlagen', ebene: 'hell', marke: FREMDMARKE }); await haelt(page, 'fehlgeschlagen · fremdmarke');
});
test('[Speicherstatus] gespeichert, Hell: lesbar, kein Rückfall', async ({ page }) => {
  await vorbereiten(page, { zustand: 'gespeichert', ebene: 'hell' }); await haelt(page, 'gespeichert · hell');
});
test('[Speicherstatus] gespeichert, Nacht: lesbar, kein Rückfall', async ({ page }) => {
  await vorbereiten(page, { zustand: 'gespeichert', ebene: 'nacht' }); await haelt(page, 'gespeichert · nacht');
});
test('[Speicherstatus] gespeichert, Fremdmarke: lesbar, kein Rückfall', async ({ page }) => {
  await vorbereiten(page, { zustand: 'gespeichert', ebene: 'hell', marke: FREMDMARKE }); await haelt(page, 'gespeichert · fremdmarke');
});

/* Der Zustand, der nach jedem Anlegen steht, wie ihn das Produkt zeichnet (keine gesetzte Klasse): Anzeige und Knopf je Ebene. */
test('[Speicherstatus] ohne Sicherungskopie: Anzeige und Knopf lesbar in Hell, Nacht, Hochkontrast und mit Fremdmarke, kein Rückfall', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await expect(page.locator('#tb-save-status')).toHaveClass(/ist-keine-datei/);
  const knopf = () => page.evaluate(() => { const s = document.querySelector('#tb-save-status'); return [...s.querySelectorAll('.ico, .tb-save-text, .tb-save-knopf')].map((e) => getComputedStyle(e).color === getComputedStyle(s).color); });
  const pruefen = async (art) => { await page.waitForTimeout(700); await haelt(page, art); expect(await knopf(), art + ': Zeichen, Text und Knopf in der Schriftfarbe der Anzeige').toEqual([true, true, true]);
    // Das Blatt der Anzeige: Text und beide Knöpfe („Später“ stand nachts hell auf dem hellen Blatt).
    await page.locator('#tb-save-status .tb-save-text').click();
    await expect(page.locator('#tb-save-warn-blatt')).toBeVisible();
    for (const q of ['#tb-save-warn-blatt .infoblatt-titel', '#tb-save-warn-blatt .btn', '#tb-save-warn-blatt .btn-text']) expect((await messen(page, q)).kontrast, art + ': ' + q + ' ≥ 4,5:1').toBeGreaterThanOrEqual(4.5);
    await page.locator('#tb-save-warn-blatt .btn-text').click();
    await expect(page.locator('#tb-save-warn-blatt')).toBeHidden(); };
  await pruefen('ohne Sicherungskopie · hell');
  for (const [ebene, sel] of [['nacht', '#tb-nacht'], ['hochkontrast', '#tb-kontrast']]) {
    await page.evaluate((q) => document.querySelector(q).click(), sel);
    await pruefen('ohne Sicherungskopie · ' + ebene);
    await page.evaluate((q) => document.querySelector(q).click(), sel);
  }
  await page.evaluate((f) => window.__vdOeffentlich._brandingProduktTopbarAnwenden({ farbePrimaer: f }, document.documentElement, 'branding'), FREMDMARKE);
  await pruefen('ohne Sicherungskopie · fremdmarke');
});

test('[Speicherstatus] am Handy steht das Warndreieck in der Mitte der roten Anzeige', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await expect(page.locator('#tb-save-status')).toHaveClass(/ist-keine-datei/);
  const versatz = await page.evaluate(() => {
    const mitte = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const a = mitte(document.querySelector('#tb-save-status')), z = mitte(document.querySelector('#tb-save-knopf > svg:nth-of-type(2)'));
    return Math.max(Math.abs(a[0] - z[0]), Math.abs(a[1] - z[1]));
  });
  expect(versatz, 'Abstand der Mitten in px').toBeLessThanOrEqual(1);
});

test('[Speicherstatus] die rote Anzeige ist so hoch wie die Knöpfe daneben, bei 390 und 1280', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await expect(page.locator('#tb-save-status')).toHaveClass(/ist-keine-datei/);
  for (const [breite, nachbar] of [[1280, '#tb-nacht'], [390, '#tb-lupe']]) {
    await page.setViewportSize({ width: breite, height: 844 });
    await page.waitForTimeout(500);
    const hoch = (q) => page.locator(q).evaluate((e) => e.getBoundingClientRect().height);
    expect(Math.abs(await hoch('#tb-save-status') - await hoch(nachbar)), breite + ': Höhe gegen ' + nachbar).toBeLessThanOrEqual(1);
    const knopf = await page.locator('#tb-save-knopf').boundingBox();
    expect(Math.min(knopf.width, knopf.height), breite + ': die Trefferfläche bleibt').toBeGreaterThanOrEqual(44);
  }
});

test('[Speicherstatus] die Tinte der Fehler-Plakette ist --auf-akzent der Wurzel, nicht das der Kopfzeile', async ({ page }) => {
  await vorbereiten(page, { zustand: 'fehlgeschlagen', ebene: 'hell' });
  const w = await page.evaluate(() => {
    const probe = document.createElement('span'); probe.style.color = 'var(--auf-akzent)'; document.body.appendChild(probe);
    const wurzel = getComputedStyle(probe).color; probe.remove();
    const kopf = document.createElement('span'); kopf.style.color = 'var(--auf-akzent)'; document.querySelector('.topbar').appendChild(kopf);
    const inKopf = getComputedStyle(kopf).color; kopf.remove();
    return { plakette: getComputedStyle(document.querySelector('#tb-save-status')).color, wurzel, inKopf };
  });
  expect(w.plakette).toBe(w.wurzel);
  expect(w.inKopf, 'Voraussetzung: das Glas deutet --auf-akzent in der Kopfzeile um').not.toBe(w.wurzel);
});

test('[Speicherstatus·Rot-Beweis] ein Wurzel-Token --auf-akzent, zu schwach gegen --error, führt zum Rückfall', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await page.addStyleTag({ content: 'html { --auf-akzent: #c0392b !important; }' });
  await page.evaluate(() => { const s = document.querySelector('#tb-save-status'); s.classList.remove('ist-gespeichert'); s.hidden = false; s.classList.add('ist-fehlgeschlagen'); });
  await page.waitForTimeout(700);
  const m = await messen(page);
  expect(m.rueckfall).toBe('rueckfall');
});
