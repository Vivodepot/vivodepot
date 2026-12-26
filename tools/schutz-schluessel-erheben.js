#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   schutz-schluessel-erheben — welche Texte setzt allein die Anwendung selbst
   ────────────────────────────────────────────────────────────────────────────
   DER ZWECK (03.10.2026): der amtliche Wortlaut der Vorsorge-Dokumente und beide Haftungshinweise nach
   U2-ADR-025 kommen nur aus der Anwendung selbst (ab Werk oder intern signiert). Vorher galt das nur für die
   Zusicherungen nach U2-ADR-331 (tools/zusicherungs-schluessel-erheben.js).

   WAS GESCHÜTZT IST (Entscheidung der Gegenlesung, 03.10.2026): jeder Ab-Werk-Text, der in
   ein Dokument zum Unterschreiben eingeht, dazu die Haftung und die
   Zusicherungen. „amtlich“ ist nur eine Teilmenge davon — auch die
   KI-Verfügung ist eigener Text (U2-ADR-396) und wird trotzdem unterschrieben.

   ABGELEITET, NICHT VON HAND, und NICHT aus OFFEN_JURISTISCH: das ist ein
   Rückstands-Register (was auf Englisch noch das deutsche Original zeigt), kein
   Register des amtlichen Wortlauts — 37 amtliche Stellen haben es mit U2-ADR-343
   verlassen und blieben amtlich. Die Menge kommt aus zwei Ankern:
     1 der Namensraum `dok:` im deutschen Ab-Werk-Textsatz — jede Kennung darin
       gehört zum Wortlaut eines Ab-Werk-Dokuments
     2 die Korpora, die der Kern als Schrittsatz eines Dokuments anwendet
       (`_textsatzAufSchrittsatzAnwenden(<KORPUS>, '<wurzel>', …)`) — die Wurzel
       wird aus dem Kern gelesen, nicht hier genannt
   dazu NAMENTLICH die Haftungssätze und die Texte der Wahl selbst (auch
   diese Meldungen setzt nur die Anwendung). Jeder Name muss im Textsatz
   stehen, sonst bricht die Erhebung ab, statt eine Sperre festzuschreiben, die
   nichts hält. Die Zusicherungen bleiben in ihrer eigenen Region; der Kern fragt
   beide ab (`_istSchutzKennung`).

   EIN MODUL, DAS SICH SELBST `herkunft:'amtlich'` GIBT, ERWEITERT DIESE MENGE
   NICHT: sie ist eine Bauzeit-Region, kein Laufzeit-Modul liest oder schreibt sie.

   ZWEITER TRÄGER: die Lese-App (Region SCHUTZ-SCHLUESSEL-LESEN, dieselbe Menge). Sie zeigt einem Empfänger
   dieselben Dokumente; ein Modul aus der Datei darf dort so wenig einen geschützten Text setzen wie im Kern.
   --check und --schreiben behandeln beide Träger; weicht einer ab, ist die Erhebung rot.

   Aufruf:
     node tools/schutz-schluessel-erheben.js [--datei <kern>] [--lese <lese-app>] [--textsatz <de-modul>] [--json|--check|--schreiben]
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const TEXTSATZ_DE = path.join(REPO, 'tools', 'textsatz-de-modul.json');
const LESE = path.join(REPO, 'vivodepot-lesen.html');

const BEGIN = '/* SCHUTZ-SCHLUESSEL-KERN:BEGIN — generierter Bereich (tools/schutz-schluessel-erheben.js) */';
const ENDE = '/* SCHUTZ-SCHLUESSEL-KERN:END */';
const BEGIN_LESE = '/* SCHUTZ-SCHLUESSEL-LESEN:BEGIN — generierter Bereich (tools/schutz-schluessel-erheben.js) */';
const ENDE_LESE = '/* SCHUTZ-SCHLUESSEL-LESEN:END */';
/* Je Träger: Grenzen der Region, Name der Konstanten, Anker für das erste Einsetzen. */
const TRAEGER = Object.freeze({
  kern: Object.freeze({ begin: BEGIN, ende: ENDE, konstante: 'SCHUTZ_SCHLUESSEL_KERN', anker: '/* ZUSICHERUNGS-SCHLUESSEL-KERN:END */' }),
  lese: Object.freeze({ begin: BEGIN_LESE, ende: ENDE_LESE, konstante: 'SCHUTZ_SCHLUESSEL_LESEN', anker: '/* ZUSICHERUNGS-SCHLUESSEL:END */' }),
});

