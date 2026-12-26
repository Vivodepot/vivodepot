#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   ig-regelauszug-bauen — Regelauszug für die Strukturprüfung im Kern (Nachtrag U2-ADR-045, 02.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Liest FHIR-Pakete (Ordner im Aufbau des FHIR-Paket-Caches: <name>#<fassung>/package/…) und zieht je Dokument-IG die
   Regeln heraus, die der Kern offline prüfen kann: Kardinalität, fixed/pattern, Slicing (Diskriminator value/pattern/type/
   profile), Typ- und Zielprofile, seit 07.12.2026 Bindungen required/extensible mit ihren Wertemengen (s. BINDUNGEN). Nicht
   übernommen: FHIRPath-Constraints, Erweiterungs-Inhalte, Wertemengen fremder Codesysteme. Die Aussage im Kern reicht genau so weit.

   Auflösung: Jedes Dokument (Wurzel-Paket + Bundle-Profil) löst Profil-URLs nur in SEINER Abhängigkeitskette auf
   (dasselbe IPS-Profil gibt es in 1.1.0 und 2.0.0). Profile stehen darum als „<url>|<paket>#<fassung>“ im Auszug.
   Aufgenommen wird nur, was von den Bundle-Profilen aus erreichbar ist (Typprofil, Zielprofil, Basis-Kette). Aus
   hl7.fhir.r4.core kommen je erreichtem Ressourcentyp nur die Pflichtpfade (min ≥ 1) des Snapshots.

   Lizenz: Erreicht der Bau ein Profil aus einem Paket, das in package.json nicht `license: CC0-1.0` trägt, bricht er ab
   und nennt Profil, Paket und Lizenz. Abhängigkeiten, aus denen kein Profil erreicht wird, zählen nicht; Erweiterungen
   werden nicht verfolgt (ihr Inhalt wird nicht geprüft). Je Dokument steht die Auflösungskette (`kette`), in der der Kern
   Profil-URLs sucht. Je Paket stehen Name, Fassung, Lizenz und SHA-256/SHA-512 über die verwendeten Dateien (Name + Inhalt,
   sortiert) im Auszug; tools/sbom-pflegen.js liest sie aus dem Modul.

   PRÜFMODUL (02.12.2026, Neuschnitt FHIR-Prüfer): Der Auszug ist ein Datenmodul (modulTyp „pruefmodul“), kein Teil des Kerns.
   Das Rezept schaltet es ein; der Produktbau setzt es in die Ab-Werk-Region AB_WERK_PRUEFMODUL_QUELLEN (tools/lib/vier-produkte.js).
   Der Kopf nennt die Prüfer-Art (`art`: fhir-struktur@1, eine eingebaute, standardfreie Art des Kerns), die Basisadresse der
   FHIR-Kernprofile (`fhirBasis`) und je Dokument den Ressourcentyp der Wurzel (`wurzeltyp`). Fassungen, Profile, Ressourcennamen
   stehen nur hier, nie im Kern; eine neue Fassung oder ein Länderprofil ist ein neuer Bau dieses Moduls.

   BINDUNGEN (07.12.2026, Schritt 3a des FHIR-Prüfers, Neubau): Trägt ein Element im Differential eine Bindung der Stärke
   required oder extensible, steht an seiner Regel das additive Feld `b: { staerke, vs }` (ValueSet-URL ohne Fassung). Die
   ValueSets stehen als `wertemengen` im Modul, je Schlüssel „<vs-url>|<paket#fassung>“ (wie die Profile, gesucht entlang der
   Kette des Dokuments) als { <system>: [code, …] } — nie im Kern. Aufgenommen wird ein ValueSet nur, wenn es sich ohne Netz
   vollständig aufzählen lässt (Expansion im Paket, Konzeptliste im compose, ein ganzes CodeSystem mit content „complete“
   aus der Kette, oder dessen Hierarchie über den Filter concept is-a/descendent-of; andere Filter, Schnittmengen und fehlende
   CodeSystems nicht) und jedes System darin HL7 gehört (hl7.org/fhir,
   terminology.hl7.org, CC0 wie das Paket). Codes anderer Herausgeber (etwa SNOMED CT, LOINC, UCUM) tragen eigene Lizenzen;
   ein solches ValueSet bleibt draußen, der Kern führt die Bindung dann unter „nicht geprüft“. Die verwendeten ValueSet- und
   CodeSystem-Dateien zählen in die Prüfsummen ihres Pakets. Was draußen blieb und warum, nennt `bindungenErheben`.

   OHNE PROFIL (07.12.2026, Prüfmodul „Studio-Ausgaben“): Ressourcen, die kein Profil erklären (die Ausgaben
   des Studios: Questionnaire, QuestionnaireResponse, CodeSystem, Bundle collection), prüft ein Modul gegen die Kerndefinition aus
   hl7.fhir.r4.core. `--ohne-profil <paket#fassung>=<SD-URL>[@<Bundle.type>]` nimmt je Typ die Regeln aus dem Snapshot der
   Kern-StructureDefinition (Kardinalität, Typ- und Zielprofile) und einen Dokument-Eintrag mit `ohneProfil: true` und dem Wurzeltyp
   (beim Bündel auch `type`).
   Ein Dokument mit Modulprofil wird nie nach diesem Eintrag geprüft; die Zuordnung ohne Profil trifft der Kern als allgemeine Regel
   der Art fhir-struktur@1. `--kennung` setzt die Kennung des Moduls (Vorgabe fhir-dokumente).

   Aufruf:
     node tools/ig-regelauszug-bauen.js                         → gegen tests/fixtures/ig-regelauszug/ (Probe, Ausgabe stdout)
     … --pakete <ordner> --ohne-profil hl7.fhir.r4.core#4.0.1=http://hl7.org/fhir/StructureDefinition/Bundle@collection --kennung <k> --aus <datei>
     node tools/ig-regelauszug-bauen.js --pakete <ordner> --dokument <paket#fassung>=<bundle-url> [--dokument …] --aus <datei>
     … --check --aus <datei>                                     → Exit 1, wenn die Datei nicht dem Bau entspricht
     … --bindungen                                               → Zahlen der Bindungen und die ValueSets, die draußen blieben (stdout)
   Gebaut wird gegen den FHIR-Paket-Cache (~/.fhir/packages); die Suite prüft das Modul ohne die Pakete
   (tests/ig-validierung-im-kern.test.js), braucht den Cache also nicht.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const FIXTURE_ORDNER = path.join(__dirname, '..', 'tests', 'fixtures', 'ig-regelauszug', 'pakete');
