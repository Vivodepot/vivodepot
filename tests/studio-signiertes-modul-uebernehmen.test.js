'use strict';
const { studioLesefassung } = require('./studio-lesefassung.js');   // Wortlaut-Proben lesen die Texte aus dem Studio-Textsatz an ihrer Stelle
/* Posten G (30.11.2026): „Signiertes Modul übernehmen“ im Studio, Schrittleiste und Schritt 2 (Ergebnis laden).
   Gehalten:
     · der Dialog hat EIN Dateifeld (mehrere Dateien) und ist vom Start aus erreichbar; beide Dialoge zeigen die
       Schrittleiste Einreichung · Ergebnis laden · Signiertes Modul;
     · jede Datei wird an ihrem Format erkannt: Ergebnis der Signierstelle, Antragsdatei, Zertifikat; alles andere nicht;
     · die Abhakliste nennt die Antragsdatei nur, solange das Ergebnis die Modulsignatur nicht selbst trägt;
     · Einreichungsnummer, Modul und Datum stehen nur, wenn eine geladene Datei sie trägt;
     · ein abgelehntes Ergebnis zeigt Grund und Fundstelle, kein Weiter;
     · ein Zertifikat, das nicht bestätigt wird oder zu einem anderen Schlüssel gehört als die Antragsdatei, gilt nicht.
   Rot-Beweis: ohne Dateien kein Kopf und kein Weiter; Ergebnis und Antragsdatei verschiedener Einreichungen; fremder Schlüssel.
   Die Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { ladeGenerator, GEN_PATH } = require('./load-generator.js');

const rein = (x) => JSON.parse(JSON.stringify(x));
const ANTRAG_ID = '0123456789abcdef0123456789abcdef';
const b64u = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64url');
const JWS_MODUL = b64u({ alg: 'EdDSA' }) + '.' + b64u({ id: 'erbrecht-de', titel: 'Erbrecht Deutschland', moduleVersion: 2 }) + '.' + 'c2ln';
const ZERT = b64u({ alg: 'EdDSA' }) + '.' + b64u({ vc: {} }) + '.' + 'c2ln';
const ERGEBNIS_SIGNIERT = { format: 'vivodepot-signierstelle-ergebnis/1', antragId: ANTRAG_ID, signiert: true,
  signierstelleVermerk: { jws: JSON.stringify({ payload: 'dmVybWVyaw', signatures: [{ protected: 'e30', signature: 'c2ln' }, { protected: 'e30', signature: 'c2ln' }] }), zertifikatJws: ZERT }, zeit: '2026-12-02T09:00:00Z' };
const ERGEBNIS_ABGELEHNT = { format: 'vivodepot-signierstelle-ergebnis/1', antragId: ANTRAG_ID, signiert: false,
  grund: 'urteil-abgewiesen', fundstellen: ['R-QUELLE-01', 'R-BLOCK-03'], zeit: '2026-12-02T09:00:00Z' };
const ANTRAG = { format: 'vivodepot-herausgeber-antragsdatei/2', art: 'vorlage', antragId: ANTRAG_ID, ausstelltag: '2026-11-30',
  schluesselFingerabdruck: 'F'.repeat(43), vorlageJws: JWS_MODUL };
const leer = () => ({ ergebnis: null, ergebnisName: '', zertifikatJws: null, zertifikatName: '', zertifikatGrund: '', antrag: null, antragName: '', meldung: '' });

test('[Studio·Übernahme] ein Dateifeld, vom Start erreichbar; Schrittleiste in beiden Dialogen', () => {
  const html = studioLesefassung(fs.readFileSync(GEN_PATH, 'utf8'));
  const dlg = html.slice(html.indexOf('<dialog id="dlg-uebernahme"'), html.indexOf('</dialog>', html.indexOf('<dialog id="dlg-uebernahme"')));
  assert.ok(dlg.length > 100, 'der Dialog steht');
  assert.equal((dlg.match(/type="file"/g) || []).length, 1, 'genau ein Dateifeld');
  assert.match(dlg, /id="ub-dateien"[^>]*multiple/);
  assert.ok(html.indexOf('id="start-uebernahme"') > 0, 'Knopf im Start');
  const fertig = html.slice(html.indexOf('<dialog id="dlg-fertig"'), html.indexOf('</dialog>', html.indexOf('<dialog id="dlg-fertig"')));
  for (const teil of [dlg, fertig]) {
    const leiste = teil.slice(teil.indexOf('class="as-schritte"'), teil.indexOf('</ol>', teil.indexOf('class="as-schritte"')));
    const namen = [...leiste.matchAll(/data-en="([^"]+)">([^<]+)</g)].map((m) => m[2]);
    assert.deepEqual(namen, ['Einreichung', 'Ergebnis laden', 'Signiertes Modul']);
  }
});

test('[Studio·Übernahme] jede Datei wird an ihrem Format erkannt', () => {
  const g = ladeGenerator();
  const art = (x) => g.sandbox.uebernahmeDateiArt(typeof x === 'string' ? x : JSON.stringify(x)).art;
  assert.equal(art(ERGEBNIS_SIGNIERT), 'ergebnis');
  assert.equal(art(ERGEBNIS_ABGELEHNT), 'ergebnis');
  assert.equal(art(ANTRAG), 'antrag');
  assert.equal(art(Object.assign({}, ANTRAG, { format: 'vivodepot-herausgeber-antragsdatei/1' })), 'antrag', 'ein Antrag von früher kommt weiter zurück');
  assert.equal(art(Object.assign({}, ANTRAG, { format: 'vivodepot-herausgeber-antragsdatei/3' })), 'unlesbar');
  assert.equal(art(ZERT), 'zertifikat');
  assert.equal(art({ zertifikat: ZERT }), 'zertifikat');
  assert.equal(art(Object.assign({}, ERGEBNIS_SIGNIERT, { signierstelleVermerk: null })), 'unlesbar', 'signiert ohne Vermerk');
  assert.equal(art(Object.assign({}, ERGEBNIS_ABGELEHNT, { grund: '' })), 'unlesbar', 'abgelehnt ohne Grund');
  assert.equal(art(Object.assign({}, ANTRAG, { antragId: '' })), 'unlesbar');
  assert.equal(art('{kein'), 'unlesbar');
  assert.equal(art({ format: 'etwas-anderes/1' }), 'unlesbar');
});

test('[Studio·Übernahme] Abhakliste, Kopf aus den Dateien, Weiter erst mit allem', () => {
  const g = ladeGenerator();
  const stand = (u) => rein(g.sandbox.uebernahmeStand(Object.assign(leer(), u)));
  // Rot-Beweis: ohne Dateien steht nichts im Kopf und Weiter bleibt aus.
  const nichts = stand({});
  assert.deepEqual(nichts.kopf, []);
  assert.equal(nichts.weiter, false);
  assert.deepEqual(nichts.zeilen.map((z) => [z.art, z.da]), [['ergebnis', false], ['zertifikat', false], ['antrag', false]]);
  // Alles da: Nummer, Modul, Datum aus der Antragsdatei; Weiter.
  const alles = stand({ ergebnis: ERGEBNIS_SIGNIERT, ergebnisName: 'ergebnis.json', zertifikatJws: ZERT, zertifikatName: 'zertifikat.json', antrag: ANTRAG, antragName: 'antrag.json' });
  assert.deepEqual(alles.kopf, [['nummer', ANTRAG_ID], ['modul', 'Erbrecht Deutschland · Fassung 2'], ['eingereicht', '2026-11-30']]);
  assert.equal(alles.weiter, true);
  // Trägt das Ergebnis die Modulsignatur, entfällt die Zeile der Antragsdatei.
  const mitSig = stand({ ergebnis: Object.assign({}, ERGEBNIS_SIGNIERT, { modulSignaturJws: JWS_MODUL }), zertifikatJws: ZERT });
  assert.deepEqual(mitSig.zeilen.map((z) => z.art), ['ergebnis', 'zertifikat']);
  assert.equal(mitSig.weiter, true);
  assert.deepEqual(mitSig.kopf, [['nummer', ANTRAG_ID]], 'ohne Antragsdatei nur die Nummer aus dem Ergebnis');
  // Rot-Beweis: Ergebnis und Antragsdatei verschiedener Einreichungen.
  const fremd = stand({ ergebnis: ERGEBNIS_SIGNIERT, zertifikatJws: ZERT, antrag: Object.assign({}, ANTRAG, { antragId: 'f'.repeat(32) }) });
  assert.equal(fremd.passt, false);
  assert.equal(fremd.weiter, false);
  // Ein Zertifikat mit Grund gilt nicht.
  assert.equal(stand({ ergebnis: ERGEBNIS_SIGNIERT, zertifikatJws: ZERT, zertifikatGrund: 'abgelaufen', antrag: ANTRAG }).weiter, false);
});

test('[Studio·Übernahme·Ablehnung] Grund und Fundstelle, kein Weiter', () => {
  const g = ladeGenerator();
  const st = rein(g.sandbox.uebernahmeStand(Object.assign(leer(), { ergebnis: ERGEBNIS_ABGELEHNT })));
  assert.equal(st.abgelehnt, true);
  assert.equal(st.weiter, false);
  assert.equal(g.sandbox.uebernahmeGrundText('urteil-abgewiesen'), 'Prüfung des Moduls nicht bestanden.');
  assert.equal(g.sandbox.uebernahmeGrundText('zahlung-fehlt'), 'Keine Zahlung zur Einreichung.');
  assert.equal(g.sandbox.uebernahmeGrundText('etwas-neues'), 'Einreichung abgelehnt.');
});

test('[Studio·Übernahme·Zertifikat] bestätigt und zum Schlüssel der Antragsdatei; sonst mit Grund', async () => {
  const g = ladeGenerator();
  const U = vm.runInContext('UEBERNAHME', g.sandbox);
  const pk = { kty: 'OKP', crv: 'Ed25519', x: 'A'.repeat(43) };
  const abdruck = await g.sandbox._jwkThumbprint(pk);
  let antwort = { gueltig: true, nutzlast: { credentialSubject: { anbieterId: 'probe', publicKeyJwk: pk } } };
  g.sandbox.verifiziereProviderCredential = async () => antwort;
  g.sandbox.uebernahmeVergessen();
  assert.equal(await g.sandbox.uebernahmeDateiAufnehmen('antrag.json', JSON.stringify(Object.assign({}, ANTRAG, { schluesselFingerabdruck: abdruck }))), 'antrag');
  assert.equal(await g.sandbox.uebernahmeDateiAufnehmen('zertifikat.json', ZERT), 'zertifikat');
  assert.equal(await g.sandbox.uebernahmeDateiAufnehmen('ergebnis.json', JSON.stringify(ERGEBNIS_SIGNIERT)), 'ergebnis');
  assert.equal(await g.sandbox.uebernahmeDateiAufnehmen('notiz.txt', 'hallo'), 'unlesbar');
  assert.equal(U.zertifikatGrund, '');
  assert.equal(g.sandbox.uebernahmeRendern().weiter, true);
  // Rot-Beweis: die Antragsdatei nennt einen anderen Schlüssel.
  await g.sandbox.uebernahmeDateiAufnehmen('antrag.json', JSON.stringify(ANTRAG));
  assert.equal(U.zertifikatGrund, 'fremder-schluessel');
  assert.equal(g.sandbox.uebernahmeRendern().weiter, false);
  // Nicht bestätigt: abgelaufen.
  antwort = { gueltig: false, abgelaufen: true };
  await g.sandbox.uebernahmeDateiAufnehmen('zertifikat.json', ZERT);
  assert.equal(U.zertifikatGrund, 'abgelaufen');
});

test('[Studio·Übernahme·Modulname] ohne Titel: Art und Herkunft, nie die Kennung der Art', () => {
  const g = ladeGenerator();
  const jws = (m) => b64u({ alg: 'EdDSA' }) + '.' + b64u(m) + '.c2ln';
  const modul = (m) => rein(g.sandbox.uebernahmeStand(Object.assign(leer(), { antrag: Object.assign({}, ANTRAG, { vorlageJws: jws(m) }) })))
    .kopf.find(([k]) => k === 'modul')[1];
  assert.equal(modul({ modulTyp: 'bereich', herkunft: 'probe', moduleVersion: 1 }), 'Lebensbereich · probe · Fassung 1');
  assert.equal(modul({ modulTyp: 'rechtsraum', rechtsraum: 'AT', moduleVersion: 2 }), 'Rechtsraum · AT · Fassung 2');
  assert.equal(modul({ modulTyp: 'logikModul', id: 'x', titel: 'Erbrecht Deutschland', moduleVersion: 1 }), 'Erbrecht Deutschland · Fassung 1');
  // Rot-Beweis: eine Art ohne Kachel zeigt nur die Herkunft, nicht ihre Kennung.
  assert.equal(modul({ modulTyp: 'erscheinung', herkunft: 'probe', moduleVersion: 1 }), 'probe · Fassung 1');
});

/* Eine gewählte Datei wird nur bis 4 MB eingelesen: die Übernahme und die Entwürfe (Assistent, Logikmodul, Rechtsraum). Über der
   Grenze entsteht kein FileReader; die Übernahme nennt die Datei als nicht erkannt, der Entwurf sagt, dass sie zu groß ist.
   Rot-Beweis: eine Datei an der Grenze wird gelesen. */
