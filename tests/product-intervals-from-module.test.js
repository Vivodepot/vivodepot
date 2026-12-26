'use strict';
/* The intervals of the product in days (backup reminder, notice about an older version, expiry warning, upcoming appointments) come from
   the content module `product-intervals`, not from the core (23.12.2026). A missing interval would silence a warning, so no product is
   built without them.
   Rot-Beweis: the cases named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');

const KERN = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
const MODUL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'product-intervals-inhalt-modul.json'), 'utf8'));
const NAMEN = ['VERSION_HINWEIS_SCHWELLE_TAGE', 'VERSION_HINWEIS_DATEI_TAGE', 'EXPORT_ERINNERUNG_SCHWELLE_TAGE', '_BASIS_ABLAUF_WARN_TAGE', 'ERINNERUNG_TERMIN_FENSTER_TAGE', 'ERINNERUNG_AMPEL_GELB_PUFFER_MONATE'];
// Declarations of the core that set a number of days themselves.
const fixedDays = (text) => [...text.matchAll(/^(?:const|let|var) (\w*(?:TAGE|DAYS|MONATE|MONTHS))\s*=\s*\d+;/gm)].map((m) => m[1]);

test('[Intervals] the core declares no number of days itself; red proof with the old line', () => {
  assert.deepEqual(NAMEN.filter((n) => fixedDays(KERN).includes(n)), []);
  assert.deepEqual(fixedDays('var EXPORT_ERINNERUNG_SCHWELLE_TAGE = 14;\n'), ['EXPORT_ERINNERUNG_SCHWELLE_TAGE']);
});

test('[Intervals] the product keeps its intervals', () => {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  assert.deepEqual(NAMEN.map((n) => V.__zusatz[n]), [183, 30, 14, 90, 30, 2]);
});

test('[Intervals] a product with other intervals follows its own module', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'product-intervals-'));
  try {
    const text = testProduktText(KERN, { slug: 'privat-de' }), alt = JSON.stringify(MODUL.eintraege);
    assert.ok(text.includes(alt), 'precondition: the module is built in');
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, text.replace(alt, () => JSON.stringify(Object.assign({}, MODUL.eintraege, { versionNoticeDays: 10, officialTemplateExpiryWarningDays: 5 }))));
    const { V } = ladeKern({ htmlPfad: datei });
    const tag = (n) => new Date(Date.UTC(2026, 0, 1 + n, 12));
    assert.equal(V.versionHinweisFaellig(tag(12), '2026-01-01'), true);
    assert.equal(V.versionHinweisFaellig(tag(8), '2026-01-01'), false);
    assert.equal(V._basisAblaufFaellig('2026-03-01T00:00:00Z', '2026-02-01T00:00:00Z'), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Limits] a product without a limit lets nothing pass, and a shorter one counts', async () => {
  const names = ['EMPFAENGER_QR_GUELTIG_MS', 'PLACE_REQUEST_FUNCTIONS', 'productLimit'];
  const kernel = (limits) => {
    const text = testProduktText(KERN, { slug: 'privat-de' }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'product-limits-')), file = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(file, text.replace(JSON.stringify(MODUL.eintraege), () => JSON.stringify(limits)));
    try { return ladeKern({ htmlPfad: file, zusatzBindungen: names }).V; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  const read = (V) => [V.__zusatz.EMPFAENGER_QR_GUELTIG_MS, V.__zusatz.PLACE_REQUEST_FUNCTIONS['openid4vp.registration-most-seconds'](), V.__zusatz.productLimit('versionStatementMostDays'), V.__zusatz.productLimit('linkValidDays')];
  assert.deepEqual(read(kernel(MODUL.eintraege)), [86400000, 366 * 86400, 90, 7]);
  const { linkValidDays, recipientCodeValidHours, versionStatementMostDays, registrationMostDays, ...rest } = MODUL.eintraege;
  assert.deepEqual([linkValidDays, recipientCodeValidHours, versionStatementMostDays, registrationMostDays], [7, 24, 90, 366]);
  const without = kernel(rest);
  assert.deepEqual(read(without), [0, 0, 0, 0]);
  await assert.rejects(without._shlTeile('x', {}), /SHL:ohne-ablauf/, 'no link without an end');
  assert.equal((await without._shlTeile('x', { exp: 1900000000 })).exp, 1900000000, 'a named end counts');
  const before = Math.floor(Date.now() / 1000), exp = (await kernel({ ...MODUL.eintraege, linkValidDays: 1 })._shlTeile('x', {})).exp;
  assert.ok(exp - before >= 86400 && exp - before < 86400 + 60, 'the link ends after the days of the module');
});

test('[Limits · studio] the studio takes the days of a link from the same module', () => {
  const F = require('../tools/lib/studio-fertigen.js');
  assert.match(F.studioGefertigtLesen(), /"linkValidDays":7\b/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8'), /validDays: STUDIO_INHALT\.linkValidDays/);
});

test('[Intervals · build] no product is built without an interval', () => {
  const build = (change) => {
    const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
    change(module.find((m) => m.roh.inhalt === 'product-intervals').roh.eintraege);
    return P.produktTextErzeugen(KERN, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
  };
  assert.doesNotThrow(() => build(() => {}));
  for (const f of [(e) => { delete e.backupReminderDays; }, (e) => { e.versionNoticeDays = 0; }, (e) => { e.officialTemplateExpiryWarningDays = '90'; }]) assert.throws(() => build(f), /intervals missing or invalid/, String(f));
  for (const f of [(e) => { delete e.linkValidDays; }, (e) => { e.recipientCodeValidHours = 25; }, (e) => { e.versionStatementMostDays = 91; }, (e) => { e.registrationMostDays = 0; }]) assert.throws(() => build(f), /limits missing, invalid or too high/, String(f));
  assert.doesNotThrow(() => build((e) => { e.linkValidDays = 3; }), 'shorter is allowed');
});
