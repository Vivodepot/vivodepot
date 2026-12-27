'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   Fragen am Eintrag und Gesprächsblatt je Adressat (U2-ADR-523).
   ───────────────────────────────────────────────────────────────────────────────────────────────────
   Eine Person bereitet ein Gespräch vor: an einem Eintrag ihres Depots notiert sie eine Frage an eine
   Stelle oder einen Menschen, nimmt das Blatt für dieses Gespräch mit und trägt die Antwort mit Quelle
   und Datum ein. Die Fragen stehen in EINEM Register `data.fragen[]` (Muster der Register aus U2-ADR-008),
   jede mit ihrem Ziel {bereich, feld, eintragId?}. Welche Felder Ziel sein dürfen, sagt QUESTION_TARGETS.

   Geprüft wird, gleichrangig an zwei Bereichen (Konten mit Eintrag, Medikation auf Feldebene):
     - eine Frage ohne Antwort ist offen; eine Antwort ohne Quelle oder Datum wird abgewiesen;
     - Rot-Beweis außerhalb der Gesundheit: eine Frage an einem Konto an die Bank;
     - die Apotheke ist eine eingebaute Art einer Stelle;
     - (a) ein entfernter Eintrag lässt seine Frage nicht still verschwinden: sie steht als verwaist da;
     - (b) eine Frage zu einem Feld außerhalb eines Ausschnitts geht nicht mit;
     - (c) das Blatt für Adressat A trägt keine Frage an Adressat B.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'fragen-am-eintrag-2026!';
async function frischesDepot() {
  const k = ladeKern();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Testerin');
  return k;
}

// Ein Konto bei einer Bank, eine Apotheke, ein Mensch; liefert die Kennungen.
async function depotMitKontoUndStellen() {
  const k = await frischesDepot();
  const { V } = k;
  const bank = V.institutionHinzufuegen({ name: 'Beispielbank Nord', art: 'bank' });
  const apotheke = V.institutionHinzufuegen({ name: 'Apotheke am Probeplatz', art: 'apotheke' });
  const mensch = V.personHinzufuegen({ name: 'Erika Beispiel' });
  V.listenEintragHinzufuegen('finance', 'accounts', { institution: { ref: bank, override: '' }, accountType: 'Girokonto' });
  const konto = V.getData().sektoren.finance.accounts[0].id;
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Beispielmittel 100 mg', code: '' }]);
  return { ...k, bank, apotheke, mensch, konto };
}

test('[Fragen] Konten und Medikation sind gleichrangig erlaubte Ziele, sonst nichts Unbenanntes', async () => {
  const { V } = await frischesDepot();
  assert.ok(Array.isArray(V.QUESTION_TARGETS));
  assert.ok(V.QUESTION_TARGETS.includes('finance.accounts'));
  assert.ok(V.QUESTION_TARGETS.includes('health.medicationOngoing'));
  assert.ok(Object.isFrozen(V.QUESTION_TARGETS));
});

test('[Fragen] ein neues Depot trägt das Register leer', async () => {
  const { V } = await frischesDepot();
  assert.deepEqual(V.getData().fragen, []);
});

test('[Fragen·Rot-Beweis außerhalb der Gesundheit] Frage an einem Konto an die Bank, offen bis zur Antwort', async () => {
  const { V, bank, konto } = await depotMitKontoUndStellen();
  const id = V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto },
    frage: 'Welche Kündigungsfrist gilt?', an: { ref: bank }, gestellt: '2026-11-06' });
  assert.equal(typeof id, 'string');
  assert.equal(V.fragenOffen().length, 1);
  assert.equal(V.fragenOffen()[0].ziel.eintragId, konto);
  V.frageBeantworten(id, { antwort: 'Drei Monate zum Quartalsende.', antwortVon: { ref: bank }, antwortAm: '2026-11-07' });
  assert.equal(V.fragenOffen().length, 0);
});

