# smsFUX auf dem Hostinger-VPS (Docker + Traefik)

Die App läuft als eigener Container `smsfux` hinter deinem vorhandenen Traefik.
Datenbank, Anmeldung, Zahlungen und KI bleiben bei Lovable Cloud. Lovable baut und hostet weiter wie bisher.

## Einmalig einrichten

1. **DNS**: A-Eintrag `sms` für `safealias.xyz` auf die IP des VPS.
2. **Traefik-Werte nachsehen** (aus deiner bestehenden Traefik-Konfiguration):
   - Name des Docker-Netzes, in dem Traefik hängt (`docker network ls`), Standard hier: `proxy`
   - Name des HTTPS-Entrypoints, Standard hier: `websecure`
   - Name des Zertifikats-Resolvers, Standard hier: `letsencrypt`

   Weichen sie ab, lege `deploy/.env` an, z. B.:
   ```
   TRAEFIK_NETWORK=traefik
   TRAEFIK_ENTRYPOINT=https
   TRAEFIK_CERTRESOLVER=myresolver
   ```
3. **Code holen**:
   ```
   git clone https://github.com/hamstah10/german-message-grove.git smsfux
   cd smsfux/deploy
   cp .env.production.example .env.production
   nano .env.production   # Schlüssel aus Lovable (Cloud > Secrets) eintragen
   ```
4. **Starten**:
   ```
   docker compose up -d --build
   docker compose logs -f smsfux
   ```
   Danach ist die App unter https://sms.safealias.xyz erreichbar.

## Aktualisieren

```
./deploy/update.sh
```
Holt `main` von GitHub, baut neu und startet den Container neu.

## Danach umstellen (ändert Live-Verhalten)

- **Lovable Cloud > Authentication > URL-Konfiguration**: `https://sms.safealias.xyz` als erlaubte Weiterleitung eintragen (sonst funktionieren Bestätigungs- und Passwort-Links nicht).
- **Webhooks** von Stripe und Rampex: nur umstellen, wenn der VPS die Hauptadresse werden soll. Solange Lovable parallel läuft, können sie dort bleiben.
- **Google-Login über Lovable** auf der neuen Domain testen; er ist auf Lovable-Domains ausgelegt.
