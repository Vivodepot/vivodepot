# NOTICE — Vivodepot v1.0

Dieses Dokument enthält Attribution-Hinweise für Dritt-Software, die in Vivodepot v1.0 eingebettet ist.
Die vollständigen Lizenz-Texte finden sich in `THIRD_PARTY_LICENSES`.

Vivodepot wird als EUPL-1.2-lizenziertes Werk gemäß Art. 5 EUPL unter Mitgabe dieser Hinweise verteilt.
Das gilt für das Programm. Die eigenen Vorlagen und ihre Texte stehen ab Fassung v1.0.1075 unter dem Hinweis
`LicenseRef-Vivodepot-Vorlagen` (Wortlaut in `LICENSING.md` und in der Region VORLAGEN-HINWEIS der Anwendung, der Lese-Anwendung und des Studios); was vor
Fassung v1.0.1075 unter der EUPL-1.2 veröffentlicht oder ausgeliefert wurde, bleibt unter der EUPL-1.2.

---

## Eingebettete Dritt-Bibliotheken


**jsPDF 4.2.1** — Copyright (c) 2010-2021 James Hall et al. — MIT License
`https://github.com/parallax/jsPDF`

**qrcode-generator 1.4.4** — Copyright (c) 2009 Kazuhiko Arase — MIT License
`https://github.com/kazuhikoarase/qrcode-generator`

**noble-ed25519, Upstream-Stand fa14496 (Tag 1.6.0-pre-audit)** — Copyright (c) 2019 Paul Miller — MIT License
`https://github.com/paulmillr/noble-ed25519` — in geänderter Form eingebettet, Einzelheiten in `THIRD_PARTY_LICENSES`

**pako 2.1.0** — Copyright (C) 2014-2017 Vitaly Puzrin and Andrei Tuputcyn; zlib-Anteile (C) 1995-2013 Jean-loup Gailly and Mark Adler — MIT AND Zlib License
`https://github.com/nodeca/pako` — Bestandteil des jsPDF-Bundles, mit ihm im selben Skript-Block eingebettet

**Inter (Oberflächenschrift, WOFF2)** — Copyright (c) The Inter Project Authors — SIL Open Font License 1.1
`https://github.com/rsms/inter` — als base64-WOFF2 im CSS eingebettet, Volltext siehe `OFL.txt`

**Inter (PDF-Einbettung, zugeschnittene TrueType-Statik-Instanzen)** — Copyright (c) The Inter Project Authors — SIL Open Font License 1.1
`https://github.com/rsms/inter` — Volltext siehe `OFL.txt`
Quelle der Schnitte seit 23.09.2026: Release v4.1, `Inter-4.1.zip` (SHA-256 `9883fdd4a49d4fb66bd8177ba6625ef9a64aa45899767dde3d36aa425756b11e`),
`InterVariable.ttf` und `InterVariable-Italic.ttf`, „Version 4.001;git-9221beed3"; die vorigen Schnitte stammten aus git-66647c0bb.
Rezept, Herkunft und Prüfsummen: `tools/schrift-pdf-quellen/README.md`. Seit v896 reisen die Schnitte im Erscheinungsbild-Modul (`schriften[]`, `pdf: true`).

**Inter Grek Cyrl (Schrift-Modul Griechisch und Kyrillisch, PDF-Einbettung)** — Copyright (c) The Inter Project Authors — SIL Open Font License 1.1
`https://github.com/rsms/inter` — Volltext siehe `OFL.txt`. Zugeschnitten aus demselben Release v4.1 (`Inter-4.1.zip`, SHA-256 wie oben) auf Latein,
Griechisch und Kyrillisch, unter eigenem Familiennamen. Rezept: `tools/schrift-modul-erzeugen.js`; Quelle und Prüfsummen: `tools/erscheinung/schrift-module/grek-cyrl/modul.json`.

