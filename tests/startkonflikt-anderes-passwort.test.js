'use strict';
/* startkonflikt-anderes-passwort.test.js — die Frage beim Öffnen einer Datei, wenn der Stand auf dem Gerät ein anderes Passwort hat
   (Nachtrag zu U2-ADR-015).

   STARTKONFLIKT-ANDERES-PASSWORT (HOCH, Datenverlust möglich): nach einem Passwortwechsel auf dem Gerät öffnet eine ältere Datei noch mit dem
   alten Passwort. „Stand auf dem Gerät“ scheiterte dann ohne Grund, „Beide zusammenführen“ nannte ein anderes Depot, und nur „Aus der Datei“
   ging: ohne Rückfrage ersetzte das den neueren Stand samt Passwort.
   „Beide zusammenführen“ mit offenen Fragen: Bis sie beantwortet sind und das Ergebnis auf dem Gerät steht, folgt kein weiterer Schritt; endet
   die Sitzung vorher, sagt eine Meldung, dass nichts zusammengeführt wurde.
   Scheitert der Vergleich selbst, steht die Startfrage wieder da, und geladen ist wieder die Datei: sonst vergliche ein zweiter Versuch den
   Stand auf dem Gerät mit sich selbst und meldete „fertig“. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const PW_ALT = 'altes-passwort-probe-2026', PW_NEU = 'neues-passwort-probe-2026', PW_DRITTES = 'drittes-passwort-probe-2026';
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const FELD = 'heightCm', NUR_DATEI = 'vaccinationRecordStorage';
const hosted = (db, webkit, kern) => ladeKern(Object.assign({ Blob, indexedDB: db, location: HOSTED }, kern ? { htmlPfad: kern, backen: true } : {}, webkit ? {   // Safari im Tab, ohne Dauerspeicher
  navigator: { storage: { persist: async () => false } }, CSS: { supports: (eig, wert) => eig === 'font' && wert === '-apple-system-body' },
} : {}));
const dialog = (k) => String((k.document.getElementById('modal-inhalt') || {}).innerHTML || '');
const groesse = (V) => ((V.getData() || {}).sektoren.health || {})[FELD];
const knopf = (k, id) => k.document.getElementById(id).onclick();
const nurDatei = (V) => ((V.getData() || {}).sektoren.health || {})[NUR_DATEI];
const personen = (V) => (V.getData().menschen || []).map((m) => m.name).filter((n) => /^Nur /.test(n)).sort();
const zeigt = (k, satz) => dialog(k).includes(k.V.escapeHTML(satz));

/* Ein Depot, Größe 170 in der älteren Datei (altes Passwort). Danach `wechsel`: neues Passwort auf dem Gerät; dann die Eingabe 180.
   Die Datei trägt dazu eine Angabe, die es auf dem Gerät nicht gibt (an einem anderen Gerät eingetragen).
   `mitCode`: ein Wiederherstellungs-Code ist eingerichtet und gilt über den Wechsel hinaus weiter.
   `fragen`: je eine Person steht nur in der Datei und nur auf dem Gerät, das Zusammenführen fragt danach.
   `kern`: Pfad eines veränderten Kerns, der die Datei öffnet (Rot-Beweis). */
