'use strict';
/* Freigabe zurücknehmen (Kern-Teil). Die Bürgerin nimmt einen Einmal-Link zurück, solange die Stelle ihn noch nicht abgerufen hat
   (Nachträge zu U2-ADR-183 und U2-ADR-120). Die Ablage gibt nach dem Hochladen einen Rückgabe-Text
   `vdablage1.<url als base64url>.<Lösch-Code als base64url>`. Der Kern legt den Lösch-Code am Übergabe-Eintrag ab und baut daraus
   einen Knopf, der als echter Link auf die Seite der Ablage führt; der Code steht dort im Fragment.
   Gehalten wird:
     P4  der Rückgabe-Text wird streng gelesen; die bloße Adresse geht wie bisher;
     P3  der Lösch-Code steht nie im Link an die Stelle (shlink-Nutzlast, QR);
     P5  der Eintrag entsteht immer (automatisch angelegt, ohne Angaben), trägt den Knopf, verliert mit dem Löschen den Code;
         der Vermerk „schon abgerufen“ führt zum Widerruf;
     P7  ohne Schemastufe: ein kaputtes oder fremdes `ablage`-Feld zeigt keinen Knopf, alte Einträge bleiben unverändert;
         schreibt eine ältere Fassung den Eintrag ohne `ablage` zurück, bleibt er lesbar und der Widerruf-Weg steht.
   Rot-Beweis: vor dem Bau fehlen die Funktionen (jede Probe scheitert am fehlenden Namen); die Gegenproben unten setzen den Code
   absichtlich in die Nutzlast bzw. lassen ihn beim Löschen stehen und müssen dann scheitern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'anker-pw-zuruecknehmen-123';
// The checks below search for functions; a call by name (_formatFunction) counts as a call of the function behind it.
const { resolveFormatCalls } = require('../tools/lib/format-code.js');
const KERN = resolveFormatCalls(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'));
const URL_GUT = 'https://share.vivodepot.de/holen.php?t=' + 'ab'.repeat(24);
const L_BYTES = Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 3) & 0xff);
const b64u = (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const L = b64u(L_BYTES);
const rueckgabe = (url, l) => 'vdablage1.' + b64u(Buffer.from(url, 'utf8')) + '.' + l;

function payloadAus(uri, V) {
  assert.ok(uri.startsWith(V.SHL_URI_PRAEFIX));
  return Buffer.from(uri.slice(V.SHL_URI_PRAEFIX.length).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}
const TEILE = { key: 'k'.repeat(43), label: 'Befund', exp: 1900000000, weg: 'direkt' };

/* ── P4 · Rückgabe-Text ─────────────────────────────────────────────────── */

test('[P4] bloße Adresse: geht wie bisher, ohne Lösch-Code', () => {
  const { V } = ladeKern();
  const r = V.ablageRueckgabeLesen(URL_GUT);
  assert.deepEqual({ ok: r.ok, url: r.url, loesch: r.loesch }, { ok: true, url: URL_GUT, loesch: null });
  assert.equal(r.host, 'share.vivodepot.de');
});

test('[P4] Rückgabe-Text: Adresse und Lösch-Code kommen getrennt heraus', () => {
  const { V } = ladeKern();
  const r = V.ablageRueckgabeLesen('  ' + rueckgabe(URL_GUT, L) + '\n');
  assert.equal(r.ok, true);
  assert.equal(r.url, URL_GUT);
  assert.equal(r.loesch, L);
  assert.equal(r.host, 'share.vivodepot.de');
});

