'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   release-manifest.js — der Platz des Release-Manifests im Produkt, an einer Stelle (19.12.2026)
   ────────────────────────────────────────────────────────────────────────────
   Zwei Seiten rechnen dieselben Bytes: der Auslieferungslauf, der das Produkt baut, die Prüfsumme mit leerem Platz ins
   Rezept schreibt und nach dem Signieren das Manifest einsetzt, und das Gateway, das vor der Auslieferung den Platz
   wieder leert und nachrechnet. Diese Datei ist die eine Quelle dafür. Sie sucht den Platz, leert ihn und liest seinen
   Inhalt, sonst nichts: Sie prüft keine Signatur, kennt keinen Schlüssel, liest keine Datei und hat keine Uhr.

   WAS HIER STEHT
     PLATZ_OEFFNER        der Datenblock im Kern, genau einmal: <script type="application/json" id="vd-release-manifest">
     PLATZ_SCHLIESSER     das nächste </script> nach dem Öffner
     MANIFEST_JWS_TYP     der Kopf-typ des Manifest-JWS
     MANIFEST_TYP         der typ in der Nutzlast des Manifest-JWS
     platzLeeren(text)    der Text mit leerem Platz; wirft, wenn der Öffner nicht genau einmal vorkommt
     platzLesen(text)     der Inhalt des Platzes als { manifestJws, zertifikatJws }, null bei leerem Platz; wirft wie
                          platzLeeren und bei jeder anderen Form (kein JSON, andere Felder, nicht kanonisch, ein „<")

   ABWEISEN STATT BEREINIGEN. Fehlt der Öffner, steht er zweimal da oder fehlt der Schließer, gibt es keinen Text,
   sondern einen Fehler. Der Inhalt wird nie gekürzt oder umgeschrieben.
   ════════════════════════════════════════════════════════════════════════════ */

// ==RELEASE_MANIFEST:BEGIN==
const PLATZ_OEFFNER = '<script type="application/json" id="vd-release-manifest">';
const PLATZ_SCHLIESSER = '</script>';
const MANIFEST_JWS_TYP = 'vivodepot-manifest+jws';
const MANIFEST_TYP = 'vivodepot-release-manifest';
// Ein Wert im Platz ist ein kompaktes JWS (base64url und Punkte); der Inhalt enthält nie „<".
const JWS_FORM = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

class PlatzFehler extends Error {}

function _platzGrenzen(text) {
  if (typeof text !== 'string') throw new PlatzFehler('Release-Manifest-Platz: kein Text.');
  const a = text.indexOf(PLATZ_OEFFNER);
  if (a < 0) throw new PlatzFehler('Release-Manifest-Platz: Öffner fehlt.');
  if (text.indexOf(PLATZ_OEFFNER, a + 1) >= 0) throw new PlatzFehler('Release-Manifest-Platz: Öffner steht mehr als einmal da.');
  const anfang = a + PLATZ_OEFFNER.length;
  const ende = text.indexOf(PLATZ_SCHLIESSER, anfang);
  if (ende < 0) throw new PlatzFehler('Release-Manifest-Platz: Schließer fehlt.');
  return { anfang, ende };
}

function platzLeeren(text) {
  const { anfang, ende } = _platzGrenzen(text);
  return text.slice(0, anfang) + '' + text.slice(ende);
}

function platzLesen(text) {
  const { anfang, ende } = _platzGrenzen(text);
  const inhalt = text.slice(anfang, ende);
  if (inhalt === '') return null;
  if (inhalt.includes('<')) throw new PlatzFehler('Release-Manifest-Platz: unerlaubtes Zeichen im Inhalt.');
  let o;
  try { o = JSON.parse(inhalt); } catch (_) { throw new PlatzFehler('Release-Manifest-Platz: kein JSON.'); }
  if (!o || typeof o !== 'object' || Array.isArray(o) || Object.keys(o).sort().join(',') !== 'manifestJws,zertifikatJws'
    || !JWS_FORM.test(String(o.manifestJws)) || !JWS_FORM.test(String(o.zertifikatJws))
    || inhalt !== JSON.stringify({ manifestJws: o.manifestJws, zertifikatJws: o.zertifikatJws })) {
    throw new PlatzFehler('Release-Manifest-Platz: nicht die Form {manifestJws, zertifikatJws}.');
  }
  return { manifestJws: o.manifestJws, zertifikatJws: o.zertifikatJws };
}
// ==RELEASE_MANIFEST:END==

module.exports = { PLATZ_OEFFNER, PLATZ_SCHLIESSER, MANIFEST_JWS_TYP, MANIFEST_TYP, PlatzFehler, platzLeeren, platzLesen };
