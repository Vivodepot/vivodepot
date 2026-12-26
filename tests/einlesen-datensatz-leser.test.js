'use strict';
/* Der Datensatz-Leser (30.11.2026, Auftrag „Einbettung, Lücken verteilt“): das eigene Format `vivodepot-anlass@1` kommt zurück.
   Wo kein Fachstandard anwendbar ist, gibt die Ausgabe diesen Datensatz aus und bettet ihn in die PDF ein; ein Eintrag der
   Format-Registry liest ihn für alle Bereiche. Rundweg: Datensatz aus einem gefüllten Depot → Datei → Erkennung → Vorschau →
   Übernahme in ein frisches Depot; die Werte kommen an. Ein Feld, das hier keinen Bereich hat, steht namentlich unter den
   verworfenen. Rot-Beweis: auf c1432b0c4 (ohne Leser) erkennt die Registry den Datensatz nicht ([Datensatz·Rundweg] rot). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const WEGWERF = [];   // jedes Wegwerf-Verzeichnis dieser Datei wird am Ende geräumt
function wegwerfVerzeichnis(vorsatz) { const d = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), vorsatz)); WEGWERF.push(d); return d; }
after(() => { for (const d of WEGWERF) require('node:fs').rmSync(d, { recursive: true, force: true }); });
const { ladeKern } = require('./load-kern.js');

const PW = 'datensatz-leser-pw-2026';
async function depot() { const k = ladeKern(); await k.V.depotAnlegen(PW); k.V.akteurSelbstErklaeren('B'); return k; }

// Ein Textfeld und ein Listenfeld des Katalogs, gefunden statt eingetragen (die Probe hängt an keinem Bereichsnamen).
function felderFinden(V) {
  let text = null, liste = null;
  for (const b of V.bereicheAlle()) {
    for (const f of V.bereichFelder(b.id) || []) {
      if (!text && f.typ === 'text' && !f.sichtbarWenn && !f.verborgenWenn) text = { s: b.id, f: f.id };
      if (!liste && f.typ === 'liste' && Array.isArray(f.unterFelder) && f.unterFelder.some((u) => u.typ === 'text')) {
        liste = { s: b.id, f: f.id, u: f.unterFelder.find((u) => u.typ === 'text').id };
      }
    }
  }
  assert.ok(text && liste, 'ein Text- und ein Listenfeld gefunden');
  return { text, liste };
}

// Die Verletzungslisten der zwei Wächter (PROBEN-Form): leer heißt, alles kam an bzw. jedes Feld ist genannt.
function rundwegLuecken(z, text, liste) {
  const aus = [];
  if (!z[text.s] || z[text.s][text.f] !== 'Rundweg-Wert 1') aus.push('das Textfeld kommt nicht an: ' + text.s + '.' + text.f);
  if (!((z[liste.s] || {})[liste.f] || []).some((r) => r && r[liste.u] === 'Rundweg-Zeile 2')) aus.push('die Listenzeile kommt nicht an: ' + liste.s + '.' + liste.f);
  return aus;
}
function ungenannteFelder(plan, erwartet) {
  const namen = (plan.verworfeneFelder || []).map((v) => v.name);
  return erwartet.filter((n) => !namen.includes(n)).map((n) => 'still verworfen: ' + n);
}
const KOPPLUNG = { PROBEN: [
  { fuer: '[Datensatz·Rundweg] ein Datensatz aus einem Depot kommt über die Registry in ein anderes Depot', diskriminante: rundwegLuecken },
  { fuer: '[Datensatz·Ziel unbekannt] ein Feld ohne Bereich hier wird genannt, nicht still verworfen; keine Prototyp-Falle', diskriminante: ungenannteFelder },
] };
void KOPPLUNG;

test('[Datensatz·Rundweg] ein Datensatz aus einem Depot kommt über die Registry in ein anderes Depot', async () => {
  const quelle = await depot();
  const { text, liste } = felderFinden(quelle.V);
  const d = quelle.V.getData();
  d.sektoren[text.s] = d.sektoren[text.s] || {};
  d.sektoren[text.s][text.f] = 'Rundweg-Wert 1';
  quelle.V.listenEintragHinzufuegen(liste.s, liste.f, { [liste.u]: 'Rundweg-Zeile 2' });
  const ds = quelle.V.zusammenstellungDatensatz([text.s + '.' + text.f, liste.s + '.' + liste.f], { id: 'probe', titel: 'Probe' }, { sensibel: true });
  const datei = JSON.stringify(ds);

  const ziel = await depot();
  assert.equal(ziel.V.importFormatErkennen(datei, undefined), 'vivodepot-datensatz', 'die Registry erkennt den Datensatz');
  for (const bereich of [text.s, liste.s, 'health']) assert.equal(ziel.V.importFormatErkennen(datei, bereich), 'vivodepot-datensatz', 'auch mit Ziel ' + bereich);
  const plan = ziel.V.importPlan('vivodepot-datensatz', datei);
  assert.ok(!plan.ungueltig, 'gültiger Plan');
  ziel.V.importAnwenden(plan, {});
  const z = ziel.V.getData().sektoren;
  assert.deepEqual(rundwegLuecken(z, text, liste), []);
});

test('[Datensatz·Ziel unbekannt] ein Feld ohne Bereich hier wird genannt, nicht still verworfen; keine Prototyp-Falle', async () => {
  const { V } = await depot();
  const ds = { format: 'vivodepot-anlass', formatKennung: 'vivodepot-anlass@1', anlass: { id: 'x', titel: 'X' }, felder: [
    { kennung: 'gibtsnicht.feld', bereich: 'gibtsnicht', feld: 'feld', label: 'Fremdes Feld', roh: 'a' },
    { kennung: '__proto__.x', bereich: '__proto__', feld: 'x', label: 'Proto', roh: { vdVerseucht: 'ja' } },
  ] };
  const plan = V.importPlan('vivodepot-datensatz', JSON.stringify(ds));
  assert.deepEqual(ungenannteFelder(plan, ['Fremdes Feld', 'Proto']), [], 'beide genannt');
  assert.equal(plan.zeilen.length, 0);
  assert.equal(({}).vdVerseucht, undefined);
});

test('[Datensatz·Erkennung] nur die Hülle des Formats wird erkannt; ein Depot-JSON bleibt beim json-Eintrag', () => {
  const { V } = ladeKern();
  assert.notEqual(V.importFormatErkennen('{"format":"anderes","felder":[]}'), 'vivodepot-datensatz');
  assert.notEqual(V.importFormatErkennen('{"format":"vivodepot-anlass","felder":{}}'), 'vivodepot-datensatz');
  assert.equal(V.importFormatErkennen('{"dateiTyp":"vivodepot-klartext-export","sektoren":{}}'), 'json');
  const def = V.formatListe('import').find((f) => f.id === 'vivodepot-datensatz');
  assert.ok(def.fachpfad, 'kein eigener Knopf im Bereich, erreichbar über die automatische Erkennung');
  assert.equal(typeof def.einlesen, 'function');
  assert.equal(def.einlesenWenn('{"format":"vivodepot-anlass","felder":[]}'), false, 'ohne Dokument: die Feld-Vorschau');
  assert.equal(def.einlesenWenn('{"format":"vivodepot-anlass","felder":[],"dokument":{"art":"dokument"}}'), true);
});

test('[Datensatz·Dokument] ohne Umkehrung im Dokumentmodul kommt nichts herein; die PDF bleibt der Person', async () => {
  const { V } = await depot();
  const def = V.formatListe('import').find((f) => f.id === 'vivodepot-datensatz');
  let ohne = 0, nach = 0;
  const vorher = JSON.stringify(V.getData().sektoren);
  def.einlesen({ formatId: def.id, text: JSON.stringify({ format: 'vivodepot-anlass', felder: [], dokument: { art: 'dokument', modulId: 'gibt-es-nicht', daten: {} } }),
    nachEinlesen: () => { nach++; }, ohneDaten: () => { ohne++; } });
  assert.deepEqual([ohne, nach], [1, 0]);
  assert.equal(JSON.stringify(V.getData().sektoren), vorher, 'Depot unverändert');
});

/* Eine Person, die es im Zieldepot nicht gibt, legt das Dokumentmodul nicht still an (Sub-Depot, 30.11.2026): sie steht in
   r.personenOffen, die Vorschau nennt sie namentlich, nach der Wahl geht derselbe Datensatz mit `personen` noch einmal hin. Das
   Dokumentmodul steht hier als Stub im Kern (die Umkehrung baut Sub-Depot); geprüft wird der Weg des Lesers. Der Stub greift über das
   echte globale Objekt zu: im Kern ist `globalThis` ein Stub der Testumgebung. */
