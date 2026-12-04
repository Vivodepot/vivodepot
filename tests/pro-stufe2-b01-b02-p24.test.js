'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Pro Stufe 2: P24, B01, B02 (Befundliste des Rundgangs vom 31.10.2026, gebaut 01.11.2026)
   ────────────────────────────────────────────────────────────────────────────
   P24  liegt im Wagen 8dfa1b246241 (nicht doppelt); diese Datei prüft B01 und B02.
   B01  Die Ansicht der persönlichen Karte beginnt in Pro mit dem Betrieb (wer vertritt, wer wird zuerst angerufen, wo die Schlüssel
        sind); die persönliche Karte der Inhaberin steht darunter als „Für Sie persönlich“. In Pro heißt sie nicht „Notfall“. Privat
        bleibt, wie es war.
   B02  Die Prüftermine speisen sich in Pro auch aus den Listen des Betriebs (Marke `laeuftAb` an Datum-Unterfeldern); die eigenen
        Verfügungen der Inhaberin stehen als eigene Gruppe „Für Sie persönlich“ darunter. Der Titel einer Zeile bricht nie mitten im
        Satz ab: „Bescheid vom“ (Pflegegrad) trägt eine Ausgabe-Beschriftung (U2-ADR-497). Das war derselbe Fehler in Privat.
   Rot-Beweise: ohne das Unterfeld, ohne die Betriebs-Seite, ohne die Marke, ohne die Teilung, ohne die Ausgabe-Beschriftung fällt je
   eine Probe.
   ════════════════════════════════════════════════════════════════════════════ */
