'use strict';
/* Die Lese-App trägt keinen Oberflächentext im Kern; jede Sprache kommt als Ab-Werk-Textsatz-Modul mit der eigenen Signatur
   `textsatz-lese-app` (die Haupt-App liefert unter `textsatz`), das der Bau in den Platz AB_WERK_TEXTSATZ_LESE_APP setzt. Prüffrage des
   Grundkonzepts: eine neue Sprache entsteht allein durch ein neues Modul, ohne Eingriff in vivodepot-lesen.html.
   (a) kein Satz-Literal im Kern · (b) STRINGS zeigt genau die Texte der Module · (c) ein Modul xx allein ergibt eine Lese-App in xx
   · (d) ohne Ab-Werk-Modul: die Kennung statt eines Texts, die Lese-App zeigt eine Datei weiter an, kein Wurf · (e) ein Haupt-App-Satz
   (`textsatz`) im Platz ändert die Lese-App nicht · (f) die ausgelieferte Lese-App trägt die Module, wortgleich mit dem Stand vor dem
   Umzug (Hash der Sätze de und en) · (g) Zusicherungssätze gehen nur vollständig und unverändert hinaus. Je Fall eine Gegenprobe. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
const TYP = 'textsatz-lese-app';

const KERN = fs.readFileSync(LESEN_PATH, 'utf8');
const SCHLUESSEL = [...ladeLesen({ abWerkTextsatz: [] }).V.LESE_TEXT_SCHLUESSEL];
// Ein Modul je Sprache, aus dem Kennungsraum gebaut: Text = '<sprache>:<schlüssel>' (eine Liste bleibt eine Liste).
const satz = (sprache, extra) => Object.assign({ modulTyp: TYP, sprache, moduleVersion: 1, anbieterId: 'probe',
  texte: Object.fromEntries(SCHLUESSEL.map((k) => [k, k === 'welcomeEinfuehrung' ? [sprache + ':' + k + ':1', sprache + ':' + k + ':2'] : sprache + ':' + k])),
  regeln: { sprachkennung: sprache } }, extra);
const DE = satz('de'), EN = satz('en');

const SATZ_MARKEN = ['const _STRINGS_EINGEBAUT = ({', 'LESE-TEXTSATZ:BEGIN', 'const ZUSICHERUNG_TEXTE_EN', 'const LESE_TEXTE_EN', 'const PDF_FRAGE_TEXTE_LESEN', 'const LESE_TEXTSATZ_EINGEBAUT'];
function satzMarkenIn(text) { return SATZ_MARKEN.filter((m) => text.includes(m)); }

test('[Lese·Sprache·Modul] (a) kein Satz-Literal im Kern', () => {
  assert.deepEqual(satzMarkenIn(KERN), []);
  // Gegenprobe: die Prüfung findet eine eingesetzte Tabelle.
  assert.deepEqual(satzMarkenIn(KERN + '\nconst _STRINGS_EINGEBAUT = ({ appName: "x" });'), ['const _STRINGS_EINGEBAUT = ({']);
  assert.ok(SCHLUESSEL.length > 100 && SCHLUESSEL.includes('appName'), 'Vorbedingung: der Kennungsraum ist gelesen');
});

test('[Lese·Sprache·Modul] (b) STRINGS zeigt genau die Texte der Module (de, en)', () => {
  const { V } = ladeLesen({ abWerkTextsatz: [DE, EN] });
  assert.equal(V.TEXTSATZ_SPRACHE_EINGEBAUT, 'de');
  assert.deepEqual([...V.ORIGINALE_SPRACHEN_LESEN], ['de', 'en']);
  const abweichend = (m) => {
    V.setVorSprache(m.sprache);
    return SCHLUESSEL.filter((k) => {
      const soll = typeof m.texte[k] === 'string' ? V._markePlatzhalterAufloesen(m.texte[k]) : m.texte[k];
      return JSON.stringify(V.STRINGS[k]) !== JSON.stringify(soll);
    });
  };
  assert.deepEqual(abweichend(DE), []);
  assert.deepEqual(abweichend(EN), []);
  assert.ok(Array.isArray(V.STRINGS.welcomeEinfuehrung), 'eine Liste des Moduls bleibt eine Liste');
  // Gegenprobe: ein geänderter Text im Modul wird sichtbar (STRINGS liest das Modul, nicht eine Kopie).
  const G = ladeLesen({ abWerkTextsatz: [satz('de', { texte: Object.assign({}, DE.texte, { appName: 'GEÄNDERT' }) }), EN] }).V;
  G.setVorSprache('de');
  assert.equal(G.STRINGS.appName, 'GEÄNDERT');
});

test('[Lese·Sprache·Modul] (c) ein Modul xx allein ergibt eine Lese-App in xx, ohne Eingriff in den Kern', () => {
  const xx = satz('xx');
  const { V } = ladeLesen({ abWerkTextsatz: [xx] });
  assert.equal(V.TEXTSATZ_SPRACHE_EINGEBAUT, 'xx');
  assert.deepEqual([...V.ORIGINALE_SPRACHEN_LESEN], ['xx']);
  assert.equal(V.STRINGS.appName, 'xx:appName');
  assert.equal(V.STRINGS.klartextHinweis, 'xx:klartextHinweis');
  // xx neben de/en: am Umschalter angeboten und gewählt.
  const mit = ladeLesen({ abWerkTextsatz: [DE, EN, xx] }).V;
  assert.ok(/id="sprache-xx"/.test(mit.sprachUmschalterHTML()), 'xx fehlt im Sprachangebot');
  mit.setVorSprache('xx');
  assert.equal(mit.STRINGS.appName, 'xx:appName');
  assert.equal(mit.STRINGS.welcomeEinfuehrung[0], 'xx:welcomeEinfuehrung:1', 'auch eine Liste kommt in der gewählten Sprache');
  // Gegenprobe: ohne das Modul gibt es xx nicht.
  const ohne = ladeLesen({ abWerkTextsatz: [DE, EN] }).V;
  assert.ok(!/id="sprache-xx"/.test(ohne.sprachUmschalterHTML()));
});

const ANFRAGE = { von: 'Klinik', zweck: 'Aufnahme', grundlage: 'Behandlungsvertrag', vorgang: 'V-1' };
const ANTWORT = { felder: [{ kennung: 'identity.familyName', label: 'Nachname', wert: 'Muster' }], fehlend: [], anfrage: ANFRAGE, vollstaendig: true };

test('[Lese·Sprache·Modul] (d) ohne Ab-Werk-Modul: die Kennung statt eines Texts, die Lese-App zeigt die Angaben, kein Wurf', async () => {
  const { V, document } = ladeLesen({ abWerkTextsatz: [] });
  assert.equal(V.STRINGS.appName, 'appName');
  assert.equal(V.STRINGS.klartextHinweis, 'klartextHinweis');
  assert.equal(V.STRINGS.pdfZweckTitel, 'pdfZweckTitel');
  assert.equal(V.STRINGS.gibtEsNicht, undefined, 'ein Schlüssel außerhalb des Kennungsraums bleibt undefiniert wie bisher');
  assert.equal(V.TEXTSATZ_SPRACHE_EINGEBAUT, 'und', 'ohne Modul ist die Sprache unbestimmt');
  assert.doesNotThrow(() => V.sprachUmschalterHTML());
  assert.doesNotThrow(() => V.sprachfassungLueckenAnzahl());
  // Die Lese-App zeichnet eine Antwort, ohne einen einzigen Satz.
  assert.doesNotThrow(() => V.renderAntwort(ANTWORT, { vorgang: 'V-1' }));
  assert.ok(document.getElementById('app').innerHTML.includes('Muster'), 'die Angabe der Person steht da');
  const summen = await V._originaleSummenLesen();
  assert.deepEqual(Object.keys(summen.werte), ['und']);
  // Gegenprobe: mit einem Modul steht der Text da.
  assert.equal(ladeLesen({ abWerkTextsatz: [DE] }).V.STRINGS.appName, 'de:appName');
});

test('[Lese·Sprache·Modul] (d) die Willkommensseite nimmt die Einführung als Liste oder als einzelnen Satz', () => {
  // Der Eingang liest STRINGS.welcomeEinfuehrung als Liste von Absätzen. Ohne Modul ist sie ein einzelner Text: das darf nicht werfen.
  const stelle = /const einfuehrung = STRINGS\.welcomeEinfuehrung;\n\s*const absaetze = \(Array\.isArray\(einfuehrung\) \? einfuehrung : \(einfuehrung \? \[einfuehrung\] : \[\]\)\)/;
  assert.match(KERN, stelle, 'die Einführung wird ohne Annahme über ihre Form gelesen');
  // Gegenprobe: die frühere Stelle (`.map` unmittelbar auf dem Text, wirft ohne Modul) erkennt die Prüfung als fehlend.
  assert.doesNotMatch("  const absaetze = STRINGS.welcomeEinfuehrung.map(p => '<p>' + escapeHTML(p) + '</p>').join('');", stelle);
});

test('[Lese·Sprache·Modul] (e) ein Haupt-App-Satz mit Typ `textsatz` ab Werk ändert die Lese-App nicht', () => {
  assert.equal(TYP, 'textsatz-lese-app');
  const hauptDe = { modulTyp: 'textsatz', sprache: 'de', moduleVersion: 1, anbieterId: 'vivodepot', texte: { appName: 'HAUPT-APP', 'strings:appName.text': 'HAUPT-APP' } };
  const hauptFr = { modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1, anbieterId: 'vivodepot', texte: { appName: 'HAUPT-APP-FR' } };
  const ohne = ladeLesen({ abWerkTextsatz: [DE, EN] }).V, mit = ladeLesen({ abWerkTextsatz: [hauptDe, DE, EN, hauptFr] }).V;
  for (const V of [ohne, mit]) V.setVorSprache('de');
  assert.equal(mit.STRINGS.appName, ohne.STRINGS.appName);
  assert.deepEqual([...mit.ORIGINALE_SPRACHEN_LESEN], ['de', 'en'], 'keine Sprache der Haupt-App kommt dazu');
  assert.ok(!/id="sprache-fr"/.test(mit.sprachUmschalterHTML()), 'fr der Haupt-App erscheint nicht im Angebot der Lese-App');
  // Ohne eigene Lese-Sätze bleiben die Kennungen stehen, auch wenn Sätze der Haupt-App im Platz liegen.
  const nurHaupt = ladeLesen({ abWerkTextsatz: [hauptDe, hauptFr] }).V;
  assert.equal(nurHaupt.STRINGS.appName, 'appName');
  // Gegenprobe (Rot-Beweis): ein Kern, der `textsatz` ab Werk liest, nimmt den Haupt-App-Satz an.
  const anker = "const ABWERK_TEXTSATZ_TYP_LESEN = 'textsatz-lese-app';";
  assert.equal(KERN.split(anker).length - 1, 1, 'Vorbedingung: die Signatur steht genau einmal im Kern');
  const alt = ladeLesen({ html: KERN.replace(anker, "const ABWERK_TEXTSATZ_TYP_LESEN = 'textsatz';"),
    abWerkTextsatz: [hauptDe, hauptFr] }).V;
  alt.setVorSprache('de');
  assert.equal(alt.STRINGS.appName, 'HAUPT-APP', 'die Gegenprobe greift: mit `textsatz` liest die Lese-App die Haupt-App-Sätze');
});

test('[Lese·Sprache·Modul] (f) die ausgelieferte Lese-App trägt ihre Sätze: jede Kennung in Deutsch und Englisch, keine darüber hinaus', () => {
  const L = require('../tools/lib/lese-fertigen.js');
  const module = L.eigeneModule().map((m) => m.roh).filter((m) => m.modulTyp === TYP);
  assert.deepEqual(module.map((m) => m.sprache), ['de', 'en']);
  for (const m of module) assert.deepEqual(Object.keys(m.texte).sort(), [...SCHLUESSEL].sort(), m.sprache + ': Kennungsraum und Modul gehen gleich');
  // Der Bau je Produkt nimmt sie dazu, je Sprache, die das Produktrezept nicht mitbringt; dessen erster Satz bleibt die Basissprache.
  const sprachen = (liste) => L.mitEigenenModulen(liste).map((m) => m.roh).filter((m) => m.modulTyp === TYP).map((m) => m.sprache);
  assert.deepEqual(sprachen([]), ['de', 'en']);
  const eigen = { roh: satz('xx'), basisname: 'xx.json' };
  assert.deepEqual(sprachen([eigen]), ['xx', 'de', 'en']);
});

// Welche Lücke der Bau durchließe: `pruefen` ist die Prüfung des Baus, `texte` sind die Texte der ungefüllten Lese-App.
function zusicherungsLuecken({ pruefen, saetze, beleg, schluessel, texte }) {
  const v = [];
  const faellt = (fall, liste, b, grund) => {
    try { pruefen(liste, b); v.push(fall + ': der Bau geht durch'); } catch (e) { if (!grund.test(String(e && e.message))) v.push(fall + ': anderer Grund, ' + (e && e.message)); }
  };
  try { pruefen(saetze(), beleg); } catch (e) { v.push('die vollständigen Sätze fallen: ' + e.message); }
  for (const i of [0, 1]) {
    const name = Object.keys(saetze()[i].roh.texte).find((n) => n === schluessel[0] || n === 'strings:' + schluessel[0] + '.text');
    const fehlt = saetze(); delete fehlt[i].roh.texte[name];
    faellt('Satz ' + i + ' fehlt', fehlt, beleg, /Zusicherungssatz fehlt/);
    const anders = saetze(); anders[i].roh.texte[name] += ' ';
    faellt('Satz ' + i + ' geändert', anders, beleg, /weicht vom Beleg/);
    faellt('Sprache ' + i + ' fehlt', [saetze()[1 - i]], beleg, /fehlen/);
  }
  faellt('ohne Beleg', saetze(), null, /Beleg/);
  for (const s of schluessel) if (texte[s] !== s) v.push('ohne Modul steht ein Satz da: ' + s);
  return v;
}
function zusicherungsLage() {
  const LF = require('../tools/lib/lese-fertigen.js');
  const quelle = LF.ordnerQuelle(require('node:path').join(__dirname, '..', 'tools'));
  const html = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(require('node:path').join(__dirname, '..', 'vivodepot-lesen.html'));
  return { pruefen: (s, b) => LF.zusicherungenPruefen(html, s, b, true), beleg: LF.summenBeleg(quelle),
    saetze: () => ['de', 'en'].map((s) => ({ roh: JSON.parse(quelle.lesen('lese-textsatz-' + s + '-modul.json')) })),
    schluessel: [...ladeLesen().V.ZUSICHERUNGS_SCHLUESSEL_LESEN], texte: ladeLesen({ abWerkTextsatz: [] }).V.STRINGS };
}
test('[Lese·Sprache·Modul] (g) der Bau bricht bei fehlendem oder geändertem Zusicherungssatz ab; die ungefüllte Lese-App zeigt keine Zusicherung', () => {
  const lage = zusicherungsLage();
  assert.ok(lage.schluessel.length > 0, 'Vorbedingung: es gibt Zusicherungssätze');
  assert.deepEqual(zusicherungsLuecken(lage), []);
});
test('[Lese·Sprache·Modul·Rot-Beweis] (g) eine Prüfung, die alles durchlässt, und ein Satz ohne Modul werden gemeldet', () => {
  const lage = zusicherungsLage();
  assert.equal(zusicherungsLuecken(Object.assign({}, lage, { pruefen: () => {} })).length, 7, 'je Fall eine Lücke');
  const s = lage.schluessel[0];
  assert.deepEqual(zusicherungsLuecken(Object.assign({}, lage, { texte: Object.assign({}, lage.texte, { [s]: 'Ein Satz' }) })).filter((x) => x.endsWith(': ' + s)).length, 1);
});

const KOPPLUNG = { PROBEN: [
  { fuer: '[Lese·Sprache·Modul] (g) der Bau bricht bei fehlendem oder geändertem Zusicherungssatz ab; die ungefüllte Lese-App zeigt keine Zusicherung', diskriminante: zusicherungsLuecken },
] };
void KOPPLUNG;