test('[Fragen] Medikation auf Feldebene, an die Apotheke', async () => {
  const { V, apotheke } = await depotMitKontoUndStellen();
  V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' },
    frage: 'Verträgt sich das mit dem neuen Mittel?', an: { ref: apotheke }, gestellt: '2026-11-06' });
  assert.equal(V.fragenOffen({ bereich: 'health', feld: 'medicationOngoing' }).length, 1);
  assert.equal(V.fragenOffen({ bereich: 'finance', feld: 'accounts' }).length, 0);
});

test('[Fragen] Antwort ohne Quelle oder ohne Datum wird abgewiesen', async () => {
  const { V, bank, konto } = await depotMitKontoUndStellen();
  const id = V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto },
    frage: 'Gibt es eine Kontoführungsgebühr?', an: { ref: bank }, gestellt: '2026-11-06' });
  assert.throws(() => V.frageBeantworten(id, { antwort: 'Nein.', antwortAm: '2026-11-07' }), /Quelle|antwortVon/);
  assert.throws(() => V.frageBeantworten(id, { antwort: 'Nein.', antwortVon: { ref: bank } }), /Datum|antwortAm/);
  assert.equal(V.fragenOffen().length, 1, 'eine abgewiesene Antwort schließt die Frage nicht');
});

test('[Fragen] Ziel außerhalb der erlaubten Felder, unbekannter Eintrag, Adressat ohne Verweis: abgewiesen', async () => {
  const { V, bank } = await depotMitKontoUndStellen();
  assert.throws(() => V.frageAnlegen({ ziel: { bereich: 'identity', feld: 'givenName' }, frage: 'x', an: { ref: bank }, gestellt: '2026-11-06' }));
  assert.throws(() => V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: 'gibt-es-nicht' }, frage: 'x', an: { ref: bank }, gestellt: '2026-11-06' }));
  assert.throws(() => V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'x', an: { ref: 'gibt-es-nicht' }, gestellt: '2026-11-06' }));
  assert.throws(() => V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: '  ', an: { ref: bank }, gestellt: '2026-11-06' }));
  assert.equal(V.getData().fragen.length, 0);
});

test('[Fragen] die Apotheke ist eine eingebaute Art einer Stelle', async () => {
  const { V } = await frischesDepot();
  assert.ok(V.institutionsArtenAlle().some((a) => a.wert === 'apotheke'));
  assert.ok(V.INSTITUTION_ART_EINGEBAUT.includes('apotheke'));
});

test('[Fragen·a] ein entfernter Eintrag lässt seine Frage nicht still verschwinden', async () => {
  const { V, bank, konto } = await depotMitKontoUndStellen();
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto },
    frage: 'Wer ist zweite Kontoinhaberin?', an: { ref: bank }, gestellt: '2026-11-06' });
  assert.deepEqual(V.fragenZuEintrag('finance', 'accounts', konto).length, 1, 'vor dem Entfernen fragt die Oberfläche nach');
  V.listenEintragEntfernen('finance', 'accounts', 0);
  const verwaist = V.fragenVerwaist();
  assert.equal(verwaist.length, 1);
  assert.equal(V.getData().fragen.length, 1, 'die Frage ist noch da, sichtbar als verwaist');
});

test('[Fragen·b] eine Frage zu einem Feld außerhalb des Ausschnitts geht nicht mit', async () => {
  const { V, bank, apotheke, konto } = await depotMitKontoUndStellen();
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'Frage zum Konto', an: { ref: bank }, gestellt: '2026-11-06' });
  V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Frage zur Medikation', an: { ref: apotheke }, gestellt: '2026-11-06' });
  const kreis = { id: 'k-finanzen', name: 'Steuerberatung', bausteine: ['bereich:finance'], ausnahmen: [] };
  const subset = V.empfaengerZuschnittModell(kreis);
  const texte = (subset.fragen || []).map((f) => f.frage);
  assert.deepEqual(texte, ['Frage zum Konto']);
  // Rot-Beweis der reinen Funktion: ohne den Bereich im Ausschnitt geht keine Frage mit.
  assert.deepEqual(V.fragenImAusschnitt(V.getData().fragen, { sektoren: {} }), []);
});