test('[P4] kaputte Formen werden abgewiesen', () => {
  const { V } = ladeKern();
  const boese = {
    'falsche Fassung': 'vdablage2.' + b64u(Buffer.from(URL_GUT)) + '.' + L,
    'zwei Teile': 'vdablage1.' + b64u(Buffer.from(URL_GUT)),
    'vier Teile': rueckgabe(URL_GUT, L) + '.x',
    'Code 31 Byte': rueckgabe(URL_GUT, b64u(L_BYTES.slice(0, 31))),
    'Code 33 Byte': rueckgabe(URL_GUT, b64u(Uint8Array.from([...L_BYTES, 1]))),
    'Code mit Fremdzeichen': rueckgabe(URL_GUT, L.slice(0, 42) + '+'),
    'Code mit Polster': rueckgabe(URL_GUT, L + '='),
    'Adresse http': rueckgabe('http://share.vivodepot.de/holen.php?t=ab', L),
    // Zugangsdaten vor dem Host (a:b@…): zusammengesetzt, damit die Zeile keine Mailadresse trägt (tests/beispiel-mailadressen-example-domain.test.js).
    'Adresse mit Zugangsdaten': rueckgabe('https://a:b' + '@' + 'share.vivodepot.de/x', L),
    'Adresse zu lang': rueckgabe('https://share.vivodepot.de/' + 'a'.repeat(120), L),
    'Adresse kein base64url': 'vdablage1.!!!.' + L,
    'leer': '',
  };
  for (const [name, roh] of Object.entries(boese)) {
    assert.equal(V.ablageRueckgabeLesen(roh).ok, false, name);
  }
});

/* ── P3 · Lösch-Code nie im Link ────────────────────────────────────────── */

test('[P3] der Link an die Stelle trägt den Lösch-Code nicht', () => {
  const { V } = ladeKern();
  const r = V.shlLinkAusRueckgabe(TEILE, rueckgabe(URL_GUT, L));
  assert.equal(r.loesch, L);
  const nutzlast = payloadAus(r.uri, V);
  assert.ok(!nutzlast.includes(L), 'Lösch-Code steht nicht in der Nutzlast');
  assert.ok(!r.uri.includes(L), 'Lösch-Code steht nicht im Link');
  assert.equal(JSON.parse(nutzlast).url, URL_GUT, 'die Nutzlast trägt genau die Adresse');
});

test('[P3 Gegenprobe] setzt man den Rückgabe-Text als Adresse ein, scheitert der Bau (die Falle ist zu)', () => {
  const { V } = ladeKern();
  assert.throws(() => V.shlUriBauen(TEILE, rueckgabe(URL_GUT, L)));
});

test('[P3] der Dialog baut den Link nur aus dem Rückgabe-Text (kein zweiter Weg)', () => {
  const a = KERN.indexOf('function _linkDialog(');
  const b = KERN.indexOf('\n}\n', a);
  const rumpf = KERN.slice(a, b);
  assert.ok(rumpf.includes("_calledFormat('keyedLink', 'build-from-return')("), 'Dialog liest den Rückgabe-Text');
  assert.ok(!rumpf.includes("_calledFormat('keyedLink', 'build')"), 'der Dialog baut den Link nicht direkt');
  assert.match(rumpf, /maxlength="2[0-9]{2}"/, 'das Feld fasst den Rückgabe-Text');
});

/* ── P5 · Eintrag, Knopf, Löschen ───────────────────────────────────────── */