async function lage(wechsel, mitCode, { webkit, fragen, kern } = {}) {
  const db = createIdbMock();
  const a = hosted(db);
  await a.V.depotAnlegen(PW_ALT);
  a.V.akteurSelbstErklaeren('Erika');
  a.V.sektorFeldSetzen('health', FELD, '170');
  const zeichen = mitCode ? a.V.whcCodeErzeugen() : null, stellen = zeichen && zeichen.slice(0, a.V.WHC_STELLEN);
  if (mitCode) { await a.V.whcHuelleWickeln(PW_ALT, stellen); a.V.markiereUngespeichert(1); }
  await a.V._internAutoSpeichernAbschluss();
  const b = hosted(createIdbMock());
  await b.V.depotLaden(await a.V.depotSerialisieren(a.V.getData()), PW_ALT);
  b.V.inhaberAkteurEtablieren();
  b.V.sektorFeldSetzen('health', NUR_DATEI, 'Schublade links');
  if (fragen) b.V.personHinzufuegen({ name: 'Nur Datei' });
  const datei = JSON.stringify(await b.V.depotSerialisieren(b.V.getData()));
  if (wechsel) {
    const lauf = a.V.passwortWechselDurchfuehren(PW_ALT, PW_NEU, mitCode ? { whcStellen: stellen } : undefined);
    assert.match(String(await lauf), /^gewechselt/, 'Vorbedingung: das Passwort ist gewechselt');
  }
  a.V.sektorFeldSetzen('health', FELD, '180');
  if (fragen) { a.V.personHinzufuegen({ name: 'Nur Gerät' }); a.V.markiereUngespeichert(1); }
  await a.V._internAutoSpeichernAbschluss();
  assert.equal(await a.V.depotInternSichern(), 'intern');
  const id = (await a.V.internerStandMeta()).id;
  const k = hosted(db, webkit, kern);
  const toasts = [];
  k.V.ui.toast = (t) => { toasts.push(String(t)); };
  k.V.renderCryptoOverlay(null, false, false);
  k.document.getElementById('co-datei').files = [{ name: 'Mein-Vivodepot.vivodepot', size: datei.length, text: async () => datei }];
  k.document.getElementById('co-pw').value = PW_ALT;
  await k.V.cryptoOverlayOeffnen();
  assert.equal(groesse(k.V), '170', 'Vorbedingung: die Datei ist geöffnet');
  assert.ok(zeigt(k, k.V.STRINGS.konfliktTitel), 'Vorbedingung: die Startfrage steht');
  const aufGeraet = async () => JSON.stringify(await k.V.VdStore.holen(id));
  const lesbarMit = async (pw, lesen = groesse) => {
    const f = hosted(db);
    try { await f.V.depotLaden(JSON.parse((await f.V.VdStore.holen(id)).cipherBlob), pw); return lesen(f.V); } catch (_) { return null; }
  };
  return { k, toasts, aufGeraet, lesbarMit, code: mitCode ? a.V.whcCodeGruppiert(zeichen) : null, vorher: await aufGeraet() };
}
async function passwortEingeben(k, pw) {
  k.document.getElementById('konflikt-pw').value = pw;
  await knopf(k, 'm-ok');
}

for (const [weg, id] of [['Stand auf dem Gerät', 'm-ok'], ['Beide zusammenführen', 'm-dritt']]) {
  test(`[Startkonflikt·Passwort] „${weg}“: gefragt wird nach dem Passwort des Gerätestands, ein falsches ändert nichts, das richtige öffnet ihn`, async () => {
    const { k, toasts, aufGeraet, lesbarMit, vorher } = await lage(true);
    await knopf(k, id);
    assert.ok(zeigt(k, k.V.STRINGS.konfliktPwText), dialog(k).slice(0, 500));
    assert.ok(!toasts.includes(k.V.STRINGS.konfliktZusammenAnderesDepot), 'es ist dasselbe Depot');
    for (const [pw, satz] of [['', 'oeffnenPwFehlt'], ['falsches-passwort-2026', 'entsperrPasswortFalsch']]) {
      await passwortEingeben(k, pw);
      assert.equal(k.document.getElementById('konflikt-pw-fehler').textContent, k.V.STRINGS[satz]);
      assert.equal(groesse(k.V), '170');
      assert.equal(await aufGeraet(), vorher);
    }
    await passwortEingeben(k, PW_NEU);
    assert.equal(groesse(k.V), '180', 'die spätere Eingabe vom Gerät ist da');
    assert.ok(!toasts.includes(k.V.STRINGS.konfliktZusammenAnderesDepot));
    if (id === 'm-ok') assert.equal(await aufGeraet(), vorher, 'der Stand auf dem Gerät ist unberührt');
    assert.equal(await lesbarMit(PW_NEU), '180', 'auf dem Gerät gilt weiter das neue Passwort');
    assert.equal(await lesbarMit(PW_NEU, nurDatei), id === 'm-dritt' ? 'Schublade links' : undefined, 'nur das Zusammenführen holt Angaben aus der Datei');
    assert.equal(await lesbarMit(PW_ALT), null);
  });
}

