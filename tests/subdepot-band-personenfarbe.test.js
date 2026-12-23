'use strict';
// Die Kontextzeile im Sub-Depot (Entscheidung 18.11.2026, „Vielleicht reicht ja eine Farbe?“ — ja): für ALLE Personen EINE Farbe,
// Hellblau wie im Desktop-Dummy (.app[data-person="k"] .kontext: Fläche #e8eef7, Schrift #2c4a76, Name in Tinte). Nur der Farbkreis
// trägt die Farbe der Person, in deren Depot man ist. Geprüft wird das Ab-Werk-Erscheinungsbild (Profil Dummy) für alle elf Personentöne:
// Fläche und Schrift sind für jeden Ton genau die Dummy-Werte, die Schrift ist darauf lesbar. Der Kreis trägt seit dem 20.12.2026 den vollen
// Personenton aus der Grundlage (Designhandbuch §6/§7, --person-ton): getönt (Sättigung ≥ 0,15) und seine Schrift je Ton mindestens 4,5:1,
// am Tag, in der Nacht und im hohen Kontrast; keine Regel daneben überschreibt ihn. Vorher (e35d17c8b) stand die Fläche im Personenton; davor fast grau (11 % des Linientons).
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const MODUL = require(path.join(__dirname, '..', 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json'));
const REGEL = /html\.sub-kontext:not\(\.high-contrast\) \.sub-kontextzeile \{([^}]*)\}/;
const MISCHUNG = /color-mix\(in srgb, var\(--([a-z-]+)\) (\d+)%, var\(--([a-z-]+)\)\)/;
const SAETTIGUNG_MIN = 0.15;   // HSL-Sättigung: darunter wirkt eine helle Fläche grau
const KONTRAST_MIN = 4.5;
const BAND_FLAECHE = '#e8eef7';   // Dummy .app[data-person="k"] { --person-hell }
const BAND_SCHRIFT = '#2c4a76';   // Dummy .app[data-person="k"] { --person-text }

const hex = (x) => { let h = x.trim().replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const mische = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p));
const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
const kontrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const saettigung = (c) => { const mx = Math.max(...c); const mn = Math.min(...c); if (mx === mn) return 0; return (mx + mn) / 510 > 0.5 ? (mx - mn) / (510 - mx - mn) : (mx - mn) / (mx + mn); };