test('[P5] ohne Vereinbarung entsteht der Eintrag automatisch, ohne Angaben, mit dem Lösch-Code', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const kennung = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === kennung);
  assert.ok(e, 'Eintrag angelegt');
  assert.equal(e.automatisch, true);
  assert.equal(e.empfaenger, '');
  assert.equal(e.zweck, '');
  assert.deepEqual(e.ablage, { host: 'share.vivodepot.de', loesch: L });
  const html = V.uebergabeProtokollZeileHTML(e);
  assert.ok(html.includes(V.STRINGS.uebergabeOhneAngaben), 'als „ohne Angaben“ sichtbar');
  assert.ok(html.includes(V.STRINGS.uebergabeAutomatischBadge), 'als automatisch angelegt erkennbar');
  assert.ok(html.includes('</span>Befund</td>'), 'ohne Zweck steht der Umfang ohne führenden Trenner: ' + html);
  // Fremde-Durchgang 28.11.2026: das Zeichen steht abgesetzt unter dem Namen, nicht ineinander; die Überschrift des Blatts
  // kommt aus dem, was da ist, nicht aus „Noch nicht eingetragen“.
  assert.ok(html.includes(V.STRINGS.uebergabeOhneAngaben + '<br><span class="nachtrag-marker einst-hint">' + V.STRINGS.uebergabeAutomatischBadge + '</span>'), 'Zeichen abgesetzt: ' + html);
  const titel = V.uebergabeBlattTitel(e);
  assert.ok(titel.startsWith('Befund · '), 'Überschrift aus Umfang und Datum: ' + titel);
  assert.ok(!titel.includes(V.STRINGS.uebergabeOhneAngaben));
  assert.equal(V.uebergabeBlattTitel({ ...e, empfaenger: 'Praxis Dr. Muster' }), 'Praxis Dr. Muster');
  // Seit der Tabelle (U-10, 16.11.2026) stehen die Wege am Eintrag im Blatt „Ansehen“.
  const blatt = V.uebergabeEintragBlattHTML(e);
  assert.ok(blatt.includes(V.STRINGS.uebergabeOhneAngaben), 'auch im Blatt „ohne Angaben“');
  assert.ok(blatt.includes('data-uebergabe-freigabe="' + kennung + '"'), 'Knopf „Freigabe zurücknehmen“');
  assert.ok(blatt.includes('data-uebergabe-ergaenzen="' + kennung + '"'), 'Knopf „Angaben ergänzen“');
});

test('[P5] mit Vereinbarung hängt der Code am vorhandenen Eintrag, kein zweiter Eintrag', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const e = V.uebergabeProtokollEintragen({ empfaenger: 'Praxis A', zweck: 'Behandlung', umfang: 'Befund', weg: 'export:shl' });
  const k = V.uebergabeAblageVermerken({ kennung: e.kennung, host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  assert.equal(k, e.kennung);
  assert.equal(V.getData().uebergabeProtokoll.length, 1);
  assert.equal(V.getData().uebergabeProtokoll[0].ablage.loesch, L);
  assert.equal(V.getData().uebergabeProtokoll[0].automatisch, undefined, 'ein Eintrag mit Angaben bleibt einer mit Angaben');
});

test('[P5] der Knopf führt als Link auf die Ablage, der Code steht nur im Fragment', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === k);
  const href = V.uebergabeFreigabeZuruecknehmenAdresse(e);
  assert.equal(href, V.MARKEN_ADRESSEN.shlZuruecknehmen + '#' + L);
  assert.equal(new URL(href).hash, '#' + L);
  assert.equal(new URL(href).search, '', 'nichts in der Anfrage');
  assert.ok(V.MARKEN_ADRESSEN.shlZuruecknehmen.startsWith('https://share.vivodepot.de/'));
});

test('[P5] Vermerke: „zurückgenommen“ nimmt den Knopf weg; „schon abgerufen“ öffnet den Widerruf', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  const e = () => V.getData().uebergabeProtokoll.find((x) => x.kennung === k);
  V.uebergabeAblageErgebnisSetzen(k, 'zurueckgenommen');
  let html = V.uebergabeProtokollZeileHTML(e());
  assert.ok(!V.uebergabeEintragBlattHTML(e()).includes('data-uebergabe-freigabe='), 'kein Knopf mehr');
  assert.ok(html.includes(V.STRINGS.uebergabeFreigabeZurueckgenommenBadge));
  V.uebergabeAblageErgebnisSetzen(k, 'abgerufen');
  html = V.uebergabeProtokollZeileHTML(e());
  assert.ok(html.includes(V.STRINGS.uebergabeFreigabeAbgerufenBadge));
  assert.ok(V.uebergabeEintragBlattHTML(e()).includes('data-uebergabe-zuruecknehmen="' + k + '"'), 'der Widerruf bleibt am selben Eintrag');
  assert.throws(() => V.uebergabeAblageErgebnisSetzen(k, 'irgendwas'));
  const quelle = KERN.slice(KERN.indexOf('function flowUebergabeFreigabeZuruecknehmen('));
  assert.ok(quelle.slice(0, quelle.indexOf('\n}\n')).includes('flowUebergabeWiderrufErzeugen('), '„schon abgerufen“ führt zum Widerruf');
});

