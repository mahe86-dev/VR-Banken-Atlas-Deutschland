# VR-Banken Atlas Deutschland

Interaktive Choropleth-Visualisierung öffentlich zugänglicher Geschäftskennzahlen aller deutschen Volksbanken und Raiffeisenbanken (Genossenschaftsbanken) von **2018 bis 2025**, projiziert auf die **400 amtlichen Landkreise & kreisfreien Städte** sowie die **16 Bundesländer**.

---

## Funktionsübersicht

- **Interaktive Deutschlandkarte (D3-Geo SVG):**
  - Flächenfärbung dynamisch gekoppelt an die ausgewählte Kennzahl (Executive-Finanz-Farbskalen, 96-%-Perzentil-Skalierung bei Bestandsgrößen, divergierende Skala bei YoY-Wachstumsraten).
  - **Mouse-Over-Hervorhebung** mit goldener Kontur und Finanz-Tooltip (Bezirksname, Bundesrang, Kennzahlenwert, Anzahl VR-Banken, Bilanzwachstum zum Vorjahr).
  - **Zoom & Pan** (Mausrad / Pinch-to-Zoom + Zoom-Steuerung) sowie Umschaltung zwischen **400 Landkreisen** und **16 Bundesländern**.
  - Kreise ohne eigenen VR-Bank-Hauptsitz (Versorgung über Filialen benachbarter Institute) werden datengetreu neutral grau dargestellt.
- **Filter-Dropdown & Dual-Range-Slider:**
  - **14 Kennzahlen** in 4 Kategorien (Bilanz & Volumen, Pro-Kopf & Relationen, Wachstum YoY, Institutsstruktur).
  - **Wertebereichs-Slider** mit Verteilungs-Histogramm: Bezirke außerhalb der gewählten Grenzen werden entsättigt, sodass nur Zielbezirke farblich hervorgehoben bleiben.
  - **Überregionale-Institute-Toggle** zum Ein-/Ausblenden von apoBank, BBBank, Sparda-, PSD- und Spezialbanken.
