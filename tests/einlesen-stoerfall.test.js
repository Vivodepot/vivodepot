'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Einlesen im Störfall (Release-Bedingung v1075, 27.11.2026): über den ganzen Weg, Datei rein bis Depot, für BEIDE Kern-Einlesewege
   (Automatisch erkennen und Knopf eines Formats). Die Parser einzeln prüft tests/g3-fuzzing-importparser.test.js; hier zählt, was die
   Person danach hat. Je Fall gilt:
     · das Depot ist unverändert (Angaben und Dokumente wie vorher),
     · es bleibt speicherbar (depotSerialisieren läuft),
     · es gibt eine klare Meldung (Meldung oder Dialog mit Text),
     · kein halber Eintrag.
   Fälle: sehr groß, falsch benannt, abgeschnitten/beschädigt, leer, Abbruch mitten im Einlesen.
   Rot-Beweis: am Stand f00198f13 (vor dem Fix) sind beide Fälle „sehr groß“ rot: beide Wege lesen die Datei ganz (Befund
   EINLESEN-OHNE-GROESSENGRENZE, HOCH); die übrigen Fälle sind dort grün.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'einlesen-stoerfall-pw-2026';
const VCARD = 'BEGIN:VCARD\r\nVERSION:4.0\r\nN:Hollenbeck;Mira;;;\r\nFN:Mira Hollenbeck\r\nTEL;TYPE=cell:+49 30 1234567\r\nEND:VCARD\r\n';

async function frischMitDepot() {
  const k = ladeKern();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  k.V.betreteApp();
  const meldungen = [];
  const echt = k.V.ui.toast;
  k.V.ui.toast = (text, art, ...rest) => { meldungen.push({ text: String(text), art }); return echt.call(k.V.ui, text, art, ...rest); };
  return { ...k, meldungen };
}
// Eine gewählte Datei. `size` kann größer sein als der Inhalt (eine sehr große Datei, ohne sie im Test zu bauen); `gelesen` zählt, ob
// der Weg die Bytes überhaupt anfasst.
function datei(name, inhalt, { type = '', size } = {}) {
  const u8 = inhalt instanceof Uint8Array ? inhalt : new Uint8Array(Buffer.from(String(inhalt), 'utf8'));
  const d = { name, type, size: size == null ? u8.length : size, gelesen: 0 };
  d.arrayBuffer = async () => { d.gelesen++; return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length); };
  d.text = async () => { d.gelesen++; return Buffer.from(u8).toString('utf8'); };
  return d;
}
const WEGE = {
  auto: async (k, d) => { k.V.flowImportAuto(null); k.document.getElementById('i-datei-auto').files = [d]; await k.document.getElementById('m-ok').onclick(); },
  knopf: async (k, d) => { k.V.flowImportDatei('vcard-menschen'); k.document.getElementById('i-datei').files = [d]; await k.document.getElementById('m-ok').onclick(); },
};
const modal = (k) => k.document.getElementById('modal-inhalt').innerHTML;
const stand = (k) => JSON.stringify({ s: k.V.getData().sektoren || null, m: k.V.getData().mappe || [] });
async function nachher(k, vorher, name) {
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(stand(k), vorher, name + ': das Depot ist unverändert, kein halber Eintrag');
  await assert.doesNotReject(() => k.V.depotSerialisieren(), name + ': das Depot bleibt speicherbar');
}
function meldungDa(k, name) {
  const text = k.meldungen.map((m) => m.text).join(' ') + ' ' + modal(k).replace(/<[^>]+>/g, ' ');
  assert.ok(text.trim().length > 0 && k.meldungen.length + (modal(k) ? 1 : 0) > 0, name + ': eine Meldung steht da');
  return text;
}

