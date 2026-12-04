'use strict';
/* Mappe M1 (14.11.2026): viele Unterlagen auf einmal ablegen.
   Befund MAPPE-EINZELDATEI: die Dateiwahl nahm genau eine Datei (input.files[0]); wer 30 Kontoauszüge ablegen wollte, durchlief
   30-mal Wahl und Dialog. Befund MAPPE-5MB-JE-ABLAGE: je Datei galt eine Grenze von 5 MB, und die Person las nur „zu groß“.
   Jetzt: mappeDateienAufnehmen nimmt viele Dateien, rechnet den freien Platz über die Liste mit und nennt jede abgewiesene Datei mit
   Grund; die Grenze je Datei entfällt, die 5 MB bleiben nur für den Link-Weg (SHL_MAPPE_MAX_BYTES), dessen Ablage höchstens 8 MB
   annimmt (pod/chiffrat-pruefen.js GRENZE.link, unverändert). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const C = require('../pod/chiffrat-pruefen.js');

const PW = 'zz-probe-mappe-viele-1';
async function mitDateiLeser(fn) {
  const vorher = globalThis.FileReader;
  globalThis.FileReader = class {
    readAsDataURL(blob) {
      blob.arrayBuffer().then((b) => { this.result = 'data:' + (blob.type || '') + ';base64,' + Buffer.from(b).toString('base64'); this.onload(); },
        (e) => { this.error = e; this.onerror(); });
    }
  };
  try { return await fn(); } finally { if (vorher === undefined) delete globalThis.FileReader; else globalThis.FileReader = vorher; }
}
const pdf = (name, bytes) => new File([Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(Math.max(0, bytes - 9), 'x')])], name, { type: 'application/pdf' });
async function mitDepot() {
  const k = ladeKern();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}

test('[Mappe·viele] zwölf Dateien werden zwölf Einträge; eine dreizehnte ohne Platz steht mit Grund da, nichts geht still verloren', async () => {
  const { V } = await mitDepot();
  const dateien = Array.from({ length: 12 }, (_, i) => pdf('auszug-' + (i + 1) + '.pdf', 200));
  dateien.push(pdf('gutachten.pdf', 50000));
  // Freier Platz für die zwölf kleinen, nicht für die große.
  const erg = await mitDateiLeser(() => V.mappeDateienAufnehmen(dateien, 12 * 400));
  assert.equal(erg.vorschlaege.length, 12);
  assert.equal(erg.abgewiesen.length, 1);
  assert.equal(erg.abgewiesen[0].dateiname, 'gutachten.pdf');
  assert.equal(erg.abgewiesen[0].grund, 'platz');
  const satz = V.mappeAbweisungText(erg.abgewiesen[0]);
  assert.ok(satz.includes(V.groesseLesbar(erg.abgewiesen[0].rest)), 'der Satz nennt den freien Platz als Zahl: ' + satz);
  for (const v of erg.vorschlaege) assert.ok(V.mappeEintragHinzufuegen(Object.assign({}, v, { bereich: 'finance' })));
  assert.equal(V.getData().mappe.length, 12);
  assert.deepEqual([...new Set(V.getData().mappe.map((m) => m.bereich))], ['finance']);
});

test('[Mappe·viele·Rot-Beweis] der Platz wird über die Liste mitgerechnet: zwei, die einzeln passen, zusammen aber nicht', async () => {
  const { V } = await mitDepot();
  const erg = await mitDateiLeser(() => V.mappeDateienAufnehmen([pdf('a.pdf', 100), pdf('b.pdf', 100)], 150));
  assert.equal(erg.vorschlaege.length, 1, 'ohne Mitrechnen gingen beide durch');
  assert.equal(erg.abgewiesen.length, 1);
  assert.equal(erg.abgewiesen[0].grund, 'platz');
  assert.ok(erg.abgewiesen[0].rest < 150 && erg.abgewiesen[0].rest >= 0);
});

test('[Mappe·viele] eine andere Art und eine unlesbare Datei stehen mit Grund da', async () => {
  const { V } = await mitDepot();
  const kaputt = new File(['x'], 'kaputt.pdf', { type: 'application/pdf' });
  kaputt.arrayBuffer = () => Promise.reject(new Error('lesefehler'));
  const erg = await mitDateiLeser(() => V.mappeDateienAufnehmen([new File(['a,b'], 'tabelle.csv', { type: 'text/csv' }), kaputt, pdf('gut.pdf', 100)]));
  assert.equal(erg.vorschlaege.length, 1);
  assert.deepEqual(erg.abgewiesen.map((a) => a.grund), ['art', 'lesen']);
  assert.equal(V.mappeAbweisungText(erg.abgewiesen[0]), V.STRINGS.mappeArtNichtAblegbar);
  assert.equal(V.mappeAbweisungText(erg.abgewiesen[1]), V.STRINGS.mappeFehler);
});

test('[Mappe·Grenze je Datei] eine Datei über 5 MB wird aufgenommen, solange Platz ist', async () => {
  const { V } = await mitDepot();
  const v = await mitDateiLeser(() => V.mappeDateiAufnehmen(pdf('farbscan.pdf', 6 * 1024 * 1024)));
  assert.ok(v.groesse > 5 * 1024 * 1024);
  assert.equal(V.MAPPE_MAX_BYTES, undefined, 'keine Grenze je Ablage mehr');
});

test('[Mappe·Dialog] der Dialog für viele trägt je Zeile Beschriftung, Bereich und „sensibel“, darunter die Abgewiesenen', async () => {
  const k = await mitDepot();
  const { V } = k;
  const erg = await mitDateiLeser(() => V.mappeDateienAufnehmen([pdf('a.pdf', 100), pdf('b.pdf', 100), new File(['x'], 'c.txt', { type: 'text/plain' })]));
  V.flowMappeMehrere(erg);
  const m = k.document.getElementById('modal-inhalt').innerHTML;
  for (const i of [0, 1]) {
    assert.ok(m.includes('data-mappe-zeile-besch="' + i + '"'), 'Beschriftung Zeile ' + i);
    assert.ok(m.includes('data-mappe-zeile-bereich="' + i + '"'), 'Bereich Zeile ' + i);
    assert.ok(m.includes('data-mappe-zeile-sensibel="' + i + '"'), 'sensibel Zeile ' + i);
  }
  assert.ok(m.includes('placeholder="a.pdf"'), 'der Dateiname steht als Platzhalter');
  assert.ok(m.includes('data-mappe-abgewiesen') && m.includes(V.STRINGS.mappeArtNichtAblegbar.slice(0, 20)), 'die Abgewiesene steht mit Grund da');
  assert.ok(m.includes('id="mappe-bereich"') && m.includes('id="mappe-mehrere-sensibel"'), 'Bereich und „sensibel“ für alle');
});

test('[Mappe·Link] der Link-Weg trägt höchstens 5 MB; die Ablage des Links bleibt bei 8 MB', async () => {
  const { V } = await mitDepot();
  assert.equal(V.SHL_MAPPE_MAX_BYTES, 5 * 1024 * 1024);
  assert.equal(C.GRENZE.link, 8 * 1024 * 1024, 'Pod-Deckel unverändert');
  const d = V.getData();
  d.mappe.push({ id: 'gross-ips', beschriftung: 'Befund', autoritativ: true, gepruefteIG: V.FHIR_IPS_DOC_IG, groesse: V.SHL_MAPPE_MAX_BYTES + 1,
    inhalt: 'data:application/fhir+json;base64,' + Buffer.from('{}').toString('base64') });
  d.mappe.push({ id: 'klein-ips', beschriftung: 'Befund', autoritativ: true, gepruefteIG: V.FHIR_IPS_DOC_IG, groesse: 2,
    inhalt: 'data:application/fhir+json;base64,' + Buffer.from('{}').toString('base64') });
  V.setData(d);
  await assert.rejects(() => V.shlProviderPayload('gross-ips', {}), (e) => e.message.includes('als Datei') && e.message.includes(V.STRINGS.mappeHerunterladenKnopf) && e.message.includes(V.groesseLesbar(V.SHL_MAPPE_MAX_BYTES)),
    'die Meldung nennt die Grenze und den Weg „als Datei herausgeben“ mit dem echten Knopf');
  const teile = await V.shlProviderPayload('klein-ips', {});
  assert.ok(teile && teile.jwe, 'unter der Grenze bleibt der Link');
});

/* Wort zur Textknoten-Grundlinie (14.11.2026): die HTML-Bausteine des Dialogs tragen nur maskierte Werte. Belegt mit Dateinamen und
   Beschriftungen, die HTML wären; der Rot-Beweis lädt einen Kern, in dem der Dateiname der Zeile ohne Maskierung steht. */