const FIXTURE_DOKUMENTE = ['test.ig.a#1.0.0=http://example.org/fhir/StructureDefinition/bundle-test-a'];
const R4_CORE = 'hl7.fhir.r4.core#4.0.1';
const FHIR_BASIS = 'http://hl7.org/fhir/StructureDefinition/';
const LIZENZ = 'CC0-1.0';
// Codes aus Systemen dieser Herausgeberin (HL7) stehen unter CC0 wie die Pakete; alles andere bleibt draußen (s. Kopf, BINDUNGEN).
const HL7_SYSTEM = /^http:\/\/(?:hl7\.org\/fhir\/|terminology\.hl7\.org\/)/;
const BINDUNG_STAERKEN = Object.freeze(['required', 'extensible']);
/* The wording of the result: ids of the text set. The kernel reads them from here and knows no rule by name (U2-ADR-045, addendum 2026-12-23). */
const TEXTS = Object.freeze({
  passed: 'strings:igChipGeprueft.text',
  oneDeviation: 'strings:igChipAbweichung.text',
  deviations: 'strings:igChipAbweichungen.text',
  deviationsTitle: 'strings:igAbschnittAbweichungen.text',
  notesTitle: 'strings:igAbschnittHinweise.text',
  notChecked: 'strings:igAbschnittUngeprueft.text',
  limits: 'strings:igOhneTerminologie.text',
  rules: Object.freeze({ min: 'strings:igRegelMin.text', max: 'strings:igRegelMax.text', fix: 'strings:igRegelFix.text', pat: 'strings:igRegelPat.text', ziel: 'strings:igRegelZiel.text', bindung: 'strings:igRegelBindung.text' }),
});
const MODUL_KOPF = Object.freeze({ modulTyp: 'pruefmodul', kennung: 'fhir-dokumente', art: 'fhir-struktur@1' });

