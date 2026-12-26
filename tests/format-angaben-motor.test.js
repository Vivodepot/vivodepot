'use strict';
/* Probe — der Kern liest und schreibt eine Datei nach den Angaben eines Format-Moduls (U2-ADR-146, Nachtrag 03.12.2026 Nr. 2, Nachtrag 23.12.2026).
   Geprüft wird an erfundenen Beschreibungen: Alternativpfade, Auswahl nach Bedingung, Werte beim Lesen, zusammengesetzte Texte, Listeneinträge
   und die Prüfung namentlich; dazu je Fall, dass eine kaputte Beschreibung den Eintrag fallen lässt, statt eine Datei halb zu lesen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const MODULE = path.join(__dirname, '..', 'tools', 'format-module');
const { V } = ladeKern({ zusatzBindungen: ['FORMAT_BAUSTEINE', 'FORMAT_MECHANIK'] });
const { FORMAT_BAUSTEINE: BAU, FORMAT_MECHANIK: MECHANIK } = V.__zusatz;
const leser = (mit) => BAU['angaben-lesen.parse@1'](mit);
const lies = (mit, text) => Object.fromEntries((leser({ leser: 'xml', sektor: 'identity', ...mit })(text).felder || []).map((f) => [f.feldId, f.wert]));
const eins = (wert, xml) => lies({ felder: [{ feld: 'familyName', wert }] }, xml).familyName;

test('[Format-Angaben·Pfad] der erste Pfad mit Wert gilt; Namensraum-Präfixe zählen nicht', () => {
  assert.equal(eins(['//neu/name', '//alt'], '<a:x xmlns:a="urn:p"><a:alt>Alt</a:alt></a:x>'), 'Alt');
  assert.equal(eins(['//neu/name', '//alt'], '<x><alt>Alt</alt><neu><name>Neu</name></neu></x>'), 'Neu');
  assert.equal(eins('//fehlt', '<x><alt>Alt</alt></x>'), undefined, 'ohne Wert kein Feld');
});

test('[Format-Angaben·Auswahl] unter gleichnamigen Elementen gilt das mit der Bedingung, sonst nur auf Wunsch das erste', () => {
  const xml = '<x><w><art>2</art><ort>Neben</ort></w><w><art>1</art><ort>Haupt</ort></w></x>';
  const stelle = (mehr) => ({ stelle: { aus: 'w', wo: { pfad: 'art', gleich: ['1'] }, ...mehr }, wert: 'ort' });
  assert.equal(eins(stelle(), xml), 'Haupt');
  const ohne = xml.replace('<art>1</art>', '<art>3</art>');
  assert.equal(eins(stelle(), ohne), undefined);
  assert.equal(eins(stelle({ sonstErste: true }), ohne), 'Neben');
});

test('[Format-Angaben·Werte] eine Tabelle übersetzt; Unbekanntes bleibt nur auf Wunsch wörtlich, eine Prototyp-Kennung trifft nie', () => {
  const xml = (c) => '<x><c>' + c + '</c></x>';
  const v = { wert: 'c', werte: { A: 'Alpha' }, schreibung: 'gross' };
  assert.equal(eins(v, xml('a')), 'Alpha');
  assert.equal(eins(v, xml('constructor')), undefined);
  assert.equal(eins({ ...v, sonst: 'roh' }, xml('constructor')), 'constructor');
});

test('[Format-Angaben·Verbinden] Teile werden verbunden, Leeres entfällt; ohne das Nötige steht nichts', () => {
  const v = { verbinden: ['s', 'n'], trenner: ' ', braucht: 's' };
  assert.equal(eins(v, '<x><s>Weg</s><n>4</n></x>'), 'Weg 4');
  assert.equal(eins(v, '<x><s>Weg</s></x>'), 'Weg');
  assert.equal(eins(v, '<x><n>4</n></x>'), undefined);
});

test('[Format-Angaben·Prüfung] ein Wert, der die genannte Prüfung nicht besteht, kommt nicht an, der Rest schon', () => {
  const mit = { leser: 'xml', sektor: 'finance', listen: [{ liste: 'accounts', eintrag: { institution: 'bank', iban: { wert: 'iban', pruefverfahren: { verfahren: 'iso13616' } } } }] };
  const eintrag = (iban) => leser(mit)('<x><bank>Bank</bank><iban>' + iban + '</iban></x>').listen[0].eintraege[0];
  assert.deepEqual({ ...eintrag('DE89370400440532013000') }, { institution: 'Bank', iban: 'DE89370400440532013000' });
  assert.equal(eintrag(' DE89  3704 0044 0532 0130 00 ').iban, 'DE89 3704 0044 0532 0130 00');
  for (const falsch of ['DE00', 'DE89370400440532013009', 'DE8937040044053201300']) assert.deepEqual({ ...eintrag(falsch) }, { institution: 'Bank' }, falsch);
});

test('[Format-Angaben·Rot-Beweis] eine kaputte Beschreibung lässt den Eintrag fallen', () => {
  const gut = { leser: 'xml', sektor: 'identity', felder: [{ feld: 'familyName', wert: 'a' }] };
  assert.equal(typeof leser(gut), 'function');
  const mitWert = (wert) => ({ ...gut, felder: [{ feld: 'familyName', wert }] });
  const faelle = { 'unbekannter Leser': { ...gut, leser: 'pdf' }, 'nichts zu lesen': { leser: 'xml', sektor: 'identity' },
    'unbekannte Prüfung': mitWert({ wert: 'a', pruefverfahren: 'erfunden' }), 'Prüfung aus dem Prototyp': mitWert({ wert: 'a', pruefverfahren: 'constructor' }),
    'Prüfziffer unbekannt': mitWert({ wert: 'a', pruefverfahren: { verfahren: 'erfunden' } }), 'Prüfziffer mit fremdem Schlüssel': mitWert({ wert: 'a', pruefverfahren: { verfahren: 'iso13616', code: 'x' } }), 'Prüfung ohne Angabe': mitWert({ wert: 'a', pruefverfahren: null }),
    'unbekannter Schlüssel': mitWert({ wert: 'a', funktion: 'x' }), 'leerer Pfad': mitWert(''), 'Muster als Text': mitWert({ wert: 'a', muster: 'a' }),
    'Stelle ohne Bedingung': { ...gut, knoten: { k: { aus: 'w' } } } };
  for (const [name, mit] of Object.entries(faelle)) assert.equal(leser(mit), undefined, name);
});

test('[Format-Angaben·Schreiben] die Hülle nennt Schlüssel und Folge; eine unbekannte Quelle lässt den Eintrag fallen', () => {
  const bau = (huelle) => BAU['angaben-schreiben.baue@1']({ huelle });
  const o = bau({ zweitens: 'fest', erstens: { aus: 'zeitpunkt' } })({});
  assert.deepEqual(Object.keys(o), ['zweitens', 'erstens']);
  assert.match(o.erstens, /^\d{4}-\d{2}-\d{2}T/);
  for (const q of [{ aus: 'feldRohwert' }, { aus: 'constructor' }, { aus: 1 }, 3, null]) assert.equal(bau({ a: q }), undefined, JSON.stringify(q));
  assert.equal(BAU['angaben-schreiben.baue@1']({}), undefined);
  // A row that reads another row needs that row; an address and the names of an entry by somebody else are complete, or the entry falls.
  const row = { aus: 'zuordnung', zuordnung: 'vc-identitaet' }, names = { hinweis: 'h', felder: 'f', feld: 'x', durch: 'd', art: 'a' };
  const parts = { strasseNr: 's', postcode: 'p', town: 't', plzOrt: 't' };
  for (const good of [{ a: row, b: { aus: 'offenlegbar', von: 'a' } }, { a: { ...row, anschrift: { ziel: 'z', teile: parts } } }, { a: row, b: { aus: 'vertretung', von: 'a', namen: names, arten: [] } }]) {
    assert.equal(typeof bau(good), 'function', JSON.stringify(good));
  }
  for (const bad of [{ b: { aus: 'offenlegbar', von: 'a' } }, { a: 'text', b: { aus: 'zurueckgehalten', von: 'a' } }, { a: row, b: { aus: 'nicht-uebernommen' } },
    { a: { ...row, anschrift: { ziel: 'z', teile: { ...parts, town: undefined } } } }, { a: row, b: { aus: 'vertretung', von: 'a', namen: { ...names, art: undefined }, arten: [] } }, { a: row, b: { aus: 'vertretung', von: 'a', namen: names } }]) {
    assert.equal(bau(bad), undefined, JSON.stringify(bad));
  }
});

test('[Format-Angaben·Kern] CAMT, XMeld, ELSTER, XPersonenstand, FIM und Bildungsangaben haben keinen eigenen Leser oder Schreiber im Kern', () => {
  const nutzt = (id, teil, richtung) => JSON.parse(fs.readFileSync(path.join(MODULE, id + '-format-modul.json'), 'utf8'))[richtung][teil].wandler;
  for (const id of ['camt053', 'xmeld', 'elster', 'xpersonenstand-geburt', 'xpersonenstand-geburt-kind', 'xpersonenstand-sterbefall', 'fim-json', 'xoev-verwaltung', 'bildungsangaben']) {
    assert.equal(nutzt(id, 'parse', 'import'), 'angaben-lesen.parse@1', id);
    assert.deepEqual(Object.keys(MECHANIK).filter((k) => k.startsWith(id + '.')), [], id + ': Mechanik im Kern');
  }
  for (const id of ['fim-json', 'xoev-verwaltung', 'bildungsangaben']) assert.equal(nutzt(id, 'baue', 'export'), 'angaben-schreiben.baue@1', id);
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  for (const wort of ["'BkToCstmrStmt'", "'natuerlichePerson'", "'steuerpflichtiger'", "'datenabruf2StA", "'fim-baukasten'", "'learningAchievements'", 'bankVerlangt']) {
    assert.equal(kern.includes(wort), false, 'steht noch im Kern: ' + wort);
  }
});

test('[Format-Angaben·Rot-Beweis·Modul] der Leser folgt dem Modul: ein anderer Pfad im CAMT-Modul liest eine andere Stelle', () => {
  const mit = JSON.parse(fs.readFileSync(path.join(MODULE, 'camt053-format-modul.json'), 'utf8')).import.parse.mit;
  const xml = '<Document><BkToCstmrStmt><Stmt><Acct><Id><IBAN>DE89370400440532013000</IBAN></Id><Svcr><FinInstnId><Nm>Bank</Nm></FinInstnId></Svcr></Acct></Stmt></BkToCstmrStmt></Document>';
  const bank = (m) => (leser(m)(xml).listen[0].eintraege[0] || {}).institution;
  assert.equal(bank(mit), 'Bank');
  const anders = JSON.parse(JSON.stringify(mit));
  anders.listen[0].eintrag.institution = '//IBAN';
  assert.equal(bank(anders), 'DE89370400440532013000');
});
