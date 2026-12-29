'use strict';
/* Befund BANKVOLLMACHT-NENNT-PRIVATE-PERSON (23.12.2026, HOCH): Ein Konto verweist auf eine Bankvollmacht. In den Ausgaben stand dort der Name
   der bevollmächtigten Person, auch wenn sie in der Personenliste als „Privat“ markiert ist. Am Vorsorgedokument selbst steht „Privat“.
   Maßstab wie dort: U2-ADR-466 Nr. 5. Ohne Freigabe steht „Privat“, mit Freigabe der Name. Alle Angaben sind erfunden.
   Rot-Beweis: [Rot-Beweis] nimmt den Filter aus einer Kopie des Kerns, dann nennt die Ausgabe den Namen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const PRIV = { id: 'p-privat', name: 'Paul Beispielmann', tel: '0301234599', nichtMitgeben: true };
const OFFEN = { id: 'p-offen', name: 'Otto Offen', tel: '0301234500' };
const META = { id: 'p', titel: 'Probe' };
const ZUSATZ = ['bereichDatensatz', '_situationDatensatz', 'situationModell', 'rowReferenceOptions'];
const nennt = (x) => { const s = typeof x === 'string' ? x : JSON.stringify(x) || ''; return s.includes(PRIV.name) || s.includes(PRIV.tel); };

async function depot(opts, privat, personen) {
  const k = opts && opts.ausgabe ? ladeMitAusgabe({ zusatzBindungen: ZUSATZ })
    : ladeKern(Object.assign({ zusatzBindungen: ZUSATZ }, opts || {}));
  const V = k.V;
  await V.depotAnlegen('konto-vollmacht-pw-2026');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const d = V.getData();
  d.menschen = (d.menschen || []).concat([Object.assign({}, PRIV, { nichtMitgeben: privat !== false }), Object.assign({}, OFFEN)]);
  d.sektoren.advanceCare = { provisionInstruments: [{ id: 'v1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank',
    authorizedPersons: (personen || [PRIV.id, OFFEN.id]).map((ref) => ({ ref })) }] };
  d.sektoren.finance = { accounts: [{ id: 'k1', note: 'KANkonto', bankingPowersOfAttorneyFrom: [{ ref: 'v1' }] }] };
  V.setData(d);
  return k;
}
const anfrage = () => ({ modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probestelle', anbieterId: 'probe', zweck: 'Probe', grundlage: 'Einwilligung',
  vorgang: 'v1', gueltigBis: '2099-12-31', antwort: { art: 'einmalpasswort', an: 'stelle@beispiel.example' }, felder: [{ kennung: 'finance.accounts', zweck: 'Probe', pflicht: true }] });
const WEGE = [
  ['Zusammenstellung', (V, o) => V.zusammenstellungDatensatz(['finance.accounts'], META, o)],
  ['Datensatz des Bereichs', (V, o) => V.__zusatz.bereichDatensatz('finance', o)],
  ['Antwort auf eine Anfrage', (V, o) => V.anfrageAntwortDatensatz(anfrage(), o)],
  ['Bereichs-PDF', (V, o) => V.bereichVollModell('finance', o)],
  ['Word-Modell (heute ohne Aufrufer)', (V, o) => V.docxBereichModell('finance', o)],
];

test('[Konto·Privat] ohne Freigabe nennt kein Weg die private Person; „Privat“ und die andere Person stehen da', async () => {
  const { V } = await depot(), vorher = JSON.stringify(V.getData().sektoren);
  for (const [weg, bau] of WEGE) {
    const s = JSON.stringify(bau(V, {}));
    assert.ok(s.includes('KANkonto'), 'Kontrolle: ' + weg + ' trägt das Konto');
    assert.ok(!nennt(s), weg + ' nennt die private Person');
    assert.ok(s.includes('Privat, ' + OFFEN.name), weg);
  }
  assert.equal(JSON.stringify(V.getData().sektoren), vorher, 'das Depot selbst bleibt unverändert');
});

test('[Konto·Privat·Freigabe] mit Freigabe steht der Name; eine nicht private Person steht immer da', async () => {
  const { V } = await depot(), { V: W } = await depot(null, false);
  for (const [weg, bau] of WEGE) {
    assert.ok(nennt(bau(V, { sensibel: true })), weg + ' mit Freigabe');
    assert.ok(nennt(bau(W, {})), weg + ' ohne Markierung');
  }
});

test('[Konto·Privat·Anzeige] in der eigenen App bleibt der Name, in der Auswahl auch', async () => {
  const { V } = await depot();
  assert.ok(nennt(V.rowReferenceText({ ref: 'v1' }, 'bank-power-of-attorney', true)));
  assert.ok(nennt(V.__zusatz.rowReferenceOptions('bank-power-of-attorney')));
});

test('[Konto·Privat·Liste] ist die Liste der Vorsorgedokumente als Ganzes geschützt, steht am Konto nur die Art', async () => {
  const { V } = await depot(), d = V.getData();
  d.sensibelFelder = { advanceCare: { provisionInstruments: true } };
  V.setData(d);
  for (const [weg, bau] of WEGE) {
    const s = JSON.stringify(bau(V, {}));
    assert.ok(s.includes('KANkonto') && !nennt(s) && !s.includes(OFFEN.name), weg);
  }
});

test('[Konto·Privat·Kreis] kein enger Empfängerkreis nennt sie, weder in der Datei noch im PDF', async () => {
  const { V } = await depot();
  let gesehen = 0;
  for (const b of V.empfaengerBausteineAlle().filter((x) => !x.weit)) {
    const kreis = { id: 'k', name: 'Kreis', bausteine: [b.id] };
    const zuschnitt = V.empfaengerZuschnittModell(kreis), pdf = (V.empfaengerPdfModell(kreis) || {}).modell;
    if (JSON.stringify(pdf).includes('KANkonto')) { gesehen++; assert.ok(JSON.stringify(pdf).includes(OFFEN.name), b.id); }
    // Notfall und Pflege führen die Bevollmächtigten, wie entschieden; hier zählt nur, was über das Konto kommt.
    if (['notfall', 'pflege'].includes(b.id)) continue;
    assert.ok(!nennt(zuschnitt), b.id + ' · Datei');
    assert.ok(!nennt(pdf), b.id + ' · PDF');
  }
  assert.ok(gesehen > 0, 'Kontrolle: ein Kreis trägt das Konto');
});

test('[Konto·Privat·Formate] kein Format-Export ohne Freigabe nennt sie', async () => {
  const { V } = await depot();
  let gebaut = 0;
  for (const f of V.formatListe('export')) {
    let aus; try { aus = await f.baue({}); } catch (e) { assert.fail(f.id + ': ' + e.message); }
    if (aus == null) continue;
    gebaut++;
    const t = typeof aus === 'string' ? aus : JSON.stringify(aus);
    // Ein SD-JWT trägt seine Angaben base64url-kodiert.
    const klar = t + ' ' + t.split(/[.~"]/).map((x) => Buffer.from(x, 'base64url').toString('utf8')).join(' ');
    assert.ok(!nennt(klar), f.id);
  }
  assert.ok(gebaut > 3, 'Kontrolle: Formate wurden gebaut');
});

test('[Konto·Privat·Situation] kein Situationsblatt nennt sie, weder im Text noch in seiner Datei', async () => {
  const { V } = await depot();
  for (const s of V.SITUATIONEN) for (const bau of ['situationModell', '_situationDatensatz']) assert.ok(!nennt(V.__zusatz[bau](s.id)), s.id + ' · ' + bau);
});

test('[Konto·Privat·Mehrere] mehrere Vollmachten an einem Konto bleiben alle stehen, jede mit ihren Personen; die Inhaberin selbst ist nie „Privat“', async () => {
  const { V } = await depot(), d = V.getData(), ich = d.menschen.find((m) => m.name === 'Ida Inhaberin');
  assert.ok(ich, 'Vorbedingung: die Inhaberin steht in der Personenliste');
  const zeile = (id, ref) => Object.assign({}, d.sektoren.advanceCare.provisionInstruments[0], { id, authorizedPersons: [{ ref }] });
  d.sektoren.advanceCare.provisionInstruments = [zeile('v1', PRIV.id), zeile('v2', OFFEN.id), zeile('v3', ich.id)];
  d.sektoren.finance.accounts[0].bankingPowersOfAttorneyFrom = [{ ref: 'v1' }, { ref: 'v2' }, { ref: 'v3' }];
  ich.nichtMitgeben = true;
  d.inhaberPersonId = ich.id;   // wie beim Anlegen in der App
  V.setData(d);
  for (const [weg, bau] of WEGE) assert.ok(JSON.stringify(bau(V, {})).includes('Privat, ' + OFFEN.name + ', Ida Inhaberin'), weg);
});

test('[Konto·Privat·Rückweg] die eigene Datei wieder importiert lässt Verweis, Vollmacht und Personen stehen; „Privat“ kommt nicht ins Depot', async () => {
  const { V } = await depot(), vorher = JSON.parse(JSON.stringify(V.getData().sektoren)), menschen = JSON.stringify(V.getData().menschen);
  const text = JSON.stringify(V.__zusatz.bereichDatensatz('finance', {}));
  for (let i = 0; i < 2; i++) V.importAnwenden(V.kernAPI.importVorschau(V.importFormatErkennen(text, 'finance'), text), { alleKonflikte: true });
  const s = V.getData().sektoren;
  assert.deepEqual(JSON.parse(JSON.stringify(s.advanceCare)), vorher.advanceCare, 'die Vollmacht bleibt, keine zweite');
  assert.equal(JSON.stringify(V.getData().menschen), menschen, 'niemand kommt still dazu');
  // Eine Kontozeile hängt der Import wie jede Listenzeile an; hier zählt, dass jede den Verweis und kein „Privat“ trägt.
  for (const k of s.finance.accounts) assert.deepEqual(k.bankingPowersOfAttorneyFrom, [{ ref: 'v1' }]);
});

test('[Konto·Privat·PDF] das erzeugte PDF des Bereichs nennt sie weder auf der Seite noch in der eingebetteten Datei', async () => {
  for (const privat of [true, false]) {
    const k = await depot({ ausgabe: true }, privat);
    let dialog = null;
    k.V.ui.modal = (o) => { dialog = o; return () => {}; };
    k.V.flowBereichPdf('finance');
    const boxen = [...String(dialog.koerperHTML).matchAll(/<input type="checkbox" class="export-auswahl"[^>]*>/g)].map(([h]) => {
      const a = (n) => (new RegExp(' ' + n + '="([^"]*)"').exec(h) || [])[1];
      return { checked: a('data-feld') === 'accounts', getAttribute: a };
    });
    const vorher = k.document.querySelectorAll;
    k.document.querySelectorAll = (s) => (s === '.export-auswahl' ? boxen : vorher.call(k.document, s));
    await dialog.onPrimaer(() => {});
    k.document.querySelectorAll = vorher;
    assert.equal(await warteAufDateien(k, 1, 15000), 1, 'das PDF entsteht');
    const bytes = await k.bytes(0), text = pdfText(bytes), datei = bytes.toString('utf8');
    assert.ok(text.includes('KANkonto') && datei.includes('KANkonto'), 'Kontrolle: Seite und eingebettete Datei tragen das Konto');
    assert.equal(nennt(text), !privat, 'Seite');
    assert.equal(nennt(datei), !privat, 'eingebettete Datei');
  }
});
function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'konto-privat-')), p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    return require('node:child_process').execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\s+/g, ' ');
  } catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist rot, keine Auslassung.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Konto·Privat·Rot-Beweis] ohne den Filter nennt jeder Weg und das Kreis-PDF die private Person', async () => {
  const html = fs.readFileSync(KERN, 'utf8');
  const FILTER = ['free === false ? _ohnePrivateMitRolle(def.area, def.list, row)[def.persons] : row[def.persons]', 'row[def.persons]'];
  // Since 27.12.2026 the PDF for a circle is drawn from its part alone; the part holds no private person. So its proof takes both away.
  const FROM_PART = ['_drawFrom(zuDrucken, () => vollDepotModell(', '((_, draw) => draw())(zuDrucken, () => vollDepotModell('];
  const changed = (cuts) => cuts.reduce((s, [a, b]) => { assert.equal(s.split(a).length, 2, 'der Filter steht nicht mehr an seinem Ort, die Probe muss nachgezogen werden'); return s.replace(a, b); }, html);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'konto-rot-'));
  try {
    const htmlPfad = path.join(dir, 'vivodepot.html');
    const circle = { id: 'k', name: 'Kreis', bausteine: ['bereich:finance'] };
    fs.writeFileSync(htmlPfad, changed([FILTER]));
    const { V } = await depot({ htmlPfad, backen: true });
    for (const [weg, bau] of WEGE) assert.ok(nennt(bau(V, {})), weg);
    assert.equal(nennt(V.empfaengerPdfModell(circle).modell), false, 'Kreis-PDF: der Zuschnitt allein hält die Person zurück');
    fs.writeFileSync(htmlPfad, changed([FILTER, FROM_PART]));
    const { V: W } = await depot({ htmlPfad, backen: true });
    assert.ok(nennt(W.empfaengerPdfModell(circle).modell), 'Kreis-PDF ohne beides');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