**sRGB-Farbprofil sRGB2014.icc (Ausgabe-Intent der PDF/A-Ausgaben)** — Copyright International Color Consortium, 2015 — ICC-Profil-Lizenz: „This profile is made available by the International Color Consortium, and may be copied, distributed, embedded, made, used, and sold without restriction. Altered versions of this profile shall have the original identification and copyright information removed and shall not be misrepresented as the original profile.“
`https://registry.color.org/rgb-registry/srgbprofiles` — unverändert als Base64 im Kern (Region `PDF-ICC-B64`), SHA-256 `384b832de3412066743b52a75ee906b6fb9fb8d9e09e936fc2c43223815c6e0a`; Lizenz: `https://registry.color.org/profile-library/` (Abschnitt Licensing), nachgesehen 01.10.2026.

**Probe-Schrift (nur Test-Fixture, wird nicht ausgeliefert)** — `tests/fixtures/pdf-schrift-probe-klein.ttf`, abgeleitet aus Inter 4.1
(dieselbe Quelle wie oben), Regular-Instanz auf U+0020–U+007E und U+00A0 zugeschnitten, Versalhöhe (OS/2 sCapHeight) von 1490
auf 1100 gesetzt, umbenannt in „VivodepotProbeKlein" — SIL Open Font License 1.1, Volltext siehe `OFL.txt`. Zweck: der
Nachweis, dass die PDF-Kästchen der Metrik der aktiven Schrift folgen (eine nicht öffentliche Probe).

**Probe-Schriften mit Kyrillisch und Griechisch (nur Test-Fixtures, werden nicht ausgeliefert)** —
`tests/fixtures/pdf-schrift/kyrillisch-griechisch.ttf` und `…-bold.ttf`, aus `extras/ttf/Inter-Regular.ttf` bzw. `Inter-Bold.ttf`
desselben Releases v4.1 (Prüfsumme oben), zugeschnitten auf die Codepunkte der Ab-Werk-Inter und U+0370–U+04FF, Namen unverändert —
SIL Open Font License 1.1, Volltext siehe `OFL.txt`. Zweck: der Nachweis, dass ein Erscheinungsbild eine PDF-Schrift für Namen in
kyrillischer und griechischer Schrift mitbringen kann (tests/pdf-namen-nicht-latein.test.js).

**Wycheproof-Testvektoren (nur Test, werden nicht ausgeliefert)** — Test vectors from C2SP/wycheproof project, Apache License 2.0,
`https://github.com/C2SP/wycheproof` — unverändert in `tests/konformitaet/vectors/` (`ecdsa_secp256r1_sha256_test.json`,
`ecdsa_secp521r1_sha512_test.json`, `ed25519_test.json` und Auszüge in `wycheproof_*_vectors.mjs`). Herkunft und Prüfsummen:
`tests/fixtures/oid4vp/README.md` und die Köpfe der Vektordateien und Proben. Zweck: Fremdvektoren für die Signaturprüfung des Kerns.

**x509-limbo (nur Test, wird nicht ausgeliefert)** — C2SP/x509-limbo project — Apache License 2.0,
`https://github.com/C2SP/x509-limbo`, Upstream-Stand `554528a9b0c0d95e071f55de018326f0b65a8364`, `limbo.json` (SHA-256
`611e337b9fb477b927bae65434650692cb9d2070ff5b05f975d0403510acd4de`). Eine Auswahl der Fälle, umgeformt (Zertifikate je einmal,
Fälle ohne private Schlüssel und ohne CRLs), liegt mit dem Lizenztext in `tests/konformitaet/vectors/x509-limbo/`; Auswahl und
Prüfsummen: dortige `README.md`, erzeugt von `tools/x509-limbo-umfang-erzeugen.js`. Zweck: Fremdvektoren für die Pfadprüfung des X.509-Lesers.

---

## Eingebettete Code-Listen (Auszüge)

Die vollständigen Quellenangaben und Lizenzbedingungen stehen in `THIRD_PARTY_LICENSES`, Abschnitt „Code-Listen".

