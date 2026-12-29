'use strict';
/* whc-anlegen-webkit-datei.test.js — auf WebKit im Tab trägt die erste Datei den Wiederherstellungs-Code, und der Speicherstatus
   sagt „aktuell“ nur, wenn eine Datei es ist (27.11.2026).

   WHC-ANLEGEN-DATEI-OHNE-CODE (HOCH): beim Anlegen kam im WebKit-Tab der Datei-Schritt vor Schritt 2. Die erste Datei entstand
   ohne die Hülle des Codes; der Code ging danach nur in den Speicher des Browsers, die Meldung sprach trotzdem von der Datei, und
   die erste Datei öffnete nicht mit dem Code. War der Datei- oder Teilen-Dialog noch belegt, entfiel Schritt 2 ganz.
   SPEICHERSTATUS-WEBKIT-AKTUELL-OHNE-DATEI (HOCH): im WebKit-Tab, wo die Datei der dauerhafte Ort ist, stand nach Änderungen ohne
   neue Datei „Auf diesem Gerät aktuell ✓“.

   Simuliert wird Safari am Schreibtisch über die Engine-Erkennung (CSS.supports, wie tests/safari-luecke.test.js), gehostet, ohne
   gewährten Dauerspeicher. Gegenprobe: Chromium bleibt unverändert. Rot-Beweis: gegen den Kern vor dem Fix fallen die Proben
   (Datei-Schritt zuerst; Status „intern-aktuell“). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

const PW = 'webkit-whc-anlegen-pw-1';
const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const css = (webkit) => ({ supports: (eig, wert) => webkit && eig === 'font' && wert === '-apple-system-body' });
const NAV = { storage: { persist: async () => false } };

function kern(webkit) {
  return ladeKern({ indexedDB: createIdbMock(), location: HOSTED, navigator: NAV, CSS: css(webkit) });
}
const modalHTML = (document) => String((document.getElementById('modal-inhalt') || {}).innerHTML || '');
async function warteAuf(document, pruefe, ms = 6000) {
  const ende = Date.now() + ms;
  for (;;) {
    const html = modalHTML(document);
    const treffer = pruefe(html);
    if (treffer) return treffer;
    if (Date.now() > ende) return null;
    await new Promise((r) => setTimeout(r, 50));
  }
}
const schritt = (html) => (html.includes('id="whc-angebot"') ? 'code' : html.includes('id="safari-datei-nach-anlegen"') ? 'datei' : null);

async function anlegenBisErsterSchritt(webkit) {
  const k = kern(webkit);
  k.V.flowDepotAnlegen();
  const d = k.document;
  d.getElementById('id-vorname').value = 'Erika';
  d.getElementById('id-nachname').value = 'Beispiel';
  d.getElementById('id-pw').value = PW;
  d.getElementById('id-pw2').value = PW;
  await d.getElementById('m-ok').onclick();
  const erster = await warteAuf(d, schritt);
  return { ...k, erster };
}

test('[WHC·WebKit-Tab] nach Schritt 1 kommt zuerst der Code, nicht die Datei', async () => {
  const { V, document, erster } = await anlegenBisErsterSchritt(true);
  assert.equal(V.webkitTabMitFrist(), true, 'Vorbedingung: WebKit im Tab, ohne Dauerspeicher');
  assert.equal(erster, 'code', 'die erste Datei darf erst nach dem Code entstehen');
  assert.ok(!modalHTML(document).includes('safari-datei-nach-anlegen'));
});

test('[WHC·WebKit-Tab] nach dem eingerichteten Code folgt der Datei-Schritt, und der Code ist dann schon in der Hülle', async () => {
  const { V, document, erster } = await anlegenBisErsterSchritt(true);
  assert.equal(erster, 'code');
  const code = (/id="whc-code"[^>]*>([\s\S]*?)<\/p>/.exec(modalHTML(document)) || [])[1].replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  assert.ok(code.length >= 20, 'Vorbedingung: der Code steht im Dialog');
  const stub = document.getElementById;
  const kontrolle = { value: code, hidden: false, textContent: '', addEventListener() {}, focus() {} };
  document.getElementById = (id) => (id === 'whc-kontrolle' ? kontrolle : stub(id));
  await document.getElementById('m-ok').onclick();
  document.getElementById = stub;
  const danach = await warteAuf(document, (h) => (schritt(h) === 'datei' ? 'datei' : null), 20000);
  assert.equal(danach, 'datei', 'der Datei-Schritt folgt auf den Code');
  assert.equal(V.whcHuelleVorhanden(), true, 'wenn die Datei angeboten wird, trägt das Depot die Hülle schon');
});

test('[WHC·WebKit-Tab] auch nach „Später einrichten“ folgt der Datei-Schritt', async () => {
  const { document, erster } = await anlegenBisErsterSchritt(true);
  assert.equal(erster, 'code');
  document.getElementById('m-zweit').onclick();
  const danach = await warteAuf(document, (h) => (schritt(h) === 'datei' ? 'datei' : null));
  assert.equal(danach, 'datei');
});

// Die Datei-zuerst-Reihenfolge schützte die Safari-Lücke (Daten nur im Tab-Speicher): nie endet das Anlegen im WebKit-Tab ohne
// angebotene Datei, wie auch immer Schritt 2 ausgeht.
test('[WHC·WebKit-Tab] Code-Dialog über das Kreuz geschlossen (Abbruch): der Datei-Schritt kommt trotzdem', async () => {
  const { document, erster } = await anlegenBisErsterSchritt(true);
  assert.equal(erster, 'code');
  const x = document.getElementById('m-x');
  assert.ok(x && typeof x.onclick === 'function', 'Vorbedingung: das Schließen-Kreuz ist verdrahtet');
  x.onclick();
  assert.equal(await warteAuf(document, (h) => (schritt(h) === 'datei' ? 'datei' : null)), 'datei');
});

function classListMitZustand() {
  const s = new Set();
  return { add: (k) => s.add(k), remove: (k) => s.delete(k), toggle: (k) => (s.has(k) ? s.delete(k) : s.add(k)), contains: (k) => s.has(k) };
}

test('[WHC·WebKit-Tab] Code-Dialog mit Escape geschlossen: der Datei-Schritt kommt trotzdem', async () => {
  const k = kern(true);
  const d = k.document;
  const hoerer = [];
  const echtAdd = d.addEventListener;
  d.addEventListener = function (art, fn) { if (art === 'keydown') hoerer.push(fn); if (typeof echtAdd === 'function') return echtAdd.apply(this, arguments); };
  d.getElementById('modal-rueck').classList = classListMitZustand();   // der Stub merkt sich „an“ sonst nicht
  k.V.flowDepotAnlegen();
  d.getElementById('id-vorname').value = 'Erika';
  d.getElementById('id-nachname').value = 'Beispiel';
  d.getElementById('id-pw').value = PW;
  d.getElementById('id-pw2').value = PW;
  await d.getElementById('m-ok').onclick();
  assert.equal(await warteAuf(d, schritt), 'code');
  assert.ok(hoerer.length > 0, 'Vorbedingung: der Dialog hört auf Escape');
  hoerer[hoerer.length - 1]({ key: 'Escape', defaultPrevented: false, preventDefault() {} });
  assert.equal(await warteAuf(d, (h) => (schritt(h) === 'datei' ? 'datei' : null)), 'datei');
});

test('[WHC·WebKit-Tab] Abschreibfehler, dann abgebrochen (Verwerfen bestätigt): der Datei-Schritt kommt trotzdem', async () => {
  const { V, document, erster } = await anlegenBisErsterSchritt(true);
  assert.equal(erster, 'code');
  const stub = document.getElementById;
  const kontrolle = { value: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG', hidden: false, textContent: '', addEventListener() {}, focus() {} };
  document.getElementById = (id) => (id === 'whc-kontrolle' ? kontrolle : stub(id));
  await document.getElementById('m-ok').onclick();
  document.getElementById = stub;
  assert.equal(V.whcHuelleVorhanden(), false, 'Vorbedingung: der falsch abgeschriebene Code richtet nichts ein');
  assert.equal(schritt(modalHTML(document)), 'code', 'Vorbedingung: Schritt 2 bleibt mit dem Fehler stehen');
  const box = document.getElementById('modal-inhalt');
  if (box && typeof box.oninput === 'function') box.oninput({ isTrusted: true });   // die Person hat getippt
  document.getElementById('m-x').onclick();
  const ja = document.getElementById('m-verwerfen');
  if (ja && typeof ja.onclick === 'function') ja.onclick();                         // „Verwerfen“ bestätigt den Abbruch
  assert.equal(await warteAuf(document, (h) => (schritt(h) === 'datei' ? 'datei' : null)), 'datei');
});

test('[WHC·WebKit-Tab] Schritt 2 scheitert (Fehler im Dialog): der Datei-Schritt kommt trotzdem', async () => {
  const k = kern(true);
  const echt = k.V.ui.modal;
  let erstesMal = true;
  k.V.ui.modal = function (o) {
    if (erstesMal && o && String(o.koerperHTML || '').includes('id="whc-angebot"')) { erstesMal = false; throw new Error('Probe: Schritt 2 fällt aus'); }
    return echt.apply(this, arguments);
  };
  k.V.flowDepotAnlegen();
  const d = k.document;
  d.getElementById('id-vorname').value = 'Erika';
  d.getElementById('id-nachname').value = 'Beispiel';
  d.getElementById('id-pw').value = PW;
  d.getElementById('id-pw2').value = PW;
  await d.getElementById('m-ok').onclick();
  assert.equal(erstesMal, false, 'Vorbedingung: Schritt 2 wurde versucht');
  assert.equal(await warteAuf(d, (h) => (schritt(h) === 'datei' ? 'datei' : null)), 'datei');
});

test('[WHC·Dialog belegt] findet Schritt 2 keinen freien Dialog, geht der Weg trotzdem weiter (nicht still)', () => {
  const { V } = kern(true);
  const n = V._WHC_DIALOG_FRIST_VERSUCHE;
  V.ui.modal({ titel: 'belegt', koerperHTML: '<p>belegt</p>', primaerLabel: 'x', onPrimaer: () => {} });   // der Dialog-Platz bleibt belegt
  const KERN = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const a = KERN.indexOf('function _whcWennDialogFrei(');
  const rumpf = KERN.slice(a, KERN.indexOf('\n}\n', a));
  assert.match(rumpf, /function _whcWennDialogFrei\(fn, aufgegeben\)/);
  assert.match(rumpf, /if \(typeof aufgegeben === 'function'\) \{ try \{ aufgegeben\(\); \} catch \(_\) \{\} \}/, 'beim Aufgeben ruft der Weg weiter');
  const b = KERN.indexOf('function anlegenCodeSchritt(');
  assert.match(KERN.slice(b, KERN.indexOf('\n}\n', b)), /\}, weiter\);/, 'Schritt 2 reicht weiter als Aufgeben-Weg');
  assert.ok(n === undefined || n > 0);
});

test('[WHC·Gegenprobe] Chromium im Tab: Schritt 2 mit dem Code, kein Datei-Schritt beim Anlegen', async () => {
  const { V, document, erster } = await anlegenBisErsterSchritt(false);
  assert.equal(V.webkitTabMitFrist(), false);
  assert.equal(erster, 'code');
  document.getElementById('m-zweit').onclick();
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(!modalHTML(document).includes('safari-datei-nach-anlegen'));
});

async function depot(webkit) {
  const k = kern(webkit);
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Erika');
  return k;
}

test('[Status·WebKit-Tab] Änderungen nach der letzten Datei, intern gespeichert: „Ihre Datei ist nicht aktuell“, Knopf aktiv', async () => {
  const { V } = await depot(true);
  assert.equal(V.webkitTabMitFrist(), true, 'Vorbedingung');
  V.markiereAlsDateiGesichert();
  assert.equal(V.saveStatusModell().zustand, 'als-datei');
  V.markiereUngespeichert(2);
  await V.speichernOderFehlschlagMarkieren();
  const m = V.saveStatusModell();
  assert.notEqual(m.zustand, 'intern-aktuell', 'der Browserspeicher ist im WebKit-Tab kein dauerhafter Ort');
  assert.equal(m.zustand, 'keine-datei');
  assert.equal(m.knopfAktiv, true);
});

test('[Status·WebKit-Tab] noch nie eine Datei: nicht „aktuell“', async () => {
  const { V } = await depot(true);
  await V.speichernOderFehlschlagMarkieren();
  assert.equal(V.saveStatusModell().zustand, 'keine-datei');
});

test('[Status·Gegenprobe] Chromium im Tab: intern gespeichert heißt weiter „Auf diesem Gerät aktuell“ (U2-ADR-237)', async () => {
  const { V } = await depot(false);
  assert.equal(V.webkitTabMitFrist(), false);
  V.markiereAlsDateiGesichert();
  V.markiereUngespeichert(2);
  await V.speichernOderFehlschlagMarkieren();
  assert.equal(V.saveStatusModell().zustand, 'intern-aktuell');
});

/* ── Die Klasse: jeder Zugangswechsel, der im WebKit-Tab nur intern gespeichert wird, führt zur neuen Datei ── */
const ISNAV = { standalone: false, maxTouchPoints: 5, storage: { persist: async () => false } };

