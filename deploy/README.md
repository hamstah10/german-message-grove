# smsFUX auf dem Hostinger-VPS (Docker + Traefik)

Die App läuft als eigener Container `smsfux-web` hinter dem vorhandenen Traefik (`/docker/traefik`, Host-Netz, Entrypoint `websecure`, Resolver `letsencrypt`).
Datenbank, Anmeldung, Zahlungen und KI bleiben bei Lovable Cloud. Lovable baut und hostet weiter wie bisher.

## Einmalig einrichten

1. **DNS**: A-Eintrag `sms` für `safealias.xyz` auf die IP des VPS.
2. **Traefik**: nichts zu tun. Die Labels im Compose-File passen zur Traefik-Konfiguration auf dem VPS.
3. **Code holen**:
   ```
   git clone https://github.com/hamstah10/german-message-grove.git /docker/smsfux-web
   cd /docker/smsfux-web/deploy
   cp .env.production.example .env.production
   nano .env.production   # Schlüssel aus Lovable (Cloud > Secrets) eintragen
   ```
4. **Starten**:
   ```
   docker compose up -d --build
   docker compose logs -f smsfux-web
   ```
   Danach ist die App unter https://sms.safealias.xyz erreichbar.

## Aktualisieren

```
/docker/smsfux-web/deploy/update.sh
```
Holt `main` von GitHub, baut neu und startet den Container neu.

## Danach umstellen (ändert Live-Verhalten)

- **Lovable Cloud > Authentication > URL-Konfiguration**: `https://sms.safealias.xyz` als erlaubte Weiterleitung eintragen (sonst funktionieren Bestätigungs- und Passwort-Links nicht).
- **Webhooks** von Stripe und Rampex: nur umstellen, wenn der VPS die Hauptadresse werden soll. Solange Lovable parallel läuft, können sie dort bleiben.
- **Google-Login über Lovable** auf der neuen Domain testen; er ist auf Lovable-Domains ausgelegt.

## Aktuell aktiv: Weiterleitung zu Lovable

Lovable gibt die Gateway-Schlüssel (Stripe, temp-number, Rampex, installFUX, KI) und den Datenbank-Admin-Schlüssel nicht heraus.
Deshalb läuft auf dem VPS derzeit nur `deploy/proxy`: ein kleiner Caddy-Container, der sms.safealias.xyz an
https://german-message-grove.lovable.app weiterreicht. Umschalten:

```
cd /docker/smsfux-web/deploy && docker compose down
cd proxy && docker compose up -d
```
Der eigene Node-Container oben ist für einen späteren Komplettumzug mit eigenen Schlüsseln vorbereitet.
