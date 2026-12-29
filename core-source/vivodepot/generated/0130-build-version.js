
/* ── Build-Konstanten ─────────────────────────────────────────────────────────
   KEIN EINGEBETTETER SELBST-HASH (Befund BUILD-SHA256-LEERVERSPRECHEN, 10.10.2026): eine Datei kann ihren eigenen
   SHA-256 nicht tragen — der eingetragene Wert veränderte die Datei und damit den Hash. Die frühere Konstante
   dafür war darum immer leer, und die Einstellungen versprachen einen Wert, den es nie gab. Die Prüfsumme jedes
   ausgelieferten Produkts steht außerhalb der Datei: je Fassung in SECURITY.md (Abschnitt „Fingerabdruck je Fassung“,
   erzeugt aus dem Register der ausgelieferten Fassungen). Die Einstellungen nennen diesen Ort (strings:fussPruefsummeOrt).
   Probe: tests/kein-selbst-hash-versprechen.test.js. */
/* Der öffentliche Name der Fassung, EINE Quelle (25.09.2026, Entscheidung: öffentlich „v1.0“): Titel, Fußzeile,
   Einstellungen, PDF-Herkunft und Export leiten sich hieraus ab; tests/versionsname-eine-quelle.test.js hält, dass
   keine Anzeige ihn fest verdrahtet. Die interne Fassungszählung bleibt SCHALEN_STAND. */
const BUILD_VERSION = 'v1.0';
