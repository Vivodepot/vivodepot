'use strict';
/* PLAN-AUSGABE: BLATT, PDF UND AUSGABEWEG AUS DEM FORMAT-MODUL (18.12.2026)
   Ein erfundenes Modul (tests/helfer/plan-probe-modul.js, mit Seiten, Träger und Blatt) beschreibt:
     [Plan·Blatt·Einlass]   feste Grenzen, Formen und Namen; ein Code nur mit Träger, ein Träger nur mit Code; Knoten gezählt (K1, K2, K3);
                            genau ein Platz für den Vermerk (Erstellt mit, Haftung, Marke), dessen Text setzt der Kern
     [Plan·Blatt·Zeichnen]  Texte, Tabelle je Eintrag mit Gewicht, Code als Rechtecke; Wörter aus dem Textsatz, nie aus dem Modul
     [Plan·Blatt·Nie kürzen] passt ein Wert auch in der kleinsten Größe nicht, entsteht kein Blatt, der Grund nennt den Eintrag
     [Plan·PDF]             echtes jsPDF: je Seite das XML als application/xml in ISO-8859-1-Bytes, Name vom Kern, dazu der Datensatz (K6)
     [Plan·Grund]           die Meldung nennt Eintrag und Feld (Beschriftung aus dem Textsatz), nie den Wert
   Rot-Beweise: je Regel ein Wert oder ein Modul, das anders ausgehen muss. Personen und Werte sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeMitAusgabe } = require('./ausgabe-fang.js');

const { planProbeModul: modul, dataMatrixLaden } = require('./helfer/plan-probe-modul.js');
const kopie = (x) => JSON.parse(JSON.stringify(x));
// Ein Blatt, das mitschreibt: jsPDF-Form, Breite 0,5 mm je Zeichen und pt.
function schreiber() {
  const z = { texte: [], rechtecke: 0, linien: 0, pt: 12 };
  return Object.assign(z, {
    setFont() {}, setFontSize(p) { z.pt = p; }, setLineWidth() {}, setFillColor() {},
    getTextWidth(t) { return String(t).length * z.pt * 0.05; },
    splitTextToSize(t, b) {
      const aus = []; let zeile = '';
      for (const w of String(t).split(' ')) { const n = zeile ? zeile + ' ' + w : w; if (zeile && n.length * z.pt * 0.05 > b) { aus.push(zeile); zeile = w; } else zeile = n; }
      if (zeile) aus.push(zeile); return aus;
    },
    text(t) { z.texte.push(String(t)); }, rect() { z.rechtecke++; }, line() { z.linien++; },
  });
}
async function depot(k, chips) {
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', chips);
}
const chips = (n) => Array.from({ length: n }, (_, i) => ({ text: 'Mittel ' + (i + 1), dosis: '1-0-1' }));

test('[Plan·Blatt·Einlass] feste Grenzen, Formen und Namen; Code und Träger nur zusammen', () => {
  const { V } = ladeKern();
  assert.equal(V.formatModulPruefen(modul()).gueltig, true, 'Gegenprobe');
  const el = (i, aend) => (m) => aend(m.ausgabe.blatt.elemente[i]);
  for (const [fall, aend] of [
    ['Format unbekannt', (m) => { m.ausgabe.blatt.format = 'a0'; }],
    ['Ausrichtung unbekannt', (m) => { m.ausgabe.blatt.ausrichtung = 'schraeg'; }],
    ['unbekannter Schlüssel', (m) => { m.ausgabe.blatt.farbe = 'rot'; }],
    ['Wort __proto__', (m) => { m.ausgabe.blatt.woerter = JSON.parse('{"__proto__":"a.b"}'); }],
    ['Wort als Text', (m) => { m.ausgabe.blatt.woerter.kopf = 'Medikationsplan für'; }],
    ['x über der Grenze', el(0, (e) => { e.x = 501; })],
    ['pt 3', el(0, (e) => { e.pt = 3; })],
    ['ptMin über pt', el(0, (e) => { e.ptMin = 13; })],
    ['Platzhalter mit __proto__', el(0, (e) => { e.inhalt = '{{seite.__proto__}}'; })],
    ['Platzhalter mit Filter', el(0, (e) => { e.inhalt = '{{nr|xml}}'; })],
    ['Text zu lang', el(0, (e) => { e.inhalt = 'x'.repeat(501); })],
    ['Linie zu stark', el(2, (e) => { e.staerke = 6; })],
    ['Code-Kante 201', el(3, (e) => { e.kante = 201; })],
    ['Tabelle mit anderer Liste', el(4, (e) => { e.liste = 'PL.O'; })],
    ['Tabelle als __proto__', el(4, (e) => { e.als = '__proto__'; })],
    ['21 Spalten', el(4, (e) => { e.spalten = Array.from({ length: 21 }, () => ({ b: 5, inhalt: '', pt: 8 })); })],
    ['Elementart unbekannt', (m) => { m.ausgabe.blatt.elemente.push({ art: 'bild', x: 1, y: 1 }); }],
    ['201 Elemente', (m) => { m.ausgabe.blatt.elemente = Array.from({ length: 201 }, () => ({ art: 'linie', x1: 0, y1: 0, x2: 1, y2: 1, staerke: 0.1 })).concat([m.ausgabe.blatt.elemente[3]]); }],
    ['zwei Codes', (m) => { m.ausgabe.blatt.elemente.push(kopie(m.ausgabe.blatt.elemente[3])); }],
    ['Träger ohne Code', (m) => { m.ausgabe.blatt.elemente.splice(3, 1); }],
    ['Code ohne Träger', (m) => { delete m.ausgabe.traeger; }],
    ['Blatt ohne Seiten', (m) => { delete m.ausgabe.seiten; delete m.ausgabe.traeger; }],
    ['Name als Text', (m) => { m.ausgabe.namen.a = 'Name'; }],
    ['ohne Vermerk', (m) => { m.ausgabe.blatt.elemente.splice(5, 1); }],
    ['zwei Vermerke', (m) => { m.ausgabe.blatt.elemente.push(kopie(m.ausgabe.blatt.elemente[5])); }],
    ['Vermerk mit eigenem Text', el(5, (e) => { e.inhalt = 'Erstellt von uns'; })],
    ['Vermerk: Marke über der Grenze', el(5, (e) => { e.markeX = 501; })],
  ]) {
    const g = V.formatModulPruefen(modul(aend));
    assert.equal(g.gueltig, false, fall);
    // __proto__ als Schlüssel weist schon die allgemeine Prüfung jedes Moduls ab, vor dem Plan.
    if (fall !== 'Wort __proto__') assert.equal(g.grund, 'ausgabe-plan', fall);
  }
});

test('[Plan·Blatt·Zeichnen] Texte, Tabelle je Eintrag, Code als Rechtecke; das Wort kommt aus dem Textsatz', async () => {
  dataMatrixLaden();
  try {
    const k = ladeKern();
    await depot(k, chips(2));
    const kanal = k.V.formatModulPruefen(modul()).kanal;
    const r = k.V.planAusgabeSeiten(kanal, { sensibel: true });
    assert.equal(r.ok, true, JSON.stringify(r.gruende));
    assert.equal(r.seiten.length, 1);
    assert.ok(r.seiten[0].bild && r.seiten[0].bild.breite >= 10, 'ein Code je Seite');
    const doc = schreiber();
    k.V.planBlattZeichnen(doc, kanal, r.seiten[0], 1, 1, { kopf: 'Als PDF' });
    assert.deepEqual(doc.texte.slice(0, 3), ['Als PDF 1/1', 'A', 'T']);
    assert.ok(doc.texte.includes('Mittel 1') && doc.texte.includes('Mittel 2') && doc.texte.includes('1-0-1'));
    assert.ok(doc.rechtecke > 20, 'Code als Rechtecke, dazu der Rahmen');
    assert.match(doc.texte.join(' '), /Erstellt mit Vivodepot · /, 'den Vermerk setzt der Kern, mit der Haftung daneben');
    assert.equal(doc.linien, 1);
  } finally { delete global.vdDataMatrix; }
});

test('[Plan·Blatt·Nie kürzen] ein Wert, der auch in der kleinsten Größe nicht passt: kein Blatt, der Grund nennt den Eintrag', async () => {
  dataMatrixLaden();
  try {
    const k = ladeKern();
    const lang = 'Ein sehr langer Arzneimittelname ohne Ende';
    await depot(k, [{ text: 'Kurz', dosis: '1' }, { text: lang, dosis: '1' }]);
    const m = modul((x) => { x.ausgabewerte.grenzen.a = 100; x.ausgabe.blatt.elemente[4].spalten[0].b = 10; x.ausgabe.blatt.elemente[4].zeilenhoehe = 4; });
    const kanal = k.V.formatModulPruefen(m).kanal;
    const r = k.V.planAusgabeSeiten(kanal, { sensibel: true });
    assert.equal(r.ok, true);
    const doc = schreiber();
    assert.throws(() => k.V.planBlattZeichnen(doc, kanal, r.seiten[0], 1, 1, {}), (e) => e.grund === 'blatt-passt-nicht' && e.eintrag === 2);
    assert.ok(!doc.texte.some((t) => t.includes('…') || (lang.startsWith(t) && t !== lang && t.length > 3)), 'nichts gekürzt gezeichnet');
    // Gegenprobe: mit breiter Spalte passt er.
    const breit = k.V.formatModulPruefen(modul((x) => { x.ausgabewerte.grenzen.a = 100; })).kanal;
    assert.doesNotThrow(() => k.V.planBlattZeichnen(schreiber(), breit, k.V.planAusgabeSeiten(breit, { sensibel: true }).seiten[0], 1, 1, {}));
  } finally { delete global.vdDataMatrix; }
});

test('[Plan·PDF] je Seite das XML als application/xml in ISO-8859-1-Bytes, Name vom Kern, dazu der Datensatz des Bereichs', async () => {
  dataMatrixLaden();
  try {
    const k = ladeMitAusgabe();
    await depot(k, [{ text: 'Mittel Müße', dosis: '1-0-1' }].concat(chips(5)));
    const kanal = k.V.formatModulPruefen(modul()).kanal;
    const r = await k.V.planAusgabePdf(kanal, { sensibel: true, zweck: 'aufbewahren' });
    assert.equal(r.ok, true, JSON.stringify(r.gruende));
    assert.equal(r.seiten, 2);
    const bytes = new Uint8Array(await r.blob.arrayBuffer());
    const anh = await k.V.pdfAnhaengeLesen(bytes);
    const xml = anh.filter((a) => /\.xml$/.test(a.dateiname));
    assert.equal(xml.length, 2, 'je Seite eine Datei');
    assert.ok(xml.every((a) => /_Probe-Plan-aus-dem-Bereich-Gesundheit_[12]\.xml$/.test(a.dateiname)), xml.map((a) => a.dateiname).join());
    assert.ok(xml.every((a) => a.subtype === 'application/xml'), 'application/xml');
    const erste = xml.find((a) => /_1\.xml$/.test(a.dateiname));
    const roh = Buffer.from(erste.bytes);
    assert.ok(roh.includes(Buffer.from([0x4d, 0xfc, 0xdf, 0x65])), 'ü und ß als je ein Byte (ISO-8859-1)');
    assert.ok(!roh.includes(Buffer.from([0xc3, 0xbc])), 'Rot-Beweis: kein UTF-8-ü');
    assert.ok(roh.toString('latin1').startsWith('<PL v="7" a1="1" z1="2">'), 'kein Prolog, Seitenattribute');
    assert.ok(anh.some((a) => /\.json$/.test(a.dateiname)), 'der Datensatz des Bereichs als zweite Datei');
  } finally { delete global.vdDataMatrix; }
});

// Auflage Krypto A2 (18.12.2026): Klammern und Rückstrich in Zelle und Kopf bleiben Text; im Inhaltsstrom entsteht kein zusätzlicher Tj.
test('[Plan·PDF·Maskierung] ( ) und \\ in Zelle und Kopf: gleich viele Tj wie ein Wert ohne diese Zeichen, jeder Operand ganz', async () => {
  dataMatrixLaden();
  try {
    const strom = async (wert, kopf) => {
      const k = ladeMitAusgabe();
      await depot(k, [{ text: wert, dosis: '1' }]);
      const kanal = k.V.formatModulPruefen(modul((x) => { x.ausgabewerte.grenzen.a = 40; x.ausgabe.blatt.elemente[4].spalten[0].kopf = kopf; })).kanal;
      const r = await k.V.planAusgabePdf(kanal, { sensibel: true, zweck: 'aufbewahren' });
      assert.equal(r.ok, true, JSON.stringify(r.gruende));
      return Buffer.from(await r.blob.arrayBuffer()).toString('latin1');
    };
    // Die Text-Operatoren des Inhaltsstroms: je Zeile ein Operand und Tj. Die Anhänge (XML, Datensatz) tragen den Wert roh, sie sind keine
    // Operatoren. Ein Operand ist ein Hex-Text oder ein Text in Klammern, in dem jede innere Klammer maskiert ist.
    const ops = (t) => t.split('\n').filter((l) => /\bTj\s*$/.test(l));
    const operandOk = (l) => /^<[0-9A-Fa-f]*>\s*Tj$/.test(l) || /^\((?:[^()\\]|\\.)*\)\s*Tj$/.test(l);
    const boese = await strom('M) Tj (X \\ (a', 'K) Tj (Y \\');
    const brav = await strom('Mx Tjx Xx x xa', 'Kx Tjx Yx x');
    assert.ok(ops(brav).length > 0, 'Vorbedingung: der Strom ist lesbar');
    assert.equal(ops(boese).length, ops(brav).length, 'kein zusätzlicher Tj');
    assert.deepEqual(ops(boese).filter((l) => !operandOk(l)), [], 'jeder Operand ist ein ganzer Text, keine Klammer schließt ihn vorzeitig');
    assert.ok(boese.includes('M) Tj (X'), 'Gegenprobe: der Wert steht roh im Anhang, also wurde er geschrieben');
    // Rot-Beweis der Prüfung: eine unmaskierte Zeile fällt durch.
    assert.equal(operandOk('(M) Tj (X) Tj'), false);
    assert.equal(operandOk('(M\\) Tj \\(X \\\\ \\(a) Tj'), true);
  } finally { delete global.vdDataMatrix; }
});

test('[Plan·Grund] die Meldung nennt Eintrag und Feld, nie den Wert', async () => {
  const k = ladeKern();
  const zuLang = 'Ein sehr langer Name';
  await depot(k, [{ text: 'Kurz', dosis: '1' }, { text: zuLang, dosis: '1' }]);
  const kanal = k.V.formatModulPruefen(modul()).kanal;
  const r = k.V.planAusgabeSeiten(kanal, { sensibel: true });
  assert.equal(r.ok, false);
  const t = k.V.planAusgabeGrundText(kanal, r.gruende[0]);
  assert.ok(t.includes('2') && t.includes('Als PDF'), t);
  assert.ok(!t.includes(zuLang), 'der Wert steht nicht in der Meldung');
});

test('[Plan·Dialog] Beschriftungen des Moduls kommen nur über textContent auf den Bildschirm; ohne Antwort gilt nein (K8)', async () => {
  dataMatrixLaden();
  try {
    const k = ladeKern();
    await depot(k, chips(1));
    const m = modul((x) => {
      x.ausgabe.wahlen = [{ name: 'extra', label: 'strings:btnPdf.text' }];
      x.ausgabe.vorlage.PL.O = { '@wenn': 'wahl.extra', '@attr': { w: 'ja' } };
    });
    k.V.getData().formatModule = [m];
    const box = k.document.getElementById('modal-inhalt');
    const els = {};
    box.querySelector = (sel) => (els[sel] = els[sel] || { textContent: '', style: {}, setAttribute() {}, replaceChildren() {}, addEventListener() {} });
    box.querySelectorAll = () => [];
    let gezeigt = null;
    k.V.ui.modal = (o) => { gezeigt = o; };
    await k.V.flowPlanAusFormatModulAusgeben(m.format, { sensibel: true });
    assert.ok(gezeigt, 'der Dialog steht');
    assert.ok(!gezeigt.koerperHTML.includes('Als PDF'), 'die Beschriftung der Wahl steht nicht im HTML');
    assert.equal(els['[data-plan-wahl-text="0"]'].textContent, 'Als PDF', 'sie kommt über textContent');
    const ohne = k.V.planAusgabeSeiten(k.V.ausgabeKanalFuerFormat(m.format), { sensibel: true });
    assert.equal(ohne.seiten[0].baum.PL.O, undefined, 'ohne Antwort: nein');
  } finally { delete global.vdDataMatrix; }
});
