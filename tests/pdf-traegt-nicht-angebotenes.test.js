'use strict';
/* Befund PDF-TRAEGT-NICHT-ANGEBOTENES (22.12.2026): Dokumente und die Felder angedockter Module stehen im PDF des ganzen Depots und im
   PDF eines Bereichs, aber nicht in der Übersicht davor. Sie gehen darum mit, auch wenn die Person nichts gewählt hat, und geschützte unter
   ihnen lassen sich nicht mitgeben. Maßstab ist U2-ADR-102 §1 (Nachtrag 03.11.2026): was die Übersicht nicht zeigt, geht nicht hinaus.
   Geprüft am TEXT des erzeugten PDFs, auf dem Weg der Person: Übersicht, Häkchen, Ausgabe. Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-angebot-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\s+/g, ' ');
  } catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist rot, keine Auslassung.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function depot() {
  const k = ladeMitAusgabe({ zusatzBindungen: ['exportUebersichtModell', 'exportAuswahlEphemerAnwenden'] }), V = k.V;
  await V.depotAnlegen('pdf-angebot-pw-2026');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  V.sektorFeldSetzen('identity', 'givenName', 'Mira');
  const paul = V.personHinzufuegen({ name: 'Paul Privatius', nichtMitgeben: true }), d = V.getData();
  d.feldDefinitionen = (d.feldDefinitionen || []).concat([
    { sektorId: 'identity', feldId: 'tpl_probe_frei', typ: 'text', label: 'Vereinsname' },
    { sektorId: 'identity', feldId: 'tpl_probe_geschuetzt', typ: 'text', label: 'Mitgliedschaft', sensibel: true },
    { sektorId: 'identity', feldId: 'tpl_probe_person', typ: 'ref', entitaet: 'person', label: 'Trainer' },
    { sektorId: 'identity', feldId: 'tpl_probe_vertretung', typ: 'ref', entitaet: 'person', rolle: 'bevollmaechtigte', label: 'Vereinsvertretung' },
    { sektorId: 'identity', feldId: 'tpl_probe_liste', typ: 'liste', label: 'Kurse', unterFelder: [{ id: 'kurs', typ: 'text', label: 'Kurs' }, { id: 'notiz', typ: 'text', label: 'Notiz', sensibel: true }] }]);
  Object.assign(d.sektoren.identity, { tpl_probe_frei: 'Ruderclub Nord', tpl_probe_geschuetzt: 'Angabe 4712', tpl_probe_person: { ref: paul },
    tpl_probe_vertretung: { ref: paul }, tpl_probe_liste: [{ kurs: 'Rudern', notiz: 'Knie links' }] });
  V.dokumentAnlegen({ name: 'Mietvertrag Ahornweg', sektorId: 'identity', gueltigAb: '2024-02-03' });
  V.dokumentAnlegen({ name: 'Befund Kardiologie', sektorId: 'identity', gueltigAb: '2024-02-04', sensibel: true });
  return k;
}
/* Öffnet die Übersicht über den Knopfweg und gibt aus, was gewählt ist. `waehle` ohne Angabe: die Übersicht bleibt, wie sie aufgeht. */
async function ausgeben(k, oeffnen, waehle) {
  let dialog = null;
  k.V.ui.modal = (o) => { dialog = o; return () => {}; };
  oeffnen(k.V);
  const uebersicht = dialog.koerperHTML.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');   // vor der Ausgabe gelesen: danach kann ein weiterer Dialog kommen
  const zeilen = [...dialog.koerperHTML.matchAll(/<input type="checkbox" class="export-auswahl"[^>]*>/g)].map(([h]) => {
    const attr = (n) => (new RegExp(' ' + n + '="([^"]*)"').exec(h) || [])[1];
    return { sektor: attr('data-sektor'), feld: attr('data-feld'), aria: attr('aria-label') };
  });
  const boxen = zeilen.map((z) => ({ checked: !!(waehle && waehle(z)), getAttribute: (n) => (n === 'data-sektor' ? z.sektor : z.feld) }));
  const vorher = k.document.querySelectorAll;
  k.document.querySelectorAll = (s) => (s === '.export-auswahl' ? boxen : vorher.call(k.document, s));
  await dialog.onPrimaer(() => {});
  k.document.querySelectorAll = vorher;
  assert.equal(await warteAufDateien(k, 1, 15000), 1, 'das PDF entsteht');
  return { zeilen, uebersicht: uebersicht + zeilen.map((z) => z.aria).join(' '), text: pdfText(await k.bytes(0)) };
}
const gesamt = (V) => V.flowVollDepotPdf();
const nurVorname = (z) => z.feld === 'givenName';