test('[P5] Angaben ergänzen macht aus dem automatischen einen gewöhnlichen Eintrag, der Code bleibt', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  V.uebergabeAngabenErgaenzen(k, { empfaenger: 'Praxis B', zweck: 'Zweitmeinung', umfang: 'Befund' });
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === k);
  assert.equal(e.empfaenger, 'Praxis B');
  assert.equal(e.automatisch, undefined);
  assert.equal(e.ablage.loesch, L);
  assert.throws(() => V.uebergabeAngabenErgaenzen(k, { empfaenger: '', zweck: 'x', umfang: 'y' }), /pflichtfelder/);
});

test('[P5] mit dem Eintrag verfällt der Lösch-Code; die Warnung ist mit und ohne Code dieselbe Lösch-Rückfrage', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === k);
  const ohne = V.uebergabeProtokollEintragen({ empfaenger: 'Amt', zweck: 'Antrag', umfang: 'Formular', herkunft: 'manuell' });
  // Entscheid 28.11.2026: keine Erklärung zur Ablage im Lösch-Fenster; der Zusatz entfällt an der Quelle.
  assert.equal(V.uebergabeLoeschenWarnungText(e), V.uebergabeLoeschenWarnungText(ohne));
  assert.equal(V.STRINGS.uebergabeLoeschenAblageZusatz, undefined, 'Zusatz entfällt in den Sprachmodulen');
  assert.ok(!/share\.vivodepot\.de/.test(V.uebergabeLoeschenWarnungText(e)), V.uebergabeLoeschenWarnungText(e));
  V.uebergabeProtokollLoeschen(k);
  assert.ok(!JSON.stringify(V.getData()).includes(L), 'der Code ist mit dem Eintrag weg');
});

/* 28.11.2026: Nach dem Löschen bliebe die Datei bis zum Abruf liegen, und der Code wäre weg. Darum bietet das Lösch-Fenster
   eines Eintrags mit Code das Zurücknehmen vorher an, über den vorhandenen Weg; ein Eintrag ohne Code bekommt keinen zweiten Knopf. */
