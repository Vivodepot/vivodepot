'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* Dokument hinzufügen (Bauplan Dokumente einfach, Wagen D1, 30.11.2026; Konzept dokumente-einfach-v4, Tafeln 2, 3, 7).
   Geprüft wird:
   - [Wege] der Bereich zeigt drei Wege mit einem Aussehen: Foto aufnehmen, Datei wählen, Ablageort notieren (Stecknadel).
     Die Angaben zum Ablageort sind zugeklappt, bis die Person den Weg wählt.
   - [Orte] „Wo liegt es?“ zeigt die schon benutzten Orte als Chips (ablageorteBenutzt).
   - [Speichern] ein notierter Ablageort landet im eigenen Register (dokumentOrtSetzen), nie am Datensatz; der Abstand der
     Erinnerung wird der Prüfrhythmus. Mit Datei liegt die Datei in der Mappe und der Datensatz zeigt auf sie.
   - [Grenze] ist das Depot voll, entsteht weder Datei noch Datensatz.
   - [Blatt] das Blatt „Neues Dokument“ nimmt den Namen aus dem Dateinamen und sagt, dass die Datei im Depot liegt.
   Rot vor dem Bau: dokumentOrtSetzen und ablageorteBenutzt hatten keinen Aufrufer (Grundlinie nur-vom-test-erreicht),
   das Panel kannte keinen Ablageort. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'Dokument-Hinzufuegen-D1-2026!';
const JETZT = new Date('2026-11-30T12:00:00Z');
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 D1').toString('base64');

async function depot(opts) {
  const V = ladeKern(opts).V;
  await V.depotAnlegen(PW);
  return V;
}

test('[D1·Wege] drei Wege mit einem Aussehen, der Ablageort ist zugeklappt', async () => {
  const V = await depot();
  const html = V.dokumentPanelHTML('housing');
  for (const weg of ['foto', 'datei', 'ort']) assert.ok(html.includes('data-dok-hinzu-weg="' + weg + '"'), weg);
  assert.ok(html.includes(V.STRINGS.dokHinzuTitel));
  assert.match(html, /data-dok-hinzu-weg="ort" aria-expanded="false" aria-controls="dok-hinzu-ort-housing"/);
  assert.match(html, /<div class="dok-hinzu-ort" id="dok-hinzu-ort-housing" hidden="">/);
  assert.ok(html.includes(V.STRINGS.dokHinzuOrtFrage), '„Wo liegt es?“ steht im Ablageort-Weg');
  for (const m of [12, 36, 120]) assert.ok(html.includes('data-dok-hinzu-monate="' + m + '"'), 'Erinnern-Chip ' + m);
});

test('[D1·Orte] die schon benutzten Orte stehen als Chips unter „Wo liegt es?“', async () => {
  const V = await depot();
  const { doc } = V.dokumentHinzufuegenSpeichern('housing', { name: 'Grundbuchauszug', ort: 'Ordner Haus' }, null, JETZT);
  assert.ok(doc);
  const html = V.dokumentPanelHTML('housing');
  assert.ok(html.includes('data-dok-hinzu-ortchip="Ordner Haus"'));
  assert.ok(!V.dokumentOrtFeldHTML('x', '').includes('data-dok-hinzu-ortchip=""'), 'kein leerer Chip');
});

test('[D1·Speichern] Ablageort ins Register, Erinnerung als Rhythmus, kein Ort am Datensatz', async () => {
  const V = await depot();
  const { doc } = V.dokumentHinzufuegenSpeichern('housing', { name: '  Mietvertrag ', monate: '36', ort: ' Schreibtisch ' }, null, JETZT);
  const d = V.getData();
  assert.equal(doc.name, 'Mietvertrag');
  assert.equal(doc.sektorId, 'housing');
  assert.equal(Number(doc.pruefIntervallMonate), 36);
  assert.equal(d.dokumentOrte[doc.id], 'Schreibtisch');
  assert.ok(!JSON.stringify(doc).includes('Schreibtisch'), 'der Ort steht nicht am Datensatz');
  assert.deepEqual(V.dokumentArt(doc), { datei: false, foto: false, ort: true });
  const ohne = V.dokumentHinzufuegenSpeichern('housing', { name: 'Ohne Ort' }, null, JETZT).doc;
  assert.equal(d.dokumentOrte[ohne.id], undefined);
  assert.ok(!ohne.pruefIntervallMonate, 'ohne Wahl keine Erinnerung');
});

