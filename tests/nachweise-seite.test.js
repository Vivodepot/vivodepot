'use strict';
/* ═══════════════════════════════════════════════════════════
   Probe: Nachweise auf der Über-Seite kommen aus dem Nachweis-Register (29.11.2026)
   ───────────────────────────────────────────────────────────
   Das xShare Industry Label Silber (Urkunde vom 20.11.2026) stand in keiner Quelle der Anwendung. Jetzt trägt
   tools/nachweise-register/*.json je Nachweis Kennung, Datum und den Schlüssel seines Satzes; den Wortlaut tragen die
   Sprachmodule (de und en). tools/standards-seite-erzeugen.js schreibt das Inhalts-Modul standards-seite, die Über-Seite zeigt
   den Abschnitt „Nachweise“. Die Probe hält: (a) der Satz steht in der aktiven Sprache auf der Seite, de wie en, im Wortlaut
   der freigegebenen Fassung; (b) kein Bild, kein Logo; (c) ein neuer Register-Eintrag erscheint ohne Änderung am Kern;
   (d) das Register nimmt keinen Wortlaut und kein Bild an. Rot-Beweis: ohne Register-Eintrag fehlt der Abschnitt.
   ═══════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const S = require('../tools/standards-seite-erzeugen.js');

const REPO = path.join(__dirname, '..');
const NACHWEISE = S.nachweiseLesen(REPO);
const DE = 'Am 20. November 2026 hat die Vivodepot GmbH in Málaga das xShare Industry Label in Silber erhalten';
const EN = 'On 20 November 2026 in Málaga, Vivodepot GmbH received the xShare Industry Label at Silver level';

test('[Nachweise·Register] das Silber-Label steht als ein Eintrag im Register, ohne Fehler', () => {
  assert.deepEqual(S.nachweisFehler(NACHWEISE), []);
  assert.deepEqual(NACHWEISE.map((n) => n.id), ['xshare-industry-label-silber-2026']);
  assert.equal(NACHWEISE[0].datum, '2026-11-20');
});

test('[Nachweise·de] der Abschnitt „Nachweise“ zeigt den Satz der Fassung 2, ohne Bild', () => {
  const { V } = ladeKern();
  const html = V._ueberHinweiseAbschnitteHTML();
  assert.ok(html.includes('data-abschnitt="ueber-nachweise"') || html.includes('ueber-nachweise'), 'Abschnitt fehlt');
  const nachweis = V._ueberNachweiseHTML();
  assert.ok(nachweis.includes(DE), nachweis);
  assert.ok(nachweis.includes('Patientenkurzakten, Ergebnisse medizinischer Untersuchungen und Entlassungsberichte.'));
  assert.ok(nachweis.includes('data-nachweis="xshare-industry-label-silber-2026"'));
  assert.doesNotMatch(nachweis, /<img|<svg|data:image/i, 'Logos nur als Text');
  assert.ok(html.indexOf('ueber-nachweise') < html.indexOf('ueber-standards'), 'Nachweise vor Standards und Vereinbarungen');
});

test('[Nachweise·en] im englischen Produkt steht der englische Satz', () => {
  const { V } = ladeKern({ produkt: 'privat-en' });
  const nachweis = V._ueberNachweiseHTML();
  assert.ok(nachweis.includes(EN), nachweis);
  assert.ok(!nachweis.includes(DE));
});

test('[Nachweise·Rot-Beweis] ohne Register-Eintrag fehlt der Abschnitt; ein neuer Eintrag erscheint im Modul', () => {
  const seite = S.seitenEintraege(S.registerLesen(REPO));
  assert.deepEqual(JSON.parse(S.modulErzeugen(seite, [])).eintraege.nachweise, []);
  // Die Tabelle steht im Inhalts-Modul (23.12.2026); geleert wird sie im gebauten Produkt, wie der Bau sie aus einem leeren Register einsetzte.
  const produkt = fs.readFileSync(require('./produkt-html-erzeugen.js').produktHtml('privat-de'), 'utf8');
  const tabelle = '"nachweise":' + JSON.stringify(S.nachweisEintraege(NACHWEISE));
  assert.equal(produkt.split(tabelle).length, 2, 'Vorbedingung: das Produkt trägt die Tabelle genau einmal');
  const p = path.join(require('node:os').tmpdir(), 'vd-nachweise-leer-' + process.pid + '.html');
  fs.writeFileSync(p, produkt.replace(tabelle, '"nachweise":[]'));
  try {
    const { V } = ladeKern({ htmlPfad: p });
    assert.equal(V._ueberNachweiseHTML(), '');
    assert.ok(!V._ueberHinweiseAbschnitteHTML().includes('ueber-nachweise'));
  } finally { fs.rmSync(p, { force: true }); }
  const neu = JSON.parse(S.modulErzeugen(seite, S.nachweisEintraege(NACHWEISE.concat([{ id: 'probe-nachweis', datum: '2027-01-01', text: 'probeText' }]))));
  assert.ok(neu.eintraege.nachweise.some((n) => n.id === 'probe-nachweis'));
});

test('[Nachweise·Register·Klasse] Wortlaut, Bild oder fremde Felder im Register fallen auf', () => {
  assert.ok(S.nachweisFehler([{ id: 'x', datum: '2026-11-20', text: 'a', bild: 'data:image/png;base64,AA' }]).length);
  assert.ok(S.nachweisFehler([{ id: 'x', datum: '20.11.2026', text: 'a' }]).length);
  assert.ok(S.nachweisFehler([{ id: 'x', datum: '2026-11-20', text: 'Ein ganzer Satz.' }]).length);
  assert.ok(S.nachweisFehler([{ id: 'x', datum: '2026-11-20', text: 'a' }, { id: 'x', datum: '2026-11-20', text: 'b' }]).length);
});

test('[Nachweise·Marke] unter einer Partnermarke steht der Abschnitt nicht; der Satz nennt die Label-Inhaberin fest', () => {
  // 30.11.2026: Inhaberin des Labels ist die Vivodepot GmbH, nicht die jeweilige Marke („{marke} GmbH“ wäre unter
  // „Vivodepot Pro“ oder einer fremden Marke falsch). Wie einstAnbieter steht die Anbieterin als Angabe im Sprachmodul.
  for (const datei of ['textsatz-de-modul.json', 'textsatz-en-modul.json']) {
    const satz = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', datei), 'utf8')).texte['strings:nachweisXshareSilber.text'];
    assert.ok(satz.includes('Vivodepot GmbH') && !satz.includes('{marke}'), datei + ': Inhaberin fest, nicht über {marke}');
  }
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.match(kern, /\(eigeneMarke && _ueberNachweiseHTML\(\) \?/, 'der Abschnitt hängt an der eigenen Marke');
});

/* Die Überschrift „Nachweise“ sagt in keiner Sprache „zertifiziert“ (02.12.2026): das Silber-Label ist eine Auszeichnung,
   keine Zertifizierung. Geprüft werden alle Textsatz-Module in tools/, die den Schlüssel tragen, ein neues Sprachmodul eingeschlossen. */
