#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   stellenverzeichnis-xzufi-bauen.js — ein Stellenverzeichnis aus XZuFi-Organisationseinheiten, in drei Wegen (06.12.2026)
   ────────────────────────────────────────────────────────────────────────
   AUFRUF:  node tools/stellenverzeichnis-xzufi-bauen.js --quelle <xzufi.xml> --ausgabe <ordner> [--abholadresse <url>]
            Ohne --quelle läuft es gegen tests/fixtures/bezuege/xzufi/organisationseinheiten-klein.xml (erfundene Daten),
            --ausgabe ist Pflicht (kein Wegwerf-Ordner, den niemand aufräumt). Vorgabe der Abholadresse: ABHOLADRESSE unten.

   HERKUNFT: FIM-Baustein Leistungen (LeiKa) liefert Organisationseinheiten als XZuFi 2.2.0
   (Namensraum http://xoev.de/schemata/xzufi/2_2_0, Nachricht zustaendigkeiten.antwort.organisationseinheit.040406).
   Gelesen werden je xzufi:organisationseinheit nur ihre direkten Kinder: id (schemeID), uebergeordneteOrganisationseinheitID,
   name/name[@languageCode] (de-DE vor anderen), anschrift (typ/code, strasse, hausnummer, postfach, postleitzahl, ort),
   erreichbarkeit (kanal/code, kennung), internetadresse (uri, titel), infoOeffnungszeitenText. Der Leser ist ein kleiner
   eigener Tokenizer (keine neue Abhängigkeit); er dekodiert die fünf XML-Entitäten und numerische Zeichenreferenzen.

   AUSGABE (drei Wege, Maschine · PDF · QR), in --ausgabe:
     stellenverzeichnis.json      maschinenlesbar, Feldnamen wie in XZuFi, sortiert nach id
     vcard/<id>.vcf               je Stelle mit Namen eine vCard 4.0 (RFC 6350), CRLF, maskiert, gefaltet
     stellenverzeichnis.pdf       Übersicht (Name, Ort, Kennung) mit QR auf die Abholadresse auf Seite 1
     stellenverzeichnis-qr.svg    derselbe QR als SVG
     SHA256SUMS                   Prüfsummen aller erzeugten Dateien
   PDF und QR kommen aus den Bibliotheken des Kerns über tools/lib/feldregister-sssom.js (kernBibliotheken, qrMatrix,
   qrSvg, laeufe, WINANSI); keine andere Quelle.

   KANÄLE: Die Bedeutung der Codes aus urn:de:xoev:codeliste:erreichbarkeit ist hier nicht aus der Codeliste belegt.
   Darum: EMAIL nur für eine Kennung mit „@“; TEL nur für Kanal 02 oder 03 ohne „@“ (in der LeiKa-Lieferung tragen diese
   Rufnummern); alle anderen Kanäle (etwa 04) bleiben nur im JSON, kein FAX ohne Beleg aus der Codeliste.
   ANSCHRIFTEN in der vCard: Typ 001 als ADR;TYPE=work, Typ 006 (Postfach) als ADR;TYPE=work mit Postfach in der
   PO-Box-Komponente; andere Typen nur im JSON.

   GRENZE: Ein Ausgabe-Modul außerhalb des Kerns. Es baut kein Stellensatz-Modul für DE — DE ist ab Werk reserviert
   (docs/stellensatz-modul/stellensatz-modul-schema.json). Eine Stelle ohne Namen bekommt keine vCard und steht im JSON
   mit name: null; nichts wird erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const REPO = path.join(__dirname, '..');
const FIXTURE = path.join(REPO, 'tests', 'fixtures', 'bezuege', 'xzufi', 'organisationseinheiten-klein.xml');
const ABHOLADRESSE = 'https://register.vivodepot.de/stellen/';
const JSON_DATEI = 'stellenverzeichnis.json';
const PDF_DATEI = 'stellenverzeichnis.pdf';
const SVG_DATEI = 'stellenverzeichnis-qr.svg';
const SUMMEN_DATEI = 'SHA256SUMS';
const VCARD_ORDNER = 'vcard';
const TEL_KANAELE = new Set(['02', '03']);

/* ── XML-Leser ─────────────────────────────────────────────────────────── */
const ENTITAETEN = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function entitaetenDekodieren(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (_, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITAETEN[e];
  });
}
function lokalerName(n) { const i = n.indexOf(':'); return i < 0 ? n : n.slice(i + 1); }

