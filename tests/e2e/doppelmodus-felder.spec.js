'use strict';
/* Nacht und hoher Kontrast zugleich (22.12.2026): Schrift in Eingabefeldern lag im Dialog bei 1,1:1, helle Tinte auf der weißen Fläche des
   Browsers. Gemessen wird im Browser, was wirklich gilt: jede Feldart, in der Kopfzeile, im Inhalt, im Dialog und im Start-Overlay, dazu Platzhalter
   und gesperrte Felder. Text mindestens 7:1, der Rand des Felds mindestens 3:1 zu seiner Umgebung. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers.js');

const ARTEN = ['text', 'password', 'date', 'number', 'search', 'tel', 'email', 'url', 'textarea', 'select'];

/* Läuft im Browser. Farben werden über ein Zeichenfeld gelesen, damit auch color-mix() und rgba() als gemalte Farbe zählen. */
function messen({ arten, ort, rot }) {
  const zf = document.createElement('canvas'); zf.width = zf.height = 1;
  const g = zf.getContext('2d', { willReadFrequently: true });
  const malen = (farben) => { g.globalAlpha = 1; g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, 1); for (const f of farben) { g.fillStyle = f; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const k = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
  const kette = (el) => { const aus = []; for (let e = el; e; e = e.parentElement) aus.unshift(getComputedStyle(e).backgroundColor); return aus; };
  const wurzel = document.querySelector(ort.sel);
  if (!wurzel) return { gemessen: 0, funde: ['Ort fehlt: ' + ort.name] };
  const funde = []; let gemessen = 0;
  for (const art of arten) for (const gesperrt of [false, true]) for (const klasse of ['', 'feld-fehler']) {
    const f = document.createElement(art === 'textarea' || art === 'select' ? art : 'input');
    if (f.tagName === 'INPUT') f.type = art;
    if (art === 'select') f.add(new Option('Auswahl', 'a')); else if (art !== 'date') f.placeholder = 'Beispiel';
    f.className = klasse; f.disabled = gesperrt;
    wurzel.appendChild(f);
    if (rot) f.style.setProperty('background-color', '#ffffff');
    const s = getComputedStyle(f), grund = kette(f), flaeche = malen(grund);
    const name = [ort.name, art, gesperrt ? 'gesperrt' : 'offen', klasse].filter(Boolean).join(' ');
    const pruefe = (was, wert, soll) => { if (wert < soll) funde.push(name + ' ' + was + ' ' + wert.toFixed(2) + ':1'); };
    if (Number(s.opacity) !== 1) funde.push(name + ' Deckkraft ' + s.opacity);
    pruefe('Schrift', k(malen([...grund, s.color]), flaeche), 7);
    if (f.placeholder) pruefe('Platzhalter', k(malen([...grund, getComputedStyle(f, '::placeholder').color]), flaeche), 7);
    if (parseFloat(s.borderBottomWidth) > 0) pruefe('Rand', k(malen([...grund, s.borderBottomColor]), malen(kette(f.parentElement))), 3);
    else funde.push(name + ' ohne Rand');
    if (art === 'select') { const o = getComputedStyle(f.options[0]); pruefe('Eintrag', k(malen([o.backgroundColor, o.color]), malen([o.backgroundColor])), 7); }
    gemessen += 1; f.remove();
  }
  return { gemessen, funde };
}

const VOR_DEPOT = [{ name: 'Start-Overlay', sel: '#overlay-inhalt' }];
const IM_DEPOT = [
  { name: 'Inhalt', sel: '#content' }, { name: 'Kopfzeile', sel: '.suche-feld' },
  { name: 'Dialog', sel: '#modal-inhalt' },
];
const beide = (page) => page.evaluate(() => document.documentElement.classList.add('dark-mode', 'high-contrast'));

test('[Doppelmodus·Felder] jede Feldart ist in Kopfzeile, Inhalt, Dialog und Start-Overlay lesbar, auch Platzhalter und gesperrt', async ({ page }) => {
  await oeffneApp(page);
  await beide(page);
  const funde = [];
  const je = ARTEN.length * 4;
  for (const ort of VOR_DEPOT) { const r = await page.evaluate(messen, { arten: ARTEN, ort }); expect(r.gemessen, ort.name).toBe(je); funde.push(...r.funde); }
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await beide(page);
  for (const ort of IM_DEPOT) { const r = await page.evaluate(messen, { arten: ARTEN, ort }); expect(r.gemessen, ort.name).toBe(je); funde.push(...r.funde); }
  expect(funde).toEqual([]);
});

test('[Doppelmodus·Felder·Rot-Beweis] die weiße Fläche des Browsers fällt in jeder Feldart auf', async ({ page }) => {
  await oeffneApp(page);
  await beide(page);
  const r = await page.evaluate(messen, { arten: ARTEN, ort: VOR_DEPOT[0], rot: true });
  for (const art of ARTEN) expect(r.funde.some((f) => f.startsWith('Start-Overlay ' + art + ' offen Schrift')), art).toBe(true);
});

/* Kopfzeile und Karten: Der gedrückte Schalter zeigte dunkles Zeichen auf dunklem Schleier (1,3:1), der Rand der Karten war schwarz auf
   der Nachtfläche (1,2:1). Zeichen und Ränder halten mindestens 3:1, gedrückt wie nicht gedrückt. */
function kopfMessen({ rot, nurZeichen, sel = '.topbar .a11y-btn, .topbar .btn' }) {
  const zf = document.createElement('canvas'); zf.width = zf.height = 1;
  const g = zf.getContext('2d', { willReadFrequently: true });
  const malen = (farben) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, 1); for (const f of farben) { g.fillStyle = f; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const k = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
  const kette = (el) => { const aus = []; for (let e = el; e; e = e.parentElement) aus.unshift(getComputedStyle(e).backgroundColor); return aus; };
  const funde = []; let schalter = 0, karten = 0;
  const pruefe = (name, wert) => { if (!(wert >= 3)) funde.push(name + ' ' + wert.toFixed(2) + ':1'); };
  const rand = (el, name) => { const s = getComputedStyle(el); if (parseFloat(s.borderBottomWidth) > 0) pruefe(name + ' Rand', k(malen([...kette(el), s.borderBottomColor]), malen(kette(el.parentElement)))); else funde.push(name + ' ohne Rand'); };
  for (const el of document.querySelectorAll(sel)) {
    if (!el.checkVisibility()) continue;
    const vorher = el.getAttribute('aria-pressed');
    for (const an of vorher === null ? [null] : ['false', 'true']) {
      if (an) el.setAttribute('aria-pressed', an);
      if (rot) { el.style.setProperty('color', '#4a5f3a'); el.style.setProperty('background-color', '#3a4a30'); }
      const name = (el.id || el.className) + (an === 'true' ? ' gedrückt' : '');
      pruefe(name + ' Zeichen', k(malen([...kette(el), getComputedStyle(el).color]), malen(kette(el))));
      if (!nurZeichen) rand(el, name);
      schalter += 1;
    }
    if (vorher !== null) el.setAttribute('aria-pressed', vorher);
  }
  if (!nurZeichen) for (const el of document.querySelectorAll('#content .feldgruppen-karte')) if (el.checkVisibility()) { rand(el, 'Karte'); karten += 1; }
  return { funde, schalter, karten };
}
test('[Doppelmodus·Kopfzeile] Zeichen und Ränder der Knöpfe und der Rand der Karten halten 3:1, auch gedrückt', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await page.evaluate(() => window.__vdOeffentlich.oeffneSektor('identity'));
  await page.waitForSelector('#content .feldgruppen-karte');
  await beide(page);
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  const r = await page.evaluate(kopfMessen, {});
  expect(r.schalter).toBeGreaterThan(6);
  expect(r.karten).toBeGreaterThan(0);
  expect(r.funde).toEqual([]);
  // Nacht allein: die Zeichen halten 3:1, gedrückt wie nicht gedrückt; die Ränder sind dort Gestaltung.
  await page.evaluate(() => document.documentElement.classList.remove('high-contrast'));
  expect((await page.evaluate(kopfMessen, { nurZeichen: true })).funde).toEqual([]);
  const rot = await page.evaluate(kopfMessen, { rot: true });
  expect(rot.funde.some((f) => f.startsWith('tb-nacht gedrückt Zeichen')), 'Rot-Beweis: dunkles Zeichen auf dunkler Fläche fällt auf').toBe(true);
});