function _paketLesen(ordner, kennung, cache) {
  if (cache.has(kennung)) return cache.get(kennung);
  const dir = path.join(ordner, kennung, 'package');
  if (!fs.existsSync(path.join(dir, 'package.json'))) { cache.set(kennung, null); return null; }
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const sds = new Map();
  for (const f of fs.readdirSync(dir).filter((n) => /^StructureDefinition-.*\.json$/.test(n)).sort()) {
    const roh = fs.readFileSync(path.join(dir, f), 'utf8');
    let sd; try { sd = JSON.parse(roh); } catch (e) { continue; }
    if (sd.resourceType === 'StructureDefinition' && sd.url) sds.set(sd.url, { sd, datei: f, roh });
  }
  const p = { kennung, name: meta.name, version: meta.version, lizenz: meta.license, deps: meta.dependencies || {}, sds, benutzt: new Set(), dir, term: null };
  cache.set(kennung, p);
  return p;
}

// ValueSets und CodeSystems eines Pakets, erst gelesen, wenn eine Bindung sie braucht (die Terminologie-Pakete sind groß).
function _terminologie(p) {
  if (p.term) return p.term;
  const vs = new Map(), cs = new Map();
  for (const f of fs.readdirSync(p.dir).filter((n) => /^(?:ValueSet|CodeSystem)-.*\.json$/.test(n)).sort()) {
    const roh = fs.readFileSync(path.join(p.dir, f), 'utf8');
    let r; try { r = JSON.parse(roh); } catch (e) { continue; }
    if (!r || !r.url) continue;
    if (r.resourceType === 'ValueSet') vs.set(r.url, { r, datei: f, roh });
    else if (r.resourceType === 'CodeSystem') cs.set(r.url, { r, datei: f, roh });
  }
  p.term = { vs, cs };
  return p.term;
}

// Abhängigkeitskette in Suchreihenfolge: das Paket selbst, dann seine Abhängigkeiten in Breite.
function _kette(ordner, wurzel, cache) {
  const reihe = [], gesehen = new Set([wurzel]), schlange = [wurzel];
  while (schlange.length) {
    const k = schlange.shift();
    const p = _paketLesen(ordner, k, cache);
    if (!p) continue;
    reihe.push(p);
    for (const [n, v] of Object.entries(p.deps)) { const d = n + '#' + v; if (!gesehen.has(d)) { gesehen.add(d); schlange.push(d); } }
  }
  return reihe;
}

function _finde(kette, url) {
  const u = String(url).split('|')[0];
  for (const p of kette) { const e = p.sds.get(u); if (e) return { p, e }; }
  return null;
}

const _wertFeld = (e, praefix) => { const k = Object.keys(e).find((x) => x.startsWith(praefix)); return k ? e[k] : undefined; };

// Eine Regel je Element, nur was der Kern prüft.
function _regel(e) {
  const r = { i: e.id || e.path };
  if (typeof e.min === 'number' && e.min > 0) r.min = e.min;
  if (typeof e.max === 'string' && e.max !== '*') r.max = Number(e.max);
  const fix = _wertFeld(e, 'fixed'); if (fix !== undefined) r.fix = fix;
  const pat = _wertFeld(e, 'pattern'); if (pat !== undefined) r.pat = pat;
  if (e.slicing && Array.isArray(e.slicing.discriminator)) r.sl = e.slicing.discriminator.map((d) => [d.type, d.path]);
  const typen = Array.isArray(e.type) ? e.type : [];
  const pr = typen.flatMap((t) => t.profile || []), tp = typen.flatMap((t) => t.targetProfile || []);
  if (pr.length) r.pr = pr.map((x) => x.split('|')[0]);
  if (tp.length) r.tp = tp.map((x) => x.split('|')[0]);
  if (typen.length && (pr.length || tp.length)) r.t = typen.map((t) => t.code);
  const bd = e.binding;
  if (bd && BINDUNG_STAERKEN.includes(bd.strength) && typeof bd.valueSet === 'string') r.b = { staerke: bd.strength, vs: bd.valueSet.split('|')[0] };
  const traegt = Object.keys(r).length > 1 || /:[^.]+$/.test(r.i);
  return traegt ? r : null;
}

