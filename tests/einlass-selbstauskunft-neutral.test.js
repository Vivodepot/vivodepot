'use strict';
/* SELBSTAUSKUNFT-MARKE-UEBERLEBT-EINLASS (05.10.2026, geschlossen 07.11.2026): Ein Modul, das über sich selbst Vertrauen
   behauptet (`signiert: true`, `verifiziert: true`, eine `pruefstufe`, `abWerk`, einen `beleg`, `anbieterIdGeprueft: true`,
   `ungeprueft: false`), ist nach `modulEinlassen` neutral. Gemessen war am Stand 9be434288: `signiert` und `verifiziert`
   überlebten den Einlass bei Textsatz, Institutionsart und Rechtsraum, weil `Object.assign({}, modul, …)` sie kopierte.
   Gehalten wird:
     (a) je eingelassenem Typ: keine Selbstauskunft überlebt;
     (b) Klasse: jedes Vertrauensfeld des Lesestellen-Wächters, das ein Modul mitbringen kann, steht in der erzwungenen
         Gruppe, wird gelöscht oder steht in _EINLASS_SELBSTAUSKUNFT_VERWORFEN;
     (c) alle Einlass-Typen laufen durch dasselbe `markiert` in modulEinlassen (ein Kopierweg, ein Einbetten);
     (d) Rot-Beweis: der Kern ohne die Löschschleife (Stand 9be434288) lässt `signiert` durch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { FELDER } = require('../tools/vertrauen-lesestellen-pruefen.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');

const SELBSTAUSKUNFT = Object.freeze({ pruefstufe: 'stufe-x', signiert: true, verifiziert: true, abWerk: true,
  beleg: { behauptet: 1 }, anbieterIdGeprueft: true, ungeprueft: false });
const MODULE = Object.freeze({
  textsatz: { modulTyp: 'textsatz', sprache: 'hu', moduleVersion: 1, texte: {} },
  institutionsArt: { modulTyp: 'institutionsArt', moduleVersion: 1, sprache: 'de', arten: { eigene: 'Eigene' }, herkunft: 'h1' },
  rechtsraum: { modulTyp: 'rechtsraum', rechtsraum: 'AT', moduleVersion: 1, typen: { 'enduring-power-of-attorney': { katalogVersion: 1 } } },
});
// Kein Modulfeld: `herkunft` nennt der Autor (Kennung, kein Vertrauen); `abWerkMitschrift` steht am Depot, nie am Modul.
const KEIN_MODULVERTRAUEN = Object.freeze(['herkunft', 'abWerkMitschrift']);

function eingelassen(V, typ, modul) {
  const d = V.leeresDepot();
  // Seit 29.11.2026 weist der Knopf ein unsigniertes Modul ab; gemessen wird mit simulierter geprüfter Herkunft (drittes Argument).
  const r = V.modulEinlassen(JSON.stringify(modul), d, 'probe/einlass-selbstauskunft');
  assert.equal(r.angenommen, true, typ + ': das Modul wird angenommen, nur die Behauptungen fallen');
  const reg = V.EINLASS_REGISTER.find((x) => x.typ === typ);
  return d[reg.slot][d[reg.slot].length - 1];
}

// Überlebt hat eine Behauptung, wenn der Wert aus dem Modul stammt. Was der geprüfte Einlass selbst setzt (seit 29.11.2026
// `anbieterIdGeprueft: true`, `ungeprueft: false` aus dem dritten Argument), steht genauso im Vergleichs-Einlass ohne Behauptung.
function ueberlebende(V, typ) {
  const slot = eingelassen(V, typ, Object.assign({}, MODULE[typ], SELBSTAUSKUNFT));
  const ohne = eingelassen(V, typ, MODULE[typ]);
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return Object.keys(SELBSTAUSKUNFT).filter((k) => k in slot && gleich(slot[k], SELBSTAUSKUNFT[k]) && !(k in ohne && gleich(ohne[k], slot[k])));
}

function modulEinlassenQuelle(kern) {
  const anfang = kern.indexOf('function modulEinlassen(');
  assert.ok(anfang > 0, 'modulEinlassen im Kern gefunden');
  return kern.slice(anfang, kern.indexOf('\nfunction ', anfang + 1));
}

for (const typ of Object.keys(MODULE)) {
  test('[Einlass·Selbstauskunft] ' + typ + ': nach dem Einlass überlebt keine Selbstauskunft', () => {
    const { V } = ladeKern();
    assert.deepEqual(ueberlebende(V, typ), []);
  });
}

test('[Einlass·Selbstauskunft·Klasse] jedes Vertrauensfeld des Wächters ist beim Einlass erzwungen oder verworfen', () => {
  const kern = fs.readFileSync(KERN, 'utf8');
  const q = modulEinlassenQuelle(kern);
  const erzwungen = /const markiert = Object\.assign\(\{\}, modul, \{([^}]*)\}\)/.exec(q);
  assert.ok(erzwungen, 'die erzwungene Gruppe in modulEinlassen gefunden');
  const gedeckt = new Set(erzwungen[1].match(/[A-Za-z]+(?=:)/g));
  for (const m of q.matchAll(/delete markiert\.([A-Za-z]+);/g)) gedeckt.add(m[1]);
  const liste = /const _EINLASS_SELBSTAUSKUNFT_VERWORFEN = Object\.freeze\(\[([^\]]*)\]\)/.exec(kern);
  assert.ok(liste, '_EINLASS_SELBSTAUSKUNFT_VERWORFEN im Kern gefunden');
  assert.ok(q.includes('for (const f of _EINLASS_SELBSTAUSKUNFT_VERWORFEN) delete markiert[f];'), 'die Liste wird in modulEinlassen angewandt');
  for (const f of liste[1].match(/'([A-Za-z]+)'/g)) gedeckt.add(f.slice(1, -1));
  assert.ok(FELDER.length >= 9, 'Nicht-leer-Wache: die Felder des Wächters sind gelesen');
  const offen = FELDER.filter((f) => !gedeckt.has(f) && !KEIN_MODULVERTRAUEN.includes(f));
  assert.deepEqual(offen, [], 'ein Vertrauensfeld, das ein Modul mitbringen kann, überlebt den Einlass');
});

test('[Einlass·Selbstauskunft·Ein Weg] alle Einlass-Typen laufen durch dasselbe markiert', () => {
  const q = modulEinlassenQuelle(fs.readFileSync(KERN, 'utf8'));
  // Gezählt wird Code, nicht Kommentar: der Kopf-Kommentar nennt `Object.assign({}, modul, …)` mit Backticks.
  assert.equal((q.match(/[=(]\s*Object\.assign\(\{\}, modul\b/g) || []).length, 1, 'genau ein Kopierweg vom Modul');
  assert.equal((q.match(/reg\.einbetten\(/g) || []).length, 1, 'genau ein Einbetten');
  assert.ok(q.includes('reg.einbetten(d[reg.slot], markiert)'), 'eingebettet wird das markierte Modul');
  const { V } = ladeKern();
  assert.ok(V.EINLASS_REGISTER.length >= 10 && V.EINLASS_REGISTER.every((r) => typeof r.einbetten === 'function'),
    'jeder Registereintrag bettet über reg.einbetten ein');
});

test('[Negativprobe] [Einlass·Selbstauskunft·Rot-Beweis] ohne die Löschschleife (Stand 9be434288) überlebt signiert', () => {
  const kern = fs.readFileSync(KERN, 'utf8');
  const stelle = 'for (const f of _EINLASS_SELBSTAUSKUNFT_VERWORFEN) delete markiert[f];';
  assert.equal(kern.split(stelle).length, 2, 'Vorbedingung: die Schleife steht genau einmal im Kern');
  const tmp = path.join(os.tmpdir(), 'einlass-selbstauskunft-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, kern.replace(stelle, 'delete markiert.pruefstufe;'));
  try {
    const { V } = ladeKern({ htmlPfad: tmp });
    assert.deepEqual(ueberlebende(V, 'textsatz'), ['signiert', 'verifiziert']);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
});
