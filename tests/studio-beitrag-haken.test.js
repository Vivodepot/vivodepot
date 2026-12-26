'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════
   Haken beim Einreichen — Übersetzungen und Bearbeitungen von Vivodepot-Vorlagen (Entscheid 07.12.2026)
   ───────────────────────────────────────────────────────────────────────────────────────────
   Was diese Datei hält:
   (1) welcher Haken gilt, folgt aus den Kennungen: `strings:*` und `hilfe:*` sind Oberfläche (EUPL-1.2, wie in LICENSING.md),
       jede andere Kennung ist Vorlagentext (Nutzungsrecht); beides zugleich ergibt beide Haken;
   (2) ohne alle nötigen Haken gibt es keine Lizenzangaben und keine Hülle;
   (3) die Hülle hält je Haken Lizenz, Datum und Kennung, Stand und SHA-256 des Wortlauts aller Sprachen fest; der Hash ist der
       des Wortlauts im Studio-Textsatz, und dieser Wortlaut ist der freigegebene;
   (4) ohne Haken zur Nennung kein Name, eine E-Mail-Adresse nie, kein Feld `kontakt`;
   (5) EINE Komponente für beide Wege: die Übersetzungsmaske und die Einreichung der Einrichtungen; dort erscheint der Haken nur,
       wenn Vorlagentext von Vivodepot in der Einreichung steht, heute nie, und der Knopf bleibt ohne ihn gesperrt;
   (6) der Wortlaut steht nur im Studio-Textsatz, nicht im Markup oder Skript.
   ROT-BEWEIS: je Prüfung ein veränderter Fall.
   ═══════════════════════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');
const { texteJeSprache } = require('./studio-lesefassung.js');

const REPO = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
const gen = () => ladeGenerator().V;
const j = (x) => JSON.parse(JSON.stringify(x));

/* ── (1) Welcher Haken ─────────────────────────────────────────────────────────────────────── */
test('[Haken·Arten] Oberfläche ergibt EUPL, Vorlagentext das Nutzungsrecht, beides zugleich beide Haken, nichts keinen', () => {
  const V = gen();
  assert.deepEqual(j(V.beitragHakenArten(['strings:a.text', 'hilfe:b.text'])), ['eupl']);
  assert.deepEqual(j(V.beitragHakenArten(['pro-finanzen-verbindlichkeiten.label', 'mobility.label'])), ['nutzungsrecht']);
  assert.deepEqual(j(V.beitragHakenArten(['strings:a.text', 'mobility.label'])), ['eupl', 'nutzungsrecht']);
  assert.deepEqual(j(V.beitragHakenArten([])), []);
});
test('[Haken·Arten·Rot-Beweis] ein Vorlagentext, der nur mit „strings“ beginnt, ist keine Oberfläche', () => {
  const V = gen();
  assert.deepEqual(j(V.beitragHakenArten(['stringsX:a.text'])), ['nutzungsrecht']);
  assert.deepEqual(j(V.beitragHakenArten(['hilfeseite.label'])), ['nutzungsrecht']);
});

/* ── (2) Ohne Haken nichts ─────────────────────────────────────────────────────────────────── */
test('[Haken·Ohne] ohne alle nötigen Haken keine Lizenzangaben und keine Hülle; mit ihnen beides', async () => {
  const V = gen();
  const arten = ['eupl', 'nutzungsrecht'];
  assert.equal(await V.beitragLizenzAngaben(arten, {}, '2026-12-07'), null);
  assert.equal(await V.beitragLizenzAngaben(arten, { eupl: true }, '2026-12-07'), null, 'ein fehlender Haken sperrt');
  assert.equal(V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen: null, nennung: {}, inhalt: {} }), null);
  const l = await V.beitragLizenzAngaben(arten, { eupl: true, nutzungsrecht: true }, '2026-12-07');
  assert.deepEqual(j(l.map((x) => x.spdx)), ['EUPL-1.2', 'LicenseRef-Vivodepot-Vorlagen']);
  assert.ok(V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen: l, nennung: {}, inhalt: {} }));
});

