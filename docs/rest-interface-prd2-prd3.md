# REST-Schnittstelle PRD 2 -> PRD 3

Diese Schnittstelle uebertraegt das JSON-kompatible Importresultat aus dem Excel-Import von PRD 2 an PRD 3. PRD 3 erzeugt daraus pro `consumption_report` genau einen Monitoring-Fall in Prisma/SQLite.
PRD 2 uebergibt ausschliesslich strukturierte Importresultate und keine Excel-Dateien. BRMS-, WFMS- und SAP-Mock-Logik gehoeren nicht zu diesem Vertrag.
Fuer die Demo basiert PRD 2 primaer auf der Vorlage `public/templates/Lieferant_L001_Sammelabrechnung_Q2_26.xlsx` mit den fachlichen Spalten `Verbrauchsdatum`, `Abrechnungszeitraum`, `Produktionslinie`, `Supplier Asset ID`, `Ersatzteil Nummer`, `Menge (Stk)` und `Gesamtkosten Position (CHF)`.

## Endpoint

`POST /api/monitoring/imports`

## Request

```json
{
  "import_id": "IMP-2026-Q1-001",
  "source_file": "ersatzteilverbraeuche_muster_components_2026_Q1.xlsx",
  "vendor": "Muster Components AG",
  "period": "2026-Q1",
  "uploaded_at": "2026-06-10T10:30:00.000Z",
  "status": "success",
  "summary": {
    "rows_total": 3,
    "rows_valid": 3,
    "rows_invalid": 0
  },
  "consumption_reports": [
    {
      "report_id": "VR-001",
      "original_row_number": 2,
      "reporting_date": "2026-03-31",
      "vendor": "Muster Components AG",
      "period": "2026-Q1",
      "asset_id": "ASSET-1001",
      "spare_part_number": "SP-4711",
      "spare_part_description": "Filtereinsatz",
      "quantity": 4,
      "unit_cost": 120.5,
      "total_cost": 482,
      "production_line": "LINE-A",
      "supplier_comment": ""
    }
  ],
  "errors": []
}
```

## Response

### Erfolg

```json
{
  "message": "Monitoring-Faelle erstellt.",
  "created": 3,
  "ids": ["mc_1", "mc_2", "mc_3"]
}
```

### Fehler

```json
{
  "message": "Importdaten konnten nicht verarbeitet werden.",
  "error_code": "INVALID_PAYLOAD"
}
```

## Environment Variable

`MONITORING_IMPORT_URL`

Beispiel:

```bash
MONITORING_IMPORT_URL=https://<ngrok-url-des-monitoring-prototyps>/api/monitoring/imports
```

PRD 2 sendet das Payload direkt an die vollstaendige Ziel-URL aus `MONITORING_IMPORT_URL`.
Aus Kompatibilitaetsgruenden wird `MONITORING_API_BASE_URL` weiterhin unterstuetzt; daraus wird intern `POST {MONITORING_API_BASE_URL}/api/monitoring/imports` aufgebaut.
Wenn keine URL konfiguriert ist, erfolgt kein Request und die UI zeigt ein kontrolliertes Monitoring-Fehlerfeedback an.

## Fehlerfaelle

- ungueltiges JSON
- fehlende Pflichtfelder
- leeres `consumption_reports`-Array
- PRD 3 nicht erreichbar
- DB-Fehler in PRD 3
- Timeout beim REST-Aufruf
- fehlende oder ungueltige `MONITORING_IMPORT_URL`

## Ablauf

1. PRD 2 importiert die XLSX-Datei.
2. PRD 2 erstellt daraus ein `importResult`.
3. Bei `success` sendet PRD 2 das Payload als JSON an PRD 3.
4. PRD 3 validiert das Payload.
5. PRD 3 legt pro `consumption_report` einen Monitoring-Fall mit Status `IMPORTIERT` an.
6. PRD 3 beantwortet den Request mit der Anzahl erzeugter Faelle und deren IDs.

## Hinweis

Die Schnittstelle ist bewusst einfach gehalten. Es gibt keine produktive Authentifizierung, keine SAP-Integration und keine Process Engine.
PRD 2 sendet nur bei `success` an PRD 3. `failed` wird lokal angezeigt und nicht uebergeben.
