'use strict';
/* Antwortweg mit langem Schutz im Studio (03.12.2026). Was heute mit P-256 (Schlüsselpaar, ECDH-ES) verschlüsselt mitgeschnitten
   wird, kann später lesbar werden. Fragt eine Anfrage ein Feld ab, das `sensibel` trägt, steht darum neben dem Schlüsselpaar
   sichtbar der Weg Einmalpasswort (PBES2), als Chip, nicht als Erklärtext. Die Kennzeichnung kommt vom Feld: aus dem FELDKATALOG
   (Kern und Bereichs-Templates) oder aus einem eigenen Feld der Vorlage. Geprüft:
     (1) Fachebene: Schlüsselpaar plus sensibles Feld → Chip sichtbar, ein Klick wählt das Einmalpasswort; ohne sensibles Feld kein Chip.
     (2) Assistent: mit Zertifikat und sensiblem Feld steht der Chip da; gewählt, entfällt der Hauptweg beim Erstellen.
     (3) Ein Feld, das ein Modul mitbringt: ein Katalogeintrag mit Marke 1 und ein eigenes Feld mit `sensibel: true` lösen den Chip
         aus, ohne Liste von Bereichen im Studio.
   Rot-Beweis: eine Fassung, die die Kennzeichnung nicht liest, zeigt den Chip nicht. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { ladeGenerator } = require('./load-generator.js');
const { mitRegister } = require('./helfer/studio-register-probe.js');

function studio(optionen) {
  const g = ladeGenerator(optionen);
  const x = (code) => vm.runInContext(code, g.sandbox);
  const el = (id) => g.document.getElementById(id);
  return { g, x, el };
}
function sensiblesKatalogfeld(x) {
  const k = x('FELDKATALOG.find((f) => f.sensibel === true)');
  assert.ok(k, 'der FELDKATALOG trägt mindestens ein Feld mit `sensibel` (aus Kern oder Bereichs-Template)');
  return k.kennung;
}
function unsensiblesKatalogfeld(x) {
  const k = x('FELDKATALOG.find((f) => f.sensibel !== true && !/\\//.test(f.kennung))');
  assert.ok(k);
  return k.kennung;
}
function fachebene(s, kennungen, art) {
  s.x('STATE').anfrage.felder = kennungen.map((kennung) => ({ kennung, zweck: 'Probe', pflicht: true }));
  s.el('anf-antwort-art').value = art;
  s.x('anfrageSchluesselBlockZeigen')();
  return s.el('anf-weg-langschutz').hidden === false;
}

test('[Studio·Langschutz·Fachebene] Schlüsselpaar und ein sensibles Feld: der Chip Einmalpasswort steht daneben, ein Klick wählt ihn', () => {
  const s = studio();
  assert.ok(s.el('anf-weg-langschutz') && s.el('anf-weg-einmal'), 'Chip im Markup der Fachebene');
  const sensibel = sensiblesKatalogfeld(s.x), normal = unsensiblesKatalogfeld(s.x);
  assert.equal(fachebene(s, [normal, sensibel], 'schluesselpaar'), true);
  s.x('anfrageWegEinmalWaehlen')();
  assert.equal(s.el('anf-antwort-art').value, 'einmalpasswort');
  assert.equal(s.x('STATE').anfrage.antwortArt, 'einmalpasswort');
  assert.equal(s.el('anf-weg-langschutz').hidden, true, 'nach dem Wechsel ist der Chip fort');
  assert.equal(fachebene(s, [normal], 'schluesselpaar'), false, 'ohne sensibles Feld kein Chip');
  assert.equal(fachebene(s, [sensibel], 'einmalpasswort'), false, 'beim Einmalpasswort kein Chip');
});

test('[Studio·Langschutz·Unterfeld] ein Unterfeld eines sensiblen Listenfelds trägt die Marke seines Elternfelds', () => {
  const s = studio();
  const eltern = s.x('FELDKATALOG.find((f) => f.kennung === "personal.personalLettersWordsToPeople")');
  const kind = s.x('FELDKATALOG.find((f) => f.kennung === "personal.personalLettersWordsToPeople/words")');
  assert.ok(eltern && kind);
  assert.equal(eltern.sensibel, true);
  assert.equal(kind.sensibel, true, 'der Kern hält das ganze Listenfeld zurück, also auch dieses Unterfeld');
  const ohne = s.x('FELDKATALOG.filter((f) => f.kennung.includes("/") && f.sensibel !== true && FELDKATALOG.some((e) => e.kennung === f.kennung.slice(0, f.kennung.indexOf("/")) && e.sensibel === true)).map((f) => f.kennung)');
  assert.deepEqual(Array.from(ohne), [], 'kein Unterfeld eines sensiblen Feldes ohne Marke');
  assert.equal(fachebene(s, [kind.kennung], 'schluesselpaar'), true);
});

test('[Studio·Langschutz·Assistent] mit Zertifikat und sensiblem Feld steht der Chip da; gewählt, gilt der Hauptweg nicht', async () => {
  const s = studio();
  const sensibel = sensiblesKatalogfeld(s.x), normal = unsensiblesKatalogfeld(s.x);
  // Ein Schlüssel der Stelle im Tresor, über den echten Weg (verschlüsselte Datei, Passwort; zur Laufzeit erzeugt), dazu ein
  // Zertifikat: anfrageAssistentWegZeigen liest nur, ob beide da sind.
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pw = 'probe-passwort-langschutz';
  await s.g.V.SCHLUESSEL_TRESOR.ausDatei(await s.g.V.schuetzeSchluesselJwk(await webcrypto.subtle.exportKey('jwk', kp.privateKey), pw), pw);
  assert.equal(s.x('SCHLUESSEL_TRESOR').vorhanden(), true);
  s.x('ANF_STELLE').zertifikatJws = 'kopf.nutzlast.signatur';
  const chip = s.el('aa-weg-einmal');
  chip.setAttribute = (k, v) => { chip['attr:' + k] = v; };
  const AS = s.x('ANF_AS');
  AS.felder = [{ kennung: normal, zweck: 'Probe' }];
  s.x('anfrageAssistentWegZeigen')();
  assert.equal(s.el('aa-weg-langschutz').hidden, true, 'ohne sensibles Feld kein Chip');
  AS.felder.push({ kennung: sensibel, zweck: 'Probe' });
  s.x('anfrageAssistentWegZeigen')();
  assert.equal(s.el('aa-weg-langschutz').hidden, false);
  assert.equal(chip['attr:aria-pressed'], 'false');
  assert.equal(s.x('anfrageAssistentWegEinmal')(), false, 'vorgegeben bleibt der Hauptweg (Entscheidung 18.10.2026)');
  s.x('anfrageAssistentWegEinmalUmschalten')();
  assert.equal(chip['attr:aria-pressed'], 'true');
  assert.equal(s.x('anfrageAssistentWegEinmal')(), true);
  assert.equal(await s.x('anfrageAssistentHauptweg')(), null, 'beim Erstellen entfällt der Hauptweg');
  AS.felder = [{ kennung: normal, zweck: 'Probe' }];
  assert.equal(s.x('anfrageAssistentWegEinmal')(), false, 'gewählt gilt er nur, solange ein sensibles Feld dabei ist');
});

test('[Studio·Langschutz·Modul] ein Feld, das ein Modul mitbringt, löst den Chip über seine Kennzeichnung aus, ohne Bereichsliste', () => {
  // (a) ein Bereich, den das Studio nicht kennt, über den FELDKATALOG mit der Marke 1 (so schreibt ihn der Erzeuger)
  const zeile = ['kuenftigesmodul.diagnose', 'kuenftigesmodul', 'Diagnose', { en: 'Diagnosis' }, 1];
  const s = studio({ html: mitRegister(fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8'), (r) => { r.feldkatalog.unshift(zeile); }) });
  assert.equal(s.x('FELDKATALOG.find((f) => f.kennung === "kuenftigesmodul.diagnose").sensibel'), true);
  assert.equal(fachebene(s, ['kuenftigesmodul.diagnose'], 'schluesselpaar'), true);
  // (b) ein eigenes Feld der Vorlage mit `sensibel: true` (aus einem geladenen Template, normalisierung reicht es durch)
  const t = studio();
  const ST = t.x('STATE');
  ST.anbieter = Object.assign({}, ST.anbieter, { anbieterId: 'heim/sonnenhof' });
  const bereich = t.x('FELD_ZIEL_BEREICHE')[0];
  ST.felder = [{ feldname: 'Befund der Hausärztin', feldtyp: 'text', bereich, sensibel: true },
    { feldname: 'Lieblingsfarbe', feldtyp: 'text', bereich }];
  const vorlage = t.x('anfrageVorlagenFelder')(ST);
  const [mit, ohne] = ['Befund der Hausärztin', 'Lieblingsfarbe'].map((n) => vorlage.find((f) => f.label === n).kennung);
  assert.equal(t.x('anfrageKennungSensibel')(mit, ST), true);
  assert.equal(t.x('anfrageKennungSensibel')(ohne, ST), false);
  assert.equal(fachebene(t, [ohne], 'schluesselpaar'), false);
  assert.equal(fachebene(t, [ohne, mit], 'schluesselpaar'), true);
});

test('[Studio·Langschutz·Empfohlen] neben dem Chip steht nur das Kennzeichen „empfohlen“ (Siegel-Muster), kein Erklärsatz; beide Texte kommen aus dem Textsatz-Modul', () => {
  const s = studio();
  const modul = (sprache) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', `textsatz-${sprache}-studio-modul.json`), 'utf8')).texte;
  for (const id of ['anf', 'aa']) {
    const m = new RegExp(`<p class="as-fach" id="${id}-weg-langschutz" hidden>([\\s\\S]*?)</p>`).exec(s.g.html);
    assert.ok(m, `${id}: Block des Chips im Markup`);
    assert.match(m[1], new RegExp(`id="${id}-weg-einmal"[^>]*aria-describedby="${id}-weg-empfohlen"[^>]*data-t="studio:einmalpasswortWaehlen\\.text"`), `${id}: Chip mit Text aus dem Modul, beschrieben durch das Kennzeichen`);
    assert.match(m[1], new RegExp(`<span class="as-siegel" id="${id}-weg-empfohlen" data-t="studio:empfohlen\\.text">`), `${id}: Kennzeichen im vorhandenen Siegel-Muster`);
    assert.doesNotMatch(m[1], /class="hint"|role="status"/, `${id}: kein Erklärsatz im Block`);
  }
  const erwartet = { de: 'empfohlen', en: 'recommended' };
  for (const sprache of Object.keys(erwartet)) {
    const t = modul(sprache);
    assert.equal(t['studio:empfohlen.text'], erwartet[sprache], `${sprache}: Kennzeichen im Modul`);
    assert.ok(t['studio:einmalpasswortWaehlen.text'], `${sprache}: Chip im Modul`);
    assert.equal(t['studio:fuerSensibleAngabenEmpfehlen.text'], undefined, `${sprache}: der Erklärsatz ist weg`);
    assert.doesNotMatch(Object.values(t).join('\n'), /quantensicher|Quantenrechner|quantum/i, `${sprache}: kein Quanten-Wortlaut`);
  }
  // das Kennzeichen erscheint und verschwindet mit dem Chip (Fachebene)
  const sensibel = sensiblesKatalogfeld(s.x);
  assert.equal(fachebene(s, [sensibel], 'schluesselpaar'), true);
  s.x('anfrageWegEinmalWaehlen')();
  assert.equal(s.el('anf-weg-langschutz').hidden, true);
});

test('[Studio·Langschutz·Rot-Beweis] eine Fassung, die die Kennzeichnung nicht liest, zeigt den Chip nicht', () => {
  const html = ladeGenerator().html;
  const alt = 'const imKatalog = (x) => FELDKATALOG.some((f) => f.kennung === x && f.sensibel === true);';
  assert.ok(html.includes(alt));
  const s = studio({ html: html.replace(alt, 'const imKatalog = (x) => false;') });
  const sensibel = s.x('FELDKATALOG.find((f) => f.sensibel === true)');
  assert.ok(sensibel);
  assert.equal(fachebene(s, [sensibel.kennung], 'schluesselpaar'), false, 'ohne die Kennzeichnung bliebe der Chip aus: die Probe oben trägt');
});
