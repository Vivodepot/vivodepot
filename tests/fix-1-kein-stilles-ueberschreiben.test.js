'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Fixliste Nr. 1 — zwei Fenster überschreiben sich still
   ────────────────────────────────────────────────────────────────────────
   Dasselbe Depot in zwei Fenstern, beide bearbeitet, beide gespeichert: die
   Eingaben des ersten waren fort, ohne jede Rückmeldung. Ohne Server-Kopie
   ist der Verlust endgültig.

   ZWEI SENKEN, je eine eigene Prüfung — die zweite ist die, die JEDE Bürgerin
   trifft, nicht nur Chromium:
     Senke 1  Datei (FSA): `_dateiHandle.createWritable()` schreibt in place.
     Senke 2  interner Stand: `VdStore.setzen({id: depotUUID})` überschreibt
              den Record per Schlüssel — auf allen Plattformen.

   NICHT geprüft, weil es den Defekt nicht gibt: der Download-/Teilen-Pfad.
   Dort vergibt das Betriebssystem den Namen, es entsteht eine neue Datei.

   Jede Senke bringt mit (§3.5b/§3.5d):
     · den Kernfall            — der zweite Schreibvorgang schreibt NICHT
     · eine POSITIVKONTROLLE   — mit `{ueberschreiben:true}` schreibt er sehr wohl.
       Sie ist der eigentliche Wert: sie zeigt, dass der Unterschied an der
       ERKENNUNG hängt und nicht daran, dass hier ohnehin nie geschrieben wird.
     · eine NEGATIVKONTROLLE   — ein einzelnes Fenster speichert weiter ohne Rückfrage.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const PW = 'zwei-fenster-passwort-777';
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const hosted = () => ladeKern({ indexedDB: createIdbMock(), location: HOSTED });

/* ── 1 · DAS MODELL (sync, ohne Browser) ──────────────────────────────── */

test('[Nr1·Modell] ein leeres Ziel ist KEIN Konflikt; ein Stand am Ziel, den das Fenster nicht kennt, ist einer', () => {
  const { V } = hosted();
  assert.equal(V.speicherKonfliktModell(null, null).konflikt, false, 'erstes Speichern: am Ziel liegt nichts');
  // Bis 22.12.2026 hieß dieser Fall „erstes Speichern“; eine geöffnete ältere Datei überschrieb so den neueren Gerätestand.
  assert.equal(V.speicherKonfliktModell(null, { gespeichert_am: 'x' }).konflikt, true, 'unbekannt ist nicht „nichts“');
  assert.equal(V.speicherKonfliktModell('2026-07-28T00:00:00.000Z', null).konflikt, false,
    'am Ziel liegt nichts — nichts zu verlieren');
});

test('[Nr1·Modell] dieselbe Marke → kein Konflikt; fremde Marke → Konflikt mit beiden Zeiten', () => {
  const { V } = hosted();
  const meine = '2026-07-28T01:00:00.000Z';
  const fremde = '2026-07-28T02:30:00.000Z';
  assert.equal(V.speicherKonfliktModell(meine, { gespeichert_am: meine }).grund, 'gleich');

  const km = V.speicherKonfliktModell(meine, { gespeichert_am: fremde });
  assert.equal(km.konflikt, true, 'fremde Marke am Ziel = ein anderes Fenster war da');
  assert.equal(km.amZiel, fremde);
  assert.equal(km.erwartet, meine);
  // Lesbar und LOKAL, nicht UTC — der Dialog ist der Ort, an dem zwei Stände
  // nach der Uhrzeit verglichen werden, um einen zu verwerfen (Posten 21).
  assert.equal(km.zielLesbar, V._konfliktZeitLesbar(fremde));
  assert.equal(km.erwartetLesbar, V._konfliktZeitLesbar(meine));
});

test('[Nr1·Modell] Ziel OHNE Marke ist ein Konflikt, nicht ein Freibrief', () => {
  const { V } = hosted();
  const km = V.speicherKonfliktModell('2026-07-28T01:00:00.000Z', { irgendwas: true });
  assert.equal(km.konflikt, true,
    'eine fremde Datei am Zielort ist der gefährlichere Fall, nicht der harmlosere');
  assert.equal(km.zielLesbar, null, 'kein Datum → der Dialog zeigt „unbekannt"');
});

