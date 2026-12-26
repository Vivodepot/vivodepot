'use strict';
/* ════════════════════════════════════════════════════════════════════════
   B8-PARITAET (HOCH, nachtlauf-2026-09-19.md): die Lese-App migriert eine alte
   Datei so, wie der Kern sie migriert — aus DERSELBEN Stufenliste geprüft.

   DIE KLASSE: Angehörige öffnen Dateien, die lange vor dem heutigen Datenmodell
   erzeugt wurden. Der Kern hebt sie in `depotNormalisieren()` Stufe um Stufe auf
   den heutigen Stand; die Lese-App hat dafür ihre eigenen Folds. Jede Kern-Stufe,
   die die Lese-App nicht spiegelt, lässt einen Wert unter einem Schlüssel liegen,
   den sie nicht kennt — im Kern sichtbar, bei der Angehörigen unsichtbar, ohne
   Fehler.

   DER WÄCHTER IST ABGELEITET, NICHT GEPFLEGT: jede Stufe aus
   tests/fixtures/migrations-stufen.js (die Kern-Probe jeder Migration) läuft hier
   durch BEIDE Anwendungen. Eine neue Kern-Stufe mit Fixture-Zeile ist damit ohne
   Zutun auch für die Lese-App geprüft — auch die Umbenennung der Personenfelder
   (Schema 88), sobald sie ihre Zeile hat. Zwei Aussagen je Stufe:
     (1) jeder nicht-sensible Text-Wert, den der Kern nach dem Normalisieren in
         einem definierten Feld zeigt, steht auch in der Lese-Sicht;
     (2) die Lese-App trägt keinen Wert unter einem Schlüssel, den sie nicht
         definiert, wenn der Kern denselben Schlüssel verschoben hat.

   GEMESSEN AM KANON b199d0d15 vor dem Fix: rot in Stufe 42 (`schutzbefohlene`),
   44 (`pflegedienst_kontakt`), 50 (`verwaltung.ks_*`), 65 (die Korb-1-Listen des
   Schnitt-Glieds 3 fehlten der Lese-App ganz — `_korb1MehrwertigMigrieren`) und 85
   (`vj_versicherungen`). Behoben mit `structureSteps` (migrations/reader-legacy.js), `_situationstextInListe` und
   dem bytegleichen Korb-1-Spiegel (vivodepot-lesen.html). Rot-Beweis per Mutation unten.

   GRENZE, benannt: (1) prüft Text-Felder (auswahl/datum/Referenzen rendert die
   Lese-App über Beschriftungen, ein Rohwert-Vergleich wäre dort falsch-rot); die
   Verschiebungen solcher Felder fängt (2). Reale Alt-Depots gibt es nicht
   (migrationsfreies Fenster, U2-ADR-100 §8) — geprüft wird gegen die gebauten Fälle
   der Stufenliste, wie in tests/migration-stufen.test.js.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { STUFEN } = require('./fixtures/migrations-stufen.js');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const LESEN = path.join(REPO, 'vivodepot-lesen.html');
/* Die Einhängezeilen des Fixes — der Rot-Beweis entfernt alle, am gebauten Text: die erste steht in migrations/reader-legacy.js. */
const gebaut = () => require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(LESEN);
const EINHAENGEZEILEN = Object.freeze([
  '    structureSteps(depot, areas, entries, aside);\n',
  '    _situationstextInListe(obj, u);\n',
  '  _korb1MehrwertigMigrieren(obj);\n',
  '  READER_LEGACY.documentTypes(obj, earlier);\n',
]);
const TEXT = new Set(['text', 'textarea']);

/* Die Lese-App wie das Produkt sie trägt: mit den Umzugsmodulen des Produkts (seit 16.12.2026 im Modul, nicht in der Datei).
   Eine Pro-Stufe (`produkt` an der Stufe) läuft in Kern und Lese-App des Pro-Produkts. */
function leseAus(pfad, produkt) {
  const { ladeLesen, _feldUmzuegeEinsetzen } = require('./load-lesen.js');
  return ladeLesen({ html: _feldUmzuegeEinsetzen(fs.readFileSync(pfad || LESEN, 'utf8'), produkt || 'privat-de') }).V;
}
// Eine Pro-Stufe läuft nur, wo es das Pro-Produkt gibt (im öffentlichen Zuschnitt fehlen die Pro-Rezepte).
const produktDa = (st) => !st.produkt || require('../tools/lib/vier-produkte.js').PRODUKTE.some((x) => x.slug === st.produkt);
const _kerne = {};
const kernFuer = (st) => { const p = st.produkt || 'privat-de'; return _kerne[p] || (_kerne[p] = ladeKern({ produkt: p }).V); };

