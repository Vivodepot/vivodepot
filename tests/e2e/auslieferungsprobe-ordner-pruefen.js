'use strict';
/* Reine Prüfungen der Auslieferungsprobe am Abnahme-Ordner (tests/e2e/auslieferungsprobe-ordner.spec.js).
   Ohne Browser, damit jede Prüfung ihren Rot-Beweis im Node-Testweg hat (tests/auslieferungsprobe-ordner-pruefen.test.js).
   Jede Funktion gibt eine Liste von Befunden zurück; leer heißt bestanden. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Prüfsummen aller Dateien unter `ordner` (relativer Pfad → sha256). Die Probe liest vorher und nachher und vergleicht.
function pruefsummenLesen(ordner) {
  const aus = {};
  const gehen = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) gehen(p);
      else if (e.isFile()) aus[path.relative(ordner, p).split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    }
  };
  gehen(ordner);
  return aus;
}

function pruefsummenVergleichen(vorher, nachher) {
  const befunde = [];
  for (const k of Object.keys(vorher)) {
    if (!(k in nachher)) befunde.push('fehlt nachher: ' + k);
    else if (vorher[k] !== nachher[k]) befunde.push('geändert: ' + k);
  }
  for (const k of Object.keys(nachher)) if (!(k in vorher)) befunde.push('neu nachher: ' + k);
  if (!Object.keys(vorher).length) befunde.push('Ordner leer');
  return befunde;
}

// Sicherungskopie: Kopf VIVODEPOT, kryptoVersion mindestens `mindestVersion`, kein Wort aus `klartext` im Klartext.
// Gesucht wird das Wort als UTF-8 und, für Umlaute, auch \uXXXX-maskiert, wie JSON.stringify mit ASCII-Ausgabe es schriebe.
function sicherungPruefen(bytes, { klartext = [], mindestVersion = 4 } = {}) {
  const befunde = [];
  const text = Buffer.isBuffer(bytes) ? bytes.toString('latin1') : String(bytes);
  if (!text.startsWith('VIVODEPOT')) befunde.push('Kopf ist nicht VIVODEPOT: ' + JSON.stringify(text.slice(0, 12)));
  const kv = /"kryptoVersion"\s*:\s*(\d+)/.exec(text);
  if (!kv) befunde.push('kryptoVersion fehlt');
  else if (Number(kv[1]) < mindestVersion) befunde.push('kryptoVersion ' + kv[1] + ' < ' + mindestVersion);
  const utf8 = Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes);
  /* Base64-Läufe (Chiffrat, Salze, Adressen) getrennt suchen (Befund SICHERUNG-PROBE-ZUFALLSTREFFER-BASE64, 05.12.2026): Eine
     V4-Sicherung trägt rund eine Million Base64-Zeichen; ein kurzes Wort steht darin zufällig (vier Zeichen: etwa 6 % je Datei).
     Gesucht wird darum (1) im Text außerhalb der Läufe, (2) in den dekodierten Bytes eines Laufs, der Text ist (gültiges UTF-8 ohne
     Steuerzeichen außer Tab und Zeilenwechsel), so bleibt ein nur kodierter, nicht verschlüsselter Wert ein Befund, und (3) im Lauf
     selbst nur, wo ein Zufallstreffer unter eins zu einer Million liegt. Die Bindung an Text in (2) hält Chiffrat heraus: ohne sie
     träfe ein Wort aus vier Bytes in rund 800 000 dekodierten Bytes mit etwa 2 · 10⁻⁴ je Datei (800 000 / 256⁴); zwölf zufällige
     Bytes (der kürzeste Lauf) sind nur mit rund 10⁻⁵ Text, ein Chiffrat von einem KiB nie. */
  const LAUF = /[A-Za-z0-9+/]{16,}={0,2}/g;
  const laeufe = (s) => s.match(LAUF) || [];
  const ausserhalb = (s) => s.replace(LAUF, '\u0000');
  const laufZeichen = laeufe(text).reduce((n, l) => n + l.length, 0);
  const istText = (b) => { const s = b.toString('utf8'); return Buffer.from(s, 'utf8').equals(b) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s); };
  const dekodiert = laeufe(text).map((l) => Buffer.from(l, 'base64')).filter(istText);
  const dekodiertUtf8 = dekodiert.map((b) => b.toString('utf8'));
  const dekodiertLatin1 = dekodiert.map((b) => b.toString('latin1'));
  const draussen = [ausserhalb(utf8), ausserhalb(text)];
  for (const w of klartext) {
    const maskiert = w.replace(/[^\x00-\x7f]/g, (z) => '\\u' + z.charCodeAt(0).toString(16).padStart(4, '0'));
    const formen = [...new Set([w, maskiert, Buffer.from(w, 'utf8').toString('latin1')])].filter(Boolean);
    const imLaufSuchen = laufZeichen / Math.pow(64, w.length) < 1e-6;
    const gefunden = formen.some((f) => draussen.some((s) => s.includes(f))
      || dekodiertUtf8.some((s) => s.includes(f)) || dekodiertLatin1.some((s) => s.includes(f))
      || (imLaufSuchen && (utf8.includes(f) || text.includes(f))));
    if (gefunden) befunde.push('Klartext in der Sicherung: ' + w);
  }
  return befunde;
}

