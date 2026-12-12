'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* Die Wahl einer Person aus einem eingelesenen Dokument gilt JE EINTRAG, nie je Name (30.11.2026). Trägt ein Dokument zwei gleichnamige
   Personen (zwei Menschen „Anna Schmidt“ mit verschiedenen Angaben), bekommt jede ihren eigenen Eintrag in personenOffen mit eigenem
   Schlüssel; die Wahl für die eine gilt nicht für die andere, und „Neu anlegen“ legt zwei Personen an, je mit ihren Angaben. Hinge die
   Wahl am Namen, würden zwei Menschen still zu einer Person, und die Angaben der zweiten gingen verloren.
   Geprüft am Dokumentmodul (dokumentModulDatensatzUebernehmen, Betreuungsverfügung), an der Wahl im Dialog des Datensatz-Lesers und an
   einer Liste mit zwei fehlenden Personen (beide in derselben Runde angeboten). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const ZUSATZ = ['dokumentModulDatensatzUebernehmen', '_bvZeile', 'akteurSelbstErklaeren', '_dokumentDatensatzWert'];
const ZWEI = Object.freeze({
  proposedPerson: [{ ref: 'quelle-1', name: 'Anna Schmidt', tel: '030 111' }],
  alternatePerson: [{ ref: 'quelle-2', name: 'Anna Schmidt', tel: '040 222' }],
});

function kern(menschen) {
  const { V, document } = ladeKern({ zusatzBindungen: ZUSATZ });
  const Z = V.__zusatz;
  V.setData({ schemaVersion: 31, sektoren: { advanceCare: {}, identity: {} }, menschen: menschen || [], mappe: [], dokumente: [] });
  Z.akteurSelbstErklaeren('Test');
  return { V, Z, document };
}
const annas = (V) => V.getData().menschen.filter((m) => m.name === 'Anna Schmidt');
const telVon = (V, verweis) => (V.getData().menschen.find((m) => m.id === (verweis && verweis.ref)) || {}).tel;

test('[Wahl·Eintrag] zwei gleichnamige Personen sind zwei Einträge; „Neu anlegen“ legt zwei Personen mit ihren Angaben an', () => {
  const { V, Z } = kern();
  const r1 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', ZWEI, { herkunft: 'PDF Test' });
  assert.equal(r1.ok, true, JSON.stringify(r1));
  assert.equal(r1.personenOffen.length, 2, 'zwei Einträge, nicht einer je Name');
  const schluessel = r1.personenOffen.map((o) => o.schluessel);
  assert.equal(new Set(schluessel).size, 2, 'zwei Schlüssel: ' + JSON.stringify(schluessel));
  const wahl = Object.fromEntries(schluessel.map((s) => [s, 'anlegen']));
  const r2 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', ZWEI, { herkunft: 'PDF Test', personen: wahl });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(annas(V).length, 2, 'zwei Personen angelegt, nicht eine');
  const bv = Z._bvZeile();
  assert.notEqual(bv.proposedPerson.ref, bv.alternatePerson.ref, 'die Felder zeigen auf zwei Personen');
  assert.deepEqual([telVon(V, bv.proposedPerson), telVon(V, bv.alternatePerson)], ['030 111', '040 222'], 'jede mit ihren Angaben');
});

test('[Wahl·Eintrag·Gemischt] die eine wird die Person aus dem Depot, die andere neu angelegt', () => {
  const { V, Z } = kern([{ id: 'p-anna', name: 'Anna Schmidt', tel: '030 111' }]);
  const r1 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', ZWEI, {});
  assert.deepEqual(r1.personenOffen.map((o) => o.gleichnamig), ['p-anna', 'p-anna'], 'beide nennen die gleichnamige im Depot');
  const [erste, zweite] = r1.personenOffen.map((o) => o.schluessel);
  const r2 = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', ZWEI, { personen: { [erste]: 'p-anna', [zweite]: 'anlegen' } });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(annas(V).length, 2);
  assert.deepEqual(Z._bvZeile().proposedPerson, { ref: 'p-anna' });
  assert.equal(telVon(V, Z._bvZeile().alternatePerson), '040 222', 'die zweite ist eine neue Person mit ihren Angaben');
});

