'use strict';
/* Eine Datumsregel je Sprache für alle Anzeigen (M-DATUM-EN-FUSS, 04.11.2026)
   ───────────────────────────────────────────────────────────────────────────
   Anlass: Im EN-PDF-Fuß und im EN-App-Fuß („As of 04.11.2026“) stand das Datum deutsch mit Punkten, die Prüftermine EN zeigten
   25/03/2026. In DE zeigten die Prüftermine „25.03.26“, der Fuß „04.11.2026“ — dieselbe Seite, zwei Jahreslängen.
   Ursache: Fuß, PDF-Meta und Feldwerte bauten das Datum fest deutsch (`_datumDeutsch`, Punkte von Hand); nur die Prüftermine
   lasen die Sprachregel `datumsformat`, in DE aber mit zweistelligem Jahr.
   Verlangt, je Sprache (privat-de, privat-en, pro-en): App-Fuß, PDF-Fuß (Voll-Depot), Prüftermine, Datumsfeld am Bildschirm und
   im Klartext zeigen ein Datum in genau der Form der Sprachregel — DE TT.MM.JJJJ, EN TT/MM/JJJJ — und in keiner anderen.
   Alle Anzeigen laufen durch die eine Formatstelle (`datumAnzeigen`, U2-ADR-484); die Prüftermine (`datumKurzAnzeige`) auch.
   Ohne Klassenwächter (Launch-Modus 22.11.2026: kein neues Prüfwerkzeug); die Vorbeugung führt der Ratschen-Eintrag
   SPRACHREGELN-NICHT-ANGEWENDET.
   Rot vor dem Fix: EN-Fuß „04.11.2026“, DE-Prüftermin „25.03.26“ (Rot-Beweis unten an den Formen). */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-11-04T10:00:00Z';

function fixierteUhr(iso) {
  const ms = Date.parse(iso);
  return class FixeDate extends Date {
    constructor(...args) { if (args.length === 0) super(ms); else super(...args); }
    static now() { return ms; }
  };
}

const FORM = {
  'TT.MM.JJJJ': { richtig: /\b\d{2}\.\d{2}\.\d{4}\b/g, falsch: [/\b\d{2}\/\d{2}\/\d{4}\b/, /\b\d{2}\.\d{2}\.\d{2}\b(?!\.?\d)/] },
  'TT/MM/JJJJ': { richtig: /\b\d{2}\/\d{2}\/\d{4}\b/g, falsch: [/\b\d{2}\.\d{2}\.\d{2,4}\b/] },
};

function formFunde(regel, wo, text, erwartet) {
  const f = [];
  const form = FORM[regel];
  for (const muster of form.falsch) {
    const m = muster.exec(text);
    if (m) f.push(wo + ': „' + m[0] + '“ ist nicht die Form ' + regel);
  }
  for (const e of erwartet) if (!text.includes(e)) f.push(wo + ': erwartet „' + e + '“');
  return f;
}

function nachRegel(regel, jjjj, mm, tt) { return regel.replace('JJJJ', jjjj).replace('MM', mm).replace('TT', tt); }

async function sicht(produkt) {
  const { V, document } = ladeKern({ produkt, Date: fixierteUhr(JETZT) });
  await V.depotAnlegen('pw-datumsregel');
  V.betreteApp();
  const regel = V.textsatzRegeln().datumsformat;
  const kat = V.alleStandardDokumente().find((k) => k.typ === 'national-id-card');
  V.dokumentAnlegen({ typ: kat.typ, name: kat.name, sektorId: kat.sektorId, gueltigAb: '2026-03-25', pruefIntervallMonate: 12,
    istStandard: true, quelle: 'standard' }, new Date(JETZT));
  // Der Stand der App steht seit dem Umbau der Kopfzeile nicht mehr in einem Fuß, sondern unter „Über“ (Abschnitt Fassung).
  const fuss = (/<span class="ueber-stand">([^<]*)<\/span>/.exec(V._ueberHinweiseAbschnitteHTML()) || [])[1] || '';
  const meta = V.vollDepotPdfMeta();
  const pdfFuss = V.pdfFussText(meta);
  const pt = V.prueftermineSektionHTML();
  const feld = { id: 'probeDatum', typ: 'datum', label: 'Datum' };
  const feldText = V._wertTextMenschlich(feld, '2026-03-25');
  const feldHtml = V.feldWertHTML(feld, '2026-03-25');
  return { V, regel, fuss, pdfFuss, pt, feldText, feldHtml, bau: String(V.BUILD_DATUM) };
}

for (const produkt of ['privat-de', 'privat-en', 'pro-en']) {
  test('[M-DATUM-EN-FUSS] ' + produkt + ': Fuß, PDF-Fuß, Prüftermine und Datumsfeld zeigen dieselbe Datumsform', async () => {
    const s = await sicht(produkt);
    const erwRegel = produkt.endsWith('-en') ? 'TT/MM/JJJJ' : 'TT.MM.JJJJ';
    assert.equal(s.regel, erwRegel, 'Vorbedingung: die Sprachregel des Produkts');
    const [bj, bm, bt] = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.bau).slice(1);
    const funde = [
      ...formFunde(s.regel, 'Stand unter Über', s.fuss, [nachRegel(s.regel, bj, bm, bt)]),
      ...formFunde(s.regel, 'PDF-Fuß', s.pdfFuss, [nachRegel(s.regel, '2026', '11', '04')]),
      ...formFunde(s.regel, 'Prüftermine', s.pt, []),
      ...formFunde(s.regel, 'Datumsfeld Klartext', s.feldText, [nachRegel(s.regel, '2026', '03', '25')]),
      ...formFunde(s.regel, 'Datumsfeld Bildschirm', s.feldHtml, [nachRegel(s.regel, '2026', '03', '25')]),
    ];
    assert.deepEqual(funde, []);
    assert.ok(s.pt.match(FORM[s.regel].richtig), 'die Prüftermine zeigen ein Datum: ' + s.pt.slice(0, 400));
  });
}

test('[M-DATUM-EN-FUSS·Rot-Beweis] die Formprobe fängt die alten Anzeigen (EN-Fuß mit Punkten, DE-Prüftermin mit zweistelligem Jahr)', () => {
  assert.equal(formFunde('TT/MM/JJJJ', 'App-Fuß', 'As of 04.11.2026', ['04/11/2026']).length, 2);
  assert.equal(formFunde('TT.MM.JJJJ', 'Prüftermine', 'Due 25.03.26', []).length, 1);
  assert.deepEqual(formFunde('TT.MM.JJJJ', 'Prüftermine', 'Fällig 25.03.2026', []), []);
});
