'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* ════════════════════════════════════════════════════════════════════════
   Ein leerer Satz lässt sein Element weg (28.11.2026, Texte sachlich: zwei gestrichene Einführungen).
     · Einlass: ein genau leerer Satz der Oberfläche (strings:…) wird angenommen; nur Leerzeichen bleibt „kein Text“;
       eine Zusicherung oder ein Schutzsatz darf auch leer nie über ein Modul kommen.
     · Darstellung: textElement gibt bei leerem Satz nichts aus; renderUebergabeProtokoll zeigt dann keine Einführung.
     · Für jeden nicht leeren Satz ist die Ausgabe an JEDER umgestellten Stelle zeichengleich mit der Form davor
       ('<tag attrs>' + escapeHTML(satz) + '</tag>').
   Rot-Beweis: am Kopf cd536b85f (vor dem Bau) verwirft der Einlass "" (kein-text), es gibt textElement nicht, und die Übergabe-Seite
   trägt ein leeres <p class="sektor-intro"></p>.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const DE_MODUL = path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json');
const modul = (texte) => ({ modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1, texte });   // „de“ ist dem eingebauten Satz vorbehalten

test('[Text·leer·Einlass] ein leerer Satz der Oberfläche wird angenommen, nur Leerzeichen nicht', () => {
  const { V } = ladeKern();
  const r = V.textsatzModulPruefen(modul({ 'strings:uebergabeProtokollEinfuehrung.text': '', 'strings:anfragenEinfuehrung.text': '' }));
  assert.equal(r.gueltig, true, r.grund);
  assert.deepEqual(r.verworfene, []);
  assert.equal(r.texte['strings:uebergabeProtokollEinfuehrung.text'], '');
  const leerzeichen = V.textsatzModulPruefen(modul({ 'strings:anfragenEinfuehrung.text': '   ' }));
  assert.deepEqual(leerzeichen.verworfene.map((v) => v.grund), ['kein-text'], 'nur Leerzeichen ist kein gewollt leerer Satz');
});

test('[Text·leer·Einlass] eine Zusicherung oder ein Schutzsatz kommt auch leer nie über ein Modul', () => {
  const { V } = ladeKern();
  const zusicherung = (V.ZUSICHERUNGS_SCHLUESSEL_KERN || [])[0];
  const schutz = [...(V.SCHUTZ_SCHLUESSEL_KERN || [])][0];
  assert.ok(zusicherung && schutz, 'Testaufbau: je eine Zusicherungs- und Schutzkennung');
  for (const k of [zusicherung, schutz]) {
    const r = V.textsatzModulPruefen(modul({ [k]: '' }), { vertrauenswuerdig: true });
    assert.ok(r.verworfene.some((v) => v.kennung === k && v.grund === 'kein-text'), k + ': leer bleibt abgewiesen');
  }
});