/* ── 2 · SENKE 2 — der interne Stand (alle Plattformen) ───────────────── */

// Das zweite Fenster wird durch einen direkten Store-Schreibvorgang dargestellt —
// genau das tut dort `depotInIdbSichern`. Beide Fenster teilen sich dieselbe
// IndexedDB, weil sie denselben Ursprung haben; das ist der echte Fall.
async function ankerMitFremdemStand() {
  const k = hosted();
  await k.V.depotAnlegen(PW);
  await k.V.depotInternSichern();                       // unser Stand M1
  const [meiner] = await k.V.VdStore.liste();
  const fremdeMarke = new Date(Date.parse(meiner.gespeichert_am) + 60000).toISOString();
  await k.V.VdStore.setzen({ ...meiner, gespeichert_am: fremdeMarke });   // „das andere Fenster"
  return { k, fremdeMarke };
}

test('[Nr1·intern] das zweite Fenster schreibt NICHT über den fremden Stand', async () => {
  const { k, fremdeMarke } = await ankerMitFremdemStand();
  const weg = await k.V.depotInternSichern();
  assert.equal(weg, 'konflikt', 'gemeldet, nicht geschrieben');
  const [danach] = await k.V.VdStore.liste();
  assert.equal(danach.gespeichert_am, fremdeMarke,
    'der Stand des anderen Fensters steht unverändert da — genau das ging bisher verloren');
});

test('[Nr1·intern·Positivkontrolle] mit ausdrücklichem Überschreiben schreibt dasselbe Fenster sehr wohl', async () => {
  const { k, fremdeMarke } = await ankerMitFremdemStand();
  const weg = await k.V.depotInternSichern({ ueberschreiben: true });
  assert.equal(weg, 'intern', 'die bewusste Wahl der Bürgerin kommt durch');
  const [danach] = await k.V.VdStore.liste();
  assert.notEqual(danach.gespeichert_am, fremdeMarke,
    'ohne diese Kontrolle wäre nicht zu unterscheiden, ob die Sperre wirkt oder ob hier nie geschrieben wird');
});

test('[Nr1·intern·Negativkontrolle] ein einzelnes Fenster speichert weiter ohne Rückfrage', async () => {
  const k = hosted();
  await k.V.depotAnlegen(PW);
  assert.equal(await k.V.depotInternSichern(), 'intern', 'erstes Speichern');
  k.V.getData().sektoren.identity = { givenName: 'Zweiter Zug' };
  assert.equal(await k.V.depotInternSichern(), 'intern',
    'derselbe Stand, dasselbe Fenster — hier darf nichts fragen');
  assert.equal((await k.V.VdStore.liste()).length, 1, 'weiterhin genau ein Anker-Record');
});

/* ── 3 · SENKE 1 — die Datei (FSA-Pfad) ───────────────────────────────── */

/* Ein Handle auf eine Datei, die als Kiste im Speicher liegt. `inhalt` ist genau
   das, was auf dem Datenträger stünde — ein zweites Fenster verändert sie, indem
   es in dieselbe Kiste schreibt.

   ACHTUNG, Falle: der Sandkasten stellt `Blob` als leeren Konstruktor bereit
   (load-kern.js: `Blob: opts.Blob || function () {}`). Ohne einen ECHTEN Blob
   wirft `blob.text()` im Schreiber, `_depotBlobSpeichern` fängt das, verwirft das
   Handle und fällt auf den Download-Pfad zurück — die Kiste bliebe leer und der
   FSA-Pfad wäre nie gelaufen. Darum `ladeKern({ …, Blob })`. Gefunden hat das die
   Vorprüfung „es wurde überhaupt eine Datei geschrieben"; ohne sie wären die drei
   Datei-Prüfungen an einem Pfad grün geworden, den sie gar nicht befahren. */
