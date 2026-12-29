/* Die Adressen der Marke stehen nicht im Kern (13.12.2026, Kern ohne Inhalte): das Marken-Modul bringt sie (`aktualisierungen`,
   `adressen`, s. MARKEN_ADRESS_NAMEN), der Kern liest sie über _markeAktualisierungen und _markeAdresse. Ohne Adresse fehlt
   der Weg. NICHT dort stehen die Adressen des Herkunftsorts (HERKUNFT_LINK, DATENSCHUTZ_LINK): sie zeigen immer
   auf die Urheberin (tools/herkunftsort-register.json, unersetzbar). Gehalten von tools/marken-adressen-pruefen.js. */
// „White Label bis ins PDF" (10.09.2026) — NICHT überschreibbar, anders als
// die Aktualisierungs-Adresse der Marke: der Herkunftsort (Einstellungen → Recht) muss auf
// Vivodepots EIGENEN Bezugsort zeigen, unabhängig davon, welchen Bezugs-Link ein White-Label-
// Produkt für seine eigenen Aktualisierungen einträgt — sonst zeigte der Lizenz-/Impressumslink
// eines weißgelabelten Produkts auf den Partner statt auf die tatsächliche Quelle des Codes.
// Ziel ist das Impressum selbst, nicht die Startseite (31.10.2026, § 5 Abs. 1 DDG „unmittelbar erreichbar“). Beide Adressen
// setzt der Bau aus dem Modul der Urheberin ein (tools/marken/vivodepot-app-angaben-modul.json), auch unter fremder Marke; ohne Angabe zeigt
// die App keinen Link.
// Das öffentliche Quellcode-Repo (24.09.2026, Nachtrag zu U2-ADR-260): seit der Veröffentlichung erreichbar — die Fußzeile verlinkt
// es wieder, statt „auf Anfrage" zu sagen. Gehalten von tests/quellcode-aussage-oeffentlich.test.js.
// Die Adresse nennt dasselbe Modul der Urheberin (Feld sourceCode, s. HERKUNFTSORT_ADRESSEN); ohne sie steht die Aussage ohne Link.

/* HERKUNFTSORT-ADRESSEN:BEGIN — Impressum und Datenschutzerklärung der Urheberin, vom Bau aus dem Modul appAngaben eingesetzt (Felder impressum, datenschutz). Leer: kein Link. */
const HERKUNFTSORT_ADRESSEN = null;
/* HERKUNFTSORT-ADRESSEN:END */
/* WORTMARKE:BEGIN — die Wortmarke in ihren ein oder zwei Stücken, vom Bau aus dem Markenteil der App-Angaben eingesetzt (Feld wortmarke). */
const WORTMARKE = null;
/* WORTMARKE:END */
// Beide Klassenpaare der Gestaltung: ohne Endung für die Kopfzeile, '-d' für die großen Flächen. Ohne Angabe steht der Name der Marke.
function _wortmarkeHTML(endung) {
  if (!WORTMARKE) return escapeHTML(_markeName());
  return WORTMARKE.map((stueck, i) => '<span class="' + escapeAttr((i ? 'lw-depot' : 'lw-vivo') + endung) + '">' + escapeHTML(stueck) + '</span>').join('');
}
const HERKUNFT_LINK = HERKUNFTSORT_ADRESSEN ? HERKUNFTSORT_ADRESSEN.impressum : '';
const QUELLCODE_LINK = HERKUNFTSORT_ADRESSEN ? HERKUNFTSORT_ADRESSEN.sourceCode || '' : '';
/* HERKUNFTSORT-ANGABEN:BEGIN — DAUERHAFT; der Bau setzt die Angaben aus tools/herkunftsort-angaben.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. sha256-19a14076f15a0dda0c501a5575fe03bbb696ea68a337786ee23550fb5854767f */
/* Die Angaben, die am Herkunftsort UNERSETZBAR sind (Spezifikation 34.7): der Name der Urheberin und die Lizenzkennung. `schluessel` = die Textsatz-Schlüssel
   des Herkunftsorts und die Platzhalter, die ihr Text tragen MUSS; `{urheberin}` und `{lizenz}` lösen aus DIESER Konstante auf, nie aus dem Branding; `{marke}`
   ist in diesen Schlüsseln nicht zulässig. Kein Schnitt nimmt die Region mit. Probe tests/herkunftsort-angaben-gleich.test.js. */
const HERKUNFTSORT_ANGABEN = null;
