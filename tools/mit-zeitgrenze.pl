#!/usr/bin/perl
# Führt einen Befehl mit Zeitgrenze aus und beendet bei Ablauf die GANZE PROZESSGRUPPE.
#
# WARUM ES DIESE DATEI GIBT (U2-ADR-273, 04.09.2026):
# Die Hooks riefen bis hierher `perl -e 'alarm N; exec @ARGV or exit 127'`. Das ist an einer
# Stelle falsch, die man nicht sieht: `alarm()` überlebt `exec` (POSIX räumt einen anstehenden
# Wecker bei `exec` nicht ab — nur `fork` löscht ihn im Kind). Der Wecker feuerte also IM
# ausgeführten Befehl, und dessen Vorgabe-Verhalten bei SIGALRM ist „beenden".
#
# Damit starb der ELTERNPROZESS — aber nicht seine Kinder. `npm test` startet rund vierzehn
# `node --test`-Arbeiter; das Beenden des Elternprozesses nimmt die Prozeßgruppe nicht mit. Sie
# liefen verwaist weiter. In der Nacht zum 04.09.2026 hinterließ so jeder gescheiterte
# Commit-Versuch einen vollständigen Testlauf: 172 verwaiste Prozesse, Swap zu 87 % belegt, acht
# fertig gebaute Zweige kamen nicht durch — nicht wegen eines Fehlers im Code, sondern weil der
# Wächter den Zustand erzeugte, gegen den er schützen sollte.
#
# `timeout` gäbe es dafür, aber macOS bringt es nicht mit (gemessen: Exit 127). Deshalb weiter
# perl — nur richtig herum: der Wecker bleibt im ELTERNTEIL, das Kind bekommt eine eigene
# Prozeßgruppe, und bei Ablauf wird die GRUPPE beendet, erst sanft, dann hart.
#
# DER VERTRAG, den die Hooks lesen (hooks/pre-commit prüft `_rc = 142`):
#   Zeitgrenze erreicht  → Exit 142     (128 + 14, wie ein SIGALRM-Tod; die Hooks verlassen sich
#                                        darauf, hier NICHT wegoptimieren)
#   Befehl nicht startbar → Exit 127
#   sonst                 → Exit des Befehls (bzw. 128 + Signalnummer)
#
# Aufruf:  perl tools/mit-zeitgrenze.pl <sekunden> -- <befehl> [argumente…]
#
# L3-NACHTRAG (19.09.2026): dieselbe Gruppen-Toetung greift jetzt auch, wenn DIESER
# Prozess selbst ein externes SIGTERM/SIGINT bekommt (z. B. weil der aufrufende Hook beim
# Abbruch seinerseits die eigene PID hier gezielt beendet, s. hooks/pre-push/pre-commit) — vorher
# reagierte nur der eigene Wecker (SIGALRM) auf einen Ablauf, ein externes Signal beendete NUR
# dieses Perl-Skript und liess das Kind (mitsamt seiner Prozessgruppe) verwaist zurueck. Anlass:
# ein verwaister `npm test` (PPID 1) nach einem abgebrochenen pre-push-Hook, 19.09.2026.
#
# NACHTRAG 21.10.2026 (Befund ZEITGRENZE-GREIFT-NICHT): Der Wecker allein reicht nicht. Eine Schnellstufe lief 4713 s
# unter der Grenze 1500 s, ohne Abbruch und ohne Prozessbaum; am Ende stand nur der HINWEIS (seit 29.09. elfmal so, Weg:
# <gemeinsames Git-Verzeichnis>/vd-zeitgrenzen-dauer.ndjson, anteil > 1 ohne ergebnis "zeitgrenze"). Genau dieses Bild
# ergibt ein SIGALRM, das gesperrt ankommt: die Signalmaske erbt sich über fork und exec, ein %SIG-Eintrag hebt sie nicht
# auf. Darum zwei Dinge: ALRM, TERM und INT werden zu Beginn ausdrücklich entsperrt, und das Warten auf das Kind ist eine
# Schleife, die die Grenze selbst an der Wachuhr (CLOCK_UPTIME_RAW, ohne Schlafzeit) misst und unabhängig von jedem Signal
# abbricht. Probe: tests/zeitgrenze-ohne-signal.test.js.
#
# NACHTRAG 25.11.2026 (Lockerung, freigegeben): STILLSTAND STATT GESAMTZEIT. Die Grenze 1500 s der Suite brach zweimal an einem Tag
# einen gesunden Lauf ohne roten Test ab (Last 20–62); sie maß, wie lange ein Lauf dauert, nicht ob er hängt. Mit der Umgebungsvariablen
# VD_ZEITGRENZE_STILLSTAND_S=<n> beendet das Werkzeug den Befehl, sobald seine Ausgabe n Sekunden lang nicht gewachsen ist. Fortschritt
# heißt: die Datei hinter STDOUT oder STDERR ist größer geworden (der Testlauf schreibt je beendetem Test eine Zeile). Ist keine der
# beiden eine reguläre Datei, gibt es keinen Fortschritt zu messen; dann gilt nur die Gesamtgrenze, und STDERR sagt es. Die erste
# Zahl bleibt die Gesamtobergrenze, gedacht weit oberhalb des längsten grünen Laufs. Beide Abbrüche enden mit Exit 142 (der Vertrag
# oben); die Dauerzeile nennt im Feld "grund" "stillstand" oder "gesamt". Die Variable wird vor dem Start gelöscht, damit verschachtelte
# Aufrufe sie nicht erben. Probe: tests/zeitgrenze-stillstand.test.js.