/** Liest XML in einen Baum {name, attr, kinder, text}. Namensraum-Präfixe fallen weg (lokaler Name). */
function xmlBaum(xml) {
  const wurzel = { name: '#dokument', attr: {}, kinder: [], text: '' };
  const stapel = [wurzel];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const oben = stapel[stapel.length - 1];
    if (m[1] !== undefined) { oben.text += m[1]; continue; }
    if (m[2] !== undefined) {
      const name = lokalerName(m[2]);
      if (oben.name !== name) throw new Error('stellenverzeichnis: Ende-Tag ' + m[2] + ' passt nicht zu ' + oben.name);
      stapel.pop();
      continue;
    }
    if (m[3] !== undefined) {
      const attr = {};
      for (const a of (m[4] || '').matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attr[lokalerName(a[1])] = entitaetenDekodieren(a[2] !== undefined ? a[2] : a[3]);
      const knoten = { name: lokalerName(m[3]), attr, kinder: [], text: '' };
      oben.kinder.push(knoten);
      if (m[5] !== '/') stapel.push(knoten);
      continue;
    }
    if (m[6] !== undefined) oben.text += entitaetenDekodieren(m[6]);
  }
  if (stapel.length !== 1) throw new Error('stellenverzeichnis: XML nicht geschlossen (' + stapel[stapel.length - 1].name + ')');
  return wurzel;
}
const kinder = (k, name) => (k ? k.kinder.filter((x) => x.name === name) : []);
const kind = (k, name) => kinder(k, name)[0] || null;
const text = (k) => { if (!k) return null; const t = k.text.trim(); return t === '' ? null : t; };
const textVon = (k, name) => text(kind(k, name));
function suche(k, name) {
  if (k.name === name) return k;
  for (const x of k.kinder) { const f = suche(x, name); if (f) return f; }
  return null;
}
function alleUnter(k, name, raus = []) {
  for (const x of k.kinder) { if (x.name === name) raus.push(x); else alleUnter(x, name, raus); }
  return raus;
}

/** Name in de-DE, sonst de, sonst der erste nicht leere. */
function nameWaehlen(nameKnoten) {
  const namen = kinder(nameKnoten, 'name').map((n) => ({ sprache: n.attr.languageCode || null, wert: text(n) })).filter((n) => n.wert);
  const vorzug = namen.find((n) => n.sprache === 'de-DE') || namen.find((n) => (n.sprache || '').startsWith('de')) || namen[0];
  return vorzug ? vorzug.wert : null;
}

