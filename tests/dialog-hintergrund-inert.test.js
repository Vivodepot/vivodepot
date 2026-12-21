'use strict';
/* Befund DIALOG-HINTERGRUND-ERREICHBAR (HOCH, BITV-Prüfung 13.12.2026, WCAG 2.4.3 und 2.4.11): Tab verließ jeden Dialog über ui.modal und
   landete verdeckt unter dem Hintergrund in Seitenleiste und Kopfleiste; #modal-inhalt trug darum bewusst kein aria-modal.
   Fix an der einen Quelle (_modalHintergrundSetzen): offen tragen #overlay und jedes Kind von #app `inert`, #modal-inhalt trägt
   aria-modal="true"; zu kommt es weg, und der Fokus geht an das Element vor dem Öffnen zurück. Frei bleibt .banner-stapel: seine Meldungen
   liegen über dem Schleier (gemessen im Browser: tests/e2e/meldungen-ueber-dem-weichzeichner.spec.js).
   Die Probe hält:
   · zur Laufzeit an ui.modal: offen inert an #overlay, Seitenleiste und #content, nicht am Bannerstapel und nicht an #app; zu überall
     weg, Fokus zurück; steht der Eingangsschirm (#content trägt aria-hidden), bleibt #content zu;
   · im Quelltext: jeder Weg, der #modal-rueck schließt (classList.remove('an') am Dialog-Wirt), ruft danach _modalHintergrundSetzen(false),
     sonst bliebe die Anwendung nach dem Schließen oder Sperren unbedienbar; die Live-Regionen stehen neben #app, nicht darin.
   Rot-Beweis: KERN_HTML_PATH=<Kern vor dem Fix> lässt die Probe durchfallen (kein inert, kein aria-modal). Ein inert
   an #app selbst (erster Entwurf) fällt ebenso durch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN_PFAD = process.env.KERN_HTML_PATH ? path.resolve(process.env.KERN_HTML_PATH) : path.join(__dirname, '..', 'vivodepot.html');
const KERN = fs.readFileSync(KERN_PFAD, 'utf8');

/* Der DOM-Stub kennt keine Attribute und keine Klassen; die drei beteiligten Elemente bekommen beides, wie der Browser es hätte. */
function attributeEinsetzen(el, start = {}) {
  const a = Object.assign({}, start);
  el.getAttribute = (k) => (Object.prototype.hasOwnProperty.call(a, k) ? a[k] : null);
  el.setAttribute = (k, v) => { a[k] = String(v); };
  el.removeAttribute = (k) => { delete a[k]; };
  return a;
}
function klassenEinsetzen(el) {
  const k = new Set();
  el.classList = { add: (x) => k.add(x), remove: (x) => k.delete(x), toggle: (x) => (k.has(x) ? k.delete(x) : k.add(x)), contains: (x) => k.has(x) };
}

function lauf(kernPfad, eingangsschirm) {
  const { V, document } = ladeKern(kernPfad ? { htmlPfad: kernPfad, backen: true } : { backen: true });
  const kind = (id, start) => { const el = { id, matches: (w) => w === '.' + id }; el.attribute = attributeEinsetzen(el, start); return el; };
  const banner = kind('banner-stapel'); const leiste = kind('sidebar');
  const inhalt = kind('content', eingangsschirm ? { 'aria-hidden': 'true', inert: '' } : {});
  const app = document.getElementById('app');
  const teile = { app: attributeEinsetzen(app), overlay: attributeEinsetzen(document.getElementById('overlay')),
    banner: banner.attribute, leiste: leiste.attribute, inhalt: inhalt.attribute };
  app.children = [banner, leiste, inhalt];
  klassenEinsetzen(document.getElementById('modal-rueck'));
  let fokussiert = null;
  const ausloeser = { focus: () => { fokussiert = 'ausloeser'; }, closest: () => null, isConnected: true };
  document.activeElement = ausloeser;
  const inert = () => Object.keys(teile).filter((k) => teile[k].inert != null).sort().join(' ');
  const schliessen = V.ui.modal({ titel: 'T', koerperHTML: '<p>x</p>', primaerLabel: 'OK', onPrimaer: (s) => s() });
  const offen = inert();
  document.activeElement = document.body;   // inert nimmt dem Auslöser den Fokus
  schliessen();
  return { offen, zu: inert(), fokussiert };
}

function verstoesse(kernPfad, kernText) {
  const v = [];
  if (!/<div class="modal" id="modal-inhalt" role="dialog" aria-modal="true"/.test(kernText)) v.push('#modal-inhalt ohne aria-modal="true"');
  const r = lauf(kernPfad, false);
  if (r.offen !== 'inhalt leiste overlay') v.push('offen: inert an „' + r.offen + '“, erwartet „inhalt leiste overlay“');
  if (r.zu !== '') v.push('zu: inert bleibt an „' + r.zu + '“');
  if (r.fokussiert !== 'ausloeser') v.push('zu: der Fokus geht nicht an das Element vor dem Öffnen zurück');
  const e = lauf(kernPfad, true);
  if (e.zu !== 'inhalt') v.push('zu am Eingangsschirm: inert an „' + e.zu + '“, erwartet „inhalt“');
  // Jeder Weg, der den Dialog schließt, gibt den Hintergrund frei.
  const zeilen = kernText.split('\n');
  zeilen.forEach((z, i) => {
    if (!/\b(host|modalHost)\.classList\.remove\('an'\)/.test(z)) return;
    const bis = zeilen.slice(0, i + 1).join('\n').length;
    const wirt = kernText.lastIndexOf("getElementById('modal-rueck')", bis);
    const vorher = kernText.lastIndexOf('\nfunction ', bis);
    if (wirt < vorher) return;   // ein anderer Wirt (nicht #modal-rueck)
    const danach = zeilen.slice(i, i + 4).join('\n');
    if (!danach.includes('_modalHintergrundSetzen(false)')) v.push('Zeile ' + (i + 1) + ': schließt #modal-rueck ohne _modalHintergrundSetzen(false)');
  });
  // Die Live-Regionen stehen auf oberster Ebene neben #app, nicht darin.
  for (const id of ['toast-host', 'autosave-live']) if (!new RegExp('^<div id="' + id + '"', 'm').test(kernText)) v.push('#' + id + ' steht nicht neben #app');
  return v;
}

test('[Dialog-Hintergrund] ein offener Dialog nimmt den Hintergrund aus Tastatur und Vorleser, Banner bleiben frei, Schließen gibt ihn frei', () => {
  assert.deepEqual(verstoesse(process.env.KERN_HTML_PATH ? KERN_PFAD : null, KERN), []);
});

test('[Dialog-Hintergrund·Rot-Beweis] ein Dialog-Baustein ohne den Aufruf fällt durch', () => {
  const ohne = KERN.split('_modalHintergrundSetzen(true);').join(';').split('aria-modal="true" aria-labelledby="modal-titel"').join('aria-labelledby="modal-titel"');
  const tmp = path.join(require('node:os').tmpdir(), 'dialog-hintergrund-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, ohne);
  try {
    const v = verstoesse(tmp, ohne);
    assert.ok(v.some((x) => /aria-modal/.test(x)) && v.some((x) => /^offen: inert an/.test(x)), 'Rot-Beweis greift nicht: ' + v.join(' · '));
  } finally { fs.unlinkSync(tmp); }
});
