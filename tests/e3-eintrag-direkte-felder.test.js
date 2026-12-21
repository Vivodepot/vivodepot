'use strict';
/* E3 (19.12.2026, Designhandbuch §9/§12, Dummy 4 „direkte Felder“), Kern-Anteil.
   · Die offene Rubrik im Detail steht offen da und trägt die Felder direkt, im eigenen Depot als Eingaben. Ihre Kopfzeile (Titel, Pille,
     Inhaltszeile) blendet das Erscheinungsbild aus, nicht der Kern: die Darstellung gehört ins Modul (Probe des Modul-Wagens).
   · Unter einem eingelesenen Feld steht klein die Herkunft (Zeichen und Stelle); selbst Eingetragenes bekommt keine Zeile
     (Entscheidung zur Anzeige 17.11.2026, wie Suche und Fristen).
   · Ein bestehender Listeneintrag steht als Eingaben mit seinen Werten, ohne Bearbeiten-Knopf; geschrieben wird beim Verlassen, nur bei
     einer Änderung, ohne Verlust an Unterfeldern ohne Eingabe und an Angaben außerhalb der Unterfelder.
   Rot-Beweis: am Kanon vor dem Umbau fehlt die Herkunftszeile, und der Listeneintrag steht als Text mit Bearbeiten-Knopf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

async function rendern() {
  const { V, document } = ladeKern({ produkt: 'privat-de' });
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  return { V, html: (id) => { V.renderSektor(id); return String(document.getElementById('content').innerHTML); } };
}
// Rein: das Markup der offenen Rubrik im Detail, von ihrem Anfang bis zu ihrem Ende (geschachtelte <details> mitgezählt).
function offeneRubrik(h) {
  const d = h.slice(h.indexOf('class="bereich-detail"'));
  const m = /<details class="feldgruppen-karte[^"]*" data-karte="[^"]*"[^>]*data-rubrik-offen[^>]*>/.exec(d);
  if (!m) return null;
  const re = /<details\b|<\/details>/g; re.lastIndex = m.index + 1;
  let tiefe = 1, t;
  while ((t = re.exec(d))) { tiefe += t[0] === '</details>' ? -1 : 1; if (!tiefe) return { kopf: m[0], html: d.slice(m.index, t.index) }; }
  return null;
}

test('[E3·Direkt] jede offene Rubrik steht offen und trägt ihre Felder als direkte Eingaben', async () => {
  const { V, html } = await rendern();
  const funde = [];
  let geprueft = 0;
  for (const b of V.bereicheAlle()) {
    if (!(b.sektionen || []).some((s) => (s.felder || []).length)) continue;
    const r = offeneRubrik(html(b.id));
    if (!r) continue;   // eine Abschnitts-Rubrik (Register) ist offen: keine Gruppenkarte
    geprueft++;
    if (!/\sopen[\s>]/.test(r.kopf)) funde.push(b.id + ': offene Rubrik nicht offen');
    if (!/<(input|select|textarea)\b/.test(r.html.slice(r.html.indexOf('</summary>')))) funde.push(b.id + ': keine direkte Eingabe');
  }
  assert.ok(geprueft >= 5, 'zu wenige Bereiche geprüft: ' + geprueft);
  assert.deepEqual(funde, []);
});

test('[E3·Herkunft] eingelesen: Zeile mit Stelle unter dem Feld; selbst eingetragen: keine Zeile', async () => {
  const { V, html } = await rendern();
  V.sektorFeldSetzen('identity', 'givenName', 'Erika', { eingabeArt: 'import', quelle: 'Bürgeramt Beispielstadt' });
  V.sektorFeldSetzen('identity', 'familyName', 'Probe');
  const r = offeneRubrik(html('identity'));
  assert.ok(r, 'offene Rubrik in Identität');
  const zeile = /<p class="feld-herkunft" data-feld-herkunft="givenName">([\s\S]*?)<\/p>/.exec(r.html);
  assert.ok(zeile, 'Herkunftszeile unter dem eingelesenen Feld');
  assert.match(zeile[1], /Bürgeramt Beispielstadt/);
  assert.match(zeile[1], /class="herkunft-zeichen" role="img"/);
  assert.ok(!/data-feld-herkunft="familyName"/.test(r.html), 'selbst Eingetragenes ohne Herkunftszeile');
  assert.ok(r.html.indexOf('data-feld="givenName"') < r.html.indexOf('data-feld-herkunft="givenName"'), 'die Zeile steht unter dem Feld');
});

/* Schritt 2: ein bestehender Listeneintrag steht als direkte Felder (kein Text mit Bearbeiten-Knopf) und wird beim Verlassen über denselben
   Weg wie der frühere Dialog geschrieben. Datenverlust-Probe: die stabile id, Schlüssel außerhalb der Unterfelder und
   Unterfelder ohne Eingabe im Behälter bleiben; ein Verlassen ohne Änderung schreibt nichts. */
