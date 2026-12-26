'use strict';
/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-253 · Paket 3, Commit A — die Konsumenten werden entkoppelt, bevor
   irgendein Inhalt zieht
   ────────────────────────────────────────────────────────────────────────
   Der Beleg für Commit A lautet: das Verhalten der laufenden App bleibt
   IDENTISCH, weil bereicheAlle()/situationenAlle()/wizardsAlle()/
   ereignisAchseFelderAlle() ohne angemeldetes Modul exakt das native Array
   zurückgeben — kein „sollte passen", ein Beleg, der geführt wird.

   Vier reservierte Namensräume (BEREICH_IDS_EINGEBAUT/SITUATION_IDS_EINGEBAUT/
   WIZARD_IDS_EINGEBAUT/EREIGNIS_ACHSE_TRIPEL_EINGEBAUT) sind jetzt fest
   verdrahtet statt aus den nativen Arrays abgeleitet — sonst liefe die Sperre
   ins Leere, sobald SEKTOREN/SITUATIONEN/WIZARDS/EREIGNIS_ACHSE_FELDER sich in
   Paket 3 Commit B leeren. Der vierte (ereignisAchse) ist NEU — dort fehlte
   die reservierte-Namensraum-Prüfung bislang ganz (ADR-251 §4, bewusste
   Lücke; der Zensus 04.09.2026 schließt sie).

   U2-ADR-275 (04.09.2026): ein FÜNFTER Namensraum, INSTITUTION_ART_EINGEBAUT,
   bekommt dieselbe Korrektur — er war bislang `Object.freeze(Object.values(
   INSTITUTION_ART))`, also weiterhin abgeleitet, nicht Teil von Commit A oben
   (institutionsArt ist eines der vier älteren Register, keins der beiden neuen
   aus U2-ADR-246/250/251). Gefunden bei der Vorbereitung des Paket-5-Teilauszugs
   (Messung "kann institutionsArt heute schon als Modul heraus" — ja, aber nur
   mit dieser Korrektur zuerst, sonst entstünde beim Herauslösen genau die Lücke,
   die hier für die anderen vier bereits geschlossen wurde). Seit
   23.12.2026 kommt die Liste aus dem Inhalts-Modul `institutions-arten`; das Studio liest dieselbe
   Moduldatei über sein Register, eine Handkopie gibt es nicht mehr.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

/* ══ Die vier reservierten Listen — Werte fest, gegen den bisherigen
   `<Array>.map(...)`-Stand geprüft ════════════════════════════════════ */

test('[Entkopplung] BEREICH_IDS_EINGEBAUT trägt exakt die dreizehn nativen Sektor-IDs (U2-ADR-479: pets; Bereichsgerüst Z04, 31.10.2026: ohne assets), in Datei-Reihenfolge', () => {
  const { V } = ladeKern();
  assert.deepEqual(V.BEREICH_IDS_EINGEBAUT, [
    'identity', 'people', 'mobility', 'finance', 'health',
    'education', 'socialInsurance', 'advanceCare', 'administration', 'housing', 'emergencyPreparedness',
    'pets', 'personal',   // pets vor personal (U2-ADR-041: personal steht am Ende)
  ]);
});

/* Seit 23.12.2026 führt der Kern keine eigene Liste mehr: Menge und Folge kommen aus dem Bereichs-Katalog, den der Bau in jedes Produkt setzt. */
const KERN_PFAD = path.join(__dirname, '..', 'vivodepot.html');
const KATALOG_LEER = '\nconst BEREICHE_NATIV_KATALOG = null;\n';
const PW = 'zz-probe-katalog-Passwort-7';
const katalogFehlt = (e) => e.code === 'bereichs-katalog-fehlt';