/* ── (3) Was die Hülle festhält, und der Wortlaut ──────────────────────────────────────────── */
const FREIGEGEBEN = {
  nutzungsrecht: {
    de: 'Mit dem Einreichen räume ich der Vivodepot GmbH an dieser Übersetzung oder Bearbeitung ein einfaches, unbefristetes, unwiderrufliches, räumlich unbeschränktes und übertragbares Nutzungsrecht für alle bekannten Nutzungsarten ein, auch zum Weiterlizenzieren. Ich versichere, dass ich dazu berechtigt bin.',
    en: 'By submitting, I grant Vivodepot GmbH a non-exclusive, perpetual, irrevocable, transferable right of use in this translation or adaptation for all known types of use, without territorial limitation, including the right to sublicense. I confirm that I am entitled to do so.',
  },
  eupl: {
    de: 'Mit dem Einreichen stelle ich diese Übersetzung der Oberflächentexte unter die EUPL-1.2. Ich versichere, dass ich dazu berechtigt bin.',
    en: 'By submitting, I release this translation of the interface texts under the EUPL-1.2. I confirm that I am entitled to do so.',
  },
};
const sha = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
test('[Haken·Wortlaut] der angezeigte Wortlaut ist der freigegebene, de und en, und der Hash in der Hülle ist seiner', async () => {
  const V = gen();
  for (const art of ['nutzungsrecht', 'eupl']) {
    const w = j(V.beitragHakenWortlaut(art));
    assert.deepEqual(w, [['de', FREIGEGEBEN[art].de], ['en', FREIGEGEBEN[art].en]], art);
    const [l] = await V.beitragLizenzAngaben([art], { [art]: true }, '2026-12-07');
    assert.equal(l.wortlaut.sha256, sha(w), art);
    assert.equal(l.zugestimmt, true);
    assert.equal(l.datum, '2026-12-07');
    assert.match(l.wortlaut.kennung, /^BH-[A-Z]+-[0-9]+$/);
  }
});
test('[Haken·Wortlaut·Rot-Beweis] ein geändertes Wort im Wortlaut gibt einen anderen Hash', () => {
  const w = [['de', FREIGEGEBEN.nutzungsrecht.de], ['en', FREIGEGEBEN.nutzungsrecht.en]];
  const anders = [['de', FREIGEGEBEN.nutzungsrecht.de.replace('unwiderrufliches', 'widerrufliches')], w[1]];
  assert.notEqual(sha(anders), sha(w));
});

/* ── (4) Nennung, Name, keine Adresse ──────────────────────────────────────────────────────── */
test('[Haken·Nennung] ohne Haken kein Name; mit Haken der Name; eine E-Mail-Adresse kommt nie hinein, ein Feld kontakt gibt es nicht', async () => {
  const V = gen();
  const lizenzen = await V.beitragLizenzAngaben(['eupl'], { eupl: true }, '2026-12-07');
  const ohne = V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen, nennung: { zugestimmt: false, name: 'Ana' }, inhalt: {} });
  assert.deepEqual(j(ohne.nennung), { zugestimmt: false });
  const mit = V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen, nennung: { zugestimmt: true, name: ' Ana Beridze ' }, inhalt: {} });
  assert.deepEqual(j(mit.nennung), { zugestimmt: true, datum: '2026-12-07', name: 'Ana Beridze' });
  const adresse = V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen, nennung: { zugestimmt: true, name: 'ana@example.org' }, inhalt: {} });
  assert.equal(JSON.stringify(adresse).indexOf('ana@example.org'), -1, 'keine Adresse in der Hülle');
  assert.doesNotMatch(JSON.stringify(adresse.nennung), /@/, 'kein @ in der Nennung');
  for (const h of [ohne, mit, adresse]) assert.ok(!('kontakt' in h), 'kein Feld kontakt');
  assert.equal(mit.format, V.BEITRAG_FORMAT);
  assert.equal(mit.beitragArt, 'sprache');
});
test('[Haken·Nennung·Rot-Beweis] ein Name mit @ ist kein gültiger Name, ein leerer auch nicht', () => {
  const V = gen();
  assert.equal(V.beitragNameGueltig('ana@example.org'), false);
  assert.equal(V.beitragNameGueltig('   '), false);
  assert.equal(V.beitragNameGueltig('Ana'), true);
});