test('[Text·leer·Darstellung] mit leerer Einführung zeigt die Übergabe-Seite kein Einführungs-Element', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'text-leer-'));
  try {
    const m = JSON.parse(fs.readFileSync(DE_MODUL, 'utf8'));
    assert.ok(typeof m.texte['strings:uebergabeProtokollEinfuehrung.text'] === 'string', 'Testaufbau: die Kennung steht im Modul');
    // Gegenprobe mit einem gesetzten Satz: Im Modul steht die Einführung seit „Texte sachlich“ leer.
    const mv = JSON.parse(JSON.stringify(m));
    mv.texte['strings:uebergabeProtokollEinfuehrung.text'] = 'Was Sie an wen gegeben haben.';
    const kopieVoll = path.join(tmp, 'voll', 'textsatz-de-modul.json');
    fs.mkdirSync(path.dirname(kopieVoll), { recursive: true });
    fs.writeFileSync(kopieVoll, JSON.stringify(mv));
    const voll = ladeKern({ textsatzDeModulPfad: kopieVoll });
    voll.V.renderUebergabeProtokoll();
    assert.match(voll.document.getElementById('content').innerHTML, /class="sektor-intro"/, 'Gegenprobe: mit Satz steht die Einführung da');
    m.texte['strings:uebergabeProtokollEinfuehrung.text'] = '';
    m.texte['strings:anfragenEinfuehrung.text'] = '';   // die Seite zeigt auch den Anfragen-Ort mit seiner Einführung
    const kopie = path.join(tmp, 'textsatz-de-modul.json');
    fs.writeFileSync(kopie, JSON.stringify(m));
    const k = ladeKern({ textsatzDeModulPfad: kopie });
    assert.equal(k.V.STRINGS.uebergabeProtokollEinfuehrung, '', 'der leere Satz kommt als leerer Satz an');
    assert.equal(k.V.STRINGS.anfragenEinfuehrung, '');
    k.V.renderUebergabeProtokoll();
    const html = k.document.getElementById('content').innerHTML;
    assert.doesNotMatch(html, /class="sektor-intro"/, 'kein Einführungs-Element');
    assert.doesNotMatch(html, /<p[^>]*><\/p>/, 'kein leerer Absatz');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('[Text·leer·gleich] für jeden nicht leeren Satz gibt jede umgestellte Stelle dieselbe Ausgabe wie die Form davor', () => {
  const { V } = ladeKern();
  const aufrufe = [...KERN.matchAll(/textElement\('(p|div|span|h[1-6])', '([^']*)', STRINGS\.([A-Za-z]+)\)/g)];
  assert.ok(aufrufe.length >= 118, 'Testaufbau: die umgestellten Stellen werden gefunden (' + aufrufe.length + ')');
  for (const [, tag, attrs, schluessel] of aufrufe) {
    const satz = V.STRINGS[schluessel];
    if (satz === '') continue;   // ein leer gesetzter Satz entfällt (eigene Probe oben)
    const vorher = '<' + tag + (attrs ? ' ' + attrs : '') + '>' + V.escapeHTML(satz) + '</' + tag + '>';
    assert.equal(V.textElement(tag, attrs, satz), vorher, tag + ' ' + attrs + ' ' + schluessel);
  }
  // auch Sonderzeichen und ein fehlender Satz (undefined) bleiben wie vorher
  for (const s of ['A & B <c> "d" \'e\'', undefined, null, ' ']) {
    assert.equal(V.textElement('p', 'class="einst-hint"', s), '<p class="einst-hint">' + V.escapeHTML(s) + '</p>');
  }
  assert.equal(V.textElement('p', 'class="einst-hint"', ''), '', 'nur der genau leere Satz entfällt');
  // Diese Stellen sucht ein anderer Wächter wörtlich in der Quelle; sie behalten die alte Form (keiner der Sätze wird leer gesetzt).
  const WOERTLICH_BEWACHT = [
    'STRINGS.fussPruefsummeOrt',          // kein-selbst-hash-versprechen, ueber-und-hinweise-erreichbar (Rot-Beweis)
    'STRINGS.angehoerigenUngeprueft',     // vertrauen-nie-aus-selbstauskunft
    'STRINGS.krisenvorsorgeBedarfQuelle', // feld-hinweis-verknuepft (Ausnahme der Klasse feld-hint)
    'STRINGS.eudiwNichtSigniert',         // vertrauen-nie-aus-selbstauskunft
    'STRINGS.einstAnbieter',              // herkunftsort-invariante (der Herkunftsort liest nur inline)
    'STRINGS.anlassEigeneAngabenSatz',    // sperrschirm-und-dialog-texte-maskiert (Erledigen-Seite)
    'STRINGS.erledigenEinleitung',        // sperrschirm-und-dialog-texte-maskiert (Erledigen-Seite)
    'STRINGS.ueberLizenzVolltext',        // textknoten-verkettung (fremdquellen)
    'STRINGS.ueberHaftungSaetze',         // textknoten-verkettung (_ueberHinweiseAbschnitteHTML)
  ];
  const uebrig = (KERN.match(/'<(p|div|span|h[1-6])(?: class="[^"]*")?>' \+ (?:escapeHTML|esc)\(STRINGS\.[A-Za-z]+\) \+ '<\/\1>'/g) || [])
    .filter((z) => !WOERTLICH_BEWACHT.some((w) => z.includes(w + ')')));
  assert.deepEqual(uebrig, [], 'keine Stelle der alten Form ist übrig, außer den wörtlich bewachten');
});
