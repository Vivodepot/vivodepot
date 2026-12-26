#!/usr/bin/env node
'use strict';
/* ═════════════════════════════════════════════════════════════════
   link-ziele-quelle-pruefen.js — jedes Link- und QR-Ziel auf einem eigenen Host hat eine Quelle im Repo
   (Befund QR-ABHOLSEITE-ANFRAGE-FEHLT, 16.11.2026)
   ─────────────────────────────────────────────────────────────────
   Das Studio zeigte Stellen eine Abholseite an, die live nicht antwortete und im Repo keine Quelle hatte. Die Klasse: eine
   Adresse in der Anwendung, hinter der keine versionierte Seite steht. Die Regel:

     Eine Adresse unter share.vivodepot.de oder pod.vivodepot.de verweist auf eine Datei unter share/ bzw. pod/ im Repo
     (Pfad `/` heißt index.html), oder sie steht in der Positivliste. Jede andere Adresse unter vivodepot.de oder vivodepot.org steht in der Positivliste
     tools/link-ziele-quelle-grundlinie.json — mit Grund, warum ihre Quelle nicht in diesem Repo liegt. Die Liste darf nur
     sinken (tests/link-ziele-quelle-pruefen.test.js). Kennungen in Adressform (Schema-`$id`, Nachweis-Kontext) sind keine Ziele.

   Aufruf:  node tools/link-ziele-quelle-pruefen.js [--datei <pfad>]…   (ohne --datei: alle Fassungen, s. fassungen)
   Exit 0 ohne Fund, 1 mit Fund.
   ═════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const GRUNDLINIE_PFAD = path.join(__dirname, 'link-ziele-quelle-grundlinie.json');

/* Was die Anwendung zeigt, steht im Kern und in den Modulen, aus denen ihre Rezepte sie bauen (23.12.2026): der Kern allein nennt keine
   Adresse mehr. Gemessen wird darum je Produkt der Kern samt allen Modulen des Rezepts und das gefertigte Studio. */
function fassungen(repo = REPO) {
  const VP = require('./lib/vier-produkte.js');
  const kern = fs.readFileSync(path.join(repo, 'vivodepot.html'), 'utf8');
  return VP.PRODUKTE.map((p) => ({ datei: p.slug, text: [kern].concat(VP.modulDateienFuer(p).map((m) => fs.readFileSync(m, 'utf8'))).join('\n') }))
    .concat([{ datei: 'vivodepot-studio.html', text: require('./lib/studio-fertigen.js').studioGefertigtLesen(path.join(repo, 'vivodepot-studio.html')) }]);
}

// Hosts, deren Seiten dieses Repo als Quelle trägt: Host → Verzeichnis.
const HOSTS_MIT_QUELLE = Object.freeze({ 'share.vivodepot.de': 'share', 'pod.vivodepot.de': 'pod' });
// Einzelne Adressen, deren Quelle eine Datei dieses Repos ist, obwohl der Host sonst keine trägt (beim Ausliefern des Registers wird sie dort abgelegt).
const QUELLE_JE_ADRESSE = Object.freeze({ 'register.vivodepot.de/lesen/': 'vivodepot-lesen.html' });
// Kennungen in Adressform, nie aufgerufen (wie in tools/marken-adressen-pruefen.js).
const KENNUNGEN = Object.freeze(['vivodepot.de/schemas/', 'vivodepot.de/credentials/']);

const ADRESSE = /https?:\/\/((?:[a-z0-9-]+\.)*vivodepot\.(?:de|org))(\/[^\s"'`<>)\\?#]*)?[^\s"'`<>)\\]*/gi;

function grundlinieLesen(pfad = GRUNDLINIE_PFAD) { return JSON.parse(fs.readFileSync(pfad, 'utf8')); }

// Alle Ziele eines Textes als normalisierte Form `host/pfad` (ohne Schema, Abfrage, Gatter), in Reihenfolge, ohne Dopplung.
function ziele(text) {
  const aus = [];
  for (const m of String(text).matchAll(ADRESSE)) {
    const z = m[1].toLowerCase() + (m[2] || '/');
    if (KENNUNGEN.some((k) => z.startsWith(k))) continue;
    if (!aus.includes(z)) aus.push(z);
  }
  return aus;
}

function quelleVon(ziel, repo = REPO) {
  if (Object.hasOwn(QUELLE_JE_ADRESSE, ziel)) return fs.existsSync(path.join(repo, QUELLE_JE_ADRESSE[ziel])) ? QUELLE_JE_ADRESSE[ziel] : null;
  const i = ziel.indexOf('/');
  const host = ziel.slice(0, i);
  const verz = HOSTS_MIT_QUELLE[host];
  if (!verz) return null;
  const rest = ziel.slice(i + 1);
  const datei = path.posix.join(verz, rest === '' || rest.endsWith('/') ? rest + 'index.html' : rest);
  return fs.existsSync(path.join(repo, datei)) ? datei : null;
}

// Befunde zu einem Text: [{ ziel, grund }]. `positivliste`: Array von { adresse, grund }.
function pruefeText(text, positivliste, repo = REPO) {
  const befunde = [];
  const erlaubt = new Set((positivliste || []).map((e) => e.adresse));
  for (const z of ziele(text)) {
    const host = z.slice(0, z.indexOf('/'));
    if (erlaubt.has(z) || quelleVon(z, repo)) continue;
    if (HOSTS_MIT_QUELLE[host]) {
      befunde.push({ ziel: z, grund: 'keine Datei unter ' + HOSTS_MIT_QUELLE[host] + '/ im Repo' });
    } else {
      befunde.push({ ziel: z, grund: 'weder Quelle im Repo noch in der Positivliste' });
    }
  }
  return befunde;
}

// Positivliste-Einträge, die in keiner der Dateien mehr vorkommen (Grundlinie nachziehen: sie darf nur sinken).
function veralteteEintraege(texte, positivliste) {
  const alle = new Set();
  for (const t of texte) for (const z of ziele(t)) alle.add(z);
  return (positivliste || []).filter((e) => !alle.has(e.adresse)).map((e) => e.adresse);
}

// Ohne Dateiliste: alle Fassungen.
function pruefen(dateien = null, opt = {}) {
  const repo = opt.repo || REPO;
  const gl = opt.grundlinie || grundlinieLesen();
  const befunde = [];
  const texte = dateien ? dateien.map((d) => ({ datei: d, text: fs.readFileSync(path.isAbsolute(d) ? d : path.join(repo, d), 'utf8') })) : fassungen(repo);
  for (const { datei, text } of texte) for (const b of pruefeText(text, gl.ohneQuelle, repo)) befunde.push(Object.assign({ datei }, b));
  return befunde;
}

if (require.main === module) {
  const arg = process.argv.slice(2);
  const dateien = [];
  for (let i = 0; i < arg.length; i++) if (arg[i] === '--datei' && arg[i + 1]) dateien.push(arg[++i]);
  const b = pruefen(dateien.length ? dateien : null);
  for (const f of b) console.error(f.datei + ': ' + f.ziel + ' — ' + f.grund);
  if (b.length) { console.error(b.length + ' Ziel(e) ohne Quelle'); process.exit(1); }
  console.log('OK: jedes Link-Ziel auf eigenem Host hat eine Quelle oder steht in der Positivliste');
}

module.exports = { ziele, quelleVon, pruefeText, pruefen, veralteteEintraege, grundlinieLesen, GRUNDLINIE_PFAD, fassungen, HOSTS_MIT_QUELLE };
