'use strict';
/* Sperre des Kerns (19.12. und 22.12.2026: „alles raus … und draußen bleibt“): Gestaltung, Sprache, Rechtsraum, Inhalte, Formate und
   Modul-Listen im Kern werden nur weniger, Ziel 0. Jede Fundstelle hat einen Fingerabdruck; ein Tausch bei gleicher Zahl ist rot. Sinkt
   eine Zahl, wird die Grundlinie im selben Commit geschrieben (node tools/kern-inventur.js --grundlinie-schreiben).
   Zwei Prüfungen, je mit Rot-Beweis und Gegenprobe: gegen die Grundlinie und zwei Stände gegeneinander (--gegen, ohne Grundlinie).
   Werkzeug: tools/kern-inventur.js. Die Fixtures sind erfunden und zeigen nur die Mechanik. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const KI = require('../tools/kern-inventur.js');

const REPO = path.join(__dirname, '..');
const WERKZEUG = path.join(REPO, 'tools', 'kern-inventur.js');
// Jede Probe läuft auch allein (der Selbsttest der Wächter fährt sie nach Namen): die Bereiche des Repos gelten von Anfang an.
KI.bereicheSetzen(fs.readFileSync(path.join(REPO, 'bereiche', 'bereiche.json'), 'utf8'));
const grundlinie = JSON.parse(fs.readFileSync(path.join(REPO, KI.GRUNDLINIE_REL), 'utf8'));

test('[Kern-Sperre] Kern gegen Grundlinie: nichts Neues, nichts getauscht, keine ungesenkte Zahl', () => {
  const fehler = KI.pruefen(KI.zusammenfassen(KI.messen(REPO)), grundlinie);
  assert.deepEqual(fehler, [], 'Kern-Sperre rot:\n  - ' + fehler.join('\n  - '));
});

test('[Kern-Sperre] Grundlinie: Marke, alle Klassen, Summen stimmen, Ziel 0', () => {
  assert.equal(grundlinie.ziel, 0);
  assert.equal(grundlinie.sperre, KI.SPERRE);
  assert.deepEqual(Object.keys(grundlinie.deckel), [...KI.KLASSEN]);
  assert.deepEqual(grundlinie.summe, KI.summen(grundlinie.deckel));
});

/* ── Mechanik an erfundenen Fixtures ─────────────────────────────────────── */
const LANG = 'const DATEN_LANG = {"a":"' + 'x'.repeat(6000) + '"};';
const FIXTURE = [
  '<!DOCTYPE html>',
  '<html><head>',
  '<style>',
  '.karte { border-radius: 9px; color: var(--ink); }',
  '/* .alt { border-radius: 3px; } */',
  '</style>',
  '</head><body>',
  '<script>',
  'const FARBEN = Object.freeze({ a: "x" });',
  '/* GEBACKEN-KERN:BEGIN */',
  'const GEBACKEN = [',
  '"sha256:aa",',
  '"sha256:bb",',
  '];',
  '/* GEBACKEN-KERN:END */',
  '/* ERZEUGT:BEGIN */',
  'const ERZEUGT = null;',
  '/* ERZEUGT:END */',
  LANG,
  'function eins() {',
  '  el.textContent = "Bitte wählen Sie eine Datei aus";',
  '}',
  'function zwei() { return 1; }',
  '</script>',
  '</body></html>',
].join('\n');
const DATEI = 'vivodepot.html';
const ist = (text, datei = DATEI) => KI.zusammenfassen(KI.messenText(text, datei));
const BASIS = KI.grundlinieAus(ist(FIXTURE));
const mit = (alt, neu) => { assert.ok(FIXTURE.includes(alt), alt); return FIXTURE.replace(alt, neu); };
const vor = (zeile) => mit('function zwei()', zeile + '\nfunction zwei()');
const rot = (text) => KI.pruefen(ist(text), BASIS);

test('[Kern-Sperre·Gegenprobe] Basis grün; Kommentar, leere Region und Leerraum zählen nicht', () => {
  assert.deepEqual(rot(FIXTURE), []);
  assert.deepEqual(rot(mit('/* .alt { border-radius: 3px; } */', '/* .alt { border-radius: 7px; } */')), []);
  for (const leer of ['[]', '{}', 'Object.freeze([])', "''"]) assert.deepEqual(rot(mit('const ERZEUGT = null;', 'const ERZEUGT = ' + leer + ';')), [], leer);
  assert.deepEqual(rot(mit('  el.textContent', '      el.textContent')), []);
});

test('[Kern-Sperre·Rot-Beweis] Tausch: eine Fundstelle weg, eine andere in derselben Gruppe dazu, Zahl gleich', () => {
  const f = rot(mit('border-radius: 9px; color: var(--ink);', 'color: #ff0000;'));
  assert.equal(f.length, 1, f.join('\n'));
  assert.match(f[0], /^gestaltung · vivodepot\.html: geänderter oder getauschter Treffer in „<style>“/);
  assert.match(rot(mit('Bitte wählen Sie eine Datei aus', 'Bitte öffnen Sie jetzt eine Datei')).join('\n'), /^sprache · .*getauschter Treffer/);
  assert.match(rot(mit('"sha256:aa"', '"sha256:cc"')).join('\n'), /^modul-listen · .*getauschter Treffer/);
});

test('[Kern-Sperre·Gegenprobe] eine verschobene, unveränderte Zeile bleibt grün, auch in einer anderen Funktion derselben Datei', () => {
  const satz = '  el.textContent = "Bitte wählen Sie eine Datei aus";\n';
  const verschoben = FIXTURE.replace(satz, '').replace('function zwei() { return 1; }', 'function zwei() {\n' + satz + '  return 1;\n}');
  assert.notDeepEqual(ist(verschoben), ist(FIXTURE), 'Vorbedingung: die Gruppe hat gewechselt');
  assert.deepEqual(rot(verschoben), []);
  assert.deepEqual(rot(mit('<!DOCTYPE html>', '<!DOCTYPE html>\n\n\n')), []);
});

test('[Kern-Sperre·Gegenprobe] eine Korrektur neben dem Inhalt bleibt grün: Selektor, Bedingung, Aufruf, Variable im Text, Kommentar', () => {
  const zeile = (z) => mit('  el.textContent = "Bitte wählen Sie eine Datei aus";', z);
  const vorher = zeile("  if (a) el.innerHTML = '<b class=\"x\">Bitte wählen Sie ' + n + '</b>'; throw new Error(`Datei ${name} ist nicht lesbar`); if (bereich === 'health') f(1);");
  const basis = KI.grundlinieAus(ist(vorher));
  for (const [alt, neu] of [['if (a) ', 'if (a && geprueft(a)) '], ['el.innerHTML = ', 'sicherSetzen(el, '], ['class=\"x\"', 'class=\"y\"'], ['${name}', '${sicher(name)}'], ['f(1)', 'g(2)'], ['.karte {', '.karte.neu {']]) {
    assert.ok(vorher.includes(alt), alt);
    assert.deepEqual(KI.pruefen(ist(vorher.replace(alt, neu)), basis), [], alt + ' → ' + neu);
  }
});

test('[Kern-Sperre·Rot-Beweis] in derselben Zeile wird jeder andere Inhalt rot, auch ein zweiter neben einem vorhandenen', () => {
  const zeile = '  el.textContent = "Bitte wählen Sie eine Datei aus";';
  for (const [neu, k] of [
    [zeile.replace('eine Datei', 'einen Ordner'), 'sprache'],
    [zeile + ' el.title = "Bitte legen Sie eine Kopie an";', 'sprache'],
    [zeile + " el.style.color = '#ff0000';", 'gestaltung'],
    [zeile + " if (bereich === 'health') f();", 'inhalte'],
    [zeile + ' // x\n' + zeile, 'sprache'],
  ]) assert.ok(rot(mit(zeile, neu)).some((x) => x.startsWith(k + ' · ')), neu);
  const zwei = KI.grundlinieAus(ist(vor("f('Personalausweis', 'health', 'http://loinc.org/a');")));
  for (const [alt, neu, k] of [['Personalausweis', 'Reisepass', 'rechtsraum'], ["'health'", "'finance'", 'inhalte'], ['loinc.org/a', 'loinc.org/b', 'formate']]) {
    assert.match(KI.pruefen(ist(vor("f('Personalausweis', 'health', 'http://loinc.org/a');".replace(alt, neu))), zwei).join('\n'), new RegExp('^' + k + ' · .*getauschter Treffer', 'm'), neu);
  }
});

test('[Kern-Sperre·Rot-Beweis] ein zusätzliches Vorkommen desselben Inhalts ist rot, an der Grundlinie und im Vergleich zweier Stände', () => {
  const doppelt = [mit('.karte { ', '.neu { border-radius: 9px; }\n.karte { '), vor('g.textContent = "Bitte wählen Sie eine Datei aus";')];
  assert.match(rot(doppelt[0]).join('\n'), /^gestaltung · .*\(1 → 2\)/);
  assert.match(rot(doppelt[1]).join('\n'), /^sprache · .*neuer Treffer/);
  wegwerf(({ git, schreiben, commit, lauf }) => {
    commit('a');
    for (const text of doppelt) { schreiben(DATEI, text); git('add', '-A'); const r = lauf('--gegen', 'HEAD', '--index'); assert.equal(r.rc, 1, r.aus); assert.match(r.aus, /1 neue Fundstelle/); }
  });
});

test('[Kern-Sperre·Rot-Beweis] Umzug desselben Inhalts in eine andere Kerndatei ist rot', () => {
  const css = '.a { color: #ff0000; }';
  const f = KI.pruefen(ist(css, 'b.css'), KI.grundlinieAus(ist(css, 'a.css')));
  assert.ok(f.some((x) => /^gestaltung · b\.css: neuer Treffer/.test(x)), f.join('\n'));
});

test('[Kern-Sperre·Rot-Beweis] CSS nur mit Schlüsselwort oder Zahl zählt, auch über mehrere Zeilen und inline', () => {
  for (const d of ['display: flex', 'text-align: center', 'cursor: pointer', 'position: sticky', 'margin: 0', 'flex: 1', 'display:\n    grid', 'content: "→"']) {
    assert.match(rot(mit('color: var(--ink); }', 'color: var(--ink); ' + d + '; }')).join('\n'), /^gestaltung · /, d);
  }
  for (const z of ['el.style.display = "flex";', "el.style.setProperty('text-align', 'center');", 'h = \'<p style="white-space: nowrap">\';']) assert.match(rot(vor(z)).join('\n'), /^gestaltung · /, z);
  assert.deepEqual(rot(mit('color: var(--ink); }', 'color: var(--ink); padding: var(--a) var(--b); }')), [], 'nur var(…) ist Verdrahtung');
});

const stil = (css) => KI.messenText(css, 'x.css').filter((f) => f.klasse === 'gestaltung').map((f) => f.auszug);
test('[Kern-Sperre·Sichtbarkeit·Gegenprobe] was allein ein- und ausblendet, zählt nicht', () => {
  assert.deepEqual(stil('.a { display: none !important; }\n.b { visibility: hidden; }\n@media print { .c { display: none; } }'), []);
  assert.deepEqual(stil('#app { display: none; }\n#app.offen { display: grid; }'), [], 'hebt das Verbergen auf');
  assert.deepEqual(stil('.a { display: flex; }\n.a.weg { display: none; }'), ['display: flex'], 'das Verbergen ist enger: reine Anordnung');
  assert.deepEqual(rot(vor("el.style.display = 'none';")), []);
});
test('[Kern-Sperre·Sichtbarkeit·Rot-Beweis] die Ausnahme gilt nur dem display neben einem Verbergen, nicht der Regel daneben', () => {
  assert.deepEqual(stil('.a { display: grid; }'), ['display: grid']);
  assert.deepEqual(stil('.a { display: none; }\n.b { display: flex; }'), ['display: flex'], 'fremdes Subjekt');
  assert.deepEqual(stil('.a { display: none; opacity: 0; }\n.a.an { display: flex; align-items: center; }'), ['opacity: 0', 'align-items: center']);
  assert.deepEqual(stil('[hidden] { display: none; }\n.b { display: flex; }'), ['display: flex'], 'eine Regel ohne Kennung nimmt nichts aus');
});

test('[Kern-Sperre·Rot-Beweis] jede Klasse ist scharf', () => {
  const faelle = {
    gestaltung: 'const NEU = "#ff0000";',
    sprache: 'el.textContent = "Bitte legen Sie eine Kopie an";',
    rechtsraum: 'const PLZ = /^\\d{5}$/;',
    inhalte: 'const B = "finance";',
    formate: 'const NEU_MAPPING = [1];',
    'modul-listen': 'const SPRACHEN_BEKANNT = ["xx"];',
    'format-code': 'function vcardSchreiben(a) { return a; }',
  };
  assert.deepEqual([...Object.keys(faelle), 'modul-kennung', 'literals'], [...KI.KLASSEN]);   // die vorletzte braucht Module, s. unten; die letzte: tests/core-literals.test.js
  for (const [k, zeile] of Object.entries(faelle)) assert.ok(rot(vor(zeile)).some((x) => x.startsWith(k + ' · ')), k + ': ' + JSON.stringify(rot(vor(zeile))));
  assert.match(rot(mit('"sha256:bb",', '"sha256:bb",\n"sha256:cc",')).join('\n'), /^modul-listen · .*\(2 → 3\)/, 'ein weiterer Listeneintrag');
});

test('[Kern-Sperre·Rot-Beweis] Regionen und lange Zeilen zählen', () => {
  assert.match(rot(mit('const ERZEUGT = null;', 'const ERZEUGT = { titel: "Das ist ein fester Satz" };')).join('\n'), /^sprache · .*„R:ERZEUGT“ \(0 → 1\)/);
  assert.match(rot(mit('const ERZEUGT = null;', 'const ERZEUGT = { farbe: "#ff0000" };')).join('\n'), /^gestaltung · .*„R:ERZEUGT“/);
  const lang = KI.messenText(FIXTURE, DATEI).filter((f) => f.art === 'lange-zeile');
  assert.equal(lang.length, 1);
  assert.match(rot(mit('x'.repeat(6000), 'x'.repeat(5999) + 'y')).join('\n'), /^inhalte · .*getauschter Treffer/, 'eine Änderung tief in der langen Zeile');
  assert.match(rot(vor('const B = "data:image/png;base64,' + 'A'.repeat(6000) + '";')).join('\n'), /^gestaltung · /);
});

test('[Kern-Sperre·Rot-Beweis] Arten: Rückfall, Fehlertext, Englisch, einzelnes Wort, Sprachcode, Fachadresse, PDF, Stilwerte, Bereichs-Vergleich', () => {
  const faelle = [
    ['sprache', "const a = T('knopf.weiter') || 'Bitte weiter zum nächsten Schritt';"],
    ['sprache', "throw new Error('Datei ist nicht lesbar');"],
    ['sprache', 'el.textContent = "Please paste the link here";'],
    ['sprache', "knopf.textContent = 'Speichern';"],
    ['sprache', "const sprache = 'de';"],
    ['formate', "const u = 'http://loinc.org';"],
    ['gestaltung', 'const PDF_RAND = 18;'],
    ['gestaltung', "el.style.margin = '4px';"],
    ['inhalte', "if (bereich === 'health') zeigen();"],
  ];
  for (const [k, zeile] of faelle) assert.ok(rot(vor(zeile)).some((x) => x.startsWith(k + ' · ')), k + ' übersieht: ' + zeile + ' ' + JSON.stringify(rot(vor(zeile))));
  for (const d of ['outline-offset: 2px', 'border-top: 1px solid var(--linie)', 'z-index: 1000', 'line-height: 1.5', 'opacity: .4', 'transition: color .2s', 'color: red',
    'color: var(--ink, #112233)', 'box-shadow: 0 1px 2px rgba(0,0,0,.2)']) {
    assert.match(rot(mit('color: var(--ink); }', 'color: var(--ink); ' + d + '; }')).join('\n'), /^gestaltung · /, d);
  }
});

test('[Kern-Sperre·Codeliste·Rot-Beweis] eine neue Codeliste ist rot, in jeder üblichen Form und in ihrer Region', () => {
  for (const [form, zeile] of Object.entries({
    'Code mit Bezeichnung': "const NEU_A = { '248152002': 'x', '248153007': 'y' };",
    'Kurzcode ohne Anführung': 'const NEU_B = { M: "x", W: "y" };',
    'Zahl als Schlüssel': "const NEU_C = { 1: 'x', 2: 'y' };",
    'Feld code': "const NEU_D = [{ code: 'aktiv' }, { code: 'ruht' }];",
    'Codes nebeneinander': "const NEU_E = ['A01', 'A02'];",
    'je Zeile ein Code': "const NEU_F = [\n  'A01',\n  'A02',\n];",
    'Name der Konstante': "const NEU_G_CODES = ['male', 'female'];",
    Anmeldung: "codeListeAnmelden('neu-liste', lies());",
  })) assert.match(rot(vor(zeile)).join('\n'), /^inhalte · vivodepot\.html: neuer Treffer im Kern/, form);
  const region = (zeilen) => ist(FIXTURE.replace('/* ERZEUGT:BEGIN */', '/* CODE-LISTEN:BEGIN */\n' + zeilen.join('\n') + '\n/* CODE-LISTEN:END */\n/* ERZEUGT:BEGIN */'));
  const eintrag = (c) => '{"code":"' + c + '","anzeigeName":"y"},';
  const basis = KI.grundlinieAus(region([eintrag('A1'), eintrag('A2')]));
  assert.deepEqual(KI.pruefen(region([eintrag('A2'), eintrag('A1')]), basis), [], 'Reihenfolge');
  assert.ok(KI.pruefen(region([eintrag('A1'), eintrag('A3')]), basis).length, 'Tausch eines Eintrags');
  assert.ok(KI.pruefen(region([eintrag('A1'), eintrag('A2'), eintrag('A3')]), basis).length, 'weiterer Eintrag');
});

test('[Kern-Sperre·Codeliste·Gegenprobe] Aufbau ohne Codes zählt nicht als Codeliste', () => {
  for (const zeile of ['const n = { breite: 3, hoehe: b };', 'if (x) { y = a[0]; }', 'const KNOTEN = [eins, zwei];', 'switch (k) { case 1: return a; }']) {
    assert.deepEqual(KI.messenText('<script>\n' + zeile + '\n</script>', DATEI).filter((f) => f.art === 'codeliste'), [], zeile);
  }
});