/** Liest eine XZuFi-2.2.0-Nachricht und gibt {quelle, stellen} zurück (stellen sortiert nach id). */
function lesen(xml) {
  const baum = xmlBaum(xml);
  const kopf = suche(baum, 'nachrichtenkopf');
  const stellen = alleUnter(baum, 'organisationseinheit').map((oe) => {
    const idK = kind(oe, 'id');
    const oeffnung = kinder(oe, 'infoOeffnungszeitenText');
    const oeffnungDe = oeffnung.find((o) => o.attr.languageCode === 'de-DE') || oeffnung[0];
    return {
      id: text(idK),
      idSchema: idK ? (idK.attr.schemeID || null) : null,
      name: nameWaehlen(kind(oe, 'name')),
      uebergeordnet: textVon(oe, 'uebergeordneteOrganisationseinheitID'),
      anschriften: kinder(oe, 'anschrift').map((a) => ({
        typ: textVon(kind(a, 'typ'), 'code'),
        strasse: textVon(a, 'strasse'), hausnummer: textVon(a, 'hausnummer'), postfach: textVon(a, 'postfach'),
        postleitzahl: textVon(a, 'postleitzahl'), ort: textVon(a, 'ort'),
      })),
      erreichbarkeit: kinder(oe, 'erreichbarkeit').map((e) => ({ kanal: textVon(kind(e, 'kanal'), 'code'), kennung: textVon(e, 'kennung') })),
      internet: kinder(oe, 'internetadresse').map((i) => ({ uri: textVon(i, 'uri'), titel: textVon(i, 'titel'), languageCode: i.attr.languageCode || null })).filter((i) => i.uri),
      oeffnungszeiten: oeffnungDe ? text(oeffnungDe) : null,
    };
  }).filter((s) => s.id);
  stellen.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    quelle: { standard: 'XZuFi', fassung: '2.2.0', nachrichtUUID: kopf ? textVon(kopf, 'nachrichtUUID') : null, erstellt: kopf ? textVon(kopf, 'erstelltDatumZeit') : null },
    stellen,
  };
}

function verzeichnisJson(verzeichnis) { return JSON.stringify(verzeichnis, null, 2) + '\n'; }

/* ── vCard 4.0 (RFC 6350) ──────────────────────────────────────────────── */
/** Maskiert einen Textwert nach RFC 6350 3.4: Backslash, Komma, Semikolon, Zeilenumbruch. */
function vcardMaskieren(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\r\n|\r|\n/g, '\\n');
}
/** Faltet eine Inhaltszeile nach RFC 6350 3.2: höchstens 75 Oktette je Zeile, Fortsetzung mit einem Leerzeichen; UTF-8-Zeichen bleiben ganz. */
function vcardFalten(zeile) {
  const teile = [];
  let aktuell = '', oktette = 0, grenze = 75;
  for (const z of zeile) {
    const n = Buffer.byteLength(z, 'utf8');
    if (oktette + n > grenze) { teile.push(aktuell); aktuell = ''; oktette = 0; grenze = 74; }
    aktuell += z; oktette += n;
  }
  teile.push(aktuell);
  return teile.join('\r\n ');
}
/** vCard 4.0 einer Stelle; null für eine Stelle ohne Namen. */
function vcard(stelle) {
  if (!stelle || !stelle.name) return null;
  const m = vcardMaskieren;
  const z = ['BEGIN:VCARD', 'VERSION:4.0', 'KIND:org', 'FN:' + m(stelle.name), 'ORG:' + m(stelle.name)];
  for (const a of stelle.anschriften) {
    const strasse = [a.strasse, a.hausnummer].filter(Boolean).join(' ');
    if (a.typ === '001') z.push('ADR;TYPE=work:;;' + m(strasse) + ';' + m(a.ort || '') + ';;' + m(a.postleitzahl || '') + ';');
    else if (a.typ === '006' && a.postfach) z.push('ADR;TYPE=work:' + m(a.postfach) + ';;;' + m(a.ort || '') + ';;' + m(a.postleitzahl || '') + ';');
  }
  for (const e of stelle.erreichbarkeit) {
    if (!e.kennung) continue;
    if (e.kennung.includes('@')) z.push('EMAIL;TYPE=work:' + m(e.kennung));
    else if (TEL_KANAELE.has(e.kanal)) z.push('TEL;VALUE=text;TYPE=work,voice:' + m(e.kennung));
  }
  for (const i of stelle.internet) z.push('URL:' + i.uri);
  z.push('UID:urn:xzufi:' + m(stelle.idSchema || 'ohne-schema') + ':' + m(stelle.id));
  z.push('END:VCARD');
  /* XZuFi führt dieselbe Adresse oft je Sprache einmal; in der vCard steht jede Zeile nur einmal. */
  return [...new Set(z)].map(vcardFalten).join('\r\n') + '\r\n';
}

