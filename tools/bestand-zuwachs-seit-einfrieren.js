'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   bestand-zuwachs-seit-einfrieren.js — EINE Liste, zwei Sichten (U2-ADR-326)
   ────────────────────────────────────────────────────────────────────────────
   Zwei eingefrorene Maßstäbe prüfen heute GLEICHHEIT, obwohl sie VERLUST meinen:
     · tests/buergermodul-bereich-erzeugen-u2-adr-319.test.js  — der eingefrorene
       native Bereichsbestand (Stand debcb406)
     · tests/paket0-migrationsbeleg-referenzdepot.test.js      — der eingefrorene
       Export des Referenzdepots
   Beide dürfen einen Verlust nie durchlassen — und beide müssen einen ZUWACHS
   erlauben, sonst verbietet der Umbau-Beweis jede spätere Ergänzung. Ein Template
   ergänzt das Bürgermodul um Felder (Produktentscheidung, 06.09.2026);
   eine Gleichheits-Probe verbietet genau das.

   EINE QUELLE, NICHT ZWEI LISTEN. Bekäme jede Probe ihre eigene Aufzählung,
   drifteten sie — und die eine deckte dann, was die andere längst nicht mehr
   kennt. Dieselbe Bauform wie `scripts/ausgeliefertes-dateiset.js` (DATEISATZ)
   und `tools/build-logik-typen.js`: eine Liste, mehrere Sichten darauf.

   DIE LISTE IST DER PREIS FÜR DIE LOCKERUNG, NICHT IHRE BEGLEITUNG. Ein Feld,
   das weder eingefroren noch hier benannt ist, färbt beide Proben rot. Und ein
   Eintrag, der in KEINER der beiden Proben mehr auftaucht, färbt ebenfalls rot —
   eine Liste, die Totes führt, deckt beim nächsten Mal etwas, das niemand geprüft
   hat.

   NEU-EINFRIEREN KÜRZT DIESE LISTE ABSICHTLICH NICHT. Eine Grundlinie bleibt
   stehen, wo sie eingefroren wurde — sie wandert nicht mit, wenn die andere neu
   eingefroren wird. Ein Eintrag, der gegenüber der einen Grundlinie längst
   Bestand geworden ist, bleibt gegenüber der anderen, unverändert stehenden
   Grundlinie weiterhin unbenannter Zuwachs. Ein Werkzeug, das beim
   Neu-Einfrieren kürzte, nähme der stehengebliebenen Grundlinie genau die
   Nennung, die ihre eigene Vorwärts-Prüfung noch braucht — der Name dieser
   Datei verspricht ein Kürzen, das Verhalten tut es zu Recht nicht.

   `art` unterscheidet zwei Sorten Zuwachs, weil die Proben sie verschieden sehen:
     'feld'  — eine neue Feld- oder Unterfeld-KENNUNG im Bestand.
     'zeile' — ein bestehendes LISTENFELD, dessen Prüfstoff im Referenzdepot um
               eine Zeile gewachsen ist. Die eingefrorenen Zeilen müssen dabei
               unverändert vorne stehen; nur hinten darf etwas dazukommen.
   ════════════════════════════════════════════════════════════════════════════ */