const { after } = require('node:test');
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const VP = require('../tools/lib/vier-produkte.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-stufe2-b01-b02-p24-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const VERTRETUNG = 'pro-kontakte-vertretungsplan';
const LISTE = 'tpl_wer_uebernimmt_welche_aufgabe';
const HEUTE = new Date('2026-11-01T12:00:00');

async function offen(html) {
  const { V, document } = kernAus(html);
  await V.depotAnlegen('Pro-Stufe2-2026');
  return { V, document, d: V.getData() };
}
const text = (h) => String(h).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

/* Ein Produkt mit einer geänderten Bereichsdatei (Rot-Beweis: das alte Verhalten). `aendere(json)` ändert die Kopie. */
function produktMitGeaenderterDatei(slug, dateiname, aendere) {
  const p = VP.PRODUKTE.find((x) => x.slug === slug);
  const dateien = VP.modulDateienFuer(p).map((f) => {
    if (path.basename(f) !== dateiname) return f;
    const ordner = fs.mkdtempSync(path.join(TMP, 'rot-'));
    const ziel = path.join(ordner, dateiname);
    const json = JSON.parse(fs.readFileSync(f, 'utf8'));
    aendere(json);
    fs.writeFileSync(ziel, JSON.stringify(json, null, 2) + '\n');
    return ziel;
  });
  const r = konfektionieren({ ziel: fs.mkdtempSync(path.join(TMP, slug + '-')), slug, modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModulDateien: dateien });
  return path.join(r.ordner, 'vivodepot.html');
}
function proBereich(json, bereichId) { return json.bereiche[bereichId]; }
function feldIn(bereich, feldId) {
  for (const s of bereich.sektionen) for (const f of s.felder) if (f.id === feldId) return f;
  return null;
}

/* P24 (Erreichbarkeit der Vertretung) prüft eine eigene Probe des Wagens 8dfa1b246241; hier nicht doppelt (30.11.2026). */

/* ═════════════════════════ B01 · die Ansicht beginnt mit dem Betrieb ═════════════════════════ */
const PRO_NOTFALL = /notfall|ausf[aä]ll|emergenc|unavailab|\babsent\b/i;
async function ansicht(html, vorbereiten) {
  const { V, document, d } = await offen(html);
  if (vorbereiten) vorbereiten(d);
  V.renderNotfall();
  return String(document.getElementById('content').innerHTML);
}
function betriebUndKarte(d) {
  d.sektoren[VERTRETUNG] = {
    [LISTE]: [{ id: 'a1', tpl_aufgabe: 'Kasse', tpl_person: 'Frau Probe', tpl_erreichbarkeit: '030 123 456' }],
    tpl_notify_first: [{ id: 'n1', tpl_name: 'Herr Muster', tpl_role: 'Steuerberater', tpl_contact: '030 765 432' }],
  };
  d.sektoren['pro-betrieb-zugaenge'] = { tpl_schluessel_und_schliessanlage: [{ id: 's1', tpl_bezeichnung: 'Hauptschlüssel', tpl_verwahrort: 'Tresor im Büro' }] };
  d.sektoren.health = { bloodType: 'A positiv' };
}
const ABSCHNITTE = {
  'pro-de': { vertritt: 'Wer vertritt', angerufen: 'Wer wird zuerst angerufen', schluessel: 'Wo die Schlüssel sind', persoenlich: 'Für Sie persönlich', titel: 'Vertretung auf einen Blick' },
  'pro-en': { vertritt: 'Who covers', angerufen: 'Who is called first', schluessel: 'Where the keys are', persoenlich: 'For you personally', titel: 'Cover at a glance' },
};
for (const slug of ['pro-de', 'pro-en']) {
  const A = ABSCHNITTE[slug];
  test(`[B01·${slug}] die Ansicht beginnt mit dem Betrieb; die persönliche Karte steht danach unter „${A.persoenlich}“`, async () => {
    const h = await ansicht(produktHtml(slug), betriebUndKarte);
    const t = text(h);
    const i = [A.titel, A.vertritt, A.angerufen, A.schluessel, A.persoenlich].map((s) => t.indexOf('|' + s + '|'));   // als eigene Überschrift, nicht im Satz darüber
    assert.ok(i.every((x) => x >= 0), slug + ': ' + JSON.stringify(i) + ' in ' + t.slice(0, 600));
    assert.deepEqual([...i].sort((a, b) => a - b), i, 'Reihenfolge: Titel, Vertretung, Anruf, Schlüssel, persönlich');
    for (const w of ['Frau Probe', '030 123 456', 'Herr Muster', '030 765 432', 'Hauptschlüssel', 'Tresor im Büro']) assert.ok(t.includes(w), w);
    assert.ok(t.indexOf('Frau Probe') < t.indexOf(A.persoenlich), 'der Betrieb steht vor der persönlichen Karte');
    assert.ok(t.indexOf('A positiv') > t.indexOf(A.persoenlich), 'die Blutgruppe steht unter „' + A.persoenlich + '“, nicht davor');
  });
  test(`[B01·${slug}] ohne persönliche Angaben fehlen Abschnitt und Kartenknopf; leere Betriebsangaben stehen als „nicht hinterlegt“ da`, async () => {
    const h = await ansicht(produktHtml(slug));
    const t = text(h);
    assert.ok(t.includes('|' + A.vertritt + '|') && t.includes('|' + A.schluessel + '|'));
    assert.ok(!t.includes(A.persoenlich));
    assert.ok(!h.includes('id="n-karte"'));
    assert.ok(/class="leer"/.test(h), 'leere Angabe als Leerzustand');
  });
  test(`[B01·${slug}·Wächter] die Ansicht und der Kartenknopf nennen in Pro weder „Notfall“ noch „Ausfall“`, async () => {
    const h = await ansicht(produktHtml(slug), betriebUndKarte);
    assert.doesNotMatch(text(h), PRO_NOTFALL);
  });
}
test('[B01·Privat] Privat zeigt die Ansicht wie bisher: keine Betriebs-Abschnitte, Titel und Kartenknopf mit „Notfall“', async () => {
  const h = await ansicht(produktHtml('privat-de'), (d) => { d.sektoren.health = { bloodType: 'A positiv' }; });
  const t = text(h);
  assert.ok(t.includes('Notfall-Informationen') && t.includes('A positiv'));
  assert.ok(!t.includes('Wer vertritt') && !t.includes('Für Sie persönlich'));
  assert.ok(h.includes('id="n-karte"'));
});
test('[B01·Rot-Beweis] ohne die Betriebs-Seite (alte Ansicht) fehlen Vertretung und Schlüssel; mit Pro-Titel fällt die Probe', async () => {
  const quelle = fs.readFileSync(produktHtml('pro-de'), 'utf8');
  const stelle = 'const betriebVoran = _BEREICH_IDS_ERSETZT.length > 0;';
  assert.ok(quelle.includes(stelle), 'Mutationsstelle fehlt');
  const kopie = path.join(TMP, 'b01-rot.html');
  fs.writeFileSync(kopie, quelle.replace(stelle, 'const betriebVoran = false;'));
  const h = await ansicht(kopie, betriebUndKarte);
  assert.ok(!text(h).includes('|Wer vertritt|') && !text(h).includes('Wo die Schlüssel sind'), 'ohne die Teilung keine Betriebs-Seite');
  assert.ok(!text(h).includes('Frau Probe'));
});

/* ═════════════════════════ B02 · Prüftermine des Betriebs, Gruppe „Für Sie persönlich“, Titel ═════════════════════════ */
function fristen(d) {
  d.sektoren['pro-register-meldungen'] = { tpl_genehmigung_oder_berufsrechtliche_zulassung: [{ id: 'g1', tpl_bezeichnung: 'Gaststättenerlaubnis', tpl_frist_ablauf: '2026-11-20' }] };
  d.sektoren['pro-raeume-sachwerte'] = { tpl_raeume: [{ id: 'r1', tpl_mietvertrag_liegt_bei: 'Lager Nord', tpl_kuendigungsfrist: '2027-03-31' }] };
  d.sektoren['pro-finanzen-verbindlichkeiten'] = { tpl_versicherung: [{ id: 'v1', tpl_art: 'Betriebshaftpflicht', tpl_meldefrist: '2026-12-15' }] };
  d.dokumente = [{ id: 'dk1', sektorId: 'advanceCare', typ: 'betreuungsverfuegung', name: 'Betreuungsverfügung', gueltigAb: '2020-01-01', ablaufDatum: '2026-11-20' }];
}
const GRUPPE = { 'pro-de': 'Für Sie persönlich', 'pro-en': 'For you personally' };
for (const slug of ['pro-de', 'pro-en']) {
  test(`[B02·${slug}] die Fristen des Betriebs stehen in den Prüfterminen, die eigene Verfügung der Inhaberin unter „${GRUPPE[slug]}“`, async () => {
    const { V, d } = await offen(produktHtml(slug));
    fristen(d);
    const ids = V.prueftermineAlle(HEUTE).map((r) => r.id);
    for (const teil of ['tpl_frist_ablauf', 'tpl_kuendigungsfrist', 'tpl_meldefrist']) assert.ok(ids.some((i) => i.startsWith('zeile:') && i.endsWith(teil)), teil + ' in ' + ids);
    assert.ok(ids.includes('dk1'));
    const h = V.prueftermineSektionHTML();
    const i = h.indexOf('id="prueftermine-persoenlich"');
    assert.ok(i > 0, 'Gruppe fehlt');
    const betrieb = h.slice(0, i), persoenlich = h.slice(i);
    assert.ok(text(persoenlich).includes(GRUPPE[slug]) && text(persoenlich).includes('Betreuungsverfügung'));
    assert.ok(!betrieb.includes('Betreuungsverfügung'), 'die Verfügung steht nicht bei den Fristen des Betriebs');
    for (const w of ['Gaststättenerlaubnis', 'Lager Nord', 'Betriebshaftpflicht']) {
      assert.ok(betrieb.includes(w) && !persoenlich.includes(w), w + ' gehört zum Betrieb');
    }
  });
  test(`[B02·${slug}] eine Zeile aus einer Liste hat keinen toten „geprüft“-Knopf, und „Ansehen“ springt in ihren Bereich`, async () => {
    const { V, d, document } = await offen(produktHtml(slug));
    fristen(d);
    const h = V.prueftermineSektionHTML();
    const zeile = /<div[^>]*data-dokument-id="(zeile:[^"]+)"[\s\S]*?(?=<div[^>]*data-dokument-id=|$)/.exec(h);
    assert.ok(zeile, 'Zeile fehlt');
    assert.ok(!zeile[0].includes('data-prtm-geprueft'), 'kein Knopf, der nichts bewirkt');
    assert.ok(zeile[0].includes('data-prtm-bearb'), '„Ansehen“ bleibt');
    V.prueftermineSpringeZuDokument(zeile[1]);
    assert.match(String(document.getElementById('content').innerHTML), /data-feld="tpl_[a-z_]+"/, 'der Sprung öffnete den Bereich');
  });
}
/* B02 Nachtrag (Abnahme am Bild, 05.11.2026): der Personalausweis der Inhaberin ist ein Dokument im Bereich identity, nicht in einem
   ersetzten Bereich — er stand darum zwischen Gewerbeerlaubnis und Betriebshaftpflicht, und ohne eigenen Namen hieß die Zeile wie der
   Bereich („Identität & Person“). Er gehört unter „Für Sie persönlich“, und die Zeile nennt das Dokument. */