/* ── PDF ───────────────────────────────────────────────────────────────── */
const ERSATZ = { '\u2009': ' ', '\u202f': ' ', '\u200b': '', '\u2010': '-', '\u2011': '-', '\u2212': '-', '\u2032': "'", '\u2033': '"', '\t': ' ', '\n': ' ', '\r': ' ' };
/** Ersetzt Zeichen außerhalb von WinAnsi (typografische Sonderzeichen sinngemäß, sonst „?“), statt abzubrechen. */
function winAnsiErsetzen(s, winansi) {
  let raus = '';
  for (const z of String(s == null ? '' : s).normalize('NFC')) {
    if (winansi.test(z)) raus += z;
    else if (Object.prototype.hasOwnProperty.call(ERSATZ, z)) raus += ERSATZ[z];
    else raus += '?';
  }
  return raus;
}
function ortVon(stelle) {
  const a = stelle.anschriften.find((x) => x.typ === '001' && x.ort) || stelle.anschriften.find((x) => x.ort);
  return a ? [a.postleitzahl, a.ort].filter(Boolean).join(' ') : '';
}
function verzeichnisPdf(verzeichnis, { abholadresse, kennungDatei }) {
  const sssom = require('./lib/feldregister-sssom.js');
  const { jsPDF } = sssom.kernBibliotheken();
  const t = (s) => winAnsiErsetzen(s, sssom.WINANSI);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const datum = /^(\d{4})-(\d{2})-(\d{2})/.exec(verzeichnis.quelle.erstellt || '');
  doc.setCreationDate('D:' + (datum ? datum[1] + datum[2] + datum[3] : '20000101') + "000000+00'00'");
  doc.setFileId(kennungDatei.slice(0, 32).toUpperCase());
  doc.setProperties({ title: 'Stellenverzeichnis', subject: t('Stellen aus XZuFi ' + verzeichnis.quelle.fassung), creator: 'Vivodepot-Stellenverzeichnis' });
  doc.setLanguage('de-DE');
  const B = 210, H = 297, R = 14, QR = 30;
  const spalten = [['Name', 104], ['Ort', 48], ['Kennung', 30]];
  let y;
  const tabellenkopf = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8);
    let x = R;
    for (const [s, w] of spalten) { doc.text(t(s), x, y); x += w; }
    doc.setDrawColor(150); doc.line(R, y + 1, B - R, y + 1);
    doc.setFont('helvetica', 'normal');
    y += 4.5;
  };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text(t('Stellenverzeichnis'), R, R + 4);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
  const q = verzeichnis.quelle;
  doc.text(doc.splitTextToSize(t('Quelle: ' + q.standard + ' ' + q.fassung + ' · Nachricht ' + (q.nachrichtUUID || 'ohne Kennung') + ' · erstellt '
    + (q.erstellt || 'nicht belegt') + ' · ' + verzeichnis.stellen.length + ' Stellen'), B - 2 * R - QR - 6), R, R + 10);
  /* QR auf die Abholadresse, nur auf Seite 1, Adresse lesbar darunter. */
  const matrix = sssom.qrMatrix(abholadresse);
  const x0 = B - R - QR, y0 = R - 4, mod = QR / (matrix.length + 8);
  doc.setFillColor(0, 0, 0);
  for (const l of sssom.laeufe(matrix)) doc.rect(x0 + (l.c + 4) * mod, y0 + (l.r + 4) * mod, l.n * mod, mod, 'F');
  doc.setFontSize(5.5);
  doc.text(t('Abholseite / download:'), x0, y0 + QR + 2);
  doc.text(doc.splitTextToSize(t(abholadresse), QR + 2), x0, y0 + QR + 4.3);
  y = R + QR + 14;
  tabellenkopf();
  for (const s of verzeichnis.stellen) {
    doc.setFontSize(7.5);
    const teile = [s.name || '(ohne Namen)', ortVon(s), s.id].map((w, k) => doc.splitTextToSize(t(w), spalten[k][1] - 2));
    const hoehe = Math.max(...teile.map((x) => x.length)) * 3.3 + 0.8;
    if (y + hoehe > H - R - 6) { doc.addPage('a4', 'portrait'); y = R + 4; tabellenkopf(); }
    let x = R;
    teile.forEach((x1, k) => { doc.text(x1, x, y); x += spalten[k][1]; });
    y += hoehe;
  }
  const n = doc.getNumberOfPages();
  for (let s = 1; s <= n; s++) {
    doc.setPage(s); doc.setFontSize(6.5);
    doc.text(t('Seite ' + s + ' von ' + n + ' · ' + abholadresse), R, H - 6);
  }
  return Buffer.from(doc.output('arraybuffer'));
}