for (const [weg, einlesen] of Object.entries(WEGE)) {
  test(`[Einlesen·Störfall·sehr groß·${weg}] eine Datei über der Grenze wird nicht gelesen, eine Meldung, das Depot bleibt`, async () => {
    const k = await frischMitDepot();
    const vorher = stand(k);
    const d = datei('riesig.vcf', VCARD, { type: 'text/vcard', size: 4 * 1024 * 1024 * 1024 });   // 4 GiB: über jeder Grenze des Kerns (Depot, Mappe, PDF-Eingang)
    await einlesen(k, d);
    assert.equal(d.gelesen, 0, 'die Bytes einer Datei über der Grenze werden nicht gelesen (sonst hält der Speicher sie ganz)');
    assert.ok(k.meldungen.some((m) => m.art === 'fehler' && m.text === k.V.STRINGS.importDateiZuGross), 'die Meldung sagt, dass die Datei zu groß ist');
    await nachher(k, vorher, 'sehr groß');
  });

  test(`[Einlesen·Störfall·leer·${weg}] eine leere Datei (auch als .pdf): Meldung, das Depot bleibt`, async () => {
    for (const [name, type] of [['leer.vcf', 'text/vcard'], ['leer.pdf', 'application/pdf'], ['leer.json', 'application/json']]) {
      const k = await frischMitDepot();
      const vorher = stand(k);
      await einlesen(k, datei(name, '', { type }));
      meldungDa(k, name);
      await nachher(k, vorher, name);
    }
  });

  test(`[Einlesen·Störfall·abgeschnitten·${weg}] halbe Datei, halbe PDF, Binärmüll: Meldung, das Depot bleibt`, async () => {
    const faelle = [
      ['halb.vcf', VCARD.slice(0, 30), 'text/vcard'],
      ['halb.json', '{"resourceType":"Bundle","type":"document","entry":[{"resource":{"resourceType":"Pat', 'application/json'],
      ['halb.pdf', '%PDF-1.7\n1 0 obj << /Type /Catalog /Names << /EmbeddedFiles << /Names [ (a.json) 3 0 R', 'application/pdf'],
      ['muell.json', new Uint8Array([0xff, 0xfe, 0x00, 0x01, 0x80, 0x81, 0xc3, 0x28]), 'application/json'],
    ];
    for (const [name, inhalt, type] of faelle) {
      const k = await frischMitDepot();
      const vorher = stand(k);
      await einlesen(k, datei(name, inhalt, { type }));
      meldungDa(k, name);
      // Bietet der Weg das Ablegen an (eine PDF ohne lesbare Daten), ist das keine Änderung: abgelegt wird erst auf den Knopf.
      await nachher(k, vorher, name);
    }
  });

  test(`[Einlesen·Störfall·falsch benannt·${weg}] erkannt wird am Inhalt, nicht am Namen; vor dem Übernehmen ändert sich nichts`, async () => {
    // Eine vCard mit der Endung .pdf: sie wird als vCard gelesen (keine PDF-Bytes), nicht als PDF abgelegt.
    const k = await frischMitDepot();
    const vorher = stand(k);
    await einlesen(k, datei('kontakt.pdf', VCARD, { type: 'application/pdf' }));
    assert.ok(!modal(k).includes(k.V.STRINGS.importPdfAblegenKnopf), 'kontakt.pdf: kein Ablege-Dialog, der Inhalt ist keine PDF');
    assert.ok(modal(k).includes('Mira Hollenbeck'), 'kontakt.pdf: die Vorschau zeigt die Angaben');
    await nachher(k, vorher, 'kontakt.pdf');
    // Eine PDF ohne Daten mit der Endung .vcf: sie wird als PDF erkannt und zum Ablegen angeboten, nicht als vCard gelesen.
    const k2 = await frischMitDepot();
    const vorher2 = stand(k2);
    await einlesen(k2, datei('kontakt.vcf', '%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', { type: 'text/vcard' }));
    await new Promise((r) => setTimeout(r, 0));
    assert.ok(modal(k2).includes(k2.V.STRINGS.importPdfAblegenKnopf), 'kontakt.vcf: eine PDF wird als PDF erkannt');
    await nachher(k2, vorher2, 'kontakt.vcf');
  });

  test(`[Einlesen·Störfall·Abbruch·${weg}] Vorschau offen, dann Abbrechen: nichts übernommen, nichts abgelegt`, async () => {
    const k = await frischMitDepot();
    const vorher = stand(k);
    await einlesen(k, datei('kontakt.vcf', VCARD, { type: 'text/vcard' }));
    assert.ok(modal(k).includes('Mira Hollenbeck'), 'die Vorschau steht');
    const abbr = k.document.getElementById('m-abbr');
    assert.ok(abbr, 'die Vorschau hat „Abbrechen“');
    abbr.onclick();
    await nachher(k, vorher, 'Abbruch');
  });
}