const ZUSATZ = { produkt: 'privat-de', zusatzBindungen: ['_listeInlineAendern'] };
// Ein Behälter wie im Browser, aus Werten je Unterfeld: genau die Anfragen, die liesEintragAusDOM und _listeInlineAendern stellen.
function behaelter(werte) {
  return {
    querySelector(sel) {
      let m = /^\[data-eintrag-edit="([^"]+)"\]$/.exec(sel);
      if (m) return Object.prototype.hasOwnProperty.call(werte, m[1]) ? { value: werte[m[1]], checked: false } : null;
      m = /^\[data-sub-zeile="([^"]+)"\]$/.exec(sel);
      if (m) return Object.prototype.hasOwnProperty.call(werte, m[1]) ? { hidden: false } : null;
      return null;
    },
    querySelectorAll() { return []; },
  };
}
async function mitFahrzeug() {
  const { V, document } = ladeKern(ZUSATZ);
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  V.listenEintragHinzufuegen('mobility', 'vehicles', { registrationPlate: 'B-AB 1', vehicleRegistrationDocument: 'Ordner Auto' });
  const feld = V.SEKTOR_BY_ID.mobility.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'vehicles');
  return { V, document, feld };
}

test('[E3·Liste] ein bestehender Eintrag steht als Eingaben mit seinen Werten, ohne Bearbeiten-Knopf; Entfernen bleibt', async () => {
  const { V, document } = await mitFahrzeug();
  V.renderSektor('mobility');
  const h = String(document.getElementById('content').innerHTML);
  const box = /<div class="liste-inline" data-liste-inline="vehicles" data-liste-index="0" data-liste-id="[^"]+">[\s\S]*?(?=<button type="button" class="btn-mini btn-mini-warnung")/.exec(h);
  assert.ok(box, 'der Eintrag steht als Behälter mit Stelle 0');
  assert.match(box[0], /data-eintrag-edit="registrationPlate"[^>]*value="B-AB 1"|value="B-AB 1"[^>]*data-eintrag-edit="registrationPlate"/);
  assert.ok(!/data-eintrag-bearbeiten=/.test(h.slice(h.indexOf('data-feld-liste="vehicles"'))), 'kein Bearbeiten-Knopf an der Liste');
  assert.match(h, /data-eintrag-entfernen="0"/);
});

test('[E3·Liste] Verlassen mit Änderung schreibt; id und Unterfelder ohne Eingabe bleiben', async () => {
  const { V, feld } = await mitFahrzeug();
  const box = behaelter({ registrationPlate: 'B-CD 2', vehicleRegistrationDocument: '' });   // ein Wert geändert, einer geleert; der dritte ohne Eingabe
  V.getData().sektoren.mobility.vehicles[0].leaseAgreementStorageLocation = 'Schublade';
  const id = V.getData().sektoren.mobility.vehicles[0].id;
  assert.ok(id, 'Voraussetzung: der Eintrag trägt eine stabile id');
  assert.equal(V.__zusatz._listeInlineAendern('mobility', feld, box, 0), true);
  const e = V.getData().sektoren.mobility.vehicles[0];
  assert.equal(e.registrationPlate, 'B-CD 2');
  assert.ok(!('vehicleRegistrationDocument' in e), 'geleert = entfernt, wie im Dialog');
  assert.equal(e.leaseAgreementStorageLocation, 'Schublade', 'ohne Eingabe im Behälter bleibt der Wert');
  assert.equal(e.id, id, 'die stabile id bleibt');
});

test('[E3·Liste] Verlassen ohne Änderung schreibt nichts', async () => {
  const { V, feld } = await mitFahrzeug();
  const vorher = JSON.stringify(V.getData().sektoren.mobility.vehicles);
  const zaehler = V.ungespeichertAnzahl();
  assert.equal(V.__zusatz._listeInlineAendern('mobility', feld, behaelter({ registrationPlate: 'B-AB 1', vehicleRegistrationDocument: 'Ordner Auto' }), 0), false);
  assert.equal(JSON.stringify(V.getData().sektoren.mobility.vehicles), vorher);
  assert.equal(V.ungespeichertAnzahl(), zaehler, 'kein Schreibvorgang, kein Stempel');
});

