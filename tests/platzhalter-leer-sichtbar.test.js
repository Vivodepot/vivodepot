'use strict';
/* Ein leeres Feld sieht auf einen Blick leer aus (Abnahme v998: Beispielwerte wie „0151 12345678“ und „Lindenweg 4“ standen in
   Wertfarbe und Wertgröße, das Feld wirkte ausgefüllt). Geprüft an den Tönen beider Erscheinungsbilder, hell und Nacht: die
   Platzhalterfarbe weicht von der Wertfarbe ab — der Wert hat mindestens 2,5-mal so viel Kontrast zur Feldfläche wie der Platzhalter —,
   und der Platzhalter hält WCAG 1.4.3 (4,5:1). Rot-Beweis: der Stand davor (--ink3) fällt durch.
   Geprüft werden alle drei Erscheinungsbilder (dummy, salbei-glas, heute). Die Feldfläche kann halbdurchsichtig sein (rgba); die Probe legt sie wie der Browser
   über die Karte (--white) und über den Grund (--cream) und mischt den Platzhalter mit Deckkraft (color-mix in srgb, vormultipliziert, CSS Color 5 § 2.1).
   Vorher las sie rgba als Hex und rechnete mit NaN, sodass kein Vergleich griff. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const GRUNDLAGE = fs.readFileSync(path.join(ROOT, 'tools/erscheinung/stil/grundlage.css'), 'utf8');
const BILDER = ['dummy', 'salbei-glas', 'heute'].map((id) => [id, fs.readFileSync(path.join(ROOT, 'tools/erscheinung', id + '.css'), 'utf8')]);

/* Rein: die Tokenwerte eines Blocks (`:root {` oder `html.dark-mode {`), Verweise var(--x) aufgelöst. */
function toene(css, kopf) {
  const a = css.indexOf(kopf + ' {');
  assert.ok(a >= 0, 'Block ' + kopf);
  const innen = css.slice(a, css.indexOf('}', a)).replace(/\/\*[\s\S]*?\*\//g, '');
  const t = {};
  for (const m of innen.matchAll(/(--[\w-]+):\s*([^;]+);/g)) t[m[1]] = m[2].trim();
  return t;
}
/* Rein: eine Farbe als [r, g, b, a] (#rgb, #rrggbb, rgb(), rgba()). Was keines davon ist, fällt laut statt still als NaN. */
function rgba(f) {
  const w = String(f).trim();
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(w);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(w);
  assert.ok(h, 'Farbe lesbar: ' + w);
  const v = h[1].length === 3 ? h[1].split('').map((c) => c + c).join('') : h[1];
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1);
}
/* Rein: Farbe f mit Deckkraft über eine deckende Unterlage u gelegt. */
const ueber = (f, u) => [0, 1, 2].map((i) => f[i] * f[3] + u[i] * (1 - f[3]));
const lum = (c) => { const l = c.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const kontrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => p - q); return (y + 0.05) / (x + 0.05); };

function aufloesen(wert, t, tiefe = 0) {
  const m = /^var\((--[\w-]+)\)$/.exec(wert);
  if (m && tiefe < 5) return aufloesen(t[m[1]], t, tiefe + 1);
  return wert;
}

/* Rein: die Platzhalterfarbe aus der Regel als [r, g, b, a] (var(--x) oder color-mix(in srgb, var(--a) p%, var(--b))).
   color-mix mischt vormultipliziert: Deckkraft p·a1 + (1−p)·a2, Farbe nach Deckkraft gewichtet. */
function platzhalterRgba(regelFarbe, t) {
  const mix = /^color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)\)$/.exec(regelFarbe);
  if (mix) {
    const a = rgba(aufloesen(t[mix[1]], t)), b = rgba(aufloesen(t[mix[3]], t)), p = Number(mix[2]) / 100;
    const alpha = p * a[3] + (1 - p) * b[3];
    return [0, 1, 2].map((i) => (p * a[3] * a[i] + (1 - p) * b[3] * b[i]) / alpha).concat(alpha);
  }
  return rgba(aufloesen(regelFarbe, t));
}