test('[WHC·iPhone-Tab] auch im iOS-Tab (Handy) kommt der Code vor jedem Datei- oder Teilen-Dialog', async () => {
  const k = ladeKern({ indexedDB: createIdbMock(), location: HOSTED, navigator: ISNAV, CSS: css(false) });
  k.V.flowDepotAnlegen();
  const d = k.document;
  if (modalHTML(d).includes('safari-app-anlegen')) d.getElementById('m-zweit').onclick();   // „Im Browser anlegen“
  d.getElementById('id-vorname').value = 'Erika';
  d.getElementById('id-nachname').value = 'Beispiel';
  d.getElementById('id-pw').value = PW;
  d.getElementById('id-pw2').value = PW;
  await d.getElementById('m-ok').onclick();
  assert.equal(k.V.webkitTabMitFrist(), true, 'Vorbedingung: iOS-Tab ohne Dauerspeicher');
  assert.equal(await warteAuf(d, schritt), 'code', 'kein belegter Datei-/Teilen-Dialog kann den Code-Schritt mehr verdrängen');
});

test('[WHC·iPhone-Tab·Teilen gelingt] auch wenn das Teilen-Blatt die Datei übernimmt, steht der Code davor (Durchgang Pro)', async () => {
  const geteilt = [];
  const navigator = Object.assign({}, ISNAV, { canShare: () => true, share: async (dd) => { geteilt.push(dd); } });
  const k = ladeKern({ indexedDB: createIdbMock(), location: HOSTED, navigator, CSS: css(false),
    matchMedia: (q) => ({ matches: /coarse/.test(q), addListener() {}, removeListener() {} }) });
  k.V.flowDepotAnlegen();
  const d = k.document;
  if (modalHTML(d).includes('safari-app-anlegen')) d.getElementById('m-zweit').onclick();
  d.getElementById('id-vorname').value = 'Erika';
  d.getElementById('id-nachname').value = 'Beispiel';
  d.getElementById('id-pw').value = PW;
  d.getElementById('id-pw2').value = PW;
  await d.getElementById('m-ok').onclick();
  assert.equal(k.V.webkitTabMitFrist(), true, 'Vorbedingung: iOS-Tab ohne Dauerspeicher');
  assert.equal(await warteAuf(d, schritt), 'code', 'der Code-Schritt kommt, bevor das Teilen-Blatt gelingen kann');
  assert.equal(geteilt.length, 0, 'vor dem Code wurde nichts geteilt');
  d.getElementById('m-zweit').onclick();   // „Später einrichten“
  assert.equal(await warteAuf(d, (h) => (h.includes('id="safari-datei-nach-anlegen"') ? 'datei' : null)), 'datei', 'danach der Datei-Schritt');
});