// Ein CodeSystem mit content „complete“ aus der Kette: Code → { abstrakt, kinder } über die Verschachtelung und die Eigenschaften
// subsumedBy/parent (v3-Codesysteme führen die Hierarchie so). Nennt das ValueSet eine Fassung des Systems, gilt die Datei mit genau
// dieser Fassung aus der Kette, sonst die erste in Suchreihenfolge. Ohne Fund oder unvollständig: { grund, system }.
function _codesystem(kette, system, fassung) {
  // Entfaltet wird nur ein HL7-System (CC0). SNOMED CT und jedes andere System gehen nie durch die Hierarchie
  // (Nutzungsbedingung SNOMED International: keine Hierarchie, keine Subsumption; Probe [Bindung·Werkzeug·nur HL7]).
  if (!HL7_SYSTEM.test(system || '')) return { grund: 'lizenz', system };
  let cs = null;
  for (const p of kette) {
    const e = _terminologie(p).cs.get(system);
    if (e && (!cs || (fassung && e.r.version === fassung && cs.e.r.version !== fassung))) cs = { p, e };
    if (cs && (!fassung || cs.e.r.version === fassung)) break;
  }
  if (!cs) return { grund: 'fehlt', system };
  if (cs.e.r.content !== 'complete') return { grund: 'nicht-aufzaehlbar', system };
  if (cs.p.lizenz !== LIZENZ) return { grund: 'lizenz', paket: cs.p.kennung };
  const knoten = new Map();
  const k = (code) => { if (!knoten.has(code)) knoten.set(code, { abstrakt: false, kinder: new Set() }); return knoten.get(code); };
  const lauf = (liste, eltern) => {
    for (const c of liste || []) {
      if (!c.code) continue;
      const n = k(c.code);
      for (const x of c.property || []) {
        if ((x.code === 'notSelectable' || x.code === 'abstract') && x.valueBoolean === true) n.abstrakt = true;
        if ((x.code === 'subsumedBy' || x.code === 'parent') && x.valueCode) k(x.valueCode).kinder.add(c.code);
      }
      if (eltern) k(eltern).kinder.add(c.code);
      lauf(c.concept, c.code);
    }
  };
  lauf(cs.e.r.concept, null);
  return { knoten, p: cs.p, datei: cs.e.datei };
}

// Codes eines CodeSystems unter den Filtern eines include/exclude (nur concept is-a/descendent-of/= ), ohne abstrakte; sonst null.
function _gefiltert(cs, filter) {
  let menge = new Set([...cs.knoten.keys()]);
  for (const f of filter || []) {
    if (f.property !== 'concept' || !['is-a', 'descendent-of', '='].includes(f.op) || !cs.knoten.has(f.value)) return null;
    const unter = new Set(f.op === 'descendent-of' ? [] : [f.value]);
    if (f.op !== '=') { const stapel = [...cs.knoten.get(f.value).kinder]; while (stapel.length) { const c = stapel.pop(); if (!unter.has(c)) { unter.add(c); stapel.push(...((cs.knoten.get(c) || {}).kinder || [])); } } }
    menge = new Set([...menge].filter((c) => unter.has(c)));
  }
  return new Set([...menge].filter((c) => !cs.knoten.get(c).abstrakt));
}