test('[Fragen·c] das Blatt für Adressat A trägt keine Frage an Adressat B', async () => {
  const { V, bank, apotheke, konto } = await depotMitKontoUndStellen();
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'Frage an die Bank', an: { ref: bank }, gestellt: '2026-11-06' });
  V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Frage an die Apotheke', an: { ref: apotheke }, gestellt: '2026-11-06' });
  const blatt = V.questionSheetModel({ ref: apotheke });
  assert.deepEqual(blatt.questions.map((f) => f.question), ['Frage an die Apotheke']);
  assert.equal(blatt.recipient, 'Apotheke am Probeplatz');
  const html = V.questionSheetHTML(blatt);
  assert.match(html, /Frage an die Apotheke/);
  assert.doesNotMatch(html, /Frage an die Bank/);
  assert.match(html, /Apotheke am Probeplatz/, 'der Titel nennt den Adressaten');
});

test('[Fragen] beantwortete Fragen stehen nicht auf dem Blatt, nur offene', async () => {
  const { V, bank, konto } = await depotMitKontoUndStellen();
  const a = V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'Offen bleibt diese', an: { ref: bank }, gestellt: '2026-11-06' });
  const b = V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'Schon geklärt', an: { ref: bank }, gestellt: '2026-11-06' });
  V.frageBeantworten(b, { antwort: 'Ja.', antwortVon: { ref: bank }, antwortAm: '2026-11-07' });
  assert.ok(a);
  assert.deepEqual(V.questionSheetModel({ ref: bank }).questions.map((f) => f.question), ['Offen bleibt diese']);
});

test('[Fragen·Schema] Stufe 95 legt das leere Register an und ändert keinen Wert', async () => {
  const { V } = await frischesDepot();
  assert.ok(V.SCHEMA_VERSION_AKTUELL >= 95);
  const { STUFEN } = require('./fixtures/migrations-stufen.js');
  assert.ok(STUFEN.some((st) => st.nach === 95), 'die Stufe 95 steht in den Stufen-Fixtures');
});

test('[Fragen·Oberfläche] der Knopf steht an Konten und Medikation, mit der Zahl der offenen, sonst nirgends', async () => {
  const { V, bank, apotheke, konto } = await depotMitKontoUndStellen();
  assert.equal(typeof V.frageZeileHTML, 'function');
  assert.match(V.frageZeileHTML('finance', 'accounts'), /data-fragen-sektor="finance"/);
  assert.doesNotMatch(V.frageZeileHTML('finance', 'accounts'), /· \d+ offen/);
  assert.equal(V.frageZeileHTML('identity', 'givenName'), '', 'kein Knopf an einem Feld ohne Fragen-Ziel');
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'a', an: { ref: bank }, gestellt: '2026-11-06' });
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'b', an: { ref: bank }, gestellt: '2026-11-06' });
  V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'c', an: { ref: apotheke }, gestellt: '2026-11-06' });
  assert.match(V.frageZeileHTML('finance', 'accounts'), /· 2 offen/);
  assert.match(V.frageZeileHTML('health', 'medicationOngoing'), /· 1 offen/);
});

/* Maskierung an den Stellen der Textknoten-Grundlinie aus U2-ADR-523: Frage, Antwort und Namen von Stelle
   und Mensch tragen <script>, ", ' und &; Dialog und Blatt zeigen sie nur maskiert. Rot-Beweis: derselbe Lauf gegen eine
   Kopie des Kerns, deren escapeHTML nichts maskiert, findet das rohe <script>. */
