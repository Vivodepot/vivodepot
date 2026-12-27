'use strict';
/* speichermeldung-nur-nach-schreiben.test.js — eine Erfolgsmeldung steht nur da, wenn geschrieben wurde, und kein Speicherweg
   überschreibt ungefragt den Stand eines anderen Fensters (U2-ADR-097 §13 „Gespeichert heißt geschrieben“, U2-ADR-430, U2-ADR-212).

   SPEICHERN-MELDET-ERFOLG-OHNE-SCHREIBEN (HOCH): der gemeinsame Prüfpunkt speichernOderFehlschlagMarkieren() wertet nur
   'fehlgeschlagen' als Misserfolg. Bei 'konflikt', 'abgebrochen' und 'kein-schluessel' hieß es „Code entfernt“, „Code eingerichtet und
   mit der Datei gespeichert“ oder „Passwort entfernt“, während der gespeicherte Stand unverändert blieb.
   SPEICHERWEG-UEBERSCHREIBT-ZWEITES-FENSTER (HOCH, Datenverlust): Passwortwechsel, Datei-Sicherung und der Knopf „Erst als Datei
   sichern“ im Konflikt-Dialog schreiben ohne Konfliktprüfung; die Eingaben des anderen Fensters sind danach fort.
   Dazu die Gegenrichtung: die eigene Datei galt nach einem stillen Sichern als fremd, der Konflikt-Dialog fragte ohne zweites Fenster.

   Gemessen wird der gespeicherte Stand (Datei oder Browser-Datenbank), in einem frischen Kern geöffnet. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const PW = 'speichermeldung-probe-2026';
const PW_NEU = 'speichermeldung-neu-2026';
const FACH_PW = 'Zebra-Kanal-Mond-Wolke-Feder-Tisch-9';
const MAGIC = 'VIVODEPOT';
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const ausText = (t) => JSON.parse(String(t).startsWith(MAGIC) ? String(t).slice(MAGIC.length + 1) : String(t));
const kopie = (x) => JSON.parse(JSON.stringify(x));
const kurz = (ms) => new Promise((r) => setTimeout(r, ms));
const modalHTML = (d) => String((d.getElementById('modal-inhalt') || {}).innerHTML || '');
const hosted = (db, opts) => ladeKern({ Blob, ...opts, indexedDB: db || createIdbMock(), location: HOSTED });

function kiste() {
  const k = { text: null, abbruch: false };
  k.handle = {
    name: 'Mein-Vivodepot.vivodepot',
    getFile: async () => ({ text: async () => k.text }),
    createWritable: async () => {
      let arbeit = null;
      return { write: async (b) => { arbeit = typeof b === 'string' ? b : await b.text(); }, close: async () => { k.text = arbeit; } };
    },
  };
  k.opts = { Blob, showSaveFilePicker: async () => {
    if (k.abbruch) { const e = new Error('abgebrochen'); e.name = 'AbortError'; throw e; }
    return k.handle;
  } };
  return k;
}
function meldungen(V) { const t = []; V.ui.toast = (text, art) => { t.push({ text: String(text), art }); }; return t; }
const hat = (liste, text) => liste.some((m) => m.text === text);
async function codeWickeln(V) {
  const c = V.whcCodeErzeugen();
  await V.whcHuelleWickeln(PW, c.slice(0, V.WHC_STELLEN));
  return V.whcCodeGruppiert(c);
}
async function codeOeffnet(umschlag, code) {
  try { await ladeKern().V.depotMitCodeLaden(kopie(umschlag), code, 'nach-dem-code-2026-x'); return true; } catch (_) { return false; }
}
/* Bei einem Konflikt wartet der Weg auf die Wahl der Person: gemessen wird, was vor ihrer Wahl dasteht. */
const bisZurFrage = async (weg, k) => {
  let ergebnis = 'wartet', fertig = false;
  const ende = Promise.resolve(weg).then((r) => { ergebnis = r; fertig = true; });
  const frage = () => ['ueberschreibTitel', 'ueberschreibTitelIntern'].some((s) => modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS[s])));
  for (let i = 0; i < 2400 && !fertig && !frage(); i++) await Promise.race([ende, kurz(25)]);
  if (!fertig) await Promise.race([ende, kurz(300)]);   // wer trotz offener Frage weitergeht, tut es hier
  return ergebnis;
};
async function codeUeberDialog(k, wegMerken) {
  await k.V.whcCodeZeigen(PW, () => {});
  const d = k.document;
  for (let i = 0; i < 100 && !modalHTML(d).includes('id="whc-code"'); i++) await kurz(50);
  const code = (/id="whc-code"[^>]*>([\s\S]*?)<\/p>/.exec(modalHTML(d)) || [])[1].replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  const stub = d.getElementById;
  const kontrolle = { value: code, hidden: false, textContent: '', addEventListener() {}, focus() {} };
  d.getElementById = (id) => (id === 'whc-kontrolle' ? kontrolle : stub(id));
  const weg = d.getElementById('m-ok').onclick();
  if (wegMerken) wegMerken(weg);
  await bisZurFrage(weg, k);
  d.getElementById = stub;
  return code;
}
async function codeEntfernen(k) {
  k.V._whcEntfernenFragen();
  await bisZurFrage(k.document.getElementById('m-zweit').onclick(), k);   // die rote Zweitaktion (rueckfrageUnumkehrbar)
}

