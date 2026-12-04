#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════
   ig-regelauszug-bauen — Regelauszug für die Strukturprüfung im Kern (Nachtrag U2-ADR-045, 02.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Liest FHIR-Pakete (Ordner im Aufbau des FHIR-Paket-Caches: <name>#<fassung>/package/…) und zieht je Dokument-IG die
   Regeln heraus, die der Kern offline prüfen kann: Kardinalität, fixed/pattern, Slicing (Diskriminator value/pattern/type/
   profile), Typ- und Zielprofile. Nicht übernommen: Terminologie-Bindungen, FHIRPath-Constraints, Erweiterungs-Inhalte.
   Die Aussage im Kern reicht genau so weit (Chip „Struktur geprüft“, ohne Terminologie).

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

   Aufruf:
     node tools/ig-regelauszug-bauen.js                         → gegen tests/fixtures/ig-regelauszug/ (Probe, Ausgabe stdout)
     node tools/ig-regelauszug-bauen.js --pakete <ordner> --dokument <paket#fassung>=<bundle-url> [--dokument …] --aus <datei>
     … --check --aus <datei>                                     → Exit 1, wenn die Datei nicht dem Bau entspricht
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
  const p = { kennung, name: meta.name, version: meta.version, lizenz: meta.license, deps: meta.dependencies || {}, sds, benutzt: new Set() };
  cache.set(kennung, p);
  return p;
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
  const traegt = Object.keys(r).length > 1 || /:[^.]+$/.test(r.i);
  return traegt ? r : null;
}

function bauen({ ordner = FIXTURE_ORDNER, dokumente = FIXTURE_DOKUMENTE } = {}) {
  const cache = new Map();
  const profile = {}, basis = {}, docs = [];
  const core = _paketLesen(ordner, R4_CORE, cache);
  const typenGesamt = new Set();
  for (const d of dokumente) {
    const [wurzel, bundleUrl] = d.split('=');
    const kette = _kette(ordner, wurzel, cache);
    if (!kette.length) throw new Error('Paket fehlt: ' + wurzel);
    const start = _finde(kette, bundleUrl);
    if (!start) throw new Error(wurzel + ': Bundle-Profil fehlt: ' + bundleUrl);
    const schlange = [bundleUrl], gesehen = new Set();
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
      if (sd.kind === 'resource') typenGesamt.add(sd.type);
      if (basisUrl) schlange.push(basisUrl);
      // Erweiterungen: die URL bleibt in der Regel (Zuordnung der Scheibe), ihr Inhalt wird nicht geprüft und nicht verfolgt.
      for (const r of regeln) for (const u of [...((r.t || []).includes('Extension') ? [] : (r.pr || [])), ...(r.tp || [])]) if (!u.startsWith(FHIR_BASIS)) schlange.push(u);
      for (const r of regeln) for (const t of r.t || []) if (/^[A-Z]/.test(t)) typenGesamt.add(t);
    }
    const w = kette[0];
    docs.push({ paket: w.kennung, ig: w.name, version: w.version, ballot: /ballot/.test(w.version), bundle: bundleUrl, wurzeltyp: start.e.sd.type, kette: kette.map((k) => k.kennung) });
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
    for (const f of [...p.benutzt].sort()) { const roh = [...p.sds.values()].find((x) => x.datei === f).roh; for (const x of [h, h5]) { x.update(f + '\n'); x.update(roh); } }
    return { paket: p.kennung, lizenz: p.lizenz, dateien: p.benutzt.size, sha256: h.digest('hex'), sha512: h5.digest('hex') };
  });
  return { ...MODUL_KOPF, fhirBasis: FHIR_BASIS, ...(core ? { basisPaket: R4_CORE } : {}), fassung: 1, erzeugtVon: 'tools/ig-regelauszug-bauen.js', pakete, dokumente: docs, profile, basis };
}

function _args(argv) {
  const a = { dokumente: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--pakete') a.ordner = argv[++i];
    else if (argv[i] === '--dokument') a.dokumente.push(argv[++i]);
    else if (argv[i] === '--aus') a.aus = argv[++i];
    else if (argv[i] === '--check') a.check = true;
  }
  return a;
}

if (require.main === module) {
  const a = _args(process.argv.slice(2));
  const auszug = bauen(a.ordner ? { ordner: a.ordner, dokumente: a.dokumente } : {});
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

module.exports = { bauen, FIXTURE_ORDNER, FIXTURE_DOKUMENTE, LIZENZ, MODUL_KOPF };
