Mit dem Plugin schreibst du Beiträge in Obsidian und schickst sie an diese Website: {{server}}

## Einrichten

1. In der Verwaltung oben rechts auf deinen Benutzernamen klicken (**Account**), ganz unten bei «Obsidian» auf **Vault laden**.

   ![Die zwei Downloads auf der Account-Seite](/guides/obsidian/download.webp)

2. Die ZIP-Datei entpacken. In Obsidian: Vaults verwalten → «Ordner als Vault öffnen» → den Ordner `Orbiter-Vault` wählen.
3. **Dem Ersteller vertrauen und Erweiterungen aktivieren** wählen, damit das Plugin läuft.

   ![Obsidian fragt, ob du dem Vault vertraust](/guides/obsidian/vertrauen.webp)

4. `Cmd+P` (Windows: `Strg+P`) → **Orbiter: Anmelden**, mit demselben Konto wie in der Verwaltung.

   ![Anmelden aus der Befehlspalette](/guides/obsidian/anmelden.webp)

Wer schon einen Vault hat, lädt **Plugin laden**, entpackt nach `.obsidian/plugins/`, schaltet «Orbiter» unter *Community plugins* ein und trägt in dessen Einstellungen die Adresse ein. So wird auch aktualisiert.

## Arbeiten

Alle Befehle über `Cmd+P`, sie beginnen mit «Orbiter:».

![Die Befehle des Plugins](/guides/obsidian/befehle.webp)

- **Beitrag holen** / **Alle Beiträge holen**: erst die Sammlung wählen. Notizen landen unter `Orbiter/`, Bilder unter `Orbiter/Medien/<Beitrag>/`.

![Ein geholter Beitrag mit Bild](/guides/obsidian/beitrag.webp)

- **Beitrag hochschicken**: speichert. Ohne Änderung passiert nichts.
- **Neuer Beitrag**: eine Notiz schreiben, oben als Eigenschaft `title` setzen, hochschicken. Er wird als Entwurf angelegt.
- **Zur Prüfung einreichen**: veröffentlicht wird in der Verwaltung.
- **Notizen und To-dos abgleichen**: die Notizen und To-dos der Verwaltung, als `Orbiter/Notizen.md` und `Orbiter/To-dos.md`. Sie sind für alle Benutzer dieselben.
- Wurde ein Beitrag inzwischen am Server geändert, wird nichts überschrieben: **Serverfassung daneben holen** oder **Neu laden**.

Änderungen an veröffentlichten Beiträgen sind nach einer Rückfrage sofort öffentlich.

## Zitieren mit Zotero

1. In Zotero das Add-on «Better BibTeX» installieren.
2. Bibliothek exportieren als «Better CSL JSON», «Keep updated» anhaken, als `Literatur.json` in den Vault speichern.
3. Im Text `[@schluessel]`, `[@schluessel, S. 12]` oder `[@a; @b]` schreiben. Beim Hochschicken werden daraus Zitate und eine Quellenliste.

Fußnoten (`[^1]`) und Formeln (`$…$`) können direkt geschrieben werden, wenn die Website sie darstellt.

## Vorsicht

Die Anmeldung wird im Vault gespeichert. Gib den Vault nicht weiter, solange du angemeldet bist.
