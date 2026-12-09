# RaumScan – Räume mit LiDAR vermessen, mit Grundriss vergleichen, in 3D bearbeiten

RaumScan ist eine App für **iPhone (mit LiDAR, z. B. iPhone 15 Pro)** und den **Browser**.
Mit dem iPhone scannst du einzelne Räume oder eine ganze Wohnung bzw. ein Haus. Im Editor vergleichst du den Scan mit einem Grundriss (PDF oder Bild) und bearbeitest Wände, Öffnungen und Einrichtung in 2D und 3D.

Expo SDK 58 · React Native · TypeScript · three.js · Apple RoomPlan

## Funktionen

| Bereich | Was es kann |
| --- | --- |
| **Scannen (iPhone)** | Apple RoomPlan mit LiDAR. Mehrere Räume in einer Sitzung („Weiterer Raum“) werden automatisch zu einem Gebäude zusammengesetzt. Erkannt werden Wände, Türen, Fenster, Durchgänge, Böden und Möbel (Bett, Sofa, Tisch, Schrank, Küche, Bad …). Zusätzlich wird eine **USDZ**-Datei gespeichert. |
| **2D-Plan** | Grundrissansicht mit Maßen und Flächen. Ecken und Wände verschieben (benachbarte Wände folgen), Wandlänge, Höhe und Dicke exakt eingeben, Wände zeichnen, teilen und löschen. Türen und Fenster setzen und verschieben. Räume zeichnen. Messwerkzeug. Fang auf Ecken, 15°-Winkel und 1-cm-Raster. |
| **3D** | Echtzeit-3D-Ansicht. Möbel antippen, verschieben und drehen (Gizmo), Draufsicht, Grundriss einblenden. |
| **Einrichtung** | 17 Möbelkategorien, Größe, Drehung, Position, Höhe über Boden, Farbe. Duplizieren, um 90° drehen, Breite und Tiefe tauschen. |
| **Vergleich mit Grundriss** | PDF oder Bild laden, mit zwei Punkten **kalibrieren** (bekannter Abstand), Plan verschieben und drehen oder **automatisch ausrichten**. Referenzwände nachzeichnen. Danach zeigt die App für jede Wand die Abweichung in cm, farbig markiert (grün ≤ 3 cm, gelb ≤ 10 cm, rot darüber), mit Tabelle. |
| **Mehrere Scans** | Weitere Scans lassen sich zum Projekt hinzufügen und dann als Gruppe verschieben bzw. drehen, damit sie zusammenpassen. |
| **Rückgängig** | Undo/Redo (auch Strg+Z / Strg+Y). Automatisches Speichern. |
| **Export** | **GLB** (glTF, z. B. für Blender, SketchUp, Online-Viewer), **OBJ**, **SVG**-Grundriss (Maßstab 1:100 beim Drucken in mm), **Projektdatei (JSON)** zum Austausch zwischen iPhone und Web, **USDZ** des Original-Scans (iPhone). |
| **Web-Interface** | Dieselbe App läuft im Browser (Desktop und Mobil). Scannen geht nur auf dem iPhone, alles andere auch im Web. |
| **Cloud-Sync (optional)** | Mit Supabase: anmelden und Projekte zwischen iPhone und Web synchronisieren. Ohne Supabase funktioniert alles lokal, und der Austausch läuft über die Projektdatei. |

Unter „Beispiel ansehen“ gibt es eine Demo-Wohnung mit Grundriss und absichtlichen Abweichungen. Damit lassen sich alle Funktionen im Browser ausprobieren.

## Schnellstart (Web)

```bash
cd raumscan
npm install          # kopiert auch pdf.js nach public/pdfjs
npm run web          # Entwicklungsserver, im Browser öffnen
npm run build:web    # statische Web-Version nach dist/ (auf jedem Webhosting lauffähig)
```

`dist/` ist eine Single-Page-App. Auf dem Webserver müssen unbekannte Pfade auf `index.html` zeigen (SPA-Fallback), z. B. bei Netlify, Vercel oder Cloudflare Pages.

## Auf das iPhone bringen (Mac + kostenlose Apple-ID)

Die App enthält ein eigenes natives Modul für RoomPlan (`modules/room-scanner`). Deshalb läuft sie **nicht in Expo Go**. Sie muss einmal mit Xcode gebaut werden. Ein kostenpflichtiger Apple-Developer-Account ist dafür nicht nötig.

**Voraussetzungen:**
- Mac mit aktuellem **Xcode**. Nach der Installation einmal öffnen und die Zusatzkomponenten installieren.
- Node.js 20 oder neuer.
- CocoaPods: `brew install cocoapods` bzw. `sudo gem install cocoapods`.
- iPhone mit LiDAR (12 Pro oder neuer, also auch 15 Pro) mit **iOS 17 oder neuer**.

**Schritte:**

1. In Xcode unter *Settings → Accounts* deine Apple-ID hinzufügen. Dadurch entsteht ein „Personal Team“.
2. Das iPhone per USB anschließen und entsperren. Wenn es fragt, „Diesem Computer vertrauen“ bestätigen.
3. Auf dem iPhone den **Entwicklermodus** einschalten: *Einstellungen → Datenschutz & Sicherheit → Entwicklermodus*. Danach startet das iPhone neu.
4. Im Terminal:
   ```bash
   cd raumscan
   npm install
   npx expo run:ios --device
   ```
   Wähle dein iPhone aus der Liste. Der Befehl erzeugt den Ordner `ios/`, installiert die Pods, baut die App und installiert sie.
