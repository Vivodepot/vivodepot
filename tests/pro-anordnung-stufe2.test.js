'use strict';
/* Pro, zweite Stufe des Bereichs-Umbaus, Anordnung (01.11.2026): wo Karten, Angaben und Gruppen stehen.
   Gemessen am gebauten Produkt (pro-de, pro-en), nicht an einer Abschrift der Quellen:
   - P11: die Karten der Auszüge und Vorlagen stehen nicht mehr oben in „Vollmachten“, sondern im eigenen Eintrag „Auszüge und
     Vorlagen“ unter „Austausch und Überblick“; die Suche findet jede Vorlage weiter. In Privat bleibt das Regal im Bereich.
   - P14: eine Zusammenstellung (Anlass) zeigt oben nur gefüllte Angaben, ohne Bereichsnamen in Klammern; die leeren stehen im
     aufklappbaren Block „Noch offen: N Angaben“ (EN „Still open: N entries“), je Bereich unter einer Zwischenüberschrift.
   - P15: im Anlass „Nachfolge“ kommt die geplante Übergabe zuerst, „Im Todesfall“ steht danach als eigener Abschnitt.
   - P23: „Nicht zu benachrichtigende Personen“ steht am Ende der Gruppe, hinter „Wer zuerst informiert wird“, mit Hinweis.
   - P25: Satz und Ablageort der Vorsorgevollmacht stehen in der Gruppe „Ihre persönliche Vorsorge“; die Knöpfe zu Patienten- und
     Betreuungsverfügung stehen dort, sobald das Rezept die Dokument-Module trägt.
   Rot-Beweis: die Prüfungen laufen als Funktionen auch gegen Markup im alten Zuschnitt (letzter Block) und müssen dort fehlschlagen. */
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');

const REPO = path.join(__dirname, '..');
const PW = 'probe-passwort-anordnung-stufe2-2026-11-01';
const VOLLMACHTEN = 'pro-vertretung-vollmachten';
const KONTAKTE = 'pro-kontakte-vertretungsplan';
const lesen = (rel) => JSON.parse(fs.readFileSync(path.join(REPO, rel), 'utf8'));
const inhalt = (k) => String(k.document.getElementById('content').innerHTML);
async function kern(slug) {
  const k = kernAus(produktHtml(slug));
  await k.V.depotAnlegen(PW);
  return k;
}
const TEXT = {
  'pro-de': { gruppe: 'Ihre persönliche Vorsorge', satz: 'Wenn Sie nicht handeln können, müssen Vertretung und Bank wissen, wer für Sie persönlich entscheidet.',
    offen: /Noch offen: (\d+) Angaben/, todesfall: 'Im Todesfall', hinweis: 'Wen Ihre Vertretung nicht von sich aus informieren soll.', eintrag: 'Auszüge und Vorlagen' },
  'pro-en': { gruppe: 'Your personal arrangements', satz: 'If you cannot act yourself, your stand-in and your bank need to know who decides for you personally.',
    offen: /Still open: (\d+) entries/, todesfall: 'In the event of death', hinweis: 'Whom your representative should not contact on their own initiative.', eintrag: 'Extracts and templates' },
};

/* ── Prüfungen als Funktionen auf Markup (auch für den Rot-Beweis) ───────────────────────────────────── */
const kartenIn = (html) => [...html.matchAll(/data-modul-karte="([^"]+)"/g)].map((m) => m[1]);
const hatRegal = (html) => /class="regal"/.test(html);
function gruppeHtml(html, id) {
  const i = html.indexOf('id="sek-' + id + '"');
  if (i < 0) return null;
  const j = html.indexOf('<div class="sektion', i + 10);
  return html.slice(i, j < 0 ? html.length : j);
}
function offenBlock(html) {
  const i = html.indexOf('data-situation-offen="1"');
  if (i < 0) return null;
  return html.slice(i, html.indexOf('</details>', i));
}
const obenOhneOffenBlock = (html) => { const i = html.indexOf('data-situation-offen="1"'); return i < 0 ? html : html.slice(0, i); };
const reihenfolge = (html, ids) => ids.map((id) => html.indexOf('data-feld="' + id + '"'));

