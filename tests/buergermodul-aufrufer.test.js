'use strict';
/* U2-ADR-303 — der Aufrufer auf die Erste-Partei-Zone.

   `buergermodulSektorErsetzen` (U2-ADR-292) war bewiesen und hatte NULL Aufrufer. Das
   fehlende Stück war nie ein Riegel, sondern der Weg hinein — gemessen: ein Bündel durch
   `modulEinlassen` liesse die Depot-Datei jeder Bürgerin um den Faktor 42 wachsen, und der
   Zuwachs wäre eine Kopie des Gerüsts, nicht ihr Inhalt.

   DIESE PROBEN HALTEN DREI DINGE FEST:
     1. das Struktur-Bündel (E4) ist gesetzt und angewandt — kein leerer Slot mehr
     2. mit dem eigenen Bestand als Bündel kommt derselbe Bestand heraus (Rundweg)
     3. der Einlassweg bleibt verriegelt — ein FREMDES Modul derselben Form wird abgewiesen

   Punkt 3 ist nicht gebaut, sondern gemessen. Er steht hier, damit er beim nächsten Umbau
   nicht still verlorengeht: die Zusage „was fällt, ist die Sperre für das MITGELIEFERTE
   Modul, nicht die Sperre gegen Fremde" hätte sonst keinen Wächter. */
const { test } = require('node:test');
const assert = require('node:assert');
const { ladeKern } = require('./load-kern.js');

/* Baut aus dem NATIVEN Bestand ein Bündel in der Form, die der Aufrufer erwartet.
   Kein Fixture: was hier hineingeht, ist der echte Bestand — nur so misst der Rundweg
   den Gegenstand und nicht eine Nachbildung davon. */
/* Stufe 2 (09.09.2026) — `bereicheAlle()` statt `SEKTOREN`. Dieser Helfer baut aus dem
   LAUFENDEN Bestand ein Bündel und wendet es wieder an (der Rundweg). Seit `wohnen` ab Werk
   gesät wird, führt `SEKTOREN` zwölf — der Rundweg hätte den Bereich stillschweigend
   verloren und die Proben darunter hätten die kleinere Zahl als richtig bestätigt. */
function buendelAusBestand(V, nurSektoren) {
  const bereiche = {};
  for (const s of V.bereicheAlle()) {
    if (nurSektoren && nurSektoren.indexOf(s.id) < 0) continue;
    bereiche[s.id] = {
      sektionen: (s.sektionen || []).map((sek) => ({
        id: sek.id,
        felder: (sek.felder || []).map((f) => Object.assign({}, f)),
      })),
    };
  }
  return { bereiche };
}

function feldZahl(sektor) {
  let top = 0, unter = 0;
  for (const sek of (sektor.sektionen || [])) {
    for (const f of (sek.felder || [])) { top++; unter += (f.unterFelder || []).length; }
  }
  return { top, unter };
}

