'use strict';
/* Die Zutatenliste im Depot (Spezifikation 9.8 bis 9.11, Entscheidung „Fassungs-Spur“ vom 21.09.2026; Gegenlesung Krypto 09.12.2026).

   Der Bau setzt die Liste aus dem Rezept in die Region AB_WERK_ZUTATENLISTE (tools/lib/produkt-text-erzeugen.js, zutatenlisteFormFehler);
   beim Anlegen geht sie unverändert ins Depot (vivodepot.html, zutatenlisteGeprueft). Diese Datei hält:
   - die Formprüfung beim Bau mit festen Mustern, auch gegen einen Ausbruch aus dem Kern-Skript (Bedingung a);
   - dieselbe Prüfung beim Lesen im Kern, an denselben Fällen (Bedingung b); nur die Art prüft der Kern allein auf ihre Form, die Liste der
     bekannten Arten steht im Bau (22.12.2026, Gegenlesung Krypto);
   - den Rundlauf nach 9.11: Produkt bauen, Depot anlegen, verschlüsseln, öffnen, jede Zutat gegen die Prüfsumme ihrer Datei halten;
   - dass die Liste nach der Anlage unverändert bleibt, ein Kern ohne Rezept null schreibt und ein Import keine fremde übernimmt (d);
   - das Sub-Depot, das auf eigenem Weg entsteht und dieselbe Liste bekommt (e).
   Die Liste ist eine Selbstauskunft und belegt keine Echtheit; jede Lesestelle steht in tests/vertrauen-nie-aus-selbstauskunft.test.js (c). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
const { wurzelKopfzeileZuruecksetzen } = require('../tools/lib/wurzel-kopfzeile.js');
const { ladeIssuer } = require('./load-issuer.js');

const REPO = path.join(__dirname, '..');
const PW = 'probe-passwort-zutatenliste-2026-12-09';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const H = 'a'.repeat(64);
const GUT = Object.freeze({
  geruest: { stand: 'kern/v1082.html', pruefsumme: H },
  zutaten: [{ art: 'textsatz', pfad: 'module/v1082/textsatz-de.json', pruefsumme: 'b'.repeat(64) }],
});
const kopie = (o) => JSON.parse(JSON.stringify(o));

// Fälle, an denen Bau und Kern dasselbe entscheiden müssen.
const FAELLE = (() => {
  const f = (name, aendern) => { const l = kopie(GUT); aendern(l); return [name, l]; };
  return [
    ['gut', kopie(GUT)],
    f('Ausbruch aus dem Skript im Pfad', (l) => { l.zutaten[0].pfad = 'module/</script><script>alert(1)</script>.json'; }),
    f('Vertriebsangabe am Kopf', (l) => { l.zugangsart = 'verkauft'; }),
    f('Vertriebsangabe an einer Zutat', (l) => { l.zutaten[0].odooProduktVorlageId = 7; }),
    f('Stand in anderer Form', (l) => { l.geruest.stand = 'v1082'; }),
    f('Prüfsumme in Großbuchstaben', (l) => { l.geruest.pruefsumme = 'A'.repeat(64); }),
    f('Prüfsumme zu kurz', (l) => { l.zutaten[0].pruefsumme = 'b'.repeat(63); }),
    f('Ausbruch aus dem Skript in der Art', (l) => { l.zutaten[0].art = '</script>'; }),
    f('Schrägstrich in der Art', (l) => { l.zutaten[0].art = '/script'; }),
    f('Leerzeichen in der Art', (l) => { l.zutaten[0].art = 'text satz'; }),
    f('Zeilenende nach der Art', (l) => { l.zutaten[0].art = 'textsatz\n'; }),
    f('leere Art', (l) => { l.zutaten[0].art = ''; }),
    f('Art mit 65 Zeichen', (l) => { l.zutaten[0].art = 'a'.repeat(65); }),
    f('Art als Zahl', (l) => { l.zutaten[0].art = 7; }),
    f('Art als Liste', (l) => { l.zutaten[0].art = ['textsatz']; }),
    f('Leerzeichen im Pfad', (l) => { l.zutaten[0].pfad = 'module/v1082/text satz.json'; }),
    f('Zeilenumbruch im Pfad', (l) => { l.zutaten[0].pfad = 'module/v1082/a b.json'; }),
    f('Zutaten keine Liste', (l) => { l.zutaten = {}; }),
    f('Gerüst fehlt', (l) => { delete l.geruest; }),
    ['null', null],
    ['Liste statt Objekt', []],
  ];
})();

// Ein ausgeliefertes Produkt wird so geladen, wie es auf der Platte liegt (htmlPfad, ungebacken); ohne Pfad der Standard-Kern.
function kernLaden(kernPfad) {
  return require('./load-kern.js').ladeKern(kernPfad ? { htmlPfad: kernPfad } : {}).V;
}

// Baut ein Produkt aus dem Repo, wie es ausgeliefert wird, und lädt es als Kern. Einmal je Datei (teuer).
let _produkt = null;
function produktLaden() {
  if (_produkt) return _produkt;
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'zutatenliste-'));
  const p = PRODUKTE.find((x) => x.slug === 'privat-de');
  const dateien = modulDateienFuer(p);
  const r = konfektionieren({ ziel, slug: p.slug, modulauswahl: [], vorDepotKonfigurationInhaltFn: ladeIssuer().V.vorDepotKonfigurationDateiInhalt, unsignierteModulDateien: dateien });
  const V = kernLaden(path.join(r.ordner, 'vivodepot.html'));
  fs.rmSync(ziel, { recursive: true, force: true });
  _produkt = { V, dateien };
  return _produkt;
}

test('[Zutatenliste·Bau] eine Liste in der richtigen Form geht in die Region, in fester Reihenfolge', () => {
  const kern = 'x\n/* AB_WERK_ZUTATENLISTE:BEGIN */\nconst AB_WERK_ZUTATENLISTE = null;\n/* AB_WERK_ZUTATENLISTE:END */\ny';
  const zwei = kopie(GUT);
  zwei.zutaten.unshift({ art: 'branding', pfad: 'module/v1082/zz-branding.json', pruefsumme: 'c'.repeat(64) });
  const module = [{ basisname: 'zz-branding.json', roh: { modulTyp: 'branding' } }, { basisname: 'textsatz-de.json', roh: { modulTyp: 'textsatz' } }];
  const text = P._zutatenlisteAufText(kern, zwei, module, 'probe');
  const m = /const AB_WERK_ZUTATENLISTE = (\{.*\});/.exec(text);
  assert.ok(m, text);
  assert.deepEqual(JSON.parse(m[1]).zutaten.map((z) => z.pfad), ['module/v1082/textsatz-de.json', 'module/v1082/zz-branding.json']);
});