test('[Startkonflikt·Passwort] „Aus der Datei“: vor dem Ersetzen wird gefragt, „Zurück“ führt zur Startfrage, geändert ist nichts', async () => {
  const { k, aufGeraet, lesbarMit, vorher } = await lage(true);
  await knopf(k, 'm-zweit');
  assert.equal(await aufGeraet(), vorher, 'ungefragt wird nichts ersetzt');
  assert.ok(zeigt(k, k.V.STRINGS.konfliktErsetzenTitel), dialog(k).slice(0, 500));
  await knopf(k, 'm-zweit');
  assert.ok(zeigt(k, k.V.STRINGS.konfliktTitel));
  assert.equal(await aufGeraet(), vorher);
  await knopf(k, 'm-zweit');
  await knopf(k, 'm-ok');
  assert.equal(groesse(k.V), '170');
  assert.equal(await lesbarMit(PW_ALT), '170', 'nach der Bestätigung gilt die Datei, wie angesagt');
});

test('[Startkonflikt·Passwort] „Zurück“ aus der Passwortfrage führt zur Startfrage, geändert ist nichts', async () => {
  const { k, aufGeraet, vorher } = await lage(true);
  await knopf(k, 'm-ok');
  await knopf(k, 'm-zweit');
  assert.ok(zeigt(k, k.V.STRINGS.konfliktTitel));
  assert.equal(groesse(k.V), '170');
  assert.equal(await aufGeraet(), vorher);
});

async function codeEingeben(k, code) {
  const schirm = () => String(k.document.getElementById('overlay-inhalt').innerHTML);
  await k.document.getElementById('konflikt-code').onclick();
  assert.ok(schirm().includes('whc-code-ein'), 'der Schirm für den Code steht');
  // Das Feld entsteht in _whcCodeFeld; der Teststand kennt nur Kennungen, die wörtlich im Kern stehen.
  const holen = k.document.getElementById, feld = { value: '' };
  k.document.getElementById = (id) => (id === 'whc-code-ein' ? feld : holen(id));
  for (const [id, wert] of [['whc-code-ein', code], ['whc-pw-neu', PW_DRITTES], ['whc-pw-neu2', PW_DRITTES]]) k.document.getElementById(id).value = wert;
  await k.document.getElementById('whc-oeffnen').onclick();
}
for (const [weg, id] of [['Stand auf dem Gerät', 'm-ok'], ['Beide zusammenführen', 'm-dritt']]) {
  test(`[Startkonflikt·Code] „${weg}“, das neue Passwort ist vergessen: der Code öffnet den Stand auf dem Gerät, ein falscher ändert nichts`, async () => {
    const { k, aufGeraet, lesbarMit, code, vorher } = await lage(true, true);
    await knopf(k, id);
    assert.ok(zeigt(k, k.V.STRINGS.whcOeffnenLink), dialog(k).slice(0, 900));
    await codeEingeben(k, code.slice(0, -1) + (code.endsWith('0') ? '1' : '0'));
    assert.equal(groesse(k.V), '170');
    assert.equal(await aufGeraet(), vorher);
    await codeEingeben(k, code);
    assert.equal(groesse(k.V), '180', 'die spätere Eingabe vom Gerät ist da');
    assert.equal(await lesbarMit(PW_DRITTES), '180', 'auf dem Gerät gilt das eben gesetzte Passwort');
    assert.equal(await lesbarMit(PW_DRITTES, nurDatei), id === 'm-dritt' ? 'Schublade links' : undefined, 'nur das Zusammenführen holt Angaben aus der Datei');
    assert.equal(await lesbarMit(PW_ALT), null);
  });
}

test('[Startkonflikt·Code] „Zurück zum Passwort“ führt zur Passwortfrage; ohne Code am Gerätestand wird er nicht angeboten', async () => {
  const mit = await lage(true, true);
  await knopf(mit.k, 'm-ok');
  await mit.k.document.getElementById('konflikt-code').onclick();
  await mit.k.document.getElementById('whc-zurueck').onclick();
  assert.ok(zeigt(mit.k, mit.k.V.STRINGS.konfliktPwText));
  assert.equal(await mit.aufGeraet(), mit.vorher);
  const ohne = await lage(true);
  await knopf(ohne.k, 'm-ok');
  assert.ok(zeigt(ohne.k, ohne.k.V.STRINGS.konfliktPwText));
  assert.ok(!zeigt(ohne.k, ohne.k.V.STRINGS.whcOeffnenLink));
});