test('[Studio·Übernahme·Größe] eine Datei über 4 MB wird nicht eingelesen; an der Grenze schon', async () => {
  const g = ladeGenerator();
  const GRENZE = vm.runInContext('_STUDIO_DATEI_MAX_BYTES', g.sandbox);
  assert.equal(GRENZE, 4 * 1024 * 1024);
  let gelesen = 0;
  g.sandbox.FileReader = class { readAsText() { gelesen++; this.result = '{}'; this.onload(); } };
  assert.equal(await g.sandbox.uebernahmeDateiLesen({ name: 'gross.json', size: GRENZE + 1 }), null);
  for (const [fn, status] of [['wizardEntwurfGewaehlt', 'wm-entwurf-status'], ['logikmodulEntwurfGewaehlt', 'lm-entwurf-status'],
    ['rechtsraumEntwurfGewaehlt', 'rr-entwurf-status']]) {
    const ev = { target: { files: [{ name: 'gross.json', size: GRENZE + 1 }], value: 'x' } };
    g.sandbox[fn](ev);
    assert.match(String(g.sandbox.$(status).textContent), /zu groß|too large/, fn);
    assert.equal(ev.target.value, '', fn);
  }
  assert.equal(gelesen, 0, 'über der Grenze entsteht kein Lesen');
  assert.equal(await g.sandbox.uebernahmeDateiLesen({ name: 'klein.json', size: GRENZE }), '{}');
  assert.equal(gelesen, 1, 'Rot-Beweis: an der Grenze wird gelesen');
});