for (const slug of ['pro-de', 'pro-en']) {
  const T = TEXT[slug];

  test('[P11·' + slug + '] „Vollmachten“ trägt kein Regal der Auszüge mehr', async () => {
    const k = await kern(slug);
    k.V.renderSektor(VOLLMACHTEN);
    const h = inhalt(k);
    assert.deepEqual(kartenIn(h), [], 'keine Auszugskarte im Bereich');
    assert.equal(hatRegal(h), false, 'kein Regal im Bereich');
    assert.ok(h.includes('id="sek-wer-darf-handeln"'), 'Vorbedingung: der Bereich steht da');
  });

  test('[P11·' + slug + '] der Eintrag „' + T.eintrag + '“ steht unter „Austausch und Überblick“ und zeigt dieselben Karten, die sich öffnen', async () => {
    const k = await kern(slug);
    const V = k.V;
    assert.equal(V.auszuegeEintragAngezeigt(), true);
    V.renderSidebar();
    const sb = String(k.document.getElementById('sidebar').innerHTML);
    const gruppe = sb.slice(sb.indexOf('nav-gruppe-austausch'));
    assert.ok(gruppe.includes('data-auszuege="1"'), 'Eintrag in der Gruppe Austausch');
    assert.ok(gruppe.includes(T.eintrag), 'Beschriftung ' + T.eintrag);
    V.oeffneAuszuege();
    const h = inhalt(k);
    const ids = new Set(kartenIn(h));
    assert.ok(ids.size >= 8, 'mindestens die acht Karten, gezählt ' + ids.size);
    for (const id of ['pro-auszug-bank', 'pro-auszug-steuerberatung', 'pro-geschaeftsfuehrerin-notfallmappe', 'pro-vorlage-kunden-informieren']) {
      assert.ok(ids.has(id), id + ' steht da');
    }
    const sicht = k.document.querySelector('[data-modul-karte="pro-auszug-bank"]');
    assert.equal(typeof sicht.onclick, 'function', 'die Karte ist verdrahtet');
  });

  test('[P11·' + slug + '] die Suche findet jede Vorlage weiter', async () => {
    const k = await kern(slug);
    const ziele = k.V._sucheKatalogAufbauen().filter((z) => z.quelle === 'vorlage').map((z) => z.vorlage);
    for (const id of ['pro-auszug-bank', 'pro-auszug-steuerberatung', 'pro-geschaeftsfuehrerin-notfallmappe', 'pro-vorlage-belegschaft-informieren']) {
      assert.ok(ziele.includes(id), id + ' ist ein Suchziel');
    }
  });

  test('[P14·' + slug + '] leeres Depot: oben keine Zeile „nicht hinterlegt“, darunter „Noch offen“ mit der richtigen Zahl', async () => {
    const k = await kern(slug);
    k.V.renderSituation('pro-vertretung');
    const h = inhalt(k);
    const block = offenBlock(h);
    assert.ok(block, 'der Block „Noch offen“ steht da');
    const oben = obenOhneOffenBlock(h);
    assert.equal(/nicht hinterlegt|not recorded|not entered/i.test(oben.replace(/<[^>]*>/g, ' ')) && /class="leer"/.test(oben), false, 'oben keine leere Angabe');
    assert.equal(/class="leer"/.test(oben), false, 'oben kein Leer-Zustand');
    assert.equal(/quelle-tag/.test(h), false, 'kein Bereichsname in Klammern an einem Feld');
    const n = Number((block.match(T.offen) || [])[1]);
    const zeilen = (block.match(/data-klick-sektor=/g) || []).length;
    assert.ok(n > 0 && n === zeilen, 'die Zahl stimmt mit den Zeilen überein: ' + n + ' / ' + zeilen);
    assert.ok(/<h4[^>]*>[^<]+<\/h4>/.test(block), 'Zwischenüberschrift je Bereich');
    assert.equal(/<details[^>]* open/.test(block.slice(0, 80)), false, 'der Block ist zugeklappt');
    // Gegenrechnung aus der Quelle: jede Angabe der Zusammenstellung ist offen oder gefüllt, die Summe ist die Zahl der Einträge mit Bereichsfeld.
    const quelle = lesen('tools/templates/vivodepot-pro-situationen-' + (slug === 'pro-de' ? 'de' : 'en') + '.json').situationen['pro-vertretung'];
    const eintraege = quelle.bloecke.flatMap((b) => b.eintraege).filter((e) => e.quelle).length;
    assert.ok(n <= eintraege && n >= eintraege - 3, 'Zahl der offenen Angaben liegt an der Zahl der Einträge (' + n + ' von ' + eintraege + ')');
  });

  test('[P14·' + slug + '] eine gefüllte Angabe steht oben und zählt nicht mehr als offen', async () => {
    const k = await kern(slug);
    k.V.renderSituation('pro-vertretung');
    const vorher = Number((offenBlock(inhalt(k)).match(T.offen) || [])[1]);
    const d = k.V.getData();
    d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Probe' });
    k.V.setData(d);
    k.V.renderSituation('pro-vertretung');
    const h = inhalt(k);
    const oben = obenOhneOffenBlock(h);
    assert.ok(oben.includes('data-klick-feld="givenName"'), 'die gefüllte Angabe steht oben');
    assert.ok(oben.includes('Probe'), 'mit ihrem Wert');
    const nachher = Number((offenBlock(h).match(T.offen) || [])[1]);
    assert.equal(nachher, vorher - 1, 'die Zahl sinkt um eins');
    assert.equal(offenBlock(h).includes('data-klick-feld="givenName"'), false, 'und sie steht nicht im Block „Noch offen“');
  });

  test('[P15·' + slug + '] Nachfolge: erst die Übergabe, „' + T.todesfall + '“ danach als eigener Abschnitt', async () => {
    const k = await kern(slug);
    k.V.renderSituation('pro-nachfolge');
    const h = inhalt(k);
    const titel = [...h.matchAll(/<h3 class="sektion-titel">([^<]*)<\/h3>/g)].map((m) => m[1]);
    assert.equal(titel.length, 4, 'vier Abschnitte, gezählt ' + titel.join(' | '));
    assert.equal(titel[3], T.todesfall, 'der Abschnitt zum Todesfall mit eigener Überschrift steht zuletzt');
    assert.equal(titel.indexOf(T.todesfall) > titel.indexOf(titel[0]), true);
    // Das Depot ist leer: die Überschriften der Abschnitte ohne Angaben fehlen; geprüft wird die Quelle der Reihenfolge.
    const bloecke = lesen('tools/templates/vivodepot-pro-situationen-' + (slug === 'pro-de' ? 'de' : 'en') + '.json').situationen['pro-nachfolge'].bloecke;
    assert.equal(bloecke[bloecke.length - 1].id, 'erste-tage', 'der Abschnitt zum Todesfall steht zuletzt');
    assert.equal(bloecke[bloecke.length - 1].titel, T.todesfall);
    assert.equal(bloecke[0].id, 'gesellschaft', 'die geplante Übergabe steht zuerst');
    // Mit Angaben in beiden Abschnitten steht die Übergabe vor dem Todesfall.
    const d = k.V.getData();
    d.sektoren[KONTAKTE] = Object.assign({}, d.sektoren[KONTAKTE], { tpl_first_steps_after_death: 'Plan liegt im Ordner' });
    d.sektoren['pro-gesellschaft-nachfolge'] = Object.assign({}, d.sektoren['pro-gesellschaft-nachfolge'], { tpl_gesellschaftsvertrag: 'Vertrag liegt im Ordner' });
    k.V.setData(d);
    k.V.renderSituation('pro-nachfolge');
    const h2 = inhalt(k);
    const a = h2.indexOf('data-klick-feld="tpl_gesellschaftsvertrag"');
    const b = h2.indexOf('<h3 class="sektion-titel">' + T.todesfall + '<');   // die Überschrift des Abschnitts, nicht die Aufgabenliste oben
    const c = h2.indexOf('data-klick-feld="tpl_first_steps_after_death"');
    assert.ok(a > 0 && b > a && c > b, 'Übergabe (' + a + ') vor Überschrift (' + b + ') vor Todesfall-Angabe (' + c + ')');
  });

  test('[P23·' + slug + '] „Nicht zu benachrichtigende Personen“ steht am Ende der Gruppe, mit Hinweis', async () => {
    const k = await kern(slug);
    k.V.renderSektor(KONTAKTE);
    const h = inhalt(k);
    const gruppe = gruppeHtml(h, 'menschen-und-kontakte');
    assert.ok(gruppe, 'Vorbedingung: die Gruppe steht da');
    const ids = ['tpl_notify_first', 'tpl_information_plan', 'tpl_advisers_and_authorities', 'tpl_substitute_technical_manager', 'tpl_works_council', 'tpl_nicht_zu_benachrichtigende_personen'];
    const pos = reihenfolge(gruppe, ids);
    assert.ok(pos.every((p) => p > 0), 'alle sechs Felder stehen in der Gruppe: ' + pos.join());
    assert.deepEqual([...pos].sort((x, y) => x - y), pos, 'in dieser Reihenfolge, das Feld zuletzt');
    assert.ok(gruppe.slice(pos[5]).includes(T.hinweis.replace(/&/g, '&amp;')), 'der Hinweis steht am Feld');
  });

  test('[P25·' + slug + '] die Gruppe „' + T.gruppe + '“ trägt Satz und Ablageort der Vorsorgevollmacht', async () => {
    const k = await kern(slug);
    const V = k.V;
    const d = V.getData();
    const pvFeld = V.PV_BMJ.steps[0].feld.id;
    d.sektoren.advanceCare = Object.assign({}, d.sektoren.advanceCare, {
      [pvFeld]: 'x',
      provisionInstruments: [{ instrument: 'custodianship-declaration', whatTheCareArrangementShould: 'Probe' }],
    });
    V.setData(d);
    assert.equal(V._pvHatDaten() && V._bvHatDaten(), true, 'Vorbedingung: beide Dokumente haben Angaben');
    V.renderSektor(VOLLMACHTEN);
    const h = inhalt(k);
    const g = gruppeHtml(h, 'ihre-persoenliche-vorsorge');
    assert.ok(g, 'die Gruppe steht da');
    assert.ok(g.includes('>' + T.gruppe + '<'), 'Überschrift');
    assert.ok(g.includes(T.satz), 'Einleitungssatz');
    assert.ok(g.includes('data-feld="tpl_vorsorgevollmacht_privat_ablageort"'), 'Ablageort der Vorsorgevollmacht');
    // Pro trägt die Dokument-Module zu Patienten- und Betreuungsverfügung nicht: kein Knopf (U2-ADR-243 §9, Befund PRO-VORSORGE-DOKUMENT-LEER,
    // tests/pro-vorsorge-dokument-nicht-leer.test.js). Trägt das Rezept sie, stehen die Knöpfe in dieser Gruppe (Rolle vorsorgeDokumenteSektion).
    assert.equal((h.match(/data-pv-dokument/g) || []).length, 0, 'kein Knopf Patientenverfügung ohne Dokument-Modul');
    assert.equal((h.match(/data-bv-dokument/g) || []).length, 0, 'kein Knopf Betreuungsverfügung ohne Dokument-Modul');
    const dokumente = gruppeHtml(h, 'dokumente');
    assert.equal(dokumente.includes('tpl_vorsorgevollmacht_privat_ablageort'), false, 'nicht mehr unter „Dokumente“');
    assert.ok(h.indexOf('id="sek-ihre-persoenliche-vorsorge"') > h.indexOf('id="sek-dokumente"'), 'die Gruppe folgt auf „Dokumente“');
  });
}

