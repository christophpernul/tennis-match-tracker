# Tennis Match Tracker (Zepp OS 1.0, Amazfit GTR 3)

Mini Program für die Amazfit GTR 3 (Zepp OS 1.0, 454×454, deviceSource 226/227).
Nutzt die 1.0-API (`hmUI`, `hmApp`, `hmFS`, `hmSetting`), **nicht** die 2.0/3.x-API.

**Bedienung für Spieler: [Benutzerhandbuch](docs/BENUTZERHANDBUCH.md).**
Diese README ist die technische Doku (Setup, Datenformat, Struktur).

## Stand

| Schritt | Inhalt | Status |
|---|---|---|
| 1 | Hello World – Toolchain | auf Gerät bestätigt |
| 2 | Zwei-Tasten-Zähler, Undo, Screen-Keep | auf Gerät bestätigt |
| 3 | Matchformat, Zählregeln, Kategorien, Persistenz, Statistik | auf Gerät bestätigt, Regeln per Unit-Test geprüft |
| 4 | Gegnername, Match beenden/pausieren, Match-Verlauf mit Filter und Summe | auf Gerät bestätigt |
| 5 | Export per QR-Code | verworfen: QRCODE-Widget bei 280 px fehlerhaft (200 px ok), Export-Codes weiß/Absturz; Längengrenze nicht weiter untersucht |
| 6 | Export per Side Service → Google Apps Script → Google Sheet | auf Gerät bestätigt, Apps Script per Test geprüft |
| 7 | Fragen 1./2. Aufschlag und Vorhand/Rückhand/Volley, Spiele und Breakbälle, neue Export-Spalten (0.6.0) | Build ok, Logik per Unit-Test geprüft, Test auf Gerät offen |
| 8 | Handy-App (Web-App für Android): Tracken, Liste, Statistik, Sync mit dem Google Sheet | im Browser gegen Fake-Apps-Script getestet, Sync-Logik per Unit-Test, Test auf dem Handy offen |
| 9 | Android-APK (WebView-Hülle um die Web-App), gebaut und veröffentlicht über GitHub Actions/Pages | Build in GitHub Actions, Test auf dem Handy offen |

## Setup

```powershell
npm i @zeppos/zeus-cli -g
npm install
zeus login
zeus build      # nur bauen -> dist/*.zab
zeus preview    # baut + zeigt QR-Code
npm test        # Unit-Tests: Zählregeln, Speicher, Export, Apps Script (Node)
```

Eigene Werte (Script-URL, Token, Deployment-ID) gehören in `.env`; die Datei
ist in `.gitignore` und wird nie committet (das Repository ist öffentlich).
In `apps-script/Code.gs` bleibt im Repo immer der Platzhalter für `TOKEN`.

Falls `zeus` nicht gefunden wird: `%APPDATA%\npm` zum Benutzer-PATH hinzufügen
und VS Code neu starten.

Auf dem Handy (Zepp App):
1. Profil → Einstellungen → Über → 7× aufs Zepp-Icon tippen (Developer Mode).
2. Profil → GTR 3 → Developer Mode → Scan → QR-Code von `zeus preview` scannen.

## Bedienung

**Start**: *Fortsetzen* (offenes Match), *Neues Match*, *Statistik* (Match-Verlauf).

**Neues Match** (je ein Tipp pro Schritt):
1. Gegner: *Neuer Name* · zuletzt gespielte Gegner · *Ohne Name*
2. (bei *Neuer Name*) Buchstabenraster A–Z, `_` = Leerzeichen, `<` = löschen,
   *Fertig*. Wortanfänge werden automatisch groß geschrieben, max. 16 Zeichen,
   keine Umlaute (ü → ue).
3. Format: 1 Satz · 2 Sätze + MTB · Best of 3 · Nur Match-TB
4. Einstand: Mit Vorteil · No-Ad (entfällt bei „Nur Match-TB“)
5. Wer schlägt auf? Ich · Gegner

Ist beim Start eines neuen Matches noch ein offenes Match mit Punkten
gespeichert, wird es automatisch als *abgebrochen* archiviert.

**Match-Screen**