test('[Startkonflikt·Passwort·Gegenprobe] ohne Passwortwechsel kommt keine weitere Frage', async () => {
  for (const [id, soll] of [['m-ok', '180'], ['m-dritt', '180'], ['m-zweit', '170']]) {
    const { k, lesbarMit } = await lage(false);
    await knopf(k, id);
    assert.equal(groesse(k.V), soll, id);
    assert.equal(await lesbarMit(PW_ALT), soll, id);
    assert.equal(await lesbarMit(PW_ALT, nurDatei), id === 'm-ok' ? undefined : 'Schublade links', id);
  }
});

/* „Beide zusammenführen“ bis zum Dialog mit den Fragen, mit dem Passwort des Gerätestands oder dem Wiederherstellungs-Code. Er steht auch nach
   einer Weile noch: Kein folgender Schritt darf ihn verdecken. `lauf` endet erst mit der Antwort oder mit der Sitzung. */
const DATEI_ANGEBOT = 'id="safari-datei-nach-anlegen"';
const weile = (ms) => new Promise((r) => setTimeout(r, ms));
async function bisZuDenFragen(mitCode, vorDemOeffnen) {
  const l = await lage(true, mitCode, { webkit: true, fragen: true });
  const { k } = l;
  assert.equal(k.V.webkitTabMitFrist(), true, 'Vorbedingung: Safari im Tab, ohne Dauerspeicher');
  await knopf(k, 'm-dritt');
  if (vorDemOeffnen) vorDemOeffnen(k);
  let fertig = false;
  const lauf = (mitCode ? codeEingeben(k, l.code) : passwortEingeben(k, PW_NEU)).then(() => { fertig = true; });
  const ende = Date.now() + 20000;
  while (!zeigt(k, k.V.STRINGS.fassungenTitel) && !fertig && Date.now() < ende) await weile(20);
  await weile(1500);
  assert.ok(zeigt(k, k.V.STRINGS.fassungenTitel), 'die Fragen stehen, bis sie beantwortet sind: ' + dialog(k).slice(0, 300));
  assert.equal(fertig, false, 'ohne Antwort geht es nicht weiter');
  return Object.assign(l, { lauf });
}
for (const mitCode of [true, false]) {
  const weg = mitCode ? 'Wiederherstellungs-Code' : 'Passwort', pw = mitCode ? PW_DRITTES : PW_NEU;
  test(`[Startkonflikt·Zusammenführen] Safari im Tab, ${weg}: beide Personen stehen nach der Antwort auf dem Gerät, erst dann folgt der nächste Schritt`, async () => {
    const { k, toasts, lauf, lesbarMit } = await bisZuDenFragen(mitCode);
    assert.ok(!toasts.includes(k.V.STRINGS.fassungenFertig));
    assert.deepEqual(await lesbarMit(pw, personen), ['Nur Gerät'], 'das Passwort gilt schon, zusammengeführt ist noch nichts');
    await knopf(k, 'm-ok');
    await lauf;
    assert.deepEqual(await lesbarMit(pw, personen), ['Nur Datei', 'Nur Gerät']);
    assert.equal(await lesbarMit(pw, nurDatei), 'Schublade links');
    assert.equal(await lesbarMit(pw), '180');
    assert.ok(toasts.includes(k.V.STRINGS.fassungenFertig));
    assert.equal(dialog(k).includes(DATEI_ANGEBOT), mitCode, 'nach dem neuen Passwort wird eine neue Datei angeboten');
  });

  test(`[Startkonflikt·Zusammenführen·Sperre] ${weg}: die Sperre bei offenen Fragen führt nichts zusammen und sagt es, das Passwort des Gerätestands gilt`, async () => {
    const { k, toasts, lauf, lesbarMit } = await bisZuDenFragen(mitCode);
    const satz = k.V.STRINGS.konfliktZusammenAbgebrochen;
    k.V._hintergrundWipeVielleicht();
    assert.equal(k.V.getData(), null, 'gesperrt');
    await lauf;
    assert.ok(satz && toasts.includes(satz), JSON.stringify(toasts));
    assert.ok(!toasts.includes(k.V.STRINGS.fassungenFertig));
    assert.equal(dialog(k), '', 'über dem Sperrschirm steht kein Dialog');
    assert.deepEqual(await lesbarMit(pw, personen), ['Nur Gerät']);
    assert.equal(await lesbarMit(pw), '180');
  });
}