const kopie = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const gesetzt = (v) => !(v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length));

function kernSichtbareTexte(K, d) {
  const raus = [];
  for (const b of K.bereicheAlle()) {
    const werte = d.sektoren && d.sektoren[b.id];
    if (!werte) continue;
    for (const s of b.sektionen || []) for (const f of s.felder || []) {
      if (f.sensibel) continue;
      if (((d.sensibelFelder || {})[b.id] || {})[f.id] === true) continue;   // von der Stufe als sensibel markiert: die Lese-App hält es zurück
      const w = werte[f.id];
      if (TEXT.has(f.typ) && typeof w === 'string' && w.trim()) raus.push({ pfad: b.id + '.' + f.id, wert: w });
      if (f.typ === 'liste' && Array.isArray(w)) for (const e of w) for (const u of f.unterFelder || []) {
        if (u.sensibel || !TEXT.has(u.typ)) continue;
        const x = e && e[u.id];
        if (typeof x === 'string' && x.trim()) raus.push({ pfad: b.id + '.' + f.id + '/' + u.id, wert: x });
      }
    }
  }
  return raus;
}

/* Beide Aussagen für EINE Stufe; liefert die Abweichungen als lesbare Zeilen. */
function stufePruefen(K, L, st) {
  const roh = bauer(st)();
  const neu = K.depotNormalisieren(kopie(roh));
  L.setData(L._foldVollmachtenLesen(kopie(roh)));
  const ld = L.getData();
  const raus = [];
  const sicht = L.bereicheAlleLesen().map((b) => String(L.sektorHTML(b.id) || '')).join('\n');
  const soll = kernSichtbareTexte(K, neu);
  for (const s of soll) if (!sicht.includes(esc(s.wert)) && !sicht.includes(s.wert)) raus.push('(1) ' + s.pfad + ' fehlt in der Lese-Sicht');
  const bereiche = new Set(L.bereicheAlleLesen().map((b) => b.id));
  const bekannt = new Set();
  for (const b of L.bereicheAlleLesen()) for (const sek of (b.sektionen || [])) for (const f of (sek.felder || [])) bekannt.add(b.id + '.' + f.id);
  for (const [bid, werte] of Object.entries(ld.sektoren || {})) {
    if (!werte || typeof werte !== 'object') continue;
    for (const k of Object.keys(werte)) {
      if (!gesetzt(werte[k]) || (bereiche.has(bid) && bekannt.has(bid + '.' + k))) continue;
      const imKern = neu.sektoren && neu.sektoren[bid] && neu.sektoren[bid][k] !== undefined;
      if (!imKern) raus.push('(2) ' + bid + '.' + k + ' liegt in der Lese-App ohne Definition, der Kern hat es verschoben');
    }
  }
  // (3) Codes, die kein Sektor-Feld sind, aber Anzeige und Blatt-Zuordnung steuern: Dokumenttyp und
  //     Vorsorge-Instrument. Die Lese-App muss dieselben Codes tragen wie der Kern nach dem Normalisieren.
  const codes = (d) => ({
    dokumente: (Array.isArray(d.dokumente) ? d.dokumente : []).map((x) => x && x.typ).filter(Boolean).sort(),
    instrumente: Object.keys(d.sektoren || {}).flatMap((s) => {
      const l = d.sektoren[s] && d.sektoren[s].provisionInstruments;
      return Array.isArray(l) ? l.map((z) => z && z.instrument).filter(Boolean) : [];
    }).sort(),
  });
  const ck = codes(neu), cl = codes(ld);
  // (4) Das Personenregister (`data.menschen[]`, seit Schema 88 mit englischen Geburtsangaben) liegt außerhalb
  //     von `sektoren`. Jeder Text-Wert, den der Kern dort nach dem Normalisieren trägt, steht in der Lese-Sicht
  //     von „Meine Menschen" — geprüft an den Text-Feldern des Registers (Datum rendert formatiert, s. (1)).
  const peopleSicht = String(L.sektorHTML('people') || '');
  for (const m of (Array.isArray(neu.menschen) ? neu.menschen : [])) {
    if (!m || m.nichtMitgeben === true) continue;
    for (const k of ['birthPlace', 'yearOfBirthIfTheExactDayIs']) {
      const w = m[k];
      if (typeof w === 'string' && w.trim() && !peopleSicht.includes(esc(w)) && !peopleSicht.includes(w)) raus.push('(4) menschen[' + m.id + '].' + k + ' fehlt in der Lese-Sicht');
    }
  }
  if (JSON.stringify(ck.dokumente) !== JSON.stringify(cl.dokumente)) raus.push('(3) dokumente[].typ: Kern ' + ck.dokumente.join(',') + ' · Lese-App ' + cl.dokumente.join(','));
  if (JSON.stringify(ck.instrumente) !== JSON.stringify(cl.instrumente)) raus.push('(3) provisionInstruments[].instrument: Kern ' + ck.instrumente.join(',') + ' · Lese-App ' + cl.instrumente.join(','));
  return { abweichungen: raus, textWerte: soll.length };
}