/* ── Bau ───────────────────────────────────────────────────────────────── */
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
/** Baut alle Ausgaben in den Ordner; gibt {verzeichnis, dateien} zurück (Pfade relativ zum Ordner). */
function bauen({ quelle = FIXTURE, ausgabe, abholadresse = ABHOLADRESSE } = {}) {
  if (!ausgabe) throw new Error('stellenverzeichnis: --ausgabe fehlt');
  const verzeichnis = lesen(fs.readFileSync(quelle, 'utf8'));
  fs.mkdirSync(path.join(ausgabe, VCARD_ORDNER), { recursive: true });
  const dateien = new Map();
  const json = verzeichnisJson(verzeichnis);
  dateien.set(JSON_DATEI, Buffer.from(json, 'utf8'));
  for (const s of verzeichnis.stellen) {
    const v = vcard(s);
    if (v) dateien.set(VCARD_ORDNER + '/' + s.id.replace(/[^A-Za-z0-9._-]/g, '_') + '.vcf', Buffer.from(v, 'utf8'));
  }
  const { qrSvg } = require('./lib/feldregister-sssom.js');
  dateien.set(SVG_DATEI, Buffer.from(qrSvg(abholadresse, { titel: 'QR: ' + abholadresse.replace(/[<>&"]/g, '') }) + '\n', 'utf8'));
  dateien.set(PDF_DATEI, verzeichnisPdf(verzeichnis, { abholadresse, kennungDatei: sha256(json) }));
  const namen = [...dateien.keys()].sort();
  for (const n of namen) fs.writeFileSync(path.join(ausgabe, n), dateien.get(n));
  const summen = namen.map((n) => sha256(dateien.get(n)) + '  ' + n).join('\n') + '\n';
  fs.writeFileSync(path.join(ausgabe, SUMMEN_DATEI), summen);
  return { verzeichnis, dateien: [...namen, SUMMEN_DATEI] };
}

function argumente(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--quelle' || k === '--ausgabe' || k === '--abholadresse') {
      if (argv[i + 1] === undefined) throw new Error('stellenverzeichnis: ' + k + ' ohne Wert');
      a[k.slice(2)] = argv[++i];
    } else throw new Error('stellenverzeichnis: unbekanntes Argument ' + k);
  }
  return a;
}

module.exports = { FIXTURE, ABHOLADRESSE, xmlBaum, entitaetenDekodieren, lesen, vcard, vcardMaskieren, vcardFalten, verzeichnisJson, winAnsiErsetzen, verzeichnisPdf, bauen };

if (require.main === module) {
  try {
    const a = argumente(process.argv.slice(2));
    if (!a.ausgabe) throw new Error('stellenverzeichnis-xzufi-bauen: --ausgabe <ordner> fehlt.');
    const ausgabe = path.resolve(a.ausgabe);
    const r = bauen({ quelle: a.quelle ? path.resolve(a.quelle) : FIXTURE, ausgabe, abholadresse: a.abholadresse || ABHOLADRESSE });
    const ohneName = r.verzeichnis.stellen.filter((s) => !s.name).length;
    process.stdout.write('stellenverzeichnis: ' + r.verzeichnis.stellen.length + ' Stellen (' + ohneName + ' ohne Namen, ohne vCard), '
      + r.dateien.length + ' Dateien in ' + ausgabe + '\n');
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(1);
  }
}
