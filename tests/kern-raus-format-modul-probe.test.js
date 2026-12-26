'use strict';
/* Kern leeren, Formate (19.12./22.12.2026; Entscheidung „Alles raus aus dem Kern“): Formate und ihre Zuordnungstabellen kommen aus
   Format-Modulen. Abnahme: ein neues Format (Export, Import, Zuordnung) entsteht allein durch ein Modul, der Kern bleibt, wie er ist.
   Der Kern trägt keine Format-Tabelle, das nackte Gerüst bietet kein Format an, auch kein eigenes. Ein Modul mit unbekannter Mechanik oder
   doppelter Kennung wird verworfen. Ein Format-Modul aus dem Depot kann keine Kennung belegen, die ein Modul ab Werk trägt (U2-ADR-145 Nr. 5). */
const { test } = require('node:test');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const mitBibliothekenLesen = (datei) => listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(datei));   // wie der Bau: Bibliotheken und Listen
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const QUELLE = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(KERN));
const PROBE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'kern-raus', 'probe-format-modul.json'), 'utf8'));
const PROBE_IMPORT = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'kern-raus', 'probe-karten-format-modul.json'), 'utf8'));
const PROBE_ZUORDNUNG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'kern-raus', 'probe-zuordnung-modul.json'), 'utf8'));
const region = (name) => new RegExp('(/\\* ' + name + ':BEGIN \\*/\\n)[\\s\\S]*?(/\\* ' + name + ':END \\*/)');
const inRegion = (text, name, module) => text.replace(region(name), (_, a, e) => a + 'const ' + name + ' = ' + JSON.stringify(module) + ';\n' + e);
// The core is read while it loads, so its folder goes at once. It then does not stay behind when the process ends early.
const abgelegt = (text, options) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-raus-k5-'));
  try {
    const p = path.join(folder, 'vivodepot.html');
    fs.writeFileSync(p, text);
    return ladeKern({ htmlPfad: p, ...options }).V;
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
};

// Das nackte Gerüst mit genau diesen Format-Modulen in den Regionen; der Kern selbst bleibt, wie er ist.
function geruestMit(module, zuordnungen = []) {
  return abgelegt(inRegion(inRegion(QUELLE, 'AB_WERK_FORMAT_EINTRAEGE', module), 'AB_WERK_FORMAT_ZUORDNUNGEN', zuordnungen));
}

test('[Kern raus K5] der Kern trägt keine Format-Tabelle mehr', () => {
  const muster = /^const (\w*FORMATE|FHIR_IPS_MAPPING|VC_\w+_MAPPING|XOEV_VERWALTUNG_MAPPING|EDCI_BILDUNG_MAPPING|VCARD_MAPPING|XMELD_IDENTITAET_MAPPING|XPS_STERBEFALL_ZUORDNUNG|IPS_VORSORGE_ABBILDUNG|_FORMAT_SCHREIBER_LUECKEN)\b/m;
  assert.equal((muster.exec(QUELLE) || [''])[0], '');
  // Beide Regionen sind im Kern leer; gefüllt werden sie erst im Produktbau.
  for (const name of ['AB_WERK_FORMAT_EINTRAEGE', 'AB_WERK_FORMAT_ZUORDNUNGEN']) assert.match(region(name).exec(QUELLE)[0], new RegExp('\\nconst ' + name + ' = Object\\.freeze\\(\\[\\]\\);\\n'));
  // Rot-Beweis: eine Tabelle, die in den Kern zurückkehrt, fällt auf.
  assert.equal(muster.test(QUELLE + '\nconst EXPORT_FORMATE = Object.freeze([]);'), true);
});

test('[Kern raus K5] das nackte Gerüst bietet kein Format an, auch kein eigenes', () => {
  const V = geruestMit([]);
  assert.equal(V.formatListe('export').length, 0);
  assert.equal(V.formatListe('import').length, 0);
  for (const k of ['fhir-ips', 'vcard', 'plan-blatt']) assert.equal(V.formatZuordnung(k).length, 0, k);
});

test('[Kern raus K5] ein zusätzliches Format-Modul wirkt, ohne Kern-Änderung', () => {
  const V = geruestMit([PROBE]);
  const f = V.formatListe('export').find((x) => x.id === 'probe-visitenkarte');
  assert.ok(f, 'das Probe-Format steht in der Export-Liste');
  assert.equal(V.EXPORT_FORMAT_BY_ID['probe-visitenkarte'], f);
  assert.equal(f.label, V.STRINGS.exportVcardLabel);
  assert.equal(f.dateibasis, 'Probe_Visitenkarte');
  assert.equal(f.baue, V.FORMAT_MECHANIK['vcard-identitaet.baue@1']);
  assert.equal(typeof f.baue, 'function');
});

test('[Kern raus K5] ein neues Import-Format entsteht allein durch ein Modul: Erkennung und Ziel stehen als Angaben darin', () => {
  const V = geruestMit([PROBE_IMPORT]);
  const f = V.IMPORT_FORMAT_BY_ID['probe-karten'];
  assert.ok(f, 'das Probe-Format steht in der Import-Liste');
  const datei = 'X-PROBE-KARTEN:1\nBEGIN:VCARD\nVERSION:4.0\nFN:Mira Muster\nTEL:030 1\nEND:VCARD\n';
  assert.equal(f.erkennen(datei), true);
  assert.equal(f.erkennen(datei.replace('X-PROBE-KARTEN', 'X-ANDERES')), false);
  const liste = f.parse(datei).listen[0];
  assert.deepEqual([liste.sektorId, liste.feldId, liste.eintraege.length], ['people', 'contactPersons', 1]);
  assert.match(JSON.stringify(liste.eintraege), /Mira Muster/);
  // Rot-Beweis: ohne das Modul gibt es das Format nicht.
  assert.equal(geruestMit([]).IMPORT_FORMAT_BY_ID['probe-karten'], undefined);
});

