'use strict';
/* ══════════════════════════════════════════════════════════════════════════
   ig-befund-maskierung  ·  Nachtrag U2-ADR-045 (03.11.2026)
   _documentCheckHTML setzt den Befund der Strukturprüfung aus HTML-Bausteinen zusammen. Jeder Wert steht maskiert
   unmittelbar am Tag; fertige Bausteine werden nur angehängt, darum braucht die Funktion keinen Eintrag in der Grundlinie
   des Textknoten-Wächters (tools/textknoten-verkettung-grundlinie.json). Diese Probe hält am Verhalten fest, dass jeder
   Wert, der hineinfließt, durch escapeHTML geht, bevor er zwischen zwei Tags steht.

   Weg: eine Kopie des Kerns (KERN_HTML_PATH, wie in tests/load-kern.js vorgesehen), in der _documentCheckHTML das
   Prüfergebnis als vorgegebenen Wert nimmt. So erreicht jede Nutzlast jedes Feld — auch IG, Fassung und Pfad,
   die sonst aus dem Regelauszug kommen. Dazu ein Fall mit echtem Dokument: ein Verweis aus dem Dokument landet unter
   „Nicht geprüft“. Rot-Beweis: dieselbe Kopie ohne escapeHTML in _documentCheckHTML lässt ein ausführbares Element durch.
   ══════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const NUTZLASTEN = ['<img src=x onerror=1>', '"><script>alert(1)</script>'];

const ERLAUBTE_TAGS = new Set(['details', 'summary', 'span', 'p', 'ul', 'li', 'code', 'div', 'svg', 'path', 'circle', 'line',
  'polyline', 'polygon', 'rect', 'g']);

function verstoesse(html) {
  const raus = [];
  for (const m of html.matchAll(/<\/?([a-zA-Z][\w-]*)([^>]*)>/g)) {
    const [, tag, attr] = m;
    if (!ERLAUBTE_TAGS.has(tag.toLowerCase())) raus.push('Element <' + tag + '>');
    for (const a of attr.matchAll(/([^\s=/"']+)\s*=/g)) if (/^on/i.test(a[1]) || /^src$/i.test(a[1])) raus.push('Attribut ' + a[1] + ' an <' + tag + '>');
  }
  return raus;
}

function funktionsKoerper(kern, name) {
  const a = kern.indexOf('function ' + name + '(');
  assert.ok(a >= 0, name + ' fehlt im Kern');
  const e = kern.indexOf('\n}\n', a);
  return [a, e + 2];
}

// Kopie des Kerns: _documentCheckHTML nimmt das vorgegebene Ergebnis als Wert; ohneMaske streicht escapeHTML darin.
// Ein Dokument, das die Prüfung kennt; die Kopie setzt ihr Ergebnis ein.
const GEPRUEFT = fs.readFileSync(path.join(__dirname, '..', 'tools', 'vorfuehrung', 'patientin', 'laborbefund-hba1c.json'), 'utf8');
function kernKopie({ vorgegeben, ohneMaske }) {
  let kern = fs.readFileSync(KERN, 'utf8');
  const [a, e] = funktionsKoerper(kern, '_documentCheckHTML');
  let koerper = kern.slice(a, e);
  if (vorgegeben) {
    const alt = 'const b = c.result;';
    assert.ok(koerper.includes(alt), 'Vorbedingung: _documentCheckHTML holt den Befund so');
    koerper = koerper.replace(alt, 'for (const f of ' + JSON.stringify(vorgegeben.fehler).replace(/</g, '\\u003c') + ') c.rules[f.regel] = f.regel; const b = ' + JSON.stringify(vorgegeben).replace(/</g, '\\u003c') + ';');   // kein </script> im Kern
  }
  if (ohneMaske) koerper = koerper.split('escapeHTML(').join('(');
  kern = kern.slice(0, a) + koerper + kern.slice(e);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-befund-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, kern);
  return { datei, weg: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

// Gebacken wie das Standard-Produkt (backen), sonst fehlt der Textsatz; die Kopie liest load-kern über htmlPfad.
function befundHTML(datei, text) {
  return ladeKern({ htmlPfad: datei, backen: true }).V._igBefundHTML(text);
}

function befundMit(last) {
  const f = { pfad: 'Composition.' + last, regel: last };
  return { aussage: true, ig: 'ig' + last, version: '1' + last, ballot: false, profil: 'x', fehler: [f, { ...f, pfad: f.pfad + '2' }],
    hinweise: [f], ohneRegel: [last] };
}

test('[IG-Befund·Maskierung] keine Nutzlast in IG, Fassung, Pfad, Regel, Hinweis oder „Nicht geprüft“ wird zu Element oder Attribut', () => {
  for (const last of NUTZLASTEN) {
    const k = kernKopie({ vorgegeben: befundMit(last) });
    try {
      const h = befundHTML(k.datei, GEPRUEFT);
      assert.match(h, /data-check-result="abweichung"/, 'Vorbedingung: der Befund wird gezeigt');
      assert.deepEqual(verstoesse(h), [], last);
      assert.ok(h.includes('&lt;'), 'die Nutzlast steht maskiert als Text da');
    } finally { k.weg(); }
  }
});

test('[IG-Befund·Maskierung·Dokument] ein Verweis aus dem Dokument steht maskiert unter „Nicht geprüft“', () => {
  const k = kernKopie({});
  try {
    const lab = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'vorfuehrung', 'patientin', 'laborbefund-hba1c.json'), 'utf8'));
    const comp = lab.entry.find((e) => e.resource && e.resource.resourceType === 'Composition').resource;
    for (const last of NUTZLASTEN) {
      comp.subject = { reference: 'Patient/' + last };
      const h = befundHTML(k.datei, JSON.stringify(lab));
      assert.ok(h.includes('Patient/&lt;') || h.includes('Patient/&quot;'), 'Vorbedingung: der Verweis erscheint im Befund: ' + h.slice(0, 200));
      assert.deepEqual(verstoesse(h), [], last);
    }
  } finally { k.weg(); }
});

test('[IG-Befund·Maskierung·Rot-Beweis] ohne escapeHTML in _documentCheckHTML wird dieselbe Nutzlast zum Element', () => {
  const k = kernKopie({ vorgegeben: befundMit(NUTZLASTEN[0]), ohneMaske: true });
  try {
    const h = befundHTML(k.datei, GEPRUEFT);
    assert.ok(verstoesse(h).some((v) => v.startsWith('Element <img')), 'ohne Maske müsste <img> durchgehen');
  } finally { k.weg(); }
});