const BOESE = '<script>x()</script> "zitat" \'apo\' & co';
const BOESE_MASKIERT = '&lt;script&gt;x()&lt;/script&gt; &quot;zitat&quot; &#39;apo&#39; &amp; co';
async function boeseAusgaben(opts) {
  const k = ladeKern(opts);
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  const bank = V.institutionHinzufuegen({ name: 'Bank ' + BOESE, art: 'bank' });
  const mensch = V.personHinzufuegen({ name: 'Mensch ' + BOESE });
  V.listenEintragHinzufuegen('finance', 'accounts', { institution: { ref: bank, override: '' }, accountType: 'Girokonto' });
  const konto = V.getData().sektoren.finance.accounts[0].id;
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'Frage ' + BOESE, an: { ref: bank }, gestellt: '2026-11-06' });
  const b = V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts' }, frage: 'Zweite ' + BOESE, an: { ref: mensch }, gestellt: '2026-11-06' });
  V.frageBeantworten(b, { antwort: 'Antwort ' + BOESE, antwortVon: { ref: mensch }, antwortAm: '2026-11-06' });
  const apo = V.institutionHinzufuegen({ name: 'Apotheke ' + BOESE, art: 'apotheke' });
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Mittel ' + BOESE, code: '' }]);
  V.sensibelFeldSetzen('health', 'medicationOngoing', false);
  return {
    dialog: V._fragenDialogHTML('finance', 'accounts'),
    blatt: V.questionSheetHTML(V.questionSheetModel({ ref: bank })),
    blattApotheke: V.questionSheetHTML(V.questionSheetModel({ ref: apo })),
  };
}
function rohesMarkup(html) {
  return ['<script', '"zitat"', "'apo'", '& co'].filter((roh) => html.includes(roh));
}

test('[Fragen·Maskierung] Frage, Antwort und Namen stehen in Dialog und Blatt nur maskiert', async () => {
  const { dialog, blatt, blattApotheke } = await boeseAusgaben();
  assert.deepEqual(rohesMarkup(blattApotheke), [], 'Blatt für die Apotheke');
  assert.ok(blattApotheke.includes('Mittel ' + BOESE_MASKIERT), 'die Angabe aus der Medikation steht maskiert');
  assert.equal(typeof dialog, 'string');
  assert.deepEqual(rohesMarkup(dialog), [], 'Dialog');
  assert.deepEqual(rohesMarkup(blatt), [], 'Blatt');
  for (const was of ['Frage ', 'Antwort ', 'Bank ', 'Mensch ']) assert.ok(dialog.includes(was + BOESE_MASKIERT), 'Dialog trägt ' + was + 'maskiert');
  for (const was of ['Frage ', 'Bank ']) assert.ok(blatt.includes(was + BOESE_MASKIERT), 'Blatt trägt ' + was + 'maskiert');
});

