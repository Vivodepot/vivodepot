/* Die Lese-App braucht vom Erscheinungsbild allein die PDF-Schriften, den Namen der Rückfallfamilie und die Maße ihres PDFs. Gültig ist es,
   wenn es ein Erscheinungsbild-Modul ist und seine Schriften die Formprüfung des Kerns bestehen; Farben und Layout prüft und nutzt die Lese-App nicht (die volle Prüfung läuft beim
   Backen, tools/lib/produkt-text-erzeugen.js). Fehlt das Modul oder besteht es die Formprüfung nicht, gibt es keine PDF-Schrift:
   dann schreibt das PDF in einer Standardschrift und trägt keine PDF/A-Kennung. */
const ERSCHEINUNGSBILD = (function (m) {
  const ok = !!m && typeof m === 'object' && m.modulTyp === 'erscheinungsbild' && Array.isArray(m.schriften)
    && !_ebSchriftenFormPruefen(m.schriften, ERSCHEINUNGSBILD_REGELN).length;
  return Object.freeze({ gueltig: ok, schriften: ok ? m.schriften : [], pdf: ok ? m.pdf : null });
})(AB_WERK_ERSCHEINUNGSBILD_PRODUKT);
/* Die PDF-Schrift der Lese-App: die Rückfallfamilie des Erscheinungsbilds (`pdf.schrift.rueckfall`, Rückfallstufe 2 des Kerns, deckt die
   Pflichtzeichen); nennt es keine oder trägt es sie nicht, die erste PDF-Schrift; eine beim Registrieren ausgefallene
   Familie zählt nicht (window.__vdPdfSchriftAusfall). null = keine. */
function lesePdfSchrift() {
  const ausfall = typeof window !== 'undefined' ? window.__vdPdfSchriftAusfall : null;
  if (ausfall === true || !ERSCHEINUNGSBILD.gueltig) return null;
  const pdf = ERSCHEINUNGSBILD.schriften.filter((s) => s && s.pdf === true && s.stil === 'normal' && !(ausfall && ausfall[s.familie]));
  const p = ERSCHEINUNGSBILD.pdf, rueckfall = p && p.schrift ? p.schrift.rueckfall : undefined;
  const wahl = pdf.find((s) => s.familie === rueckfall) || pdf[0];
  if (!wahl) return null;
  return { familie: wahl.familie, fett: pdf.some((s) => s.familie === wahl.familie && parseInt(String(s.gewicht), 10) >= 600) };
}
/* ══ PDF/A-BAUSTEIN — erzeugt von tools/build-pdf-schrift-lesen.js aus vivodepot.html (von „PDF/A für jede Ausgabe“ bis
   _pdfArchivfassungInstallieren). Derselbe Baustein wie im Kern, kein zweiter Bau (30.11.2026). ══ */
