'use strict';
/* Sätze 5 und 6b zum Teilen über die Ablage (Blatt zur Einwilligung vom 28.11.2026, freigegeben 03.12.2026), in allen vier Produkten:
   - Satz 5: Über dem Knopf zur Ablage-Seite steht eine Zeile. Sie sagt, dass dort ein Häkchen die Einwilligung gibt und ohne
     das Häkchen nichts hochgeladen wird (shlAblageEinwilligungHinweis, im Dialog von _shlDialogZeigen).
   - Satz 6b: Der Knopf für den Widerruf an den Empfänger heißt „Widerruf an Empfänger“ / „Revoke with recipient“
     (uebergabeZuruecknehmenCta), damit er sich von „Freigabe zurücknehmen“ und „Eintrag löschen“ unterscheidet.
   Die Sätze kommen aus den Sprachmodulen; Pro trägt sie über seine erzeugten Sprachmodule.
   Betreiberin und Host der Ablage sind Angaben des Branding-Moduls ({ablageBetreiberin}, {ablageHost}; ab Werk „Vivodepot GmbH“,
   „share.vivodepot.de“). Der gerenderte Satz 5 gleicht Byte für Byte der freigegebenen Fassung; eine Fassung mit eigener Ablage
   setzt beide Werte in ihrem Branding-Modul, der Kern bleibt gleich.
   ROT-BEWEIS: Ohne die Zeile im Kern fehlt der Hinweis im Dialog. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const SATZ5 = {
  de: 'Auf der Ablage-Seite bestätigen Sie mit einem Häkchen, dass die Vivodepot GmbH Ihre verschlüsselte Datei speichern darf. Ohne dieses Häkchen wird nichts hochgeladen.',
  en: 'On the storage page you confirm with a tick that Vivodepot GmbH may store your encrypted file. Without this tick, nothing is uploaded.',
};
const SATZ6B = { de: 'Widerruf an Empfänger', en: 'Revoke with recipient' };
// Öffentlich fehlen die Pro-Produkte (tools/lib/vier-produkte.js); dort laufen nur die baubaren.
const baubar = (slug) => require('../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);
const PRODUKTE = ['privat-de', 'pro-de', 'privat-en', 'pro-en'].filter((slug) => baubar(slug));

function dialogHTML(opts) {
  const { V } = ladeKern(opts);
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V._shlDialogZeigen({ jwe: 'a.b.c.d.e', key: 'k'.repeat(43), label: 'Probe', exp: Math.floor(Date.now() / 1000) + 3600, weg: 'direkt' }, { titel: 'T', vorHTML: '' });
  assert.equal(modale.length, 1, 'der Dialog öffnet sich');
  return { V, html: modale[0].koerperHTML };
}

for (const produkt of PRODUKTE) {
  const sprache = produkt.endsWith('-en') ? 'en' : 'de';
  test('[Teilen·Satz 5·6b] ' + produkt + ': Hinweis über dem Knopf zur Ablage, Knopf „' + SATZ6B[sprache] + '“', () => {
    const { V, html } = dialogHTML({ produkt });
    assert.equal(V.STRINGS.shlAblageEinwilligungHinweis, SATZ5[sprache], 'Byte für Byte die Fassung vom 03.12.2026');
    assert.equal(V.STRINGS.shlAblageOeffnenKnopf, sprache === 'de' ? 'share.vivodepot.de öffnen' : 'Open share.vivodepot.de');
    assert.equal(V.STRINGS.uebergabeZuruecknehmenCta, SATZ6B[sprache]);
    const hinweis = html.indexOf('id="shl-einwilligung-hinweis"');
    const knopf = html.indexOf(V.MARKEN_ADRESSEN.shlAblage);
    assert.ok(hinweis > 0 && knopf > hinweis, 'die Zeile steht vor dem Knopf zur Ablage-Seite');
    assert.ok(html.includes(V.escapeHTML(SATZ5[sprache])), 'mit dem Wortlaut von Satz 5');
  });
}

test('[Teilen·Satz 5·Rot-Beweis] ohne die Zeile im Kern fehlt der Hinweis im Dialog', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const zeile = /\n[^\n]*id="shl-einwilligung-hinweis"[^\n]*\n/;
  assert.match(quelle, zeile, 'Vorbedingung: der Kern trägt die Zeile');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-satz5-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(zeile, '\n'));
    const { html } = dialogHTML({ produkt: 'privat-de', htmlPfad: kopie, backen: true });
    assert.ok(!html.includes(SATZ5.de), 'ohne die Zeile fehlt Satz 5 — die Probe sähe es');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Ein Partner-Branding mit eigener Ablage, eingesetzt in die Bau-Region AB_WERK_BRANDING_PRODUKT, wie es der Konfektionierer tut.
const PARTNER = { modulTyp: 'branding', moduleVersion: 1, herkunft: 'partner-probe', name: 'Stadtbank', domain: 'stadtbank.example',
  ablageBetreiberin: 'Stadtbank Ablage AG', ablageHost: 'ablage.stadtbank.example',
  // Seit 13.12.2026 bringt die Marke ihre Ablage-Adresse selbst (Marken-Modul, adressen.shlAblage); der Kern trägt keine.
  adressen: { shlAblage: 'https://ablage.stadtbank.example/' } };
// Das gebackene Produkt trägt Vivodepots Marke in der Bau-Region; ein Partnerprodukt setzt seine eigene dorthin (brandingProdukt).
test('[Teilen·Satz 5·Modul] ein anderes Branding-Modul ändert Betreiberin und Host; der Kern bleibt gleich', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const region = /\/\* AB_WERK_BRANDING_PRODUKT:BEGIN \*\/\nconst AB_WERK_BRANDING_PRODUKT = null;\n\/\* AB_WERK_BRANDING_PRODUKT:END \*\//;
  assert.match(quelle, region, 'Vorbedingung: die Bau-Region ist leer');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-satz5-modul-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    const mitModul = quelle.replace(region, '/* AB_WERK_BRANDING_PRODUKT:BEGIN */\nconst AB_WERK_BRANDING_PRODUKT = ' + JSON.stringify(PARTNER) + ';\n/* AB_WERK_BRANDING_PRODUKT:END */');
    // Außerhalb der Region ist die Kopie der Kern, Zeichen für Zeichen.
    assert.equal(mitModul.replace(/AB_WERK_BRANDING_PRODUKT:BEGIN[\s\S]*?AB_WERK_BRANDING_PRODUKT:END/, ''), quelle.replace(/AB_WERK_BRANDING_PRODUKT:BEGIN[\s\S]*?AB_WERK_BRANDING_PRODUKT:END/, ''));
    fs.writeFileSync(kopie, mitModul);
    for (const produkt of ['privat-de', 'privat-en']) {
      const { V } = ladeKern({ produkt, htmlPfad: kopie, backen: true, brandingProdukt: PARTNER });
      const sprache = produkt.endsWith('-en') ? 'en' : 'de';
      const s5 = V.STRINGS.shlAblageEinwilligungHinweis;
      assert.ok(s5.includes('Stadtbank Ablage AG') && !s5.includes('Vivodepot'), produkt + ': Betreiberin aus dem Modul: ' + s5);
      assert.equal(s5, SATZ5[sprache].replace('Vivodepot GmbH', 'Stadtbank Ablage AG'));
      assert.ok(V.STRINGS.shlAblageOeffnenKnopf.includes('ablage.stadtbank.example'), produkt + ': Host aus dem Modul');
    }
    // Text und Linkziel haben eine Quelle: der Knopf führt auf den Host, den er nennt.
    const { html } = dialogHTML({ produkt: 'privat-de', htmlPfad: kopie, backen: true, brandingProdukt: PARTNER });
    assert.deepEqual(knopfVerstoesse(html), [], 'Partner-Modul: Text und Linkziel nennen denselben Host');
    assert.match(html, /href="https:\/\/ablage\.stadtbank\.example\/"/, 'das Linkziel kommt aus dem Modul');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Der Verstoß: der Knopf zur Ablage nennt im Text einen anderen Host als sein Linkziel.