// Ein ValueSet ohne Netz aufzählen: { codes: Map<system, Set<code>>, dateien: [[paket, datei]] } oder { grund, system? }.
function _wertemenge(kette, url, tiefe) {
  if (tiefe > 8) return { grund: 'zu-tief' };
  const u = String(url).split('|')[0];
  let fund = null;
  for (const p of kette) { const e = _terminologie(p).vs.get(u); if (e) { fund = { p, e }; break; } }
  if (!fund) return { grund: 'fehlt' };
  if (fund.p.lizenz !== LIZENZ) return { grund: 'lizenz', paket: fund.p.kennung };
  const vs = fund.e.r, codes = new Map(), dateien = [[fund.p, fund.e.datei]];
  const dazu = (sys, code) => { if (!codes.has(sys)) codes.set(sys, new Set()); codes.get(sys).add(code); };
  const ex = vs.expansion;
  if (ex && Array.isArray(ex.contains) && !(ex.parameter || []).some((x) => x.name === 'limitedExpansion' && x.valueBoolean)) {
    const lauf = (liste) => { for (const c of liste || []) { if (c.system && c.code && !c.abstract) dazu(c.system, c.code); lauf(c.contains); } };
    lauf(ex.contains);
  } else {
    const comp = vs.compose;
    if (!comp || !Array.isArray(comp.include) || !comp.include.length) return { grund: 'nicht-aufzaehlbar' };
    for (const inc of comp.include) {
      if ((inc.valueSet || []).length) {
        if (inc.system || (inc.concept || []).length || (inc.filter || []).length) return { grund: 'nicht-aufzaehlbar' };   // Schnittmenge
        for (const v of inc.valueSet) {
          const t = _wertemenge(kette, v, tiefe + 1);
          if (!t.codes) return t;
          for (const [sys, m] of t.codes) for (const c of m) dazu(sys, c);
          dateien.push(...t.dateien);
        }
        continue;
      }
      if (!inc.system || ((inc.concept || []).length && (inc.filter || []).length)) return { grund: 'nicht-aufzaehlbar' };
      if ((inc.concept || []).length) { for (const c of inc.concept) dazu(inc.system, c.code); continue; }
      const cs = _codesystem(kette, inc.system, inc.version);
      if (!cs.knoten) return cs;
      const m = _gefiltert(cs, inc.filter);
      if (!m) return { grund: 'nicht-aufzaehlbar', system: inc.system };
      for (const c of m) dazu(inc.system, c);
      dateien.push([cs.p, cs.datei]);
    }
    for (const exc of comp.exclude || []) {
      if ((exc.valueSet || []).length || !exc.system) return { grund: 'nicht-aufzaehlbar' };
      let weg;
      if ((exc.concept || []).length && (exc.filter || []).length) return { grund: 'nicht-aufzaehlbar' };
      if ((exc.concept || []).length) weg = new Set(exc.concept.map((c) => c.code));
      else {
        const cs = _codesystem(kette, exc.system, exc.version);
        if (!cs.knoten) return cs;
        weg = _gefiltert(cs, exc.filter);
        if (!weg) return { grund: 'nicht-aufzaehlbar', system: exc.system };
        // abstrakte Codes fallen in _gefiltert heraus; zum Ausschließen zählen sie mit
        for (const f of exc.filter || []) if (f.op !== 'descendent-of') weg.add(f.value);
        dateien.push([cs.p, cs.datei]);
      }
      if (codes.has(exc.system)) for (const c of weg) codes.get(exc.system).delete(c);
    }
  }
  const fremd = [...codes.keys()].filter((sys) => !HL7_SYSTEM.test(sys));
  if (fremd.length) return { grund: 'lizenz', system: fremd.sort().join(' ') };
  if (!codes.size) return { grund: 'leer' };
  return { codes, dateien, paket: fund.p.kennung };
}