use strict;
use warnings;
use POSIX ();
use Time::HiRes ();

my $grenze = shift @ARGV;
defined $grenze && $grenze =~ /^\d+$/
  or die "mit-zeitgrenze: erstes Argument muss die Sekundenzahl sein\n";
shift @ARGV if @ARGV && $ARGV[0] eq '--';
@ARGV or die "mit-zeitgrenze: kein Befehl angegeben\n";
my $stillstand = delete $ENV{VD_ZEITGRENZE_STILLSTAND_S};
if (defined $stillstand && $stillstand ne '') {
  $stillstand =~ /^\d+$/ && $stillstand > 0 or die "mit-zeitgrenze: VD_ZEITGRENZE_STILLSTAND_S muss eine positive Sekundenzahl sein\n";
} else { $stillstand = undef; }

my $kind = fork();
defined $kind or die "mit-zeitgrenze: fork fehlgeschlagen: $!\n";

if ($kind == 0) {
  # Eigene Prozeßgruppe: erst dadurch trifft ein Signal an -PID später ALLE Nachkommen.
  POSIX::setpgid(0, 0);
  exec { $ARGV[0] } @ARGV;
  exit 127;   # exec kam nicht zustande — Befehl nicht startbar
}
# Auch im Elternteil setzen: welcher von beiden zuerst dran ist, hängt am Zufall des
# Zeitscheibens. Schlägt es fehl, weil das Kind schon exec'd hat, ist es bereits gesetzt.
eval { POSIX::setpgid($kind, $kind); 1 };

# DIE GEFÄHRLICHSTE ZEILE DES GANZEN WERKZEUGS: an ein Signal auf -PGID hängt alles, was in
# dieser Gruppe lebt. Wäre die Gruppe falsch bestimmt, nähme sie git mit, das auf den Hook
# wartet — und ein Fehler hier wird nicht rot, er richtet Schaden an. Deshalb wird VOR jedem
# Signal geprüft, dass die Zielgruppe wirklich die des Kindes ist UND nicht die eigene.
# `getpgrp(PID)` ist ein perl-EINGEBAUTER Aufruf. POSIX::getpgid gibt es NICHT — der Versuch
# stirbt mit „getpgid is not a valid POSIX macro" (beim Bau gemessen, 04.09.2026: die erste
# Fassung dieser Härtung brach genau daran und ließ die Kinder am Leben).
my $eigene_gruppe = getpgrp(0);
my $gruppe_sicher = sub {
  my $ziel = eval { getpgrp($kind) };        # 0/undef, wenn das Kind schon weg ist
  return 0 unless defined $ziel && $ziel > 0;
  return 0 if $ziel != $kind;                # Kind sitzt nicht in SEINER eigenen Gruppe
  return 0 if $ziel == $eigene_gruppe;       # niemals die eigene Gruppe
  return 1;
};

my $abgelaufen = 0;
my $grund = 'gesamt';     # 'gesamt' = Gesamtgrenze erreicht, 'stillstand' = keine neue Ausgabe seit $stillstand s
my $extern_beendet = 0;   # 0=kein externes Signal, sonst die Signalnummer (fuer den Exit-Code)

sub gruppe_beenden {
  if ($gruppe_sicher->()) {
    kill('TERM', -$kind);                    # die GRUPPE, nicht den einzelnen Prozeß
    select(undef, undef, undef, 2);          # Gnadenfrist für ein sauberes Ende
    kill('KILL', -$kind) if $gruppe_sicher->();
  } else {
    # Konnte die eigene Gruppe nicht sicher ausgeschlossen werden: NUR den Elternprozeß
    # beenden. Das ist das alte, unvollständige Verhalten — aber es ist harmlos, und
    # Halbheit ist hier besser als ein Signal an die falsche Gruppe.
    kill('TERM', $kind);
    select(undef, undef, undef, 2);
    kill('KILL', $kind);
  }
}