for (const [name, liste] of FAELLE.filter(([n]) => n !== 'gut' && n !== 'null')) {
  test('[Zutatenliste·Bau·Rot-Beweis] ' + name + ': der Bau bricht ab', () => {
    const kern = '/* AB_WERK_ZUTATENLISTE:BEGIN */\nconst AB_WERK_ZUTATENLISTE = null;\n/* AB_WERK_ZUTATENLISTE:END */';
    assert.throws(() => P._zutatenlisteAufText(kern, liste, [{ basisname: 'textsatz-de.json', roh: { modulTyp: 'textsatz' } }], 'probe'), /Zutatenliste/);
  });
}

test('[Zutatenliste·Bau·Rot-Beweis] die Liste muss die eingebackenen Module nennen, nicht mehr und nicht weniger', () => {
  const kern = '/* AB_WERK_ZUTATENLISTE:BEGIN */\nconst AB_WERK_ZUTATENLISTE = null;\n/* AB_WERK_ZUTATENLISTE:END */';
  assert.throws(() => P._zutatenlisteAufText(kern, GUT, [], 'probe'), /nicht eingebacken/);
  assert.throws(() => P._zutatenlisteAufText(kern, GUT, [{ basisname: 'anders.json', roh: { modulTyp: 'textsatz' } }], 'probe'), /nennt das Modul/);
  assert.throws(() => P._zutatenlisteAufText(kern, GUT, [{ basisname: 'textsatz-de.json', roh: { modulTyp: 'branding' } }], 'probe'), /nennt das Modul/);
});

test('[Zutatenliste·Bau] ein Kern ohne die Region (ein Stand vor ihr) bleibt unberührt', () => {
  assert.equal(P._zutatenlisteAufText('ohne Region', GUT, [{ basisname: 'textsatz-de.json', roh: { modulTyp: 'textsatz' } }], 'probe'), 'ohne Region');
});

test('[Zutatenliste·Bau und Kern] beide prüfen dieselbe Form und entscheiden gleich', () => {
  const V = kernLaden();
  for (const [name, liste] of FAELLE) {
    const bau = liste !== null && P.zutatenlisteFormFehler(liste).length === 0;
    const kern = V.zutatenlisteGeprueft(liste) !== null;
    assert.equal(kern, bau, name + ': Kern ' + kern + ', Bau ' + bau);
  }
  assert.deepEqual(V.zutatenlisteGeprueft(GUT), kopie(GUT));
});