/* Rot-Beweis (Datenverlust): ein Schreiben beim Verlassen, das den Eintrag nur aus den Eingaben neu baut (ohne Zusammenführen mit dem
   gespeicherten Eintrag und ohne den Schutz für Unterfelder ohne Eingabe), verliert den Wert eines Unterfelds ohne Eingabe.
   Dieselbe Probe wie oben fällt an dieser Fassung; der Kern wird dafür als Kopie mit genau dieser Änderung geladen. */
test('[E3·Liste·Rot-Beweis] ein Schreiben ohne Zusammenführen verliert Werte ohne Eingabe und fällt', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const a = '  const zusammen = Object.assign({}, alt);';
  const b = "    if (!(zeile && zeile.hidden) && !_hatEingabe(uf.id)) continue;\n";
  assert.equal(quelle.split(a).length, 2, 'die Zusammenführung steht genau einmal im Kern');
  assert.equal(quelle.split(b).length, 2, 'der Schutz für Unterfelder ohne Eingabe steht genau einmal im Kern');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'e3-rot-'));
  const pfad = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(pfad, quelle.replace(a, '  const zusammen = {};').replace(b, ''));
  try {
    const { V } = ladeKern(Object.assign({}, ZUSATZ, { htmlPfad: pfad, backen: true }));
    await V.depotAnlegen('pw');
    V.akteurSelbstErklaeren('Tester');
    V.listenEintragHinzufuegen('mobility', 'vehicles', { registrationPlate: 'B-AB 1', vehicleRegistrationDocument: 'Ordner Auto' });
    V.getData().sektoren.mobility.vehicles[0].leaseAgreementStorageLocation = 'Schublade';
    const feld = V.SEKTOR_BY_ID.mobility.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'vehicles');
    V.__zusatz._listeInlineAendern('mobility', feld, behaelter({ registrationPlate: 'B-CD 2', vehicleRegistrationDocument: '' }), 0);
    const e = V.getData().sektoren.mobility.vehicles[0];
    assert.equal(e.registrationPlate, 'B-CD 2', 'die Fassung schreibt');
    assert.notEqual(e.leaseAgreementStorageLocation, 'Schublade', 'die fehlerhafte Fassung verliert den Wert ohne Eingabe, die Probe oben fällt an ihr');
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
});

/* Verlassen ohne focusout (19.12.2026, Datenverlust): Zurück (popstate), Schließen (pagehide, beforeunload) und Tab-Wechsel
   (visibilitychange) übernehmen die Eingaben eines bestehenden Eintrags, bevor die Ansicht wechselt, die Seite geht oder der
   Hintergrund-Schutz greift. Ohne diese Übernahme verliert die Fassung das Getippte; das zeigt der Rot-Beweis unten. */
async function mitFahrzeugUndEreignissen(quellePfad) {
  const handler = {};
  const opts = Object.assign({}, ZUSATZ, { zusatzBindungen: ['_listeInlineAendern', '_listeInlineOffeneUebernehmen'],
    windowAddEventListener: (art, fn) => { (handler[art] = handler[art] || []).push(fn); } });
  if (quellePfad) { opts.htmlPfad = quellePfad; opts.backen = true; }
  const k = ladeKern(opts);
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.listenEintragHinzufuegen('mobility', 'vehicles', { registrationPlate: 'B-AB 1', vehicleRegistrationDocument: 'Ordner Auto' });
  const feld = k.V.SEKTOR_BY_ID.mobility.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'vehicles');
  // Der Behälter im Bereich, wie ihn die Verdrahtung ausstattet: mit seinem Übernehmer.
  const box = behaelter({ registrationPlate: 'B-ZU 9', vehicleRegistrationDocument: 'Ordner Auto' });
  box._vdUebernehmen = () => k.V.__zusatz._listeInlineAendern('mobility', feld, box, 0);
  k.document.querySelectorAll = (sel) => (sel === '[data-liste-inline][data-liste-index]' ? [box] : []);
  return Object.assign(k, { handler, feld });
}
for (const art of ['popstate', 'pagehide', 'beforeunload']) {
  test('[E3·Liste·Verlassen] ' + art + ': das Getippte im Eintrag steht danach im Depot', async () => {
    const { V, handler } = await mitFahrzeugUndEreignissen();
    assert.ok((handler[art] || []).length, 'ein Handler für ' + art + ' ist angemeldet');
    for (const fn of handler[art]) { try { fn({ state: null, preventDefault() {}, returnValue: undefined }); } catch (_) { /* andere Arbeit des Handlers im Stub */ } }
    assert.equal(V.getData().sektoren.mobility.vehicles[0].registrationPlate, 'B-ZU 9');
    assert.equal(V.getData().sektoren.mobility.vehicles[0].vehicleRegistrationDocument, 'Ordner Auto');
  });
}
test('[E3·Liste·Verlassen] Tab-Wechsel: visibilitychange übernimmt vor dem Hintergrund-Schutz', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.match(quelle, /if \(document\.visibilityState === 'hidden'\) \{ _listeInlineOffeneUebernehmen\(\); _hintergrundBeginnen\(\); \}/);
});
test('[E3·Liste·Verlassen] der Behälter gehört zu einem Eintrag: steht an der Stelle ein anderer, wird nichts geschrieben', async () => {
  const { V, feld } = await mitFahrzeugUndEreignissen();
  const box = behaelter({ registrationPlate: 'B-ZU 9' });
  box.getAttribute = (n) => (n === 'data-liste-id' ? 'ein-anderer-eintrag' : null);
  assert.equal(V.__zusatz._listeInlineAendern('mobility', feld, box, 0), false);
  assert.equal(V.getData().sektoren.mobility.vehicles[0].registrationPlate, 'B-AB 1');
});
test('[E3·Liste·Verlassen·Rot-Beweis] ohne die Übernahme in den Handlern bleibt das Getippte beim Zurück und Schließen liegen', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const ohne = quelle.replace("  _listeInlineOffeneUebernehmen();   // E3: Zurück übernimmt offene Eingaben eines Eintrags, bevor die Ansicht wechselt\n", '')
    .replace('() => { _listeInlineOffeneUebernehmen(); _hintergrundWipeVielleicht(); }', '_hintergrundWipeVielleicht')
    .replace("    _listeInlineOffeneUebernehmen();   // E3: offene Eingaben eines Eintrags zählen für die Rückfrage unten mit\n", '');
  assert.notEqual(ohne, quelle);
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'e3-rot-'));
  const pfad = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(pfad, ohne);
  try {
    const { V, handler } = await mitFahrzeugUndEreignissen(pfad);
    for (const art of ['popstate', 'pagehide', 'beforeunload']) for (const fn of handler[art] || []) { try { fn({ state: null, preventDefault() {} }); } catch (_) {} }
    assert.equal(V.getData().sektoren.mobility.vehicles[0].registrationPlate, 'B-AB 1', 'die Fassung ohne Übernahme verliert das Getippte; die Proben oben fallen an ihr');
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
});

