'use strict';
/* ═════════════════════════════════════════════════════════════════
   Studio nach dem freigegebenen Dummy vom 14.11.2026, die übrigen Zeilen der Arbeitsfläche (Wagen Studio nach Dummy, 22.11.2026).
   ─────────────────────────────────────────────────────────────────
   N11  Das Beispiel „Anmeldung in einer Praxis“ trägt Name, Geburtsdatum, Krankenversicherung, Medikamente (ATC) und Allergien (SNOMED);
        es ersetzt „anamnese“, deren Bausteine wählbar bleiben.
   N10  Das Beispiel „Aufnahme in einen Verein“ trägt Name, Anschrift, E-Mail und Bankverbindung (Dummy Z. 159, 249).
   N16  Der Name der Vorlage steht im Kopf, ausgeblendet nur am Telefon.
   N22  Die Bausteinliste zeigt nur Bausteine; der Schalter für technische Begriffe und „Fehlt etwas?“ stehen unter „Weitere“.
   N31, N32, N38  In der Bausteinliste heißen drei Einträge „Personalausweis“, „Foto“ und „Bankverbindung“; die Ausgabe trägt weiter den
        Namen des Kernfelds, damit das Depot das Feld findet.
   N52  Die leere Vorlage sagt breit „Ziehen Sie Bausteine aus „Bausteine“ hierher. Oder wählen Sie „+“ am Baustein.“ (Dummy: „von links“; ohne Richtungswort, tests/studio-texte-ohne-richtungswort.test.js), schmal
        „Noch keine Datenfelder. Wählen Sie „Baustein hinzufügen“.“
   N66  Die Zahl heißt „1 Datenfeld“ / „N Datenfelder“, keine Klammerform „Feld(er)“.
   N71  Fehlt der Name, trägt das Namensfeld einen roten Rahmen.
   ROT-BEWEIS: der letzte Fall setzt jede Zeile auf den Kanon-Stand efb4b7886 zurück und erwartet rot; dazu
   GENERATOR_HTML_PATH=<Kanon efb4b7886> node --test tests/studio-nach-dummy-l4.test.js → alle Fälle außer dem Rot-Beweis rot.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');
const { studioLesefassung } = require('./studio-lesefassung.js');

const ROH = fs.readFileSync(GEN_PATH, 'utf8');                 // geladen wird der Quelltext mit Kennungen
const HTML = studioLesefassung(ROH);                            // gelesen wird der Wortlaut an seiner Stelle, aus dem Studio-Textsatz
const nativ = (x) => JSON.parse(JSON.stringify(x));

/* Der Name, den die Bausteinliste für eine Kennung zeigt (dieselbe Zuordnung, aus der die Liste ihre Einträge baut). */
function palettenName(g, kennung) {
  const k = g.V.FELDKATALOG.find((x) => x.kennung === kennung);
  return k && typeof g.sandbox.studioBausteinName === 'function' ? g.sandbox.studioBausteinName(k) : null;
}