/* Eine Alt-Datei trägt eine Stufe über `baue()` ODER `basis()` — beide Formen stehen in der Stufenliste
   (ab Stufe 64 heißt der Bauer `basis`). */
const bauer = (st) => (typeof st.baue === 'function' ? st.baue : (typeof st.basis === 'function' ? st.basis : null));
const MIT_FIXTURE = STUFEN.filter((st) => bauer(st));

/* DIE GRENZE DER ABLEITUNG, als Ratsche statt als Satz: eine Stufe mit `geprueftIn` statt `baue`
   hat keine Alt-Datei, die hier durch beide Anwendungen laufen könnte — für sie prüft dieser
   Wächter NICHTS. Gemessen am 23.09.2026: 32 von 65 Stufen; 20 davon trugen schon `basis()`, sechs
   datenverschiebende (40, 41, 48, 49, 63, 85) bekamen im B8-Commit eine gebaute Alt-Datei, 84 und 86
   (Dokumenttyp-Codes) im Folge-Commit — es bleiben 4, keine davon verschiebt Bürgerwerte. Die Liste kann nur schrumpfen:
   eine NEUE Stufe ohne `baue` ist rot (auch Schema 88 muss mit einer gebauten Alt-Datei kommen),
   und eine Stufe, die inzwischen `baue` trägt, muss hier gestrichen werden. */
const OHNE_ALTDATEI_GRUNDLINIE = Object.freeze([28, 46, 59, 87]);

test('[B8·Grundlinie] Stufen ohne gebaute Alt-Datei: nur die bekannten, und die Liste schrumpft nur', () => {
  const ohne = STUFEN.filter((st) => !bauer(st)).map((st) => st.nach);
  const neu = ohne.filter((n) => !OHNE_ALTDATEI_GRUNDLINIE.includes(n));
  assert.deepEqual(neu, [], 'Diese Stufen kamen ohne baue() dazu — die Lese-App-Parität ist für sie ungeprüft. '
    + 'Eine Alt-Datei in tests/fixtures/migrations-stufen.js bauen: ' + neu.join(', '));
  const erledigt = OHNE_ALTDATEI_GRUNDLINIE.filter((n) => !ohne.includes(n));
  assert.deepEqual(erledigt, [], 'Diese Stufen tragen jetzt baue() — aus OHNE_ALTDATEI_GRUNDLINIE streichen: ' + erledigt.join(', '));
});

test('[B8·Vakuum] die Stufenliste trägt gebaute Alt-Dateien, und (1) vergleicht wirklich Werte', () => {
  assert.ok(MIT_FIXTURE.length >= 62, 'nur ' + MIT_FIXTURE.length + ' Stufen mit Alt-Datei (gemessen 62 am 23.09.2026, mit Stufe 88)');
  const { V: K } = ladeKern();
  let werte = 0;
  for (const st of MIT_FIXTURE) werte += kernSichtbareTexte(K, K.depotNormalisieren(kopie(bauer(st)()))).length;
  assert.ok(werte >= 10, 'nur ' + werte + ' Text-Werte über alle Stufen — Aussage (1) wäre leer');
});

test('[B8] jede Kern-Stufe der Stufenliste kommt in der Lese-App an', () => {
  const fehler = [];
  for (const st of MIT_FIXTURE.filter(produktDa)) {
    const { abweichungen } = stufePruefen(kernFuer(st), leseAus(null, st.produkt), st);
    for (const a of abweichungen) fehler.push('Stufe ' + st.nach + ': ' + a);
  }
  assert.deepEqual(fehler, [], 'Die Lese-App spiegelt diese Kern-Migrationen nicht:\n' + fehler.join('\n'));
});

