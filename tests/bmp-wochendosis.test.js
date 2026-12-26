'use strict';
/* Probe — der Import eines Medikationsplans (BMP 2.8, Anlage 3) lässt nichts weg, was die Einnahme bestimmt.
   Der Plan ist erfunden, keine Beispieldatei.
     • Wochentag, Einheit, Darreichungsform und Zwischenüberschrift stehen in der Dosis: im Eintrag, in der lesbaren Ausgabe
       (PDF, QR, Notfallkarte) und im IPS. Die Stärke steht auch neben einem Handelsnamen.
     • Jedes Attribut an Medikament, Wirkstoff, Zwischenüberschrift, Rezeptur und Freitextzeile, einzeln gesetzt, steht im Ergebnis oder
       in der Vorschau. Was der Import nicht aufnimmt, nennt die Vorschau wörtlich, auch Allergien und Unbekanntes.
     • Steht dasselbe Mittel mehrmals im Plan, mit anderem Tag, anderer Überschrift, Stärke oder PZN, bleibt jede Zeile ein Eintrag, in jeder
       Reihenfolge und auch beim zweiten Import.
     • Ein früher unvollständig eingelesener Eintrag wird beim nächsten Import desselben Plans berichtigt, die Vorschau nennt die
       bisherige Dosis. Ein von der Person geänderter Eintrag bleibt. */