const TITEL = 'strings:ueberNachweiseTitel.text';
const OHNE_ZERTIFIKAT = /certif|zertifi/i;
function titelMitZertifikat(module) {
  return module.filter((m) => typeof m.texte[TITEL] === 'string' && OHNE_ZERTIFIKAT.test(m.texte[TITEL])).map((m) => m.datei + ': ' + m.texte[TITEL]);
}
const TITEL_MODULE = fs.readdirSync(path.join(REPO, 'tools')).filter((n) => /^textsatz-[a-z-]+-modul\.json$/.test(n))
  .map((n) => ({ datei: n, texte: JSON.parse(fs.readFileSync(path.join(REPO, 'tools', n), 'utf8')).texte || {} }));

test('[Nachweise·Titel] die Überschrift des Abschnitts trägt in keiner Sprache certif/zertifi', () => {
  assert.ok(TITEL_MODULE.filter((m) => typeof m.texte[TITEL] === 'string').length >= 2, 'mindestens de und en tragen den Titel');
  assert.deepEqual(titelMitZertifikat(TITEL_MODULE), []);
});

test('[Nachweise·Titel·Rot-Beweis] „Certifications“ und „Zertifizierungen“ fallen auf', () => {
  assert.deepEqual(titelMitZertifikat([{ datei: 'en', texte: { [TITEL]: 'Certifications' } }]), ['en: Certifications']);
  assert.deepEqual(titelMitZertifikat([{ datei: 'de', texte: { [TITEL]: 'Zertifizierungen' } }]), ['de: Zertifizierungen']);
});