test('[Kern-Sperre·Leer] leerer Wert und unbestimmte Sprache zählen nicht; Rot-Beweis: jeder gefüllte Wert zählt', () => {
  const manifest = (o) => KI.messenText(JSON.stringify(o, null, 1), 'manifest.webmanifest').map((f) => f.art);
  assert.deepEqual(manifest({ name: '', short_name: '', description: ' ', lang: '', theme_color: '', background_color: '' }), []);
  assert.deepEqual(manifest({ lang: 'und' }), []);
  for (const o of [{ name: 'x' }, { short_name: 'x' }, { description: 'x' }, { lang: 'de' }]) assert.deepEqual(manifest(o), ['manifest-text'], JSON.stringify(o));
  for (const o of [{ theme_color: 'red' }, { background_color: '#fff' }]) assert.deepEqual(manifest(o), ['manifest-farbe'], JSON.stringify(o));
  const seite = (lang) => KI.messenText('<!DOCTYPE html>\n<html lang="' + lang + '">\n</html>', DATEI).map((f) => f.art);
  assert.deepEqual(seite('und'), []);
  for (const lang of ['de', 'en', 'de-DE', 'un', 'uk']) assert.ok(seite(lang).includes('sprachcode'), lang);
});

test('[Kern-Sperre·Sprachcode] nur das eigenständige Attribut lang zählt; Rot-Beweis: lang="de" an jeder Stelle', () => {
  const codes = (zeile) => KI.messenText('<!DOCTYPE html>\n' + zeile, DATEI).filter((f) => f.art === 'sprachcode').length;
  assert.equal(codes('<p data-ab-werk-lang="vorStartErsteSprache" data-lang="ersteSprache"></p>'), 0);
  assert.equal(codes('<p lang="de"></p>'), 1);
  assert.equal(codes('<p data-ab-werk-lang="vorStartErsteSprache" lang="en"></p>'), 1);
  assert.equal(codes('<p class="x"lang="de"></p>'), 1);
});

test('[Kern-Sperre·Einzelwort·Rot-Beweis] geteilte Wortmarke, Wort am Rand, Text mit Platzhalter, Dateiname, Beschriftung in einer Liste, Schriftfamilie', () => {
  const skript = (zeile) => KI.messenText('<script>\n' + zeile + '\n</script>', DATEI).map((f) => f.art);
  const markup = (zeile) => KI.messenText('<body>\n' + zeile + '\n</body>', DATEI).map((f) => f.art);
  for (const [zeile, art] of [
    ["  el.innerHTML = '<span>ZZ</span><span>PROBE</span>';", 'wort'], ["  document.title = name() + ' · Probewort';", 'wort'], ["  const b = 'Probewort ' + (i + 1);", 'wort'],
    ["  t = (S.x || 'Probewort: {feld}').replace('{feld}', n);", 'wort'], ["  t = (S.x || '{n} Probefelder da: {liste}');", 'wort'], ["  n = String(p.name || 'Probe.pdf');", 'dateiname'],
    ["  const f = [['probeJson', 'Probewort'], ['zweiJson', 'Probe-Ausgabe']];", 'wort'], ["  const a = groesse + 'px ui-monospace, Menlo, monospace';", 'schriftfamilie'],
  ]) assert.ok(skript(zeile).includes(art), zeile);
  for (const zeile of ['<option value="zz">probe</option>', '<span id="zz">Probe-Modus:</span>']) assert.ok(markup(zeile).includes('wort'), zeile);
  for (const zeile of ["  kopf.Authorization = 'Bearer ' + marke;", "  const m = (o.method || 'GET');", "  const t = STRINGS.zz.replace('{feld}', n);", "  const k = 'zz-' + i;"]) assert.deepEqual(skript(zeile), [], zeile);
});

test('[Kern-Sperre·Kommentar·Rot-Beweis] ein Kommentar am Zeilenanfang endet beim ersten schließenden Zeichen, auch mit einem Pfad darin; Code danach zählt', () => {
  const kommentar = '/* Begriffe des IPS-Exports, angemeldet aus\n   Modulen (code-listen/terminologie/*.json), nicht im Kern. */';
  const funde = (davor, danach) => KI.messenText('<script>\nfunction listeAnmelden(d) {\n  return d;' + davor + '\n}\n' + danach + '\n</script>', DATEI).map((f) => f.art + ': ' + f.auszug);
  assert.deepEqual(funde('', kommentar), [], 'der Kommentar allein');
  assert.deepEqual(funde('\n' + kommentar, ''), [], 'der Kommentar in der Funktion');
  // Eine echte Angabe an gleicher Stelle: davor, danach, auf der Zeile des Endes, und als Text statt als Kommentar.
  for (const [davor, danach] of [['\n  ipsBundle(d);\n' + kommentar, ''], ['\n' + kommentar + '\n  ipsBundle(d);', ''], ['\n' + kommentar + ' ipsBundle(d);', ''], ['', kommentar + '\nipsBundle(1);']]) {
    assert.deepEqual(funde(davor, danach), ['format-bezug: listeAnmelden'], davor + danach);
  }
  assert.deepEqual(funde('\n' + kommentar + "\n  melde('Bitte legen Sie hier eine Kopie an');", ''), ['fest: Bitte legen Sie hier eine Kopie an'], 'ein Satz danach');
  // „/*“ in einem Text oder Muster öffnet weiterhin keinen Kommentar.
  assert.deepEqual(funde("\n  const p = 'code-listen/*.json';\n  ipsBundle(d);\n  const q = 'formats/*.js'; /* Ende */", ''), ['format-bezug: listeAnmelden']);
});

test('[Kern-Sperre·PDF] eine Variable, die ihren Inhalt aus dem Modul bekommt, zählt nicht; Rot-Beweis: dieselbe mit fester Schrift oder festem Zeichenvorrat', () => {
  const pdf = (zeile) => KI.messenText('<script>\n' + zeile + '\n</script>', DATEI).filter((f) => f.art === 'pdf-konstante').length;
  for (const zeile of ['let _PDF_MARKE_SCHRIFT = _PDF_STUFEN.length ? _PDF_STUFEN[0].familie : null;', 'let _PDF_CMAP = _PDF_STUFEN.length ? _PDF_STUFEN[0].cmap : null;', 'let _PDF_CMAP = null;',
    "let _PDF_MARKE_SCHRIFT = '';"]) assert.equal(pdf(zeile), 0, zeile);
  for (const zeile of ["let _PDF_MARKE_SCHRIFT = 'Beispielschrift';", "let _PDF_MARKE_SCHRIFT = _PDF_STUFEN.length ? _PDF_STUFEN[0].familie : 'Beispielschrift';", "let _PDF_CMAP = 'ABCabc';",
    'let _PDF_CMAP = [[32, 126]];', 'let _PDF_CMAP = _PDF_STUFEN.length ? _PDF_STUFEN[0].cmap : [32, 126];', 'const PDF_RAND = 14;', 'const PDF_FARBE = [12, 40, 90];']) assert.ok(pdf(zeile) > 0, zeile);
});

test('[Kern-Sperre·Fehlerkennung] die Kennung am geworfenen Fehler zählt nicht; Rot-Beweis: Codeliste, Satz und dieselbe Kennung anderswo', () => {
  const funde = (zeile) => KI.messenText('<script>\nfunction eins() {\n  ' + zeile + '\n}\n</script>', DATEI).map((f) => f.klasse + ':' + f.art);
  assert.deepEqual(funde("throw Object.assign(new Error(grund(a, b)), { code: 'schluessel-passt-nicht' });"), []);
  assert.deepEqual(funde("e = Object.assign(new TypeError('x:' + String(k)), { code: 'datei-defekt', k });"), []);
  for (const zeile of [
    "const w = { code: 'schluessel-passt-nicht' };",
    "const l = [{ code: 'aktiv-neu' }, { code: 'ruht-noch' }];",
    "throw Object.assign(new Error(g), { code: 'M' });",
    "throw Object.assign(new Error(g), { code: 'A01' });",
    "throw Object.assign(new Error(g), { liste: [{ code: 'aktiv-neu' }] });",
    "throw Object.assign(new Error(g), { code: 'aktiv-neu' }, { '248152002': 'x' });",
  ]) assert.ok(funde(zeile).includes('inhalte:codeliste'), zeile);
  assert.ok(funde("throw Object.assign(new Error(g), { code: 'Der Schlüssel passt nicht zur Datei' });").length, 'Satz statt Kennung');
  assert.ok(funde("throw Object.assign(new Error('Der Schlüssel passt nicht zur Datei'), { code: 'datei-defekt' });").some((f) => f.startsWith('sprache:')), 'Satz neben der Kennung');
});

/* Sechs Reste, die ein Außenstehender im Kern fand (24.12.2026): je Fund das Muster, das ihn rot macht, und die Mechanik daneben, die nicht zählt. */
const imSkript = (code) => KI.messenText('<script>\n' + code + '\n</script>', DATEI).map((f) => f.klasse + ':' + f.art);
const mitModulen = (module, fn) => { KI.kennungenSetzen(module.flatMap((m) => KI.kennungenAus(JSON.stringify(m)))); try { return fn(); } finally { KI.kennungenSetzen([]); } };

test('[Kern-Sperre·Ländertabelle·Rot-Beweis] eine Angabe je Land zählt, mit und ohne Anführungszeichen; ein Kürzel im Code nicht', () => {
  for (const zeile of ['const LAENGE = Object.freeze({', "  'AT': [16, 20],", '  FR: { lang: 27 },']) {
    assert.equal(imSkript('const LAENGE = Object.freeze({\n  DE: 22, AT: 20,\n' + (zeile.startsWith(' ') ? zeile : '') + '\n});').filter((a) => a === 'rechtsraum:laendertabelle').length, zeile.startsWith(' ') ? 3 : 2, zeile);
  }
  for (const zeile of ['const w = { ok: 1, IDS: 3, A: 2 };', 'const t = x ? ID : 3;', 'const l = zeile.DE;']) assert.equal(imSkript(zeile).includes('rechtsraum:laendertabelle'), false, zeile);
});

test('[Kern-Sperre·Wortliste·Rot-Beweis] eine Liste von Wörtern zählt am Namen der Konstante oder an den Wörtern eines Moduls, dann unter jedem Namen', () => {
  const zaehlt = (code) => imSkript(code).includes('inhalte:wortliste');
  assert.ok(zaehlt("const PROBE_BLOCKLISTE = [\n  'eins', 'zwei',\n  'drei',\n];"), 'über mehrere Zeilen');
  assert.ok(zaehlt("const PROBE_PALETTE = Object.freeze(['eins', 'zwei', 'drei']);"));
  assert.ok(zaehlt("const PROBE_WORDS = new Set(['eins', 'zwei', 'drei']);"));
  assert.equal(zaehlt("const PROBE_WORDS = Object.freeze({ kopf: { teil: ['eins', 'zwei', 'drei'] } });"), false, 'ein Bauplan mit Schlüsselwörtern ist keine Wortliste');
  assert.equal(zaehlt("const PROBE_WOERTER = 6;"), false);
  const code = "function farben() {\n  return ['altrosa', 'nebelgrau', 'moosig', 'auto'];\n}";
  assert.equal(zaehlt(code), false, 'ohne Modul ist es eine Liste wie jede andere');
  const modul = { modulTyp: 'inhalt', inhalt: 'probe-toene', eintraege: [{ id: 'altrosa' }, { id: 'nebelgrau' }, { id: 'moosig' }, { id: 'sandig' }] };
  assert.ok(mitModulen([modul], () => zaehlt(code)), 'drei von vier Wörtern stehen im Modul');
  assert.ok(mitModulen([{ ...modul, eintraege: ['altrosa', 'nebelgrau', 'moosig'] }], () => zaehlt(code)), 'auch wenn das Modul nur Wörter nennt');
  assert.equal(mitModulen([modul], () => zaehlt("const w = ['altrosa', 'eins', 'zwei', 'drei'];")), false, 'ein gemeinsames Wort ist Zufall');
});

test('[Kern-Sperre·Dokument·Rot-Beweis] der Aufbau eines Dokuments, das ein Modul trägt, steht nicht als Konstante im Kern', () => {
  const modul = { modulTyp: 'dokumente', dokumente: { probeBmj: { titel: 'x' } } };
  const zaehlt = (code) => mitModulen([modul], () => imSkript(code).includes('inhalte:dokument'));
  for (const code of ["const PROBE_BMJ = Object.freeze({\n  steps: [],\n  titel: '',\n});", 'const probeBmj = { steps: [] };', 'let _PROBE_BMJ = [1];']) assert.ok(zaehlt(code), code);
  for (const code of ['const PROBE_BMJ = null;', 'const PROBE_BMJ = Object.freeze({});', 'function probeBmj() { return 1; }', 'const x = { probeBmj: 1 };', 'x.probeBmj = {};', "x['probeBmj'] = y;", 'const f = probeBmjLesen.probeBmj;']) assert.ok(zaehlt(code), 'der Name an jeder Stelle: ' + code);
  for (const code of ['const PROBE = { steps: [] };', 'const PROBE_BMJ_X = null;', '// PROBE_BMJ', 'const probe = { bmj: 1 };']) assert.equal(zaehlt(code), false, code);
});

test('[Kern-Sperre·Formataufruf·Rot-Beweis] ein Format mit seinem Namen gerufen zählt; über die Rolle oder über die Angabe eines Moduls nicht', () => {
  for (const code of ["const r = _formatFunction('probe-link.open')(x);", 'const r = _formatFunctionIf("probe.read")(x);', "const f = FORMAT_CALLS['probe.read'];", 'const f = FORMAT_CALLS.probe;', 'const r = _formatTask(`probe.read`);']) assert.ok(imSkript(code).includes('formate:formataufruf'), code);
  for (const code of ["const r = _calledFormat('keyedLink', 'open')(x);", 'const r = _formatFunction(way.nameFunction)(x);', 'const f = _eigenerWert(FORMAT_CALLS, name);']) assert.equal(imSkript(code).includes('formate:formataufruf'), false, code);
});

test('[Kern-Sperre·Beschriftung·Rot-Beweis] Ergänzungsstrich, fester Text eines Attributs und Post-Adresse der Marke zählen; ein Beispiel im Feld nicht', () => {
  const markup = (zeile) => KI.messenText('<body>\n' + zeile + '\n</body>', DATEI).map((f) => f.klasse + ':' + f.art);
  assert.ok(imSkript("const t = 'Probe- oder ' + rest;").includes('sprache:wort'));
  assert.ok(imSkript("h += '<img src=\"' + q + '\" alt=\"xProbe Yellow Button\">';").includes('sprache:attribut-text'));
  assert.ok(markup('<img alt="Probe Yellow Button">').some((a) => a.startsWith('sprache:')));
  assert.ok(imSkript("const ziel = 'mailto:annahme@vivodepot.de';").includes('gestaltung:marke-adresse'));
  for (const zeile of ['<input placeholder="https://…">', '<img alt="">', '<input placeholder="tpl_probe-typ">']) assert.deepEqual(markup(zeile), [], zeile);
  for (const code of ["h += '<img alt=\"' + escapeAttr(t) + '\">';", "const a = 'mailto:' + adresse();", 'const n = a- b;']) assert.deepEqual(imSkript(code), [], code);
});

test('[Kern-Sperre·Datendatei·Rot-Beweis] in den Ordnern der Quelldateien liegt nur Code; das Verzeichnis zählt nicht, solange es nur Namen und Prüfsummen trägt', () => {
  const funde = (datei, text) => KI.messenText(text, datei).map((f) => f.klasse + ':' + f.art);
  for (const p of ['formats/probe.json', 'crypto/liste.txt', 'checks/tief/x.csv', 'outputs/a.json', 'transfers/a.json', 'migrations/a.json']) {
    assert.equal(KI.istKerndatei(p), true, p);
    assert.deepEqual(funde(p, '{ "DE": 22 }'), ['inhalte:datendatei'], p);
  }
  assert.equal(KI.istKerndatei('tools/x.json'), false);
  const verzeichnis = fs.readFileSync(path.join(REPO, 'formats', 'formats.json'), 'utf8');
  assert.deepEqual(funde('formats/formats.json', verzeichnis), []);
  assert.deepEqual(funde('formats/andere.json', verzeichnis), ['inhalte:datendatei'], 'nur an seinem Ort');
  const mehr = JSON.parse(verzeichnis); mehr.files[0].laender = { DE: 22 };
  assert.deepEqual(funde('formats/formats.json', JSON.stringify(mehr)), ['inhalte:datendatei']);
  assert.deepEqual(funde('formats/formats.json', JSON.stringify({ ...JSON.parse(verzeichnis), woerter: ['a'] })), ['inhalte:datendatei']);
  assert.equal(KI.messen().filter((f) => f.art === 'datendatei').length, 0);
});