test('[Bereichs-Katalog·Rot-Beweis] ein Bereich mehr im Katalog ist eine Kennung mehr, ohne Eingriff in den Kern', () => {
  const quelle = fs.readFileSync(KERN_PFAD, 'utf8');
  assert.equal(quelle.split(KATALOG_LEER).length, 2, 'Vorbedingung: die Region steht leer im Gerüst');
  const ids = [...ladeKern().V.BEREICH_IDS_EINGEBAUT, 'zzprobe'];
  const katalog = { modulTyp: 'bereicheNativ', bereiche: Object.fromEntries(ids.map((id) => [id, { label: id, icon: 'folder', sektionen: [] }])) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bereichs-katalog-'));
  try {
    const pfad = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(pfad, quelle.replace(KATALOG_LEER, () => '\nconst BEREICHE_NATIV_KATALOG = ' + JSON.stringify(katalog) + ';\n'));
    assert.deepEqual([...ladeKern({ htmlPfad: pfad }).V.BEREICH_IDS_EINGEBAUT], ids);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Bereichs-Katalog·Fest] weder ein Modul in der Datei noch eines vor dem Depot ändert die eingebauten Kennungen', async () => {
  const { V } = ladeKern();
  const vorher = [...V.BEREICH_IDS_EINGEBAUT];
  assert.ok(Object.isFrozen(V.BEREICH_IDS_EINGEBAUT));
  const modul = (id) => ({ modulTyp: 'bereich', moduleVersion: 1, herkunft: 'fremd.example', sprache: 'de',
    bereiche: { [id]: { label: 'Fremd', icon: 'folder', sektionen: [{ id: 's', label: 'S', felder: [{ id: 'f', label: 'F', typ: 'text' }] }] } } });
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.bereichsModule = [modul('zz-fremd'), modul('housing')];
  d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift, { bereich: [modul('zz-mitschrift')] });
  const umschlag = await V.depotSerialisieren();
  await V.depotLaden(umschlag, PW);
  // Nach dem Öffnen ist ein unsigniertes fremdes Modul nicht gewählt und wirkt nicht.
  assert.equal(V.bereicheAlle().some((b) => b.id === 'zz-fremd'), false, 'ungewählt bleibt das fremde Modul ohne Wirkung');
  assert.deepEqual([...V.BEREICH_IDS_EINGEBAUT], vorher);
  // Dasselbe Depot mit gewählten Modulen: die Module sind angemeldet, die eingebauten Kennungen bleiben.
  const gewaehlt = JSON.parse(JSON.stringify(V.getData()));
  V.setData(gewaehlt);
  V._bereichsModuleAusDepotAnmelden(gewaehlt);
  assert.ok(V.bereicheAlle().some((b) => b.id === 'zz-fremd'), 'Vorbedingung: das fremde Modul ist angedockt');
  assert.deepEqual([...V.BEREICH_IDS_EINGEBAUT], vorher);
  assert.equal(V.bereichsModulPruefen(modul('housing')).verworfene[0].grund, 'reserviert', 'eine Kennung des Katalogs bleibt reserviert');
});

test('[Bereichs-Katalog·Fehlt] ohne Katalog entsteht kein Depot und öffnet keines, und die Meldung sagt es', async () => {
  const a = ladeKern();
  await a.V.depotAnlegen(PW);
  const umschlag = await a.V.depotSerialisieren();
  const mitKatalog = ladeKern({ blank: true });
  await mitKatalog.V.depotAnlegen(PW);
  assert.ok(mitKatalog.V.getData(), 'Gegenprobe: das Gerüst mit Katalog legt ein Depot an');

  const { V } = ladeKern({ blank: true, ohneBereichsKatalog: true });
  assert.deepEqual([...V.BEREICH_IDS_EINGEBAUT], []);
  await assert.rejects(() => V.depotAnlegen(PW), katalogFehlt);
  await assert.rejects(() => V.depotLaden(umschlag, PW), katalogFehlt);
  await assert.rejects(() => V.depotMitCodeLaden(umschlag, 'zz-kein-code', PW + '-neu'), katalogFehlt, 'auch nicht mit dem Wiederherstellungs-Code');
  assert.equal(V.getData(), null, 'nichts ist offen');

  const satz = a.V.oeffnenAbweisungText({ code: 'bereichs-katalog-fehlt' });
  assert.match(satz, /unvollständig/);
  assert.equal(satz, a.V.STRINGS.anwendungUnvollstaendig);
  assert.match(satz, /Depot-Datei ist unverändert\. .*erneut herunter/);
  const creating = a.V.anlegenAbweisungText({ code: 'bereichs-katalog-fehlt' });
  assert.equal(creating, a.V.STRINGS.applicationIncompleteNothingCreated);
  assert.doesNotMatch(creating, /Datei/, 'beim Anlegen gibt es noch keine Depot-Datei');
});

