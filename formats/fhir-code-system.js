/* A code system of FHIR that the person loads (U2-ADR-468): from the file itself or from a FHIR package. The settings of the format module say which
   one it is (address, accepted versions, the codes in use); this file knows none by name. It only reads: unpacking, checksum and storing stay in
   the kernel. Each refusal has its own reason. Probe: tests/kdl-selbst-laden.test.js. Rules for these files: tools/lib/format-code.js.

   Standard: HL7 FHIR R4 (4.0.1), CodeSystem */
function format_fhir_code_system(kernel) {
  'use strict';
  const DEEPEST = 12, LONGEST = 300;
  const list = (value) => (Array.isArray(value) ? value : []);
  const isObject = (value) => !!value && typeof value === 'object';
  const isWanted = (found, source) => !!source.system && isObject(found) && found.resourceType === 'CodeSystem' && found.url === source.system;

  /* request: { text, source }. Result: { ok: true, version, displays: { <name>: text }, copyright } or { ok: false, reason }. */
  function readTerms(request) {
    const source = request.source, no = (reason) => ({ ok: false, reason });
    const found = kernel.parseJson(request.text);
    if (found === null) return no('not-json');
    if (!isObject(found) || found.resourceType !== 'CodeSystem') return no('no-code-system');
    if (!isWanted(found, source)) return no('other-address');
    const version = typeof found.version === 'string' ? found.version.trim() : '';
    if (!version) return no('no-version');
    if (!source.fassungen.includes(version)) return no('version-not-accepted');
    if (!Array.isArray(found.concept)) return no('no-terms');
    const displays = {}, nameOf = new Map(Object.entries(source.codes).map(([name, code]) => [code, name]));
    let tooDeep = false;
    const walk = (concepts, depth) => {
      if (depth > DEEPEST) { tooDeep = true; return; }
      for (const c of concepts) {
        if (!isObject(c)) continue;
        const name = nameOf.get(c.code);
        if (name && !Object.hasOwn(displays, name)) displays[name] = typeof c.display === 'string' ? c.display.trim() : '';
        if (Array.isArray(c.concept)) walk(c.concept, depth + 1);
      }
    };
    walk(found.concept, 1);
    if (tooDeep) return no('too-deep');
    for (const name of Object.keys(source.codes)) {
      if (!Object.hasOwn(displays, name)) return no('code-missing');
      if (!displays[name] || displays[name].length > LONGEST) return no('text-missing');
    }
    /* For the record of origin: the copyright of the file, otherwise its publisher. */
    const copyright = [found.copyright, found.publisher].find((t) => typeof t === 'string' && t.trim());
    return { ok: true, version, displays, copyright: copyright ? copyright.trim().slice(0, LONGEST) : '' };
  }

  /* request: { names, read, source }; `read(name)` gives the text of a file of the archive. First by the index of the package, then every file in
     package/: the name of the file changes with the version. Result: { file, package } or null; package is name#version. */
  function findInPackage(request) {
    const json = (name) => (request.names.includes(name) ? kernel.parseJson(request.read(name)) : null);
    const files = [];
    for (const e of list((json('package/.index.json') || {}).files)) {
      if (isWanted(e, request.source) && typeof e.filename === 'string' && /^[^/\\]+$/.test(e.filename) && e.filename !== '..') files.push('package/' + e.filename);
    }
    for (const name of request.names) if (/^package\/[^/]+\.json$/.test(name) && !files.includes(name)) files.push(name);
    const about = json('package/package.json') || {};
    const label = (typeof about.name === 'string' && typeof about.version === 'string') ? (about.name + '#' + about.version).slice(0, 200) : null;
    const file = files.find((name) => isWanted(json(name), request.source));
    return file ? { file, package: label } : null;
  }

  return Object.freeze({ internal: Object.freeze({
    'fhir-code-system.terms': Object.freeze({ original: readTerms }),
    'fhir-code-system.find': Object.freeze({ original: findInPackage }),
  }) });
}