/* Rot-Beweis: am Kern vor der Berichtigung ist jede Probe dieser Datei rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PLAN = 'medikationsplan';
const kopf = (inhalt) => '<MP v="028" U="00112233445566778899AABBCCDDEE02"><A n="Praxis Beispielweg"/>' + inhalt + '</MP>';
const plan = (voll) => kopf('<S' + (voll ? ' t="Nur im Winter"' : '') + '>'
  + '<M p="7654321" a="Wochenmittel" m="1"' + (voll ? ' wo="3" dud="Hub" fd="Spray"' : '') + ' r="Beispielgrund"><W w="Wochenstoff" s="5 mg"/></M></S>'
  + '<S><M a="Tagesmittel" m="1" v="1"/><M a="Bedarfsmittel" t="bei Bedarf, höchstens 2 am Tag"/></S>');

async function depot() {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  return V;
}
const lesen = (V, xml) => { const r = V.scanRead(PLAN, xml); assert.equal(r.ok, true, JSON.stringify(r)); return r.plan; };
const chips = (V) => V.getData().sektoren.health.medicationOngoing;
// Eine Zeile der Vorschau; ohne `p` für den Eintrag allein.
const zeile = (V, e, p) => V.scanPreviewLines(PLAN, p || { entries: [e] })[p ? p.entries.indexOf(e) : 0];
const vorschau = (V, p) => p.entries.map((e) => zeile(V, e)).concat(V.scanNotImported(PLAN, p)).join('\n');
// Die Tabellen kommen aus dem Textsatz-Modul; die Probe setzt eigene Wörter, damit sie nicht an einer Modulfassung hängt.
function mitTabellen(V) {
  const saetze = V._TEXTSATZ_MODUL_REGISTRY.de;
  for (const satz of Object.values(saetze)) {
    satz['strings:bmpEinheiten.text'] = '5=Hübe|6=Tröpfchen';
    satz['strings:bmpEinheitUnbekannt.text'] = 'Einheit fehlt (Code {code})';
    satz['strings:bmpAngabeUnbekannt.text'] = 'Angabe fehlt ({code})';
    satz['strings:bmpAbschnitte.text'] = '411=Bei Bedarf nehmen|419=Hinweise';
  }
}

test('[Einnahme] Wochentag, Einheit, Form, Überschrift und Stärke stehen im Eintrag, in der lesbaren Ausgabe und im IPS', async () => {
  const V = await depot();
  V.scanApply(PLAN, lesen(V, plan(true)));
  const dosis = 'Nur im Winter: Mittwoch 1-0-0-0 Hub, Spray';
  assert.deepEqual(chips(V).map((c) => c.dosis), [dosis, '1-0-1-0', 'bei Bedarf, höchstens 2 am Tag']);
  assert.ok(chips(V)[0].text.includes(dosis));
  assert.ok(V.feldWertText(V.feldDefFuer('health', 'medicationOngoing'), chips(V), {}).includes('Wochenmittel 5 mg · ' + dosis));
  const ips = V.fhirIpsBundle(new Date('2026-12-23T10:00:00Z'), { sensibel: true });
  const dosen = ips.entry.map((e) => e.resource).filter((r) => r.resourceType === 'MedicationStatement').map((r) => r.dosage[0].text);
  assert.ok(dosen.includes(dosis), JSON.stringify(dosen));
  assert.ok(!dosen.includes('1-0-0-0'), 'nie als tägliche Dosis');
});

test('[Einnahme·Tabellen] ein Code für Einheit und Überschrift steht als Wort in der Dosis, ohne Wort steht der Code darin', async () => {
  const xml = kopf('<S c="411"><M a="Mittel A" m="10" du="6"/></S>');
  const V = await depot();
  mitTabellen(V);
  const p = lesen(V, xml);
  assert.equal(p.entries[0].fields.dosis, 'Bei Bedarf nehmen: 10-0-0-0 Tröpfchen');
  assert.equal(V.scanNotImported(PLAN, p), '');
  assert.equal(lesen(V, kopf('<S c="499"><M a="Mittel A" m="10" du="ß"/></S>')).entries[0].fields.dosis, 'Angabe fehlt (c=499): 10-0-0-0 Einheit fehlt (Code ß)');
  assert.equal(lesen(V, kopf('<S><M a="Mittel A" m="1" wo="8"/></S>')).entries[0].fields.dosis, 'Angabe fehlt (wo=8) 1-0-0-0');
});

test('[Einnahme·Tage] 1 bis 7 sind Montag bis Sonntag; ein anderer Wert steht wörtlich in der Dosis und wird nie zur täglichen', async () => {
  const V = await depot();
  for (const satz of Object.values(V._TEXTSATZ_MODUL_REGISTRY.de)) satz['strings:bmpAngabeUnbekannt.text'] = '';
  const mit = (wo) => lesen(V, kopf('<S><M a="Wochenmittel" m="1" wo="' + wo + '"/></S>'));
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((n) => mit(n).entries[0].fields.dosis.split(' ')[0]),
    ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']);
  for (const wo of ['0', '8', 'x', '12', '']) {
    assert.equal(mit(wo).entries[0].fields.dosis, 'wo=' + wo + ' 1-0-0-0');
  }
});

test('[Einnahme·Attribute] jedes Attribut, einzeln gesetzt, steht im Ergebnis oder in der Vorschau', async () => {
  const V = await depot();
  for (const satz of Object.values(V._TEXTSATZ_MODUL_REGISTRY.de)) satz['strings:bmpEinheiten.text'] = satz['strings:bmpAbschnitte.text'] = satz['strings:bmpEinheitUnbekannt.text'] = satz['strings:bmpAngabeUnbekannt.text'] = '';
  const M = (at, kind) => '<S><M a="Mittel A" ' + at + '>' + (kind || '') + '</M></S>';
  const w = 'Zeichen Q';   // erfundener Wert, kommt sonst nirgends vor
  const faelle = [
    ['M.p', M('p="1234567"'), '01234567'], ['M.p falsch', M('p="' + w + '"'), w], ['M.a', '<S><M a="' + w + '" m="1"/></S>', w],
    ['M.f', M('f="ZZQ"'), 'ZZQ'], ['M.m', M('m="7"'), '7-0-0-0'], ['M.d', M('d="7"'), '0-7-0-0'], ['M.v', M('v="7"'), '0-0-7-0'], ['M.h', M('h="7"'), '0-0-0-7'],
    ['M.wo', M('m="1" wo="2"'), 'Dienstag'], ['M.du', M('m="1" du="9"'), 'du=9'], ['M.t und m', M('t="abends" m="7"'), 'm=7'],
    ...['fd', 't', 'dud', 'i', 'r', 'x', 'neu'].map((n) => ['M.' + n, M(n + '="' + w + '"'), w]),
    ['W.w', M('m="1"', '<W w="' + w + '"/>'), w], ['W.s', M('m="1"', '<W w="Stoff" s="' + w + '"/>'), w], ['W.neu', M('m="1"', '<W w="Stoff" neu="' + w + '"/>'), w],
    ['S.t', '<S t="' + w + '"><M a="Mittel A" m="1"/></S>', w], ['S.c', '<S c="411"><M a="Mittel A" m="1"/></S>', 'c=411'], ['S.neu', '<S neu="' + w + '"><M a="Mittel A" m="1"/></S>', w],
    ['S.t leer', '<S t="' + w + '"/>' + M('m="1"'), w],
    ['M ohne Namen', '<S><M f="' + w + '"/><M a="Mittel A" m="1"/></S>', w],
    ['X.t', '<S><X t="' + w + '"/><M a="Mittel A" m="1"/></S>', w], ['R.t', '<S><R t="' + w + '"/></S>', w], ['R.x', '<S><R t="Rezeptur" x="' + w + '"/></S>', w],
    ...['ai', 'w', 'h', 'c', 'x', 'neu'].map((n) => ['O.' + n, '<O ' + n + '="' + w + '"/>' + M('m="1"'), w]),
    ['O.p', '<O p="1"/>' + M('m="1"'), 'p=1|schwanger'], ['O.b', '<O b="1"/>' + M('m="1"'), 'b=1|stillend'],
    ['Element in M', M('m="1"', '<Q z="' + w + '"/>'), w], ['Element in MP', '<Q z="' + w + '"/>' + M('m="1"'), w],
  ];
  for (const [name, xml, soll] of faelle) {
    const p = lesen(V, kopf(xml));
    const alles = JSON.stringify(p.entries.map(({ earlier, ...e }) => e)) + '\n' + vorschau(V, p);
    assert.ok(soll.split('|').some((t) => alles.includes(t)), name + ' fällt weg: ' + alles);
  }
});

test('[Einnahme·Allergien] Allergien stehen in der Vorschau als nicht importiert, auch von der zweiten Seite', async () => {
  const V = await depot();
  const p = lesen(V, kopf('<O ai="Musterpollen,Beispielnuss"/><S><M a="Mittel A" m="1"/></S>'));
  assert.match(V.scanNotImported(PLAN, p), /Musterpollen, Beispielnuss/);
  const seite = (a, ai) => lesen(V, '<MP v="028" U="C" a="' + a + '" z="2"><O ai="' + ai + '"/><S><M a="Mittel ' + a + '" m="1"/></S></MP>');
  const beide = V.scanJoin(PLAN, [seite(2, 'Beispielnuss'), seite(1, 'Musterpollen')]);
  assert.match(V.scanNotImported(PLAN, beide.plan), /Musterpollen, Beispielnuss/);
});

test('[Einnahme·Altbestand] der nächste Import desselben Plans berichtigt den unvollständigen Eintrag, die Vorschau nennt die bisherige Dosis', async () => {
  const V = await depot();
  V.scanApply(PLAN, lesen(V, plan(false)));   // so kam der Plan vor der Berichtigung ins Depot, dazu ohne die Stärke
  V.sektorFeldSetzen('health', 'medicationOngoing', chips(V).map((c) => { const { strength, ...rest } = c; return rest; }));
  const id = chips(V)[0].id;
  const neu = lesen(V, plan(true));
  assert.match(zeile(V, neu.entries[0]), /Mittwoch 1-0-0-0.*: 1-0-0-0\)$/);
  assert.deepEqual({ ...V.scanApply(PLAN, neu) }, { added: 1, present: 2 });
  assert.equal(chips(V).length, 3, 'kein zweiter Eintrag');
  assert.match(chips(V)[0].dosis, /Mittwoch 1-0-0-0 Hub/);
  assert.equal(chips(V)[0].strength, '5 mg');
  assert.equal(chips(V)[0].id, id, 'derselbe Eintrag');
  assert.equal(chips(V)[0].pzn, '07654321');
  assert.doesNotMatch(zeile(V, neu.entries[0]), /\)$/);
  assert.deepEqual({ ...V.scanApply(PLAN, neu) }, { added: 0, present: 3 });
});

test('[Einnahme·Zwischenstand] auch ein Eintrag nur mit Wochentag oder ohne die Wörter der Tabellen wird berichtigt, nichts steht doppelt', async () => {
  const xml = kopf('<S c="411"><M a="Mittel A" m="10" wo="1" du="6"/></S>');
  for (const frueher of ['10-0-0-0', 'Montag 10-0-0-0']) {
    const V = await depot();
    V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Mittel A · ' + frueher, name: 'Mittel A', dosis: frueher, unit: '6' }]);
    mitTabellen(V);
    const p = lesen(V, xml);
    assert.ok(zeile(V, p.entries[0]).endsWith(': ' + frueher + ')'));
    V.scanApply(PLAN, p);
    assert.deepEqual(chips(V).map((c) => c.dosis), ['Bei Bedarf nehmen: Montag 10-0-0-0 Tröpfchen']);
  }
  const V = await depot();
  for (const satz of Object.values(V._TEXTSATZ_MODUL_REGISTRY.de)) satz['strings:bmpEinheiten.text'] = satz['strings:bmpAbschnitte.text'] = satz['strings:bmpEinheitUnbekannt.text'] = satz['strings:bmpAngabeUnbekannt.text'] = '';
  V.scanApply(PLAN, lesen(V, kopf('<S c="411"><M a="Mittel A" m="10" wo="1" du="6" fd="Spray"/></S>')));
  assert.equal(chips(V)[0].dosis, 'c=411: Montag 10-0-0-0 du=6, Spray');
  mitTabellen(V);
  V.scanApply(PLAN, lesen(V, kopf('<S c="411"><M a="Mittel A" m="10" wo="1" du="6" fd="Spray"/></S>')));
  assert.deepEqual(chips(V).map((c) => c.dosis), ['Bei Bedarf nehmen: Montag 10-0-0-0 Tröpfchen, Spray']);
});

test('[Einnahme·Mehrfach] dasselbe Mittel mehrmals im Plan: jede Zeile bleibt ein Eintrag, in beiden Reihenfolgen und beim dritten Import, Mehrdeutiges bleibt', async () => {
  const m = (at, kind) => '<M a="Mittel A" ' + at + '>' + (kind || '') + '</M>', S = (zeilen, at) => '<S' + (at || '') + '>' + zeilen + '</S>';
  const paare = {
    'täglich und mittwochs': [S(m('m="1"')), S(m('m="1" wo="3"'))],
    'mittwochs und samstags': [S(m('m="1" wo="3"')), S(m('m="1" wo="6"'))],
    'Dauer und Bedarf': [S(m('m="1"')), S(m('m="1"'), ' t="Bei Bedarf"')],
    'zwei Stärken': [S(m('m="1"', '<W w="Stoff" s="50 mg"/>')), S(m('m="1"', '<W w="Stoff" s="25 mg"/>'))],
    'zwei PZN': [S(m('m="1" p="1234567"')), S(m('m="1" p="7654321"'))],
    'dieselbe Zeile doppelt': [S(m('m="1"')), S(m('m="1"'))],
    'zwei Formen': [S(m('m="1" f="TAB"')), S(m('m="1" f="KAP"'))],
  };
  const kern = (c) => [c.dosis, c.strength || '', c.pzn || '', c.doseForm || ''].join('|');
  for (const [name, [a, b]] of Object.entries(paare)) for (const folge of [[a, b], [b, a]]) {
    const V = await depot(), p = lesen(V, kopf(folge.join('')));
    const zeilen = p.entries.map((e) => zeile(V, e, p));
    assert.notEqual(zeilen[0], zeilen[1], name);
    assert.deepEqual({ ...V.scanApply(PLAN, p) }, { added: 2, present: 0 }, name);
    const erst = chips(V).map(kern);
    assert.equal(erst.length, 2, name + ': ' + erst);
    assert.equal(new Set(erst).size, name === 'dieselbe Zeile doppelt' ? 1 : 2, name + ': ' + erst);
    assert.equal(new Set(chips(V).map((c) => c.text)).size, 2, name + ': zwei Texte');
    assert.deepEqual({ ...V.scanApply(PLAN, p) }, { added: 0, present: 2 }, name + ', zweiter Import');
    assert.deepEqual(chips(V).map(kern), erst, name + ', zweiter Import');
    // Dreimal importiert ändert nichts; ein alter Eintrag, den mehrere Zeilen meinen könnten, bleibt stehen und wird genannt.
    V.scanApply(PLAN, p);
    assert.deepEqual(chips(V).map(kern), erst, name + ', dritter Import');
    const W = await depot(), alt = { text: 'Mittel A · 1-0-0-0', name: 'Mittel A', dosis: '1-0-0-0' };
    W.sektorFeldSetzen('health', 'medicationOngoing', [alt]);
    const q = lesen(W, kopf(folge.join(''))), eindeutig = p.entries.some((e) => e.text === alt.text) && !/^zwei/.test(name);
    const genannt = q.entries.filter((e) => /: Mittel A · 1-0-0-0\)$/.test(zeile(W, e, q))).length;
    assert.equal(genannt, eindeutig ? 0 : 2, name + ': alter Eintrag in der Vorschau');
    for (let i = 0; i < 3; i++) W.scanApply(PLAN, q);
    const soll = eindeutig ? erst : erst.concat('1-0-0-0|||');
    assert.deepEqual(chips(W).map(kern).sort(), soll.slice().sort(), name + ', Altbestand, dreimal');
  }
});

test('[Einnahme·Neue Stärke] ein neuer Plan mit anderer Stärke kommt neben den alten Eintrag, einmal', async () => {
  const V = await depot();
  const mit = (s) => lesen(V, kopf('<S><M a="Mittel A" m="1"><W w="Stoff" s="' + s + '"/></M></S>'));
  V.scanApply(PLAN, mit('25 mg'));
  for (let i = 0; i < 2; i++) V.scanApply(PLAN, mit('50 mg'));
  assert.deepEqual(chips(V).map((c) => c.strength), ['25 mg', '50 mg']);
  assert.notEqual(chips(V)[0].text, chips(V)[1].text);
});

test('[Einnahme·Eigenes] ein von der Person geänderter Eintrag bleibt, der richtige kommt daneben', async () => {
  const V = await depot();
  V.scanApply(PLAN, lesen(V, plan(false)));
  V.sektorFeldSetzen('health', 'medicationOngoing', chips(V).map((c, i) => (i ? c : { ...c, dosis: '2-0-0-0' })));
  V.scanApply(PLAN, lesen(V, plan(true)));
  const dosen = chips(V).filter((c) => c.name === 'Wochenmittel').map((c) => c.dosis);
  assert.equal(dosen.length, 2);
  assert.equal(dosen[0], '2-0-0-0');
  assert.match(dosen[1], /Mittwoch/);
});

test('[Einnahme·Ohne Dosis] Mittel ohne Dosis und Rezepturen unter einer Überschrift: der nächste Import berichtigt den Eintrag, Mehrdeutiges bleibt und steht in der Vorschau', async () => {
  const fall = async (xml, frueher) => {
    const V = await depot();
    mitTabellen(V);
    V.sektorFeldSetzen('health', 'medicationOngoing', frueher);   // so schrieb es der Import, als die Überschrift noch fehlte
    const p = lesen(V, kopf(xml));
    return { V, p, zeilen: p.entries.map((e) => zeile(V, e, p)), erst: { ...V.scanApply(PLAN, p) }, zweit: { ...V.scanApply(PLAN, p) } };
  };
  const alt = (text) => ({ text, name: text });
  for (const [xml, name, soll] of [
    ['<S c="411"><M a="Mittel A"/></S>', 'Mittel A', 'Bei Bedarf nehmen'], ['<S t="Vor dem Sport"><M a="Mittel A"/></S>', 'Mittel A', 'Vor dem Sport'],
    ['<S c="411"><R t="Salbe nach Rezept"/></S>', 'Salbe nach Rezept', 'Bei Bedarf nehmen'], ['<S t="Abends"><R t="Salbe nach Rezept"/></S>', 'Salbe nach Rezept', 'Abends'],
    ['<S><M a="Mittel A" fd="Spray"/></S>', 'Mittel A', 'Spray'],
  ]) {
    const { V, zeilen, erst, zweit } = await fall(xml, [alt(name)]);
    assert.deepEqual(chips(V).map((c) => [c.name, c.dosis]), [[name, soll]], xml);
    assert.ok(zeilen[0].endsWith(': ' + name + ')'), 'die Vorschau nennt den bisherigen Eintrag: ' + zeilen[0]);
    assert.deepEqual([erst, zweit], [{ added: 1, present: 0 }, { added: 0, present: 1 }], xml);
  }
  // Zwei Zeilen meinen denselben alten Eintrag: er bleibt stehen, beide Zeilen kommen dazu, die Vorschau nennt ihn.
  for (const zeile of ['<M a="Mittel A"/>', '<R t="Mittel A"/>']) {
    const { V, zeilen, erst, zweit } = await fall('<S c="411">' + zeile + '</S><S t="Vor dem Sport">' + zeile + '</S>', [alt('Mittel A')]);
    assert.deepEqual(chips(V).map((c) => c.dosis || ''), ['', 'Bei Bedarf nehmen', 'Vor dem Sport'], zeile);
    assert.ok(zeilen.every((z) => z.endsWith(': Mittel A)')), String(zeilen));
    assert.deepEqual([erst, zweit], [{ added: 2, present: 0 }, { added: 0, present: 2 }], zeile);
  }
  // Mit eigener Angabe ist es nicht mehr der Eintrag des früheren Imports: Er bleibt, wie er ist.
  const { V } = await fall('<S c="411"><M a="Mittel A"/></S>', [{ ...alt('Mittel A'), instruction: 'nach dem Essen' }]);
  assert.deepEqual(chips(V).map((c) => [c.dosis || '', c.instruction || '']), [['', 'nach dem Essen'], ['Bei Bedarf nehmen', '']]);
});
