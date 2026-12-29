/* F5 — die Fassungs-Nummer der ANWENDUNG, gegen die ein Modul seine Erwartung stellen kann
   (Kette Auftrag 1, Zug 2, 20.08.2026). Ganzzahl, dieselbe Bauart wie `moduleVersion`, und
   bewusst NICHT `BUILD_VERSION`: die ist ein Anzeigename ('v1.0') und nicht vergleichbar.
   Sie wird erhöht, wenn der Kern eine Fähigkeit bekommt, auf die sich ein Modul verlassen
   kann — nicht bei jedem Release.
   WARUM SIE IN DER ERSTEN AUSGELIEFERTEN FASSUNG STEHEN MUSS: Vivodepot erzwingt keine
   Aktualisierung. Eine Anwendung ohne diese Prüfung nimmt für ihre ganze Lebensdauer Module
   an, die sie nicht versteht, und macht still weiter. Nachrüsten ginge nur bei denen, die
   ohnehin aktualisieren — also genau bei denen, die es nicht brauchen. */
const APP_VERSION = 1;