/* ── Aufbau: Datei geöffnet, Speicherdialog wird abgebrochen ── */
async function dateiMitAbbruch(mitCode) {
  const f = kiste();
  const a = ladeKern(f.opts).V;
  await a.depotAnlegen(PW);
  a.akteurSelbstErklaeren('Erika');
  const code = mitCode ? await codeWickeln(a) : null;
  assert.equal(await a.depotInDateiSichern(), 'datei', 'Vorbedingung: die Datei liegt vor');
  const k = ladeKern(f.opts);
  await k.V.depotLaden(ausText(f.text), PW);
  k.V.akteurSelbstErklaeren('Erika');
  assert.equal(k.V.internerSpeicherModus(), false, 'Vorbedingung: Datei-Modus');
  return { f, k, code, vorher: f.text };
}
/* ── Aufbau: intern gesichert, danach hat ein anderes Fenster geschrieben ── */
async function internMitKonflikt(vorbereiten, ohneFremdenStand, opts) {
  const k = hosted(null, opts);
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Erika');
  const zusatz = vorbereiten ? await vorbereiten(k.V) : null;
  await k.V._internAutoSpeichernAbschluss();
  assert.equal(await k.V.depotInternSichern(), 'intern', 'Vorbedingung: der eigene Stand ist gesichert');
  const [r] = await k.V.VdStore.liste();
  if (!ohneFremdenStand) await k.V.VdStore.setzen({ ...r, gespeichert_am: new Date(Date.parse(r.gespeichert_am) + 60000).toISOString() });
  const unveraendert = async () => (await k.V.VdStore.liste())[0].cipherBlob === r.cipherBlob;
  const umschlag = async () => JSON.parse((await k.V.VdStore.liste())[0].cipherBlob);
  return { k, zusatz, unveraendert, umschlag };
}
const kreisAnlegen = (mitFach) => async (V) => {
  await V.empfaengerkreisSetzen({ name: 'Tochter', bausteine: [V.empfaengerBausteineAlle()[0].id] });
  const id = V.getData().empfaengerkreise[0].id;
  if (mitFach) await V.empfaengerkreisFachEinrichten({ id }, FACH_PW);
  return id;
};

/* ── 1 · Der Prüfpunkt ── */
test('[Meldung·Prüfpunkt] Abbruch, Konflikt und fehlender Schlüssel sind kein Erfolg', async () => {
  const a = await dateiMitAbbruch(false);
  a.f.abbruch = true;
  a.k.V.markiereUngespeichert(1);
  assert.notEqual(await a.k.V.speichernOderFehlschlagMarkieren(), true, 'Speicherdialog abgebrochen');
  const b = await internMitKonflikt();
  assert.notEqual(await bisZurFrage(b.k.V.speichernOderFehlschlagMarkieren(), b.k), true, 'Konflikt mit einem anderen Fenster');
  assert.notEqual(await hosted().V.speichernOderFehlschlagMarkieren(), true, 'keine offene Sitzung');
});

test('[Meldung·Prüfpunkt·Gegenprobe] geschrieben heißt weiter Erfolg, intern und in die Datei', async () => {
  const k = hosted();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Erika');
  assert.equal(await k.V.speichernOderFehlschlagMarkieren(), true, 'intern');
  const a = await dateiMitAbbruch(false);
  a.k.V.markiereUngespeichert(1);
  assert.equal(await a.k.V.speichernOderFehlschlagMarkieren(), true, 'Datei');
});

/* ── 2 · Wiederherstellungs-Code ── */
test('[Meldung·Code entfernen] Speicherdialog abgebrochen: die Datei öffnet weiter mit dem Code, also keine Meldung „entfernt“', async () => {
  const { f, k, code, vorher } = await dateiMitAbbruch(true);
  const t = meldungen(k.V);
  f.abbruch = true;
  await codeEntfernen(k);
  assert.equal(f.text, vorher, 'Vorbedingung: die Datei ist unverändert');
  assert.equal(await codeOeffnet(ausText(f.text), code), true, 'Vorbedingung: der Code öffnet sie weiter');
  assert.ok(!hat(t, k.V.STRINGS.whcEntfernt), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Meldung·Code entfernen] Konflikt: der gespeicherte Stand öffnet weiter mit dem Code, also keine Meldung „entfernt“', async () => {
  const { k, zusatz: code, unveraendert, umschlag } = await internMitKonflikt(codeWickeln);
  const t = meldungen(k.V);
  await codeEntfernen(k);
  assert.equal(await unveraendert(), true, 'Vorbedingung: nichts geschrieben');
  assert.equal(await codeOeffnet(await umschlag(), code), true, 'Vorbedingung: der Code öffnet weiter');
  assert.ok(!hat(t, k.V.STRINGS.whcEntfernt), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Meldung·Code einrichten] Speicherdialog abgebrochen: der Code öffnet die Datei nicht, also keine Meldung „eingerichtet“', async () => {
  const { f, k, vorher } = await dateiMitAbbruch(false);
  const t = meldungen(k.V);
  f.abbruch = true;
  const code = await codeUeberDialog(k);
  assert.equal(f.text, vorher, 'Vorbedingung: die Datei ist unverändert');
  assert.equal(await codeOeffnet(ausText(f.text), code), false, 'Vorbedingung: der Code öffnet nichts');
  assert.ok(!hat(t, k.V.STRINGS.whcEingerichtet), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Meldung·Code einrichten] Konflikt: der gespeicherte Stand trägt den Code nicht, also keine Meldung „eingerichtet“', async () => {
  const { k, unveraendert } = await internMitKonflikt();
  const t = meldungen(k.V);
  await codeUeberDialog(k);
  assert.equal(await unveraendert(), true, 'Vorbedingung: nichts geschrieben');
  assert.ok(!hat(t, k.V.STRINGS.whcEingerichtetGeraet), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Meldung·Code einrichten] unbestätigter Download: nicht „mit der Datei gespeichert“', async () => {
  const k = ladeKern({ Blob });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Erika');
  const t = meldungen(k.V);
  await codeUeberDialog(k);
  assert.equal(k.V.saveStatusModell().zustand, 'unbestaetigt', 'Vorbedingung: der Kopf fragt nach der Datei');
  assert.ok(!hat(t, k.V.STRINGS.whcEingerichtet), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Meldung·Code·Gegenprobe] geschrieben: beide Meldungen kommen weiter', async () => {
  const { k } = await dateiMitAbbruch(false);
  const t = meldungen(k.V);
  await codeUeberDialog(k);
  assert.ok(hat(t, k.V.STRINGS.whcEingerichtet));
  await codeEntfernen(k);
  assert.ok(hat(t, k.V.STRINGS.whcEntfernt));
});

