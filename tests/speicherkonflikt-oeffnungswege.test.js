'use strict';
/* speicherkonflikt-oeffnungswege.test.js — kein Öffnungsweg überschreibt später ungefragt einen Stand, den er nicht kennt (U2-ADR-097 §13).

   GERAETESTAND-UEBERSCHRIEBEN-NACH-CODE-OEFFNEN (HOCH, Datenverlust): eine ältere Datei, mit dem Wiederherstellungs-Code geöffnet,
   überschrieb den neueren Stand auf dem Gerät ohne Frage. GERAETESTAND-UEBERSCHRIEBEN-NACH-DATEI-OEFFNEN (HOCH, Datenverlust): nach dem Öffnen
   einer Datei, die dem Gerätestand glich, überschrieb die erste Eingabe die Eingaben eines zweiten Fensters. Ursache beider: nach dem Öffnen war
   die Marke des Gerätestands unbekannt, und unbekannt galt als „erstes Speichern“.

   Die Klasse: Öffnungsweg × Ort × zweites Fenster × Antwort. Ob gefragt werden muss, folgt aus dem Aufbau: genau dann, wenn am Ziel etwas
   steht, das nicht im Geöffneten steckt. Gemessen wird der gespeicherte Stand, in einem frischen Kern geöffnet. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const PW = 'oeffnungswege-probe-2026';
const PW_NEU = 'Zebra-Kanal-Mond-Wolke-Feder-Tisch-9';
const MAGIC = 'VIVODEPOT';
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const ausText = (t) => JSON.parse(String(t).startsWith(MAGIC) ? String(t).slice(MAGIC.length + 1) : String(t));
const kurz = (ms) => new Promise((r) => setTimeout(r, ms));

const modalHTML = (d) => String((d.getElementById('modal-inhalt') || {}).innerHTML || '');
const bisZurFrage = async (weg, k) => {
  let ergebnis = 'wartet', fertig = false;
  const ende = Promise.resolve(weg).then((r) => { ergebnis = r; fertig = true; });
  const frage = () => ['ueberschreibTitel', 'ueberschreibTitelIntern'].some((s) => modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS[s])));
  for (let i = 0; i < 2400 && !fertig && !frage(); i++) await Promise.race([ende, kurz(25)]);
  if (!fertig) await Promise.race([ende, kurz(300)]);   // wer trotz offener Frage weitergeht, tut es hier
  return ergebnis;
};
const FELD_FREMD = 'bloodType', FELD_EIGEN = 'heightCm', EIGEN = '170';

function ablage(text) {
  const a = { text: text || null, vorDemWaehlen: null };
  a.handle = { name: 'Mein-Vivodepot.vivodepot', getFile: async () => ({ text: async () => a.text }),
    createWritable: async () => { let t = null; return { write: async (b) => { t = typeof b === 'string' ? b : await b.text(); }, close: async () => { a.text = t; } }; } };
  a.opts = { Blob, showSaveFilePicker: async () => { if (a.vorDemWaehlen) await a.vorDemWaehlen(); return a.handle; } };
  return a;
}
const fenster = (db, ziel) => {
  const k = ladeKern({ ...(ziel ? ziel.opts : { Blob }), ...(db ? { indexedDB: db, location: HOSTED } : {}) });
  k.meldungen = [];
  k.V.ui.toast = (text, art) => { k.meldungen.push({ text: String(text), art }); };
  return k;
};
const dbKopie = (dbs) => createIdbMock({ _dbs: new Map([...dbs].map(([n, e]) => [n, { version: e.version,
  stores: new Map([...e.stores].map(([s, m]) => [s, { keyPath: m.keyPath, rows: new Map([...m.rows].map(([i, z]) => [i, JSON.parse(JSON.stringify(z))])) }])) }])) });
// Gelesen wird in einem eigenen Kern, nie in dem, der geschrieben hat.
let _leser = null;
async function felder(umschlag) {
  _leser = _leser || ladeKern();
  for (const pw of [PW, PW_NEU]) {
    try { return (await _leser.V.depotLaden(JSON.parse(JSON.stringify(umschlag)), pw)).sektoren.health || {}; } catch (_) { /* das andere Passwort */ }
  }
  throw new Error('öffnet mit keinem der beiden Passwörter');
}
const aufGeraet = async (V) => felder(JSON.parse((await V.VdStore.liste())[0].cipherBlob));