test('[Aufrufer·E4] Slot tot, Funktion lebt — der Boot-Aufruf verarbeitet weiterhin, was er kann', () => {
  /* NACHTRAG (18.09.2026, Schnitt): E4 kommt seit dem Schnitt über die Back-Pipeline, nicht mehr
     über einen befüllten BUERGERMODUL_BUENDEL-Slot — der bleibt jetzt DAUERHAFT null (U2-ADR-303
     selbst sagt das schon vom 05.09.2026: „Der Slot ... ist bewusst null: das Bündel selbst
     entsteht in einem eigenen Zug (E4)" — diese Probe war eine LANDEMARKE für jenen Zug, keine
     Sicherheitszusicherung; der Zug landete anders, als hier erwartet, die Marke ist überholt.
     Der EINLASS-RIEGEL (bereichsModulPruefen, sektionen:[]/reserviert) ist ein ANDERER
     Gegenstand — der bleibt unangetastet und hat eigene, weiterhin grüne Proben in dieser Datei
     ([Aufrufer·ROT] unten) UND unabhängig in tests/bereichs-module-einlass.test.js (13/13 grün,
     Zeile 154 prüft denselben reserviert-Grund).

     buergermodulBuendelAnwenden() SELBST ist trotzdem KEIN No-op (gemessen, nicht angenommen):
     der Boot-Aufruf `buergermodulBuendelAnwenden(BUERGERMODUL_BUENDEL)` erhält zwar `null`, aber
     `dokumente` wird UNABHÄNGIG vom Bündel-Parameter aus der Ab-Werk-Region AB_WERK_DOKUMENTE
     gespeist (U2-ADR-505) — der Bericht zeigt darum `angewandt:true` und echte `dokumente`-Zahl,
     nicht den "kein-buendel"-Kurzschluss. Zusicherung „der eingebaute Bestand ist vollständig,
     mit den richtigen Feld-/Bereichszahlen" ist zu bereicheAlle() gewandert (unten, unverändert,
     bereits vorher grün) — bereiche/felder/unterFelder aus DIESEM Bericht sind seit dem Schnitt
     strukturell immer 0 (kein Bündel mehr, aus dem sie gespeist würden) und werden als das
     geprüft, was sie jetzt sind, nicht länger gegen eine tote Quelle verglichen. */
  const { V } = ladeKern();
  const b = V._BUERGERMODUL_BUENDEL_BERICHT;
  assert.equal(V.BUERGERMODUL_BUENDEL, null,
    'seit dem Schnitt dauerhaft null (U2-ADR-303) — kein Umweg möglich, kein Rückfall auf einen '
    + 'befüllten Slot vorgesehen');
  assert.equal(b.angewandt, true, 'kein "kein-buendel"-Kurzschluss — der Aufruf tut noch etwas');
  assert.equal(b.grund, null);
  assert.equal(b.bereiche, 0, 'kein Bündel mehr, aus dem Bereiche kämen — die Zahl bleibt strukturell 0');
  assert.equal(b.felder, 0, 'dieselbe Quelle wie b.bereiche, dieselbe Null');
  assert.equal(b.unterFelder, 0, 'dieselbe Quelle, dieselbe Null');
  assert.equal(b.dokumente, Object.keys(V.documentTextsAbWerk()).length,
    'DAS ist der lebende Teil der Funktion: dokumente kommt unabhängig vom Bündel-Parameter aus '
    + 'AB_WERK_DOKUMENTE — Slot tot, Funktion lebt, an dieser Zahl gemessen statt behauptet');
  assert.deepEqual(b.verworfen, [], 'nichts verworfen');
  assert.equal(V.bereicheAlle().length, 13,   // 13 → 14 (U2-ADR-479: Tiere als vierzehnter Bereich, 05.10.2026) → 13 (Bereichsgerüst Z04, 31.10.2026: assets aufgelöst)
    'der eingebaute Bestand hat weiterhin dreizehn Bereiche — seit Stufe 2 aus ZWEI Quellen '
    + '(Bündel und BEREICH_QUELLEN_EINGEBAUT), darum über bereicheAlle() gezählt und nicht '
    + 'über die Bündel-Liste allein');
  /* Stufe 2 (09.09.2026) — die ZÄHLUNG meint den eingebauten Bestand (270/184), nicht die
     Bündel-Liste. Sie liegt seit dem Umzug in zwei Quellen; die übrigen `V.SEKTOREN`-Stellen
     in dieser Datei bleiben, wo sie sind — sie vergleichen VORHER/NACHHER am selben Objekt
     und meinen dort genau die Bündel-Liste. */
  const z = V.bereicheAlle().reduce((n, s) => { const f = feldZahl(s); return { top: n.top + f.top, unter: n.unter + f.unter }; }, { top: 0, unter: 0 });
  // 25.09.2026: 271 → 275 (U2-ADR-433: die vier Kennungen der Notvertretung durch Ehegatten).
  // 27.09.2026: 275 → 278 (U2-ADR-439: die drei Ablageorte der Personenstandsurkunden).
  // 278 → 283 (27.09.2026, U2-ADR-438: die fünf Kennungen der Verständigung und Unterstützung), gemessen.
  // 283 → 312 (28.09.2026, U2-ADR-440: die 29 Festlegungen der Patientenverfügung als Felder in advanceCare/living-will-decisions), gemessen.
  // 320 → 321 (02.10.2026, U2-ADR-459: „beraten lassen durch“ als dreißigste Festlegung)
  // 316 → 320 (01.10.2026, U2-ADR-467: identity.street/houseNumber/postalCode/city, gemessen)
  // 312 → 316 (29.09.2026, U2-ADR-455: Schwangerschaft, Entbindungstermin, Weglaufgefährdung, Umstände, gemessen)
  // 322 → 335 (04.11.2026, U2-ADR-465: Mietangaben der Hauptwohnung)
  // 321 → 322 (02.11.2026, U2-ADR-518: health.researchDecisions)
  // 335 → 340 (05.11.2026, U2-ADR-465 Nr. 35: Anmeldung, fünf Felder)
  // 340 → 341 (16.11.2026, S-7a 79bee6b34: housing.registrationCertificate, Meldebescheinigung an der Hauptwohnung)
  // 341 → 342 (17.11.2026, S-7b U2-ADR-527: socialInsurance.reducedRateProofs, Nachweise für eine Ermäßigung)
  // 342 → 356 (15.12.2026, Vorausplanung für den Notfall: 14 Felder der Sektion emergency-care-plan)
  // 356 → 357 (15.12.2026, Nachtrag U2-ADR-534: Arztnummer der Gegenzeichnung)
  // 357 → 358 (22.12.2026, Nachtrag U2-ADR-424: finance.medicalInvoices)
  assert.equal(z.top, 363, 'Top-Level-Felder unverändert');
  // 13.09.2026: +3 (ZVR-Abschrift, U2-ADR-410) — der gemessene Stand.
  // 20.09.2026: 270/187 → 271/194 (U2-ADR-424: finance.privateInsurancePolicies +1 Top-Level, sechs
  // Unterfelder daran, dazu garnishmentProtection an finance.accounts) — gemessen, nicht addiert.
  // 198 → 199 (31.10.2026, Nachtrag U2-ADR-013: attachedDocument am Vorsorge-Instrument, gemessen). 194 → 198 (05.10.2026, U2-ADR-471: storageStreet/-HouseNumber/-PostalCode/-City am Vorsorge-Instrument, gemessen).
  // 212 → 217 (04.11.2026, U2-ADR-465: fünf Unterfelder der Mitbewohner und Untermieter).
  // 221 → 222 (30.11.2026, Organspende: organDonationDecisionPerson am Vorsorge-Instrument, gemessen). 220 → 221 (29.11.2026, U2-ADR-479 Nachtrag: chipNumber je Tier). 217 → 220 (17.11.2026, S-7b U2-ADR-527: drei Unterfelder der Nachweise für eine Ermäßigung).
  // 199 → 212 (02.11.2026, U2-ADR-518: acht Unterfelder der Forschungsentscheidungen, fünf der Datenspende nach dem Tod, gemessen).
  // 225 → 229 (18.12.2026, Impfpass, Schema 113: Erkrankung, Charge, Hersteller, wer geimpft hat).
  // 222 → 225 (07.12.2026, Impfungen als Liste: Impfung, Datum, Dosis, gemessen mit vd-privat-struktur-bundle-erzeugen).
  // 229 → 232 (25.12.2026, Schema 116, Implantate und Geräte als Liste: drei Unterfelder).
  // 232 → 246 (22.12.2026, Nachtrag U2-ADR-424: vierzehn Unterfelder der Arztrechnungen)
  assert.equal(z.unter, 258, 'UnterFelder unverändert');
});