- **Bezirk-Dossier Popup & Historischer Verlauf (2018–2025):**
  - Klick auf einen Bezirk öffnet ein schwebendes Detail-Popup mit allen 14 Kennzahlen, Vorjahres-Deltas, lokalem Jahres-Umschalter, der Tabelle aller im Bezirk ansässigen VR-Banken sowie dem GuV-Regionalverbands-Benchmark.
  - Neben **jeder Kennzahl** befindet sich ein **„Visualisieren“**-Button, der den historischen Zeitverlauf über alle 8 Jahre (2018–2025) als Linien- oder Balkendiagramm (inkl. Gesamtveränderung, CAGR und optionaler Vergleichslinie, siehe [Methodik](#methodik--einschränkungen)) anzeigt.
- **GuV- & Gewinn-Benchmarks:** Eigenes Executive-Modal mit den offiziellen bundesweiten BVR-Ertragsdaten (Zinsüberschuss, Provisionsüberschuss, Jahresüberschuss vor/nach Steuern, Cost-Income-Ratio), Mitglieder-, Mitarbeiter- und Filialzahlen, Harter Kernkapitalquote (CET1) sowie Regionalverbands-Kennzahlen (GVB, BWGV, Genoverband).
- **Design & Mobile:** Helles **Executive-Finanz-Theme** als Standard (inkl. Dark-Mode-Umschalter), optimiert für Desktop und Smartphone (einklappbare mobile Filterleiste, mobile Suche).

---

## Projektstruktur

```text
VR_Banken/
├── .github/workflows/
│   └── deploy-pages.yml          # Automatisches Build, Test & GitHub-Pages-Deployment
├── pipeline/                     # Reproduzierbare Python-Datenpipeline (optional für Updates)
│   ├── fetch_sources.py          # Abruf BVR-PDFs (2018–2025), BKG VG2500, GeoNames, Wikidata
│   ├── parse_bvr.py              # PDF-Tabellenextraktion aller 8 Jahrgänge + BVR-GuV-Berichte
│   ├── geocode_aggregate.py      # AGS-Zuordnung aller 6.038 Bank-Jahres-Datensätze & Kennzahlen-Aggregation
│   ├── validate_data.py          # Summen-, Plausibilitäts- und Regressionsprüfungen
│   └── requirements.txt
├── public/data/                  # Fertig aufbereitete, statische Datensätze für die Web-App
│   ├── vr_dataset.json           # Alle Bezirks-, Bank- und Benchmark-Daten (2018–2025)
│   ├── germany_kreise.json       # Vereinfachtes BKG VG2500 GeoJSON (400 Landkreise)
│   └── germany_laender.json      # Vereinfachtes BKG VG2500 GeoJSON (16 Bundesländer)
├── src/
│   ├── components/
│   │   ├── HeaderBar.tsx         # Jahresauswahl, Ebenen-Toggle, Suche, GuV-Button, Theme-Toggle
│   │   ├── FilterSidebar.tsx     # Kennzahlen-Dropdown, Dual-Slider + Histogramm, Legende, Top-Liste
│   │   ├── GermanyMap.tsx        # Interaktive D3-Geo-Deutschlandkarte mit Zoom, Hover & Tooltip
│   │   ├── DistrictPopup.tsx     # Detail-Popup je Bezirk mit KPIs, Bankenliste & Regional-Benchmark
│   │   ├── HistoryChartPanel.tsx # Recharts-Zeitverlaufsdiagramm (2018–2025) je Kennzahl
│   │   └── BenchmarksModal.tsx   # BVR GuV-, Gewinn-, CIR- und Kapital-Benchmark-Modal
│   ├── hooks/useAtlasData.ts     # Ladelogik mit relativem BASE_URL-Pfad für GitHub Pages
│   ├── types/metrics.ts          # TypeScript-Datenmodell & Kennzahlen-Katalog (14 Metriken)
│   ├── utils/                    # Zahlenformatierung, Farbskalen, Histogramm & Unit-Tests
│   └── dataset.test.ts           # Plausibilitätstests für public/data/vr_dataset.json (laufen in der CI)
├── VR-Banken-Atlas-starten.bat   # Windows-Doppelklick-Startskript
├── vite.config.ts                # Vite-Konfiguration (base: './' für GitHub Pages)
└── package.json
```

---

## Lokal starten

- **Per Doppelklick (Windows):** `VR-Banken-Atlas-starten.bat` starten (öffnet automatisch `http://127.0.0.1:5173/`).
- **Per Terminal:**
  ```powershell
  npm install
  npm run dev
  ```
- **Tests & Produktions-Build:**
  ```powershell
  npm run test
  npm run build
  ```

---

## Daten-Pipeline erneut ausführen (optional für künftige BVR-Jahrgänge)

Die aufbereiteten Daten liegen bereits vollständig unter `public/data/`. Nur wenn zu einem späteren Zeitpunkt neue BVR-Jahrgänge nachgeladen werden sollen:

```powershell
python -m venv pipeline\.venv
pipeline\.venv\Scripts\pip install -r pipeline\requirements.txt
pipeline\.venv\Scripts\python pipeline\fetch_sources.py
pipeline\.venv\Scripts\python pipeline\parse_bvr.py
pipeline\.venv\Scripts\python pipeline\geocode_aggregate.py
pipeline\.venv\Scripts\python pipeline\validate_data.py
npm run test
```

`fetch_sources.py` lädt neben den BVR-PDFs und Geodaten auch die Kreis-Einwohnerzahlen von Wikidata (`pipeline/raw/ref/wikidata_districts.json`); `geocode_aggregate.py` verwendet je Kreis den jüngsten Stichtag. Mehrdeutige Ortszuordnungen gibt `geocode_aggregate.py` als `[review]`-Liste aus. Bei neuen Jahrgängen diese Liste prüfen und bei Bedarf `BANK_AGS_OVERRIDES` ergänzen.

---

## Methodik & Einschränkungen

- **Zuordnung nach Hauptsitz:** Jede Bank wird vollständig dem Kreis ihres juristischen Sitzes zugerechnet (nicht nach Filialen aufgeteilt). Die Zuordnung erfolgt über Ortsname/PLZ (GeoNames) mit manuellen Korrekturen für mehrdeutige Orte. Sie liegt für alle Datensätze vor, ist aber nicht für jede Bank einzeln amtlich geprüft.
- **Fusionen** verschieben Bilanzsummen zwischen Kreisen. Wachstumsraten (YoY) und Pro-Kopf-Werte einzelner Kreise spiegeln daher oft Fusionen und nicht organisches Wachstum wider. YoY wird immer gegen das direkte Vorjahr berechnet; hatte ein Kreis im Vorjahr keinen Hauptsitz, gibt es keine Wachstumsrate.
- **Abdeckung:** Die BVR-Einzelbankliste enthält die BAG Hamm und die TeamBank nicht. Bankanzahl und Summen liegen deshalb um 2 Institute bzw. rund 1 % unter den offiziellen BVR-Gesamtwerten.
- **Vergleichswerte in den Diagrammen:** Für additive Größen (Bilanzsumme, Einlagen, Kredite, Bankanzahl) ist der Vergleichswert der Durchschnitt je Kreis bzw. Bundesland *mit* VR-Hauptsitz. Für Quoten, Pro-Kopf-Werte und Wachstumsraten ist es der Wert für Deutschland insgesamt (Summe aller Banken ÷ Summe der Bezugsgröße).
- **Quoten-Veränderungen** (LDR, Spareinlagen-Anteil) werden in Prozentpunkten angegeben.
- **GuV-Benchmarks** stammen aus den BVR-Jahresberichten (2018–2023, jeweils endgültige Werte aus der Vorjahresspalte des Folgeberichts) bzw. der BVR-Ertragsentwicklung (2024, 2025 vorläufig). Die **Cost-Income-Ratio** wird für alle Jahre einheitlich als Verwaltungsaufwand ÷ (Zins- + Provisionsüberschuss) berechnet. Die Kapitalquoten (CET1, Eigenmittel) beziehen sich auf die konsolidierte Genossenschaftliche FinanzGruppe.
- **Einwohner:** Wikidata (P1082) mit dem jeweils jüngsten verfügbaren Stichtag je Kreis; die Stichtage sind nicht ganz einheitlich.

---

## Auf GitHub Pages veröffentlichen (mit Git Extensions)

Dieses Repository ist bereits lokal auf dem Branch **`main`** initialisiert und committed. Zum Veröffentlichen fehlen nur noch 4 Schritte:

1. Auf [github.com](https://github.com) ein neues **öffentliches** Repository anlegen (z. B. `vr-banken-atlas` – *ohne* README, `.gitignore` oder License erstellen, da diese bereits vorhanden sind).
2. In **Git Extensions** diesen Ordner (`c:\AI\Antigravity\VR_Banken`) öffnen → unter **Repository → Remote repositories** ein Remote namens `origin` mit der **HTTPS-URL** deines neuen GitHub-Repos (z. B. `https://github.com/<dein-name>/vr-banken-atlas.git`) hinzufügen.
3. Auf **Push** klicken und den Branch **`main`** zu `origin` pushen *(einmaligen Browser-Login mit 2FA bestätigen)*.
4. Auf GitHub im Repository unter **Settings → Pages → Build and deployment → Source** auf **„GitHub Actions“** umstellen.

Nach ca. 1 Minute baut GitHub die App automatisch und sie ist unter `https://<dein-name>.github.io/<repo-name>/` auf PC und Smartphone erreichbar.

---

## Datenquellen & Lizenzen

- **Finanzdaten:** Bundesverband der Deutschen Volksbanken und Raiffeisenbanken (BVR) – *Liste aller Genossenschaftsbanken* (2018–2025) sowie BVR Ertrags-, Kapital- und Strukturberichte; Regionalverbands-Eckdaten (GVB, BWGV, Genoverband). *(Inoffizielle Visualisierung, keine amtliche Publikation des BVR.)*
- **Geodaten:** © GeoBasis-DE / BKG (`VG2500`, Datenlizenz Deutschland – Namensnennung – Version 2.0, `dl-de/by-2-0`).
- **Ortszuordnung & Einwohner:** GeoNames (`CC BY 4.0`) & Wikidata (`CC0`).
