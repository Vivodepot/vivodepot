#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   bezuege-erheben.js — die Feldkennungen gegen internationale Datensätze (Harmonisierung, 27.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   AUFTRAG. Die Inhaberin, 26.09.2026: die Felder mit internationalen Datensätzen harmonisieren — HL7 FHIR IPS, eu-eps (EHDS),
   openEHR; ePA/MIO nur zusätzlich — „international und mit automatischen Updates, wenn sich was ändert — also Wächter".
   Leitplanke U2-ADR-409: ABBILDEN, NICHT UMBENENNEN. Keine Kennung ändert sich; eine Abbildung steht in einer eigenen Tabelle.

   WAS DIESES WERKZEUG KANN — und was nicht:
     · es ZÄHLT je Datensatz × Bereich: ja (exakt) · teilweise (näherungsweise, enger, weiter) · nein (keine Zeile)
     · es PRÜFT jede Zeile: Kennung im Register? Grad bekannt? Datensatz gepinnt? ZIEL IN DER GEPINNTEN FASSUNG VORHANDEN?
       Quelle unverändert (SHA-256 gegen die Lock-Datei)?
     · es VERGLEICHT zwei Fassungen einer Quelle für die ABGEBILDETEN Ziele (`fassungenVergleichen`): eine geänderte Definition,
       Kardinalität, ein geänderter Datentyp ist eine BEDEUTUNGSÄNDERUNG (Ratschen-Zeile), ein geänderter Kurztext mechanisch;
       das trägt den Wächter auf neue Fassungen.
     · es SCHLÄGT VOR (`--vorschlaege`): Kandidaten aus einem Namensvergleich — nur Vorschläge. Die Zuordnung selbst ist ein
       Urteil mit Gegenlesung und steht danach in der Tabelle; das Werkzeug trägt nichts selbst ein.

   GRADE (SKOS): exakt = exactMatch · naeherung = closeMatch · eng = narrowMatch · weit = broadMatch. Keine Zeile heißt „nein".

   QUELLFORMATE: FHIR (StructureDefinition-JSON, snapshot.element; Ziel `<name>#<element-id>`), openEHR (Web-Template-JSON;
   Ziel `<templateId>#<pfad der ids>`) und FIM-Baukasten (XDatenfelder-XML, Fassung 2 oder 3.0.0 wie vom Portal, je Datenfeld bzw. Datenfeldgruppe; Ziel ist die
   Kennung, z. B. `F60000227`, U2-ADR-456). Aus einer XDF-Datei liest das Werkzeug Kennung, Fassung, Art und den Namen des
   Bausteins; Beschreibungen und Wertelisten braucht die Tabelle nicht. Dazu RDF/Turtle (17.10.2026, SEMIC Core
   Vocabularies): Ziel ist die volle IRI; gelesen werden NUR die IRIs, die eine Datei nennt (Vokabular-TTL und SHACL-Formen — erst die
   SHACL-Formen nennen die wiederverwendeten Terme wie foaf:givenName), keine Labels oder Definitionen (CC-BY 4.0). Die Lock-Datei
   trägt je Datei `vokabular` und `fassung`; eine Zeile mit `vokabular` muss ihr Ziel in genau diesem Vokabular dieser Fassung finden.
   FIM-ZEILEN tragen zusätzlich `fassung` und `status`: die Fassung muss der gepinnten Datei entsprechen, der Status dem Freigabe-
   status, den die Lock-Datei je Datei festhält (der Portal-Stand beim Abruf — die XDF-Dateien tragen ihn nicht einheitlich). Eine
   Fassung, die nicht fest ist („in Bearbeitung"), darf höchstens `naeherung` sein und steht sichtbar als nicht fest da.
   Seit 04.12.2026 nach Dateiendung dazu: XML Schema (.xsd; Ziel `<complexType>/<element>` bzw. globales Element), RFC-Text (.txt;
   vCard-Eigenschaften aus Kapitel 6, Ziel `N`), OIDC Core (.html; Claims aus 5.1, Ziel `given_name`, `address.locality`),
   PID-Rulebook (.md; Kennungen der SD-JWT-VC-Kodierung, Ziel `birthdate`) und RDF/XML (.rdf; Ziel ist die volle IRI aus rdf:about).

   Aufruf:
     node tools/bezuege-erheben.js                    gegen die Fixtures in tests/fixtures/bezuege/ (erfundene Auszüge)
     node tools/bezuege-erheben.js --quelle <ordner>  echtes Register, bereiche/bezuege.json und bereiche/bezuege-quellen.json;
                                                      die Quellpakete liegen unter <ordner>/<pfad aus der Lock-Datei>
     [--ausgabe <datei>]  Ergebnis als JSON    [--vorschlaege]  Kandidaten aus dem Namensvergleich mit ausgeben
   Exit 0 ohne Befund, 1 bei Befund (unbekannte Kennung, unbekannter Grad, totes Ziel, ungepinnter Datensatz, veränderte Quelle).
   Probe: tests/bezuege-erheben.test.js
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const REPO = path.join(__dirname, '..');
const FIXTURE = path.join(REPO, 'tests', 'fixtures', 'bezuege');
const GRADE = Object.freeze({ exakt: 'ja', naeherung: 'teilweise', eng: 'teilweise', weit: 'teilweise' });
const SKOS = Object.freeze({ exakt: 'skos:exactMatch', naeherung: 'skos:closeMatch', eng: 'skos:narrowMatch', weit: 'skos:broadMatch' });

const lesenJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

/* ── Quellformate → Elemente { ziel → { kurz, definition, min, max, typ } } ── */
/* FHIR (04.12.2026 erweitert): der Snapshot einer Ressource führt Datentypen nicht aus (nur `Patient.name`, nicht
   `Patient.name.given`) und Wahltypen nur als `value[x]`. Darum zusätzlich:
     · ein Element mit genau einem komplexen Datentyp (HumanName, Address, CodeableConcept, …; kein BackboneElement, kein
       primitiver Typ) bekommt je direktem Kind dieses Datentyps ein Ziel `<element-id>.<kind>`, eine Ebene tief, aus
       `typLesen(<Typ>)` (StructureDefinition des Datentyps; fehlt sie, entsteht nichts zusätzlich);
     · ein Wahltyp `x[x]` bekommt je erlaubtem Typ ein Ziel `x<Typ>` (`Observation.valueCodeableConcept`).
   Ein Ziel, das der Snapshot selbst führt, bleibt, wie er es führt. */
const FHIR_NICHT_AUFLOESEN = new Set(['BackboneElement', 'Element', 'Extension', 'Resource', 'DomainResource']);
const fhirEintrag = (e) => ({ kurz: e.short || '', definition: e.definition || '', min: e.min, max: e.max, typ: (e.type || []).map((t) => t.code).join('|') });
function fhirElemente(sd, typLesen) {
  const raus = {};
  const dazu = {};
  for (const e of ((sd.snapshot && sd.snapshot.element) || [])) {
    const id = e.id || e.path;
    raus[sd.name + '#' + id] = fhirEintrag(e);
    const typen = (e.type || []).map((t) => t.code);
    if (/\[x\]$/.test(id)) {
      for (const t of typen) if (/^[A-Za-z]+$/.test(t)) dazu[sd.name + '#' + id.slice(0, -3) + t[0].toUpperCase() + t.slice(1)] = { ...fhirEintrag(e), typ: t };
      continue;
    }
    if (typen.length !== 1 || !/^[A-Z][A-Za-z]*$/.test(typen[0]) || FHIR_NICHT_AUFLOESEN.has(typen[0]) || !typLesen) continue;
    const dt = typLesen(typen[0]);
    if (!dt) continue;
    for (const k of ((dt.snapshot && dt.snapshot.element) || [])) {
      const kid = k.id || k.path;
      if (kid.split('.').length !== 2 || kid.includes(':')) continue;
      dazu[sd.name + '#' + id + '.' + kid.split('.')[1]] = fhirEintrag(k);
    }
  }
  for (const [z, e] of Object.entries(dazu)) if (!Object.prototype.hasOwnProperty.call(raus, z)) raus[z] = e;
  return raus;
}
/* Datentyp-StructureDefinitions im Ordner der gelesenen Datei: `StructureDefinition-<Typ>.json`, je Aufruf einmal gelesen. */
function fhirTypLeser(ordner) {
  const merk = new Map();
  return (typ) => {
    if (!merk.has(typ)) {
      const p = path.join(ordner, 'StructureDefinition-' + typ + '.json');
      let sd = null;
      try { if (fs.existsSync(p)) { const o = lesenJson(p); if (o.resourceType === 'StructureDefinition' && o.kind === 'complex-type') sd = o; } } catch { sd = null; }
      merk.set(typ, sd);
    }
    return merk.get(typ);
  };
}
function openehrElemente(wt) {
  const raus = {};
  const gehen = (knoten, pfad) => {
    const p = pfad ? pfad + '/' + knoten.id : knoten.id;
    raus[wt.templateId + '#' + p] = { kurz: knoten.name || '', definition: knoten.description || '', min: knoten.min, max: knoten.max, typ: knoten.rmType || '' };
    for (const k of (knoten.children || [])) gehen(k, p);
  };
  if (wt.tree) gehen(wt.tree, '');
  return raus;
}
/* XDatenfelder (2 und 3.0.0): das ERSTE Datenfeld bzw. die erste Datenfeldgruppe nach dem Kopf ist der Baustein der Datei; alles darunter
   (enthaltene Felder einer Gruppe, Codelisten-Verweise) wird bewusst nicht gelesen. Präfix-unabhängig (ns0:, xdf3:, …). */
const XDF_BAUSTEIN = /<(?:[\w-]+:)?(datenfeld|datenfeldgruppe)>\s*<(?:[\w-]+:)?identifikation>\s*<(?:[\w-]+:)?id>([^<]+)<\/(?:[\w-]+:)?id>\s*<(?:[\w-]+:)?version>([^<]+)</;
const XDF_NAME = /<\/(?:[\w-]+:)?identifikation>\s*<(?:[\w-]+:)?name>([^<]*)</;
const XML_ZEICHEN = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" });
function xdfElemente(xml) {
  const m = XDF_BAUSTEIN.exec(xml);
  if (!m) throw new Error('kein XDatenfelder-Baustein erkannt');
  const n = XDF_NAME.exec(xml.slice(m.index));
  const name = n ? n[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, z) => XML_ZEICHEN[z]).trim() : '';
  return { fassung: m[3].trim(), elemente: { [m[2].trim()]: { kurz: '', definition: '', min: undefined, max: undefined, typ: m[1], fassung: m[3].trim(), name } } };
}
/* Die IRIs einer Turtle-Datei: volle IRIs in <…> und Präfix-Namen mit einem erklärten @prefix bzw. PREFIX. Nur Namen, keine
   Literale; ein Name ohne erklärtes Präfix zählt nicht. */