function personenToene(basis) {
  return Object.keys(basis).filter((k) => /^--[a-z]+-linie$/.test(k)).map((k) => k.slice(2, -6))
    .filter((t) => basis['--' + t] && /^#/.test(basis['--' + t]) && /^#/.test(basis['--' + t + '-linie']));
}

// Eine Farbe aus der Regel für einen Ton: color-mix(in srgb, var(--a) N%, var(--b)) oder die relative Form
// hsl(from var(--person) h min(100, calc(s * F)) L). Steht color zweimal da (Rückfall, dann relative Form), gilt die letzte.
const RELATIV = /hsl\(from var\(--person\) h min\(100, calc\(s \* ([\d.]+)\)\) ([\d.]+)\)/;
function farbe(wertText, basis, ton, eigene = {}) {
  const v = /^var\(--([a-z-]+)\)$/.exec(String(wertText).trim());
  if (v && eigene['--' + v[1]]) return farbe(eigene['--' + v[1]], basis, ton, eigene);
  if (/^#[0-9a-f]{3,6}$/i.test(String(wertText).trim())) return hex(wertText);
  const wert = (name) => hex(basis['--' + name.replace(/^person/, ton)] || (name === 'white' ? '#ffffff' : '#000000'));
  const m = MISCHUNG.exec(wertText);
  if (m) return mische(wert(m[1]), wert(m[3]), Number(m[2]) / 100);
  const r = RELATIV.exec(wertText);
  if (r) { const [hh, ss] = zuHsl(wert('person')); return ausHsl([hh, Math.min(100, ss * Number(r[1])), Number(r[2])]); }
  return null;
}
const zuHsl = (c) => { const [r, g, b] = c.map((v) => v / 255); const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2; let hh = 0; let ss = 0;
  if (mx !== mn) { const d = mx - mn; ss = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? ((b - r) / d + 2) : ((r - g) / d + 4); hh *= 60; }
  return [hh, ss * 100, l * 100]; };
const ausHsl = ([hh, ss, ll]) => { const sa = ss / 100; const l = ll / 100; const k = (n) => (n + hh / 30) % 12; const a = sa * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [f(0), f(8), f(4)].map((v) => v * 255); };
const letzter = (rumpf, eigenschaft) => { const re = new RegExp('(?:^|[;\\s{])' + eigenschaft + ':\\s*([^;]+);', 'g'); let m; let w = null; while ((m = re.exec(rumpf))) w = m[1]; return w; };
const eigeneVariablen = (rumpf) => { const o = {}; const re = /(--[a-z-]+):\s*([^;]+);/g; let m; while ((m = re.exec(rumpf))) o[m[1]] = m[2].trim(); return o; };
const gleich = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 0.6);
const regelRumpf = (stilText, selektor) => { const m = new RegExp(selektor.replace(/[.()]/g, '\\$&') + ' \\{([^}]*)\\}').exec(stilText); return m ? m[1] : null; };

// Gibt je Ton die Verstöße zurück; leer heißt: die Zeile steht für jede Person in Dummy-Hellblau, lesbar, und der Kreis zeigt die Person.
function bandPruefen(stilText, basis) {
  const zeile = regelRumpf(stilText, 'html.sub-kontext:not(.high-contrast) .sub-kontextzeile');
  if (!zeile) return ['Regel für die Kontextzeile im Sub-Depot fehlt'];
  const eigene = eigeneVariablen(zeile);
  const fehler = [];
  for (const ton of personenToene(basis)) {
    const f = farbe(letzter(zeile, 'background') || '', basis, ton, eigene);
    const s = farbe(letzter(zeile, 'color') || '', basis, ton, eigene);
    if (!f || !s) return ['Fläche oder Schrift der Zeile ist keine lesbare Farbe'];
    if (!gleich(f, hex(BAND_FLAECHE))) fehler.push(ton + ': Fläche ist nicht das Hellblau des Dummys');
    if (!gleich(s, hex(BAND_SCHRIFT))) fehler.push(ton + ': Schrift ist nicht die des Dummys');
    if (kontrast(f, s) < KONTRAST_MIN) fehler.push(ton + ': Schrift auf der Fläche ' + kontrast(f, s).toFixed(2) + ':1');
  }
  return fehler;
}

// Der Kreis: genau EINE Regel trägt Fläche und Schrift, für jeden Modus. Gerechnet je Modus mit den Werten des Profils und --person,
// --person-text so, wie der Kern sie je Ton setzt (_subDepotAkzentAnwenden: --<ton>, --<ton>-text).
const L = require('../tools/lib/stil-token.js');
function kreisPruefen(modul) {
  const treffer = Object.values(modul.stil).flatMap((css) => L.regeln(css))
    .filter((r) => L.deklarationen(r.rumpf).some(([k]) => /^(background|background-color|color)$/.test(k)) && r.selektor.split(',').some((s) => /\.sub-kontext-kreis$/.test(s.trim())));
  if (treffer.length !== 1) return ['Farbregeln für den Kreis: ' + treffer.map((r) => r.selektor).join(' | ')];
  const d = Object.fromEntries(L.deklarationen(treffer[0].rumpf));
  const fehler = []; const app = L.appModul(modul);
  for (const modus of ['basis', 'dunkel', 'hochkontrast']) for (const ton of personenToene(modul.basis)) {
    const s = L.sicht(app, modus);
    const kern = Object.assign({}, s, { '--person': 'var(--' + ton + ')', '--person-text': 'var(--' + ton + '-text)' });
    const flaeche = hex(L.aufloesen(d.background, kern)); const schrift = hex(L.aufloesen(d.color, kern));
    if (!gleich(flaeche, hex(L.aufloesen('var(--' + ton + ')', s)))) fehler.push(`${modus} ${ton}: Farbkreis ist nicht der volle Ton der Person`);
    if (!(saettigung(flaeche) >= SAETTIGUNG_MIN)) fehler.push(`${modus} ${ton}: Farbkreis wirkt grau oder weiß`);
    // Sichtbar auf der Kontextzeile: Fläche oder Rand mindestens 3:1 (Hellblau als Fläche allein läge auf dem hellblauen Band bei 1,03:1).
    const band = modus === 'basis' ? hex(BAND_FLAECHE) : modus === 'dunkel' ? mische(hex('#4a6fa5'), hex(s['--white']), 0.28) : hex(s['--cream']);
    const randwert = /solid var\(--person-linie/.test(d.border || '') ? hex(s['--' + ton + '-linie']) : flaeche;
    if (!(Math.max(kontrast(flaeche, band), kontrast(randwert, band)) >= 3)) fehler.push(`${modus} ${ton}: Farbkreis hebt sich nicht von der Kontextzeile ab`);
    if (!(kontrast(flaeche, schrift) >= KONTRAST_MIN)) fehler.push(`${modus} ${ton}: Schrift im Farbkreis ${kontrast(flaeche, schrift).toFixed(2)}:1`);
  }
  // Eigenes Depot: kein Ton gesetzt, neutrale Fläche, Tinte.
  for (const modus of ['basis', 'dunkel', 'hochkontrast']) {
    const s = L.sicht(app, modus); const v = kontrast(hex(L.aufloesen(d.background, s)), hex(L.aufloesen(d.color, s)));
    if (!(v >= KONTRAST_MIN)) fehler.push(`${modus} eigenes Depot: Schrift im Kreis ${v.toFixed(2)}:1`);
  }
  return fehler;
}

test('die Palette hat elf Personentöne mit Linienton', () => {
  assert.strictEqual(personenToene(MODUL.basis).length, 11);
});

test('Ab Werk steht die Kontextzeile im Sub-Depot für jede Person in Dummy-Hellblau', () => {
  assert.deepStrictEqual(bandPruefen(MODUL.stil.dummy, MODUL.basis), []);
});

test('der Kreis trägt den vollen Ton der Person, seine Schrift hält 4,5:1 am Tag, nachts und im hohen Kontrast', () => {
  assert.deepStrictEqual(kreisPruefen(MODUL), []);
});

test('der Name in der Zeile steht in Tinte (Dummy .kontext b)', () => {
  const b = regelRumpf(MODUL.stil.dummy, 'html.sub-kontext:not(.high-contrast) .sub-kontextzeile b');
  assert.ok(b && /color:\s*var\(--ink\)/.test(b), String(b));
});

test('Rot-Beweis: die Zeile im Personenton (Stand vor der Entscheidung) fällt durch', () => {
  const alt = 'html.sub-kontext:not(.high-contrast) .sub-kontextzeile {\n  background: color-mix(in srgb, var(--person) 40%, var(--white));'
    + ' color: hsl(from var(--person) h min(100, calc(s * 2)) 26);\n}';
  const fehler = bandPruefen(alt, MODUL.basis);
  assert.ok(fehler.filter((f) => /Fläche ist nicht das Hellblau/.test(f)).length >= 10, fehler.join('\n'));
  assert.ok(fehler.some((f) => /^ton: Schrift ist nicht die des Dummys/.test(f)), fehler.join('\n'));
});

test('Rot-Beweis: weißer Kreis, Tinte auf dem Ton bei Nacht und eine zweite Regel für den Kreis fallen durch', () => {
  const mit = (a, b) => { const m = structuredClone(MODUL); assert.ok(m.stil.grundlage.includes(a), a); m.stil.grundlage = m.stil.grundlage.replace(a, b); return kreisPruefen(m); };
  assert.ok(mit('background: var(--person-ton);', 'background: var(--white);').some((f) => /nicht der volle Ton/.test(f)));
  const tinte = mit('color: var(--person-text, var(--ink));', 'color: var(--ink);');
  assert.ok(tinte.some((f) => /^dunkel hellblau: Schrift im Farbkreis 1\./.test(f)), tinte.join('\n'));
  assert.ok(mit(' border: 1px solid var(--person-linie, transparent);', '').some((f) => /^basis hellblau: Farbkreis hebt sich nicht/.test(f)));
  const zwei = structuredClone(MODUL);
  zwei.stil.dummy += '\nhtml.sub-kontext:not(.high-contrast) .sub-kontext-kreis { background: color-mix(in srgb, var(--person) 65%, var(--white)); }';
  assert.ok(kreisPruefen(zwei).some((f) => /^Farbregeln für den Kreis/.test(f)));
});

test('[Personen-Zeichen·Breite] das Zeichen wächst mit zwei breiten Buchstaben, statt sie auf die Fläche daneben ragen zu lassen', () => {
  const traegt = (css) => /\n\s*\.sub-kontext-kreis \{[^}]*min-width: max-content;/.test(css);
  const css = Object.values(MODUL.stil).join('\n');
  assert.ok(traegt(css));
  assert.equal(traegt(css.replace('min-width: max-content;', '')), false, 'Rot-Beweis: ohne die Regel fällt die Probe');
});
