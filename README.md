# PraxisFunk – Team-App für Zahnarztpraxen

Interne Kommunikations- und Organisations-App für das Praxisteam, angelehnt an den Funktionsumfang von Praxis-Apps wie Medikit.
**Ein Code für iPhone, Android und Web** (Expo / React Native, TypeScript).

## Funktionen

| Bereich | Was es kann |
| --- | --- |
| **Start** | Tagesübersicht: eigener Dienst, wer heute da ist und wer fehlt, ungelesene Nachrichten, fällige Aufgaben, Pflicht-Beiträge, Schnellaktionen |
| **Chat** | Gruppenkanäle (z. B. Rezeption, Hygiene) und Direktnachrichten, Ungelesen-Zähler, **„Dringend“-Nachrichten** (rot markiert), Löschen per langem Tippen |
| **Pinnwand** | Ankündigungen mit Kategorien, Anpinnen, **Lesebestätigung** („Gelesen & verstanden“) mit Übersicht, wer gelesen hat und wer noch nicht |
| **Aufgaben** | Für Personen oder das ganze Team, Fälligkeit, Priorität, Kategorien (Hygiene, Material, Notfall …), abhaken mit „erledigt von“ |
| **Dienstplan** | Wochenansicht mit Kalenderwoche, Früh/Spät/Ganztags/Notdienst/Berufsschule, Bereiche (Zimmer, Prophylaxe, Steri …), Stundensumme, Vorwoche kopieren |
| **Arbeitszeitkonto** | Vertrag pro Person (Wochenstunden, Arbeitstage), Soll/Ist aus dem Dienstplan nach Abzug der Pausen, Plus-/Minusstunden, Korrekturen (Mehrarbeit, Auszahlung), Feiertag/Schließtag mit einem Klick für alle buchen |
| **Verfügbarkeit** | Jede:r hinterlegt, wann sie arbeiten kann (z. B. „Mo–Do nur 7:30–13:30, Kita“). Beim Planen warnt die App bei Konflikten mit Verfügbarkeit, Urlaub, Vertrag, Überschneidungen, mehr als 10 h am Tag und weniger als 11 h Ruhezeit |
| **Schichttausch** | Eigene Schicht anbieten (an alle oder an eine Person), Kolleg:in übernimmt oder tauscht gegen eigene Schicht, Praxisleitung bestätigt mit Konfliktprüfung, Team wird im Chat informiert |
| **Fairness** | Für alle sichtbar: Wer hatte wie viele Spätdienste, Samstage und Notdienste? Wer laut Verfügbarkeit nicht kann (z. B. nur vormittags), wird gesondert ausgewiesen |
| **Urlaub & Abwesenheit** | Urlaub beantragen, Resturlaub (bei Teilzeit anteilig nach Arbeitstagen), Genehmigen/Ablehnen durch die Praxisleitung mit Hinweis auf Überschneidungen. **Krankmeldung** wird sofort eingetragen und das Team im Chat informiert |
| **Dokumente & QM** | Hygienepläne, Arbeitsanweisungen, Notfallplan, Gerätebuch; Suche; **Kenntnisnahme mit Versionierung** als Nachweis für QM und Praxisbegehung |
| **Team** | Kontaktliste mit Funktion, heutigem Dienst bzw. Abwesenheit, Direktnachricht/Anruf |
| **Rollen** | Admins (Praxisinhaber:in, Praxismanagement) planen Dienste, genehmigen Urlaub, veröffentlichen Beiträge und Dokumente |

Auf Tablets und im Desktop-Browser wird die Navigation automatisch zur Seitenleiste. Hell- und Dunkelmodus werden unterstützt.

## Schnellstart (Demo-Modus)

```bash
npm install
npm run web        # Browser
npm run ios        # iOS-Simulator bzw. Expo Go
npm run android    # Android-Emulator bzw. Expo Go
```

Ohne Server-Konfiguration startet die App im **Demo-Modus** mit Beispieldaten einer Praxis. Die Daten werden nur lokal gespeichert. Auf der Anmeldeseite wählst du ein Teammitglied aus.
Tipp: Öffne im Browser zwei Tabs mit zwei verschiedenen Personen, dann kannst du den Chat live testen.

Auf dem eigenen Handy: App **Expo Go** installieren, `npx expo start` ausführen und den QR-Code scannen.

## Praxisbetrieb mit Server (Supabase)

