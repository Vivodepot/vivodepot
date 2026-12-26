'use strict';
/* Befund VORSORGE-FELDER-NENNEN-PRIVATE-PERSON (23.12.2026, HOCH): Bevollmächtigte, vorgeschlagene Betreuung, Ersatz und „soll nicht bestellt
   werden“ standen in den Ausgaben mit Namen, auch wenn die Person in der Personenliste als „Privat“ markiert ist. Die Übersicht davor nannte sie nicht.
   Maßstab: die Rolle „Bevollmächtigte“ (U2-ADR-466 Nr. 5). Ohne Freigabe steht „Privat“, mit Freigabe der Name; Personenfelder ohne
   diese Rolle behalten ihn; die Liste mit der Rolle gilt als Ganzes (Nachtrag zu U2-ADR-156 Nr. 3). Geprüft am Datensatz, an der Antwort, am Situationsblatt und am erzeugten PDF samt eingebetteter Datei.
   Alle Angaben sind erfunden. Rot-Beweis: am Stand davor nennt jeder Weg den Namen; die letzte Probe hält das an der Prüfung selbst fest. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const B = 'advanceCare', L = 'provisionInstruments', NAME = 'Paul Beispielmann', TEL = '0301234599';
const FELDER = [['authorizedPersons', 'enduring-power-of-attorney', true], ['proposedPerson', 'custodianship-declaration', false],
  ['alternatePerson', 'custodianship-declaration', false], ['whoShouldNotBeAppointed', 'custodianship-declaration', false]];
const META = { id: 'p', titel: 'Probe' };

async function depot(feld, art, mehrfach, privat) {
  const k = ladeMitAusgabe({ zusatzBindungen: ['bereichDatensatz', 'situationModell', '_situationDatensatz', 'docxBereichModell'] }), V = k.V;
  await V.depotAnlegen('vorsorge-privat-pw-2026');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const id = V.personHinzufuegen({ name: NAME, tel: TEL, nichtMitgeben: privat });
  V.listenEintragHinzufuegen(B, L, { instrument: art, [feld]: mehrfach ? [{ ref: id }] : { ref: id } });
  return Object.assign(k, { id });
}
const zeile = (V) => V.getData().sektoren[B][L][0];
const nennt = (s, id) => s.includes(NAME) || s.includes(TEL) || (!!id && s.includes(id));
const anfrage = () => ({ modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probestelle', anbieterId: 'probe', zweck: 'Probe', grundlage: 'Einwilligung',
  vorgang: 'v1', gueltigBis: '2099-12-31', antwort: { art: 'einmalpasswort', an: 'stelle@beispiel.example' }, felder: [{ kennung: B + '.' + L, zweck: 'Probe', pflicht: true }] });

const WEGE = [
  ['Zusammenstellung', (V, o) => V.zusammenstellungDatensatz([B + '.' + L], META, o)],
  ['Datensatz des Bereichs', (V, o) => V.__zusatz.bereichDatensatz(B, o)],
  ['Antwort auf eine Anfrage', (V, o) => V.anfrageAntwortDatensatz(anfrage(), o)],
];
test('[Vorsorge·Privat] ohne Freigabe steht in Zusammenstellung, Bereich und Antwort „Privat“, kein Name, keine Nummer, keine Kennung', async () => {
  for (const [feld, art, mehr] of FELDER) {
    const { V, id } = await depot(feld, art, mehr, true), vorher = JSON.stringify(zeile(V));
    for (const [weg, bau] of WEGE) {
      const ds = bau(V, {}), e = ds.felder.find((f) => f.feld === L), s = JSON.stringify(ds);
      assert.ok(e, weg + ' trägt die Liste');
      assert.ok(!nennt(s, id), feld + ' · ' + weg + ' nennt die private Person');
      const p = [].concat(e.roh[0][feld]);
      assert.equal(p.length, 1, 'der Eintrag selbst bleibt stehen');
      assert.equal(p[0].override, 'Privat', feld + ' · ' + weg);
    }
    assert.equal(JSON.stringify(zeile(V)), vorher, 'das Depot selbst bleibt unverändert');
  }
});
test('[Vorsorge·Privat·Freigabe] mit Freigabe steht der Name', async () => {
  for (const [feld, art, mehr] of FELDER) {
    const { V } = await depot(feld, art, mehr, true);
    for (const [weg, bau] of WEGE) assert.ok(JSON.stringify(bau(V, { sensibel: true })).includes(NAME), feld + ' · ' + weg);
  }
});
test('[Vorsorge·Privat·Kontrolle] eine nicht private Person steht unverändert mit Namen und Verweis da', async () => {
  for (const [feld, art, mehr] of FELDER) {
    const { V, id } = await depot(feld, art, mehr, false);
    for (const [weg, bau] of WEGE) {
      const ds = bau(V, {}), e = ds.felder.find((f) => f.feld === L);
      assert.ok(JSON.stringify(ds).includes(NAME), feld + ' · ' + weg);
      assert.equal([].concat(e.roh[0][feld])[0].ref, id);
    }
  }
});
test('[Vorsorge·Privat·Abgleich] die Ansicht der Anfrage zeigt, was die Antwort trägt', async () => {
  const { V, id } = await depot(...FELDER[0], true);
  const ab = V.anfrageAbgleich(anfrage()), e = ab.vorhanden.find((f) => f.feld === L);
  assert.equal(e.wert, V.anfrageAntwortDatensatz(anfrage(), {}).felder.find((f) => f.feld === L).wert);
  assert.ok(!nennt(JSON.stringify(ab.vorhanden), id) && e.wert.includes('Privat'), e.wert);
});
test('[Vorsorge·Privat·Rolle] Personenfelder ohne die Rolle „Bevollmächtigte“ behalten den Namen; die Liste mit der Rolle gilt als Ganzes wie im Empfängerkreis', async () => {
  const { V, id } = await depot(...FELDER[0], true), def = V.feldDefFuer(B, L), rolle = def.unterFelder.find((u) => u.id === 'authorizedPersons').rolle;
  assert.ok(rolle, 'Vorbedingung: die Bevollmächtigten tragen eine Rolle');
  for (const [feld] of FELDER) assert.equal(def.unterFelder.find((u) => u.id === feld).rolle, rolle, 'Vorbedingung: ' + feld);
  assert.notEqual(V.feldDefFuer(B, 'supportPerson').rolle, rolle, 'Vorbedingung');
  V.sektorFeldSetzen(B, 'supportPerson', { ref: id });
  const ohne = V.zusammenstellungDatensatz([B + '.supportPerson'], META, {});
  assert.equal(ohne.felder[0].wert, NAME);
  const { V: W, id: w } = await depot('proposedPerson2', 'guardian-nomination', false, true);
  assert.ok(!nennt(JSON.stringify(W.zusammenstellungDatensatz([B + '.' + L], META, {})), w));
});
test('[Vorsorge·Privat·Rückweg] die eigene Datei wieder eingelesen lässt den Verweis im Depot stehen und legt keine zweite Zeile an', async () => {
  for (const [feld, art, mehr] of FELDER) {
    const { V } = await depot(feld, art, mehr, true), vorher = JSON.stringify(V.getData().sektoren[B][L]), menschen = V.getData().menschen.length;
    const text = JSON.stringify(V.__zusatz.bereichDatensatz(B, {}));
    for (let i = 0; i < 2; i++) V.importAnwenden(V.kernAPI.importVorschau(V.importFormatErkennen(text, B), text), { alleKonflikte: true });
    assert.equal(JSON.stringify(V.getData().sektoren[B][L]), vorher, feld);
    assert.equal(V.getData().menschen.length, menschen, 'niemand kommt still dazu');
  }
});
test('[Vorsorge·Privat·Mehrere] neben der privaten Person bleibt die andere mit Namen stehen, ein eigener Text am Verweis nennt sie nicht', async () => {
  const { V, id } = await depot(...FELDER[0], true);
  const o = V.personHinzufuegen({ name: 'Otto Offen' });
  zeile(V).authorizedPersons = [{ ref: id, override: 'Paul, mein Nachbar' }, { ref: o }];
  const e = V.zusammenstellungDatensatz([B + '.' + L], META, {}).felder[0];
  assert.deepEqual(e.roh[0].authorizedPersons.map((x) => x.override || x.ref), ['Privat', o]);
  assert.ok(e.wert.includes('Otto Offen') && !e.wert.includes('mein Nachbar'), e.wert);
});
test('[Vorsorge·Privat·Situation] kein Situationsblatt nennt die private Person über diese Felder, weder im Text noch in seiner Datei', async () => {
  let gesehen = 0;
  for (const [feld, art, mehr] of FELDER) {
    const a = await depot(feld, art, mehr, true), b = await depot(feld, art, mehr, false);
    for (const s of a.V.SITUATIONEN) {
      const lies = (V) => [V.__zusatz.situationModell(s.id), V.__zusatz._situationDatensatz(s.id)].map((x) => JSON.stringify(x) || '');
      if (lies(b.V).some((t) => t.includes(NAME))) gesehen++;
      for (const t of lies(a.V)) assert.ok(!nennt(t, a.id), feld + ' · ' + s.id);
    }
  }
  assert.ok(gesehen > 0, 'Kontrolle: ein Blatt trägt die Vorsorgedokumente');
});

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vorsorge-privat-')), p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\s+/g, ' ');
  } catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist rot, keine Auslassung.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function eingebettet(bytes) {
  const t = bytes.toString('latin1'); let aus = '';
  for (let i = t.indexOf('/Type /EmbeddedFile'); i >= 0; i = t.indexOf('/Type /EmbeddedFile', i)) {
    const laenge = parseInt(/\/Length\s+(\d+)/.exec(t.slice(i, i + 500))[1], 10);
    let s = t.indexOf('stream', i) + 6; if (t[s] === '\r') s++; if (t[s] === '\n') s++;
    aus += bytes.slice(s, s + laenge).toString('utf8') + '\n'; i = s + laenge;
  }
  return aus;
}
/* Über den Knopfweg: Übersicht, Häkchen nach `waehle`, Ausgabe. */
async function pdf(k, oeffnen, waehle) {
  let dialog = null;
  k.V.ui.modal = (o) => { dialog = o; return () => {}; };
  oeffnen(k.V);
  const boxen = [...String(dialog.koerperHTML).matchAll(/<input type="checkbox" class="export-auswahl"[^>]*>/g)].map(([h]) => {
    const a = (n) => (new RegExp(' ' + n + '="([^"]*)"').exec(h) || [])[1];
    return { checked: waehle(a('data-feld')), getAttribute: a };
  });
  const vorher = k.document.querySelectorAll;
  k.document.querySelectorAll = (s) => (s === '.export-auswahl' ? boxen : vorher.call(k.document, s));
  await dialog.onPrimaer(() => {});
  k.document.querySelectorAll = vorher;
  assert.equal(await warteAufDateien(k, 1, 15000), 1, 'das PDF entsteht');
  const b = await k.bytes(0);
  return { text: pdfText(b), datei: eingebettet(b) };
}
const gesamt = (V) => V.flowVollDepotPdf(), bereich = (V) => V.flowBereichPdf(B), nurListe = (f) => f === L;
test('[Vorsorge·Privat·PDF] Gesamt- und Bereichs-PDF nennen die private Person weder auf der Seite noch in der eingebetteten Datei', async () => {
  for (const [feld, art, mehr] of FELDER) for (const [weg, oeffnen] of [['gesamt', gesamt], ['bereich', bereich]]) {
    const k = await depot(feld, art, mehr, true), r = await pdf(k, oeffnen, nurListe);
    assert.ok(r.datei.includes(L), 'Kontrolle: die eingebettete Datei trägt die Liste');
    assert.ok(!nennt(r.text), feld + ' · ' + weg + ' · Seite');
    assert.ok(!nennt(r.datei, k.id), feld + ' · ' + weg + ' · eingebettete Datei');
    assert.ok(r.datei.includes('"Privat"'), feld + ' · ' + weg);
  }
});
test('[Vorsorge·Privat·PDF·Freigabe] wählt die Person den privaten Eintrag der Personenliste mit aus, steht der Name auch am Vorsorgedokument', async () => {
  const k = await depot(...FELDER[0], true), r = await pdf(k, gesamt, (f) => nurListe(f) || f === 'person:' + k.id);
  assert.ok(!/Privat(?!e)/.test(r.text.slice(r.text.indexOf('Vorsorgedokumente'))) && r.text.split(NAME).length > 2, r.text);
});
test('[Vorsorge·Privat·PDF·Kontrolle] eine nicht private Person steht auf der Seite und in der Datei', async () => {
  const r = await pdf(await depot(...FELDER[0], false), gesamt, nurListe);
  assert.ok(r.text.includes(NAME) && r.datei.includes(NAME));
});
test('[Vorsorge·Privat·Rot-Beweis] die Prüfung schlägt an Name, Nummer und Kennung an und schweigt bei „Privat“', () => {
  assert.ok(nennt('x ' + NAME) && nennt('x ' + TEL) && nennt('{"ref":"p-1"}', 'p-1'));
  assert.equal(nennt('[{"override":"Privat"}]', 'p-1'), false);
});
