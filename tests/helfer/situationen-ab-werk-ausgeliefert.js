'use strict';
/* Nur für Proben. Die Situationen-Quelle ab Werk (tests/fixtures/buergermodul-situationen-ab-werk.json) trägt seit dem 29.11.2026 den
   Wortlaut aus Texte sachlich. Ausgeliefert war bis dahin der frühere Wortlaut; eine Datei aus dieser Zeit trägt ihn in ihrer
   Mitschrift, und der Kern erkennt sie über den Fingerabdruck der früheren Fassung. Proben, die ein früheres Produkt bauen, setzen
   darum diese Zeilen zurück: je Paar die Zeile von heute und die ausgelieferte. */
const LABEL_ZEILEN = Object.freeze([
  ["\"titel\": \"Ohne besonderen Anlass\"",
   "\"titel\": \"Einfach so — weil es Zeit wird\""],
  ["\"titel\": \"Persönliche Angaben\"",
   "\"titel\": \"Wer Sie sind\""],
  ["\"titel\": \"Zu regelnde Punkte\"",
   "\"titel\": \"Was geregelt sein sollte\""],
  ["\"titel\": \"Ablageort der Originale\"",
   "\"titel\": \"Wo die Originale liegen\""],
  ["\"label\": \"Zu informierende Personen\"",
   "\"label\": \"Wer ist zu informieren\""],
  ["\"label\": \"Ehevertrag vorhanden\"",
   "\"label\": \"Ehevertrag vorhanden?\""],
  ["\"label\": \"Mitzunehmende Gegenstände\"",
   "\"label\": \"Was mitkommt\""]
]);
const HINWEIS_ZEILE = Object.freeze(["\"hint\": \"Sie führen selbst ein Sub-Depot, das jetzt an eine bevollmächtigte Person gehen soll? Dann gibt es in „Sub-Depots“ zwei Wege mit unterschiedlicher Folge. „Verschlüsselte Datei exportieren“ gibt eine Kopie heraus. Ihr Sub-Depot bleibt bei Ihnen, und Sie können jederzeit erneut exportieren. „Übergabe abgeschlossen, aus der Verwaltung entfernen“ mit der Wahl „Abgeben“ löscht das Sub-Depot bei Ihnen. Das lässt sich nicht rückgängig machen. Sie können es danach nicht wieder aufnehmen.\"",
  "\"hint\": \"Sie führen selbst ein Sub-Depot, das jetzt an eine bevollmächtigte Person gehen soll? Dann gibt es in „Sub-Depots“ zwei Wege mit unterschiedlicher Folge. „Verschlüsselte Datei exportieren“ gibt eine Kopie heraus. Ihr Sub-Depot bleibt bei Ihnen, und Sie können jederzeit erneut exportieren. „Übergabe abgeschlossen — aus meiner Verwaltung entfernen“ mit der Wahl „Ich gebe es ab.“ löscht das Sub-Depot bei Ihnen. Das lässt sich nicht rückgängig machen. Sie können es danach nicht wieder aufnehmen.\""]);
/* Entscheid 02.12.2026: der Arzttermin trägt seine Suchbegriffe (Patientenkurzakte) im Template der Situation; ausgeliefert war er
   ohne. Das Paar fügt einen Schlüssel hinzu, keinen Text, darum steht es nicht in WERTE. */
const SUCHBEGRIFFE_ZEILE = Object.freeze([
  '"suchbegriffe": [\n        "Patientenkurzakte",\n        "Notfalldaten",\n        "Allergien",\n        "patient summary",\n'
    + '        "IPS",\n        "emergency data"\n      ],\n      ',
  ''
]);
const ZEILEN = Object.freeze(LABEL_ZEILEN.concat([HINWEIS_ZEILE]));
const STRUKTUR_ZEILEN = Object.freeze([SUCHBEGRIFFE_ZEILE]);

/* Schreibt die Quelle mit dem ausgelieferten Wortlaut nach <ordner> und gibt den Pfad zurück. Fehlt eine Zeile von heute, ist die
   Quelle weitergegangen, und die Liste muss nachgezogen werden. */
function alsAusgeliefert(quelle, ordner) {
  const fs = require('node:fs');
  const path = require('node:path');
  let text = fs.readFileSync(quelle, 'utf8');
  for (const [heute, frueher] of ZEILEN.concat(STRUKTUR_ZEILEN)) {
    if (text.split(heute).length !== 2) throw new Error('die Situationen-Quelle trägt die Zeile nicht genau einmal: ' + heute.slice(0, 60));
    text = text.replace(heute, frueher);
  }
  fs.mkdirSync(ordner, { recursive: true });
  const ziel = path.join(ordner, path.basename(quelle));
  fs.writeFileSync(ziel, text);
  return ziel;
}
/* Dieselben Paare als Textwerte (früher → heute), für Proben, die einen Schnappschuss der früheren Situationen auf den heutigen
   Wortlaut heben. */
const WERTE = Object.freeze(ZEILEN.map(([heute, frueher]) => [Object.values(JSON.parse('{' + frueher + '}'))[0], Object.values(JSON.parse('{' + heute + '}'))[0]]));
module.exports = { LABEL_ZEILEN, SUCHBEGRIFFE_ZEILE, ZEILEN, WERTE, alsAusgeliefert };
