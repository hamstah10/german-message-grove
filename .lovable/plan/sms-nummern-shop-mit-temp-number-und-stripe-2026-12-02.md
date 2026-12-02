# SMS-Nummern-Shop mit Temp Number und Stripe

## Zielbild

Ein deutscher, mobil optimierter Shop, über den deine Bekannten eine virtuelle Nummer mit SMS-Empfang online kaufen. Du betreibst den Shop mit deinem zentralen Temp-Number-Konto. Käufer benötigen kein Konto: Nach erfolgreicher Zahlung erhalten sie einen privaten, widerrufbaren Link zu ihrer Nummer und ihrem Posteingang. Nur du hast einen geschützten Adminbereich mit Guthaben, Bestellungen und Verwaltung.

SMS-Versand ist nicht Teil der App, weil die Temp-Number-API nur eingehende SMS unterstützt.

## Käuferbereich

- Startseite mit klar verständlichem Angebot, Ablauf in drei Schritten, Nutzungsregeln und Hinweis auf die begrenzte Laufzeit temporärer Nummern.
- Live-Katalog mit Land, Nummerntyp, Laufzeit, Verfügbarkeit und deinen Verkaufspreisen; nicht verfügbare Angebote sind nicht kaufbar.
- Kaufabwicklung über Stripe Checkout im Testmodus, später nach Verifizierung mit echten Zahlungen.
- Erfolgsseite mit eindeutigem Bestellstatus: Zahlung bestätigt, Nummer wird bereitgestellt, bereit oder manuelle Prüfung erforderlich.
- Privater Nummern-Link mit Telefonnummer, Restlaufzeit, Kopierfunktion und SMS-Posteingang.
- SMS-Ansicht mit Absender, vollständigem Text, Empfangszeit, Kopierfunktion, manueller Aktualisierung und mäßiger automatischer Aktualisierung nur bei geöffneter Seite.
- Verständliche Zustände für noch keine SMS, abgelaufene Nummer, widerrufenen Link und vorübergehend nicht erreichbaren Anbieter.

## Adminbereich nur für dich

- Geschützte Anmeldung und serverseitig geprüfte Adminrolle.
- Übersicht über Temp-Number-Guthaben, aktive Nummern, bald ablaufende Nummern, Bestellungen und Bereitstellungsfehler.
- Angebotsverwaltung: Temp-Number-Kosten in USD und eigene Verkaufspreise getrennt ausweisen; keine erfundenen Festpreise.
- Bestellungen mit Zahlungsstatus, Bereitstellungsstatus, Käufer-E-Mail, Gebühren und nachvollziehbaren Fehlermeldungen.
- Nummern kaufen beziehungsweise fehlgeschlagene, bereits bezahlte Käufe sicher erneut bereitstellen, verlängern und nach den Provider-Regeln stornieren.
- Private Zugänge anzeigen, neu ausstellen und widerrufen. Kunden-SMS werden im Adminbereich nicht standardmäßig angezeigt.

## Zahlungs- und Bereitstellungsablauf

1. Der Käufer wählt ein aktives Angebot und bestätigt die Nutzungsregeln.
2. Der Server erstellt eine Bestellung und eine Stripe-Checkout-Sitzung mit dem hinterlegten Verkaufspreis; Preise aus dem Browser werden nicht übernommen.
3. Ausschließlich ein signaturgeprüfter Stripe-Webhook darf eine bezahlte Bestellung zur Bereitstellung freigeben. Die Erfolgsseite allein löst keinen Kauf aus.
4. Die Bestellung wird atomar auf „in Bereitstellung“ gesetzt. Der Temp-Number-Kauf verwendet einen dauerhaft gespeicherten Idempotency-Key, damit Wiederholungen weder doppelt belasten noch doppelte Nummern erzeugen.
5. Nach erfolgreichem Kauf speichert die App die Provider-Nummern-ID und einen Zugang. Im Browser erscheint das geheime Link-Token; in der Datenbank wird nur sein Hash gespeichert.
6. Doppelte Webhooks sind harmlos. Bleibt die Bereitstellung nach erfolgreicher Zahlung offen, erhält die Bestellung einen klaren manuellen Prüfstatus statt eines erneuten ungeprüften Kaufs.

