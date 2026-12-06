'use strict';
/* ════════════════════════════════════════════════════════════════════════
   vcard@4 und ical@1 lesen (05.12.2026) — die Gegenstücke der gleichnamigen Schreibarten
   ────────────────────────────────────────────────────────────────────────
   Gehalten wird:
   · vcard@4 (RFC 6350) liest ALLE Karten: { karte:[…], …Eigenschaften der ersten Karte }. Eine Karte trägt nur
     fn, n{family,given}, org, title, role, tel, email, url, note; Werte entschlüsselt, Zeilen entfaltet,
     Gruppen-Präfix und Parameter abgeschnitten, erste Eigenschaft gilt, Karte ohne FN entfällt.
   · ical@1 (RFC 5545) liest VEVENT: { termin:[{ dtstart:'JJJJ-MM-TT', summary?, description?, uid? }] };
     DATE und DATE-TIME, VALARM innen ignoriert, ungültiges Datum übersprungen.
   · Einlass: nie ein Schlüssel aus der Datei im Ergebnis, kein Eingriff in Object.prototype, nie ein Wurf,
     höchstens 1000 Einträge.
   ROT-BEWEIS: der Prototyp-Fall unten — würde ein Eigenschaftsname als Schlüssel in ein Objekt geschrieben,
   stünde `__proto__`/`constructor` im Ergebnis oder `({}).polluted` wäre gesetzt.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const { V } = ladeKern();
const vcard = (t) => V.FORMAT_LESER['vcard@4'].lies(t);
const ical = (t) => V.FORMAT_LESER['ical@1'].lies(t);
const KARTE_SCHLUESSEL = ['fn', 'n', 'org', 'title', 'role', 'tel', 'email', 'url', 'note'];
const TOP_VCARD = ['karte'].concat(KARTE_SCHLUESSEL);
const TERMIN_SCHLUESSEL = ['dtstart', 'summary', 'description', 'uid'];

test('[vcard@4] mehrere Karten mit ORG/ROLE/TITLE/N, Escapes und Faltung', () => {
  const t = [
    'BEGIN:VCARD', 'VERSION:4.0', 'FN:Anna Beispiel', 'N:Beispiel;Anna;;;', 'ORG:Firma\\, GmbH;Abteilung',
    'TITLE:Leiterin', 'ROLE:Vorstand', 'TEL;TYPE=work:+49 30 123', 'EMAIL:anna@example.org', 'URL:https://example.org',
    'NOTE:Zeile eins\\nZeile zwei\\; Ende\\\\ ', ' Fortsetzung', 'END:VCARD',
    'BEGIN:VCARD', 'FN:Bob', 'END:VCARD', '',
  ].join('\r\n');
  const r = vcard(t);
  assert.equal(r.karte.length, 2);
  const a = r.karte[0];
  assert.equal(a.fn, 'Anna Beispiel');
  assert.deepEqual(a.n, { family: 'Beispiel', given: 'Anna' });
  assert.equal(a.org, 'Firma, GmbH');
  assert.equal(a.title, 'Leiterin');
  assert.equal(a.role, 'Vorstand');
  assert.equal(a.tel, '+49 30 123');
  assert.equal(a.email, 'anna@example.org');
  assert.equal(a.url, 'https://example.org');
  assert.equal(a.note, 'Zeile eins\nZeile zwei; Ende\\ Fortsetzung');
  assert.equal(r.fn, 'Anna Beispiel');
  assert.equal(r.org, 'Firma, GmbH');
  assert.equal(r.karte[1].fn, 'Bob');
  assert.deepEqual(Object.keys(r.karte[1]), ['fn']);
});

test('[vcard@4] Karte ohne FN entfällt; Gruppen-Präfix, Groß/Klein und erste Eigenschaft', () => {
  const t = 'BEGIN:VCARD\nEMAIL:ohne-fn@example.org\nEND:VCARD\n' +
    'begin:vcard\nitem1.TEL:111\nTel:222\nFn:Carla\nEND:VCARD\n';
  const r = vcard(t);
  assert.equal(r.karte.length, 1);
  assert.equal(r.karte[0].fn, 'Carla');
  assert.equal(r.karte[0].tel, '111');
});

test('[vcard@4] leer, Müll, keine Karte mit FN → null ohne Wurf', () => {
  for (const x of ['', null, undefined, 'nur Müll', 'BEGIN:VCARD\nEND:VCARD', 'BEGIN:VCARD\nTEL:1\nEND:VCARD', 42]) {
    assert.equal(vcard(x), null, JSON.stringify(x));
  }
  const gross = 'x'.repeat(10 * 1024 * 1024);
  assert.equal(vcard(gross), null);
  assert.equal(vcard(':\n'.repeat(100000) + ';;;;\n'.repeat(100000)), null);
});

test('[vcard@4·Rot] Eigenschaftsnamen __PROTO__/CONSTRUCTOR werden nie Schlüssel und verändern nichts', () => {
  const t = 'BEGIN:VCARD\n__PROTO__:x\nCONSTRUCTOR:y\nPROTOTYPE:z\n__proto__.polluted:1\npolluted:1\nFN:Eve\nEND:VCARD';
  const r = vcard(t);
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  assert.ok(Object.keys(r).every((k) => TOP_VCARD.includes(k)), Object.keys(r).join());
  assert.ok(Object.keys(r.karte[0]).every((k) => KARTE_SCHLUESSEL.includes(k)));
  assert.equal(Object.getPrototypeOf(r.karte[0]), Object.prototype);
  assert.equal(r.karte[0].fn, 'Eve');
});

test('[vcard@4] höchstens 1000 Karten', () => {
  let t = '';
  for (let i = 0; i < 1500; i++) t += 'BEGIN:VCARD\nFN:K' + i + '\nEND:VCARD\n';
  const r = vcard(t);
  assert.equal(r.karte.length, 1000);
  assert.equal(r.karte[999].fn, 'K999');
});

test('[ical@1] Termine mit DATE und DATE-TIME, VALARM innen ignoriert, ungültiges Datum übersprungen', () => {
  const t = [
    'BEGIN:VCALENDAR', 'VERSION:2.0',
    'BEGIN:VEVENT', 'UID:a-1', 'DTSTART;VALUE=DATE:20270301', 'SUMMARY:Frist\\, wichtig', 'DESCRIPTION:Zeile\\nzwei\\N drei\\;\\\\',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Alarm', 'SUMMARY:Alarm', 'DTSTART:20990101', 'END:VALARM', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20271231T235900Z', 'SUMMARY:Lang', ' er Titel', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20270230', 'SUMMARY:kaputt', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:morgen', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:ohne Start', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20280229', 'END:VEVENT',
    'END:VCALENDAR', '',
  ].join('\r\n');
  const r = ical(t);
  assert.equal(r.termin.length, 3);
  assert.deepEqual(r.termin[0], { dtstart: '2027-03-01', summary: 'Frist, wichtig', description: 'Zeile\nzwei\n drei;\\', uid: 'a-1' });
  assert.deepEqual(r.termin[1], { dtstart: '2027-12-31', summary: 'Langer Titel' });
  assert.deepEqual(r.termin[2], { dtstart: '2028-02-29' });
});

test('[ical@1] leer, Müll, kein gültiger Termin → null ohne Wurf', () => {
  for (const x of ['', null, undefined, 'Müll', 'BEGIN:VEVENT\nEND:VEVENT', 'BEGIN:VEVENT\nDTSTART:20271301\nEND:VEVENT', 7]) {
    assert.equal(ical(x), null, JSON.stringify(x));
  }
  assert.equal(ical('y'.repeat(10 * 1024 * 1024)), null);
  assert.equal(ical('BEGIN:VEVENT\n'.repeat(100000)), null);
});

test('[ical@1·Rot] Eigenschaftsnamen __PROTO__/CONSTRUCTOR werden nie Schlüssel und verändern nichts', () => {
  const t = 'BEGIN:VEVENT\n__PROTO__:x\nCONSTRUCTOR:y\nPROTOTYPE:z\npolluted:1\nDTSTART:20270101\nEND:VEVENT';
  const r = ical(t);
  assert.equal(({}).polluted, undefined);
  assert.deepEqual(Object.keys(r), ['termin']);
  assert.ok(Object.keys(r.termin[0]).every((k) => TERMIN_SCHLUESSEL.includes(k)));
  assert.deepEqual(r.termin[0], { dtstart: '2027-01-01' });
});

test('[ical@1] höchstens 1000 Termine', () => {
  let t = '';
  for (let i = 0; i < 1500; i++) t += 'BEGIN:VEVENT\nDTSTART:20270101\nUID:u' + i + '\nEND:VEVENT\n';
  const r = ical(t);
  assert.equal(r.termin.length, 1000);
  assert.equal(r.termin[999].uid, 'u999');
});

test('[Leser] beide Einträge sind eingefroren, ohne Rückweg-Kennungen, in FORMAT_LESER', () => {
  for (const n of ['vcard@4', 'ical@1']) {
    const e = V.FORMAT_LESER[n];
    assert.ok(Object.isFrozen(e), n);
    assert.deepEqual(Array.from(e.fruehereKennungen), []);
    assert.equal(V.leserAufloesen(n), e);
  }
});

const hatSchreiber = (n) => !!(V.FORMAT_SCHREIBER && typeof V.FORMAT_SCHREIBER[n] !== 'undefined');

test('[Rundlauf] vcard@4: Schreibart → Leser', () => {
  assert.ok(hatSchreiber('vcard@4'), 'Schreibart vcard@4');
  const s = V.FORMAT_SCHREIBER['vcard@4'].schreib({ fn: 'A', org: 'B' }, {});
  const r = vcard(typeof s === 'string' ? s : (s && (s.text || s.inhalt)));
  assert.equal(r.karte[0].org, 'B');
  assert.equal(r.karte[0].fn, 'A');
});

test('[Rundlauf] ical@1: Schreibart → Leser', () => {
  assert.ok(hatSchreiber('ical@1'), 'Schreibart ical@1');
  const s = V.FORMAT_SCHREIBER['ical@1'].schreib({ fristen: [{ dtstart: '2027-03-01', summary: 'X' }] }, {});
  const r = ical(typeof s === 'string' ? s : (s && (s.text || s.inhalt)));
  assert.equal(r.termin[0].dtstart, '2027-03-01');
});
