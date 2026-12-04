'use strict';
/* HTML-Senken der Seiten „Dokumente“ und „Auszüge“ (tools/html-senken-grundlinie.json, Entscheid 01.12.2026: jede neue Senke mit Probe).
   Fünf Senken in vivodepot.html:
   - renderDokumente        c.innerHTML = html
   - verdrahteDokumente     chipsHost.innerHTML = _dokListeChipsHTML()            (Chip gewählt)
   - verdrahteDokumente     host.innerHTML = dokumenteListeHTML(_dokListeFilter)  (Chip gewählt)
   - verdrahteDokumente     host.innerHTML = dokumenteListeHTML(…) in suche.oninput (Suche getippt)
   - renderAuszuege         c.innerHTML = h
   Jede Senke bekommt einen bösartigen Wert aus den Quellen, die sie einsetzt: Name und Ablageort eines Dokuments (aus dem Depot,
   auch einem fremden), der Suchtext und Sätze des Sprachmoduls (ein Sprachmodul kann fremd sein). Nachweis: der Wert kommt
   maskiert an, kein rohes Markup, kein Ausbruch aus einem Attribut.
   Rot-Beweis: ein Kern, in dem an jeder Senke eine Maskierung fehlt, wird je Senke gefunden.
   Der Probenlader hat kein DOM; die Knoten, in die verdrahteDokumente schreibt, fängt die Probe über eigene Platzhalter auf. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const NUTZLAST = '<img src=q onerror=alert(9)>';
const AUSBRUCH = 'x"><img src=k onerror=alert(8)>';
const roh = (s) => /<img src=[qk] /.test(String(s || ''));
const maskiert = (s) => String(s || '').includes('&lt;img src=');
const PW = 'html-senken-dokumente-pw-1';

const _wegwerf = [];
after(() => { for (const d of _wegwerf) fs.rmSync(d, { recursive: true, force: true }); });

/* Die Sätze kommen aus dem Sprachmodul; die Probe setzt die bösartigen Sätze in eine Kopie des deutschen Moduls (wie
   tests/text-leer-kein-element.test.js), STRINGS selbst ist zur Laufzeit unveränderlich. Das Tor des Textsatzes
   (_textsatzWertZulaessig) weist Markup schon beim Laden ab; die Probe der Senken öffnet es in einer Kern-Kopie, damit sie die
   Maskierung an der Senke selbst prüft (zweite Linie). Dass das Tor im echten Kern hält, prüft der erste Test. */
const BOESE_SAETZE = { dokListeTitel: NUTZLAST, dokListeAlle: NUTZLAST, dokListeKeinTreffer: NUTZLAST, dokListeZuletzt: AUSBRUCH,
  navAuszuege: NUTZLAST, auszuegeEinleitung: AUSBRUCH };
function boesesSprachmodul() {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-de-modul.json'), 'utf8'));
  for (const [k, v] of Object.entries(BOESE_SAETZE)) {
    assert.ok(Object.prototype.hasOwnProperty.call(m.texte, 'strings:' + k + '.text'), 'Vorbedingung: das Modul führt ' + k);
    m.texte['strings:' + k + '.text'] = v;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'senken-dok-satz-'));
  _wegwerf.push(dir);
  const pfad = path.join(dir, 'textsatz-de-modul.json');
  fs.writeFileSync(pfad, JSON.stringify(m));
  return pfad;
}

/* Ein Knoten, der festhält, was hineingeschrieben wird. */
function knoten(extra) { return Object.assign({ innerHTML: '', value: '', querySelectorAll: () => [], querySelector: () => null, getAttribute: () => null }, extra || {}); }

async function messen(opt) {
  const { V, document } = ladeKern(Object.assign({ textsatzDeModulPfad: boesesSprachmodul() }, opt));
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.dokumente = [
    { id: 'd-boese', typ: '', name: NUTZLAST, sektorId: 'housing', mappeRef: null, felder: [], quelle: 'eigen', erstelltAm: '2026-11-25' },
    { id: 'd-ort', typ: '', name: 'Grundbuch' + AUSBRUCH, sektorId: 'identity', mappeRef: null, felder: [], quelle: 'eigen', erstelltAm: '2026-11-24' },
  ];
  d.dokumentOrte = { 'd-boese': AUSBRUCH, 'd-ort': NUTZLAST };
  V.setData(d);
  assert.equal(V.STRINGS.dokListeTitel, NUTZLAST, 'Vorbedingung: der bösartige Satz steht im geladenen Sprachmodul (Tor offen)');

  // Seite „Dokumente“: die Platzhalter stehen, bevor renderDokumente zeichnet und verdrahtet.
  const c = document.getElementById('content');
  const host = knoten(), chipsHost = knoten(), suche = knoten();
  const chip = knoten({ getAttribute: (a) => (a === 'data-dok-liste-bereich' ? 'housing' : null) });
  c.querySelector = (sel) => ({ '#dok-liste-host': host, '#dok-liste-chips-host': chipsHost, '#dok-liste-suche': suche }[sel] || null);
  c.querySelectorAll = (sel) => (sel === '[data-dok-liste-bereich]' ? [chip] : []);
  V.oeffneDokumente();
  const seite = c.innerHTML;
  assert.equal(typeof chip.onclick, 'function', 'Vorbedingung: der Chip ist verdrahtet');
  chip.onclick();
  const chips = chipsHost.innerHTML, liste = host.innerHTML;
  assert.equal(typeof suche.oninput, 'function', 'Vorbedingung: die Suche ist verdrahtet');
  suche.value = AUSBRUCH;   // findet nichts: die Liste zeigt den Satz „kein Treffer“
  suche.oninput();
  const sucheLeer = host.innerHTML;
  suche.value = 'Grundbuch';
  suche.oninput();
  const sucheTreffer = host.innerHTML;

  V.oeffneAuszuege();
  const auszuege = c.innerHTML;
  return { renderDokumente: seite, chips, liste, sucheLeer, sucheTreffer, renderAuszuege: auszuege };
}