| Eingabe | Wirkung |
|---|---|
| Tippen linke Hälfte (blau) / obere Taste kurz | Punkt Ich |
| Tippen rechte Hälfte (rot) / untere Taste kurz | Punkt Gegner |
| UNDO | letzten Punkt zurücknehmen |
| Obere Taste lang | Statistik (Taste/Wischen → zurück zum Match) |
| Untere Taste lang | Menü: *Weiterspielen* · *Pausieren* · *Match beenden* |
| Wisch nach rechts | blockiert |

**Menü**: *Pausieren* verlässt das Match, es bleibt offen und kann über
*Fortsetzen* weitergespielt werden. *Match beenden* fragt nach
(„Ja, beenden“ liegt bewusst an anderer Stelle als „Match beenden“),
archiviert das Match als *abgebrochen* mit aktuellem Stand und zeigt die
Statistik. Ein Match ohne Punkte wird verworfen. Untere Taste lang schließt
das Menü wieder.

Ein regulär beendetes Match wird automatisch archiviert. UNDO auf den
Matchball holt es aus dem Archiv zurück.

**Statistik → Match-Liste**: neueste zuerst, grün = Sieg, rot = Niederlage,
grau = abgebrochen. Vollständige Matches zeigen die Sätze (`2:1`),
abgebrochene den Stand beim Abbruch (`1:0`, `6:4 3:2`). *Filter* wechselt Alle → Vollständig →
Abgebrochen. *Summe* zeigt die zusammengerechnete Statistik der gefilterten
Matches (Siege/Niederlagen/Abbrüche), ein Tipp auf ein Match dessen
Einzelstatistik mit Datum, Gegner und Format. *Löschen* schaltet in einen
Löschmodus: Match antippen → *Ja, löschen* entfernt es endgültig von der Uhr
(Index, `m_<id>.json` und ggf. `match.json`); im Google Sheet wird die Zeile
von Hand gelöscht.

Oben: Satzstand, z. B. `6:4  3:2` (`TB` im Tiebreak, `MTB` im Match-Tiebreak).
Gelbes `(A)` am Namen = Aufschlag. Große Zahlen = Spielstand (0/15/30/40/AD,
im Tiebreak Punkte).

**Fragen nach jedem Punkt**: Der Punkt zählt sofort, danach fragt ein
Overlay nacheinander:

1. **Aufschlag** (3 s): `1. Aufschlag` / `2. Aufschlag`, beim Punkt für den
   Rückschläger zusätzlich `Doppelfehler` (beendet die Fragen) → `s: 1|2`.
2. **Kategorie** (6 s), wie bisher:

   | Punkt für … | Optionen |
   |---|---|
   | Aufschläger | Ass, Service-W., Winner, UE/FE des Rückschlägers |
   | Rückschläger | Winner, UE/FE des Aufschlägers (Doppelf. nur ohne Antwort auf 1.) |

3. **Schlag** (3 s, nur nach Winner/UE/FE): `Vorhand` / `Rückhand` / `Volley / Smash`
   → `h: "vh"|"rh"|"vo"` (Smash zählt als Volley)
   (Schlag, der den Punkt beendet: Winner des Gewinners, Fehler des Verlierers).

`OK` oder Ablauf des Countdowns überspringt die Frage (Aufschlag → weiter zur
Kategorie, sonst Ende). Der Punkt zählt trotzdem in allen Gesamtwerten, nur
nicht bei 1./2. Aufschlag bzw. Vorhand/Rückhand/Volley. `UNDO` nimmt den Punkt
zurück, ein neuer Punkt (Taste) schließt das Overlay ebenfalls.

Tasten auf der GTR 3 gemessen: obere Taste `HOME` = 36, untere `SHORTCUT` = 93,
kurzer Klick = Aktion 1.

## Export nach Google Sheets

Weg: Uhr → Bluetooth → Side Service in der Zepp App (Handy) → HTTPS →
Google Apps Script → Tabellenblatt `Matches`.

### Einmalige Einrichtung

1. **Google Sheet anlegen** (beliebiger Name) → *Erweiterungen → Apps Script*.
2. Den Inhalt von [`apps-script/Code.gs`](apps-script/Code.gs) komplett
   einfügen (vorhandenen Code ersetzen).
