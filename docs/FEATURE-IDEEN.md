> **Stand 10.12.2026:** Alle Ideen umgesetzt – außer „Schlüsselmomente“ (bewusst weggelassen). Push-Benachrichtigungen sind lokal (nach Hintergrund-Analyse auf dem Gerät), kein Server-Push.

# Feature-Ideen für drachiianalysis

Sortiert nach Nutzen. Aufwand: S = ein Abend, M = ein paar Abende, L = größeres Projekt.

## Top 5

1. **Fehler nachspielen („Lernen aus deinen Fehlern“)** – M
   Aus allen analysierten Partien werden deine Patzer, Fehler und verpassten Chancen gesammelt.
   Du bekommst die Stellung vorgesetzt und sollst den besten Zug finden (wie „Retry“ bei
   chess.com). Mit Wiederholung nach Lernkurve: Was du falsch machst, kommt öfter.
2. **„Nochmal versuchen“ direkt in der Review** – S
   Bei Fehler/Patzer ein Knopf „Selbst probieren“: Brett wird ziehbar, du spielst einen Zug,
   die Engine bewertet ihn sofort mit Icon und Kommentar.
3. **Automatische Analyse neuer Partien** – M
   Neue Partien werden im Hintergrund analysiert, sobald die App offen ist. In der Liste steht
   sofort die Genauigkeit, die Review öffnet ohne Wartezeit. Optional nur gewertete Partien.
4. **Eröffnungs-Statistik** – M
   Welche Eröffnungen du mit Weiß/Schwarz spielst, Gewinnquote und Ø Genauigkeit je Eröffnung,
   wo du am häufigsten aus der Theorie fällst – mit Link zur jeweiligen Partie.
5. **Push-Benachrichtigung nach der Partie** – M
   „Deine Partie gegen X ist analysiert: 87,4 % – 1 brillanter Zug!“ (PWA-Push, nur wenn du
   zustimmst).

## Analyse & Review

- **Zeit-Auswertung** – S: Bedenkzeit pro Zug aus den Uhr-Angaben (chess.com und Lichess
  liefern sie mit). Diagramm „Zeit vs. Genauigkeit“, Hinweis „In Zeitnot 3 Patzer“.
- **Schlüsselmomente** – S: Oben in der Zusammenfassung die 3 Wendepunkte der Partie zum
  direkten Antippen.
- **Spielstärke-Schätzung je Partie** – S: „In dieser Partie hast du wie ~1850 gespielt“,
  gut sichtbar in der Zusammenfassung.
- **Varianten frei erkunden** – M: In der Review jederzeit Züge auf dem Brett ausprobieren, die
  Engine-Bewertung läuft live mit, zurück zur Partie mit einem Tipp.
- **Taktik-Motive erkennen** – M: Gabel, Fesselung, Abzugsschach, Grundreihe, überlastete Figur
  – als Etikett am Zug und gesammelt im Profil („Du übersiehst oft Fesselungen“).
- **Gegner-Vergleich** – S: Wie oft hast du gegen diesen Gegner gespielt, Bilanz, frühere Partien.

## Profil & Statistik

- **Ziele und Erfolge** – M: Abzeichen wie „Erster brillanter Zug“, „10 Partien ohne Patzer“,
  „90 %+ Genauigkeit“, mit eigenen Animationen beim Freischalten.
- **Wochenrückblick** – S: Jeden Montag eine Karte: Elo-Veränderung, beste Partie, häufigster
  Fehler, Brillants der Woche.
- **Längerer chess.com-Elo-Verlauf** – S: Ältere Monate im Hintergrund nachladen und den Verlauf
  lokal speichern, damit er über Monate geht.
- **Stärken/Schwächen nach Phase** – S: Ø Genauigkeit in Eröffnung, Mittelspiel und Endspiel
  über alle Partien („Dein Endspiel ist deine Schwäche“).
- **Profil teilen** – S: Ein schönes Bild deiner Statistik zum Teilen (Story-Format).

## Komfort & Technik

- **Offline-Modus** – S: Bereits analysierte Partien funktionieren komplett ohne Internet.
- **Mehrere Engine-Stufen** – S: „Schnell“ (Tiefe 12) für unterwegs, „Gründlich“ (Tiefe 20)
  am WLAN. Erneut analysieren mit höherer Tiefe.
- **Freunde** – L: Freunde hinzufügen, deren Statistik sehen, Brillants der Freunde im Feed.
- **Brett und Farben** – S: Mehr Brett-Designs, Figurensets wählbar, heller Modus.
- **PGN-Import** – S: Partie aus OTB-Turnieren oder anderen Seiten einfügen und genauso
  reviewen.
- **Export** – S: Review als PGN mit Kommentaren exportieren oder als GIF der Partie.

## Meine Empfehlung für die Reihenfolge

1. „Nochmal versuchen“ in der Review (schnell, großer Lerneffekt)
2. Automatische Analyse neuer Partien
3. Fehler nachspielen (baut auf 2 auf: viele Analysen → viele Übungsstellungen)
4. Zeit-Auswertung + Schlüsselmomente
5. Eröffnungs-Statistik