/* Hilfe und Vorsorge-Dokument bleiben nachts weißes Papier. Ihre Knöpfe behielten die dunkle Nachtfläche unter der grünen Schrift, und der
   Hinweis in der Leiste des Dokuments die helle Nachtschrift. Gemessen wird jeder Text im Blatt: 4,5:1 in der Nacht, 7:1 bei beiden Modi. */
function blattMessen({ sel, soll, rot }) {
  const zf = document.createElement('canvas'); zf.width = zf.height = 1;
  const g = zf.getContext('2d', { willReadFrequently: true });
  const malen = (farben) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, 1); for (const f of farben) { g.fillStyle = f; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const k = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
  const blatt = document.querySelector(sel);
  if (rot) blatt.style.setProperty('--white', '#1e2023');
  const funde = new Set(); let texte = 0, knoepfe = 0;
  for (const el of blatt.querySelectorAll('*')) {
    if (!el.checkVisibility() || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
    const grund = []; for (let e = el; e; e = e.parentElement) grund.unshift(getComputedStyle(e).backgroundColor);
    const wert = k(malen([...grund, getComputedStyle(el).color]), malen(grund));
    texte += 1; if (el.tagName === 'BUTTON') knoepfe += 1;
    if (wert < soll) funde.add((el.id || el.className || el.tagName) + ' ' + wert.toFixed(2) + ':1');
  }
  if (rot) blatt.style.removeProperty('--white');
  return { funde: [...funde], texte, knoepfe };
}
test('[Doppelmodus·Blätter] jeder Text in Hilfe und Vorsorge-Dokument ist in der Nacht und bei beiden Modi lesbar', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Maria Mustermann' });
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  await page.evaluate(() => { const d = window.__vdOeffentlich.ankerDaten().sektoren;
    d.identity = Object.assign({}, d.identity, { givenName: 'Maria', familyName: 'Mustermann', birthDate: '1965-04-23', birthPlace: 'München', streetAddress: 'Beispielweg 1', postcodeCity: '10115 Berlin', telephone: '030 1234567' }); });
  const blaetter = [['#hilfe-overlay', () => document.querySelector('[data-hilfe]').click()]];
  // Dokumente kommen aus Vorlagen: geprüft wird das erste, das dieses Produkt trägt; ohne Vorlage gilt die Probe der Hilfe.
  const dokument = await page.evaluate(() => { const V = window.__vdOeffentlich;
    return V._logikModuleAlle(V.ankerDaten()).filter((m) => m && m.dokAusgabe && m.dokAusgabe.karte).map((m) => m.id).sort()[0] || null; });
  console.log('[Doppelmodus·Blätter] Dokument:', dokument);
  if (dokument) blaetter.push(['#pv-dok-overlay', (id) => window.__vdOeffentlich.dokumentOeffnen(id)]);
  for (const [sel, oeffnen] of blaetter) {
    await page.evaluate(() => { document.documentElement.classList.remove('high-contrast'); document.documentElement.classList.add('dark-mode'); });
    await page.evaluate(oeffnen, dokument);
    await page.waitForSelector(sel);
    const nacht = await page.evaluate(blattMessen, { sel, soll: 4.5 });
    expect(nacht.knoepfe, sel).toBeGreaterThan(2);
    expect(nacht.texte, sel).toBeGreaterThan(8);
    expect(nacht.funde, sel + ' Nacht').toEqual([]);
    await beide(page);
    expect((await page.evaluate(blattMessen, { sel, soll: 7 })).funde, sel + ' beide Modi').toEqual([]);
    expect((await page.evaluate(blattMessen, { sel, soll: 4.5, rot: true })).funde.length, sel + ' Rot-Beweis: dunkle Knopffläche').toBeGreaterThan(1);
    await page.evaluate((s) => document.querySelector(s).remove(), sel);
  }
});