/* 48, 53 und 62 sind rot, obwohl sie selbst nichts Neues migrieren: ihre Alt-Dateien tragen Vorsorge-Zeilen
   mit dem alten Code `vorsorgevollmacht`, den erst der Spiegel von Stufe 86 übersetzt — Aussage (3). */
test('[B8·Rot-Beweis] ohne die B8-Aufrufe sind genau die Stufen 42, 44, 48, 50, 53, 62, 63, 65, 84, 85 und 86 rot', () => {
  let quelle = gebaut();
  for (const z of EINHAENGEZEILEN) {
    assert.equal(quelle.split(z).length, 2, 'die Einhängezeile steht genau einmal — sonst trifft die Mutation nichts: ' + z);
    quelle = quelle.replace(z, '/* MUTATION: B8-Aufruf entfernt */\n');
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b8-paritaet-'));
  const mutant = path.join(tmp, 'vivodepot-lesen.html');
  fs.writeFileSync(mutant, quelle);
  try {
    const rot = [];
    for (const st of MIT_FIXTURE.filter(produktDa)) if (stufePruefen(kernFuer(st), leseAus(mutant, st.produkt), st).abweichungen.length) rot.push(st.nach);
    assert.deepEqual(rot, [42, 44, 48, 50, 53, 62, 63, 65, 84, 85, 86], 'die Probe misst, was der Fix leistet');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* Die Umzugstabellen kommen in Kern und Lese-App aus denselben Inhalts-Modulen (seit 23.12.2026). Verglichen wird, was beide gebaut lesen,
   und die Funktion Zeichen für Zeichen; im Quelltext beider steht nur die Zeile, die das Modul liest. */
const TABELLEN_AUS_MODUL = Object.freeze({ _KORB1_GRUPPEN: "inhaltAusModul('korb1-gruppen', 'liste')",
  _DOKUMENTTYPEN_FRUEHER: "inhaltAusModul('dokumenttypen-frueher', 'objekt')", DOKUMENTTYP_ALT_ZU_NEU_84: '_DOKUMENTTYPEN_FRUEHER.schema84 || Object.freeze({})',
  DOKUMENTTYP_ALT_ZU_NEU_L4: '_DOKUMENTTYPEN_FRUEHER.schema86 || Object.freeze({})', _PRO_IDENTITAET_FRUEHER: "inhaltAusModul('pro-identitaet-frueher', 'objekt')",
  _SITUATIONSFELDER_FRUEHER: "inhaltAusModul('situationsfelder-frueher', 'objekt')" });
function funktionsText(datei, kopf) {
  const t = fs.readFileSync(path.join(REPO, datei), 'utf8');
  const f = t.indexOf(kopf);
  assert.ok(f > 0, datei + ': ' + kopf + ' nicht gefunden');
  return t.slice(f, t.indexOf('\n}\n', f) + 3);
}

test('[B8·Drift] die Umzugstabellen haben in Kern und Lese-App dieselbe Quelle und denselben Inhalt, die gemeinsamen Funktionen sind gleich', () => {
  for (const kopf of ['function _korb1MehrwertigMigrieren(d) {', 'function _situationstextInListe(ziel, u) {']) {
    assert.equal(funktionsText('vivodepot-lesen.html', kopf), funktionsText('vivodepot.html', kopf), kopf);
  }
  const { V: K } = ladeKern();
  const { sandbox } = require('./load-lesen.js').ladeLesen();
  for (const [name, quelle] of Object.entries(TABELLEN_AUS_MODUL)) {
    for (const datei of ['vivodepot-lesen.html', 'vivodepot.html']) {
      assert.equal(fs.readFileSync(path.join(REPO, datei), 'utf8').split('const ' + name + ' = ' + quelle + ';').length, 2, datei + ': ' + name + ' kommt aus dem Modul');
    }
    assert.ok(K[name] && Object.keys(K[name]).length > 0, 'der gebackene Kern trägt ' + name);
    assert.equal(require('node:vm').runInContext('JSON.stringify(' + name + ')', sandbox), JSON.stringify(K[name]), name);
  }
});

/* Die früheren Namen im Personenregister (Schema 88) lesen beide aus `bereich-ablauf`, je über ihren eigenen Zugriff auf das Modul. */
test('[B8·Drift] die früheren Namen des Personenregisters kommen in Kern und Lese-App aus demselben Modul und sind gleich', () => {
  for (const [datei, zugriff] of [['vivodepot.html', 'PERSON_ENTRIES'], ['vivodepot-lesen.html', '_PERSON_ENTRIES_LESEN']]) {
    assert.equal(fs.readFileSync(path.join(REPO, datei), 'utf8').split('const PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88 = ' + zugriff + '.previousKeys || Object.freeze([]);').length, 2, datei);
  }
  const { sandbox } = require('./load-lesen.js').ladeLesen(), soll = [['geburtsdatum', 'birthDate'], ['geburtsjahr', 'yearOfBirthIfTheExactDayIs'], ['geburtsort', 'birthPlace']];
  assert.deepEqual(kopie(ladeKern().V.PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88), soll);
  assert.deepEqual(JSON.parse(require('node:vm').runInContext('JSON.stringify(PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88)', sandbox)), soll);
});

test('[B8·50] steht am neuen Ort schon eine Angabe, bleibt sie in der Lese-App stehen wie im Kern', () => {
  const L = leseAus(null);
  L.setData(L._foldVollmachtenLesen({ schemaVersion: 49, sektoren: { verwaltung: { ks_wasser_ort: 'Keller' }, krisenvorsorge: { ks_wasser_ort: 'Garage' } } }));
  const da = JSON.stringify(L.getData().sektoren);
  assert.ok(da.includes('Garage') && !da.includes('Keller'));
});
/* Stufe 52, Gate-Regel: nur 'ja' (oder Details) trägt eine Instrument-Zeile. Rot-Beweis per Mutation der
   einen Zeile in `gateYes` (migrations/reader-legacy.js), die das Ja verlangt (`yes`, aus der Angabe des Moduls) — zurück auf „jeder Wert". */
test('[B8·Rot-Beweis·52] ein verneintes Gate ohne die Ja-Regel zeigt eine Verfügung, die es nicht gibt', () => {
  const quelle = gebaut();
  const ZEILE = '    return answer === yes;\n';
  assert.equal(quelle.split(ZEILE).length, 2, 'die Ja-Regel steht genau einmal — sonst trifft die Mutation nichts');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b8-gate-'));
  const mutant = path.join(tmp, 'vivodepot-lesen.html');
  fs.writeFileSync(mutant, quelle.replace(ZEILE, "    return answer != null && answer !== '';   /* MUTATION */\n"));
  try {
    const st = MIT_FIXTURE.find((s) => s.nach === 52 && /patientenverf_vorhanden/.test(s.was));
    assert.ok(st, 'Vorbedingung: die Stufe-52-Probe mit verneintem Gate');
    const L = leseAus(mutant);
    const roh = bauer(st)();
    roh.sektoren.vorsorge.patientenverf_vorhanden = 'nein';
    delete roh.sektoren.vorsorge.patientenverf_ort; delete roh.sektoren.vorsorge.organspende;
    L.setData(L._foldVollmachtenLesen(kopie(roh)));
    const zeilen = (L.getData().sektoren.advanceCare || {}).provisionInstruments || [];
    assert.ok(zeilen.some((z) => z && z.instrument === 'living-will'), 'die Mutation erzeugt die falsche Zeile — die Probe misst die Regel');
    const LOk = leseAus(null);
    LOk.setData(LOk._foldVollmachtenLesen(kopie(roh)));
    const ok = (LOk.getData().sektoren.advanceCare || {}).provisionInstruments || [];
    assert.ok(!ok.some((z) => z && z.instrument === 'living-will'), 'mit der Ja-Regel: keine Patientenverfügungs-Zeile für „nein"');
    assert.ok(!Object.keys(LOk.getData().sektoren.advanceCare || {}).some((k) => /^patientenverf_vorhanden/.test(k)), 'das „nein" liegt nicht unter einem Schlüssel ohne Feld');
    const K = ladeKern().V.depotNormalisieren(kopie(roh));
    assert.ok(/: nein$/m.test(K.sektoren.identity.furtherDetails) && K.sensibelFelder.identity.furtherDetails === true, 'im Kern steht das „nein" in der Notiz, als sensibel');
    roh.sektoren.identitaet = { notizen_start: 'Eigene Worte' };
    LOk.setData(LOk._foldVollmachtenLesen(kopie(roh)));
    assert.ok(String(LOk.sektorHTML('identity')).includes('Eigene Worte'), 'die eigenen Worte der Person bleiben in der Lese-App sichtbar');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
