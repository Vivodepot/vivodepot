'use strict';
/* Sub-Depot-Ansicht nach der Abnahme der Gestaltungsleitung (31.10.2026, C04), erster Teil (C04a):
   · der Leerzustand zeigt ein Zeichen und „Noch keine Sub-Depots.“, ohne den Satz zum eigenen Passwort;
   · diese Aussage trägt das Schloss an jeder aktiven Sub-Depot-Karte (Name über aria-label und title).
   Der Leerzustand nutzt Designs Klasse leer-platzhalter, kein eigenes Muster.
   Zweiter Teil (C04b, 02.11.2026): „Was ein Sub-Depot ist“ ist ein Aufklapper mit Designs Baustein weitereAngabenHTML (Muster 12), kein
   eigenes <details>. Darin der Rahmensatz, der Satz zum eigenen Passwort (derselbe Text wie am Schloss) und der Knopf zur ganzen Seite.
   Rot-Beweis: die frühere Form (hinweis-box mit dem langen Satz, Karte ohne Schloss) fällt durch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const CSS = fs.readFileSync(path.join(REPO, 'tools/erscheinung/stil/grundlage.css'), 'utf8');
const DE = require('../tools/textsatz-de-modul.json').texte;
const EN = require('../tools/textsatz-en-modul.json').texte;

function ansicht(kern) {
  const a = kern.indexOf('function renderVerwalteteDepots() {');
  assert.ok(a > 0, 'renderVerwalteteDepots fehlt');
  return kern.slice(a, kern.indexOf('\n}\n', a));
}

function pruefe(kern) {
  const f = ansicht(kern);
  assert.match(f, /<div class="leer-platzhalter" id="verwaltete-leer">' \+ icon\('users', 'iconHeading'\) \+ '<p>' \+ escapeHTML\(STRINGS\.verwalteteLeer\)/, 'Leerzustand mit Zeichen');
  assert.doesNotMatch(f, /hinweis-box">' \+ STRINGS\.verwalteteLeer/, 'kein grauer Kasten mit dem Satz');
  assert.match(f, /class="sd-schloss" role="img" aria-label="' \+ escapeAttr\(STRINGS\.subSchlossEigenesPasswort\) \+ '" title="' \+ escapeAttr\(STRINGS\.subSchlossEigenesPasswort\)/, 'Schloss an der Karte');
}

test('[Sub-Depot·C04a] Leerzustand ohne Satz zum Passwort, Schloss an der Karte', () => {
  pruefe(KERN);
});

test('[Sub-Depot·C04a] kein zweites Muster: leer-platzhalter ist Designs vorhandene Regel, nur einmal definiert', () => {
  assert.equal((CSS.match(/^\s*\.leer-platzhalter \{/gm) || []).length, 1);
});

/* Seit 19.12.2026 setzt der Kern an „Verschlossen“ keine Farbe mehr (Gold nur im Logo, Gestaltung aus dem Erscheinungsbild):
   das Schloss dort trägt dieselbe Klasse wie das Schloss im Kartenkopf, also dieselbe Regel und dieselbe Farbe. */