## Sicherheit und zulässige Nutzung

- Der Temp-Number-Schlüssel wird über eine sichere benutzerdefinierte Verbindung eingerichtet und ausschließlich serverseitig verwendet.
- Admin-, Bestell-, Nummern- und Zugangsdaten werden in Lovable Cloud gespeichert. Adminrollen liegen in einer separaten Rollentabelle; sämtliche Tabellen erhalten passende Zugriffsrechte und Row-Level-Security.
- Käuferzugriffe erfolgen nur über den privaten Link und eine serverseitige Tokenprüfung. Es gibt keinen anonymen Direktzugriff auf Bestell- oder Nummerntabellen.
- Private Links sind von Suchmaschinen ausgeschlossen, laufen spätestens mit der Nummer ab und können von dir widerrufen werden. SMS-Inhalte werden nicht dauerhaft in der App-Datenbank dupliziert.
- Providerfehler wie ungenügendes Guthaben, ausverkaufte Nummern, erforderliche Identitätsprüfung, pausierte Käufe und Limits erhalten verständliche deutsche Meldungen; interne Details bleiben im Serverprotokoll.
- Vor dem Livebetrieb muss die Weiterveräußerung den Bedingungen von Temp Number und Stripe entsprechen. Die App untersagt Betrug, Spam, Täuschung, Umgehung fremder Verifizierungen sowie Nutzung für Banken, Zahlungsdienste, Kryptodienste, Behörden und andere identitätsgebundene Konten.

## Gestaltung

Arbeitstitel „SMS Desk“: ein ruhiger, hochwertiger Kommunikations-Arbeitsplatz statt eines generischen Shops. Warmes Papierweiß, tiefes Tintenblau und ein kräftiges Signalgrün für Verfügbarkeit und eingehende SMS; markante redaktionelle Typografie, kompakte Karten und deutliche Statusanzeigen. Alle Farben und Schatten werden als Design-Tokens angelegt. Jede Inhaltsseite erhält eigene deutsche Titel und Beschreibungen für Suchmaschinen und Social Sharing.

## Technische Umsetzung

- Lovable Cloud für Datenbank und Admin-Anmeldung aktivieren.
- Built-in Stripe Payments nach Planfreigabe einrichten. Der Testmodus ist sofort nutzbar; echte Zahlungen erfordern die Kontoaktivierung. Die geeignete Steuer- und Compliance-Abwicklung wird anhand deines Verkäuferlandes eingerichtet.
- Temp Number über `https://api.temp-number.com/v1` mit validierten Serverfunktionen anbinden; API-Schlüssel niemals in Browsercode oder Loadern lesen.
- Stripe-Webhook als abgesicherte öffentliche Serverroute mit Signaturprüfung, Ereignis-Deduplizierung und validierten Eingaben.
- Datenmodell für Angebote, Bestellungen, Zahlungsereignisse, Nummern, private Zugänge und Adminrollen. Bestellstatus und Idempotency-Keys sind dauerhaft, nicht nur im Arbeitsspeicher.
- Temp Number nach dessen Vorgaben abfragen, `Retry-After` beachten und bei Limits mit Backoff arbeiten; kein aggressives Dauer-Polling.
- TanStack Query für Katalog, Bestellstatus und Posteingang sowie eigene Fehler- und Leerzustände für alle Datenseiten.

## Prüfung

- Regelbasierte Tests für serverseitige Preise, private Link-Rechte, Adminrechte, Stornierungsfenster und Aktualisierungsgrenzen.
- Zahlungstests: kein Kauf ohne gültigen Webhook, doppelte Webhooks erzeugen keinen zweiten Kauf, Providerwiederholungen verwenden denselben Idempotency-Key.
- Ende-zu-Ende-Test mit Stripe-Testzahlung und anschließender Bereitstellung über die Temp-Number-Verbindung; Fehlerfälle und manueller Prüfstatus ebenfalls prüfen.
- Responsivität, privater Posteingang, Adminbereich und Build kontrollieren. Echte Käufe und echte Zahlungen werden erst nach deiner ausdrücklichen Freigabe und ausreichendem Guthaben durchgeführt.
