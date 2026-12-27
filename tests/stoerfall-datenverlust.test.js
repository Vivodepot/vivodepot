'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Störfälle beim Sichern und Öffnen — geht dabei etwas verloren?

   Fünf Fälle. Für jeden gilt dieselbe Abnahme: Danach öffnet die Datei auf dem
   Datenträger mit dem Passwort UND mit dem Wiederherstellungs-Code, und es fehlt
   nichts. Oder die Anwendung sagt klar, dass nicht gesichert wurde, und der alte
   Stand auf dem Datenträger ist unberührt.

     1  Sichern gestört: voller Datenträger (write), Abbruch vor der Ablage (close),
        Datenträger weg (createWritable), Fenster zu oder Ruhezustand mitten im Sichern.
     2  Dieselbe Datei in zwei Fenstern.
     3  Datei abgeschnitten oder beschädigt; ältere und neuere Fassung.
     4  Passwortwechsel bricht mittendrin ab.
     5  Wiederherstellung mit dem Code bricht mittendrin ab.

   Gemessen wird immer an der Datei auf dem Datenträger, geöffnet in einem frischen
   Kern (ein neues Fenster), nie am Zustand im Speicher des schreibenden Kerns.

   Die Kiste bildet die Schreibart der File System Access API nach: `write` füllt
   eine Arbeitskopie, erst `close` ersetzt die Datei. Scheitert etwas davor, bleibt
   die alte Datei stehen. Diese Zusicherung gibt der Browser, nicht der Kern; die
   Proben hier zeigen, dass der Kern sich darauf verlässt und nie selbst vorher
   kürzt oder in Teilen schreibt.

   Was diese Datei nicht abdeckt, steht schon anderswo: der Rückfall auf den
   Download nach einem Schreibfehler (g4-schreibabbruch), atomares Schreiben im
   internen Speicher (d43-etappe2), die Konfliktmeldung selbst
   (fix-1-kein-stilles-ueberschreiben, d43-etappe5-konflikt).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'stoerfall-passwort-2026';
const PW_NEU = 'stoerfall-neues-passwort-2026';
const PW_CODE = 'nach-dem-code-gesetzt-2026';
const MAGIC = 'VIVODEPOT';

const ausText = (t) => JSON.parse(String(t).startsWith(MAGIC) ? String(t).slice(MAGIC.length + 1) : String(t));
const kopie = (u) => JSON.parse(JSON.stringify(u));

/* Eine Datei auf dem Datenträger. `stoerung` wirkt beim nächsten Schreibversuch:
   'write'  → write wirft (voller Datenträger)
   'close'  → close wirft (Abbruch zwischen Verschlüsselung und Ablage)
   'weg'    → createWritable wirft (Datenträger abgezogen)
   'haengt' → close kehrt nie zurück (Fenster zu, Ruhezustand) */
function kiste() {
  const k = { datei: null, stoerung: null, versuche: 0 };
  k.handle = {
    name: 'Mein-Vivodepot.vivodepot',
    getFile: async () => ({ text: async () => k.datei }),
    createWritable: async () => {
      k.versuche++;
      const art = k.stoerung;
      if (art === 'weg') { const e = new Error('Datenträger nicht gefunden'); e.name = 'NotFoundError'; throw e; }
      let arbeit = null;
      return {
        write: async (blob) => {
          if (art === 'write') { const e = new Error('kein Platz'); e.name = 'QuotaExceededError'; throw e; }
          arbeit = typeof blob === 'string' ? blob : await blob.text();
        },
        close: () => {
          if (art === 'haengt') return new Promise(() => {});
          if (art === 'close') { const e = new Error('Abbruch vor der Ablage'); e.name = 'AbortError2'; return Promise.reject(e); }
          k.datei = arbeit;
          return Promise.resolve();
        },
      };
    },
  };
  return k;
}

function kernAn(k) {
  return ladeKern({ showSaveFilePicker: async () => k.handle, Blob }).V;
}