const BOESE_NAME = '<img src=x onerror=alert(1)>.pdf';
const BOESE_BESCHRIFTUNG = '"><script>alert(2)</script>';
async function dialogHTML(k) {
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  const erg = await mitDateiLeser(() => k.V.mappeDateienAufnehmen([pdf(BOESE_NAME, 100), pdf('b.pdf', 100),
    new File(['x'], BOESE_BESCHRIFTUNG + '.txt', { type: 'text/plain' })]));
  k.V.flowMappeMehrere(erg);
  return k.document.getElementById('modal-inhalt').innerHTML;
}
test('[Mappe·Maskierung] Dateiname und Name einer abgewiesenen Datei, die HTML wären, stehen im Dialog als Text', async () => {
  const m = await dialogHTML(ladeKern());
  assert.ok(!m.includes('<img src=x'), 'kein Bild-Element aus dem Dateinamen');
  assert.ok(!m.includes('<script>'), 'kein Skript-Element aus dem Namen der abgewiesenen Datei');
  assert.ok(m.includes('&lt;img src=x onerror=alert(1)&gt;.pdf'), 'der Dateiname steht maskiert da');
  assert.ok(m.includes('&lt;script&gt;'), 'der Name der abgewiesenen Datei steht maskiert da');
});
test('[Mappe·Maskierung·Rot-Beweis] ohne Maskierung des Dateinamens entstünde das Element', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = "<strong>' + escapeHTML(v.dateiname || '') + '</strong> · '";
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle im Kern ist genau einmal da');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'mappe-maskierung-'));
  const datei = path.join(ordner, 'kern.html');
  try {
    fs.writeFileSync(datei, quelle.replace(stelle, "<strong>' + (v.dateiname || '') + '</strong> · '"));
    const m = await dialogHTML(ladeKern({ htmlPfad: datei }));
    assert.ok(m.includes('<img src=x onerror=alert(1)>'), 'ohne Maskierung steht das Element im Dialog — die Probe oben prüft wirklich');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

/* Gegenlesung 28.11.2026 zur Textknoten-Grundlinie: auch ein Bereichsname mit Markup und Anführungszeichen (ein angedockter Bereich
   bringt seinen Namen selbst mit) steht in der Bereichsauswahl je Zeile und in der Knopfreihe des Dialogs als Text; ebenso ein
   Dateiname mit Anführungszeichen im Platzhalter. Der Rot-Beweis lädt einen Kern, in dem die Bereichsauswahl den Namen roh setzt. */
const BOESER_BEREICH = '<img src=x onerror=alert(3)>"Bereich';
const ZITAT_NAME = 'a"b onmouseover=alert(4).pdf';
async function dialogMitBereich(k) {
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  const b = k.V.bereicheAlle()[0];
  Object.defineProperty(b, 'label', { value: BOESER_BEREICH, configurable: true });
  const erg = await mitDateiLeser(() => k.V.mappeDateienAufnehmen([pdf(ZITAT_NAME, 100), pdf('b.pdf', 100)]));
  k.V.flowMappeMehrere(erg);
  return k.document.getElementById('modal-inhalt').innerHTML;
}
test('[Mappe·Maskierung·Bereich] Bereichsname und Dateiname mit Markup und Anführungszeichen kommen im Dialog maskiert an', async () => {
  const m = await dialogMitBereich(ladeKern());
  assert.ok(!m.includes('<img src=x onerror=alert(3)>'), 'kein Bild-Element aus dem Bereichsnamen');
  const maskiert = '&lt;img src=x onerror=alert(3)&gt;';
  assert.ok(m.includes('<option value="identity">' + maskiert), 'der Bereichsname steht maskiert in der Auswahl je Zeile');
  assert.ok(m.includes('data-bereich="identity">' + maskiert), 'der Bereichsname steht maskiert in der Knopfreihe');
  assert.ok(!m.includes('a"b onmouseover'), 'das Anführungszeichen im Dateinamen öffnet kein Attribut');
  assert.ok(/placeholder="a(&quot;|&#34;|&#x22;)b onmouseover=alert\(4\)\.pdf"/.test(m), 'der Dateiname steht maskiert als Platzhalter');
});
test('[Mappe·Maskierung·Bereich·Rot-Beweis] ohne Maskierung des Bereichsnamens entstünde das Element', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = "'<option value=\"' + escapeAttr(s.id) + '\">' + escapeHTML(s.label) + '</option>'";
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle im Kern ist genau einmal da');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'mappe-maskierung-bereich-'));
  const datei = path.join(ordner, 'kern.html');
  try {
    fs.writeFileSync(datei, quelle.replace(stelle, "'<option value=\"' + escapeAttr(s.id) + '\">' + s.label + '</option>'"));
    const m = await dialogMitBereich(ladeKern({ htmlPfad: datei, backen: true }));
    assert.ok(m.includes('<option value="identity"><img src=x onerror=alert(3)>'), 'ohne Maskierung steht das Element im Dialog — die Probe oben prüft wirklich');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