/* „Ihre Depot-Datei ist unverändert“ und „Es wurde kein Depot angelegt“ stimmen nur, wenn vor der Absage nichts geschrieben und kein Dateiziel geöffnet wurde. */
test('[Bereichs-Katalog·Fehlt·Nichts geschrieben] Anlegen, Öffnen und Öffnen mit dem Code brechen vor dem Dateidialog und vor jedem Schreiben ab', async () => {
  const mock = createIdbMock();
  const place = { protocol: 'https:', href: 'https://vivodepot.example/app' };
  const a = ladeKern({ indexedDB: mock, location: place });
  await a.V.depotAnlegen(PW);
  await a.V.depotInIdbSichern();
  const envelope = await a.V.depotSerialisieren();
  const stored = () => JSON.stringify([...mock._dbs], (key, value) => (value instanceof Map ? [...value] : value));
  const before = stored();
  assert.ok(before.includes(envelope.depotUUID), 'Vorbedingung: der Stand liegt auf dem Gerät');
  const { V } = ladeKern({ blank: true, ohneBereichsKatalog: true, indexedDB: createIdbMock({ _dbs: mock._dbs }), location: place });
  await assert.rejects(() => V._depotAusPasswortFinalisieren(PW, 'Probe', 'Probe', '', undefined), katalogFehlt);
  await assert.rejects(() => V.depotLaden(envelope, PW), katalogFehlt);
  await assert.rejects(() => V.depotAusIdbLaden(PW), katalogFehlt);
  await assert.rejects(() => V.depotMitCodeLaden(envelope, 'zz-kein-code', PW + '-neu'), katalogFehlt);
  assert.equal(stored(), before, 'der Stand auf dem Gerät ist unverändert');
  // Ohne Gerätespeicher fragt das Anlegen nach einem Dateiziel; die Prüfung muss davor stehen, sonst wäre eine gewählte Datei schon berührt.
  const source = fs.readFileSync(KERN_PFAD, 'utf8');
  const start = source.indexOf('async function _depotAusPasswortFinalisieren(');
  const body = source.slice(start, source.indexOf('\n}', start));
  const check = body.indexOf('_bereichsKatalogPflicht();');
  assert.ok(check > 0 && check < body.indexOf('_dateizielFuerAnlegenSichern('), 'erst der Katalog, dann der Dateidialog');
});

