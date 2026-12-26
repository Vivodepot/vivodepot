'use strict';
/* Abholseite: was abgeholt wird und was daraus als Datei entsteht. Kein Netz hier: der Abruf kommt als Funktion herein
   (vdAbholenAnmeldung.abruf auf der Seite, eine gestellte Gegenstelle in der Probe).
   Standard: HL7 International Patient Access (IPA) 1.1.0
   Standard: IHE MHD ITI-67 und ITI-68, wie die HL7 Europe Health Data API 1.0.0-ballot sie für Patient Access nennt
   Standard: HL7 FHIR R4 (4.0.1)
   ABFRAGEN: nach IPA (Ressourcen-Suche mit patient=) und IHE MHD ITI-67/68 (DocumentReference, Dokument-
   Bundle).
   WAS ABGEHOLT WIRD, steht im Gegenstellen-Modul (abholen/gegenstellen/<id>.json): `abfragen` und `dokumente` als Vorlagen mit
   {patient}. Eine neue Einrichtung oder ein anderer Rechtsraum braucht nur eine neue Moduldatei.
   AUSGABE:
     - Eine Sammlung: FHIR-R4-Bundle `collection` mit den abgeholten Ressourcen unverändert, meta.source = Basis der Einrichtung,
       dazu eine Provenance (wann, woher, durch die Abholseite).
     - Je Dokument (MHD) das Dokument-Bundle unverändert als eigene Datei.
     Beide liest der Kern über den FHIR-IPS-Import (Import A5). PDF und QR entstehen danach über die Wege des Kerns.
   GRENZEN: höchstens 60 Abrufe je Minute; höchstens 20 Folgeseiten je Abfrage; Abbruch bei 401, 403, 429 und 5xx;
   eine Abfrage, die die Einrichtung nicht anbietet (sonstiger Status), wird genannt und übersprungen. */
