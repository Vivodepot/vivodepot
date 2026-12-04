'use strict';
/* Befund DIALOG-SCHLIESSEN-DOPPELT (MITTEL, Gestaltung): seit dem Schließen-Kreuz (I02) zeigten die Dialoge, deren Hauptknopf „Schließen“
   heißt, zwei Wege für dieselbe Handlung: oben rechts das Kreuz, unten den Fußknopf „Schließen“. Entschieden: der Fußknopf fällt weg;
   geschlossen wird über das Kreuz, Esc und den Hintergrund. Was der Fußknopf auslöste (onPrimaer, etwa „danach“ weiterfragen), lösen
   jetzt diese drei aus.
   Die Klasse sitzt im Dialog-Baustein (ui.modal): ein Hauptknopf mit der Beschriftung „Schließen“ (verglichen wird der Wert, nicht der
   Schlüssel) bleibt verborgen, außer in einem Pflicht-Dialog ohne Kreuz. Die Probe hält:
   · zur Laufzeit: in keiner Form eines solchen Dialogs (mit und ohne Zweit-/Drittknopf, mit Eingabe, mit beimSchliessen) sind Kreuz und
     Fußknopf „Schließen“ zugleich sichtbar; genau einer von beiden ist sichtbar; Kreuz und Hintergrund lösen onPrimaer aus;
   · im Quelltext: kein ui.modal-Aufruf baut einen „Schließen“-Knopf an ui.modal vorbei (Körper, zweitAktion, drittAktion).
   Rot-Beweis: der Baustein ohne den Schalter (eine abgewandelte Kopie) fällt durch; ebenso ein Aufruf mit einem Knopf „Schließen“ im Körper.
   Mit KERN_HTML_PATH=<älterer Kern> läuft die Probe gegen jenen Stand (am Stand vor dem Fix rot). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN_PFAD = process.env.KERN_HTML_PATH ? path.resolve(process.env.KERN_HTML_PATH) : path.join(__dirname, '..', 'vivodepot.html');
const KERN = fs.readFileSync(KERN_PFAD, 'utf8');

/* Die Formen eines Dialogs, dessen Hauptknopf „Schließen“ heißt (wie die Aufrufer sie übergeben). */
function formen(S, spur) {
  const merke = (w) => (s) => { s(); spur.push(w); };
  return [
    { name: 'reine Anzeige', o: { titel: 'T', koerperHTML: '<p>x</p>', primaerLabel: S.btnSchliessen, onPrimaer: merke('primaer'), ohneAbbrechen: true } },
    { name: 'mit zweitAktion', o: { titel: 'T', koerperHTML: '<p>x</p>', primaerLabel: S.btnSchliessen, onPrimaer: merke('primaer'), ohneAbbrechen: true,
      zweitAktion: { label: 'Zurück', handler: merke('zweit') } } },
    { name: 'mit Eingabe und beimSchliessen primaer', o: { titel: 'T', koerperHTML: '<input id="u">', primaerLabel: S.btnSchliessen, onPrimaer: merke('primaer'),
      ohneAbbrechen: true, beimSchliessen: 'primaer' } },
    { name: 'live anwendend', o: { titel: 'T', koerperHTML: '<select></select>', primaerLabel: S.btnSchliessen, onPrimaer: merke('primaer'), ohneAbbrechen: true,
      wendetLiveAn: true } },
    { name: 'mit Abbrechen', o: { titel: 'T', koerperHTML: '<p>x</p>', primaerLabel: S.btnSchliessen, onPrimaer: merke('primaer') } },
  ];
}

/* Sichtbar gleichzeitig: Kreuz und Fußknopf „Schließen“. Der Stub legt die Elemente je Kennung einmal an; vor jedem Öffnen stehen sie
   wieder wie frisch gebaut (nicht verborgen), so wie der Browser sie aus dem neuen innerHTML baut. */
function doppelte(kernPfad) {
  const { V, document } = ladeKern(kernPfad ? { htmlPfad: kernPfad, backen: true } : { backen: true });
  const aus = [];
  const spur = [];
  for (const f of formen(V.STRINGS, spur)) {
    const x = document.getElementById('m-x');
    const ok = document.getElementById('m-ok');
    x.hidden = false; ok.hidden = false;
    ok.click = () => ok.onclick();   // der Stub kennt kein click(); im Browser löst click() onclick aus
    V.ui.modal(f.o);
    const xSichtbar = !x.hidden;
    const okSichtbar = !ok.hidden;
    if (xSichtbar && okSichtbar) aus.push(f.name + ': Kreuz und Fußknopf „Schließen“ zugleich sichtbar');
    if (!xSichtbar && !okSichtbar) aus.push(f.name + ': kein Weg zum Schließen sichtbar');
    spur.length = 0;
    x.onclick();
    if (spur[0] !== 'primaer') aus.push(f.name + ': das Kreuz geht nicht den Weg des früheren Fußknopfs (' + spur.join(',') + ')');
  }
  return { aus, V, document };
}