3. Oben `var TOKEN = "HIER-GEHEIMES-WORT-EINTRAGEN";` durch ein eigenes
   geheimes Wort ersetzen, speichern.
4. *Bereitstellen → Neue Bereitstellung* → Typ *Web-App*:
   *Ausführen als*: **Ich**, *Zugriff*: **Jeder** → *Bereitstellen*,
   Google-Konto autorisieren (Warnung „App nicht überprüft“ → *Erweitert →
   Weiter*, es ist dein eigenes Script). Die **Web-App-URL** (endet auf
   `/exec`) kopieren.
   Test: URL im Browser öffnen → `{"ok":true,"info":"Tennis Tracker Export bereit"}`.
5. **Zepp App** → Profil → GTR 3 → App-Einstellungen (bzw. *App-Liste*) →
   *Tennis Tracker* → **Script-URL** und **Token** eintragen.

Wird `Code.gs` später geändert: *Bereitstellungen verwalten → Bearbeiten →
Version: Neue Version*, sonst läuft die alte Version weiter (URL bleibt gleich).

### Export auf der Uhr

Statistik → *Export* → **Neue senden** oder **Alle senden**. Die Zepp App
muss auf dem Handy laufen (Bluetooth verbunden, Internet).

- **Neue** = Matches, die nach dem letzten erfolgreichen Export gestartet
  wurden. **Alle** = alle Matches (unabhängig vom Listenfilter).
- Gesendet wird in Paketen zu 10 Matches; nach jedem Paket merkt sich die
  Uhr den Fortschritt.
- Das Script schreibt eine Zeile pro Match. Ist die `id` schon im Sheet,
  wird die Zeile **aktualisiert** statt doppelt angelegt. *Alle senden* ist
  also jederzeit gefahrlos.
- Ergebnis auf der Uhr: „Fertig: x neu, y aktualisiert“. Der letzte Status
  steht auch in den App-Einstellungen in der Zepp App („Letzter Export“).

Fehlermeldungen: *Keine Script-URL* → Schritt 5; *Token falsch* → Token in
Zepp App und `Code.gs` vergleichen; *Keine Antwort vom Handy* → Zepp App
öffnen, Bluetooth prüfen.

### Spalten (Vertrag zwischen Uhr und Apps Script)

Definiert in `utils/export.js` (`EXPORT_COLUMNS`). Neue Spalten nur hinten
anhängen, bestehende nie umbenennen oder umsortieren. `id` ist eindeutig
(Matchstart in ms) und verhindert doppelte Zeilen. Neue Spalten aus einer
späteren App-Version hängt das Script automatisch hinten an.

| Spalte | Inhalt |
|---|---|
| `id` | eindeutige Match-ID (Startzeit, ms seit 1970) |
| `datum` | Matchstart, Ortszeit `2026-11-20 14:30` |
| `gegner` | Name oder leer |
| `format` | `1 Satz`, `2 Saetze + MTB`, `Best of 3`, `Match-TB` |
| `einstand` | `Ad` oder `No-Ad` |
| `status` | `vollstaendig` oder `abgebrochen` |
| `ergebnis` | `Sieg`, `Niederlage`, leer bei Abbruch |
| `stand` | Satzstand, z. B. `6:4 3:6 [10:7]`, bei Abbruch Stand zum Zeitpunkt |
| `saetze_ich`, `saetze_geg` | gewonnene Sätze |

Danach jeweils als Paar `<name>_ich`, `<name>_geg` (Anzahl, ganze Zahlen):