/* Der Aufbau, einmal gerechnet: ein Depot mit Code, als Datei und (gehostet) auf dem Gerät im selben Stand; dazu derselbe Ort mit einem
   neueren Stand (Eingabe „A-“ nach der Sicherung). */
let _aufbau = null;
function aufbau() { return (_aufbau = _aufbau || _aufbauRechnen()); }
async function _aufbauRechnen() {
  const aus = {};
  for (const ort of ['Gerät', 'Datei']) {
    const f = ablage(), db = ort === 'Gerät' ? createIdbMock() : null;
    const { V } = fenster(db, f);
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Erika');
    const c = V.whcCodeErzeugen();
    await V.whcHuelleWickeln(PW, c.slice(0, V.WHC_STELLEN));
    const code = V.whcCodeGruppiert(c);
    V.markiereUngespeichert(1);
    await V._internAutoSpeichernAbschluss();
    assert.equal(await V.depotInDateiSichern(), 'datei');
    await kurz(300);
    const gleich = { datei: f.text, dbs: db && dbKopie(db._dbs)._dbs };
    V.sektorFeldSetzen('health', FELD_FREMD, 'A-');
    if (db) { await V._internAutoSpeichernAbschluss(); assert.equal(await V.depotInternSichern(), 'intern'); } else assert.equal(await V.depotInDateiSichern(), 'datei');
    await kurz(300);
    aus[ort] = { code, gleich, neuer: { datei: f.text, dbs: db && dbKopie(db._dbs)._dbs } };
  }
  return aus;
}

const WEGE = {
  'Gerät': [
    { name: 'Gerät mit Passwort', oeffnen: (k) => k.V.depotAusIdbLaden(PW) },
    { name: 'Gerät mit Code', oeffnen: async (k, a) => k.V.depotMitCodeLaden(JSON.parse((await k.V.VdStore.liste())[0].cipherBlob), a.code, PW_NEU) },
    { name: 'Datei mit Passwort, gleicher Stand', oeffnen: (k, a) => k.V.depotLaden(ausText(a.gleich.datei), PW) },
    { name: 'Datei mit Code, gleicher Stand', oeffnen: (k, a) => k.V.depotMitCodeLaden(ausText(a.gleich.datei), a.code, PW_NEU) },
    { name: 'ältere Datei mit Passwort', aelter: true, oeffnen: (k, a) => k.V.depotLaden(ausText(a.gleich.datei), PW) },
    { name: 'ältere Datei mit Code', aelter: true, oeffnen: (k, a) => k.V.depotMitCodeLaden(ausText(a.gleich.datei), a.code, PW_NEU) },
  ],
  'Datei': [
    { name: 'Datei mit Passwort', oeffnen: (k, a) => k.V.depotLaden(ausText(a.gleich.datei), PW) },
    { name: 'Datei mit Code', oeffnen: (k, a) => k.V.depotMitCodeLaden(ausText(a.gleich.datei), a.code, PW_NEU) },
    { name: 'ältere Datei mit Passwort', aelter: true, oeffnen: (k, a) => k.V.depotLaden(ausText(a.gleich.datei), PW) },
    { name: 'ältere Datei mit Code', aelter: true, oeffnen: (k, a) => k.V.depotMitCodeLaden(ausText(a.gleich.datei), a.code, PW_NEU) },
  ],
};
async function zweitesFenster(ort, db, f) {
  const k = fenster(db, f);
  if (ort === 'Gerät') { try { await k.V.depotAusIdbLaden(PW); } catch (_) { await k.V.depotAusIdbLaden(PW_NEU); } } else await k.V.depotLaden(ausText(f.text), PW);
  k.V.akteurSelbstErklaeren('Erika');
  k.V.sektorFeldSetzen('health', FELD_FREMD, 'B-');
  if (ort === 'Gerät') { await k.V._internAutoSpeichernAbschluss(); assert.equal(await k.V.depotInternSichern(), 'intern'); }
  else { k.V._setzeDateiBindung(f.handle); assert.equal(await k.V.depotInDateiSichern(), 'datei'); }
  await kurz(300);
}