const escapeVgl = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
test('[P5·Löschen] mit Code bietet das Lösch-Fenster „Freigabe zurücknehmen“ an, ohne Erklärung zur Ablage; ohne Code nicht', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  const ohne = V.uebergabeProtokollEintragen({ empfaenger: 'Amt', zweck: 'Antrag', umfang: 'Formular', herkunft: 'manuell' });
  const echt = V.ui.modal; const gesehen = [];
  V.ui.modal = (opt) => { gesehen.push(opt); return () => {}; };
  try {
    V.flowUebergabeProtokollLoeschen(k);
    V.flowUebergabeProtokollLoeschen(ohne.kennung || ohne);
  } finally { V.ui.modal = echt; }
  const [mit, ohneFenster] = gesehen;
  assert.ok(mit && mit.zweitAktion, 'mit Code: zweiter Knopf');
  // Mit Code ist das Zurücknehmen der Hauptknopf, Löschen der zweite und als unumkehrbar markiert (btn-sek-warnung).
  assert.equal(mit.primaerLabel, V.STRINGS.uebergabeFreigabeZuruecknehmenCta);
  assert.equal(mit.zweitAktion.label, V.STRINGS.uebergabeLoeschenEintragCta);
  // Neben „Freigabe zurücknehmen“ sagt der Knopf, was gelöscht wird (Entscheidung 28.11.2026); ohne Code bleibt „Löschen“.
  assert.notEqual(mit.zweitAktion.label, V.STRINGS.uebergabeLoeschenCta);
  assert.ok(/Eintrag/.test(mit.zweitAktion.label), mit.zweitAktion.label);
  assert.equal(mit.zweitAktion.warnung, true);
  assert.equal(ohneFenster.primaerLabel, V.STRINGS.uebergabeLoeschenCta);
  // Entscheid 28.11.2026: der Text ist die übliche Lösch-Rückfrage, mit und ohne Code gleich, ohne Satz zur Ablage.
  assert.ok(mit.koerperHTML.includes(escapeVgl(V.STRINGS.uebergabeLoeschenWarnung.split('.')[0])), 'Lösch-Rückfrage: ' + mit.koerperHTML);
  assert.equal(mit.koerperHTML, ohneFenster.koerperHTML, 'derselbe Text mit und ohne Code');
  assert.ok(!/share\.vivodepot\.de|abrufbar|7 Tag/.test(mit.koerperHTML), mit.koerperHTML);
  assert.ok(ohneFenster && !ohneFenster.zweitAktion, 'ohne Code: kein zweiter Knopf');
  // Ohne Empfänger trägt der Satz nicht den Leertext der Zeile „An“ (Bild 28.11.2026: „…einen Widerruf für Empfänger nicht angegeben…“).
  const ohneEintrag = V.getData().uebergabeProtokoll.find((e) => !e.empfaenger);
  assert.ok(ohneEintrag, 'Eintrag ohne Empfänger vorhanden');
  assert.ok(!V.uebergabeLoeschenWarnungText(ohneEintrag).includes(V.STRINGS.uebergabeOhneAngaben), V.uebergabeLoeschenWarnungText(ohneEintrag));
  // Rot-Beweis: ohne die Bedingung im Kern stünde der Knopf auch am Eintrag ohne Code.
  const quelle = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const kopf = quelle.slice(quelle.indexOf('function flowUebergabeProtokollLoeschen'), quelle.indexOf('function uebergabeProtokollZeileHTML'));
  assert.ok(/if \(uebergabeFreigabeZuruecknehmenAdresse\(eintrag\)\) \{\s*opt\.primaerLabel/.test(kopf), 'Knopf hängt am Code');
  assert.ok(!/if \(uebergabeFreigabeZuruecknehmenAdresse\(eintrag\)\) \{\s*opt\.primaerLabel/.test(kopf.replace('if (uebergabeFreigabeZuruecknehmenAdresse(eintrag)) {', 'if (true) {')), 'Rot-Beweis: ohne Bedingung schlägt die Probe an');
});

test('[P5] Speichern und Öffnen erhalten den Code (Krypto-Roundtrip), ohne Schemastufe', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  const umschlag = await V.depotSerialisieren();
  const K2 = ladeKern();
  await K2.V.depotLaden(umschlag, PW);
  const e = K2.V.getData().uebergabeProtokoll.find((x) => x.kennung === k);
  assert.deepEqual(e.ablage, { host: 'share.vivodepot.de', loesch: L });
  assert.equal(K2.V.SCHEMA_VERSION_AKTUELL, V.SCHEMA_VERSION_AKTUELL);
});

test('[P5] der Kern bleibt ohne Netz: kein Aufruf des Lösch-Endpunkts, connect-src bleibt none', () => {
  assert.ok(!KERN.includes('loeschen.php'), 'der Kern kennt den Endpunkt nicht');
  assert.match(KERN, /connect-src 'none'/);
});

/* ── P7 · robustes Lesen statt Schemastufe ──────────────────────────────── */

