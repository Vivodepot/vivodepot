/* fhir-structure-check.js: checks a FHIR document against the rules of a check module, offline (U2-ADR-045 and U2-ADR-146, addenda 2026-12-23).

   The one check for the app and the studio; the build puts this file into both (tools/lib/source-files.js). The rules come from modules of the kind
   fhir-struktur@1, built by tools/ig-regelauszug-bauen.js: base address, root type, profiles, versions and value sets. This file names no profile and
   no version, and of the resource types only the bundle (nameOf).

   Checked: cardinality, fixed values and patterns, slices (value, pattern, type, profile), target types of references, profiles of the entries, and
   bindings of the strength required (error) and extensible (note), as far as the module brings the value set. NOT checked: other bindings, FHIRPath
   constraints, the content of extensions. The statement reaches exactly that far, "structure checked", never "validated". References are resolved
   inside the bundle only. What cannot be decided is listed under `ohneRegel`. The result blocks nothing, the original stays as it is.

   kind()                              the kind of module that this check reads
   examine(document, rules, others)      `document` is the parsed document: { aussage: false } or the result: ig, version, ballot, profil, fehler, hinweise, ohneRegel
   firstStatement(document, modules)     the result of the first module that knows the profile, with its `texts`, or null
   headline(template, result)            the wording of the result, filled in except for the version
   nameOf(document)                      what the document calls itself, for a message: the type, with a bundle also its kind; without a type `?`
   particulars(result)                   what a short verdict states: guide, version and the number of errors

   Standard: HL7 FHIR R4 (4.0.1), StructureDefinition */