/* ════════════════════════════════════════════════════════════════════════
   Klassenschutz Einlesen (30.11.2026): dieselbe Regel auf JEDEM Weg, auf dem die Person eine Datei wählt. Eine Depot-Datei
   (Öffnen, Erkennung vor dem Passwort, Wiederherstellungs-Code, Sub-Depot) misst sich an der Grenze der Sicherung
   (sicherungDateiZuGross), damit das größte zulässige Depot immer aufgeht; jede andere Eingabe an EINGANG_DATEI_MAX_BYTES.
   Wo ein Weg ohne Dateiwähler aufrufbar ist, prüft die Probe das Verhalten (nichts gelesen, Meldung, Depot unverändert); wo der Weg
   über FileReader oder einen frischen Dateiwähler liest, prüft sie, dass die Größe im Quelltext VOR dem Lesen gemessen wird.
   Dazu je Weg: eine abgebrochene Datei und eine fremde Datei mit den Schlüsseln __proto__/constructor (keine Prototyp-Falle).
   Rot-Beweis: auf dem Stand vor dem Klassenschutz (Größengrenze, nur die zwei Kern-Wege) sind die Fälle „sehr groß“ der übrigen
   Wege rot.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const RIESIG = 4 * 1024 * 1024 * 1024;
const VERSEUCHT = '{"__proto__":{"vdVerseucht":"ja"},"constructor":{"prototype":{"vdVerseucht":"ja"}},'
  + '"sektoren":{"__proto__":{"vdVerseucht":"ja"}},"dateiTyp":"vivodepot-blackbox-export"}';
const unverseucht = (name) => assert.equal(({}).vdVerseucht, undefined, name + ': keine Prototyp-Falle');

test('[Einlesen·Weg·Grenze] eine Depot-Datei misst sich an der Sicherungsgrenze, jede andere Eingabe an der Eingangsgrenze', async () => {
  const { V } = ladeKern();
  const groesste = V.SICHERUNG_DATEI_MAX_BYTES;
  assert.equal(groesste, V.MAPPE_GESAMT_HARTE_GRENZE_BYTES * 2);
  // Die Eingangsgrenze trägt eine PDF, die ein Depot als Anhang trägt: Depot-Grenze plus Platz für die Seiten.
  assert.ok(V.EINGANG_DATEI_MAX_BYTES > groesste, 'jede Eingabe darf ein ganzes Depot tragen');
  assert.equal(V.eingangDateiZuGross({ size: groesste }, true), false, 'das größte zulässige Depot geht auf');
  assert.equal(V.eingangDateiZuGross({ size: groesste + 1 }, true), true, 'eine Depot-Datei misst sich an der Sicherungsgrenze');
  assert.equal(V.eingangDateiZuGross({ size: V.EINGANG_DATEI_MAX_BYTES }), false);
  assert.equal(V.eingangDateiZuGross({ size: V.EINGANG_DATEI_MAX_BYTES + 1 }), true);
  assert.equal(V.eingangDateiZuGross(null), false, 'ohne Datei entscheidet der Weg selbst (Meldung „Datei fehlt“)');
});

async function oeffnenMit(d) {
  const k = ladeKern();
  k.V.renderCryptoOverlay(null, false, false);
  k.document.getElementById('co-datei').files = [d];
  k.document.getElementById('co-pw').value = 'einlesen-stoerfall-pw-2026';
  await k.V.cryptoOverlayOeffnen();
  const fehler = k.document.getElementById('crypto-fehler');
  return { k, text: fehler ? fehler.textContent : '' };
}

test('[Einlesen·Weg·Depot öffnen] sehr groß: nicht gelesen, Meldung; abgebrochen und __proto__: Meldung, kein Depot offen', async () => {
  const gross = datei('riesig.vivodepot', '{}', { size: RIESIG });
  const r1 = await oeffnenMit(gross);
  assert.equal(gross.gelesen, 0, 'die Bytes werden nicht gelesen');
  assert.equal(r1.text, r1.k.V.STRINGS.importDateiZuGross);
  assert.equal(r1.k.V.getData(), null, 'kein Depot offen');
  const halb = await oeffnenMit(datei('halb.vivodepot', '{"v":1,"salt":"ab'));
  assert.ok(halb.text.trim().length > 0, 'abgebrochen: eine Meldung');
  assert.equal(halb.k.V.getData(), null);
  const fremd = await oeffnenMit(datei('fremd.vivodepot', VERSEUCHT));
  assert.ok(fremd.text.trim().length > 0, '__proto__: eine Meldung');
  assert.equal(fremd.k.V.getData(), null);
  unverseucht('Depot öffnen');
});

test('[Einlesen·Weg·Erkennung vor dem Passwort] sehr groß: nicht gelesen, keine Zeile; __proto__: keine Falle', async () => {
  const k = ladeKern();
  k.V.renderCryptoOverlay(null, false, false);
  const gross = datei('riesig.vivodepot', '{}', { size: RIESIG });
  k.document.getElementById('co-datei').files = [gross];
  await k.V._dateiErkennungAuffrischen();
  assert.equal(gross.gelesen, 0);
  assert.equal(k.document.getElementById('co-datei-erkennung').hidden, true);
  k.document.getElementById('co-datei').files = [datei('fremd.vivodepot', VERSEUCHT)];
  await k.V._dateiErkennungAuffrischen();
  unverseucht('Erkennung');
});

test('[Einlesen·Weg·Sub-Depot Selbstbedienung] sehr groß: nicht gelesen, Meldung; abgebrochen und __proto__: Meldung', async () => {
  for (const [name, d, erwartet] of [
    ['sehr groß', datei('riesig.vivodepot', '{}', { size: RIESIG }), 'importDateiZuGross'],
    ['abgebrochen', datei('halb.vivodepot', '{"v":1,"salt":"ab'), 'dateiNichtLesbar'],
    ['__proto__', datei('fremd.vivodepot', VERSEUCHT), null],
  ]) {
    const k = await frischMitDepot();
    const vorher = stand(k);
    k.V.flowSubDepotSelbstbedienung();
    k.document.getElementById('ssb-datei').files = [d];
    k.document.getElementById('ssb-pw').value = 'irgendein-passwort';
    await k.document.getElementById('m-ok').onclick();
    const fehlerEl = k.document.getElementById('ssb-fehler');
    const text = modal(k).replace(/<[^>]+>/g, ' ') + ' ' + ((fehlerEl && fehlerEl.textContent) || '');   // die Meldung steht im Fehlerfeld des Dialogs
    if (name === 'sehr groß') assert.equal(d.gelesen, 0, name + ': nicht gelesen');
    if (erwartet) assert.ok(text.includes(k.V.STRINGS[erwartet]), name + ': ' + erwartet);
    await nachher(k, vorher, 'Sub-Depot ' + name);
    unverseucht('Sub-Depot ' + name);
  }
});

test('[Einlesen·Weg·Mappe] eine Datei über der Grenze wird nicht gelesen und mit Grund abgewiesen, die übrigen bleiben', async () => {
  const k = await frischMitDepot();
  const gross = datei('riesig.pdf', '%PDF-1.7', { type: 'application/pdf', size: RIESIG });
  const r = await k.V.mappeDateienAufnehmen([gross]);
  assert.equal(gross.gelesen, 0);
  assert.equal(r.vorschlaege.length, 0);
  assert.deepEqual(r.abgewiesen.map((a) => a.grund), ['platz']);
  await assert.rejects(() => k.V.mappeDateiAufnehmen(gross), (e) => e.vdMappeZuGross === true && e.code === 'datei-zu-gross');
  assert.equal(gross.gelesen, 0);
});

test('[Einlesen·Weg·__proto__] eine fremde Datei mit __proto__/constructor auf den Kern-Wegen: Vorschau oder Meldung, keine Falle', async () => {
  for (const [weg, einlesen] of Object.entries(WEGE)) {
    const k = await frischMitDepot();
    const vorher = stand(k);
    await einlesen(k, datei('fremd.json', VERSEUCHT, { type: 'application/json' }));
    meldungDa(k, weg);
    const abbr = k.document.getElementById('m-abbr');
    if (abbr && abbr.onclick) abbr.onclick();
    await nachher(k, vorher, '__proto__ ' + weg);
    unverseucht('__proto__ ' + weg);
  }
});

/* Wege über FileReader oder einen frisch gebauten Dateiwähler: die Größe wird im Quelltext VOR dem Lesen gemessen. */
/* Der Rumpf eines Wegs bis zum Ende der Funktion: das nächste `\n}\n` auf oberster Ebene (Klammern in Zeichenketten und Mustern
   zählen nicht mit, darum nicht über Klammertiefe). */