function bauen({ ordner = FIXTURE_ORDNER, dokumente = FIXTURE_DOKUMENTE, ohneProfil = [], kennung, protokoll = [] } = {}) {
  const cache = new Map();
  const profile = {}, basis = {}, docs = [], wertemengen = {};
  // Gebundene ValueSets ohne Netz aufzählen und ins Modul nehmen; was nicht geht, steht mit Grund im Protokoll.
  const wertemengenAufnehmen = (kette, bindungen, wurzel) => {
    for (const vs of [...bindungen].sort()) {
      const t = _wertemenge(kette, vs, 0);
      if (!t.codes) { protokoll.push({ dokument: wurzel, vs, grund: t.grund, ...(t.system ? { system: t.system } : {}), ...(t.paket ? { paket: t.paket } : {}) }); continue; }
      const schluessel = vs + '|' + t.paket;
      if (wertemengen[schluessel]) continue;
      for (const [p, datei] of t.dateien) p.benutzt.add(datei);
      const aus = {};
      for (const sys of [...t.codes.keys()].sort()) aus[sys] = [...t.codes.get(sys)].sort();
      wertemengen[schluessel] = aus;
    }
  };
  const core = _paketLesen(ordner, R4_CORE, cache);
  const typenGesamt = new Set();
  for (const d of dokumente) {
    const [wurzel, bundleUrl] = d.split('=');
    const kette = _kette(ordner, wurzel, cache);
    if (!kette.length) throw new Error('Paket fehlt: ' + wurzel);
    const start = _finde(kette, bundleUrl);
    if (!start) throw new Error(wurzel + ': Bundle-Profil fehlt: ' + bundleUrl);
    const schlange = [bundleUrl], gesehen = new Set(), bindungen = new Set();
    while (schlange.length) {
      const url = schlange.shift().split('|')[0];
      if (gesehen.has(url) || url.startsWith(FHIR_BASIS)) continue;
      gesehen.add(url);
      const f = _finde(kette, url);
      if (!f) continue;   // nicht im Bestand (z. B. Erweiterungspaket fehlt): ungeprüft, der Kern prüft dann nur den Typ
      const { p, e } = f;
      if (p.lizenz !== LIZENZ) throw new Error(wurzel + ': Profil ' + url + ' aus ' + p.kennung + ' trägt die Lizenz ' + p.lizenz + ', nicht ' + LIZENZ + ' — Bau abgebrochen');
      p.benutzt.add(e.datei);
      const sd = e.sd, schluessel = url + '|' + p.kennung;
      if (profile[schluessel]) continue;
      if ((sd.kind !== 'resource' && sd.kind !== 'complex-type') || sd.type === 'Extension') continue;
      const regeln = ((sd.differential && sd.differential.element) || []).map(_regel).filter(Boolean);
      const basisUrl = sd.baseDefinition && !sd.baseDefinition.startsWith(FHIR_BASIS) ? sd.baseDefinition : null;
      profile[schluessel] = { typ: sd.type, ...(basisUrl ? { basis: basisUrl } : {}), r: regeln };
      for (const r of regeln) if (r.b) bindungen.add(r.b.vs);
      if (sd.kind === 'resource') typenGesamt.add(sd.type);
      if (basisUrl) schlange.push(basisUrl);
      // Erweiterungen: die URL bleibt in der Regel (Zuordnung der Scheibe), ihr Inhalt wird nicht geprüft und nicht verfolgt.
      for (const r of regeln) for (const u of [...((r.t || []).includes('Extension') ? [] : (r.pr || [])), ...(r.tp || [])]) if (!u.startsWith(FHIR_BASIS)) schlange.push(u);
      for (const r of regeln) for (const t of r.t || []) if (/^[A-Z]/.test(t)) typenGesamt.add(t);
    }
    // Die gebundenen ValueSets, aufgelöst in der Kette dieses Dokuments (dasselbe ValueSet kann es in zwei Fassungen geben).
    wertemengenAufnehmen(kette, bindungen, wurzel);
    const w = kette[0];
    docs.push({ paket: w.kennung, ig: w.name, version: w.version, ballot: /ballot/.test(w.version), bundle: bundleUrl, wurzeltyp: start.e.sd.type, kette: kette.map((k) => k.kennung) });
  }
  // Ohne Profil: je Typ die Regeln der Kern-StructureDefinition (Snapshot), als Profil unter ihrer Kern-URL im Paket r4.core.
  for (const angabe of ohneProfil) {
    const [paketKennung, rest] = String(angabe).split('=');
    const [url, bundleTyp] = String(rest || '').split('@');
    const pk = _paketLesen(ordner, paketKennung, cache);
    if (!pk) throw new Error('--ohne-profil ' + angabe + ': Paket ' + paketKennung + ' fehlt');
    if (pk.lizenz !== LIZENZ) throw new Error(paketKennung + ' trägt die Lizenz ' + pk.lizenz + ', nicht ' + LIZENZ + ' — Bau abgebrochen');
    const e = pk.sds.get(url);
    if (!e || e.sd.kind !== 'resource') throw new Error('--ohne-profil ' + angabe + ': keine Ressourcen-Definition ' + url + ' in ' + paketKennung);
    pk.benutzt.add(e.datei);
    profile[url + '|' + paketKennung] = { typ: e.sd.type, r: e.sd.snapshot.element.map(_regel).filter(Boolean) };
    docs.push({ paket: paketKennung, ig: pk.name, version: pk.version, ballot: /ballot/.test(pk.version), bundle: url, wurzeltyp: e.sd.type,
      ...(bundleTyp ? { type: bundleTyp } : {}), ohneProfil: true, kette: [paketKennung] });
  }
  // R4-Basis: Pflichtpfade je erreichtem Ressourcentyp (Snapshot min ≥ 1, ohne den Wurzelpfad).
  if (core) {
    for (const typ of [...typenGesamt].sort()) {
      const e = core.sds.get(FHIR_BASIS + typ);
      if (!e || e.sd.kind !== 'resource') continue;
      core.benutzt.add(e.datei);
      basis[typ] = e.sd.snapshot.element.filter((x) => x.min >= 1 && x.path.includes('.') && x.path.split('.').length === 2).map((x) => x.path);
    }
  }
  const benutzt = [...cache.values()].filter((p) => p && p.benutzt.size).sort((a, b) => a.kennung.localeCompare(b.kennung));
  // Zweite Sperre: auch r4.core (Basis-Pflichtpfade) muss CC0 tragen.
  const fremd = benutzt.filter((p) => p.lizenz !== LIZENZ);
  if (fremd.length) throw new Error('Regeln aus Paketen ohne ' + LIZENZ + ': ' + fremd.map((p) => p.kennung + ' (' + p.lizenz + ')').join(', ') + ' — Bau abgebrochen');
  const pakete = benutzt.map((p) => {
    const h = crypto.createHash('sha256'), h5 = crypto.createHash('sha512');
    const quellen = [...p.sds.values()].concat(p.term ? [...p.term.vs.values(), ...p.term.cs.values()] : []);
    for (const f of [...p.benutzt].sort()) { const roh = quellen.find((x) => x.datei === f).roh; for (const x of [h, h5]) { x.update(f + '\n'); x.update(roh); } }
    return { paket: p.kennung, lizenz: p.lizenz, dateien: p.benutzt.size, sha256: h.digest('hex'), sha512: h5.digest('hex') };
  });
  return { ...MODUL_KOPF, ...(kennung ? { kennung } : {}), fhirBasis: FHIR_BASIS, ...(core ? { basisPaket: R4_CORE } : {}), fassung: 1, erzeugtVon: 'tools/ig-regelauszug-bauen.js', texts: TEXTS, pakete, dokumente: docs, profile, basis,
    ...(Object.keys(wertemengen).length ? { wertemengen } : {}) };
}

