# Tennis Tracker – Benutzerhandbuch

Tennis-Matches auf der **Amazfit GTR 3** mitzählen: Spielstand, Aufschlag,
Kategorie jedes Punktes (Ass, Winner, Fehler …), Statistik pro Match und
über alle Matches, Export in ein Google Sheet.

- [1. Installieren und aktualisieren](#1-installieren-und-aktualisieren)
- [2. Startmenü](#2-startmenü)
- [3. Neues Match starten](#3-neues-match-starten)
- [4. Während des Matches](#4-während-des-matches)
- [5. Match pausieren oder beenden](#5-match-pausieren-oder-beenden)
- [6. Statistik](#6-statistik)
- [7. Export nach Google Sheets](#7-export-nach-google-sheets)
- [8. Zählregeln](#8-zählregeln)
- [9. Tipps und Probleme](#9-tipps-und-probleme)
- [10. Handy-App (Android)](#10-handy-app-android)

---

## 1. Installieren und aktualisieren

Die App wird über den Entwicklermodus der Zepp App installiert.

**Einmalig auf dem Handy:** Zepp App → *Profil → Einstellungen → Über* →
7× auf das Zepp-Logo tippen. Damit ist der Entwicklermodus aktiv.

**Installieren / Update** (am PC im Projektordner):

```powershell
zeus preview
```

GTR 3 auswählen → es erscheint ein QR-Code. In der Zepp App:
*Profil → GTR 3 → Developer Mode → Scan* → QR-Code scannen. Die neue Version
ersetzt die alte, gespeicherte Matches bleiben erhalten.

---

## 2. Startmenü

| Button | Funktion |
|---|---|
| **Fortsetzen** | Offenes (pausiertes) Match weiterspielen |
| **Neues Match** | Neues Match einrichten |
| **Statistik** | Liste aller beendeten Matches, Summen, Export |

---

## 3. Neues Match starten

Fünf kurze Schritte, je ein Tipp:

1. **Gegner** – einen der zuletzt gespielten Gegner wählen, *Neuer Name*
   oder *Ohne Name*.
2. **Name eingeben** (nur bei *Neuer Name*) – Buchstaben antippen.
   `_` = Leerzeichen, `<` = letztes Zeichen löschen, dann **Fertig**.
   Wortanfänge werden automatisch großgeschrieben, max. 16 Zeichen.
   Keine Umlaute: *Müller* → *Mueller*.
3. **Format**
   - *1 Satz*
   - *2 Sätze + MTB* – bei 1:1 Sätzen entscheidet ein Match-Tiebreak bis 10
   - *Best of 3* – der 3. Satz wird voll ausgespielt
   - *Nur Match-TB* – das ganze Match ist ein Match-Tiebreak bis 10
4. **Einstand** – *Mit Vorteil* oder *No-Ad* (bei 40:40 entscheidet ein
   Punkt). Entfällt bei *Nur Match-TB*.
5. **Wer schlägt auf?** – *Ich* oder der Gegner. Danach geht es sofort los.

> Ist noch ein Match offen, wird es beim Start des neuen automatisch als
> *abgebrochen* gespeichert – es geht nichts verloren.

---

## 4. Während des Matches

```
        6:4  3:2            ← Sätze / aktueller Satz (TB = Tiebreak)
   ICH (A)     HUBER        ← (A) gelb = schlägt auf
  ┌────────┐ ┌────────┐
  │   30   │ │   15   │    ← Spielstand 0/15/30/40/AD
  └────────┘ └────────┘
       [  UNDO  ]
```

### Punkte zählen

| Eingabe | Wirkung |
|---|---|
| Linke Hälfte (blau) antippen **oder** obere Taste kurz | Punkt für mich |
| Rechte Hälfte (rot) antippen **oder** untere Taste kurz | Punkt für den Gegner |
| **UNDO** | letzten Punkt zurücknehmen |

Der Punkt zählt **sofort beim Berühren**, die Uhr vibriert kurz.
UNDO vibriert länger, damit man es unterscheidet. Spielstand, Spiele, Sätze,
Tiebreaks und der Aufschlagwechsel laufen automatisch.

### Fragen nach dem Punkt

Nach jedem Punkt fragt die Uhr nacheinander bis zu drei Dinge. Jede Frage
darf man auslassen.

**1. Aufschlag** (3 Sekunden): **1. Aufschlag** oder **2. Aufschlag**. Hat
der Rückschläger den Punkt gewonnen, gibt es zusätzlich **Doppelfehler**
(rot); damit ist der Punkt fertig.

**2. Kategorie** (6 Sekunden). Angeboten wird nur, was zur Situation passt:

| Punkt gewinnt … | Auswahl |
|---|---|
| der Aufschläger | Ass · Service-Winner · Winner · UE/FE des Rückschlägers |
| der Rückschläger | Winner · UE/FE des Aufschlägers (Doppelfehler nur, wenn Frage 1 ausgelassen wurde) |

*UE* = Unforced Error (unerzwungener Fehler), *FE* = Forced Error
(erzwungener Fehler). „UE Gegner“ heißt: der Gegner hat den Fehler gemacht.

**3. Schlag** (3 Sekunden, nur nach Winner, UE oder FE): **Vorhand**
(links), **Rückhand** (rechts) oder **Volley / Smash** (darunter; ein
Smash zählt als Volley). Gemeint ist der Schlag, der den Punkt
beendet hat – beim Winner der des Gewinners, beim Fehler der des Spielers,
der ihn gemacht hat.

- **Nichts wählen** ist erlaubt: nach Ablauf des Countdowns (`OK 3 … 1`)
  geht es ohne diese Angabe weiter. Der Punkt zählt trotzdem überall mit,
  nur nicht bei 1./2. Aufschlag bzw. Vorhand/Rückhand/Volley.
- **OK** überspringt die Frage sofort.
- **UNDO** nimmt den gerade gezählten Punkt zurück (z. B. falsche Seite).
- Ein **Tastendruck** zählt direkt den nächsten Punkt.

### Display

Die App hält das Display bis zu 30 Minuten an und bleibt auch geöffnet,
wenn es sich ausschaltet. Beim Aufwachen siehst du wieder den Spielstand.
Alles wird **nach jedem Punkt gespeichert** – auch bei Absturz oder leerem
Akku ist der Stand nicht verloren.

### Weitere Tasten

| Eingabe | Wirkung |
|---|---|
| Obere Taste **lang** | Statistik des laufenden Matches (Taste oder Wischen → zurück) |
| Untere Taste **lang** | Menü (siehe 5.) |
| Wischen nach rechts | gesperrt, damit man das Match nicht versehentlich verlässt |

---

## 5. Match pausieren oder beenden

Untere Taste **lang** drücken → Menü:

- **Weiterspielen** – Menü schließen.
- **Pausieren** – Match verlassen. Es bleibt offen; im Startmenü mit
  **Fortsetzen** weiterspielen.
- **Match beenden** → Sicherheitsfrage → **Ja, beenden**. Das Match wird
  mit dem aktuellen Stand als *abgebrochen* gespeichert und die Statistik
  angezeigt. Ein Match ohne Punkte wird einfach verworfen.

Ein Match, das regulär zu Ende gespielt wird, wird automatisch gespeichert
und die Statistik öffnet sich. Wer den Matchball per UNDO zurücknimmt, kann
weiterspielen.

---

## 6. Statistik

Startmenü → **Statistik** → Match-Liste (neueste oben):

| Farbe | Bedeutung | Anzeige rechts |
|---|---|---|
| grün | Sieg | gewonnene Sätze, z. B. `2:1` |
| rot | Niederlage | gewonnene Sätze |
| grau | abgebrochen | Stand beim Abbruch, z. B. `6:4 3:2` |

- **Filter** – wechselt zwischen *Alle*, *Vollständig*, *Abgebrochen*.
- **Summe** – zusammengerechnete Statistik aller Matches im Filter, mit
  Anzahl Siege / Niederlagen / Abbrüche.
- **Match antippen** – Statistik dieses Matches mit Datum, Gegner, Format
  und Satzstand.
- **Export** – siehe 7.
- **Löschen** – z. B. Test-Matches entfernen: Match antippen →
  **Ja, löschen**. Mehrere nacheinander möglich, **Fertig** beendet.
  Das Match ist danach auf der Uhr endgültig weg (auch aus der Summe).
  Im Google Sheet bleibt die Zeile stehen – dort die Zeile von Hand
  löschen (Rechtsklick auf die Zeilennummer → *Zeile löschen*). Ein
  gelöschtes Match kommt durch *Alle senden* nicht zurück.

### Werte

| Zeile | Bedeutung |
|---|---|
| Punkte | gewonnene Punkte |
| Aufschlag gew. | % der Punkte bei eigenem Aufschlag gewonnen |
| Return gew. | % der Punkte bei gegnerischem Aufschlag gewonnen |
| Asse, Doppelfehler, Service-Winner | beim eigenen Aufschlag |
| Winner | Gewinnschläge |
| Unforced / Forced Err. | **eigene** Fehler |
| Ohne Kategorie | gewonnene Punkte, für die keine Kategorie gewählt wurde |
| 1. Aufschlag | Anteil der Punkte mit 1. Aufschlag (nur Punkte, bei denen 1./2. gewählt wurde) |
| Pkt. 1./2. Aufschl. | % der Punkte nach eigenem 1. bzw. 2. Aufschlag gewonnen |
| Ret. 1./2. Aufschl. | % der Punkte gegen den 1. bzw. 2. Aufschlag des Gegners gewonnen |
| Aufschlagsp. | gewonnene / gespielte Aufschlagspiele (ohne Tiebreaks) |
| Breakbälle | verwertete / erspielte Breakbälle |
| Winner, UE, FE VH/RH | Anzahl mit Vorhand / Rückhand |
| Volley W/UE/FE | Winner / Unforced / Forced Errors mit Volley oder Smash |

---

## 7. Export nach Google Sheets

Die Uhr schickt die Matches über die Zepp App an ein Google Apps Script,
das sie in ein Google Sheet in **deinem Google Drive** schreibt
(Tabellenblatt `Matches`, eine Zeile pro Match).

### Einmalige Einrichtung

1. In Google Drive ein **neues Google Sheet** anlegen.
2. Im Sheet: *Erweiterungen → Apps Script*. Den vorhandenen Code löschen und
   den Inhalt von [`apps-script/Code.gs`](../apps-script/Code.gs) einfügen.
3. In der Zeile `var TOKEN = "HIER-GEHEIMES-WORT-EINTRAGEN";` ein eigenes
   geheimes Wort eintragen. Speichern.
4. *Bereitstellen → Neue Bereitstellung* → Zahnrad → **Web-App**.
   *Ausführen als:* **Ich**, *Zugriff:* **Jeder** → *Bereitstellen*.
   Google fragt nach Zugriff auf dein Konto; bei „App nicht überprüft“ →
   *Erweitert → Weiter* (es ist dein eigenes Script).
5. Die **Web-App-URL** kopieren (endet auf `/exec`). Zum Testen im Browser
   öffnen – es muss „Tennis Tracker Export bereit“ erscheinen.
6. **Zepp App** → *Profil → GTR 3 → App-Einstellungen → Tennis Tracker* →
   **Script-URL** und **Token** eintragen.

> URL und Token zusammen erlauben das Schreiben in dein Sheet. Nicht
> weitergeben und nicht in ein öffentliches Repository einchecken.

### Exportieren

Auf der Uhr: **Statistik → Export**

- **Neue senden** – nur Matches seit dem letzten Export.
- **Alle senden** – alle Matches. Schon vorhandene Zeilen werden
  aktualisiert, nicht doppelt angelegt; das ist also jederzeit möglich.

Die Zepp App muss auf dem Handy laufen (Bluetooth + Internet). Am Ende
zeigt die Uhr z. B. „Fertig: 3 neu, 0 aktualisiert“. Der letzte Status
steht auch in den App-Einstellungen in der Zepp App unter *Letzter Export*.

### Im Sheet auswerten

Die Spalten heißen z. B. `datum`, `gegner`, `status`, `ergebnis`, `stand`,
`punkte_ich`, `punkte_geg`, `asse_ich`, `unforced_geg` … (vollständige
Liste in der [README](../README.md#spalten-vertrag-zwischen-uhr-und-apps-script)).
Prozentwerte selbst berechnen, z. B. Aufschlagpunkte gewonnen:
`= aufschlag_gew_ich / aufschlag_pkt_ich`. Eigene Auswertungen am besten
auf einem **eigenen Tabellenblatt** anlegen; das Blatt `Matches` wird vom
Script beschrieben.

### Statistik-Blatt

Nach dem Einfügen von `Code.gs` das Sheet neu laden. Oben erscheint das
Menü **🎾 Tennis → Statistik-Blatt erstellen / neu aufbauen** (beim ersten
Mal fragt Google nach der Berechtigung). Es legt das Blatt **Statistik** an:

- **Filter:** Gegner, Von/Bis (Datum, leer = ohne Grenze), Status
  (alle / nur vollständige / nur abgebrochene).
- **Match:** Auswahlliste mit allen Matches im Filter, neueste oben.
  Bei **Alle (Summe)** werden alle Matches im Filter zusammengezählt, mit
  zusätzlicher Spalte *Ø pro Match*. Wird ein Filter geändert, springt die
  Auswahl automatisch auf *Alle (Summe)* zurück.
- **Aufbau:** alles untereinander in einer Spalte, damit es auch auf dem
  Handy gut lesbar ist. Ganz oben eine Tabelle mit allen **Performance
  Ratings** von dir und vom Gegner – Gesamt (groß), Serve, Return,
  Vorhand, Rückhand – und rechts daneben Matches (davon abgebrochen),
  Siege : Niederlagen und Siegquote. Darunter folgen die Tabellen.
- **Tabellen Ich vs. Gegner:**
  - *Punkte:* gewonnene Punkte mit Anteil in Klammern, gewonnene Sätze.
  - *Aufschlag:* Aufschlagpunkte gewonnen, 1. Aufschlag im Feld, Punkte
    nach 1. und nach 2. Aufschlag, Aufschlagspiele gewonnen, Breakbälle
    abgewehrt (jeweils z. B. `18/30 (60%)`), Asse, Service-Winner,
    Doppelfehler.
  - *Return:* Returnpunkte gewonnen, Punkte gegen 1. und gegen 2.
    Aufschlag, Returnspiele gewonnen, Breakbälle verwertet.
  - *Gewinnschläge & Fehler:* Winner, Unforced Errors, Forced Errors,
    jeweils gesamt und darunter Vorhand, Rückhand und Volley/Smash;
    Ohne Kategorie.
  - *Bilanz:* Gewinnschläge vs. Fehler, Winner : UE, Performance Rating.
- **Serve und Return Rating (0–10):** wie die ATP-Ratings, geteilt durch
  40. Serve = % 1. Aufschlag im Feld + % Punkte nach 1. Aufschlag + %
  Punkte nach 2. Aufschlag + % gewonnene Aufschlagspiele + Ø Asse − Ø
  Doppelfehler pro Match. Return = % Punkte gegen 1. Aufschlag + % gegen 2.
  Aufschlag + % gewonnene Returnspiele + % verwertete Breakbälle. Return
  liegt dadurch immer deutlich unter Serve. „–“ bei weniger als 5 Punkten
  mit Angabe 1./2. Aufschlag oder ohne Aufschlag- bzw. Returnspiel.
- **Vorhand und Rückhand Rating (0–10):** 10 × Winner / (Winner +
  Unforced Errors) mit diesem Schlag; „–“ unter 5.
- Werte zu 1./2. Aufschlag, Spielen, Breakbällen und Vorhand/Rückhand/Volley
  gibt es erst für Matches ab App-Version 0.6.0 (vorher 0 bzw. „–“).
- **Performance Rating Gesamt (0–10):** wie gut jemand gespielt hat, gemessen an
  Gewinnschlägen gegen eigene Fehler, angelehnt an die *Aggressive Margin*.
  Plus = Ass + Service-Winner + Winner + vom Gegner erzwungene Fehler (FE),
  Minus = Doppelfehler + Unforced Errors, Wert = 10 × Plus / (Plus + Minus).
  10 = nur Gewinnschläge, 0 = nur eigene Fehler, 5 = gleich viele. Eigene
  Forced Errors zählen nicht als Minus, sie sind schon das Plus des Gegners.
  Bei weniger als 5 Plus-/Minuspunkten steht „–“. In der Summe wird über
  alle Schläge gerechnet (lange Matches zählen stärker).
- **Woher kommen meine Punkte / wodurch verliere ich Punkte:** unter der
  Bilanz, Anteile eigener Gewinnschläge und gegnerischer Fehler, jeweils
  mit Ringdiagramm direkt unter der Tabelle.

Alles sind Formeln: neu exportierte Matches erscheinen sofort. Die
Hilfsblätter `_Listen` und `_Auswahl` sind ausgeblendet und dürfen nicht
gelöscht werden. *Neu aufbauen* setzt das Blatt Statistik zurück (eigene
Änderungen darauf gehen verloren).

Wird `Code.gs` später geändert: *Bereitstellen → Bereitstellungen verwalten
→ Bearbeiten → Version: Neue Version*. Die URL bleibt gleich.

---

## 8. Zählregeln

- **Spiel:** 0, 15, 30, 40, Spiel. Mit Vorteil: bei 40:40 Einstand / Vorteil
  bis zwei Punkte Vorsprung. No-Ad: bei 40:40 entscheidet ein Punkt.
- **Satz:** 6 Spiele mit zwei Vorsprung (6:4, 7:5); bei 6:6 Tiebreak bis 7
  mit zwei Punkten Vorsprung.
- **Match-Tiebreak:** bis 10 mit zwei Punkten Vorsprung, zählt als Satz.
- **Aufschlag:** wechselt jedes Spiel. Im Tiebreak schlägt der erste
  Spieler einen Punkt auf, danach jeweils zwei. Wer im Tiebreak zuerst
  returniert hat, schlägt im nächsten Satz zuerst auf.
- Seitenwechsel werden nicht angezeigt.

---

## 9. Tipps und Probleme

| Problem | Lösung |
|---|---|
| Falsche Seite getippt | sofort **UNDO** (auch in der Kategorie-Auswahl) |
| Kategorie falsch gewählt | **UNDO** und den Punkt neu zählen |
| App versehentlich verlassen | Startmenü → **Fortsetzen** |
| Export: „Keine Script-URL …“ | Einrichtung Schritt 6 |
| Export: „Token falsch“ | Token in Zepp App und `Code.gs` vergleichen (Groß-/Kleinschreibung) |
| Export: „Keine Antwort vom Handy“ | Zepp App öffnen, Bluetooth prüfen, erneut senden |
| Export: „Handy ohne Internet?“ | Internetverbindung des Handys prüfen |
| Akku | Display bleibt während des Matches an; nach dem Match die App verlassen |

Gespeichert wird nur auf der Uhr (und nach dem Export im Google Sheet).
Wird die App auf der Uhr deinstalliert, sind nicht exportierte Matches weg –
vorher **Alle senden**.

---

## 10. Handy-App (Android)

Dieselbe App fürs Handy: Matches zählen (gleiche Regeln und Fragen wie auf
der Uhr), Match-Liste mit Filter, Summe und Einzelstatistik. Die Liste
zeigt **alle Matches aus dem Google Sheet** – also auch die von der Uhr –
plus die am Handy getrackten (Markierung *Handy*).

### Installieren

Startseite: `https://christophpernul.github.io/tennis-match-tracker/`.
Dort gibt es zwei Wege, beide mit denselben Funktionen:

**Android-App (APK)** – eine normale App:

1. Auf der Startseite **Android-App (APK)** antippen und herunterladen.
2. Die Datei öffnen. Beim ersten Mal fragt Android, ob Chrome Apps
   installieren darf → *Einstellungen → Unbekannte Apps installieren* erlauben.
   Play Protect warnt eventuell, weil die App nicht aus dem Play Store kommt
   → *Trotzdem installieren*.
3. **Update:** neue APK von der Startseite genauso installieren. Die Daten
   (Matches, Script-URL, Token) bleiben erhalten.

**Web-App** – ohne Installation einer APK:

1. In **Chrome** *Web-App öffnen* (`…/tennis-match-tracker/web/`).
2. Chrome-Menü (⋮) → **App installieren** bzw. **Zum Startbildschirm
   hinzufügen**. Updates kommen automatisch (nach einer neuen Version die App
   zweimal öffnen).

APK und Web-App speichern getrennt voneinander. Wer wechselt, trägt
Script-URL und Token neu ein; alles, was im Sheet ist, erscheint danach
wieder. Nur eine von beiden zu benutzen ist am übersichtlichsten.

### Mit dem Google Sheet verbinden

1. **Apps Script aktualisieren** (einmalig, nötig für das Lesen und Löschen):
   im Sheet *Erweiterungen → Apps Script*, den Code durch die neue
   [`apps-script/Code.gs`](../apps-script/Code.gs) ersetzen, dein Token
   wieder eintragen, speichern. Dann *Bereitstellen → Bereitstellungen
   verwalten → Bearbeiten (Stift) → Version: Neue Version → Bereitstellen*.
   Die URL bleibt gleich, die Uhr exportiert unverändert weiter.
2. In der Handy-App **Einstellungen** → dieselbe **Script-URL** und dasselbe
   **Token** wie in der Zepp App eintragen → **Speichern & synchronisieren**.

Unten auf der Start- und Listenseite steht der letzte Sync, z. B.
„05.12. 18:30 24 Matches im Sheet“.

### Bedienung

| Uhr | Handy |
|---|---|
| Tippen links/rechts, obere/untere Taste | blaue / rote Hälfte antippen |
| UNDO | **UNDO** unten |
| obere Taste lang (Statistik) | **Statistik** oben links, Zurück führt ins Match |
| untere Taste lang (Menü) | **Menü** oben rechts: Weiterspielen · Pausieren · Match beenden |
| Buchstabenraster für den Namen | Tastatur, zuletzt gespielte Gegner (auch von der Uhr) |

Fragen nach dem Punkt (1./2. Aufschlag, Kategorie, Vorhand/Rückhand/Volley),
Countdowns, Ablauf bei Matchende, Fortsetzen, Löschmodus und Summe sind wie
auf der Uhr. Das Display bleibt während des Matches an; das Handy vibriert
bei jedem Punkt.

### Synchronisieren

- Am Handy getrackte Matches werden **nach Matchende automatisch** ins Sheet
  geschrieben (gleiche Spalten wie der Uhr-Export). Ohne Internet bleiben
  sie am Handy und werden beim nächsten Öffnen gesendet („… wartend“).
- Die Liste lädt die Matches aus dem Sheet beim Öffnen; **Sync** in der
  Liste lädt sofort neu. Uhr-Matches erscheinen also erst, wenn die Uhr
  exportiert hat (Statistik → Export).
- **Löschen** am Handy löscht das Match am Handy **und im Sheet**. Auf der
  Uhr bleibt es gespeichert; *Alle senden* auf der Uhr bringt es zurück.

| Meldung | Lösung |
|---|---|
| „Keine Verbindung zum Script“ | URL prüfen (endet auf `/exec`), Internet prüfen |
| „Token falsch“ | Token wie in `Code.gs` eintragen |
| „Apps Script zu alt …“ | Schritt 1 oben: neue `Code.gs` + **neue Version** bereitstellen |

Am Handy getrackte Matches liegen im Speicher von Chrome. *Browserdaten
löschen* für die Seite löscht sie – was schon im Sheet ist, kommt beim
nächsten Sync zurück.