test('[Nicht angeboten·Kontrolle] der gewählte Vorname steht im PDF', async () => {
  assert.ok((await ausgeben(await depot(), gesamt, nurVorname)).text.includes('Vorname: Mira'));
});
test('[Nicht angeboten·Feld] ein angedocktes Feld steht nur im PDF, wenn die Person es gewählt hat', async () => {
  assert.ok(!(await ausgeben(await depot(), gesamt, nurVorname)).text.includes('Ruderclub Nord'));
});
test('[Nicht angeboten·Dokument] ein Dokument steht nur im PDF, wenn die Person es gewählt hat', async () => {
  const { text } = await ausgeben(await depot(), gesamt, nurVorname);
  assert.ok(!text.includes('Mietvertrag Ahornweg') && !text.includes('03.02.2024'));
});
test('[Nicht angeboten·Dokumentname] der Name eines nicht freigegebenen geschützten Dokuments steht nicht im PDF', async () => {
  assert.ok(!(await ausgeben(await depot(), gesamt, nurVorname)).text.includes('Befund Kardiologie'));
});
test('[Nicht angeboten·Person] eine privat markierte Person steht nicht über ein nicht gewähltes angedocktes Feld im PDF', async () => {
  assert.ok(!(await ausgeben(await depot(), gesamt, nurVorname)).text.includes('Paul Privatius'));
});
test('[Nicht angeboten·Übersicht] die Übersicht bietet angedockte Felder und Dokumente an, geschützte gekennzeichnet', async () => {
  const { uebersicht } = await ausgeben(await depot(), gesamt, nurVorname);
  for (const w of ['Vereinsname', 'Mitgliedschaft', 'Trainer', 'Mietvertrag Ahornweg', 'Befund Kardiologie']) assert.ok(uebersicht.includes(w), 'fehlt in der Übersicht: ' + w);
});
test('[Nicht angeboten·Alles] „alles“ gewählt trägt auch die geschützten Angaben', async () => {
  const { text } = await ausgeben(await depot(), gesamt, () => true);
  for (const w of ['Ruderclub Nord', 'Angabe 4712', '03.02.2024', '04.02.2024']) assert.ok(text.includes(w), 'fehlt im PDF: ' + w);
});
test('[Nicht angeboten·Bereich] das PDF eines Bereichs trägt nichts, was seine Übersicht nicht nennt', async () => {
  const { uebersicht, text } = await ausgeben(await depot(), (V) => V.flowBereichPdf('identity'));
  assert.ok(uebersicht.includes('Vorname'), 'Kontrolle: die Übersicht nennt den Vornamen');
  for (const [name, angabe] of [['Vereinsname', 'Ruderclub Nord'], ['Trainer', 'Paul Privatius'], ['Mietvertrag Ahornweg', '03.02.2024'], ['Befund Kardiologie', 'Befund Kardiologie']]) {
    assert.ok(!text.includes(angabe) || uebersicht.includes(name), 'im PDF, aber nicht in der Übersicht: ' + name);
  }
});
test('[Nicht angeboten·Fuß] nur mit „alles“ sagt der Fuß „Vollständiger Auszug“', async () => {
  const k = await depot(), voll = k.V.STRINGS.pdfHerkunftVollstaendig.split(/[.—–]/)[0].trim();
  assert.ok((await ausgeben(k, gesamt, () => true)).text.includes(voll));
  assert.ok(!(await ausgeben(await depot(), gesamt, nurVorname)).text.includes(voll));
});
test('[Nicht angeboten·Person·gewählt] ein gewähltes angedocktes Feld nennt den Namen, mit der Rolle „Bevollmächtigte“ steht „Privat“', async () => {
  const k = await depot(), nur = (id) => (z) => z.feld === id;
  const name = (await ausgeben(k, gesamt, nur('tpl_probe_person'))).text;
  assert.ok(name.includes('Trainer: Paul Privatius') && !name.includes('Vereinsvertretung'), name);
  const rolle = (await ausgeben(await depot(), gesamt, nur('tpl_probe_vertretung'))).text;
  assert.ok(/Vereinsvertretung: Privat(?!ius)/.test(rolle) && !rolle.includes('Paul Privatius') && !rolle.includes('Trainer'), rolle);
  assert.ok(k.V.getData().sektoren.identity.tpl_probe_vertretung.ref, 'das Depot bleibt unberührt');
});
test('[Nicht angeboten·Unterfeld] ein geschütztes Unterfeld einer angedockten Liste steht einzeln zur Wahl', async () => {
  const liste = (z) => z.feld === 'tpl_probe_liste';
  const ohne = await ausgeben(await depot(), gesamt, liste);
  assert.ok(ohne.text.includes('Rudern') && !ohne.text.includes('Knie links') && ohne.uebersicht.includes('Notiz'));
  assert.ok((await ausgeben(await depot(), gesamt, (z) => liste(z) || z.feld.startsWith('liste:tpl_probe_liste'))).text.includes('Knie links'));
});
test('[Nicht angeboten·Gekennzeichnet] geschützte Dokumente und Felder sind gekennzeichnet und nicht angehakt, im ganzen Depot und im Bereich', async () => {
  const k = await depot(), marke = k.V.STRINGS.exportSchemaFestHinweis;
  for (const oeffnen of [gesamt, (V) => V.flowBereichPdf('identity')]) {
    let html = '';
    k.V.ui.modal = (o) => { html = o.koerperHTML; return () => {}; };
    oeffnen(k.V);
    for (const name of ['Mitgliedschaft', 'Befund Kardiologie']) {
      const i = html.indexOf('>' + name), zeile = html.slice(html.lastIndexOf('<input', i), html.indexOf('</label>', i));
      assert.ok(i > 0 && zeile.includes(marke) && !/ checked/.test(zeile), name);
    }
  }
});
test('[Nicht angeboten·Modelle] Vollexport und Word-Modell tragen angedockte Felder nur, wenn sie gewählt sind', async () => {
  const { V } = await depot(), Z = V.__zusatz, m = Z.exportUebersichtModell(null), alle = m.enthalten.concat(m.zurueckgehalten);
  const bei = async (wahl) => {
    let s = '';
    await Z.exportAuswahlEphemerAnwenden(alle, new Set(wahl), (o) => { s = JSON.stringify([V.vollExportJSON(o).depot.sektoren, V.docxBereichModell('identity', o)]); });
    return s;
  };
  const ohne = await bei(['identity/givenName']);
  assert.ok(ohne.includes('Mira') && !ohne.includes('Ruderclub Nord') && !ohne.includes('Paul Privatius'));
  const mit = await bei(['identity/tpl_probe_frei', 'identity/tpl_probe_person']);
  assert.ok(mit.includes('Ruderclub Nord') && mit.includes('Paul Privatius'));
});
/* Der Kasten-Satz steht nicht im Blatt. Gelesen wird die Beschriftung aus dem Textsatz: ein fester Wortlaut im Test prüfte nach einer
   Textänderung nichts mehr (23.12.2026, „Nicht mitgeschickt“ heißt „Nicht exportiert“). */
