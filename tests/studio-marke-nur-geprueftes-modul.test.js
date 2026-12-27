'use strict';
/* K-S2, Bedingungen Krypto 19.12.2026 zum Branding-Schema (adressenJeSprache, logoSvg):
   (1) Die Wege anfrageZiel und anfrageAblage lenkt nur ein geprüftes Modul. Im Studio ist das allein ein Modul ab Werk
       (abWerkModule('branding')); ein anderes, unsigniertes Modul lässt den Weg bei ab Werk.
   (2) Angezeigt wird logoSvg nur über die Prüfstelle _bildmarkeSvgGeprueft(svg, herkunft). Außer ihr und dem Schema liest
       keine Stelle des Kerns logoSvg; im Studio liest die Anzeige nur den geprüften Wert der Marken-Stelle (STUDIO_MARKE).
   Die Module sind erfunden; der Kern-Wagen läuft ohne die Moduldateien. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');

const REPO = path.join(__dirname, '..');
const STUDIO = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');

const AB_WERK_ZIEL = 'https://ab-werk.example/anfrage';
const FREMD_ZIEL = 'https://fremd.example/anfrage';
function modul(ziel, ablage) {
  return { modulTyp: 'branding', moduleVersion: 1, name: 'Probe', domain: 'probe.example',
    adressenJeSprache: { anfrageZiel: { de: ziel, en: ziel }, anfrageAblage: { de: ablage, en: ablage } } };
}
const AB_WERK = modul(AB_WERK_ZIEL, 'https://ab-werk.example/ablage');
const FREMD = modul(FREMD_ZIEL, 'https://fremd.example/ablage');

function wege(g) {
  return [g.sandbox.markeAdresse('anfrageZiel'), g.sandbox.markeAdresse('anfrageAblage')];
}

test('(1) ein unsigniertes Modul mit fremdem anfrageZiel lässt den Weg bei ab Werk', () => {
  const g = ladeGenerator({ abWerk: { branding: [AB_WERK] } });
  assert.deepEqual(wege(g), [AB_WERK_ZIEL, 'https://ab-werk.example/ablage'], 'ab Werk gilt');
  g.sandbox.studioMarkeSetzen([FREMD]);
  assert.deepEqual(wege(g), [AB_WERK_ZIEL, 'https://ab-werk.example/ablage'], 'fremdes Modul lenkt nicht um');
  g.sandbox.studioMarkeSetzen([FREMD, AB_WERK]);
  assert.deepEqual(wege(g), [AB_WERK_ZIEL, 'https://ab-werk.example/ablage'], 'auch nicht vor dem Modul ab Werk');
});

test('(1) ohne Modul ab Werk lenkt ein unsigniertes Modul nichts: kein Weg', () => {
  const g = ladeGenerator({ abWerk: { branding: [] } });
  g.sandbox.studioMarkeSetzen([FREMD]);
  assert.equal(g.sandbox.markeAdresseOderNull('anfrageZiel'), null);
  assert.equal(g.sandbox.markeAdresse('anfrageZiel'), '#');
});

test('(1) Rot-Beweis: ohne die Prüfung auf ab Werk lenkt das fremde Modul den Weg um', () => {
  const anker = /  const abWerk = studioModule\('branding'\);\n  const geprueft = [^\n]*\n  const module = geprueft\.length \? geprueft : abWerk;\n/;
  assert.match(STUDIO, anker, 'Prüfung in studioMarkeSetzen nicht gefunden');
  const kaputt = STUDIO.replace(anker, '  const module = Array.isArray(liste) ? liste : [];\n');
  const g = ladeGenerator({ html: kaputt, abWerk: { branding: [AB_WERK] } });
  g.sandbox.studioMarkeSetzen([FREMD]);
  assert.equal(g.sandbox.markeAdresse('anfrageZiel'), FREMD_ZIEL, 'die Probe erkennt die fehlende Prüfung');
});

/* (2) Leser von logoSvg. Kommentare zählen nicht; erlaubt sind das Schema und die eine Prüfstelle. */
function ohneBlockKommentare(text) { return text.replace(/\/\*[\s\S]*?\*\//g, (k) => k.replace(/[^\n]/g, ' ')); }
function bereich(text, auf, zu) {
  const a = text.indexOf(auf);
  if (a < 0) return null;
  const e = text.indexOf(zu, a);
  return [a, e < 0 ? text.length : e + zu.length];
}
function fremdeLeser(html, erlaubt) {
  const text = ohneBlockKommentare(html);
  // Die Bereiche werden im Original gesucht (die Marken stehen in Kommentaren); das Ausblenden ändert keine Stelle.
  const raeume = erlaubt.bereiche.map(([auf, zu]) => bereich(html, auf, zu)).filter(Boolean);
  const funde = [];
  for (const m of text.matchAll(/logoSvg/g)) {
    if (raeume.some(([a, e]) => m.index >= a && m.index < e)) continue;
    const zeile = text.slice(text.lastIndexOf('\n', m.index) + 1, text.indexOf('\n', m.index)).trim();
    if (erlaubt.zeilen.some((r) => r.test(zeile))) continue;
    funde.push(zeile.slice(0, 160));
  }
  return funde;
}
const KERN_ERLAUBT = {
  bereiche: [['\nfunction brandingModulPruefen(', '\n}\n']],
  zeilen: [/^const BRANDING_MODUL_SCHLUESSEL = Object\.freeze\(/],
};
const STUDIO_ERLAUBT = {
  bereiche: [['/* EINLASS-REGELN:BEGIN', '/* EINLASS-REGELN:END */'], ['\nfunction _bildmarkeSvgGeprueft(', '\n}\n']],
  zeilen: [
    /^const BRANDING_MODUL_SCHLUESSEL = Object\.freeze\(/,
    /^const _STUDIO_MARKE_LEER = Object\.freeze\(\{.*logoSvg: null \}\);$/,
    /^logoSvg: b\.logoSvg \? _bildmarkeSvgGeprueft\(b\.logoSvg, m\) : null \}\);$/,
    /^const svg = STUDIO_MARKE\.logoSvg;$/,
  ],
};

test('(2) im Kern liest außer dem Schema keine Stelle logoSvg', () => {
  assert.deepEqual(fremdeLeser(KERN, KERN_ERLAUBT), []);
});

test('(2) im Studio liest außer Schema und Prüfstelle keine Stelle logoSvg; die Marken-Stelle setzt nur studioMarkeSetzen', () => {
  assert.deepEqual(fremdeLeser(STUDIO, STUDIO_ERLAUBT), []);
  const setzer = [...ohneBlockKommentare(STUDIO).matchAll(/\bSTUDIO_MARKE = /g)].length;
  assert.equal(setzer, 3, 'STUDIO_MARKE wird nur in der Deklaration und in studioMarkeSetzen gesetzt');
});

test('(2) Rot-Beweis: ein Leser an der Prüfstelle vorbei fällt auf (Kern und Studio)', () => {
  const kern = KERN.replace('\nconst MARKEN_ADRESS_NAMEN_JE_SPRACHE', '\nconst _vorbei = (m) => m.logoSvg;\nconst MARKEN_ADRESS_NAMEN_JE_SPRACHE');
  assert.equal(fremdeLeser(kern, KERN_ERLAUBT).length, 1);
  const studio = STUDIO.replace('function markeAnzeigen(doc) {', 'function markeAnzeigen(doc) {\n  const roh = STUDIO_MARKE.modul && STUDIO_MARKE.modul.logoSvg;');
  assert.equal(fremdeLeser(studio, STUDIO_ERLAUBT).length, 1);
});

/* Die Quelldateien (crypto/, formats/, checks/, transfers/, outputs/, migrations/): Sie kommen erst beim Bau in die Anwendung, der Kern oben zeigt sie nicht. */
test('[Studio-Marke·Quelldateien] keine Quelldatei liest logoSvg, mit Rot-Beweis', () => {
  const { sourceFindings, textsWithPlanted } = require('./helfer/source-functions.js');
  const muster = /logoSvg/;
  assert.deepEqual(sourceFindings(muster), []);
  const gepflanzt = sourceFindings(muster, { texts: textsWithPlanted('outputs/contact-card.js', 'const roh = modul.logoSvg;') });
  assert.equal(gepflanzt.length, 1, gepflanzt.join('\n'));
  assert.ok(gepflanzt[0].startsWith('outputs/contact-card.js:'));
});