5. Falls Xcode eine Signierung verlangt: `ios/RaumScan.xcworkspace` öffnen. Dann *Target RaumScan → Signing & Capabilities → Team* auf dein Personal Team stellen. Ist die Bundle-ID `de.raumscan.app` schon vergeben, ändere sie in `app.json` (`ios.bundleIdentifier`) auf etwas Eigenes, z. B. `de.deinname.raumscan`. Danach `npx expo prebuild --clean` und Schritt 4 wiederholen.
6. Beim ersten Start auf dem iPhone: *Einstellungen → Allgemein → VPN & Geräteverwaltung →* deinem Entwicklerzertifikat vertrauen.

Hinweise:
- Mit einer kostenlosen Apple-ID ist die App **7 Tage** gültig. Danach Schritt 4 einfach wiederholen. Deine Projekte bleiben erhalten.
- `npx expo run:ios --device` startet zusätzlich einen Entwicklungsserver (Metro). Für eine eigenständige App ohne Mac im Hintergrund baust du mit `npx expo run:ios --device --configuration Release`.
- Der Ordner `ios/` wird generiert und nicht eingecheckt. Natives Verhalten wird über `app.json` konfiguriert.
- Mit einem kostenpflichtigen Developer-Account geht es auch über EAS in der Cloud: `npx eas-cli@latest build -p ios --profile preview`. Danach ist TestFlight bzw. der App Store möglich.

## So wird gescannt

1. Projekt anlegen → **„Räume scannen“**.
2. Das iPhone langsam durch den Raum bewegen und Wände, Ecken, Türen und Möbel erfassen. RoomPlan zeigt live eine Vorschau.
3. **„Raum abschließen“** drücken. Für den nächsten Raum **„Weiterer Raum“** wählen und durch die Tür hindurch weiterscannen. Die Räume werden dann automatisch zusammengesetzt.
4. **„Übernehmen“** öffnet den Editor.

Tipps: Gutes Licht hilft. Spiegel und große Glasflächen stören den Scan. Gehe nah an Ecken heran.

RoomPlan misst die **Innenflächen** der Wände. Die Wanddicke wird geschätzt, bei Innenwänden am besten im Editor korrigieren.

## Vergleich mit dem Grundriss

1. Im Editor auf **„Vergleich“** wechseln und unter **1 · Grundriss** ein PDF (erste Seite) oder Bild laden.
2. **2 · Maßstab:** Zwei Punkte mit bekanntem Abstand antippen, z. B. eine bemaßte Wand, und den Abstand in Metern eingeben.
3. **3 · Ausrichten:** Den Plan verschieben und drehen, bis er grob passt. Wenn Referenzwände nachgezeichnet sind (Schritt 4), richtet **„Automatisch ausrichten“** den Plan exakt aus.
4. **4 · Referenzwände:** Die Wände des Plans nachzeichnen. Dazu entlang der Innenkante je zwei Punkte setzen.
5. **5 · Abweichungen:** Tabelle und farbige Wände zeigen für jede Wand den Längenunterschied und den Versatz zum Plan.

## Cloud-Sync einrichten (optional)

1. Ein kostenloses Projekt auf [supabase.com](https://supabase.com) anlegen.
2. Im SQL-Editor den Inhalt von `supabase/schema.sql` ausführen. Das legt die Tabelle und die Zugriffsregeln an: jede Person sieht nur ihre eigenen Projekte.
3. `.env.example` nach `.env` kopieren und URL sowie `anon`-Key eintragen (*Project Settings → API*).
4. Die App neu starten bzw. neu bauen. Unter dem Wolken-Symbol kannst du dich registrieren und anmelden.

Synchronisiert wird nach „neuester Stand gewinnt“. Gelöschte Projekte werden auch in der Cloud gelöscht.

## Projektstruktur

```
raumscan/
├─ modules/room-scanner/      natives Expo-Modul (Swift): RoomPlan-Scan, USDZ-Export, PDF-Rendering
├─ src/app/                   Screens (Expo Router): Projektliste, Projekt, Editor, Konto
├─ src/components/editor/     Editor als Expo-DOM-Komponente: 2D-Plan (SVG), 3D (three.js), Vergleich, Inspektor, Exporte
├─ src/lib/                   Datenmodell, Geometrie, RoomPlan-Umrechnung, Speicher, Cloud, Dateien
├─ supabase/schema.sql        Datenbankschema für den optionalen Sync
└─ tests/                     Unit-Tests für Geometrie, Vergleich und RoomPlan-Umrechnung
```

Der Editor ist eine Expo-DOM-Komponente (`'use dom'`): Im Web läuft er direkt, auf dem iPhone in einer eingebetteten WebView. So gibt es nur einen Editor-Code für beide Plattformen.

Datenmodell: Meter, Y-Achse nach oben. Im Grundriss gilt (x, y) = (Welt-x, Welt-z).

## Entwicklung

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm test            # Unit-Tests (node:test)
```

## Stand und Grenzen

- Web-Version, Editor, Vergleich und Exporte sind getestet: Unit-Tests sowie automatisierte Browser-Tests auf Desktop und iPhone-Größe.
- Der **Swift-Code** (RoomPlan-Modul) konnte in der Entwicklungsumgebung nicht kompiliert werden, weil dafür ein Mac nötig ist. Falls Xcode beim ersten Build einen Fehler meldet, bitte die Meldung schicken.
- Scans aus **getrennten** Sitzungen liegen in eigenen Koordinatensystemen. Sie werden im Editor als Gruppe verschoben bzw. gedreht (Inspektor → Scan). Am einfachsten scannst du ein ganzes Stockwerk in **einer** Sitzung mit „Weiterer Raum“.
- PDF-Grundrisse: Es wird die erste Seite verwendet.
- Die exportierte 3D-Datei (GLB/OBJ) enthält Wände, Öffnungen, Böden und Möbel als einfache Körper.
