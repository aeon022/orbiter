# Orbiter für Obsidian

Beiträge aus Orbiter holen, in Obsidian bearbeiten und zurückschicken. Nur Desktop.

## Installieren

`npm run build --workspace=packages/obsidian`, dann `main.js` und `manifest.json` nach `<Vault>/.obsidian/plugins/orbiter/` kopieren und das Plugin unter «Community-Plugins» aktivieren.

In den Einstellungen die Adresse der Orbiter-Verwaltung eintragen. Angemeldet wird mit dem normalen Benutzerkonto.

## Befehle (Befehlspalette, «Orbiter: …»)

Notizen und To-dos abgleichen (ein gemeinsamer Stand für alle Benutzer), Anmelden, Abmelden, Beitrag holen, Alle Beiträge holen, Beitrag hochschicken, Zur Prüfung einreichen, Neu laden, Serverfassung daneben holen, In der Verwaltung öffnen.

- Eine neue Notiz wird beim Hochschicken als Entwurf angelegt. Veröffentlicht wird in der Verwaltung.
- Änderungen an veröffentlichten Beiträgen sind nach Rückfrage sofort öffentlich.
- Wurde der Beitrag inzwischen am Server geändert, wird nichts geschrieben.

## Zitieren mit Zotero

1. In Zotero «Better BibTeX» installieren.
2. Bibliothek exportieren als «Better CSL JSON», «Keep updated» anhaken, Ziel im Vault, z. B. `Literatur.json`.
3. In den Plugin-Einstellungen als Literaturdatei eintragen.
4. Im Text `[@schluessel]`, `[@schluessel, S. 12]` oder `[@a; @b]` schreiben.

Beim Hochschicken entstehen Kurzbelege nach APA und eine Liste «Quellen». Beim Holen wird daraus wieder `[@…]`.

## Fußnoten und Formeln

`[^1]`, `$…$` und `$$…$$` muss die Website selbst darstellen, z. B. mit `marked-footnote` und `marked-katex-extension`. Der Orbiter-Editor lässt Formeln ab Admin 0.3.126 unverändert.

## Vorsicht

Das Sitzungs-Token liegt in `data.json` des Plugins. Wer den Vault mitsynchronisiert, synchronisiert auch das Token. «Abmelden» macht es ungültig.