async function codeEinrichtenUeberEinstellungen(webkit) {
  const k = await depot(webkit);
  const toasts = [];
  k.V.ui.toast = (t) => { toasts.push(String(t)); };
  k.V.whcCodeZeigen(PW, () => {});
  const d = k.document;
  await warteAuf(d, (h) => h.includes('id="whc-code"'));
  const code = (/id="whc-code"[^>]*>([\s\S]*?)<\/p>/.exec(modalHTML(d)) || [])[1].replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  const stub = d.getElementById;
  const kontrolle = { value: code, hidden: false, textContent: '', addEventListener() {}, focus() {} };
  d.getElementById = (id) => (id === 'whc-kontrolle' ? kontrolle : stub(id));
  await d.getElementById('m-ok').onclick();
  d.getElementById = stub;
  return { ...k, toasts };
}

test('[Zugang·WebKit-Tab] Code nachträglich eingerichtet: Meldung ohne „mit der Datei“, dann der Datei-Schritt mit dem Satz zur Änderung', async () => {
  const { V, document, toasts } = await codeEinrichtenUeberEinstellungen(true);
  assert.equal(V.whcHuelleVorhanden(), true, 'Vorbedingung: der Code ist eingerichtet');
  assert.ok(toasts.includes(V.STRINGS.whcEingerichtetGeraet), 'intern gespeichert: die Meldung führt zur neuen Datei');
  assert.ok(!toasts.includes(V.STRINGS.whcEingerichtet), 'nicht „mit der Datei gespeichert“, wenn keine Datei geschrieben wurde');
  const html = await warteAuf(document, (h) => (h.includes('id="safari-datei-nach-anlegen"') ? h : null));
  assert.ok(html, 'der Datei-Schritt folgt');
  assert.ok(html.includes(V.escapeHTML(V.STRINGS.zugangNeueDateiText)), 'mit dem Satz, dass die bisherige Datei die Änderung nicht trägt');
});

