'use strict';
// Die Kontextzeile im Sub-Depot (Entscheidung 18.11.2026, „Vielleicht reicht ja eine Farbe?“ — ja): für ALLE Personen EINE Farbe,
// Hellblau wie im Desktop-Dummy (.app[data-person="k"] .kontext: Fläche #e8eef7, Schrift #2c4a76, Name in Tinte). Nur der Farbkreis
// trägt die Farbe der Person, in deren Depot man ist. Geprüft wird das Ab-Werk-Erscheinungsbild (Profil Dummy) für alle elf Personentöne:
// Fläche und Schrift sind für jeden Ton genau die Dummy-Werte, die Schrift ist darauf lesbar, der Kreis ist getönt (Sättigung ≥ 0,15)
// und je Ton lesbar. Vorher (e35d17c8b) stand die Fläche im Personenton; davor fast grau (11 % des Linientons).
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
function bandPruefen(stilText, basis, { mitKreis = true } = {}) {
  const zeile = regelRumpf(stilText, 'html.sub-kontext:not(.high-contrast) .sub-kontextzeile');
  if (!zeile) return ['Regel für die Kontextzeile im Sub-Depot fehlt'];
  const eigene = eigeneVariablen(zeile);
  const kreis = mitKreis ? regelRumpf(stilText, 'html.sub-kontext:not(.high-contrast) .sub-kontext-kreis') : null;
  if (mitKreis && !kreis) return ['Regel für den Farbkreis im Sub-Depot fehlt'];
  const fehler = [];
  for (const ton of personenToene(basis)) {
    const f = farbe(letzter(zeile, 'background') || '', basis, ton, eigene);
    const s = farbe(letzter(zeile, 'color') || '', basis, ton, eigene);
    if (!f || !s) return ['Fläche oder Schrift der Zeile ist keine lesbare Farbe'];
    if (!gleich(f, hex(BAND_FLAECHE))) fehler.push(ton + ': Fläche ist nicht das Hellblau des Dummys');
    if (!gleich(s, hex(BAND_SCHRIFT))) fehler.push(ton + ': Schrift ist nicht die des Dummys');
    if (kontrast(f, s) < KONTRAST_MIN) fehler.push(ton + ': Schrift auf der Fläche ' + kontrast(f, s).toFixed(2) + ':1');
    if (mitKreis) {
      const kf = farbe(letzter(kreis, 'background') || '', basis, ton);
      const ks = farbe(letzter(kreis, 'color') || '', basis, ton);
      if (!kf || !ks) return ['Fläche oder Schrift des Farbkreises ist keine lesbare Mischung'];
      if (saettigung(kf) < SAETTIGUNG_MIN) fehler.push(ton + ': Farbkreis wirkt grau oder weiß');
      if (kontrast(kf, ks) < KONTRAST_MIN) fehler.push(ton + ': Schrift im Farbkreis ' + kontrast(kf, ks).toFixed(2) + ':1');
    }
  }
  return fehler;
}

test('die Palette hat elf Personentöne mit Linienton', () => {
  assert.strictEqual(personenToene(MODUL.basis).length, 11);
});

test('Ab Werk steht die Kontextzeile im Sub-Depot für jede Person in Dummy-Hellblau, der Kreis in ihrer Farbe', () => {
  assert.deepStrictEqual(bandPruefen(MODUL.stil.dummy, MODUL.basis), []);
});

test('der Name in der Zeile steht in Tinte (Dummy .kontext b)', () => {
  const b = regelRumpf(MODUL.stil.dummy, 'html.sub-kontext:not(.high-contrast) .sub-kontextzeile b');
  assert.ok(b && /color:\s*var\(--ink\)/.test(b), String(b));
});

test('Rot-Beweis: die Zeile im Personenton (Stand vor der Entscheidung) fällt durch', () => {
  const alt = 'html.sub-kontext:not(.high-contrast) .sub-kontextzeile {\n  background: color-mix(in srgb, var(--person) 40%, var(--white));'
    + ' color: hsl(from var(--person) h min(100, calc(s * 2)) 26);\n}';
  const fehler = bandPruefen(alt, MODUL.basis, { mitKreis: false });
  assert.ok(fehler.filter((f) => /Fläche ist nicht das Hellblau/.test(f)).length >= 10, fehler.join('\n'));
  assert.ok(fehler.some((f) => /^ton: Schrift ist nicht die des Dummys/.test(f)), fehler.join('\n'));
});

test('Rot-Beweis: ein weißer Farbkreis fällt durch', () => {
  const weiss = MODUL.stil.dummy.replace(/(html\.sub-kontext:not\(\.high-contrast\) \.sub-kontext-kreis \{[^}]*?)background:[^;]+;/, '$1background: color-mix(in srgb, var(--person) 0%, var(--white));');
  assert.notStrictEqual(weiss, MODUL.stil.dummy, 'Voraussetzung: die Kreis-Regel wurde ersetzt');
  assert.ok(bandPruefen(weiss, MODUL.basis).some((f) => /Farbkreis wirkt grau oder weiß/.test(f)));
});
