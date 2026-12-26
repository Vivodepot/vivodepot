'use strict';
/* ═════════════════════════════════════════════════════════════════
   Ein Träger, den die SBOM nennt und das Repository führt, steht in SECURITY.md nicht als „nicht im öffentlichen Repository“
   ─────────────────────────────────────────────────────────────────
   Anlass (04.11.2026): SECURITY.md sagte, die SBOM nenne Träger, „die nicht im öffentlichen Repository liegen“, heute das Studio.
   Das Studio liegt im Repository; die Eigenschaft `vivodepot:zusaetzlicher-traeger` meint eine byte-gleiche Kopie einer Bibliothek
   in einer weiteren Anwendung (tools/sbom-pflegen.js, zusaetzlicheTraeger: der Wert ist der Titel dieser Anwendung, aus der
   Datei oder, wo ihr Platz leer ist, aus ihrem Modul: titelVon).
   Die Probe prüft die Klasse: jeder so genannte Träger, dessen Datei git führt, darf in keinem Absatz von SECURITY.md stehen,
   der „nicht im öffentlichen Repository“ / „not in the public repository“ sagt.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ohneGitUmgebung } = require('../tools/lib/ohne-git-umgebung.js');
const SBOM = require('../tools/sbom-pflegen.js');

const REPO = path.join(__dirname, '..');
const lese = (d) => fs.readFileSync(path.join(REPO, d), 'utf8');
const NICHT_OEFFENTLICH = /nicht im öffentlichen\s+Repository|not in the public\s+repository/i;

/** Die Träger aus der SBOM, je mit Titel, Kurzname und Datei (über den Titel der Anwendungen im Wurzelordner, die git führt). */
function traeger(sbomText, dateien, titelVon) {
  const sbom = JSON.parse(sbomText);
  const werte = new Set();
  for (const c of sbom.components || []) {
    for (const p of c.properties || []) if (p.name === 'vivodepot:zusaetzlicher-traeger') werte.add(String(p.value).replace(/\s*\(byte-gleiche Kopie\)\s*$/, ''));
  }
  return [...werte].map((titel) => ({ titel, kurz: titel.replace(/^Vivodepot\s+/, ''), datei: dateien.find((d) => titelVon(d) === titel) || null }));
}

/** Absätze, die einen geführten Träger als nicht öffentlich nennen. */
function widersprueche(securityText, liste) {
  const absaetze = securityText.split(/\n\s*\n/);
  const aus = [];
  for (const t of liste.filter((x) => x.datei)) {
    for (const a of absaetze) {
      if (NICHT_OEFFENTLICH.test(a) && (a.includes(t.titel) || new RegExp('\\b' + t.kurz + '\\b').test(a))) aus.push(t.datei + ': ' + a.trim().slice(0, 120));
    }
  }
  return aus;
}

const wurzelHtml = () => execFileSync('git', ['-C', REPO, 'ls-files', '--', '*.html'], { encoding: 'utf8', env: ohneGitUmgebung() })
  .split('\n').filter((d) => d && !d.includes('/'));
const titelVon = (d) => SBOM.titelVon(lese(d), d);

test('[SBOM·Träger] jeder Träger der SBOM ist eine Anwendung, die das Repository führt', () => {
  const liste = traeger(lese('vivodepot.sbom.cdx.json'), wurzelHtml(), titelVon);
  assert.ok(liste.length >= 1, 'Positivkontrolle: die SBOM nennt mindestens einen Träger');
  assert.deepEqual(liste.filter((t) => !t.datei).map((t) => t.titel), [], 'jeder Träger findet seine Datei über ihren Titel');
});

test('[SBOM·Träger] eine Anwendung mit leerem Titelplatz heißt in der SBOM wie in ihrem Modul, nie wie ihre Datei', () => {
  for (const d of ['vivodepot-lesen.html', 'vivodepot-studio.html'].filter((x) => fs.existsSync(path.join(REPO, x)))) {
    assert.equal((lese(d).match(/<title\b[^>]*>([^<]*)<\/title>/) || [])[1], '', d + ': Vorbedingung, der Titelplatz der Quelle ist leer');
    const titel = titelVon(d);
    assert.ok(titel && titel !== d, d + ': ohne Modul stünde hier der Dateiname');
  }
  assert.equal(titelVon('vivodepot-lesen.html'), JSON.parse(lese('tools/lese-textsatz-de-modul.json')).texte.appName);
  assert.equal(SBOM.titelVon('<title>Gesetzt</title>', 'vivodepot-lesen.html'), 'Gesetzt', 'ein gesetzter Titel geht vor');
});

test('[SBOM·Träger] SECURITY.md nennt keinen geführten Träger „nicht im öffentlichen Repository“', () => {
  const liste = traeger(lese('vivodepot.sbom.cdx.json'), wurzelHtml(), titelVon);
  assert.deepEqual(widersprueche(lese('SECURITY.md'), liste), []);
});

test('[SBOM·Träger·Rot-Beweis] der frühere Satz und seine englische Form werden gefunden, ein Satz ohne Träger nicht', () => {
  const liste = [{ titel: 'Vivodepot Studio', kurz: 'Studio', datei: 'vivodepot-studio.html' }];
  const alt = 'Sie nennt auch Träger einer Komponente, die nicht im öffentlichen\nRepository liegen (Eigenschaft `vivodepot:zusaetzlicher-traeger`, heute das Studio mit seiner Kopie\nder QR-Bibliothek).';
  assert.equal(widersprueche(alt, liste).length, 1);
  assert.equal(widersprueche('It also names carriers that are not in the public repository, today the Studio.', liste).length, 1);
  assert.equal(widersprueche('Der Signierbetrieb liegt nicht im öffentlichen Repository.', liste).length, 0, 'ein Absatz ohne Träger bleibt grün');
});