test('[Zugang·Gegenprobe] Chromium im Tab: Meldung ohne „mit der Datei“, kein Datei-Schritt (der Browserspeicher bleibt)', async () => {
  const { V, document, toasts } = await codeEinrichtenUeberEinstellungen(false);
  assert.ok(toasts.includes(V.STRINGS.whcEingerichtetGeraet));
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(!modalHTML(document).includes('safari-datei-nach-anlegen'));
});

test('[Zugang·Meldung] „mit der Datei gespeichert“ nur im Datei-Modus', async () => {
  const { V } = await depot(true);
  assert.equal(V.internerSpeicherModus(), true);
  assert.equal(V.whcEingerichtetMeldung(), V.STRINGS.whcEingerichtetGeraet);
  for (const t of [V.STRINGS.whcEingerichtetGeraet, V.STRINGS.zugangNeueDateiText]) assert.ok(typeof t === 'string' && t.length > 20, 'Satz steht im Textsatz');
});

test('[Zugang·WebKit-Tab] Code entfernt: der Datei-Schritt folgt, die alte Datei öffnete sonst weiter mit dem Code', async () => {
  const { V, document } = await codeEinrichtenUeberEinstellungen(true);
  V.ui.modal({ titel: 'x', koerperHTML: '<p>x</p>', primaerLabel: 'x', onPrimaer: (s) => s() });   // den Datei-Schritt von eben ersetzen
  V._whcEntfernenFragen();
  await document.getElementById('m-zweit').onclick();   // Entfernen ist die rote Zweitaktion (rueckfrageUnumkehrbar)
  const html = await warteAuf(document, (h) => (h.includes('id="safari-datei-nach-anlegen"') ? h : null));
  assert.ok(html && html.includes(V.escapeHTML(V.STRINGS.zugangNeueDateiText)));
});