/* Dieselben Inhalte in anderer Schreibweise (24.12.2026): gelesen werden die Zeichen des Skripts, nicht seine Zeilen. */
test('[Kern-Sperre·Schreibweise·Rot-Beweis] Ländertabelle als Zuweisung, mit jedem Wert, in Kleinbuchstaben, als Paar und als Fall', () => {
  const zaehlt = (code) => imSkript(code).includes('rechtsraum:laendertabelle');
  for (const code of ['const L = {};\nL.DE = 22;\nL.AT = 20;', "L['DE'] = 22;\nL['AT'] = 20;", "const L = { DE: 'x', AT: y };", 'const L = { de: 22, at: 20 };', "const L = new Map([['DE', 22], ['AT', 20]]);",
    "switch (land) {\n  case 'DE': return 22;\n  case 'AT': return 20;\n}", 'const L = {\n  DE\n    : 22, AT: 20 };']) assert.ok(zaehlt(code), code);
  for (const code of ['const w = { ok: 1, IDS: 3 };', 'const l = zeile.DE;', 'if (land === x.DE) return;']) assert.equal(zaehlt(code), false, code);
});
test('[Kern-Sperre·Schreibweise·Rot-Beweis] Wörter eines Moduls in einem Text, einer Vorlage und als Schlüssel', () => {
  const modul = { modulTyp: 'inhalt', inhalt: 'probe-toene', eintraege: ['altrosa', 'nebelgrau', 'moosig', 'sandig'] };
  const zaehlt = (code) => mitModulen([modul], () => imSkript(code).includes('inhalte:wortliste'));
  for (const code of ["const w = 'altrosa nebelgrau moosig'.split(' ');", 'const w = `altrosa|nebelgrau|moosig`.split("|");', 'const w = { altrosa: 1, nebelgrau: 1, moosig: 1 };', "const w = {};\nfunction f() { w['altrosa'] = 1; g('nebelgrau');\n g('moosig'); }"]) assert.ok(zaehlt(code), code);
  for (const code of ["const w = 'altrosa nebelgrau'.split(' ');", 'const altrosa = nebelgrau + moosig;']) assert.equal(zaehlt(code), false, code);
});
test('[Kern-Sperre·Schreibweise·Rot-Beweis] ein Formataufruf über einen Umbruch, mit ?., über _eigenerWert und als Name einer Aufgabe', () => {
  const zaehlt = (code) => imSkript(code).includes('formate:formataufruf');
  for (const code of ["const r = _formatFunction(\n  'probe-link.open'\n)(x);", "const f = FORMAT_CALLS?.['probe.read'];", 'const f = FORMAT_CALLS\n  ?.probe;', "const f = _eigenerWert(FORMAT_CALLS, 'probe.read');"]) assert.ok(zaehlt(code), code);
  assert.equal(zaehlt('const f = _eigenerWert(FORMAT_CALLS, name);'), false);
  const liste = { modulTyp: 'formatCode', files: [{ format: 'probe-link', sha256: '0' }] };
  assert.ok(mitModulen([liste], () => zaehlt("const name = 'probe-link.open';")));
  assert.equal(zaehlt("const name = 'probe-link.open';"), false, 'ohne ein Format dieses Namens');
});

/* Je Art, die zwei unabhängige Prüfungen im Kern fanden, die Fundstelle von damals und die Mechanik daneben. */
const FRUEHERE_FUNDE = {
  'sprache:wort': ["t = [{ description: marke + '-Sicherung', accept: a }];", "return zahl(b / 1024) + ' KB';", "return [text + '  ' + ja + ' ja  ' + nein + ' nein'];", "name = basis + '-von-' + slug;", "k.textContent = drin ? x + 'schon drin' : y;"],
  'sprache:dateiname': ["herunterladen(kennung + '-aushang.pdf');", "herunterladen(slug + '-entwurf.json');"],
  'sprache:anfuehrungszeichen': ["h += esc(label) + ': „' + esc(alt) + '\"';", "t.replace('{wert}', '«' + t + '»');"],
  'sprache:sprachmuster': ['const m = /^(.{4,}?)(?:ies|en|er|e|n|s|y)$/u;', 'const M = /Ã[¤¶¼\\u009f]|Ã„/;', "s.replace(/ä/g, 'ae');"],
  'gestaltung:marke-adresse': ["const QUELLCODE_LINK = 'https://github.com/vivodepot/vivodepot';", "const m = /^did:web:vivodepot\\.de$/;"],
  'gestaltung:farbrolle': ["const T = [['--salbei-mid', 'primaer', null, 0.51]];", "const T = [['--auf-akzent', '--success'], ['--a', '--b']];", "x(['--tinte', 0.18, 0.14]);"],
  'inhalte:codelisten-fassung': ["const ISO4217_PIN = { veroeffentlicht: '2026-09-17', groesse: 47491 };", "const l = liesCodeListe('iso4217');", "const P = { sha256: '" + 'a'.repeat(64) + "' };"],
  'inhalte:lizenz': ["const L = ['CC-BY-4.0', 'EUPL-1.2'];", "const l = { spdx: 'MIT' };"],
  'formate:formatkennung': ["const t = 'application/fhir+json';", "const t = 'dc+sd-jwt';", "const m = 'direct_post.jwt';", 'const q = anfrage.dcql_query;', "const d = { '@type': 'dpv:ConsentRecord' };", 'const t = obj.resourceType;', "fehler('link:bildungsnachweis');"],
  'rechtsraum:fachzahl': ['const liter = anzahl * 2 * 10;', 'const liter = personen * 20;'],
  // die zweite Prüfung
  'sprache:internes-wort': ["li.textContent = (e.art ? e.art + ' · ' : '') + e.adresse;", 'li.textContent = `${e.art} · ${e.adresse}`;', "t = name + ' · ' + eintrag.kind;"],
  'sprache:sprachvorliebe': ["return (value.de || value.en || Object.values(value)[0] || '').trim();", "const t = name['de'] ?? name['en'];", 'const u = wahl(L) || L.de;'],
  'gestaltung:symbolmass': ["h += svgIcon(ICONS.globe, 15) + t;", 'h += icon(s.icon, 18);'],
  'gestaltung:mass': ["h += '<img src=\"' + q + '\" width=\"28\" height=\"28\">';", "bild(q, { width: '168' });"],
  'gestaltung:linie': ["h += '<p class=\"x\">______________</p>';"],
  'sprache:dateiname ': ["const n = 'abgeholt-' + host + dateiname;", "const suffix = basis + '-vorlage';", "datei.name = 'Vivodepot_Antwort_Klartext_' + n;", "anhang(b, 'bedingung.json');"],
  'sprache:wort ': ["const t = { description: 'Kind-Datei' };", "const f = { name: 'Anbieter-Template' };", "const v = 'Anfrage-' + heute();"],
  'rechtsraum:amtskuerzel': ['s.bmjQuelle = x;', "const k = 'bzgaSatz';"],
  'sprache:datumskuerzel': ["const m = 'JJJJ-MM-TT';", 'const m = /TT|MM/;'.replace('/TT|MM/', "'TT.MM'")],
  'gestaltung:hausfarbe': ["farbe('--salbei-hell');"],
  'rechtsraum:adressfolge': ["const z = [a.postalCode, a.city].filter(Boolean).join(' ');", "const z = teile.plz + ' ' + teile.ort;", 'const z = `${a.plz} ${a.ort}`;', "const z = [teile[A.postcode], teile[A.town]].filter(Boolean).join(' ');"],
};
const MECHANIK = ["const a = 'text-' + id;", "const b = x + ' · ' + STRINGS.y;", "return art + ' · ' + name;", "el.style.setProperty('--person', farbe);", "for (const n of ['--person', '--person-text']) weg(n);", 'const t = tage * 24 * 60;', 'const b = kb * 1024;',
  "const f = 'image/svg+xml';", 'const m = /^(px|em|rem)$/;', 'const w = /[A-Za-zÄÖÜäöüß]+/;', "const a = { plz: 'x', ort: 'y' };", 'if (a.plz && a.ort) gut();', "const d = { stand: '2026-09-17' };", "const s = sprache.de;", "const u = werte[sprache] || Object.values(werte)[0];",
  "const f = '-' + nummer + '.pdf';", "const h = { 'Content-Type': t };", 'h += svgIcon(ICONS.globe, mass);', `h += '<img width="' + b + '">';`, "el.id = 'feld-' + id;", 's.bmjBaustein = x;', "const m = [1, 2, 3];", "const pfeil = '› ' + text;"];
for (const [art, faelle] of Object.entries(FRUEHERE_FUNDE)) {
  test('[Kern-Sperre·Frühere Funde·Rot-Beweis] ' + art, () => { for (const code of faelle) assert.ok(imSkript(code).includes(art.trim()), code + ' → ' + imSkript(code).join(', ')); });
}
test('[Kern-Sperre·Frühere Funde·Gegenprobe] die Mechanik daneben zählt nicht', () => { for (const code of MECHANIK) assert.deepEqual(imSkript(code), [], code); });

/* Die geschlossenen Listen der Sperre, Eintrag für Eintrag. Sie werden nur kürzer: ein weiterer Name fällt hier, und ein gestrichener wird hier mit gestrichen. */
const LISTEN = {
  'INTERNE_NAMEN.amtskuerzel': ['bmjBaustein', 'wizBmjBaustein'],
  'INTERNE_NAMEN.datumskuerzel': ['_JJJJ_MM_TT'],
  'INTERNE_NAMEN.angaben': ['advanceDirectives', 'beziehungen', 'bildungsnachweis', 'fhir', 'ips-vorsorge', 'question-sheet', 'sektionen', 'snomed', 'vertretung'],
  'INTERNE_NAMEN.kennungsvorsatz': ['entry-', 'fold-', 'group-', 'kette-', 'kind-datei-', 'step-'],
  'INTERNE_NAMEN.meldungskennung': ['link:kind-not-shared'],
  'STANDARD_ENDUNGEN': ['-codesystem.json', '-questionnaire.json', '-sd-jwt-vc.json'],
  'DATEN_BEKANNT': ['CITATION.cff', 'LICENSE', 'Makefile', 'OFL.txt', 'THIRD_PARTY_LICENSES', 'funding.json', 'logo.png', 'package-lock.json', 'package.json', 'publiccode.yml', 'vivodepot.html.sha256', 'vivodepot.sbom.cdx.json', 'abholen/gegenstellen/eu-health-data-api.json', 'abholen/gegenstellen/smart-launcher-r4.json', 'abholen/gegenstellen/verzeichnis.json', 'pages/.nojekyll', 'share/betrieb.json', 'share/favicon.png', 'share/marke.json'],
  'KENNUNGEN_JE_DATEI.crypto/answer-key.js': [' vivodepot-', ' vivodepot-sdjwt-ausgabe-selbstprobe-1/'],
  'KENNUNGEN_JE_DATEI.crypto/issuer-form-v1.js': ['lines vivodepot-herausgeber-angaben/1'],
  'KENNUNGEN_JE_DATEI.crypto/sd-jwt.js': ['SELF_STATED_TYPE vivodepot-selbstauskunft+jwt', 'iss urn:vivodepot:selbstauskunft', 'vct urn:vivodepot:credential', '_typ vivodepot-oid4vp-praesentation-entwurf'],
  'EIGENE_TYPEN': ['JWS_TYP vc+jwt', 'RELEASE_MANIFEST_JWS_TYP vivodepot-manifest+jws', 'ANTWORT_JWS_TYP_SCHREIBEN vivodepot-antwort+jwt', 'ANTWORT_JWS_TYP vivodepot-antwort+jwt', 'VERZEICHNIS_JWE_TYP vivodepot-verzeichnis+jwe', 'ANTWORT_JWE_TYP vivodepot-antwort+jwe', 'EMPFAENGER_JWE_TYP vivodepot-empfaenger+jwe'],
};
const listenIst = (ki = KI) => ({ ...Object.fromEntries(Object.entries(ki.INTERNE_NAMEN).map(([k, v]) => ['INTERNE_NAMEN.' + k, [...v]])), STANDARD_ENDUNGEN: [...ki.STANDARD_ENDUNGEN], DATEN_BEKANNT: [...ki.DATEN_BEKANNT],
  ...Object.fromEntries(Object.entries(ki.KENNUNGEN_JE_DATEI).map(([k, v]) => ['KENNUNGEN_JE_DATEI.' + k, [...v]])), EIGENE_TYPEN: Object.entries(ki.EIGENE_TYPEN).map(([n, typ]) => n + ' ' + typ) });
const weitere = (ist) => Object.entries(ist).flatMap(([k, v]) => v.filter((x) => !(LISTEN[k] || []).includes(x)).map((x) => k + ': ' + x));
test('[Kern-Sperre·Listen] jede geschlossene Liste trägt genau die Einträge von heute', () => {
  const ist = listenIst();
  assert.deepEqual(weitere(ist), [], 'ein weiterer Eintrag');
  assert.deepEqual(Object.entries(LISTEN).flatMap(([k, v]) => v.filter((x) => !(ist[k] || []).includes(x)).map((x) => k + ': ' + x)), [], 'gestrichen: auch hier streichen');
  assert.deepEqual(Object.entries(ist).filter(([, v]) => new Set(v).size !== v.length).map(([k]) => k), [], 'doppelt');
});
for (const name of Object.keys(LISTEN)) test('[Kern-Sperre·Listen·Rot-Beweis] ein weiterer Name fällt: ' + name, () => {
  const ist = listenIst(); ist[name].push('weiterer-name');
  assert.deepEqual(weitere(ist), [name + ': weiterer-name']);
});
test('[Kern-Sperre·Listen·Rot-Beweis] eine weitere Liste fällt, und ein Name außerhalb der Listen zählt im Kern', () => {
  const { angaben, ...rest } = KI.INTERNE_NAMEN;
  assert.ok(angaben.length);
  assert.deepEqual(weitere(listenIst({ ...KI, INTERNE_NAMEN: { ...rest, angaben, neueListe: ['x'] } })), ['INTERNE_NAMEN.neueListe: x']);
  for (const [code, fund] of [["const x = '_JJJJ_MM_DD';", 'sprache:datumskuerzel'], ["a('--salbei-hell');", 'gestaltung:hausfarbe'], ["const f = datei + '-anhang.json';", 'sprache:dateiname']]) assert.ok(imSkript(code).includes(fund), code + ' → ' + imSkript(code).join(', '));
});

test('[Kern-Sperre·Eigene Typen·Rot-Beweis] die eigenen Typen von Unterschrift und Verschlüsselung sind geschlossen: Name und Inhalt', () => {
  const zaehlt = (code) => imSkript(code).includes('formate:formatkennung');
  for (const [name, typ] of Object.entries(KI.EIGENE_TYPEN)) {
    assert.equal(zaehlt('const ' + name + " = '" + typ + "';"), false, name);
    assert.ok(zaehlt('const ' + name + " = 'anderes+jwt';"), name + ' mit anderem Inhalt');
    assert.ok(zaehlt('const ' + name + " = 'anderes';"), name + ' mit einem Inhalt ohne Endung');
    assert.ok(zaehlt("const x = '" + typ + "';"), typ + ' unter anderem Namen');
    assert.ok(zaehlt('function f() { return { typ: \'' + typ + "' }; }"), typ + ' ohne Namen');
  }
  assert.ok(zaehlt("const NEUER_JWS_TYP = 'neu';"), 'ein weiterer Name');
  const { MANIFEST_JWS_TYP } = require('../tools/lib/release-manifest.js');
  assert.equal(MANIFEST_JWS_TYP, KI.EIGENE_TYPEN.RELEASE_MANIFEST_JWS_TYP, 'das Werkzeug, das unterschreibt, nennt denselben Typ');
  /* Jeder Name der Liste steht in einer Anwendung; wo er steht, trägt er diesen Inhalt. */
  const seiten = KI.kernDateien().filter((p) => p.endsWith('.html')).map((p) => fs.readFileSync(path.join(REPO, p), 'utf8'));
  for (const [name, typ] of Object.entries(KI.EIGENE_TYPEN)) {
    const da = seiten.flatMap((t) => [...t.matchAll(new RegExp('^const ' + name + "\\s*=\\s*'([^']*)'", 'gm'))].map((m) => m[1]));
    assert.ok(da.length, name); assert.deepEqual([...new Set(da)], [typ], name);
  }
});

test('[Kern-Sperre·Eigene Kennungen·Rot-Beweis] was in ausgegebenen Nachweisen steht, bleibt fest in crypto/sd-jwt.js, mit Name und Inhalt, und nur dort', () => {
  const kopf = '/* Probe.\n   Standard: Beispiel 1.0\n*/\n';
  const zaehlt = (code, datei = 'crypto/sd-jwt.js') => KI.messenText(kopf + code, datei, 'js', () => false, true).some((f) => f.art === 'eigene-kennung');
  const echt = fs.readFileSync(path.join(REPO, 'crypto/sd-jwt.js'), 'utf8');
  assert.equal(KI.messenText(echt, 'crypto/sd-jwt.js', 'js', () => false, true).filter((f) => f.art === 'eigene-kennung').length, 0);
  for (const zeile of KI.KENNUNGEN_JE_DATEI['crypto/sd-jwt.js']) {
    const [name, wert] = zeile.split(' ');
    assert.ok(echt.includes("'" + wert + "'"), wert + ' steht in der Datei');
    assert.equal(zaehlt('const x = { ' + name + ": '" + wert + "' };"), false, zeile);
    assert.ok(zaehlt('const x = { ' + name + ": '" + wert + "-neu' };"), name + ' mit anderem Inhalt');
    assert.ok(zaehlt("const x = { anderer: '" + wert + "' };"), wert + ' unter anderem Namen');
    assert.ok(zaehlt('const x = { ' + name + ": '" + wert + "' };", 'crypto/andere.js'), wert + ' in einer anderen Datei');
  }
});

test('[Kern-Sperre·Ausgabe·Rot-Beweis] ein Wort in Dateiname und Kennung einer Ausgabe zählt auch in einer Quelldatei', () => {
  const inQuelle = (code, datei = 'outputs/probe.js') => KI.messenText('/* Probe.\n   Standard: RFC 1\n*/\n' + code, datei, 'js', () => false, true).map((f) => f.klasse + ':' + f.art);
  assert.ok(inQuelle("const KIND = Object.freeze({ mime: 'text/vcard', suffix: '-kontakt.vcf' });").includes('sprache:dateiname'));
  assert.ok(inQuelle("const l = ['PRODID:-//' + name + '//Termine//' + sprache];").includes('sprache:wort'));
  assert.ok(inQuelle("const g = { linkId: 'gruppe-' + (items.length + 1) };").includes('sprache:wort'));
  for (const code of ["const l = ['PRODID:-//' + name + '//' + sprache];", "const g = { linkId: 'g' + n };", "const u = 'https://' + host;"]) assert.deepEqual(inQuelle(code), [], code);
});