const AUSWEIS = { 'pro-de': 'Personalausweis', 'pro-en': 'ID card' };
function ausweis(d, name) {
  d.dokumente = (d.dokumente || []).concat([{ id: 'dk-ausweis', sektorId: 'identity', typ: 'national-id-card', name, gueltigAb: '2017-05-10', ablaufDatum: '2027-01-15' }]);
}
for (const slug of ['pro-de', 'pro-en']) {
  for (const [fall, name] of [['ohne Namen', ''], ['mit Katalognamen', 'Personalausweis']]) {
    test(`[B02·Ausweis·${slug}·${fall}] der Personalausweis steht unter „${GRUPPE[slug]}“ und heißt „${AUSWEIS[slug]}“`, async () => {
      const { V, d } = await offen(produktHtml(slug));
      fristen(d);
      ausweis(d, name);
      const h = V.prueftermineSektionHTML();
      const i = h.indexOf('id="prueftermine-persoenlich"');
      assert.ok(i > 0, 'Gruppe fehlt');
      const betrieb = h.slice(0, i), persoenlich = h.slice(i);
      assert.ok(!betrieb.includes('data-dokument-id="dk-ausweis"'), 'der Ausweis steht nicht bei den Fristen des Betriebs');
      const zeile = /data-dokument-id="dk-ausweis"[\s\S]*?<span class="ampel-label">([^<]*)<\/span>/.exec(persoenlich);
      assert.ok(zeile, 'der Ausweis steht unter „' + GRUPPE[slug] + '“');
      assert.equal(zeile[1], AUSWEIS[slug]);
      assert.ok(betrieb.includes('Gaststättenerlaubnis'), 'Gegenprobe: die Frist des Betriebs bleibt vorn');
    });
  }
}
test('[B02·Privat] Privat führt eine Liste wie bisher: keine Gruppe „Für Sie persönlich“, auch mit Vorsorge-Dokument', async () => {
  const { V, d } = await offen(produktHtml('privat-de'));
  d.dokumente = [{ id: 'dk1', sektorId: 'advanceCare', typ: 'betreuungsverfuegung', name: 'Betreuungsverfügung', gueltigAb: '2020-01-01', ablaufDatum: '2026-11-20' }];
  const h = V.prueftermineSektionHTML();
  assert.ok(h.includes('Betreuungsverfügung'));
  assert.ok(!h.includes('prueftermine-persoenlich') && !text(h).includes('Für Sie persönlich'));
  assert.equal((h.match(/<section/g) || []).length, 1);
});
test('[B02·Rot-Beweis·Teilung] ohne die Teilung stehen Betrieb und Verfügung in einer Liste', async () => {
  const quelle = fs.readFileSync(produktHtml('pro-de'), 'utf8');
  const stelle = "const persoenlich = _BEREICH_IDS_ERSETZT.length > 0 ? liste.filter(prueftermineIstPersoenlich) : [];";
  assert.ok(quelle.includes(stelle), 'Mutationsstelle fehlt');
  const kopie = path.join(TMP, 'b02-rot-teilung.html');
  fs.writeFileSync(kopie, quelle.replace(stelle, 'const persoenlich = [];'));
  const { V, d } = await offen(kopie);
  fristen(d);
  assert.ok(!V.prueftermineSektionHTML().includes('prueftermine-persoenlich'));
});
test('[B02·Rot-Beweis·Marke] ohne die Marke an den Unterfeldern kennt Pro keine Frist des Betriebs', async () => {
  const html = produktMitGeaenderterDatei('pro-de', 'vivodepot-pro-register-meldungen.json', (j) => {
    const f = feldIn(proBereich(j, 'pro-register-meldungen'), 'tpl_genehmigung_oder_berufsrechtliche_zulassung');
    for (const u of f.unterFelder) delete u.marken;
  });
  const { V, d } = await offen(html);
  fristen(d);
  assert.ok(!V.prueftermineAlle(HEUTE).some((r) => r.id.endsWith('tpl_frist_ablauf')));
});
test('[B02·Marken] jedes Datum-Unterfeld mit Marke in Pro steht in einem Pro-Bereich mit Datumstyp', () => {
  let n = 0;
  for (const datei of VP.BEREICH_TEMPLATE_PFADE_PRO_6) {
    const j = JSON.parse(fs.readFileSync(datei, 'utf8'));
    for (const b of Object.values(j.bereiche)) for (const s of b.sektionen) for (const f of s.felder) for (const u of f.unterFelder || []) {
      if (u.marken) { assert.equal(u.typ, 'datum', f.id + '/' + u.id); assert.deepEqual(u.marken, ['laeuftAb']); n++; }
    }
  }
  assert.equal(n, 16, 'sechzehn Fristen des Betriebs tragen die Marke');
});

