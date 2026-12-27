'use strict';
/* Stage 115: entries that earlier stages kept in the file at a place that nobody sees stand once in the note of the person. Their former place stays as
   it is (U2-ADR-148, 439, 479, 517). The note is sensitive from then on; nothing goes out that was held back before. What the person deletes from the
   note does not come back. The reader opens an older file and says that something is there. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen, _feldUmzuegeEinsetzen } = require('./load-lesen.js');

const BINDINGS = { zusatzBindungen: ['FELD_UMZUEGE', 'empfaengerBausteineAlle'] };
const copy = (o) => JSON.parse(JSON.stringify(o));
const raise = (V, d) => V.depotNormalisieren(copy(d));
const note = (d) => String(((d.sektoren || {}).identity || {}).furtherDetails || '');
const lines = (d) => note(d).split('\n').filter(Boolean);
const depot = (version, more) => ({ schemaVersion: version, sektoren: { identity: {} }, menschen: [], verwalteteDepots: [], ...more });
const expiring = (V) => V.bereicheAlle().flatMap((b) => (b.sektionen || []).flatMap((s) => (s.felder || []).map((f) => [b.id, f])))
  .find(([, f]) => (f.marken || []).includes('laeuftAb'));

/* One file for each stage that keeps something, as version 114 left it: the raised form, the entry out of sight. */
function kept(V) {
  const [area, field] = expiring(V), move = V.__zusatz.FELD_UMZUEGE.find((u) => u.von === 'administration.cryptoWalletsOverview');
  assert.ok(move, 'the table of moves is read');
  const [toArea, toField] = move.nach.split('.');
  return {
    'stage 65, a validity that is no date': { entry: 'Entry65end', from: area + '.' + field.id, depot: depot(114, { feldGueltigkeitGerettet: { [area]: { [field.id]: 'Entry65end' } } }) },
    'stage 88, a second birth entry': { entry: '1950-01-31', from: '', depot: depot(114, {
      menschen: [{ id: 'p1', name: 'Anna Beispiel', birthDate: '1951-01-31' }], _migrationSicherung88: { schemaVersion: 87, menschen: [{ id: 'p1', geburtsdatum: '1950-01-31' }] } }) },
    'stage 89, a former field of the situation': { entry: 'Entry89end', from: 'identity.familyRegisterBookStorage', depot: depot(114, {
      sektoren: { identity: { familyRegisterBookStorage: 'Safe' } }, situationen: { erbfall: { erb_stammbuch: 'Entry89end' } } }) },
    'since 94, a move whose target was filled': { entry: 'Entry94end', from: move.von, depot: depot(114, {
      sektoren: { identity: {}, administration: { cryptoWalletsOverview: 'Entry94end' }, [toArea]: { [toField]: 'Other' } } }) },
  };
}
const names = Object.keys(kept(ladeKern(BINDINGS).V));

function placeViolations(options) {
  const { V } = ladeKern({ ...BINDINGS, ...options }), found = [];
  for (const [name, c] of Object.entries(kept(V))) {
    const once = raise(V, c.depot), check = (holds, what) => { if (!holds) found.push(name + ': ' + what); };
    check(once.schemaVersion >= 115, 'the version');
    check(lines(once).length === 1, 'one line: ' + note(once));
    check(new RegExp('\\S.*: ' + c.entry + '$').test(note(once)), 'the entry with its name');
    check(((once.sensibelFelder || {}).identity || {}).furtherDetails === true, 'the note is sensitive');
    const { furtherDetails, ...identity } = once.sektoren.identity;
    check(JSON.stringify({ ...once, sektoren: { ...once.sektoren, identity } }).includes(c.entry), 'the former place stays');
    check(JSON.stringify(raise(V, once)) === JSON.stringify(copy(once)), 'opening twice adds nothing');
  }
  return found;
}
test('[Held back] each entry stands once in the note, with its name, and stays at its former place', () => {
  assert.ok(names.length > 0, 'there are cases');
  assert.deepEqual(placeViolations(), []);
});
test('[Held back] what the person deletes from the note does not come back, and the own words stay', () => {
  const { V } = ladeKern(BINDINGS);
  for (const [name, c] of Object.entries(kept(V))) {
    const own = copy(c.depot); own.sektoren.identity.furtherDetails = 'Own words';
    const once = raise(V, own);
    assert.equal(lines(once)[0], 'Own words', name);
    once.sektoren.identity.furtherDetails = 'Own words';
    assert.equal(note(raise(V, once)), 'Own words', name);
  }
});
test('[Held back] the same entry at both places, an empty target and a file without such entries leave the note as it was', () => {
  const { V } = ladeKern(BINDINGS);
  for (const [place, former] of [['Safe', 'Safe'], ['', 'Safe'], ['Safe', '']]) {
    const d = raise(V, depot(114, { sektoren: { identity: { familyRegisterBookStorage: place } }, situationen: { erbfall: { erb_stammbuch: former } } }));
    assert.equal(note(d), '', place + '/' + former);
    assert.equal(((d.sensibelFelder || {}).identity || {}).furtherDetails, undefined);
  }
});