test('[Kern raus K5] eine neue Zuordnung entsteht allein durch ein Modul und steuert die Ausgabe', async () => {
  const V = abgelegt(inRegion(ladeKern().html, 'AB_WERK_FORMAT_ZUORDNUNGEN', [PROBE_ZUORDNUNG]));
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  V.sektorFeldSetzen('identity', 'givenName', 'Mira');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-02-03');
  assert.deepEqual(V.baueAusMapping('identity', V.formatZuordnung('probe-zuordnung'), { sensibel: true }), { probe: { rufname: 'Mira', tag: '1950-02-03' } });
});

test('[Kern raus K5·Reservierung] ein Format-Modul aus dem Depot kann keine Kennung belegen, die ein Modul ab Werk trägt', () => {
  const V = ladeKern().V;
  const fremd = (format) => ({ modulTyp: 'format', moduleVersion: 1, sprache: 'de', format, richtung: 'export', sektor: 'identity', label: 'Fremd',
    quelle: 'datensatz', zuordnung: [{ feld: 'givenName', ziel: 'a' }] });
  assert.equal(V.formatModulPruefen(fremd('frei-erfunden')).gueltig, true, 'Vorbedingung: das Modul ist sonst gültig');
  const ids = new Set(['export', 'import'].flatMap((r) => V.formatListe(r).flatMap((f) => [f.id].concat(f.fruehereKennungen || []))));
  assert.ok(ids.size >= 30 && ids.has('json') && ids.has('vivodepot-datensatz') && ids.has('fhir-ips'), 'Vorbedingung: eigene und Standardformate');
  for (const id of ids) assert.equal(V.formatModulPruefen(fremd(id)).grund, 'reserviert', id);
  // Rot-Beweis: reserviert ist genau, was ab Werk mitkommt. Ohne die Module (das nackte Gerüst) fragt die Prüfung ins Leere.
  assert.notEqual(geruestMit([]).formatModulPruefen(fremd('fhir-ips')).grund, 'reserviert');
});