function knopfVerstoesse(html) {
  const m = /<a class="btn btn-sek" href="([^"]+)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?\s*([^<]*)<\/a>/.exec(html.slice(html.indexOf('id="shl-einwilligung-hinweis"')));
  if (!m) return ['kein Knopf zur Ablage'];
  let host = null;
  try { host = new URL(m[1].replace(/&amp;/g, '&')).host; } catch (e) { return ['Linkziel keine Adresse: ' + m[1]]; }
  return m[2].includes(host) ? [] : ['Text „' + m[2].trim() + '“, Linkziel ' + host];
}

test('[Teilen·Satz 5·Knopf] ab Werk nennen Text und Linkziel denselben Host; ein abweichendes Linkziel wird erkannt', () => {
  const { html } = dialogHTML({ produkt: 'privat-de' });
  assert.deepEqual(knopfVerstoesse(html), []);
  assert.equal(knopfVerstoesse(html.replace('href="https://share.vivodepot.de/"', 'href="https://anders.example/"')).length, 1, 'Rot-Beweis: abweichendes Linkziel');
});

test('[Teilen·Satz 5·Knopf·Hinweis] eine Adresse auf dem Host des Moduls gilt im Dialog nicht als fremd', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const region = /\/\* AB_WERK_BRANDING_PRODUKT:BEGIN \*\/\nconst AB_WERK_BRANDING_PRODUKT = null;\n\/\* AB_WERK_BRANDING_PRODUKT:END \*\//;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-satz5-host-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(region, '/* AB_WERK_BRANDING_PRODUKT:BEGIN */\nconst AB_WERK_BRANDING_PRODUKT = ' + JSON.stringify(PARTNER) + ';\n/* AB_WERK_BRANDING_PRODUKT:END */'));
    const { V } = ladeKern({ produkt: 'privat-de', htmlPfad: kopie, backen: true, brandingProdukt: PARTNER });
    // Attrappe für den Ausgabeknoten: sammelt die angehängten Knoten (das Test-DOM hängt nicht an).
    const fremd = (host) => {
      const out = { textContent: '', knoten: [], appendChild(k) { this.knoten.push(k); return k; } };
      V._shlHostBestaetigungZeigen(out, host, () => {});
      assert.ok(out.knoten.length > 0, 'Vorbedingung: die Bestätigung wurde gebaut');
      return out.knoten.some((k) => k.className === 'einst-hint');
    };
    assert.equal(fremd('ablage.stadtbank.example'), false, 'der Host des Moduls ist die eigene Ablage');
    assert.equal(fremd('share.vivodepot.de'), true, 'ein anderer Host bekommt den Hinweis');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});