// Je gebundenem ValueSet, das nicht ins Modul kam: Dokument, ValueSet, Grund (fehlt, nicht-aufzaehlbar, lizenz, leer) und System.
function bindungenErheben(opts) {
  const protokoll = [];
  const modul = bauen({ ...(opts || {}), protokoll });
  const regeln = Object.values(modul.profile).flatMap((p) => p.r.filter((r) => r.b));
  return { modul, nichtAufgenommen: protokoll,
    zahlen: { required: regeln.filter((r) => r.b.staerke === 'required').length, extensible: regeln.filter((r) => r.b.staerke === 'extensible').length,
      wertemengen: Object.keys(modul.wertemengen || {}).length, nichtAufgenommen: protokoll.length } };
}

function _args(argv) {
  const a = { dokumente: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--pakete') a.ordner = argv[++i];
    else if (argv[i] === '--dokument') a.dokumente.push(argv[++i]);
    else if (argv[i] === '--aus') a.aus = argv[++i];
    else if (argv[i] === '--check') a.check = true;
    else if (argv[i] === '--bindungen') a.bindungen = true;
    else if (argv[i] === '--ohne-profil') (a.ohneProfil = a.ohneProfil || []).push(argv[++i]);
    else if (argv[i] === '--kennung') a.kennung = argv[++i];
  }
  return a;
}

if (require.main === module) {
  const a = _args(process.argv.slice(2));
  if (a.bindungen) {
    const e = bindungenErheben(a.ordner ? { ordner: a.ordner, dokumente: a.dokumente } : {});
    console.log(JSON.stringify({ zahlen: e.zahlen, nichtAufgenommen: e.nichtAufgenommen }, null, 1));
    process.exit(0);
  }
  const auszug = bauen(a.ordner ? { ordner: a.ordner, dokumente: a.dokumente, ohneProfil: a.ohneProfil || [], kennung: a.kennung } : {});
  const text = JSON.stringify(auszug) + '\n';
  if (a.check) {
    const ist = a.aus && fs.existsSync(a.aus) ? fs.readFileSync(a.aus, 'utf8') : '';
    if (ist !== text) { console.error('ig-regelauszug: ' + a.aus + ' entspricht nicht dem Bau'); process.exit(1); }
    console.log('ig-regelauszug: ' + a.aus + ' = Bau');
  } else {
    if (a.aus) {
      fs.writeFileSync(a.aus, text);
      console.log('ig-regelauszug: ' + a.aus + ' geschrieben, ' + Buffer.byteLength(text) + ' B, ' + Object.keys(auszug.profile).length + ' Profile');
    }
    if (!a.aus) process.stdout.write(text);
  }
}

module.exports = { bauen, bindungenErheben, FIXTURE_ORDNER, FIXTURE_DOKUMENTE, LIZENZ, MODUL_KOPF, _codesystem };