function rumpf(kopf) {
  const a = KERN.indexOf(kopf);
  assert.ok(a >= 0, 'Weg nicht gefunden: ' + kopf);
  const e = KERN.indexOf('\n}\n', a);
  assert.ok(e > a, 'Rumpf offen: ' + kopf);
  return KERN.slice(a, e + 2);
}
for (const [weg, kopf, lesen, depotDatei] of [
  ['Module einlassen', 'function verdrahteEinstellungen(', 'leser.readAsText(f)', false],
  ['Sub-Depot einhängen', 'function flowSubDepotEinhaengen(', 'reader.readAsText(f)', true],
  ['Vereinbarungs-Antwort', 'function _vereinbarungAntwortDialog(', 'await datei.files[0].text()', false],
  ['KDL-Tabelle', 'function _kdlSelbstLadenDialog(', 'await f.arrayBuffer()', false],
  ['Wiederherstellungs-Code', 'async function codeOverlayOeffnen(', 'await datei.text()', true],
]) {
  test(`[Einlesen·Weg·${weg}] die Größe wird vor dem Lesen gemessen, an der Grenze ${depotDatei ? 'der Sicherung' : 'des Eingangs'}`, () => {
    const r = rumpf(kopf);
    const lesestelle = r.indexOf(lesen);
    assert.ok(lesestelle >= 0, weg + ': Lesestelle ' + lesen);
    const vor = r.slice(0, lesestelle);
    const m = vor.match(/eingangDateiZuGross\(([^)]*)\)/g) || [];
    assert.ok(m.length > 0, weg + ': keine Größenprüfung vor ' + lesen);
    assert.ok(m.some((x) => /,\s*true\)$/.test(x) === depotDatei), weg + ': die Grenze passt zum Weg (' + m.join(' ') + ')');
    assert.ok(/importDateiZuGross/.test(vor), weg + ': die Meldung „zu groß“ steht da');
  });
}