const ohneKasten = (blatt, V) => { const l = V.STRINGS.exportNichtMitgeschicktLabel; assert.ok(l && l.length > 5, 'Vorbedingung: die Beschriftung'); return !blatt.includes(l); };
test('[Nicht angeboten·Kreis] ein enger Kreis nennt eine private Person über ein angedocktes Feld nur ohne die Rolle „Bevollmächtigte“', async () => {
  const lauf = async (ohneFeld) => {
    const { V } = await depot();
    delete V.getData().sektoren.identity[ohneFeld];
    return V.empfaengerBausteineAlle().map((b) => {
      const kreis = { id: 'k', name: 'Probe', bausteine: [b.id], ausnahmen: [] };
      return { V, b, datei: JSON.stringify(V.empfaengerZuschnittModell(kreis)), blatt: JSON.stringify(V.empfaengerPdfModell(kreis).modell) };
    });
  };
  for (const { V, b, datei, blatt } of await lauf('tpl_probe_person')) {
    for (const s of [datei, blatt]) assert.equal(s.includes('Paul Privatius'), !!b.weit, b.id + ' · mit Rolle');
    if (b.bereich === 'identity') assert.ok(blatt.includes('"Privat"') && !blatt.includes('Befund Kardiologie') && ohneKasten(blatt, V), blatt);
  }
  const eigen = (await lauf('tpl_probe_vertretung')).find(({ b }) => b.bereich === 'identity');
  assert.ok(eigen.blatt.includes('Paul Privatius'), 'selbst Eingetragenes bleibt, wie beim Notfallkontakt');
});
test('[Nicht angeboten·Kreis·Rot-Beweis] steht der Kasten-Satz im Blatt, fällt die Prüfung', async () => {
  const { V } = await depot();
  const kreis = { id: 'k', name: 'Probe', bausteine: [V.empfaengerBausteineAlle().find((b) => b.bereich === 'identity').id], ausnahmen: [] };
  const modell = V.empfaengerPdfModell(kreis).modell;
  assert.equal(ohneKasten(JSON.stringify(modell), V), true);
  assert.equal(ohneKasten(JSON.stringify([modell, { label: V.STRINGS.exportNichtMitgeschicktLabel, wert: 'Befund' }]), V), false);
});
test('[Nicht angeboten·Format] trägt ein Format Dokumente und angedockte Felder nicht, stehen sie als nicht wählbar da', async () => {
  const { V } = await depot(), m = V.__zusatz.exportUebersichtModell('identity', 'sd-jwt-vc-identitaet');
  const da = m.enthalten.concat(m.zurueckgehalten).filter((e) => e.feld.startsWith('dokument:') || e.feld.startsWith('tpl_probe'));
  assert.equal(da.length, 7);
  assert.ok(da.every((e) => e.formatOhneZiel));
});
/* Kalenderdatei und ihr PDF über den Klickweg. `vorab` ist die Wahl aus „Herausgeben“ des Bereichs, `um` dreht in der Übersicht ein Häkchen um. */
async function kalenderDateien(k, vorab, um) {
  const V = k.V, modale = [], istUebersicht = (o) => /data-feld=/.test(String(o.koerperHTML || ''));
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  const box = k.document.getElementById('modal-inhalt'), vorher = box.querySelectorAll, haken = [];
  box.querySelectorAll = function (s) {
    if (!um || !String(s).startsWith('input.export-haken')) return vorher.call(this, s);
    const [sektor, feld] = um.split('/'), zeile = new RegExp('<input[^>]*data-feld="' + feld + '"[^>]*>').exec(modale[modale.length - 1].koerperHTML);
    const h = { checked: !!zeile && / checked/.test(zeile[0]), getAttribute: (n) => ({ 'data-sektor': sektor, 'data-feld': feld }[n] || null) };
    haken.push(h);
    return [h];
  };
  V.flowFormatExport('ics-vorsorge', undefined, vorab && { gewaehlt: new Set(vorab) });
  if (haken.length) { haken[0].checked = !haken[0].checked; haken[0].onchange(); }
  box.querySelectorAll = vorher;
  const uebersicht = modale.filter(istUebersicht).pop();
  if (uebersicht) await uebersicht.onPrimaer(() => {});
  const zurDatei = () => modale.find((o) => !istUebersicht(o));
  for (let i = 0; i < 200 && !zurDatei(); i++) await new Promise((r) => setTimeout(r, 10));
  const wahl = zurDatei();
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1);
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2);
  assert.ok(k.gefangen[0].name.endsWith('.ics') && k.gefangen[1].name.endsWith('.pdf'));
  return { html: uebersicht ? uebersicht.koerperHTML : '', texte: [(await k.bytes(0)).toString('utf8').replace(/\r\n /g, ''), pdfText(await k.bytes(1))] };
}
test('[Nicht angeboten·Kalender] Kalenderdatei und ihr PDF tragen nur gewählte Dokumente, auch aus anderen Bereichen', async () => {
  const k = await depot(), V = k.V;
  const anlegen = (name, sektorId, sensibel) => { V.dokumentAnlegen({ name, sektorId, gueltigAb: '2026-02-03', pruefIntervallMonate: 24, sensibel }); return sektorId + '/dokument:' + V.getData().dokumente.find((d) => d.name === name).id; };
  const ahorn = anlegen('Vollmacht Ahorn', 'advanceCare');
  for (const [n, s] of [['Vollmacht Birke'], ['Vollmacht Eibe', true]]) anlegen(n, 'advanceCare', s);
  anlegen('Ausweis Zeder', 'identity'); anlegen('Ausweis Tanne', 'identity', true);
  const { html, texte } = await kalenderDateien(k, [ahorn]);
  for (const s of texte) {
    assert.ok(s.includes('Vollmacht Ahorn') && s.includes('Ausweis Zeder'), s);
    for (const n of ['Birke', 'Eibe', 'Tanne']) assert.ok(!s.includes(n), 'in der Datei, obwohl nicht gewählt: ' + n);
  }
  const an = (name) => / checked/.test(html.slice(html.lastIndexOf('<input', html.indexOf('>' + name)), html.indexOf('>' + name)));
  assert.deepEqual(['Vollmacht Ahorn', 'Vollmacht Birke', 'Vollmacht Eibe', 'Ausweis Zeder', 'Ausweis Tanne'].map(an), [true, false, false, true, false], 'die Wahl des Bereichs gilt weiter, geschützte sind nicht angehakt');
});
/* Der Termin zum 18. Geburtstag nennt Name und Geburtstag eines Kindes. Direkt geöffnet ist er angehakt, außer das Kind ist als „Privat“ markiert;
   aus dem Bereich, dessen Übersicht ihn nicht nennt, startet er nicht angehakt. `um` dreht das Häkchen um. */
