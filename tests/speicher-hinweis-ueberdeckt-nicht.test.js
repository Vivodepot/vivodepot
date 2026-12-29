'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* C16 der Gestaltungsleitung (Mängelliste v998, 31.10.2026): Der Satz „Dieses Gerät kann den internen Speicher jederzeit freiräumen …“ stand als
   dunkle Meldung über dem Inhalt (Fußzeile, Formular). Nach Bedienmuster 27 (Speicherstatus) gehört der Status in den Kopf, nach Muster 33
   (Kurze Bestätigung) ist eine Meldung kurz: etwa drei Sekunden, ein Satz, ohne Knopf. Jetzt gilt:
   · seit 12.11.2026 gibt es keine Meldung mehr (vorher der kurze Statussatz „Ihre Datei ist nicht aktuell“, direkt nach dem Anlegen); der Zustand
     steht im Kopf (tests/meldungen-zustand-naechster-schritt.test.js);
   · der lange Satz (exportErinnerungHinweisText) steht im Blatt der roten Speicheranzeige (speicherWarnBlattOeffnen, kein Dialog — GL v999 Runde 1).
     Ein Info-Zeichen daneben gibt es nicht: im roten Zustand steht ein Warnzeichen (Bericht vor dem Bau vom 12.12.2026, Punkt 3);
   · ui.toast räumt jede Meldung ohne Knopf nach wenigen Sekunden ab.
   Rot-Beweis: ein Kern, der wieder den langen Satz als Meldung zeigt, fällt durch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const ZUSATZ = { indexedDB: {}, zusatzBindungen: ['exportErinnerungHinweisText', 'renderSaveStatus', 'exportErinnerungText'] };
const LANGE = ['exportErinnerung', 'exportErinnerungRisiko', 'exportErinnerungZustand', 'exportErinnerungWebkit'];

async function frisch(opt) {
  const k = ladeKern(Object.assign({}, ZUSATZ, opt || {}));
  await k.V.depotAnlegen('speicher-hinweis-pw');
  k.V.akteurSelbstErklaeren('Maria');
  return k;
}
/* Die Teile der Speicheranzeige bleiben über die Aufrufe dieselben (der Knoten-Stub gibt sonst je Aufruf ein neues Element);
   die Kopfleiste fängt das Blatt auf, das beim ersten Öffnen entsteht. */
function speicheranzeige(document) {
  const el = document.getElementById('tb-save-status');
  const teile = {};
  let blatt = null;
  el.querySelector = (sel) => (teile[sel] = teile[sel] || document.createElement('span'));
  const knopf = el.querySelector('.tb-save-knopf');
  knopf.contains = () => false;
  knopf.closest = () => ({ appendChild: (b) => { blatt = b; return b; } });
  return { el, knopf, blatt: () => blatt, antippen: () => el.onclick({ target: {} }) };
}
/* Rein: Funde an dem, was die Erinnerung nach außen gibt. `toasts` sind die erfassten Meldungen { text, art, aktion }. */
function meldungsFunde(V, toasts) {
  const aus = [];
  if (toasts.length !== 1) aus.push('erwartet genau eine Meldung, gefunden ' + toasts.length);
  for (const t of toasts) {
    if (LANGE.some((k) => String(V.STRINGS[k]).split('{')[0].length > 10 && t.text.startsWith(String(V.STRINGS[k]).split('{')[0].slice(0, 30)))) aus.push('die Meldung trägt den langen Satz: ' + t.text.slice(0, 40));
    if (t.text.length > 40) aus.push('die Meldung ist länger als eine Zeile (' + t.text.length + ' Zeichen)');
    if (t.aktion !== undefined) aus.push('die Meldung trägt einen Knopf oder bleibt stehen');
  }
  return aus;
}

test('[Speicher-Hinweis] die fällige Erinnerung erzeugt keine Meldung, einmal je Sitzung (12.11.2026: Zustand im Kopf statt Meldung)', async () => {
  const { V } = await frisch();
  const toasts = [];
  V.ui.toast = (text, art, aktion) => toasts.push({ text, art, aktion });
  assert.equal(V.exportErinnerungVielleichtZeigen(), true);
  assert.equal(V.exportErinnerungVielleichtZeigen(), false, 'einmal je Sitzung');
  assert.deepEqual(toasts, [], 'keine Meldung über dem Inhalt');
});

test('[Speicher-Hinweis] der lange Satz hängt an der roten Speicheranzeige, nur solange die Erinnerung fällig ist; kein Info-Zeichen daneben', async () => {
  const { V, document } = await frisch();
  assert.ok(!/id="tb-save-info"/.test(KERN), 'im Kopf steht kein Info-Zeichen neben der Anzeige');
  const s = speicheranzeige(document);
  V.__zusatz.renderSaveStatus();
  assert.equal(typeof s.el.onclick, 'function', 'fällig: die Anzeige öffnet das Blatt');
  const satz = V.__zusatz.exportErinnerungHinweisText();
  assert.ok(LANGE.some((k) => satz === V.STRINGS[k] || satz.length > 40), 'der Satz ist der lange');
  assert.equal(s.knopf.ariaDescription, satz, 'der Knopf trägt den Satz für Vorleseprogramme');
  s.antippen();
  assert.equal(s.blatt().hidden, false, 'Vorbedingung: das Blatt ist offen');
  V.markiereAlsDateiGesichert();
  V.__zusatz.renderSaveStatus();
  assert.equal(V.__zusatz.exportErinnerungHinweisText(), null, 'frisch gesichert: nichts fällig');
  assert.equal(s.el.onclick, null, 'und kein Blatt mehr zu öffnen');
  assert.equal(s.knopf.ariaDescription, null);
  assert.equal(s.blatt().hidden, true, 'ein offenes Blatt schließt sich');
});