/* Datumsangaben der Übernahme über den Kalendertag-Baustein (heuteLokal, _aaDatum): ein voller Zeitstempel wird geparst und als
   lokaler Tag gezeigt, ein gespeicherter Kalendertag bleibt, wie er ist. Rot-Beweis: 22:30Z ist in Berlin schon der Folgetag; aus den Zeichen geschnitten ergäbe er den Vortag. */
test('[Studio·Übernahme·Datum] Zeitstempel lokal, Kalendertag ohne Zeitzone', () => {
  const vorher = process.env.TZ;
  process.env.TZ = 'Europe/Berlin';
  try {
    const g = ladeGenerator();
    const datum = (x) => vm.runInContext('_ubDatum(' + JSON.stringify(x) + ')', g.sandbox);
    assert.equal(datum('2026-07-27T22:30:00.000Z'), '28.07.2026', 'Zeitstempel als lokaler Tag');
    assert.equal(datum('2026-07-27'), '27.07.2026', 'Kalendertag ohne Zeitzone');
    assert.equal(datum(''), '');
    assert.equal(datum('kein Datum'), '');
    vm.runInContext('LANG = "en"', g.sandbox);
    assert.equal(datum('2026-07-27T22:30:00.000Z'), '28/07/2026');
    assert.equal(datum('2026-07-27'), '27/07/2026');
  } finally {
    if (vorher === undefined) delete process.env.TZ; else process.env.TZ = vorher;
  }
});