| name | Bedeutung |
|---|---|
| `punkte` | gewonnene Punkte |
| `aufschlag_pkt` / `aufschlag_gew` | Punkte bei eigenem Aufschlag / davon gewonnen |
| `return_pkt` / `return_gew` | Punkte bei gegnerischem Aufschlag / davon gewonnen |
| `asse` | Asse |
| `doppelfehler` | Doppelfehler |
| `servicewinner` | Service-Winner |
| `winner` | Winner |
| `unforced` | eigene Unforced Errors |
| `forced` | eigene Forced Errors |
| `ohne_kategorie` | gewonnene Punkte ohne Kategorie |
| `aufschlag1_pkt` / `aufschlag1_gew` | Punkte mit eigenem 1. Aufschlag / davon gewonnen |
| `aufschlag2_pkt` / `aufschlag2_gew` | Punkte mit eigenem 2. Aufschlag (inkl. Doppelfehler) / davon gewonnen |
| `return1_pkt` / `return1_gew` | Punkte gegen den 1. Aufschlag des Gegners / davon gewonnen |
| `return2_pkt` / `return2_gew` | Punkte gegen den 2. Aufschlag des Gegners / davon gewonnen |
| `aufschlagspiele` / `aufschlagspiele_gew` | eigene Aufschlagspiele (ohne Tiebreaks) / davon gewonnen |
| `returnspiele` / `returnspiele_gew` | Returnspiele / davon gewonnen (Breaks) |
| `breakbaelle_gegen` / `breakbaelle_abgewehrt` | Breakbälle bei eigenem Aufschlag / davon abgewehrt |
| `breakbaelle_chancen` / `breakbaelle_verwertet` | eigene Breakbälle / davon verwertet |
| `winner_vh`, `winner_rh` | Winner mit Vorhand / Rückhand |
| `unforced_vh`, `unforced_rh` | eigene Unforced Errors mit Vorhand / Rückhand |
| `forced_vh`, `forced_rh` | eigene Forced Errors mit Vorhand / Rückhand |
| `winner_vo`, `unforced_vo`, `forced_vo` | Winner / eigene Unforced / Forced Errors mit Volley oder Smash |

Die Spalten ab `aufschlag1_pkt` gibt es seit Version 0.6.0. 1./2. Aufschlag und
Vorhand/Rückhand/Volley zählen nur Punkte, bei denen die Frage beantwortet wurde.
Spiele und Breakbälle werden aus dem Punktverlauf berechnet. Bei Matches, die
vor 0.6.0 beendet wurden, stehen in den neuen Spalten 0 (die gespeicherte
Zusammenfassung kennt sie noch nicht).

Prozentwerte (z. B. Aufschlagpunkte gewonnen) im Sheet berechnen:
`=aufschlag_gew_ich / aufschlag_pkt_ich`.

### Statistik-Blatt

Menü **🎾 Tennis → Statistik-Blatt erstellen / neu aufbauen** (aus
`setupStatistik()` in `Code.gs`, erscheint nach dem Neuladen des Sheets).
Erzeugt das Blatt `Statistik` mit Filtern (Gegner, Von/Bis, Status, Match),
oben allen Ratings (Gesamt, Serve, Return, Vorhand, Rückhand) neben
Matches/Siegen, dann Tabellen Punkte, Aufschlag, Return, Gewinnschläge &
Fehler (gesamt/VH/RH/Volley), Bilanz, darunter Punktherkunft mit je einem
Ringdiagramm. Alles in einer Spalte B–G (handytauglich).
**Performance Rating Gesamt (0–10)**
= 10 × Plus / (Plus + Minus) mit Plus = Ass + SW + Winner + FE des Gegners,
Minus = DF + UE (normierte *Aggressive Margin*; „–“ unter 5 Aktionen).
**Serve/Return** = ATP Serve/Return Rating ÷ 40 (Summe der vier Prozentwerte;
Serve zusätzlich + Ø Asse − Ø DF pro Match), **Vorhand/Rückhand** = 10 × W /
(W + UE) mit dem Schlag. Fehlen im Blatt `Matches` die Spalten von App 0.6.0,
legt das Setup sie leer an. Ohne Match-Auswahl wird über
alle gefilterten Matches summiert. Technik: versteckte Blätter `_Listen`
(Dropdown-Listen) und `_Auswahl` (`FILTER` der gewählten Zeilen aus
`Matches`, gleiche Spalten), darauf einfache `SUM`-Formeln. `onEdit` setzt
die Match-Auswahl bei Filteränderung zurück. Die Web-App ist davon nicht
betroffen, eine neue Bereitstellung ist dafür nicht nötig.

## Handy-App (Android)