test('[Zugang·Klasse] jeder Zugangswechsel ruft den einen Datei-Weg: Code (Einstellungen), Code entfernt, Fach eingerichtet, Fach entfernt', () => {
  const KERN = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const rumpf = (kopf) => { const a = KERN.indexOf(kopf); assert.ok(a >= 0, kopf); return KERN.slice(a, KERN.indexOf('\n}\n', a)); };
  assert.match(rumpf('async function _whcKontrolleEinrichten('), /zugangGeaendertDateiFuehren\(weiter\)/);
  assert.match(rumpf('function _whcEntfernenFragen('), /zugangGeaendertDateiFuehren\(\)/);
  assert.match(rumpf('function flowEmpfaengerkreisFach('), /kreiseFachGesetztToast[\s\S]*zugangGeaendertDateiFuehren\(flowEinstellungen\)/);
  assert.match(rumpf('function flowEmpfaengerkreisFachEntfernen('), /kreiseFachEntferntToast[\s\S]*zugangGeaendertDateiFuehren\(flowEinstellungen\)/);
  // Der Passwortwechsel schreibt die Datei selbst, vor dem internen Speicher.
  assert.match(rumpf('async function passwortWechselDurchfuehren('), /weg = await depotHerunterladen\(\{ mark \}\);/);
  // Rot-Beweis im Test: ein Fach-Weg ohne den Datei-Weg fiele auf.
  assert.doesNotMatch(rumpf('function flowEmpfaengerkreisFach(').replace('zugangGeaendertDateiFuehren(flowEinstellungen)', 'flowEinstellungen()'), /zugangGeaendertDateiFuehren/);
});