/* BEFUND HOCH LESE-APP-WEIST-GROSSES-DEPOT-AB (30.11.2026, Gegenlesung Klassenschutz): die Lese-App wies eine Depot-Datei über
   320 MB ab, der Kern öffnet bis zur Sicherungsgrenze (2 × MAPPE_GESAMT_HARTE_GRENZE_BYTES). Ein Depot dazwischen ging beim Inhaber
   auf, bei Angehörigen nicht. Verlangt: was der Kern öffnet, öffnet die Lese-App, an der Grenze und knapp darunter; ihre Grenzen
   kommen aus derselben Quelle wie die des Kerns (erzeugte Region, keine zweite Zahl von Hand).
   Rot-Beweis: auf dem Stand vor dem Fix (Lese-App vergleicht mit 320 MB von Hand) ist der Fall „an der Grenze“ rot. */
const { ladeLesen } = require('./load-lesen.js');
function leseAppWaehlt(size) {
  let gelesen = 0;
  const L = ladeLesen({ FileReader: class { readAsArrayBuffer() { gelesen++; } } });
  const fehler = [];
  L.sandbox.renderFehler = (t) => fehler.push(t);
  L.sandbox.onDateiGewaehlt({ target: { files: [{ size, name: 'depot.vivodepot' }] } });
  return { gelesen, fehler };
}
test('[Einlesen·Lese-App·Depot-Grenze] was der Kern öffnet, öffnet auch die Lese-App, an der Grenze und knapp darunter', () => {
  const { V } = ladeKern();
  const grenze = V.MAPPE_GESAMT_HARTE_GRENZE_BYTES * 2;
  assert.equal(V.sicherungDateiZuGross({ size: grenze }), false, 'der Kern öffnet eine Depot-Datei an der Grenze');
  assert.equal(V.sicherungDateiZuGross({ size: grenze + 1 }), true);
  for (const size of [grenze, grenze - 1]) {
    const r = leseAppWaehlt(size);
    assert.deepEqual(r.fehler, [], size + ' Bytes: keine Abweisung');
    assert.equal(r.gelesen, 1, size + ' Bytes: die Lese-App liest die Datei');
  }
  const riesig = leseAppWaehlt(4 * 1024 * 1024 * 1024);
  assert.equal(riesig.gelesen, 0, 'eine riesige Datei liest auch die Lese-App nicht');
  assert.equal(riesig.fehler.length, 1);
});
test('[Einlesen·Lese-App·Depot-Grenze·Quelle] die Grenzen der Lese-App stehen in der erzeugten Region, nicht von Hand', () => {
  const lese = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const a = lese.indexOf('/* LESE-GRENZEN:BEGIN'), e = lese.indexOf('/* LESE-GRENZEN:END */');
  assert.ok(a >= 0 && e > a, 'die Region steht da');
  assert.match(lese.slice(a, e), /const SICHERUNG_DATEI_MAX_BYTES = \d+;/, 'die Sicherungsgrenze des Kerns, als Zahl eingesetzt');
  const ausserhalb = lese.slice(0, a) + lese.slice(e);
  assert.doesNotMatch(ausserhalb, /const SICHERUNG_DATEI_MAX_BYTES\b/, 'keine zweite Definition');
  const { V } = ladeKern();
  const zahl = Number(/const SICHERUNG_DATEI_MAX_BYTES = (\d+);/.exec(lese.slice(a, e))[1]);
  assert.equal(zahl, V.SICHERUNG_DATEI_MAX_BYTES, 'dieselbe Zahl wie im Kern');
  assert.equal(V.SICHERUNG_DATEI_MAX_BYTES, V.MAPPE_GESAMT_HARTE_GRENZE_BYTES * 2);
  assert.match(KERN, /return datei\.size > SICHERUNG_DATEI_MAX_BYTES;/, 'der Kern misst an derselben Konstante');
});