test('[Aufrufer·RUNDWEG] der eigene Bestand als Bündel ergibt denselben Bestand', () => {
  const { V } = ladeKern();
  const vorher = JSON.stringify(V.SEKTOREN.map((s) => ({ id: s.id, sektionen: s.sektionen })));
  const bericht = V.buergermodulBuendelAnwenden(buendelAusBestand(V));
  assert.equal(bericht.angewandt, true, bericht.grund || '');
  /* Stufe 2 (09.09.2026) — aus dem Bündel gelesen statt als Literal. Der Bericht nennt jeden
     Bereich, den das ANGEWANDTE Bündel trägt; seit `wohnen` umgezogen ist, sind das zwölf. */
  /* Stufe 2 (09.09.2026) — ACHTUNG, ANDERE MENGE ALS IM E4-TEST DARÜBER: dort wird das ECHTE
     Bündel gemessen (zwölf Bereiche, seit `wohnen` umgezogen ist). Hier wird ein Bündel aus
     dem LAUFENDEN Bestand gebaut und zurückgespielt — der Rundweg umfasst darum alle
     dreizehn. Beide Zahlen aus ihrer jeweiligen Quelle, nicht als Literal: ein erster Anlauf
     setzte hier versehentlich die Bündel-Grösse ein und machte aus dem Rundweg eine Aussage
     über das Bündel. */
  assert.equal(bericht.bereiche, V.bereicheAlle().length,
    'der Rundweg führt jeden Bereich des laufenden Bestands zurück');
  assert.equal(bericht.felder, 363, 'alle Top-Level-Felder angenommen');   // 358 → 363 (25.12.2026, Verwahrung und Testamentsregister, ePA und Widerspruch, Wunsch für die Online-Konten); 357 → 358 (22.12.2026, Nachtrag U2-ADR-424: finance.medicalInvoices); 356 → 357 (15.12.2026, Nachtrag U2-ADR-534); 342 → 356 (15.12.2026, Vorausplanung für den Notfall: 14 Felder der Sektion emergency-care-plan)   // 341 → 342 (S-7b U2-ADR-527: socialInsurance.reducedRateProofs)   // 340 → 341 (S-7a 79bee6b34: housing.registrationCertificate)   // 335 → 340 (U2-ADR-465 Nr. 35)   // 322 → 335 (U2-ADR-465)   // 321 → 322 (U2-ADR-518)   // 320 → 321 (U2-ADR-459)   // 316 → 320 (U2-ADR-467)   // 312 → 316 (U2-ADR-455)   // 283 → 312 (U2-ADR-440)   // 278 → 283 (U2-ADR-438)   // 275 → 278 (U2-ADR-439)
  assert.equal(bericht.unterFelder, 258, 'alle UnterFelder angenommen');   // 257 → 258 (25.12.2026, Organspende: Art der Einschränkung); 252 → 257 (25.12.2026, Testamentsvollstreckung, Vertragspartner und Hinweis zum Erbvertrag); 246 → 252 (25.12.2026, Verwahrung und Testamentsregister, ePA und Widerspruch, Wunsch für die Online-Konten); 232 → 246 (22.12.2026, Nachtrag U2-ADR-424: vierzehn Unterfelder der Arztrechnungen); 229 → 232 (25.12.2026, Schema 116, Implantate und Geräte als Liste: drei Unterfelder); 225 → 229 (18.12.2026, Impfpass, Schema 113: Erkrankung, Charge, Hersteller, wer geimpft hat); 222 → 225 (07.12.2026, Impfungen als Liste: drei Unterfelder). 221 → 222 (30.11.2026, Organspende: ein Unterfeld). 220 → 221 (29.11.2026, U2-ADR-479 Nachtrag: chipNumber je Tier). 217 → 220 (17.11.2026, S-7b U2-ADR-527); 212 → 217 (04.11.2026, U2-ADR-465); 199 → 212 (02.11.2026, U2-ADR-518); 198 → 199 (31.10.2026, Nachtrag U2-ADR-013); 194 → 198 (05.10.2026, U2-ADR-471)
  // 13.09.2026: +3, 20.09.2026: +7, s. o.
  assert.deepEqual(bericht.verworfen, [], 'nichts verworfen — die Kennungen stammen aus dem Bestand selbst');
  const nachher = JSON.stringify(V.SEKTOREN.map((s) => ({ id: s.id, sektionen: s.sektionen })));
  assert.equal(nachher, vorher,
    'der Rundweg verändert den Bestand. „Als wäre nichts gewesen" heisst byte-gleich, nicht ähnlich.');
});