test('[Startkonflikt·Zusammenführen·Sperre] die Sperre greift, während das neue Passwort gespeichert wird: keine Frage über dem Sperrschirm, die Meldung steht', async () => {
  const { k, toasts, code, lesbarMit } = await lage(true, true, { webkit: true, fragen: true });
  await knopf(k, 'm-dritt');
  const echt = k.V.VdStore.setzen, frei = [];
  k.V.VdStore.setzen = async (...a) => { await new Promise((r) => { frei.push(r); }); return echt.apply(k.V.VdStore, a); };
  const lauf = codeEingeben(k, code);
  const ende = Date.now() + 20000;
  while (!frei.length && Date.now() < ende) await weile(20);
  assert.ok(frei.length, 'Vorbedingung: das Schreiben ist angehalten');
  assert.ok(!zeigt(k, k.V.STRINGS.fassungenTitel), 'Vorbedingung: die Fragen stehen noch nicht');
  const satz = k.V.STRINGS.konfliktZusammenAbgebrochen;
  k.V._hintergrundWipeVielleicht();
  assert.equal(k.V.getData(), null, 'gesperrt');
  k.V.VdStore.setzen = echt;
  for (const weiter of frei) weiter();
  await Promise.race([lauf, weile(5000)]);
  assert.equal(dialog(k), '', 'über dem Sperrschirm steht kein Dialog');
  assert.ok(satz && toasts.includes(satz), JSON.stringify(toasts));
  assert.deepEqual(await lesbarMit(PW_DRITTES, personen), ['Nur Gerät'], 'das Schreiben lief zu Ende, das neue Passwort gilt');
});

test('[Startkonflikt·Zusammenführen] das Speichern vor den Fragen scheitert: gefragt wird trotzdem, die Antwort schreibt beides samt neuem Passwort', async () => {
  let echt;
  const { k, lauf, lesbarMit } = await bisZuDenFragen(true, (kern) => {
    echt = kern.V.VdStore.setzen;
    kern.V.VdStore.setzen = async () => { throw new Error('Speicher voll (Probe)'); };
  });
  assert.equal(await lesbarMit(PW_DRITTES), null, 'Vorbedingung: nichts geschrieben');
  assert.deepEqual(await lesbarMit(PW_NEU, personen), ['Nur Gerät'], 'der bisherige Zugang gilt weiter');
  k.V._hintergrundWipeVielleicht();
  assert.ok(k.V.getData() && zeigt(k, k.V.STRINGS.fassungenTitel), 'mit ungesichertem Stand sperrt der Hintergrund nicht');
  k.V.VdStore.setzen = echt;
  await knopf(k, 'm-ok');
  await lauf;
  assert.deepEqual(await lesbarMit(PW_DRITTES, personen), ['Nur Datei', 'Nur Gerät']);
});

test('[Startkonflikt·Zusammenführen] ein Fehler beim Zusammenführen: nichts Halbes, der Stand vom Gerät gilt weiter, und die Meldung sagt es', async () => {
  const { k, toasts, lauf, lesbarMit } = await bisZuDenFragen(false);
  Object.freeze(k.V.getData().menschen);   // die Person aus der Datei lässt sich nicht anfügen; die Angabe aus der Datei ist da schon übernommen
  await knopf(k, 'm-ok');
  await lauf;
  assert.ok(toasts.includes(k.V.STRINGS.konfliktZusammenAbgebrochen), JSON.stringify(toasts));
  assert.ok(!toasts.includes(k.V.STRINGS.fassungenFertig));
  assert.equal(nurDatei(k.V), undefined, 'auch die schon übernommene Angabe ist zurückgenommen');
  assert.deepEqual(personen(k.V), ['Nur Gerät']);
  assert.equal(await lesbarMit(PW_NEU, nurDatei), undefined);
  assert.equal(await lesbarMit(PW_NEU), '180');
});