// Eine unbekannte Art in richtiger Form: ein neues Modul braucht keine Änderung am Kern.
const mitArt = (art) => { const l = kopie(GUT); l.zutaten[0].art = art; return l; };
const NEUE_ARTEN = ['erfunden', 'neue-Art-2', 'a'.repeat(64)];
const annahmeFehler = (geprueft) => NEUE_ARTEN.filter((art) => { const r = geprueft(mitArt(art)); return !r || r.zutaten[0].art !== art; });

test('[Zutatenliste·Bau und Kern] eine unbekannte Art weist der Bau ab, der Kern nimmt sie an; alle Arten des Baus haben die Form des Kerns', () => {
  const V = kernLaden();
  const region = '/* AB_WERK_ZUTATENLISTE:BEGIN */\nconst AB_WERK_ZUTATENLISTE = null;\n/* AB_WERK_ZUTATENLISTE:END */';
  for (const art of NEUE_ARTEN) {
    assert.deepEqual(P.zutatenlisteFormFehler(mitArt(art)), ['zutaten[0].art kein bekannter modulTyp'], art);
    assert.throws(() => P._zutatenlisteAufText(region, mitArt(art), [{ basisname: 'textsatz-de.json', roh: { modulTyp: art } }], 'probe'), /Zutatenliste/);
  }
  assert.deepEqual(annahmeFehler(V.zutatenlisteGeprueft), []);
  for (const art of P.ZUTATEN_ARTEN) assert.ok(V.zutatenlisteGeprueft(mitArt(art)), art);
});

test('[Zutatenliste·Kern·Rot-Beweis] eine feste Artenliste im Kern und eine Prüfung ohne Muster fallen auf', () => {
  const quelle = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.ok(!quelle.includes('ZUTATEN_ARTEN'), 'der Kern trägt keine Artenliste');
  const a = quelle.indexOf('function zutatenlisteGeprueft('), b = quelle.indexOf('\n}\n', a);
  const code = quelle.slice(a, b + 2);
  const muster = 'text(z.art, /^[A-Za-z][A-Za-z0-9-]{0,63}$/)';
  assert.equal(code.split(muster).length, 2, 'Vorbedingung: die Prüfung der Art steht genau einmal da');
  const gebaut = (ersatz) => new Function(code.replace(muster, () => ersatz) + '\nreturn zutatenlisteGeprueft;')();
  assert.deepEqual(annahmeFehler(gebaut(muster)), []);
  assert.deepEqual(annahmeFehler(gebaut("['textsatz'].includes(z.art)")), NEUE_ARTEN, 'eine feste Liste weist neue Arten ab');
  assert.ok(gebaut("typeof z.art === 'string'")(mitArt('</script>')), 'ohne Muster ginge der Ausbruch durch; die Fälle oben werden dann rot');
});

// Was von der Liste im Klartext der gespeicherten Datei stünde: der Name des Felds, die Gerüst-Prüfsumme, jede Zutat-Prüfsumme.
function klartextFunde(umschlag, liste) {
  const text = typeof umschlag === 'string' ? umschlag : JSON.stringify(umschlag);
  const nadeln = ['zutatenliste', liste.geruest.pruefsumme, ...liste.zutaten.map((z) => z.pruefsumme)];
  return nadeln.filter((n) => text.includes(n));
}