/* Lange Feldhinweise in einem bestehenden Eintrag (19.12.2026, U2-ADR-135 Nr. 3): hinter dem Info-Zeichen, Wortlaut unverändert; beim neuen
   Eintrag steht der Hinweis offen. Das gilt für jeden langen Hinweis; geprüft am Hinweis zum früheren Namen.
   Rot-Beweis: ohne die Regel steht er auch im bestehenden Eintrag als offener Absatz. */
function hinweisImBehaelter(V, eintrag) {
  const feld = V.SEKTOR_BY_ID.identity.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === 'formerNames');
  const uf = feld.unterFelder.find((u) => u.id === 'note');
  return { uf, html: V.__zusatz._listeInlineHTML(feld, false, eintrag, eintrag ? 0 : undefined) };
}
const absatz = /<div class="feld-hint[^"]*"[^>]*>[^<]*§ 13 SBGG/;
test('[E3·Hinweis] bestehender Eintrag: langer Hinweis hinter dem Info-Zeichen, als Knopf mit Namen erreichbar', async () => {
  const { V } = ladeKern({ produkt: 'privat-de', zusatzBindungen: ['_listeInlineHTML'] });
  await V.depotAnlegen('pw');
  const { uf, html } = hinweisImBehaelter(V, { name: 'Maria Beispiel', reason: 'personenstand' });
  assert.ok(uf.hint.length > 66, 'Voraussetzung: der Hinweis ist lang');
  assert.doesNotMatch(html, absatz, 'kein offener Absatz');
  const m = /<p id="(info-\d+)-text">[^<]*§ 13 SBGG/.exec(html);
  assert.ok(m, 'der Hinweis steht im Blatt des Info-Zeichens');
  // Das Unterfeld ist reine Anzeige (keine Eingabe): erreichbar ist der Text über den Knopf, der sein Blatt nennt.
  assert.match(html, new RegExp('<button type="button" class="info-knopf" id="' + m[1] + '-knopf" aria-expanded="false" aria-controls="' + m[1] + '-blatt" aria-label="[^"]+"'));
});
test('[E3·Hinweis] neuer Eintrag: der Hinweis steht offen wie bisher', async () => {
  const { V } = ladeKern({ produkt: 'privat-de', zusatzBindungen: ['_listeInlineHTML'] });
  await V.depotAnlegen('pw');
  const { html } = hinweisImBehaelter(V);
  assert.match(html, absatz);
  assert.doesNotMatch(html, /<p id="info-\d+-text">[^<]*§ 13 SBGG/);
});