function befunde(lese, roh = ROH) {
  const html = lese;
  const f = [];
  const g = ladeGenerator({ html: roh });
  const V = g.V;
  // N10
  const v = V.BEISPIEL_TEMPLATES.verein;
  const namen = v ? v.felder.map((x) => x.feldname) : [];
  for (const n of ['Vorname', 'Nachname', 'Straße', 'Hausnummer', 'Postleitzahl', 'Ort', 'E-Mail', 'Konten']) if (namen.indexOf(n) < 0) f.push('N10: Verein ohne ' + n);
  if (!v || v.kachel !== 'Name, Anschrift, E-Mail, Bankverbindung') f.push('N10: Kachel des Vereins nicht wie im Dummy');
  // N11 (Entscheidung 22.11.2026: „anamnese“ geht in „praxis“ auf; Körpergröße, Gewicht, Erkrankungen bleiben Bausteine)
  const pr = V.BEISPIEL_TEMPLATES.praxis;
  const pn = pr ? pr.felder.map((x) => x.feldname) : [];
  for (const n of ['Vorname', 'Nachname', 'Geburtsdatum', 'Krankenversicherung', 'Medikamente (laufend)', 'Bekannte Allergien']) if (pn.indexOf(n) < 0) f.push('N11: Praxis ohne ' + n);
  if (!pr || pr.kachel !== 'Name, Geburtsdatum, Krankenversicherung, Medikamente') f.push('N11: Kachel der Praxis nicht wie im Dummy');
  if (!/id="bsp-praxis"/.test(html)) f.push('N11: keine Kachel für die Praxis');
  if (V.BEISPIEL_TEMPLATES.anamnese) f.push('N11: „anamnese“ steht noch als eigenes Beispiel');
  const bausteine = new Set(V.FELDKATALOG.filter((x) => x.kennung.indexOf('/') < 0 && x.kennung.indexOf('[') < 0).map((x) => x.kennung));
  for (const k of ['health.heightCm', 'health.bodyWeightKg', 'health.chronicConditionsDiagnoses']) if (!bausteine.has(k)) f.push('N11: Baustein ' + k + ' fehlt');
  // N16
  if (/\n {2}\.bau-ort \{ display: none; \}/.test(html) || !/@media \(max-width: 767px\) \/\* umbruch: schmal \*\/ \{ \.bau-ort \{ display: none; \} \}/.test(html)) f.push('N16: Name der Vorlage nicht nur am Telefon ausgeblendet');
  // N22
  const kopf = html.slice(html.indexOf('<aside class="palette"'), html.indexOf('<div id="pal-liste"></div>'));
  const weitere = html.slice(html.indexOf('<details class="pal-frei">'), html.indexOf('</details>', html.indexOf('<details class="pal-frei">')));
  if (/id="pal-kennungen"/.test(kopf) || !/id="pal-kennungen"/.test(weitere)) f.push('N22: Schalter nicht unter „Weitere“');
  if (!/id="pal-vorschlagen"/.test(weitere)) f.push('N22: „Fehlt etwas?“ nicht unter „Weitere“');
  // N31, N32, N38
  const soll = { 'identity.idDocuments': 'Personalausweis', 'identity.profilePhotoCoverPage': 'Foto', 'finance.accounts': 'Bankverbindung' };
  for (const [k, n] of Object.entries(soll)) {
    let ist = null;
    try { ist = palettenName(g, k); } catch (_) { ist = null; }
    if (ist !== n) f.push('N31/N32/N38: ' + k + ' heißt „' + ist + '“');
  }
  try {
    const idx = V.FELDKATALOG.findIndex((x) => x.kennung === 'identity.idDocuments');
    if (V.feldAusKatalog(idx).feldname !== V.FELDKATALOG[idx].label) f.push('N31: die Ausgabe trägt nicht den Namen des Kernfelds');
  } catch (_) { f.push('N31: feldAusKatalog fehlt'); }
  // N52
  if (!html.includes("L('Ziehen Sie Bausteine aus „Bausteine“ hierher. Oder wählen Sie „+“ am Baustein.'")) f.push('N52: Leertext breit nicht wie im Dummy');
  if (!html.includes("L('Noch keine Datenfelder. Wählen Sie „Baustein hinzufügen“.'")) f.push('N52: Leertext schmal nicht wie im Dummy');
  if (!/@media \(max-width: 767px\) \/\* umbruch: schmal \*\/ \{ \.vorschau-leer \.leer-breit \{ display: none; \} \.vorschau-leer \.leer-schmal \{ display: inline; \} \}/.test(html)) f.push('N52: breit und schmal nicht getrennt');
  // N66
  let t1 = '', t3 = '';
  try { t1 = g.sandbox.datenfelderText(1); t3 = g.sandbox.datenfelderText(3); } catch (_) { /* fehlt */ }
  if (t1 !== '1 Datenfeld' || t3 !== '3 Datenfelder') f.push('N66: Zahl der Datenfelder „' + t1 + '“ / „' + t3 + '“');
  if (/Feld\(er\)/.test(html.slice(html.indexOf('<div id="raum-bau"'), html.indexOf('<aside class="eigenschaften"')))) f.push('N66: „Feld(er)“ auf der Arbeitsfläche');
  // N71
  if (!/\.vorlage-kopf input\[aria-invalid="true"\]/.test(html)) f.push('N71: kein Rahmen am Namensfeld');
  return f;
}