const DOKUMENT_NAMENSRAUM = 'dok:';

/* Namentlich: die beiden Haftungssätze (U2-ADR-025), die Texte der Wahl beim Öffnen und beim Hinzufügen (E3), der Vermerk über ersetzte
   Ab-Werk-Fassungen (E4), die Warnung der Klartext-Bindung (U2-ADR-156-Nachtrag, 05.10.2026) — ein Modul darf nicht überschreiben,
   was eine veränderte Datei meldet —, und der Hinweis „kein PDF ohne geprüfte Schrift“ (Rückfallstufe 3 der PDF-Schrift, U2-ADR-473 W4) sowie die Sprachangabe eines Rückfalls — ein Modul darf nicht verbergen, dass ein Satz in einer
   anderen Sprache steht (HAFTUNG-SPRACHGRENZE F3, 06.10.2026). */
const NAMENTLICH = Object.freeze([
  'strings:fussHaftung.text',
  'strings:ueberHaftungSaetze.text',   // die Satzform am Kopf der Seite „Über und Hinweise“ (U2-ADR-025, Nachtrag 01.11.2026)
  'strings:dokFussHaftung.text',
  'strings:datenFussHaftung.text',   // der Satz der Datenausgaben ohne „Entwurf“ (U2-ADR-025, Nachtrag 14.11.2026)
  'strings:rueckfallSprachangabe.text',   // die Sprachangabe eines Rückfalls (HAFTUNG-SPRACHGRENZE F3, 06.10.2026)
  'strings:erweiterungWahlTitel.text',
  'strings:erweiterungWahlText.text',
  'strings:erweiterungWahlSchutz.text',
  'strings:erweiterungWahlZeile.text',
  'strings:erweiterungWahlOk.text',
  'strings:erweiterungWahlOhne.text',
  'strings:erweiterungNichtVerwendetVermerk.text',
  'strings:erweiterungVerwendenKnopf.text',
  'strings:erweiterungTeilweiseErsetzt.text',
  'strings:modulWirkungTextsatz.text',
  'strings:modulWirkungStellensatz.text',
  'strings:modulWirkungRechtsraum.text',
  'strings:modulWirkungInstitutionsArt.text',
  'strings:modulWirkungBlattformat.text',
  'strings:modulWirkungBedingungskatalog.text',
  'strings:modulWirkungFormat.text',
  'strings:modulWirkungBereich.text',
  'strings:modulWirkungSituation.text',
  'strings:modulWirkungWizard.text',
  'strings:modulWirkungEreignisAchse.text',
  'strings:modulWirkungAngehoerigenVorlage.text',
  'strings:modulWirkungBranding.text',
  'strings:modulWirkungLogikModul.text',
  'strings:modulWirkungErscheinung.text',
  'strings:modulWirkungGegenstelle.text',   // Austausch-Brücke (U2-ADR-512 Nachtrag)
  'strings:modulWirkungLokalesModell.text',   // KI-Andockpunkt (U2-ADR-516)   // was eine Erweiterung ändert, Teil der Wahl (VD-SEC-009 S5, 16.10.2026)
  // Befund LESE-APP-MODULE-OHNE-WAHL (17.10.2026): die Zeile über nicht angewandte Module, die Kennzeichnung eines neutral gezeigten
  // Bereichs und die Namen der Modularten — ein Modul darf nicht verbergen oder umbenennen, was nicht angewandt wird.
  'strings:moduleNichtAngewandtZeile.text',
  'strings:bereichNichtAngewandtText.text',
  'strings:feldNichtAngewandtMarke.text',
  'strings:modulArtTextsatz.text',
  'strings:modulArtStellensatz.text',
  'strings:modulArtRechtsraum.text',
  'strings:modulArtInstitutionsArt.text',
  'strings:modulArtBlattformat.text',
  'strings:modulArtBedingungskatalog.text',
  'strings:modulArtFormat.text',
  'strings:modulArtBereich.text',
  'strings:modulArtSituation.text',
  'strings:modulArtWizard.text',
  'strings:modulArtEreignisAchse.text',
  'strings:modulArtAngehoerigenVorlage.text',
  'strings:modulArtBranding.text',
  'strings:modulArtLogikModul.text',
  'strings:modulArtErscheinung.text',
  'strings:modulArtLokalesModell.text',
  'strings:modulArtGegenstelle.text',
  'strings:abWerkFassungErsetztTitel.text',
  'strings:abWerkFassungErsetztText.text',
  'strings:klartextBindungTitel.text',
  'strings:klartextBindungOrtText.text',
  'strings:klartextBindungOrtKeinText.text',
  'strings:klartextBindungFremdText.text',
  'strings:pdfOhneSchriftHinweis.text',
  'strings:antwortPasswortKurzTitel.text',     // der Hinweis bei kurzem Einmalpasswort: eine Sicherheitsaussage, die kein Modul
  'strings:antwortPasswortKurzText.text',      // abschwächen oder leeren darf (ANTWORT-EINMALPASSWORT-OHNE-MINDESTLAENGE, 17.10.2026)
  'strings:antwortPasswortKurzTrotzdem.text',
]);