function funde(grundlage, bilder = BILDER) {
  const r = /\n  input::placeholder, textarea::placeholder \{ color: ([^;]+);/.exec(grundlage);
  const rn = /html\.dark-mode input::placeholder, html\.dark-mode textarea::placeholder \{ color: ([^;]+);/.exec(grundlage);
  assert.ok(r, 'Platzhalter-Regel gefunden');
  const aus = [];
  for (const [id, css] of bilder) {
    const hell = toene(css, ':root');
    for (const [modus, t] of [['hell', hell], ['Nacht', Object.assign({}, hell, toene(css, 'html.dark-mode'))]]) {
      /* Ein Feld steht auf der Karte (--white) oder auf dem Grund (--cream); beide Unterlagen zählen. */
      for (const [unter, ton] of [['Karte', '--white'], ['Grund', '--cream']]) {
        const flaeche = ueber(rgba(aufloesen(t['--feld-flaeche'], t)), ueber(rgba(aufloesen(t[ton], t)), [255, 255, 255]));
        const wert = kontrast(ueber(rgba(aufloesen(t['--ink'], t)), flaeche), flaeche);
        const platz = kontrast(ueber(platzhalterRgba((modus === 'Nacht' && rn ? rn : r)[1].trim(), t), flaeche), flaeche);
        const wo = id + ' ' + modus + ' auf ' + unter;
        if (platz < 4.5) aus.push(wo + ': Platzhalter unter 4,5:1 (' + platz.toFixed(2) + ')');
        if (wert < 2.5 * platz) aus.push(wo + ': Platzhalter zu nah an der Wertfarbe (' + wert.toFixed(2) + ' zu ' + platz.toFixed(2) + ')');
      }
    }
  }
  return aus;
}

test('[Platzhalter] heller als ein Wert und lesbar, in allen drei Erscheinungsbildern, hell und Nacht', () => {
  assert.deepEqual(funde(GRUNDLAGE), []);
});

test('[Platzhalter·Rot-Beweis] der Stand davor (--ink3, fast Wertfarbe) fällt durch', () => {
  const alt = GRUNDLAGE.replace(/(\n  input::placeholder, textarea::placeholder \{ color: )[^;]+;/, '$1var(--ink3);').replace(/\n  html\.dark-mode input::placeholder[^\n]*/, '');
  assert.ok(funde(alt).some((f) => f.includes('zu nah an der Wertfarbe')));
});

/* Nacht-Tinte #f0f3ee in allen drei Stilen (Entscheid 01.12.2026). Mit der alten Tinte #e9ede7 lag der Platzhalter nachts auf der Karte
   in salbei-glas bei 4,43:1 und in heute bei 4,36:1; die Probe prüfte damals nur dummy und blieb darum still. */
test('[Platzhalter·Rot-Beweis] die alte Nacht-Tinte #e9ede7 fällt in salbei-glas und heute durch', () => {
  const alt = BILDER.map(([id, css]) => [id, css.replace(/(html\.dark-mode \{[\s\S]*?--ink: )#f0f3ee;/, '$1#e9ede7;')]);
  const f = funde(GRUNDLAGE, alt);
  for (const id of ['salbei-glas', 'heute']) assert.ok(f.some((x) => x.startsWith(id + ' Nacht auf Karte: Platzhalter unter 4,5:1')), id);
});

test('[Platzhalter·Rot-Beweis] rgba wird gelesen, nicht als NaN durchgereicht', () => {
  assert.deepEqual(rgba('rgba(255,255,255,.07)'), [255, 255, 255, 0.07]);
  assert.throws(() => rgba('hsl(0 0% 100%)'), /Farbe lesbar/);
  /* Der alte Hex-Leser machte aus rgba NaN; NaN < 4,5 ist falsch, also blieb jeder Fund still. */
  assert.ok(!(NaN < 4.5) && !(1 < 2.5 * NaN));
});
