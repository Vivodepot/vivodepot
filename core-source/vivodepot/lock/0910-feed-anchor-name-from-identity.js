
// U2-ADR-017: Identitäts-Name → Akteur-/Provenienz-Name. Beim Identitäts-Edit wird der
// zusammengesetzte Name in die Anker-Person (data.menschen[sitzungsAkteur.personId]) gespeist —
// NUR wenn die Eigentümerin SELBST handelt ('selbst'); unter Vollmacht ist die handelnde Person
// nicht die Eigentümerin (Eigentümer-Name dann separat — gehört zu A1/D54). Leerer Name
// überschreibt nichts. Über die stempelName-Hybrid-Auflösung leuchten leere Stempel dadurch
// dynamisch auf — keine Migration; benannte Snapshots bleiben eingefroren (ADR-084/I-22).
function ankerNameAusIdentitaetSpeisen() {
  if (!data || !sitzungsAkteur || sitzungsAkteur.eigenschaft !== 'selbst') return;
  const id = _personDaten();
  const name = identitaetAnzeigename(id);
  if (!name) return;
  const person = (data.menschen || []).find(m => m.id === sitzungsAkteur.personId);
  if (person && person.name !== name) person.name = name;
}
