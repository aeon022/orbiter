Im Editor helfen die Knöpfe **AI**, **Suggest** und **Translate** beim Formulieren, bei Vorschlägen und beim Übersetzen. Die Einstellung für alle steht unter **Setup → KI-Assistent**.

Wer etwas anderes möchte, trägt im **Konto** unter «Mein KI-Assistent» einen eigenen Anbieter, ein Modell und den eigenen API-Schlüssel ein. Das gilt nur für dieses Konto. Der Schlüssel wird in der Verwaltung nicht angezeigt; wer Zugriff auf die Datenbank selbst hat, kann ihn aber lesen, sofern am Server keine Verschlüsselung (`ORBITER_SECRET`) eingerichtet ist.

![Die Einstellungen des KI-Assistenten](/guides/admin/ki.webp)

## Anbieter

- **Google Gemini**: hat ein kostenloses Kontingent, braucht einen API-Schlüssel.
- **Ollama**: läuft auf dem eigenen Rechner, kostenlos und ohne Schlüssel.
- **Anthropic** oder **OpenAI**: API-Schlüssel, Abrechnung nach Verbrauch.

Bei Gemini, Anthropic und OpenAI geht der Text, den die KI bearbeiten soll, an diesen Anbieter.

## Eigenes Ollama bei einer Verwaltung am Server

Die Verwaltung fragt Ollama dort ab, wo sie selbst läuft. Auf einem Server heißt `localhost` also der Server, nicht dein Rechner. Ein SSH-Tunnel verbindet beides:

1. Ollama auf deinem Rechner starten und das Modell laden, das in den Einstellungen steht.
2. Im Terminal den Tunnel öffnen (Benutzer und Adresse deines Servers einsetzen):

`ssh -N -R 127.0.0.1:11434:127.0.0.1:11434 benutzer@dein-server`

3. Das Fenster offen lassen, solange du die KI brauchst. `Ctrl+C` beendet den Tunnel.

Solange der Tunnel offen ist, können auch andere Programme auf dem Server dein Ollama ansprechen.