test('[Kern raus K5·Reservierung] auch die Kennung eines verworfenen Moduls ab Werk bleibt reserviert, in beiden Richtungen', () => {
  const nurImport = { modulTyp: 'formatEintrag', format: 'probe-nur-import', moduleVersion: 1,
    import: { reihe: 1, id: 'probe-nur-import', fruehereKennungen: ['probe-import-alt@1'], akzeptiert: '.json', parse: { wandler: 'gibt-es-nicht@1' } } };
  const nurExport = { modulTyp: 'formatEintrag', format: 'probe-nur-export', moduleVersion: 1,
    export: { reihe: 1, id: 'probe-nur-export', fruehereKennungen: ['probe-export-alt'], baue: { wandler: 'gibt-es-nicht@1' } } };
  const kennungen = ['probe-nur-import', 'probe-import-alt', 'probe-nur-export', 'probe-export-alt'];
  const fremd = (format, richtung) => ({ modulTyp: 'format', moduleVersion: 1, sprache: 'de', format, richtung, sektor: 'identity', label: 'Fremd',
    quelle: 'datensatz', zuordnung: [{ feld: 'givenName', ziel: 'a' }] });
  const text = inRegion(ladeKern().html, 'AB_WERK_FORMAT_EINTRAEGE', [nurImport, nurExport]);
  const V = abgelegt(text);
  assert.equal(V.formatListe('import').length + V.formatListe('export').length, 0, 'Vorbedingung: beide Module sind verworfen');
  assert.equal(V.FORMAT_MODUL_VERWORFEN.filter((v) => v.grund === 'mechanik').length, 2);
  for (const k of kennungen) {
    for (const richtung of ['import', 'export']) for (const name of [k, k + '@7']) assert.equal(V.formatModulPruefen(fremd(name, richtung)).grund, 'reserviert', richtung + ' ' + name);
  }
  assert.equal(V.formatModulPruefen(fremd('frei-erfunden', 'export')).gueltig, true, 'eine freie Kennung bleibt frei');
  // Rot-Beweis: ohne die Prüfung gegen die Moduldaten (Stand davor: nur die gebauten Einträge) sind dieselben Kennungen frei.
  const pruefung = /^ {2}if \(formatKennungenAbWerk\(\)\.some\(.*\n/m;
  assert.match(text, pruefung);
  const davor = abgelegt(text.replace(pruefung, ''));
  for (const k of kennungen) assert.equal(davor.formatModulPruefen(fremd(k, 'export')).gueltig, true, k);
});

// Bau über dieselben Wege wie die Auslieferung; die Module kommen aus dem Rezept privat-de.
const VP = require('../tools/lib/vier-produkte.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const PRIVAT = VP.PRODUKTE.find((p) => p.slug === 'privat-de');
const istFormat = (m) => m.modulTyp === 'formatEintrag' || m.modulTyp === 'formatZuordnung';
const lesen = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const inhaltDerRegion = (text, name) => JSON.parse(new RegExp('const ' + name + ' = (\\[.*\\]);').exec(region(name).exec(text)[0])[1]);
const kennungenIn = (text) => ({ formate: inhaltDerRegion(text, 'AB_WERK_FORMAT_EINTRAEGE').map((m) => m.format).sort(),
  zuordnungen: inhaltDerRegion(text, 'AB_WERK_FORMAT_ZUORDNUNGEN').map((m) => m.zuordnung).sort() });
const SOLL = { formate: VP.FORMAT_EINTRAG_PFADE.map(lesen).filter((m) => m.modulTyp === 'formatEintrag').map((m) => m.format).sort(),
  zuordnungen: VP.FORMAT_EINTRAG_PFADE.map(lesen).filter((m) => m.modulTyp === 'formatZuordnung').map((m) => m.zuordnung).sort() };
const VOR_DEPOT = (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n';

test('[Kern raus K5·Bau] ohne Format-Module baut kein Produkt, auch nicht ohne eine einzelne Zuordnungstabelle', () => {
  const alle = VP.modulDateienFuer(PRIVAT).map((p) => ({ roh: lesen(p), basisname: path.basename(p) }));
  const bauen = (module, kern = QUELLE) => P.produktTextErzeugen(kern, { modulauswahl: [], vorDepotKonfigurationInhaltFn: VOR_DEPOT, unsignierteModule: module });
  assert.doesNotThrow(() => bauen(alle), 'Vorbedingung: mit allen Modulen baut es');
  assert.throws(() => bauen(alle.filter((m) => !istFormat(m.roh))), /fehlen die Format-Module \(formatEintrag\)/);
  assert.throws(() => bauen(alle.filter((m) => m.roh.modulTyp !== 'formatEintrag')), /fehlen die Format-Module \(formatEintrag\)/);
  // Die Tabelle der Formate, die der Kern selbst ruft: ohne sie nennt der Bau die Rolle, nicht irgendeinen Grund.
  const ohneRufe = alle.map((m) => { if (m.roh.zuordnung !== 'format-angaben') return m; const roh = JSON.parse(JSON.stringify(m.roh)); delete roh.zeilen['called-formats'].document; return { ...m, roh }; });
  assert.throws(() => bauen(ohneRufe), /called-formats: no format for the role document, not built\.$/);
  // Dasselbe für jedes Produkt des Stands, auch für die eine Fassung des öffentlichen Zuschnitts: ohne diese Zeile läge kein Dokument mehr ab.
  assert.ok(VP.PRODUKTE.length >= 1);
  for (const produkt of VP.PRODUKTE) {
    const module = VP.modulDateienFuer(produkt).map((p) => ({ roh: lesen(p), basisname: path.basename(p) }));
    assert.doesNotThrow(() => bauen(module), produkt.slug);
    delete module.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen['called-formats'].document;
    assert.throws(() => bauen(module), /called-formats: no format for the role document, not built\.$/, produkt.slug);
  }
  assert.throws(() => bauen(alle.filter((m) => m.roh.zuordnung !== 'vcard' || m.roh.modulTyp !== 'formatZuordnung')), /fehlen Zuordnungstabellen.*: vcard$/);
  // Rot-Beweis: die Verweigerung hängt an der Region des Kerns. Ein Kern ohne sie (vor dem 22.12.2026) baut ohne die Module wie bisher.
  let alt = QUELLE.replace(/\bformatZuordnung\('/g, "formatZuordnungAlt('").replace(/\bformatAngaben\(/g, 'formatAngabenAlt(').replace('/* FORMAT-CODE:BEGIN', '/* FORMAT-CODE-ALT:BEGIN')
    .replace(/\b(_sheetNameKnown|neededSentences|_countryUserAssigned)\(/g, '$1Earlier(').replaceAll("kernel.productText('icalendar', 'calendar')", "kernel.productTextEarlier('icalendar', 'calendar')").replaceAll("kernel.productText('csv', 'separator')", "kernel.productTextEarlier('csv', 'separator')");
  for (const name of ['AB_WERK_FORMAT_EINTRAEGE', 'AB_WERK_FORMAT_ZUORDNUNGEN']) alt = alt.replace(region(name), 'const ' + name + ' = [];\n');
  assert.doesNotThrow(() => bauen(alle.filter((m) => !istFormat(m.roh)), alt));
});

test('[Kern raus K5·Bau] a kernel of today that lost a region is refused, whatever the recipe names; a delivered kernel is not', () => {
  const all = VP.modulDateienFuer(PRIVAT).map((p) => ({ roh: lesen(p), basisname: path.basename(p) }));
  const build = (kernel, without = []) => P.produktTextErzeugen(kernel, { modulauswahl: [], vorDepotKonfigurationInhaltFn: VOR_DEPOT, unsignierteModule: all.filter((m) => !without.includes(m.roh.modulTyp)) });
  const lose = (kernel, names) => names.reduce((t, name) => { assert.match(t, region(name), name); return t.replace(region(name), () => 'const ' + name + ' = [];\n'); }, kernel);
  const ENTRIES = ['AB_WERK_FORMAT_EINTRAEGE', 'formatEintrag'], TABLES = ['AB_WERK_FORMAT_ZUORDNUNGEN', 'formatZuordnung'];
  for (const lost of [[ENTRIES], [TABLES], [ENTRIES, TABLES]]) {
    const kernel = lose(QUELLE, lost.map((l) => l[0])), types = lost.map((l) => l[1]);
    const message = new RegExp('lacks the region for ' + types.join(', ') + ', not built\\.$');
    assert.throws(() => build(kernel), message, 'the whole recipe');
    assert.throws(() => build(kernel, types), message, 'a recipe without these modules hides nothing');
  }
});

test('[Kern raus·Bau] a region under its earlier name is filled in its place, as in every delivered kernel', () => {
  const today = P.AB_WERK_REGIONEN.find((r) => typeof r.earlier === 'string');
  assert.equal(today.earlier, 'AB_WERK_IPS_BEGLEITTEXT');
  const all = VP.modulDateienFuer(PRIVAT).map((p) => ({ roh: lesen(p), basisname: path.basename(p) }));
  const build = (kernel) => P.produktTextErzeugen(kernel, { modulauswahl: [], vorDepotKonfigurationInhaltFn: VOR_DEPOT, unsignierteModule: all }).text;
  const rename = (text, name) => text.replaceAll(today.kennung, name);
  assert.equal(build(rename(QUELLE, today.earlier)), rename(build(QUELLE), today.earlier), 'the same product, only the name differs');
  assert.throws(() => build(rename(QUELLE, 'AB_WERK_OTHER')), /AB_WERK_BEGLEITTEXT fehlt/, 'red proof: any other name is refused');
});

test('[Kern raus·Bau] one region today, two in a delivered kernel: each place gets the object that kernel reads', () => {
  const all = VP.modulDateienFuer(PRIVAT).map((p) => ({ roh: lesen(p), basisname: path.basename(p) }));
  const place = (name) => '/* ' + name + ':BEGIN */\nconst ' + name + ' = null;\n/* ' + name + ':END */';
  const build = (names) => P.produktTextErzeugen(QUELLE.replace(region('AB_WERK_DOKUMENTE'), () => 'const AB_WERK_DOKUMENTE = [];\n' + names.map(place).join('\n') + '\n'),
    { modulauswahl: [], vorDepotKonfigurationInhaltFn: VOR_DEPOT, unsignierteModule: all }).text;
  const inside = (text, name) => JSON.parse(new RegExp('const ' + name + ' = (\\{.*\\});').exec(region(name).exec(text)[0])[1]);
  const text = build(['AB_WERK_DOKUMENTE_DE', 'AB_WERK_KI_KORPUS']);
  const file = (test) => all.map((m) => m.roh).find((m) => m.modulTyp === 'dokumente' && test(m.dokumente));
  assert.deepEqual(inside(text, 'AB_WERK_DOKUMENTE_DE').dokumente, file((d) => d.pvBmj).dokumente);
  const own = inside(text, 'AB_WERK_KI_KORPUS');
  assert.deepEqual(own.kiKorpus, file((d) => d.kiKorpus).dokumente.kiKorpus);
  assert.equal(own.modulTyp, 'kiKorpus');
  assert.throws(() => build(['AB_WERK_DOKUMENTE_DE']), /AB_WERK_KI_KORPUS/, 'red proof: a kernel that lost one of the two places is refused');
});

test('[Kern leeren·Bau] ohne die Form der Kennungssysteme oder ohne die Plätze der Bereichsseite baut kein Produkt', () => {
  const bauen = (aendern) => {
    const module = VP.modulDateienFuer(PRIVAT).map((p) => ({ roh: lesen(p), basisname: path.basename(p) }));
    aendern(module.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen, module.find((m) => m.roh.inhalt === 'bereich-ablauf').roh.eintraege);
    return P.produktTextErzeugen(QUELLE, { modulauswahl: [], vorDepotKonfigurationInhaltFn: VOR_DEPOT, unsignierteModule: module });
  };
  assert.doesNotThrow(() => bauen(() => {}), 'Vorbedingung: mit beiden Angaben baut es');
  for (const f of [(z) => { delete z.kennungsarten; }, (z) => { z.kennungsarten = {}; }, (z) => { z.kennungsarten.systemForm = '^($'; }, (z) => { z.kennungsarten.systemForm = 'https?://'; }]) {
    assert.throws(() => bauen(f), /Form der Kennungssysteme .* nicht gebaut/, String(f));
  }
  for (const f of [(z, a) => { delete a.geruestPlaetze; }, (z, a) => { a.geruestPlaetze = []; }, (z, a) => { a.geruestPlaetze[1].id = 'A1'; }, (z, a) => { delete a.geruestPlaetze[3].satz; }]) {
    assert.throws(() => bauen(f), /Plätze der Bereichsseite .* nicht gebaut/, String(f));
  }
});

test('[Kern leeren·Bau] Wörter ohne Ersatz im Kern: fehlt eines im Modul, baut kein Produkt', () => {
  const bauen = (aendern) => {
    const module = VP.modulDateienFuer(PRIVAT).map((p) => ({ roh: lesen(p), basisname: path.basename(p) }));
    aendern(module.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen, module.find((m) => m.roh.modulTyp === 'textsatz' && m.roh.texte['strings:feldAutosaveAnsageFeld.text']).roh.texte);
    return P.produktTextErzeugen(QUELLE, { modulauswahl: [], vorDepotKonfigurationInhaltFn: VOR_DEPOT, unsignierteModule: module });
  };
  assert.doesNotThrow(() => bauen(() => {}), 'Vorbedingung: mit allen Wörtern baut es');
  for (const [zeile, feld] of [['depotdatei', 'fachKennung'], ['depotdatei', 'kreisOhneKennung'], ['medikationsplan', 'kurzname'], ['pdf', 'quelleOhneAngabe']]) {
    assert.throws(() => bauen((z) => { delete z[zeile][feld]; }), new RegExp('Angabe ' + zeile + '\\.' + feld + ' .* nicht gebaut'));
  }
  // A kind of held credential without its identifier, or without the sentence that says where to have it checked.
  for (const remove of [(k) => { delete k.package; }, (k) => { delete k.texte.pruefstelle; }]) {
    assert.throws(() => bauen((z) => { remove(z.bildungsnachweis.arten[1]); }), /Arten gehaltener Nachweise .* nicht gebaut/, String(remove));
  }
  assert.throws(() => bauen((z) => { z.depotdatei.fachKennung = 'Fach 7 '; }), /depotdatei\.fachKennung/, 'eine Ziffer im Wort verschöbe die Nummer');
  assert.throws(() => bauen((_, t) => { delete t['strings:feldAutosaveAnsageFeld.text']; }), /feldAutosaveAnsageFeld\.text .* nicht gebaut/);
  assert.throws(() => bauen((_, t) => { t['strings:feldAutosaveAnsageMehrere.text'] = '{n} gespeichert'; }), /feldAutosaveAnsageMehrere\.text .* nicht gebaut/);
});

test('[Kern leeren] Fachkennung und Dateiname eines Kreises bleiben, wie sie waren; das Wort steht im Modul', () => {
  const { V } = ladeKern();
  assert.equal(V.ZERFALL_FACH_KENNUNG(3), 'Fach 3');
  assert.match(V.empfaengerDateiname({ id: 'abcd-1' }), /-ABCD\.jwe$/);
  assert.match(V.empfaengerDateiname({ id: 'xyz' }), /-KREIS\.jwe$/);
  assert.doesNotMatch(QUELLE, /'(?:Fach |KREIS|BMP|PDF|Antrag\.pdf)'(?: \+ n\b|\)| \})/);
});

test('[Kern raus K5·Bau] eine Auswahl, die keine Format-Module nennt, bekommt sie beim Konfektionieren dazu', () => {
  const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
  const bauen = (dateien) => {
    const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-raus-k5-bau-'));
    try {
      const r = konfektionieren({ ziel, slug: 'probe', modulauswahl: [], vorDepotKonfigurationInhaltFn: VOR_DEPOT, unsignierteModulDateien: dateien });
      return fs.readFileSync(path.join(r.ordner, 'vivodepot.html'), 'utf8');
    } finally { fs.rmSync(ziel, { recursive: true, force: true }); }
  };
  const ohne = VP.modulDateienFuer(PRIVAT).filter((p) => !istFormat(lesen(p)));
  assert.deepEqual(kennungenIn(bauen(ohne)), SOLL);
  // Nennt die Auswahl ein Format selbst, bleibt es bei einem Modul dieser Kennung.
  const vcard = VP.FORMAT_EINTRAG_PFADE.find((p) => /vcard-identitaet-format-modul\.json$/.test(p));
  assert.deepEqual(kennungenIn(bauen(ohne.concat(vcard))), SOLL);
});

test('[Kern raus K5·Bau] das Gerüst der Modul-Apps trägt dieselben Formate wie privat-de', () => {
  const PE = require('../tools/lib/pages-erzeugnis.js');
  const wegB = PE.geruestMitErscheinungsbild();
  assert.deepEqual(kennungenIn(wegB), kennungenIn(PE.produktFuerPages('privat-de')));
  assert.deepEqual(kennungenIn(wegB), SOLL);
  const V = abgelegt(wegB);
  assert.deepEqual([V.formatListe('export').length, V.formatListe('import').length], [13, 29]);
  assert.deepEqual(V.FORMAT_MODUL_VERWORFEN, []);
  // Rot-Beweis: das Gerüst mit dem Erscheinungsbild allein (Stand davor) trägt die Regionen leer.
  const bild = P.AB_WERK_REGIONEN.find((r) => r.modulTyp === 'erscheinungsbild');
  const davor = P._regionNutzlastSetzen(QUELLE, bild, lesen(VP.ERSCHEINUNGSBILD_AB_WERK_PFAD), 'vivodepot.html');
  assert.match(region('AB_WERK_FORMAT_EINTRAEGE').exec(davor)[0], /= Object\.freeze\(\[\]\);/);
  assert.equal(abgelegt(davor).formatListe('export').length, 0);
});

test('[Module app·Build] the module app gives out a PDF and knows the conditions, like the product', () => {
  const PE = require('../tools/lib/pages-erzeugnis.js');
  const built = PE.geruestMitErscheinungsbild(), product = PE.produktFuerPages('privat-de');
  const target = /^const PDF_SCHUTZLISTE_SOLL = ([^\n]*);$/m;
  assert.notEqual(target.exec(built)[1], 'null');
  assert.equal(target.exec(built)[1], target.exec(product)[1]);
  const conditions = region('AB_WERK_BEDINGUNGSKATALOG');
  assert.equal(conditions.exec(built)[0], conditions.exec(product)[0]);
  const bytes = (text) => new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog' + text + ' >>\nendobj\n%%EOF');
  const harmless = { output: () => bytes('').buffer };
  const V = abgelegt(built, { Blob });   // the sandbox has only an empty stand-in for Blob
  assert.equal(V.pdfBlobGeprueft(harmless).size, bytes('').length);
  assert.deepEqual([...V.ausgabeInhaltPruefen(bytes(' /JavaScript 2 0 R'), 'application/pdf').aktiv], ['skript'], 'an active one is still refused');
  assert.equal(V.bedingungskatalog().eintraege.length, 5);
  // Red proof: without the target of the build no PDF is given out.
  assert.throws(() => abgelegt(built.replace(target, 'const PDF_SCHUTZLISTE_SOLL = null;')).pdfBlobGeprueft(harmless));
});

test('[Module app·Originals] the module app takes in a medical document as an original, and is not built without the module of the types', async () => {
  const PE = require('../tools/lib/pages-erzeugnis.js');
  const V = abgelegt(PE.geruestMitErscheinungsbild());
  await V.depotAnlegen('probe-passwort-1');
  const profiles = { lab: 'http://hl7.eu/fhir/laboratory/StructureDefinition/Bundle-eu-lab', 'lab-myhealth': 'http://fhir.ehdsi.eu/laboratory/StructureDefinition/Bundle-lab-myhealtheu',
    hdr: 'http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr', ips: 'http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips' };
  for (const [type, profile] of Object.entries(profiles)) {
    const text = JSON.stringify({ resourceType: 'Bundle', type: 'document', meta: { profile: [profile] }, entry: [{ resource: { resourceType: 'Composition', title: 'Beispiel' } }] });
    const id = V.importAutoritativDokument(text), entry = V.getData().mappe.find((m) => m.id === id);
    assert.deepEqual([entry.autoritativ, entry.sensibel, V._autoritativKlartext(entry)], [true, true, text], type);
  }
  const leaflet = path.join(__dirname, '..', 'tools', 'epi-packungsbeilage-dokumenttyp-modul.json');
  assert.throws(() => PE.geruestMitErscheinungsbild({ originalsPaths: [] }), /no check module that names the types of originals.*not built/);
  assert.throws(() => PE.geruestMitErscheinungsbild({ originalsPaths: [leaflet] }), /key of the saved identifier \(store\).*not built/);
});


/* The legal area (2026-12-23): what the kernel no longer carries comes from the recipe's module, and the kernel reads it only when it is built in. */
test('[Module app·Legal area] age of majority, retention of a child file, address line, IBAN and renamed offices are as in privat-de', () => {
  const PE = require('../tools/lib/pages-erzeugnis.js');
  const built = PE.geruestMitErscheinungsbild(), product = PE.produktFuerPages('privat-de');
  const names = ['_volljaehrigAb', '_kindPodFristJahre', '_kindPodFristFehlt', 'minderjaehrigkeit', '_anschriftTeileNachRegel', '_stellenHeute', 'pruefzifferHinweis'];
  const read = (text) => {
    const Z = abgelegt(text, { zusatzBindungen: names }).__zusatz;
    return JSON.parse(JSON.stringify({ age: Z._volljaehrigAb(), years: Z._kindPodFristJahre(), missing: Z._kindPodFristFehlt(),
      child: Z.minderjaehrigkeit({ geburtsdatum: '2015-03-01', birthDate: '2015-03-01' }, new Date('2026-12-23')),
      address: Z._anschriftTeileNachRegel('Musterweg 12 a', '10115 Berlin'), offices: Z._stellenHeute(),
      iban: ['DE89370400440532013000', 'DE88370400440532013000'].map((v) => Z.pruefzifferHinweis('finance', 'accounts', v, 'iban')) }));
  };
  const got = read(built);
  assert.deepEqual(got, read(product));
  assert.deepEqual([got.age, got.years, got.missing], [18, 6, false]);
  assert.deepEqual(got.address, { street: 'Musterweg', houseNumber: '12 a', postalCode: '10115', city: 'Berlin' });
  assert.deepEqual(got.offices, { BMJ: 'BMJV', BZgA: 'BIÖG' });
  assert.deepEqual([got.iban[0], got.iban[1].art], [null, 'iban']);
  for (const name of ['AB_WERK_RECHTSRAUM_PRODUKT', 'AB_WERK_RECHTSRAUM_TEXTSATZ']) assert.equal(region(name).exec(built)[0], region(name).exec(product)[0], name);
  // Red proof: with the place empty, as before, nothing of it is left.
  const before = read(built.replace(region('AB_WERK_RECHTSRAUM_PRODUKT'), (_, a, e) => a + 'const AB_WERK_RECHTSRAUM_PRODUKT = [];\n' + e));
  assert.deepEqual([before.age, before.years, before.missing, before.address, before.offices, before.iban], [null, null, true, {}, {}, [null, null]]);
});

test('[Module app·Legal area] without exactly one module of the legal area nothing is built; another one is taken as named', () => {
  const PE = require('../tools/lib/pages-erzeugnis.js');
  const own = PE.legalAreaOfRecipe('privat-de'), law = own.filter((m) => m.roh.modulTyp === 'rechtsraum');
  assert.throws(() => PE.geruestMitErscheinungsbild({ legalArea: own.filter((m) => !law.includes(m)) }), /exactly one module of the legal area/);
  assert.throws(() => PE.geruestMitErscheinungsbild({ legalArea: own.concat(law) }), /exactly one module of the legal area/);
  assert.throws(() => PE.geruestMitErscheinungsbild({ recipe: 'no-such-recipe' }), /unknown recipe/);
  const other = JSON.parse(JSON.stringify(law[0]));
  other.roh.rechtsraum = 'XA'; other.roh.regeln.volljaehrigAb = 19;
  const built = PE.geruestMitErscheinungsbild({ legalArea: [other] });
  assert.deepEqual(PE.legalAreasIn(built), ['XA']);
  assert.deepEqual(PE.legalAreasIn(QUELLE), []);
  // The packing tool never swaps the legal area of an app without a word.
  const { legalAreaKept, MODULE_APPS_UNTERPFAD } = require('../tools/modul-app-packen.js');
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-area-')), folder = path.join(target, MODULE_APPS_UNTERPFAD, 'probe');
  fs.mkdirSync(folder, { recursive: true });
  const findings = (named) => { const list = []; legalAreaKept(target, 'probe', 'privat-de', list, named); return list; };
  assert.deepEqual(findings(false), []);
  fs.writeFileSync(path.join(folder, 'vivodepot.html'), built);
  assert.match(findings(false)[0], /carries the legal area XA/);
  assert.deepEqual(findings(true), []);
  fs.rmSync(target, { recursive: true, force: true });
});

test('[Kern raus K5] unbekannte Mechanik und belegte Kennung werden verworfen, nicht geraten', () => {
  const fremd = JSON.parse(JSON.stringify(PROBE));
  fremd.format = fremd.export.id = 'probe-fremd';
  fremd.export.baue = { wandler: 'gibt-es-nicht@1' };
  const ohneAngabe = JSON.parse(JSON.stringify(PROBE_IMPORT));
  ohneAngabe.format = ohneAngabe.import.id = 'probe-ohne-angabe';
  delete ohneAngabe.import.erkennen.mit.eines;
  const json = (reihe) => ({ modulTyp: 'formatEintrag', format: 'json', moduleVersion: 1, import: { reihe, id: 'json', akzeptiert: '.json' } });
  const V = geruestMit([fremd, ohneAngabe, json(0), json(1)]);
  assert.equal(V.formatListe('export').some((x) => x.id === 'probe-fremd'), false);
  assert.ok(V.FORMAT_MODUL_VERWORFEN.some((v) => v.format === 'probe-fremd' && v.grund === 'mechanik'));
  assert.ok(V.FORMAT_MODUL_VERWORFEN.some((v) => v.format === 'json' && v.grund === 'doppelt'));
  assert.equal(V.formatListe('import').filter((x) => x.id === 'json').length, 1);
  assert.ok(V.FORMAT_MODUL_VERWORFEN.some((v) => v.format === 'probe-ohne-angabe' && v.grund === 'mechanik'), 'eine fehlende Pflichtangabe des Bausteins');
});

test('[Kern raus K5] das Produkt trägt alle gezogenen Formate (Format-Module gleich dem Werkzeug)', () => {
  const V = ladeKern().V;
  assert.equal(V.formatListe('export').length, 13);
  assert.equal(V.formatListe('import').length, 29);
  const zuordnungen = fs.readdirSync(path.join(__dirname, '..', 'tools', 'format-module')).filter((n) => /^zuordnung-.*-modul\.json$/.test(n));
  assert.ok(zuordnungen.length >= 11);
  for (const n of zuordnungen) assert.ok(Object.keys(V.formatZuordnung(n.replace(/^zuordnung-|-modul\.json$/g, ''))).length > 0, n);
  assert.deepEqual(V.FORMAT_MODUL_VERWORFEN, []);
});

/* Die festen Angaben der Formate (Zielbereich, Hinweissatz, Titel und Codes nach dem Standard) stehen in der Tabelle `format-angaben`. */
const ANGABEN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'format-module', 'zuordnung-format-angaben-modul.json'), 'utf8'));
const gefragteAngaben = (text) => [...new Set([...text.matchAll(/\bformat(?:Angaben|Bereich)\('([a-z0-9-]+)'\)/g)].map((m) => m[1]))].sort();

test('[Kern raus W03·Angaben] der Kern fragt genau die Formate, deren Angaben das Modul trägt', () => {
  const gefragt = gefragteAngaben(QUELLE), zeilen = Object.keys(ANGABEN.zeilen).sort();
  assert.deepEqual(gefragt.filter((k) => !zeilen.includes(k)), [], 'jede gefragte Zeile steht im Modul');
  /* Eine Zeile, die der Kern nicht beim Namen nennt, liest er über ihr Merkmal (`scan`, `personImport`, `answer`, `wurzel`, `arten`, `checkRejections`) oder über die Kennung, die ein
     Format-Modul als `format` oder `zuordnung` nennt. Eine Zeile ohne beides läse niemand. */
  const genannt = new Set();
  (function sammeln(o) { if (!o || typeof o !== 'object') return; for (const k of ['format', 'zuordnung']) if (typeof o[k] === 'string') genannt.add(o[k]); Object.values(o).forEach(sammeln); })(
    [...VP.FORMAT_EINTRAG_PFADE.map((p) => lesen(p).export || lesen(p).import), ANGABEN.zeilen]);
  // Dazu die Zeile, die ihre Begriffsquelle nennt (`bundle.termSource`), und die Quelldatei des Formats (`kernel.settings`).
  Object.values(ANGABEN.zeilen).forEach((z) => { if (z.bundle && z.bundle.termSource) genannt.add(z.bundle.termSource); });
  const quellen = path.join(__dirname, '..', 'formats');
  const ausQuellen = fs.readdirSync(quellen).filter((n) => n.endsWith('.js')).flatMap((n) => [...fs.readFileSync(path.join(quellen, n), 'utf8').matchAll(/\bkernel\.settings\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  assert.ok(ausQuellen.length, 'Nicht-leer-Wache: die Quelldateien nennen Zeilen');
  ausQuellen.forEach((k) => genannt.add(k));
  // Dazu die Zeile mit dem Namen einer Quelldatei: der Kern reicht diesen Namen an die Funktionen der Datei weiter und liest darunter die Sätze zu einer
  // Ablehnung (`rejections`) und den Titel eines Termins (`texte.dueDate`).
  const dateien = lesen(path.join(quellen, 'formats.json')).files.map((f) => f.format);
  // A text that the file of the format asks for by its name (`kernel.productText`) counts for that file.
  const texts = fs.readdirSync(quellen).filter((n) => n.endsWith('.js')).flatMap((n) => [...fs.readFileSync(path.join(quellen, n), 'utf8').matchAll(/\bkernel\.productText\('([a-z0-9-]+)', '(\w+)'\)/g)].map((m) => m[1] + '.' + m[2]));
  // The same for a whole row whose texts the file asks for in the language of the surface (`kernel.surfaceText`).
  fs.readdirSync(quellen).filter((n) => n.endsWith('.js')).forEach((n) => [...fs.readFileSync(path.join(quellen, n), 'utf8').matchAll(/\bkernel\.surfaceText\('([a-z0-9-]+)'/g)].forEach((m) => genannt.add(m[1])));
  const unterDateiname = (k, z) => dateien.includes(k) && !!(z.rejections || (z.texte && (z.texte.dueDate || Object.keys(z.texte).some((x) => texts.includes(k + '.' + x)))));
  const ungelesen = (z) => Object.keys(z).filter((k) => !gefragt.includes(k) && !['scan', 'personImport', 'answer', 'wurzel', 'arten', 'checkRejections'].some((m) => z[k][m]) && !genannt.has(k) && !unterDateiname(k, z[k]));
  assert.deepEqual(ungelesen(ANGABEN.zeilen), []);
  assert.deepEqual(ungelesen({ verwaist: { rejections: { x: 'y' } }, icalendar: { texte: { x: 'y' } } }), ['verwaist', 'icalendar'], 'Rot-Beweis: der Name einer Datei allein reicht nicht, eine Ablehnung ohne Datei auch nicht');
  assert.deepEqual(ungelesen({ ...ANGABEN.zeilen, verwaist: {} }), ['verwaist'], 'Rot-Beweis: eine Zeile, die niemand liest');
  // Rot-Beweis: ein Format ohne Angaben fällt auf.
  assert.ok(gefragteAngaben(QUELLE + "\nconst x = formatBereich('erfunden');\n").includes('erfunden'));
});

test('[Kern raus W03·Angaben] der Zielbereich folgt dem Modul, ohne Kern-Änderung; kein Hinweissatz steht noch im Kern', () => {
  const anders = JSON.parse(JSON.stringify(ANGABEN));
  Object.assign(anders.zeilen['bildungsnachweis'], { sektor: 'work', feld: 'probeFeld' });
  const abWerk = ladeKern().html;
  const mit = JSON.parse(JSON.stringify(ladeKern().V.AB_WERK_FORMAT_ZUORDNUNGEN)).map((m) => (m.zuordnung === 'format-angaben' ? anders : m));
  assert.equal(mit.filter((m) => m === anders).length, 1, 'Vorbedingung: das Produkt trägt die Tabelle genau einmal');
  const gelesen = (text, datei) => {
    return JSON.parse(JSON.stringify(abgelegt(text).readFormat('edci-europass-extern', datei).felder));
  };
  const badge = { '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'EuropeanDigitalCredential'],
    credentialSubject: { hasClaim: [{ title: { en: 'Probe-Abschluss' } }] } };
  assert.deepEqual(gelesen(inRegion(abWerk, 'AB_WERK_FORMAT_ZUORDNUNGEN', mit), JSON.stringify(badge)), [{ sektorId: 'work', feldId: 'probeFeld', wert: 'Probe-Abschluss' }]);
  assert.deepEqual(gelesen(abWerk, JSON.stringify(badge)), [{ sektorId: 'education', feldId: 'qualifications', wert: 'Probe-Abschluss' }]);
  for (const a of Object.values(ANGABEN.zeilen)) for (const k of ['hinweis', 'hinweisVertretung', 'standard']) if (a[k]) assert.equal(QUELLE.includes(a[k]), false, 'steht noch im Kern: ' + a[k]);
});

test('[Kern raus W03·Codes] Beziehungen, Vertretung und Familienstand kommen aus dem Modul; im Kern steht keiner ihrer Codes', () => {
  const { V } = ladeKern();
  const z = ANGABEN.zeilen;
  assert.deepEqual(Object.keys(V.BEZIEHUNGS_CODES), Object.keys(z.beziehungen.codes), 'dieselben Codes in derselben Folge');
  for (const [c, e] of Object.entries(z.beziehungen.codes)) {
    assert.deepEqual([V.BEZIEHUNGS_CODES[c].system, V.BEZIEHUNGS_CODES[c].displayEn], [e.system, e.displayEn], c);
    assert.equal(V.BEZIEHUNGS_CODES[c].text, V.STRINGS[z.beziehungen.texte[c]], c + ': Beschriftung aus dem Textsatz');
  }
  assert.deepEqual(JSON.parse(JSON.stringify(V.VERTRETUNG_ROLECODES)), z.vertretung.rollen);
  const gespeichert = (w) => V._wertAusText(V.feldDefFuer('identity', 'maritalStatus'), w);
  const stand = (xml) => (V.readFormat('xmeld', xml).felder.find((f) => f.feldId === 'maritalStatus') || {}).wert;
  for (const [code, wort] of Object.entries(z['xmeld-identitaet'].familienstand)) {
    const xml = (w) => '<personendaten><vorname>Probe</vorname><familienstand><code>' + w + '</code></familienstand></personendaten>';
    assert.equal(stand(xml(code)), gespeichert(wort), code);
    assert.equal(stand(xml(code.toLowerCase())), gespeichert(wort), code + ' klein geschrieben');
    assert.equal(stand(xml('constructor')), 'constructor', 'unbekannt bleibt Freitext');
  }
  for (const wort of ["'spouse'", "'DPOWATT'", "'RESPRSN'", "'custodian'", 'iso-21089-lifecycle', "LP: 'eingetragene"]) assert.equal(QUELLE.includes(wort), false, 'steht noch im Kern: ' + wort);
});