**ATC-Klassifikation mit DDD, amtliche deutsche Fassung 2026** — BfArM, anderes amtliches Werk (§ 5 Abs. 2 UrhG), Änderungsverbot (§ 62 UrhG), Quellenangabe (§ 63 UrhG):
Das Wissenschaftliche Institut der AOK (WIdO) ist Urheber der ATC-GM mit DDD, die auf dem vom WHO Collaborating Centre for Drug Statistics Methodology herausgegebenen Werk mit dem Titel „ATC Index with DDDs and Guidelines for ATC Classification and DDD Assignment“ beruht. Die amtliche Veröffentlichung erfolgt durch das Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM).

**ICD-10-GM** — BfArM im Auftrag des BMG, anderes amtliches Werk (§ 5 Abs. 2 UrhG), Änderungsverbot (§ 62 UrhG), Quellenangabe (§ 63 UrhG):
Die vorliegende Ausgabe beruht  
(1) auf der vollständigen amtlichen Fassung der Internationalen statistischen Klassifikation der Krankheiten und verwandter Gesundheitsprobleme, 10. Revision, und  
(2) auf der australischen ICD-10-AM, First Edition.  
Die englischsprachige Originalausgabe zu (1) wurde 1992 von der Weltgesundheitsorganisation (WHO) veröffentlicht als International Statistical Classification of Diseases and Related Health Problems, Tenth Revision, Geneva, WHO, Vol. 1, 1992; die englischsprachige Originalausgabe zu (2) wurde 1998 vom australischen National Centre for Classification in Health veröffentlicht als Volume 1 of The International Statistical Classification of Diseases and Related Health Problems, 10th Revision, Australian Modification (ICD-10-AM), First Edition.  
© zu (1): Weltgesundheitsorganisation (WHO) 1992  
© zu (2): Commonwealth of Australia 1998  
Der Generaldirektor der Weltgesundheitsorganisation (WHO) hat die Übersetzungsrechte für eine deutschsprachige Ausgabe an das Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM) vergeben, das für die Übersetzung allein verantwortlich ist.  
Das Commonwealth of Australia hat die Übersetzungsrechte für eine deutschsprachige Ausgabe an das Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM) vergeben, das für die Übersetzung allein verantwortlich ist.  
Herausgegeben vom Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM) im Auftrag des Bundesministeriums für Gesundheit (BMG)  
Die Erstellung bzw. der Druck erfolgt unter Verwendung der maschinenlesbaren Fassung des Bundesinstituts für Arzneimittel und Medizinprodukte (BfArM).

**ICD-10-GM, Alphabetisches Verzeichnis** — Alltagsbegriffe und Suchbegriffe der ICD-Anzeige, unverändert übernommen; Quellenangabe nach dem Anhang der Downloadbedingungen (Band 2):
Das Alphabetische Verzeichnis zur ICD-10-GM entstand auf der Basis des Diagnosenthesaurus des Zentralinstituts für die kassenärztliche Versorgung in der Bundesrepublik Deutschland (Zi). Es wurde im Laufe der Jahre ergänzt um Texte aus dem Alphabetischen Verzeichnis der ICD-10-WHO.  
Für den Diagnosenthesaurus gilt als Inhaber der Nutzungsrechte:  
Zentralinstitut für die kassenärztliche Versorgung in der Bundesrepublik Deutschland (Zi)  
Salzufer 8, 10587 Berlin  
Internet: https://www.zi.de  
Der Inhaber der Nutzungsrechte für diese Teile ist:  
Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM), Kurt-Georg-Kiesinger-Allee 3, 53175 Bonn.  
Herausgegeben vom Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM) im Auftrag des Bundesministeriums für Gesundheit (BMG)  
Der Druck erfolgt unter Verwendung der maschinenlesbaren Fassung des Bundesinstituts für Arzneimittel und Medizinprodukte (BfArM).

**LOINC** — Regenstrief Institute, Inc., LOINC-Lizenz:
This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