/* ── 3 · Fach und Empfängerkreis ── */
test('[Meldung·Fach entfernen] Konflikt: das Fach steht noch im gespeicherten Stand, also keine Meldung „entfernt“', async () => {
  const { k, zusatz: id, unveraendert } = await internMitKonflikt(kreisAnlegen(true));
  const t = meldungen(k.V);
  k.V.flowEmpfaengerkreisFachEntfernen(id);
  await bisZurFrage(k.document.getElementById('m-zweit').onclick(), k);
  assert.equal(await unveraendert(), true, 'Vorbedingung: nichts geschrieben');
  assert.ok(!hat(t, k.V.STRINGS.kreiseFachEntferntToast), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Meldung·Fach entfernen] Schreibfehler: keine Meldung „entfernt“', async () => {
  const { k, zusatz: id, unveraendert } = await internMitKonflikt(kreisAnlegen(true), true);
  const t = meldungen(k.V);
  k.V.VdStore.setzen = async () => { throw new Error('kein Platz'); };
  k.V.flowEmpfaengerkreisFachEntfernen(id);
  await k.document.getElementById('m-zweit').onclick();
  assert.equal(await unveraendert(), true, 'Vorbedingung: nichts geschrieben');
  assert.ok(!hat(t, k.V.STRINGS.kreiseFachEntferntToast), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Meldung·Empfängerkreis entfernen] Konflikt: keine Meldung „entfernt“', async () => {
  const { k, zusatz: id, unveraendert } = await internMitKonflikt(kreisAnlegen(false));
  const t = meldungen(k.V);
  k.V.flowEmpfaengerkreisEntfernen(id);
  await bisZurFrage(k.document.getElementById('m-zweit').onclick(), k);
  assert.equal(await unveraendert(), true, 'Vorbedingung: nichts geschrieben');
  assert.ok(!hat(t, k.V.STRINGS.kreiseEntferntToast), 'gemeldet wurde: ' + JSON.stringify(t));
});

/* ── 3b · Aushängen im Datei-Modus: das stille Sichern schreibt dort nichts, der Satz spricht aber von der Datei ── */
for (const [weg, satz, status] of [['beiseitelegen', 'aushaengenFertigBeiseite', 'uebergeben-archiviert'], ['abgeben', 'aushaengenFertigAbgegeben', 'abgegeben']]) {
  for (const geschrieben of [false, true]) {
    test(`[Meldung·Aushängen·Datei-Modus] ${weg}, ${geschrieben ? 'geschrieben: der Satz kommt, und die Datei trägt den Stand' : 'Speicherdialog abgebrochen: kein Satz, die Datei ist unverändert'}`, async () => {
      const { f, k, vorher } = await dateiMitAbbruch(false);
      const uuid = 'e9146357-aaaa-4bbb-8ccc-1234567890ab';
      k.V.getData().verwalteteDepots = [{ depotUUID: uuid, bezeichnung: 'Depot meiner Mutter', inhaberin: 'Berta', verwaltungsTyp: 'verwaltet',
        status: 'aktiv', verselbststaendigungMoeglich: false, delegationsGeschichte: [], umschlag: {} }];
      const t = meldungen(k.V);
      f.abbruch = !geschrieben;
      k.V.flowSubDepotAushaengen(uuid);
      if (weg === 'abgeben') await k.document.getElementById('m-zweit').onclick();
      await k.document.getElementById('m-ok').onclick();
      assert.equal(k.V.getData().verwalteteDepots[0].status, status, 'Vorbedingung: ausgehängt');
      assert.equal(hat(t, k.V.STRINGS[satz]), geschrieben, 'gemeldet wurde: ' + JSON.stringify(t));
      if (!geschrieben) { assert.equal(f.text, vorher); assert.ok(t.length > 0, 'der Abbruch ist gemeldet'); return; }
      const frisch = await ladeKern().V.depotLaden(ausText(f.text), PW);
      assert.equal(frisch.verwalteteDepots[0].status, status);
    });
  }
}

