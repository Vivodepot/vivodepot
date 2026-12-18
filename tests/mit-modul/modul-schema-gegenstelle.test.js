'use strict';
/* Rot-Beweis: je Richtung im Helfer (gleichlaufProben, Test „·Rot-Beweis“) an einem verfälschten Schema. */
/* Gleichlauf docs/gegenstelle-modul/gegenstelle-modul-schema.json ↔ gegenstelleModulPruefen (Austausch-Brücke, U2-ADR-512 Nachtrag).
   Regeln und Begründung: tests/mit-modul/helfer/modul-schema-gleichlauf.js. */
const { gleichlaufProben } = require('./helfer/modul-schema-gleichlauf.js');

const basis = { modulTyp: 'gegenstelle', moduleVersion: 1, id: 'probe/gegenstelle', name: 'Gegenstelle der Probe',
  basis: 'https://gegenstelle.example/fhir', anmeldung: 'smart-backend', registrierung: 'register-client',
  scope: 'system/DocumentReference.c', transport: 'mhd-iti-105', dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: ['http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr'] }] };
const mit = (x) => ({ ...basis, ...x });
const ohne = (k) => { const m = { ...basis }; delete m[k]; return m; };

gleichlaufProben({
  typ: 'gegenstelle',
  positiv: [
    ['eine Gegenstelle', basis],
    ['ohne modulTyp', ohne('modulTyp')],
    ['drei Dokumentarten, zwei Scopes', mit({ dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: ['http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr'] }, { code: '60591-5', anzeige: 'Patientenkurzakte', profile: ['http://hl7.eu/fhir/eps/StructureDefinition/bundle-eu-eps', 'http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips'] }, { code: '11502-2', anzeige: 'Laborbefund', profile: ['http://hl7.eu/fhir/laboratory/StructureDefinition/Bundle-eu-lab'] }], scope: 'system/DocumentReference.c system/DocumentReference.write' })],
    ['Basis mit Port, Registrierung mit Pfad', mit({ basis: 'https://gegenstelle.example:8443/r4/', registrierung: 'auth/register' })],
    ['mit Einlass-Marken', mit({ herkunft: 'probe', appVersion: 'v1', ungeprueft: false, eingelassenAm: '2026-11-29', anbieterId: 'a', anbieterIdGeprueft: true, pruefstufe: 'intern' })],
  ],
  negativ: [
    ['kein Objekt', null, 'kein-objekt'],
    ['mit Zugangsdaten', mit({ clientSecret: 'x' }), 'unbekannter-schluessel'],
    ['mit privatem Schlüssel', mit({ jwk: { kty: 'EC', d: 'x' } }), 'unbekannter-schluessel'],
    ['ohne moduleVersion', ohne('moduleVersion'), 'moduleVersion'],
    ['moduleVersion 2', mit({ moduleVersion: 2 }), 'moduleVersion'],
    ['ohne id', ohne('id'), 'id'],
    ['id mit Großbuchstaben', mit({ id: 'Probe/Stelle' }), 'id'],
    ['id zu lang', mit({ id: 'a'.repeat(121) }), 'id'],
    ['ohne Name', ohne('name'), 'name'],
    ['Name nur Leerzeichen', mit({ name: '   ' }), 'name'],
    ['Name mit Klammer', mit({ name: '<b>Stelle</b>' }), 'name'],
    ['Name zu lang', mit({ name: 'x'.repeat(121) }), 'name'],
    ['Basis über http', mit({ basis: 'http://gegenstelle.example/fhir' }), 'basis'],
    ['Basis mit Zugangsdaten', mit({ basis: 'https://nutzer:pw@gegenstelle.example/fhir' }), 'basis'],
    ['Basis mit Abfrage', mit({ basis: 'https://gegenstelle.example/fhir?x=1' }), 'basis'],
    ['Basis mit Anker', mit({ basis: 'https://gegenstelle.example/fhir#a' }), 'basis'],
    ['Basis mit Leerzeichen', mit({ basis: 'https://gegenstelle.example/f hir' }), 'basis'],
    ['andere Anmeldung', mit({ anmeldung: 'client-secret' }), 'anmeldung'],
    ['Registrierung absolut', mit({ registrierung: 'https://fremd.example/register' }), 'registrierung'],
    ['Registrierung mit Punkt-Punkt am Anfang', mit({ registrierung: '../register' }), 'registrierung'],
    ['Scope zum Lesen', mit({ scope: 'system/DocumentReference.rs' }), 'scope'],
    ['Scope mit doppeltem Leerzeichen', mit({ scope: 'system/DocumentReference.c  system/DocumentReference.write' }), 'scope'],
    ['ohne Scope', ohne('scope'), 'scope'],
    ['anderer Transport', mit({ transport: 'xds' }), 'transport'],
    ['keine Dokumentart', mit({ dokumentarten: [] }), 'dokumentarten'],
    ['Dokumentart nur als Code (Form vor dem 13.12.2026)', mit({ dokumentarten: ['18842-5'] }), 'dokumentarten'],
    ['Dokumentart ohne Profil', mit({ dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: [] }] }), 'dokumentarten'],
    ['Profil ohne StructureDefinition', mit({ dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: ['http://hl7.eu/fhir/hdr/bundle-eu-hdr'] }] }), 'dokumentarten'],
    ['Profil mit Fassung', mit({ dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: ['http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr|1.0.0'] }] }), 'dokumentarten'],
    ['Code in fremder Form', mit({ dokumentarten: [{ code: 'Entlassbrief', anzeige: 'Entlassbrief', profile: ['http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr'] }] }), 'dokumentarten'],
    ['Anzeige mit Klammer', mit({ dokumentarten: [{ code: '18842-5', anzeige: '<b>x</b>', profile: ['http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr'] }] }), 'dokumentarten'],
    ['Dokumentart mit weiterem Feld', mit({ dokumentarten: [{ code: '18842-5', anzeige: 'Entlassbrief', profile: ['http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr'], muster: '.*' }] }), 'dokumentarten'],
  ],
});