test('[P11·privat-de·Gegenprobe] Privat behält das Regal im Bereich und bekommt keinen Eintrag', async () => {
  const k = await kern('privat-de');
  k.V.renderSektor('advanceCare');
  const h = inhalt(k);
  assert.equal(hatRegal(h), true, 'das Regal steht in der Vorsorge');
  assert.ok(kartenIn(h).length > 0);
  assert.equal(k.V.auszuegeEintragAngezeigt(), false);
  k.V.renderSidebar();
  assert.equal(String(k.document.getElementById('sidebar').innerHTML).includes('data-auszuege'), false);
});

test('[P14·privat-de·Gegenprobe] Privat bleibt unverändert: jede Angabe mit Bereichsname in Klammern, kein Block „Noch offen“', async () => {
  const k = await kern('privat-de');
  k.V.betreteApp();
  k.V.renderSituation('krankenhaus');
  const h = inhalt(k);
  assert.match(h, /quelle-tag">\(Vorsorge/);
  assert.equal(h.includes('data-situation-offen'), false);
});

/* Privat trägt die Dokument-Module, Pro nicht (U2-ADR-243 §9, Befund PRO-VORSORGE-DOKUMENT-LEER): Privat zeigt beide Knöpfe, Pro keinen. */
test('[P25·privat-de·Gegenprobe] Privat zeigt PV- und BV-Knopf weiter bei den weiteren Aktionen, ohne die neue Gruppe', async () => {
  const k = await kern('privat-de');
  const V = k.V;
  const d = V.getData();
  const pvFeld = V.PV_BMJ.steps[0].feld.id;
  d.sektoren.advanceCare = Object.assign({}, d.sektoren.advanceCare, { [pvFeld]: 'x', provisionInstruments: [{ instrument: 'custodianship-declaration', whatTheCareArrangementShould: 'Probe' }] });
  V.setData(d);
  V.renderSektor('advanceCare');
  const h = inhalt(k);
  assert.equal((h.match(/data-pv-dokument/g) || []).length, 1, 'Privat: Knopf Patientenverfügung da (U2-ADR-243 §9)');
  assert.equal((h.match(/data-bv-dokument/g) || []).length, 1, 'Privat: Knopf Betreuungsverfügung da (U2-ADR-243 §9)');
  assert.ok(h.indexOf('data-bv-dokument') > h.lastIndexOf('class="sektion sektion--eingabe"'), 'unter den Sektionen, wie bisher');
  assert.equal(h.includes('ihre-persoenliche-vorsorge'), false);
});

test('[Quellen] Hilfe nennt den neuen Ort der Karten, nicht mehr „Vollmachten“', () => {
  for (const [datei, neu] of [['tools/textsatz-de-modul.json', 'Auszüge und Vorlagen'], ['tools/textsatz-en-modul.json', 'Extracts and templates']]) {
    const t = lesen(datei).texte['hilfe:pro-beruflich.abschnitt3'];
    assert.ok(t.includes(neu), datei + ': nennt ' + neu);
    assert.equal(/Vollmachten|Powers/.test(t), false, datei + ': nennt den alten Ort nicht mehr');
  }
});

/* ── Rot-Beweis: dieselben Prüfungen gegen Markup im alten Zuschnitt ───────────────────────────────── */
test('[Rot-Beweis] die Prüfungen schlagen am alten Zuschnitt an', () => {
  const altVollmachten = '<nav class="regal"><div class="regal-karten"><button data-modul-karte="pro-auszug-bank"></button></div></nav><div class="sektion" id="sek-wer-darf-handeln"></div>';
  assert.deepEqual(kartenIn(altVollmachten), ['pro-auszug-bank'], 'P11: alt trägt die Karte im Bereich');
  assert.equal(hatRegal(altVollmachten), true);
  const altSituation = '<div class="feld-zeile klick-durch" data-klick-sektor="x" data-klick-feld="f"><div class="feld-label">Feld <span class="quelle-tag">(Bereich)</span></div><div class="feld-wert"><span class="leer">nicht hinterlegt</span></div></div>';
  assert.equal(offenBlock(altSituation), null, 'P14: alt hat keinen Block „Noch offen“');
  assert.ok(/class="leer"/.test(obenOhneOffenBlock(altSituation)), 'P14: alt zeigt die leere Angabe oben');
  assert.ok(/quelle-tag/.test(altSituation), 'P14: alt hängt den Bereichsnamen an');
  const altKontakte = '<div id="sek-menschen-und-kontakte"><div data-feld="tpl_nicht_zu_benachrichtigende_personen"></div><div data-feld="tpl_notify_first"></div><div data-feld="tpl_information_plan"></div><div data-feld="tpl_advisers_and_authorities"></div><div data-feld="tpl_substitute_technical_manager"></div><div data-feld="tpl_works_council"></div></div>';
  const pos = reihenfolge(gruppeHtml(altKontakte, 'menschen-und-kontakte'), ['tpl_notify_first', 'tpl_information_plan', 'tpl_advisers_and_authorities', 'tpl_substitute_technical_manager', 'tpl_works_council', 'tpl_nicht_zu_benachrichtigende_personen']);
  assert.notDeepEqual([...pos].sort((x, y) => x - y), pos, 'P23: alt steht das Feld vorn');
  assert.equal(gruppeHtml('<div id="sek-dokumente"></div>', 'ihre-persoenliche-vorsorge'), null, 'P25: alt gibt es die Gruppe nicht');
});