/* ── 4 · Kommt nichts an, erfährt es die Person, und der Arbeitsspeicher steht wie die Datei ── */
test('[Zurück·Code entfernen] Abbruch: der Code gilt in der Anwendung weiter, die Meldung sagt „nicht gespeichert“', async () => {
  const { f, k, code } = await dateiMitAbbruch(true);
  const t = meldungen(k.V);
  f.abbruch = true;
  await codeEntfernen(k);
  assert.equal(k.V.whcHuelleVorhanden(), true, 'die Einstellungen nennen den Code weiter eingerichtet');
  assert.ok(hat(t, k.V.STRINGS.zugangUnveraendert), 'gemeldet wurde: ' + JSON.stringify(t));
  f.abbruch = false;
  assert.equal(await k.V.depotInDateiSichern(), 'datei');
  assert.equal(await codeOeffnet(ausText(f.text), code), true, 'auch das nächste Speichern entfernt ihn nicht nebenbei');
});

test('[Zurück·Code einrichten] Abbruch: es gilt kein Code als eingerichtet', async () => {
  const { f, k } = await dateiMitAbbruch(false);
  const t = meldungen(k.V);
  f.abbruch = true;
  await codeUeberDialog(k);
  assert.equal(k.V.whcHuelleVorhanden(), false);
  assert.ok(hat(t, k.V.STRINGS.zugangUnveraendert), 'gemeldet wurde: ' + JSON.stringify(t));
});

test('[Zurück·Fach] Schreibfehler: das Fach steht wieder da, ein neues entsteht nicht', async () => {
  const mit = await internMitKonflikt(kreisAnlegen(true), true);
  const t = meldungen(mit.k.V);
  mit.k.V.VdStore.setzen = async () => { throw new Error('kein Platz'); };
  await mit.k.V.empfaengerkreisFachEntfernen(mit.zusatz);
  assert.equal(mit.k.V.empfaengerkreisHatFach(mit.k.V.empfaengerkreisFinden(mit.zusatz)), true, 'entfernt gemeldet hätte es niemand, es öffnet weiter');
  assert.ok(hat(t, mit.k.V.STRINGS.zugangUnveraendert), 'gemeldet wurde: ' + JSON.stringify(t));
  const ohne = await internMitKonflikt(kreisAnlegen(false), true);
  ohne.k.V.VdStore.setzen = async () => { throw new Error('kein Platz'); };
  assert.equal(await ohne.k.V.empfaengerkreisFachEinrichten({ id: ohne.zusatz }, FACH_PW), null);
  assert.equal(ohne.k.V.empfaengerkreisHatFach(ohne.k.V.empfaengerkreisFinden(ohne.zusatz)), false);
});

test('[Zurück·Empfängerkreis] Schreibfehler beim Entfernen: der Kreis mit seinem Fach steht wieder da', async () => {
  const { k, zusatz: id } = await internMitKonflikt(kreisAnlegen(true), true);
  k.V.VdStore.setzen = async () => { throw new Error('kein Platz'); };
  await k.V.empfaengerkreisEntfernen(id);
  assert.ok(k.V.empfaengerkreisFinden(id), 'sein Fach öffnet die gespeicherte Fassung weiter');
});

/* ── 5 · Im Konflikt kommt die Meldung nach der Wahl ── */
test('[Konflikt·Wahl] die Frage steht, bis gewählt ist; nach „Trotzdem überschreiben“ ist der Code fort und erst dann kommt die Meldung', async () => {
  const { k, zusatz: code, umschlag } = await internMitKonflikt(codeWickeln);
  const t = meldungen(k.V);
  k.V._whcEntfernenFragen();
  const weg = k.document.getElementById('m-zweit').onclick();
  assert.equal(await bisZurFrage(weg, k), 'wartet');
  assert.ok(modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS.ueberschreibTitelIntern)), 'kein anderes Fenster liegt über der Frage');
  await k.document.getElementById('m-zweit').onclick();   // Trotzdem überschreiben
  await weg;
  assert.ok(hat(t, k.V.STRINGS.whcEntfernt), 'gemeldet wurde: ' + JSON.stringify(t));
  assert.equal(await codeOeffnet(await umschlag(), code), false);
});

/* ZUGANG-RUECKNAHME-GEGEN-DATEI: „Erst als Datei sichern“ schreibt die Datei MIT der Änderung. Die Anwendung steht danach wie die Datei,
   auch bei der nächsten Sicherungskopie; auf dem Gerät gilt der Stand des anderen Fensters. */
for (const art of ['entfernen', 'einrichten']) {
  test(`[Konflikt·Wahl] Code ${art}, dann „Erst als Datei sichern“: Anwendung und Datei sagen dasselbe, auch nach der nächsten Sicherungskopie`, async () => {
    const f = kiste();
    const { k, zusatz, unveraendert } = await internMitKonflikt(art === 'entfernen' ? codeWickeln : null, false, f.opts);
    const t = meldungen(k.V);
    let code = zusatz, weg;
    if (art === 'entfernen') { k.V._whcEntfernenFragen(); weg = k.document.getElementById('m-zweit').onclick(); await bisZurFrage(weg, k); }
    else code = await codeUeberDialog(k, (w) => { weg = w; });
    await k.document.getElementById('m-ok').onclick();
    await weg;
    const soll = art === 'einrichten';
    assert.equal(await unveraendert(), true, 'der Stand des anderen Fensters steht');
    assert.equal(await codeOeffnet(ausText(f.text), code), soll, 'die Datei trägt die Änderung');
    assert.equal(k.V.whcHuelleVorhanden(), soll, 'die Anwendung sagt dasselbe wie die Datei');
    assert.equal(t[t.length - 1].text, k.V.STRINGS.zugangNurInDatei, 'gemeldet wurde: ' + JSON.stringify(t));
    assert.ok(!hat(t, k.V.STRINGS.whcEntfernt) && !hat(t, k.V.STRINGS.whcEingerichtetGeraet) && !hat(t, k.V.STRINGS.zugangUnveraendert));
    assert.equal(k.V.saveStatusModell().zustand, 'fehlgeschlagen', 'der offene Konflikt steht im Kopf');
    assert.equal(await k.V.depotInDateiSichern(), 'datei');
    assert.equal(await codeOeffnet(ausText(f.text), code), soll, 'auch die nächste Sicherungskopie');
  });
}