test('[Wahl·Liste] zwei fehlende Personen einer Liste werden in derselben Runde angeboten, der Wert wartet ganz', () => {
  const { Z } = kern();
  const kontext = { personen: {}, angelegt: new Map(), offen: [], nummer: Object.create(null) };
  const w = Z._dokumentDatensatzWert([{ ref: '', name: 'Kim Muster' }, { ref: '', name: 'Kim Muster' }], 'erben', kontext);
  assert.equal(w && w.wartet, true, 'der Wert wartet');
  assert.equal(kontext.offen.length, 2, 'beide angeboten: ' + JSON.stringify(kontext.offen));
  assert.equal(new Set(kontext.offen.map((o) => o.schluessel)).size, 2);
});

test('[Wahl·Dialog] der Dialog fragt je Eintrag; bei gleichem Namen ist keiner auf die Person im Depot vorgewählt', async () => {
  const { V, document } = kern([{ id: 'p-anna', name: 'Anna Schmidt', tel: '030 111' }]);
  const def = V.IMPORT_FORMATE.find((f) => f.id === 'vivodepot-datensatz');
  let nach = 0;
  await def.einlesen({ formatId: def.id, text: JSON.stringify({ format: 'vivodepot-anlass', formatKennung: 'vivodepot-anlass@1', felder: [],
    dokument: { art: 'dokument', modulId: 'betreuungsverfuegung', daten: ZWEI } }), nachEinlesen: () => { nach++; }, ohneDaten: () => {} });
  const html = document.getElementById('modal-inhalt').innerHTML;
  assert.equal((html.match(/class="datensatz-person"/g) || []).length, 2, 'zwei Fragen');
  assert.ok(html.includes('040 222') && html.includes('030 111'), 'jede nennt ihre Angaben aus der Datei');
  // Der Stub der Testumgebung kennt keine Auswahl im Dokument; die Vorwahl wird darum am erzeugten HTML gelesen.
  // Die Felder tragen keine id (eine id je Zeile wäre dynamisch); die Gruppe heißt ds-person-<i>, der Wert unterscheidet.
  const eingaben = (i) => html.match(new RegExp('<input[^>]*name="ds-person-' + i + '"[^>]*>', 'g')) || [];
  const vorhanden = (i) => eingaben(i).find((x) => !/value="anlegen"/.test(x)) || '';
  const anlegen = (i) => eingaben(i).find((x) => /value="anlegen"/.test(x)) || '';
  assert.ok(!/id="ds-person-/.test(html), 'keine dynamische id');
  for (const i of [0, 1]) {
    assert.equal(eingaben(i).length, 2, 'zwei Wahlen je Eintrag: ' + i);
    assert.ok(vorhanden(i), 'die Person aus dem Depot wird angeboten');
    assert.ok(!/\schecked/.test(vorhanden(i)), 'nicht vorgewählt: Eintrag ' + i);
    assert.ok(/\schecked/.test(anlegen(i)), '„Neu anlegen“ vorgewählt: Eintrag ' + i);
  }
  document.getElementById('m-ok').onclick();
  assert.equal(nach, 1);
  assert.equal(annas(V).length, 3, 'beide neu angelegt, die vorhandene bleibt: drei Personen');
});

/* Eine Kern-Kopie mit genau einer Änderung, als volles Produkt geladen; das Wegwerf-Verzeichnis wird geräumt. */
async function mitKernKopie(stelle, ersatz, opts, fn) {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(stelle).length, 2, 'die Mutationsstelle steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rot-kopie-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.replace(stelle, ersatz));
    return await fn(ladeKern(Object.assign({ htmlPfad: datei, backen: true }, opts)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Wahl·Eintrag·Rot-Beweis] hängt der Schlüssel am Namen, bekommen zwei gleichnamige Personen einen Eintrag', async () => {
  const stelle = "  if (typeof p.ref === 'string' && p.ref) return 'ref:' + p.ref;\n  const n = kontext.nummer[feldId] || 0;";
  await mitKernKopie(stelle, "  return 'name:' + String(p.name || '');\n  const n = kontext.nummer[feldId] || 0;", { zusatzBindungen: ZUSATZ }, async ({ V }) => {
    const Z = V.__zusatz;
    V.setData({ schemaVersion: 31, sektoren: { advanceCare: {}, identity: {} }, menschen: [], mappe: [], dokumente: [] });
    Z.akteurSelbstErklaeren('Test');
    const r = Z.dokumentModulDatensatzUebernehmen('betreuungsverfuegung', ZWEI, { herkunft: 'PDF Test' });
    assert.equal(new Set((r.personenOffen || []).map((o) => o.schluessel)).size, 1, 'ein Schlüssel für zwei Menschen: die Probe [Wahl·Eintrag] fiele');
  });
});
