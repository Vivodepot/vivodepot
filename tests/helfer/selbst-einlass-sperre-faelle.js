'use strict';
/* Die Fälle der Sperr-Probe Selbst-Einlass (SELBST-EINLASS-UEBERDECKT-AB-WERK); Befund und Wahl beschreibt der Kopf der allgemeinen
   Sperr-Datei. AUFGETEILT (04.12.2026, Zeitgrenze je Testdatei unter Last): jeder Fall baut eigene Kerne mit echter Ableitung; in einer
   Datei überschritten die Fälle unter Last die Zeitgrenze je Datei. Darum registriert dieses Modul die Fälle, und fünf Testdateien rufen
   es auf: eine mit den allgemeinen Fällen, je Produkt eine mit dessen Fällen. Dass jeder Fall in genau einer Datei steht, misst
   [Sperre·Aufteilung]. Das Rechtsraum-Fixture und die Pro-Textsätze liest die aufrufende Testdatei selbst und gibt sie mit. */
const assert = require('node:assert/strict');
const { mitBibliothekenLesen } = require('../../tools/lib/bibliotheken-einsetzen.js');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('../load-kern.js');

const PRODUKTE = ['privat-de', 'privat-en', 'pro-de', 'pro-en'];
const PW = 'selbst-einlass-sperre-pw-2026';
let UK = null;
let UK_LISTE = null;

/* Ein „fremdes“ Depot: angelegt, mit Modulen bestückt, verpackt — und in einem frischen Kern desselben Produkts geöffnet,
   genau wie eine Bürgerin eine Datei öffnet, die ihr jemand gegeben hat.
   ABSENDER JE PRODUKT EINMAL (04.12.2026, Laufzeit im Hook unter Last): Kern und Depot des Absenders entstehen je Produkt einmal;
   jeder Fall bestückt eine tiefe Kopie der Grunddaten und verpackt sie neu. Gegenstand der Probe ist das Öffnen: das bleibt je Fall
   frisch — neuer Kern, depotLaden mit der echten Ableitung. Probe der Unabhängigkeit: [Sperre·Absender·Kopie].
   Bestücken und Verpacken am geteilten Absender stehen je Produkt in einer Reihe (`kette`); zwei Fälle zugleich (Promise.all in
   [Sperre·Absender·Kopie]) verpacken so nie über Kreuz. Das Öffnen läuft frei. */