**UCUM** — Regenstrief Institute, Inc., UCUM-Lizenz Version 1.2 (Tabelle ucum-essence.xml, Fassung 2.3, unverändert):
Copyright © Regenstrief Institute, Inc. All rights reserved. Licensed under the UCUM License (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://unitsofmeasure.org/license. Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an “AS IS” BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.

**ISO 4217 (Währungscodes)** — Codes einer internationalen Norm, nur die von Vorlagen verwendeten Codes (EUR, USD, GBP, CHF) mit eigener Bezeichnung; die vollständige Liste lädt die Person selbst:
Währungscodes nach ISO 4217. Die Codeliste pflegt die SIX Group als Maintenance Agency im Auftrag der ISO. Vivodepot übernimmt nur die verwendeten Codes, mit eigener Bezeichnung, keine Inhalte der Liste.
Quelle der vollständigen Liste (List One, XML): https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html

**SNOMED CT (Global Patient Set)** — Enthält Bestandteile des SNOMED CT Global Patient Set (GPS), © 2026 SNOMED International, lizenziert unter der Creative Commons Attribution-NoDerivatives 4.0 International License (CC BY-ND 4.0, https://creativecommons.org/licenses/by-nd/4.0/), bezogen über https://www.snomed.org/gps. SNOMED® und SNOMED CT® sind eingetragene Marken der International Health Terminology Standards Development Organisation. SNOMED CT® was originally created by the College of American Pathologists. Hinweis auf den Gewährleistungsausschluss: Das Material wird ohne Gewähr bereitgestellt; es gilt Abschnitt 5 der CC BY-ND 4.0 (Gewährleistungsausschluss und Haftungsbeschränkung). GPS-Release: 20260101. Genutzt werden ausgewählte Konzepte mit ihrem unveränderten Begriff; deutsche Bezeichnungen daneben sind eigene Bezeichnungen von Vivodepot, keine SNOMED-Begriffe. Einzelheiten in `THIRD_PARTY_LICENSES`.

**Staatsangehörigkeit (DESTATIS), Fassung 2026-08-05** — im Template des deutschen Rechtsraums, nicht im Gerüst. Statistisches Bundesamt (Destatis), Staats- und Gebietssystematik, bezogen über XRepository (urn:de:bund:destatis:bevoelkerungsstatistik:schluessel:staatsangehoerigkeit). Nutzung nach der Grundregel des DESTATIS-Impressums, im Wortlaut:
© Statistisches Bundesamt (Destatis), 2026 Vervielfältigung und Verbreitung, auch auszugsweise, mit Quellennachweis gestattet.

## Eingebettete Wortlisten (Passwort-Vorschlag)

Die Listen stehen in den Sprachmodulen unter der Kennung `strings:passwortWortliste.text`. Einzelheiten in
`THIRD_PARTY_LICENSES`, Abschnitt „Wortlisten".

**Deutsch: dys2p wordlists-de, `de-1296-v1.txt`.** Quelle: https://github.com/dys2p/wordlists-de. Lizenz nach Wahl des
Nutzers Unlicense, CC0 oder BSD-3-Clause; Vivodepot nutzt sie unter CC0. Verändert: 45 Wörter entfernt.

**Englisch: EFF Short Wordlist 1** (Electronic Frontier Foundation, 2016). Quelle:
https://www.eff.org/files/2016/09/08/eff_short_wordlist_1.txt. Lizenz: Creative Commons Attribution 4.0 International
(CC BY 4.0, https://creativecommons.org/licenses/by/4.0/), laut https://www.eff.org/copyright. Verändert: 101 Wörter
entfernt, Würfelnummern weggelassen.

**IHE Deutschland — Value Sets for XDS** — © IHE Deutschland e.V., lizenziert unter der Creative Commons Attribution 4.0 International License (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Quelle: IHE Germany, „Value Sets for XDS“ 4.0.0, https://github.com/IHE-Germany/ITI.XDS.VS, Stand aa1e0e5bed8c5fbcf3ff64636dbce74e6ca8f3b1. Genutzt werden vier Codes mit ihrer unveränderten Bezeichnung in der Ausgabe für Krankenhäuser (ISiK): IHEXDStypeCode PATD „Patienteneigene Dokumente“, IHEXDSclassCode ADM „Administratives Dokument“ und PAT „Patient außerhalb der Betreuung“ (NichtPatientBezogeneGesundheitsversorgung, NichtaerztlicheFachrichtungen). Nachprüfbar mit `tools/fhir-paket-herkunft-vergleichen.js --codes`.

**IHE formatcode** — Some content from IHE® Copyright © 2015 IHE International, Inc., lizenziert unter der Creative Commons Attribution 4.0 International License (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Quelle: ihe.formatcode.fhir (https://profiles.ihe.net/fhir/ihe.formatcode.fhir/). Genutzt wird ein Code, `urn:ihe:iti:xds:2017:mimeTypeSufficient`, unverändert in der Ausgabe für Krankenhäuser (ISiK).

**HL7 Terminology (THO)** — Codes aus elf Codesystemen der HL7 Terminology. THO is copyright ©1989+ Health Level Seven International and is made available under the CC0 designation (https://creativecommons.org/publicdomain/zero/1.0/). Die Liste der Systeme steht in `THIRD_PARTY_LICENSES` und in der SBOM (`terminologie-hl7-tho`).

**Unicode confusables** — Copyright © 1991-2026 Unicode, Inc., lizenziert unter der Unicode License v3 (`Unicode-3.0`, https://www.unicode.org/license.txt). Quelle: Unicode Technical Standard #39, confusables.txt, Fassung 17.0.0, https://www.unicode.org/Public/17.0.0/security/confusables.txt. Genutzt wird im Aussteller eine Auswahl: Zeichen anderer Schriften, die einem der Buchstaben d, e, i, o, p, t, v ähnlich sehen, je Buchstabe zusammengefasst. Vier weitere Zeichen im selben Modul sind eine eigene Ergänzung von Vivodepot und dort als solche gekennzeichnet. Wortlaut der Lizenz in `THIRD_PARTY_LICENSES`, Abschnitt 11.

**KDL (Klinische Dokumentenklassen-Liste, DVMD e.V.) — nicht Teil von Vivodepot.** Die Person lädt die KDL selbst unter GPL-3.0-or-later (https://www.gnu.org/licenses/gpl-3.0.html), Quelle https://packages.fhir.org/dvmd.kdl.r4. Vivodepot verteilt nichts aus ihr; der Kern kennt nur zwei Codes und die URI (U2-ADR-468, Nachtrag 02.10.2026).

---

## Eingebettete Programmzeichen

**xShare Yellow Button** — Visual Identity Kit des Horizon-Europe-Vorhabens xShare (Grant Agreement
No. 101136734), Stand 22.07.2026, bereitgestellt zur Verwendung in Yellow-Button-Implementierungen.
Drei Varianten („Full – light background" für DOWNLOAD, UPLOAD, ONE_TIME_SHARE), verkleinert, sonst
unverändert. Das Kit enthält keine eigenen Nutzungsbedingungen.
`https://xshare-project.eu/wp-content/uploads/2026/07/xShare-Yellow-Button-Visual-identity-kit.zip`

---

## Eingebettete Icons

**Lucide-Icons** — 35 Icons als Pfaddaten im Abschnitt `symbols` des Erscheinungsbild-Moduls, abgeleitet aus lucide-static,
31 wörtlich, 4 verändert (heart-pulse, contrast, volume-2, square). ISC License: Copyright (c) for portions
of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are
held by Lucide Contributors 2022. Die aus Feather stammenden Icons (lock, alert-triangle, plus,
chevron-right, moon, x, square, clock, help-circle): MIT License, Copyright (c) 2013-2023 Cole Bemis.
`https://lucide.dev` — Wortlaut beider Lizenzen und Herkunft je Icon in `THIRD_PARTY_LICENSES`, Abschnitt 6

---

## Vivodepot-eigener Code

Copyright (c) 2026 Vivodepot GmbH, Berlin
Lizenz: EUPL-1.2 (Code und Dokumentation)
Vorlagen und ihre Texte, soweit ihr Wortlaut von der Vivodepot GmbH stammt: `LicenseRef-Vivodepot-Vorlagen` ab Fassung v1.0.1075
Siehe `LICENSE` für den vollständigen Lizenztext.

## Logo

`logo.png`: Das Logo ist Kennzeichen der Vivodepot GmbH und nicht von der EUPL erfasst.