/* Eine Kern-Kopie mit offenem Textsatz-Tor und den gegebenen Ersetzungen. Fehlt eine Ersetzung, bricht die Probe laut. */
const TOR = ["function _textsatzWertZulaessig(kennung, wert) {\n  if (_istReinerText(wert)) return true;",
  "function _textsatzWertZulaessig(kennung, wert) {\n  return true;"];
function kernKopie(ersetzungen) {
  let kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  for (const [alt, neu] of [TOR].concat(ersetzungen)) {
    assert.equal(kern.split(alt).length - 1, 1, 'die Stelle steht genau einmal im Kern — ' + alt.slice(0, 60));
    kern = kern.replace(alt, () => neu);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'senken-dok-'));
  _wegwerf.push(dir);
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, kern);
  return { htmlPfad: pfad, backen: true };
}

test('[Senken·Dokumente·Auszüge·Tor] im echten Kern weist das Textsatz-Tor den bösartigen Satz ab', () => {
  const { V } = ladeKern({ textsatzDeModulPfad: boesesSprachmodul() });
  assert.notEqual(V.STRINGS.dokListeTitel, NUTZLAST);
  assert.ok(!roh(V.STRINGS.dokListeTitel));
});

test('[Senken·Dokumente·Auszüge] ein bösartiger Wert kommt in allen fünf Senken maskiert an', async () => {
  const m = await messen(kernKopie([]));
  for (const [senke, html] of Object.entries(m)) {
    assert.ok(html.length > 0, senke + ': die Senke wurde geschrieben');
    assert.ok(!roh(html), senke + ': kein rohes Markup');
    assert.ok(maskiert(html), senke + ': der Wert steht maskiert da');
  }
  assert.ok(!m.renderDokumente.includes('value="x">'), 'renderDokumente: kein Ausbruch aus einem Attribut');
});

/* Rot-Beweis: je Senke wird eine Maskierung entfernt, die genau ihren Wert schützt. Fehlt eine Ersetzung, bricht der Rot-Beweis laut. */
const OHNE_MASKE = [
  ["'</span><h2>' + escapeHTML(STRINGS.dokListeTitel) + '</h2></div>'", "'</span><h2>' + STRINGS.dokListeTitel + '</h2></div>'"],
  ["chip dok-liste-chip' + (an ? ' an' : '') + '\" ' + attr + '=\"' + escapeAttr(wert) + '\" aria-pressed=\"' + escapeAttr(an ? 'true' : 'false') + '\">' + escapeHTML(text) + '</button>'",
    "chip dok-liste-chip' + (an ? ' an' : '') + '\" ' + attr + '=\"' + escapeAttr(wert) + '\" aria-pressed=\"' + escapeAttr(an ? 'true' : 'false') + '\">' + text + '</button>'"],
  ["<div class=\"mappe-eintrag-titel\">' + escapeHTML(z.name || '—') + '</div>'", "<div class=\"mappe-eintrag-titel\">' + (z.name || '—') + '</div>'"],
  ["if (!l.anzahl) return textElement('div', 'class=\"hinweis-box\" data-dok-liste-leer', STRINGS.dokListeKeinTreffer);", "if (!l.anzahl) return '<div class=\"hinweis-box\" data-dok-liste-leer>' + STRINGS.dokListeKeinTreffer + '</div>';"],
  ["'</span><h2>' + escapeHTML(STRINGS.navAuszuege) + '</h2></div>'", "'</span><h2>' + STRINGS.navAuszuege + '</h2></div>'"],
];
test('[Senken·Dokumente·Auszüge·Rot-Beweis] ohne Maskierung wird jede der fünf Senken gefunden', async () => {
  const m = await messen(kernKopie(OHNE_MASKE));
  for (const senke of ['renderDokumente', 'chips', 'liste', 'sucheLeer', 'sucheTreffer', 'renderAuszuege']) assert.ok(roh(m[senke]), senke + ': ohne Maskierung roh');
});