/* Die ui.modal-Aufrufe, je mit ihrem ganzen Aufruf (Zeichenketten und Kommentare übersprungen). */
function aufrufEnde(kern, start) {
  let tiefe = 0;
  for (let i = start; i < kern.length; i++) {
    const c = kern[i];
    if (c === "'" || c === '"' || c === '`') { const q = c; for (i++; i < kern.length && kern[i] !== q; i++) if (kern[i] === '\\') i++; continue; }
    if (c === '/' && kern[i + 1] === '/') { i = kern.indexOf('\n', i); continue; }
    if (c === '/' && kern[i + 1] === '*') { i = kern.indexOf('*/', i) + 1; continue; }
    if (c === '(') tiefe++;
    else if (c === ')' && --tiefe === 0) return i;
  }
  return kern.length;
}
/* Ein „Schließen“-Knopf an ui.modal vorbei: ein Schlüssel mit dem Wert „Schließen“ außerhalb von primaerLabel. */
function knoepfeVorbei(kern, schluessel) {
  const aus = [];
  const re = /ui\.modal\(\{/g;
  let m;
  const namen = schluessel.map((k) => k.replace(/[$]/g, '\\$')).join('|');
  const nennung = new RegExp('(primaerLabel:\\s*)?STRINGS\\.(?:' + namen + ')\\b', 'g');
  while ((m = re.exec(kern))) {
    const block = kern.slice(m.index, aufrufEnde(kern, m.index + 'ui.modal'.length));
    for (const n of block.matchAll(nennung)) if (!n[1]) aus.push(kern.slice(0, m.index).split('\n').length);
  }
  return aus;
}

test('[DIALOG-SCHLIESSEN-DOPPELT] kein Dialog zeigt Kreuz und Fußknopf „Schließen“ zugleich; das Kreuz trägt die Wirkung', () => {
  const { aus, V, document } = doppelte();
  assert.deepEqual(aus, []);
  // Hintergrund und Esc gehen denselben Weg wie das Kreuz.
  let weg = '';
  V.ui.modal({ titel: 'T', koerperHTML: '<p>x</p>', primaerLabel: V.STRINGS.btnSchliessen, onPrimaer: (s) => { s(); weg = 'primaer'; }, ohneAbbrechen: true });
  const host = document.getElementById('modal-rueck');
  host.onclick({ target: host });
  assert.equal(weg, 'primaer', 'der Hintergrund löst die Wirkung des früheren Fußknopfs aus');
  // Ein Pflicht-Dialog hat kein Kreuz: dort bleibt der Knopf sichtbar (genau ein Weg).
  const x = document.getElementById('m-x'); const ok = document.getElementById('m-ok');
  x.hidden = false; ok.hidden = false;
  V.ui.modal({ titel: 'P', koerperHTML: '<p>x</p>', primaerLabel: V.STRINGS.btnSchliessen, onPrimaer: (s) => s(), ohneAbbrechen: true, pflicht: true });
  assert.equal(x.hidden, true, 'Pflicht: kein Kreuz');
  assert.equal(ok.hidden, false, 'Pflicht: der Knopf „Schließen“ bleibt');
  // Ein anderer Hauptknopf bleibt sichtbar.
  ok.hidden = false;
  V.ui.modal({ titel: 'S', koerperHTML: '<input id="n">', primaerLabel: 'Speichern', onPrimaer: (s) => s() });
  assert.equal(ok.hidden, false, 'ein Hauptknopf, der nicht „Schließen“ heißt, bleibt');
});

test('[DIALOG-SCHLIESSEN-DOPPELT·Klasse] kein ui.modal-Aufruf baut einen „Schließen“-Knopf an ui.modal vorbei', () => {
  const { V } = ladeKern({ backen: true });
  const schluessel = Object.keys(V.STRINGS).filter((k) => V.STRINGS[k] === V.STRINGS.btnSchliessen);
  assert.ok(schluessel.includes('btnSchliessen'), 'Vorbedingung: der Schlüssel gefunden');
  assert.deepEqual(knoepfeVorbei(KERN, schluessel), []);
  assert.ok(knoepfeVorbei(KERN, schluessel).length === 0 && (KERN.match(/primaerLabel:\s*STRINGS\.btnSchliessen\b/g) || []).length >= 10,
    'Vorbedingung: die Dialoge mit Hauptknopf „Schließen“ gefunden');
});

test('[DIALOG-SCHLIESSEN-DOPPELT·Rot-Beweis] ohne den Schalter und mit einem Knopf im Körper fällt die Probe durch', () => {
  const anker = 'function _modalNurSchliessenKnopf(primaerLabel, pflicht) {\n';
  const i = KERN.indexOf(anker);
  assert.ok(i >= 0, 'der geladene Kern trägt den Schalter (am Stand vor dem Fix rot)');
  const ohne = KERN.slice(0, i + anker.length) + '  return false;\n' + KERN.slice(i + anker.length);
  const tmp = path.join(os.tmpdir(), 'dialog-schliessen-doppelt-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, ohne);
  try {
    const { aus } = doppelte(tmp);
    assert.ok(aus.filter((z) => /zugleich sichtbar/.test(z)).length >= 4, aus.join(' | '));
  } finally { fs.rmSync(tmp, { force: true }); }
  const mitKnopf = KERN.replace("koerperHTML: '<div class=\"qr-box\">' + imgTag + '</div>' +",
    "koerperHTML: '<div class=\"qr-box\">' + imgTag + '<button>' + STRINGS.btnSchliessen + '</button></div>' +");
  assert.notEqual(mitKnopf, KERN, 'Vorbedingung: der QR-Dialog steht im Kern');
  assert.equal(knoepfeVorbei(mitKnopf, ['btnSchliessen']).length, 1);
});
