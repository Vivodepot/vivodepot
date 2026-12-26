'use strict';
/* The PDF of an occasion names what is open and says how many fields were not released, and neither tells what a withheld answer is
   (findings of 24.12.2026).
   A field behind a sensitive answer appears only for a certain answer. Counted or listed, it gave the answer away: with a care level on file the
   nursing home record counted one field more than without one. Checked here:
     (a) over every occasion and every area: whatever a sensitive field contains, the number and the list of open details stay the same;
     (b) a request: the answer says the same whatever the withheld answer is, and the overview of the person says what the answer says;
     (c) the PDF names the open details; a withheld field appears neither with its name nor with its content, on the sheet or in the attachment;
     (d) a detail the person takes out of the choice only raises the number. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { wurzelIstOeffentlich } = require('../tools/lib/wurzel-kopfzeile.js');
const { ladeMitAusgabe, echtesJsPdf } = require('./ausgabe-fang.js');
const { changedCore } = require('./helfer/changed-core.js');

const PW = 'Anlass-Fehlend-2026!';
const OCCASIONS = ['geburt', 'volljaehrig', 'hauskauf', 'notar', 'arzt', 'einfach-so', 'krankenhaus', 'pflegeheim', 'erbfall', 'todesfall-uebernahme'];
const NAME = 'Beispielname', MARK = 'Musterinhalt-4711';
const said = (ds) => JSON.stringify([ds.zurueckgehalten.sensibel, ds.fehlend.map((f) => f.bereich + '.' + f.feld)]);
async function kern(sektoren, lade) {
  const k = (lade || ladeKern)();
  await k.V.depotAnlegen(PW);
  const d = k.V.getData();
  Object.assign(d.sektoren, sektoren || {});
  k.V.setData(d);
  return k;
}
// The answers worth trying for a field: every option it has and every answer another field of the area waits for.
function answers(field, fields) {
  const out = new Set([JSON.stringify(field.typ === 'liste' ? [{ id: 'x', text: 'x' }] : 'x')]);
  for (const o of field.optionen || []) out.add(JSON.stringify(o && typeof o === 'object' ? (o.wert ?? o.id ?? o.code) : o));
  for (const gate of fields.flatMap((f) => [f.sichtbarWenn, f.verborgenWenn])) {
    if (!gate || typeof gate !== 'object' || gate.feld !== field.id) continue;
    if (typeof gate.minAnzahl === 'number') out.add(JSON.stringify(Array.from({ length: gate.minAnzahl }, (_, i) => ({ id: 'x' + i }))));
    else for (const w of [].concat(gate.wert)) if (w !== '' && w != null) out.add(JSON.stringify(w));
  }
  return [...out].filter((w) => w !== undefined).map((w) => JSON.parse(w));
}

async function toldBy(V) {
  const data = V.getData(), areas = V.SEKTOREN.map((s) => s.id);
  // The public tree has a catalogue of its own that does not know every occasion; here every one has to be there.
  const occasions = OCCASIONS.filter((id) => V.anlassDatensatz(id, { sensibel: false }));
  assert.ok(occasions.length === OCCASIONS.length || wurzelIstOeffentlich(path.join(__dirname, '..')), 'control: every occasion is there: ' + occasions);
  const ways = occasions.map((id) => ['occasion ' + id, () => V.anlassDatensatz(id, { sensibel: false })])
    .concat(areas.map((id) => ['area ' + id, () => V.zusammenstellungDatensatz(V.bereichFelder(id).map((f) => id + '.' + f.id), { id: 'x', titel: 'x' }, { sensibel: false })]));
  const before = ways.map(([, make]) => said(make())), told = new Set();
  let tried = 0;
  for (const id of areas) {
    const fields = V.bereichFelder(id), values = data.sektoren[id] = data.sektoren[id] || {};
    for (const f of fields.filter((x) => V.feldIstSensibel(x, id))) for (const answer of answers(f, fields)) {
      const old = values[f.id];
      values[f.id] = answer; tried++;
      ways.forEach(([name, make], i) => { if (said(make()) !== before[i]) told.add(id + '.' + f.id + ' in ' + name); });
      if (old === undefined) delete values[f.id]; else values[f.id] = old;
    }
  }
  assert.ok(tried > 300, 'control: many answers were tried (' + tried + ')');
  return [...told];
}
test('[Occasion·Open and withheld·(a)] no sensitive answer changes the number or the list, for every occasion and every area', async () => {
  assert.deepEqual(await toldBy((await kern()).V), []);
});

test('[Occasion·Open and withheld·(a)·Rot-Beweis] without the rule the number and the list give the care level away', async () => {
  const { V } = await kern(null, () => changedCore('return tied(fdef) || (feldNurMitWert(fdef) && withheld(fdef));', 'return false;', ladeKern));
  const told = await toldBy(V);
  assert.ok(told.some((t) => t.startsWith('socialInsurance.careLevel in ')), JSON.stringify(told.slice(0, 5)));
});

test('[Occasion·Open and withheld·(b)] the answer to a request says the same whatever a withheld answer is, and the overview agrees', async () => {
  const { V } = await kern();
  const data = V.getData(), told = [], apart = [];
  let tried = 0;
  for (const s of V.SEKTOREN) {
    const fields = V.bereichFelder(s.id), values = data.sektoren[s.id] = data.sektoren[s.id] || {};
    for (const gate of fields.filter((x) => V.feldIstSensibel(x, s.id))) {
      const tied = fields.filter((x) => [x.sichtbarWenn, x.verborgenWenn].some((g) => g && g.feld === gate.id));
      for (const f of tied.concat(gate)) {
        const request = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Musterstelle', zweck: 'Probe', grundlage: 'Einwilligung', vorgang: 'v1', gueltigBis: '2099-12-31',
          felder: [{ kennung: s.id + '.' + f.id, zweck: 'z', pflicht: true }], antwort: { art: 'einmalpasswort' } };
        const heard = () => {
          const ds = V.anfrageAntwortDatensatz(request, {}), ab = V.anfrageAbgleich(request);
          assert.ok(ds && ab.ok, 'control: the request is valid: ' + (ab && ab.grund));
          if (ab.vollstaendigMitVorgaben !== ds.vollstaendig) apart.push(s.id + '.' + f.id);
          return JSON.stringify([ds.zurueckgehalten, ds.vollstaendig, ds.fehlend.length]);
        };
        const empty = heard();
        for (const answer of answers(gate, fields)) {
          values[gate.id] = answer; tried++;
          if (heard() !== empty) told.push(s.id + '.' + f.id + ' tells ' + gate.id);
          delete values[gate.id];
        }
      }
    }
  }
  assert.ok(tried > 300, 'control: many answers were tried (' + tried + ')');
  assert.deepEqual([...new Set(told)], []);
  assert.deepEqual([...new Set(apart)], []);
});

// The sheet as text, and the record that lies in the PDF when no standard file does.
async function sheet(k, ds) {
  const { V } = k, Pdf = echtesJsPdf().jsPDF, doc = new Pdf({ unit: 'pt', format: 'a4' }), lines = [], text = doc.text;
  doc.text = function (t, ...rest) { lines.push([].concat(t).join(' ')); return text.call(this, t, ...rest); };
  const model = V.anlassPdfModell(ds), meta = V.anlassPdfMeta(ds, false);
  V.drawFlowSheet(doc, 'depot', model, meta);
  V.pdfDatenfassungEinbetten(doc, model, 'x.json', undefined, meta);
  const [file] = await V.pdfAnhaengeLesen(new Uint8Array(doc.output('arraybuffer')));
  return { text: lines.join(' ').replace(/\s+/g, ' '), file: JSON.stringify(file), model };
}

test('[Occasion·Open and withheld·(c)] the PDF names open details; a withheld field appears neither by name nor by content', async () => {
  const k = await kern({ identity: { givenName: NAME } }, ladeMitAusgabe), { V } = k;
  const label = (id) => V._feldDef ? V._feldDef('identity', id).label : V.bereichFelder('identity').find((f) => f.id === id).label;
  const kept = V.bereichFelder('identity').find((f) => V.feldIstSensibel(f, 'identity') && !f.sichtbarWenn && !f.verborgenWenn && f.typ === 'text' && !f.nurMitWert);
  assert.ok(kept, 'control: there is a sensitive field');
  const make = () => V.zusammenstellungDatensatz(['identity.givenName', 'identity.familyName', 'identity.' + kept.id], { id: 'x', titel: 'Probe' }, { sensibel: false });
  const empty = await sheet(k, make());
  assert.ok(empty.text.includes(NAME), 'control: what is on file stands on the sheet');
  assert.ok(empty.text.includes(': ' + label('familyName') + '.'), 'the open detail stands in the closing sentence: ' + empty.text);
  V.getData().sektoren.identity[kept.id] = MARK;
  const full = await sheet(k, make());
  assert.equal(full.model.anlassZurueckgehalten, 1);
  assert.equal(empty.model.anlassZurueckgehalten, 1, 'an empty field without release counts like a filled one');
  assert.equal(full.text, empty.text);
  for (const s of [empty, full]) for (const word of [kept.label, MARK]) {
    assert.ok(!s.text.includes(word), word + ' stands on the sheet');
    assert.ok(!s.file.includes(word), word + ' stands in the attachment');
  }
});

test('[Occasion·Open and withheld·(c)] nothing open and nothing withheld: no closing sentence', async () => {
  const k = await kern({ identity: { givenName: NAME } }, ladeMitAusgabe);
  const s = await sheet(k, k.V.zusammenstellungDatensatz(['identity.givenName'], { id: 'x', titel: 'Probe' }, { sensibel: false }));
  assert.deepEqual([...s.model.missing], []);
  assert.ok(!s.text.includes(k.V.STRINGS.pdfOhneAngaben));
});

test('[Occasion·Open and withheld·(c)] two open details with one label carry their area', async () => {
  const { V } = await kern();
  const area = (id) => V.SEKTOR_BY_ID[id].label, [a, b] = V.SEKTOREN.map((s) => s.id);
  const open = [{ bereich: a, label: 'Beginn' }, { bereich: b, label: 'Beginn' }, { bereich: a, label: 'Ende' }];
  const m = V.anlassPdfModell({ anlass: { titel: 'x' }, felder: [], fehlend: open, zurueckgehalten: { sensibel: 0 }, vertretung: null });
  const [first, second, ...rest] = m.missing;   // how label and area stand together is a rule of the language module
  for (const [line, id] of [[first, a], [second, b]]) assert.ok(line.startsWith('Beginn') && line.includes(area(id)), line);
  assert.deepEqual(rest, ['Ende']);
});

test('[Occasion·Open and withheld·(d)] a detail taken out of the choice raises the number and appears nowhere else', async () => {
  const k = await kern({ identity: { givenName: NAME, familyName: MARK } }, ladeMitAusgabe), { V } = k;
  const make = () => V.zusammenstellungDatensatz(['identity.givenName', 'identity.familyName'], { id: 'x', titel: 'Probe' }, { sensibel: false });
  assert.equal(make().zurueckgehalten.sensibel, 0);
  const before = V.feldIstSensibel(V.bereichFelder('identity').find((f) => f.id === 'familyName'), 'identity');
  assert.equal(before, false, 'control: the family name is not sensitive by itself');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const s = await sheet(k, make());
  assert.equal(s.model.anlassZurueckgehalten, 1);
  assert.deepEqual([...s.model.missing], []);
  const label = V.bereichFelder('identity').find((f) => f.id === 'familyName').label;
  for (const word of [MARK, label]) assert.ok(!s.text.includes(word) && !s.file.includes(word), word + ' stands in the PDF');
});