// Richtet den Code ein, wie der Anlege-Weg es tut, und gibt ihn so zurück, wie die Person ihn abschreibt.
async function codeEinrichten(V) {
  const code = V.whcCodeErzeugen();
  await V.whcHuelleWickeln(PW, code.slice(0, V.WHC_STELLEN));
  return V.whcCodeGruppiert(code);
}

async function depotMitCodeUndDatei(k) {
  const V = kernAn(k);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ayse Beispiel');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const code = await codeEinrichten(V);
  assert.equal(await V.depotInDateiSichern(), 'datei', 'Vorbedingung: die erste Sicherung kommt an');
  assert.ok(k.datei, 'Vorbedingung: auf dem Datenträger liegt eine Datei');
  return { V, code };
}

// Öffnet den Text in zwei frischen Kernen — einmal mit dem Passwort, einmal mit dem Code — und liefert den Inhalt beider.
async function oeffnetBeides(text, pw, code) {
  const mitPw = await ladeKern().V.depotLaden(ausText(text), pw);
  const mitCode = await ladeKern().V.depotMitCodeLaden(ausText(text), code, PW_CODE);
  return { mitPw, mitCode };
}

async function stehtUnveraendert(k, pw, code, blut) {
  const { mitPw, mitCode } = await oeffnetBeides(k.datei, pw, code);
  assert.equal(mitPw.sektoren.health.bloodType, blut, 'mit dem Passwort: der Stand ist vollständig');
  assert.equal(mitCode.sektoren.health.bloodType, blut, 'mit dem Code: derselbe Stand');
}

/* ── 1 · Sichern gestört ─────────────────────────────────────────────── */

for (const [art, wort] of [['write', 'voller Datenträger'], ['close', 'Abbruch vor der Ablage'], ['weg', 'Datenträger weg']]) {
  test(`[Störfall·1] ${wort}: kein „gesichert“, die alte Datei öffnet mit Passwort und Code, der nächste Versuch sichert alles`, async () => {
    const k = kiste();
    const { V, code } = await depotMitCodeUndDatei(k);
    const vorher = k.datei;
    V.sektorFeldSetzen('health', 'bloodType', 'B-');
    k.stoerung = art;
    const weg = await V.depotInDateiSichern();
    assert.notEqual(weg, 'datei', 'ein gestörter Schreibversuch heißt nie „in die Datei gesichert“');
    assert.ok(V.istUngespeichert(), 'die Anwendung behauptet keine Sicherung, die nicht stattfand');
    assert.equal(k.datei, vorher, 'die Datei auf dem Datenträger ist unberührt');
    await stehtUnveraendert(k, PW, code, 'A+');

    k.stoerung = null;
    await V.depotInDateiSichern();
    await stehtUnveraendert(k, PW, code, 'B-');
  });
}