function source_fhir_structure_check() {
  'use strict';

  const MOST_MESSAGES = 200;
  function asList(x) { return x === undefined || x === null ? [] : (Array.isArray(x) ? x : [x]); }
  function sameValue(a, b) {
    if (a === b) return true;
    if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => sameValue(a[k], b[k]));
  }
  /* pattern[x]: every part of the pattern must be in the value; in a list each element of the pattern fits one of the value. */
  function matches(value, pattern) {
    if (pattern === null || typeof pattern !== 'object') return value === pattern;
    if (Array.isArray(pattern)) return Array.isArray(value) && pattern.every((m) => value.some((w) => matches(w, m)));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    return Object.keys(pattern).every((k) => matches(value[k], pattern[k]));
  }
  /* `value[x]` takes the first key that fits (valueQuantity and so on). */
  function childrenOf(holder, childName) {
    if (!holder || typeof holder !== 'object') return [];
    if (childName.endsWith('[x]')) {
      const st = childName.slice(0, -3), k = Object.keys(holder).find((x) => x.startsWith(st) && /^[A-Z]/.test(x.slice(st.length)));
      return k ? asList(holder[k]) : [];
    }
    return asList(holder[childName]);
  }
  /* A tree from the element ids: children by name, slices by slice name. A type slice of an [x] element is a fixed key, no slice. */
  function ruleTree(ruleList) {
    const rootNode = { children: new Map(), slices: new Map(), rule: null };
    for (const r of ruleList) {
      const parts = String(r.i).split('.').slice(1);
      let k = rootNode;
      for (const t of parts) {
        const [childName, sliceName] = t.split(':');
        const fixedKey = sliceName && childName.endsWith('[x]') ? sliceName : null;
        const n = fixedKey || childName;
        if (!k.children.has(n)) k.children.set(n, { children: new Map(), slices: new Map(), rule: null, name: n });
        k = k.children.get(n);
        if (sliceName && !fixedKey) {
          if (!k.slices.has(sliceName)) k.slices.set(sliceName, { children: new Map(), slices: new Map(), rule: null, name: sliceName });
          k = k.slices.get(sliceName);
        }
      }
      k.rule = Object.assign({}, k.rule || {}, r);
    }
    return rootNode;
  }
  const own = (table, key) => (Object.keys(table).includes(key) ? table[key] : undefined);
  const MESSAGE_ID = Object.freeze({ min: 'fhir-pruefer:kardinalitaet-min', max: 'fhir-pruefer:kardinalitaet-max', fix: 'fhir-pruefer:festwert',
    pat: 'fhir-pruefer:muster', ziel: 'fhir-pruefer:referenzziel', bindung: 'fhir-pruefer:bindung' });
  function examine(b, rules, others) {
    if (!b || typeof b !== 'object' || !rules || !Array.isArray(rules.dokumente) || typeof rules.fhirBasis !== 'string') return { aussage: false };
    const declaredProfiles = asList(b.meta && b.meta.profile).map((u) => String(u).split('|')[0]);
    const entry = rules.dokumente.find((d) => declaredProfiles.includes(d.bundle));
    if (!entry || typeof entry.wurzeltyp !== 'string' || b.resourceType !== entry.wurzeltyp) return { aussage: false };
    const coreBase = rules.fhirBasis;
    const errors = [], notes = [], withoutRule = new Set(), reported = new Set();
    const byReference = new Map();
    for (const e of asList(b.entry)) {
      const r = e && e.resource;
      if (!r || typeof r !== 'object') continue;
      if (typeof e.fullUrl === 'string') byReference.set(e.fullUrl, r);
      if (r.resourceType && r.id) byReference.set(r.resourceType + '/' + r.id, r);
    }
    /* A profile is in the module of the document or in another module that is switched on (a national module inherits from a profile of another one).
       The key `url|package#version` is unique over all modules; the chain of the document is searched. */
    const sources = [rules].concat(Array.isArray(others) ? others.filter((m) => m && m !== rules && m.profile) : []);
    const profileFound = (url) => {
      for (const k of entry.kette || [entry.paket]) {
        for (const m of sources) { const found = m.profile[url + '|' + k]; if (found) return { profile: found, paket: k }; }
      }
      return null;
    };
    const profileOf = (url) => { const f = profileFound(url); return f ? f.profile : null; };
    const valueSetOf = (vs) => {
      for (const k of entry.kette || [entry.paket]) {
        for (const m of sources) { const w = m.wertemengen && m.wertemengen[vs + '|' + k]; if (w && typeof w === 'object') return w; }
      }
      return null;
    };
    const typeOfProfile = (url) => {
      if (url.startsWith(coreBase)) return url.slice(coreBase.length);
      const found = profileOf(url);
      return found ? found.typ : null;
    };
    /* Severity as in OperationOutcome.issue.severity, an id without language and the package of the rule. */
    const report = (soft, path, rule, source) => {
      const s = path + ' ' + rule;
      if (reported.has(s) || errors.length + notes.length >= MOST_MESSAGES) return;
      reported.add(s);
      const m = { pfad: path, regel: rule, schwere: soft ? 'warning' : 'error', kennung: own(MESSAGE_ID, rule) || ('fhir-pruefer:' + rule) };
      if (source && typeof source.q === 'string') m.paket = source.q;
      (soft ? notes : errors).push(m);
    };
    const resolved = (ref) => (ref && typeof ref.reference === 'string') ? (byReference.get(ref.reference) || null) : null;
    /* The rules of a profile after those of its base: the derived profile is stricter, its fields win. */
    const rulesOf = (f, depth) => {
      if (!f || depth > 8) return [];
      const base = f.profile.basis ? rulesOf(profileFound(f.profile.basis), depth + 1) : [];
      return base.concat((f.profile.r || []).map((r) => Object.assign({}, r, { q: f.paket })));
    };
    const visited = new Map();
    const examineResource = (res, url, soft) => {
      if (!res || typeof res !== 'object') return;
      const already = visited.get(res) || new Set();
      if (already.has(url)) return;
      already.add(url); visited.set(res, already);
      const f = profileFound(url);
      if (!f) withoutRule.add(url);
      const typ = res.resourceType;
      const ruleList = rulesOf(f, 0).slice();
      for (const path of (rules.basis || {})[typ] || []) ruleList.push(Object.assign({ i: path, min: 1 }, typeof rules.basisPaket === 'string' ? { q: rules.basisPaket } : {}));
      examineElement(res, ruleTree(ruleList.filter((r) => String(r.i).split('.')[0] === typ)), typ, soft);
    };
    /* 'undecided': the assignment depends on terminology or FHIRPath. 'roughly': assigned by type only, because no profile is declared. */
    const assignSlice = (value, slice, sl, siblings) => {
      for (const [kind, path] of sl) {
        if (kind === 'value' || kind === 'pattern') {
          const k = path === '$this' ? slice : slice.children.get(path);
          const wanted = k && k.rule ? (k.rule.fix !== undefined ? k.rule.fix : k.rule.pat) : undefined;
          if (wanted === undefined) {
            if (path === 'url' && slice.rule && slice.rule.pr) { if (value.url !== slice.rule.pr[0]) return 'no'; continue; }
            return 'undecided';
          }
          if (!(path === '$this' ? [value] : asList(value[path])).some((w) => matches(w, wanted))) return 'no';
        } else if (kind === 'type' || kind === 'profile') {
          const target = path === 'resource' ? value.resource : (path === 'resolve()' ? resolved(value) : null);
          if (!target) return 'no';
          const k = path === 'resource' ? slice.children.get('resource') : slice;
          const r = k && k.rule;
          const types = r ? (r.t && path === 'resource' ? r.t : asList(r.tp).map(typeOfProfile)) : [];
          if (!types.includes(target.resourceType)) return 'no';
          if (kind === 'profile') {
            const profile = asList(r.pr || r.tp);
            const declared = asList(target.meta && target.meta.profile).map((u) => String(u).split('|')[0]);
            if (profile.some((u) => declared.includes(u))) continue;
            const sameType = [...siblings.values()].filter((s) => { const kk = path === 'resource' ? s.children.get('resource') : s; const rr = kk && kk.rule; return rr && (rr.t || asList(rr.tp).map(typeOfProfile)).includes(target.resourceType); });
            if (sameType.length > 1) return 'no';
            return 'roughly';
          }
        }
      }
      return 'yes';
    };
    const valuesAgainstRule = (values, k, path, soft) => {
      const r = k.rule || {};
      if (r.min && values.length < r.min) report(soft, path, 'min', r);
      if (r.max !== undefined && values.length > r.max) report(soft, path, 'max', r);
      for (const w of values) {
        if (r.fix !== undefined && !sameValue(w, r.fix)) report(soft, path, 'fix', r);
        if (r.pat !== undefined && !matches(w, r.pat)) report(soft, path, 'pat', r);
        if (r.tp && w && typeof w === 'object' && typeof w.reference === 'string') {
          const target = resolved(w);
          const types = r.tp.map(typeOfProfile).filter(Boolean);
          if (!target) withoutRule.add(path + ' → ' + w.reference);
          else if (types.length && !types.includes(target.resourceType)) report(soft, path, 'ziel', r);
        }
        if (r.b && typeof r.b.vs === 'string') examineBinding(w, r, path, soft);
        if (r.pr && w && typeof w === 'object' && w.resourceType) examineResource(w, r.pr[0], soft);
        else if (w && typeof w === 'object' && !Array.isArray(w)) examineElement(w, k, path, soft);
      }
    };
    /* A code, a coding or a concept against the value set of its binding. One fitting coding is enough. Without a code there is nothing to judge, and
       without the value set in the module the binding counts as not checked. */
    const examineBinding = (w, r, path, soft) => {
      const codings = typeof w === 'string' ? [{ code: w }]
        : (w && typeof w === 'object' && Array.isArray(w.coding) ? w.coding : (w && typeof w === 'object' && typeof w.code === 'string' ? [w] : []));
      const withCode = codings.filter((c) => c && typeof c.code === 'string');
      if (!withCode.length) return;
      const allowedCodes = valueSetOf(r.b.vs);
      if (!allowedCodes) { withoutRule.add(path + ' → ' + r.b.vs); return; }
      const isInside = (c) => (typeof c.system === 'string' ? asList(allowedCodes[c.system]).includes(c.code)
        : typeof w === 'string' && Object.keys(allowedCodes).some((systemId) => asList(allowedCodes[systemId]).includes(c.code)));
      if (!withCode.some(isInside)) report(soft || r.b.staerke !== 'required', path, 'bindung', r);
    };
    function examineElement(holder, node, path, soft) {
      for (const [childName, k] of node.children) {
        const values = childrenOf(holder, childName);
        const childPath = path + '.' + childName;
        valuesAgainstRule(values, k, childPath, soft);
        if (k.slices.size && k.rule && k.rule.sl) {
          for (const [sliceId, s] of k.slices) {
            const assigned = [], roughly = [];
            let undecided = false;
            for (const w of values) {
              if (!w || typeof w !== 'object') continue;
              const z = assignSlice(w, s, k.rule.sl, k.slices);
              if (z === 'yes') assigned.push(w); else if (z === 'roughly') roughly.push(w); else if (z === 'undecided') undecided = true;
            }
            const sp = childPath + ':' + sliceId;
            if (undecided) { withoutRule.add(sp); continue; }
            const r = s.rule || {};
            if (r.min && assigned.length + roughly.length < r.min) report(soft, sp, 'min', r);
            if (r.max !== undefined && assigned.length > r.max) report(soft, sp, 'max', r);
            const withoutCount = Object.assign({}, s, { rule: Object.assign({}, r, { min: undefined, max: undefined }) });
            for (const w of assigned) valuesAgainstRule([w], withoutCount, sp, soft);
            /* A mandatory slice makes every deviation an error; an entry of an optional slice would only drop out of it, so a note. */
            for (const w of roughly) valuesAgainstRule([w], withoutCount, sp, soft || !(r.min >= 1));
          }
        }
      }
    }
    examineResource(b, entry.bundle, false);
    return { aussage: true, ig: entry.ig, version: entry.version, ballot: !!entry.ballot, profil: entry.bundle,
      fehler: errors, hinweise: notes, ohneRegel: [...withoutRule].sort() };
  }

  /* The first module with a statement about the document, null when none knows its profile. */
  function firstStatement(checked, modules) {
    for (const rules of modules) {
      let result;
      try { result = examine(checked, rules, modules); } catch (e) { continue; }
      if (result && result.aussage) return Object.assign({}, result, { texts: rules.texts });
    }
    return null;
  }

  const kind = () => 'fhir-struktur@1';
  /* The wording of the result with the name of the guide and the number of errors; the version stays as `{version}` for the display. */
  const headline = (template, result) => template.replace('{ig}', result.ig).replace('{anzahl}', String(result.fehler.length));
  /* The kind of a file; a document whose root type the modules name also says which kind of it it is. */
  const nameOf = (doc, modules) => (doc && typeof doc.resourceType === 'string'
    ? doc.resourceType + (typeof doc.type === 'string' && modules.some((m) => (m.dokumente || []).some((d) => d.wurzeltyp === doc.resourceType)) ? ' ' + doc.type : '') : '?');
  const particulars = (result) => ({ ig: result.ig, version: result.version, fehler: result.fehler.length });
  return Object.freeze({ kind, examine, firstStatement, headline, nameOf, particulars });
}