for (const ort of Object.keys(WEGE)) for (const weg of WEGE[ort]) for (const zweites of [false, true]) {
  const frage = !!weg.aelter || zweites;                       // die Erwartung folgt aus dem Aufbau
  for (const antwort of frage ? ['Erst als Datei sichern', 'Trotzdem überschreiben'] : ['keine']) {
    test(`[Klasse·${ort}] ${weg.name} · ${zweites ? 'zweites Fenster' : 'ein Fenster'} · Antwort: ${antwort}`, async () => {
      const a = (await aufbau())[ort];
      const lage = weg.aelter ? a.neuer : a.gleich;
      const db = ort === 'Gerät' ? dbKopie(lage.dbs) : null;
      const f = ablage(ort === 'Datei' ? lage.datei : null), neu = ablage();
      const k = fenster(db, neu);
      await weg.oeffnen(k, a);
      k.V.akteurSelbstErklaeren('Erika');
      if (ort === 'Datei') k.V._setzeDateiBindung(f.handle);
      await k.V._internAutoSpeichernAbschluss();
      if (zweites) await zweitesFenster(ort, db, f);
      const fremd = zweites ? 'B-' : weg.aelter ? 'A-' : undefined;
      const amOrt = async () => (ort === 'Gerät' ? aufGeraet(k.V) : felder(ausText(f.text)));
      assert.equal((await amOrt())[FELD_FREMD], fremd, 'Vorbedingung: am Ort steht der Stand, den das Fenster nicht kennt');

      k.V.sektorFeldSetzen('health', FELD_EIGEN, EIGEN);
      await k.V._internAutoSpeichernAbschluss();
      assert.equal((await amOrt())[FELD_FREMD], fremd, 'das stille Sichern überschreibt ihn nicht');
      const lauf = k.V.speichernErgebnis();
      if (!frage) {
        assert.equal(await bisZurFrage(lauf, k), 'gespeichert', 'ohne fremden Stand fragt niemand');
        assert.equal((await amOrt())[FELD_EIGEN], EIGEN);
        return;
      }
      assert.equal(await bisZurFrage(lauf, k), 'wartet', 'die Person wird gefragt');
      assert.equal((await amOrt())[FELD_FREMD], fremd, 'vor der Antwort ist nichts überschrieben');
      await k.document.getElementById(antwort === 'Trotzdem überschreiben' ? 'm-zweit' : 'm-ok').onclick();
      const ergebnis = await lauf;
      const ziel = await amOrt();
      if (antwort === 'Trotzdem überschreiben') {
        assert.equal(ergebnis, 'gespeichert');
        assert.equal(ziel[FELD_EIGEN], EIGEN);
        return;
      }
      assert.equal(ergebnis, ort === 'Gerät' ? 'nur-datei' : 'gespeichert');
      assert.equal(ziel[FELD_FREMD], fremd, 'der fremde Stand bleibt');
      assert.equal(ziel[FELD_EIGEN], undefined);
      assert.equal((await felder(ausText(neu.text)))[FELD_EIGEN], EIGEN, 'die eigene Eingabe steht in der neuen Datei');
    });
  }
}

/* ── Die Wege der Oberfläche und die Zustände daneben ── */
const vomGeraet = async (ziel, lage) => {
  const a = (await aufbau())['Gerät'];
  const db = dbKopie(a[lage || 'neuer'].dbs);
  const k = fenster(db, ziel);
  await k.V.depotAusIdbLaden(PW);
  k.V.akteurSelbstErklaeren('Erika');
  return { a, db, k };
};
async function mitCodeOeffnen(k, text, code) {
  const werte = { 'whc-code-ein': code, 'whc-pw-neu': PW_NEU, 'whc-pw-neu2': PW_NEU };
  const stub = k.document.getElementById;
  k.document.getElementById = (id) => (id in werte ? { value: werte[id], addEventListener() {}, focus() {} }
    : id === 'whc-datei' ? { files: [{ size: text.length, name: 'M.vivodepot', text: async () => text }] } : stub(id));
  const lauf = k.V.codeOverlayOeffnen(false);
  const stand = await bisZurFrage(lauf, k);
  k.document.getElementById = stub;
  return { lauf, stand };
}

for (const zugriff of [true, false]) test(`[Code öffnen] der Schirm fragt, bevor er den neueren Gerätestand ersetzt (${zugriff ? 'mit' : 'ohne'} Dateizugriff)`, async () => {
  const a = (await aufbau())['Gerät'];
  const k = fenster(dbKopie(a.neuer.dbs), zugriff ? ablage() : null);
  const { lauf, stand } = await mitCodeOeffnen(k, a.gleich.datei, a.code);
  assert.equal(stand, 'wartet');
  assert.ok(modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS.ueberschreibTitelIntern)));
  assert.equal((await aufGeraet(k.V))[FELD_FREMD], 'A-');
  await k.document.getElementById('m-ok').onclick();   // Erst als Datei sichern
  await lauf;
  assert.equal((await aufGeraet(k.V))[FELD_FREMD], 'A-');
  const gesagt = (s) => k.meldungen.some((m) => m.text === k.V.STRINGS[s]);
  assert.deepEqual([gesagt('zugangNurInDatei'), gesagt('zugangDateiUnbestaetigt')], [zugriff, !zugriff], JSON.stringify(k.meldungen));
});