test('[Startkonflikt·Zusammenführen] gelungen, aber nicht geschrieben: kein „fertig“, sondern die Meldung über das gescheiterte Speichern', async () => {
  const { k, toasts, lauf, lesbarMit } = await bisZuDenFragen(false);
  k.V.VdStore.setzen = async () => { throw new Error('Speicher voll (Probe)'); };
  await knopf(k, 'm-ok');
  await lauf;
  assert.deepEqual(personen(k.V), ['Nur Datei', 'Nur Gerät'], 'Vorbedingung: zusammengeführt');
  assert.deepEqual(await lesbarMit(PW_NEU, personen), ['Nur Gerät'], 'Vorbedingung: nicht geschrieben');
  assert.ok(!toasts.includes(k.V.STRINGS.fassungenFertig), JSON.stringify(toasts));
  assert.ok(toasts.includes(k.V.STRINGS.saveStatusFehlgeschlagen), JSON.stringify(toasts));
});

/* Der Vergleich wirft: die Datei, die gerade offen ist, gibt eine Angabe nicht her, die nur der Vergleich liest. Das gilt für diese geladene
   Fassung; wird die Datei neu geladen, ist sie wieder heil. `dabei` läuft im Augenblick des Wurfs. */
function vergleichWirft(k, dabei) {
  const zaehler = { wuerfe: 0 };
  Object.defineProperty(k.V.getData(), 'urheberschaft', { get() { zaehler.wuerfe++; if (dabei) dabei(); throw new Error('Vergleich scheitert (Probe)'); } });
  return zaehler;
}
async function zusammenfuehren(l, mitCode) {
  await knopf(l.k, 'm-dritt');
  if (zeigt(l.k, l.k.V.STRINGS.konfliktPwText)) await (mitCode ? codeEingeben(l.k, l.code) : passwortEingeben(l.k, PW_NEU));
}
async function zweimalGescheitert(mitCode, kern) {
  const l = await lage(true, mitCode, { kern }), { k, toasts } = l;
  for (const versuch of ['erster', 'zweiter']) {
    toasts.length = 0;
    const zaehler = vergleichWirft(k);
    await zusammenfuehren(l, mitCode);
    assert.ok(zaehler.wuerfe > 0, versuch + ' Versuch, Vorbedingung: der Vergleich ist gescheitert');
    assert.equal(groesse(k.V), '170', versuch + ' Versuch: geladen ist wieder die Datei');
    assert.ok(zeigt(k, k.V.STRINGS.konfliktTitel), versuch + ' Versuch: die Startfrage steht: ' + dialog(k).slice(0, 300));
    assert.ok(!toasts.includes(k.V.STRINGS.fassungenFertig), versuch + ' Versuch: ' + JSON.stringify(toasts));
    assert.ok(toasts.includes(k.V.STRINGS.konfliktZusammenAbgebrochen), versuch + ' Versuch: ' + JSON.stringify(toasts));
    if (mitCode) assert.notEqual(k.document.getElementById('whc-oeffnen').disabled, true, 'der Knopf ist nicht gesperrt');
  }
  return l;
}
for (const mitCode of [false, true]) {
  const weg = mitCode ? 'Wiederherstellungs-Code' : 'Passwort', pw = mitCode ? PW_DRITTES : PW_NEU;
  test(`[Startkonflikt·Vergleich wirft] ${weg}: die Startfrage steht wieder, geladen ist die Datei, kein „fertig“, auch nicht beim zweiten Versuch`, async () => {
    const l = await zweimalGescheitert(mitCode), { k, toasts, lesbarMit, aufGeraet, vorher } = l;
    if (!mitCode) assert.equal(await aufGeraet(), vorher, 'der Stand auf dem Gerät ist unberührt');
    assert.equal(await lesbarMit(pw), '180', 'auf dem Gerät steht weiter dessen Stand');
    assert.equal(await lesbarMit(pw, nurDatei), undefined, 'zusammengeführt ist nichts');
    await zusammenfuehren(l, mitCode);   // jetzt gelingt der Vergleich
    assert.ok(toasts.includes(k.V.STRINGS.fassungenFertig), JSON.stringify(toasts));
    assert.equal(await lesbarMit(pw), '180');
    assert.equal(await lesbarMit(pw, nurDatei), 'Schublade links', 'verglichen wurde mit der Datei, nicht mit dem Gerät selbst');
  });

  test(`[Startkonflikt·Vergleich wirft·Sperre] ${weg}: greift die Sperre beim Neuladen der Datei, bleibt nichts offen, und keine Frage steht über dem Sperrschirm`, async () => {
    const l = await lage(true, mitCode), { k, toasts, lesbarMit } = l;
    let gesperrt = false;
    const echt = k.V.VdStore.setzen;
    let geschrieben = Promise.resolve();
    k.V.VdStore.setzen = (...a) => { geschrieben = echt.apply(k.V.VdStore, a); return geschrieben; };
    vergleichWirft(k, () => {
      const sperren = () => { k.V._hintergrundWipeVielleicht(); if (k.V.getData() === null) gesperrt = true; else if (groesse(k.V) === '180') setTimeout(sperren, 0); };
      setTimeout(sperren, 0);
    });
    const satz = k.V.STRINGS.konfliktZusammenAbgebrochen;
    await zusammenfuehren(l, mitCode);
    await geschrieben;
    assert.equal(gesperrt, true, 'Vorbedingung: gesperrt, bevor die Datei wieder geladen war');
    assert.equal(k.V.getData(), null, 'hinter dem Sperrschirm ist nichts geladen');
    assert.equal(k.V.VdCrypto.sitzungOffen(), false, 'und keine Sitzung offen');
    assert.equal(dialog(k), '', 'über dem Sperrschirm steht kein Dialog');
    assert.ok(String(k.document.getElementById('overlay-inhalt').innerHTML).includes('co-pw'), 'der Sperrschirm steht');
    assert.ok(toasts.includes(satz), JSON.stringify(toasts));
    assert.equal(await lesbarMit(pw), '180');
  });

  test(`[Startkonflikt·Vergleich wirft·Datei] ${weg}: lässt sich die Datei nicht mehr laden, steht der Sperrschirm statt einer Startfrage mit dem Stand vom Gerät`, async () => {
    const l = await lage(true, mitCode), { k, toasts, lesbarMit } = l;
    const umschlag = k.V._gehaltenerUmschlagHalter();   // die geöffnete Datei, wie die Startfrage sie hält
    vergleichWirft(k, () => { umschlag.kryptoVersion = 'unlesbar'; });
    const satz = k.V.STRINGS.konfliktZusammenAbgebrochen;
    await zusammenfuehren(l, mitCode);
    assert.equal(k.V.getData(), null);
    assert.equal(dialog(k), '');
    assert.ok(String(k.document.getElementById('overlay-inhalt').innerHTML).includes('co-pw'), 'der Sperrschirm steht');
    assert.ok(toasts.includes(satz), JSON.stringify(toasts));
    assert.equal(await lesbarMit(pw), '180');
  });
}