test('[Datensatz·Dokument·Personen] eine fehlende Person wird angeboten, nicht still angelegt; nach der Wahl derselbe Datensatz mit Wahl', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const holen = "(typeof dokumentModulDatensatzUebernehmen === 'function') ? dokumentModulDatensatzUebernehmen : null";
  assert.equal(kern.split(holen).length, 2, 'der Leser holt das Dokumentmodul an genau einer Stelle');
  const datei = path.join(wegwerfVerzeichnis('ds-personen-'), 'vivodepot.html');
  fs.writeFileSync(datei, kern.replace(holen, '((m, d, o) => Function("return this")().__dsStub(m, d, o))'));
  const aufrufe = [];
  globalThis.__dsStub = (m, d, o) => {
    aufrufe.push(o.personen || null);
    return o.personen ? { ok: true, modulId: m, gesetzt: ['erbe'], gleich: ['titel'], konflikte: [], verworfen: [] }
      : { ok: true, modulId: m, gesetzt: ['titel'], gleich: [], konflikte: [], verworfen: [],
        personenOffen: [{ schluessel: 'feld:erbe#0', feldId: 'erbe', name: 'Rosa $& Beispiel', angaben: {}, gleichnamig: null },
          { schluessel: '__proto__', feldId: 'erbe2', name: '__proto__', angaben: {}, gleichnamig: null }] };
  };
  try {
    const k = ladeKern({ htmlPfad: datei, backen: true });
    await k.V.depotAnlegen(PW); k.V.akteurSelbstErklaeren('B');
    const def = k.V.formatListe('import').find((f) => f.id === 'vivodepot-datensatz');
    let nach = 0, ohne = 0;
    await def.einlesen({ formatId: def.id, text: JSON.stringify({ format: 'vivodepot-anlass', formatKennung: 'vivodepot-anlass@1', felder: [],
      dokument: { art: 'dokument', modulId: 'testmodul', daten: { titel: 'x' } } }), nachEinlesen: () => { nach++; }, ohneDaten: () => { ohne++; } });
    assert.deepEqual(aufrufe, [null], 'erst ohne Wahl');
    assert.equal(nach, 0, 'noch nicht fertig: die Person wartet auf die Wahl');
    assert.ok(k.document.getElementById('modal-inhalt').innerHTML.includes('Rosa $&amp; Beispiel'), 'die Person steht namentlich da, ein $-Muster im Namen bleibt Text');
    k.document.getElementById('m-ok').onclick();
    assert.equal(aufrufe.length, 2, 'derselbe Datensatz noch einmal');
    assert.deepEqual(Object.entries(aufrufe[1]), [['feld:erbe#0', 'anlegen'], ['__proto__', 'anlegen']], 'mit der Wahl je Eintrag, __proto__ als eigener Schlüssel');
    assert.deepEqual([nach, ohne], [1, 0]);
  } finally { delete globalThis.__dsStub; }
});