test('[Studio nach Dummy] N10, N11, N16, N22, N31, N32, N38, N52, N66, N71 wie im Dummy', () => {
  assert.deepEqual(befunde(HTML), []);
});

test('[Studio nach Dummy] die Beispiele Verein und Praxis bestehen die Vorprüfung und das Einreich-Schema', () => {
  const { V } = ladeGenerator();
  for (const id of ['verein', 'praxis']) {
  const b = V.BEISPIEL_TEMPLATES[id];
  const felder = nativ(V.felderAngleichungen(b.felder.map((x) => Object.assign({}, x, { bereich: V.normBereich(x.bereich) }))).felder);
  const state = { felder, anbieter: V.baueAnbieter({ anbieterName: 'Beispielverein', strasse: 'Am Markt 2', plz: '99999', ort: 'Beispielstadt', land: 'Deutschland',
    kontaktName: 'Ansprechperson', kontaktEmail: 'kontakt@beispielstadt.example' }), publicKeyJwk: { kty: 'OKP', crv: 'Ed25519', x: 'a' } };
  assert.notEqual(V.vorabUrteilVorlage(state).urteil, 'abgewiesen', id);
  assert.deepEqual(nativ(V.validiereSubmission(V.baueSubmission(state))), [], id);
  }
});

test('[Studio nach Dummy · Rot-Beweis] jede Zeile auf dem Kanon-Stand wird rot', () => {
  // Eine Verschlechterung trifft die Lesefassung (Wortlaut) und den Quelltext (Laden); `roh` nennt sie für den Quelltext, wo sie dort anders lautet.
  const mut = (a, b, roh) => {
    assert.ok(HTML.includes(a), 'Vorbedingung: ' + a.slice(0, 60));
    const [ra, rb] = roh || [a, b];
    assert.ok(roh ? ROH.includes(ra) : true, 'Vorbedingung (Quelltext): ' + ra.slice(0, 60));
    return { lese: HTML.replace(a, b), roh: ROH.includes(ra) ? ROH.replace(ra, rb) : ROH };
  };
  const fall = (m, muster) => assert.ok(befunde(m.lese, m.roh).some((x) => x.startsWith(muster)), muster + ': ' + befunde(m.lese, m.roh).join(' | '));
  fall(mut("kachel: 'Name, Anschrift, E-Mail, Bankverbindung',", "kachel: 'Name',"), 'N10');
  fall(mut('id="bsp-praxis"', 'id="bsp-anamnese"'), 'N11');
  fall(mut('  @media (max-width: 767px) /* umbruch: schmal */ { .bau-ort { display: none; } }', '  .bau-ort { display: none; }'), 'N16');
  fall(mut('<input type="checkbox" id="pal-kennungen">', '<input type="checkbox" id="pal-kennungen-weg">'), 'N22');
  fall(mut("  'identity.profilePhotoCoverPage': 'studio:foto.text',", ''), 'N31/N32/N38');
  fall(mut("L('Noch keine Datenfelder. Wählen Sie „Baustein hinzufügen“.'", "L('Hier entsteht Ihre Vorlage'"), 'N52');
  fall(mut("function datenfelderText(n) { return n === 1 ? L('1 Datenfeld', '1 data field') : L('{p1} Datenfelder', '{p1} data fields', { p1: n }); }",
    "function datenfelderText(n) { return n + ' Feld(er)'; }",
    ["function datenfelderText(n) { return n === 1 ? T('studio:1Datenfeld.text') : T('studio:datenfelder.text', { p1: n }); }", "function datenfelderText(n) { return n + ' Feld(er)'; }"]), 'N66');
  fall(mut(', .vorlage-kopf input[aria-invalid="true"] {', ' {'), 'N71');
});