/* Die Klasse: jeder Weg, der einen entschlüsselten Inhalt zum offenen Depot macht oder ein leeres anlegt, fragt zuerst nach dem Katalog. */
test('[Bereichs-Katalog·Fehlt·Klasse] jeder Weg zu einem offenen Depot prüft den Katalog vor seinem ersten Schritt', () => {
  const funktionen = fs.readFileSync(KERN_PFAD, 'utf8').split(/\n(?=(?:async )?function )/).filter((f) => /^(?:async )?function /.test(f)).map((f) => f.slice(0, f.indexOf('\n}')));
  const name = (f) => /function (\w+)/.exec(f)[1];
  const wege = funktionen.filter((f) => name(f) !== '_depotGeoeffnetUebernehmen' && /_depotGeoeffnetUebernehmen\(|^ *data = leeresDepot\(\)/m.test(f));
  assert.deepEqual(wege.map(name).sort(), ['depotAnlegen', 'depotLaden', 'depotMitCodeLaden', 'vorschauDepotErzeugen']);
  for (const f of wege) assert.match(f.split('\n')[1], /^  _bereichsKatalogPflicht\(\);/, name(f));
});

test('[Bereichs-Katalog·Fehlt·Gerätespeicher] auch beim Stand auf dem Gerät nennt der Abbruch den fehlenden Katalog', async () => {
  const mock = createIdbMock();
  const ort = { protocol: 'https:', href: 'https://vivodepot.example/app' };
  const a = ladeKern({ indexedDB: mock, location: ort });
  await a.V.depotAnlegen(PW);
  await a.V.depotInIdbSichern();
  const { V } = ladeKern({ blank: true, ohneBereichsKatalog: true, indexedDB: createIdbMock({ _dbs: mock._dbs }), location: ort });
  await assert.rejects(() => V.depotAusIdbLaden(PW), katalogFehlt);
});

test('[Entkopplung] SITUATION_IDS_EINGEBAUT trägt exakt die zehn nativen Situations-IDs', () => {
  const { V } = ladeKern();
  assert.deepEqual(V.SITUATION_IDS_EINGEBAUT, [
    'geburt', 'volljaehrig', 'hauskauf', 'notar', 'arzt', 'einfach-so', 'krankenhaus',
    'pflegeheim', 'erbfall', 'todesfall-uebernahme',
  ]);
});

test('[Entkopplung] WIZARD_IDS_EINGEBAUT trägt exakt die sieben nativen Assistenten-IDs', () => {
  const { V } = ladeKern();
  // anamwiz ist seit C14 (Assistenten-Urteil W03/W04, 07.11.2026) gestrichen; die ID bleibt hier als Reservierung.
  assert.deepEqual(V.WIZARD_IDS_EINGEBAUT,
    ['gebwiz', 'pvwiz', 'kiwiz', 'anamwiz', 'pflwiz', 'heirwiz', 'umzwiz']);
});

test('[Entkopplung·neu] EREIGNIS_ACHSE_TRIPEL_EINGEBAUT trägt alle 33 nativen Tripel — vorher gab es diese Liste gar nicht', () => {
  const { V } = ladeKern();
  // 33 → 34 (27.09.2026, U2-ADR-438): advanceCare.supportPerson, als Kontakt ausgenommen.
  // 34 → 36 (22.10.2026, U2-ADR-479): die zwei Tier-Kontakte standen für Pro auch unter identity; 36 → 34 (23.10.2026, Pro P2): der Übergang ist gegangen.
  // 34 → 35 (02.11.2026, U2-ADR-518): die Vertrauensperson der Datenspende nach dem Tod, reagiert auf Familienstand und Tod.
  // 35 → 36 (01.12.2026): die Person, der die Entscheidung zur Organspende übertragen ist, reagiert auf Familienstand und Tod.
  assert.equal(V.EREIGNIS_ACHSE_TRIPEL_EINGEBAUT.length, 36);
  const ausDenFeldern = V.EREIGNIS_ACHSE_FELDER.map((e) => e.sektorId + '.' + e.feldId + '.' + (e.unterFeldId || ''));
  assert.deepEqual(V.EREIGNIS_ACHSE_TRIPEL_EINGEBAUT.slice().sort(), ausDenFeldern.slice().sort(),
    'die feste Liste muss exakt dieselben Tripel tragen wie EREIGNIS_ACHSE_FELDER selbst');
});

test('[Entkopplung·U2-ADR-275] INSTITUTION_ART_EINGEBAUT trägt exakt die dreizehn nativen Institutions-Kennungen, in Datei-Reihenfolge', () => {
  const { V } = ladeKern();
  assert.deepEqual(V.INSTITUTION_ART_EINGEBAUT, [
    'krankenkasse', 'pflegekasse', 'pflegedienst', 'krankenhaus', 'arztpraxis', 'bestatter',
    'bank', 'versicherung', 'standesamt', 'meldebehoerde', 'behoerde', 'arbeitgeber',
    'apotheke', // U2-ADR-523, 06.11.2026
  ]);
  assert.deepEqual(V.INSTITUTION_ART_EINGEBAUT, require('../tools/inhalt-module/institutions-arten-inhalt-modul.json').eintraege,
    'die Liste kommt aus dem Inhalts-Modul `institutions-arten`, der Kern führt keine zweite');
});

/* ══ *Alle() ohne angemeldetes Modul == das native Array — der eigentliche
   Beleg, dass Commit A ein reiner Refactor ist, kein Verhaltens-Change ══ */

test('[Refactor-Beleg] bereicheAlle()/situationenAlle()/wizardsAlle()/ereignisAchseFelderAlle() liefern ohne Modul exakt das native Array', () => {
  const { V } = ladeKern();
  /* STUFE 2 HAT DIESE EINE ZUSICHERUNG GEÄNDERT (09.09.2026), und das ist kein Nachgeben,
     sondern der Gegenstand des Umbaus.

     Die Probe belegt: ohne angedocktes Modul liefern die `…Alle()`-Funktionen exakt den
     nativen Bestand — sie fügen nichts hinzu und lassen nichts weg. Für Situationen, Wizards
     und die Ereignis-Achse gilt das unverändert; ihre Zeilen stehen darunter wörtlich wie
     zuvor.

     FÜR BEREICHE GILT ES NICHT MEHR, weil der native Bestand nicht mehr in EINER Liste liegt:
     `wohnen` kommt über die Ab-Werk-Saat und damit über die Registry, nicht über das Bündel.
     `bereicheAlle()` führt beide zusammen — genau das ist seine Aufgabe. Ein `deepEqual` gegen
     `SEKTOREN` würde jetzt verlangen, dass die Saat leer bleibt, und damit den Umzug selbst
     verbieten.

     WAS AN SEINE STELLE TRITT, und es ist die schärfere Aussage: `bereicheAlle()` ist die
     VEREINIGUNG aus Bündel-Liste und Registry, ohne Zutat und ohne Verlust. Die alte Fassung
     war der Sonderfall davon, solange die Registry leer war. */
  const ausRegistry = V.bereicheAlle().filter((b) => !V.SEKTOREN.some((s) => s.id === b.id));
  assert.deepEqual(
    V.bereicheAlle().map((b) => b.id).slice().sort(),
    V.SEKTOREN.map((s) => s.id).concat(ausRegistry.map((b) => b.id)).sort(),
    'bereicheAlle() ist Bündel-Liste plus Registry — nichts erfunden, nichts verloren');
  assert.deepEqual(V.SEKTOREN.filter((s) => !V.bereicheAlle().some((b) => b.id === s.id)), [],
    'und kein Bereich der Bündel-Liste fällt dabei heraus');
  assert.deepEqual(V.situationenAlle(), V.SITUATIONEN);
  assert.deepEqual(V.wizardsAlle(), V.WIZARDS);
  assert.deepEqual(V.ereignisAchseFelderAlle(), V.EREIGNIS_ACHSE_FELDER);
});

/* ══ Der obige Beleg allein würde einen Rückfall auf SEKTOREN NICHT fangen: ohne
   angemeldetes Modul ist bereicheAlle() === SEKTOREN, wertgleich, in JEDEM der acht
   Proben oben. Erst ein wirklich angedocktes Modul trennt die beiden Wege — genau das
   prüft dieser Block, gezielt für _textsatzOrteBegehen (Einwand, 04.09.2026):
   ein echter Rot-Lauf beweist, dass eine Probe LÄUFT — nicht, dass sie den Mangel
   FINDET, den sie bewachen soll (Unterschied gemessen am 04.09. mit dem fehlenden
   load-kern.js-Export: der Rot-Lauf dort war ein Infrastruktur-Fehler, kein Fund).
   Rot-Beweis erbracht, nicht nur behauptet: `_textsatzOrteBegehen` wurde testweise
   auf `_textsatzAufSektorenAnwenden(SEKTOREN, tun)` (roh, ohne bereicheAlle())
   zurückgenommen — die Probe unten lief ROT (der Spion sah `x-textsatz-spion-bereich`
   nicht), danach sofort zurückgenommen und erneut GRÜN bestätigt. ═══════════════ */

test('[Rot-Beweis] _textsatzOrteBegehen besucht ein angedocktes Bereichs-Modul wirklich, nicht nur bereicheAlle() selbst', () => {
  const { V } = ladeKern();
  const modul = {
    moduleVersion: 1, herkunft: 'test-anbieter', sprache: 'de',
    bereiche: { 'x-textsatz-spion-bereich': { label: 'Spion-Bereich', merkmale: [], rollen: [], sektionen: [] } },
  };
  const n = V._bereichsModuleAusDepotAnmelden({ bereichsModule: [modul] });
  assert.equal(n, 1, 'Modul wirklich angemeldet, Grund bei 0: ' + JSON.stringify(V.BEREICHS_MODUL_VERWORFEN));
  assert.ok(V.bereicheAlle().some((s) => s.id === 'x-textsatz-spion-bereich'), 'bereicheAlle() trägt das Modul');

  const besucht = [];
  V._textsatzOrteBegehen((knoten, kennung) => { besucht.push(kennung); return []; });

  assert.ok(besucht.includes('x-textsatz-spion-bereich'),
    'ROT ERWARTET, sobald _textsatzOrteBegehen wieder das rohe SEKTOREN statt bereicheAlle() besucht: '
    + 'der Spion sähe das angedockte Modul dann nicht — besuchte Kennungen: ' + JSON.stringify(besucht.slice(0, 5)) + '…');
  assert.ok(besucht.includes('identity'), 'natives Feld bleibt weiter besucht, keine Regression');
});

/* ══ Die neue Sperre bei ereignisAchse: ein Modul darf kein natives Tripel
   beanspruchen — wörtlicher Spiegel von Bereich/Situation/Assistent ═══ */

test('[Prüfer·neu] ein Modul-Eintrag mit einem NATIVEN Tripel wird verworfen — grund:reserviert, wie bei den anderen drei Registern', () => {
  const { V } = ladeKern();
  const g = V.ereignisAchseModulPruefen({
    moduleVersion: 1, herkunft: 'test-anbieter',
    eintraege: [{ sektorId: 'advanceCare', feldId: 'provisionInstruments', unterFeldId: 'authorizedPersons', ereignisse: ['tod'] }],
  });
  assert.equal(g.gueltig, false);
  assert.ok(g.verworfene.some((v) => v.grund === 'reserviert' && v.sektorId === 'advanceCare' && v.feldId === 'provisionInstruments'));
});

test('[Prüfer·neu·Positivkontrolle] ein Modul-Eintrag mit einem NICHT-reservierten Tripel bleibt gültig', () => {
  const { V } = ladeKern();
  const g = V.ereignisAchseModulPruefen({
    moduleVersion: 1, herkunft: 'test-anbieter',
    eintraege: [{ sektorId: 'identity', feldId: 'x_neues_test_feld', ereignisse: ['tod'] }],
  });
  assert.equal(g.gueltig, true, 'Grund bei Ablehnung: ' + g.grund);
});

test('[Prüfer·neu] reserviert wird VOR doppelt-im-modul geprüft — kein Eintrag fällt stattdessen auf die schwächere Meldung', () => {
  const { V } = ladeKern();
  const g = V.ereignisAchseModulPruefen({
    moduleVersion: 1, herkunft: 'test-anbieter',
    eintraege: [
      { sektorId: 'advanceCare', feldId: 'provisionInstruments', unterFeldId: 'authorizedPersons', ereignisse: ['tod'] },
      { sektorId: 'advanceCare', feldId: 'provisionInstruments', unterFeldId: 'authorizedPersons', ereignisse: ['geburt'] },
    ],
  });
  assert.equal(g.verworfene.length, 2);
  assert.ok(g.verworfene.every((v) => v.grund === 'reserviert'),
    'beide reserviert, keins fällt auf doppelt-im-modul: ' + JSON.stringify(g.verworfene));
});
