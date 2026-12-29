'use strict';
/* ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   stand-uebernahme.js — der Stand-Commit eines Release übernimmt Volllauf-Beleg und öffentlichen Probelauf seines Vorgängers
   (26.11.2026; lockert ein Push-Tor, darum gemessen statt behauptet und nur mit `scharf: true` im Block `standCommit` der
   Übernahme-Liste).
   ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Nach Teil 1 eines Release landet ein Commit, der nur die ausgelieferte Fassung F nachträgt: Register, Fingerabdrücke in
   SECURITY.md, Stand-Dokus, Beleg der Bereichsdefinitionen, Release-Notes, Änderungsprotokoll. Bis hierher kostete er einen
   Volllauf und einen neuen öffentlichen Probelauf. Er übernimmt den Beleg des Vorgängers P, wenn ALLE Bedingungen gemessen gelten:
     a · jede Datei im Diff P..S steht in `standCommit.pfade` oder `neuErlaubt` (nicht die allgemeine Übernahme-Liste);
     F · die Fassung kommt aus dem Register (`standCommit.register`): dort kommen nur Zeilen am Ende dazu, alle mit derselben
         Fassung F. Kein neuer Registereintrag, zwei Fassungen → kein Stand-Commit;
     b · jede Datei trägt F an ihrer festen Stelle (`standCommit.regeln`), und nur F:
           ende-text            nur Zeilen hinter der letzten alten Zeile
           ende-text-fassung    dazu beginnt jede neue Zeile mit „| F |“
           ende-json            jede Liste behält ihren alten Anfang, neue Einträge nur am Ende; jede darin genannte Fassung ist F
           einsortiert-json     für Listen, die nach Text sortiert sind (v1070 vor v787): die alte Liste bleibt in Reihenfolge
                                erhalten, jeder eingefügte Eintrag nennt F und keine andere Fassung
           register             wie ende-json, und die neuen Zeilen bestimmen F
           security-tabelle     ein Block direkt unter der Trennzeile der Tabelle „| Fassung | … | SHA-256 |“, je Zeile „| F | …“
           fassungen-erstes     genau ein neues erstes Element der Liste „fassungen“, mit der Fassung F
           changelog            genau ein Abschnitt „## [v1.0.<n>] – …“ für F, direkt vor der bisher obersten Fassungsüberschrift
           neu (neuErlaubt)     eine neue Datei, deren Name die Nummer von F trägt
           oeffentlich-register genau eine neue Zeile am Ende von „staende“, alle alten gleich, Fassung „v1.0.<n>“ = F
           verbraucht-setzen    nur „verbrauchtIn: null“ wird „v1.0.<n>“ von F; kein Eintrag dazu oder weg, kein anderes Feld
           hash-folgt           (Umbau E1, 08.12.2026) nur fest gelistete Paare Testdatei → Stand-Datei (`hashFolgt`): genau eine
                                Zeile anders, darin genau ein sha256-Literal X → Y, X = sha256(Stand-Datei an P), Y = an S
           mindestfassung-folgt (26.12.2026) nur das fest gelistete Paar Mindestfassung → Versionsliste (`mindestfassungFolgt`, mit
                                dem Erzeuger): an P und an S steht genau die Zahl, die er aus der Versionsliste desselben Stands ableitet;
                                sie steigt, liegt unter F, steht schon an P als Fassung in der Versionsliste, und sonst ist die Datei
                                zeichengleich. Bei d darf der Zuschnitt an ihr nicht abweichen (sie bleibt drinnen)
           korpus-json          (26.12.2026) Sammlung je Auslieferung: { definitionen: { schlüssel → { id, definition } }, depots: […], … }.
                                Alles Alte bleibt gleich; neue Depots nur am Ende und nur für F; eine neue Definition steht unter dem
                                Abdruck ihres Inhalts (Erzeuger in `korpusFolgt`), ein neues Depot benutzt sie, kein altes nennt sie.
                                Bei d wie die Mindestfassung: sie bleibt drinnen
     F, zweite Art (Nachtrag öffentlicher Stand, Umbau E1): statt einer neuen Registerzeile genau eine neue Zeile in
         `oeffentlichRegister`. F steht dort als „v1.0.<n>“, steht an P schon im Register (frühere Auslieferung) und noch nicht im
         öffentlichen Register, ihre `quelle` ist Vorfahr von S. Beide Register in einem Commit: kein Stand-Commit. Tag, Tag-Objekt
         und Baum der öffentlichen Seite prüft das Quell-Tag-Gate des Push-Tors vor jeder Übernahme.
     Leser (`leserJePfad`): berührt der Diff eine Stand-Datei mit Lesern, laufen diese Proben mit; eine geänderte Testdatei unter
         hash-folgt läuft selbst mit.
     c · die ausgelieferten Produktdateien (DATEISATZ) sind an P und S dieselben Blobs (seit Umbau E1 immer gemessen); berührt
         der Diff eine Datei, die Erzeuger lesen (`erzeugerLesen`), endet zudem jeder Befehl in `erzeugerPruefen` an S mit 0;
     d · (öffentlicher Probelauf) der Push des Stand-Commits hat einen Übernahme-Beleg der Art stand-commit vom selben P
         geschrieben (also liefen dort die Prüfbefehle und Leser-Proben), a–b gelten, und der Zuschnitt-Baum von S weicht von dem
         von P nur in Pfaden aus a ab. Eine Testdatei unter hash-folgt, die im Zuschnitt abweicht, zählt dabei nur, wenn der
         Push-Beleg sie unter `zuschnittProben` als auf dem öffentlichen Zuschnitt gefahren nennt (Lauf-Seite: Prüfregeln B2);
         sonst kein übernommener Probelauf.
   Verletzt eine davon, bleibt es beim Volllauf bzw. beim eigenen Probelauf wie bisher. Ein übernommener Beleg trägt seine Herkunft.
   Probe und Rot-Beweise je Bedingung liegen bei den internen Proben des Push-Tors.
   ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { ohneGitUmgebung } = require('./ohne-git-umgebung.js');

const zeilenVon = (t) => String(t).split('\n').map((z) => z.trim()).filter(Boolean);
const FASSUNG = /^v[0-9]{3,}$/;

/* Passt der Pfad auf einen Eintrag des Blocks (exakter Pfad oder `<verzeichnis>/*.md`, nicht rekursiv)? */
function passt(pfad, muster) {
  if (!muster.includes('*')) return pfad === muster;
  const m = /^(.+)\/\*\.md$/.exec(muster);
  return !!m && path.posix.dirname(pfad) === m[1] && pfad.endsWith('.md');
}
const inListe = (pfad, liste) => (liste || []).some((m) => passt(pfad, m));
/* a: nur die Stand-Pfade und neuErlaubt. */
const erlaubtFuer = (block) => (d) => inListe(d, block.pfade) || inListe(d, block.neuErlaubt);