test('[Speicher-Hinweis] die Anzeige öffnet ein Blatt am Auslöser mit dem Status als Titel, dem ganzen Satz und „Später“ — kein Dialog', async () => {
  const { V, document } = await frisch();
  const s = speicheranzeige(document);
  V.__zusatz.renderSaveStatus();
  s.antippen();
  const b = s.blatt();
  assert.ok(b, 'das Blatt hängt an der Kopfleiste');
  assert.equal(b.hidden, false, 'offen');
  assert.equal(b.className, 'infoblatt tb-save-blatt');
  assert.equal(b._titel.textContent, 'Noch nicht als Datei gesichert', 'Titel = Status daneben, kein Widerspruch');
  assert.equal(b._satz.textContent, V.__zusatz.exportErinnerungHinweisText(), 'der ganze Satz');
  assert.equal(b._satz.hidden, false);
  assert.equal(b._ok.textContent, 'Später');
  assert.ok(!String(document.getElementById('modal-inhalt').innerHTML).includes(b._satz.textContent), 'kein Dialog');
  s.antippen();
  assert.equal(b.hidden, true, 'ein zweites Antippen schließt');
  const a = KERN.indexOf('function speicherWarnBlattOeffnen(');
  assert.ok(a > 0 && !/ui\.modal\(/.test(KERN.slice(a, KERN.indexOf('\n}\n', a))), 'speicherWarnBlattOeffnen ruft keinen Dialog');
});

test('[Speicher-Hinweis·Rot-Beweis] ein Blatt ohne den Satz der Erinnerung fällt durch', async () => {
  const anker = "satz: exportErinnerungHinweisText() || '' };";
  assert.equal(KERN.split(anker).length - 1, 1, 'Vorbedingung: Anker');
  const tmp = path.join(os.tmpdir(), 'speicher-hinweis-satz-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, KERN.replace(anker, "satz: '' };"));
  try {
    const { V, document } = await frisch({ htmlPfad: tmp, backen: true });
    const s = speicheranzeige(document);
    V.__zusatz.renderSaveStatus();
    s.antippen();
    assert.notEqual(s.blatt()._satz.textContent, V.__zusatz.exportErinnerungHinweisText(), 'die Probe oben wäre rot');
  } finally { fs.unlinkSync(tmp); }
});

test('[Speicher-Hinweis] der Satz geht an keiner Stelle des Kerns als Meldung hinaus, und ui.toast räumt jede Meldung ohne Knopf nach 3,2 Sekunden ab', () => {
  assert.ok(!/ui\.toast\([^)]*exportErinnerung/.test(KERN), 'kein ui.toast mit einem exportErinnerung-Text');
  const a = KERN.indexOf('function exportErinnerungVielleichtZeigen()');
  const rumpf = KERN.slice(a, KERN.indexOf('\n}\n', a));
  assert.ok(!/ui\.toast\(/.test(rumpf), 'die Erinnerung ruft keine Meldung (12.11.2026)');
  // Seit der Import-Anzeige (Kanon 844ce83a9) trägt ui.toast eine wählbare Dauer; ohne sie bleibt es bei 8 s mit Knopf, sonst 3,2 s.
  assert.match(KERN, /const dauer = \(optionen && optionen\.dauer\) \|\| \(aktion \? 8000 : 3200\);/);
  assert.match(KERN, /let timer = \(aktion && aktion\.bleibt\) \? null : _ohneProzessHalt\(setTimeout\(\(\) => el\.remove\(\), dauer\)\)/);
});

test('[Speicher-Hinweis·Rot-Beweis] ein Kern, der den langen Satz wieder als Meldung zeigt, fällt durch', async () => {
  const anker = "    try { renderSaveStatus(); } catch (_) { /* Hinweis ist optional, nie blockierend */ }";
  assert.equal(KERN.split(anker).length - 1, 1, 'Vorbedingung: Anker');
  const tmp = path.join(os.tmpdir(), 'speicher-hinweis-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, KERN.replace(anker, "    ui.toast(exportErinnerungText(m), 'info');\n" + anker));
  try {
    const { V } = await frisch({ htmlPfad: tmp, backen: true });
    const toasts = [];
    V.ui.toast = (text, art, aktion) => toasts.push({ text, art, aktion });
    V.exportErinnerungVielleichtZeigen();
    const funde = meldungsFunde(V, toasts);
    assert.ok(funde.some((f) => /langen Satz|länger als eine Zeile/.test(f)), funde.join(' | '));
  } finally { fs.unlinkSync(tmp); }
});