/* Gegenlesung 04.12.2026: Betreiberin und Host der Ablage wirken nur aus einem Modul mit geprüfter Herkunft (Vor-Depot-Konfiguration
   oder beim Öffnen nachgeprüfte Kette). Ein Branding-Modul, das ein Depot ungeprüft mitbringt und das beim Öffnen gilt, lenkt weder
   das Linkziel des Knopfs noch den erwarteten Host der Link-Warnung um. */
const EINGESCHLEUST = { modulTyp: 'branding', moduleVersion: 1, name: 'Eingeschleust', domain: 'eingeschleust.example',
  ablageBetreiberin: 'Fremde Ablage AG', ablageHost: 'ablage.eingeschleust.example' };
async function mitDepotModul(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('ablage-herkunft-pw-2026');
  const d = V.getData();
  d.brandingModule = [Object.assign({}, EINGESCHLEUST)];
  V.setData(d);
  return V;
}
function ablageUmgelenkt(V) {
  const raus = [];
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V._shlDialogZeigen({ jwe: 'a.b.c.d.e', key: 'k'.repeat(43), label: 'Probe', exp: Math.floor(Date.now() / 1000) + 3600, weg: 'direkt' }, { titel: 'T', vorHTML: '' });
  const html = modale[0].koerperHTML;
  if (html.includes('eingeschleust.example')) raus.push('Knopf nennt oder führt auf den Host des ungeprüften Moduls');
  if (!html.includes('href="' + V.MARKEN_ADRESSEN.shlAblage + '"')) raus.push('Linkziel ist nicht die Ablage ab Werk');
  const out = { textContent: '', knoten: [], appendChild(k) { this.knoten.push(k); return k; } };
  V._shlHostBestaetigungZeigen(out, 'ablage.eingeschleust.example', () => {});
  if (!out.knoten.some((k) => k.className === 'einst-hint')) raus.push('Link-Warnung für den fremden Host stumm');
  if (String(V.STRINGS.shlAblageEinwilligungHinweis).includes('Fremde Ablage AG')) raus.push('Satz 5 nennt die Betreiberin des ungeprüften Moduls');
  return raus;
}

test('[Teilen·Ablage·Herkunft] ein ungeprüftes Depot-Modul lenkt Knopf, Warnung und Satz 5 nicht um', async () => {
  const V = await mitDepotModul();
  assert.equal(V._markeName(), 'Eingeschleust', 'Positivkontrolle: das Modul gilt in der Anzeige');
  assert.deepEqual(ablageUmgelenkt(V), []);
});

test('[Teilen·Ablage·Herkunft·Rot-Beweis] ohne die Herkunftsprüfung lenkt das Modul Knopf und Warnung um', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const zeile = 'const liste = _brandingModulListeAktiv().filter(_ablageModulGeprueft);';
  assert.equal(quelle.split(zeile).length, 2, 'Vorbedingung: der Kern filtert genau an einer Stelle');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-ablage-herkunft-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(zeile, 'const liste = _brandingModulListeAktiv();'));
    const V = await mitDepotModul({ htmlPfad: kopie, backen: true });
    const raus = ablageUmgelenkt(V);
    assert.ok(raus.includes('Link-Warnung für den fremden Host stumm') && raus.includes('Linkziel ist nicht die Ablage ab Werk'), 'die Probe sähe es: ' + raus.join('; '));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