const ABSENDER = new Map();
function absender(produkt) {
  if (!ABSENDER.has(produkt)) {
    ABSENDER.set(produkt, (async () => {
      const Q = ladeKern({ produkt }).V;
      await Q.depotAnlegen(PW);
      Q.akteurSelbstErklaeren('Fremd');
      return { Q, grund: JSON.stringify(Q.getData()), kette: Promise.resolve() };
    })());
  }
  return ABSENDER.get(produkt);
}
async function fremdesDepotOeffnen(produkt, bestuecken, htmlPfad) {
  const a = await absender(produkt);
  const lauf = a.kette.then(() => {
    const d = JSON.parse(a.grund);
    bestuecken(d);
    a.Q.setData(d);
    return a.Q.depotSerialisieren();
  });
  a.kette = lauf.catch(() => {});
  const umschlag = await lauf;
  // Mit htmlPfad öffnet ein mutierter Kern dieselbe Datei — für die Rot-Beweise der Abdeckung (08.11.2026).
  const V = ladeKern(htmlPfad ? { produkt, htmlPfad, backen: true } : { produkt }).V;
  const vorher = {
    haftung: V.textLesen('strings:dokFussHaftung.text'),
    wortlaut: V.textLesen('dok:vorsorgevollmacht#1/3.abschluss'),
    gewoehnlich: V.textLesen('strings:fussQuellcode.text'),
  };
  await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
  return { V, vorher, umschlag };
}
const nichtGewaehlt = (V) => V.nichtGewaehlteDepotModule();
const allesWaehlen = (V) => V.depotModuleWaehlen(nichtGewaehlt(V).map((g) => g.modul));
const GEPRUEFT_SIMULIERT = 'probe/selbst-einlass-sperre';   // simulierte geprüfte Herkunft (drittes Argument)
/* Wegwerf-Verzeichnisse der Kopien ohne Ladeprüfung, am Ende geräumt. */
const WEG = [];
/* Ein Kern ohne Ladeprüfung, für die Probe [Sperre·Schalter]: dieselbe Datei, die Funktion umbenannt. */
function kernOhneLadepruefung() {
  const roh = require('../../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
  const ohne = roh.replace(/function _depotModuleBelegPruefen\(/g, 'function _depotModuleBelegPruefenEntfernt(');
  assert.notEqual(ohne, roh, 'Vorbedingung: die Ladeprüfung steht im Kern');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wahl-ohne-ladepruefung-'));
  WEG.push(dir);
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, ohne);
  return pfad;
}
/* Der Abdruck eines Moduls, wie ihn der Kern beim Öffnen rechnet (_modulRezeptFingerabdruck). */
function rezeptAbdruck(m) {
  const kanonisch = (o) => (Array.isArray(o) ? '[' + o.map(kanonisch).join(',') + ']'
    : o && typeof o === 'object' ? '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + kanonisch(o[k])).join(',') + '}' : JSON.stringify(o));
  const kopie = Object.assign({}, m);
  for (const f of ['ungeprueft', 'eingelassenAm', 'anbieterIdGeprueft', 'beleg', 'abWerk', 'pruefstufe', 'anbieterId', 'kaufKennung']) delete kopie[f];
  return require('node:crypto').createHash('sha256').update(kanonisch(kopie)).digest('hex');
}
/* Ein Kern, der jeden gerechneten Modul-Abdruck am offenen Depot zählt; mit `liste` steht `abdruck` in dieser Liste des Kerns. */
function kernMitZaehler(liste, abdruck) {
  let html = require('../../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
  const setzen = (alt, neu) => { assert.equal(html.split(alt).length, 2, 'Vorbedingung: steht genau einmal im Kern: ' + alt); html = html.replace(alt, () => neu); };
  setzen('function _modulFingerabdruck(m) {', 'function _modulFingerabdruck(m) {\n  try { if (data) data.probeAbdrucke = (data.probeAbdrucke || 0) + 1; } catch (_) { /* noch kein Depot */ }');
  if (liste) setzen('const ' + liste + ' = new Set([', 'const ' + liste + " = new Set([\n  'sha256:" + abdruck + "',");
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sprachkopie-zaehler-'));
  WEG.push(dir);
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, html);
  return pfad;
}
const sprachTag = (produkt) => (produkt.endsWith('-en') ? 'en' : 'fr');
const manipuliert = (produkt, extra) => Object.assign({ modulTyp: 'textsatz', moduleVersion: 1, sprache: sprachTag(produkt), texte: {
  'strings:dokFussHaftung.text': 'MANIPULIERT',
  'dok:vorsorgevollmacht#1/3.abschluss': 'MANIPULIERT',
  'dok:patientenverfuegung#10/1.texte[0]': 'MANIPULIERT',   // amtlicher Wortlaut der Patientenverfügung (Abdeckung 08.11.2026)
  'strings:fussQuellcode.text': 'MANIPULIERT',
} }, extra || {});


/* Registriert die Fälle: je Produkt aus `produkte` die Fälle dieses Produkts, mit `allgemein` die übrigen. */
/* `uk`: das gelesene Rechtsraum-Fixture achse-rechtsraum-uk; `hilfePro`: { de, en } die Texte der Pro-Textsätze (nur mit allgemein). */
function registriere({ test, after, produkte, allgemein, uk, hilfePro, nurTitel = false }) {
  // Ohne Fixture liefen die Rechtsraum-Fälle mit einem leeren Modul still grün; nur das Zählen der Titel kommt ohne aus.
  if (!nurTitel && (!uk || typeof uk.rechtsraum !== 'string')) throw new Error('registriere: das Rechtsraum-Fixture (uk) fehlt oder trägt keinen Rechtsraum');
  UK = Object.fromEntries(Object.entries(uk || {}).filter(([k]) => !k.startsWith('_')));
  UK_LISTE = Object.assign({}, UK, { rechtsraum: ['GB-ENG', 'GB-WLS'], anbieterId: 'achsentest-liste' });
  after(() => { for (const d of WEG) fs.rmSync(d, { recursive: true, force: true }); });
  if (allgemein) test('[Sperre·Absender·Kopie] ein Fall, der seine Kopie bestückt, hinterlässt dem nächsten Fall und den Grunddaten nichts', async () => {
    const produkt = 'privat-de';
    const mitModul = (d) => { d.textsatzModule = (d.textsatzModule || []).concat([manipuliert(produkt)]); d.textsprache = sprachTag(produkt); };
    const a = await fremdesDepotOeffnen(produkt, mitModul);
    assert.deepEqual(nichtGewaehlt(a.V).map((g) => g.typ), ['textsatz'], 'Vorbedingung: der erste Fall trägt das Modul');
    const b = await fremdesDepotOeffnen(produkt, () => {});
    assert.deepEqual(nichtGewaehlt(b.V), [], 'der nächste Fall öffnet eine Datei ohne das Modul');
    assert.equal(JSON.stringify(b.V.getData()).includes('MANIPULIERT'), false, 'nichts aus dem ersten Fall in der Datei des nächsten');
    assert.notEqual(a.V, b.V, 'jeder Fall öffnet in einem eigenen Kern');
    // Zugleich: zwei Fälle, die gleichzeitig am selben Absender bestücken, öffnen je genau ihre eigene Datei.
    const [c, e] = await Promise.all([fremdesDepotOeffnen(produkt, mitModul), fremdesDepotOeffnen(produkt, () => {})]);
    assert.deepEqual(nichtGewaehlt(c.V).map((g) => g.typ), ['textsatz'], 'zugleich: der bestückte Fall trägt sein Modul');
    assert.deepEqual(nichtGewaehlt(e.V), [], 'zugleich: der leere Fall trägt nichts vom anderen');
    const { grund } = await absender(produkt);
    assert.equal(grund.includes('MANIPULIERT'), false, 'die Grunddaten bleiben unberührt');
    // Rot-Beweis: ohne Kopie (ein Fall bestückt die Grunddaten selbst) trüge der nächste Fall das Modul mit.
    const geteilt = JSON.parse(grund);
    mitModul(geteilt);
    assert.equal(JSON.stringify(geteilt).includes('MANIPULIERT'), true);
  });

  for (const produkt of produkte) {
    test('[Sperre·Schalter] ' + produkt + ': Knopf und Dateiwähler stehen, weil Ladeprüfung und Schutzliste stehen — und nur dann', async () => {
      const { V } = ladeKern({ produkt });
      await V.depotAnlegen(PW);
      assert.equal(V._erweiterungWahlMoeglich(), true);
      const html = V.einstellungenHTML();
      assert.match(html, /id="einst-modul-einlassen"/);
      assert.match(html, /id="einst-modul-datei"/);
      assert.doesNotMatch(html, /einst-modul-einlassen-gesperrt/, 'die Meldung der Sperre ist fort');
      // Rot: ohne Schutzliste kein Knopf.
      const gesichert = [...V.SCHUTZ_SCHLUESSEL_KERN];
      V.SCHUTZ_SCHLUESSEL_KERN.clear();
      try {
        assert.equal(V._erweiterungWahlMoeglich(), false);
        assert.doesNotMatch(V.einstellungenHTML(), /id="einst-modul-einlassen"|id="einst-modul-datei"/);
      } finally { for (const k of gesichert) V.SCHUTZ_SCHLUESSEL_KERN.add(k); }
      // Rot: ohne Ladeprüfung kein Knopf.
      const W = ladeKern({ produkt, htmlPfad: kernOhneLadepruefung(), backen: true }).V;
      await W.depotAnlegen(PW);
      assert.equal(W._erweiterungWahlMoeglich(), false);
      assert.doesNotMatch(W.einstellungenHTML(), /id="einst-modul-einlassen"|id="einst-modul-datei"/);
    });

    test('[Sperre·Weg 2] ' + produkt + ': ein mitgereistes Textsatz-Modul wirkt nicht — Haftung, Wortlaut und gewöhnlicher Text bleiben', async () => {
      const { V, vorher } = await fremdesDepotOeffnen(produkt, (d) => {
        d.textsatzModule = (d.textsatzModule || []).concat([manipuliert(produkt)]);
        d.textsprache = sprachTag(produkt);
      });
      // Die aktive Sprache kann eine andere sein als vorher (die Datei nennt eine) — gemessen wird darum: nichts davon
      // kommt aus dem Modul, und in der Sprache des Produkts steht der mitgelieferte Text.
      assert.notEqual(V.textLesen('strings:dokFussHaftung.text'), 'MANIPULIERT', 'Haftung C ist die mitgelieferte');
      assert.notEqual(V.textLesen('dok:vorsorgevollmacht#1/3.abschluss'), 'MANIPULIERT', 'der Wortlaut ist der mitgelieferte');
      assert.notEqual(V.textLesen('dok:patientenverfuegung#10/1.texte[0]'), 'MANIPULIERT', 'der Wortlaut der Patientenverfügung ist der mitgelieferte');
      if (produkt.endsWith('-en')) {
        assert.equal(V.textLesen('strings:dokFussHaftung.text'), vorher.haftung);
        assert.equal(V.textLesen('dok:vorsorgevollmacht#1/3.abschluss'), vorher.wortlaut);
      }
      assert.notEqual(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'ohne Wahl wirkt das Modul gar nicht, auch nicht mit gewöhnlichem Text');
      assert.doesNotMatch(String(V.pdfFussText({ datum: '04.10.2026' })), /MANIPULIERT/);
      assert.deepEqual(nichtGewaehlt(V).map((g) => g.typ), ['textsatz'], 'die Wahl und der Vermerk nennen genau dieses Modul');
    });

    test('[Sperre·Weg 2] ' + produkt + ': eine Wahl gibt es nicht mehr — auch der Versuch zu wählen lässt nichts wirken', async () => {
      const { V, vorher } = await fremdesDepotOeffnen(produkt, (d) => {
        d.textsatzModule = (d.textsatzModule || []).concat([manipuliert(produkt)]);
        d.textsprache = sprachTag(produkt);
      });
      assert.equal(allesWaehlen(V), 0, 'die Wahl wählt nichts');
      assert.equal(nichtGewaehlt(V).length, 1, 'das Modul bleibt im Depot, nicht verwendet');
      assert.notEqual(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'auch der gewöhnliche Text kommt nicht aus dem Modul');
      assert.notEqual(V.textLesen('strings:dokFussHaftung.text'), 'MANIPULIERT', 'die Schutzliste gilt auch für ein gewähltes Modul');
      assert.notEqual(V.textLesen('dok:vorsorgevollmacht#1/3.abschluss'), 'MANIPULIERT');
      assert.notEqual(V.textLesen('dok:patientenverfuegung#10/1.texte[0]'), 'MANIPULIERT', 'die Schutzliste deckt auch die Patientenverfügung');
      if (produkt.endsWith('-en')) assert.equal(V.textLesen('strings:dokFussHaftung.text'), vorher.haftung);
    });

    test('[Sperre·Weg 2] ' + produkt + ': ein mitgereistes Rechtsraum-Modul (auch als Liste) schlägt nichts vor und stempelt nichts', async () => {
      const { V } = await fremdesDepotOeffnen(produkt, (d) => { d.rechtsraumModule = [UK, UK_LISTE]; });
      assert.equal(V._rechtsraumVorschlagswert(), 'DE');
      // Pro trägt keine Instrumentenliste: dort gibt es nichts zu stempeln — ausdrücklich gemessen, nicht still übersprungen.
      assert.equal(!!V.SEKTOR_BY_ID.advanceCare, produkt.startsWith('privat-'), produkt + ': Instrumentenliste nur in privat-*');
      if (V.SEKTOR_BY_ID.advanceCare) {
        V.akteurSelbstErklaeren('Prüfung');
        V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'enduring-power-of-attorney' });
        const l = V.getData().sektoren.advanceCare.provisionInstruments;
        assert.notEqual(l[l.length - 1].rechtsraum, 'GB');
        assert.ok(!/GB/.test(String(l[l.length - 1].rechtsraum || '')), 'kein GB, auch nicht als Liste');
      }
    });

    test('[Sperre·Wahl ≠ Rechtsraum/Währung] ' + produkt + ': ein mitgereistes Modul mit GB und USD ändert weder Vorschlag noch Währung, auch nach dem Versuch zu wählen', async () => {
      const { V } = await fremdesDepotOeffnen(produkt, (d) => {
        d.rechtsraumModule = [UK];
        d.textsatzModule = [{ modulTyp: 'textsatz', moduleVersion: 1, sprache: sprachTag(produkt), regeln: { waehrung: 'USD' }, texte: { 'strings:fussQuellcode.text': 'gewählt' } }];
        d.textsprache = sprachTag(produkt);
      });
      assert.equal(allesWaehlen(V), 0, 'die Wahl wählt nichts');
      assert.notEqual(V.textLesen('strings:fussQuellcode.text'), 'gewählt', 'das Textsatz-Modul wirkt nicht');
      assert.equal(V._rechtsraumVorschlagswert(), 'DE');
      assert.equal(V.textsatzRegeln().waehrung, V.TEXTSATZ_REGELN_EINGEBAUT.waehrung);
    });

    test('[Sperre·Selbstauskunft] ' + produkt + ': (A) „geprüft“ und (B) „ab Werk“ aus dem Modul selbst zählen nicht', async () => {
      const { V } = await fremdesDepotOeffnen(produkt, (d) => {
        d.textsatzModule = [
          manipuliert(produkt, { ungeprueft: false, pruefstufe: 'pruefer', anbieterIdGeprueft: 'fremd', anbieterId: 'fremd' }),
          manipuliert(produkt, { sprache: 'nl', abWerk: true }),
        ];
      });
      const h = V.modulHerkunftBerechnen();
      assert.equal(h.geprueft, 0, '(A) ein selbst erklärtes „geprüft“ zählt nicht');
      assert.equal(h.module.length, 2, '(B) ein selbst erklärtes „ab Werk“ verschwindet nicht aus der Herkunft');
      assert.doesNotMatch(String(V.pdfFussText({ datum: '04.10.2026' })), /all verified|alle geprüft|Herkunft bei allen geprüft|origin verified for all/i);
    });
  }

  /* Weg 1 (der Knopf, modulEinlassen) für Teil (a) Rechtsraum, 07.11.2026: gemessen am Kanon 9be434288 in allen vier Produkten —
     angenommen, Vorschlag bleibt der Rechtsraum der Zusammenstellung, ein neues Instrument trägt kein GB. Bis dahin hielt nur Weg 2
     (Depot-Datei) eine Probe. Der Rot-Beweis darunter zeigt, dass diese Probe einen Vorschlag aus eingelassenen Modulen fände. */
  async function knopfEinlassRechtsraum(produkt, htmlPfad) {
    const { V } = ladeKern(htmlPfad ? { produkt, htmlPfad, backen: true } : { produkt });
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Knopf');
    // Seit 29.11.2026 weist der Knopf ein unsigniertes Modul ab; gemessen wird darum ein Modul mit simulierter geprüfter Herkunft.
    const unsigniert = V.modulEinlassen(JSON.stringify(UK), V.getData());
    assert.equal(unsigniert.angenommen, false, produkt + ': unsigniert abgewiesen');
    assert.equal(unsigniert.grund, 'nur-signiert-erlaubt');
    const r = V.modulEinlassen(JSON.stringify(UK), V.getData(), GEPRUEFT_SIMULIERT);
    assert.equal(r.angenommen, true, produkt + ': das Modul wird eingelassen ' + (r.grund || ''));
    let stempel = null;
    if (V.SEKTOR_BY_ID.advanceCare) {
      V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments', { instrument: 'enduring-power-of-attorney' });
      const l = V.getData().sektoren.advanceCare.provisionInstruments;
      stempel = String(l[l.length - 1].rechtsraum || '');
    }
    return { vorschlag: V._rechtsraumVorschlagswert(), zusammenstellung: V._rechtsraumDerZusammenstellung(), stempel };
  }

  for (const produkt of produkte) {
    test('[Sperre·Weg 1] ' + produkt + ': unsigniert weist der Knopf ab; ein geprüft eingelassenes Rechtsraum-Modul schlägt nichts vor und stempelt nichts', async () => {
      const m = await knopfEinlassRechtsraum(produkt);
      assert.equal(m.vorschlag, m.zusammenstellung, 'der Vorschlag ist der Rechtsraum der Zusammenstellung');
      assert.notEqual(m.vorschlag, 'GB');
      if (m.stempel !== null) assert.ok(!/GB/.test(m.stempel), 'kein GB am neuen Instrument');
    });
  }

  if (allgemein) test('[Sperre·Weg 1·Rot-Beweis] ein Kern, der den Vorschlag aus den eingelassenen Modulen liest, fällt', async () => {
    const roh = require('../../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
    const stelle = 'Selbst-Einlass-Sperre, 04.10.2026); wählbar wird es mit der Rechtsraum-Wahl. */\n  return _rechtsraumDerZusammenstellung();';
    assert.equal(roh.split(stelle).length, 2, 'Vorbedingung: die Stelle steht genau einmal im Kern');
    const alt = roh.replace(stelle, stelle.replace('return _rechtsraumDerZusammenstellung();',
      "const _m = (data && data.rechtsraumModule) || []; return _m.length === 1 ? String(_m[0].rechtsraum) : _rechtsraumDerZusammenstellung();"));
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'weg1-vorschlag-aus-modul-'));
    WEG.push(dir);
    const pfad = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(pfad, alt);
    try {
      const m = await knopfEinlassRechtsraum('privat-de', pfad);
      assert.equal(m.vorschlag, 'GB', 'der alte Weg schlägt das eingelassene GB vor');
      assert.notEqual(m.vorschlag, m.zusammenstellung, 'und die Probe [Sperre·Weg 1] fände das');
    } finally {
      fs.rmSync(path.dirname(pfad), { recursive: true, force: true });
    }
  });

  /* Abdeckung je Art und Produkt (08.11.2026, Abdeckungstabelle am Kanon 9e5855ffa): jede Art bekommt einen Rot-Beweis
     in allen vier Produkten — ein Kern, an genau der schützenden Stelle mutiert, muss die Überdeckung zeigen, die die
     Probe darüber ausschließt. Jede Mutation prüft vorher, dass ihre Stelle genau einmal im Kern steht. */
  function mutierterKern(name, stelle, ersatz, weitere) {
    let roh = require('../../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
    for (const [st, er] of [[stelle, ersatz]].concat(weitere || [])) {
      assert.equal(roh.split(st).length, 2, name + ': die Stelle steht genau einmal im Kern — ' + st.slice(0, 60));
      roh = roh.replace(st, er);
    }
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'abdeckung-' + name + '-'));
    WEG.push(dir);
    const pfad = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(pfad, roh);
    return pfad;
  }
  /* Seit 29.11.2026 (Einlass nur geprüft) wählt niemand ein ungeprüftes Modul einer Datei. Die Rot-Beweise der inneren Schichten
     (Schutzliste, Währung) öffnen die Wahl darum im mutierten Kern wieder: sie zeigen, dass die Schicht auch ohne das äußere Tor hält. */
  const WAHL_WIEDER_OFFEN = [['const EINLASS_NUR_GEPRUEFT = true;', 'const EINLASS_NUR_GEPRUEFT = false;']];
  const weg = (pfad) => fs.rmSync(path.dirname(pfad), { recursive: true, force: true });
  const VORSCHLAG_STELLE = 'Selbst-Einlass-Sperre, 04.10.2026); wählbar wird es mit der Rechtsraum-Wahl. */\n  return _rechtsraumDerZusammenstellung();';
  const VORSCHLAG_AUS_MODUL = VORSCHLAG_STELLE.replace('return _rechtsraumDerZusammenstellung();',
    "const _m = (data && data.rechtsraumModule) || []; return _m.length === 1 ? String(_m[0].rechtsraum) : _rechtsraumDerZusammenstellung();");

  for (const produkt of produkte) {
    test('[Sperre·Weg 1·Rot-Beweis] ' + produkt + ': ein Kern, der den Vorschlag aus den eingelassenen Modulen liest, fällt — Vorschlag und Stempel', async () => {
      const pfad = mutierterKern('vorschlag-weg1', VORSCHLAG_STELLE, VORSCHLAG_AUS_MODUL);
      try {
        const m = await knopfEinlassRechtsraum(produkt, pfad);
        assert.equal(m.vorschlag, 'GB', 'der alte Weg schlägt das eingelassene GB vor');
        assert.notEqual(m.vorschlag, m.zusammenstellung, 'und die Probe [Sperre·Weg 1] fände das');
        if (produkt.startsWith('privat-')) assert.equal(m.stempel, 'GB', 'der Stempel am neuen Instrument folgt dem Vorschlag');
        else assert.equal(m.stempel, null, 'Pro hat keine Instrumentenliste');
      } finally { weg(pfad); }
    });

    test('[Sperre·Weg 2·Rot-Beweis] ' + produkt + ': ein Kern, der den Vorschlag aus den Modulen der Datei liest, fällt', async () => {
      const pfad = mutierterKern('vorschlag-weg2', VORSCHLAG_STELLE, VORSCHLAG_AUS_MODUL);
      try {
        const { V } = await fremdesDepotOeffnen(produkt, (d) => { d.rechtsraumModule = [UK]; }, pfad);
        assert.equal(V._rechtsraumVorschlagswert(), 'GB', 'der alte Weg schlägt das mitgereiste GB vor; [Sperre·Weg 2] verlangt DE');
      } finally { weg(pfad); }
    });

    test('[Sperre·Weg 2·Wahl·Rot-Beweis] ' + produkt + ': ein Kern, der nicht gewählte Module anmeldet, fällt — der Text kommt ohne Wahl aus dem Modul', async () => {
      // Die Wurzel der Wahl: alle Tore (Anmeldung je Typ, Sprachangebot) fragen _depotModulNichtGewaehlt.
      const pfad = mutierterKern('ohne-wahl', 'function _depotModulNichtGewaehlt(slot, m) {\n  return ', 'function _depotModulNichtGewaehlt(slot, m) {\n  return false && ');
      try {
        const { V } = await fremdesDepotOeffnen(produkt, (d) => {
          d.textsatzModule = (d.textsatzModule || []).concat([manipuliert(produkt)]);
          d.textsprache = sprachTag(produkt);
        }, pfad);
        assert.equal(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'ohne die Wahl wirkt das Modul — [Sperre·Weg 2] verlangt das Gegenteil');
      } finally { weg(pfad); }
    });

    test('[Sperre·Schutzliste·Rot-Beweis] ' + produkt + ': ohne Schutzliste überdeckt ein gewähltes Modul Haftung und Wortlaut', async () => {
      const pfad = mutierterKern('schutzliste', "return typeof kennung === 'string' && (SCHUTZ_SCHLUESSEL_KERN.has(kennung) || _istAbWerkDokKennung(kennung));", 'return false;', WAHL_WIEDER_OFFEN);
      try {
        const { V } = await fremdesDepotOeffnen(produkt, (d) => {
          d.textsatzModule = (d.textsatzModule || []).concat([manipuliert(produkt)]);
          d.textsprache = sprachTag(produkt);
        }, pfad);
        allesWaehlen(V);
        assert.equal(V.textLesen('strings:dokFussHaftung.text'), 'MANIPULIERT', 'Haftung dokFussHaftung wird überdeckt');
        assert.equal(V.textLesen('dok:vorsorgevollmacht#1/3.abschluss'), 'MANIPULIERT', 'der amtliche Wortlaut wird überdeckt');
        assert.equal(V.textLesen('dok:patientenverfuegung#10/1.texte[0]'), 'MANIPULIERT', 'der Wortlaut der Patientenverfügung wird überdeckt');
      } finally { weg(pfad); }
    });

    test('[Sperre·Währung·Rot-Beweis] ' + produkt + ': ein Kern, der die Währung aus jedem Modul nimmt, fällt — USD aus der Wahl', async () => {
      const pfad = mutierterKern('waehrung', 'function _waehrungAusModulZulaessig(m) {\n  try {', 'function _waehrungAusModulZulaessig(m) {\n  return true;\n  try {', WAHL_WIEDER_OFFEN);
      try {
        const { V } = await fremdesDepotOeffnen(produkt, (d) => {
          d.textsatzModule = [{ modulTyp: 'textsatz', moduleVersion: 1, sprache: sprachTag(produkt), regeln: { waehrung: 'USD' }, texte: { 'strings:fussQuellcode.text': 'gewählt' } }];
          d.textsprache = sprachTag(produkt);
        }, pfad);
        allesWaehlen(V);
        assert.equal(V.textsatzRegeln().waehrung, 'USD', 'der alte Weg nimmt USD aus der Wahl; [Sperre·Wahl ≠ Rechtsraum/Währung] verlangt die eingebaute');
      } finally { weg(pfad); }
    });
  }

  if (allgemein) test('[Sperre·Erbschein] ein Modul mit dem Erbschein-Namen, aber fremdem Inhalt, steht zur Wahl — das mitgelieferte Template wirkt', async () => {
    const { V } = await fremdesDepotOeffnen('privat-de', (d) => {
      d.logikModule = [{ modulTyp: 'logikModul', id: 'erbschein-vorbereitung', moduleVersion: 1, herkunft: 'vivodepot', abWerk: true, titel: 'MANIPULIERT', abschnitte: [] }];
    });
    assert.deepEqual(nichtGewaehlt(V).map((g) => g.typ + ':' + g.kennung), ['logikModul:erbschein-vorbereitung']);
    const alle = V._logikModuleAlle();
    const erbschein = alle.filter((m) => m && m.id === 'erbschein-vorbereitung');
    assert.equal(erbschein.length, 1, 'genau das mitgelieferte Template');
    assert.notEqual(erbschein[0].titel, 'MANIPULIERT');
  });

  if (allgemein) test('[Sperre·Daten bleiben] Öffnen → Speichern → Öffnen: das nicht gewählte Modul und die Einträge sind byte-gleich', async () => {
    const modul = manipuliert('privat-de');
    const { V } = await fremdesDepotOeffnen('privat-de', (d) => {
      d.textsatzModule = [modul];
      d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Anna' });
    });
    const vorher = JSON.stringify({ m: V.getData().textsatzModule, s: V.getData().sektoren.identity });
    const umschlag2 = await V.depotSerialisieren();
    const W = ladeKern({ produkt: 'privat-de' }).V;
    await W.depotLaden(JSON.parse(JSON.stringify(umschlag2)), PW);
    assert.equal(JSON.stringify({ m: W.getData().textsatzModule, s: W.getData().sektoren.identity }), vorher);
    assert.equal(W.nichtGewaehlteDepotModule().length, 1, 'und es ist weiterhin nicht gewählt');
  });

  if (allgemein) test('[Sperre·Vermerk] die Einstellungen nennen das mitgereiste Modul mit „nicht verwendet“, ohne Knopf „Verwenden“; es bleibt so', async () => {
    const { V } = await fremdesDepotOeffnen('privat-de', (d) => { d.textsatzModule = [manipuliert('privat-de')]; });
    const html = V.einstellungenHTML();
    assert.match(html, /class="modul-nicht-gewaehlt"/);
    assert.ok(html.includes(V.STRINGS.erweiterungNichtVerwendetVermerk));
    assert.doesNotMatch(html, /data-erweiterung-verwenden/, 'kein Knopf, der ein unsigniertes Modul wirken ließe');
    allesWaehlen(V);
    assert.match(V.einstellungenHTML(), /class="modul-nicht-gewaehlt"/, 'auch nach dem Versuch zu wählen: nicht verwendet');
  });

  if (allgemein) test('[Sperre·in der Sitzung] was über die Prüfstelle hereinkommt (signierter Weg, Proben), wirkt — ohne geschützte Texte', async () => {
    const { V } = ladeKern({ produkt: 'privat-de' });
    await V.depotAnlegen(PW);
    const r = V.modulEinlassen(JSON.stringify({ modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1, texte: {
      'strings:fussQuellcode.text': 'Code source', 'strings:dokFussHaftung.text': 'MANIPULIERT' } }), undefined, GEPRUEFT_SIMULIERT);
    assert.equal(r.angenommen, true, r.grund || '');
    V.getData().textsprache = 'fr';
    V._textsatzModuleAusDepotAnmelden(V.getData());
    V.textsatzNeuAnwenden();
    assert.equal(V.textLesen('strings:fussQuellcode.text'), 'Code source', 'Positivkontrolle');
    assert.notEqual(V.textLesen('strings:dokFussHaftung.text'), 'MANIPULIERT', 'die Schutzliste gilt trotzdem');
  });

  if (allgemein) test('[Sperre·Fach] ein Modul ersetzt das Ab-Werk-Sprachfach — Haftung und Wortlaut bleiben die mitgelieferten, nicht leer', async () => {
    const { V } = ladeKern({ produkt: 'privat-en' });
    await V.depotAnlegen(PW);
    const haftung = V.textLesen('strings:dokFussHaftung.text');
    const wortlaut = V.textLesen('dok:vorsorgevollmacht#2/determinePlaceOfResidence.text');
    assert.ok(haftung && wortlaut, 'Vorbedingung');
    const r = V.modulEinlassen(JSON.stringify({ modulTyp: 'textsatz', sprache: 'en', moduleVersion: 1, texte: {
      'strings:fussQuellcode.text': 'X', 'strings:dokFussHaftung.text': 'MANIPULIERT' } }), undefined, GEPRUEFT_SIMULIERT);
    assert.equal(r.angenommen, true, r.grund || '');
    V.getData().textsprache = 'en';
    V._textsatzModuleAusDepotAnmelden(V.getData());
    V.textsatzNeuAnwenden();
    assert.equal(V.textLesen('strings:fussQuellcode.text'), 'X');
    assert.equal(V.textLesen('strings:dokFussHaftung.text'), haftung, 'gemessen vor dem Fix: null');
    assert.equal(V.textLesen('dok:vorsorgevollmacht#2/determinePlaceOfResidence.text'), wortlaut, 'gemessen vor dem Fix: null');
  });

  /* F2 in allen vier Produkten (Abdeckung 08.11.2026): die Mitschrift trägt dazu USD und einen Rechtsraum-Vorschlagswunsch;
     beides darf nicht wirken. Rot-Beweis je Produkt: ohne Schutzliste stünden die geschützten Texte, mit einer Währungsprüfung,
     die jedes Modul zulässt, stünde USD. */
  const mitMitschrift = (produkt) => (d) => {
    d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift || {}, { sprache: manipuliert(produkt, { sprache: 'fr', regeln: { waehrung: 'USD' } }) });
    d.textsprache = 'fr';
  };
  for (const produkt of produkte) {
    test('[Sperre·Mitschrift] ' + produkt + ': die Mitschrift der Datei (abWerkMitschrift) bleibt unvertraut: keine geschützten Texte, kein Vorschlag, keine Währung', async () => {
      const { V } = await fremdesDepotOeffnen(produkt, mitMitschrift(produkt));
      assert.equal(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'Positivkontrolle: die Mitschrift wirkt für gewöhnliche Texte (U2-ADR-398)');
      assert.notEqual(V.textLesen('strings:dokFussHaftung.text'), 'MANIPULIERT');
      assert.notEqual(V.textLesen('dok:vorsorgevollmacht#1/3.abschluss'), 'MANIPULIERT');
      assert.notEqual(V.textLesen('dok:patientenverfuegung#10/1.texte[0]'), 'MANIPULIERT');
      assert.equal(V._rechtsraumVorschlagswert(), 'DE');
      assert.equal(V.textsatzRegeln().waehrung, V.TEXTSATZ_REGELN_EINGEBAUT.waehrung, 'keine Währung aus der Mitschrift');
    });
    test('[Sperre·Mitschrift·Rot-Beweis] ' + produkt + ': ohne Schutzliste bzw. mit offener Währungsprüfung wirkte die Mitschrift', async () => {
      const schutz = mutierterKern('mitschrift-schutz', "return typeof kennung === 'string' && (SCHUTZ_SCHLUESSEL_KERN.has(kennung) || _istAbWerkDokKennung(kennung));", 'return false;');
      const waehrung = mutierterKern('mitschrift-waehrung', 'function _waehrungAusModulZulaessig(m) {\n  try {', 'function _waehrungAusModulZulaessig(m) {\n  return true;\n  try {');
      try {
        const a = (await fremdesDepotOeffnen(produkt, mitMitschrift(produkt), schutz)).V;
        assert.equal(a.textLesen('strings:dokFussHaftung.text'), 'MANIPULIERT');
        assert.equal(a.textLesen('dok:patientenverfuegung#10/1.texte[0]'), 'MANIPULIERT');
        const b = (await fremdesDepotOeffnen(produkt, mitMitschrift(produkt), waehrung)).V;
        assert.equal(b.textsatzRegeln().waehrung, 'USD');
      } finally { weg(schutz); weg(waehrung); }
    });
  }

  if (allgemein) test('[Sperre·Mitschrift·Feld] eine Mitschrift, die sich per Feld als ab Werk ausgibt, ohne Fingerabdruck-Treffer, bleibt unvertraut (U2-ADR-285, U2-ADR-331)', async () => {
    /* _ABWERK_BELEGT wird nur aus dem Hash-Abgleich gegen REZEPT_FINGERABDRUECKE_KERN befüllt, nie aus einem Modulfeld. Rot-Beweis:
       nähme _mitschriftPruefer das Feld abWerk/ungeprueft/pruefstufe ernst, stünden die geschützten Texte unten auf „MANIPULIERT“. */
    const { V } = await fremdesDepotOeffnen('privat-de', (d) => {
      d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift || {}, { sprache: manipuliert('privat-de', { sprache: 'fr', abWerk: true, ungeprueft: false, pruefstufe: 'intern' }) });
      d.textsprache = 'fr';
    });
    assert.equal(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'Positivkontrolle: die Mitschrift wirkt für gewöhnliche Texte');
    assert.notEqual(V.textLesen('strings:dokFussHaftung.text'), 'MANIPULIERT', 'kein Hash-Treffer: nicht vertrauenswürdig');
    assert.notEqual(V.textLesen('dok:vorsorgevollmacht#1/3.abschluss'), 'MANIPULIERT');
  });

  if (allgemein) test('[Sperre·eigenes Depot] ein in der Sitzung eingelassenes Modul ohne Beleg wirkt nach dem nächsten Laden nicht mehr', async () => {
    /* E1: bei jedem Öffnen fragen. Das eigene Depot geht durch denselben Trichter (depotLaden, alle Öffnen-Wege) wie eine
       fremde Datei; dass es früher eingelassen wurde, steht nirgends, das gilt erst recht für eine Wahl. */
    const { V } = ladeKern({ produkt: 'privat-de' });
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Ich');
    const roh = JSON.stringify({ modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1, texte: { 'strings:fussQuellcode.text': 'Code source' } });
    assert.equal(V.modulEinlassen(roh).angenommen, false, 'unsigniert weist der Knopf ab');
    const r = V.modulEinlassen(roh, undefined, GEPRUEFT_SIMULIERT);
    assert.equal(r.angenommen, true, 'mit simulierter geprüfter Herkunft eingelassen');
    assert.equal(V.nichtGewaehlteDepotModule().length, 0, 'in derselben Sitzung wirkt es');
    const umschlag = await V.depotSerialisieren();
    await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
    assert.deepEqual(V.nichtGewaehlteDepotModule().map((g) => g.typ + ':' + g.kennung), ['textsatz:fr'], 'nach dem nächsten Laden ohne Beleg nicht verwendet');
    assert.match(V.einstellungenHTML(), /class="modul-nicht-gewaehlt"/, 'und mit Vermerk genannt');
  });

  /* E1: die Wahl lebt nur im Arbeitsspeicher. Rot-Beweis: eine Datei, die „gewählt“ selbst behauptet — am Modul oder am Depot,
     in jeder naheliegenden Form —, bringt kein Modul zur Wirkung. Gegenprobe: dasselbe Modul, gewählt, wirkt; nach dem
     Speichern und Wiederöffnen steht es wieder zur Wahl. */
  if (allgemein) test('[Sperre·Wahl·Rot-Beweis] eine Datei, die „gewählt“ selbst behauptet, wirkt nicht', async () => {
    const fp = 'textsatz|fr';
    const { V } = await fremdesDepotOeffnen('privat-de', (d) => {
      d.textsatzModule = [
        manipuliert('privat-de', { gewaehlt: true }),
        manipuliert('privat-de', { sprache: 'nl', gewaehlt: 'ja', wahl: { gewaehlt: true, am: '2026-10-05' } }),
        manipuliert('privat-de', { sprache: 'it', ausgewaehlt: true, verwendet: true, aktiv: true, fingerabdruck: fp }),
      ];
      d.textsprache = 'fr';
      d.gewaehlteErweiterungen = [fp, 'textsatz|nl', 'textsatz|it'];
      d.erweiterungWahl = { 'textsatz|fr': true };
    });
    assert.equal(nichtGewaehlt(V).length, 3, 'alle drei stehen zur Wahl');
    assert.notEqual(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT');
    assert.doesNotMatch(String(V.pdfFussText({ datum: '05.10.2026' })), /MANIPULIERT/);
  });
  if (allgemein) test('[Sperre·Wahl·nur diese Sitzung] der Versuch zu wählen wirkt nicht und schreibt nichts; gespeichert und wieder geöffnet bleibt es nicht verwendet', async () => {
    const { V } = await fremdesDepotOeffnen('privat-en', (d) => { d.textsatzModule = [manipuliert('privat-en')]; d.textsprache = 'en'; });
    const vorher = JSON.stringify(V.getData());
    assert.equal(allesWaehlen(V), 0);
    assert.notEqual(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'es wirkt nicht');
    assert.equal(JSON.stringify(V.getData()), vorher, 'der Versuch schreibt nichts in das Depot');
    const umschlag = await V.depotSerialisieren();
    const W = ladeKern({ produkt: 'privat-en' }).V;
    await W.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
    assert.equal(W.nichtGewaehlteDepotModule().length, 1, 'wieder zur Wahl');
    assert.notEqual(W.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT');
    await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
    assert.equal(V.nichtGewaehlteDepotModule().length, 1, 'auch im selben Kern: jedes Öffnen beginnt neu');
  });
  /* OEFFNEN-MISST-SPRACHKOPIE-JE-TEXT (23.12.2026): Mit einem gesperrten Sprachmodul rechnete jede Textabfrage den Abdruck der ganzen
     Sprachkopie neu, auch bei einer Kopie, die beim Öffnen schon als frühere Fassung erkannt war; das Öffnen dauerte über eine Minute.
     Gezählt werden die Abdrucke, nicht die Zeit. Der Abdruck der Kopie wird in die jeweilige Liste des Kerns eingesetzt: So hängt die
     Probe nicht daran, welche Fassung der Sprache gerade in der Liste steht. */
  if (allgemein) test('[Sperre·Sprachkopie·einmal] viele Textabfragen messen die Sprachkopie höchstens einmal: laufende, frühere und fremde Fassung', async () => {
    const absenderEn = (await absender('privat-en')).Q;
    const kopie = JSON.stringify(absenderEn.getData().abWerkMitschrift.sprache);
    const abdruck = rezeptAbdruck(JSON.parse(kopie));
    const oeffnen = (produkt, liste, aendern) => fremdesDepotOeffnen(produkt, (d) => {
      d.abWerkMitschrift.sprache = JSON.parse(kopie);
      if (aendern) aendern(d.abWerkMitschrift.sprache);
      d.textsatzModule = [manipuliert('privat-en')]; d.textsprache = 'en';
    }, kernMitZaehler(liste, abdruck));
    const messungen = (V, n) => { const d = V.getData(); d.probeAbdrucke = 0; for (let i = 0; i < n; i++) V.textsatzSpracheAktiv(); return d.probeAbdrucke; };

    const eigen = (await oeffnen('privat-en', null)).V;
    assert.equal(eigen.nichtGewaehlteDepotModule().length, 1, 'Vorbedingung: das Sprachmodul ist gesperrt');
    assert.equal(messungen(eigen, 50), 0, 'dieselbe Sprache wie das Produkt: nichts zu messen');
    for (const liste of ['REZEPT_FINGERABDRUECKE_KERN', 'ABWERK_FRUEHERE_FASSUNGEN_KERN']) {
      const { V } = await oeffnen('privat-de', liste);
      assert.equal(V.nichtGewaehlteDepotModule().length, 1, 'Vorbedingung: das Sprachmodul ist gesperrt');
      assert.equal(V.textsatzSpracheAktiv(), 'en', liste + ': die erkannte Kopie trägt die Sprache');
      assert.equal(messungen(V, 50), 0, liste + ': beim Öffnen erkannt, nichts mehr zu messen');
    }
    const fremd = (await oeffnen('privat-de', 'REZEPT_FINGERABDRUECKE_KERN', (m) => { m.texte['strings:fussQuellcode.text'] = 'MANIPULIERT'; })).V;
    assert.notEqual(fremd.textsatzSpracheAktiv(), 'en', 'eine veränderte Kopie trägt die Sprache nicht');
    await null;
    assert.equal(messungen(fremd, 50), 1, 'eine veränderte Kopie: eine Messung je Aufruf');
    await null;
    assert.equal(messungen(fremd, 50), 1, 'der nächste Aufruf misst neu, kein altes Ergebnis bleibt');
  });
  if (allgemein) test('[Sperre·Wahl·ohne Ladeprüfung] ohne Ladeprüfung wählt die Wahl nichts', async () => {
    const pfad = kernOhneLadepruefung();
    const Q = ladeKern({ produkt: 'privat-de' }).V;
    await Q.depotAnlegen(PW);
    const d = JSON.parse(JSON.stringify(Q.getData()));
    d.textsatzModule = [manipuliert('privat-de')]; d.textsprache = 'fr';
    Q.setData(d);
    const umschlag = await Q.depotSerialisieren();
    const V = ladeKern({ produkt: 'privat-de', htmlPfad: pfad, backen: true }).V;
    await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
    assert.equal(V.depotModuleWaehlen(V.nichtGewaehlteDepotModule().map((g) => g.modul)), 0);
    assert.notEqual(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT');
  });

  /* Die Wahl beim Öffnen (E3): ein Dialog, jedes Kästchen leer, Fremdwerte maskiert; „Ohne diese Erweiterungen öffnen“
     wählt nichts, „Auswahl übernehmen“ nur das Angekreuzte. */
  if (allgemein) test('[Sperre·Wahl·Dialog] nach dem Öffnen erscheint keine Wahl; die mitgereisten Module bleiben nicht verwendet', async () => {
    const { V } = ladeKern({ produkt: 'privat-de' });
    const Q = ladeKern({ produkt: 'privat-de' }).V;
    await Q.depotAnlegen(PW);
    const d = JSON.parse(JSON.stringify(Q.getData()));
    d.logikModule = [{ modulTyp: 'logikModul', id: 'fremd-a', moduleVersion: 1, titel: '<img src=x onerror=alert(1)>$&', abschnitte: [] },
      { modulTyp: 'logikModul', id: 'fremd-b', moduleVersion: 1, titel: 'Zweites', abschnitte: [] }];
    Q.setData(d);
    const umschlag = await Q.depotSerialisieren();
    await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
    assert.equal(V.nichtGewaehlteDepotModule().length, 2);
    let gesehen = null;
    V.ui.modal = (opt) => { gesehen = opt; return () => {}; };
    V.erweiterungenWahlZeigen();
    assert.equal(gesehen, null, 'kein Wahl-Dialog');
    assert.equal(V.nichtGewaehlteDepotModule().length, 2);
  });

  /* Weg 1 (E3) bis 28.11.2026: vor dem Einlesen stand eine Frage „… Verwenden?“. Seit 29.11.2026 gibt es sie nicht: der Dateiwähler
     gibt unsignierten Inhalt ohne Rückfrage an die Prüfstelle, die ihn abweist (ausgenommen inhaltsgleiche Ab-Werk- und
     Vor-Depot-Module). Ohne Frage öffnet sich kein Fenster an Stelle der Einstellungen; die frühere Probe „zurück“ ist gegenstandslos. */
  if (allgemein) test('[Sperre·Weg 1·Bestätigung] keine Frage vor dem Einlesen; ein unsigniertes Modul weist der Knopf benannt ab', async () => {
    const { V } = ladeKern({ produkt: 'privat-de' });
    await V.depotAnlegen(PW);
    assert.equal(typeof V._erweiterungHinzufuegenFragen, 'undefined');
    assert.equal(typeof V._erweiterungAusEinstellungenFragen, 'undefined');
    const r = V.modulEinlassen(JSON.stringify({ modulTyp: 'logikModul', id: 'x', moduleVersion: 1, titel: '<b>Fremd</b>', abschnitte: [] }));
    assert.equal(r.angenommen, false);
    assert.equal(r.grund, 'nur-signiert-erlaubt');
  });
  if (allgemein) test('[Sperre·Weg 1·zurück·Rot-Beweis] ein Kern, der die Frage wieder einführt, fällt', () => {
    const kern = require('../../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
    const wahl = kern.slice(kern.indexOf("modDatei.value = '';\n        if (signiertesBundle)"), kern.indexOf('leser.readAsText(f);', kern.indexOf("modDatei.value = '';\n        if (signiertesBundle)")));
    assert.ok(wahl.length > 0, 'Vorbedingung: der Zweig des Dateiwählers steht im Kern');
    const pruefe = (z) => !/ui\.modal|_erweiterung\w*Fragen\(|confirm\(/.test(z);
    assert.equal(pruefe(wahl), true, 'der Dateiwähler fragt nicht');
    assert.equal(pruefe(wahl + '_erweiterungAusEinstellungenFragen(kandidat, roh);'), false, 'die Probe fände eine wieder eingeführte Frage');
  });

  if (allgemein) test('[Sperre·Schalter] den Schalter gibt es nicht mehr; die Wahl hängt an Ladeprüfung und Schutzliste', () => {
    const kern = require('../../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
    assert.doesNotMatch(kern, /SELBST_EINLASS_GESPERRT|_selbstEinlassFrei/);
    const fn = kern.slice(kern.indexOf('function _erweiterungWahlMoeglich('), kern.indexOf('\n}\n', kern.indexOf('function _erweiterungWahlMoeglich(')));
    assert.match(fn, /typeof _depotModuleBelegPruefen === 'function'/);
    assert.match(fn, /SCHUTZ_SCHLUESSEL_KERN\.size > 0/);  /* Die Wahl verlässt sich darauf, dass es GENAU EINE Ladeprüfung gibt und dass sie das Depot nimmt: eine zweite Deklaration
       gewönne in einem Skript still (die letzte zählt), ein leerer Platzhalter gäbe die Wahl ohne jede Prüfung frei. */
    const dekl = kern.match(/(?:async\s+)?function\s+_depotModuleBelegPruefen\s*\([^)]*\)/g) || [];
    assert.equal(dekl.length, 1, 'genau eine Ladeprüfung: ' + dekl.join(' | '));
    assert.match(dekl[0], /\(\s*d\b/, 'die Ladeprüfung nimmt das Depot');
  });

  /* Sprachkennung: privat-de bringt ab Werk ein Teil-Fach Englisch mit (die Willkommenstexte). Öffnet es eine Datei mit
     textsprache 'en', deren EN-Modul nicht gewählt ist, darf die Kennung nicht auf 'en' stehen bleiben, während fast alles deutsch
     ist — sie fällt auf die Produktsprache. In privat-en bleibt 'en' (die Produktsprache selbst). */
  for (const [produkt, soll] of [['privat-de', 'de'], ['pro-de', 'de'], ['privat-en', 'en']].filter(([p]) => produkte.includes(p))) {
    test('[Sperre·Sprachkennung] ' + produkt + ': nicht gewähltes EN-Modul, Datei nennt en → aktive Sprache ' + soll, async () => {
      const { V } = await fremdesDepotOeffnen(produkt, (d) => {
        d.textsatzModule = [{ modulTyp: 'textsatz', moduleVersion: 1, sprache: 'en', texte: { 'strings:btnAbbrechen.text': 'Cancel (fremd)' } }];
        d.textsprache = 'en';
      });
      assert.equal(V.nichtGewaehlteDepotModule().length >= 1, true, 'Vorbedingung: das EN-Modul ist nicht gewählt');
      assert.equal(V.getData().textsprache, 'en', 'der Wert in der Datei bleibt');
      assert.equal(V.textsatzSpracheAktiv(), soll);
      assert.notEqual(V.textLesen('strings:btnAbbrechen.text'), 'Cancel (fremd)');
    });
  }

  /* Hilfe: die beiden Sätze über das Einlassen sind mit der Wahl zurück, DE und EN (EN steht nicht im Golden-Master, darum
     hier). Englisch heißt es durchgehend „extension“ (E3). Abnahme im Ratschen-Eintrag SELBST-EINLASS: voller Wortlaut. */
  const HILFE_EINLASSEN = {
    'hilfe:module-templates-echtheit.abschnitt0': {
      de: 'Prüfen Sie diese Angabe, bevor Sie eine Erweiterung importieren.',   // Wortlaut nach der Hilfe-Freigabe vom 16.12.2026 (b1)
      en: 'Check this line before you import an extension.' },
    'hilfe:was-vivodepot-nicht-sieht.abschnitt0': {
      de: 'wenn Sie eine Erweiterung importieren oder eine Zusammenstellung erzeugen',   // b2, 16.12.2026
      en: 'when you import an extension or create a selection' },
  };
  function hilfeOhneEinlassen(texteDe, texteEn) {
    const fehlt = [];
    for (const [k, m] of Object.entries(HILFE_EINLASSEN)) {
      if (!String(texteDe[k] || '').includes(m.de)) fehlt.push('de ' + k);
      if (!String(texteEn[k] || '').includes(m.en)) fehlt.push('en ' + k);
    }
    return fehlt;
  }
  if (allgemein) test('[Sperre·Hilfe] beide Hilfe-Sätze über das Einlassen sind in DE und EN zurück, englisch mit „extension“', () => {
    const de = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'textsatz-de-modul.json'), 'utf8')).texte;
    const en = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'textsatz-en-modul.json'), 'utf8')).texte;
    assert.deepEqual(hilfeOhneEinlassen(de, en), []);
    for (const k of Object.keys(HILFE_EINLASSEN)) assert.doesNotMatch(en[k], /add-on/i, k);
  });
  if (allgemein) test('[Sperre·Hilfe] pro-de und pro-en: die Pro-Textsätze tragen beide Hilfe-Sätze ebenso (Abdeckung 08.11.2026)', () => {
    assert.ok(hilfePro && hilfePro.de && hilfePro.en, 'Vorbedingung: die aufrufende Datei gibt die Pro-Textsätze mit');
    const { de, en } = hilfePro;
    assert.deepEqual(hilfeOhneEinlassen(de, en), []);
    for (const k of Object.keys(HILFE_EINLASSEN)) assert.doesNotMatch(en[k], /add-on/i, k);
  });
  if (allgemein) test('[Sperre·Hilfe·Rot-Beweis] die gekürzten Fassungen der Sperre würden gefunden — DE und EN je für sich', () => {
    const k1 = 'hilfe:module-templates-echtheit.abschnitt0'; const k2 = 'hilfe:was-vivodepot-nicht-sieht.abschnitt0';
    const fehlt = hilfeOhneEinlassen(
      { [k1]: 'Zu jeder Erweiterung steht, woher sie kommt. … „Herkunft unbekannt“.', [k2]: 'Das gilt auch, wenn Sie eine Zusammenstellung erzeugen: Alles bleibt auf Ihrem Gerät.' },
      { [k1]: 'Each add-on shows where it comes from. … “origin unknown”.', [k2]: 'That also holds when you create a selection: everything stays on your device.' });
    assert.deepEqual(fehlt.sort(), ['de ' + k1, 'de ' + k2, 'en ' + k1, 'en ' + k2].sort());
  });

  /* Befund HOCH (VD Entwickler, 05.10.2026; Nachtrag 4 zum Schutz-Wagen S5): ein mitgebrachtes `pruefstufe` darf ein Modul nicht
     „geprüft“ oder „intern“ machen — auch nicht, nachdem es gewählt wurde. Die Prüfstufe kommt nur aus der Ladeprüfung
     (modulBelegGeprueft). Gewählt heißt „wirkt in dieser Sitzung“, nicht „geprüft“. */
  const SELBST_GESETZT = [['fr', 'intern'], ['it', 'extern-geprueft:pruefer']];
  const mitPruefstufe = (sprache, pruefstufe) => ({ modulTyp: 'textsatz', moduleVersion: 1, sprache, ungeprueft: false, pruefstufe,
    texte: { 'strings:fussQuellcode.text': 'Probe ' + sprache } });
  async function pruefstufeNachWahl(produkt, htmlPfad) {
    const Q = ladeKern({ produkt }).V;
    await Q.depotAnlegen(PW);
    const d = JSON.parse(JSON.stringify(Q.getData()));
    d.textsatzModule = (d.textsatzModule || []).concat(SELBST_GESETZT.map(([s, p]) => mitPruefstufe(s, p)));
    Q.setData(d);
    const umschlag = await Q.depotSerialisieren();
    const V = ladeKern(Object.assign({ produkt }, htmlPfad ? { htmlPfad, backen: true } : {})).V;
    await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), PW);
    assert.equal(nichtGewaehlt(V).length, 2, 'Vorbedingung: beide stehen im Depot');
    assert.equal(allesWaehlen(V), 0, 'die Wahl wählt nichts (29.11.2026)');
    return V;
  }
  function pruefstufeVerstoesse(V) {
    const raus = [];
    const liste = V.eingelasseneModule();
    for (const [s, p] of SELBST_GESETZT) {
      const e = liste.find((x) => x.typ === 'textsatz' && x.kennung === s);
      if (!e) { raus.push(s + ' (' + p + '): fehlt in eingelasseneModule'); continue; }
      if (e.pruefstufe !== null) raus.push(s + ': pruefstufe ' + e.pruefstufe + ' aus dem Feld');
    }
    const html = V.einstellungenHTML();
    /* Seit 29.11.2026 (keine Wahl) stehen beide als „nicht verwendet“ da; „unsigniert“ oder „nicht verwendet“ zählt je Modul. */
    const unsigniert = '· ' + V.STRINGS.modulPruefstufeUnsigniertZusatz;
    const zahl = (html.split(unsigniert).length - 1) + (html.split(V.STRINGS.erweiterungNichtVerwendetVermerk).length - 1);
    if (zahl < SELBST_GESETZT.length) raus.push('Einstellungen nennen nicht beide „unsigniert“ oder „nicht verwendet“');
    const geprueft = String(V.STRINGS.modulPruefstufeGeprueftZusatz).split('{rolle}')[0];
    if (geprueft && html.includes('<span class="modul-pruefstufe">· ' + geprueft)) raus.push('Einstellungen nennen ein Modul „geprüft“');
    // U2-ADR-499 Punkt 3 (30.11.2026): Herausgeberin und Signierstelle heißen „von Vivodepot geprüft“.
    const vonSignierstelle = String(V.STRINGS.modulSignierstelleGeprueftOhneNamen || '');
    if (vonSignierstelle && html.includes('<span class="modul-pruefstufe">· ' + vonSignierstelle)) raus.push('Einstellungen nennen ein Modul „von Vivodepot geprüft“');
    return raus;
  }
  for (const produkt of produkte) {
    test('[Sperre·Wahl·pruefstufe] ' + produkt + ': mitgereist, mit selbst gesetztem pruefstufe (intern, extern-geprueft): gelistet, „unsigniert“ oder „nicht verwendet“, nie „geprüft“', async () => {
      assert.deepEqual(pruefstufeVerstoesse(await pruefstufeNachWahl(produkt)), []);
    });
  }
  if (allgemein) test('[Sperre·Wahl·pruefstufe·Rot-Beweis] ein Kern, der die Prüfstufe aus dem Feld liest, fällt', async () => {
    const roh = require('../../tools/lib/bibliotheken-einsetzen.js').ausgeliefertLesen(path.join(__dirname, '..', '..', 'vivodepot.html'));
    const STELLE_FREMD = "const fremd = nichtGewaehlt || !beleg || beleg.stufe !== 'intern';";
    const STELLE_STUFE = 'pruefstufe: beleg ? beleg.stufe : null, herausgeberName: ';
    for (const st of [STELLE_FREMD, STELLE_STUFE]) assert.equal(roh.split(st).length, 2, 'Vorbedingung: die Stelle steht genau einmal im Kern: ' + st);
    const alt = roh
      .replace(STELLE_FREMD,
        "const fremd = nichtGewaehlt || m.ungeprueft === true || (typeof m.pruefstufe === 'string' && m.pruefstufe !== 'intern');")
      .replace(STELLE_STUFE, "pruefstufe: (typeof m.pruefstufe === 'string' ? m.pruefstufe : null), herausgeberName: ");
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wahl-pruefstufe-feld-'));
    WEG.push(dir);
    const pfad = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(pfad, alt);
    let v;
    try { v = pruefstufeVerstoesse(await pruefstufeNachWahl('privat-de', pfad)); }
    finally { fs.rmSync(path.dirname(pfad), { recursive: true, force: true }); }
    assert.ok(v.some((x) => x.startsWith('fr')), 'intern aus dem Feld: fällt aus der Liste — ' + v.join(' | '));
    assert.ok(v.some((x) => x.startsWith('it')), 'extern-geprueft aus dem Feld: „geprüft“ — ' + v.join(' | '));
  });

  /* Weg 1 für die Währung (Abdeckung 08.11.2026): ein über den Knopf eingelassenes Textsatz-Modul mit regeln.waehrung setzt
     die Währung nicht — in allen vier Produkten; Rot-Beweis je Produkt mit einer Währungsprüfung, die jedes Modul zulässt. */
  const USD_MODUL = (produkt) => ({ modulTyp: 'textsatz', moduleVersion: 1, sprache: sprachTag(produkt), regeln: { waehrung: 'USD' },
    texte: { 'strings:fussQuellcode.text': 'über den Knopf' } });
  async function knopfEinlassWaehrung(produkt, htmlPfad) {
    const { V } = ladeKern(htmlPfad ? { produkt, htmlPfad, backen: true } : { produkt });
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Knopf');
    const r = V.modulEinlassen(JSON.stringify(USD_MODUL(produkt)), V.getData(), GEPRUEFT_SIMULIERT);
    assert.equal(r.angenommen, true, produkt + ': das Modul wird eingelassen: ' + (r.grund || ''));
    // In -de ist das Modul ein fr-Fach (ein Teilmodul, nicht wählbar im Menü): erst die Sprache des Moduls aktiv macht die Probe aussagekräftig.
    if (!produkt.endsWith('-en')) { const d = V.getData(); d.textsprache = 'fr'; V.setData(d); }
    V._textsatzModuleAusDepotAnmelden(V.getData());
    assert.equal(V.textLesen('strings:fussQuellcode.text'), 'über den Knopf', 'Positivkontrolle: das Modul wirkt');
    return { waehrung: V.textsatzRegeln().waehrung, eingebaut: V.TEXTSATZ_REGELN_EINGEBAUT.waehrung };
  }
  for (const produkt of produkte) {
    test('[Sperre·Weg 1·Währung] ' + produkt + ': ein über den Knopf eingelassenes Modul mit USD ändert die Währung nicht', async () => {
      const m = await knopfEinlassWaehrung(produkt);
      assert.equal(m.waehrung, m.eingebaut);
    });
    test('[Sperre·Weg 1·Währung·Rot-Beweis] ' + produkt + ': mit einer Währungsprüfung, die jedes Modul zulässt, stünde USD', async () => {
      const pfad = mutierterKern('waehrung-weg1', 'function _waehrungAusModulZulaessig(m) {\n  try {', 'function _waehrungAusModulZulaessig(m) {\n  return true;\n  try {');
      try {
        const m = await knopfEinlassWaehrung(produkt, pfad);
        assert.equal(m.waehrung, 'USD');
      } finally { weg(pfad); }
    });
  }

  /* Weg 1 für die geschützten Texte (Abdeckung 08.11.2026): ein über den Knopf eingelassenes Textsatz-Modul überdeckt weder
     Haftung noch die amtlichen Wortlaute (Vollmacht, Patientenverfügung), in -en auch nicht den Ab-Werk-Text; Rot-Beweis je
     Produkt ohne Schutzliste. */
  const GESCHUETZT = ['strings:dokFussHaftung.text', 'dok:vorsorgevollmacht#1/3.abschluss', 'dok:patientenverfuegung#10/1.texte[0]'];
  async function knopfEinlassTexte(produkt, htmlPfad) {
    const { V } = ladeKern(htmlPfad ? { produkt, htmlPfad, backen: true } : { produkt });
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Knopf');
    const vorher = Object.fromEntries(GESCHUETZT.map((k) => [k, V.textLesen(k)]));
    const r = V.modulEinlassen(JSON.stringify(manipuliert(produkt)), V.getData(), GEPRUEFT_SIMULIERT);
    assert.equal(r.angenommen, true, produkt + ': das Modul wird eingelassen: ' + (r.grund || ''));
    if (!produkt.endsWith('-en')) { const d = V.getData(); d.textsprache = 'fr'; V.setData(d); }
    V._textsatzModuleAusDepotAnmelden(V.getData());
    assert.equal(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'Positivkontrolle: das Modul wirkt für gewöhnliche Texte');
    return { V, vorher };
  }
  for (const produkt of produkte) {
    test('[Sperre·Weg 1·Schutz] ' + produkt + ': ein über den Knopf eingelassenes Modul überdeckt Haftung und amtliche Wortlaute nicht', async () => {
      const { V, vorher } = await knopfEinlassTexte(produkt);
      for (const k of GESCHUETZT) {
        assert.notEqual(V.textLesen(k), 'MANIPULIERT', k);
        if (produkt.endsWith('-en')) assert.equal(V.textLesen(k), vorher[k], k + ': der Ab-Werk-Text bleibt');
      }
    });
    test('[Sperre·Weg 1·Schutz·Rot-Beweis] ' + produkt + ': ohne Schutzliste stünden Haftung und Wortlaute des Moduls', async () => {
      const pfad = mutierterKern('weg1-schutz', "return typeof kennung === 'string' && (SCHUTZ_SCHLUESSEL_KERN.has(kennung) || _istAbWerkDokKennung(kennung));", 'return false;');
      try {
        const { V } = await knopfEinlassTexte(produkt, pfad);
        for (const k of GESCHUETZT) assert.equal(V.textLesen(k), 'MANIPULIERT', k);
      } finally { weg(pfad); }
    });
  }

  /* Der Helfer _waehrungNurAusSaat ist die EINE Anwendung der Regel für Fach und Mitschrift (Wort 08.11.2026 01:35, Bedingung 3):
     ein Helfer, der einen Fremdwert durchlässt, macht beide Wege rot — je Produkt. */
  for (const produkt of produkte) {
    test('[Sperre·Währung·Helfer·Rot-Beweis] ' + produkt + ': ein Helfer, der nichts verwirft, ließe USD aus Fach und Mitschrift durch', async () => {
      const pfad = mutierterKern('waehrung-helfer', 'function _waehrungNurAusSaat(m, geprueft) {\n', 'function _waehrungNurAusSaat(m, geprueft) {\n  return;\n', WAHL_WIEDER_OFFEN);
      try {
        const a = (await fremdesDepotOeffnen(produkt, mitMitschrift(produkt), pfad)).V;
        assert.equal(a.textsatzRegeln().waehrung, 'USD', 'Mitschrift');
        const { V } = await fremdesDepotOeffnen(produkt, (d) => {
          d.textsatzModule = [{ modulTyp: 'textsatz', moduleVersion: 1, sprache: sprachTag(produkt), regeln: { waehrung: 'USD' }, texte: { 'strings:fussQuellcode.text': 'gewählt' } }];
          d.textsprache = sprachTag(produkt);
        }, pfad);
        allesWaehlen(V);
        assert.equal(V.textsatzRegeln().waehrung, 'USD', 'Fach');
      } finally { weg(pfad); }
    });
  }

  /* Mitschrift-Felder auf Vertrauen (08.11.2026, Fehlerklasse zu F2, Wort 08.11.2026 01:30): Datumsformat und Trenner ändern
     die Lesart wie die Währung; eine unvertraute Sprach-Mitschrift zählt in der Herkunft. Je Produkt mit Rot-Beweis. */
  const mitLesart = (produkt) => (d) => {
    d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift || {}, { sprache: manipuliert(produkt, { sprache: 'fr',
      regeln: { datumsformat: 'MM/TT/JJJJ', dezimaltrenner: ',', tausendertrenner: ',' } }) });
    d.textsprache = 'fr';
  };
  const herkunftNennt = (V) => V.modulHerkunftBerechnen(V.getData()).module.some((x) => x && x.kennung === 'abWerkMitschrift.sprache');
  for (const produkt of produkte) {
    test('[Sperre·Mitschrift·Lesart] ' + produkt + ': Datumsformat und Trenner einer unvertrauten Mitschrift wirken nicht; die Herkunft zählt sie', async () => {
      const { V } = await fremdesDepotOeffnen(produkt, mitLesart(produkt));
      assert.equal(V.textLesen('strings:fussQuellcode.text'), 'MANIPULIERT', 'Positivkontrolle: die Mitschrift ist aktiv');
      const r = V.textsatzRegeln();
      for (const k of ['datumsformat', 'dezimaltrenner', 'tausendertrenner']) assert.equal(r[k], V.TEXTSATZ_REGELN_EINGEBAUT[k], k);
      assert.ok(herkunftNennt(V), 'die Herkunft nennt die unvertraute Sprach-Mitschrift');
      assert.ok(V.modulHerkunftBerechnen(V.getData()).ungeprueft >= 1);
      const sauber = (await fremdesDepotOeffnen(produkt, () => {})).V;
      assert.ok(!herkunftNennt(sauber), 'Gegenprobe: die eigene Ab-Werk-Mitschrift zählt nicht');
    });
    test('[Sperre·Mitschrift·Lesart·Rot-Beweis] ' + produkt + ': ohne die Lesart-Regel wirkte MM/TT, ohne die Zählung schwiege die Herkunft', async () => {
      const lesart = mutierterKern('mitschrift-lesart', '  _waehrungNurAusSaat(m, geprueft);\n  if (!geprueft || !geprueft.regeln || _waehrungAusModulZulaessig(m)) return;', '  _waehrungNurAusSaat(m, geprueft);\n  return;');
      const herkunft = mutierterKern('mitschrift-herkunft', 'const msSprache = (', 'const msSprache = null && (');
      try {
        const a = (await fremdesDepotOeffnen(produkt, mitLesart(produkt), lesart)).V;
        assert.equal(a.textsatzRegeln().datumsformat, 'MM/TT/JJJJ');
        assert.equal(a.textsatzRegeln().dezimaltrenner, ',');
        const b = (await fremdesDepotOeffnen(produkt, mitLesart(produkt), herkunft)).V;
        assert.ok(!herkunftNennt(b));
      } finally { weg(lesart); weg(herkunft); }
    });
  }

  /* Die Helfer nehmen nur weg (Wort 08.11.2026 02:03/02:06): ein Helfer, der statt zu verwerfen einen Wert setzt, der nicht in der Saat
     steht, fällt — für die Währung (Fach und Mitschrift) und für Datumsformat/Trenner der Mitschrift, je Produkt. */
  for (const produkt of produkte) {
    test('[Sperre·Helfer·nimmt nur weg·Rot-Beweis] ' + produkt + ': ein Helfer, der einen fremden Wert setzt, fällt', async () => {
      const w = mutierterKern('helfer-setzt-waehrung', '    delete geprueft.regeln.waehrung;\n', "    geprueft.regeln.waehrung = 'XAU';\n");
      const l = mutierterKern('helfer-setzt-lesart', '    delete geprueft.regeln[k];\n', "    geprueft.regeln[k] = k === 'datumsformat' ? 'TT/MM/JJJJ' : ' ';\n");
      try {
        const a = (await fremdesDepotOeffnen(produkt, mitMitschrift(produkt), w)).V;
        assert.equal(a.textsatzRegeln().waehrung, 'XAU', 'die Probe [Sperre·Mitschrift] fiele');
        const b = (await fremdesDepotOeffnen(produkt, mitLesart(produkt), l)).V;
        assert.equal(b.textsatzRegeln().datumsformat, 'TT/MM/JJJJ', 'die Probe [Sperre·Mitschrift·Lesart] fiele');
        assert.notEqual(b.textsatzRegeln().datumsformat, b.TEXTSATZ_REGELN_EINGEBAUT.datumsformat);
      } finally { weg(w); weg(l); }
    });
  }

  /* Herkunft der Sprach-Mitschrift (Wort 08.11.2026 02:58): das Feld stuft nur herab. Eine Mitschrift, die per Feld Vertrauen
     behauptet, bleibt ungeprüft; eine Zeile, die „geprüft“ statt „ungeprüft“ zählt, fällt. Je Produkt. */
  const mitLesartGefaelscht = (produkt) => (d) => {
    mitLesart(produkt)(d);
    Object.assign(d.abWerkMitschrift.sprache, { abWerk: true, ungeprueft: false, pruefstufe: 'intern', anbieterIdGeprueft: 'vivodepot', signiert: true });
  };
  for (const produkt of produkte) {
    test('[Sperre·Mitschrift·Herkunft·Rot-Beweis] ' + produkt + ': ein Feld, das Vertrauen behauptet, hebt nicht; „geprüft“ zu zählen fällt', async () => {
      const { V } = await fremdesDepotOeffnen(produkt, mitLesartGefaelscht(produkt));
      const h = V.modulHerkunftBerechnen(V.getData());
      assert.ok(h.module.some((x) => x.kennung === 'abWerkMitschrift.sprache' && x.stand === 'ungeprueft'), 'gefälschtes Feld: bleibt ungeprüft');
      assert.equal(V.modulHerkunftGiltAlsGeprueft(h), false);
      const pfad = mutierterKern('herkunft-zaehlt-geprueft',
        "      raus.ungeprueft += 1;", "      raus.geprueft += 1;");
      try {
        const M = (await fremdesDepotOeffnen(produkt, mitLesartGefaelscht(produkt), pfad)).V;
        const hm = M.modulHerkunftBerechnen(M.getData());
        assert.equal(hm.geprueft, h.geprueft + 1, 'die mutierte Zeile hebt');
        assert.equal(hm.ungeprueft, h.ungeprueft - 1);
      } finally { weg(pfad); }
    });
  }

}

/* Die Titel, die ein Aufruf registrierte — ohne einen Fall zu fahren. Für [Sperre·Aufteilung]. */
function titel(auswahl) {
  const raus = [];
  registriere(Object.assign({ test: (t) => { raus.push(t); }, after: () => {}, nurTitel: true }, auswahl));
  return raus;
}

module.exports = { PRODUKTE, registriere, titel };