/* What was held back stays held back: a release of the note given before does not cover the new entry, in no export, and a circle that does not get the
   place of origin does not get the entry through the note. */
function releases(options) {
  const { V } = ladeKern({ ...BINDINGS, ...options }), found = [], base = ladeKern(BINDINGS).V;
  const wide = V.__zusatz.empfaengerBausteineAlle().find((b) => b.weit);
  if (!wide) throw new Error('the probe needs a wide part of a circle');
  for (const [name, c] of Object.entries(kept(base))) {
    const d = copy(c.depot);
    d.sektoren.identity.furtherDetails = 'Own words';
    d.sensibelFelder = { identity: { furtherDetails: false } };
    d.empfaengerkreise = [
      { id: 'k1', name: 'Area', bausteine: ['bereich:identity'], freigaben: ['identity.furtherDetails'] },
      { id: 'k2', name: 'Wide', bausteine: [wide.id], ausnahmen: c.from ? [c.from] : [] }];
    const once = raise(V, d);
    V.setData(once);
    for (const circle of once.empfaengerkreise) {
      if (JSON.stringify(V.empfaengerZuschnittModell(circle, once).sektoren).includes(c.entry)) found.push(name + ': circle ' + circle.name);
    }
    if (JSON.stringify(V.vollExportJSON({}).depot.sektoren).includes(c.entry)) found.push(name + ': export');
  }
  return found;
}
test('[Held back·Release] neither an export nor a circle gives out what was held back before', () => {
  assert.ok(names.length > 0, 'there are cases');
  assert.deepEqual(releases(), []);
});
test('[Held back·Release·Rot-Beweis] without the mark of the note, or without the exception of the circle, the entry goes out', () => {
  const { html } = ladeKern(), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'held-back-'));
  try {
    for (const [now, then, red] of [
      ['(marks[area] = _upgradeObject(marks[area], toMarks))[field] = true;', 'marks[area] = _upgradeObject(marks[area], toMarks);', /circle Area|export/],
      ['circle.ausnahmen = without.concat(noted);', 'circle.ausnahmen = without;', /circle Wide/]]) {
      assert.equal(html.split(now).length, 2, 'the place stands once in the core');
      const file = path.join(folder, 'vivodepot.html');
      fs.writeFileSync(file, html.replace(now, () => then));
      assert.match(releases({ htmlPfad: file }).join('\n'), red);
    }
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

// ── The reader ──────────────────────────────────────────────────────────────────────────────────
const READER = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
const readerOf = (html) => ladeLesen({ html: _feldUmzuegeEinsetzen(html, 'privat-de') }).V;
const viewOf = (L, d) => { L.setData(L._foldVollmachtenLesen(copy(d))); return L.bereicheAlleLesen().map((b) => String(L.sektorHTML(b.id) || '')).join('\n'); };
const HINT = /Weitere Angaben<[^]{0,60}zurueckgehalten-marke/;
const withoutHint = (L) => Object.entries(kept(ladeKern(BINDINGS).V)).filter(([, c]) => { const view = viewOf(L, c.depot); return view.includes(c.entry) || !HINT.test(view); }).map(([name]) => name);
test('[Held back·Reader] a file of version 114 shows that something is there, not what, and a raised file shows the same line', () => {
  const { V } = ladeKern(BINDINGS), L = readerOf(READER);
  assert.deepEqual(withoutHint(L), []);
  for (const [name, c] of Object.entries(kept(V))) {
    const view = viewOf(L, raise(V, c.depot));
    assert.ok(HINT.test(view) && !view.includes(c.entry), name);
  }
  assert.equal(HINT.test(viewOf(L, depot(114, { sektoren: { identity: { furtherDetails: 'Own words' } } }))), false, 'a note alone is no reason');
});
test('[Held back·Reader·Rot-Beweis] without the question of stage 115 the reader says nothing', () => {
  const now = '&& heldBackEntries(obj, ';
  assert.equal(READER.split(now).length, 2);
  assert.equal(withoutHint(readerOf(READER.replace(now, '&& false && heldBackEntries(obj, '))).length, names.length);
});

module.exports = { PROBEN: [
  { fuer: '[Held back] each entry stands once in the note, with its name, and stays at its former place', diskriminante: placeViolations },
  { fuer: '[Held back·Release] neither an export nor a circle gives out what was held back before', diskriminante: releases },
] };
