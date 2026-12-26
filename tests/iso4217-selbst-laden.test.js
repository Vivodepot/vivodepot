'use strict';
/* ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   ISO 4217 selbst laden (U2-ADR-480, Weg wie OPS)
   ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Die Weitergabe der vollständigen Liste ist bei SIX nicht geregelt. Der Kern liefert nur die Codes der ausgelieferten
   Templates; die Person lädt list-one.xml selbst, der Kern prüft sie gegen den Pin (Größe, SHA-256, Veröffentlichungsdatum)
   und hält sie nur im Arbeitsspeicher. Die Probe arbeitet mit einer ERFUNDENEN Mini-Datei (Codes XAA/XAB, kein Inhalt der
   amtlichen Liste) und einem Pin aus deren eigenen Bytes. Die echte Datei prüft
   node tools/codelisten-amtlich-abgleich.js --iso4217 <list-one.xml>.
   ════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { kernelWithRegion } = require('./kernel-with-settings.js');

const REPO = path.join(__dirname, '..');
const ERFUNDEN = '<?xml version="1.0" encoding="UTF-8"?>\n<ISO_4217 Pblshd="2001-01-01">\n<CcyTbl>\n'
  + '<CcyNtry><CtryNm>ERFUNDEN A</CtryNm><CcyNm>Probe A</CcyNm><Ccy>XAA</Ccy></CcyNtry>\n'
  + '<CcyNtry><CtryNm>ERFUNDEN B</CtryNm><CcyNm>Probe B</CcyNm><Ccy>XAB</Ccy></CcyNtry>\n'
  + '<CcyNtry><CtryNm>ERFUNDEN C</CtryNm><CcyNm>Probe B</CcyNm><Ccy>XAB</Ccy></CcyNtry>\n'
  + '</CcyTbl>\n</ISO_4217>\n';
const pinFuer = (text, veroeffentlicht = '2001-01-01') => {
  const b = Buffer.from(text, 'utf8');
  return { published: veroeffentlicht, size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
};

async function depot() {
  const { V } = ladeKern();
  await V.depotAnlegen('iso4217-selbst-laden-2026!');
  V.akteurSelbstErklaeren('Tester');
  return V;
}

const codes = (V) => V.officialListCodesInUse().map((f) => f.code);
const fehlend = (V) => V.officialListCompare().fehlend.map((f) => f.code + ' ' + f.wo);
// Ein zugelassenes Sprachmodul, das eine Währung setzt — wie das es/Ecuador-Modul der Persona P19. Zugelassen heißt seit dem
// Schutz-Wagen S4: ab Werk, Vor-Depot oder intern nachgeprüft; ein roh ins Depot gelegtes Modul verliert regeln.waehrung bei der
// Anmeldung (Probe tests/waehrung-nur-aus-saat.test.js). Die Probe setzt die Registry darum unmittelbar, wie dort.
function modulMitWaehrung(V, waehrung) {
  V.getData().textsprache = 'es';
  const reg = Object.assign(Object.create(null), V._TEXTSATZ_MODUL_REGISTRY);
  const es = {};
  Object.defineProperty(es, '_regeln', { value: { waehrung }, enumerable: false, configurable: true });
  reg.es = { '': es };
  V._TEXTSATZ_MODUL_REGISTRY = reg;
}

test('[ISO 4217·Abgleich] ohne geladene Liste: gegen die mitgelieferten Codes — die ausgelieferten Templates bestehen', async () => {
  const V = await depot();
  assert.ok(codes(V).includes('EUR') && V.officialListCodesInUse().some((f) => f.wo === 'rechtsraum:DE'), 'Vorbedingung: das DE-Template wird gesehen');
  const a = V.officialListCompare();
  assert.equal(a.quelle, 'mitgeliefert');
  assert.deepEqual(a.fehlend, []);
});

test('[ISO 4217·Abgleich·Rot-Beweis] ohne Liste: ein Modul-Code außerhalb der mitgelieferten Codes ist rot', async () => {
  const V = await depot();
  modulMitWaehrung(V, 'JPY');
  assert.deepEqual(fehlend(V), ['JPY textsatz:es']);
  assert.match(V.officialListStateText(), /JPY \(textsatz:es\)/);
});

test('[ISO 4217·Abgleich·Rot-Beweis] mit geladener Liste: ein Template-Code, der nicht in der amtlichen Fassung steht, ist rot', async () => {
  const V = await depot();
  const vorher = JSON.stringify(V.getData());
  const r = await V.officialListLoad(new Uint8Array(Buffer.from(ERFUNDEN)), pinFuer(ERFUNDEN));
  assert.deepEqual(r, { ok: true, published: '2001-01-01', anzahl: 2 });
  assert.equal(JSON.stringify(V.getData()), vorher, 'nichts aus der Liste geht ins Depot');
  const a = V.officialListCompare();
  assert.equal(a.quelle, 'amtlich');
  // Die erfundene Fassung kennt nur XAA/XAB: jeder echte Code der Templates fällt — auch EUR des DE-Templates.
  assert.ok(fehlend(V).includes('EUR rechtsraum:DE'), fehlend(V).join('\n'));
  assert.match(V.officialListStateText(), /01\.01\.2001/);
  // Gegenprobe: ein Modul-Code, der in der Fassung steht, ist nicht rot.
  modulMitWaehrung(V, 'XAB');
  assert.ok(!fehlend(V).some((x) => x.startsWith('XAB')));
});

test('[ISO 4217·Abgleich·Rot-Beweis] ein Template-Feld aus dem Studio (codeSystem ISO 4217) mit einem Code außerhalb ist rot', async () => {
  const V = await depot();
  const tpl = { felder: [{ feldname: 'Vermögenswert', feldtyp: 'auswahl', pflicht: false, bereich: 'finanzen',
    codeSystem: 'urn:iso:std:iso:4217', codeWerte: [{ code: 'EUR', anzeige: 'EUR' }, { code: 'XYZ', anzeige: 'XYZ' }] }] };
  const def = V._templateFelderUebersetzen(tpl, V.SCHEMA_VERSION_AKTUELL, null, 'probe').feldDefinitionen[0];
  assert.equal(def.codeSystemId, 'iso4217', 'Vorbedingung: das Studio-Feld bindet an die Liste iso4217');
  const bereich = V.bereicheAlle()[0];
  const sektion = bereich.sektionen[0];
  sektion.felder.push(def);
  try {
    assert.deepEqual(fehlend(V).filter((x) => / feld:/.test(x)).map((x) => x.split(' ')[0]), ['XYZ']);
  } finally { sektion.felder.pop(); }
  assert.deepEqual(V.officialListCompare().fehlend, [], 'ohne das Feld wieder grün');
});

test('[ISO 4217·selbst laden·Rot-Beweis] eine andere Datei, eine andere Fassung, eine Liste ohne Codes werden abgewiesen', async () => {
  const V = await depot();
  const bytes = (t) => new Uint8Array(Buffer.from(t));
  const geaendert = ERFUNDEN.replace('XAA', 'XAC');
  assert.equal((await V.officialListLoad(bytes(geaendert), pinFuer(ERFUNDEN))).grund, 'pruefsumme');
  const andereFassung = ERFUNDEN.replace('2001-01-01', '2001-01-02');
  assert.equal((await V.officialListLoad(bytes(andereFassung), pinFuer(andereFassung))).grund, 'falsche-fassung');
  const leer = ERFUNDEN.replace(/<Ccy>[A-Z]{3}<\/Ccy>/g, '');
  assert.equal((await V.officialListLoad(bytes(leer), pinFuer(leer))).grund, 'ohne-codes');
  assert.equal((await V.officialListLoad(bytes('{}'), pinFuer('{}'))).grund, 'keine-liste');
  assert.equal((await V.officialListLoad(new Uint8Array(0))).grund, 'zu-gross');
  assert.equal(V.officialListCompare().quelle, 'mitgeliefert', 'nach jeder Abweisung gilt die mitgelieferte Liste');
});

test('[ISO 4217·Texte] jeder Text und jeder Abweisungsgrund steht, in DE und EN', () => {
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const von = kern.indexOf('function officialListRead('), teil = kern.slice(von, kern.indexOf('function officialListCodesInUse('));
  const gruende = [...new Set([...teil.matchAll(/grund: '([a-z-]+)'/g)].map((m) => m[1]))].sort();
  assert.ok(von > 0 && gruende.length >= 5, 'Vorbedingung: die Gründe werden gefunden (' + gruende.length + ')');
  const namen = [...new Set([...kern.matchAll(/_officialListText\('([A-Za-z]+)'\)/g)].map((m) => m[1]))];
  assert.ok(namen.length >= 8, 'Vorbedingung: die Texte werden gefunden (' + namen.length + ')');
  const texts = ladeKern().V.officialList().texts;
  for (const modul of ['textsatz-de-modul.json', 'textsatz-en-modul.json']) {
    const texte = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', modul), 'utf8')).texte;
    for (const n of namen.concat(gruende.map((g) => 'Fehler_' + texts + '_' + g.replace(/-/g, '_')))) assert.ok(texte['strings:' + texts + n + '.text'], modul + ': kein Text für ' + n);
  }
});

/* Die Angaben zur amtlichen Liste stehen im Modul der Codelisten. Fehlt eine oder nennen zwei Listen welche, gibt es den Weg nicht, und nichts wird geraten. */
test('[ISO 4217·Modul·Rot-Beweis] ohne vollständige Angabe gibt es keinen Knopf und keinen Stand', async () => {
  const mit = (aendern) => kernelWithRegion('AB_WERK_INHALT_QUELLEN', (module) => {
    const listen = module.find((m) => m.inhalt === 'code-listen').eintraege;
    aendern(listen.find((l) => l.official), listen);
  });
  const seite = async (V) => { await V.depotAnlegen('iso4217-selbst-laden-2026!'); V.betreteApp(); return V.einstellungenHTML(); };
  assert.ok((await seite(mit(() => {}))).includes('id="einst-official-list-load"'), 'Vorbedingung: mit der Angabe steht der Knopf');
  for (const [name, aendern] of Object.entries({
    'keine Angabe': (l) => { delete l.official; },
    'ohne Prüfsumme': (l) => { delete l.official.sha256; },
    'unbekanntes Format': (l) => { l.official.format = 'no-such-format'; },
    'zwei Listen': (l, alle) => { alle.find((x) => x !== l).official = Object.assign({}, l.official); },
  })) {
    const V = mit(aendern);
    assert.equal(V.officialList(), null, name);
    assert.ok(!(await seite(V)).includes('official-list'), name);
  }
});