/* Titel nie abgeschnitten: ein Prüftermin-Titel, der mit „vom“, „von“, „seit“ (en: „dated“, „from“, „since“) endet, braucht das Datum dahinter. */
const ABGEBROCHEN = /(?:\b(?:vom|von|seit)|\b(?:dated|from|since))\s*$/i;
for (const slug of ['privat-de', 'privat-en', 'pro-de', 'pro-en']) {
  test(`[B02·Titel·${slug}] kein Prüftermin-Titel eines Felds mit Frist- oder Ablauf-Marke endet mitten im Satz`, async () => {
    const { V } = await offen(produktHtml(slug));
    let n = 0;
    for (const s of V.SEKTOREN) for (const sek of s.sektionen) for (const f of sek.felder) {
      const m = f.marken || [];
      if (!(m.includes('frist') || m.includes('laeuftAb'))) continue;
      n++;
      assert.doesNotMatch(V._feldTerminName(s.id, f.id), ABGEBROCHEN, slug + ' ' + s.id + '.' + f.id);
    }
    if (slug.startsWith('privat')) assert.ok(n > 5, 'Vorbedingung: Privat führt Felder mit Marke');
  });
}
for (const [slug, erwartet] of [['privat-de', 'Pflegegrad-Bescheid'], ['privat-en', 'Care level notice']]) {
  test(`[B02·Bescheid·${slug}] die Frist des Pflegegrad-Bescheids heißt „${erwartet}“ (Privat: derselbe Fehler, mit behoben)`, async () => {
    const { V, d } = await offen(produktHtml(slug));
    d.sektoren.socialInsurance = Object.assign({}, d.sektoren.socialInsurance, { noticeDated: '2026-10-20' });
    const zeile = V.prueftermineAlle(HEUTE).find((r) => r.id === 'feld:socialInsurance:noticeDated');
    assert.ok(zeile, 'die Frist steht im Prüfblatt');
    assert.equal(zeile.name, erwartet);
  });
}
test('[B02·Rot-Beweis·Titel] ohne die Ausgabe-Beschriftung heißt die Zeile wieder „Bescheid vom“', async () => {
  const quelle = fs.readFileSync(produktHtml('privat-de'), 'utf8');
  const stelle = 'return String(feldAusgabeBeschriftung(f));';
  assert.ok(quelle.includes(stelle), 'Mutationsstelle fehlt');
  const kopie = path.join(TMP, 'b02-rot-titel.html');
  fs.writeFileSync(kopie, quelle.replace(stelle, 'return String(f.label);'));
  const { V, d } = await offen(kopie);
  d.sektoren.socialInsurance = Object.assign({}, d.sektoren.socialInsurance, { noticeDated: '2026-10-20' });
  assert.equal(V.prueftermineAlle(HEUTE).find((r) => r.id === 'feld:socialInsurance:noticeDated').name, 'Bescheid vom');
  assert.match('Bescheid vom', ABGEBROCHEN, 'der Wächter erkennt den abgebrochenen Titel');
});