1. Ein kostenloses Projekt auf [supabase.com](https://supabase.com) anlegen (Region **EU, Frankfurt**).
2. Im Dashboard unter **SQL Editor** den Inhalt von [`supabase/schema.sql`](supabase/schema.sql) ausführen.
3. `.env.example` nach `.env` kopieren und URL und Anon-Key eintragen (Project Settings → API).
4. App neu starten. Jetzt erscheint die Anmeldung mit E-Mail und Passwort.
5. Die **erste registrierte Person wird automatisch Admin**. Alle neuen Konten kommen automatisch in den Kanal „Praxisteam“.

**Du nutzt die App schon mit Supabase?** Dann führe für das Arbeitszeitmodell einmalig
[`supabase/migrations/2026-12-arbeitszeitmodell.sql`](supabase/migrations/2026-12-arbeitszeitmodell.sql) im SQL Editor aus.
Danach unter *Mehr → Arbeitszeitkonto* für jede Person den Vertrag (Wochenstunden, Arbeitstage) anlegen.

Weitere Admins setzt du im Supabase-Dashboard (Table Editor → `profiles` → `is_admin`).

Die Datenbank prüft die Rechte selbst (Row Level Security), nicht nur die App:

* Chats sehen nur ihre Mitglieder.
* Urlaub kann man nicht selbst genehmigen.
* Admin-Rechte kann nur ein Admin vergeben.
* Dienstplan, Pinnwand und Dokumente können nur Admins bearbeiten.
* Arbeitsverträge und Stundenkonten sieht jede:r nur für sich selbst, Admins für alle.
* Ein Schichttausch wird erst wirksam, wenn ein Admin ihn bestätigt.

Änderungen kommen per Realtime sofort auf allen Geräten an.

## Veröffentlichen

**Web:**
```bash
npm run build:web   # erzeugt den Ordner dist/
```
`dist/` ist eine statische Single-Page-App. Du kannst sie bei jedem Hoster ablegen, z. B. Netlify, Vercel, Cloudflare Pages oder dem eigenen Webspace. Wichtig: Alle Pfade müssen auf `index.html` umgeleitet werden.

**iOS & Android** mit [EAS Build](https://docs.expo.dev/build/introduction/). Dafür brauchst du kein Xcode und kein Android Studio:
```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios       # App Store / TestFlight
npx eas-cli@latest submit --platform android   # Google Play
```
Dafür brauchst du ein Apple-Developer-Konto (99 €/Jahr) und ein Google-Play-Konto (einmalig 25 $). Für eine interne Verteilung ohne Store eignet sich `--profile preview`: Das erzeugt eine Android-APK bzw. einen iOS-Ad-hoc-Build.

## Projektstruktur

```
src/app/              Screens (Expo Router, dateibasiertes Routing)
  (tabs)/             Start, Chat, Pinnwand, Aufgaben, Mehr
  chat/ news/ tasks/ documents/ absences/ shifts/   Detail- und Bearbeitungsseiten
  plan.tsx team.tsx profile.tsx login.tsx
src/components/       UI-Bausteine (Karten, Buttons, Formularfelder …)
src/lib/
  types.ts            Datenmodell (= Datenbanktabellen)
  store.tsx           Zentraler Zustand, optimistische Updates
  local-backend.ts    Demo-Modus (lokal, Browser-Tabs synchronisiert)
  supabase-backend.ts Server-Modus (Auth, Postgres, Realtime)
  seed.ts             Beispieldaten
supabase/schema.sql   Tabellen, Rechte (RLS), Trigger, Realtime
```

## Datenschutz-Hinweise

* Supabase in der EU-Region betreiben und den Auftragsverarbeitungsvertrag (AVV/DPA) abschließen.
* Die App ist für die **interne Organisation** gedacht. Patientendaten (Namen, Befunde) gehören nicht in Chat oder Pinnwand, solange kein Datenschutzkonzept dafür besteht. Verwende stattdessen Kürzel oder verweise auf das PVS.
* Im Demo-Modus bleiben alle Daten auf dem Gerät.

## Mögliche nächste Schritte

* Push-Benachrichtigungen (expo-notifications + Supabase Edge Function), z. B. für dringende Nachrichten und Urlaubsentscheidungen
* Dateianhänge und Fotos im Chat und bei Dokumenten (Supabase Storage)
* Wiederkehrende Aufgaben und Checklisten (z. B. tägliche Hygiene-Routinen)
* Umfragen und Terminabstimmung für Teambesprechungen
* Kanalmitglieder nachträglich verwalten und Benutzer:innen in der App einladen