// Die Datei trägt die Magic-Kennung vor dem JSON (dateiMitMagic). Der Test liest und
// schreibt in genau diesem Format — sonst prüfte er gegen eine Datei, die es nicht gibt.
const DATEI_MAGIC = 'VIVODEPOT';
const MAGIC_PREFIX = DATEI_MAGIC + String.fromCharCode(1);
const ausKiste = (s) => JSON.parse(String(s).startsWith(DATEI_MAGIC) ? String(s).slice(DATEI_MAGIC.length + 1) : String(s));
const inKiste = (obj) => MAGIC_PREFIX + JSON.stringify(obj, null, 2);

function dateiKiste() {
  const kiste = { inhalt: null };
  const handle = {
    name: 'Mein-Vivodepot.vivodepot',
    getFile: async () => ({ text: async () => kiste.inhalt }),
    createWritable: async () => ({
      write: async (blob) => { kiste.inhalt = typeof blob === 'string' ? blob : await blob.text(); },
      close: async () => {},
    }),
  };
  return { kiste, picker: async () => handle };
}

async function dateiDepotMitFremdemStand() {
  const { kiste, picker } = dateiKiste();
  const k = ladeKern({ showSaveFilePicker: picker, Blob });
  await k.V.depotAnlegen(PW);
  await k.V.depotInDateiSichern();                       // legt die Bindung an, schreibt M1
  assert.ok(kiste.inhalt, 'Vorprüfung: es wurde überhaupt eine Datei geschrieben');
  const umschlag = ausKiste(kiste.inhalt);
  // Seit v860 (U2-ADR-464) trägt die Datei außen die Stand-Marke, keinen Zeitpunkt mehr.
  assert.equal(typeof umschlag.stand_marke, 'string', 'Vorprüfung: die Datei trägt die Stand-Marke');
  assert.equal(umschlag.gespeichert_am, undefined, 'Vorprüfung: kein Zeitpunkt im Klartext');
  const fremdeMarke = umschlag.stand_marke.split('').reverse().join('');   // eine andere Marke: „das andere Fenster"
  assert.notEqual(fremdeMarke, umschlag.stand_marke);
  kiste.inhalt = inKiste({ ...umschlag, stand_marke: fremdeMarke });
  return { k, kiste, fremdeMarke };
}

test('[Nr1·Datei] das zweite Fenster überschreibt die veränderte Datei NICHT', async () => {
  const { k, kiste, fremdeMarke } = await dateiDepotMitFremdemStand();
  const weg = await k.V.depotInDateiSichern();
  assert.equal(weg, 'konflikt', 'gemeldet, nicht geschrieben');
  assert.equal(ausKiste(kiste.inhalt).stand_marke, fremdeMarke,
    'die Datei auf dem Datenträger ist unangetastet');
});

test('[Nr1·Datei·Positivkontrolle] mit ausdrücklichem Überschreiben schreibt es sehr wohl', async () => {
  const { k, kiste, fremdeMarke } = await dateiDepotMitFremdemStand();
  await k.V.depotInDateiSichern({ ueberschreiben: true });
  assert.notEqual(ausKiste(kiste.inhalt).stand_marke, fremdeMarke,
    'die bewusste Wahl kommt durch — die Sperre ist eine Sperre, keine Sackgasse');
});

test('[Nr1·Datei·Negativkontrolle] unveränderte Datei → zweites Speichern fragt nicht', async () => {
  const { kiste, picker } = dateiKiste();
  const k = ladeKern({ showSaveFilePicker: picker, Blob });
  await k.V.depotAnlegen(PW);
  await k.V.depotInDateiSichern();
  const erste = ausKiste(kiste.inhalt).stand_marke;
  const weg = await k.V.depotInDateiSichern();
  assert.notEqual(weg, 'konflikt', 'niemand sonst war an der Datei — hier darf nichts fragen');
  assert.ok(kiste.inhalt, 'und geschrieben wurde auch');
  assert.equal(typeof erste, 'string');
});

/* Finding EIGENE-DATEI-STILL-UEBERSCHRIEBEN (27.12.2026): what cannot be read is not "nothing there". A handle as the browser gives it back after a
   restart: `permission` is what it answers before the person is asked, `answer` what the person says, `fails` what reading does. */