/* Seit 22.12.2026 nennt der Kern die Wurzeln nicht mehr selbst: er wendet je Motor die Wurzel an, die das Inhalts-Modul `vorsorge-ablauf`
   trägt (motoren.<motor>.schrittsatz). Der Anker im Kern bleibt der Aufruf; ohne ihn oder ohne Wurzel im Modul bricht die Erhebung ab. */
const ABLAUF_MODUL = path.join(__dirname, 'inhalt-module', 'vorsorge-ablauf-inhalt-modul.json');
function korpusWurzeln(kern, ablauf) {
  const m = ablauf || JSON.parse(fs.readFileSync(ABLAUF_MODUL, 'utf8'));
  const wurzeln = /^\s*if \(wurzel\) _textsatzAufSchrittsatzAnwenden\(satz, wurzel, tun\);/m.test(kern)
    ? Object.values(m.eintraege.motoren || {}).map((e) => e.schrittsatz).filter(Boolean) : [];
  if (!wurzeln.length) throw new Error('schutz-schluessel: kein Aufruf von _textsatzAufSchrittsatzAnwenden im Kern gefunden — der Anker trägt nicht mehr.');
  return [...new Set(wurzeln)].sort();
}

function erheben(kern, texte) {
  const kennungen = Object.keys(texte);
  const wurzeln = korpusWurzeln(kern);
  const ausKorpus = kennungen.filter((k) => wurzeln.some((w) => k.startsWith(w + '#') || k.startsWith(w + ':')));
  const ausDokument = kennungen.filter((k) => k.startsWith(DOKUMENT_NAMENSRAUM));
  const fehlend = NAMENTLICH.filter((k) => !Object.prototype.hasOwnProperty.call(texte, k));
  if (fehlend.length) {
    throw new Error('schutz-schluessel: diese namentlich geschützten Kennungen stehen nicht im deutschen Textsatz: ' + fehlend.join(', ')
      + ' — umbenannt oder entfernt? Erst klären, dann erheben.');
  }
  for (const w of wurzeln) {
    if (!ausKorpus.some((k) => k.startsWith(w))) throw new Error('schutz-schluessel: der Korpus „' + w + '“ hat keine Kennung im Textsatz — der Anker zeigt ins Leere.');
  }
  const schluessel = [...new Set([...ausDokument, ...ausKorpus, ...NAMENTLICH])].sort();
  return { schluessel, wurzeln, anzahl: { dokument: ausDokument.length, korpus: ausKorpus.length, namentlich: NAMENTLICH.length } };
}

function region(schluessel, t) {
  t = t || TRAEGER.kern;
  return t.begin + '\nconst ' + t.konstante + ' = new Set(' + JSON.stringify(schluessel, null, 0).replace(/","/g, '",\n  "').replace(/^\[/, '[\n  ').replace(/\]$/, '\n]') + ');\n' + t.ende;
}

function alteSchluesselAus(kern, t) {
  t = t || TRAEGER.kern;
  const a = kern.indexOf(t.begin);
  const e = kern.indexOf(t.ende);
  if (a < 0 || e < a) return null;
  const m = kern.slice(a, e).match(/new Set\((\[[\s\S]*\])\)/);
  return m ? JSON.parse(m[1]) : null;
}