test('[Zutatenliste·Rundlauf] 9.11: Produkt bauen, Depot anlegen, verschlüsseln, öffnen, jede Zutat gegen ihre Datei halten', async () => {
  const { V, dateien } = produktLaden();
  assert.ok(V.AB_WERK_ZUTATENLISTE && typeof V.AB_WERK_ZUTATENLISTE === 'object', 'Voraussetzung: das Produkt trägt eine Liste');
  await V.depotAnlegen(PW);
  const gespeichert = await V.depotSerialisieren();
  // Die Liste liegt im verschlüsselten Teil: weder ihr Name noch eine ihrer Prüfsummen steht im Klartext der Datei.
  assert.deepEqual(klartextFunde(gespeichert, V.getData().zutatenliste), []);
  await V.depotLaden(gespeichert, PW);
  const liste = V.getData().zutatenliste;
  assert.ok(V.zutatenlisteGeprueft(liste), 'die Liste im geöffneten Depot hat die richtige Form');
  const kernText = wurzelKopfzeileZuruecksetzen(require('../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(REPO, 'vivodepot.html')));
  assert.equal(liste.geruest.pruefsumme, sha(Buffer.from(kernText, 'utf8')), 'Gerüst: die Prüfsumme des ungebackenen Kerns, wie er ausgeliefert wird');
  assert.equal(liste.geruest.stand, 'kern/v' + /SCHALEN_STAND = 'v(\d+)'/.exec(kernText)[1] + '.html');
  assert.equal(liste.zutaten.length, dateien.length, 'je Modul eine Zutat');
  for (const datei of dateien) {
    const z = liste.zutaten.find((x) => x.pfad.split('/').pop() === path.basename(datei));
    assert.ok(z, 'Zutat für ' + path.basename(datei));
    assert.equal(z.pruefsumme, sha(fs.readFileSync(datei)), 'Prüfsumme von ' + path.basename(datei));
    assert.equal(z.art, JSON.parse(fs.readFileSync(datei, 'utf8')).modulTyp);
  }
  assert.ok(!/zugangsart|odooProduktVorlageId|preis/i.test(JSON.stringify(liste)), 'keine Vertriebsangabe (9.9)');
});

test('[Zutatenliste·Klartext·Rot-Beweis] eine Kopie der Liste als Umschlagfeld fällt auf', async () => {
  const { V } = produktLaden();
  await V.depotAnlegen(PW);
  const umschlag = JSON.parse(JSON.stringify(await V.depotSerialisieren()));
  const liste = V.getData().zutatenliste;
  assert.deepEqual(klartextFunde(umschlag, liste), [], 'Vorbedingung: der echte Umschlag trägt nichts davon');
  const verraten = Object.assign({}, umschlag, { beschreibung: { geruest: liste.geruest, zutaten: liste.zutaten } });
  assert.deepEqual(klartextFunde(verraten, liste).length, 1 + liste.zutaten.length, 'jede Prüfsumme im Klartext wird gefunden');
  assert.deepEqual(klartextFunde(Object.assign({}, umschlag, { zutatenliste: null }), liste), ['zutatenliste'], 'der Feldname wird gefunden');
});

test('[Zutatenliste·unverändert] die Liste im Depot ist eine Kopie und bleibt nach Speichern und Öffnen gleich', async () => {
  const { V } = produktLaden();
  await V.depotAnlegen(PW);
  const vorher = kopie(V.getData().zutatenliste);
  assert.notEqual(V.getData().zutatenliste, V.AB_WERK_ZUTATENLISTE, 'kein Verweis auf die Bau-Region');
  for (let i = 0; i < 2; i++) await V.depotLaden(await V.depotSerialisieren(), PW);
  assert.deepEqual(V.getData().zutatenliste, vorher);
});

test('[Zutatenliste·ohne Rezept] ein Kern ohne Rezept schreibt null, nichts wird erfunden', async () => {
  const V = kernLaden();
  assert.equal(V.AB_WERK_ZUTATENLISTE, null);
  await V.depotAnlegen(PW);
  assert.equal(V.getData().zutatenliste, null);
  assert.equal(V.leeresDepot().zutatenliste, null);
});

test('[Zutatenliste·Sub-Depot] ein Sub-Depot bekommt beim Anlegen dieselbe Liste', async () => {
  const { V } = produktLaden();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  const e = await V.subDepotAnlegen({ bezeichnung: 'Kind', inhaberin: 'Kind', verwaltungsTyp: 'verwaltet' }, 'Sub-Zutaten-2026!');
  const { inhalt } = await V.subDepotEntsiegeln(e.umschlag, 'Sub-Zutaten-2026!');
  assert.ok(V.zutatenlisteGeprueft(inhalt.zutatenliste), 'das Sub-Depot trägt eine Liste');
  assert.deepEqual(inhalt.zutatenliste, V.getData().zutatenliste);
});

test('[Zutatenliste·Import·Rot-Beweis] ein Import übernimmt nie eine Liste aus fremden Daten', () => {
  const V = kernLaden();
  assert.ok(V.VOLLIMPORT_DRAUSSEN_SCHLUESSEL.includes('zutatenliste'));
  V.setData(V.leeresDepot());
  const fremd = V.vollExportJSON({ sensibel: true });
  fremd.depot.zutatenliste = kopie(GUT);
  V.setData(V.leeresDepot());
  V.importAnwenden(V.importPlan('json', JSON.stringify(fremd)), {});
  assert.equal(V.getData().zutatenliste, null);
});