/* Lässt sich die Datei nicht mehr laden, endet der Weg am Sperrschirm. Gepflanzt wird, was eine frühere Ansicht hinterlassen hätte. */
async function ansichtNachAbbruch(kern) {
  const l = await lage(true, false, { kern }), { k } = l;
  const umschlag = k.V._gehaltenerUmschlagHalter();
  k.document.getElementById('content').innerHTML = '<p>Maria Beispiel, Pflegegrad 3</p>';
  const zaehler = vergleichWirft(k, () => { umschlag.kryptoVersion = 'unlesbar'; });
  await zusammenfuehren(l, false);
  assert.ok(zaehler.wuerfe > 0, 'Vorbedingung: der Vergleich ist gescheitert');
  assert.equal(k.V.getData(), null, 'Vorbedingung: nichts ist geladen');
  return k.document.getElementById('content').innerHTML;
}
test('[Startkonflikt·Vergleich wirft·Räumen] am Sperrschirm steht im Dokument kein Klartext; Rot-Beweis ohne das Räumen', async () => {
  assert.equal(await ansichtNachAbbruch(), '');
  const anker = "  if (!gesperrt) schliessen();\n  _eingangsschirmDomAufraeumen();\n";
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(quelle.split(anker).length, 2, 'Vorbedingung: der Anker trifft genau einmal');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'startkonflikt-raeumen-'));
  try {
    const kern = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(kern, quelle.replace(anker, () => '  if (!gesperrt) schliessen();\n'));
    assert.match(await ansichtNachAbbruch(kern), /Maria Beispiel/);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[Startkonflikt·Vergleich wirft·Rot-Beweis] ohne das Neuladen der Datei bleibt der Stand vom Gerät geladen, auf beiden Wegen', async () => {
  const anker = 'if (await _konfliktDateiNeuLaden(dateiUmschlag, password, zu)) { zu(); zurueck(); }';
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(quelle.split(anker).length, 2, 'Vorbedingung: der Anker trifft genau einmal');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'startkonflikt-vergleich-'));
  try {
    const kern = path.join(ordner, 'vivodepot.html');
    for (const [ersatz, erwartet] of [['zu(); zurueck();', /geladen ist wieder die Datei/], ['throw e;', /geladen ist wieder die Datei|Vergleich scheitert \(Probe\)/]]) {
      fs.writeFileSync(kern, quelle.replace(anker, () => ersatz));
      for (const mitCode of [false, true]) await assert.rejects(zweimalGescheitert(mitCode, kern), erwartet, ersatz);
    }
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[Startkonflikt·Zusammenführen] eine Antwort gegen die Vorbelegung gilt: die abgewählte Person kommt nicht mit', async () => {
  const { k, lauf, lesbarMit } = await bisZuDenFragen(false);
  const zeilen = [...dialog(k).matchAll(/data-e="([^"]*)" data-beide="([^"]*)"( checked)?>([^]*?)<\/label>/g)]
    .map(([, key, beide, , text]) => ({ checked: !text.includes('Nur Datei'), getAttribute: (n) => (n === 'data-e' ? key : beide) }));
  assert.equal(zeilen.filter((z) => !z.checked).length, 1, 'Vorbedingung: nach der Person aus der Datei wird gefragt');
  k.document.getElementById('modal-inhalt').querySelectorAll = (wahl) => (wahl === '.f-eintrag' ? zeilen : []);
  await knopf(k, 'm-ok');
  await lauf;
  assert.deepEqual(await lesbarMit(PW_NEU, personen), ['Nur Gerät']);
  assert.equal(await lesbarMit(PW_NEU, nurDatei), 'Schublade links', 'der Rest ist zusammengeführt');
});