/* ── (5) Eine Komponente, zwei Wege ────────────────────────────────────────────────────────── */
function funktion(html, name) {
  const a = html.search(new RegExp('\\n(?:async )?function ' + name + '\\('));
  assert.ok(a > 0, name + ' fehlt');
  return html.slice(a, html.indexOf('\n}\n', a));
}
function wegeBefunde(html) {
  const raus = [];
  if (!/beitragHakenRendern\(/.test(funktion(html, 'uebersetzungBeitragRendern'))) raus.push('Übersetzungsmaske ohne die Haken-Komponente');
  const pr = funktion(html, 'renderefPruefung');
  if (!/beitragHakenRendern\(/.test(pr)) raus.push('Einreichung ohne die Haken-Komponente');
  if (!/\$\('pr-submit'\)\.disabled = [^\n]*beitragHakenErfuellt\(/.test(pr)) raus.push('Einreichen ohne Haken nicht gesperrt');
  if (!/beitragHakenErfuellt\(/.test(funktion(html, 'submissionErzeugen'))) raus.push('submissionErzeugen prüft den Haken nicht');
  if (!/beitragLizenzAngaben\(/.test(funktion(html, 'uebersetzungBeitragEinreichen'))) raus.push('Beitrag ohne Lizenzangaben');
  if ((html.match(/type: 'checkbox', id: box\.id/g) || []).length !== 1) raus.push('Haken-Kästchen nicht an genau einer Stelle gebaut');
  return raus;
}
test('[Haken·Wege] eine Komponente für Übersetzung und Einreichung; ohne Haken bleibt Einreichen gesperrt', () => {
  assert.deepEqual(wegeBefunde(HTML), []);
});
test('[Haken·Wege·Rot-Beweis] eine Einreichung ohne Haken-Bedingung und eine zweite Kopie der Kästchen fallen auf', () => {
  const ohneBedingung = HTML.replace(" || !beitragHakenErfuellt(prArten, STATE.einreichungHaken);", ';');
  assert.notEqual(ohneBedingung, HTML);
  assert.deepEqual(wegeBefunde(ohneBedingung), ['Einreichen ohne Haken nicht gesperrt']);
  const kopie = HTML.replace('function uebersetzungBeitragEinreichen(', "function zweiteKopie() { el('input', { type: 'checkbox', id: box.id }); }\nasync function uebersetzungBeitragEinreichen(");
  assert.deepEqual(wegeBefunde(kopie), ['Haken-Kästchen nicht an genau einer Stelle gebaut']);
});
test('[Haken·Einreichung] heute steht kein Vorlagentext von Vivodepot in einer Einreichung, also kein Haken; kommt einer, gilt das Nutzungsrecht', () => {
  const V = gen();
  assert.deepEqual(j(V.beitragHakenArten(V.einreichungVorlagenKennungen({}))), []);
  assert.deepEqual(j(V.beitragHakenArten(V.einreichungVorlagenKennungen({ vorlagenKennungen: ['pro-vertretung-vollmachten.label'] }))), ['nutzungsrecht']);
  assert.deepEqual(j(V.einreichungVorlagenKennungen({ vorlagenKennungen: ['strings:a.text'] })), [], 'Oberfläche ist kein Vorlagentext');
  // kein Weg des Studios setzt die Kennungen heute
  assert.equal((HTML.match(/vorlagenKennungen\s*=/g) || []).length, 0);
});

/* ── (6) Markup und Wortlaut an der Quelle ─────────────────────────────────────────────────── */
test('[Haken·Quelle] die Stufe steht in der Maske; der Wortlaut der Haken steht nur im Studio-Textsatz, de und en', () => {
  for (const id of ['tu-beitrag', 'tu-haken', 'tu-nennung', 'tu-name', 'tu-kontakt-hinweis', 'tu-beitrag-knopf', 'tu-beitrag-voraussetzung', 'pr-haken']) {
    assert.match(HTML, new RegExp('id="' + id + '"'), id);
  }
  assert.match(HTML, /<button type="button" id="tu-beitrag-knopf" disabled/);
  const texte = texteJeSprache();
  for (const art of ['nutzungsrecht', 'eupl']) for (const s of ['de', 'en']) {
    const key = art === 'eupl' ? 'studio:beitragHakenEupl.text' : 'studio:beitragHakenNutzungsrecht.text';
    assert.equal(texte[s][key].replace('{lizenz}', 'EUPL-1.2'), FREIGEGEBEN[art][s], art + ' ' + s);
  }
  // Seit 19.12.2026 steht keine Region STUDIO-TEXTSATZ mehr im Studio: der Wortlaut steht nur in den Modulen.
  assert.equal(HTML.indexOf('STUDIO-TEXTSATZ:BEGIN'), -1, 'keine Region STUDIO-TEXTSATZ im Studio');
  assert.equal(HTML.indexOf('Nutzungsrecht für alle bekannten Nutzungsarten'), -1);
  assert.equal(HTML.indexOf('right of use in this translation'), -1);
});

/* ── (6) ORCID-Kennung bei der Nennung ─────────────────────────────────────────────────────── */
test('[Haken·ORCID] eine gültige ORCID-Kennung kommt mit Nennung in die Hülle, ohne Nennung nie', async () => {
  const V = gen();
  const lizenzen = await V.beitragLizenzAngaben(['eupl'], { eupl: true }, '2026-12-07');
  const mit = V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen, nennung: { zugestimmt: true, name: 'Ana', orcid: ' 0000-0002-1825-0097 ' }, inhalt: {} });
  assert.deepEqual(j(mit.nennung), { zugestimmt: true, datum: '2026-12-07', name: 'Ana', orcid: '0000-0002-1825-0097' });
  const ohne = V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen, nennung: { zugestimmt: false, name: 'Ana', orcid: '0000-0002-1825-0097' }, inhalt: {} });
  assert.deepEqual(j(ohne.nennung), { zugestimmt: false });
  assert.ok(V.checkedIdValid('orcid', '0000-0001-5109-3700'));
  assert.ok(V.checkedIdValid('orcid', '0000-0002-1694-233X'), 'Prüfziffer X');
});
test('[Haken·ORCID·Rot-Beweis] falsche Prüfziffer, falsche Form und Adresse sind keine ORCID-Kennung und kommen nicht in die Hülle', async () => {
  const V = gen();
  for (const o of ['0000-0002-1825-0098', '0000000218250097', '0000-0002-1825-009', 'ana@example.org', '']) assert.equal(V.checkedIdValid('orcid', o), false, o);
  const lizenzen = await V.beitragLizenzAngaben(['eupl'], { eupl: true }, '2026-12-07');
  const h = V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen, nennung: { zugestimmt: true, name: 'Ana', orcid: '0000-0002-1825-0098' }, inhalt: {} });
  assert.ok(!('orcid' in h.nennung));
});
/* Which identifiers a contributor may state comes from the register (23.12.2026): the source names none. Red: without the register no field, no line, no
   identifier in the envelope; with another kind that kind appears everywhere. */
