// U2-ADR-296 (05.09.2026): herkunft je Bereichs-ID, GETRENNT von der Registry selbst — ein
// Registry-Eintrag `b` trägt `label` bei manchen Modulen als GETTER (bereich-label-schaltet-
// mit.test.js, „schaltet mit der aktiven Sprache"); `Object.assign({}, b, {...})` snapshottet
// den Getter zu einem toten String und brach genau das (gefangen von der echten Suite, nicht
// vermutet). Eine separate Map berührt `b` nie.
let _BEREICHS_MODUL_HERKUNFT = Object.create(null);