test('[Störfall·1] Fenster zu oder Ruhezustand mitten im Sichern: die alte Datei öffnet im neuen Fenster mit Passwort und Code', async () => {
  const k = kiste();
  const { V, code } = await depotMitCodeUndDatei(k);
  const vorher = k.datei;
  V.sektorFeldSetzen('health', 'bloodType', 'B-');
  k.stoerung = 'haengt';
  V.depotInDateiSichern();                                  // kehrt nie zurück; das Fenster ist danach fort
  for (let i = 0; i < 300 && k.versuche < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(k.versuche >= 2, 'Vorbedingung: der Schreibversuch hat begonnen');
  assert.equal(k.datei, vorher, 'nichts in Teilen geschrieben');
  await stehtUnveraendert(k, PW, code, 'A+');
});

test('[Störfall·1] jede bestätigte Sicherung öffnet mit Passwort und Code — auch nach mehreren Änderungen', async () => {
  const k = kiste();
  const { V, code } = await depotMitCodeUndDatei(k);
  for (const blut of ['0+', 'AB-', 'A+']) {
    V.sektorFeldSetzen('health', 'bloodType', blut);
    assert.equal(await V.depotInDateiSichern(), 'datei');
    await stehtUnveraendert(k, PW, code, blut);
  }
});

/* Die Probe nach dem Schreiben (S1) öffnet die Datei mit dem Sitzungsschlüssel, also auf dem Weg des Passworts. Ob der Code die
   Datei noch öffnet, sah sie nicht: eine Datei, deren Code-Feld fehlt oder verändert ankam, galt als gesichert. */
for (const [fall, verderben] of [
  ['Code-Feld fehlt', (u, F) => { delete u[F]; }],
  ['Code-Feld verändert', (u, F) => { const h = Buffer.from(u[F].huelle, 'base64'); h[3] ^= 1; u[F].huelle = h.toString('base64'); }],
]) {
  test(`[Störfall·1] Probe nach dem Schreiben: ${fall} → nicht „gesichert“, Ansage statt Häkchen`, async () => {
    const k = kiste();
    const { V } = await depotMitCodeUndDatei(k);
    V.sektorFeldSetzen('health', 'bloodType', 'B-');
    const echt = k.handle.getFile;
    k.handle.getFile = async () => {
      const u = ausText(await (await echt()).text());
      verderben(u, V.WHC_FELD);
      return { text: async () => MAGIC + String.fromCharCode(1) + JSON.stringify(u) };
    };
    const weg = await V.depotInDateiSichern();
    assert.notEqual(weg, 'datei', 'eine Datei, die der Code nicht mehr öffnet, ist keine bestätigte Sicherung');
    assert.ok(V.istUngespeichert(), 'der Stand bleibt als ungesichert sichtbar');
  });
}

test('[Störfall·1·Gegenprobe] Probe nach dem Schreiben: eine unversehrte Datei mit Code gilt als gesichert', async () => {
  const k = kiste();
  const { V } = await depotMitCodeUndDatei(k);
  V.sektorFeldSetzen('health', 'bloodType', 'B-');
  assert.equal(await V.depotInDateiSichern(), 'datei');
  assert.equal(V.istUngespeichert(), false);
});

test('[Störfall·1·Gegenprobe] Probe nach dem Schreiben: ein Depot ohne Code gilt nach dem Schreiben als gesichert', async () => {
  const k = kiste();
  const V = kernAn(k);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ayse Beispiel');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  assert.equal(await V.depotInDateiSichern(), 'datei');
  assert.equal(V.WHC_FELD in ausText(k.datei), false, 'Vorbedingung: ohne Code kein Feld');
  assert.equal(V.istUngespeichert(), false);
});

/* Die übrigen Schreibwege. Download (Safari, Firefox) und Teilen-Menü (iPhone, iPad) geben die Datei aus der Hand; die Anwendung
   kann sie danach nicht lesen, darum gibt es dort keine Probe nach dem Schreiben, weder für das Passwort noch für den Code, und
   diese Wege melden auch nie „in die Datei gesichert“. Geprüft wird, was sie ausgeben: derselbe Umschlag aus depotSerialisieren,
   mit dem Code-Feld der Sitzung. */
test('[Störfall·1] Download- und Teilen-Weg: die ausgegebene Datei trägt das Code-Feld und öffnet mit Passwort und Code', async () => {
  const gefangen = [];
  class FangBlob extends Blob { constructor(teile, o) { super(teile, o); gefangen.push(teile.map(String).join('')); } }
  const V = ladeKern({ Blob: FangBlob }).V;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ayse Beispiel');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const code = await codeEinrichten(V);
  let weg;
  try { weg = await V.depotHerunterladen(); } catch (_) { weg = 'geworfen'; }
  assert.notEqual(weg, 'datei', 'ohne Dateizugriff nie „in die Datei gesichert“');
  const text = gefangen.find((t) => t.startsWith(MAGIC));
  assert.ok(text, 'Vorbedingung: die Datei wurde zur Ausgabe gebaut');
  assert.ok(V.WHC_FELD in ausText(text), 'das Code-Feld reist mit');
  const { mitPw, mitCode } = await oeffnetBeides(text, PW, code);
  assert.equal(mitPw.sektoren.health.bloodType, 'A+');
  assert.equal(mitCode.sektoren.health.bloodType, 'A+');
});

test('[Störfall·1] Code später eingerichtet, dann noch einmal als Datei gesichert: dieselbe Probe nach dem Schreiben greift', async () => {
  const k = kiste();
  const V = kernAn(k);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ayse Beispiel');
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  assert.equal(await V.depotInDateiSichern(), 'datei', 'Vorbedingung: erste Datei ohne Code');
  const code = await codeEinrichten(V);
  const echt = k.handle.getFile;
  k.handle.getFile = async () => {
    const u = ausText(await (await echt()).text());
    delete u[V.WHC_FELD];
    return { text: async () => MAGIC + String.fromCharCode(1) + JSON.stringify(u) };
  };
  assert.notEqual(await V.depotInDateiSichern(), 'datei', 'ohne Code-Feld zurückgelesen: nicht bestätigt');
  k.handle.getFile = echt;
  assert.equal(await V.depotInDateiSichern(), 'datei', 'unversehrt zurückgelesen: bestätigt');
  await stehtUnveraendert(k, PW, code, 'A+');
});

/* ── 2 · Dieselbe Datei in zwei Fenstern ─────────────────────────────── */

test('[Störfall·2] zwei Fenster an derselben Datei: das zweite Speichern meldet den Konflikt, die Datei öffnet mit Passwort und Code', async () => {
  const k = kiste();
  const { V: A, code } = await depotMitCodeUndDatei(k);
  const B = kernAn(k);
  await B.depotLaden(ausText(k.datei), PW);
  B.akteurSelbstErklaeren('Ayse Beispiel');
  B.sektorFeldSetzen('health', 'bloodType', '0-');
  assert.equal(await B.depotInDateiSichern(), 'datei', 'Fenster B wählt die Datei selbst und sichert');
  await stehtUnveraendert(k, PW, code, '0-');

  A.sektorFeldSetzen('health', 'bloodType', 'AB+');
  const weg = await A.depotInDateiSichern();
  assert.equal(weg, 'konflikt', 'Fenster A schreibt nicht still über den Stand von B');
  await stehtUnveraendert(k, PW, code, '0-');
  assert.ok(A.istUngespeichert(), 'die Eingabe in A ist nicht verloren, sondern als ungesichert sichtbar');
});

/* ── 3 · Abgeschnitten, beschädigt, ältere und neuere Fassung ─────────── */

async function grund(fn) {
  try { await fn(); return 'geöffnet'; } catch (e) { return e && e.name === 'TypeError' ? 'Absturz: ' + e.message : 'abgewiesen'; }
}

test('[Störfall·3] abgeschnittene Datei: weder Passwort noch Code öffnen sie, beide weisen klar ab, kein Absturz', async () => {
  const k = kiste();
  const { V, code } = await depotMitCodeUndDatei(k);
  const ganz = k.datei;
  for (const laenge of [Math.floor(ganz.length / 2), ganz.length - 3, 40]) {
    const kurz = ganz.slice(0, laenge);
    assert.equal((await V.sicherungPruefen(kurz)).gehtAuf, false, 'die Prüfung nennt die Datei beschädigt (' + laenge + ')');
    let umschlag = null;
    try { umschlag = ausText(kurz); } catch (_) { /* kaputtes JSON: das Öffnen scheitert schon beim Lesen */ }
    if (umschlag) {
      assert.equal(await grund(() => ladeKern().V.depotLaden(kopie(umschlag), PW)), 'abgewiesen');
      assert.equal(await grund(() => ladeKern().V.depotMitCodeLaden(kopie(umschlag), code, PW_CODE)), 'abgewiesen');
    }
  }
});

test('[Störfall·3] beschädigtes Byte im Inhalt: das Passwort und der Code weisen ab, die Prüfung nennt die Datei beschädigt', async () => {
  const k = kiste();
  const { V, code } = await depotMitCodeUndDatei(k);
  const u = ausText(k.datei);
  const name = Object.keys(u.einheiten).pop();
  const einheit = u.einheiten[name];
  const feld = typeof einheit === 'string' ? null : Object.keys(einheit).find((f) => typeof einheit[f] === 'string' && einheit[f].length > 40);
  const kippe = (s) => { const b = Buffer.from(s, 'base64'); b[b.length - 5] ^= 1; return b.toString('base64'); };
  if (feld) einheit[feld] = kippe(einheit[feld]); else u.einheiten[name] = kippe(einheit);
  assert.equal(await grund(() => ladeKern().V.depotLaden(kopie(u), PW)), 'abgewiesen');
  assert.equal(await grund(() => ladeKern().V.depotMitCodeLaden(kopie(u), code, PW_CODE)), 'abgewiesen');
  assert.equal((await V.sicherungPruefen(MAGIC + String.fromCharCode(1) + JSON.stringify(u))).gehtAuf, false);
});

test('[Störfall·3] ältere und neuere Fassung: beide öffnen mit Passwort und Code, jede mit ihrem Stand; die Prüfung erkennt die ältere', async () => {
  const k = kiste();
  const { V, code } = await depotMitCodeUndDatei(k);
  const aelter = k.datei;
  V.sektorFeldSetzen('health', 'bloodType', 'B+');
  assert.equal(await V.depotInDateiSichern(), 'datei');
  const neuer = k.datei;
  const a = await oeffnetBeides(aelter, PW, code);
  const n = await oeffnetBeides(neuer, PW, code);
  assert.equal(a.mitPw.sektoren.health.bloodType, 'A+');
  assert.equal(a.mitCode.sektoren.health.bloodType, 'A+');
  assert.equal(n.mitPw.sektoren.health.bloodType, 'B+');
  assert.equal(n.mitCode.sektoren.health.bloodType, 'B+');
  const p = await V.sicherungPruefen(aelter);
  assert.equal(p.gehtAuf, true);
  assert.equal(p.aelter, true, 'die ältere Fassung wird als älter benannt');
  assert.equal((await V.sicherungPruefen(neuer)).aelter, false);
});

/* ── 4 · Passwortwechsel bricht mittendrin ab ─────────────────────────── */

for (const [art, wort] of [['write', 'voller Datenträger'], ['close', 'Abbruch vor der Ablage'], ['weg', 'Datenträger weg']]) {
  test(`[Störfall·4] Passwortwechsel, ${wort} beim Schreiben: die alte Datei öffnet mit dem alten Passwort und dem Code`, async () => {
    const k = kiste();
    const { V, code } = await depotMitCodeUndDatei(k);
    const vorher = k.datei;
    k.stoerung = art;
    try { await V.passwortWechselDurchfuehren(PW, PW_NEU, { whcStellen: V.whcCodeLesen(code) }); } catch (_) { /* ein Wurf ist eine klare Meldung */ }
    assert.equal(k.datei, vorher, 'die Datei auf dem Datenträger ist unberührt');
    await stehtUnveraendert(k, PW, code, 'A+');
  });
}

test('[Störfall·4] Passwortwechsel, Fenster zu mitten im Schreiben: die alte Datei öffnet mit dem alten Passwort und dem Code', async () => {
  const k = kiste();
  const { V, code } = await depotMitCodeUndDatei(k);
  const vorher = k.datei;
  k.stoerung = 'haengt';
  V.passwortWechselDurchfuehren(PW, PW_NEU, { whcStellen: V.whcCodeLesen(code) });
  for (let i = 0; i < 200 && k.versuche < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(k.versuche >= 2, 'Vorbedingung: der Schreibversuch hat begonnen');
  assert.equal(k.datei, vorher);
  await stehtUnveraendert(k, PW, code, 'A+');
});

test('[Störfall·4] Passwortwechsel nach Schreibfehler wiederholt: die neue Datei öffnet mit dem neuen Passwort und demselben Code', async () => {
  const k = kiste();
  const { V, code } = await depotMitCodeUndDatei(k);
  k.stoerung = 'write';
  try { await V.passwortWechselDurchfuehren(PW, PW_NEU, { whcStellen: V.whcCodeLesen(code) }); } catch (_) { /* gemeldet */ }
  k.stoerung = null;
  const altesPw = await grund(() => ladeKern().V.depotLaden(ausText(k.datei), PW));
  assert.equal(altesPw, 'geöffnet', 'Vorbedingung: bis hierher liegt die alte Datei');
  // Die Sitzung steht nach dem Fehlschlag entweder noch auf dem alten oder schon auf dem neuen Passwort; beides muss tragen.
  let ergebnis;
  try { ergebnis = await V.passwortWechselDurchfuehren(PW, PW_NEU, { whcStellen: V.whcCodeLesen(code) }); }
  catch (_) { ergebnis = await V.passwortWechselDurchfuehren(PW_NEU, PW_NEU, { whcStellen: V.whcCodeLesen(code) }); }
  assert.equal(ergebnis, 'gewechselt');
  await stehtUnveraendert(k, PW_NEU, code, 'A+');
});

/* ── 5 · Wiederherstellung mit dem Code bricht mittendrin ab ──────────── */

test('[Störfall·5] Code-Wiederherstellung, danach scheitert das Sichern: die Ausgangsdatei öffnet weiter mit dem Code, kein „gesichert“', async () => {
  const k = kiste();
  const { code } = await depotMitCodeUndDatei(k);
  const vorher = k.datei;
  for (const art of ['write', 'close', 'weg']) {
    const W = kernAn(k);
    await W.depotMitCodeLaden(ausText(k.datei), code, PW_NEU);
    assert.ok(W.istUngespeichert(), 'nach der Wiederherstellung ist der neue Zugang noch nicht in der Datei');
    k.stoerung = art;
    assert.notEqual(await W.depotInDateiSichern(), 'datei', art + ': kein „gesichert“');
    assert.ok(W.istUngespeichert(), art + ': weiter als ungesichert sichtbar');
    assert.equal(k.datei, vorher, art + ': die Ausgangsdatei ist unberührt');
    k.stoerung = null;
    await stehtUnveraendert(k, PW, code, 'A+');
  }
});

test('[Störfall·5] Code-Wiederherstellung, Fenster zu vor dem Sichern: die Ausgangsdatei öffnet weiter mit dem Code', async () => {
  const k = kiste();
  const { code } = await depotMitCodeUndDatei(k);
  const vorher = k.datei;
  const W = kernAn(k);
  await W.depotMitCodeLaden(ausText(k.datei), code, PW_NEU);
  k.stoerung = 'haengt';
  W.depotInDateiSichern();
  for (let i = 0; i < 300 && k.versuche < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(k.versuche >= 2, 'Vorbedingung: der Schreibversuch hat begonnen');
  assert.equal(k.datei, vorher);
  await stehtUnveraendert(k, PW, code, 'A+');
});

test('[Störfall·5] Code-Wiederherstellung mit erneutem Sichern: die neue Datei öffnet mit dem neuen Passwort und demselben Code', async () => {
  const k = kiste();
  const { code } = await depotMitCodeUndDatei(k);
  const W = kernAn(k);
  await W.depotMitCodeLaden(ausText(k.datei), code, PW_NEU);
  k.stoerung = 'write';
  await W.depotInDateiSichern();
  k.stoerung = null;
  await W.depotInDateiSichern();
  await stehtUnveraendert(k, PW_NEU, code, 'A+');
  assert.equal(await grund(() => ladeKern().V.depotLaden(ausText(k.datei), PW)), 'abgewiesen', 'das vergessene Passwort öffnet die neue Datei nicht mehr');
});

test('[Störfall·5] falscher Code oder Abbruch der Eingabe: die Datei bleibt unberührt und öffnet weiter mit Passwort und Code', async () => {
  const k = kiste();
  const { code } = await depotMitCodeUndDatei(k);
  const vorher = k.datei;
  const W = kernAn(k);
  const falsch = W.whcCodeGruppiert(W.whcCodeErzeugen());
  assert.equal(await grund(() => W.depotMitCodeLaden(ausText(k.datei), falsch, PW_NEU)), 'abgewiesen');
  assert.equal(k.datei, vorher);
  await stehtUnveraendert(k, PW, code, 'A+');
});