test('[Aufrufer·Positivkontrolle] der Rundweg-Vergleich erkennt eine echte Abweichung', () => {
  const { V } = ladeKern();
  const buendel = buendelAusBestand(V);
  /* Ein einziges Feld aus dem Bündel nehmen — der Vergleich MUSS das sehen. */
  const ersterBereich = Object.keys(buendel.bereiche)[0];
  buendel.bereiche[ersterBereich].sektionen[0].felder.pop();
  const vorher = JSON.stringify(V.SEKTOREN.map((s) => ({ id: s.id, sektionen: s.sektionen })));
  V.buergermodulBuendelAnwenden(buendel);
  const nachher = JSON.stringify(V.SEKTOREN.map((s) => ({ id: s.id, sektionen: s.sektionen })));
  assert.notEqual(nachher, vorher, 'ein fehlendes Feld bleibt unbemerkt — der Rundweg-Vergleich misst nichts');
});

test('[Aufrufer·UnterFelder] die 246 UnterFelder landen an ihrem Träger, nicht als Geschwister', () => {
  const { V } = ladeKern();
  V.buergermodulBuendelAnwenden(buendelAusBestand(V));
  let top = 0, unter = 0;
  for (const s of V.bereicheAlle()) { const z = feldZahl(s); top += z.top; unter += z.unter; }
  assert.equal(top, 363, 'landeten UnterFelder flach, stünden hier 621 statt 363 — die Bürgerin sähe 258 Felder zu viel');   // 357 → 358 (22.12.2026, Nachtrag U2-ADR-424: finance.medicalInvoices); 356 → 357 (15.12.2026, Nachtrag U2-ADR-534); 342 → 356 (15.12.2026, Vorausplanung für den Notfall)   // 341 → 342 (S-7b U2-ADR-527: socialInsurance.reducedRateProofs)   // 340 → 341 (S-7a 79bee6b34: housing.registrationCertificate)   // 335 → 340 (U2-ADR-465 Nr. 35)   // 322 → 335 (U2-ADR-465)   // 321 → 322 (U2-ADR-518)   // 320 → 321 (U2-ADR-459)   // 316 → 320 (U2-ADR-467)   // 312 → 316 (U2-ADR-455)   // 283 → 312 (U2-ADR-440)   // 275 → 278 (U2-ADR-439)
  assert.equal(unter, 258, 'die UnterFelder hängen an ihrem Trägerfeld');   // 232 → 246 (22.12.2026, Nachtrag U2-ADR-424: vierzehn Unterfelder der Arztrechnungen); 229 → 232 (25.12.2026, Schema 116, Implantate und Geräte als Liste: drei Unterfelder); 225 → 229 (18.12.2026, Impfpass, Schema 113: Erkrankung, Charge, Hersteller, wer geimpft hat); 222 → 225 (07.12.2026, Impfungen als Liste: drei Unterfelder). 221 → 222 (30.11.2026, Organspende: ein Unterfeld). 220 → 221 (29.11.2026, U2-ADR-479 Nachtrag: chipNumber je Tier). 217 → 220 (17.11.2026, S-7b U2-ADR-527: drei Unterfelder der Nachweise); 212 → 217 (04.11.2026, U2-ADR-465); 199 → 212 (02.11.2026, U2-ADR-518); 198 → 199 (31.10.2026, Nachtrag U2-ADR-013); 194 → 198 (05.10.2026, U2-ADR-471)
});