// Ein Browser ohne Dateizugriff lädt nur herunter; ob die Datei ankam, weiß die Anwendung nicht.
for (const art of ['entfernen', 'einrichten', 'Fach']) {
  test(`[Konflikt·Download] ${art}, dann „Erst als Datei sichern“ ohne Dateizugriff: gemeldet wird nie „steht in der Datei“`, async () => {
    const { k, zusatz: id, unveraendert } = await internMitKonflikt(art === 'entfernen' ? codeWickeln : (art === 'Fach' ? kreisAnlegen(true) : null));
    const t = meldungen(k.V);
    let weg;
    if (art === 'einrichten') await codeUeberDialog(k, (w) => { weg = w; });
    else {
      if (art === 'Fach') weg = k.V.empfaengerkreisFachEntfernen(id);
      else { k.V._whcEntfernenFragen(); weg = k.document.getElementById('m-zweit').onclick(); }
      assert.equal(await bisZurFrage(weg, k), 'wartet');
    }
    await k.document.getElementById('m-ok').onclick();
    await weg;
    assert.equal(await unveraendert(), true, 'der Stand des anderen Fensters steht');
    assert.ok(hat(t, k.V.STRINGS.zugangDateiUnbestaetigt), 'gemeldet wurde: ' + JSON.stringify(t));
    assert.ok(!/[{}]/.test(k.V.STRINGS.zugangDateiUnbestaetigt), 'der Name ist eingesetzt');
    for (const s of ['zugangNurInDatei', 'whcEntfernt', 'whcEingerichtetGeraet', 'zugangUnveraendert']) assert.ok(!hat(t, k.V.STRINGS[s]), s + ': ' + JSON.stringify(t));
    assert.equal(k.V.saveStatusModell().zustand, 'fehlgeschlagen', 'der offene Konflikt steht im Kopf');
    // „Ja, angekommen“: jetzt gilt der Fall wie eine bestätigte Datei. Die Änderung bleibt, das Gerät trägt weiter den anderen Stand.
    k.V.bestaetigeDateiAngekommen();
    assert.equal(k.V.saveStatusModell().zustand, 'fehlgeschlagen', 'die Antwort zur Datei räumt den Konflikt auf dem Gerät nicht ab');
    if (art === 'Fach') assert.equal(k.V.empfaengerkreisHatFach(k.V.empfaengerkreisFinden(id)), false);
    else assert.equal(k.V.whcHuelleVorhanden(), art === 'einrichten');
    assert.equal(await k.V.depotInternSichern({ still: true }), 'konflikt', 'das nächste stille Sichern überschreibt nicht');
    assert.equal(await unveraendert(), true);
  });
}

test('[Konflikt·Wahl] dasselbe am Fach: nach „Erst als Datei sichern“ bleibt es entfernt, wie in der Datei', async () => {
  const f = kiste();
  const { k, zusatz: id, unveraendert } = await internMitKonflikt(kreisAnlegen(true), false, f.opts);
  const t = meldungen(k.V);
  const weg = k.V.empfaengerkreisFachEntfernen(id);
  assert.equal(await bisZurFrage(weg, k), 'wartet');
  await k.document.getElementById('m-ok').onclick();
  assert.equal(await weg, 'nur-datei');
  assert.equal(await unveraendert(), true);
  assert.equal(k.V.empfaengerkreisHatFach(k.V.empfaengerkreisFinden(id)), false);
  await assert.rejects(ladeKern().V.depotLaden(ausText(f.text), FACH_PW), 'das Fach öffnet die Datei nicht mehr');
  assert.equal(t[t.length - 1].text, k.V.STRINGS.zugangNurInDatei, 'gemeldet wurde: ' + JSON.stringify(t));
});

/* KONFLIKTFRAGE: höchstens eine offen, alle Aufrufer warten auf dieselbe Antwort. */
test('[Konflikt·eine Frage] zwei Speicherläufe: beide gehen nach derselben Antwort weiter, auch wenn ein anderer Dialog die Frage verdeckt hat', async () => {
  const { k } = await internMitKonflikt();
  const erster = k.V.speichernErgebnis();
  assert.equal(await bisZurFrage(erster, k), 'wartet');
  k.V.ui.modal({ titel: 'Anderer Dialog', koerperHTML: '<p>x</p>', primaerLabel: 'x', onPrimaer: (s) => s() });
  const zweiter = k.V.speichernErgebnis();
  assert.equal(await bisZurFrage(zweiter, k), 'wartet');
  assert.ok(modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS.ueberschreibTitelIntern)), 'die Frage steht wieder');
  await k.document.getElementById('m-zweit').onclick();
  assert.deepEqual(await Promise.race([Promise.all([erster, zweiter]), kurz(30000).then(() => 'ein Aufrufer wartet weiter')]), ['gespeichert', 'gespeichert']);
  await kurz(50);
  assert.equal(await k.V.speichernErgebnis(), 'gespeichert', 'danach ist keine Frage mehr offen');
});