function pruefeEineFarbe(kern, css) {
  const regel = css.match(/^\s*\.sd-schloss \{([^}]*)\}/m);
  assert.ok(regel, 'Regel .sd-schloss');
  assert.match(regel[1], /(?:^|;)\s*color:\s*[^;]+;/, 'die Regel .sd-schloss setzt die Farbe');
  const zeile = (ansicht(kern).match(/<p class="gesperrt[^\n]*STRINGS\.versiegelt \+ '<\/p>'/) || [])[0];
  assert.ok(zeile, 'Zeile „Verschlossen“');
  assert.match(zeile, /<span class="sd-schloss">' \+ svgIcon\(ICONS\.lock, 'iconNote'\) \+ '<\/span>/, 'das Schloss an „Verschlossen“ trägt die Klasse sd-schloss');
  assert.doesNotMatch(zeile, /color\s*:/, 'der Kern setzt an „Verschlossen“ keine eigene Farbe');
}

test('[Sub-Depot·C04a] ein Zeichen, eine Farbe: das Schloss im Kartenkopf trägt die Farbe des Schlosses bei „Verschlossen“', () => {
  pruefeEineFarbe(KERN, CSS);
});

test('[Sub-Depot·C04a·Rot-Beweis] eine eigene Farbe im Kern oder ein Schloss ohne die gemeinsame Klasse fällt durch', () => {
  const eigeneFarbe = KERN.replace('<p class="gesperrt sd-state">', '<p class="gesperrt sd-state" style="color:var(--ink2)">');
  assert.notEqual(eigeneFarbe, KERN);
  assert.throws(() => pruefeEineFarbe(eigeneFarbe, CSS));
  const ohneKlasse = KERN.replace(`<span class="sd-schloss">' + svgIcon(ICONS.lock, 'iconNote') + '</span> ' + STRINGS.versiegelt`, `' + svgIcon(ICONS.lock, 'iconNote') + ' ' + STRINGS.versiegelt`);
  assert.notEqual(ohneKlasse, KERN);
  assert.throws(() => pruefeEineFarbe(ohneKlasse, CSS));
  assert.throws(() => pruefeEineFarbe(KERN, CSS.replace(/^(\s*\.sd-schloss \{[^}]*?)color:[^;]+;/m, '$1')));
});

test('[Sub-Depot·C04a] die Texte: kurzer Leerzustand, die Aussage zum Passwort steht am Schloss, deutsch und englisch', () => {
  assert.equal(DE['strings:verwalteteLeer.text'], 'Noch keine Sub-Depots.');
  assert.equal(EN['strings:verwalteteLeer.text'], 'No sub-depots yet.');
  assert.match(DE['strings:subSchlossEigenesPasswort.text'], /eigenem Passwort/);
  assert.match(EN['strings:subSchlossEigenesPasswort.text'], /own password/);
  assert.doesNotMatch(DE['strings:verwalteteLeer.text'], /Passwort/);
});

test('[Sub-Depot·C04a·Rot-Beweis] die frühere Form mit grauem Kasten und ohne Schloss fällt durch', () => {
  const ohneLeer = KERN
    .replace("'<div class=\"leer-platzhalter\" id=\"verwaltete-leer\">' + icon('users', 'iconHeading') + '<p>' + escapeHTML(STRINGS.verwalteteLeer) + '</p></div></div>'",
      "'<div class=\"hinweis-box\">' + STRINGS.verwalteteLeer + '</div></div>'");
  assert.notEqual(ohneLeer, KERN);
  assert.throws(() => pruefe(ohneLeer));
  const ohneSchloss = KERN.replace(/<span class="sd-schloss"[^\n]*?<\/span>/, '');
  assert.notEqual(ohneSchloss, KERN);
  assert.throws(() => pruefe(ohneSchloss));
});

function pruefeC04b(kern) {
  const f = ansicht(kern);
  assert.match(f, /weitereAngabenHTML\('verwaltete-wofuer', STRINGS\.navSubKonzept,/, 'Aufklapper mit Designs Baustein, Kopf „Was ein Sub-Depot ist“');
  assert.match(f, /escapeHTML\(textFolge\(STRINGS\.subKonzeptRahmensatz, STRINGS\.subKonzeptVerallgemeinerung\)\)/, 'Rahmensatz im Aufklapper');
  assert.match(f, /id="verwaltete-wofuer-passwort">' \+ escapeHTML\(STRINGS\.subSchlossEigenesPasswort\)/, 'Satz zum eigenen Passwort im Aufklapper');
  assert.match(f, /id="verwaltete-subkonzept-link">' \+ escapeHTML\(STRINGS\.subKonzeptSeiteOeffnen\)/, 'Knopf zur ganzen Seite');
  assert.doesNotMatch(f, /btn-dezent" id="verwaltete-subkonzept-link"/, 'kein unterstrichener Verweis mehr');
  assert.doesNotMatch(f, /<details/, 'kein eigenes <details> neben Designs Baustein');
}

test('[Sub-Depot·C04b] „Was ein Sub-Depot ist“ ist Designs Aufklapper mit Rahmensatz, Passwort-Satz und Knopf zur ganzen Seite', () => {
  pruefeC04b(KERN);
  assert.equal(DE['strings:subKonzeptSeiteOeffnen.text'], 'Ganze Erklärung öffnen');
  assert.equal(EN['strings:subKonzeptSeiteOeffnen.text'], 'Open the full explanation');
});

test('[Sub-Depot·C04b] der Aufklapper funktioniert: zu beim Öffnen der Sicht, auf per Klick, der Knopf führt zur Erklärseite', async () => {
  const { ladeKern } = require('./load-kern.js');
  const { V, document: dok } = ladeKern();
  await V.depotAnlegen('C04b-Aufklapper-2026!');
  V.akteurSelbstErklaeren('Testerin');
  V.oeffneVerwaltung();
  const html = dok.getElementById('content').innerHTML;
  assert.match(html, /id="verwaltete-wofuer-kopf" aria-expanded="false"/);
  assert.match(html, /id="verwaltete-wofuer-inhalt" hidden/);
  const link = dok.getElementById('verwaltete-subkonzept-link');
  assert.equal(typeof link.onclick, 'function');
  link.onclick();
  assert.equal(V.getViewState().aktiveAnsicht, 'subdepot-konzept');
});

test('[Sub-Depot·C04b·Rot-Beweis] der frühere unterstrichene Verweis fällt durch', () => {
  const a = KERN.indexOf("    weitereAngabenHTML('verwaltete-wofuer'");
  const e = KERN.indexOf("WEITERE_ANGABEN_OFFEN.has('verwaltete-wofuer'));", a) + "WEITERE_ANGABEN_OFFEN.has('verwaltete-wofuer'));".length;
  assert.ok(a > 0 && e > a, 'Anker gefunden');
  const alt = KERN.slice(0, a) + "    '<p class=\"sektor-intro\"><button class=\"btn-dezent\" id=\"verwaltete-subkonzept-link\">' + escapeHTML(STRINGS.navSubKonzept) + '</button></p>';" + KERN.slice(e);
  assert.throws(() => pruefeC04b(alt));
});
