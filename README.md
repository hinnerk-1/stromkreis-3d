# Stromkreis 3D (Sek I · Physik)

Interaktiver, offline-fähiger 3D-Stromkreis für den Physik-/NW-Unterricht (KC IGS Niedersachsen, Jg. 5–8).

## Merkmale

- **Schaltungsarten direkt umschaltbar:** Einfacher Stromkreis, Reihenschaltung (2 oder 3 Lampen) und Parallelschaltung (2 oder 3 Lampen).
- **Direkte 3D-Manipulation:**
  - Klick auf den **3D-Schalter** öffnet bzw. schließt den Stromkreis mechanisch.
  - Klick auf jede einzelne **3D-Glühlampe** dreht sie aus der Fassung – in der Reihenschaltung erlöschen sofort alle Lampen, in der Parallelschaltung leuchten die übrigen unverändert hell weiter.
- **Physikalisches Elektronenmodell & Spannungspotenzial:**
  - Live-Elektronenbewegung (`− → +`) mit Driftgeschwindigkeit streng proportional zur Zweig-Stromstärke $I$ (bei offenem Kreis stehen die Elektronen still, bleiben aber im Leiter sichtbar).
  - Zuschaltbare **Spannungspotenzial-Färbung** (Rot = hohes Potenzial, Blau = niedriges Potenzial) und **technische Stromrichtung** (`+ → −`).
- **Offline-First:** Three.js und OrbitControls liegen vollständig lokal unter `vendor/`.