/* Bildbefunde vom 27.11.2026 (Bilder 375/1280 von Start und Arbeitsfläche):
   (b) bei 375 war ein langer Feldname in der Karte abgeschnitten: der Name steht jetzt in einem einzeiligen Textfeld, das umbricht und
       mitwächst (mit dem Finger mit Trefferfläche, tests/e2e-drei-browser/studio-ipad.spec.js); die Eingabetaste fügt keine Zeile ein, ein eingefügter Umbruch wird zum Leerzeichen.
   (c) „Nach Themen ordnen“ stieß an die Zahl der Datenfelder: der Kopf der Feldliste trägt einen Abstand aus der Definition.
   (a) die schwebende Meldung über einer Feldzeile ist die kurze Statusmeldung unten am Fenster (position: fixed); im ganzseitigen Bild
       steht sie mitten in der Seite. Kein Befund am Studio. */
function bildBefunde(html) {
  const f = [];
  if (!/const nameFeld = el\('textarea', \{ class: 'vk-name-eingabe', rows: '1', value: name,/.test(html)) f.push('(b) der Feldname ist kein umbrechendes Textfeld');
  if (!/\n {2}\.vk-name-eingabe \{[^}]*resize: none;[^}]*overflow-wrap: anywhere;/.test(html)) f.push('(b) das Textfeld des Namens bricht nicht um');
  if (!/\n {2}\.vk-name-eingabe \{[^}]*min-height: 0;/.test(html)) f.push('(b) das Textfeld des Namens erbt die Mindesthöhe mehrzeiliger Felder');
  if (!/if \(e\.key === 'Enter'\) \{ e\.preventDefault\(\);/.test(html)) f.push('(b) die Eingabetaste fügt eine Zeile ein');
  if (!/@media \(pointer: coarse\) \{[^@]*\n {2}textarea\.vk-name-eingabe \{ min-height: var\(--treffer\); \}/.test(html)) f.push('(b) das Textfeld des Namens hat mit dem Finger keine Trefferfläche');
  if (!/\n {2}\.vorschau-kopf \{[^}]*gap: var\(--abstand-3\);/.test(html)) f.push('(c) kein Abstand zwischen „Nach Themen ordnen“ und der Zahl');
  return f;
}
test('[Studio nach Dummy · Bild 27.11.] langer Feldname bricht um; „Nach Themen ordnen“ mit Abstand zur Zahl', () => {
  assert.deepEqual(bildBefunde(HTML), []);
  // die Zuordnung der Formatvorlagen lässt das Textfeld des Namens ohne Feldform (tests/studio-formatvorlagen.test.js, F3)
  const g = ladeGenerator();
  assert.equal(g.sandbox.vdFormatKlasse({ tagName: 'TEXTAREA', className: 'vk-name-eingabe', getAttribute: () => null }), '');
});
test('[Studio nach Dummy · Bild 27.11. · Rot-Beweis] ein einzeiliges input und ein Kopf ohne Abstand fallen auf', () => {
  const alt = HTML.replace("const nameFeld = el('textarea', { class: 'vk-name-eingabe', rows: '1',", "const nameFeld = el('input', { type: 'text', class: 'vk-name-eingabe',")
    .replace(/(\n {2}\.vorschau-kopf \{[^}]*) gap: var\(--abstand-3\);/, '$1')
    .replace('  textarea.vk-name-eingabe { min-height: var(--treffer); }\n', '');
  assert.notEqual(alt, HTML);
  const b = bildBefunde(alt);
  assert.ok(b.some((x) => x.startsWith('(b)')) && b.some((x) => x.startsWith('(c)')), b.join(' | '));
  assert.ok(b.includes('(b) das Textfeld des Namens hat mit dem Finger keine Trefferfläche'), b.join(' | '));
});