function guardedFile() {
  const file = { content: null, permission: 'granted', answer: 'granted', asked: 0, fails: null };
  const refusal = (name) => Object.assign(new Error(name), { name });
  const handle = {
    name: 'Mein-Vivodepot.vivodepot',
    queryPermission: async () => file.permission,
    requestPermission: async () => { file.asked++; file.permission = file.answer; return file.answer; },
    getFile: async () => {
      if (file.permission !== 'granted') throw refusal('NotAllowedError');
      if (file.fails) throw refusal(file.fails);
      return { size: file.size, text: async () => { if (file.size) throw new Error('read in spite of its size'); return file.content; } };
    },
    createWritable: async () => {
      if (file.permission !== 'granted') throw refusal('NotAllowedError');
      return { write: async (blob) => { file.content = typeof blob === 'string' ? blob : await blob.text(); }, close: async () => {} };
    },
  };
  return { file, picker: async () => handle };
}
async function changedElsewhere() {
  const { file, picker } = guardedFile();
  const k = ladeKern({ showSaveFilePicker: picker, Blob });
  await k.V.depotAnlegen(PW);
  await k.V.depotInDateiSichern();
  const envelope = ausKiste(file.content);
  file.content = inKiste({ ...envelope, stand_marke: envelope.stand_marke.split('').reverse().join('') });
  return { V: k.V, file, foreign: file.content };
}
const UNREADABLE = {
  'the browser has not yet allowed the access again': (file) => { file.permission = 'prompt'; },
  'reading fails': (file) => { file.fails = 'NotReadableError'; },
  'half of the file is there': (file) => { file.content = file.content.slice(0, file.content.length / 2); },
  'larger than any depot, not read at all': (file) => { file.size = Infinity; },
  'no JSON': (file) => { file.content = 'kein JSON, sondern Bruch'; },
};
for (const [name, spoil] of Object.entries(UNREADABLE)) {
  test('[Nr1·Datei·Unlesbar] ' + name + ': asked, nothing written; the automatic saving writes nothing either', async () => {
    for (const options of [undefined, { ohneToast: true, still: true }]) {
      const { V, file } = await changedElsewhere();
      spoil(file);
      const before = file.content;
      assert.equal(await V.depotInDateiSichern(options), 'konflikt', JSON.stringify(options));
      assert.equal(file.content, before, 'the file is as it was');
    }
  });
}

test('[Nr1·Datei·Unlesbar] the change of the password does not begin either', async () => {
  const { V, file } = await changedElsewhere();
  file.fails = 'NotReadableError';
  const before = file.content;
  assert.equal(await V.passwortWechselDurchfuehren(PW, 'ein-anderes-passwort-888'), 'konflikt-datei');
  assert.equal(file.content, before);
});

test('[Nr1·Datei] the own state, a deleted and an empty file do not ask; the access is asked for once', async () => {
  for (const [name, prepare] of Object.entries({
    own: (file) => { file.permission = 'prompt'; },
    deleted: (file) => { file.fails = 'NotFoundError'; },
    empty: (file) => { file.content = ''; },
  })) {
    const { file, picker } = guardedFile();
    const k = ladeKern({ showSaveFilePicker: picker, Blob });
    await k.V.depotAnlegen(PW);
    await k.V.depotInDateiSichern();
    prepare(file);
    assert.equal(await k.V.depotInDateiSichern(), 'datei', name);
    assert.equal(typeof ausKiste(file.content).stand_marke, 'string', name);
    assert.equal(file.asked, name === 'own' ? 1 : 0, name);
  }
});

test('[Nr1·Datei] a refused access is not asked for a second time, and nothing is written to that place', async () => {
  const { V, file } = await changedElsewhere();
  const before = file.content;
  file.permission = 'prompt'; file.answer = 'prompt';
  await V.depotInDateiSichern();
  assert.equal(file.asked, 1, 'a second question could be allowed, and then nothing would have been compared');
  assert.equal(file.content, before);
});

test('[Nr1·Datei] ohne Bindung gibt es nichts zu überschreiben', async () => {
  const k = ladeKern();
  await k.V.depotAnlegen(PW);
  assert.equal(await k.V.zielStandDatei(), null, 'kein Handle → kein Ziel');
});
