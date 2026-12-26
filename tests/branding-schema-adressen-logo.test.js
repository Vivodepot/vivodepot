'use strict';
/* K-S2a (19.12.2026, Schema abgenommen von Krypto): das Branding-Schema des Kerns kennt `adressenJeSprache` und `logoSvg`.
   Geprüft wird das Schema allein, ohne Moduldateien:
   · adressenJeSprache: ganz oder gar nicht, nur https, keine Zugangsdaten, nur Sprachkennungen, nur bekannte Namen;
   · logoSvg: nur die Form (Zeichenkette, Wurzel <svg), Grenze in UTF-8-Bytes, nicht in Zeichen;
   · Bedingung (1) von Krypto: außer dem Schema liest keine Kern-Stelle adressenJeSprache (und damit anfrageZiel oder anfrageAblage
     daraus). Kommt später ein Leser dazu, nimmt er die Wege nur aus einem geprüften Modul, nach dem Muster von _ablageAngabe:
     `_vorDepotGleich(m) || modulBelegGeprueft(m)`; sonst gilt ab Werk. Mit dem Leser kommt seine Probe mit Rot-Beweis in diese Datei. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const KERN_PFAD = path.join(REPO, 'vivodepot.html');
const KERN = fs.readFileSync(KERN_PFAD, 'utf8');
const { V } = ladeKern();

const ADRESSEN = { impressum: { de: 'https://probe.example/impressum', en: 'https://probe.example/imprint' },
  anfrageZiel: { de: 'https://probe.example/anfrage' } };
const BASIS = { modulTyp: 'branding', moduleVersion: 1, name: 'Probe', domain: 'probe.example' };
const pruefe = (extra, v = V) => v.brandingModulPruefen({ ...BASIS, ...extra });
const verworfen = (r) => r.verworfene.map((x) => x.schluessel + ':' + x.grund);

test('Schema: die Schlüssel stehen in BRANDING_MODUL_SCHLUESSEL, ein gültiges Feld kommt durch', () => {
  assert.match(KERN, /const BRANDING_MODUL_SCHLUESSEL = Object\.freeze\(\[[^\]]*'logoSvg', 'adressenJeSprache'/);
  const r = pruefe({ adressenJeSprache: ADRESSEN, logoSvg: '<svg viewBox="0 0 1 1"></svg>' });
  assert.equal(r.gueltig, true);
  assert.deepEqual(verworfen(r), []);
  assert.deepEqual(JSON.parse(JSON.stringify(r.branding.adressenJeSprache)), ADRESSEN);
  assert.equal(r.branding.logoSvg, '<svg viewBox="0 0 1 1"></svg>');
});

test('adressenJeSprache: ganz oder gar nicht — eine falsche Adresse verwirft das ganze Feld', () => {
  const falsche = {
    'http': 'http://probe.example/impressum',
    'zugangsdaten': 'https://nutzer:pw@probe.example/',
    'nur-nutzer': 'https://nutzer@probe.example/',
    'javascript': 'javascript:alert(1)',
    'zu-lang': 'https://' + 'a'.repeat(300) + '.example/',
    'keine-zeichenkette': 42,
  };
  for (const [fall, falsch] of Object.entries(falsche)) {
    const r = pruefe({ adressenJeSprache: { ...ADRESSEN, impressum: { de: falsch, en: ADRESSEN.impressum.en } } });
    assert.equal(r.branding ? r.branding.adressenJeSprache : null, null, fall);
    assert.deepEqual(verworfen(r), ['adressenJeSprache:ungueltige-adressen'], fall);
  }
});

test('adressenJeSprache: nur Sprachkennungen und nur bekannte Namen', () => {
  for (const sp of ['DE', 'deutsch', 'd', '', 'de_DE', '__proto__']) {
    const r = pruefe({ adressenJeSprache: { impressum: { [sp]: 'https://probe.example/i' } } });
    assert.equal(r.branding ? r.branding.adressenJeSprache : null, null, 'Sprache ' + JSON.stringify(sp));
  }
  for (const sp of ['de', 'en', 'pt-BR', 'gsw']) {
    assert.ok(pruefe({ adressenJeSprache: { impressum: { [sp]: 'https://probe.example/i' } } }).branding.adressenJeSprache, sp);
  }
  assert.equal(pruefe({ adressenJeSprache: { irgendwas: { de: 'https://probe.example/' } } }).branding?.adressenJeSprache ?? null, null);
  assert.equal(pruefe({ adressenJeSprache: { impressum: {} } }).branding?.adressenJeSprache ?? null, null, 'leere Sprachliste');
  assert.equal(pruefe({ adressenJeSprache: [] }).branding?.adressenJeSprache ?? null, null, 'Liste statt Objekt');
});

test('logoSvg: nur die Form, sonst nur das Feld verworfen', () => {
  for (const falsch of ['<html></html>', ' <svg></svg>', 'svg', 7, { svg: 1 }]) {
    const r = pruefe({ logoSvg: falsch, adressenJeSprache: ADRESSEN });
    assert.equal(r.branding.logoSvg, null, String(falsch));
    assert.deepEqual(verworfen(r), ['logoSvg:ungueltiges-svg'], String(falsch));
    assert.ok(r.branding.adressenJeSprache, 'das übrige Modul bleibt');
  }
});

/* Grenze 64 KiB in UTF-8-Bytes: „ä“ ist ein Zeichen, aber zwei Bytes. */
const SVG_ZEICHEN_KLEIN_BYTES_GROSS = '<svg>' + 'ä'.repeat(33000) + '</svg>';
const SVG_AN_DER_GRENZE = '<svg>' + 'a'.repeat(64 * 1024 - 11) + '</svg>';