test('[Kern-Sperre·Standard im Kopf·Rot-Beweis] Formatkennungen zählen nur dort nicht, wo der Kopf den Standard nennt; Baustein eines Dienstes nur mit Eintrag', () => wegwerf(({ d, schreiben }) => {
  const CODE = "const t = x.resourceType;\n", KOPF = '/* Probe.\n   Standard: Beispiel 1.0\n*/\n';
  const quelle = (text) => KI.messenText(text, 'formats/probe.js', 'js', () => false, true).map((f) => f.art);
  assert.deepEqual(quelle(KOPF + CODE), []);
  assert.deepEqual(quelle(CODE), ['formatkennung']);
  assert.deepEqual(quelle('/* Probe.\n   Eigenes Format: Beispiel\n*/\n' + CODE), []);
  assert.deepEqual(quelle(KOPF + "const s = kernel.settings('neueAngaben');\n"), ['angaben-name']);
  assert.deepEqual(quelle(KOPF + KI.INTERNE_NAMEN.angaben.map((n) => "kernel.settings('" + n + "');\n").join('')), []);
  assert.deepEqual(quelle('/* Probe */\n' + CODE + '/* Standard: Beispiel 1.0 */\n'), ['formatkennung'], 'nicht der Kopf');
  const liste = (text) => JSON.stringify({ modulTyp: 'serviceFiles', files: [{ path: 'pod/probe.js', sha256: createHash('sha256').update(text, 'utf8').digest('hex') }] }, null, 1) + '\n';
  const stand = (text, eintrag) => { schreiben('pod/probe.js', text); schreiben('tools/service-files.json', eintrag); return KI.messen(d).filter((f) => f.datei === 'pod/probe.js' || f.datei === 'tools/service-files.json').map((f) => f.klasse + ':' + f.art); };
  assert.deepEqual(stand(KOPF + CODE, liste(KOPF + CODE)), []);
  assert.deepEqual(stand(CODE, liste(CODE)), ['inhalte:datendatei', 'formate:formatkennung'], 'ohne Kopf');
  assert.deepEqual(stand(KOPF + CODE, liste('anders')), ['formate:formatkennung'], 'andere Prüfsumme');
  assert.deepEqual(stand(KOPF + CODE + "melde('Bitte wählen Sie eine Datei');\n", liste(KOPF + CODE + "melde('Bitte wählen Sie eine Datei');\n")).filter((a) => !a.startsWith('sprache:')), [], 'nur die Formatkennung');
  assert.ok(stand(KOPF + "melde('Bitte wählen Sie eine Datei');\n", liste(KOPF + "melde('Bitte wählen Sie eine Datei');\n")).some((a) => a.startsWith('sprache:')), 'Sprache zählt weiter');
  assert.ok(stand(KOPF + CODE, liste(KOPF + CODE).replace('"modulTyp"', '"extra": 1,\n "modulTyp"')).includes('inhalte:datendatei'), 'ein weiteres Feld im Verzeichnis');
}));

test('[Kern-Sperre·Verzeichnis·Rot-Beweis] nur die heutige Form: weiteres Feld, doppelter Schlüssel, Bemerkung, anderer Typ, fehlende Datei', () => wegwerf(({ d, schreiben }) => {
  for (const liste of ['formats/formats.json', 'tools/source-files.json', 'tools/service-files.json']) {
    const text = fs.readFileSync(path.join(REPO, liste), 'utf8'), daten = JSON.parse(text);
    const funde = (t) => { schreiben(liste, t); return KI.messen(d).filter((f) => f.datei === liste); };
    for (const p of KI.verzeichnisPfade(liste, daten)) schreiben(p, '/* Probe.\n   Standard: Beispiel 1.0\n*/\n');
    assert.deepEqual(funde(text), [], liste);
    const einzug = liste.startsWith('formats/') ? 2 : 1, neu = (x) => JSON.stringify(x, null, einzug) + '\n';
    const feld = JSON.parse(text); feld.files[0].woerter = ['a', 'b'];
    const erster = Object.keys(daten.files[0])[0];
    for (const [was, t] of [['Feld am Eintrag', neu(feld)], ['Feld am Verzeichnis', neu({ ...daten, laender: { DE: 22 } })], ['anderer Typ', neu({ ...daten, modulTyp: 'andere' })],
      ['doppelter Schlüssel', text.replace('"sha256"', '"sha256": "Bitte wählen",\n   "sha256"')], ['doppelter Eintrag', neu({ ...daten, files: [...daten.files, daten.files[0]] })], ['Leerraum', text + ' '],
      ['Name', neu({ ...daten, files: [{ ...daten.files[0], [erster]: 'Bitte wählen' }] })]]) assert.equal(funde(t).length >= 1, true, liste + ': ' + was);
    const eine = KI.verzeichnisPfade(liste, daten)[0]; schreiben(liste, text); schreiben(eine, '/* Probe */\n');
    assert.match(KI.messen(d).filter((f) => f.datei === liste).map((f) => f.auszug).join('\n'), /ohne Kopfzeile/, liste);
    fs.rmSync(path.join(d, KI.verzeichnisPfade(liste, daten)[0]));
    assert.match(KI.messen(d).filter((f) => f.datei === liste).map((f) => f.auszug).join('\n'), /nennt eine Datei, die es nicht gibt/, liste);
    fs.rmSync(path.join(d, liste));
  }
}));

test('[Kern-Sperre·Datendatei·Rot-Beweis] eine neue Datendatei in share/, in den Diensten oder in der Wurzel zählt; die bekannten, die Sprachen und Texte nicht', () => {
  for (const p of ['laender.json', 'woerter.txt', 'share/laender.json', 'share/austausch/x.csv', 'pod/liste.json', 'abholen/gegenstellen/neu.json', 'share/sprachen/tief/de.json', 'neuer-ordner/x.yml']) assert.equal(KI.istKerndatei(p), true, p);
  for (const p of ['package.json', 'LICENSE', 'README.md', 'share/marke.json', 'share/sprachen/it.json', 'pod/sprachen/verzeichnis.json', 'docs/x.json', 'tests/x.json', 'bereiche/x.json']) assert.equal(KI.istKerndatei(p), false, p);
});
test('[Kern-Sperre·Dienste·Rot-Beweis] Text, Adresse und Rechtsseite im Aufbau einer Seite von share/, und ein Wort in der Betriebsdatei', () => wegwerf(({ d, schreiben }) => {
  const markup = (zeile) => KI.messenText('<body>\n' + zeile + '\n</body>', 'share/index.html').map((f) => f.klasse + ':' + f.art);
  assert.ok(markup('<p>Diese Seite nimmt eine Datei entgegen</p>').some((a) => a.startsWith('sprache:')));
  assert.ok(markup('<a href="https://vivodepot.de/impressum.html"></a>').includes('gestaltung:marke-adresse'));
  assert.ok(markup('<a data-adresse="impressum" data-t="impressum"></a>').includes('rechtsraum:rechtsseite'));
  assert.deepEqual(markup('<p data-t="titel"></p>'), []);
  const betrieb = (x) => { schreiben('share/betrieb.json', JSON.stringify({ modulTyp: 'ablageBetrieb', betreiberin: 'Beispiel GmbH', ...x })); return KI.messen(d).filter((f) => f.datei === 'share/betrieb.json').map((f) => f.klasse + ':' + f.auszug); };
  assert.deepEqual(betrieb({ kontakt: 'info@example.org', adressen: { a: 'https://example.org/vorlage' } }), []);
  assert.deepEqual(betrieb({ dateinamen: { a: '{name}-vorlage', b: 'freigabe' }, angabe: '{name} (citizen device)' }), ['sprache:{name}-vorlage', 'sprache:freigabe', 'sprache:{name} (citizen device)']);
}));

/* Dieselben vier Fälle am echten Kern, je Kerndatei der Anwendung: Text, Farbe, Codeliste, Tausch (eine Angabe weg, eine andere hin). */
for (const datei of ['vivodepot.html', 'vivodepot-lesen.html']) {
  test('[Kern-Sperre·Echter Kern·Rot-Beweis] ' + datei + ': neuer Text, neue Farbe, neue Codeliste und ein Tausch sind rot', () => {
    const html = fs.readFileSync(path.join(REPO, datei), 'utf8');
    const lesen = (p) => { try { return fs.readFileSync(path.join(REPO, p), 'utf8'); } catch (_) { return null; } };
    const stand = (text) => ({ name: 'Probe', dateien: new Map([[datei, createHash('sha1').update(text).digest('hex')]]), lesen: (p) => (p === datei ? text : lesen(p)) });
    const alt = stand(html);
    const neu = (text) => { assert.notEqual(text, html); return KI.neueFunde([alt], stand(text)); };
    const zahl = (text) => KI.messenText(text, datei).filter((f) => f.klasse === 'gestaltung').length;
    const vorStelle = (marke, zeile) => { const i = html.indexOf(marke); assert.ok(i > 0, marke); return html.slice(0, i) + '\n' + zeile + html.slice(i); };
    const klassen = (funde) => [...new Set(funde.map((f) => f.klasse))].sort((a, b) => (a === 'literals' ? -1 : b === 'literals' ? 1 : 0));   // jede neue Angabe ist auch ein neues Literal
    assert.deepEqual(KI.neueFunde([alt], stand(html)), []);
    assert.deepEqual(klassen(neu(vorStelle('\nfunction ', "melde('Bitte legen Sie hier eine Kopie an');"))), ['literals', 'sprache']);
    assert.deepEqual(klassen(neu(vorStelle('</style>', '.neu { color: #12ab34; }\n'))), ['literals', 'gestaltung']);
    assert.deepEqual(klassen(neu(vorStelle('\nfunction ', "const NEUE_LISTE = { '248152002': 'x', '248153007': 'y' };"))), ['literals', 'inhalte']);
    /* Der Stilblock trägt keine eigene Angabe mehr (23.12.2026). Der Tausch braucht eine: sie steht hier schon im alten Stand, und der neue
       tauscht sie gegen eine andere. */
    const davor = vorStelle('</style>', '.alt { color: #12ab34; }\n');
    const tausch = davor.replace('.alt { color: #12ab34; }', '.alt { color: #ab12cd; }');
    assert.notEqual(tausch, davor);
    assert.equal(zahl(davor), zahl(html) + 1, 'die Angabe wird gezählt');
    assert.equal(zahl(tausch), zahl(davor), 'die Zahl bleibt gleich');
    assert.deepEqual(klassen(KI.neueFunde([stand(davor)], stand(tausch))), ['literals', 'gestaltung']);
    assert.deepEqual(KI.neueFunde([stand(davor)], stand(davor)), []);
  });
}

test('[Kern-Sperre·Rot-Beweis] ein Modul als Kern-Konstante neben leerer Region (Form statt Liste)', () => {
  const f = rot(vor('const WEGE_FEST = {\n  "modulTyp": "beispielWege",\n  "empfaenger": [\n    { "kennung": "person-beispiel" }\n  ]\n};'));
  assert.ok(f.some((x) => /^inhalte · vivodepot\.html: neuer Treffer im Kern in „WEGE_FEST“ \(0 → 2\)/.test(x)), JSON.stringify(f));
  assert.deepEqual(rot(mit('function zwei() { return 1; }', 'function zwei() { return { modulTyp: "x" }; }')), [], 'ein Bauer mit modulTyp ist kein Modul');
});

test('[Kern-Sperre·Rot-Beweis] neue Kerndatei, neuer Ordner und Webmanifest sind von selbst erfasst', () => {
  for (const p of ['neu.html', 'neu.js', 'neuer-ordner/tief/x.css', 'pages/y.mjs', 'x.webmanifest', 'neu/manifest.json', 'bild.svg']) assert.equal(KI.istKerndatei(p), true, p);
  for (const p of ['tests/x.js', 'tools/x.js', 'docs/x.html', 'README.md', 'package.json', 'playwright.config.js']) assert.equal(KI.istKerndatei(p), false, p);
  for (const [datei, text, k] of [['neuer-ordner/x.css', '.x { margin: 4px; }', 'gestaltung'], ['x.webmanifest', '{\n"name": "Beispiel App",\n"theme_color": "#ffffff"\n}', 'gestaltung']]) {
    const beide = { ...ist(FIXTURE) };
    for (const kl of KI.KLASSEN) beide[kl] = { ...beide[kl], ...ist(text, datei)[kl] };
    assert.ok(KI.pruefen(beide, BASIS).some((x) => x.startsWith(k + ' · ' + datei + ': neuer Treffer')), datei);
  }
});

test('[Kern-Sperre·Rot-Beweis] eine Grundlinie ohne Marke oder ohne Klasse ist rot; Gesunkenes verlangt das Neuschreiben', () => {
  assert.equal(KI.pruefen(ist(FIXTURE), { ...BASIS, sperre: undefined }).length, 1);
  assert.ok(KI.pruefen(ist(FIXTURE), { ...BASIS, deckel: { ...BASIS.deckel, formate: undefined } }).some((x) => /ohne Klasse „formate“/.test(x)));
  assert.match(rot(mit('"sha256:bb",\n', '')).join('\n'), /gesunken \(2 → 1\).*--grundlinie-schreiben/);
});

test('[Kern-Sperre] Listen-Regionen: AB_WERK_-Steckplätze zählen nicht als Modul-Liste', () => {
  assert.equal(KI.istListenRegion('SCHUTZ-SCHLUESSEL-KERN'), true);
  assert.equal(KI.istListenRegion('RECHTSRAUM_BEKANNT'), true);
  assert.equal(KI.istListenRegion('AB_WERK_BEREICHE_BEKANNT'), false);
  assert.equal(KI.istListenRegion('SEKTOREN'), false);
});

test('[Kern-Sperre·Rot-Beweis] ein gefüllter Platz AB_WERK_… ist rot, auch nur mit Kennungen; leer zählt er 0', () => {
  const platz = (inhalt) => mit('/* ERZEUGT:BEGIN */', '/* AB_WERK_PROBE:BEGIN */\n' + inhalt + '\n/* AB_WERK_PROBE:END */\n/* ERZEUGT:BEGIN */');
  for (const leer of ['', 'const AB_WERK_PROBE = null;', 'const AB_WERK_PROBE = [];', 'const AB_WERK_PROBE = Object.freeze(\n[]\n);', 'window.__probe = null;']) assert.deepEqual(rot(platz(leer)), [], leer);
  for (const voll of ['["erfunden-x"]', '[\n"erfunden-x"\n]', '{ erfundenX: 1 }', '[1]']) {
    assert.match(rot(platz('const AB_WERK_PROBE = ' + voll + ';')).join('\n'), /^inhalte · vivodepot\.html: neuer Treffer im Kern in „R:AB_WERK_PROBE“/, voll);
  }
  for (const d of ['vivodepot.html', 'vivodepot-lesen.html']) {
    const funde = KI.messenText(fs.readFileSync(path.join(REPO, d), 'utf8'), d).filter((f) => f.art === 'ab-werk-platz');
    assert.deepEqual(funde.map((f) => f.gruppe), [], d + ': jeder Platz ist in der Quelle leer');
  }
});

/* ── Zwei Stände gegeneinander, im Wegwerf-Repo ──────────────────────────── */
function wegwerf(fn) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-sperre-'));
  const env = ohneGitUmgebung();
  const git = (...a) => { const r = spawnSync('git', ['-C', d, ...a], { encoding: 'utf8', env }); assert.equal(r.status, 0, a.join(' ') + '\n' + r.stderr); return r.stdout.trim(); };
  const schreiben = (p, t) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), t); };
  const commit = (n) => { git('add', '-A'); git('commit', '-q', '--no-gpg-sign', '-m', n); return git('rev-parse', 'HEAD'); };
  const lauf = (...a) => { const r = spawnSync(process.execPath, [WERKZEUG, '--repo', d, ...a], { encoding: 'utf8', env, cwd: d }); return { rc: r.status, aus: r.stdout + r.stderr }; };
  try {
    git('init', '-q', '-b', 'haupt'); git('config', 'user.email', 'probe@example.invalid'); git('config', 'user.name', 'Probe'); git('config', 'core.hooksPath', '/dev/null');
    schreiben(DATEI, FIXTURE);
    return fn({ d, git, schreiben, commit, lauf });
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
const TAUSCH = mit('border-radius: 9px; color: var(--ink);', 'color: #ff0000;');

test('[Kern-Sperre·Commit·Rot-Beweis] gestagter Tausch gegen HEAD ist rot, auch mit passend geschriebener Grundlinie', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  schreiben(KI.GRUNDLINIE_REL, KI.grundlinieText(BASIS)); commit('a');
  assert.equal(lauf('--gegen', 'HEAD', '--index').rc, 0);
  schreiben(DATEI, TAUSCH);
  schreiben(KI.GRUNDLINIE_REL, KI.grundlinieText(KI.grundlinieAus(ist(TAUSCH))));
  assert.equal(lauf('--gegen', 'HEAD', '--index').rc, 0, 'noch nicht gestagt');
  git('add', '-A');
  const r = lauf('--gegen', 'HEAD', '--index');
  assert.equal(r.rc, 1, r.aus);
  assert.match(r.aus, /gestaltung · vivodepot\.html:4 · <style> · farbe: .*#ff0000/);
  assert.equal(lauf().rc, 0, 'die Grundlinie allein sieht die angehobene Grundlinie nicht; dafür steht der Vergleich');
  assert.equal(lauf('--gegen', 'HEAD').rc, 1, 'auch der Arbeitsbaum');
}));

/* ── Eingebettete Bibliotheken: eine Fundstelle mit Namen, Nachweis ist das SBOM desselben Stands ── */
const LIB = '!function(){var t="' + 'x'.repeat(6000) + '",f="#ff0000",e="Bitte wählen Sie eine Datei"}();';
const libBlock = (inhalt, fassung = '1.0.0', name = 'beispiel-lib') => '<!-- @vd-lib name="' + name + '" version="' + fassung + '" license="MIT" status="inline" -->\n<script>\n' + inhalt + '\n</script>\n';
const mitLib = (...bloecke) => FIXTURE.replace('</body>', bloecke.join('') + '</body>');
const sbom = (...teile) => JSON.stringify({ components: teile.map(([inhalt, fassung = '1.0.0', name = 'beispiel-lib']) => ({ type: 'library', name, version: fassung,
  hashes: [{ alg: 'SHA-256', content: createHash('sha256').update('\n' + inhalt + '\n').digest('hex') }] })) });
/* Grundstand mit einer Bibliothek; danach wird `text` mit `nachweis` gestagt. → { gegen, grundlinie }: beide Prüfungen. */
const libLauf = (text, nachweis) => wegwerf(({ git, schreiben, commit, lauf }) => {
  schreiben(DATEI, mitLib(libBlock(LIB))); schreiben(KI.SBOM_REL, sbom([LIB])); schreiben('tools/x.js', ''); commit('a');
  assert.equal(lauf('--grundlinie-schreiben').rc, 0); commit('b');
  assert.equal(lauf().rc, 0);
  schreiben(DATEI, text); schreiben(KI.SBOM_REL, nachweis); git('add', '-A');
  return { gegen: lauf('--gegen', 'HEAD', '--index'), grundlinie: lauf() };
});
const LIB_NEU = LIB.replace('xxx', 'yyy');