test('[Code öffnen] Speicherdialog abgebrochen: kein Satz zum Passwort-Blatt, denn die Datei trägt das neue Passwort nicht', async () => {
  const a = (await aufbau()).Datei, ziel = ablage();
  ziel.vorDemWaehlen = async () => { const e = new Error('abgebrochen'); e.name = 'AbortError'; throw e; };
  const k = fenster(null, ziel);
  await (await mitCodeOeffnen(k, a.gleich.datei, a.code)).lauf;
  assert.ok(!k.meldungen.some((m) => m.text === k.V.STRINGS.whcOeffnenFertig), JSON.stringify(k.meldungen));
  assert.ok(k.meldungen.length > 0, 'die Person erfährt, dass nichts gespeichert ist');
  const g = fenster(null, ablage());
  await (await mitCodeOeffnen(g, a.gleich.datei, a.code)).lauf;
  assert.ok(g.meldungen.some((m) => m.text === g.V.STRINGS.whcOeffnenFertig && m.art === 'ok'), 'Gegenprobe: gespeichert, der Satz kommt');
});

test('[Passwortwechsel] ein anderes Fenster speichert während des Speicherdialogs: das Ergebnis nennt, dass das Gerät das alte Passwort behält', async () => {
  const ziel = ablage();
  const { db, k } = await vomGeraet(ziel);
  ziel.vorDemWaehlen = () => zweitesFenster('Gerät', db);
  assert.equal(await k.V.passwortWechselDurchfuehren(PW, PW_NEU), 'gewechselt-nur-datei');
  assert.equal((await aufGeraet(k.V))[FELD_FREMD], 'B-');
  await ladeKern().V.depotLaden(ausText(ziel.text), PW_NEU);   // wirft, wenn die Datei das neue Passwort nicht trägt
});

test('[Passwortwechsel] nur heruntergeladen, und auf dem Gerät liegt der Stand eines anderen Fensters: der Abschluss behauptet nicht, die Änderung stehe in der Datei', async () => {
  for (const [ziel, soll, nicht] of [[null, 'zugangDateiUnbestaetigt', 'zugangNurInDatei'], [ablage(), 'zugangNurInDatei', 'zugangDateiUnbestaetigt']]) {
    const { db, k } = await vomGeraet(ziel);
    // Das andere Fenster speichert nach der ersten Prüfung, vor dem Mitschreiben auf dem Gerät.
    const echt = k.V.VdStore.setzen;
    k.V.VdStore.setzen = async function (...a) { k.V.VdStore.setzen = echt; await zweitesFenster('Gerät', db); return echt.apply(this, a); };
    const werte = { 'pw-wechsel-alt': PW, 'pw-wechsel-neu': PW_NEU, 'pw-wechsel-neu2': PW_NEU };
    const stub = k.document.getElementById;
    k.document.getElementById = (id) => (id in werte ? { value: werte[id], addEventListener() {}, focus() {} } : stub(id));
    k.V.flowPasswortWechseln();
    const lauf = k.document.getElementById('m-ok').onclick();
    if (!ziel) { await kurz(50); await k.document.getElementById('m-ok').onclick(); }   // ohne Dateizugriff fragt die Anwendung erst nach dem Dateinamen
    await lauf;
    assert.ok(modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS[soll])), soll);
    assert.ok(!modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS[nicht])), nicht);
    if (!ziel) k.V.bestaetigeDateiAngekommen();   // „Ja, gespeichert“: danach gilt dasselbe wie nach einer bestätigten Datei
    assert.equal(k.V.saveStatusModell().zustand, 'fehlgeschlagen', 'das Gerät trägt den Wechsel nicht, das bleibt im Kopf stehen');
    assert.equal((await aufGeraet(k.V))[FELD_FREMD], 'B-');
  }
});

test('[Passwortwechsel] der gemerkte Ort trägt eine ältere eigene Datei: kein zweites Fenster, also kein Konflikt', async () => {
  const { a, k } = await vomGeraet(ablage());
  const f = ablage(a.gleich.datei);
  k.V._setzeDateiBindung(f.handle);
  assert.equal(await k.V.passwortWechselDurchfuehren(PW, PW_NEU), 'gewechselt');
  await ladeKern().V.depotLaden(ausText(f.text), PW_NEU);
});