/* ── Bestand seit v1.0.922: Code eingerichtet, die zuletzt abgelegte Datei älter oder ohne Zeitpunkt ── */
async function bestand(webkit, sicherungsStand) {
  const k = await depot(webkit);
  await k.V.whcHuelleWickeln(PW, k.V.whcCodeLesen(k.V.whcCodeErzeugen()));
  const d = k.V.getData();
  if (sicherungsStand === undefined) delete d.sicherungsStand; else d.sicherungsStand = sicherungsStand;
  return k;
}

test('[Bestand·WebKit-Tab] Code da, Datei ohne Zeitpunkt: einmal der Hinweis mit Knopf, danach der Status', async () => {
  const { V, document } = await bestand(true, undefined);
  assert.equal(V.whcHuelleVorhanden(), true, 'Vorbedingung');
  assert.equal(V.dateiOhneCodeFaellig(), true);
  assert.equal(V.dateiOhneCodeHinweisVielleichtZeigen(), true);
  const html = await warteAuf(document, (h) => (h.includes('id="datei-ohne-code"') ? h : null));
  assert.ok(html && html.includes(V.escapeHTML(V.STRINGS.dateiOhneCodeText)) && html.includes(V.escapeHTML(V.STRINGS.dateiOhneCodeKnopf)));
  assert.equal(V.dateiOhneCodeHinweisVielleichtZeigen(), false, 'einmal je Sitzung');
  const m = V.saveStatusModell();
  assert.equal(m.zustand, 'keine-datei');
  assert.equal(m.ohneCode, true, 'der Status sagt: Ihre Datei enthält den Code noch nicht');
  assert.equal(m.knopfAktiv, true);
});

test('[Bestand·WebKit-Tab] Datei vor dem Code (Stand ohne Merker) zählt als „noch nicht“; nach neuem Ablegen verschwindet der Hinweis', async () => {
  const { V } = await bestand(true, { letzteDateiIso: '2026-11-01T10:00:00.000Z', aenderungenDanach: 0 });
  assert.equal(V.dateiOhneCodeFaellig(), true);
  V.markiereAlsDateiGesichert();   // neue Datei bestätigt abgelegt, mit dem Code
  assert.equal(V.getData().sicherungsStand.whcInDatei, true);
  assert.equal(V.dateiOhneCodeFaellig(), false);
  assert.notEqual(V.saveStatusModell().ohneCode, true);
  assert.equal(V.dateiOhneCodeHinweisVielleichtZeigen(), false);
});