test('[Kern-Sperre·Bibliothek·Gegenprobe] ein Update mit nachgezogenem Nachweis ist grün; die Bibliothek zählt genau einmal', () => {
  const r = libLauf(mitLib(libBlock(LIB_NEU, '1.1.0')), sbom([LIB_NEU, '1.1.0']));
  assert.equal(r.gegen.rc, 0, r.gegen.aus); assert.equal(r.grundlinie.rc, 0, r.grundlinie.aus);
  assert.equal(KI.messenText(mitLib(libBlock(LIB)), DATEI).length, KI.messenText(FIXTURE, DATEI).length + 1);
});
test('[Kern-Sperre·Bibliothek·Rot-Beweis] ein Update ohne passenden Nachweis ist rot: Prüfsumme, Fassung oder SBOM fehlt', () => {
  for (const n of [sbom([LIB]), sbom([LIB, '1.1.0']), sbom([LIB_NEU, '1.0.0']), sbom(), 'kein JSON']) {
    const r = libLauf(mitLib(libBlock(LIB_NEU, '1.1.0')), n);
    assert.equal(r.gegen.rc, 1, r.gegen.aus); assert.match(r.gegen.aus, /beispiel-lib 1\.1\.0 — kein passender Nachweis/); assert.equal(r.grundlinie.rc, 1, r.grundlinie.aus);
  }
});
test('[Kern-Sperre·Bibliothek·Rot-Beweis] eine zusätzliche Bibliothek und eine zweite Kopie sind rot, auch mit Nachweis', () => {
  for (const [text, n] of [
    [mitLib(libBlock(LIB), libBlock(LIB_NEU, '2.0.0', 'zweite-lib')), sbom([LIB], [LIB_NEU, '2.0.0', 'zweite-lib'])],
    [mitLib(libBlock(LIB), libBlock(LIB)), sbom([LIB])],
  ]) { const r = libLauf(text, n); assert.equal(r.gegen.rc, 1, r.gegen.aus); assert.match(r.gegen.aus, /1 neue Fundstelle/); assert.equal(r.grundlinie.rc, 1, r.grundlinie.aus); }
});
test('[Kern-Sperre·Bibliothek·Rot-Beweis] in der gepackten Zeile versteckter Text ist rot, auch mit nachgezogenem SBOM; ebenso Text vor und hinter dem Block', () => {
  const versteckt = LIB + 'var h="Bitte legen Sie jetzt eine Kopie an";';
  for (const n of [sbom([LIB]), sbom([versteckt])]) { const r = libLauf(mitLib(libBlock(versteckt)), n); assert.equal(r.gegen.rc, 1, r.gegen.aus); assert.match(r.gegen.aus, /beispiel-lib/); }
  const satz = '<p>Bitte legen Sie jetzt eine Kopie an</p>';
  for (const b of [libBlock(LIB).replace('-->\n', '-->' + satz + '\n'), libBlock(LIB).replace('</script>', '</script>' + satz)]) {
    const r = libLauf(mitLib(b), sbom([LIB])); assert.equal(r.gegen.rc, 1, r.gegen.aus); assert.equal(r.grundlinie.rc, 1, r.grundlinie.aus);
  }
});

/* Dieselbe Bibliothek im Ordner bibliotheken/, im Kern nur der Platz. `aendern` baut den nächsten Stand. */
const LIB_DATEI = 'bibliotheken/beispiel-lib.js';
const libText = (inhalt) => '\n' + inhalt + '\n';
const platzBlock = (inhalt, fassung = '1.0.0') => libBlock(inhalt, fassung).replace(libText(inhalt), () => '/* VD-BIBLIOTHEK beispiel-lib sha256-' + createHash('sha256').update(libText(inhalt)).digest('hex') + ' */');
const ordnerLauf = (aendern) => wegwerf(({ git, schreiben, commit, lauf }) => {
  schreiben(DATEI, mitLib(platzBlock(LIB))); schreiben(LIB_DATEI, libText(LIB)); schreiben(KI.SBOM_REL, sbom([LIB])); schreiben('tools/x.js', ''); commit('a');
  assert.equal(lauf('--grundlinie-schreiben').rc, 0); commit('b');
  assert.equal(lauf().rc, 0);
  aendern(schreiben); git('add', '-A');
  return { gegen: lauf('--gegen', 'HEAD', '--index'), grundlinie: lauf() };
});
const beideRot = (r, muster) => { assert.equal(r.gegen.rc, 1, r.gegen.aus); assert.match(r.gegen.aus, muster); };
test('[Kern-Sperre·Bibliotheksordner·Gegenprobe] nachgewiesene Datei und Platz im Kern zählen nicht, auch nach einem Update mit Nachweis', () => {
  const nachweis = () => true;
  assert.deepEqual(KI.messenText(libText(LIB), LIB_DATEI, 'js', nachweis), []);
  assert.equal(KI.messenText(mitLib(platzBlock(LIB)), DATEI, 'html', nachweis).length, KI.messenText(FIXTURE, DATEI).length);
  const r = ordnerLauf((s) => { s(LIB_DATEI, libText(LIB_NEU)); s(DATEI, mitLib(platzBlock(LIB_NEU, '1.1.0'))); s(KI.SBOM_REL, sbom([LIB_NEU, '1.1.0'])); });
  assert.equal(r.gegen.rc, 0, r.gegen.aus); assert.equal(r.grundlinie.rc, 0, r.grundlinie.aus);
});
test('[Kern-Sperre·Bibliotheksordner·Rot-Beweis] geänderte Bibliothek ohne neuen Nachweis, auch wenn kein Muster greift; anderer Inhalt bei gleicher Fassung', () => {
  for (const inhalt of [LIB_NEU, 'var a = b;']) {
    const r = ordnerLauf((s) => s(LIB_DATEI, libText(inhalt)));
    beideRot(r, /beispiel-lib — kein passender Nachweis/); assert.equal(r.grundlinie.rc, 1, r.grundlinie.aus);
  }
  beideRot(ordnerLauf((s) => { s(LIB_DATEI, libText(LIB_NEU)); s(DATEI, mitLib(platzBlock(LIB_NEU))); s(KI.SBOM_REL, sbom([LIB_NEU])); }), /anderer Inhalt bei gleicher Fassung/);
});
test('[Kern-Sperre·Bibliotheksordner·Rot-Beweis] eigene Datei im Ordner ohne Nachweis, auch im Unterordner und unter anderer Endung', () => {
  for (const [pfad, inhalt] of [['bibliotheken/eigenes.js', 'var a = b;'], ['bibliotheken/teil/beispiel-lib.js', libText(LIB)], ['bibliotheken/eigenes.css', '.a { color: #12ab34; }']]) {
    const r = ordnerLauf((s) => s(pfad, inhalt));
    beideRot(r, /neue Fundstelle/); assert.equal(r.grundlinie.rc, 1, pfad);
  }
});
test('[Kern-Sperre·Bibliotheksordner·Rot-Beweis] eine weitere Datei im Ordner bleibt neu, auch mit eigenem SBOM-Eintrag', () => {
  const eigenes = 'var inhalte = ["zz-probe"];';
  const mitEintrag = (s, text) => { const b = JSON.parse(sbom([LIB])); const e = JSON.parse(sbom([text])).components[0]; b.components.push({ ...e, name: 'inhalte' }); s(KI.SBOM_REL, JSON.stringify(b)); };
  const r = ordnerLauf((s) => { s('bibliotheken/inhalte.js', libText(eigenes)); mitEintrag(s, eigenes); });
  beideRot(r, /inhalte — weitere Bibliothek/);
});
test('[Kern-Sperre·Bibliotheksordner·Rot-Beweis] der Text der Bibliothek zurück im Kern; ein Platz mit fremder Prüfsumme oder fremdem Namen', () => {
  for (const block of [libBlock(LIB), platzBlock(LIB_NEU), platzBlock(LIB).replace('VD-BIBLIOTHEK beispiel-lib', 'VD-BIBLIOTHEK andere-lib')]) {
    const r = ordnerLauf((s) => s(DATEI, mitLib(block)));
    beideRot(r, /beispiel-lib/); assert.equal(r.grundlinie.rc, 1, r.grundlinie.aus);
  }
});

test('[Kern-Sperre·Commit·Rot-Beweis] neue Datei in neuem Ordner und Bereich aus bereiche.json', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  commit('a');
  schreiben('ganz-neu/seite.html', '<style>\n.x { margin: 4px; }\n</style>'); git('add', '-A');
  assert.match(lauf('--gegen', 'HEAD', '--index').aus, /ROT[^]*ganz-neu\/seite\.html:2/);
  assert.equal(lauf('--gegen', 'gibt-es-nicht').rc, 2, 'nicht messbar ist nicht grün');
  assert.equal(lauf('--gegen', 'HEAD', '--schreibfehler').rc, 2);
}));

test('[Kern-Sperre·Bereiche·Rot-Beweis] eine aus bereiche.json gestrichene Kennung öffnet den Kern auch später nicht', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  const liste = (...ids) => schreiben('bereiche/bereiche.json', JSON.stringify({ bereiche: ids.map((id) => ({ id })) }));
  schreiben(KI.GRUNDLINIE_REL, KI.grundlinieText(BASIS)); liste('probe-eins', 'probe-rest'); commit('Sperre');
  liste('probe-eins', 'probe-zwei', 'probe-rest'); commit('neuer Bereich');
  liste('probe-rest'); schreiben('zwischen.txt', 'x'); commit('gestrichen');
  schreiben('zwischen.txt', 'y'); commit('danach');
  for (const id of ['probe-eins', 'probe-zwei', 'probe-rest']) {
    schreiben('neu.js', "const x = '" + id + "';\n"); git('add', '-A');
    const r = lauf('--gegen', 'HEAD', '--index');
    assert.equal(r.rc, 1, id + ': ' + r.aus); assert.match(r.aus, /inhalte · neu\.js:1 [^]*bereich/);
  }
  schreiben('neu.js', "const x = 'probe-nie';\n"); git('add', '-A');
  assert.equal(lauf('--gegen', 'HEAD', '--index').rc, 0, 'Gegenprobe: ein Wort, das nie ein Bereich war');
}));

test('[Kern-Sperre·Commit·Gegenprobe] Verschieben, Entfernen und eine Datei außerhalb des Kerns sind grün', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  commit('a');
  const satz = '  el.textContent = "Bitte wählen Sie eine Datei aus";\n';
  schreiben(DATEI, FIXTURE.replace(satz, '').replace('function zwei() {', 'function zwei() {\n' + satz).replace('border-radius: 9px; ', ''));
  schreiben('tools/x.js', 'const a = "#ff0000";');
  git('add', '-A');
  const r = lauf('--gegen', 'HEAD', '--index');
  assert.equal(r.rc, 0, r.aus);
}));

test('[Kern-Sperre·Merge·Gegenprobe] was ein Elternteil schon trug, ist im Merge nicht neu', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  schreiben('zwei.css', '.a { margin: 1px; }'); commit('a');
  git('checkout', '-q', '-b', 'seite'); schreiben('zwei.css', '.a { margin: 1px; }\n.b { margin: 2px; }'); commit('b');
  git('checkout', '-q', 'haupt'); schreiben('x.txt', 'x'); commit('c');
  git('merge', '-q', '--no-commit', '--no-ff', 'seite');
  assert.equal(lauf('--gegen', 'HEAD', '--index').rc, 0);
}));

test('[Kern-Sperre·Push·Rot-Beweis] --ab-sperre zählt ab dem Commit, der die Marke einführt; davor nichts, danach alles', () => wegwerf(({ schreiben, commit, lauf }) => {
  const a = commit('a');
  schreiben(DATEI, TAUSCH); const b = commit('vor der Sperre');
  assert.equal(lauf('--gegen', a, '--rev', b, '--ab-sperre').rc, 0, 'die Sperre gilt noch nicht');
  schreiben(KI.GRUNDLINIE_REL, KI.grundlinieText(KI.grundlinieAus(ist(TAUSCH)))); const c = commit('Sperre');
  assert.equal(lauf('--gegen', a, '--rev', c, '--ab-sperre').rc, 0, 'was vor der Sperre kam, zählt nicht');
  schreiben(DATEI, TAUSCH.replace('#ff0000', '#00ff00')); const e = commit('nach der Sperre');
  for (const basis of [a, c]) assert.equal(lauf('--gegen', basis, '--rev', e, '--ab-sperre').rc, 1, basis);
  assert.equal(lauf('--gegen', 'sperre', '--rev', e).rc, 1);
  assert.equal(lauf('--gegen', 'sperre', '--rev', c).rc, 0);
}));

test('[Kern-Sperre·Grundlinie·Rot-Beweis] --grundlinie-schreiben senkt, hebt aber nie an und nimmt keinen Tausch', () => wegwerf(({ d, schreiben, commit, lauf }) => {
  schreiben(KI.GRUNDLINIE_REL, KI.grundlinieText(BASIS)); commit('a');
  schreiben(DATEI, TAUSCH);
  assert.equal(lauf('--grundlinie-schreiben').rc, 1);
  assert.equal(fs.readFileSync(path.join(d, KI.GRUNDLINIE_REL), 'utf8'), KI.grundlinieText(BASIS));
  schreiben(DATEI, mit('border-radius: 9px; ', ''));
  assert.equal(lauf().rc, 1, 'gesunken, Grundlinie alt');
  assert.equal(lauf('--grundlinie-schreiben').rc, 0);
  assert.equal(lauf().rc, 0);
}));

/* ── Klasse format-code ──────────────────────────────────────────────────── */
const formatCodeAus = (code, datei = 'probe.js') => KI.messenText(code, datei).filter((f) => f.klasse === 'format-code').map((f) => f.art + ' ' + f.auszug);
test('[Kern-Sperre·Format-Code·Rot-Beweis] eine Funktion, die ein bestimmtes Format oder Dokument kennt, ist ein Fund', () => {
  for (const [code, fund] of [
    ['function vcardSchreiben(a) {\n  return a;\n}', 'format vcardSchreiben'],
    ['function parseXMeld(a) { return a; }', 'format parseXMeld'],
    ['const FHIR_TABELLE = [];', 'format FHIR_TABELLE'],
    // Neben und in einer Liste von Bildtypen zählt jedes Formatwort weiter, `bmp` außerhalb davon auch.
    ["const BILD = /^data:image\\/(?:png|bmp);base64,/.test(d) && lies('bmp');", 'format-bezug BILD'],
    ['const BILD = /^image\\/(?:png|fhir|bmp)$/;', 'format-bezug BILD'],
    ["const T = ['bmp'];", 'format-bezug T'],
    ["function plan(d) {\n  return bmpLesen(d) || 'image/bmp';\n}", 'format-bezug plan'],
    // Nach dem Bildtyp folgt kein Zeichen eines Namens: Buchstabe, Ziffer, `_`, `$`, auch am Ende einer Auswahl.
    ...['Lesen', 'Ä', '_plan', '$plan', '|bmpLesen', '|png|bmp_plan'].map((rest) => ["const T = 'image/bmp" + rest + "';", 'format-bezug T']),
    ['function notfallkarteModell() { return 1; }', 'dokument notfallkarteModell'],
    ['function zeichneRechnung(doc, m) {\n  doc.text(m.titel, 1, 2);\n}', 'seitenaufbau zeichneRechnung'],
    ['function alles(d) {\n  return fhirIpsBundle(d);\n}', 'format-bezug alles'],
    ["function alles(d) {\n  return d === 'notfallkarte';\n}", 'dokument-bezug alles'],
  ]) assert.deepEqual(formatCodeAus(code), [fund], code);
});
test('[Kern-Sperre·Format-Code·Gegenprobe] Motor, allgemeines Zeichnen und Prüfung sind keiner', () => {
  for (const code of ['function formatAusgabeBauen(m) {\n  return m.schreiber(m);\n}', 'function pdfZeilenZeichnen(doc, z) {\n  doc.text(z, 1, 2);\n}',
    'function drawFlowSheet(doc, m) {\n  doc.text(m, 1, 2);\n}', 'function _x509KettePruefen(k) { return k; }', 'async function lesen(d) { return d.text(); }',
    'const BILD = /^data:image\\/(?:png|jpeg|gif|webp|bmp|avif);base64,/;', "const BILD = ['image/png', 'image/bmp'];",   // der Bildtyp, nicht der Medikationsplan
    '// vcard\nfunction frei() { return 1; }']) assert.deepEqual(formatCodeAus(code), [], code);
  const abdruck = (rumpf) => KI.messenText('function vcardSchreiben(a) {\n  ' + rumpf + '\n}', 'probe.js').filter((f) => f.klasse === 'format-code').map((f) => f.abdruck);
  assert.deepEqual(abdruck('return a;'), abdruck('return a + 1;'), 'ein Umbau im Rumpf ist nicht neu');
});