function gleich(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
/* Jede Fassungsnummer (ganzer Wert „vNNN…“) irgendwo im Wert. */
function fassungen(x, aus = []) {
  if (typeof x === 'string') { if (FASSUNG.test(x)) aus.push(x); } else if (Array.isArray(x)) x.forEach((y) => fassungen(y, aus));
  else if (x && typeof x === 'object') Object.values(x).forEach((y) => fassungen(y, aus));
  return aus;
}
const nurF = (x, F) => fassungen(x).every((f) => f === F);

/* JSON nur am Ende ergänzt: Objekte mit denselben Schlüsseln, Listen mit unverändertem Anfang; jede neue Nennung einer Fassung ist F. */
function nurAngehaengtWert(alt, neu, F) {
  if (Array.isArray(alt)) {
    if (!Array.isArray(neu) || neu.length < alt.length) return false;
    for (let i = 0; i < alt.length; i++) if (!nurAngehaengtWert(alt[i], neu[i], F)) return false;
    return neu.slice(alt.length).every((x) => nurF(x, F));
  }
  if (alt && typeof alt === 'object') {
    if (!neu || typeof neu !== 'object' || Array.isArray(neu)) return false;
    const ka = Object.keys(alt).sort(); const kn = Object.keys(neu).sort();
    if (!gleich(ka, kn)) return false;
    return ka.every((k) => nurAngehaengtWert(alt[k], neu[k], F));
  }
  return alt === neu;
}

/* JSON einsortiert: wie oben, aber eingefügte Einträge dürfen zwischen den alten stehen; jeder trägt F und nur F. */
function einsortiertWert(alt, neu, F) {
  const nurNeuF = (x) => { const f = fassungen(x); return f.length > 0 && f.every((y) => y === F); };   // trägt F und nur F
  if (Array.isArray(alt)) {
    if (!Array.isArray(neu) || neu.length < alt.length) return false;
    const passtAlt = (x, y) => gleich(x, y) || (!!x && typeof x === 'object' && einsortiertWert(x, y, F));
    let j = 0;
    for (const x of alt) {
      while (j < neu.length && !passtAlt(x, neu[j])) { if (!nurNeuF(neu[j])) return false; j++; }
      if (j === neu.length) return false;
      j++;
    }
    return neu.slice(j).every(nurNeuF);
  }
  if (alt && typeof alt === 'object') {
    if (!neu || typeof neu !== 'object' || Array.isArray(neu)) return false;
    const ka = Object.keys(alt).sort(); const kn = Object.keys(neu).sort();
    if (!gleich(ka, kn)) return false;
    return ka.every((k) => einsortiertWert(alt[k], neu[k], F));
  }
  return alt === neu;
}

/* Text: wo wurde ein Block eingefügt? → { stelle, block } oder null (kein reines Einfügen an einer Stelle). */
function einfuegung(alt, neu) {
  const k = neu.length - alt.length;
  if (k <= 0) return null;
  let p = 0;
  while (p < alt.length && alt[p] === neu[p]) p++;
  for (let i = p; i < alt.length; i++) if (alt[i] !== neu[i + k]) return null;
  return { stelle: p, block: neu.slice(p, p + k) };
}
const zeilen = (t) => String(t).replace(/\n$/, '').split('\n');
const nummer = (F) => F.slice(1);

/* Die Regeln je Datei: (alt, neu, F) → Grund oder null. alt/neu sind Texte. */
const REGELN = {
  'ende-text': (a, n) => { const e = einfuegung(zeilen(a), zeilen(n)); return e && e.stelle === zeilen(a).length ? null : 'nicht nur am Ende angehängt'; },
  'ende-text-fassung': (a, n, F) => {
    const e = einfuegung(zeilen(a), zeilen(n));
    if (!e || e.stelle !== zeilen(a).length) return 'nicht nur am Ende angehängt';
    return e.block.every((z) => z.startsWith('| ' + F + ' |')) ? null : 'eine neue Zeile nennt nicht ' + F;
  },
  'ende-json': (a, n, F) => (nurAngehaengtWert(JSON.parse(a), JSON.parse(n), F) ? null : 'nicht nur am Ende ergänzt, oder eine andere Fassung als ' + F),
  'einsortiert-json': (a, n, F) => (einsortiertWert(JSON.parse(a), JSON.parse(n), F) ? null : 'ein alter Eintrag fehlt oder ist geändert, oder ein eingefügter nennt nicht nur ' + F),
  'security-tabelle': (a, n, F) => {
    const A = zeilen(a); const e = einfuegung(A, zeilen(n));
    if (!e || e.stelle < 2 || !/^\|-+\|-+\|-+\|-+\|$/.test(A[e.stelle - 1]) || !/^\| Fassung \|.*\| SHA-256 \|$/.test(A[e.stelle - 2])) return 'nicht direkt unter dem Kopf der Fingerabdruck-Tabelle eingefügt';
    const zeile = new RegExp('^\\| ' + F + ' \\| [0-9]{4}-[0-9]{2}-[0-9]{2} \\| [a-z0-9-]+ \\| `[0-9a-f]{64}` \\|$');
    return e.block.every((z) => zeile.test(z)) ? null : 'eine eingefügte Zeile ist keine Fingerabdruck-Zeile für ' + F;
  },
  'fassungen-erstes': (a, n, F) => {
    const A = JSON.parse(a); const N = JSON.parse(n);
    if (!gleich(Object.keys(A).sort(), Object.keys(N).sort())) return 'Schlüssel geändert';
    for (const k of Object.keys(A)) if (k !== 'fassungen' && !gleich(A[k], N[k])) return k + ' geändert';
    if (!Array.isArray(N.fassungen) || N.fassungen.length !== A.fassungen.length + 1 || !gleich(N.fassungen.slice(1), A.fassungen)) return 'nicht genau ein neues erstes Element von „fassungen“';
    return N.fassungen[0] && N.fassungen[0].fassung === F && nurF(N.fassungen[0], F) ? null : 'das neue erste Element ist nicht ' + F;
  },
  changelog: (a, n, F) => {
    const A = zeilen(a); const e = einfuegung(A, zeilen(n));
    const kopf = /^## \[v1\.0\.([0-9]+)\] – [0-9]{4}-[0-9]{2}-[0-9]{2}$/;
    if (!e || !/^## \[v1\.0\./.test(A[e.stelle] || '') || A.slice(0, e.stelle).some((z) => /^## \[v/.test(z))) return 'nicht direkt vor der bisher obersten Fassungsüberschrift eingefügt';
    const m = kopf.exec(e.block[0]);
    if (!m || 'v' + m[1] !== F) return 'der neue Abschnitt ist nicht ' + F;
    if (e.block.slice(1).some((z) => /^## /.test(z))) return 'mehr als ein neuer Abschnitt';
    return e.block[e.block.length - 1] === '' ? null : 'der Abschnitt endet nicht mit einer Leerzeile';
  },
  'oeffentlich-register': (a, n, F) => {
    const r = fassungAusOeffentlich(a, n);
    return r.F === F ? null : (r.grund || 'die neue Zeile ist nicht ' + F);
  },
  'verbraucht-setzen': (a, n, F) => {
    const A = JSON.parse(a); const N = JSON.parse(n);
    if (!gleich(Object.keys(A).sort(), Object.keys(N).sort())) return 'Schlüssel geändert';
    for (const k of Object.keys(A)) if (k !== 'eintraege' && !gleich(A[k], N[k])) return k + ' geändert';
    if (!Array.isArray(A.eintraege) || !Array.isArray(N.eintraege) || A.eintraege.length !== N.eintraege.length) return 'ein Eintrag dazu oder weg';
    const soll = 'v1.0.' + nummer(F);
    for (let i = 0; i < A.eintraege.length; i++) {
      const x = A.eintraege[i]; const y = N.eintraege[i];
      if (!x || !y || typeof x !== 'object' || typeof y !== 'object' || !gleich(Object.keys(x).sort(), Object.keys(y).sort())) return 'Eintrag ' + i + ' anders gebaut';
      for (const k of Object.keys(x)) {
        if (gleich(x[k], y[k])) continue;
        if (k !== 'verbrauchtIn') return 'Eintrag ' + i + ': ' + k + ' geändert';
        if (x[k] !== null) return 'Eintrag ' + i + ': verbrauchtIn war schon gesetzt';
        if (y[k] !== soll) return 'Eintrag ' + i + ': verbrauchtIn ist nicht ' + soll;
      }
    }
    return null;
  },
  'hash-folgt': (a, n, F, ctx) => {
    const quelle = ctx && ctx.block && ctx.block.hashFolgt && ctx.block.hashFolgt[ctx.d];
    if (!quelle || !inListe(quelle, ctx.block.pfade)) return 'kein gelistetes Paar Testdatei → Stand-Datei';
    const X = ctx.sha256(ctx.von, quelle); const Y = ctx.sha256(ctx.kopf, quelle);
    if (!X || !Y || X === Y) return 'die Stand-Datei ' + quelle + ' ist unverändert oder nicht lesbar';
    const A = zeilen(a); const N = zeilen(n);
    if (A.length !== N.length) return 'Zeilen dazu oder weg';
    const anders = A.map((z, i) => i).filter((i) => A[i] !== N[i]);
    if (anders.length !== 1) return anders.length + ' Zeilen geändert';
    const alt = A[anders[0]]; const neu = N[anders[0]];
    const literale = (z) => z.match(/[0-9a-f]{64}/g) || [];
    if (literale(alt).filter((h) => h === X).length !== 1 || literale(alt).filter((h) => h === Y).length) return 'das alte Literal ist nicht genau einmal sha256 der Stand-Datei an P';
    return alt.replace(X, Y) === neu ? null : 'die Zeile ändert mehr als das Literal ' + X.slice(0, 8) + ' → ' + Y.slice(0, 8);
  },
  'mindestfassung-folgt': (a, n, F, ctx) => {
    const paar = ctx && ctx.block && ctx.block.mindestfassungFolgt && ctx.block.mindestfassungFolgt[ctx.d];
    if (!paar || !paar.erzeuger || !inListe(paar.versionsliste, ctx.block.pfade)) return 'kein gelistetes Paar Mindestfassung → Versionsliste';
    if (inListe(paar.erzeuger, ctx.block.pfade)) return 'der Erzeuger ist selbst ein Stand-Pfad';   // sonst rechnete der Stand-Commit sich selbst gültig
    const M = require(path.join(__dirname, '..', '..', paar.erzeuger));
    const alt = M.lesen(a); const neu = M.lesen(n);
    const listeAlt = JSON.parse(ctx.text(ctx.von, paar.versionsliste));
    const sollAlt = M.berechnen(listeAlt).fassung; const sollNeu = M.berechnen(JSON.parse(ctx.text(ctx.kopf, paar.versionsliste))).fassung;
    if (alt !== sollAlt) return 'am Vorgänger steht ' + alt + ', abgeleitet ist ' + sollAlt;
    if (neu !== sollNeu) return 'es steht ' + neu + ', abgeleitet ist ' + sollNeu;
    if (neu <= alt) return 'die Zahl steigt nicht (' + alt + ' → ' + neu + ')';
    if (neu >= Number(nummer(F))) return 'die Zahl ' + neu + ' liegt nicht unter ' + F;
    // Der Erzeuger liest die Zahl aus dem Hinweistext. Nennt der eine nie ausgelieferte Fassung, wiese das Gateway Ausgeliefertes ab.
    if (!listeAlt.fassungen.some((f) => f && f.fassung === 'v' + neu)) return 'v' + neu + ' steht am Vorgänger nicht als Fassung in der Versionsliste';
    return M.ersetzen(a, neu) === n ? null : 'die Datei ändert mehr als die Zahl ' + alt + ' → ' + neu;
  },
};

/* Sammlung je Auslieferung. Den Abdruck einer Definition rechnet der gelistete Erzeuger (`korpusFolgt`), nicht dieser Code. */
const zeichenketten = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(zeichenketten) : []);
REGELN['korpus-json'] = (a, n, F, ctx) => {
  const paar = ctx && ctx.block && ctx.block.korpusFolgt && ctx.block.korpusFolgt[ctx.d];
  if (!paar || !paar.erzeuger) return 'kein gelistetes Paar Sammlung → Erzeuger';
  if (inListe(paar.erzeuger, ctx.block.pfade)) return 'der Erzeuger ist selbst ein Stand-Pfad';
  const { schluessel } = require(path.join(__dirname, '..', '..', paar.erzeuger));
  const A = JSON.parse(a); const N = JSON.parse(n);
  if (!gleich(Object.keys(A).sort(), Object.keys(N).sort())) return 'Schlüssel geändert';
  for (const k of Object.keys(A)) if (k !== 'definitionen' && k !== 'depots' && !gleich(A[k], N[k])) return k + ' geändert';
  for (const k of Object.keys(A.definitionen)) if (!Object.hasOwn(N.definitionen, k) || !gleich(A.definitionen[k], N.definitionen[k])) return 'die alte Definition ' + k + ' fehlt oder ist geändert';
  if (!Array.isArray(N.depots) || !gleich(N.depots.slice(0, A.depots.length), A.depots)) return 'ein altes Depot fehlt oder ist geändert';
  const neueDepots = N.depots.slice(A.depots.length);
  if (!neueDepots.length || !neueDepots.every((d) => d && d.stand === F && nurF(d, F))) return 'die neuen Depots nennen nicht nur ' + F;
  const imNeuen = new Set(zeichenketten(neueDepots)); const imAlten = new Set(zeichenketten(A.depots));
  for (const [k, e] of Object.entries(N.definitionen)) {
    if (Object.hasOwn(A.definitionen, k)) continue;
    if (!e || !gleich(Object.keys(e).sort(), ['definition', 'id']) || schluessel(e.id, e.definition) !== k) return 'die neue Definition ' + k + ' steht nicht unter dem Abdruck ihres Inhalts';
    if (!imNeuen.has(k)) return 'die neue Definition ' + k + ' benutzt kein neues Depot';
    if (imAlten.has(k)) return 'ein altes Depot nennt die neue Definition ' + k;
  }
  return null;
};

/* F aus dem Register: nur Zeilen am Ende dazu, alle mit derselben Fassung. → { F } oder { grund }. */
function fassungAusRegister(a, n) {
  const A = JSON.parse(a); const N = JSON.parse(n);
  const neu = Array.isArray(N.zeilen) && Array.isArray(A.zeilen) ? N.zeilen.slice(A.zeilen.length) : [];
  const Fs = [...new Set(neu.map((z) => z && z.fassung))];
  if (!neu.length) return { grund: 'kein neuer Registereintrag' };
  if (Fs.length !== 1 || !FASSUNG.test(Fs[0] || '')) return { grund: 'neue Registerzeilen nennen ' + Fs.length + ' Fassungen (' + Fs.join(', ') + ')' };
  return nurAngehaengtWert(A, N, Fs[0]) ? { F: Fs[0] } : { grund: 'das Register ist nicht nur am Ende ergänzt' };
}

/* F, zweite Art: genau eine neue Zeile am Ende von „staende“, alle alten und alle übrigen Schlüssel gleich, Fassung „v1.0.<n>“.
   → { F, zeile } oder { grund }. */
function fassungAusOeffentlich(a, n) {
  const A = JSON.parse(a); const N = JSON.parse(n);
  if (!gleich(Object.keys(A).sort(), Object.keys(N).sort())) return { grund: 'Schlüssel des öffentlichen Registers geändert' };
  for (const k of Object.keys(A)) if (k !== 'staende' && !gleich(A[k], N[k])) return { grund: k + ' im öffentlichen Register geändert' };
  if (!Array.isArray(A.staende) || !Array.isArray(N.staende) || N.staende.length !== A.staende.length + 1) return { grund: 'nicht genau eine neue Zeile im öffentlichen Register' };
  for (let i = 0; i < A.staende.length; i++) if (!gleich(A.staende[i], N.staende[i])) return { grund: 'eine alte Zeile des öffentlichen Registers ist geändert' };
  const z = N.staende[N.staende.length - 1];
  const m = /^v1\.0\.([0-9]{3,})$/.exec((z && z.fassung) || '');
  if (!m) return { grund: 'die neue Zeile nennt keine Fassung v1.0.<n>' };
  const F = 'v' + m[1];
  if (A.staende.some((x) => x && x.fassung === z.fassung)) return { grund: F + ' steht schon im öffentlichen Register' };
  return { F, zeile: z };
}

/* sha256 der Datei an rev, als Bytes (git show kürzt das letzte Zeilenende). */
function sha256Von(g) {
  let wurzel = null;
  return (rev, d) => {
    try {
      if (wurzel === null) wurzel = g(['rev-parse', '--show-toplevel']);
      return crypto.createHash('sha256').update(execFileSync('git', ['-C', wurzel, 'cat-file', 'blob', rev + ':' + d], { maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], env: ohneGitUmgebung() })).digest('hex');
    } catch (_) { return null; }
  };
}

/* c: dieselben Blobs für jede ausgelieferte Produktdatei an P und S. */
function dateisatzGleich(g, von, kopf, dateisatz) {
  for (const d of dateisatz) {
    let a = ''; let b = '';
    try { a = g(['rev-parse', von + ':' + d]); } catch (_) { a = ''; }   // fehlt sie, ist sie nicht gleich: unten rot
    try { b = g(['rev-parse', kopf + ':' + d]); } catch (_) { b = ''; }
    if (!a || a !== b) return { ok: false, grund: 'ausgelieferte Datei ' + d + ' an ' + von.slice(0, 9) + ' und ' + kopf.slice(0, 9) + ' verschieden' };
  }
  return { ok: true };
}

/* a, F, b und c für den Diff P..S. `ausfuehren(argv)` → Exit-Code im Arbeitsbaum von S (sauber, HEAD = S); ohne `ausfuehren`
   (Probelauf-Tor) laufen die Prüfbefehle nicht, dort verlangt d den Beleg des Pushs. Ohne `block.scharf` immer { ok: false }. */
function standPlan({ g, von, kopf, dateien, block, ausfuehren, dateisatz }) {
  if (!block || block.scharf !== true) return { ok: false, grund: 'Stand-Commit-Weg nicht scharf' };
  const fremd = dateien.filter((d) => !erlaubtFuer(block)(d));
  if (fremd.length) return { ok: false, grund: 'a: nicht unter den Stand-Pfaden: ' + fremd.slice(0, 5).join(', ') };
  const text = (rev, d) => { try { return g(['show', rev + ':' + d]); } catch (_) { return null; } };   // null = gibt es dort nicht
  const regNeu = dateien.includes(block.register);
  const oe = block.oeffentlichRegister;
  const oeNeu = !!oe && dateien.includes(oe);
  if (regNeu && oeNeu) return { ok: false, grund: 'F: neue Zeilen im Register und im öffentlichen Register — zwei Arten in einem Commit' };
  if (!regNeu && !oeNeu) return { ok: false, grund: 'F: kein neuer Registereintrag' };
  let F;
  if (regNeu) {
    try { const r = fassungAusRegister(text(von, block.register), text(kopf, block.register)); if (!r.F) return { ok: false, grund: 'F: ' + r.grund }; F = r.F; } catch (e) { return { ok: false, grund: 'F: Register nicht lesbar' }; }
  } else {
    let r;
    try { r = fassungAusOeffentlich(text(von, oe), text(kopf, oe)); } catch (e) { return { ok: false, grund: 'F: öffentliches Register nicht lesbar' }; }
    if (!r.F) return { ok: false, grund: 'F: ' + r.grund };
    F = r.F;
    let frueher = false;
    try { frueher = (JSON.parse(text(von, block.register)).zeilen || []).some((z) => z && z.fassung === F); } catch (_) { frueher = false; }
    if (!frueher) return { ok: false, grund: 'F: ' + F + ' steht an ' + von.slice(0, 9) + ' nicht im Register (keine frühere Auslieferung)' };
    const q = String((r.zeile && r.zeile.quelle) || '');
    let vorfahr = false;
    if (/^[0-9a-f]{40}$/.test(q)) { try { g(['merge-base', '--is-ancestor', q, kopf]); vorfahr = true; } catch (_) { vorfahr = false; } }
    if (!vorfahr) return { ok: false, grund: 'F: quelle ' + q.slice(0, 9) + ' der neuen Zeile ist kein Vorfahr von ' + kopf.slice(0, 9) };
  }
  const ctx = { block, von, kopf, text, sha256: sha256Von(g) };
  for (const d of dateien) {
    const a = text(von, d); const n = text(kopf, d);
    if (n === null) return { ok: false, grund: 'b: ' + d + ' gelöscht' };
    if (a === null) {
      if (!inListe(d, block.neuErlaubt)) return { ok: false, grund: 'b: ' + d + ' neu angelegt (nur unter neuErlaubt)' };
      if (!path.posix.basename(d).includes('.' + nummer(F) + '.')) return { ok: false, grund: 'b: ' + d + ' trägt nicht die Nummer von ' + F };
      continue;
    }
    if (d === block.register) continue;
    const regel = REGELN[(block.regeln || {})[d]];
    if (!regel) return { ok: false, grund: 'b: ' + d + ' ohne feste Einfügestelle' };
    let grund;
    try { grund = regel(a, n, F, { ...ctx, d }); } catch (e) { grund = 'nicht lesbar'; }
    if (grund) return { ok: false, grund: 'b: ' + d + ': ' + grund };
  }
  // c: der Dateisatz wird immer gemessen (Umbau E1, 08.12.2026: kostet nichts); die Erzeuger-Prüfbefehle nur, wenn ein Erzeuger liest.
  // Ohne Dateisatz wäre c leer und damit grün: ein fehlender oder leerer Dateisatz ist rot (Gegenlesung E1, 08.12.2026).
  if (!Array.isArray(dateisatz) || dateisatz.length === 0) return { ok: false, grund: 'c: kein Dateisatz übergeben' };
  const s = dateisatzGleich(g, von, kopf, dateisatz);
  if (!s.ok) return { ok: false, grund: 'c: ' + s.grund };
  if (dateien.some((d) => inListe(d, block.erzeugerLesen))) {
    for (const argv of ausfuehren ? block.erzeugerPruefen || [] : []) {
      const rc = ausfuehren(argv);
      if (rc !== 0) return { ok: false, grund: 'c: ' + argv.join(' ') + ' endet mit ' + rc };
    }
  }
  const hf = Object.keys(block.hashFolgt || {});
  const leser = dateien.flatMap((d) => ((block.leserJePfad || {})[d] || []));
  return { ok: true, fassung: F, pfade: dateien, proben: [...new Set([...(block.leserProben || []), ...dateien.filter((d) => hf.includes(d)), ...leser])].sort() };
}

/* d über Dateilisten { pfad: '<modus> <blob>' } (12.12.2026): die Zuschnitt-Bäume des Release liegen in einer gelöschten Wegwerf-Ablage, und
   `diff-tree` im Kanon fand sie nicht („bad object“). Die Blob-Kennungen vergleichen Inhalte ohne Objektspeicher. */
function zuschnittListenNurErlaubt(dateienVon, dateienKopf, erlaubt) {
  const namen = [...new Set([...Object.keys(dateienVon), ...Object.keys(dateienKopf)])].filter((n) => dateienVon[n] !== dateienKopf[n]).sort();
  const fremd = namen.filter((n) => !erlaubt(n));
  return fremd.length ? { ok: false, grund: 'd: der Zuschnitt weicht außerhalb der Stand-Pfade ab: ' + fremd.slice(0, 5).join(', ') } : { ok: true, namen };
}
/* Ein Zuschnitt kommt als Baum-Kennung (Text) oder als { baum, dateien } (zuschnittVon der Release-Werkzeuge). */
const zBaum = (z) => (z && typeof z === 'object' ? z.baum : z);

/* d: weicht der Zuschnitt-Baum von S von dem von P nur in erlaubten Pfaden ab? */
function zuschnittNurErlaubt(g, baumVon, baumKopf, erlaubt) {
  const namen = zeilenVon(g(['diff-tree', '--diff-merges=first-parent', '-r', '--name-only', '--no-renames', baumVon, baumKopf]));
  const fremd = namen.filter((n) => !erlaubt(n));
  return fremd.length ? { ok: false, grund: 'd: der Zuschnitt weicht außerhalb der Stand-Pfade ab: ' + fremd.slice(0, 5).join(', ') } : { ok: true, namen };
}

/* d im Ganzen, für das Probelauf-Tor: der nächste Vorfahr P (erster Elternteil, höchstens `abstand`) mit einem Probelauf-Beleg,
   der für P selbst gilt (`belegFuer(P)`, `gilt(beleg, baumP)`); der Push-Beleg von S (`pushBeleg(sha)`) ist eine Übernahme der Art
   stand-commit von P; a, F und b für P..S; der Zuschnitt weicht nur in Stand-Pfaden ab. → { beleg (übernommen), von } | { grund }. */
function probelaufVomVorgaenger({ g, stand, block, dateisatz, belegFuer, gilt, zuschnittBaum, pushBeleg, abstand = 5 }) {
  if (!block || block.scharf !== true) return { grund: 'Stand-Commit-Weg nicht scharf' };
  let c = stand;
  for (let i = 1; i <= abstand; i++) {
    let p = '';
    try { p = g(['rev-parse', '--verify', '-q', c + '^1']); } catch (_) { p = ''; }   // Wurzel: kein Elternteil
    if (!p) break;
    const beleg = belegFuer(p);
    if (beleg) {
      const pb = pushBeleg(stand);
      if (!pb || pb.hook !== 'uebernahme' || pb.art !== 'stand-commit' || pb.vonCommit !== p) return { grund: 'd: kein Push-Beleg des Stand-Commits (Übernahme, Art stand-commit, von ' + p.slice(0, 9) + ')' };
      const zP = zuschnittBaum(p); const baumP = zBaum(zP);
      if (!baumP || !gilt(beleg, baumP)) return { grund: 'der Beleg des Vorfahren ' + p.slice(0, 9) + ' gilt nicht für dessen Zuschnitt' };
      const dateien = zeilenVon(g(['diff', '--name-only', '--no-renames', p, stand]));
      const plan = standPlan({ g, von: p, kopf: stand, dateien, block, ausfuehren: null, dateisatz });
      if (!plan.ok) return { grund: plan.grund };
      const zS = zuschnittBaum(stand); const baumS = zBaum(zS);
      if (!baumS) return { grund: 'der Zuschnitt aus ' + stand.slice(0, 9) + ' ließ sich nicht berechnen' };
      const d = zP && zP.dateien && zS && zS.dateien ? zuschnittListenNurErlaubt(zP.dateien, zS.dateien, erlaubtFuer(block))
        : zuschnittNurErlaubt(g, baumP, baumS, erlaubtFuer(block));
      if (!d.ok) return { grund: d.grund };
      const drinnen = d.namen.filter((n) => [block.mindestfassungFolgt, block.korpusFolgt].some((l) => Object.hasOwn(l || {}, n)));
      if (drinnen.length) return { grund: 'd: der Zuschnitt weicht in einer Datei ab, die drinnen bleibt: ' + drinnen.join(', ') };
      const geprueft = Array.isArray(pb.zuschnittProben) ? pb.zuschnittProben : [];
      const offen = d.namen.filter((n) => Object.keys(block.hashFolgt || {}).includes(n) && !geprueft.includes(n));
      if (offen.length) return { grund: 'd: geänderte Probe im Zuschnitt, nicht auf dem öffentlichen Zuschnitt gefahren: ' + offen.join(', ') };
      return { beleg: belegUebernehmen(beleg, { baumKopf: baumS, vonStand: p, vonBaum: baumP }), von: p };
    }
    c = p;
  }
  return { grund: 'kein Vorfahr mit Probelauf-Beleg in ' + abstand + ' Commits' };
}

/* Der übernommene Probelauf-Beleg: derselbe Lauf, gültig für den Zuschnitt-Baum von S, mit Herkunft. */
function belegUebernehmen(beleg, { baumKopf, vonStand, vonBaum }) {
  const ran = beleg.air && beleg.air.stand;   // fuhr der Lauf auf einem anderen Commit mit demselben Git-Baum, steht der dabei
  return { ...beleg, baum: baumKopf, uebernommenVon: { stand: vonStand, baum: vonBaum, ...(ran && ran !== vonStand ? { lauf: ran } : {}) } };
}

module.exports = { passt, inListe, erlaubtFuer, fassungen, nurAngehaengtWert, einfuegung, einsortiertWert, REGELN, fassungAusRegister, fassungAusOeffentlich, sha256Von, dateisatzGleich, standPlan, zuschnittNurErlaubt, zuschnittListenNurErlaubt, probelaufVomVorgaenger, belegUebernehmen };