test('logoSvg: die Grenze zählt UTF-8-Bytes, nicht Zeichen', () => {
  assert.ok(SVG_ZEICHEN_KLEIN_BYTES_GROSS.length < 64 * 1024);
  assert.equal(pruefe({ logoSvg: SVG_ZEICHEN_KLEIN_BYTES_GROSS }).branding.logoSvg, null, 'über 64 KiB in Bytes');
  assert.equal(Buffer.byteLength(SVG_AN_DER_GRENZE), 64 * 1024);
  assert.equal(pruefe({ logoSvg: SVG_AN_DER_GRENZE }).branding.logoSvg, SVG_AN_DER_GRENZE, 'genau an der Grenze');
  assert.equal(pruefe({ logoSvg: SVG_AN_DER_GRENZE.replace('<svg>', '<svg> ') }).branding.logoSvg, null, 'ein Byte darüber');
});

test('logoSvg · Rot-Beweis: mit .length statt Bytes käme das zu große SVG durch', (t) => {
  const anker = 'new TextEncoder().encode(roh).length <= _BRANDING_LOGO_SVG_MAX_BYTES';
  assert.equal(KERN.split(anker).length, 2, 'Byte-Messung in _brandingLogoSvgForm');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'ks2a-'));
  t.after(() => fs.rmSync(ordner, { recursive: true, force: true }));
  const pfad = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(pfad, KERN.replace(anker, 'roh.length <= _BRANDING_LOGO_SVG_MAX_BYTES'));
  const { V: kaputt } = ladeKern({ htmlPfad: pfad });
  assert.equal(pruefe({ logoSvg: SVG_ZEICHEN_KLEIN_BYTES_GROSS }, kaputt).branding.logoSvg, SVG_ZEICHEN_KLEIN_BYTES_GROSS);
});

/* Bedingung (1): Leser von adressenJeSprache im Kern. Kommentare zählen nicht; erlaubt ist allein das Schema. */
function ohneBlockKommentare(text) { return text.replace(/\/\*[\s\S]*?\*\//g, (k) => k.replace(/[^\n]/g, ' ')); }
function bereich(text, auf, zu) {
  const a = text.indexOf(auf);
  if (a < 0) return null;
  const e = text.indexOf(zu, a + auf.length);
  return [a, e < 0 ? text.length : e + zu.length];
}
const SCHEMA_BEREICHE = [
  ['\nconst BRANDING_MODUL_SCHLUESSEL = ', '\n'],
  ['\nfunction _brandingAdresseJeSpracheGeprueft(', '\n}\n'],
  ['\nfunction brandingModulPruefen(', '\n}\n'],
];
function fremdeLeser(html) {
  const text = ohneBlockKommentare(html);
  const raeume = SCHEMA_BEREICHE.map(([auf, zu]) => bereich(html, auf, zu));
  assert.ok(raeume.every(Boolean), 'Schema-Stellen gefunden');
  const funde = [];
  for (const m of text.matchAll(/adressenJeSprache|MARKEN_ADRESS_NAMEN_JE_SPRACHE/g)) {
    if (raeume.some(([a, e]) => m.index >= a && m.index < e)) continue;
    funde.push(text.slice(text.lastIndexOf('\n', m.index) + 1, text.indexOf('\n', m.index)).trim().slice(0, 160));
  }
  return funde;
}

test('Bedingung (1): außer dem Schema liest keine Kern-Stelle adressenJeSprache', () => {
  // Erlaubt außerhalb der Bereiche: die Deklaration der Namensliste selbst.
  const funde = fremdeLeser(KERN).filter((z) => !/^const MARKEN_ADRESS_NAMEN_JE_SPRACHE = Object\.freeze\(\[/.test(z));
  assert.deepEqual(funde, [], 'ein neuer Leser nimmt die Wege nur aus einem geprüften Modul (_vorDepotGleich(m) || modulBelegGeprueft(m)) und bringt seine Probe mit');
});

test('Bedingung (1) · Rot-Beweis: ein Leser außerhalb des Schemas fällt auf', () => {
  const kaputt = KERN.replace('\nfunction brandingModulPruefen(',
    '\nfunction _anfrageZielVorbei(m) { return m.adressenJeSprache && m.adressenJeSprache.anfrageZiel; }\nfunction brandingModulPruefen(');
  const funde = fremdeLeser(kaputt).filter((z) => !/^const MARKEN_ADRESS_NAMEN_JE_SPRACHE = /.test(z));
  assert.equal(funde.length, 2);
});
