'use strict';
/* The PDF of an occasion says how many fields were not released (wording of the language modules, 24.12.2026). The number counts fields, filled or
   not; the sentence never says that something is on file. Without withheld fields there is no sentence. */
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, echtesJsPdf } = require('./ausgabe-fang.js');
const { changedCore } = require('./helfer/changed-core.js');
const { ladeKern } = require('./load-kern.js');

async function sheet(ids, load) {
  const { V } = (load || ladeMitAusgabe)();
  await V.depotAnlegen('Anlass-Satz-2026!');
  V.getData().sektoren.identity = { givenName: 'Beispielname' };
  const ds = V.zusammenstellungDatensatz(ids.map((id) => 'identity.' + id), { id: 'x', titel: 'Probe' }, { sensibel: false });
  const Pdf = echtesJsPdf().jsPDF, doc = new Pdf({ unit: 'pt', format: 'a4' }), lines = [], text = doc.text;
  doc.text = function (t, ...rest) { lines.push([].concat(t).join(' ')); return text.call(this, t, ...rest); };
  V.drawFlowSheet(doc, 'depot', V.anlassPdfModell(ds), V.anlassPdfMeta(ds, false));
  return { V, text: lines.join(' ').replace(/\s+/g, ' '), n: ds.zurueckgehalten.sensibel };
}
const sensitive = (V) => V.bereichFelder('identity').filter((f) => V.feldIstSensibel(f, 'identity') && !f.sichtbarWenn && !f.verborgenWenn && !f.nurMitWert).map((f) => f.id);

test('[Occasion·Not released] one field, several fields, none', async () => {
  const none = await sheet(['givenName']), ids = sensitive(none.V), { pdfNotReleasedOne: one, pdfNotReleasedMany: many } = none.V.STRINGS;
  assert.ok(ids.length > 1 && many.includes('{n}') && !one.includes('{n}'), 'control: fields and texts are there');
  assert.equal(none.n, 0);
  assert.ok(!none.text.includes(one) && !none.text.includes(many.split('{n}')[1].trim()), 'nothing withheld, no sentence');
  const first = await sheet(['givenName', ids[0]]);
  assert.ok(first.text.includes(one), first.text);
  const two = await sheet(['givenName', ids[0], ids[1]]);
  assert.equal(two.n, 2);
  assert.ok(two.text.includes(many.replace('{n}', '2')), two.text);
});

test('[Occasion·Not released·Rot-Beweis] without the rule the sentence is missing although a field stays back', async () => {
  const load = () => changedCore('if (kept > 0) out.push(', 'if (false) out.push(', ladeMitAusgabe);
  const ids = sensitive(ladeMitAusgabe().V), s = await sheet(['givenName', ids[0]], load);
  assert.equal(s.n, 1);
  assert.ok(!s.text.includes(s.V.STRINGS.pdfNotReleasedOne));
});

test('[Occasion·Not released] every language module carries both forms', () => {
  const tools = path.join(__dirname, '..', 'tools');
  const modules = fs.readdirSync(tools).filter((f) => /^textsatz-[a-z-]+-modul\.json$/.test(f)).map((f) => [f, JSON.parse(fs.readFileSync(path.join(tools, f), 'utf8')).texte || {}])
    .filter(([, texte]) => 'strings:pdfHerkunftTeilauszugMehrere.text' in texte);   // the texts of the application, not those of the studio
  assert.ok(modules.length >= 2, 'control: at least two languages');
  for (const [name, texte] of modules) {
    assert.ok(texte['strings:pdfNotReleasedOne.text'], name);
    assert.match(texte['strings:pdfNotReleasedMany.text'], /\{n\}/, name);
    assert.equal(texte['strings:beschriftungZusatz.text'], '{a} ({b})', name);
  }
});

// Two open details with one label carry their area; how both stand together is a rule of the language module, not of the core.
async function openLabels(rule) {
  const { V } = ladeKern();
  await V.depotAnlegen('Anlass-Satz-2026!');
  if (rule !== undefined) {
    V.getData().textsprache = 'qx';
    V.getData().textsatzModule = [{ modulTyp: 'textsatz', sprache: 'qx', moduleVersion: 1, texte: { 'strings:beschriftungZusatz.text': rule } }];
    assert.equal(V._textsatzModuleAusDepotAnmelden(V.getData()), 1, 'control: the module is accepted');
  }
  const [a, b] = V.SEKTOREN.map((s) => s.id), area = (id) => V.SEKTOR_BY_ID[id].label;
  const open = [{ bereich: a, label: 'Beginn' }, { bereich: b, label: 'Beginn' }, { bereich: a, label: 'Ende' }];
  const m = V.anlassPdfModell({ anlass: { titel: 'x' }, felder: [], fehlend: open, zurueckgehalten: { sensibel: 0 }, vertretung: null });
  return { lines: [...m.missing], a: area(a), b: area(b) };
}

test('[Occasion·Open·Label with area] German reads „Beginn (Bereich)“', async () => {
  const r = await openLabels();
  assert.deepEqual(r.lines, ['Beginn (' + r.a + ')', 'Beginn (' + r.b + ')', 'Ende']);
});

test('[Occasion·Open·Label with area·Rot-Beweis] another language brings its own brackets; a broken rule loses neither label nor area', async () => {
  const own = await openLabels('{a}（{b}）');
  assert.deepEqual(own.lines, ['Beginn（' + own.a + '）', 'Beginn（' + own.b + '）', 'Ende']);
  const broken = await openLabels('{a}');
  assert.deepEqual(broken.lines, ['Beginn · ' + broken.a, 'Beginn · ' + broken.b, 'Ende']);
});