test('[Fragen·Maskierung·Rot-Beweis] ohne escapeHTML steht das rohe <script> in Dialog und Blatt', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const alt = "  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;').replace(/'/g, '&#39;');";
  assert.equal(quelle.split(alt).length, 2, 'die eine Zeile von escapeHTML ist auffindbar');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fragen-maskierung-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, quelle.replace(alt, '  return String(s);'));
  try {
    const { dialog, blatt, blattApotheke } = await boeseAusgaben({ htmlPfad: datei, backen: true });
    assert.ok(rohesMarkup(blattApotheke).includes('<script'), 'Angaben auf dem Blatt ohne Maskierung');
    assert.ok(rohesMarkup(dialog).includes('<script'), 'Dialog ohne Maskierung');
    assert.ok(rohesMarkup(blatt).includes('<script'), 'Blatt ohne Maskierung');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Fragen·Blatt] das Blatt für die Apotheke trägt die laufende Medikation (Voreinstellung)', async () => {
  const { V, apotheke } = await depotMitKontoUndStellen();
  V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Abstand zum Frühstück?', an: { ref: apotheke }, gestellt: '2026-11-06' });
  assert.deepEqual(V.questionSheetFields(apotheke), ['health.medicationOngoing']);
  const zurueck = V.questionSheetModel({ ref: apotheke });
  assert.deepEqual(zurueck.details, [], 'ab Werk ist die Medikation sensibel: ohne Freigabe nicht auf dem Blatt');
  assert.equal(zurueck.withheld, 1);
  assert.match(V.questionSheetHTML(zurueck), /Zurückgehalten, weil sensibel: 1/, 'das Blatt nennt die Zahl');
  assert.equal(V.questionSheetModel({ ref: apotheke }, null, { sensibel: true }).details.length, 1, 'mit Freigabe darauf');
  V.sensibelFeldSetzen('health', 'medicationOngoing', false);
  const m = V.questionSheetModel({ ref: apotheke });
  assert.equal(m.details.length, 1, 'die Person hat die Medikation als nicht sensibel eingestuft');
  assert.match(m.details[0].text, /Beispielmittel 100 mg/);
  assert.match(V.questionSheetHTML(m), /question-sheet-details[\s\S]*Beispielmittel 100 mg[\s\S]*Abstand zum Frühstück/);
  const ohneFrage = await depotMitKontoUndStellen();
  assert.deepEqual(ohneFrage.V.questionSheetFields(ohneFrage.apotheke), ['health.medicationOngoing'], 'auch ohne offene Frage');
});

test('[Fragen·Blatt·Freigabe] die Medikation kommt nur aufs Blatt, wenn sie in der Übersicht vor dem Senden angekreuzt ist', async () => {
  const { V, apotheke } = await depotMitKontoUndStellen();
  const ausschnitt = V.questionSheetFields(apotheke);
  const m = V.exportUebersichtModell(null, null, ausschnitt);
  const kandidaten = m.enthalten.concat(m.zurueckgehalten);
  assert.deepEqual(kandidaten.map((e) => e.sektor + '/' + e.feld), ['health/medicationOngoing'], 'die Übersicht bietet die Medikation an');
  const blatt = async (gewaehlt) => {
    let modell = null;
    await V.exportAuswahlEphemerAnwenden(kandidaten, gewaehlt, (o) => { modell = V.questionSheetModel({ ref: apotheke }, ausschnitt, o); });
    return modell;
  };
  const ohne = await blatt(new Set());
  assert.deepEqual(ohne.details, [], 'nicht angekreuzt: nicht auf dem Blatt');
  const mit = await blatt(new Set(['health/medicationOngoing']));
  assert.match(mit.details[0].text, /Beispielmittel 100 mg/, 'angekreuzt: auf dem Blatt');
  assert.equal(V.questionSheetModel({ ref: apotheke }).details.length, 0, 'die Auswahl gilt nur für dieses Blatt');
});

test('[Fragen·Blatt·Rot-Beweis] das Blatt für die Bank trägt keine Medikation; ein eigener Ausschnitt ersetzt die Voreinstellung', async () => {
  const { V, bank, apotheke, konto } = await depotMitKontoUndStellen();
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto }, frage: 'Kündigungsfrist?', an: { ref: bank }, gestellt: '2026-11-06' });
  V.sensibelFeldSetzen('health', 'medicationOngoing', false);
  const html = V.questionSheetHTML(V.questionSheetModel({ ref: bank }));
  assert.doesNotMatch(html, /Beispielmittel/, 'die Medikation geht nicht an die Bank');
  assert.deepEqual(V.questionSheetFields(bank), ['finance.accounts']);
  const leer = V.questionSheetModel({ ref: apotheke }, []);
  assert.deepEqual(leer.details, [], 'ein leerer Ausschnitt trägt keine Angabe');
});