test('[Aufrufer·Teil-Bündel] ein Bündel ohne einen Bereich leert ihn NICHT', () => {
  const { V } = ladeKern();
  const zielId = V.SEKTOREN[1].id;
  const vorherFremd = JSON.stringify(V.SEKTOREN[0].sektionen);
  const bericht = V.buergermodulBuendelAnwenden(buendelAusBestand(V, [zielId]));
  assert.equal(bericht.bereiche, 1, 'genau ein Bereich angewandt');
  assert.equal(JSON.stringify(V.SEKTOREN[0].sektionen), vorherFremd,
    'ein Bereich, den das Bündel nicht kennt, wurde verändert — ein Teil-Bündel darf nichts leeren, '
    + 'was es nicht ersetzt (Pro/Berufsverband bringen später nur wenige Bereiche mit)');
});

test('[Aufrufer·ROT] der Einlassweg bleibt verriegelt — ein FREMDES Modul wird abgewiesen', () => {
  const { V } = ladeKern();
  /* Dieselbe Sache, die der Aufrufer für das mitgelieferte Bündel tut, über den
     regulären Einlass versucht: ein Fremdmodul, das einen NATIVEN Bereich beansprucht. */
  const fremd = {
    modulTyp: 'bereich', moduleVersion: 1, herkunft: 'fremdanbieter', sprache: 'de',
    bereiche: { [V.SEKTOREN[0].id]: { label: 'Übernommen', icon: 'folder' } },
  };
  const r = V.bereichsModulPruefen(fremd);
  assert.equal(r.gueltig, false, 'ein fremdes Modul darf einen eingebauten Bereich NIE beanspruchen');
  const gruende = (r.verworfene || []).map((v) => v.grund);
  assert.ok(gruende.indexOf('reserviert') >= 0,
    'der Grund muss `reserviert` sein — steht dort etwas anderes, hat sich die Sperre verschoben: '
    + JSON.stringify(r.verworfene));
});

test('[Aufrufer·ROT] auch aus dem DEPOT wird ein natives Bereichs-Modul abgewiesen — bei jedem Laden', () => {
  const { V } = ladeKern();
  /* Nicht nur beim Import: `_bereichsModuleAusDepotAnmelden` ruft `bereichsModulPruefen`
     je Modul, bei JEDEM Öffnen. Ein handverändertes Alt-Depot kommt darum ebenfalls nicht
     durch — das ist die schärfere Zusage als „heute unmöglich". */
  const d = V.leeresDepot();
  d.bereichsModule = [{
    modulTyp: 'bereich', moduleVersion: 1, herkunft: 'handgemacht', sprache: 'de',
    bereiche: { [V.SEKTOREN[0].id]: { label: 'Untergeschoben', icon: 'folder' } },
  }];
  V._bereichsModuleAusDepotAnmelden(d);
  const verworfen = V.BEREICHS_MODUL_VERWORFEN || [];
  assert.ok(verworfen.length > 0, 'das untergeschobene Modul wurde stillschweigend übernommen');
  const gruende = verworfen.map((v) => v.grund);
  assert.ok(gruende.indexOf('reserviert') >= 0 || gruende.indexOf('leer') >= 0,
    'erwartet `reserviert` (die ID) oder `leer` (das Modul bleibt ohne gültigen Bereich übrig), '
    + 'gemessen: ' + JSON.stringify(verworfen));
});