test('[Passwortwechsel] trägt die Datei einen fremden Stand, fragt der Wechsel und geht nach der Antwort weiter', async () => {
  for (const wahl of ['ueberschreiben', 'ausweichen']) {
    const neu = ablage(), { a, k } = await vomGeraet(neu);
    const fremd = JSON.stringify({ ...ausText(a.gleich.datei), stand_marke: 'anderes-fenster' }), f = ablage(fremd);
    k.V._setzeDateiBindung(f.handle);
    const werte = { 'pw-wechsel-alt': PW, 'pw-wechsel-neu': PW_NEU, 'pw-wechsel-neu2': PW_NEU };
    const stub = k.document.getElementById;
    k.document.getElementById = (id) => (id in werte ? { value: werte[id], addEventListener() {}, focus() {} } : stub(id));
    k.V.flowPasswortWechseln();
    await k.document.getElementById('m-ok').onclick();
    assert.ok(modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS.ueberschreibTitel)), 'die Frage steht');
    assert.equal(f.text, fremd, 'vor der Antwort ist nichts geschrieben');
    await k.document.getElementById(wahl === 'ueberschreiben' ? 'm-zweit' : 'm-ok').onclick();
    for (let i = 0; i < 100 && !modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS.pwWechselFertigTitel)); i++) await kurz(50);
    assert.ok(modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS.pwWechselFertigTitel)), wahl + ': der Abschluss steht');
    if (wahl === 'ausweichen') assert.equal(f.text, fremd, 'die fremde Datei bleibt');
    await ladeKern().V.depotLaden(ausText((wahl === 'ausweichen' ? neu : f).text), PW_NEU);
    await k.V._passwortProbeRoundtrip(PW_NEU);
  }
});

test('[Gerätestand] scheitert er neben einer gelungenen Sicherungskopie, bleibt das im Kopf stehen', async () => {
  const ziel = ablage(), { db, k } = await vomGeraet(ziel);
  await zweitesFenster('Gerät', db);
  assert.equal(await k.V.depotInDateiSichern(), 'datei');
  assert.equal(k.V.saveStatusModell().zustand, 'fehlgeschlagen');
});

test('[Gerätestand] ein Lesefehler heißt nicht „nichts da“: es wird nicht geschrieben', async () => {
  const { db, k } = await vomGeraet(null);
  await zweitesFenster('Gerät', db);
  const holen = k.V.VdStore.holen;
  k.V.VdStore.holen = async () => { throw new Error('nicht lesbar'); };
  assert.equal(await k.V.depotInternSichern(), 'fehlgeschlagen');
  assert.equal(await k.V.passwortWechselDurchfuehren(PW, PW_NEU), 'nicht-lesbar');
  k.V.VdStore.holen = holen;
  assert.equal((await aufGeraet(k.V))[FELD_FREMD], 'B-');
});

test('[Gerätestand] Prüfen und Schreiben sind eine Transaktion: schreibt ein Fenster dazwischen, gewinnt es nicht still', async () => {
  const { db, k } = await vomGeraet(null);
  const [r] = await k.V.VdStore.liste();
  const holen = k.V.VdStore.holen.bind(k.V.VdStore);
  // die Vorprüfung sieht noch den alten Stand, danach schreibt das andere Fenster
  k.V.VdStore.holen = async (id) => { const alt = await holen(id); k.V.VdStore.holen = holen; await fenster(db).V.VdStore.setzen({ ...r, gespeichert_am: '2099-01-01T00:00:00.000Z' }); return alt; };
  assert.equal(await k.V.depotInternSichern({ still: true }), 'konflikt');
  assert.equal((await k.V.VdStore.liste())[0].gespeichert_am, '2099-01-01T00:00:00.000Z');
});

test('[Räumen] die Browser-Kopie bleibt, wenn sie Eingaben eines anderen Fensters trägt, und geht, wenn nicht', async () => {
  const { db, k } = await vomGeraet(null);
  await zweitesFenster('Gerät', db);
  assert.equal(await k.V.browserKopieRaeumen(), false);
  assert.equal((await aufGeraet(k.V))[FELD_FREMD], 'B-');
  const eins = (await vomGeraet(null)).k;
  assert.equal(await eins.V.browserKopieRaeumen(), true);
});
