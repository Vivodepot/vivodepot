'use strict';
/* Hilfe-Wortlaut nach der Freigabe vom 16.12.2026 (Stellen a bis k): die freigegebenen Sätze stehen in den Textsätzen, die alten
   nicht mehr, und der Status einer Erweiterung heißt in der Anwendung und in der Hilfe gleich („digital unterschrieben,
   Herausgeber nicht anerkannt“). Die Hilfe entsteht aus den Textsätzen; der Export für die Website wird daraus erzeugt.
   Die abgeleiteten Sprachmodule tragen dieselben Sätze, weil sie byte-gleich aus diesen entstehen (eigene Probe).
   Rot-Beweis: auf dem Stand vor dem Wagen sind [Hilfe·Freigabe·Neu], [Hilfe·Freigabe·Alt], [Hilfe·Freigabe·Status] und
   [Hilfe·Freigabe·Link senden] rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const WURZEL = path.join(__dirname, '..');
const texte = (datei) => JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', datei), 'utf8')).texte;
const DE = texte('textsatz-de-modul.json');
const EN = texte('textsatz-en-modul.json');
const H = (k) => 'hilfe:' + k;
const STATUS = 'strings:modulPruefstufeUngeprueftZusatz.text';

/* Je Stelle der Schlüssel und ein Stück des freigegebenen Satzes, de und en. */
const NEU = [
  ['a', 'weitergeben-empfaengerin.abschnitt0', 'bekommt die empfangende Person einen Link', 'the recipient then gets a link'],
  ['b1', 'module-templates-echtheit.abschnitt0', 'Prüfen Sie diese Angabe, bevor Sie eine Erweiterung importieren.', 'Check this line before you import an extension.'],
  ['b2', 'was-vivodepot-nicht-sieht.abschnitt0', 'Auch wenn Sie eine Erweiterung importieren oder eine Zusammenstellung erzeugen', 'Also when you import an extension or create a selection'],
  ['c+k', 'weitergeben-empfaengerin.abschnitt1', 'Die empfangende Person muss nichts installieren. Sie öffnet die Zusammenstellung im Browser wie ein PDF. Sie sieht, wann die Angaben zusammengestellt wurden und wer sie zusammengestellt hat.', 'They see when the records were put together and who put them together.'],
  ['d', 'module-templates-echtheit.abschnitt0', 'und {marke} hat die Signatur der Prüfstelle kontrolliert.', 'and {marke} has checked the signature of the review body.'],
  ['d', 'module-templates-echtheit.abschnitt1', 'Für den Inhalt steht ein, wer ihn veröffentlicht hat.', 'Whoever published the content stands behind it.'],
  ['e', 'vorbereitungsauszuege.einleitung', 'was bei Gericht benötigt wird, etwa für Beratungshilfe oder später für den Erbschein Ihrer Erben.', 'for your heirs\' certificate of inheritance (Erbschein)'],
  ['g', 'daten-herausgeben.abschnitt2', 'in Formaten, die andere Systeme importieren', 'in formats that other systems can import'],
  ['i', 'lese-app-empfaengerin.einleitung', 'Wer die Datei erhält, kann sie im Browser öffnen.', 'Whoever receives the file can open it in the browser.'],
  ['j', 'eintragen-dokumente.abschnitt2', 'vermerkt, wer den Nachweis ausgestellt hat.', 'notes who issued the credential.'],
];
/* Sätze, die mit der Freigabe entfallen (je Sprache). */
const ALT_DE = ['Empfängerin', 'etwas einlassen', 'Erweiterung einlassen', 'prüfenden Stelle', 'Stelle nicht anerkannt', 'steht die Stelle ein',
  'Erbscheinantrag', 'in Formen,', 'Empfänger öffnen', 'von wem sie kommen'];
const ALT_EN = ['admitting anything', 'admit an extension', 'reviewing body', 'body not recognised', 'The body that published', 'who they come from',
  'a PDF like any other'];

function fehltNeu(de, en) {
  const f = [];
  for (const [stelle, k, d, e] of NEU) {
    if (!String(de[H(k)] || '').includes(d)) f.push('de ' + stelle + ' ' + k);
    if (!String(en[H(k)] || '').includes(e)) f.push('en ' + stelle + ' ' + k);
  }
  return f;
}
function stehtAlt(de, en) {
  const f = [];
  for (const [k, t] of Object.entries(de)) if (k.startsWith('hilfe:')) for (const a of ALT_DE) if (String(t).includes(a)) f.push('de ' + k + ': ' + a);
  for (const [k, t] of Object.entries(en)) if (k.startsWith('hilfe:')) for (const a of ALT_EN) if (String(t).includes(a)) f.push('en ' + k + ': ' + a);
  return f;
}

test('[Hilfe·Freigabe·Neu] die freigegebenen Sätze stehen in der Hilfe, de und en', () => {
  assert.deepEqual(fehltNeu(DE, EN), []);
});

test('[Hilfe·Freigabe·Alt] die ersetzten Wendungen stehen in keinem Hilfe-Text mehr, de und en', () => {
  assert.deepEqual(stehtAlt(DE, EN), []);
});

test('[Hilfe·Freigabe·Status] der Status heißt in der Anwendung und in der Hilfe gleich', () => {
  assert.equal(DE[STATUS], 'digital unterschrieben, Herausgeber nicht anerkannt');
  assert.equal(EN[STATUS], 'digitally signed, publisher not recognised');
  assert.ok(DE[H('module-templates-echtheit.abschnitt0')].includes('„' + DE[STATUS] + '“'), 'de: die Hilfe nennt den Status der Anwendung');
  assert.ok(EN[H('module-templates-echtheit.abschnitt0')].includes('“' + EN[STATUS] + '”'), 'en: die Hilfe nennt den Status der Anwendung');
});

test('[Hilfe·Freigabe·Link senden] der Satz über Zurückgehaltenes steht bei „Link senden“ nicht mehr (h), das Thema hat zwei Abschnitte', () => {
  const { V } = ladeKern({ blank: true });
  const thema = V.HILFE_THEMEN.find((t) => t.id === 'weitergeben-empfaengerin');
  assert.equal(thema.anzahlAbschnitte, 2);
  for (const t of [DE, EN]) assert.equal(t[H('weitergeben-empfaengerin.abschnitt2')], undefined);
  assert.match(DE[H('sensibel-zurueckhalten-freigeben.abschnitt1')], /zurückgehalten wurde, nie aber den Inhalt/, 'bleibt bei Zurückhalten und Freigeben');
  assert.match(DE[H('lese-app-empfaengerin.abschnitt1')], /zurückgehalten wurde, nie aber den Inhalt/, 'bleibt bei der Lese-App');
});

test('[Hilfe·Freigabe·Gegenprobe] ein alter Satz und ein fehlender neuer werden gefunden', () => {
  const de = { ...DE, [H('lese-app-empfaengerin.einleitung')]: 'Empfänger öffnen die Datei im Browser, ohne Installation.' };
  assert.ok(fehltNeu(de, EN).includes('de i lese-app-empfaengerin.einleitung'));
  assert.ok(stehtAlt(de, EN).some((z) => z.includes('Empfänger öffnen')));
});