// Ein Eintrag verlässt diese Liste nicht dadurch, dass er irgendwo zu Bestand geworden ist —
// nur dadurch, dass er gegenüber JEDER Grundlinie, die diese Liste bedient, kein unbenannter
// Zuwachs mehr wäre. Solange auch nur eine von ihnen unverändert steht, ist die Nennung hier
// ihr Beleg. Wer das prüfen will, prüft vor dem Kürzen gegen beide Verbraucher einzeln.
const ZUWACHS = Object.freeze([
  // U2-ADR-326 — die vier wirtschaftlichen Felder des Beratungshilfe-Auszugs.
  { bereich: 'vermoegen', sektion: 'einkommen-wohnsituation', feld: 'einkommen_netto_monat', unterfeld: null, art: 'feld', adr: 'U2-ADR-326' },
  { bereich: 'vermoegen', sektion: 'einkommen-wohnsituation', feld: 'unterhalt_verpflichtungen', unterfeld: null, art: 'feld', adr: 'U2-ADR-326' },
  { bereich: 'vermoegen', sektion: 'einkommen-wohnsituation', feld: 'haushalt_weitere_einkommen', unterfeld: null, art: 'feld', adr: 'U2-ADR-326' },
  { bereich: 'vermoegen', sektion: 'einkommen-wohnsituation', feld: 'belastungen_monatlich', unterfeld: null, art: 'feld', adr: 'U2-ADR-326' },
  // U2-ADR-326 — die zwei Unterfelder AM VORGANG (nicht an der Bürgerin).
  { bereich: 'verwaltung', sektion: 'bundid-vorgaenge', feld: 'verwaltung_vorgaenge', unterfeld: 'gegenseite', art: 'feld', adr: 'U2-ADR-326' },
  { bereich: 'verwaltung', sektion: 'bundid-vorgaenge', feld: 'verwaltung_vorgaenge', unterfeld: 'beratung_bisher', art: 'feld', adr: 'U2-ADR-326' },
  /* U2-ADR-326 — der Prüfstoff selbst: das Referenzdepot führt seither eine dritte Vorgangs-Zeile
     (Beratungshilfe-Antrag), damit die zwei neuen Unterfelder überhaupt in einem Ausgabeweg
     gemessen werden. Die zwei bestehenden Zeilen bleiben unverändert vorne stehen. */
  { bereich: 'verwaltung', sektion: 'bundid-vorgaenge', feld: 'verwaltung_vorgaenge', unterfeld: null, art: 'zeile', adr: 'U2-ADR-326' },
  /* ZVR-Abschrift (Auftrag, 13.09.2026) — Bundesrat 10.07.2026, § 78a Abs. 2 Satz 2 BNotO,
     wirksam ab 01.10.2026: das Zentrale Vorsorgeregister nimmt ab dann nicht nur den Hinweis,
     sondern den TEXT selbst. Drei Unterfelder an `vorsorge_instrumente`, vor dem Einfrieren
     ergänzt, weil ein Bereichsmodul danach nur noch den GANZEN Bereich tauschen könnte
     (U2-ADR-348) — s. zvr-abschrift-felder (intern). */
  { bereich: 'vorsorge', sektion: 'meine-vorsorge', feld: 'vorsorge_instrumente', unterfeld: 'zvr_abschrift', art: 'feld', adr: 'U2-ADR-410' },
  { bereich: 'vorsorge', sektion: 'meine-vorsorge', feld: 'vorsorge_instrumente', unterfeld: 'zvr_abschrift_datum', art: 'feld', adr: 'U2-ADR-410' },
  { bereich: 'vorsorge', sektion: 'meine-vorsorge', feld: 'vorsorge_instrumente', unterfeld: 'zvr_abschrift_stelle', art: 'feld', adr: 'U2-ADR-410' },
  /* Private Sachversicherungen strukturiert, P-Konto-Merkmal (U2-ADR-424, 20.09.2026): ein neues
     Listenfeld mit sechs Unterfeldern und ein siebtes Unterfeld an den Konten — gemessen an den
     acht Stellen, die die U2-ADR-320-Ratsche als unbenannt meldete, nicht aus der ADR abgeleitet. */
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'privateInsurancePolicies', unterfeld: null, art: 'feld', adr: 'U2-ADR-424' },
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'privateInsurancePolicies', unterfeld: 'insuranceType', art: 'feld', adr: 'U2-ADR-424' },
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'privateInsurancePolicies', unterfeld: 'insurer', art: 'feld', adr: 'U2-ADR-424' },
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'privateInsurancePolicies', unterfeld: 'insurancePolicyNumber', art: 'feld', adr: 'U2-ADR-424' },
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'privateInsurancePolicies', unterfeld: 'insuranceContactPerson', art: 'feld', adr: 'U2-ADR-424' },
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'privateInsurancePolicies', unterfeld: 'insuranceTerminationMethod', art: 'feld', adr: 'U2-ADR-424' },
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'privateInsurancePolicies', unterfeld: 'note', art: 'feld', adr: 'U2-ADR-424' },
  { bereich: 'finanzen', sektion: 'konten-steuern-vorsorge', feld: 'accounts', unterfeld: 'garnishmentProtection', art: 'feld', adr: 'U2-ADR-424' },
  // Notvertretung durch Ehegatten in Gesundheitsfragen (25.09.2026, Produktentscheidung): die Ablehnung im Depot der
  // vertretenen Person — eigene Gruppe, vier Felder (tests/ehegatten-notvertretung.test.js).
  { bereich: 'vorsorge', sektion: 'spousal-representation', feld: 'spousalRepresentationObjection', unterfeld: null, art: 'feld', adr: 'U2-ADR-433' },
  { bereich: 'vorsorge', sektion: 'spousal-representation', feld: 'spousalRepresentationObjectionSince', unterfeld: null, art: 'feld', adr: 'U2-ADR-433' },
  { bereich: 'vorsorge', sektion: 'spousal-representation', feld: 'spousalObjectionRegistered', unterfeld: null, art: 'feld', adr: 'U2-ADR-433' },
  { bereich: 'vorsorge', sektion: 'spousal-representation', feld: 'spousalObjectionRegisterNumber', unterfeld: null, art: 'feld', adr: 'U2-ADR-433' },
  // Personenstandsurkunden (27.09.2026, Stufe 89): die Ablageorte, bisher eigene Felder der Situation Erbfall, als Kennungen
  // (eine nicht öffentliche Probe).
  { bereich: 'identitaet', sektion: 'civil-status-certificates', feld: 'birthCertificateStorage', unterfeld: null, art: 'feld', adr: 'U2-ADR-439' },
  { bereich: 'identitaet', sektion: 'civil-status-certificates', feld: 'marriageCertificateStorage', unterfeld: null, art: 'feld', adr: 'U2-ADR-439' },
  { bereich: 'identitaet', sektion: 'civil-status-certificates', feld: 'familyRegisterBookStorage', unterfeld: null, art: 'feld', adr: 'U2-ADR-439' },
  // Verständigung und Unterstützung (27.09.2026, Produktentscheidung): eigene Gruppe, fünf Felder
  // (k3-verstaendigung-notfallkarte (intern)).
  { bereich: 'vorsorge', sektion: 'communication-support', feld: 'communicationLanguage', unterfeld: null, art: 'feld', adr: 'U2-ADR-438' },
  { bereich: 'vorsorge', sektion: 'communication-support', feld: 'communicationSupport', unterfeld: null, art: 'feld', adr: 'U2-ADR-438' },
  { bereich: 'vorsorge', sektion: 'communication-support', feld: 'supportPerson', unterfeld: null, art: 'feld', adr: 'U2-ADR-438' },
  { bereich: 'vorsorge', sektion: 'communication-support', feld: 'whatHelpsMe', unterfeld: null, art: 'feld', adr: 'U2-ADR-438' },
  { bereich: 'vorsorge', sektion: 'communication-support', feld: 'doNotInform', unterfeld: null, art: 'feld', adr: 'U2-ADR-438' },
  // Vorausplanung für den Notfall (15.12.2026): eigene Gruppe in Vorsorge & Recht (U2-ADR-534).
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpConversationDate', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpConversationFacilitator', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpInvolvedPersons', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpTreatmentGoal', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpResuscitation', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpHospitalAdmission', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpIntensiveCare', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpInvasiveVentilation', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpFurtherOrders', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpPhysician', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpPhysicianIdentifier', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpPhysicianSignedOn', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpPersonSignedOn', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpNextReview', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  { bereich: 'vorsorge', sektion: 'emergency-care-plan', feld: 'ecpStorageLocation', unterfeld: null, art: 'feld', adr: 'U2-ADR-534' },
  // NFD-Lücken (29.09.2026, v835): Schwangerschaft und Weglaufgefährdung nach dem Notfalldatensatz der gematik
  // (nfd-luecken (intern)).
  { bereich: 'gesundheit', sektion: 'notfall-aerzte', feld: 'pregnancy', unterfeld: null, art: 'feld', adr: 'U2-ADR-455' },
  { bereich: 'gesundheit', sektion: 'notfall-aerzte', feld: 'pregnancyEstimatedDueDate', unterfeld: null, art: 'feld', adr: 'U2-ADR-455' },
  { bereich: 'gesundheit', sektion: 'notfall-aerzte', feld: 'wanderingRisk', unterfeld: null, art: 'feld', adr: 'U2-ADR-455' },
  { bereich: 'gesundheit', sektion: 'notfall-aerzte', feld: 'wanderingRiskDetails', unterfeld: null, art: 'feld', adr: 'U2-ADR-455' },
  // Festlegungen der Patientenverfügung (28.09.2026): die Schritte des Assistenten als Felder, abgeleitet aus PV_BMJ.steps
  // (eine nicht öffentliche Probe).
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'applicableSituations', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'ownAdditionalSituation', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'lifeSustainingMeasures', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'painAndSymptomTreatment', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'acceptsLifeShorteningFromPain', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'artificialNutritionAndHydration', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'resuscitationInDescribedSituations', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'emergencyDoctorNotified', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'resuscitationInAllCases', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'artificialVentilation', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'dialysis', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'antibiotics', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'bloodAndBloodProducts', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'placeOfTreatmentOrDeath', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'supportFromThesePersons', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'supportFromChurchOrCommunity', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'hospiceSupport', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'confidentialityWaiverFor', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'whoseViewMattersIfUnregulated', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'whoseViewMattersOtherPersonName', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'whoseViewMattersIfDeviatingWill', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'whoseViewMattersIfDeviatingOther', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'personalValuesOrFurtherDocuments', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'organDonationDecision', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'priorityIfOrganDonationConflict', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'waivesFurtherMedicalInformation', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'informationOrCounsellingReceived', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'counsellingBy', unterfeld: null, art: 'feld', adr: 'U2-ADR-459' },   // „beraten lassen durch“, zweite Lücke von BMJ 2.12 (Wort der Gegenlesung 01.10.2026)
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'validityDuration', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  { bereich: 'vorsorge', sektion: 'living-will-decisions', feld: 'validityDurationDeadline', unterfeld: null, art: 'feld', adr: 'U2-ADR-440' },
  // U2-ADR-467 (Schema 91) — die Anschrift der Identität in vier Teilen; die zwei bisherigen Zeilen bleiben stehen.
  { bereich: 'identitaet', sektion: 'person', feld: 'street', unterfeld: null, art: 'feld', adr: 'U2-ADR-467' },
  { bereich: 'identitaet', sektion: 'person', feld: 'houseNumber', unterfeld: null, art: 'feld', adr: 'U2-ADR-467' },
  { bereich: 'identitaet', sektion: 'person', feld: 'postalCode', unterfeld: null, art: 'feld', adr: 'U2-ADR-467' },
  { bereich: 'identitaet', sektion: 'person', feld: 'city', unterfeld: null, art: 'feld', adr: 'U2-ADR-467' },
  // Bereichsgerüst Z04 (31.10.2026): das Ausweichfeld der Zusammenführung des Netto-Einkommens (assets.yourOwnIncomeNetMonthly →
  // education.netMonthlyIncome); die vier wirtschaftlichen Felder oben und die übrigen sieben Felder von assets laufen über FELD_UMZUEGE.
  { bereich: 'finance', sektion: 'einkommen-belastungen', feld: 'formerNetMonthlyIncome', unterfeld: null, art: 'feld', adr: 'U2-ADR-517' },
  // U2-ADR-471 (Schema 92) — die Anschrift des Ablageorts am Vorsorge-Instrument in vier Teilen, für die KBV-Patientenkurzakte.
  { bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld: 'storageStreet', art: 'feld', adr: 'U2-ADR-471' },
  { bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld: 'storageHouseNumber', art: 'feld', adr: 'U2-ADR-471' },
  { bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld: 'storagePostalCode', art: 'feld', adr: 'U2-ADR-471' },
  { bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld: 'storageCity', art: 'feld', adr: 'U2-ADR-471' },
  { bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld: 'attachedDocument', art: 'feld', adr: 'U2-ADR-013' },
  // U2-ADR-518 — Forschungsentscheidungen als Liste in Gesundheit, Datenspende nach dem Tod an der Patientenverfügung
  // (forschungsentscheidungen-und-datenspende-tod (intern)).
  { bereich: 'health', sektion: 'notfall-aerzte', feld: 'researchDecisions', unterfeld: null, art: 'feld', adr: 'U2-ADR-518' },
  ...['kind', 'institution', 'declaredOn', 'scope', 'validUntil', 'storedUntil', 'withdrawalRoute', 'status'].map((unterfeld) =>
    ({ bereich: 'health', sektion: 'notfall-aerzte', feld: 'researchDecisions', unterfeld, art: 'feld', adr: 'U2-ADR-518' })),
  ...['postMortemDataDonation', 'postMortemDataDonationScope', 'postMortemDataDonationExcluded', 'postMortemDataDonationTrustee',
    'postMortemDataHolders'].map((unterfeld) =>
    ({ bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld, art: 'feld', adr: 'U2-ADR-518' })),
  // U2-ADR-465 — Mietkosten, Mietzuschuss, beruflich genutzte Fläche sowie Mitbewohner und Untermieter an der Hauptwohnung
  // (Wohngeld-Durchstich, Feldregister; tests/wohnen-miete-angaben.test.js).
  ...['heatingCostsInRent', 'hotWaterCostsInRent', 'garageCostsInRent', 'parkingSpaceCostsInRent', 'serviceChargeFlatRate',
    'householdEnergyCosts', 'costsPaidToThirdParties', 'rentSubsidyProvider', 'rentSubsidyAmount', 'rentSubsidyFrom',
    'rentSubsidyUntil', 'commercialUseArea', 'subtenants'].map((feld) =>
    ({ bereich: 'housing', sektion: 'wohnen-haupt', feld, unterfeld: null, art: 'feld', adr: 'U2-ADR-465' })),
  ...['subtenantRelationship', 'subtenantRoomSize', 'mainResidence', 'mainResidenceSince', 'subtenantServiceCharges'].map((unterfeld) =>
    ({ bereich: 'housing', sektion: 'wohnen-haupt', feld: 'subtenants', unterfeld, art: 'feld', adr: 'U2-ADR-465' })),
  // U2-ADR-465 Nr. 35 — Angaben der Meldebehörde bei der Anmeldung: Einzugsdatum, Wohnungsgeber als Eigentümer,
  // Name des Eigentümers, Zuordnungsmerkmal der elektronischen Bestätigung, Doktorgrad (tests/wohnsitz-anmeldung-felder.test.js).
  ...['moveInDate', 'landlordIsOwner', 'ownerName', 'landlordConfirmationCode'].map((feld) =>
    ({ bereich: 'housing', sektion: 'wohnen-haupt', feld, unterfeld: null, art: 'feld', adr: 'U2-ADR-465' })),
  { bereich: 'identity', sektion: 'person', feld: 'academicDegree', unterfeld: null, art: 'feld', adr: 'U2-ADR-465' },
  // U2-ADR-465 Nr. 35 — die Meldebescheinigung als Datei aus den Dokumenten, an der Hauptwohnung (16.11.2026).
  { bereich: 'housing', sektion: 'wohnen-haupt', feld: 'registrationCertificate', unterfeld: null, art: 'feld', adr: 'U2-ADR-465' },
  // U2-ADR-527 — Nachweise für eine Ermäßigung: die Liste und ihre drei Unterfelder (16.11.2026).
  { bereich: 'socialInsurance', sektion: 'schwerbehinderung-pflege', feld: 'reducedRateProofs', unterfeld: null, art: 'feld', adr: 'U2-ADR-527' },
  ...['reductionPurpose', 'reductionValidUntil', 'document'].map((unterfeld) =>
    ({ bereich: 'socialInsurance', sektion: 'schwerbehinderung-pflege', feld: 'reducedRateProofs', unterfeld, art: 'feld', adr: 'U2-ADR-527' })),
  { bereich: 'pets', sektion: 'pets', feld: 'pets', unterfeld: 'chipNumber', art: 'feld', adr: 'U2-ADR-479' },
  { bereich: 'pets', sektion: 'pets', feld: 'pets', unterfeld: null, art: 'zeile', adr: 'U2-ADR-479' },
  { bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld: 'organDonationDecisionPerson', art: 'feld', adr: 'U2-ADR-440' },   // Organspende, Entscheidung übertragen (§ 2 Abs. 2 S. 1, § 4 Abs. 3 TPG)
  { bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld: 'organDonationRestriction', art: 'feld', adr: 'U2-ADR-199' },   // Organspende, Art der Einschränkung (§ 2 Abs. 2 S. 2 TPG)
  // Schema 111 (07.12.2026) — Impfungen als Liste nach dem Muster Skalar zu Liste: die drei Unterfelder der Liste.
  ...['vaccine', 'date', 'doseNumber'].map((unterfeld) =>
    ({ bereich: 'health', sektion: 'notfall-aerzte', feld: 'vaccinations', unterfeld, art: 'feld', adr: 'U2-ADR-104' })),
  // Schema 113 (14.12.2026) — Impfpass: Erkrankung, Charge, Hersteller und wer geimpft hat als weitere Unterfelder der Impfliste.
  ...['targetDisease', 'lotNumber', 'manufacturer', 'performer'].map((unterfeld) =>
    ({ bereich: 'health', sektion: 'notfall-aerzte', feld: 'vaccinations', unterfeld, art: 'feld', adr: 'U2-ADR-104' })),
  // Schema 116 (25.12.2026) — Implantate und Geräte als Liste, derselbe Umzug: die drei Unterfelder der Liste.
  ...['device', 'since', 'typeDesignation'].map((unterfeld) =>
    ({ bereich: 'health', sektion: 'notfall-aerzte', feld: 'implantsProsthesesPacemakers', unterfeld, art: 'feld', adr: 'U2-ADR-104' })),
  // U2-ADR-424, Nachtrag 22.12.2026 — Arztrechnungen als Liste im Bereich Finanzen: das Listenfeld und seine Unterfelder.
  { bereich: 'finance', sektion: 'konten-steuern-vorsorge', feld: 'medicalInvoices', unterfeld: null, art: 'feld', adr: 'U2-ADR-424' },
  ...['invoiceIssuer', 'invoiceNumber', 'invoiceDate', 'treatedPerson', 'treatmentFrom', 'treatmentUntil', 'invoiceAmount', 'currency',
    'dueOn', 'paidOn', 'submittedToInsurerOn', 'submittedToFurtherPayerOn', 'reimbursedAmount', 'taxEarmarked'].map((unterfeld) =>
    ({ bereich: 'finance', sektion: 'konten-steuern-vorsorge', feld: 'medicalInvoices', unterfeld, art: 'feld', adr: 'U2-ADR-424' })),
  // Verwahrung und Zentrales Testamentsregister am Testament und Erbvertrag (§ 78d BNotO, § 1 ZTRV), ePA und Widerspruch (§ 344 SGB V), Wunsch für die Online-Konten.
  ...['custodyAt', 'custodyOffice', 'custodyRegisterNumber', 'depositCertificateLocation', 'registeredInCentralWillRegister', 'centralWillRegisterNumber'].map((unterfeld) =>
    ({ bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld, art: 'feld', adr: 'U2-ADR-410' })),
  ...['electronicPatientRecordStatus', 'electronicPatientRecordObjectedFunctions', 'electronicPatientRecordObjectionDetails'].map((feld) =>
    ({ bereich: 'health', sektion: 'notfall-aerzte', feld, unterfeld: null, art: 'feld', adr: 'U2-ADR-410' })),
  ...['digitalEstateWish', 'digitalEstateRecipient'].map((feld) =>
    ({ bereich: 'administration', sektion: 'geraete-digitale-zugaenge', feld, unterfeld: null, art: 'feld', adr: 'U2-ADR-410' })),
  // Testamentsvollstreckung (§§ 2197, 2202 BGB), Vertragspartner und Hinweis zum Erbvertrag (§ 2276 BGB).
  ...['contractPartners', 'executorNamed', 'executor', 'executorSubstitute', 'contractOfInheritanceNotarial'].map((unterfeld) =>
    ({ bereich: 'advanceCare', sektion: 'meine-vorsorge', feld: 'provisionInstruments', unterfeld, art: 'feld', adr: 'U2-ADR-410' })),
]);

// Sicht 1 — der eingefrorene BEREICHSBESTAND: benannte Feld-Stellen, nie Array-Positionen.
function stellenImBestand() {
  return ZUWACHS.filter((z) => z.art === 'feld')
    .map((z) => z.bereich + '#' + z.sektion + '.' + z.feld + (z.unterfeld ? '/' + z.unterfeld : ''));
}

// Sicht 2 — der eingefrorene REFERENZDEPOT-EXPORT: dort wohnen Werte unter `sektoren[bereich][feld]`.
// Ein Unterfeld hat dort keinen eigenen Schlüssel — es steckt in den Zeilen seines Trägerfelds und
// wird über dessen 'zeile'-Eintrag mitgedeckt.
function neueFelderImExport() {
  return ZUWACHS.filter((z) => z.art === 'feld' && !z.unterfeld).map((z) => z.bereich + '.' + z.feld);
}
function gewachseneListenImExport() {
  return ZUWACHS.filter((z) => z.art === 'zeile').map((z) => z.bereich + '.' + z.feld);
}

module.exports = { ZUWACHS, stellenImBestand, neueFelderImExport, gewachseneListenImExport };
