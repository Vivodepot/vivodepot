'use strict';
/* ════════════════════════════════════════════════════════════════════════
   D43 / U2-ADR-015 — Etappe 6: Content-Security-Policy (vor Service Worker)
   ────────────────────────────────────────────────────────────────────────
   Maschinell prüfbar (Datei-Inspektion): die CSP ist im Kern vorhanden und
   konsistent mit der Lese-App-Vorlage; sie lässt SW-Scope + Manifest zu, hält
   aber connect-src für Inhalte geschlossen (kein Netz-Pfad für Depots/Schlüssel).
   Browser-Verifikation (kein Inline-Bruch, App bootet, Schriften/Icons rendern,
   Sichern/Export laufen) ist ein Geräte-Schritt → siehe Morgen-Bericht.

   NACHTRAG (18.09.2026, „zweite Engine"): `frame-ancestors` gilt per Spezifikation ausschließlich als
   echter HTTP-Header; ein `<meta http-equiv="Content-Security-Policy">` ignoriert die Direktive (Browser melden das
   auf der Konsole). Der Vermerk ließ den Wert stehen, „falls künftig ein Header-setzender Weg dazukommt“.

   NACHTRAG (14.12.2026): Dieser Weg ist da. Das Gateway setzt auf jede Produkt-Antwort selbst
   `X-Frame-Options: DENY` und `Content-Security-Policy: frame-ancestors 'none'`; lokal (file://) und gehostet
   trägt den Schutz der Block „rahmen-schutz“ (tests/mit-modul/rahmen-schutz-ohne-header.test.js). Der Wert in der Meta-CSP wirkte
   auf keinem Weg und erzeugte den einzigen Konsolenfehler (Lighthouse „errors-in-console“). Er steht darum in Kern und
   Lese-App nicht mehr; die Proben unten halten fest, dass er nicht zurückkommt.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
function cspAus(datei) {
  const html = fs.readFileSync(path.join(REPO, datei), 'utf8');
  // Der CSP-Wert enthält einfache Anführungszeichen ('none' …) → nur am
  // doppelten Begrenzer schneiden. Meta darf über zwei Zeilen gehen.
  const m = html.match(/http-equiv="Content-Security-Policy"\s*content="([^"]+)"/i);
  return m ? m[1] : null;
}

test('[D43-E6] Kern trägt eine Content-Security-Policy', () => {
  const csp = cspAus('vivodepot.html');
  assert.ok(csp, 'CSP-Meta im Kern vorhanden');
});

test('[D43-E6] CSP-Kern: Inhalte-Netzpfad geschlossen, Marken-Härtung gesetzt', () => {
  const csp = cspAus('vivodepot.html');
  assert.match(csp, /default-src 'none'/, 'default-src none');
  assert.match(csp, /connect-src 'none'/, 'KEIN Netz-Pfad für Inhalte/Depots/Schlüssel (ADR-066)');
  // U2-ADR-470 (17.10.2026): Inline-Skripte nur noch per sha256, nicht mehr per 'unsafe-inline' (Exploit-Probe
  // tests/konformitaet/csp-exploit.mjs; den genauen Abgleich Hash ↔ Block hält tests/csp-hashes-vertrauensregel.test.js).
  assert.doesNotMatch(csp, /script-src [^;]*'unsafe-inline'/, 'kein unsafe-inline in script-src');
  assert.match(csp, /script-src [^;]*'sha256-/, 'inline-Skripte per Hash erlaubt (Single-File)');
  assert.match(csp, /style-src [^;]*'unsafe-inline'/, 'inline-Styles erlaubt');
  assert.match(csp, /font-src [^;]*data:/, 'eingebettete data:-Schriften erlaubt');
  assert.match(csp, /img-src [^;]*data:/, 'eingebettete data:-Bilder erlaubt');
  assert.match(csp, /base-uri 'none'/, 'keine base-uri-Übernahme');
  assert.equal(/'unsafe-eval'/.test(csp), false, 'KEIN unsafe-eval (im Kern nicht nötig)');
});

test('[D43-E6·Nachtrag 14.12.2026] frame-ancestors steht in keiner Meta-CSP von Kern und Lese-App', () => {
  /* In einer <meta>-CSP ignoriert der Browser die Direktive und meldet einen Konsolenfehler. Den Rahmen-Schutz tragen
     der Block „rahmen-schutz“ (ohne Kopf) und das Gateway (als HTTP-Kopf), s. Kopf-Kommentar. */
  for (const datei of ['vivodepot.html', 'vivodepot-lesen.html']) {
    assert.doesNotMatch(cspAus(datei), /frame-ancestors/, datei + ': frame-ancestors gehört in den HTTP-Kopf, nicht in die Meta-CSP');
  }
});

test('[D43-E6] CSP lässt Service-Worker-Scope + Manifest zu (für Etappe 7/8)', () => {
  const csp = cspAus('vivodepot.html');
  assert.match(csp, /worker-src 'self'/, 'Service Worker (self) erlaubt');
  assert.match(csp, /script-src 'self'/, 'SW-Registrierung (self) erlaubt');
  assert.match(csp, /manifest-src [^;]*'self'/, 'Manifest (self) — separate Datei möglich');
  assert.match(csp, /manifest-src [^;]*data:/, 'Manifest (data:) — Inline-Variante möglich');
});

test('[D43-E6] CSP konsistent mit der Lese-App-Vorlage (gemeinsame Härtungs-Linie)', () => {
  const kern = cspAus('vivodepot.html');
  const lesen = cspAus('vivodepot-lesen.html');
  assert.ok(lesen, 'Lese-App-CSP als Vorlage vorhanden');
  for (const direktive of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "base-uri 'none'"]) {
    assert.match(kern, new RegExp(direktive.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')), 'Kern teilt: ' + direktive);
    assert.match(lesen, new RegExp(direktive.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')), 'Lese-App teilt: ' + direktive);
  }
});
