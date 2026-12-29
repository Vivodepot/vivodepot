'use strict';
// SPDX-License-Identifier: EUPL-1.2
/* Der Aussteller startet nackt und mit Rezept (22.12.2026): Texte, Gestaltung, Marke und Nachweis-Kontext kommen aus Modulen, die
   tools/lib/issuer-fertigen.js einsetzt. Eine neue Sprache und eine neue Marke entstehen allein durch ein Modul.
   Die Schlüssel-Funktionen werfen Kennungen; den Satz dazu setzt die Anzeige aus dem Sprachmodul. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../tools/lib/issuer-fertigen.js');
const { ladeIssuer, issuerHtml, REZEPT, ISSUER_PATH } = require('./load-issuer.js');

const KEIN_ORDNER = path.join(__dirname, 'gibt-es-nicht');   // liegt absichtlich nicht da
const QUELLE = fs.readFileSync(ISSUER_PATH, 'utf8');
const MODULE = F.moduleLesen(REZEPT);
const kopie = (w) => JSON.parse(JSON.stringify(w));
const ANBIETER = Object.freeze({
  issuer: 'did:web:beispiel.example', anbieterId: 'institution/beispiel', anbieterName: 'Beispielkasse', anbieterTyp: 'institution/sparkasse-de',
  publicKeyJwk: { kty: 'OKP', crv: 'Ed25519', x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60' },
  issuanceDate: '2026-05-31T12:00:00Z', expirationDate: '2027-11-30T12:00:00Z',
});
const kennungenIn = (text) => new Set([...text.matchAll(/(?:data-(?:t|t-ph|b|tb|tb-aria)="|')((?:issuer|strings):[A-Za-z0-9-]+\.text)["']/g)].map((m) => m[1]));

test('[Aussteller·nackt] die Quelldatei trägt keine Texte, keine Gestaltung und keine Marke; sie startet und stellt nichts aus', () => {
  assert.equal(F.regionLeer(QUELLE), true);
  const { V } = ladeIssuer({ nackt: true });
  assert.equal(V.TEXTSATZ_SPRACHE_EINGEBAUT, null);
  assert.equal(V.T('issuer:markeVcIssuer.text'), 'issuer:markeVcIssuer.text', 'ohne Modul steht die Kennung da');
  assert.throws(() => V.baueProviderVC(ANBIETER), /nachweisKontextFehlt|issuer:/, 'ohne Nachweis-Kontext entsteht kein Nachweis');
  assert.throws(() => V.vcDateiForm('a.b.c'), /nachweisKontextFehlt/, 'ohne W3C-Kontext entsteht keine Nachweis-Datei');
});

/* Sätze ab 25 Zeichen, die auch in der Quelldatei stehen (dort wären sie ein eingebauter Rückfall). */
function rueckfaelle(quelle) {
  const ohneKommentar = quelle.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return MODULE.textsaetze.flatMap((m) => Object.entries(m.texte).filter(([, t]) => t.length >= 25 && !/\{/.test(t) && ohneKommentar.includes(t)).map(([k]) => m.sprache + ' ' + k));
}
test('[Aussteller·nackt] kein Text eines Moduls steht zusätzlich in der Quelldatei; Rot-Beweis im selben Lauf', () => {
  assert.deepEqual([...new Set(rueckfaelle(QUELLE).map((z) => z.slice(3)))], []);
  const satz = Object.entries(MODULE.textsaetze[0].texte).find(([k, t]) => t.length >= 25 && !/\{/.test(t))[1];
  assert.ok(rueckfaelle(QUELLE.replace('<div class="wrap">', '<div class="wrap"><p>' + satz + '</p>')).length > rueckfaelle(QUELLE).length);
});

/* Die Sätze stehen hier im Wortlaut: Sie bleiben gleich, auch wenn die Funktion nur noch eine Kennung wirft. */
const IMPORT = Object.freeze([
  ['{ kaputt', 'schluessel-import-json', 'JWK-Datei ist kein gültiges JSON.'],
  ['{"x":"a"}', 'schluessel-import-kty', 'JWK unvollständig: Feld „kty“ fehlt.'],
  ['{"kty":"OKP","crv":"Ed25519","x":"a"}', 'schluessel-import-kein-privater-teil', 'Das ist kein Private-Key (Feld „d“ fehlt). Bitte den Trust-Authority-PRIVATE-Key importieren.'],
  ['etwas anderes', 'schluessel-import-format', 'Unbekanntes Schlüssel-Format. Erwartet: JWK (JSON) oder PEM (PKCS#8).'],
]);
test('[Aussteller·Schlüssel-Import] die Funktion wirft eine Kennung, angezeigt wird der Satz des Sprachmoduls', async () => {
  const { V, document } = ladeIssuer();
  for (const [eingabe, kennung, satz] of IMPORT) {
    await assert.rejects(() => V.importPrivateKeyAusText(eingabe), (e) => e.message === kennung, kennung);
    await V.onKeyDatei({ text: async () => eingabe });
    assert.equal(document.getElementById('keyStatus').textContent, 'Import fehlgeschlagen: ' + satz);
  }
});

test('[Aussteller·Bestandsschlüssel] eine unlesbare Schlüsseldatei erscheint nie in der Meldung, auch kein Stück davon', async () => {
  const { V, document } = ladeIssuer();
  const el = (id) => document.getElementById(id);
  const TEIL = 'ERFUNDEN';   // erfundener Inhalt, kein Schlüssel
  el('keygenZweck').value = 'probe';
  el('keygenPw1').value = el('keygenPw2').value = 'probe-passwort-lang-genug-1';
  const melden = async (inhalt) => { el('bestandsschluesselFile').files = [{ text: async () => inhalt }]; el('keygenStatus').textContent = ''; await V.onBestandsschluesselSchuetzen(); return el('keygenStatus').textContent; };
  for (const inhalt of [TEIL + 'erInhalt0123456789', '{"kty":"OKP","d":' + TEIL + '0123456789}']) {
    // Rot-Beweis: Die Meldung des Browsers trägt das Stück.
    assert.throws(() => JSON.parse(inhalt), (e) => e.message.includes(TEIL), inhalt);
    assert.equal(await melden(inhalt), 'Bestandsschlüssel nicht lesbar: JWK-Datei ist kein gültiges JSON.');
  }
  assert.equal(await melden('{"x":"a"}'), 'Bestandsschlüssel nicht lesbar: JWK unvollständig: Feld „kty“ fehlt.');
  assert.equal(await melden('{"kty":"OKP"}'), 'Bestandsschlüssel nicht lesbar: Das ist kein Private-Key (Feld „d“ fehlt).');
});

/* A key without a text is an error of the core or of the module. A text that nothing uses any more is named, not an error: a change of the core makes no
   module fail, the module drops the text in its own time (U2-ADR-423 no. 6 and 8). */
const textsAgainstKeys = (texts, used) => ({ missing: [...used].filter((k) => !(k in texts)).sort(), left: Object.keys(texts).filter((k) => !used.has(k)).sort() });
test('[Aussteller·Rezept] jede Kennung der Quelldatei hat in jeder Sprache einen Text; ein übriger Text wird genannt', (t) => {
  const benutzt = kennungenIn(QUELLE);
  // Die Stufen der Passwortstärke bildet der Aussteller aus dem Ergebnis der Prüfung.
  for (const m of QUELLE.matchAll(/T\('issuer:([a-z]+)-' \+/g)) for (const k of Object.keys(MODULE.textsaetze[0].texte)) if (k.startsWith('issuer:' + m[1] + '-')) benutzt.add(k);
  for (const m of MODULE.checkMethods) benutzt.add(m.text);   // die Beschriftungen der Prüfmethoden nennt das Rezept
  assert.ok(benutzt.size > 200, 'Vorbedingung: Kennungen gefunden');
  for (const m of MODULE.textsaetze) {
    const { missing, left } = textsAgainstKeys(m.texte, benutzt);
    assert.deepEqual(missing, [], 'Sprache ' + m.sprache);
    if (left.length) t.diagnostic('texts that nothing uses, ' + m.sprache + ': ' + left.join(', '));
    // Red proof: each text that is taken away is missing; one that nothing uses is only named.
    const [first, ...others] = [...benutzt].sort(), fewer = { ...m.texte, 'issuer:nobody.text': '' };
    delete fewer[first];
    assert.ok(others.length && textsAgainstKeys(fewer, benutzt).left.includes('issuer:nobody.text'));
    assert.deepEqual(textsAgainstKeys(fewer, benutzt).missing, [first]);
  }
  const platzhalter = (t) => (t.match(/\{\w+\}/g) || []).sort().join();
  const [ab, ...weitere] = MODULE.textsaetze;
  for (const m of weitere) for (const k of Object.keys(ab.texte)) assert.equal(platzhalter(m.texte[k]), platzhalter(ab.texte[k]), m.sprache + ' ' + k);
});

test('[Aussteller·Rezept] gefertigt: Sprache, Titel, Gestaltung und Marke stehen in der Datei; der Nachweis trägt den Kontext des Rezepts', () => {
  const html = issuerHtml();
  const { V } = ladeIssuer();
  assert.match(html, /<html lang="de" dir="ltr"/);
  assert.ok(html.includes(F.cssBauen(MODULE.erscheinungsbild).trimEnd()));
  assert.equal(F.regionLeer(html), false);
  assert.equal(F.issuerFertigen(html), html, 'ein zweiter Schritt ändert nichts');
  assert.deepEqual(kopie(V.baueProviderVC(ANBIETER)['@context']), ['https://www.w3.org/ns/credentials/v2', MODULE.nachweisKontext]);
});

test('[Aussteller·Zustand] wie der geltende Zustand der Anbieterprüfung dasteht, kommt aus dem Erscheinungsbild; ohne die Angabe wird nicht gefertigt', () => {
  assert.equal(QUELLE.split(F.ZUSTAND_PLATZ).length, 2, 'die Quelle trägt genau einen Platz');
  const regel = (html) => /\[data-ap-zustand="ohne"\] \{ ([^}]*) \}/.exec(html)[1];
  assert.equal(regel(QUELLE), F.ZUSTAND_PLATZ);
  assert.match(QUELLE, /\.ap-zustand \[data-ap-zustand\] \{ display:none; \}/, 'solange der Platz offen ist, sind alle Zustände verborgen');
  assert.equal(regel(issuerHtml()), 'display:inline;');
  for (const z of ['leer', 'teil', 'voll', 'ohne']) assert.ok(QUELLE.includes('.ap-block[data-zustand="' + z + '"] [data-ap-zustand="' + z + '"]'), z);
  const mit = (zustandAnzeige) => F.issuerFertigen(QUELLE, { module: { ...MODULE, erscheinungsbild: { ...MODULE.erscheinungsbild, zustandAnzeige } } });
  assert.equal(regel(mit('inline-block')), 'display:inline-block;');
  for (const falsch of [undefined, '', 'none', 'inline;} body{display:none']) assert.throws(() => mit(falsch), /zustandAnzeige/, 'Rot-Beweis: ' + falsch);
  assert.ok(F.fertigMaengel(issuerHtml().replace('{ display:inline; }', '{ ' + F.ZUSTAND_PLATZ + ' }')).includes('die Anzeige des Zustands der Anbieterprüfung'));
});

test('[Aussteller·Prüfmethoden] welche Methoden die Anbieterprüfung kennt, kommt aus dem Rezept: Auswahl, Prüfung und Ausstellungswerkzeuge; ohne Liste keine Auslieferung', () => {
  const wahl = (html) => [...html.matchAll(/name="(ap\w+Methode)" value="([^"]+)" data-ap="methode"><span data-t="([^"]+)"/g)].map((m) => m.slice(1, 4).join(' '));
  const soll = (liste) => ['apEinzelMethode', 'apStapelMethode'].flatMap((g) => liste.map((m) => [g, m.id, m.text].join(' ')));
  assert.deepEqual(wahl(QUELLE), [], 'die Quelle nennt keine');
  assert.deepEqual(wahl(issuerHtml()), soll(MODULE.checkMethods));
  assert.deepEqual([...require('../tools/lib/anbieterpruefung.js').METHODEN], MODULE.checkMethods.map((m) => m.id));
  const eine = [{ id: 'video-gespraech', text: 'issuer:registerauszug.text' }];
  assert.deepEqual(wahl(F.issuerFertigen(QUELLE, { module: { ...MODULE, checkMethods: eine } })), soll(eine), 'ein anderes Rezept, eine andere Auswahl');
  assert.ok(F.fertigMaengel(F.issuerFertigen(QUELLE, { module: { ...MODULE, checkMethods: null } })).includes('keine Methoden der Anbieterprüfung'));
  for (const falsch of [[], [{ id: 'A B', text: 'issuer:registerauszug.text' }], [{ id: 'a' }], [...eine, ...eine]]) assert.throws(() => F.issuerFertigen(QUELLE, { module: { ...MODULE, checkMethods: falsch } }), /checkMethods/, 'Rot-Beweis');
});

test('[Aussteller·Icons] jeder Weg der Fertigung setzt die Icons der App-Angaben ein; ohne deren Modul meldet die Prüfung den Mangel', () => {
  const icon = /<link rel="apple-touch-icon" href="data:image\/png;base64,/;
  assert.doesNotMatch(QUELLE, icon, 'die Quelldatei ist leer');
  for (const [weg, html] of [['Text', issuerHtml()], ['Datei für den Browser', fs.readFileSync(new URL(require('./load-issuer.js').issuerUrl()), 'utf8')], ['andere Module', F.issuerFertigen(QUELLE, { module: MODULE })]]) assert.match(html, icon, weg);
  const ohne = F.issuerFertigen(QUELLE, { module: MODULE, modulOrdner: KEIN_ORDNER });
  assert.deepEqual(F.fertigMaengel(ohne), ['keine Icons']);
  assert.throws(() => F.issuerFertigen(QUELLE, { module: MODULE, modulOrdner: KEIN_ORDNER, pflicht: true }), /app-angaben: das Modul .+ fehlt/);
});

test('[Aussteller·Titel und Schema-Meldung] der Titel steht leer in der Quelle; „Wert ≠ const“ kommt aus dem Modul der Sprache', () => {
  const titel = (html) => /<title data-t="issuer:markeVcIssuer\.text">([^<]*)<\/title>/.exec(html)[1];
  assert.equal(titel(QUELLE), '');
  assert.notEqual(titel(issuerHtml()), '', 'der Bau setzt ihn ein');
  assert.equal(QUELLE.includes('Wert ≠ const'), false);
  const meldung = (module) => Array.from(ladeIssuer(module ? { module } : undefined).V._validateSchema({ const: 7 }, 8, '$.x', []));
  assert.deepEqual(meldung(), ['$.x: Wert ≠ const 7']);
  const anders = kopie(MODULE.textsaetze); for (const m of anders) m.texte['issuer:wertNichtKonstante.text'] = 'Probe {pfad} {konstante}';
  assert.deepEqual(meldung({ ...MODULE, textsaetze: anders }), ['Probe $.x 7'], 'Rot-Beweis: ein anderer Text im Modul ändert die Meldung');
});

test('[Aussteller·neue Sprache] ein weiteres Textsatz-Modul genügt: ab Werk und angedockt', () => {
  const xx = { modulTyp: 'textsatz', sprache: 'xx', moduleVersion: 1, regeln: { schreibrichtung: 'rtl' }, texte: {} };
  for (const [k, t] of Object.entries(MODULE.textsaetze[0].texte)) xx.texte[k] = 'XX ' + (t.match(/\{\w+\}/g) || []).join(' ') + ' ' + k.length;
  const abWerk = ladeIssuer({ module: { ...MODULE, textsaetze: [xx], beischriftSprache: '' } });
  assert.match(abWerk.html, /<html lang="xx" dir="rtl"/);
  assert.throws(() => F.issuerFertigen(QUELLE, { module: { ...MODULE, textsaetze: [{ ...xx, regeln: { schreibrichtung: 'quer' } }], beischriftSprache: '' } }), /xx: regeln\.schreibrichtung ist weder ltr noch rtl/);
  const gesetzt = {}, wurzel = () => [gesetzt.lang, gesetzt.dir];
  assert.equal(abWerk.V.TEXTSATZ_SPRACHE_EINGEBAUT, 'xx');
  const markup = abWerk.html.slice(abWerk.html.indexOf('<body>'), abWerk.html.indexOf('<script>', abWerk.html.indexOf('<body>')));
  for (const [, k, t] of markup.matchAll(/data-t="([^"]+)"[^>]*>([^<]*)</g)) assert.ok(t.startsWith('XX '), k + ' zeigt die neue Sprache');
  const { fehler } = abWerk.V.validiereAnbieterPublicKey(null);
  assert.ok(fehler.length && fehler.every((f) => f.startsWith('XX ')), 'auch Meldungen aus dem Skript');
  const { V, document } = ladeIssuer();
  document.documentElement.setAttribute = (n, w) => { gesetzt[n] = w; };
  assert.equal(V.textsatzModulAnwenden(xx), 1);
  assert.deepEqual(wurzel(), ['xx', 'rtl'], 'die Schreibrichtung folgt dem Modul');
  assert.equal(V.textsatzModulAnwenden([]), 0);
  assert.deepEqual(wurzel(), ['de', 'ltr'], 'zurück auf die Sprache ab Werk');
  assert.equal(V.textsatzModulAnwenden(xx), 1);
  assert.equal(V.textsatzSpracheAktiv(), 'xx');
  assert.ok(V.T('issuer:trustAuthorityModus.text').startsWith('XX'));
});

test('[Aussteller·neue Marke] ein anderes Marken-Modul und ein anderes Erscheinungsbild genügen', () => {
  const marke = { modulTyp: 'branding', name: 'Beispielmarke', domain: 'marke.example' };
  const erscheinungsbild = kopie(MODULE.erscheinungsbild);
  const token = Object.keys(erscheinungsbild.basis).find((k) => /^#/.test(erscheinungsbild.basis[k]));
  erscheinungsbild.basis[token] = '#123456';
  const { html, V } = ladeIssuer({ module: { ...MODULE, marke, erscheinungsbild } });
  assert.match(html, /<title[^>]*>Beispielmarke · VC-Issuer<\/title>/);
  assert.match(html, /<h1[^>]*>Beispielmarke · VC-Issuer<\/h1>/);
  assert.ok(html.includes(token + ': #123456;'));
  const texte = [...html.slice(html.indexOf('<body>')).matchAll(/data-t="[^"]+"[^>]*>((?:[^<]|<\/?(?:strong|code)>)*)</g)].map((m) => m[1]).join('\n');
  assert.doesNotMatch(texte.replace(/vivodepot\/kern|vivodepot<|vivodepot`|did:web:vivodepot\.de/g, ''), /Vivodepot/, 'kein Text nennt die bisherige Marke');
  assert.match(V.T('issuer:domain.text'), /marke\.example/);
  assert.equal(V.baueProviderVC(ANBIETER)['@context'][1], MODULE.nachweisKontext, 'der Kontext des Nachweises hängt nicht an der Marke');
});

test('[Aussteller·Fertigen] ein unpassendes Modul bricht den Schritt ab; ein Text kann weder Markup noch Skript öffnen', () => {
  const mit = (aenderung) => F.issuerFertigen(QUELLE, { module: { ...MODULE, ...aenderung } });
  assert.throws(() => mit({ textsaetze: [{ modulTyp: 'x' }] }), /textsatz/);
  assert.throws(() => mit({ beischriftSprache: 'zz' }), /zz/);
  assert.throws(() => mit({ marke: { modulTyp: 'branding', name: 'X', domain: 'a b' } }), /branding/);
  assert.throws(() => mit({ erscheinungsbild: { modulTyp: 'erscheinungsbild-issuer', basis: {}, stil: { a: '</style><script>' } } }), /Stilblock/);
  const boese = kopie(MODULE.textsaetze); boese[0].texte['issuer:trustAuthorityModus.text'] = '</script><img src=x>';
  const html = mit({ textsaetze: boese });
  assert.equal(html.includes('<img src=x>'), false);
  assert.throws(() => F.issuerFertigen(QUELLE, { modulOrdner: KEIN_ORDNER, pflicht: true }), /kein Rezept/);
});

/* Beide Angaben stehen im signierten Nachweis und lassen sich danach nicht berichtigen. */
test('[Aussteller·Nachweis-Kontext] nur eine eigene https-Adresse; Zahl, Leerzeichen, Wort und die W3C-Adresse brechen das Fertigen ab', () => {
  const mit = (nachweisKontext) => F.issuerFertigen(QUELLE, { module: { ...MODULE, nachweisKontext } });
  const W3C = 'https://www.w3.org/ns/credentials/v2';
  for (const k of [7, ' ', 'kein-link', W3C, W3C + '/', 'http://marke.example/v1', 'https://', 'https://marke.example/a b', ' https://marke.example/v1', null, 0, false, ['https://marke.example/v1']]) {
    assert.throws(() => mit(k), /nachweisKontext ist eine https-Adresse/, JSON.stringify(k));
  }
  const gut = 'https://marke.example/credentials/v1';
  assert.deepEqual(F.fertigMaengel(mit(gut)), []);
  assert.deepEqual(kopie(ladeIssuer({ module: { ...MODULE, nachweisKontext: gut } }).V.baueProviderVC(ANBIETER)['@context']), [W3C, gut]);
  // Auch eine fertige Datei, in der nachträglich etwas anderes steht, gilt nicht als vollständig.
  assert.deepEqual(F.fertigMaengel(mit(gut).replace('"nachweisKontext":"' + gut + '"', '"nachweisKontext":"kein-link"')), ['der Nachweis-Kontext ist keine eigene https-Adresse']);
});

test('[Aussteller·Nachweis-Kontext] der Kontext des W3C kommt aus dem Rezept, genau diese Adresse; ohne sie wird nichts ausgestellt', () => {
  const W3C = 'https://www.w3.org/ns/credentials/v2';
  // The months a certificate is valid: named by the recipe, never longer than the build allows, and without them a certificate ends at once.
  const months = { provider: 18, authority: 120, issuingOffice: 12, testingOffice: 12 };
  assert.deepEqual(MODULE.validityMonths, months);
  for (const v of [{}, { ...months, provider: 19 }, { ...months, authority: 0 }, { ...months, other: 1 }, 18]) assert.throws(() => F.issuerFertigen(QUELLE, { module: { ...MODULE, validityMonths: v } }), /validityMonths names/, JSON.stringify(v));
  assert.doesNotThrow(() => F.issuerFertigen(QUELLE, { module: { ...MODULE, validityMonths: { ...months, provider: 6 } } }));
  assert.ok(F.fertigMaengel(F.issuerFertigen(QUELLE, { module: { ...MODULE, validityMonths: null } })).includes('keine Laufzeit der Zertifikate'));
  const mit = (nachweisStandardkontext) => ({ ...MODULE, nachweisStandardkontext });
  assert.equal(MODULE.nachweisStandardkontext, W3C);
  for (const k of [W3C + '/', 'https://www.w3.org/2018/credentials/v1', null, 0, ' ', [W3C]]) assert.throws(() => F.issuerFertigen(QUELLE, { module: mit(k) }), /nachweisStandardkontext ist genau/, JSON.stringify(k));
  assert.deepEqual(F.fertigMaengel(F.issuerFertigen(QUELLE, { module: mit('') })), ['kein W3C-Kontext']);
  const { V } = ladeIssuer({ module: mit('') });
  assert.throws(() => V.baueProviderVC(ANBIETER));
  assert.throws(() => V.vcDateiForm('a.b.c'));
});

test('[Aussteller·Markenname] ohne Namen entsteht kein Zertifikat; Leerraum um den Namen wird abgeschnitten', async () => {
  const { webcrypto } = require('node:crypto');
  const paar = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);   // Wegwerf-Schlüssel dieser Probe
  const jwk = await webcrypto.subtle.exportKey('jwk', paar.privateKey);
  const MODUL = { modulTyp: 'textsatz', sprache: 'xx', moduleVersion: 1, anbieterId: 'vivodepot', texte: { 'strings:btnAbbrechen.text': 'XX' } };
  const buendel = async (marke, opts) => { const { V } = ladeIssuer({ module: { ...MODULE, marke } }); return V.vivodepotKernSchnellwegBuendel(await V._jwsImportSignKey(jwk), MODUL, opts); };
  const nameIn = (b) => JSON.parse(Buffer.from(b.providerCredentialJws.split('.')[1], 'base64url')).credentialSubject.anbieterName;
  const fehlt = new RegExp(MODULE.textsaetze[0].texte['issuer:anbieterNameFehlt.text'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  await assert.rejects(() => buendel(null), fehlt, 'Rezept ohne Marke');
  await assert.rejects(() => buendel(MODULE.marke, { anbieterName: ' ' }), fehlt, 'Name aus einem Leerzeichen');
  for (const name of [' ', '\t\n', '', 7]) assert.throws(() => ladeIssuer({ module: { ...MODULE, marke: { ...MODULE.marke, name } } }), /branding mit name und domain/, JSON.stringify(name));
  assert.equal(nameIn(await buendel({ ...MODULE.marke, name: '  Beispielmarke ' })), 'Beispielmarke');
  assert.equal(nameIn(await buendel(MODULE.marke)), MODULE.marke.name);
});

test('[Aussteller·Rezept] das Rezept im Modulordner und das öffentliche nennen dieselben Module', () => {
  // REZEPT ist das des Modulordners; im öffentlichen Stand liegt dort keines, dann ist es das öffentliche selbst.
  const lesen = (p) => { const { zweck, ...rest } = JSON.parse(fs.readFileSync(p, 'utf8')); return rest; };
  assert.deepEqual(lesen(path.join(__dirname, '..', 'tools', 'lib', 'issuer-rezept-oeffentlich.json')), lesen(REZEPT));
});

test('[Aussteller·Dateinamen] jeder Name kommt aus dem Sprachmodul: deutsch wie zuvor, englisch übersetzt; die Quelle trägt keinen', () => {
  const texte = (s) => MODULE.textsaetze.find((m) => m.sprache === s).texte;
  const name = (s, k, daten) => texte(s)['issuer:datei-' + k + '.text'].replace(/\{([a-z]+)\}/g, (g, n) => daten[n]);
  const d = { anbieter: 'institution_probe-de', zeit: 'Z', zweck: 'ausgabe', name: 'stamm', nummer: 2 };
  assert.deepEqual(['anbieter', 'zertifikat', 'vorlage', 'schluessel', 'oeffentlich', 'bestand', 'stapel', 'ohneName', 'kundenzertifikat', 'protokoll'].map((k) => name('de', k, d)),
    ['anbieter', 'vivodepot-provider-cert-institution_probe-de-Z', 'stamm-vorlage2', 'vivodepot-ausgabe-Z', 'vivodepot-ausgabe-public-Z', 'vivodepot-ausgabe-bestand-Z',
      'vivodepot-provider-certs-stapel-Z', 'vivodepot-cert', 'stamm.kundenzertifikat', 'vivodepot-issuer-audit-Z']);
  if (MODULE.textsaetze.some((m) => m.sprache === 'en')) assert.deepEqual(['vorlage', 'bestand', 'stapel', 'kundenzertifikat'].map((k) => name('en', k, d)),
    ['stamm-template2', 'vivodepot-ausgabe-existing-Z', 'vivodepot-provider-certs-batch-Z', 'stamm.customer-certificate']);
  // vorabkonfiguration.js bleibt fest: der Kern lädt genau diesen Namen (VOR_DEPOT_KONFIGURATION_PFAD). Frei ist nur er.
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'), /const VOR_DEPOT_KONFIGURATION_PFAD = '\.\/vorabkonfiguration\.js';/);
  const fest = (html) => [...html.matchAll(/ladeDownload\('(?!vorabkonfiguration\.js',)|'(?!issuer:)[^'\n]*(?:-vorlage|-bestand-|-stapel-|\.kundenzertifikat)[^'\n]*'/g)].map((m) => m[0]);
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-vc-issuer.html'), 'utf8');
  assert.deepEqual(fest(quelle), []);
  assert.equal(fest("ladeDownload('vivodepot-' + zweck + '-bestand-' + stamp)").length, 2, 'Rot-Beweis');
  for (const n of ['vorabkonfiguration.json', 'vorabkonfiguration.js.txt', 'konfiguration.js']) assert.equal(fest("ladeDownload('" + n + "', x)").length, 1, 'Rot-Beweis: ' + n);
});

test('[Aussteller·Signaturgrund] jede Kennung der Signaturprüfung bekommt den Satz des Moduls; eine Kennung ohne Satz erscheint nie', () => {
  const geladen = ladeIssuer({ module: MODULE });
  const V = geladen.V || geladen;
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-vc-issuer.html'), 'utf8');
  // Je Zeile mit einem Grund jede Kennung darin, auch die beiden einer Fallunterscheidung (`r.grund = (x ? 'a-b:' : 'c-d:') + …`).
  const kennungen = [...new Set(quelle.split('\n').flatMap((z) => (/(?:r\.grund = |new Error\()(.*)/.exec(z) || ['', ''])[1].match(/'[a-z][a-z0-9]*(?:-[a-z0-9]+)+:?'/g) || []).map((k) => k.replace(/[':]/g, '')))];
  for (const k of ['jws-abgelaufen', 'jws-noch-nicht-gueltig']) assert.ok(kennungen.includes(k), k + ' steht im Aussteller');
  assert.ok(kennungen.filter((k) => k.startsWith('jws-')).length >= 13, 'Kennungen gefunden: ' + kennungen.join());
  for (const k of kennungen) for (const g of [k, k + ':W$&', k + ':A:B']) assert.doesNotMatch(V.signaturGrundText(g), new RegExp(k + '|issuer:|[{}]'), g);
  assert.equal(V.signaturGrundText('jws-signatur-ungueltig'), 'JWS: Signatur ungültig');
  assert.equal(V.signaturGrundText('jws-abgelaufen:2026-12-04T00:00:00Z'), 'JWS: abgelaufen (2026-12-04T00:00:00Z)');
  assert.equal(V.signaturGrundText('jws-alg-ungleich:none:ES256'), 'JWS: alg-Mismatch (Header none, Schlüssel ES256)');
  assert.equal(V.signaturGrundText('jws-pruefschluessel-art:RSA/undefined'), 'JWS: nicht unterstützter Verify-Schlüssel (kty/crv): RSA/undefined');
  assert.equal(V.signaturGrundText('etwas-anderes:1'), V.T('issuer:ungueltig.text'), 'eine Kennung ohne eigenen Satz');
  assert.equal(V.signaturGrundText('Ein fertiger Satz: so.'), 'Ein fertiger Satz: so.');
  assert.equal(V.signaturGrundText(undefined), '');
  assert.doesNotMatch(quelle, /grund: e\.message\b/, 'keine Anzeige nimmt die Meldung eines Fehlers ungeprüft');
});

/* ── Das Aussehen folgt dem Designhandbuch (23.12.2026) ─────────── */
const { cssZuModul, stilBauen, modulText } = require('../tools/erscheinungsbild-modul.js');
const K = require('../tools/lib/kontrast.js');
const ERSCHEINUNG = path.join(__dirname, '..', 'tools', 'erscheinung');
const STIL_QUELLE = fs.readFileSync(path.join(ERSCHEINUNG, 'issuer.css'), 'utf8');
const STIL = stilBauen({ reihenfolge: path.join(ERSCHEINUNG, 'stil-reihenfolge-issuer.json') });

test('[Aussteller·Erscheinungsbild] der Befehl im Kopf der Quelle baut genau das Modul; Rot-Beweis: ohne eine Angabe ein anderes', () => {
  const befehl = /^ *node (tools\/erscheinungsbild-modul\.js [^\n]*\\\n[^\n]*)$/m.exec(STIL_QUELLE)[1].replace(/\\\n/, ' ').trim().split(/\s+/);
  const lauf = (args) => require('node:child_process').spawnSync(process.execPath, [...args, '--check'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  const gut = lauf(befehl);
  assert.equal(gut.status, 0, gut.stderr);
  const i = befehl.indexOf('--zustand-anzeige');
  assert.ok(i > 0);
  assert.equal(lauf(befehl.filter((_, n) => n !== i && n !== i + 1)).status, 1);
});

test('[Aussteller·Erscheinungsbild] die Werte kommen aus der einen Definition: ein anderes Ab-Werk-Bild ändert den Aussteller mit', () => {
  assert.deepEqual(STIL_QUELLE.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-f]{3,8}\b|rgba?\(/gi), null, 'keine Farbe in der Quelle');
  for (const [teil, css] of Object.entries(STIL)) assert.deepEqual(css.match(/:[^;{}]*(?:#[0-9a-f]{3,8}\b|rgba?\()/gi), null, 'keine Farbe in ' + teil);
  const { abWerkEinsetzen } = require('../tools/erscheinungsbild-modul.js');
  const quelle = { basis: { '--ink': '#123456', '--fokus': 'var(--ink)' }, dunkel: { '--ink': '#abcdef' }, hochkontrast: {} };
  const m = abWerkEinsetzen({ basis: { '--fokus': 'ab-werk' }, dunkel: {}, hochkontrast: {} }, { abWerk: quelle, grund: {} });
  assert.deepEqual(m, { basis: { '--fokus': '#123456' }, dunkel: { '--fokus': '#abcdef' }, hochkontrast: {} });
  assert.throws(() => abWerkEinsetzen({ basis: { '--fehlt': 'ab-werk' }, dunkel: {}, hochkontrast: {} }, { abWerk: quelle, grund: {} }), /--fehlt steht weder/);
  assert.equal(modulText(cssZuModul(STIL_QUELLE, 'issuer', { modulTyp: 'erscheinungsbild-issuer', zustandAnzeige: 'inline', stil: STIL })).includes('ab-werk'), false);
  // Die Größenleiter ist der erzeugte Block des Handbuchs; jedes Token, das der Stil liest, ist gesetzt.
  assert.ok(fs.readFileSync(path.join(ERSCHEINUNG, 'stil', 'issuer-groessen.css'), 'utf8').includes(require('../tools/gestaltung-definition.js').leiterBlockBauen()));
  const css = F.cssBauen(MODULE.erscheinungsbild);
  const gesetzt = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((t) => t[1]));
  assert.deepEqual([...new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((t) => t[1]))].filter((t) => !gesetzt.has(t)), []);
});

test('[Aussteller·Erscheinungsbild] Nacht und hoher Kontrast folgen dem Gerät; der hohe Kontrast nimmt die Nacht zurück', () => {
  const css = F.cssBauen({ basis: { '--a': '1', '--b': '2' }, dunkel: { '--a': '3' }, hochkontrast: { '--b': '4' }, stil: {} });
  assert.equal(css, ':root {\n  --a: 1;\n  --b: 2;\n}\n@media (prefers-color-scheme: dark) {\n:root {\n  --a: 3;\n}\n}\n@media (prefers-contrast: more) {\n:root {\n  --a: 1;\n  --b: 4;\n}\n}\n');
});

/* Vorn, Fläche, Soll; „a/b“ heißt a über b. Schrift 4,5:1, Kanten und Zeichen von Bedienelementen und Zuständen 3:1. */
const PAARE = Object.freeze([
  ...['ink cream', 'ink2 cream', 'ink white', 'ink2 white', 'ink3 white', 'link white', 'ink flaeche-neutral', 'ink2 flaeche-neutral', 'ink3 flaeche-neutral',
    'ink flaeche-hinweis', 'ink2 flaeche-hinweis', 'ink feld-flaeche/white', 'ink feld-flaeche/flaeche-neutral', 'ink3 feld-flaeche/white',
    'auf-akzent salbei-dunkel', 'auf-akzent btn-hover', 'ink salbei-light', 'ink3 salbei-light', 'link salbei-light', 'warten-text flaeche-warnung',
    'feld-fehler-schrift fehler-flaeche', 'feld-fehler-schrift white'].map((p) => [...p.split(' '), 4.5]),
  ...['feld-kante white', 'feld-kante flaeche-neutral', 'link white', 'link flaeche-neutral', 'warten-text white', 'warten-text flaeche-neutral', 'feld-fehler-schrift flaeche-neutral',
    'schalter-knopf-flaeche feld-kante', 'schalter-knopf-flaeche error', 'fokus white', 'fokus flaeche-neutral', 'fokus cream'].map((p) => [...p.split(' '), 3]),
]);
function schwachePaare(modul) {
  const farbe = (w) => { const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(w); if (!h) return K.parseFarbe(w); const x = h[1].length === 3 ? h[1].replace(/./g, (c) => c + c) : h[1]; return { r: parseInt(x.slice(0, 2), 16), g: parseInt(x.slice(2, 4), 16), b: parseInt(x.slice(4, 6), 16), a: 1 }; };
  const aus = [];
  for (const ebene of ['basis', 'dunkel', 'hochkontrast']) {
    const sicht = { ...modul.basis, ...modul[ebene] };
    for (const [vorn, flaeche, soll] of PAARE) {
      const [oben, unten] = flaeche.split('/').map((t) => farbe(sicht['--' + t]));
      const v = K.verhaeltnis(farbe(sicht['--' + vorn]), unten ? K.ueber(oben, unten) : oben);
      if (!(v >= soll)) aus.push(ebene + ' ' + vorn + ' auf ' + flaeche + ' ' + Number(v).toFixed(2));
    }
  }
  return aus;
}
test('[Aussteller·Anbieterprüfung] der Block hat keine eigene Fläche, und der Schalter sagt an, ob er an oder aus ist', () => {
  const block = /(?:^|\n)\.ap-block \{([^}]*)\}/.exec(STIL['issuer-oberflaeche'])[1];
  assert.doesNotMatch(block, /background|border|box-shadow/, 'die Felder stehen wie überall auf der weißen Karte');
  for (const id of ['apEinzelOhne', 'apStapelOhne']) {
    // Eine Checkbox mit der Rolle switch trägt ihren Zustand selbst; ihr Name ist der Text im umschließenden label.
    assert.match(QUELLE, new RegExp('<label class="ap-schalter"><input type="checkbox" role="switch" id="' + id + '"[^>]*><span data-t="issuer:ohneAnbieterpruefung\\.text">'));
  }
  assert.equal(QUELLE.match(/<span class="ap-chip ap-zustand" aria-live="polite">/g).length, 2, 'das Zustandsschild wird vorgelesen, wenn es sich ändert');
});

test('[Aussteller·Kontrast] Schrift 4,5:1, Kanten und Zustände 3:1 in Tag, Nacht und hohem Kontrast; Rot-Beweis', () => {
  assert.deepEqual(schwachePaare(MODULE.erscheinungsbild), []);
  const m = kopie(MODULE.erscheinungsbild);
  m.dunkel['--feld-kante'] = m.dunkel['--line'];
  assert.ok(schwachePaare(m).some((z) => z.startsWith('dunkel feld-kante')));
});

test('[Aussteller·Schrift] Inter ist eingebettet und kommt aus dem Modul, das das Rezept nennt; die CSP erlaubt Schriften nur als data:', () => {
  const html = issuerHtml();
  assert.deepEqual(MODULE.schriften.map((s) => [s.familie, s.gewicht, s.stil]), [400, 500, 600, 700].map((g) => ['Inter', g, 'normal']));
  assert.ok(html.includes(F.schriftenCss(MODULE.schriften)));
  assert.equal((html.match(/@font-face/g) || []).length, 4);
  assert.match(MODULE.erscheinungsbild.basis['--font-inter'], /^"Inter",/);
  for (const t of [QUELLE, html]) {
    const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(t)[1].split(';').map((d) => d.trim());
    assert.deepEqual(csp.filter((d) => d.startsWith('font-src')), ['font-src data:']);
    assert.deepEqual(csp.filter((d) => d.startsWith('connect-src')), ["connect-src 'none'"]);
  }
  const { schriften, ...ohne } = MODULE;
  assert.doesNotMatch(F.issuerFertigen(QUELLE, { module: ohne }), /@font-face/, 'ohne Angabe die Schrift des Geräts');
  for (const falsch of [{ woff2: 'AAAA) } </style>' }, { familie: 'A"; }' }, { gewicht: '400; }' }, { stil: 'x' }]) {
    assert.throws(() => F.issuerFertigen(QUELLE, { module: { ...MODULE, schriften: [{ ...schriften[0], ...falsch }] } }), /eine Schrift nennt/);
  }
});

test('[Aussteller·Kennung] wer ausstellt, sagt das Rezept; ohne die Angabe bleibt das Feld leer, und es wird nichts ausgestellt', () => {
  assert.match(QUELLE, /id="issuerInput" value=""/, 'die Quelldatei nennt keine Stelle');
  assert.ok(MODULE.issuerId, 'Vorbedingung: das Rezept nennt eine Kennung');
  const wert = (issuerId) => ladeIssuer({ module: { ...MODULE, issuerId } }).V;
  assert.equal(ladeIssuer().V.ISSUER_DEFAULT, MODULE.issuerId);
  assert.equal(wert('did:web:beispiel.example').ISSUER_DEFAULT, 'did:web:beispiel.example', 'ein fremdes Rezept setzt seine eigene');
  const ohne = wert('');
  assert.equal(ohne.ISSUER_DEFAULT, '');
  assert.throws(() => ohne.baueProviderVC({ anbieterId: 'probe', anbieterName: 'Probe', anbieterTyp: 'institution' }), (e) => e.message === ohne.T('issuer:issuerIdMissing.text') && !/^issuer:/.test(e.message));
  assert.ok(F.fertigMaengel(F.issuerFertigen(QUELLE, { module: { ...MODULE, issuerId: '' } })).includes('keine Kennung der ausstellenden Institution'));
  for (const falsch of ['vivodepot.de', 'did:', 'did:web:a"b', 7]) assert.throws(() => F.issuerFertigen(QUELLE, { module: { ...MODULE, issuerId: falsch } }), /issuerId/, 'Rot-Beweis: ' + falsch);
});

test('[Aussteller·Kennung·Hinweis] der Hinweis am Feld nennt die Kennung des Rezepts, nie fest unsere', () => {
  const satz = (issuerId) => { const { V } = ladeIssuer({ module: { ...MODULE, issuerId } }); return V.T('issuer:defaultDidWebDomainKonfigurierbarFuer.text'); };
  assert.equal(satz(MODULE.issuerId), 'Default `did:web:vivodepot.de`. Konfigurierbar für die Entwicklungsphase — die finale Festlegung erfolgt als eigene Strecke vor produktivem Einsatz.', 'für unser Rezept Zeichen für Zeichen wie vorher');
  assert.match(satz('did:web:beispiel.example'), /^Default `did:web:beispiel\.example`\./);
  assert.match(QUELLE, /if \(!ISSUER_DEFAULT\) \$\('issuerIdHint'\)\.textContent = T\('issuer:issuerIdMissing\.text'\);/, 'ohne Kennung steht dort die Meldung');
  assert.match(QUELLE, /id="issuerIdHint" data-t="issuer:defaultDidWebDomainKonfigurierbarFuer\.text"/);
  for (const sprache of ['de', 'en']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'tools', 'issuer-textsatz-' + sprache + '-modul.json'), 'utf8'), /did:web:vivodepot/, sprache);
});

test('[Issuer·Satzfolge] fertige Sätze folgen einander nach der Regel der Sprache; ohne {a} oder {b} geht keiner verloren', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot-vc-issuer.html'), 'utf8');
  const a = html.indexOf('function textFolge('), js = html.slice(a, html.indexOf('\n}\n', a) + 3);
  const lauf = (regel, code = js) => new Function('T', '_textFuellen', code + "\nreturn textFolge(['Eins.', '', 'Zwei.', undefined]);")(() => regel, (t, d) => t.replace(/\{([ab])\}/g, (_, k) => d[k]));
  assert.deepEqual(['{a} {b}', '{a}{b}', '{b}'].map((r) => lauf(r)), ['Eins. Zwei.', 'Eins.Zwei.', 'Eins. Zwei.']);
  assert.equal(lauf('{b}', js.replace("? form : '{a} {b}'", '? form : form')), 'Zwei.', 'Rot-Beweis');
  assert.doesNotMatch(html, /' ' \+ T\('issuer:/, 'kein festes Leerzeichen vor einem zweiten Satz');
  for (const s of ['de', 'en']) {
    const t = require('../tools/issuer-textsatz-' + s + '-modul.json').texte;
    assert.equal(t['issuer:textFolge.text'], '{a} {b}');
    assert.doesNotMatch(t['issuer:staerke.text'] + t['issuer:paketUebernommenSubmissionIdBitteAblaufdatum.text'], /\{bekannt\}|\{vermerk\}|\{vorlagenHinweis\}/);
  }
});