/* Die Region steht direkt hinter der Zusicherungs-Region — derselbe Ort, dieselbe Bauart, in beiden Trägern. */
function regionErsetzen(kern, neu, t) {
  t = t || TRAEGER.kern;
  const a = kern.indexOf(t.begin);
  const e = kern.indexOf(t.ende);
  if (a >= 0 && e > a) return kern.slice(0, a) + neu + kern.slice(e + t.ende.length);
  const i = kern.indexOf(t.anker);
  if (i < 0) throw new Error('schutz-schluessel: weder die eigene Region noch der Anker ' + t.anker + ' gefunden.');
  return kern.slice(0, i + t.anker.length) + '\n' + neu + kern.slice(i + t.anker.length);
}

function main() {
  const a = process.argv.slice(2);
  const arg = (n, s) => { const i = a.indexOf('--' + n); return i >= 0 && a[i + 1] ? a[i + 1] : s; };
  const datei = path.resolve(arg('datei', KERN));
  const textsatz = path.resolve(arg('textsatz', TEXTSATZ_DE));
  const kern = require('./lib/ab-werk-listen.js').gefuelltLesen(datei);
  const texte = JSON.parse(fs.readFileSync(textsatz, 'utf8')).texte;
  let r;
  try { r = erheben(kern, texte); } catch (e) { console.error(e.message); process.exit(1); }
  if (a.includes('--json')) { console.log(JSON.stringify(r, null, 2)); return; }
  if (a.includes('--schreiben') || a.includes('--check')) {
    const check = a.includes('--check');
    const ziele = [{ datei, t: TRAEGER.kern }, { datei: path.resolve(arg('lese', LESE)), t: TRAEGER.lese }];
    for (const z of ziele) {
      const text = require('./lib/ab-werk-listen.js').gefuelltLesen(z.datei);
      const alte = alteSchluesselAus(text, z.t);
      /* Ein `dok:`-Text darf die Liste verlassen, wenn der Träger die Regel trägt, die den Wortlaut jedes Ab-Werk-Logikmoduls schützt
         (12.12.2026: der Pro-Wortlaut steht nicht mehr im öffentlichen Textsatz; geschützt bleibt er über die Saat des Produkts bzw. die
         Mitschrift der Datei). Ohne die Regel im Träger bleibt jedes Wegfallen ein Befund. */
      const regel = z.t === TRAEGER.kern ? 'function _istAbWerkDokKennung(' : 'function _istAbWerkDokKennungLesen(';
      const traegtRegel = text.includes(regel);
      const weggefallen = alte ? alte.filter((k) => !r.schluessel.includes(k) && !(traegtRegel && k.startsWith(DOKUMENT_NAMENSRAUM))) : [];
      if (weggefallen.length) {
        console.error('schutz-schluessel: ' + weggefallen.length + ' Kennungen fallen in ' + path.basename(z.datei) + ' aus dem Schutz — das ist ein BEFUND, kein Zustand, den man fortschreibt: '
          + weggefallen.join(', ') + '. Erst klären, warum sie verschwinden; wachsen darf die Liste, schrumpfen nur mit benannter Klärung.');
        process.exit(1);
      }
      const neu = regionErsetzen(text, region(r.schluessel, z.t), z.t);
      z.drift = neu !== text;
      if (z.drift && check) {
        console.error('schutz-schluessel: die Schutzliste in ' + path.basename(z.datei) + ' weicht von der Erhebung ab. Beheben mit: npm run schutz:build');
        process.exit(1);
      }
      if (z.drift) require('./lib/ab-werk-listen.js').geleertSchreiben(z.datei, neu);
    }
    const geschrieben = ziele.filter((z) => z.drift).map((z) => path.basename(z.datei));
    console.log('schutz-schluessel: ' + r.schluessel.length + ' Kennungen (Dokument ' + r.anzahl.dokument + ', Korpus ' + r.anzahl.korpus
      + ' [' + r.wurzeln.join(', ') + '], namentlich ' + r.anzahl.namentlich + ') — ' + (geschrieben.length ? 'geschrieben: ' + geschrieben.join(', ') + '.' : 'nichts zu tun.'));
    return;
  }
  console.log('Schutz-Kennungen: ' + r.schluessel.length + ' (Dokument ' + r.anzahl.dokument + ', Korpus ' + r.anzahl.korpus + ' [' + r.wurzeln.join(', ') + '], namentlich ' + r.anzahl.namentlich + ')');
}

if (require.main === module) main();
module.exports = { erheben, region, regionErsetzen, alteSchluesselAus, korpusWurzeln, NAMENTLICH, BEGIN, ENDE, BEGIN_LESE, ENDE_LESE, TRAEGER, KERN, LESE, TEXTSATZ_DE };