test('[Startkonflikt·Zusammenführen] ein anderer Dialog verdeckt die Fragen: danach stehen sie wieder, die Antwort gilt', async () => {
  const l = await lage(true, false, { fragen: true });
  const { k, lesbarMit } = l;
  const klassen = new Set();
  k.document.getElementById('modal-rueck').classList = { add: (c) => klassen.add(c), remove: (c) => klassen.delete(c), contains: (c) => klassen.has(c) };
  await knopf(k, 'm-dritt');
  const lauf = passwortEingeben(k, PW_NEU);
  const ende = Date.now() + 20000;
  while (!zeigt(k, k.V.STRINGS.fassungenTitel) && Date.now() < ende) await weile(20);
  k.V.ui.modal({ titel: 'Anderer Dialog', koerperHTML: '', primaerLabel: 'Weiter', onPrimaer: (schliessen) => schliessen() });
  assert.ok(!zeigt(k, k.V.STRINGS.fassungenTitel), 'Vorbedingung: verdeckt');
  await knopf(k, 'm-ok');
  await weile(50);
  assert.ok(zeigt(k, k.V.STRINGS.fassungenTitel), dialog(k).slice(0, 300));
  await knopf(k, 'm-ok');
  await lauf;
  assert.deepEqual(await lesbarMit(PW_NEU, personen), ['Nur Datei', 'Nur Gerät']);
});

test('[Startkonflikt·Sperre] bei offener Passwortfrage, Ersetzen-Frage oder Code-Schirm: alles zu, auf dem Gerät ändert sich nichts', async () => {
  for (const wo of ['Passwort', 'Ersetzen', 'Code']) {
    const { k, aufGeraet, vorher } = await lage(true, true);
    await knopf(k, wo === 'Ersetzen' ? 'm-zweit' : 'm-ok');
    if (wo === 'Code') await k.document.getElementById('konflikt-code').onclick();
    else assert.ok(zeigt(k, wo === 'Ersetzen' ? k.V.STRINGS.konfliktErsetzenTitel : k.V.STRINGS.konfliktPwTitel), wo);
    k.V._hintergrundWipeVielleicht();
    assert.equal(k.V.getData(), null, wo);
    assert.equal(dialog(k), '', wo);
    const schirm = String(k.document.getElementById('overlay-inhalt').innerHTML);
    assert.ok(schirm.includes('co-pw') && !schirm.includes('whc-code-ein'), wo + ': der Sperrschirm steht');
    assert.equal(await aufGeraet(), vorher, wo);
  }
});
