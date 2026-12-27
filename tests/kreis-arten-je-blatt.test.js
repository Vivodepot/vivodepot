'use strict';
/* Befund KREIS-TESTAMENT-OHNE-NENNUNG (25.12.2026, HOCH), Kern-Teil: Ein Blatt gab die Liste der Vorsorgedokumente als Ganzes in Datei,
   QR-Code und Fach des Empfängerkreises, also auch Testament und Erbvertrag. Jetzt nennt der Eintrag des Blatts mit `arten`, welche
   Dokumentarten er trägt. Der Kern kennt keine Art, er vergleicht nur. Ohne `arten` trägt das Blatt jede Zeile wie bisher.
   Gemessen wird an angedockten Blättern; welche Arten die Blätter ab Werk nennen, hält eine eigene Probe an der Vorlage. Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'Arten-Inhaberin-2026!';
const PW_FACH = 'Arten-Kreis-2026!';
const KERN = path.join(__dirname, '..', 'vivodepot.html');
const ORT = { quelle: 'advanceCare', feld: 'provisionInstruments' };
const ENG = ['living-will', 'enduring-power-of-attorney'];
const kopie = (o) => JSON.parse(JSON.stringify(o));

const blatt = (id, eintraege) => ({ titel: 'Blatt ' + id, icon: 'users', baustein: { id, label: 'Kreis ' + id, weit: false }, bloecke: [{ id: 'b', titel: 'B', eintraege }] });
const VORLAGE = { modulTyp: 'angehoerigenVorlage', moduleVersion: 1, herkunft: 'probe', sprache: 'de', situationen: {
  eng: blatt('eng', [Object.assign({ arten: ENG }, ORT)]),
  zeile: blatt('zeile', [{ quelle: 'advanceCare', feld: 'instrument:living-will' }]),
  nachlass: blatt('nachlass', [Object.assign({ arten: ['will'] }, ORT)]),
  ganz: blatt('ganz', [ORT]),
} };

const RECHT = { rechtsraum: 'DE', rechtsraumAngenommen: true, katalogStand: null };
async function depot(zeilen, opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const anwalt = V.personHinzufuegen({ name: 'Nora Notarin', tel: '0221 555004' });
  const alle = {
    verfuegung: { id: 'z-verfuegung', instrument: 'living-will', ...RECHT, personalNotesOnThis: 'NOTIZ-VERFUEGUNG' },
    testament: { id: 'z-testament', instrument: 'will', form: 'beurkundet', ...RECHT, storageLocation: 'ORT-TESTAMENT', certifyingBody: 'STELLE-TESTAMENT', personsNamedInTheWill: [{ ref: anwalt }] },
    vollmacht: { id: 'z-vollmacht', instrument: 'enduring-power-of-attorney', ...RECHT },
    erbvertrag: { id: 'z-erbvertrag', instrument: 'contract-of-inheritance', form: 'beurkundet', ...RECHT, certifyingBody: 'STELLE-ERBVERTRAG' },
    ohneArt: { id: 'z-ohne-art', certifyingBody: 'STELLE-OHNE-ART' },
  };
  const d = V.getData();
  d.sektoren.advanceCare = { provisionInstruments: zeilen.map((z) => alle[z]) };
  d.angehoerigenVorlagenModule = [kopie(VORLAGE)];
  V.setData(d);
  V._angehoerigenVorlagenAusDepotAnmelden(d);
  return { V, anwalt };
}
const ALLE = ['verfuegung', 'testament', 'vollmacht', 'erbvertrag', 'ohneArt'];
const zuschnitt = (V, ...bausteine) => V.empfaengerZuschnittModell({ id: 'k', name: 'Kreis', bausteine, ausnahmen: [] });
const zeilen = (d) => (((d.sektoren || {}).advanceCare || {}).provisionInstruments || []).map((z) => z.id);

test('[Kreis·Arten] ein Blatt mit Dokumentarten trägt nur deren Zeilen, in der Reihenfolge des Depots; eine Zeile ohne Art geht nicht mit', async () => {
  const { V, anwalt } = await depot(ALLE);
  const s = zuschnitt(V, 'eng');
  assert.deepEqual(zeilen(s), ['z-verfuegung', 'z-vollmacht']);
  assert.doesNotMatch(JSON.stringify(s), /TESTAMENT|ERBVERTRAG|OHNE-ART/);
  assert.ok(!s.menschen.some((m) => m.id === anwalt), 'wen nur das Testament nennt, der wird nicht nachgezogen');
  assert.deepEqual(zeilen({ sektoren: V.getData().sektoren }), ['z-verfuegung', 'z-testament', 'z-vollmacht', 'z-erbvertrag', 'z-ohne-art'], 'das Depot bleibt, wie es ist');
});

test('[Kreis·Arten] ohne Dokumentarten trägt das Blatt jede Zeile wie bisher', async () => {
  const { V } = await depot(ALLE);
  assert.deepEqual(zeilen(zuschnitt(V, 'ganz')), ['z-verfuegung', 'z-testament', 'z-vollmacht', 'z-erbvertrag', 'z-ohne-art']);
});

test('[Kreis·Arten] die Zeile „gibt es dieses Dokument?“ bringt nur Zeilen ihrer Art mit', async () => {
  const { V } = await depot(ALLE);
  assert.deepEqual(zeilen(zuschnitt(V, 'zeile')), ['z-verfuegung']);
});

test('[Kreis·Arten] zwei Bausteine: es gilt die Vereinigung, gleich in welcher Folge', async () => {
  const { V } = await depot(ALLE);
  const beide = ['z-verfuegung', 'z-testament', 'z-vollmacht'];
  assert.deepEqual(zeilen(zuschnitt(V, 'eng', 'nachlass')), beide);
  assert.deepEqual(zeilen(zuschnitt(V, 'nachlass', 'eng')), beide);
  assert.equal(zeilen(zuschnitt(V, 'eng', 'ganz')).length, 5);
  assert.equal(zeilen(zuschnitt(V, 'ganz', 'eng')).length, 5);
  assert.equal(zeilen(zuschnitt(V, 'eng', 'erbe')).length, 5, 'der weite Baustein bleibt weit');
});

test('[Kreis·Arten] gibt es keine Zeile der genannten Arten, steht die Liste nicht im Zuschnitt, und nichts deutet auf sie hin', async () => {
  const { V } = await depot(['testament', 'erbvertrag']);
  const s = zuschnitt(V, 'eng');
  assert.ok(!('provisionInstruments' in (s.sektoren.advanceCare || {})));
  assert.doesNotMatch(JSON.stringify([s.empfaengerFreigabe, s.empfaengerZurueckgehalten || []]), /provisionInstruments/);
});

test('[Kreis·Arten·Fach] das Fach öffnet genau die Zeilen des Blatts, auch wenn ein Testament im Depot steht; die Inhaberin liest alle', async () => {
  const { V } = await depot(ALLE);
  await V.empfaengerkreisSetzen({ name: 'Kreis', bausteine: ['eng'] });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], PW_FACH);
  const datei = kopie(await V.depotSerialisierenV4());
  const oeffnen = async (pw) => { const { V: L } = ladeKern(); await L.depotLaden(kopie(datei), pw); return L.getData(); };
  const fach = await oeffnen(PW_FACH);
  assert.deepEqual(zeilen(fach), ['z-verfuegung', 'z-vollmacht']);
  assert.doesNotMatch(JSON.stringify(fach), /TESTAMENT|ERBVERTRAG/);
  assert.equal(zeilen(await oeffnen(PW)).length, 5);
});

test('[Kreis·Arten·Anzeige] der Kasten „Nicht mitgeschickt“ verwechselt keine Zeilen, wenn die Liste kürzer ist', async () => {
  const { V } = await depot(ALLE);
  const zurueck = V.empfaengerUnterfelderZurueck({ id: 'k', name: 'Kreis', bausteine: ['eng'], ausnahmen: [] })
    .filter((x) => x.feld === 'provisionInstruments').flatMap((x) => x.unterfelder);
  const stelle = V.SEKTOR_BY_ID.advanceCare.sektionen.flatMap((s) => s.felder).find((f) => f.id === 'provisionInstruments').unterFelder.find((u) => u.id === 'certifyingBody').label;
  assert.ok(!zurueck.includes(stelle), 'die Beurkundungsstelle steht nur in Zeilen, die gar nicht mitgehen');
});

test('[Kreis·Arten·Prüfer] eine falsche Angabe verwirft das Blatt, statt es weit zu machen', () => {
  const { V } = ladeKern({ blank: true });
  for (const arten of [[], 'living-will', [1], ['Living Will'], null]) {
    const m = kopie(VORLAGE);
    m.situationen.eng.bloecke[0].eintraege[0].arten = arten;
    const r = V.angehoerigenVorlagePruefen(m);
    assert.ok(!r.situationen.some((s) => s.id === 'eng'), JSON.stringify(arten));
    assert.ok(r.situationen.some((s) => s.id === 'ganz'), 'die übrigen Blätter bleiben');
  }
});

test('[Kreis·Arten·Rot-Beweis] ohne den Vergleich der Art trägt das enge Blatt das Testament', async () => {
  const kern = fs.readFileSync(process.env.KERN_HTML_PATH || KERN, 'utf8');
  const zeile = '(kinds.includes(instrumentTypeOf(roh[i])) ? row : before[i])';
  assert.equal(kern.split(zeile).length, 2, 'Vorbedingung: der Vergleich steht an einer Stelle im Zuschnitt');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kreis-arten-'));
  try {
    const htmlPfad = path.join(ordner, 'kern.html');
    fs.writeFileSync(htmlPfad, kern.replace(zeile, () => 'row'));
    const { V } = await depot(ALLE, { htmlPfad, backen: true });
    assert.match(JSON.stringify(zuschnitt(V, 'eng')), /STELLE-TESTAMENT/);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