/* FRAGE-TEXT-GEHT-VERLOREN (23.12.2026): Was in „Neue Frage“ oder in einer angefangenen Antwort steht, bleibt, bis die Person es
   übernimmt oder ausdrücklich verwirft. Der DOM-Stub hält keine Elemente; darum liest diese Probe das HTML des jeweils geöffneten
   Fensters in einen kleinen Baum und bedient ihn wie eine Person: tippen, Knopf, Hauptknopf, Schließen. Jedes Öffnen baut den
   Baum neu, wie ui.modal es im Browser tut. */
const OHNE_ENDE = new Set(['input', 'br', 'img', 'hr']);
class Knoten {
  constructor(name, attribute) { this.name = name; this.attribute = attribute; this.kinder = []; this.eltern = null; this.meldungen = []; this._wert = attribute.value || ''; this.open = false; }
  alle() { return this.kinder.flatMap((k) => [k, ...k.alle()]); }
  passt(sel) {
    return sel.split(',').some((s) => {
      const m = /^(\w+)?(?:\.([\w-]+))?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(s.trim());
      return !!m && (!m[1] || m[1] === this.name) && (!m[2] || String(this.attribute.class || '').split(' ').includes(m[2]))
        && (!m[3] || (m[3] in this.attribute && (m[4] === undefined || this.attribute[m[3]] === m[4])));
    });
  }
  querySelectorAll(sel) { return this.alle().filter((k) => k.passt(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getAttribute(a) { return a in this.attribute ? this.attribute[a] : null; }
  setAttribute(a, w) { this.attribute[a] = String(w); }
  removeAttribute(a) { delete this.attribute[a]; }
  hasAttribute(a) { return a in this.attribute; }
  closest(sel) { for (let k = this; k; k = k.eltern) if (k.passt(sel)) return k; return null; }
  insertAdjacentElement(ort, el) { this.meldungen.push(el); }
  addEventListener() {}
  focus() { this.fokus = true; }
  // Eine Auswahl trägt nur, was sie anbietet, und steht ohne Wahl auf ihrem ersten Eintrag.
  get value() { if (this.name !== 'select') return this._wert; const o = this.querySelectorAll('option').map((x) => x.getAttribute('value')); return o.includes(this._wert) ? this._wert : (this._gesetzt ? '' : (o[0] || '')); }
  set value(w) { this._wert = String(w); this._gesetzt = true; }
}
function baum(html) {
  const wurzel = new Knoten('wurzel', {});
  let da = wurzel;
  for (const m of String(html).matchAll(/<(\/)?(\w+)((?:"[^"]*"|[^>"])*)>/g)) {
    if (m[1]) { if (da.eltern) da = da.eltern; continue; }
    const attribute = {};
    for (const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attribute[a[1]] = a[2] === undefined ? '' : a[2];
    const k = new Knoten(m[2], attribute);
    k.eltern = da; da.kinder.push(k);
    if (!OHNE_ENDE.has(m[2]) && !/\/\s*$/.test(m[3])) da = k;
  }
  return wurzel;
}
// Das offene Fenster: `f.opt` sind seine Angaben, `f.box` sein Baum, `f.zu` steht nach dem Schließen auf true.
function fensterBedienen(k) {
  const f = { opt: null, box: null, zu: true, geaendert: false };
  const box = k.document.getElementById('modal-inhalt');
  box.querySelector = (sel) => (f.box ? f.box.querySelector(sel) : null);
  box.querySelectorAll = (sel) => (f.box ? f.box.querySelectorAll(sel) : []);
  k.V.ui.modal = (opt) => {
    f.opt = opt; f.box = baum(opt.koerperHTML); f.zu = false; f.geaendert = false;
    box.oninput = () => { f.geaendert = true; };
    return () => {};
  };
  f.schliessen = () => { f.zu = true; f.box = null; };
  f.hauptknopf = () => f.opt.onPrimaer(f.schliessen);
  // Wie in ui.modal: erst onAbbrechen, dann zu. Danach läuft, was aufgeschoben wurde.
  f.abbrechen = async () => { if (f.opt.onAbbrechen) f.opt.onAbbrechen(); f.schliessen(); await new Promise((r) => setTimeout(r, 5)); };
  f.feld = (sel) => { const el = f.box && f.box.querySelector(sel); assert.ok(el, 'im Fenster steht ' + sel); return el; };
  return f;
}
const TEXT = 'Darf ich das Mittel mit Milch nehmen?';

test('[Fragen·Textverlust] ohne Empfänger bleibt der Text stehen, das fehlende Feld ist benannt', async () => {
  const k = await frischesDepot();
  const { V } = k;
  V.getData().menschen.length = 0;   // auch die Person selbst steht nicht zur Wahl
  const f = fensterBedienen(k);
  V.flowFragenDialog('health', 'medicationOngoing');
  f.feld('[data-frage-neu-text]').value = TEXT;
  f.hauptknopf();
  assert.equal(f.zu, false, 'das Fenster bleibt offen');
  assert.equal(f.feld('[data-frage-neu-text]').value, TEXT, 'der Text steht noch da');
  const an = f.feld('[data-frage-neu-an]');
  assert.equal(an.getAttribute('aria-invalid'), 'true', '„An“ ist als fehlend markiert');
  assert.equal(an.meldungen[0].textContent, V.STRINGS.feldFehlerPflicht, 'mit einem sichtbaren Satz');
  assert.equal(an.fokus, true);
  assert.deepEqual(V.getData().fragen, [], 'gespeichert ist nichts Halbes');
  // Gegenprobe: fehlt der Text, ist der Text benannt und nicht „An“.
  f.feld('[data-frage-neu-text]').value = '';
  f.hauptknopf();
  assert.equal(f.feld('[data-frage-neu-text]').getAttribute('aria-invalid'), 'true');
});

test('[Fragen·Textverlust] nach „Neue Stelle“ steht der Text noch da, angelegt wie abgebrochen', async () => {
  const k = await depotMitKontoUndStellen();
  const { V, apotheke } = k;
  const offen = V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Wie lange?', an: { ref: apotheke }, gestellt: '2026-11-06' });
  const zweite = V.frageAnlegen({ ziel: { bereich: 'health', feld: 'medicationOngoing' }, frage: 'Wie oft?', an: { ref: apotheke }, gestellt: '2026-11-06' });
  const f = fensterBedienen(k);
  V.flowFragenDialog('health', 'medicationOngoing');
  assert.equal(f.geaendert, false, 'ein frisch geöffnetes Fenster gilt nicht als geändert');
  f.feld('[data-frage-neu-text]').value = TEXT;
  f.feld('[data-frage-neu-an]').value = apotheke;
  f.feld('.frage-antwort-form').open = true;
  f.feld('[data-frage-antwort]').value = 'Angefangene Antwort';
  // Getippt und wieder zugeklappt: auch das ist eine angefangene Antwort.
  const formZu = () => f.feld('[data-frage-id="' + zweite + '"]').querySelector('.frage-antwort-form');
  formZu().querySelector('[data-frage-antwort]').value = 'Zugeklappte Antwort';

  // Abgebrochen: das Fenster steht wieder da, wie es war.
  f.feld('[data-frage-neue-stelle]').onclick();
  assert.equal(f.opt.titel, V.STRINGS.refNeueInstitutionTitel, 'Vorbedingung: das Fenster für die neue Stelle ist offen');
  await f.abbrechen();
  assert.equal(f.zu, false, 'der Fragen-Dialog ist wieder offen');
  assert.equal(f.feld('[data-frage-neu-text]').value, TEXT);
  assert.equal(f.feld('[data-frage-neu-an]').value, apotheke, 'die Wahl davor gilt weiter');
  assert.equal(f.geaendert, true, 'Schließen fragt nach, bevor der Text verworfen wird');

  // Angelegt: Text und angefangene Antwort stehen da, die neue Stelle ist gewählt.
  f.feld('[data-frage-neue-stelle]').onclick();
  f.feld('[data-edit="name"]').value = 'Praxis am Probeplatz';
  f.hauptknopf();
  const praxis = V.getData().institutionen.find((i) => i.name === 'Praxis am Probeplatz');
  assert.ok(praxis, 'die Stelle ist angelegt');
  assert.equal(f.feld('[data-frage-neu-text]').value, TEXT);
  assert.equal(f.feld('[data-frage-neu-an]').value, praxis.id);
  assert.equal(f.feld('[data-frage-antwort]').value, 'Angefangene Antwort');
  assert.equal(f.feld('.frage-antwort-form').open, true);
  assert.equal(formZu().querySelector('[data-frage-antwort]').value, 'Zugeklappte Antwort');
  assert.equal(formZu().open, false, 'zugeklappt bleibt zugeklappt');

  // Übernommen: die Frage steht im Register, das Feld ist leer, die angefangene Antwort bleibt.
  f.hauptknopf();
  const neu = V.getData().fragen.find((x) => x.id !== offen && x.id !== zweite);
  assert.equal(neu.frage, TEXT);
  assert.deepEqual({ ...neu.an }, { ref: praxis.id });
  assert.equal(f.feld('[data-frage-neu-text]').value, '');
  assert.equal(f.box.querySelectorAll('[data-frage-antwort]').filter((el) => el.value === 'Angefangene Antwort').length, 1);
});

test('[Fragen·Textverlust·Rot-Beweis] mit dem alten Hauptknopf und ohne Zurückschreiben ist der Text weg', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  let quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const tauschen = (neu, alt) => { assert.equal(quelle.split(neu).length, 2, 'die Stelle steht genau einmal im Kern: ' + neu.trim().slice(0, 60)); quelle = quelle.replace(neu, () => alt); };
  tauschen("    onPrimaer: () => {\n      const box = _questionBox();", "    onPrimaer: (schliessen) => {\n      const box = _questionBox();");
  tauschen('      if (fehlt) { feldFehlerSetzen(fehlt, STRINGS.feldFehlerPflicht); if (fehlt.focus) fehlt.focus(); return; }\n', '      if (fehlt) { schliessen(); return; }\n');
  tauschen('  _questionDraftWrite(entwurf);\n}', '}');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fragen-textverlust-'));
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, quelle);
  try {
    const k = ladeKern({ htmlPfad: datei, backen: true });
    const { V } = k;
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Testerin');
    V.getData().menschen.length = 0;
    const f = fensterBedienen(k);
    V.flowFragenDialog('health', 'medicationOngoing');
    f.feld('[data-frage-neu-text]').value = TEXT;
    f.hauptknopf();
    assert.equal(f.zu, true, 'das Fenster schließt, der Text ist weg');
    assert.deepEqual(V.getData().fragen, [], 'und nirgends gespeichert');
    V.flowFragenDialog('health', 'medicationOngoing');
    f.feld('[data-frage-neu-text]').value = TEXT;
    f.feld('[data-frage-neue-stelle]').onclick();
    f.feld('[data-edit="name"]').value = 'Praxis am Probeplatz';
    f.hauptknopf();
    assert.equal(f.feld('[data-frage-neu-text]').value, '', 'nach „Neue Stelle“ ist das Feld leer');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Fragen·Oberfläche] der Druck des Blatts ist eine Weitergabe mit Nachfrage', () => {
  const { AUSGABEWEGE_EINORDNUNG: EINORDNUNG } = require('../tools/lib/ausgabewege-einordnung.js');
  const e = (EINORDNUNG || {}).openQuestionSheet;
  assert.ok(e, 'openQuestionSheet ist eingeordnet');
  assert.equal(e.klasse, 'weitergabe');
  assert.equal(e.nachfrage, 'selbst');
});