/* ── Namen ohne Anführungszeichen, zusammengesetzte Texte ────────────────── */
const funde = (code) => KI.messenText(code, 'probe.js').map((f) => f.klasse + ' ' + f.art + ' ' + f.auszug);
const mitFeldern = (fn) => () => {
  const katalog = JSON.stringify({ felder: ['personal.probeDatum/probe_ort', 'personal.probe'].map((kennung) => ({ kennung, bereich: 'personal' })) });
  assert.deepEqual(KI.felderAus(katalog), ['probeDatum', 'probe_ort', 'probe']);
  KI.felderSetzen(KI.felderAus(katalog));
  try { fn(); } finally { KI.felderSetzen(); }
};
test('[Kern-Sperre·Namen·Rot-Beweis] Feld und Bereich ohne Anführungszeichen sind ein Fund', mitFeldern(() => {
  for (const [code, fund] of [
    ['const a = p.probeDatum;', 'feld-name probeDatum'], ['const a = p?.probeDatum;', 'feld-name probeDatum'], ['const a = p\n  .probe_ort;', 'feld-name probe_ort'],
    ['speichern({ a: 1, probeDatum: x });', 'feld-name probeDatum'], ['const { a, probeDatum } = p;', 'feld-name probeDatum'], ['const t = `${p.probeDatum}`;', 'feld-name probeDatum'],
    ['const a = d.insurance.x;', 'bereich-name insurance'], ['speichern({ insurance: x });', 'bereich-name insurance'],
  ]) assert.deepEqual(funde(code), ['inhalte ' + fund], code);
}));
test('[Kern-Sperre·Namen·Gegenprobe] Text, Kommentar, Argument, eigener Name und ein Feld, das der Katalog nicht kennt, sind keiner', mitFeldern(() => {
  for (const code of ['// p.probeDatum', "const a = 'p.probeDatum';", 'const a = /p.probeDatum/;', 'lesen(a, probeDatum);', 'const probeDatum = 1;', 'const a = p.probeDatumNeu;',
    'const a = p.anderesFeld;', 'const a = p.probe;']) assert.deepEqual(funde(code), [], code);
  KI.felderSetzen();
  assert.deepEqual(funde('const a = p.probeDatum;'), [], 'die Namen kommen aus dem Katalog');
}));
test('[Kern-Sperre·Namen·Rot-Beweis] ein Feldname aus einem Wort zählt an einem Bereichsobjekt, sonst nicht', mitFeldern(() => {
  for (const code of ['const a = d.sektoren[x].probe;', 'const a = ((d && d.sektoren && d.sektoren[x]) || {}).probe;', 'const s = (d.sektoren && d.sektoren[x]) || {};\nzeigen(s.probe);',
    'function eins() {\n  const s = d.sektoren[x] ? d.sektoren[x] : null;\n  return s?.probe;\n}']) assert.deepEqual(funde(code), ['inhalte feld-name probe'], code);
  for (const code of ['const a = d.insurance.probe;', "const a = d['insurance'].probe;", 'function eins() {\n  const s = d.insurance || {};\n  zeigen(s.probe);\n}']) assert.ok(funde(code).includes('inhalte feld-name probe'), code);
  for (const code of ['const s = d.sektoren[x];\nzeigen(s.anderes, e.probe);', 'function eins() { const s = d.sektoren[x]; }\nfunction zwei(s) { return s.probe; }', 'const a = d.sektoren[x].probe();',
    'const a = d.sektoren[x][y].probe;', 'const a = Object.keys(d.sektoren).probe;']) assert.deepEqual(funde(code), [], code);
}));
test('[Kern-Sperre·Namen·Rot-Beweis] --gegen liest die Felder aus dem Katalog des Stands', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  schreiben('bereiche/feldkatalog.json', '{"felder":[{"kennung":"personal.probeDatum"}]}'); commit('Katalog');
  schreiben('neu.js', 'const a = p.probeDatum;'); git('add', '-A');
  const r = lauf('--gegen', 'HEAD', '--index');
  assert.equal(r.rc, 1, r.aus); assert.match(r.aus, /probeDatum/);
  schreiben('neu.js', 'const a = p.anderesFeld;'); git('add', '-A');
  assert.equal(lauf('--gegen', 'HEAD', '--index').rc, 0);
}));
test('[Kern-Sperre·Zusammengesetzt·Rot-Beweis] ein geteilter Text zählt wie am Stück', () => {
  for (const code of ["a('Reise' + 'pass');", "a('Rei' + 'se' + 'pass');", "a(('Reise') + 'pass');", "a('Reise' +\n  'pass');", "a(['Reise', 'pass'].join(''));", "a('Reise'.concat('pass'));", "a(['Reise',\n  'pass']);", "a(`Reise` + \"pass\");"]) {
    assert.deepEqual(funde(code), ['rechtsraum dokument Reisepass'], code);
  }
  assert.deepEqual(funde("a('insur' + 'ance');"), ["inhalte bereich 'insurance'"]);
  assert.ok(funde("a('Bitte ' + 'warten Sie');").includes('sprache fest Bitte warten Sie'));
});
test('[Kern-Sperre·Zusammengesetzt·Gegenprobe] was ein Teil schon ergab, zählt einmal; Text mit Variable dazwischen bleibt getrennt', () => {
  assert.deepEqual(funde("a('Reisepass' + '.');"), ['rechtsraum dokument Reisepass']);
  for (const code of ["a('Reisep' + x + 'ass');", "a('Reisep', 'ass');", "a(['titel', 'zeile']);", "a('<b>' + '</b>');", "// 'Reise' + 'pass'"]) assert.deepEqual(funde(code), [], code);
});

/* ── Zeichencodes und geteilte Kennungen ─────────────────────────────────── */
test('[Kern-Sperre·Zeichencode·Rot-Beweis] ein sichtbares Zeichen als Nummer zählt, und die Zeile zählt wie mit dem Zeichen selbst', () => {
  for (const [code, fund] of [["a('\\u2713');", '\\u2713'], ["a('x \\u{2192} y');", '\\u{2192}'], ["a('\\x40');", '\\x40'], ['a(/[\\u2610]/);', '\\u2610'], ["a('&#x2713;');", '&#x2713;'], ["a('&#8594;');", '&#8594;'],
    ['a(String.fromCharCode(50, 100));', 'String.fromCharCode(50, 100)'], ['a(String.fromCodePoint(0x2713));', 'String.fromCodePoint(0x2713)']]) {
    assert.ok(funde(code).includes('gestaltung zeichencode ' + fund), code + ' → ' + funde(code).join(' | '));
  }
  assert.ok(funde("a('Reisep\\u0061ss');").includes('rechtsraum dokument Reisepass'));
  assert.ok(funde('a(String.fromCharCode(82, 101, 105, 115, 101, 112, 97, 115, 115));').includes('rechtsraum dokument Reisepass'));
});
test('[Kern-Sperre·Zeichencode·Gegenprobe] Unsichtbares, Bereiche in Mustern, HTML-Schutz, berechnete Codes und maskierte Schreibweisen', () => {
  for (const code of ["a('\\u0000' + b);", "a('\\u00A0\\u200E\\uFEFF');", 'a(/[\\u0000-\\u001f\\u2610-\\u2612]/);', "a('&#39;&#60;');", 'a(String.fromCharCode(b[i]));', "a('\\\\u2713');", "a('✓');", "// '\\u2713'"]) assert.deepEqual(funde(code), [], code);
});
test('[Kern-Sperre·Geteilte Kennung] Rot-Beweis und Gegenprobe', () => {
  assert.deepEqual(funde("a('studio:probe.' + 'teil.' + b);"), ['inhalte geteilte-kennung studio:probe.teil.']);
  assert.deepEqual(funde("a(['probe', 'teil'].join('.'));"), ['inhalte geteilte-kennung probe.teil']);
  for (const code of ["a('studio:probe.teil.' + b);", "a('v1.0' + '.' + b);", "a('eins ' + 'zwei.drei');", "a('<b>' + '</b>');"]) assert.deepEqual(funde(code), [], code);
});

/* ── Feste Gestaltung und Fachkennungen im Skript ────────────────────────── */
test('[Kern-Sperre·Skript-Gestaltung·Rot-Beweis] Umbruch, SVG-Form, Maß, Kontrast, QR-Bildpunkte, Blattformat und Ersatzschrift zählen', () => {
  for (const [code, fund] of [
    ["a(matchMedia('(max-width:767px)'));", 'umbruch (max-width:767px)'], ["const S = '(min-width: 48em)';", 'umbruch (min-width: 48em)'],
    [`a('<rect x="0" y="0" width="48"/>');`, 'svg-form <rect x="0" y="0" width="48"/>'], [`a('<path d="M 16 22 v 6 z"/>');`, 'svg-form <path d="M 16 22 v 6 z"/>'],
    [`a('<svg viewBox="0 0 760 124">');`, 'svg-form <svg viewBox="0 0 760 124">'], [`a('<g stroke-width="2.5">');`, 'svg-form <g stroke-width="2.5">'],
    ['function a() {\n  const rand = 8;\n}', 'mass rand = 8'], ['const PROBE_MIN_KONTRAST = 4.5;', 'kontrast PROBE_MIN_KONTRAST = 4.5'],
    ['a(q.createDataURL(4, rand(4)));', 'qr-bildpunkte .createDataURL(4'], ["a({ unit: 'mm', format: 'a4' });", "blattformat format: 'a4'"], ["a(teile.concat(['sans-serif']));", "schriftfamilie 'sans-serif'"],
  ]) assert.deepEqual(funde(code), ['gestaltung ' + fund], code);
  assert.deepEqual(funde('function a() {\n  const schrift = 18, zeilenHoehe = 24;\n}'), ['gestaltung mass schrift = 18', 'gestaltung mass zeilenHoehe = 24']);
  assert.notDeepEqual(funde(`a('<rect x="1" rx="6"/>');`), funde(`a('<rect x="1" rx="7"/>');`), 'jedes Maß der Form gehört zum Fund');
});
test('[Kern-Sperre·Skript-Gestaltung·Gegenprobe] Abfrage ohne Maß, Rahmen aus dem Modul, Null, gerechneter Wert und Grenze sind keiner', () => {
  for (const code of ["a(matchMedia('(prefers-color-scheme: dark)'));", `a('<svg viewBox="0 0 ' + raster + '" width="' + s + '">');`, `a('<use href="#marke"/>');`, 'function a() {\n  let rand = 0;\n}',
    "function a() {\n  const rand = mass('rand');\n}", 'function a() {\n  const rand = 8 * s;\n}', 'a(q.createDataURL(punkte, rand(punkte)));', 'a({ format: blattformat() });', 'const PROBE_ZEILEN_HOECHSTENS = 100;']) assert.deepEqual(funde(code), [], code);
});
test('[Kern-Sperre·Fachkennung] amtliche Kennung, Ländercode, Einheit und Element eines Standards; Rot-Beweis und Gegenprobe', () => {
  for (const [code, fund] of [["if (typ === 'iban') a();", "rechtsraum kennung 'iban'"], ["a('kvnr-fehlt');", "rechtsraum kennung 'kvnr-fehlt'"], ["a('ohne-ust-idnr');", "rechtsraum kennung 'ohne-ust-idnr'"],
    ["if (teil === 'UK') a();", "rechtsraum land 'UK'"], ["a(['mg']);", "inhalte einheit 'mg'"], ['a(/<(prefix|base-unit)/);', 'formate fachelement base-unit']]) assert.deepEqual(funde(code), [fund], code);
  for (const code of ["a('ibanisch');", "a('ES');", "if (art === 'IT-Abteilung') a();", "a(b + 'px');", "a('mm');", 'a(/<(prefix|unit)/);']) assert.deepEqual(funde(code), [], code);
});

/* ── Altersgrenzen und Fristen als Zahl ──────────────────────────────────── */
test('[Kern-Sperre·Frist·Rot-Beweis] eine feste Altersgrenze oder Frist zählt im Vergleich, als Angabe und in der Rechnung', () => {
  for (const [code, fund] of [
    ['function probeFrist(a){ return a > 18; }', 'a > 18'], ['function a(b) { return b >= 18; }', 'b >= 18'], ['if (18 <= b) a();', '18 <= b'], ['if (alter < 16) a();', 'alter < 16'],
    ['if (alter === 17) a();', 'alter === 17'], ['if (p.alterInJahren(heute) >= 65) a();', 'p.alterInJahren(heute) >= 65'], ['if (tageBis(x) <= 30) a();', 'tageBis(x) <= 30'],
    ['const istVolljaehrig = (g) => g >= 17;', 'g >= 17'], ['const PROBE_ABLAUF_MONATE = 24;', 'PROBE_ABLAUF_MONATE = 24'], ['a({ vorlaufTage: 14 });', 'vorlaufTage: 14'],
    ["a({ 'monate': 120 });", 'monate : 120'], ['const n = x.monate || 12;', 'monate || 12'], ['const PROBE_TAGE = [30, 7];', 'PROBE_TAGE = [30, 7]'], ['a(inTagen(30));', 'inTagen(30'],
    ['d.setUTCMonth(d.getUTCMonth() + 18);', '.getUTCMonth() + 18'], ['const X = 7 * 24 * 3600;', '7 * 24 * 3600'], ['const e = start + 14 * 86400000;', '14 * 86400000'],
    ['const PROBE_GUELTIG_MS = 24 * 60 * 60 * 1000;', '24 * 60 * 60 * 1000'],
  ]) assert.deepEqual(funde(code), ['rechtsraum frist ' + fund], code);
});
test('[Kern-Sperre·Frist·Gegenprobe] Umrechnung, Kalender, Zähler, Länge, Technik und ein Wert aus dem Modul sind keine', () => {
  for (const code of ['if (monat > 12) a();', 'if (tag <= 31) a();', 'const PROBE_TAG_MS = 24 * 60 * 60 * 1000;', 'a(tage / 7);', 'const t = ms / 86400000;', 'if (monate % 12 !== 0) a();',
    'd.setDate(d.getDate() + wochen * 7);', 'd.setUTCDate(d.getUTCDate() + 1);', 'for (let i = 0; i < 18; i++) a();', 'if (x.length > 18) a();', 'if (tiefe > 18) a();', 'if (b[i] < 16) a();',
    'const PROBE_FRIST_MS = 10 * 60 * 1000;', 'if (r.monate < 1 || r.monate > 1200) a();', 'if (tage > 1) a();', 'if (alter >= grenze) a();', 'a({ tage: tage });', 'const s = Math.floor(ms / 1000);']) assert.deepEqual(funde(code), [], code);
});
test('[Kern-Sperre·Frist·Grenze] ohne ein Wort dafür im Namen bleibt die Zahl grün; steht im Kopf des Werkzeugs', () => {
  for (const code of ['function a(b) { return b > 16; }', 'const SCHWELLE = 18;', 'if (b === 18) a();']) assert.deepEqual(funde(code), [], code);
});

/* ── Quelldateien ────────────────────────────────────────────────────────── */
const KOPFZEILE = '/* Probe.\n   Standard: Beispiel 1.0\n*/\n';
const QUELLE = KOPFZEILE + "function source_probe() {\n  'use strict';\n  function vcardLesen(a) { return a; }\n  return Object.freeze({ vcardLesen: vcardLesen });\n}\n";
const FORMAT_QUELLE = KOPFZEILE + "function format_vcard(kernel) {\n  return kernel;\n}\n";
const summe = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const PLATZ = (p) => '<script>\n/* SOURCE-FILE:BEGIN ' + p + ' */\nconst PROBE = null;\n/* SOURCE-FILE:END */\n</script>\n';
const PLATZ_FORMAT = '<script>\n/* FORMAT-CODE:BEGIN */\nconst FORMAT_CODE_FILES = Object.freeze({});\n/* FORMAT-CODE:END */\n</script>\n';
const quellenStand = (schreiben, { pfad = 'checks/probe.js', inhalt = QUELLE, sha = summe(QUELLE), platz = pfad } = {}) => {
  schreiben('checks/probe.js', inhalt);
  schreiben('tools/source-files.json', JSON.stringify({ modulTyp: 'sourceFiles', files: [{ path: pfad, sha256: sha }] }, null, 1) + '\n');
  schreiben('app.html', platz ? PLATZ(platz) : '<p></p>');
};
const quellFunde = (d) => KI.messen(d).filter((f) => f.datei === 'checks/probe.js' || f.datei.startsWith('formats/')).map((f) => f.klasse);

test('[Kern-Sperre·Quelldatei·Gegenprobe] verzeichnet, Prüfsumme passt, eine Anwendung trägt die Stelle: Format-Code zählt dort nicht', () => wegwerf(({ d, schreiben }) => {
  quellenStand(schreiben);
  schreiben('formats/vcard.js', FORMAT_QUELLE); schreiben('formats/formats.json', JSON.stringify({ modulTyp: 'formatCode', files: [{ format: 'vcard', sha256: summe(FORMAT_QUELLE) }] }, null, 2) + '\n'); schreiben('kern.html', PLATZ_FORMAT);
  assert.deepEqual(quellFunde(d), []);
}));

test('[Kern-Sperre·Quelldatei·Rot-Beweis] ohne Eintrag, mit falscher Prüfsumme oder ohne Stelle zählt sie; andere Klassen zählen immer', () => wegwerf(({ d, schreiben }) => {
  for (const [was, lage] of [['nicht im Verzeichnis', { pfad: 'checks/andere.js', platz: 'checks/probe.js' }], ['andere Prüfsumme', { sha: summe('x') }], ['keine Stelle', { platz: null }], ['Stelle einer anderen Datei', { platz: 'checks/probe.js.alt' }]]) {
    quellenStand(schreiben, lage);
    assert.deepEqual(quellFunde(d), ['format-code'], was);
  }
  const mitText = QUELLE.replace('return a;', "return 'Bitte wählen Sie eine Datei aus';");
  quellenStand(schreiben, { inhalt: mitText, sha: summe(mitText) });
  assert.deepEqual(quellFunde(d), ['sprache']);
  quellenStand(schreiben);
  schreiben('formats/vcard.js', FORMAT_QUELLE); schreiben('kern.html', PLATZ_FORMAT);
  assert.deepEqual(quellFunde(d), ['format-code'], 'der Ordner formats/ allein genügt nicht');
}));

test('[Kern-Sperre·Quelldatei·Standard] Eigenschaften des Standards sind dort Format-Wissen; Rot-Beweis: ohne Angabe, falsch genannt, außerhalb, und jedes andere Feld', () => wegwerf(({ d, schreiben }) => {
  schreiben('bereiche/feldkatalog.json', JSON.stringify({ felder: ['personal.validUntil', 'personal.probeDatum'].map((kennung) => ({ kennung, bereich: 'personal' })) }));
  const VC = 'W3C Verifiable Credentials Data Model 2.0';
  const datei = (kopf, rumpf = 'a.validUntil') => kopf + QUELLE.replace('return a;', 'return ' + rumpf + ';');
  const mit = (inhalt, lage) => { quellenStand(schreiben, { inhalt, sha: summe(inhalt), ...lage }); return quellFunde(d); };
  const KOPF = '/* probe.js: a proof.\n   Standard: ' + VC + ' */\n';
  assert.deepEqual(mit(datei(KOPF)), []);
  assert.deepEqual(mit(datei('')), ['inhalte'], 'ohne Angabe');
  assert.deepEqual(mit(datei(KOPF.replace('2.0', '9.0'))), ['inhalte'], 'unbekannter Standard');
  assert.deepEqual(mit(datei('') + '/* Standard: ' + VC + ' */\n'), ['inhalte'], 'nur im Kopf der Datei');
  assert.deepEqual(mit(datei(KOPF, 'a.probeDatum')), ['inhalte'], 'ein anderes Feld des Depots');
  assert.deepEqual(mit(datei(KOPF, 'a.insurance.validUntil')), ['inhalte'], 'der Bereich des Depots');
  assert.deepEqual(mit(datei(KOPF), { platz: null }).sort(), ['format-code', 'inhalte'], 'keine Quelldatei');
}));