test('[D1·Speichern] mit Datei: Datei in der Mappe, Datensatz zeigt auf sie, sensibel bleibt die Wahl', async () => {
  const V = await depot();
  const vorschlag = { dateiname: 'mietvertrag_2026.pdf', mime: 'application/pdf', groesse: 20, inhalt: pdf };
  const { doc } = V.dokumentHinzufuegenSpeichern('housing', { name: 'Mietvertrag', monate: 120, sensibel: true }, vorschlag, JETZT);
  const d = V.getData();
  const datei = d.mappe.find((m) => m.id === doc.mappeRef.ref);
  assert.ok(datei, 'die Datei liegt in der Mappe');
  assert.equal(datei.beschriftung, 'Mietvertrag');
  assert.equal(datei.bereich, 'housing');
  assert.equal(datei.sensibel, true);
  assert.equal(datei.inhalt, pdf);
  assert.equal(doc.sensibel, true);
  assert.equal(Number(doc.pruefIntervallMonate), 120);
  assert.equal(V.dokumentArt(doc).datei, true);
  assert.equal(V.dokumenteVerwaisteAufnehmen(d), 0, 'die Datei hat ihren Datensatz, nichts verwaist');
});

test('[D1·Speichern] ohne Name entsteht nichts', async () => {
  const V = await depot();
  const d = V.getData();
  const vorher = JSON.stringify([d.mappe || [], d.dokumente || []]);
  assert.deepEqual(V.dokumentHinzufuegenSpeichern('housing', { name: '   ', ort: 'Keller' }, { dateiname: 'a.pdf', groesse: 1, inhalt: pdf }, JETZT), { fehler: 'name' });
  assert.equal(JSON.stringify([d.mappe || [], d.dokumente || []]), vorher);
});

test('[D1·Grenze] ist das Depot voll, entsteht weder Datei noch Datensatz', async () => {
  const V = await depot();
  const d = V.getData();
  const vorher = JSON.stringify([d.mappe || [], d.dokumente || []]);
  assert.throws(() => V.dokumentHinzufuegenSpeichern('housing', { name: 'Riesig' },
    { dateiname: 'riesig.pdf', groesse: 10 * 1024 * 1024 * 1024, inhalt: pdf }, JETZT), (e) => e.vdDepotZuGross === true);
  assert.equal(JSON.stringify([d.mappe || [], d.dokumente || []]), vorher);
});

test('[D1·Blatt] Name aus dem Dateinamen, die Datei liegt im Depot', async () => {
  const V = await depot();
  const html = V.dokumentHinzufuegenBlattHTML('housing', { dateiname: 'Mietvertrag_Berlin.pdf', groesse: 1258291 });
  assert.match(html, /data-dok-hinzu-name="1" value="Mietvertrag Berlin"/);
  assert.ok(html.includes(V.STRINGS.dokHinzuImDepot + ' · '));
  assert.ok(html.includes(V.escapeHTML(V.SEKTOR_BY_ID.housing.label)), 'der Bereich, maskiert');
  assert.ok(html.includes('data-dok-hinzu-intervall="1"'));
  assert.ok(html.includes('data-dok-hinzu-sensibel="1"'));
  assert.ok(!V.dokumentHinzufuegenBlattHTML('housing', { dateiname: '<img src=x onerror=alert(1)>.pdf' }).includes('<img src=x'), 'Dateiname maskiert');
});