test('[Konflikt·eine Frage] das automatische Schreiben in die Datei fragt nicht', async () => {
  const { f, k } = await dateiMitAbbruch(false);
  k.V._setzeDateiBindung(f.handle);
  const fremd = JSON.stringify({ ...ausText(f.text), stand_marke: 'anderes-fenster' });
  f.text = fremd;
  k.V.markiereUngespeichert(1);
  await k.V._autoDateiSchreibenAusfuehren();
  assert.ok(!modalHTML(k.document).includes(k.V.escapeHTML(k.V.STRINGS.ueberschreibTitel)));
  assert.equal(f.text, fremd, 'und überschreibt nicht');
  assert.equal(k.V.saveStatusModell().zustand, 'fehlgeschlagen');
});

/* ── 6 · Meldungen, die auf dem stillen Sichern beruhen ── */
test('[Stilles Sichern] scheitert es, heißt es nicht „gespeichert“; gelingt es, kommt der Satz', async () => {
  const k = hosted();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Erika');
  await k.V._internAutoSpeichernAbschluss();
  const t = meldungen(k.V);
  const echt = k.V.VdStore.setzen;
  k.V.VdStore.setzen = async () => { throw new Error('kein Platz'); };
  k.V.sektorFeldSetzen('health', 'bloodType', 'B-');
  await k.V.stillGesichertMelden(k.V.STRINGS.medikationGespeichert);
  assert.deepEqual(t.map((m) => m.text), [k.V.STRINGS.saveStatusFehlgeschlagen]);
  k.V.VdStore.setzen = echt;
  k.V.sektorFeldSetzen('health', 'bloodType', 'A-');
  await k.V.stillGesichertMelden(k.V.STRINGS.medikationGespeichert);
  assert.ok(hat(t, k.V.STRINGS.medikationGespeichert));
});

test('[Stilles Sichern·Zusammenführen] nach dem Öffnen einer zweiten Fassung kommt der Satz erst nach dem Sichern; scheitert es, kommt er nicht', async () => {
  for (const scheitert of [false, true]) {
    const k = hosted();
    await k.V.depotAnlegen(PW);
    k.V.akteurSelbstErklaeren('Erika');
    await k.V._internAutoSpeichernAbschluss();
    const umschlag = kopie(await k.V.depotSerialisieren());
    const a = ladeKern();   // die zuerst offene Fassung desselben Depots, mit einer Angabe mehr
    await a.V.depotLaden(umschlag, PW);
    // Es handelt dieselbe Person wie in der Datei: eine zweite Erika wäre eine Frage an die Person.
    a.V.setzeSitzungsAkteur({ personId: a.V.getData().menschen[0].id, eigenschaft: 'selbst' });
    a.V.sektorFeldSetzen('identity', 'telephone', '0301 222222');
    const t = meldungen(k.V);
    const { fassungenAutomatischHinweisEinzahl: eins, fassungenAutomatischHinweis: mehr, saveStatusFehlgeschlagen } = k.V.STRINGS;
    const zusammengefuehrt = () => t.some((m) => [eins, mehr].some((s) => m.text === s || m.text.replace(/\d+/, '{n}') === s));
    if (scheitert) k.V.VdStore.setzen = async () => { throw new Error('kein Platz'); };
    k.V._fassungenNachOeffnenPruefen(a.V.getData(), k.V._aktuelleDepotUUID());
    assert.equal(k.V.getData().sektoren.identity.telephone, '0301 222222', 'Vorbedingung: die Angabe ist übernommen');
    assert.ok(!zusammengefuehrt(), 'vor dem Sichern steht der Satz nicht da');
    await k.V._internAutoSpeichernAbschluss();
    await kurz(0);
    assert.equal(zusammengefuehrt(), !scheitert);
    assert.equal(hat(t, saveStatusFehlgeschlagen), scheitert);
  }
});

/* ── 7 · Die Klasse: kein Weg am Prüfpunkt vorbei ── */
const KERN = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot.html'), 'utf8');
// Sätze, die behaupten, dass etwas gespeichert ist: nur hinter der Bedingung am Ergebnis oder über das Ende des stillen Sicherns.
const NACH_DEM_SCHREIBEN = ["say('loaded')", ...['blattGehobenToast', 'blattGesenktToast', 'kreiseGespeichertToast', 'kreiseFachEntferntToast', 'kreiseEntferntToast',
  'vorsorgeAnweisungGespeichert', 'subAngelegt', 'whcEntfernt', 'fassungenFertig', 'aushaengenFertigAbgegeben', 'aushaengenFertigBeiseite'].map((s) => 'STRINGS.' + s)];
// Dazu, was von außen hineinkommt, hinausgeht oder entfernt wird: der Satz kommt über stillGesichertMelden, nie direkt.
const NACH_DEM_STILLEN = ['STRINGS[kind.texts.saved]', "_scanText(format, 'applied')", ...[
  'wizFertigToast', 'fassungenAutomatischHinweis', 'importDatensatzDokumentFertig', 'importAutoritativFertig', 'messreiheAufgenommen',
  'importFragenFertig', 'importEigeneAusgabeFertig', 'importFertig', 'importPdfAuchAbgelegt', 'moduleEinlassenOk', 'dokumentInMappeAbgelegt',
  'mappeMehrereAbgelegt', 'anfrageEmpfangenOk', 'zusBehaltenOk', 'mappeEntferntToast', 'dokumentGeloeschtToast', 'vorlagenGeleertToast',
  'reaktiviert', 'einhaengenFertig'].map((s) => 'STRINGS.' + s)];
