
/* U2-ADR-296 (05.09.2026) — "Rand, nicht Fläche" (U2-ADR-236) auf einen dritten Fall
   angewendet: Vivodepot Pro als angedocktes Modul neben Sub-Depots. Das Kriterium ist NICHT
   "hat eine Herkunft", sondern Fremdheit — "der Schrank ist der eigene, die Akte darin gehört
   jemand anderem" (U2-ADR-236 §2). Heute (05.09.2026, vor "VD Privat" als eigenem Modul) trägt
   noch KEIN Bereich eine herkunft, die mit dem Gerüst selbst übereinstimmt — jede vorhandene
   herkunft ist darum fremd. Sobald die dreizehn eingebauten Sektoren selbst über ein
   Vivodepot-eigenes Modul andocken (VD Privat), muss diese Funktion die herkunft GEGEN die
   aktuell aktive Branding-Herkunft prüfen, nicht nur auf Anwesenheit — sonst rahmte Vivodepots
   eigene Marke plötzlich jeden Bereich ein, genau der "Rahmen um alles", den U2-ADR-236
   ausschließt. Absichtlich als eigene, benannte Funktion (nicht inline in renderSektor), damit
   dieser Tag klar an EINER Stelle steht, wenn er fällig wird. */
function _bereichFremdeMarkeHerkunft(sektorId) {
  /* DER TAG IST FÄLLIG (Stufe 2, 09.09.2026) — und er ist eingetreten wie oben beschrieben,
     nur über die Ab-Werk-Saat statt über ein angedocktes „VD Privat".

     GEMESSEN, bevor es gebaut wurde: nach dem Umzug von `wohnen` rahmte die
     Render-Charakterisierung den Bereich ein —

         war : <div class="content-narrow" data-sektor-id="wohnen">
         ist : <div class="content-narrow marke-fremd" data-sektor-id="wohnen">

     Die Bürgerin hätte ihren eigenen eingebauten Bereich mit einem Fremdanbieter-Rand
     gesehen. Genau der „Rahmen um alles", den U2-ADR-236 ausschliesst.

     DAS KRITERIUM IST FREMDHEIT, NICHT ANWESENHEIT. Ein Bereich aus `BEREICH_IDS_EINGEBAUT`
     ist NIE fremd — er gehört zu diesem Produkt, gleich über welchen Weg er hereinkommt
     (Bündel oder Ab-Werk-Saat). Das ist dieselbe Unterscheidung wie beim
     Verwaisungs-Schnappschuss, der am selben Tag aus demselben Grund nachgezogen wurde.

     WARUM NICHT EINFACH „herkunft === 'ab-werk' ist nie fremd": zu grob. Die Saat vergibt
     `'ab-werk'` auch an Einträge aus der MITSCHRIFT, und die stammen aus einer fremden Datei
     — sie sollen ihren Rand behalten. Die eingebaute Menge ist die Grenze, die genau den
     richtigen Fall trifft. */
  if (BEREICH_IDS_EINGEBAUT.includes(sektorId)) return null;
  /* PRO-AB-WERK-ALS-FREMD-GERAHMT (07.10.2026): auch ein Bereich, den das PRODUKT selbst ab Werk mitbringt (Pro-Bereiche,
     Berufsmodule), ist nicht fremd — gemessen an der Quelle (_BEREICH_AB_WERK_DES_PRODUKTS), nie an Kennung oder Herkunftsfeld.
     Probe: tests/marke-fremd-rand-sektor.test.js. */
  if (_BEREICH_AB_WERK_DES_PRODUKTS[sektorId]) return null;
  return _BEREICHS_MODUL_HERKUNFT[sektorId] || null;
}
