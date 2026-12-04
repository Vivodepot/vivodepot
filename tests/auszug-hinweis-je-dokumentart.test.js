'use strict';
/* Befund AUSZUG-HINWEIS-VERLOREN (MITTEL, 05.11.2026): die Ab-Werk-Logikmodule (Erbschein-Vorbereitung, Beratungshilfe,
   Pro-Auszüge und Pro-Vorlagen) bringen in der Quelle `dokAusgabe.toolbarHinweis` mit, im Kern war der Hinweis aber leer —
   kein Hinweis im Dokument-Overlay, keiner oben in der PDF. Zwei Ursachen:
   (A) die Saat lag in geprüfter Form vor; die erneute Prüfung beim Lesen fand kein `toolbarHinweis` mehr;
   (B) der Textsatz wurde erst NACH der Prüfung aufgelöst, der übersetzte Hinweis erreichte das HTML nie.
   Probe: in jedem der vier Produkte steht für jedes Dokument, dessen Quelle einen Hinweis trägt, dieser Hinweis an der PDF —
   in der aktiven Sprache (Textsatz-Schlüssel `dok:<id>.toolbarHinweis`, wo vorhanden, sonst der Text der Quelle).
   Rot-Beweis: mit der alten Saat (geprüfte Form) fehlt der Hinweis. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'auszug-hinweis-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const PW = 'probe-passwort-auszug-hinweis-2026-11-05';

function fakeDoc() {
  const texte = [];
  return {
    internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 }, getNumberOfPages: () => 1 },
    setFont() {}, setFontSize() {}, addPage() {},
    splitTextToSize: (s) => String(s == null ? '' : s).split('\n'),
    text(t) { (Array.isArray(t) ? t : [t]).forEach((x) => texte.push(String(x))); },
    _joined: () => texte.join('\n'),
  };
}

const textsatz = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-' + name + '-modul.json'), 'utf8')).texte;

// Logikmodule mit Hinweis aus den Moduldateien des Produkts (die Quelle, nicht der Kern).
function quellModule(p) {
  const raus = [];
  const suchen = (o, tiefe) => {
    if (!o || typeof o !== 'object' || tiefe > 4) return;
    if (typeof o.id === 'string' && o.dokAusgabe && typeof o.dokAusgabe.toolbarHinweis === 'string' && o.dokAusgabe.toolbarHinweis.trim()) {
      raus.push({ id: o.id, hinweis: o.dokAusgabe.toolbarHinweis.trim() });
      return;
    }
    for (const v of Object.values(o)) suchen(v, tiefe + 1);
  };
  for (const datei of VP.modulDateienFuer(p)) {
    try { suchen(JSON.parse(fs.readFileSync(datei, 'utf8')), 0); } catch (_) { /* keine JSON-Moduldatei */ }
  }
  return raus;
}
function erwartet(p, m) {
  const satz = textsatz((p.sprache === 'en' ? 'en' : 'de') + (p.slug.startsWith('pro-') ? '-pro' : ''));
  return String(satz['dok:' + m.id + '.toolbarHinweis'] || m.hinweis).trim();
}
async function produkt(slug, html) {
  const k = kernAus(html || produktHtml(slug, TMP));
  if (typeof k.V.basisVorlagenVerifizieren === 'function') await k.V.basisVorlagenVerifizieren();
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Probe');
  return k.V;
}
function fehlende(V, p) {
  const f = [];
  for (const m of quellModule(p)) {
    const reg = V._modulOderVorlage(m.id);
    if (!reg || !reg.dokAusgabe) continue;   // im Produkt nicht wirksam (z. B. Bereich ersetzt)
    const soll = erwartet(p, m);
    const doc = fakeDoc();
    V.zeichneDokumentPdf(doc, m.id);
    if (!doc._joined().replace(/\s+/g, ' ').includes(soll.replace(/\s+/g, ' ').slice(0, 60))) f.push(m.id);
  }
  return f;
}

for (const p of VP.PRODUKTE) {
  test('[Auszug-Hinweis·' + p.slug + '] jedes Dokument mit Hinweis in der Quelle trägt ihn an der PDF, in der aktiven Sprache', async () => {
    const V = await produkt(p.slug);
    const geprueft = quellModule(p).filter((m) => { const r = V._modulOderVorlage(m.id); return r && r.dokAusgabe; });
    assert.ok(geprueft.length >= 2, 'Vorbedingung: Dokumente mit Hinweis im Produkt: ' + geprueft.map((m) => m.id).join(', '));
    assert.deepEqual(fehlende(V, p), [], 'Hinweis fehlt an');
  });
}

test('[Auszug-Hinweis·Rot-Beweis] mit der alten Saat (geprüfte Form) fehlt der Hinweis', async () => {
  const p = VP.PRODUKTE.find((x) => x.slug === 'privat-de');
  const quelle = fs.readFileSync(produktHtml(p.slug, TMP), 'utf8');
  const anker = 'if (geprueft.gueltig) ergebnis.push(roh);';
  assert.equal(quelle.split(anker).length - 1, 1, 'Anker steht genau einmal im gebauten Produkt');
  const mutant = path.join(TMP, 'mutant-' + p.slug + '.html');
  fs.writeFileSync(mutant, quelle.replace(anker, 'if (geprueft.gueltig) ergebnis.push(geprueft.logik);'));
  const f = fehlende(await produkt(p.slug, mutant), p);
  assert.ok(f.length >= 1, 'mit der alten Saat fehlt der Hinweis an mindestens einem Dokument');
});
