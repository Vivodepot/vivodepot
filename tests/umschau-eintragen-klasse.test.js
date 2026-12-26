'use strict';
/* umschau-eintragen-klasse.test.js — keine Eintrage-Stelle schweigt in der Umschau (06.10.2026)
   Am Modul-Text des Kerns: der Feldwert wird in der Umschau eine Schaltfläche zu „Depot anlegen“, und der Delegat führt
   in umschauEinrichten. Das Verhalten im Browser hält tests/e2e/umschau-eintragen-fuehrt-zum-einrichten.spec.js.
   (Der Grundlinien-Wächter über Modus.darfBearbeiten() entfiel am 08.12.2026 mit dem Abbau der Ordnungslisten.) */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');

test('[Umschau] der Feldwert ist in der Umschau eine Schaltfläche, der Delegat führt zu umschauEinrichten', () => {
  // Im erfundenen Beispiel nicht: es ist schreibgeschützt, der eine Weg ist der Hauptknopf im Streifen (tests/umsehen-beispiel-gefuellt.test.js).
  assert.match(KERN, /else if \(imVorschau\(\) && !imVorfuehrung\(\) && !imBeispiel\(\) && feld\.nurAnzeige !== true\) \{[\s\S]{0,1000}data-umschau-eintragen="1"/);
  assert.match(KERN, /closest\('\[data-umschau-eintragen\]'\)[\s\S]{0,200}umschauEinrichten\(/);
  assert.match(KERN, /function umschauEinrichten\(sektorId, feldId\) \{[\s\S]{0,200}flowDepotAnlegen\(/);
});

test('[Einstieg] „Depot anlegen“ steht auf der Startseite und liest seinen Text über vorDepotText; „Erst umsehen“ bleibt der Umschau-Eingang', () => {
  assert.match(KERN, /id="w-anlegen">' \+ svgIcon\(ICONS\.shield, 'iconText'\) \+ ' ' \+ escapeHTML\(vorDepotText\('welcomeDepotAnlegen'\)\)/);
  assert.match(KERN, /id="w-anfangen">' \+ escapeHTML\(vorDepotText\('welcomeHierAnfangen'\)\)/);
  assert.match(KERN, /verdrahteEintritt\('w-anlegen', \(\) => \{ flowVorschauBetreten\(\); flowDepotAnlegen\(\); \}\)/);
  // Rot-Beweis: ohne den vorDepotText-Aufruf griffe die Probe nicht — der Eintrag in der tote-strings-Liste deckte dann einen toten Schlüssel.
  const ohne = KERN.replace("vorDepotText('welcomeDepotAnlegen')", "'Depot anlegen'");
  assert.doesNotMatch(ohne, /vorDepotText\('welcomeDepotAnlegen'\)/);
});

/* Die Startseite setzt „Depot anlegen“ und „Erst umsehen“ über innerHTML. Beide Texte kommen aus dem Textsatz bzw. einem
   Sprachmodul; sie gehen escaped hinein. Probe: eine Kern-Kopie, deren vorDepotText für beide Kennungen HTML liefert (steht
   für jede Textquelle, auch ein fremdes Sprachmodul). Rot-Beweis: dieselbe Kopie ohne escapeHTML. */
const NUTZLAST = '<img src=x onerror=alert(7)>';
const KERN_TEXT = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
function kernMitNutzlast(ohneEscape) {
  const kopf = 'function vorDepotText(schluessel) {\n';
  assert.equal(KERN_TEXT.split(kopf).length, 2, 'Voraussetzung: vorDepotText steht genau einmal im Kern');
  let k = KERN_TEXT.replace(kopf, kopf + "  if (schluessel === 'welcomeDepotAnlegen' || schluessel === 'welcomeHierAnfangen') return " + JSON.stringify(NUTZLAST) + ';\n');
  if (ohneEscape) {
    for (const s of ['welcomeDepotAnlegen', 'welcomeHierAnfangen']) {
      const mit = "escapeHTML(vorDepotText('" + s + "'))";
      assert.ok(k.includes(mit), 'Voraussetzung: ' + s + ' geht über escapeHTML');
      k = k.replace(mit, "vorDepotText('" + s + "')");
    }
  }
  return k;
}
function startseite(kernText) {
  const os = require('node:os');
  const { ladeKern } = require('./load-kern.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'einstieg-escape-'));
  try {
    const p = path.join(dir, 'kern.html');
    fs.writeFileSync(p, kernText);
    const k = ladeKern({ htmlPfad: p });
    let geschrieben = '';
    const orig = k.document.getElementById.bind(k.document);
    k.document.getElementById = (id) => {
      const el = orig(id);
      if (id !== 'overlay-inhalt' || !el) return el;
      return new Proxy(el, {
        set(t, key, v) { if (key === 'innerHTML') geschrieben = String(v); t[key] = v; return true; },
        get(t, key) { const v = t[key]; return typeof v === 'function' ? v.bind(t) : v; },
      });
    };
    try { k.V.renderWelcome(); } catch { /* Verdrahtung am Stub-DOM ist hier nicht Gegenstand */ }
    return geschrieben;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Einstieg·Escape] HTML in welcomeDepotAnlegen/welcomeHierAnfangen landet als Text, nicht als Markup', () => {
  const html = startseite(kernMitNutzlast(false));
  assert.ok(html.includes('id="w-anlegen"') && html.includes('id="w-anfangen"'), 'Voraussetzung: die Startseite wurde gerendert');
  assert.equal(html.includes('<img src=x'), false, 'die Nutzlast steht unescaped im Markup');
  assert.equal((html.match(/&lt;img src=x/g) || []).length, 2, 'beide Texte erscheinen escaped');
});

test('[Einstieg·Escape·Rot-Beweis] ohne escapeHTML stünde die Nutzlast roh im Markup', () => {
  assert.equal((startseite(kernMitNutzlast(true)).match(/<img src=x/g) || []).length, 2, 'ohne Escape muss die Probe rot werden');
});
