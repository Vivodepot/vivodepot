'use strict';
/* ════════════════════════════════════════════════════════════════════════
   e2e-workflow-browser.js — welche Browser die E2E-Konfiguration startet und welche der öffentliche Job installiert (17.10.2026)
   ────────────────────────────────────────────────────────────────────────
   Von v928 bis v931 war der Job e2e-reisen öffentlich rot: er installierte nur chromium, drei Specs starten WebKit selbst
   (`webkit.launch(`). Lokal lief derselbe Baum grün, weil WebKit hier im Playwright-Cache liegt. Darum liest nicht nur die
   Probe (tests/e2e-workflow-browser.test.js) diese Erhebung, sondern auch der öffentliche Lauf (tools/oeffentlicher-lauf-beleg.js):
   ein Beleg, der Browser nutzt, die die CI nicht installiert, sagt über die CI nichts.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const JOB = 'e2e-reisen';
const WORKFLOW = path.join('.github', 'workflows', 'e2e.yml');

/* Rein: die Browser, die eine Spec selbst startet (`chromium.launch(`, `firefox.launch(`, `webkit.launch(`). */
function selbstGestartet(text) {
  return [...new Set([...String(text).matchAll(/\b(chromium|firefox|webkit)\.launch(?:PersistentContext)?\(/g)].map((m) => m[1]))];
}

/* Rein: die Browser der Installationszeile im Job `job` eines Workflows (Text); null, wenn der Job fehlt. */
function installiert(workflow, job = JOB) {
  const i = workflow.indexOf('\n  ' + job + ':');
  if (i < 0) return null;
  const rest = workflow.slice(i + 1);
  const ende = rest.slice(1).search(/\n  [a-z0-9-]+:\n/);
  const block = ende < 0 ? rest : rest.slice(0, ende + 1);
  const zeile = (block.match(/npx playwright install[^\n]*/) || [])[0];
  if (!zeile) return [];
  return zeile.replace(/npx playwright install/, '').split(/\s+/).filter((w) => w && !w.startsWith('-'));
}

/* Rein: der Runner des Jobs (`runs-on:`), oder null. */
function runner(workflow, job = JOB) {
  const i = workflow.indexOf('\n  ' + job + ':');
  if (i < 0) return null;
  const m = workflow.slice(i).match(/\n    runs-on:\s*([^\n#]+)/);
  return m ? m[1].trim() : null;
}

/* DIE UMGEBUNG BLEIBT (12.12.2026): playwright.config.js beginnt beim Laden den Browser-Lauf und schreibt dabei in die Umgebung des
   ladenden Prozesses, darunter VD_PBKDF2_ECHT=1 und ein eigenes Laufverzeichnis. Der öffentliche Lauf las die Konfiguration im eigenen
   Prozess vor `npm test`; die Unit-Proben erbten den Schalter, und die PBKDF2-Absenkung der Proben (tests/lib/pbkdf2-testabsenkung.js)
   blieb dort aus. Darum wertet ein Kindprozess die Konfiguration aus und gibt nur die gelesenen Felder zurück; sein Temp-Verzeichnis
   (darin, was die Konfiguration anlegt) wird danach geräumt. Dieser Prozess lädt die Konfiguration nie selbst; er ist Teil eines
   Release-Wegs und lädt keinen Test-Helfer. Probe: tests/e2e-workflow-browser.test.js [E2E-Workflow·Browser·Umgebung]. */
const KONFIG_AUSZUG = [
  'const k = require(process.argv[1]);',
  'const use = (u) => ({ browserName: (u || {}).browserName, defaultBrowserType: (u || {}).defaultBrowserType });',
  'process.stdout.write(JSON.stringify({ testDir: k.testDir, use: use(k.use),',
  '  projects: Array.isArray(k.projects) ? k.projects.map((p) => ({ use: use(p && p.use) })) : undefined }));',
].join('\n');
function konfigLesen(konfigPfad) {
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-konfig-lesen-'));
  try {
    // `--list`: der Kindprozess liest nur und startet keinen Browser; die Platz-Sperre der Konfiguration (tools/lib/e2e-platz-sperre.js)
    // lässt genau das ohne Suite-Platz durch, wie `playwright test --list`.
    const r = spawnSync(process.execPath, ['-e', KONFIG_AUSZUG, konfigPfad, '--list'], {
      cwd: path.dirname(konfigPfad), encoding: 'utf8', env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp },
    });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error('playwright.config.js nicht lesbar (Exit ' + r.status + '): ' + String(r.stderr || '').trim().slice(-400));
    return JSON.parse(r.stdout);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/* Die Browser, die die Standardkonfiguration im Repo `repo` braucht: aus ihren Projekten und aus den Specs, die einen
   Browser selbst starten. Liest playwright.config.js frisch in einem Kindprozess (konfigLesen), damit ein fremder Klon nicht den eigenen sieht. */
function noetigeBrowser(repo) {
  const konfig = konfigLesen(path.join(repo, 'playwright.config.js'));
  const ausProjekten = (konfig.projects || [{ use: konfig.use || {} }]).map((p) => (p.use || {}).browserName || (p.use || {}).defaultBrowserType || 'chromium');
  const dir = path.resolve(repo, konfig.testDir || 'tests/e2e');
  const specs = fs.readdirSync(dir, { recursive: true }).filter((d) => /\.spec\.js$/.test(d));
  const ausSpecs = specs.flatMap((d) => selbstGestartet(fs.readFileSync(path.join(dir, d), 'utf8')));
  return { browser: [...new Set([...ausProjekten, ...ausSpecs])].sort(), specs: specs.length, ausSpecs: [...new Set(ausSpecs)].sort() };
}

/* Was die Konfiguration braucht und der Job nicht installiert. `fehlend: null` heißt: der Job steht nicht im Workflow. */
function abgleich(repo) {
  const wf = fs.readFileSync(path.join(repo, WORKFLOW), 'utf8');
  const da = installiert(wf);
  const n = noetigeBrowser(repo);
  return { ...n, installiert: da, runner: runner(wf), fehlend: da ? n.browser.filter((b) => !da.includes(b)) : null };
}

module.exports = { JOB, WORKFLOW, selbstGestartet, installiert, runner, konfigLesen, noetigeBrowser, abgleich };
