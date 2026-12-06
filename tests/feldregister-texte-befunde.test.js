'use strict';
/* Fünf Feldtexte aus der Durchsicht des Feldregisters (02.12.2026), je Befund eine Probe, DE und EN, gelesen aus den Sprachmodulen und dem
   Kern, wie er gebaut wird. Keine Kennung ändert sich; (1) bringt eine Option dazu.
     (1) Namenswahl nach der Ehe: die Option Doppelname aus beiden Namen (§ 1355 Abs. 2 Nr. 3 BGB) steht im Kern und im Text.
     (2) Aufenthaltstitel — Art: der Hinweis schließt die unbefristeten Titel des Vorschlags (Niederlassungserlaubnis) nicht aus.
     (3) Pflichten der Branche: das Label ist sachlich, ohne Anrede.
     (4) housing.noticeDate: das Label bleibt auf dem eingefrorenen Wortlaut „Kündigungstermin“ (U2-ADR-320); die Wizard-Frage
         „Datum der Kündigung der bisherigen Wohnung“ erklärt es. Eine Änderung des eingefrorenen Werts ist ein ADR-Fall.
     (5) Pro-Labels geschlechtergerecht, ohne Stern (Begründung an der Probe unten).
   Rot-Beweis: gegen den Stand vor der Änderung (Basis der Änderung) sind die Proben (1), (2), (3) und (5) rot; (4) hält den Bestand. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const T = (d) => path.join(__dirname, '..', 'tools', d);
const texte = (d) => JSON.parse(fs.readFileSync(T(d), 'utf8')).texte;
const DE = ['textsatz-de-modul.json'];
const EN = ['textsatz-en-modul.json'];

const { ladeKern } = require('./load-kern.js');

test('(1) Namenswahl nach der Ehe trägt die Option Doppelname, im gebauten Kern und im Textsatz DE/EN', () => {
  const { V } = ladeKern();
  const f = V.feldDefFuer('identity', 'choiceOfNameAfterMarriage');
  assert.deepEqual(f.optionen.map((o) => o.wert), ['ehename_meiner', 'ehename_partner', 'doppelname', 'eigener_name', 'begleitname']);
  const k = 'identity.choiceOfNameAfterMarriage/doppelname.label';
  for (const d of DE) assert.equal(texte(d)[k], 'gemeinsamer Ehename als Doppelname aus beiden Namen', d);
  for (const d of EN) assert.equal(texte(d)[k], 'shared married name as a double-barrelled name from both names', d);
});

test('(2) der Hinweis zum Aufenthaltstitel schließt die unbefristete Niederlassungserlaubnis nicht aus', () => {
  const k = 'identity.residencePermitType.hint';
  for (const d of DE) {
    assert.equal(texte(d)[k], 'Nur bei einem Aufenthaltstitel, befristet oder unbefristet.', d);
    assert.match(texte(d)['feld.residencePermitType.vorschlaege'], /Niederlassungserlaubnis/, d);
  }
  for (const d of EN) assert.equal(texte(d)[k], 'Only with a residence title, temporary or permanent.', d);
});

test('(3) das Label der Branchenpflichten ist sachlich, ohne Anrede', () => {
  const k = 'pro-aufbewahrung-ordnung.tpl_branchenpflicht.label';
  for (const d of DE) {
    assert.equal(texte(d)[k], 'Pflichten der Branche (z. B. Aufbewahrung)', d);
    assert.doesNotMatch(texte(d)[k], /\b(Ihr|Ihre|Ihrer|Sie)\b/, d);
  }
  for (const d of EN) {
    assert.equal(texte(d)[k], 'Industry obligations (e.g. record retention)', d);
    assert.doesNotMatch(texte(d)[k], /\byour\b/i, d);
  }
});

test('(4) Kündigungstermin: das Feld-Label bleibt auf dem eingefrorenen Wortlaut (U2-ADR-320), Wizard-Label gleich, DE und EN', () => {
  // Eine Änderung des eingefrorenen Werts ist ein ADR-Fall, keine Textänderung; bis dahin trägt die Wizard-Frage die Erklärung.
  for (const d of DE) {
    assert.equal(texte(d)['housing.noticeDate.label'], 'Kündigungstermin', d);
    assert.equal(texte(d)['wizard:umzwiz.noticeDate.label'], 'Kündigungstermin', d);
    assert.match(texte(d)['wizard:umzwiz.noticeDate.frage'], /^Datum der Kündigung /, d);
  }
  for (const d of EN) {
    assert.equal(texte(d)['housing.noticeDate.label'], 'Notice date', d);
    assert.equal(texte(d)['wizard:umzwiz.noticeDate.label'], 'Notice date', d);
  }
});

/* (5) Geschlechtergerechte Labels nach dem Style Guide, Abschnitt Sprache & Schreibweise (kein Stern, Funktion statt Person, sonst
   Doppelnennung), und der U2-Spezifikation (geschlechtergerechte Labels). Gruppentitel bleiben bei höchstens 28 Zeichen; als
   Doppelform gilt nur „Inhaberin oder Inhaber“. Nur DE; EN bleibt. */