test('[Anlegen·WebKit-Tab] neues Depot: keine Meldung über ältere Dateien, und nach „Später“ im Datei-Schritt kein zweiter Dialog, der Zustand im Kopf bleibt', async () => {
  const { V, document, erster } = await anlegenBisErsterSchritt(true);
  assert.equal(erster, 'code');
  const toasts = [];
  V.ui.toast = (t) => toasts.push(t);
  const code = (/id="whc-code"[^>]*>([\s\S]*?)<\/p>/.exec(modalHTML(document)) || [])[1].replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  const stub = document.getElementById;
  const kontrolle = { value: code, hidden: false, textContent: '', addEventListener() {}, focus() {} };
  document.getElementById = (id) => (id === 'whc-kontrolle' ? kontrolle : stub(id));
  await document.getElementById('m-ok').onclick();
  document.getElementById = stub;
  assert.equal(await warteAuf(document, (h) => (schritt(h) === 'datei' ? 'datei' : null), 20000), 'datei');
  assert.equal(V.whcHuelleVorhanden(), true, 'Vorbedingung: der Code ist eingerichtet');
  assert.ok(!toasts.includes(V.STRINGS.whcEingerichtetGeraet), 'ein neues Depot hat keine älteren Dateien');
  assert.ok(!toasts.includes(V.STRINGS.whcEingerichtet), 'nicht „mit der Datei gespeichert“: es wurde keine geschrieben');
  document.getElementById('m-zweit').onclick();   // „Später“ im Datei-Schritt
  assert.equal(V.dateiOhneCodeHinweisVielleichtZeigen(), false, 'der Datei-Schritt hat es in dieser Sitzung schon gesagt');
  const m = V.saveStatusModell();
  assert.equal(m.ohneCode, true, 'der Zustand im Kopf sagt es weiter');
  assert.equal(m.knopfAktiv, true, 'mit Knopf zur neuen Datei');
  assert.match(V.STRINGS.dateiOhneCodeTitel, /Code/, 'der Zustand nennt den Code');
  // Nächstes Öffnen: eine neue Sitzung mit demselben gespeicherten Stand (Code eingerichtet, keine Datei mit dem Code) zeigt den
  // Hinweis genau einmal.
  const gespeichert = V.getData().sicherungsStand;
  const naechste = await bestand(true, gespeichert === undefined ? undefined : JSON.parse(JSON.stringify(gespeichert)));
  assert.equal(naechste.V.dateiOhneCodeFaellig(), true);
  assert.equal(naechste.V.dateiOhneCodeHinweisVielleichtZeigen(), true, 'beim nächsten Öffnen kommt der Hinweis');
  assert.equal(naechste.V.dateiOhneCodeHinweisVielleichtZeigen(), false, 'genau einmal');
});


test('[Bestand·Gegenprobe] Chromium im Tab und Depot ohne Code: kein Hinweis', async () => {
  assert.equal((await bestand(false, undefined)).V.dateiOhneCodeFaellig(), false);
  const { V } = await depot(true);
  assert.equal(V.whcHuelleVorhanden(), false);
  assert.equal(V.dateiOhneCodeFaellig(), false);
});

test('[Bestand·Öffnen] die Datei ohne Code nennt beim Öffnen mit Code den Weg: mit Passwort öffnen, Code einrichten, neu ablegen', async () => {
  const { V } = await depot(true);
  assert.match(V.STRINGS.whcFehlerKeineHuelle, /Passwort/);
  assert.match(V.STRINGS.whcFehlerKeineHuelle, /neu ab/);
});