function turtleIris(text) {
  const pre = {};
  for (const m of text.matchAll(/@prefix\s+([A-Za-z0-9_-]*):\s*<([^>]+)>/g)) pre[m[1]] = m[2];
  for (const m of text.matchAll(/PREFIX\s+([A-Za-z0-9_-]*):\s*<([^>]+)>/gi)) pre[m[1]] = m[2];
  const ohneLiterale = text.replace(/"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"/g, '""');
  const s = new Set();
  for (const m of ohneLiterale.matchAll(/<(https?:[^>\s]+)>/g)) s.add(m[1]);
  for (const m of ohneLiterale.matchAll(/(?<![\w"<#\/])([A-Za-z][A-Za-z0-9_-]*):([A-Za-z_](?:[A-Za-z0-9_.-]*[A-Za-z0-9_])?)/g)) {
    if (pre[m[1]] !== undefined) s.add(pre[m[1]] + m[2]);
  }
  return s;
}

/* ── Weitere Quellformate (04.12.2026): XML Schema, RFC-Text, OIDC Core (HTML), PID-Rulebook (Markdown), RDF/XML ── */
const leer = (typ) => ({ kurz: '', definition: '', min: undefined, max: undefined, typ: typ || '' });
const xmlText = (s) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, z) => XML_ZEICHEN[z]).replace(/\s+/g, ' ').trim();
const attribut = (attrs, name) => {
  const m = new RegExp('(?:^|\\s)' + name.replace(/[.:]/g, '\\$&') + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(attrs);
  return m ? xmlText(m[1] !== undefined ? m[1] : m[2]) : undefined;
};
const XML_TAG = /<(\/?)([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)((?:\s+[^\s=>\/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const ohneKommentare = (xml) => xml.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');

/* XML Schema: Ziel `<complexType-Name>/<element-Name>` für jedes benannte xs:element in einem benannten xs:complexType (auch in
   sequence/choice/all und in Erweiterungen verschachtelt); liegt dazwischen ein Element mit anonymem Typ, steht sein Name im Pfad
   (`<Typ>/<element>/<kind>`). Ein globales xs:element ist ein eigenes Ziel; Elemente in seinem anonymen Typ hängen an ihm
   (`<global>/<kind>`). Ein benanntes xs:group zählt wie ein benannter Typ. Das Präfix der Schema-Elemente kommt aus der
   Namensraum-Erklärung der Datei (xs:, xsd: oder ohne). Gelesen werden Name, Typ, minOccurs/maxOccurs und die Dokumentation
   direkt am Element; xs:element mit ref ist kein neues Ziel. */
const XSD_NS = 'http://www.w3.org/2001/XMLSchema';
function xsdElemente(xml) {
  const text = ohneKommentare(xml);
  const praefixe = new Set();
  for (const m of text.matchAll(/\sxmlns(?::([\w.-]+))?\s*=\s*["']([^"']*)["']/g)) if (m[2] === XSD_NS) praefixe.add(m[1] || '');
  if (!praefixe.size) throw new Error('kein XML-Schema-Namensraum erklärt');
  const xsd = (qname) => { const i = qname.indexOf(':'); return praefixe.has(i < 0 ? '' : qname.slice(0, i)) ? qname.slice(i + 1) : null; };
  const elemente = {};
  const stapel = [];   // { lokal, name, ende, el }
  let fassung;
  for (const m of text.matchAll(XML_TAG)) {
    const [, zu, qname, attrs, selbst] = m;
    if (zu) {
      const f = stapel.pop();
      if (f && f.lokal === 'documentation') {
        const halter = stapel[stapel.length - 1], el = stapel[stapel.length - 2];
        if (halter && halter.lokal === 'annotation' && el && el.el && !el.el.definition) el.el.definition = xmlText(text.slice(f.ende, m.index).replace(/<[^>]*>/g, ' '));
      }
      continue;
    }
    const lokal = xsd(qname);
    const name = lokal ? attribut(attrs, 'name') : undefined;
    const rahmen = { lokal, name, ende: m.index + m[0].length, el: null };
    if (lokal === 'schema' && fassung === undefined) fassung = attribut(attrs, 'version');
    if (lokal === 'element' && name) {
      const eltern = stapel[stapel.length - 1];
      let ziel;
      if (eltern && eltern.lokal === 'schema') ziel = name;
      else {
        let ab = -1;
        for (let i = stapel.length - 1; i >= 0; i--) if ((stapel[i].lokal === 'complexType' || stapel[i].lokal === 'group') && stapel[i].name) { ab = i; break; }
        const pfad = [...(ab >= 0 ? [stapel[ab].name] : []), ...stapel.slice(ab + 1).filter((f) => f.lokal === 'element' && f.name).map((f) => f.name)];
        if (pfad.length) ziel = pfad.join('/') + '/' + name;
      }
      if (ziel) {
        const min = attribut(attrs, 'minOccurs'), max = attribut(attrs, 'maxOccurs');
        rahmen.el = elemente[ziel] = { kurz: '', definition: '', min: min === undefined ? 1 : Number(min), max: max === undefined ? '1' : max === 'unbounded' ? '*' : max, typ: attribut(attrs, 'type') || '' };
      }
    }
    if (!selbst) stapel.push(rahmen);
  }
  return { fassung, elemente };
}

/* RFC-Text (vCard 4.0, RFC 6350): die Eigenschaften stehen als Überschriften dritter Ebene in Kapitel 6 („6.2.2.  N"), am
   Zeilenanfang; das Inhaltsverzeichnis ist eingerückt und zählt darum nicht. Ziel ist der Eigenschaftsname. */
function rfcEigenschaften(text) {
  const elemente = {};
  for (const m of text.matchAll(/^6\.\d+\.\d+\.[ \t]+([A-Z][A-Z0-9-]*)[ \t]*\r?$/gm)) elemente[m[1]] = leer('eigenschaft');
  if (!Object.keys(elemente).length) throw new Error('keine Eigenschaften in Kapitel 6 erkannt');
  const n = /^Request for Comments:\s*(\d+)/m.exec(text);
  return { fassung: n ? 'RFC ' + n[1] : undefined, elemente };
}

/* OpenID Connect Core (HTML): die Claims der Tabelle in Abschnitt 5.1 (erste Spalte Name, zweite Typ) und die Unterfelder von
   address aus Abschnitt 5.1.1 (<dt>) als `address.<feld>`. Die Abschnitte stehen zwischen den Ankern rfc.section.5.1,
   rfc.section.5.1.1 und rfc.section.5.2. */
function oidcClaims(html) {
  const anker = (n) => html.search(new RegExp('name="rfc\\.section\\.' + n.replace(/\./g, '\\.') + '"'));
  const a = anker('5.1'), b = anker('5.1.1'), c = anker('5.2');
  if (a < 0 || b < a || c < b) throw new Error('kein OIDC-Abschnitt 5.1/5.1.1 erkannt');
  const elemente = {};
  for (const m of html.slice(a, b).matchAll(/<tr>\s*<td[^>]*>\s*([A-Za-z_][\w]*)\s*<\/td>\s*<td[^>]*>([^<]*)<\/td>/g)) elemente[m[1]] = leer(xmlText(m[2]));
  if (!elemente.address) throw new Error('OIDC 5.1: kein Claim address erkannt');
  for (const m of html.slice(b, c).matchAll(/<dt>\s*([A-Za-z_]\w*)\s*<\/dt>/g)) elemente['address.' + m[1]] = leer('string');
  const t = /<title>[^<]*OpenID Connect Core ([^<]+)<\/title>/.exec(html);
  return { fassung: t ? xmlText(t[1]) : undefined, elemente };
}

/* PID-Rulebook (ARF Annex 3.01, Markdown): die Kennungen der SD-JWT-VC-Kodierung aus Kapitel 4, Spalte „Attribute identifier"
   jeder Tabelle; `kurz` trägt die Datenkennung aus Kapitel 2. Bei einer Kennung mit Punkt (address.locality) sind beide Ebenen
   Ziele. Ein JSON-Objekt, dessen Glieder nur im Hinweis stehen („members (country, region or locality)"), bekommt diese Glieder als
   `<kennung>.<glied>`. Fassung ist die letzte Zeile der Fassungstabelle am Kopf. */
function pidKennungen(md) {
  const start = md.search(/^## .*SD-JWT VC/m);
  if (start < 0) throw new Error('kein Kapitel zur SD-JWT-VC-Kodierung erkannt');
  const rest = md.slice(start + 3);
  const ende = rest.search(/^## /m);
  const zeilen = (ende < 0 ? rest : rest.slice(0, ende)).split(/\r?\n/);
  const zellen = (z) => z.trim().replace(/^\||\|$/g, '').split('|').map((s) => s.replace(/[`*]/g, '').trim());
  const KENNUNG = /^[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)*$/;
  const elemente = {};
  const setzen = (k, e) => { if (!elemente[k] || (!elemente[k].typ && e.typ)) elemente[k] = e; };
  for (let i = 0; i < zeilen.length; i++) {
    const kopf = zeilen[i].trim().startsWith('|') ? zellen(zeilen[i]) : [];
    const sp = kopf.findIndex((s) => /^Attribute identifier$/i.test(s));
    if (sp < 0) continue;
    const spTyp = kopf.findIndex((s) => /^Encoding format$/i.test(s));
    for (i += 2; i < zeilen.length && zeilen[i].trim().startsWith('|'); i++) {
      const z = zellen(zeilen[i]);
      const k = z[sp];
      if (!k || !KENNUNG.test(k)) continue;
      setzen(k, { kurz: z[0] || '', definition: '', min: undefined, max: undefined, typ: spTyp >= 0 ? (z[spTyp] || '') : '' });
      const teile = k.split('.');
      for (let j = 1; j < teile.length; j++) setzen(teile.slice(0, j).join('.'), leer(''));
      const glieder = /members\s*\(([^)]+)\)/i.exec(z.slice(sp + 1).join(' '));
      if (glieder) for (const g of glieder[1].split(/,|\bor\b|\band\b/)) if (/^\s*[A-Za-z_]\w*\s*$/.test(g)) setzen(k + '.' + g.trim(), leer('string'));
    }
    i--;
  }
  if (!Object.keys(elemente).length) throw new Error('keine Tabelle mit „Attribute identifier" in der SD-JWT-VC-Kodierung erkannt');
  const kopfTeil = md.slice(0, md.search(/^## /m) < 0 ? md.length : md.search(/^## /m));
  const fassungen = [...kopfTeil.matchAll(/^\|\s*(\d+(?:\.\d+)+)\s*\|/gm)].map((m) => m[1]);
  return { fassung: fassungen.length ? fassungen[fassungen.length - 1] : undefined, elemente };
}

/* RDF/XML: Ziel ist die volle IRI jedes rdf:about (relativ aufgelöst gegen xml:base der Wurzel) und jedes rdf:ID (als
   xml:base#ID). Nur Namen, keine Labels oder Kommentare. Fassung aus owl:versionInfo, sonst die Versionsnummer in owl:versionIRI. */
function rdfXmlIris(xml) {
  const text = ohneKommentare(xml);
  const rdfP = new Set();
  for (const m of text.matchAll(/\sxmlns:([\w.-]+)\s*=\s*["']http:\/\/www\.w3\.org\/1999\/02\/22-rdf-syntax-ns#["']/g)) rdfP.add(m[1]);
  if (!rdfP.size) throw new Error('kein RDF-Namensraum erklärt');
  const basis = (/<[\w.-]+:RDF\b[^>]*\sxml:base\s*=\s*["']([^"']*)["']/.exec(text) || [])[1];
  const elemente = {};
  for (const m of text.matchAll(/\s([\w.-]+):(about|ID)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    if (!rdfP.has(m[1])) continue;
    const wert = xmlText(m[3] !== undefined ? m[3] : m[4]);
    let iri;
    if (m[2] === 'ID') iri = basis ? basis.replace(/#.*$/, '') + '#' + wert : undefined;
    else if (/^[a-z][\w+.-]*:/i.test(wert)) iri = wert;   // absolute IRI unverändert, ohne Normalisierung
    else if (basis) { try { iri = new URL(wert, basis).href; } catch { iri = undefined; } }
    if (iri) elemente[iri] = {};
  }
  const info = /<[\w.-]+:versionInfo[^>]*>([^<]+)</.exec(text);
  const viri = /<[\w.-]+:versionI(?:RI|ri)\s+[\w.-]+:resource\s*=\s*["']([^"']+)["']/.exec(text);
  const nr = viri && /\/(\d+(?:\.\d+)+)(?:\/|$)/.exec(viri[1]);
  return { fassung: info ? xmlText(info[1]) : nr ? nr[1] : undefined, elemente };
}

/* Dokumentsteckbriefe des FIM-Portals als CSV (Export „xdf3_dokumentsteckbriefe.csv“, 06.12.2026): Semikolon, Felder in
   Anführungszeichen dürfen Zeilenumbrüche tragen. Je Kennung zählt die höchste Fassung; Name, Fassung, Freigabestatus und
   Dokumentart kommen aus der Datei. Probe: tests/bezuege-dokumentsteckbriefe.test.js. */
function csvZeilen(text) {
  const zeilen = []; let feld = ''; let zeile = []; let inQ = false;
  const t = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inQ) {
      if (c === '"' && t[i + 1] === '"') { feld += '"'; i++; } else if (c === '"') inQ = false; else feld += c;
    } else if (c === '"') inQ = true;
    else if (c === ';') { zeile.push(feld); feld = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      zeile.push(feld); feld = ''; if (zeile.some((f) => f !== '')) zeilen.push(zeile); zeile = [];
    } else feld += c;
  }
  if (feld !== '' || zeile.length) { zeile.push(feld); if (zeile.some((f) => f !== '')) zeilen.push(zeile); }
  return zeilen;
}
function fassungVergleich(a, b) {
  const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
function dokumentsteckbriefe(text) {
  const [kopf, ...rest] = csvZeilen(text);
  const spalte = (n) => { const i = kopf.indexOf(n); if (i < 0) throw new Error('Dokumentsteckbriefe: Spalte „' + n + '“ fehlt'); return i; };
  const [iId, iV, iN, iS, iA] = ['ID', 'Version', 'Name', 'Freigabestatus', 'Dokumentart'].map(spalte);
  const elemente = {};
  for (const z of rest) {
    const id = z[iId]; if (!/^D\d+$/.test(id || '')) continue;
    const alt = elemente[id];
    if (alt && fassungVergleich(alt.fassung, z[iV]) >= 0) continue;
    elemente[id] = { name: z[iN], fassung: z[iV], freigabestatus: z[iS], dokumentart: z[iA] };
  }
  return { fassung: undefined, elemente };
}

function quelleLesen(datei) {
  if (/dokumentsteckbriefe\.csv$/i.test(datei)) return { format: 'fim-dokumentsteckbriefe', ...dokumentsteckbriefe(fs.readFileSync(datei, 'utf8')) };
  if (/\.ttl$/i.test(datei)) {
    const elemente = {};
    for (const iri of turtleIris(fs.readFileSync(datei, 'utf8'))) elemente[iri] = {};
    return { format: 'turtle', fassung: undefined, elemente };
  }
  if (/\.xml$/i.test(datei)) {
    const x = xdfElemente(fs.readFileSync(datei, 'utf8'));
    return { format: 'xdf', fassung: x.fassung, elemente: x.elemente };
  }
  const weitere = [[/\.xsd$/i, 'xsd', xsdElemente], [/\.txt$/i, 'rfc', rfcEigenschaften], [/\.html?$/i, 'oidc', oidcClaims],
    [/\.md$/i, 'pid-sdjwt', pidKennungen], [/\.rdf$/i, 'rdfxml', rdfXmlIris]];
  for (const [endung, format, lesen] of weitere) {
    if (!endung.test(datei)) continue;
    const x = lesen(fs.readFileSync(datei, 'utf8'));
    return { format, fassung: x.fassung, elemente: x.elemente };
  }
  const o = lesenJson(datei);
  if (o.resourceType === 'StructureDefinition') return { format: 'fhir', fassung: o.version, elemente: fhirElemente(o, fhirTypLeser(path.dirname(datei))) };
  if (o.templateId && o.tree) return { format: 'openehr', fassung: o.version, elemente: openehrElemente(o) };
  throw new Error('unbekanntes Quellformat: ' + datei);
}
/* Eine Quelle der Lock-Datei: `pfade` sind Dateien relativ zum Quellordner; alle zusammen ergeben die Elemente des Datensatzes. */
function datensatzLesen(eintrag, quellOrdner) {
  const elemente = {};
  const abweichend = [];
  for (const d of eintrag.dateien) {
    const voll = path.join(quellOrdner, d.pfad);
    if (!fs.existsSync(voll)) { abweichend.push(d.pfad + ': fehlt'); continue; }
    if (d.sha256 && sha256(voll) !== d.sha256) abweichend.push(d.pfad + ': SHA-256 weicht von der Lock-Datei ab');
    const gelesen = quelleLesen(voll).elemente;
    // Freigabestatus je Datei aus der Lock-Datei (FIM): an das Element gehängt, damit die Zeilenprüfung ihn sieht.
    if (d.freigabestatus !== undefined) for (const e of Object.values(gelesen)) e.freigabestatus = d.freigabestatus;
    // Vokabular und Fassung je Datei (Turtle): ein Term kann in mehreren Vokabularen stehen, darum gesammelt statt überschrieben.
    if (d.vokabular !== undefined) {
      for (const [iri, e] of Object.entries(gelesen)) {
        const alt = elemente[iri];
        e.vokabulare = [...new Set([...((alt && alt.vokabulare) || []), d.vokabular + ' ' + d.fassung])].sort();
      }
    }
    Object.assign(elemente, gelesen);
  }
  return { elemente, abweichend };
}

/* ── Die Erhebung ── */
function erheben({ register, tabelle, lock, quellOrdner }) {
  const kennungen = new Map(register.felder.map((f) => [f.kennung, f.bereich]));
  const datensaetze = {};
  const befunde = [];
  for (const q of (lock.quellen || [])) {
    const { elemente, abweichend } = datensatzLesen(q, quellOrdner);
    datensaetze[q.datensatz] = { elemente, fassung: q.fassung };
    for (const a of abweichend) befunde.push({ art: 'quelle-veraendert', datensatz: q.datensatz, text: a });
  }
  const abgebildet = {};   // datensatz → kennung → bester Grad
  for (const z of (tabelle.zeilen || [])) {
    const ort = z.kennung + ' → ' + z.datensatz + ' ' + z.ziel;
    if (!kennungen.has(z.kennung)) { befunde.push({ art: 'unbekannte-kennung', text: ort }); continue; }
    if (!Object.prototype.hasOwnProperty.call(GRADE, z.grad)) { befunde.push({ art: 'unbekannter-grad', text: ort + ' (' + z.grad + ')' }); continue; }
    const ds = datensaetze[z.datensatz];
    if (!ds) { befunde.push({ art: 'datensatz-nicht-gepinnt', text: ort }); continue; }
    if (!Object.prototype.hasOwnProperty.call(ds.elemente, z.ziel)) { befunde.push({ art: 'totes-ziel', text: ort + ' fehlt in Fassung ' + ds.fassung }); continue; }
    const el = ds.elemente[z.ziel];
    if (z.vokabular !== undefined && !(el.vokabulare || []).includes(z.vokabular + ' ' + z.fassung)) {
      befunde.push({ art: 'vokabular-weicht-ab', text: ort + ' steht nicht in ' + z.vokabular + ' ' + z.fassung + ' (gepinnt: ' + ((el.vokabulare || []).join(', ') || 'keines') + ')' }); continue;
    }
    if (z.fassung !== undefined && el.fassung !== undefined && String(z.fassung) !== String(el.fassung)) {
      befunde.push({ art: 'fassung-weicht-ab', text: ort + ' Fassung ' + z.fassung + ', gepinnt ' + el.fassung }); continue;
    }
    if (z.status !== undefined && String(z.status) !== String(el.freigabestatus)) {
      befunde.push({ art: 'status-weicht-ab', text: ort + ' Status „' + z.status + '", gepinnt „' + el.freigabestatus + '"' }); continue;
    }
    if (z.status !== undefined && freigabestatusCode(z.status) === null) {
      befunde.push({ art: 'status-ohne-code', text: ort + ' Status „' + z.status + '" steht nicht in der FIM-Codeliste' }); continue;
    }
    if (nichtFest(z.status !== undefined ? z.status : el.freigabestatus) && z.grad === 'exakt') {
      befunde.push({ art: 'nicht-fest-exakt', text: ort + ' ist nicht fest und darf höchstens naeherung sein' }); continue;
    }
    if (z.name !== undefined && z.name !== null && z.name !== '' && !(tabelle.fimNamenFreigabe && tabelle.fimNamenFreigabe.beleg)) {
      befunde.push({ art: 'name-ohne-freigabe', text: ort + ' trägt einen Namen, fimNamenFreigabe ist nicht belegt' }); continue;
    }
    if (el.name && z.name && String(z.name) !== el.name) {
      befunde.push({ art: 'name-weicht-ab', text: ort + ' Name „' + z.name + '", gepinnt „' + el.name + '"' }); continue;
    }
    if (el.name && !z.name && tabelle.fimNamenFreigabe && tabelle.fimNamenFreigabe.beleg) {
      befunde.push({ art: 'name-fehlt', text: ort + ' trägt keinen Namen, gepinnt „' + el.name + '"' }); continue;
    }
    if (el.name && z.name && String(z.name) !== el.name) {
      befunde.push({ art: 'name-weicht-ab', text: ort + ' Name „' + z.name + '", gepinnt „' + el.name + '"' }); continue;
    }
    if (el.name && !z.name && tabelle.fimNamenFreigabe && tabelle.fimNamenFreigabe.beleg) {
      befunde.push({ art: 'name-fehlt', text: ort + ' trägt keinen Namen, gepinnt „' + el.name + '"' }); continue;
    }
    const m = (abgebildet[z.datensatz] = abgebildet[z.datensatz] || {});
    if (m[z.kennung] !== 'ja') m[z.kennung] = GRADE[z.grad];
  }
  // Zählung je Datensatz × Bereich; „nein" ist jede Kennung ohne Zeile — auch die, für die ein Datensatz gar nicht gedacht ist.
  const abdeckung = {};
  for (const ds of Object.keys(datensaetze).sort()) {
    const je = {};
    for (const [kennung, bereich] of kennungen) {
      const b = (je[bereich] = je[bereich] || { ja: 0, teilweise: 0, nein: 0 });
      b[(abgebildet[ds] && abgebildet[ds][kennung]) || 'nein']++;
    }
    const summe = { ja: 0, teilweise: 0, nein: 0 };
    for (const b of Object.values(je)) for (const k of Object.keys(summe)) summe[k] += b[k];
    abdeckung[ds] = { fassung: datensaetze[ds].fassung, summe, bereiche: je };
  }
  return { anzahlKennungen: kennungen.size, abdeckung, befunde, datensaetze };
}

// „nicht fest": der Portal-Status sagt es wörtlich (in Bearbeitung, Entwurf) — jede andere Angabe gilt als fest.
function nichtFest(status) { return /in Bearbeitung|nicht fest|Entwurf/i.test(String(status || '')); }
/* Der Portal-Status als Code der amtlichen FIM-Codeliste urn:xoev-de:fim:codeliste:xdatenfelder.freigabestatus (so tragen ihn
   die XDatenfelder-3-Dateien selbst, z. B. 5). Kern und Export führen den CODE, nicht den Text: der Kern trägt keine Sätze.
   Ein Status, der hier nicht steht, hat keinen Code und ist ein Befund. */
const FREIGABESTATUS_LISTE = 'urn:xoev-de:fim:codeliste:xdatenfelder.freigabestatus';
const FREIGABESTATUS_CODE = Object.freeze([
  [/^in Planung/i, '1'], [/^in Bearbeitung/i, '2'], [/^Entwurf/i, '3'], [/^methodisch freigegeben/i, '4'],
  [/^fachlich freigegeben \(silber\)/i, '5'], [/^fachlich freigegeben \(gold\)/i, '6'], [/^inaktiv/i, '7'],
]);
function freigabestatusCode(status) {
  const t = FREIGABESTATUS_CODE.find(([m]) => m.test(String(status || '').trim()));
  return t ? t[1] : null;
}

/* ── Der Wächter: zwei Fassungen, nur die abgebildeten Ziele ── */
const BEDEUTUNG = ['definition', 'min', 'max', 'typ'];
function fassungenVergleichen(alt, neu, ziele) {
  const bedeutung = [], mechanisch = [], weg = [];
  for (const z of ziele) {
    const a = alt[z], n = neu[z];
    if (!a) continue;
    if (!n) { weg.push(z); continue; }
    const geaendert = BEDEUTUNG.filter((k) => String(a[k]) !== String(n[k]));
    if (geaendert.length) bedeutung.push({ ziel: z, felder: geaendert });
    else if (a.kurz !== n.kurz) mechanisch.push({ ziel: z, felder: ['kurz'] });
  }
  return { bedeutung, mechanisch, weg };
}

/* ── Vorschläge aus dem Namensvergleich (nur Kandidaten, nie eine Zuordnung) ── */
const woerter = (s) => String(s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9äöüß]+/).filter((w) => w.length > 2);
function vorschlaege(register, datensaetze, { max = 3 } = {}) {
  const raus = [];
  for (const f of register.felder) {
    const eigen = new Set([...woerter(f.kennung.split('.').pop()), ...woerter(f.label || '')]);
    const kand = [];
    for (const [ds, { elemente }] of Object.entries(datensaetze)) {
      for (const [ziel, e] of Object.entries(elemente)) {
        const fremd = new Set([...woerter(ziel.split('#').pop()), ...woerter(e.kurz)]);
        const treffer = [...eigen].filter((w) => fremd.has(w)).length;
        if (treffer) kand.push({ datensatz: ds, ziel, treffer });
      }
    }
    kand.sort((a, b) => b.treffer - a.treffer || a.ziel.localeCompare(b.ziel));
    if (kand.length) raus.push({ kennung: f.kennung, kandidaten: kand.slice(0, max) });
  }
  return raus;
}

/* Trägt den gepinnten Namen in jede Zeile eines XDF-Datensatzes ein; alle anderen Zeilen bleiben unberührt. */
function namenEintragen(tabelle, datensaetze) {
  let geaendert = 0;
  for (const z of tabelle.zeilen || []) {
    const el = datensaetze[z.datensatz] && datensaetze[z.datensatz].elemente[z.ziel];
    if (!el || !el.name || z.name === el.name) continue;
    z.name = el.name;
    geaendert++;
  }
  return geaendert;
}

/* Trägt den gepinnten Namen in jede Zeile eines XDF-Datensatzes ein; alle anderen Zeilen bleiben unberührt. */
function namenEintragen(tabelle, datensaetze) {
  let geaendert = 0;
  for (const z of tabelle.zeilen || []) {
    const el = datensaetze[z.datensatz] && datensaetze[z.datensatz].elemente[z.ziel];
    if (!el || !el.name || z.name === el.name) continue;
    z.name = el.name;
    geaendert++;
  }
  return geaendert;
}

function eingaben(argv) {
  const i = argv.indexOf('--quelle');
  if (i >= 0) {
    if (!argv[i + 1]) throw new Error('--quelle braucht einen Ordner');
    return { register: require('./lib/feldkatalog-voll.js').feldkatalogVoll(REPO), tabelle: require('./lib/feldkatalog-voll.js').bezuegeVoll(REPO),
      lock: lesenJson(path.join(REPO, 'bereiche', 'bezuege-quellen.json')), quellOrdner: path.resolve(argv[i + 1]) };
  }
  return { register: lesenJson(path.join(FIXTURE, 'feldkatalog.json')), tabelle: lesenJson(path.join(FIXTURE, 'bezuege.json')),
    lock: lesenJson(path.join(FIXTURE, 'bezuege-quellen.json')), quellOrdner: path.join(FIXTURE, 'quellen') };
}

module.exports = { GRADE, SKOS, csvZeilen, dokumentsteckbriefe, turtleIris, fhirElemente, openehrElemente, xdfElemente, xsdElemente, rfcEigenschaften, oidcClaims, pidKennungen, rdfXmlIris, namenEintragen, nichtFest, freigabestatusCode, FREIGABESTATUS_LISTE, quelleLesen, datensatzLesen, erheben, fassungenVergleichen, vorschlaege, eingaben, sha256, FIXTURE };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const ein = eingaben(argv);
  const r = erheben(ein);
  if (argv.includes('--namen-schreiben')) {
    if (!argv.includes('--quelle')) { console.error('--namen-schreiben braucht --quelle <ordner>'); process.exit(2); }
    const n = namenEintragen(ein.tabelle, r.datensaetze);
    require('./lib/feldkatalog-voll.js').bezuegeSchreiben(ein.tabelle, REPO);   // an beide Stellen (18.12.2026)
    console.log(n + ' Namen eingetragen');
    process.exit(0);
  }
  if (argv.includes('--namen-schreiben')) {
    if (!argv.includes('--quelle')) { console.error('--namen-schreiben braucht --quelle <ordner>'); process.exit(2); }
    const n = namenEintragen(ein.tabelle, r.datensaetze);
    require('./lib/feldkatalog-voll.js').bezuegeSchreiben(ein.tabelle, REPO);   // an beide Stellen (18.12.2026)
    console.log(n + ' Namen eingetragen');
    process.exit(0);
  }
  const ausgabe = { anzahlKennungen: r.anzahlKennungen, abdeckung: r.abdeckung, befunde: r.befunde };
  if (argv.includes('--vorschlaege')) ausgabe.vorschlaege = vorschlaege(ein.register, r.datensaetze);
  const j = argv.indexOf('--ausgabe');
  if (j >= 0 && argv[j + 1]) fs.writeFileSync(argv[j + 1], JSON.stringify(ausgabe, null, 2) + '\n');
  for (const [ds, a] of Object.entries(r.abdeckung)) {
    console.log(ds + ' (Fassung ' + a.fassung + '): ja ' + a.summe.ja + ' · teilweise ' + a.summe.teilweise + ' · nein ' + a.summe.nein + ' von ' + r.anzahlKennungen);
  }
  for (const b of r.befunde) console.log('BEFUND ' + b.art + ': ' + (b.datensatz ? b.datensatz + ' ' : '') + b.text);
  process.exitCode = r.befunde.length ? 1 : 0;
}