test('[Kern-Sperre·Quelldatei·Rot-Beweis] --gegen: wer den Eintrag streicht, macht die unveränderte Datei zum Fund', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  quellenStand(schreiben); commit('Quelldatei');
  schreiben('app.html', PLATZ('checks/probe.js') + '<p></p>'); git('add', '-A');
  assert.equal(lauf('--gegen', 'HEAD', '--index').rc, 0);
  schreiben('tools/source-files.json', '{"modulTyp":"sourceFiles","files":[]}'); git('add', '-A');
  const r = lauf('--gegen', 'HEAD', '--index');
  assert.equal(r.rc, 1, r.aus); assert.match(r.aus, /checks\/probe\.js/);
}));

/* ── Klasse modul-kennung (24.12.2026) ───────────────────────────────────── */
const MODUL = JSON.stringify({ modulTyp: 'formatEintrag', format: 'probe-format', import: { id: 'probe-format' } });
const MODUL_2 = JSON.stringify({ modulTyp: 'lebenslagen', anlaesse: [{ id: 'umzugsprobe' }], themen: [{ id: 'hilfe-probe' }], felder: [{ id: 'probeFeld' }, { id: 'name' }],
  motoren: [{ motor: 'zz' }], wizards: ['abcwiz', 'defwiz'], ereignisse: ['probetod'], tabelle: { 'probe-schluessel': { x: 1 } }, wert: 'probewert' });
const MODUL_3 = JSON.stringify({ modulTyp: 'bereich', optionen: [{ wert: 'getrenntprobe' }] });
const mitKennungen = (fn) => () => { KI.kennungenSetzen(...[MODUL, MODUL_2, MODUL_3].map(KI.kennungenAus)); try { return fn(); } finally { KI.kennungenSetzen([]); } };
const kennungsFunde = (zeile, datei = DATEI) => KI.messenText(FIXTURE.replace('function zwei()', () => zeile + '\nfunction zwei()'), datei).filter((f) => f.klasse === 'modul-kennung').map((f) => f.auszug);
const FEST = {
  'Aufruf': ["flowImport('probe-format');", ['probe-format']],
  'Vergleich': ["const a = id === 'probe-format';", ['probe-format']],
  'Muster': ['const a = /probe-format/.test(t);', ['probe-format']],
  'zusammengesetzt': ["const a = 'probe-' + 'format';", ['probe-format']],
  'Rückfall': ["const a = o.x || 'probeFeld';", ['probeFeld']],
  'Verteiler nach Kennung': ["const a = { 'probe-format': eins };", ['probe-format']],
  'Name nach dem Punkt': ['const a = o.probeFeld;', ['probeFeld']],
  'Attribut im Text': ["const a = '<b data-x=\"probe-format\">';", ['probe-format']],
  'Textschlüssel': ["const a = lesen('hilfe:hilfe-probe.titel');", ['hilfe:hilfe-probe.titel']],
  'einzelnes Wort am Merkmal id': ["const a = x.id !== 'umzugsprobe';", ['umzugsprobe']],
  'einzelnes Wort links': ["const a = 'umzugsprobe' === x.anlassId;", ['umzugsprobe']],
  'einzelnes Wort als Textschlüssel': ["const a = lesen('anlass:umzugsprobe.titel');", ['anlass:umzugsprobe.titel']],
  'Motor nach Name der Funktion': ["const a = vorsorgeMotor('zz');", ['zz']],
  'Ereignis nach Name des Parameters': ["function merken(ereignisTyp) { return ereignisTyp; }\nconst a = merken('probetod');", ['probetod']],
  'Auswahl': ["const a = wert === 'getrenntprobe';", ['getrenntprobe']],
  'Konstante nach ihrem Namen': ["const PROBE_WIZARD_IDS = ['abcwiz', 'fremd'];", ['abcwiz']],
  'Konstante aus einer Art': ["const PROBE_LISTE = ['abcwiz', 'defwiz'];", ['abcwiz', 'defwiz']],
  'Konstante, in der eine zählt': ["const PROBE_START = ['umzugsprobe', 'probe-format'];", ['umzugsprobe', 'probe-format']],
};
test('[Kern-Sperre·Modul-Kennung·Rot-Beweis] eine Kennung aus einem Modul ist an jeder Stelle ein Fund, auch als Muster, zusammengesetzt und in einer Liste', mitKennungen(() => {
  for (const [name, [zeile, soll]] of Object.entries(FEST)) assert.deepEqual(kennungsFunde(zeile).sort(), [...soll].sort(), name);
  assert.deepEqual(kennungsFunde('const a = 1;'), []);
  const html = FIXTURE.replace('</body>', '<div data-ziel="probe-format"></div>\n</body>');
  assert.deepEqual(KI.messenText(html, DATEI).filter((f) => f.klasse === 'modul-kennung').map((f) => f.auszug), ['probe-format'], 'im HTML');
}));
test('[Kern-Sperre·Modul-Kennung·Rot-Beweis] in Kern, Lese-App und Studio, je Datei gegen die Grundlinie', mitKennungen(() => {
  for (const datei of ['vivodepot.html', 'vivodepot-lesen.html', 'vivodepot-studio.html']) {
    const vorher = KI.grundlinieAus(ist(FIXTURE, datei));
    const fehler = KI.pruefen(ist(vor("starten('probe-format');"), datei), vorher);
    assert.equal(fehler.length, 1, datei); assert.match(fehler[0], new RegExp('^modul-kennung · ' + datei.replace('.', '\\.') + ': neuer Treffer im Kern'));
  }
}));
test('[Kern-Sperre·Modul-Kennung·Gegenprobe] allgemeine Wörter, Schnittstellen und die Rolle sind keiner', mitKennungen(() => {
  for (const zeile of ["const a = lesen('name');", "if (k === 'name') eins();", "const a = o.umzugsprobe || 'name';", 'const a = o.name;', "const a = tabelle('probe-schluessel');", "const a = typeof x.id === 'name';",
    "const a = x.art === 'umzugsprobe';", "const a = importWithRole('earlier');", "// flowImport('probe-format')", "const a = wert === 'probewert';", "const a = { probeFeld: 1 };", "const a = 'probe-formate';",
    "const PROBE_ARTEN = ['name', 'form'];", "const a = lesen('seite:name.text');"]) assert.deepEqual(kennungsFunde(zeile), [], zeile);
}));
/* Regel 3: ein einzelnes Wort, dem ein Modul eine feste Bedeutung gibt, zählt auch dort, wo der Name daneben nichts sagt. */
const FEST_MODULE = [{ modulTyp: 'bereich', sektionen: [{ id: 's' }], bereiche: { probelage: { cluster: 'probegruppe', sektionen: [{ felder: [{ id: 'f', typ: 'probe-zimmer' }] }] } } },
  { modulTyp: 'inhalt', inhalt: 'probe', eintraege: { aufgeloest: ['altlage'], orte: { listeFeld: 'motorfeld', artUnterfeld: 'zeilenart', person: 'person' }, stammText: { id: 'probeRegister' }, cluster: { probelage: 'zuordnungsgruppe' } } },
  { modulTyp: 'inhalt', inhalt: 'probe-filters', eintraege: { witwerprobe: { x: 1 } } }, { modulTyp: 'lebenslagen', anlaesse: [{ id: 'umzugsprobe' }] },
  { modulTyp: 'formatEintrag', format: 'probe-format', richtung: ['export', 'probe-ausgeben'] }].map((m) => KI.kennungenAus(JSON.stringify(m)));
const mitFest = (fn) => () => { KI.kennungenSetzen(...FEST_MODULE); try { return fn(); } finally { KI.kennungenSetzen([]); } };
const FESTE_BEDEUTUNG = {
  'Tabellenschlüssel': ['const a = { probelage: eins };', ['probelage']],
  'Tabellenschlüssel in Anführungszeichen': ["const a = { 'probelage': eins };", ['probelage']],
  'erstes Argument': ["const a = lesen('probelage');", ['probelage']],
  'früherer Bereich': ["const a = lesen('altlage');", ['altlage']],
  'Vergleich mit einem Namen, der nichts sagt': ["if (k === 'motorfeld') eins();", ['motorfeld']],
  'Rückfall': ["const a = o.x || 'motorfeld';", ['motorfeld']],
  'Rückfall mit ??': ["const a = o.x ?? 'motorfeld';", ['motorfeld']],
  'Unterfeld einer Zeile als Schlüssel': ["const a = { zeilenart: 'x' };", ['zeilenart']],
  'Merkmal mit Feld im Namen': ["const a = { listenFeld: 'motorfeld' };", ['motorfeld']],
  'Auswahlregel als Rückgabewert': ["function a() { return 'witwerprobe'; }", ['witwerprobe']],
  'Lebenslage im Vergleich': ["const a = b === 'umzugsprobe';", ['umzugsprobe']],
  'Gruppe der Bereiche': ["const a = b === 'probegruppe';", ['probegruppe']],
  'Gruppe aus der Zuordnung der Bereiche': ["const a = b === 'zuordnungsgruppe';", ['zuordnungsgruppe']],
  'Dokumenttyp': ["const a = ['probe-zimmer'];", ['probe-zimmer']],
  'Richtung': ["const a = hat(m, 'probe-ausgeben');", ['probe-ausgeben']],
  'Textschlüssel mit der Kennung als Stamm': ["const a = lesen('probeRegister.label');", ['probeRegister.label']],
};
test('[Kern-Sperre·Modul-Kennung·Rot-Beweis] feste Bedeutung: jede Form, in der ein einzelnes Wort wieder hineinkäme, ist ein Fund', mitFest(() => {
  for (const [name, [zeile, soll]] of Object.entries(FESTE_BEDEUTUNG)) assert.deepEqual(kennungsFunde(zeile), soll, name);
}));
test('[Kern-Sperre·Modul-Kennung·Gegenprobe] feste Bedeutung: der Name der Rolle, eine andere Art und die Wörter des Kerns sind keiner', mitFest(() => {
  for (const zeile of ["const a = lesen('person');", "const a = b === 'person';", "const a = x.typ === 'probelage';", "const a = modus === 'probelage';", "const a = hat(m, 'export');", 'const a = { motorfeld: 1 };',
    "const a = { text: 'probelage' };", "// lesen('probelage')"]) assert.deepEqual(kennungsFunde(zeile), [], zeile);
}));

/* Regel 4 (24.12.2026): ein Bereich oder Feld, das nur Dateien älterer Fassungen tragen. */
const FRUEHER_MODULE = [
  { modulTyp: 'inhalt', inhalt: 'zuordnung', eintraege: [{ kennungAlt: 'altbereich.altfeld', kennungNeu: 'heute.heutefeld', bereichAlt: 'altbereich' }, { kennungAlt: 'altbereich.gleich', kennungNeu: 'heute.gleich', bereichAlt: 'altbereich' },
    { kennungAlt: 'altbereich.liste.altes_unterfeld', kennungNeu: 'heute.liste.neu', bereichAlt: 'altbereich' }, { kennungAlt: 'verwaltung.x', kennungNeu: 'heute.y', bereichAlt: 'verwaltung' },
    { kennungAlt: 'familienstand.x', kennungNeu: 'heute.y', bereichAlt: 'familienstand' }] },
  { modulTyp: 'inhalt', inhalt: 'stufen', eintraege: { stufen: { 35: [{ step: 'fieldsToRows', area: 'altwohnen', list: 'altliste', prefix: 'zz_', rows: [{ teil: 'zz_strasse' }] }], 42: [{ step: 'x', area: 'kinder', field: 'kinder', fields: ['altwort'] }] } } },
].map((m) => KI.kennungenAus(JSON.stringify(m)));
const mitFrueheren = (fn) => () => { KI.kennungenSetzen(...FRUEHER_MODULE); try { return fn(); } finally { KI.kennungenSetzen([]); } };
const inUmstellung = (zeile) => kennungsFunde('function depotNormalisieren(d) {\n  ' + zeile + '\n}');
test('[Kern-Sperre·Frühere Namen·Rot-Beweis] in der Umstellung ist jeder frühere Bereich und jedes frühere Feld ein Fund, auch aus einem Wort', mitFrueheren(() => {
  for (const [zeile, soll] of [["const a = d.sektoren.altbereich;", ['altbereich']], ["const a = lies('altfeld');", ['altfeld']], ['const a = d.altfeld;', ['altfeld']], ['const a = { altfeld: 1 };', ['altfeld']],
    ["for (const f of ['altwort', 'zz_strasse']) d[f] = '';", ['altwort', 'zz_strasse']], ['a.altes_unterfeld = 1;', ['altes_unterfeld']], ["const a = d['altwohnen'].altliste;", ['altwohnen', 'altliste']]]) {
    assert.deepEqual(inUmstellung(zeile).sort(), [...soll].sort(), zeile);
  }
  const datei = KI.messenText("'use strict';\nfunction step(d) { return d.altfeld; }\n", 'migrations/probe.js', 'js', () => false, true);
  assert.deepEqual(datei.filter((f) => f.klasse === 'modul-kennung').map((f) => f.auszug), ['altfeld'], 'ebenso in einer Quelldatei unter migrations/');
}));
test('[Kern-Sperre·Frühere Namen·Rot-Beweis] aus sektoren gelesen zählt ein früherer Bereich überall, auch die Wörter mit einer zweiten Bedeutung', mitFrueheren(() => {
  for (const w of ['altbereich', 'altwohnen', 'verwaltung', 'kinder', 'familienstand']) for (const zeile of ['const a = d.sektoren.' + w + ';', 'const a = d.sektoren?.' + w + ';', "const a = d.sektoren['" + w + "'];", 'const a = (d.sektoren).' + w + ';']) {
    assert.deepEqual(kennungsFunde(zeile), [w], zeile);
    assert.deepEqual(inUmstellung(zeile), [w], 'in der Umstellung: ' + zeile);
  }
}));
test('[Kern-Sperre·Frühere Namen·Gegenprobe] ein Name, den es heute noch gibt, ein Kommentar und die drei Wörter in ihrer anderen Bedeutung sind keiner', mitFrueheren(() => {
  for (const zeile of ["const a = lies('gleich');", 'const a = d.sektoren.heute;', '// d.sektoren.altbereich', "const a = ansicht('verwaltung');", "const a = tabelle('kinder');", 'const a = { familienstand: 1 };']) assert.deepEqual(inUmstellung(zeile), [], zeile);
  assert.deepEqual(kennungsFunde('const a = d.altfeld;'), [], 'außerhalb der Umstellung nur aus sektoren');
}));

/* Zwei Merkmale heißen wie eine Kennung und sind keine (24.12.2026). */
test('[Kern-Sperre·Modul-Kennung·Rot-Beweis] die Attribute einer Messreihe und die Zeilennummer eines Standards zählen nicht, dasselbe Wort an anderer Stelle schon', () => {
  const messreihe = (r) => ({ modulTyp: 'geraeteformat', format: 'probe-geraet', messreihe: [Object.assign({ wenn: { type: 'ProbeTypePuls' }, code: { code: '1' } }, r)] });
  const standard = (x) => ({ modulTyp: 'inhalt', inhalt: 'standards-seite', eintraege: { standards: [Object.assign({ id: 'probe-norm', name: 'Norm' }, x)] } });
  const funde = (...module) => { KI.kennungenSetzen(...module.map((m) => KI.kennungenAus(JSON.stringify(m)))); try { return kennungsFunde("const a = [i.probeDatum, 'ProbeTypePuls', 'probe-norm'];").sort(); } finally { KI.kennungenSetzen([]); } };
  const liste = messreihe({ kennung: ['probeDatum', 'probeQuelle'] });
  assert.deepEqual(funde(liste), ['ProbeTypePuls'], 'die Liste zählt nicht, der Name der Messreihe schon');
  assert.deepEqual(funde(messreihe({ kennung: 'probeDatum' })), ['ProbeTypePuls', 'probeDatum'], 'ein einzelner Text unter kennung');
  assert.deepEqual(funde({ modulTyp: 'inhalt', inhalt: 'x', eintraege: { kennung: ['probeDatum'] } }), ['probeDatum'], 'eine Liste außerhalb einer Messreihe');
  assert.deepEqual(funde(liste, { modulTyp: 'bereich', felder: [{ id: 'probeDatum' }] }), ['ProbeTypePuls', 'probeDatum'], 'zugleich ein Feld');
  assert.deepEqual(funde(standard()), []);
  assert.deepEqual(funde(standard(), { modulTyp: 'formatEintrag', format: 'probe-norm' }), ['probe-norm'], 'zugleich ein Format');
  assert.deepEqual(funde(standard({ richtung: ['probe-norm'] })), ['probe-norm'], 'zugleich eine Richtung');
  assert.deepEqual(funde({ modulTyp: 'inhalt', inhalt: 'andere-seite', eintraege: { standards: [{ id: 'probe-norm' }] } }), ['probe-norm'], 'ein anderes Modul');
});
test('[Kern-Sperre·Modul-Kennung] die Kennungen kommen aus den Modulen: kein Modul, Schlüssel, Tabellenname und modulTyp sind keine', () => {
  assert.deepEqual(KI.kennungenAus(MODUL), [['probe-format', 'kennung']]);
  for (const t of ['{"id":"probe-format"}', 'kein json "modulTyp"', 'null', '', null]) assert.deepEqual(KI.kennungenAus(t), []);
  assert.deepEqual(KI.kennungenAus('{"modulTyp":"formatZuordnung","zuordnung":"probe-tabelle","zeilen":{"probe-zeile":{"text":"x"}}}'), []);
});
test('[Kern-Sperre·Modul-Kennung·Commit·Rot-Beweis] ab ihrer Grundlinie gilt sie: eine Kennung aus einem Modul des Stands ist rot, im Arbeitsbaum, gestagt und je Ref', () => wegwerf(({ git, schreiben, commit, lauf }) => {
  const alt = JSON.parse(KI.grundlinieText(BASIS)); delete alt.deckel['modul-kennung']; delete alt.summe['modul-kennung'];
  schreiben(KI.GRUNDLINIE_REL, JSON.stringify(alt)); schreiben('tools/probe.json', MODUL); const davor = commit('vor der Klasse');
  schreiben(DATEI, vor("starten('probe-format');"));
  assert.equal(lauf('--gegen', 'HEAD').rc, 0, 'die Klasse gilt hier noch nicht: Bestand');
  assert.equal(lauf('--grundlinie-schreiben').rc, 0); commit('Klasse eingeführt');
  assert.equal(lauf().rc, 0);
  assert.equal(lauf('--gegen', davor, '--rev', 'HEAD').rc, 0, 'der Bestand bei der Einführung ist nicht neu');
  schreiben(DATEI, vor("starten('probe-format'); enden('probe-format');"));
  for (const wahl of [['--gegen', 'HEAD'], [], ['--grundlinie-schreiben']]) { const r = lauf(...wahl); assert.equal(r.rc, 1, wahl.join(' ')); assert.match(r.aus, /modul-kennung/); }
  git('add', '-A'); assert.equal(lauf('--gegen', 'HEAD', '--index').rc, 1);
  commit('zweite Stelle');
  assert.equal(lauf('--gegen', davor, '--rev', 'HEAD').rc, 1, 'auch gegen einen Stand vor der Einführung');
}));
test('[Kern-Sperre·Modul-Kennung] im öffentlichen Stand fehlen Module: weniger Funde als in der Grundlinie sind grün, mehr oder andere nicht', () => {
  const voll = mitKennungen(() => KI.grundlinieAus(ist(vor("starten('probe-format'); nehmen('hilfe-probe');"))))();
  KI.kennungenSetzen(KI.kennungenAus(MODUL));
  try {
    assert.deepEqual(KI.pruefen(ist(vor("starten('probe-format'); nehmen('hilfe-probe');")), voll), []);
    assert.equal(KI.pruefen(ist(vor("starten('probe-format'); nehmen('probe-format'); drei('probe-format');")), voll).length, 1);
    assert.equal(KI.pruefen(ist(vor("starten('probe-format'); nehmen('probe-format');")), voll).length, 1, 'getauscht');
  } finally { KI.kennungenSetzen([]); }
});