test('[ISO 4217·Bau·Rot-Beweis] eine unvollständige oder doppelte Angabe baut kein Produkt', () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js');
  const { html, V } = ladeKern();
  const pruefen = (aendern) => {
    const module = JSON.parse(JSON.stringify(V.AB_WERK_INHALT_QUELLEN)).concat(JSON.parse(JSON.stringify(V.AB_WERK_FORMAT_ZUORDNUNGEN)));
    const listen = module.find((m) => m.inhalt === 'code-listen').eintraege;
    aendern(listen.find((l) => l.official), listen);
    P._modulAngabenPruefen(html, module, 'probe', []);
  };
  const eigener = /official code list/;
  const abgewiesen = (aendern) => { try { pruefen(aendern); return false; } catch (e) { return eigener.test(e.message); } };
  assert.equal(abgewiesen(() => {}), false, 'Vorbedingung: das ausgelieferte Modul besteht');
  assert.equal(abgewiesen((l) => { delete l.official; }), false, 'ohne amtliche Liste bietet das Produkt keine an');
  assert.ok(abgewiesen((l) => { delete l.official.sha256; }));
  assert.ok(abgewiesen((l) => { l.official.format = 'no-such-format'; }));
  assert.ok(abgewiesen((l, alle) => { alle.find((x) => x !== l).official = Object.assign({}, l.official); }));
});

test('[ISO 4217·selbst laden] der Pin nennt die amtliche Datei; mit dem echten Pin wird eine erfundene Datei abgewiesen', async () => {
  const V = await depot();
  assert.equal(V.officialList().published, '2026-09-17');
  assert.match(V.officialList().sha256, /^[0-9a-f]{64}$/);
  assert.equal((await V.officialListLoad(new Uint8Array(Buffer.from(ERFUNDEN)))).grund, 'pruefsumme');
});

test('[ISO 4217·Wächter] die amtliche Liste liegt nicht im Repo — mitgeliefert sind nur die Codes der Templates', () => {
  const treffer = [];
  const lauf = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) lauf(p);
      else if (/\.xml$/.test(e.name) && fs.statSync(p).size < 2e6 && /<ISO_4217\b/.test(fs.readFileSync(p, 'utf8'))) treffer.push(path.relative(REPO, p));
    }
  };
  lauf(REPO);
  assert.deepEqual(treffer.filter((t) => !t.startsWith('tests/fixtures/codelisten-abgleich-erfunden/')), []);
});