for (const [fall, privat, ausBereich, um, geht] of [['direkt', false, false, false, true], ['direkt, abgewählt', false, false, true, false], ['aus dem Bereich', false, true, false, false],
  ['aus dem Bereich, gewählt', false, true, true, true], ['privat', true, false, false, false], ['privat, gewählt', true, false, true, true], ['privat, aus dem Bereich', true, true, false, false]]) {
  test('[Nicht angeboten·Kalender·Übergabe] ' + fall + ': der Termin zum 18. Geburtstag geht ' + (geht ? 'mit' : 'nicht mit'), async () => {
    const k = await depot(), V = k.V;
    V.dokumentAnlegen({ name: 'Vollmacht Ahorn', sektorId: 'advanceCare', gueltigAb: '2026-02-03', pruefIntervallMonate: 24 });
    const p = V.personHinzufuegen({ name: 'Lea Beispiel', birthDate: '2010-05-17', nichtMitgeben: privat });
    const e = await V.subDepotAnlegen({ bezeichnung: 'Lea', inhaberin: 'Lea', verwaltungsTyp: 'verwaltet', vertreteneRegisterId: (p && p.id) || p }, 'sub-lea-2026');
    const termin = V.prueftermineUebergaben(new Date())[0], id = 'advanceCare/dokument:uebergabe-' + e.depotUUID;
    assert.ok(termin && termin.name.includes('Lea'), 'Kontrolle: der Termin entsteht');
    const vorab = ausBereich ? ['advanceCare/dokument:' + V.getData().dokumente.find((d) => d.name === 'Vollmacht Ahorn').id] : undefined;
    const { html, texte } = await kalenderDateien(k, vorab, um ? id : null);
    for (const s of texte) {
      assert.ok(s.includes('Vollmacht Ahorn'), 'Kontrolle: der Termin des Dokuments bleibt');
      assert.equal(s.includes(termin.name), geht, (geht ? 'gewählt, fehlt aber: ' : 'nicht gewählt und doch in der Datei: ') + termin.name);
    }
    assert.ok(html.includes('data-feld="' + id.split('/')[1] + '"'), 'die Übersicht nennt den Termin');
    if (privat) assert.ok(html.includes(V.STRINGS.kontaktNichtMitgebenLabel), 'die Zeile ist gekennzeichnet');
  });
}
test('[Nicht angeboten·Vollmacht] die Übersicht der KBV-Vorsorgevollmacht nennt kein angedocktes Feld und kein Dokument', async () => {
  const { V } = await depot(), d = V.getData();
  d.feldDefinitionen.push({ sektorId: 'advanceCare', feldId: 'tpl_probe_vollmacht', typ: 'text', label: 'Zusatzangabe' });
  d.sektoren.advanceCare = Object.assign({}, d.sektoren.advanceCare, { tpl_probe_vollmacht: 'Angabe 4713', dailyRoutineActivities: 'Früh aufstehen' });
  V.dokumentAnlegen({ name: 'Vollmacht Ahorn', sektorId: 'advanceCare', gueltigAb: '2026-02-03' });
  const m = V.exportUebersichtModell(null, undefined, V.formatDocumentsKennungen('kbv-pka')), felder = m.enthalten.concat(m.zurueckgehalten).map((e) => e.feld);
  assert.ok(felder.includes('dailyRoutineActivities'), 'Kontrolle: ein eingebautes Feld steht darin');
  assert.deepEqual(felder.filter((f) => /^(tpl_|dokument:)/.test(f)), []);
});
/* Verkettete Bedingung: das Tor von „Bootsklasse“ ist selbst verborgen und trägt noch einen alten Wert. Übersicht und PDF fragen beide ohne
   Geltungsbereich; fragte nur eine Seite mit, ginge ein Feld mit, das die Übersicht nicht zeigt. */
