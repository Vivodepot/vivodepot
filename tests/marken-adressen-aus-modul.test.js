'use strict';
/* Die Adressen der Marke kommen aus dem Marken-Modul, nicht aus dem Kern (13.12.2026, Kern ohne Inhalte).
   Das gebackene Produkt trägt Vivodepots Marke (tools/marken/vivodepot-marke.json) und damit alle Wege wie vorher. Das nackte
   Gerüst trägt keine Adresse: dann fehlen die Wege, ohne Wurf. Ein White-Label-Modul bringt seine eigenen Adressen. Unbekannte
   Namen, http und der Herkunftsort (datenschutz) werden verworfen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const MARKE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'marken', 'vivodepot-marke.json'), 'utf8'));
const ABLAGE_LINK = 'https://share.vivodepot.de/holen.php?t=' + 'a'.repeat(48);

test('[Marke·Modul] das gebackene Produkt: jede Adresse wie im Marken-Modul, die Wege stehen', () => {
  const { V } = ladeKern();
  assert.deepEqual([...V.MARKEN_ADRESS_NAMEN].sort(), Object.keys(MARKE.adressen).sort(), 'die Namensliste des Kerns ist genau die des Moduls');
  for (const n of V.MARKEN_ADRESS_NAMEN) assert.equal(V._markeAdresse(n), MARKE.adressen[n], n);
  assert.equal(V._markeAktualisierungen(), MARKE.aktualisierungen);
  assert.equal(V.shlLinkMitAbholseite('shlink:/abc'), MARKE.adressen.shlAbholen + '#shlink:/abc');
  assert.equal(V.shlEinmaligZusage(ABLAGE_LINK), 'ja');
});

test('[Marke·Modul] das nackte Gerüst: keine Adresse, kein Weg, kein Wurf', async () => {
  const { V } = ladeKern({ blank: true });
  for (const n of V.MARKEN_ADRESS_NAMEN) assert.equal(V._markeAdresse(n), null, n);
  assert.equal(V._markeAktualisierungen(), null);
  assert.equal(V.shlLinkMitAbholseite('shlink:/abc'), 'shlink:/abc', 'ohne Abholseite bleibt der blanke Link');
  assert.equal(V.shlEinmaligZusage(ABLAGE_LINK), 'nein');
  assert.equal(V.podEingerichtet(), false);
  await assert.rejects(V.podAblegen('link', 'eyJ.x.y', { oeffnen: () => { throw new Error('geoeffnet'); } }), /pod-ohne-bruecke/);
  await assert.rejects(V.shlHolen({ url: ABLAGE_LINK, flag: '' }, { oeffnen: () => { throw new Error('geoeffnet'); } }), /shl-ohne-abholseite/);
});

test('[Marke·Modul] ein White-Label-Modul bringt seine eigenen Adressen', () => {
  const eigene = {
    modulTyp: 'branding', moduleVersion: 1, herkunft: 'partner', name: 'Stadtbank', domain: 'stadtbank.example',
    aktualisierungen: 'https://stadtbank.example/app',
    adressen: { shlAblage: 'https://ablage.stadtbank.example/', shlAbholen: 'https://ablage.stadtbank.example/empfangen.html' },
  };
  const { V } = ladeKern({ brandingProdukt: eigene });
  assert.equal(V._markeAdresse('shlAblage'), 'https://ablage.stadtbank.example/');
  assert.equal(V._markeAdresse('shlAbholen'), 'https://ablage.stadtbank.example/empfangen.html');
  assert.equal(V._markeAdresse('podBruecke'), null, 'was das Modul nicht bringt, gibt es nicht — kein Rückfall auf Vivodepot');
  assert.equal(V._markeAktualisierungen(), 'https://stadtbank.example/app');
});

test('[Marke·Modul] unbekannte Namen, http und der Herkunftsort verwerfen das ganze Feld adressen', () => {
  const { V } = ladeKern();
  const gut = { podBruecke: 'https://pod.example/bruecke.html', shlAblage: 'https://ablage.example/' };
  assert.deepEqual(V.brandingModulPruefen({ moduleVersion: 1, name: 'X', adressen: gut }).branding.adressen, gut, 'Gegenprobe: gültige Wege kommen an');
  for (const schlecht of [{ shlAblage: 'http://ablage.example/' }, { datenschutz: 'https://x.example/datenschutz.html' },
    { irgendwas: 'https://x.example/' }, { podBruecke: 42 }, 'https://x.example/', ['https://x.example/']]) {
    const adressen = (typeof schlecht === 'object' && !Array.isArray(schlecht)) ? Object.assign({}, gut, schlecht) : schlecht;
    const r = V.brandingModulPruefen({ moduleVersion: 1, name: 'X', adressen });
    assert.equal(r.gueltig, true, JSON.stringify(schlecht));
    assert.equal(r.branding.adressen, null, JSON.stringify(schlecht) + ' verwirft das ganze Feld');
    assert.deepEqual(r.verworfene.filter((v) => v.schluessel.startsWith('adressen')), [{ schluessel: 'adressen', grund: 'ungueltige-adressen' }]);
  }
  assert.equal(V._markeAdresse('datenschutz'), null);
});

test('[Marke·Modul·Rot-Beweis] ein Kern mit fester Adresse statt des Modulwegs fiele auf', () => {
  const roh = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = "function _shlAbholUrl() { return _markeAdresse('shlAbholen'); }";
  assert.equal(roh.split(stelle).length, 2, 'der Modulweg steht genau einmal');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'marke-modul-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, roh.replace(stelle, "function _shlAbholUrl() { return 'https://share.vivodepot.de/empfangen.html'; }"));
    const { V } = ladeKern({ htmlPfad: kopie });
    assert.equal(V.shlLinkMitAbholseite('shlink:/abc'), 'https://share.vivodepot.de/empfangen.html#shlink:/abc',
      'ROT: das nackte Gerüst hätte wieder eine Vivodepot-Adresse');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Marke·Modul·White-Label] geprüfter Name ohne oder mit ungültiger Adresse: kein Weg, kein Rückfall auf Vivodepot', async () => {
  for (const adressen of [undefined, { podBruecke: 'http://pod.stadtbank.example/bruecke.html' }]) {
    const modul = { modulTyp: 'branding', moduleVersion: 1, herkunft: 'partner', name: 'Stadtbank', domain: 'stadtbank.example' };
    if (adressen) modul.adressen = adressen;
    const { V } = ladeKern({ brandingProdukt: modul });
    assert.equal(V._markeName(), 'Stadtbank', 'Testvoraussetzung: die Partnermarke gilt');
    for (const n of V.MARKEN_ADRESS_NAMEN) assert.equal(V._markeAdresse(n), null, n + ' (' + JSON.stringify(adressen) + ')');
    assert.equal(V.podEingerichtet(), false);
    await assert.rejects(V.podAblegen('link', 'eyJ.x.y', { oeffnen: () => { throw new Error('geoeffnet'); } }), /pod-ohne-bruecke/);
  }
});

test('[Marke·Modul·Depot·Herkunft] ein Markenbündel mit gültigem Namen, aber ohne geprüfte Herkunft, lenkt keinen Weg um', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('marke-herkunft-pw-2026');
  const d = V.getData();
  d.brandingModule = [{ modulTyp: 'branding', moduleVersion: 1, name: 'Eingeschleust', domain: 'eingeschleust.example',
    adressen: { podBruecke: 'https://pod.eingeschleust.example/bruecke.html', shlAbholen: 'https://x.eingeschleust.example/empfangen.html' } }];
  V.setData(d);
  assert.equal(V._markeName(), 'Eingeschleust', 'Positivkontrolle: das Bündel gilt in der Anzeige');
  assert.equal(V._markeAdresse('podBruecke'), MARKE.adressen.podBruecke, 'die Pod-Brücke bleibt die eingebackene');
  assert.equal(V._markeAdresse('shlAbholen'), MARKE.adressen.shlAbholen, 'die Abholseite bleibt die eingebackene');
});

test('[Marke·Modul·Depot] ein Markenbündel mit ungeprüftem Namen bringt seine Adresse nicht zur Wirkung', () => {
  const { V } = ladeKern();
  V.setData({ brandingModule: [{ modulTyp: 'branding', moduleVersion: 1, name: '<b>Fremd</b>', adressen: { podBruecke: 'https://pod.fremd.example/bruecke.html' } }] });
  assert.notEqual(V._markeAdresse('podBruecke'), 'https://pod.fremd.example/bruecke.html');
  assert.equal(V._markeAdresse('podBruecke'), MARKE.adressen.podBruecke, 'es gilt die eingebackene Marke');
});

test('[Marke·Modul·Datei] die Marken-Datei besteht die Modulprüfung des Kerns ohne einen verworfenen Wert', () => {
  // Im gebackenen Produkt: dort liegt die Schriftdatei, die das Feld schriftart verlangt (im nackten Gerüst fehlt sie).
  const { V } = ladeKern();
  const r = V.brandingModulPruefen(MARKE);
  assert.equal(r.gueltig, true, r.grund);
  assert.deepEqual(r.verworfene, [], 'kein Wert der Marken-Datei wird verworfen');
  assert.deepEqual(r.branding.adressen, MARKE.adressen);
  assert.equal(r.branding.aktualisierungen, MARKE.aktualisierungen);
  const falsch = Object.assign({}, MARKE, { adressen: Object.assign({}, MARKE.adressen, { shlAbholen: 'http://share.vivodepot.de/empfangen.html' }) });
  assert.equal(V.brandingModulPruefen(falsch).verworfene.length, 1, 'Rot-Beweis: ein falscher Wert fällt schon hier auf');
});