// IPS-Bündel (FHIR R4): document, Composition mit LOINC 60591-5, IPS-Profil, eine MedicationStatement mit `medikament` und `dosierung`.
const IPS_PROFIL = 'http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips';
function ipsPruefen(json, { medikament, dosierung, atc } = {}) {
  const befunde = [];
  let b;
  try { b = typeof json === 'string' || Buffer.isBuffer(json) ? JSON.parse(String(json)) : json; } catch (e) { return ['kein JSON: ' + e.message]; }
  if (!b || b.resourceType !== 'Bundle') befunde.push('kein Bundle');
  if (!b || b.type !== 'document') befunde.push('Bundle.type ist nicht document');
  const profile = (b && b.meta && b.meta.profile) || [];
  if (!profile.includes(IPS_PROFIL)) befunde.push('IPS-Profil fehlt');
  const res = ((b && b.entry) || []).map((e) => e && e.resource).filter(Boolean);
  const comp = res[0];
  if (!comp || comp.resourceType !== 'Composition') befunde.push('erster Eintrag ist keine Composition');
  else if (!((comp.type && comp.type.coding) || []).some((c) => c.system === 'http://loinc.org' && c.code === '60591-5')) befunde.push('Composition ohne LOINC 60591-5');
  const ms = res.filter((r) => r.resourceType === 'MedicationStatement');
  if (!ms.length) befunde.push('keine MedicationStatement');
  const passt = ms.some((m) => {
    const cc = m.medicationCodeableConcept || {};
    const text = String(cc.text || '');
    const dos = (m.dosage || []).map((d) => String(d.text || '')).join(' ');
    return (!medikament || text.includes(medikament)) && (!dosierung || dos.includes(dosierung))
      && (!atc || (cc.coding || []).some((c) => c.code === atc));
  });
  if (ms.length && !passt) befunde.push('keine MedicationStatement mit ' + [medikament, dosierung, atc].filter(Boolean).join(' / '));
  return befunde;
}

// PDF: Kopf %PDF, PDF/A-Kennung, mindestens `eingebettet` eingebettete Dateien, `wort` im Inhalt (roh gesucht wie im Bau ohne Kompression der Textströme).
function pdfPruefen(bytes, { wort, eingebettet = 1 } = {}) {
  const befunde = [];
  const t = Buffer.from(bytes).toString('latin1');
  if (!t.startsWith('%PDF')) befunde.push('kein PDF');
  if (!/pdfaid:part/.test(t)) befunde.push('keine PDF/A-Kennung');
  const n = (t.match(/\/EmbeddedFile\b/g) || []).length;
  if (n < eingebettet) befunde.push('eingebettete Dateien ' + n + ' < ' + eingebettet);
  if (wort && !t.includes(wort)) befunde.push('Wort fehlt im PDF: ' + wort);
  return befunde;
}

module.exports = { pruefsummenLesen, pruefsummenVergleichen, sicherungPruefen, ipsPruefen, pdfPruefen, IPS_PROFIL };