/* 24.12.2026: Annahmen über Sprache und Land, die keine Liste und kein Wort sind (dritte Prüfung). */
const annahmen = (code, datei = 'share/probe.js') => KI.messenText("'use strict';\n" + code + '\n', datei, 'js', () => false, datei.startsWith('formats/')).filter((f) => ['sprachkuerzung', 'sprache-ohne-richtung', 'fester-trenner', 'feste-aufzaehlung', 'festes-paar'].includes(f.art)).map((f) => f.art);
test('[Kern-Sperre·Sprachannahmen·Rot-Beweis] eine Sprachkennung auf feste Länge gekürzt ist ein Fund, der Teil vor dem Bindestrich nicht', () => {
  assert.deepEqual(annahmen("const w = navigator.languages.map((s) => String(s).slice(0, 2));"), ['sprachkuerzung']);
  assert.deepEqual(annahmen("const w = sprache.substring(0, 3);"), ['sprachkuerzung']);
  assert.deepEqual(annahmen("const ok = /^[a-z]{2}$/.test(lang);"), ['sprachkuerzung']);
  assert.deepEqual(annahmen("const w = String(navigator.language).toLowerCase().split('-')[0];"), []);
  assert.deepEqual(annahmen("const farbe = werte.slice(0, 3);"), [], 'ohne Bezug zur Sprache');
});
test('[Kern-Sperre·Sprachannahmen·Rot-Beweis] wer die Sprache der Seite setzt, setzt die Schreibrichtung mit, selbst oder bei jedem Aufrufer', () => {
  const nur = "function setzen(k) {\n  document.documentElement.lang = k;\n}", dir = "function richtung(r) {\n  document.documentElement.setAttribute('dir', r);\n}";
  assert.deepEqual(annahmen(nur), ['sprache-ohne-richtung']);
  assert.deepEqual(annahmen(nur.replace(".lang = k", ".setAttribute('lang', k)")), ['sprache-ohne-richtung']);
  assert.deepEqual(annahmen(nur.replace('= k;', '= k; document.documentElement.dir = r;')), []);
  assert.deepEqual(annahmen(nur + '\n' + dir + "\nfunction eins() {\n  setzen('x'); richtung('y');\n}"), [], 'der einzige Aufrufer setzt beides');
  assert.deepEqual(annahmen(nur + '\n' + dir + "\nfunction eins() {\n  setzen('x'); richtung('y');\n}\nfunction zwei() {\n  setzen('x');\n}"), ['sprache-ohne-richtung'], 'ein Aufrufer lässt sie weg');
  assert.deepEqual(annahmen("function lesen() {\n  return document.documentElement.lang === 'und';\n}"), [], 'gelesen, nicht gesetzt');
});
test('[Kern-Sperre·Sprachannahmen·Rot-Beweis] ein festes Trennzeichen einer Ausgabe ist auch in einer Formatdatei ein Fund, die Zeichen eines Lesers nicht', () => {
  assert.deepEqual(annahmen("const WRITTEN_SEPARATOR = ';';", 'formats/probe.js'), ['fester-trenner']);
  assert.deepEqual(annahmen("const o = { delimiter: '\\t' };", 'formats/probe.js'), ['fester-trenner']);
  assert.deepEqual(annahmen("const z = felder.join(';') + '\\r\\n';", 'formats/probe.js'), ['fester-trenner']);
  assert.deepEqual(annahmen("const SEPARATORS = Object.freeze([',', ';', '\\t', '|']);", 'formats/probe.js'), []);
  assert.deepEqual(annahmen("const SCOPE_TRENNER = ' ';"), []);
});

test('[Kern-Sperre·Sprachannahmen·Rot-Beweis] eine Aufzählung mit festem Komma oder Semikolon ist ein Fund, Kürzel ohne Leerzeichen und ein früherer Text nicht', () => {
  for (const c of ["const a = namen.join(', ');", 'const a = namen.join( ", " );', "const a = x + ', ' + y;", 'const a = `${x}, ${y}`;', "const a = alt ? ', ' + alt : '';", "const a = namen.join('\\u060c ');", "const a = namen.join('、');", "const a = namen.join('; ');", "const a = x + '; ' + y;", 'const a = `${x}; ${y}`;', "const a = namen.join('\\u061b ');"]) assert.deepEqual(annahmen(c), ['feste-aufzaehlung'], c);
  for (const c of ["const a = codes.join(',');", "const a = new RegExp('a' + '(?: b)+', 'g');", "const a = text.split(', ');", "const a = text.split('; ');", "const a = teile.join(';');", "const a = ['x', 'y'];", "f(a, '', b);", "const o = { a: '', b: '' };", "function _upgradeStep40(w) {\n  return w.join(', ');\n}"]) assert.deepEqual(annahmen(c), [], c);
});

test('[Kern-Sperre·Sprachannahmen·Rot-Beweis] Beschriftung und Angabe mit festem Doppelpunkt sind ein Fund, ein Schlüssel mit Doppelpunkt und das Zerlegen nicht', () => {
  for (const c of ["const a = label + ': ' + wert;", "const a = STRINGS.x + ':' + wert;", "const a = z.label + ':';", 'const a = `${label}: ${wert}`;', "const a = [label, wert].join(': ');", "const a = titel ? ': ' + titel : '';", "const a = ['a', ': ', b].join('');",
    "const a = label + '\\u00a0: ' + wert;", "const a = label + '&nbsp;: ' + wert;", "const a = label + '：' + wert;", "const a = escapeHTML(STRINGS.x) + ': ' + escapeHTML(w);"]) assert.deepEqual(annahmen(c), ['festes-paar'], c);
  for (const c of ["const a = art + ':' + id;", "const a = text.split(': ');", "const i = t.indexOf(': ');", "const a = labelled(label, wert);", "const o = { a: 'x', b: 'y' };", "function _upgradeStep40(w) {\n  return name + ': ' + w;\n}"]) assert.deepEqual(annahmen(c), [], c);
});

/* 24.12.2026: feste Annahmen, s. festeAnnahmen in tools/kern-inventur.js. Je Art Beispiele, die zählen, und Mechanik, die nicht zählt. */
const WORTE = { 'tools/textsatz-de-modul.json': JSON.stringify({ texte: { a: 'Ihr Arzttermin ist vorhanden', b: 'Status Person', 'strings:rolle.text': ' als ', 'strings:feldname.text': 'Name: ' } }), 'tools/textsatz-en-modul.json': JSON.stringify({ texte: { a: 'Your appointment is present', b: 'Status person', 'person.label': 'Person' } }),
  'bereiche/bereiche.json': JSON.stringify({ bereiche: [{ id: 'health', label: 'Gesundheit' }, { id: 'person', label: 'Person' }] }) };
const artenVon = (code, datei = 'share/probe.js') => {
  KI.modulworteSetzen((p) => WORTE[p] || null);
  try { return KI.messenText(datei.endsWith('.html') ? code : "'use strict';\n" + code + '\n', datei, datei.endsWith('.html') ? 'html' : 'js', () => false, /^(?:formats|crypto|outputs)\//.test(datei)).map((f) => f.art); } finally { KI.modulworteSetzen(() => null); }
};
const ANNAHMEN = {
  'fremde-schrift': {
    ja: ["x.textContent = 'Αποθήκευση';", "const s = 'احفظ الملف قبل الإغلاق';", "const s = '保存';", "const s = '\\u03b1\\u03c1\\u03c7';", "const s = 'Сохранить';", "const n = '٣';"],
    nein: ["const s = 'Größe';", "const s = '→ ✓ …';", "const s = '\\u2014';"],
  },
  wochentag: {
    ja: ["if ([0, 6].includes(d.getDay())) naechster();", "const frei = d.getUTCDay() === 0 || d.getUTCDay() === 6;", "const wt = d.getDay();\nif (wt > 5) weiter();", "const ende = (d.getDay() + 6) % 7 >= 5;", "const wochentage = [6, 7];", "switch (d.getDay()) { case 0: case 6: return true; }", "const frei = { 6: true, 7: true };"],
    nein: ["const tag = d.getUTCDay() || 7;", "const montag = (d.getDay() + 6) % 7;", "const paar = [6, 7];"],
  },
  altersgrenze: {
    ja: ["if (alter >= 16) zeigen();", "const erlaubt = personAlter(p) < 14;", "const MIN_AGE = 16;", "const regel = { mindestalter: 18, minAge: 13 };", "return jahre > 65;"],
    nein: ["const rot = (n >> 16) & 255;", "if (bytes.length >= 16) weiter();", "const seite = 16;", "if (image.width > 18) x();"],
  },
  'frist-stunden': {
    ja: ["const bis = jetzt + 72 * 3600 * 1000;", "const bis = 48 * 60 * 60 * 1000;", "const FRIST = 259200000;", "const angabe = { gueltigStunden: 36 };", "const s = 3 * 86400;", "d.setHours(d.getHours() + 48);", "const max = 5 * TAG_MS;"],
    nein: ["const TAG = 24 * 60 * 60 * 1000;", "const MINUTE = 60 * 1000;", "const zeitablauf = 30 * 1000;", "const s = validDays * 86400;", "const t = wochen * 7;"],
  },
  waehrung: {
    ja: ["const s = betrag + ' €';", "const s = '£' + betrag;", "const w = 'CHF';", "const s = betrag + ' $';", "const s = 'EUR';", "const s = preis + ' CHF';"],
    nein: ["t.replace(/(a)(b)/, '$1 $2');", "const muster = '^' + x + '$';"],
  },
  datumsfolge: {
    ja: ["const s = t + '.' + m + '.' + j;", "const s = tag + '/' + monat + '/' + jahr;", "const s = `${day}.${month}.${year}`;", "const s = [tag, monat, jahr].join('.');", "const s = m[3] + '.' + m[2] + '.' + m[1];", "const s = _monatName(mi) + ' ' + jahr;", "const s = iso.replace(/(a)-(b)-(c)/, '$3.$2.$1');", "const s = iso.split('-').reverse().join('.');",
      "const h = teil('t', a) + teil('m', b) + teil('j', c);", "const s = zwei(d.getDate()) + '.' + zwei(d.getMonth() + 1) + '.' + d.getFullYear();"],
    nein: ["const iso = j + '-' + m + '-' + t;", "const k = m[1] + '.' + m[2];", "const name = vor + ' ' + nach;"],
  },
  uhrzeitform: {
    ja: ["const s = zwei(d.getHours()) + ':' + zwei(d.getMinutes());", "const o = { hour12: false };", "const o = { hourCycle: 'h23' };"],
    nein: ["const kopf = name + ':' + inhalt;", "const iso = tagIso + 'T' + zwei(d.getHours()) + ':' + zwei(d.getMinutes());"],
  },
  laendercode: { ja: ["const land = 'DEU';", "const o = { system: s, code: 'FRA' };"], nein: ["const art = 'PNG';", "const art = 'XYZ';"] },
  fachcode: { ja: ["const c = '8867-4';", "const c = '271649006';", "const c = 'E11.9';", "const c = 'A10BA02';"], nein: ["const c = '8867-5';", "const tag = '20261224';", "const c = '1-2';"] },
  'satz-aus-teilen': {
    ja: ["const s = STRINGS.gueltigBis + ' ' + datum;", "const s = name + ' ' + STRINGS.zusatz;", "const s = `${STRINGS.gueltigBis} ${datum}`;", "const s = T('studio:von.text') + ' ' + name;", "const s = STRINGS.von.concat(' ', name);", "const s = name + STRINGS.rolle + amt;", "h += '<p>' + escapeHTML(name) + escapeHTML(STRINGS.rolle) + '</p>';", "const s = [STRINGS.gueltigBis, datum].join(' ');", "const s = STRINGS.gueltigBis + '\\u00a0' + datum;"],
    nein: ["const s = STRINGS.gueltigBis + ': ' + datum;", "const s = STRINGS.feldname + name;", "h += '<p>' + escapeHTML(STRINGS.rolle) + '</p>';", "const h = svgIcon(ICONS.lock, 'note') + ' ' + STRINGS.sperren;", "const s = STRINGS.satz.replace('{datum}', datum);"],
  },
  zahlform: {
    ja: ["const s = n === 1 ? STRINGS.eins : STRINGS.mehr;", "const s = liste.length === 1 ? T('a.b') : T('a.c', { n });", "const s = satz(n === 1 ? 'eins' : 'mehr');", "const s = n > 1 ? STRINGS.mehr : '';", "function f(n) { if (n === 1) return STRINGS.eins; return STRINGS.mehr; }",
      "const s = n !== 1 ? STRINGS.mehr : STRINGS.eins;", "const s = String(n) + (n === 1 ? ' ' + STRINGS.eins : ' ' + STRINGS.mehr);", "const s = 1 === n ? STRINGS.eins : STRINGS.mehr;"],
    nein: ["const s = nachZahl(n, STRINGS.eins, STRINGS.mehr);", "const x = treffer.length === 1 ? treffer[0] : null;", "const x = n > 1 ? '_' + n : '';", "const o = { name: n > 1 ? T('a.b', { nr }) + '.json' : basis };"],
  },
  grossschrift: { ja: ["const s = marke.name.toUpperCase();", "doc.text(titel.toUpperCase(), x, y);"], nein: ["const s = hex.toUpperCase();", "const initialen = erst(name).toUpperCase();"] },
  modulwort: { ja: ["const s = 'Arzttermin';", "const o = { wert: 'ja', label: 'vorhanden' };", "const o = { ja: 'vorhanden' };", "feld.placeholder = 'tpl_arzttermin-neu';", "h += '<input placeholder=\"vorhanden\">';"], nein: ["const s = 'Status';", "const zustand = 'vorhanden';", "const s = a ? 'ja' : 'vorhanden';", "feld.className = 'tpl_arzttermin-neu';"] },
};
for (const [art, { ja, nein }] of Object.entries(ANNAHMEN)) test('[Kern-Sperre·Feste Annahmen·Rot-Beweis] ' + art + ': jedes Beispiel ist ein Fund, die Mechanik daneben nicht', () => {
  for (const code of ja) assert.ok(artenVon(code).some((x) => x === art || (/^(?:altersgrenze|frist-stunden)$/.test(art) && x === 'frist')), 'nicht gefunden: ' + code);
  for (const code of nein) assert.ok(!artenVon(code).includes(art), 'zu viel: ' + code);
});
test('[Kern-Sperre·Feste Annahmen·Rot-Beweis] auch in Quelldateien und im Markup', () => {
  assert.ok(artenVon("const area = 'gesundheit';", 'formats/probe.js').includes('bereichsname'));
  assert.ok(!artenVon("const type = 'Person';", 'formats/probe.js').includes('bereichsname'), 'dasselbe Wort im Englischen');
  assert.ok(artenVon("const s = 'Arzttermin';", 'formats/probe.js').includes('modulwort'));
  assert.ok(artenVon('<!DOCTYPE html>\n<html lang="und"><body><p>Αποθήκευση</p></body></html>\n', 'share/probe.html').includes('fremde-schrift'));
  assert.ok(artenVon('<!DOCTYPE html>\n<html lang="und"><body><p title="&#1581;&#1601;&#1592;"></p></body></html>\n', 'share/probe.html').includes('fremde-schrift'), 'als Zeichencode');
});
test('[Kern-Sperre·Punktdateien·Rot-Beweis] eine Punktdatei der Wurzel zählt nicht, eine von einer Kerndatei gelesene und eine in einem Quellordner schon', () => {
  const stand = (kern, weitere = {}) => { const d = { 'app.js': kern, ...weitere }; return { name: 'x', dateien: new Map(Object.keys(d).filter(KI.istKerndatei).map((p) => [p, p])), lesen: (p) => (p in d ? d[p] : null), punktdateien: () => ['.texte'], felder: () => [], kennungen: () => [] }; };
  assert.equal(KI.istKerndatei('.texte'), false);
  assert.equal(KI.istKerndatei('formats/.texte'), true);
  assert.deepEqual(KI.standMessen(stand('const a = 1;\n')).map((f) => f.art), []);
  assert.deepEqual(KI.standMessen(stand("fetch('.texte');\n")).map((f) => f.art + ' ' + f.auszug), ['datendatei gelesen von app.js']);
  assert.deepEqual(KI.standMessen(stand("fetch('./.texte?v=1');\n")).map((f) => f.art), ['datendatei']);
});