Installierbare Web-App (PWA) in [`web/`](web/), Bedienung im
[Benutzerhandbuch, Abschnitt 10](docs/BENUTZERHANDBUCH.md#10-handy-app-android).
Sie importiert `utils/tennis.js` und `utils/export.js` direkt, Zählregeln
und Statistik sind also dieselben wie auf der Uhr.

- **Daten**: `localStorage` (`tt.match`, `tt.index`, `tt.m_<id>` wie
  `match.json`/`matches.json`/`m_<id>.json` auf der Uhr), dazu `tt.remote`
  (Cache des Sheets), `tt.outbox` (noch zu sendende/löschende ids),
  `tt.settings` (Script-URL, Token – nur auf dem Gerät).
- **Sync** (`web/sync.js`): POST an dieselbe Apps-Script-URL wie die Zepp
  App, Body als `text/plain` (kein CORS-Preflight). Reihenfolge: ausstehende
  Löschungen `{action:"delete", ids}` → neue Matches im Exportformat
  `{columns, rows}` → `{action:"list"}` liefert `{columns, rows}` des Blatts
  `Matches`. `utils/sheet.js` macht daraus wieder Einträge wie in
  `matches.json` (getestet: Export → Sheet → zurück ergibt dieselbe
  Statistik). Anzeige = Sheet ∪ Handy, Handy gewinnt bei gleicher `id`.
- **Apps Script**: `list` und `delete` sind neu in `Code.gs`; nach dem
  Update *neue Version* bereitstellen. Der Uhr-Export ist unverändert.
- **Offline**: `web/sw.js` cacht die App-Dateien (stale-while-revalidate).
  Bei Änderungen an Dateien `CACHE` in `sw.js` hochzählen, damit alte
  Caches gelöscht werden.
- **Hosting**: GitHub Pages über `.github/workflows/pages.yml` (Push auf
  `main` mit Änderungen in `web/` oder `utils/`), einmalig *Settings → Pages
  → Source: GitHub Actions*. Adresse:
  `https://<user>.github.io/tennis-match-tracker/web/`. Das Repo ist
  öffentlich; URL und Token stehen nie im Code, nur im Gerätespeicher.

Lokal testen: Repo-Wurzel mit einem statischen Server ausliefern und
`http://localhost:<port>/web/` öffnen (`.js` muss als JavaScript
ausgeliefert werden).

### Android-APK

[`android/`](android/) ist eine kleine native Hülle (Java, eine Activity):
ein WebView, das `web/` und `utils/{tennis,export,sheet}.js` als Assets
ausliefert (`WebViewAssetLoader`, Origin
`https://appassets.androidplatform.net`). Die Gradle-Task `copyWebAssets`
kopiert die Dateien beim Build, die App ist also immer derselbe Code wie
die Web-App und läuft offline. `window.TennisAndroid` (`keepScreenOn`,
`vibrate`) ersetzt Wake Lock und Vibration API; der Service Worker wird in
der APK nicht registriert. Daten liegen im `localStorage` der App
(getrennt von Chrome).

Gebaut wird nur in GitHub Actions (`.github/workflows/pages.yml`, Gradle
8.11 + AGP 8.7, Android SDK des Runners). `versionCode` = Laufnummer des
Workflows. Signiert wird mit dem Release-Schlüssel aus den Repo-Secrets
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`; dann liegt die APK unter
`…/tennis-match-tracker/tennis-tracker.apk` und die Startseite
([`pages/index.html`](pages/index.html)) zeigt den Download. Ohne Secrets
entsteht nur eine Debug-APK als Workflow-Artefakt. **Den Keystore sicher
aufbewahren**: ohne denselben Schlüssel lassen sich Updates nicht über die
installierte App installieren (nur Deinstallieren + Neuinstallieren, dabei
gehen die Handy-Daten verloren).

Lokal bauen (optional, mit Android Studio oder SDK + Gradle):
`cd android; gradle assembleDebug`.

## Regeln

- Spiel: mit Vorteil oder No-Ad (bei 40:40 entscheidet ein Punkt), pro Match wählbar.
- Satz: 6 Spiele mit 2 Vorsprung, 7:5, bei 6:6 Tiebreak bis 7 (2 Vorsprung).
- Match-Tiebreak bis 10 (2 Vorsprung).
- Formate: *1 Satz*; *2 Sätze + MTB* (bei 1:1 Match-Tiebreak); *Best of 3*
  (3. Satz voll); *Nur Match-TB*.
- Aufschlag wechselt jedes Spiel. Tiebreak: A schlägt 1 Punkt auf, danach je 2.
  Wer im Tiebreak zuerst returniert hat, schlägt im nächsten Satz zuerst auf.

## Daten

Alles liegt im `/data`-Ordner der App (über `hmFS`):

| Datei | Inhalt |
|---|---|
| `match.json` | aktuelles/letztes Match, nach jedem Punkt und jeder Kategorie neu geschrieben |
| `matches.json` | Archiv-Index: ein Eintrag pro beendetem Match inkl. fertiger Statistik, neueste zuerst |
| `m_<id>.json` | vollständiges archiviertes Match mit Punktliste |
| `export.json` | `{ lastDate }`: Start des neuesten bereits gesendeten Matches |

Gespeichert werden Konfiguration + Punktliste; der Spielstand wird aus den
Punkten neu berechnet (Undo = letzten Punkt entfernen).

```json
{ "v": 1, "id": 1763632800000, "opponent": "Huber", "format": "bo2", "ad": true,
  "firstServer": "me", "startedAt": 1763632800000, "finished": false, "aborted": false,
  "points": [{ "w": "me", "c": "ace", "s": 1 }, { "w": "opp", "c": "ue", "s": 2, "h": "rh" },
             { "w": "opp", "c": null }] }
```

`s` (1./2. Aufschlag) und `h` (`vh`/`rh`/`vo`) fehlen bei älteren Punkten und wenn die
Frage ausgelassen wurde.

Eintrag in `matches.json`:

```json
{ "id": 1763632800000, "date": 1763632800000, "opponent": "Huber", "format": "bo2",
  "ad": true, "status": "complete", "winner": "me", "setsWon": { "me": 2, "opp": 1 },
  "setLine": "6:4  3:6  [10:7]", "nPoints": 152, "me": { "points": 80, "ace": 3, "...": 0 },
  "opp": { "points": 72, "...": 0 } }
```

`status` ist `complete` oder `aborted`, `date` der Matchstart (ms).

Kategorien: `ace`, `df`, `sw` (Service-Winner), `winner`, `ue`, `fe`, `null`.
In der Statistik zählen Ass/Doppelfehler/Service-Winner für den Aufschläger,
Winner für den Punktgewinner, UE/FE für den, der den Fehler gemacht hat.

## Struktur

```
app.json                  Manifest, nur Target gtr3
utils/tennis.js           Zählregeln, Statistik, Archiv-Zusammenfassung (reines JS, getestet)
utils/storage.js          JSON lesen/schreiben in /data, Archiv
utils/ui.js               UI-Helfer, Seiten-URLs, Vibration
page/gtr3/home/           Startmenü
page/gtr3/setup/          Gegner → (Name) → Format → Einstand → Aufschlag
page/gtr3/match/          Spielstand, Eingabe, Kategorie-Overlay, Menü
page/gtr3/stats/          Statistik eines Matches oder Summe (scrollbar)
page/gtr3/history/        Match-Liste mit Filter
page/gtr3/export/         Export an Google Sheet (senden, Status)
utils/export.js           Exportformat (Spalten), Pakete (getestet)
app-side/index.js         Side Service (Handy): Daten an Apps Script senden
setting/index.js          Einstellungen in der Zepp App: Script-URL, Token
shared/                   Bluetooth-Messaging aus der offiziellen OS-1.0-Vorlage
apps-script/Code.gs       Google Apps Script für das Sheet (getestet mit Fake-Sheet)
utils/sheet.js            Sheet-Zeilen zurück in Match-Einträge (Handy-App, getestet)
web/                      Handy-App (PWA): app.js, store.js, sync.js, sw.js
android/                  Android-APK: WebView-Hülle um web/
pages/                    Startseite auf GitHub Pages (Web-App + APK)
.github/workflows/        Tests, APK-Build und GitHub Pages
test/                     node --test
```