test('[Haken·Kennungen·Modul] the kinds of identifiers come only from the register', () => {
  assert.doesNotMatch(HTML, /orcid/i, 'the source of the studio names no kind');
  const V = gen(), own = '0000-0002-1825-0097';
  assert.equal(V.checkedIdValid('toString', own), false, 'an inherited name is no kind');
  assert.equal(V.checkedIdValid('isni', own), false, 'a kind that the register does not know');
  const h = V.beitragHuelle({ art: 'sprache', datum: '2026-12-07', lizenzen: [{}], nennung: { zugestimmt: true, name: 'Ana', orcid: own, isni: own }, inhalt: {} });
  assert.deepEqual(Object.keys(h.nennung), ['zugestimmt', 'datum', 'name', 'orcid']);
});
test('[Haken·Nennungszeile] Name ohne ORCID, Name mit ORCID; der Filter entfernt nur die leere ORCID-Stelle', () => {
  const V = gen();
  assert.equal(V.beitragNennungZeile({ zugestimmt: true, name: 'Ana Beispiel' }), 'Ana Beispiel');
  assert.equal(V.beitragNennungZeile({ zugestimmt: true, name: 'Ana Beispiel', orcid: '0000-0002-1825-0097' }), 'Ana Beispiel · ORCID 0000-0002-1825-0097');
  assert.equal(V.beitragNennungZeile({ zugestimmt: true }), '–');
  assert.match(HTML, /function beitragNennungZeile\(nennung\) \{[\s\S]{0,200}?\.filter\(\(t\) => t !== ''\)/);
  assert.match(HTML, /huelle\.nennung\.zugestimmt \? beitragNennungZeile\(huelle\.nennung\)/);
});
test('[Haken·Texte] Prüf-Hinweis entfällt; Nennung nennt die Vivodepot GmbH und die Orte; Absenderadresse mit „ausschließlich“, de und en', () => {
  const de = JSON.stringify(JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-de-studio-modul.json'), 'utf8')));
  const en = JSON.stringify(JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-en-studio-modul.json'), 'utf8')));
  for (const t of [de, en, HTML]) assert.equal(t.indexOf('beitragHinweisPruefung'), -1);
  assert.match(de, /Ich willige ein, dass die Vivodepot GmbH meinen Namen/);
  assert.match(de, /in der Sprachdatei\. Widerruf/);
  assert.match(de, /Absenderadresse: ausschließlich für/);
  assert.match(en, /I consent to Vivodepot GmbH publishing my name/);
  assert.match(en, /Sender address: exclusively for/);
  assert.doesNotMatch(de + en, /wird nicht veröffentlicht|It is not published|nutzen wir nur/);
});