(function (wurzel) {
  var JE_MINUTE = 60;
  var MEDIENTYP = 'application/fhir+json';   // der Typ jeder Datei, die hier entsteht; die Seite nennt ihn nicht selbst
  var SEITEN_HOECHSTENS = 20;
  var ABBRUCH = /^(401|403|429|5\d\d)$/;

  function drossel(uhr, warten) {
    var zeiten = [];
    function frei() {
      var jetzt = uhr();
      zeiten = zeiten.filter(function (t) { return jetzt - t < 60000; });
      if (zeiten.length < JE_MINUTE) { zeiten.push(jetzt); return Promise.resolve(); }
      return warten(60000 - (jetzt - zeiten[0])).then(frei);
    }
    return frei;
  }

  /* Vorlage aus dem Modul: relativer Pfad mit {patient}; keine Adresse, kein Pfad nach oben. */
  function pfadFuellen(vorlage, patient) {
    var v = String(vorlage || '');
    if (!/^[A-Za-z]+(\/|\?|$)/.test(v) || v.indexOf('..') >= 0 || /^[a-z]+:/i.test(v)) throw new Error('vorlage-ungueltig');
    return v.split('{patient}').join(encodeURIComponent(patient));
  }
  function ohneAbfragewerte(adresse) { return String(adresse).split('?')[0]; }

  function weiter(bundle) {
    var l = (bundle && Array.isArray(bundle.link) ? bundle.link : []).find(function (x) { return x && x.relation === 'next' && typeof x.url === 'string'; });
    return l ? l.url : null;
  }

  /* opt: { gegenstelle, patient, abruf, uhr?, warten? } → { ressourcen, dokumente, nichtAngeboten, protokoll } */
  function abholen(opt) {
    var abruf = opt.abruf;
    var frei = drossel(opt.uhr || Date.now, opt.warten || function (ms) { return new Promise(function (j) { setTimeout(j, ms); }); });
    var ressourcen = []; var gesehen = {}; var dokumente = []; var nichtAngeboten = []; var protokoll = [];

    function holen(adresse) {
      return frei().then(function () { return abruf(adresse); }).then(function (r) {
        protokoll.push({ pfad: ohneAbfragewerte(adresse), status: r.status });
        if (ABBRUCH.test(String(r.status))) throw new Error('abruf-' + r.status);
        if (!r.ok) return null;
        return r.json();
      });
    }
    function aufnehmen(res) {
      if (!res || typeof res.resourceType !== 'string' || res.resourceType === 'OperationOutcome') return;
      var k = res.resourceType + '/' + (res.id || ressourcen.length);
      if (gesehen[k]) return;
      gesehen[k] = true; ressourcen.push(res);
    }
    function suche(vorlage, mitEintrag) {
      var adresse = pfadFuellen(vorlage, opt.patient); var seiten = 0;
      function seite(a) {
        return holen(a).then(function (j) {
          if (j === null) { if (seiten === 0) nichtAngeboten.push(ohneAbfragewerte(adresse)); return; }
          seiten++;
          if (j.resourceType === 'Bundle' && j.type === 'searchset') {
            (Array.isArray(j.entry) ? j.entry : []).forEach(function (e) { if (e && e.resource) mitEintrag(e.resource); });
            var n = weiter(j);
            if (n && seiten < SEITEN_HOECHSTENS) return seite(n);
            return;
          }
          mitEintrag(j);
        });
      }
      return seite(adresse);
    }
    function dokumentHolen(ref) {
      var inhalte = Array.isArray(ref.content) ? ref.content : [];
      var kette = Promise.resolve();
      inhalte.forEach(function (c) {
        var a = (c && c.attachment) || {};
        if (a.contentType && String(a.contentType).indexOf('json') < 0) return;
        kette = kette.then(function () {
          if (typeof a.data === 'string' && a.data) {
            try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(a.data), function (z) { return z.charCodeAt(0); }))); } catch (_) { return null; }
          }
          if (typeof a.url === 'string' && a.url) return holen(a.url);
          return null;
        }).then(function (doc) {
          if (doc && doc.resourceType === 'Bundle' && doc.type === 'document') dokumente.push({ titel: String(a.title || ref.description || ''), bundle: doc });
        });
      });
      return kette;
    }

    var gs = opt.gegenstelle || {};
    var kette = Promise.resolve();
    (Array.isArray(gs.abfragen) ? gs.abfragen : []).forEach(function (v) { kette = kette.then(function () { return suche(v, aufnehmen); }); });
    (Array.isArray(gs.dokumente) ? gs.dokumente : []).forEach(function (v) {
      kette = kette.then(function () {
        var refs = [];
        return suche(v, function (r) { if (r && r.resourceType === 'DocumentReference') refs.push(r); })
          .then(function () { return refs.reduce(function (p, r) { return p.then(function () { return dokumentHolen(r); }); }, Promise.resolve()); });
      });
    });
    return kette.then(function () { return { ressourcen: ressourcen, dokumente: dokumente, nichtAngeboten: nichtAngeboten, protokoll: protokoll }; });
  }

  /* Die Sammlung. Ohne Ressourcen keine Datei (Provenance.target braucht mindestens ein Ziel). */
  function sammlung(ressourcen, basis, zeit) {
    if (!ressourcen.length) return null;
    var ziele = ressourcen.map(function (r) { return { reference: r.resourceType + '/' + r.id }; });
    var herkunft = {
      resourceType: 'Provenance', recorded: zeit, target: ziele,
      agent: [{ type: { coding: ['{{beteiligungAusfuehrend}}'] }, who: { display: self.VD_ABHOLEN_KONFIG.name } }],
      entity: [{ role: 'source', what: { display: basis } }]
    };
    return {
      resourceType: 'Bundle', meta: { source: basis }, type: 'collection', timestamp: zeit,
      entry: ressourcen.map(function (r) { return { fullUrl: basis + '/' + r.resourceType + '/' + r.id, resource: r }; })
        .concat([{ fullUrl: 'urn:uuid:' + crypto.randomUUID(), resource: herkunft }])
    };
  }

  function zaehlen(ressourcen) {
    var z = {}; ressourcen.forEach(function (r) { z[r.resourceType] = (z[r.resourceType] || 0) + 1; }); return z;
  }

  /* Der Name der Datei: die Vorlage kommt aus dem Sprachmodul (dateiname, dateinameDokument) mit {einrichtung}, {tag} und {nr}. */
  function dateiname(vorlage, basis, zeit, nr) {
    if (!vorlage) throw new Error('dateiname-fehlt');
    var teile = { einrichtung: new URL(basis).hostname.replace(/[^a-z0-9.-]/gi, ''), tag: String(zeit).slice(0, 10), nr: String(nr || '') };
    return String(vorlage).replace(/\{(einrichtung|tag|nr)\}/g, function (platz, w) { return teile[w]; }) + '.json';
  }

  wurzel.vdAbholenDaten = Object.freeze({ abholen: abholen, sammlung: sammlung, zaehlen: zaehlen, dateiname: dateiname, pfadFuellen: pfadFuellen, JE_MINUTE: JE_MINUTE, MEDIENTYP: MEDIENTYP });
})(self);
