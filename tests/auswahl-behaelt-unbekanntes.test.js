'use strict';
/* AUSWAHL-INHALT-AUSSERHALB-OPTIONEN und PRUEFRHYTHMUS-AUSSERHALB-STUFEN (22.12.2026).
   Stand der gespeicherte Inhalt eines Auswahlfelds nicht unter den Optionen, zeichnete der Kern ihn nicht, und das nächste Sichern
   löschte ihn ohne Eingabe. Jetzt bleibt er gewählt und sichtbar, bis die Person etwas anderes wählt.
   Gelesen wird hier, was der Browser läse: der Wert der vorgewählten Option, die gedrückten Knöpfe. Den Weg durch die Oberfläche über
   Bereiche, Situationen, Lebenslagen, Listeneinträge, Dialog und Assistenten halten die Browser-Proben „[Bearbeiten ohne Änderung·Auswahl]“. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const FREMD = 'inhalt-aus-anderer-vorlage';
const gleich = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);

async function depot(kern) {
  const { V } = ladeKern({ ...(kern ? { htmlPfad: kern, backen: true } : {}), zusatzBindungen: ['_faltContainer', 'SEKTOR_BY_ID', '_listenEintragPruefen', '_listenEintragSystemfelderErhalten',
    '_dokumentRhythmusOptionenHTML', 'dokumentAnlegen', 'dokumentSetzen', 'dokumentLesen', 'WIZARDS', 'wizardSchrittSetzen', 'wizardSchrittZiel'] });
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Lena');
  return V;
}
function element(attrs, value) {
  const hat = (n) => Object.prototype.hasOwnProperty.call(attrs, n);
  return { value, options: attrs.__optionen, dataset: { typ: attrs['data-typ'] }, getAttribute: (n) => (hat(n) ? attrs[n] : null), hasAttribute: hat,
    closest: () => null, setAttribute: () => {}, removeAttribute: () => {} };
}
function behaelter(els) {
  const passt = (el, sel) => { const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel); return !!m && el.hasAttribute(m[1]) && (m[2] === undefined || el.getAttribute(m[1]) === m[2]); };
  return { querySelectorAll: (sel) => els.filter((e) => passt(e, sel)), querySelector: (sel) => els.find((e) => passt(e, sel)) || null };
}
const optionen = (html) => [...html.matchAll(/<option value="([^"]*)"([^>]*)>([^<]*)</g)].map((m) => ({ value: m[1], gewaehlt: /\bselected\b/.test(m[2]), text: m[3] }));
const knoepfe = (html) => [...html.matchAll(/value="([^"]*)" aria-pressed="([^"]*)">([^<]*)</g)].map((m) => ({ value: m[1], gewaehlt: m[2] === 'true', text: m[3] }));
function gezeichnet(html, feld) {
  if (feld.typ === 'mehrfachauswahl') return knoepfe(html).map((k) => element({ 'data-edit-multi': feld.id, 'aria-pressed': String(k.gewaehlt) }, k.value));
  const o = optionen(html);
  return [element({ 'data-edit': feld.id, 'data-typ': 'auswahl', __optionen: o }, (o.find((x) => x.gewaehlt) || o[0]).value)];
}
// Alle Auswahlfelder der Bereiche: { sid, feld }; mit `liste` die Listenfelder.
function felder(V, passt) {
  const raus = [];
  const gehe = (sid, o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x) => gehe(sid, x)); return; }
    if (o.id && o.typ) { if (passt(o)) raus.push({ sid, feld: o }); return; }
    for (const k of Object.keys(o)) gehe(sid, o[k]);
  };
  for (const s of Object.values(V.__zusatz.SEKTOR_BY_ID)) for (const k of Object.keys(s)) gehe(s.id, s[k]);
  return raus;
}
function sichern(V, sid, feld, wert, els) {
  V.getData().sektoren[sid] = Object.assign({}, V.getData().sektoren[sid], { [feld.id]: wert });
  const zeichen = els || gezeichnet(V.feldInputHTML(feld, wert), feld);
  const geaendert = V.__zusatz._faltContainer(behaelter(zeichen), V.getData().sektoren[sid], (neu) => V.kernAPI.schreibBereich(sid, neu), sid);
  return { nachher: V.getData().sektoren[sid][feld.id], geaendert };
}

for (const typ of ['auswahl', 'mehrfachauswahl']) {
  test('[Auswahl behält Unbekanntes] Bereich, ' + typ + ': jedes Feld übersteht das Sichern ohne Eingabe', async () => {
    const V = await depot();
    const alle = felder(V, (f) => f.typ === typ && Array.isArray(f.optionen) && f.optionen.length);
    assert.ok(alle.length, 'Vorbedingung: Felder dieser Art gefunden');
    const verloren = [];
    for (const { sid, feld } of alle) {
      const wert = typ === 'auswahl' ? FREMD : [feld.optionen[0].wert, FREMD];
      const r = sichern(V, sid, feld, wert);
      if (JSON.stringify(r.nachher) !== JSON.stringify(wert) || r.geaendert.length) verloren.push(sid + '.' + feld.id);
    }
    assert.deepEqual(verloren, []);
  });
}

test('[Auswahl behält Unbekanntes·Rot-Beweis] ohne die Ergänzung der Optionen löscht das Sichern den Inhalt', async () => {
  const anker = '.concat(_auswahlUnbekannt(feld, wert).map((w) => ({ wert: w, label: _nichtVorgesehenText(w) })))';
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(quelle.split(anker).length, 2, 'Vorbedingung: der Anker trifft genau einmal');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'auswahl-unbekannt-'));
  try {
    const kern = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(kern, quelle.replace(anker, ''));
    const V = await depot(kern);
    for (const typ of ['auswahl', 'mehrfachauswahl']) {
      const { sid, feld } = felder(V, (f) => f.typ === typ && Array.isArray(f.optionen) && f.optionen.length)[0];
      const wert = typ === 'auswahl' ? FREMD : [feld.optionen[0].wert, FREMD];
      assert.ok(!JSON.stringify(sichern(V, sid, feld, wert).nachher || '').includes(FREMD), typ + ': der Inhalt ist verloren');
    }
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[Auswahl behält Unbekanntes] der Inhalt steht genau einmal gewählt da, mit dem vorhandenen Hinweis; ein bekannter Inhalt bekommt keinen Zusatz', async () => {
  const V = await depot();
  const feld = { id: 'probe', optionen: [{ wert: 'a', label: 'A' }, { wert: 'b', label: 'B' }] };
  const text = FREMD + ' — ' + V.STRINGS.optionHierNichtVorgesehen;
  gleich(optionen(V.feldInputHTML(Object.assign({ typ: 'auswahl' }, feld), FREMD)).filter((o) => o.gewaehlt), [{ value: FREMD, gewaehlt: true, text }]);
  gleich(knoepfe(V.feldInputHTML(Object.assign({ typ: 'mehrfachauswahl' }, feld), ['b', FREMD])).filter((o) => o.gewaehlt),
    [{ value: 'b', gewaehlt: true, text: 'B' }, { value: FREMD, gewaehlt: true, text }]);
  for (const [typ, wert] of [['auswahl', 'a'], ['auswahl', ''], ['mehrfachauswahl', ['a']], ['mehrfachauswahl', undefined]]) {
    assert.ok(!V.feldInputHTML(Object.assign({ typ }, feld), wert).includes(V.STRINGS.optionHierNichtVorgesehen), typ + ' ' + wert);
  }
});

test('[Auswahl behält Unbekanntes] wählt die Person etwas anderes oder entfernt sie die Auswahl, gilt das', async () => {
  const V = await depot();
  const { sid, feld } = felder(V, (f) => f.typ === 'auswahl' && Array.isArray(f.optionen) && f.optionen.length > 1)[0];
  const o = optionen(V.feldInputHTML(feld, FREMD));
  const eingabe = (w) => [element({ 'data-edit': feld.id, 'data-typ': 'auswahl', __optionen: o }, w)];
  assert.equal(sichern(V, sid, feld, FREMD, eingabe(feld.optionen[1].wert)).nachher, feld.optionen[1].wert);
  assert.equal(sichern(V, sid, feld, FREMD, eingabe('')).nachher, undefined);
});

test('[Auswahl behält Unbekanntes] ein Feld, das die Ansicht nicht zeichnet, bleibt beim Sichern gespeichert', async () => {
  const V = await depot();
  const { sid, feld } = felder(V, (f) => f.typ === 'auswahl' && Array.isArray(f.optionen))[0];
  assert.equal(sichern(V, sid, feld, FREMD, []).nachher, FREMD);
});

test('[Auswahl behält Unbekanntes] Listeneintrag: der gespeicherte Inhalt wird angenommen, ein neuer unbekannter nicht', async () => {
  const V = await depot();
  const ort = felder(V, (f) => f.typ === 'liste' && (f.unterFelder || []).some((u) => u.typ === 'auswahl' && !u.sichtbarWenn && !u.verborgenWenn)
    && !(f.unterFelder || []).some((u) => u.pflicht))[0];
  const u = ort.feld.unterFelder.find((x) => x.typ === 'auswahl' && !x.sichtbarWenn && !x.verborgenWenn);
  V.getData().sektoren[ort.sid] = Object.assign({}, V.getData().sektoren[ort.sid], { [ort.feld.id]: [{ id: 'e1', [u.id]: FREMD }] });
  const pruefen = (wert, index) => V.__zusatz._listenEintragPruefen(ort.sid, ort.feld.id, ort.feld, { [u.id]: wert }, index);
  assert.equal(pruefen(FREMD, 0).ok, true);
  assert.equal(pruefen('noch-ein-anderer', 0).grund, 'auswahl');
  assert.equal(pruefen(FREMD, -1).grund, 'auswahl', 'ein neuer Eintrag kennt keinen gespeicherten Inhalt');
});

test('[Auswahl behält Unbekanntes] Listeneintrag: was an einem unbekannten Inhalt hängt, bleibt, solange er unverändert steht', async () => {
  const V = await depot();
  const ort = felder(V, (f) => f.typ === 'liste' && (f.unterFelder || []).some((u) => u.sichtbarWenn
    && f.unterFelder.some((t) => t.id === u.sichtbarWenn.feld && t.typ === 'auswahl' && !t.sichtbarWenn)))[0];
  assert.ok(ort, 'Vorbedingung: eine Liste mit einem Unterfeld, das an einem Auswahlfeld hängt');
  const kind = ort.feld.unterFelder.find((u) => u.sichtbarWenn && ort.feld.unterFelder.some((t) => t.id === u.sichtbarWenn.feld && t.typ === 'auswahl' && !t.sichtbarWenn));
  const tor = ort.feld.unterFelder.find((t) => t.id === kind.sichtbarWenn.feld);
  const erhalten = (vorher, neu) => V.__zusatz._listenEintragSystemfelderErhalten(ort.sid, ort.feld.id, { id: 'e1', [tor.id]: vorher, [kind.id]: 'Angabe' }, { [tor.id]: neu })[kind.id];
  assert.equal(erhalten(FREMD, FREMD), 'Angabe');
  const andere = tor.optionen.map((o) => o.wert).find((w) => ![].concat(kind.sichtbarWenn.wert).includes(w));
  assert.equal(erhalten(FREMD, andere), undefined, 'nach einer neuen Wahl gilt die Regel für ausgeblendete Felder');
  assert.equal(erhalten(andere, andere), undefined, 'bei bekanntem Inhalt bleibt die Regel für ausgeblendete Felder');
});

test('[Auswahl behält Unbekanntes] Assistent: eine weitere Wahl nimmt den unbekannten Inhalt mit, ein neuer unbekannter wird abgelehnt', async () => {
  const V = await depot();
  const Z = V.__zusatz;
  let treffer = null;
  for (const w of [].concat(Array.isArray(Z.WIZARDS) ? Z.WIZARDS : Object.values(Z.WIZARDS))) (w.schritte || []).forEach((s, i) => {
    const ziel = Z.wizardSchrittZiel(w, s);
    if (!treffer && s.feld && s.feld.typ === 'mehrfachauswahl' && ziel && ziel.sektor && !ziel.liste) treffer = { w, i, s, ziel };
  });
  assert.ok(treffer, 'Vorbedingung: ein Assistent mit Mehrfachauswahl');
  const { w, i, s, ziel } = treffer;
  const [a, b] = s.feld.optionen.map((o) => o.wert);
  V.getData().sektoren[ziel.sektor] = Object.assign({}, V.getData().sektoren[ziel.sektor], { [s.feld.id]: [a, FREMD] });
  assert.equal(Z.wizardSchrittSetzen(w.id, i, [a, b, FREMD]).ok, true);
  gleich(V.getData().sektoren[ziel.sektor][s.feld.id], [a, b, FREMD]);
  assert.equal(Z.wizardSchrittSetzen(w.id, i, [a, 'noch-ein-anderer']).grund, 'auswahl');
});

test('[Prüfrhythmus] ein Rhythmus außerhalb der Stufen steht gewählt da und bleibt gespeichert; die Stufen bleiben, wie sie waren', async () => {
  const Z = (await depot()).__zusatz;
  const wahl = (n) => optionen(Z._dokumentRhythmusOptionenHTML(n)).filter((o) => o.gewaehlt);
  assert.deepEqual(wahl(18).map((o) => o.value), ['18']);
  assert.match(wahl(18)[0].text, /18/);
  for (const n of [0, 6, 12, 24, 36]) {
    assert.deepEqual(wahl(n).map((o) => o.value), [String(n)]);
    assert.equal(optionen(Z._dokumentRhythmusOptionenHTML(n)).length, 5);
  }
  const d = Z.dokumentAnlegen({ name: 'Probe', sektorId: Object.keys(Z.SEKTOR_BY_ID)[0], quelle: 'eigen', pruefIntervallMonate: 18 }, new Date());
  const id = (d.doc || d).id;
  Z.dokumentSetzen(id, 'name', 'Probe zwei');
  assert.equal(Z.dokumentLesen(id).pruefIntervallMonate, 18);
});