test('[Nicht angeboten·Kette] bei verketteter Bedingung bietet die Übersicht an, was das PDF trägt', async () => {
  const bereit = async () => {
    const k = await depot(), d = k.V.getData();
    d.feldDefinitionen.push({ sektorId: 'identity', feldId: 'tpl_kette_start', typ: 'text', label: 'Vereinsart' },
      { sektorId: 'identity', feldId: 'tpl_kette_tor', typ: 'text', label: 'Rudersport', verborgenWenn: { feld: 'tpl_kette_start', wert: ['Chor'] } },
      { sektorId: 'identity', feldId: 'tpl_kette_folge', typ: 'text', label: 'Bootsklasse', verborgenWenn: { feld: 'tpl_kette_tor', wert: ['', 'nein'] } });
    Object.assign(d.sektoren.identity, { tpl_kette_start: 'Chor', tpl_kette_tor: 'Altwert Sieben', tpl_kette_folge: 'Vierer Nordwind' });
    return k;
  };
  const alles = await ausgeben(await bereit(), gesamt, () => true);
  assert.ok(alles.text.includes('Chor'), 'Kontrolle: das Startfeld steht im PDF');
  for (const [name, angabe] of [['Rudersport', 'Altwert Sieben'], ['Bootsklasse', 'Vierer Nordwind']]) {
    assert.equal(alles.uebersicht.includes(name), alles.text.includes(angabe), 'Übersicht und PDF weichen ab: ' + name);
  }
  assert.ok(!alles.text.includes('Altwert Sieben') && alles.text.includes('Vierer Nordwind'), 'das Tor ist verborgen, das Folgefeld nicht');
  const k = await bereit(), { text } = await ausgeben(k, gesamt, nurVorname);
  k.V.dokumentAnlegen({ name: 'Vollmacht Ahorn', sektorId: 'identity', gueltigAb: '2026-02-03', pruefIntervallMonate: 24 });
  const ics = String(k.V.EXPORT_FORMAT_BY_ID['ics-vorsorge'].baue());
  assert.ok(ics.includes('Vollmacht Ahorn'), 'Kontrolle: der Kalender trägt einen Termin');
  for (const w of ['Altwert Sieben', 'Vierer Nordwind']) assert.ok(!text.includes(w) && !ics.includes(w), 'nicht gewählt und doch in der Ausgabe: ' + w);
});