# PROZESSBAUM BEIM ABLAUF (26.09.2026, nach SELBSTTEST-HAENGER-IM-SUITE-AUSSCHNITT): eine Suite stand mit der ganzen
# Gruppe auf 0 % CPU, und als jemand nachsah, lief nichts mehr — worauf welcher Prozess schlief, wusste niemand. Darum wird VOR
# dem Beenden festgehalten, was in der Gruppe lebt: je Prozess Zustand und wchan, und für jeden schlafenden die Pipes, FIFOs und
# Sockets, an denen er hängt. Ziel: $VD_ZEITGRENZE_PROTOKOLL_DIR, sonst `zeitgrenze-protokolle/` im Git-Verzeichnis des
# Arbeitsbaums (nie im Arbeitsbaum selbst), sonst das Temp-Verzeichnis. Der Pfad steht auf STDERR. Scheitert das Sichern, wird
# trotzdem beendet — die Diagnose darf den Abbruch nie aufhalten. Probe: tests/mit-zeitgrenze-prozessbaum.test.js.
sub prozessbaum_sichern {
  eval {
    my $dir = $ENV{VD_ZEITGRENZE_PROTOKOLL_DIR};
    if (!$dir) {
      my $git = `git rev-parse --absolute-git-dir 2>/dev/null`; chomp $git;
      $dir = $git ? "$git/zeitgrenze-protokolle" : ($ENV{TMPDIR} || '/tmp');
    }
    mkdir $dir unless -d $dir;
    my @t = localtime; my $stempel = POSIX::strftime('%Y%m%d-%H%M%S', @t);
    my $datei = "$dir/zeitgrenze-$stempel-pgid$kind.txt";
    open(my $fh, '>', $datei) or die "kann $datei nicht schreiben: $!";
    print $fh ($grund eq 'stillstand' ? "Stillstand: $stillstand s keine neue Ausgabe" : "Zeitgrenze $grenze s gerissen") . ", Gruppe $kind, Befehl: @ARGV\n\n";
    my @alle = `ps -A -o pid=,ppid=,pgid=,stat=,wchan=,etime=,command=`;
    my @gruppe = grep { my @f = split ' ', $_; @f >= 3 && $f[2] == $kind } @alle;
    print $fh "PID PPID PGID STAT WCHAN ETIME COMMAND\n", @gruppe, "\n";
    my @schlafend = map { (split ' ', $_)[0] } grep { my @f = split ' ', $_; ($f[3] // '') =~ /^[SIU]/ } @gruppe;
    if (@schlafend) {
      my @lsof = `lsof -nP -p @{[join(',', @schlafend)]} 2>/dev/null`;
      print $fh "Pipes, FIFOs, Sockets der schlafenden Prozesse (lsof):\n", (grep { /PIPE|FIFO|unix|IPv[46]|COMMAND/ } @lsof);
    }
    close $fh;
    print STDERR "[mit-zeitgrenze] " . ($grund eq 'stillstand' ? 'Stillstand' : 'Zeitgrenze gerissen') . " — Prozessbaum gesichert: $datei\n";
    1;
  } or print STDERR "[mit-zeitgrenze] Prozessbaum nicht gesichert: $@";
}

# Ist das Kind schon fertig, aber noch nicht eingesammelt (die Warteschleife fragt nur alle 0,05 s), zählt sein Ende,
# nicht der Wecker (22.10.2026: auf dem Air fiel die Probe `sleep 1.8` unter der Grenze 2 s; so erklärt sie sich).
my $fertig_status;
$SIG{ALRM} = sub {
  return if $abgelaufen || defined $fertig_status;
  if (waitpid($kind, POSIX::WNOHANG()) == $kind) { $fertig_status = $?; return; }
  $abgelaufen = 1; prozessbaum_sichern(); gruppe_beenden();
};
# Eine geerbte Signalmaske darf weder den Wecker noch den Abbruch von außen schlucken (Nachtrag 21.10.2026, Kopf).
POSIX::sigprocmask(POSIX::SIG_UNBLOCK(), POSIX::SigSet->new(POSIX::SIGALRM(), POSIX::SIGTERM(), POSIX::SIGINT()));
# TERM/INT von aussen: dieselbe Gruppen-Toetung, dann den eigenen Zustand vermerken, statt
# einfach zu sterben und das Kind zurueckzulassen. `waitpid` unten faengt das reaped-Kind danach
# regulaer ab (durch das Signal unterbrochen, EINTR, dann erneut versucht).
for my $sig (qw(TERM INT)) {
  $SIG{$sig} = sub { $extern_beendet = $sig eq 'TERM' ? 15 : 2; gruppe_beenden(); };
}
my $start = Time::HiRes::time();
# LAST UND BELEGUNG ZU BEGINN (20.10.2026): ob zwei Plätze gleichzeitig mehr Durchsatz bringen und wo die
# Lastschwelle liegt, war aus dieser Datei nicht messbar — sie führte weder Last noch Platzbelegung. Jetzt je Lauf die 1-Minuten-Last
# (sysctl vm.loadavg) und die Zahl der Suite-Plätze, die beim Start ein lebender Lauf hielt. Ein Fehler hier ändert nichts am Lauf.
my ($last_start, $belegt_start) = ('null', 'null');
eval {
  # Unter Linux gibt es kein `sysctl vm.loadavg`: dort /proc/loadavg (08.11.2026, der öffentliche Lauf auf ubuntu schrieb null).
  # VD_ZEITGRENZE_OHNE_SYSCTL und VD_ZEITGRENZE_LOADAVG lenken nur die Probe, die den Linux-Weg auf macOS nachfährt.
  # DEZIMALKOMMA (07.12.2026): Ein Rechner mit deutschem Gebietsschema gibt die Last als „{ 1,32 3,00 3,85 }“ aus; gesucht wurde nur
  # der Punkt, und last_start blieb null (zweites Air, Diagnose-Lauf 47802544672). Darum sysctl mit LC_ALL=C, und ein Komma gilt als Punkt.
  my $la = $ENV{VD_ZEITGRENZE_OHNE_SYSCTL} ? '' : `LC_ALL=C sysctl -n vm.loadavg 2>/dev/null`;
  $la =~ s/([0-9]),([0-9])/$1.$2/g;
  if ($la !~ /[0-9]+\.[0-9]+/ && open(my $lf, '<', $ENV{VD_ZEITGRENZE_LOADAVG} || '/proc/loadavg')) { $la = <$lf> // ''; close $lf; }
  $last_start = $1 if $la =~ /([0-9]+\.[0-9]+)/;
  my $dir = $ENV{VD_SUITE_PLATZ_DIR} || (($ENV{HOME} || '') . '/.cache/vivodepot-suite-platz');
  if (opendir(my $dh, $dir)) {
    my $n = 0;
    for my $f (grep { /^platz-\d+\.lock$/ } readdir($dh)) {
      if (open(my $lf, '<', "$dir/$f")) { local $/; my $t = <$lf>; close $lf; $n++ if $t && $t =~ /"pid"\s*:\s*(\d+)/ && kill(0, $1); }
    }
    closedir($dh);
    $belegt_start = $n;
  }
  1;
};
alarm($grenze);

# Warten mit eigener Uhr: das Signal ist der schnelle Weg, die Schleife der sichere. Sie fragt alle 0,05 s, ob das Kind
# fertig ist, und bricht an der Grenze selbst ab, auch wenn kein SIGALRM ankommt.
my $wachuhr = sub { my $t = eval { Time::HiRes::clock_gettime(Time::HiRes::CLOCK_UPTIME_RAW()) }; defined $t ? $t : Time::HiRes::time() };
my $wach_start = $wachuhr->();
# Fortschritt = Größe der Dateien hinter STDOUT und STDERR (Nachtrag 25.11.2026, Kopf). undef = keine reguläre Datei, nichts messbar.
my $ausgabe_groesse = sub {
  my ($n, $regulaer) = (0, 0);
  for my $fh (\*STDOUT, \*STDERR) { my @s = stat($fh); if (@s && -f _) { $n += $s[7]; $regulaer = 1; } }
  return $regulaer ? $n : undef;
};
my $letzte_groesse = defined $stillstand ? $ausgabe_groesse->() : undef;
if (defined $stillstand && !defined $letzte_groesse) {
  print STDERR "[mit-zeitgrenze] HINWEIS: Stillstand nicht messbar (Ausgabe geht in keine Datei) — es gilt nur die Gesamtgrenze $grenze s\n";
  $stillstand = undef;
}
my $letzter_fortschritt = $wach_start;
my ($weg, $status);
while (1) {
  if (defined $fertig_status) { $status = $fertig_status; last; }
  $weg = waitpid($kind, POSIX::WNOHANG());
  if ($weg == $kind) { $status = $?; last; }
  if ($weg == -1 && !$!{EINTR}) { $status = $?; last; }      # Kind schon fort (ECHILD)
  if (!$abgelaufen && $wachuhr->() - $wach_start >= $grenze) { $abgelaufen = 1; prozessbaum_sichern(); gruppe_beenden(); }
  if (!$abgelaufen && defined $stillstand) {
    my $g = $ausgabe_groesse->(); my $jetzt = $wachuhr->();
    if (defined $g && $g != $letzte_groesse) { $letzte_groesse = $g; $letzter_fortschritt = $jetzt; }
    elsif ($jetzt - $letzter_fortschritt >= $stillstand) { $abgelaufen = 1; $grund = 'stillstand'; prozessbaum_sichern(); gruppe_beenden(); }
  }
  select(undef, undef, undef, 0.05);
}
alarm(0);

# DAUER JE BEGRENZTEM SCHRITT (29.09.2026): eine Zeile je Lauf in <gemeinsames Git-Verzeichnis>/vd-zeitgrenzen-dauer.ndjson
# (oder $VD_ZEITGRENZE_DAUER_DATEI). Damit ist messbar, wie nah ein Schritt seiner Grenze kommt — vorher gab es nur
# Protokolle der Abbrueche. Ein echter Lauf ueber 80 % der Grenze meldet sich; ein Abbruch sagt, dass KEIN Test rot war.
# Ein Fehler hier darf den Lauf nie beeinflussen.
sub dauer_schreiben {
  my ($ergebnis) = @_;
  eval {
    my $dauer = sprintf('%.1f', Time::HiRes::time() - $start);
    my $datei = $ENV{VD_ZEITGRENZE_DAUER_DATEI};
    # Probelaeufe aus Tests (Wecker-Selbstproben, hunderte am Tag) schreiben nur in eine ausdruecklich genannte Datei.
    return 1 if !$datei && $ENV{VD_HOOK_SPERRE_JE_PID};
    if (!$datei) {
      my $git = `git rev-parse --path-format=absolute --git-common-dir 2>/dev/null`; chomp $git;
      return 1 unless $git;
      $datei = "$git/vd-zeitgrenzen-dauer.ndjson";
    }
    my $befehl = join(' ', @ARGV); $befehl =~ s/["\\\x00-\x1f]//g; $befehl = substr($befehl, 0, 160);
    my $quelle = $ENV{VD_HOOK_SPERRE_JE_PID} ? 'test' : 'echt';
    my $zeit = POSIX::strftime('%Y-%m-%dT%H:%M:%S', localtime);
    my $grund_feld = $ergebnis eq 'zeitgrenze' ? $grund : '';
    my $stillstand_feld = defined $stillstand ? $stillstand : 'null';
    my $anteil = $grenze > 0 ? sprintf('%.2f', $dauer / $grenze) : '0';
    open(my $fh, '>>', $datei) or return 1;
    print $fh qq({"zeit":"$zeit","grenze_s":$grenze,"dauer_s":$dauer,"anteil":$anteil,"ergebnis":"$ergebnis","grund":"$grund_feld","stillstand_s":$stillstand_feld,"quelle":"$quelle","last_start":$last_start,"plaetze_belegt_start":$belegt_start,"befehl":"$befehl"}\n);
    close $fh;
    if ($quelle eq 'echt' && $ergebnis ne 'zeitgrenze' && $grenze > 0 && $dauer > 0.8 * $grenze) {
      print STDERR "[mit-zeitgrenze] HINWEIS: $dauer s = " . int(100 * $dauer / $grenze) . " % der Grenze $grenze s (ueber 80 %) — Grenze messen, bevor sie reisst: $befehl\n";
    }
    1;
  };
}
my $ergebnis = $abgelaufen ? 'zeitgrenze' : $extern_beendet ? 'abgebrochen' : (($status & 127) == 0 && ($status >> 8) == 0) ? 'gruen' : 'rot';
dauer_schreiben($ergebnis);
if ($abgelaufen && $grund eq 'stillstand') {
  print STDERR "[mit-zeitgrenze] STILLSTAND: $stillstand s keine neue Ausgabe — der Lauf hing und wurde beendet. Das ist KEIN roter Test; der Prozessbaum zeigt, worauf er wartete.\n";
} elsif ($abgelaufen) {
  print STDERR "[mit-zeitgrenze] ZEITGRENZE $grenze s GERISSEN — das ist KEIN roter Test, sondern ein Abbruch nach Zeit. Erst die Last und die Dauer messen (vd-zeitgrenzen-dauer.ndjson), nicht den Code reparieren.\n";
}

exit 142 if $abgelaufen;
exit(128 + $extern_beendet) if $extern_beendet;
exit($status >> 8)        if ($status & 127) == 0;
exit(128 + ($status & 127));