test('(5) die Pro-Labels zu Kundschaft, Lieferbetrieben, Inhaberschaft und Gesellschaft sind geschlechtergerecht, ohne Stern', () => {
  const SOLL = {
    'pro-geschaeftsbeziehungen#kunden-und-lieferanten.label': 'Kundschaft, Lieferbetriebe',
    'pro-geschaeftsbeziehungen.tpl_key_customers.label': 'Wichtigste Kundschaft',
    'pro-geschaeftsbeziehungen.tpl_key_suppliers.label': 'Lieferbetriebe, Dienstleistungen und Kooperationen',
    'pro-register-meldungen.tpl_public_customer_routing_ids.label': 'Leitweg-IDs der öffentlichen Kundschaft',
    'pro-gesellschaft-nachfolge#gesellschafter-und-anteile.label': 'Beteiligte und Anteile',
    'pro-finanzen-verbindlichkeiten.tpl_cards_and_payment_services/tpl_holder_or_account.label': 'Konto, Inhaberin oder Inhaber',
    'pro-finanzen-verbindlichkeiten.tpl_bankverbindung/tpl_vollmacht_inhaber.label': 'Inhaberin oder Inhaber der Vollmacht',
    'pro-register-meldungen.tpl_genehmigung_oder_berufsrechtliche_zulassung/tpl_inhaber.label': 'Inhaberin oder Inhaber',
    'pro-finanzen-verbindlichkeiten.tpl_vertrag_mit_kontrollwechsel_klausel.label': 'Vertrag, der bei Wechsel der Inhaberschaft endet oder sich ändert',
  };
  for (const d of DE) {
    const t = texte(d);
    for (const [k, v] of Object.entries(SOLL)) assert.equal(t[k], v, d + ' ' + k);
    for (const [k, v] of Object.entries(t)) {
      if (!/\.label$/.test(k) || typeof v !== 'string') continue;
      assert.doesNotMatch(v, /\*in|\*innen|:innen|_innen|[a-z]Innen\b/, d + ' ' + k);
    }
  }
  // Das EN-Label der Vollmacht folgt der neuen deutschen Fassung (B04: kein englischer Text auf altem deutschem Stand).
  const EN_BLEIBT = { 'pro-geschaeftsbeziehungen#kunden-und-lieferanten.label': 'Customers and suppliers',
    'pro-finanzen-verbindlichkeiten.tpl_bankverbindung/tpl_vollmacht_inhaber.label': 'Holder of the power of attorney',
    'pro-register-meldungen.tpl_genehmigung_oder_berufsrechtliche_zulassung/tpl_inhaber.label': 'Holder' };
  for (const d of EN) for (const [k, v] of Object.entries(EN_BLEIBT)) assert.equal(texte(d)[k], v, d + ' ' + k);
});