test('[D1·Rot-Beweis] ohne den Ort-Aufruf im Speichern bliebe das Register leer', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = '  if (ort) dokumentOrtSetzen(doc.id, ort, data);\n';
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle im Kern ist genau einmal da');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'dok-hinzu-d1-'));
  const datei = path.join(ordner, 'kern.html');
  try {
    fs.writeFileSync(datei, quelle.replace(stelle, ''));
    const V = await depot({ htmlPfad: datei });
    const { doc } = V.dokumentHinzufuegenSpeichern('housing', { name: 'Mietvertrag', ort: 'Schreibtisch' }, null, JETZT);
    assert.equal((V.getData().dokumentOrte || {})[doc.id], undefined, 'ohne den Aufruf fehlt der Ort — die Probe oben prüft wirklich');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

/* Folgewagen zu D1 (Hinweise der Gegenlesung Kryptografie, 30.11.2026): (1) ein Fehler ohne Depot nennt nicht den fehlenden Namen; (2) scheitert der
   Datensatz nach der Datei, bekommt die Datei sofort ihren Datensatz, und ein zweites Speichern legt nichts doppelt ab.
   Rot vor dem Fix: der Wurf ging hinaus, das Blatt blieb offen, zweimal Speichern ergab zwei Dateien. */
const WIRFT = "  if (obj && obj.quelle === 'eigen') throw new Error('Probe: Datensatz scheitert');\n";
const NETZ = '    if (mappeId) { dokumenteVerwaisteAufnehmen(); return { doc: null, nurDatei: mappeId }; }\n';
async function zweimalSpeichern(ersetzen) {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = 'function dokumentAnlegen(obj, jetzt, d) {\n';
  assert.equal(quelle.split(stelle).length, 2);
  assert.equal(quelle.split(NETZ).length, 2, 'das Netz steht genau einmal im Kern');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'dok-hinzu-d1-wirft-'));
  const datei = path.join(ordner, 'kern.html');
  try {
    fs.writeFileSync(datei, ersetzen(quelle.replace(stelle, stelle + WIRFT)));
    const V = await depot({ htmlPfad: datei });
    const vorschlag = { dateiname: 'miet.pdf', mime: 'application/pdf', groesse: 20, inhalt: pdf };
    const ergebnisse = [];
    for (let i = 0; i < 2; i++) {
      let r;
      try { r = V.dokumentHinzufuegenSpeichern('housing', { name: 'Mietvertrag' }, vorschlag, JETZT); } catch (e) { r = { wurf: true }; }
      ergebnisse.push(r);
      if (!r.wurf && !r.fehler) break;   // wie das Blatt: ohne Fehler schließt es, ein zweites Speichern gibt es nicht
    }
    const d = V.getData();
    return { ergebnisse, dateien: d.mappe.length, dokumente: d.dokumente.filter((x) => x.mappeRef && d.mappe.some((m) => m.id === x.mappeRef.ref)).length };
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
}

test('[D1·Folge] scheitert der Datensatz nach der Datei: eine Datei, ein Dokument, das Blatt schließt', async () => {
  const z = await zweimalSpeichern((q) => q);
  assert.equal(z.ergebnisse.length, 1, 'kein zweites Speichern nötig');
  assert.equal(z.ergebnisse[0].doc, null);
  assert.ok(z.ergebnisse[0].nurDatei);
  assert.equal(z.dateien, 1, 'die Datei liegt genau einmal da');
  assert.equal(z.dokumente, 1, 'sie hat ihren Datensatz');
});

test('[D1·Folge·Rot-Beweis] ohne das Netz bliebe das Blatt offen, und zweimal Speichern legte die Datei doppelt ab', async () => {
  const z = await zweimalSpeichern((q) => q.replace(NETZ, ''));
  assert.equal(z.ergebnisse.length, 2);
  assert.equal(z.dateien, 2, 'Dublette — die Probe oben prüft wirklich');
});

test('[D1·Folge] ein Fehler ohne Depot nennt die Ablage, nicht den fehlenden Namen — in Blatt und Ablageort-Weg', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(quelle.split('ui.toast(dokumentHinzufuegenFehlerText(').length, 3, 'beide Wege nehmen denselben Satz');
  const V = await depot();
  assert.equal(V.dokumentHinzufuegenFehlerText({ fehler: 'depot' }), V.STRINGS.mappeFehler);
  assert.equal(V.dokumentHinzufuegenFehlerText({ fehler: 'name' }), V.STRINGS.dokumentNameFehlt);
  assert.notEqual(V.STRINGS.mappeFehler, V.STRINGS.dokumentNameFehlt);
  // Ohne Depot liefert das Speichern wirklich { fehler: 'depot' } (der Kern ist geladen, aber kein Depot offen).
  const leer = ladeKern().V;
  assert.deepEqual(leer.dokumentHinzufuegenSpeichern('housing', { name: 'Mietvertrag' }, null, JETZT), { fehler: 'depot' });
});

test('[D1·Folge·Rot-Beweis] mit dem früheren Satz für jeden Fehler nennte „ohne Depot“ den Namen', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = "  return (r && r.fehler === 'name') ? STRINGS.dokumentNameFehlt : STRINGS.mappeFehler;\n";
  assert.equal(quelle.split(stelle).length, 2);
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'dok-hinzu-d1-satz-'));
  const datei = path.join(ordner, 'kern.html');
  try {
    fs.writeFileSync(datei, quelle.replace(stelle, '  return STRINGS.dokumentNameFehlt;\n'));
    const V = (await depot({ htmlPfad: datei }));
    assert.equal(V.dokumentHinzufuegenFehlerText({ fehler: 'depot' }), V.STRINGS.dokumentNameFehlt, 'die Probe oben prüft wirklich');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[D1·Folge·Studio] Speichern im Ablageort-Weg ist Hauptknopf, kein Nebenknopf; Chip-Ränder halten 3:1', async () => {
  const V = await depot();
  const html = V.dokumentPanelHTML('housing');
  assert.match(html, /<button type="button" class="vd-knopf--haupt doku-knopf dok-hinzu-speichern" data-doku-neu-add="1">/);
  // Rot-Beweis zur Form: mit .btn träfe die Nebenknopf-Regel der Definition (:is(.btn-sek, .btn[data-doku-neu-add])).
  const def = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools/erscheinung/definition.json'), 'utf8'));
  const neben = JSON.stringify(def).includes('.btn[data-doku-neu-add]');
  assert.ok(neben, 'die Nebenknopf-Regel gibt es; darum trägt der Hauptknopf kein .btn');
  assert.doesNotMatch(html, /class="btn[^"]*" data-doku-neu-add/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'tools/erscheinung/stil/grundlage.css'), 'utf8');
  assert.match(css, /\.dok-hinzu-chip \{[^}]*border-color: var\(--ink3\)/);
  assert.match(css, /html\.dark-mode \.dok-hinzu-chip\[aria-pressed="true"\] \{ border-color: var\(--ink2\); \}/);
});