test('[P7] ein kaputtes oder fremdes ablage-Feld zeigt keinen Knopf', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const basis = { kennung: 'x1', empfaenger: 'Amt', zweck: 'Antrag', umfang: 'Formular', zeitpunkt: new Date().toISOString(), herkunft: 'manuell' };
  const faelle = [
    { ablage: { host: 'share.vivodepot.de', loesch: L.slice(0, 40) } },
    { ablage: { host: 'share.vivodepot.de', loesch: 42 } },
    { ablage: { host: '', loesch: L } },
    { ablage: 'kaputt' },
    { ablage: { host: 'share.vivodepot.de', loesch: L, ergebnis: 'erfunden' } },
  ];
  for (const f of faelle) {
    const e = Object.assign({}, basis, f);
    assert.equal(V.uebergabeAblageLesen(e), null, JSON.stringify(f));
    assert.ok(!V.uebergabeProtokollZeileHTML(e).includes('data-uebergabe-freigabe='), JSON.stringify(f));
  }
  assert.equal(V.uebergabeAblageLesen(basis), null, 'alter Eintrag ohne Feld: nichts');
});

test('[P7] eine ältere Fassung schreibt den Eintrag ohne ablage zurück: alles bleibt lesbar', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  V.uebergabeAngabenErgaenzen(k, { empfaenger: 'Praxis', zweck: 'Befund', umfang: 'Befund' });
  // Die ältere Fassung kennt das Feld nicht und lässt es beim Zurückschreiben fallen.
  const alt = JSON.parse(JSON.stringify(V.getData().uebergabeProtokoll.find((x) => x.kennung === k)));
  delete alt.ablage;
  V.getData().uebergabeProtokoll = [alt];
  const e = V.getData().uebergabeProtokoll[0];
  assert.equal(V.uebergabeAblageLesen(e), null);
  assert.equal(V.uebergabeFreigabeZuruecknehmenAdresse(e), null);
  const blatt = V.uebergabeEintragBlattHTML(e);
  assert.ok(!blatt.includes('data-uebergabe-freigabe='), 'kein Knopf ohne Code');
  assert.ok(blatt.includes('data-uebergabe-zuruecknehmen='), 'der Widerruf-Weg bleibt');
  assert.equal(V.uebergabeLoeschenWarnungText(e), V.STRINGS.uebergabeLoeschenWarnung);
  assert.equal(V.uebergabeAblageErgebnisSetzen(k, 'zurueckgenommen'), false, 'ein Vermerk ohne Code geht ins Leere');
  assert.ok(!('ablage' in e), 'Lesen legt kein Feld an');
});

test('[Gegenprobe P5] ein Löschweg, der den Code stehen ließe, fiele auf', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const k = V.uebergabeAblageVermerken({ host: 'share.vivodepot.de', loesch: L, umfang: 'Befund', weg: 'export:shl' });
  const e = V.getData().uebergabeProtokoll.find((x) => x.kennung === k);
  V.getData().schattenkopie = { ablage: e.ablage };   // simulierter Fehler: Code bleibt außerhalb des Eintrags stehen
  V.uebergabeProtokollLoeschen(k);
  assert.ok(JSON.stringify(V.getData()).includes(L), 'die Prüfung oben erkennt einen stehengebliebenen Code');
});

/* Die Quelldateien (crypto/, formats/, checks/, transfers/, outputs/, migrations/): Sie kommen erst beim Bau in die Anwendung, der Kern oben zeigt sie nicht. */
test('[P5·Quelldateien] keine Quelldatei kennt den Lösch-Endpunkt, mit Rot-Beweis', () => {
  const { sourceFindings, textsWithPlanted } = require('./helfer/source-functions.js');
  const muster = /loeschen\.php/;
  assert.deepEqual(sourceFindings(muster), []);
  const gepflanzt = sourceFindings(muster, { texts: textsWithPlanted('transfers/link-address.js', "const ziel = 'https://share.example/loeschen.php';") });
  assert.equal(gepflanzt.length, 1, gepflanzt.join('\n'));
  assert.ok(gepflanzt[0].startsWith('transfers/link-address.js:'));
});