// Eine Bedingung, die nur nach der Oberfläche fragt, ist keine Bedingung am Ergebnis.
const BEDINGT = /\bif \((?!(?:typeof ui !== 'undefined' && )?(?:ui && )?ui\.toast\))/;
function vorbeiAmPruefpunkt(text) {
  const zeilen = text.split('\n').map((z) => z.replace(/(^|\s)\/\/.*$/, ''));
  const nennt = (z, liste) => { const i = z.search(/ui\.toast\(|_eigeneAusgabeMelden\(/); return i >= 0 && liste.some((s) => z.indexOf(s, i) > 0); };
  return zeilen.filter((z, i) => (/\bawait (depotPersistieren|kernAPI\.speichern)\(/.test(z) && !/weg = await kernAPI\.speichern\(optionen\);/.test(z))
    || nennt(z, NACH_DEM_STILLEN)
    || (nennt(z, NACH_DEM_SCHREIBEN) && !BEDINGT.test(z))
    || (/^\s*await speichernOderFehlschlagMarkieren\(/.test(z) && zeilen.slice(i + 1, i + 3).some((n) => /ui\.toast\(.*'ok'\)/.test(n) && !BEDINGT.test(n))));
}
test('[Klasse] kein Aufrufer speichert am Prüfpunkt vorbei, kein Erfolgssatz steht ohne das Ergebnis da', () => {
  assert.deepEqual(vorbeiAmPruefpunkt(KERN), []);
  const meldet = (z, s) => { const i = z.indexOf('ui.toast('); return i >= 0 && z.indexOf(s, i) > 0; };
  for (const s of NACH_DEM_SCHREIBEN) assert.ok(KERN.split('\n').some((z) => meldet(z, s)), 'Vorbedingung: der Satz steht im Kern: ' + s);
  for (const s of NACH_DEM_STILLEN) assert.ok(KERN.includes(s), 'Vorbedingung: der Satz steht im Kern: ' + s);
  const pflanzen = [
    ['async function empfaengerkreisEntfernen(id) {', 'async function empfaengerkreisEntfernen(id) {\n  await depotPersistieren();'],
    ['stillGesichertMelden(_gebwizToast ||', 'ui.toast(_gebwizToast ||'],
    ['stillGesichertMelden(STRINGS[kind.texts.saved])', 'ui.toast(STRINGS[kind.texts.saved])'],
    ["stillGesichertMelden(STRINGS.fassungenFertig, 'ok')", "if (ui && ui.toast) ui.toast(STRINGS.fassungenFertig, 'ok')"],
    ['stillGesichertMelden(nachZahl(r.uebernommen, STRINGS.fassungenAutomatischHinweisEinzahl', 'ui.toast(nachZahl(r.uebernommen, STRINGS.fassungenAutomatischHinweisEinzahl'],
    ["stillGesichertMelden(_scanText(format, 'applied')", "ui.toast(_scanText(format, 'applied')"],
    ["stillGesichertMelden(STRINGS.importFertig, 'ok')", "ui.toast(STRINGS.importFertig, 'ok')"],
    ['stillGesichertMelden(String(STRINGS.importEigeneAusgabeFertig)', '_eigeneAusgabeMelden(String(STRINGS.importEigeneAusgabeFertig)'],
    ['if (r.ok) stillGesichertMelden(STRINGS.zusBehaltenOk', 'if (r.ok) ui.toast(STRINGS.zusBehaltenOk'],
    ["if (await speichernOderFehlschlagMarkieren()) ui.toast(absicht === 'abgeben' ? STRINGS.aushaengenFertigAbgegeben", "ui.toast(absicht === 'abgeben' ? STRINGS.aushaengenFertigAbgegeben"],
    ["if (await speichernOderFehlschlagMarkieren()) ui.toast(say('loaded')", "ui.toast(say('loaded')"],
    ["if (gespeichert) ui.toast(STRINGS.subAngelegt, 'ok')", "ui.toast(STRINGS.subAngelegt, 'ok')"],
    ['if (await speichernOderFehlschlagMarkieren()) ui.toast(STRINGS.vorsorgeAnweisungGespeichert', 'await speichernOderFehlschlagMarkieren();\n        ui.toast(STRINGS.vorsorgeAnweisungGespeichert'],
    ['if (gespeichert && ui.toast) ui.toast(STRINGS.kreiseGespeichertToast', 'if (ui.toast) ui.toast(STRINGS.kreiseGespeichertToast'],
    ['async function switchCardField(id, an) {', "async function neuerWeg() {\n  await speichernOderFehlschlagMarkieren();\n  ui.toast('Gespeichert', 'ok');\n}\nasync function switchCardField(id, an) {"],
  ];
  for (const [alt, neu] of pflanzen) {
    assert.ok(KERN.includes(alt), 'Vorbedingung: die Stelle gibt es: ' + alt);
    assert.ok(vorbeiAmPruefpunkt(KERN.replace(alt, neu)).length > 0, 'Rot-Beweis: fällt auf: ' + neu);
  }
});

/* ── 8 · Zwei Fenster: nichts wird ungefragt überschrieben ── */
async function zweiFenster() {
  const db = createIdbMock();
  const a = hosted(db);
  await a.V.depotAnlegen(PW);
  a.V.akteurSelbstErklaeren('Erika');
  await a.V._internAutoSpeichernAbschluss();
  assert.equal(await a.V.depotInternSichern(), 'intern');
  const b = hosted(db);
  await b.V.depotAusIdbLaden(PW);
  b.V.akteurSelbstErklaeren('Erika');
  b.V.sektorFeldSetzen('health', 'bloodType', 'B-');
  await b.V._internAutoSpeichernAbschluss();
  assert.equal(await b.V.depotInternSichern(), 'intern', 'Vorbedingung: Fenster B hat gespeichert');
  await b.V._internAutoSpeichernAbschluss();
  await kurz(500);   // kein Nachlauf aus Fenster B mehr, sonst misst die Probe das falsche Fenster
  const eingabeB = async () => {
    const [r] = await a.V.VdStore.liste();
    for (const pw of [PW, PW_NEU]) {
      try { return ((await ladeKern().V.depotLaden(JSON.parse(r.cipherBlob), pw)).sektoren.health || {}).bloodType || 'fort'; } catch (_) { /* das andere Passwort */ }
    }
    return 'nicht lesbar';
  };
  assert.equal(await eingabeB(), 'B-', 'Vorbedingung: die Eingabe aus Fenster B ist gespeichert');
  return { a, eingabeB };
}

test('[Zwei Fenster] „Erst als Datei sichern“ im Konflikt-Dialog lässt den Stand des anderen Fensters stehen', async () => {
  const { a, eingabeB } = await zweiFenster();
  assert.equal(await a.V.depotInternSichern(), 'konflikt');
  assert.ok(modalHTML(a.document).includes(a.V.escapeHTML(a.V.STRINGS.ueberschreibTitelIntern)), 'Vorbedingung: der Dialog steht');
  await a.document.getElementById('m-ok').onclick();
  await kurz(1500);
  assert.equal(await eingabeB(), 'B-');
});

test('[Zwei Fenster] eine Sicherungskopie als Datei lässt den Stand des anderen Fensters stehen', async () => {
  const { a, eingabeB } = await zweiFenster();
  await a.V.depotInDateiSichern();
  assert.equal(await eingabeB(), 'B-');
});

test('[Zwei Fenster] der Passwortwechsel überschreibt den Stand des anderen Fensters nicht ungefragt', async () => {
  const { a, eingabeB } = await zweiFenster();
  assert.equal(await a.V.passwortWechselDurchfuehren(PW, PW_NEU), 'konflikt-intern');
  assert.equal(await eingabeB(), 'B-');
});

test('[Zwei Fenster·Datei] der Passwortwechsel überschreibt eine Datei nicht, die ein anderes Fenster geändert hat', async () => {
  const f = kiste();
  const a = ladeKern(f.opts).V;
  await a.depotAnlegen(PW);
  a.akteurSelbstErklaeren('Erika');
  await a.depotInDateiSichern();
  const b = ladeKern(f.opts).V;
  await b.depotLaden(ausText(f.text), PW);
  b.akteurSelbstErklaeren('Erika');
  b.sektorFeldSetzen('health', 'bloodType', 'B-');
  assert.equal(await b.depotInDateiSichern({ ueberschreiben: true }), 'datei');
  const vonB = f.text;
  assert.equal(await a.depotInDateiSichern(), 'konflikt', 'Vorbedingung: das normale Sichern erkennt den Konflikt');
  assert.equal(await a.passwortWechselDurchfuehren(PW, PW_NEU), 'konflikt-datei');
  assert.equal(f.text, vonB, 'die Datei des anderen Fensters steht unverändert da');
});

test('[Zwei Fenster] der Passwortwechsel nennt den Grund und lässt das Passwort, wie es ist', async () => {
  const { a } = await zweiFenster();
  assert.equal(await a.V.passwortWechselDurchfuehren(PW, PW_NEU), 'konflikt-intern');
  await a.V._passwortProbeRoundtrip(PW);   // wirft, wenn das bisherige Passwort nicht mehr gilt
});

test('[Zwei Fenster] nach der Sicherungskopie bleibt der Konflikt erkannt: das nächste stille Sichern überschreibt nicht', async () => {
  const { a, eingabeB } = await zweiFenster();
  await a.V.depotInDateiSichern();
  a.V.sektorFeldSetzen('health', 'bloodType', 'A-');
  await a.V._internAutoSpeichernAbschluss();
  assert.equal(await eingabeB(), 'B-');
});

test('[Eine Datei, ein Fenster] nach einem stillen Sichern gilt die eigene Datei nicht als fremd', async () => {
  const f = kiste();
  const k = ladeKern({ ...f.opts, indexedDB: createIdbMock(), location: HOSTED });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Erika');
  await k.V._internAutoSpeichernAbschluss();
  assert.equal(await k.V.depotInDateiSichern(), 'datei');
  k.V.sektorFeldSetzen('health', 'bloodType', 'B-');
  await k.V._internAutoSpeichernAbschluss();
  assert.equal(await k.V.depotInDateiSichern(), 'datei', 'kein Konflikt mit sich selbst');
  assert.equal(await k.V.depotInternSichern(), 'intern', 'auch nicht am internen Stand');
});