/* ═════════════════════════ Navigationspunkt „Vertretung auf einen Blick“ (Gestaltungsleitung, 01.11.2026) ═════════════════════════
   Nur in Pro, direkt unter dem Einstieg („Was möchten Sie erledigen?“); die Seitenleiste ist am Handy zugleich das Menü (Off-canvas), also
   ein Ort für beide. Der Punkt öffnet die Ansicht der persönlichen Karte; Privat bekommt keinen. Der Punkt „Notfall“ bleibt in Pro weg. */
const NAV_TITEL = { 'pro-de': 'Vertretung auf einen Blick', 'pro-en': 'Cover at a glance' };
async function seitenleiste(html) {
  const { V, document } = await offen(html);
  V.renderSidebar();
  return { V, document, sb: document.getElementById('sidebar') };
}
for (const slug of ['pro-de', 'pro-en']) {
  test(`[Nav·${slug}] die Seitenleiste (und damit das Handy-Menü) trägt „${NAV_TITEL[slug]}“ direkt unter dem Einstieg, ohne „Notfall“`, async () => {
    const { sb } = await seitenleiste(produktHtml(slug));
    const h = String(sb.innerHTML);
    const reihe = /data-anlass-auswahl="1">[\s\S]*?<\/button><button class="nav-item" data-vertretung="1">[\s\S]*?<span>([^<]*)<\/span><\/button>/.exec(h);
    assert.ok(reihe, 'der Punkt steht unmittelbar nach dem Einstieg');
    assert.equal(reihe[1], NAV_TITEL[slug]);
    assert.equal((h.match(/data-vertretung="1"/g) || []).length, 1);
    assert.equal((h.match(/data-notfall="1"/g) || []).length, 0);
    assert.doesNotMatch(text(h), PRO_NOTFALL);
  });
  test(`[Nav·${slug}] der Punkt ist mit demselben Weg verdrahtet wie „Notfall“ und öffnet die Ansicht „${NAV_TITEL[slug]}“`, async () => {
    /* Das Gerüst der Probe kennt keine Klicks auf zusammengesetzte Selektoren; geprüft wird darum die Verdrahtung im Quelltext
       des Produkts und der Weg, den sie nimmt (geheZuNotfall, danach renderNotfall). */
    const quelle = fs.readFileSync(produktHtml(slug), 'utf8');
    assert.match(quelle, /querySelectorAll\('\[data-vertretung\]'\)\.forEach\(b => \{\s*b\.onclick = geheZuNotfall;/);
    const { V, document } = await seitenleiste(produktHtml(slug));
    V.akteurSelbstErklaeren('Tester');
    V.betreteApp();
    V.geheZuNotfall();
    assert.equal(V.Modus.aktuell(), 'notfall');
    V.renderNotfall();
    const t = text(document.getElementById('content').innerHTML);
    assert.ok(t.includes('|' + NAV_TITEL[slug] + '|') && t.includes('|' + ABSCHNITTE[slug].vertritt + '|'), t.slice(0, 300));
  });
}
for (const slug of ['privat-de', 'privat-en']) {
  test(`[Nav·${slug}] Privat trägt keinen Punkt „Vertretung auf einen Blick“ und behält „Notfall“`, async () => {
    const { sb } = await seitenleiste(produktHtml(slug));
    const h = String(sb.innerHTML);
    assert.ok(!h.includes('data-vertretung'));
    assert.equal((h.match(/data-notfall="1"/g) || []).length, 1);
    assert.ok(!/Vertretung auf einen Blick|Cover at a glance/.test(text(h)));
  });
}
test('[Nav·Rot-Beweis] ohne die Bedingung im Kern fehlt der Punkt in Pro', async () => {
  const quelle = fs.readFileSync(produktHtml('pro-de'), 'utf8');
  const stelle = 'if (_BEREICH_IDS_ERSETZT.length > 0 && !_notfallImProdukt()) html += ';
  assert.ok(quelle.includes(stelle), 'Mutationsstelle fehlt');
  const kopie = path.join(TMP, 'nav-rot.html');
  fs.writeFileSync(kopie, quelle.replace(stelle, 'if (false) html += '));
  const { sb } = await seitenleiste(kopie);
  assert.ok(!String(sb.innerHTML).includes('data-vertretung'));
});
