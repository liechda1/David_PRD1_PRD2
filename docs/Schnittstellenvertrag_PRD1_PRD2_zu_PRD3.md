# Schnittstellenvertrag PRD1 / PRD2 zu PRD3

| Feld | Wert |
|---|---|
| Dokumenttyp | Schnittstellenvertrag |
| Version | v001 |
| Datum | 2026-06-14 |
| Adressaten | David L., Verantwortlicher PRD3 |
| Anbieter | PRD3 Monitoring- und Prüfapplikation |
| Konsumenten | PRD2 Excel-Import / Datenübernahme; PRD1 Lieferantenportal-Prototyp indirekt |
| Technische Basis | Next.js Route Handler unter `/api/monitoring/imports/*` |
| Import Contract | `monitoring-import-api-v1` |
| Öffentliche Ziel-URL | `MONITORING_IMPORT_URL` oder Ngrok-HTTPS-URL |

## Ziel

Dieser Vertrag beschreibt, wie PRD1 und PRD2 Daten an PRD3 übergeben, ohne direkt auf Prisma, SQLite, Seed-Daten oder interne Monitoring-Modelle zuzugreifen.

Der Vertrag trennt drei Integrationsarten:

1. PRD1 nimmt die Demo-Vorlage `Lieferant_L001_Sammelabrechnung_Q2_26.xlsx` entgegen und übergibt sie an PRD2.
2. PRD2 liest die Excel-Datei ein, validiert sie formal und erzeugt ein strukturiertes JSON-kompatibles Importresultat.
3. PRD2 sendet nur erfolgreiche Importresultate an PRD3, damit PRD3 daraus Monitoring-Fälle erzeugen kann.

Nicht Bestandteil dieses Vertrags sind produktive Lieferanten-Authentifizierung, produktive SAP-Integration, direkte Datenbankzugriffe, Verarbeitung von PDF-Quartalsabrechnungen, fachliche Plausibilitätsprüfung, BRMS-Logik oder produktive Archivierung.

## Rollen und Verantwortlichkeiten

| Rolle | Verantwortung | Darf |
|---|---|---|
| PRD1 Lieferantenportal | Stellt die Upload-Seite bereit und nimmt `.xlsx`-Dateien entgegen | Datei an PRD2 übergeben, Upload- und Importstatus anzeigen |
| PRD2 Excel-Import | Prüft Excel-Dateien formal und erzeugt strukturierte Verbrauchsmeldungen | Bei `success` Importresultat an PRD3 senden |
| PRD3 Monitoring- und Prüfapplikation | Übernimmt erfolgreiche Importresultate und erzeugt Monitoring-Fälle | Monitoring-Fälle speichern, Status `Importiert` setzen, spätere Prüfung vorbereiten |
| PRD3-Verantwortlicher | Stellt Endpunkt, Schema, Fehlerformat und Demo-Datenannahmen bereit | API-Version stabil halten, Testfälle mit PRD1/PRD2 abstimmen |
| PRD1/PRD2-Verantwortlicher | Stimmt Payload, Testdateien und Fehlerfälle gegen diesen Vertrag ab | Nur vereinbarte Payloads senden, keine DB-Direktzugriffe nutzen |

## Gemeinsame technische Regeln

| Thema | Regel |
|---|---|
| Ziel-URL lokal | `http://localhost:3000/api/monitoring/imports` |
| Öffentlicher Tunnel | Ngrok auf Port `3000`, falls PRD1/PRD2 PRD3 nicht lokal erreichen können |
| Umgebungsschlüssel | `MONITORING_IMPORT_URL` |
| Authentifizierung MVP | Keine produktive Authentifizierung |
| Optionaler Demo-Token | `Authorization: Bearer <MONITORING_API_TOKEN>`, nur falls explizit implementiert |
| Response-Format | Immer JSON |
| Request-Format | Immer JSON |
| Browser-Redirects | Keine Redirects aus API-Endpunkten |
| Direkter DB-Zugriff | Nicht erlaubt für PRD1/PRD2 |
| Excel-Datei an PRD3 | Nicht erlaubt; PRD3 erhält nur strukturierte JSON-Daten |
| PDF-Quartalsabrechnung an PRD3 | Nicht Bestandteil dieses Vertrags |
| Maximaler Umfang | 200 `consumption_reports` pro Import |
| Idempotenzanker | `import_id` |
| Fehlerformat | `{ "contractVersion": "...", "error": "...", "details": [...] }` |

Wenn externe Komponenten den lokalen PRD3-Endpunkt nicht direkt erreichen können, wird PRD3 über einen Ngrok-Tunnel auf Port `3000` freigegeben. PRD1/PRD2 verwenden dann die ausgegebene HTTPS-URL als `MONITORING_IMPORT_URL`.

Für den MVP gilt: Es gibt nur `success` und `failed`. Der Status `partial_error` ist nicht Teil des Vertrags. PRD2 sendet nur bei `success` an PRD3. Bei `failed` wird der Fehler im Upload-/Import-Frontend angezeigt und nicht an PRD3 weitergegeben.

## Änderungshistorie

| Version | Datum | Anlass | Kurzbeschreibung |
|---|---|---|---|
| v001 | 2026-06-14 | Initiale Erstellung | Erster Schnittstellenvertrag für PRD1/PRD2 zu PRD3 mit erfolgreichem Import-Ingest und klarer MVP-Abgrenzung. |

## Import-Ingest API

Der Import-Ingest ist der einzige Schreibpfad dieses Vertrags.

| Feld | Wert |
|---|---|
| Methode | `POST` |
| Pfad | `/api/monitoring/imports` |
| Vollständige lokale URL | `http://localhost:3000/api/monitoring/imports` |
| Contract | `monitoring-import-api-v1` |
| Erlaubter Importstatus | Nur `success` |
| Nicht erlaubter Importstatus | `failed`, `partial_error` |
| Idempotenzanker | `import_id` |
| Zweck | Erzeugt aus strukturierten Verbrauchsmeldungen Monitoring-Fälle in PRD3 |

PRD3 akzeptiert keine Excel-Dateien und keine freien Rohdaten. PRD3 akzeptiert nur ein strukturiertes Importresultat aus PRD2.
PRD2 mappt dabei fuer die Demo primär aus der Vorlage `Lieferant_L001_Sammelabrechnung_Q2_26.xlsx` mit den Spalten `Verbrauchsdatum`, `Abrechnungszeitraum`, `Produktionslinie`, `Supplier Asset ID`, `Ersatzteil Nummer`, `Menge (Stk)` und `Gesamtkosten Position (CHF)`.

### Request Body

```json
{
  "contractVersion": "monitoring-import-api-v1",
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
      "reporting_date": "2026-03-31",
      "vendor": "Muster Components AG",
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

### Pflichtfelder Top-Level

| Feld | Typ | Regel |
|---|---|---|
| `contractVersion` | string | Muss exakt `monitoring-import-api-v1` sein |
| `import_id` | string | Darf nicht leer sein; dient als Idempotenzanker |
| `source_file` | string | Name der ursprünglich importierten Excel-Datei |
| `vendor` | string | Lieferantenname oder Lieferanten-ID |
| `period` | string | Format `YYYY-QX`, z. B. `2026-Q1` |
| `uploaded_at` | datetime | Muss als Datum interpretierbar sein |
| `status` | string | Muss exakt `success` sein |
| `summary` | object | Muss Importzusammenfassung enthalten |
| `consumption_reports` | array | Muss mindestens einen gültigen Verbrauchsdatensatz enthalten |
| `errors` | array | Muss bei `success` leer sein |

### Pflichtfelder `summary`

| Feld | Typ | Regel |
|---|---|---|
| `rows_total` | number | Anzahl gelesener Datenzeilen |
| `rows_valid` | number | Anzahl formal gültiger Datenzeilen |
| `rows_invalid` | number | Muss bei erfolgreicher Übergabe `0` sein |

### Pflichtfelder `consumption_reports`

| Feld | Typ | Regel |
|---|---|---|
| `report_id` | string | Darf nicht leer sein; eindeutig innerhalb des Imports |
| `reporting_date` | date | Muss als Datum interpretierbar sein |
| `vendor` | string | Muss zum Top-Level-`vendor` passen oder fachlich erklärbar sein |
| `asset_id` | string | Darf nicht leer sein |
| `spare_part_number` | string | Darf nicht leer sein |
| `spare_part_description` | string | Optional, aber empfohlen |
| `quantity` | number | Muss grösser oder gleich `0` sein |
| `unit_cost` | number | Muss grösser oder gleich `0` sein |
| `total_cost` | number | Muss grösser oder gleich `0` sein |
| `production_line` | string | Darf nicht leer sein |
| `supplier_comment` | string | Optional |

Zusatzfelder sind im MVP nicht vorgesehen. Falls Zusatzfelder nötig werden, müssen sie versioniert oder explizit ergänzt werden.

## Erfolgsantwort

Bei erstmaliger Verarbeitung:

```json
{
  "contractVersion": "monitoring-import-api-v1",
  "status": "accepted",
  "import_id": "IMP-2026-Q1-001",
  "monitoring_import_id": "MON-IMPORT-2026-Q1-001",
  "created_cases": 3,
  "skipped_cases": 0,
  "cases": [
    {
      "monitoring_case_id": "MC-2026-Q1-001",
      "report_id": "VR-001",
      "status": "Importiert"
    }
  ]
}
```

Erwartung:

- HTTP `201 Created`
- `contractVersion` ist `monitoring-import-api-v1`
- Für jede gültige Verbrauchsmeldung wird ein Monitoring-Fall erstellt.
- Jeder neue Monitoring-Fall startet mit Status `Importiert`.
- PRD3 führt noch keine fachliche Plausibilitätsprüfung aus.

Bei erneuter Übermittlung desselben `import_id`:

```json
{
  "contractVersion": "monitoring-import-api-v1",
  "status": "already_processed",
  "import_id": "IMP-2026-Q1-001",
  "monitoring_import_id": "MON-IMPORT-2026-Q1-001",
  "created_cases": 0,
  "skipped_cases": 3,
  "cases": [
    {
      "monitoring_case_id": "MC-2026-Q1-001",
      "report_id": "VR-001",
      "status": "Importiert"
    }
  ]
}
```

Erwartung:

- HTTP `200 OK`
- Keine doppelten Monitoring-Fälle
- Bestehende Fälle bleiben fachlich konsistent

## Beispiel: Happy Path Import

```bash
curl -s -i \
  -H "Content-Type: application/json" \
  --data '{
    "contractVersion": "monitoring-import-api-v1",
    "import_id": "IMP-2026-Q1-001",
    "source_file": "ersatzteilverbraeuche_muster_components_2026_Q1.xlsx",
    "vendor": "Muster Components AG",
    "period": "2026-Q1",
    "uploaded_at": "2026-06-10T10:30:00.000Z",
    "status": "success",
    "summary": {
      "rows_total": 1,
      "rows_valid": 1,
      "rows_invalid": 0
    },
    "consumption_reports": [
      {
        "report_id": "VR-001",
        "reporting_date": "2026-03-31",
        "vendor": "Muster Components AG",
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
  }' \
  http://localhost:3000/api/monitoring/imports
```

Erwartung:

- HTTP `201 Created`
- Monitoring-Fall wird erzeugt
- Status des Falls ist `Importiert`
- Fall erscheint in der Monitoring- und Prüfapplikation

## Beispiel: Importfehler wird nicht an PRD3 gesendet

PRD2 darf bei folgendem Zustand keinen Call an PRD3 ausführen:

```json
{
  "contractVersion": "monitoring-import-api-v1",
  "import_id": "IMP-2026-Q1-ERROR-001",
  "source_file": "fehlerhafte_datei.xlsx",
  "vendor": "Muster Components AG",
  "period": "2026-Q1",
  "uploaded_at": "2026-06-10T10:30:00.000Z",
  "status": "failed",
  "summary": {
    "rows_total": 3,
    "rows_valid": 0,
    "rows_invalid": 3
  },
  "consumption_reports": [],
  "errors": [
    {
      "row": 2,
      "field": "asset_id",
      "message": "Pflichtfeld fehlt."
    }
  ]
}
```

Erwartung:

- PRD2 zeigt den Fehler im Upload-/Import-Frontend.
- PRD2 sendet keinen Request an PRD3.
- PRD3 erzeugt keine Monitoring-Fälle.

Falls PRD3 trotzdem `status = failed` erhält:

- HTTP `400 Bad Request`
- Keine Monitoring-Fälle werden erstellt.

## Optional: Monitoring-Import lesen

Dieser Abschnitt ist optional und nur nötig, falls PRD1/PRD2 nachträglich den Status eines bereits übergebenen Imports anzeigen sollen.

| Methode | Pfad | Zweck | Filter / Parameter |
|---|---|---|---|
| `GET` | `/api/monitoring/imports/{import_id}` | Einzelnen Importstatus lesen | `import_id` im Pfad |
| `GET` | `/api/monitoring/imports` | Importliste lesen | optional `vendor`, `period`, `status`, `limit` |

### Collection Response

```json
{
  "contractVersion": "monitoring-import-api-v1",
  "count": 1,
  "limit": 50,
  "filters": {
    "period": "2026-Q1"
  },
  "items": [
    {
      "import_id": "IMP-2026-Q1-001",
      "status": "accepted",
      "created_cases": 3,
      "period": "2026-Q1",
      "vendor": "Muster Components AG"
    }
  ]
}
```

## Fehlerstatus-Matrix

| Status | Gilt für | Bedeutung |
|---|---|---|
| `200 OK` | GET, idempotenter POST | Gültiger Call oder bereits verarbeiteter Import |
| `201 Created` | POST | Import wurde erstmals angenommen und Monitoring-Fälle wurden erzeugt |
| `400 Bad Request` | POST, GET | Ungültige Query-Parameter, ungültiger JSON-Body, `failed`, `partial_error` oder Schemafehler |
| `401 Unauthorized` | POST, GET | Fehlender oder falscher Bearer Token, falls Demo-Token aktiviert ist |
| `404 Not Found` | GET | Unbekannte `import_id` |
| `409 Conflict` | POST | `import_id` existiert bereits mit anderem Inhalt oder widersprüchlichen Daten |
| `413 Payload Too Large` | POST | Zu viele Verbrauchsmeldungen oder zu grosser Request |
| `500 Internal Server Error` | POST, GET | Lokaler Server- oder Konfigurationsfehler |

Fehlerantwort:

```json
{
  "contractVersion": "monitoring-import-api-v1",
  "error": "Importstatus failed wird von PRD3 nicht akzeptiert.",
  "details": [
    {
      "field": "status",
      "message": "Erlaubt ist nur success."
    }
  ]
}
```

## Daten- und Integrationsgrenzen

| Thema | Entscheidung |
|---|---|
| Excel-Datei | Bleibt bei PRD1/PRD2; wird nicht an PRD3 gesendet |
| Strukturierte Verbrauchsdaten | Werden von PRD2 an PRD3 gesendet |
| Formale Validierung | Liegt bei PRD2 |
| Fachliche Plausibilitätsprüfung | Nicht Bestandteil dieses Vertrags; spätere BRMS-/Prüflogik |
| Monitoring-Fall | Wird von PRD3 aus jeder gültigen Verbrauchsmeldung erzeugt |
| Prisma / SQLite | Nur PRD3 intern; kein direkter Zugriff durch PRD1/PRD2 |
| Seed-Daten | Lokale Wahrheit für Demo und Tests innerhalb der jeweiligen Komponente |
| Fehlerhafte Imports | Bleiben bei PRD1/PRD2 und werden nicht an PRD3 übertragen |
| `partial_error` | Im MVP ausgeschlossen |
| Produktive SAP-Anbindung | Out of Scope |
| Produktive Security / Userverwaltung | Out of Scope |
| Echte Roche- oder Lieferantendaten | Nicht erlaubt |

## Abnahmekriterien für PRD1/PRD2 und PRD3

Der Vertrag gilt als technisch nutzbar, wenn diese Punkte erfüllt sind:

1. PRD1 akzeptiert `.xlsx`-Dateien und lehnt falsche Dateitypen verständlich ab.
2. PRD1 übergibt angenommene Dateien an PRD2.
3. PRD2 erzeugt bei formal korrekter Datei ein Importresultat mit `status = success`.
4. PRD2 erzeugt bei fehlerhafter Datei ein Importresultat mit `status = failed`.
5. PRD2 sendet nur `success`-Importresultate an PRD3.
6. PRD2 sendet kein `partial_error` an PRD3.
7. PRD3 akzeptiert einen gültigen `POST /api/monitoring/imports`.
8. PRD3 erzeugt pro `consumption_reports`-Eintrag einen Monitoring-Fall.
9. Jeder erzeugte Monitoring-Fall startet mit Status `Importiert`.
10. Derselbe `import_id` erzeugt bei Wiederholung keine doppelten Monitoring-Fälle.
11. Ein Request mit `status = failed` liefert HTTP `400` und erzeugt keine Fälle.
12. Ein Request mit ungültigem Schema liefert eine verständliche JSON-Fehlerantwort.
13. Ein Zugriff über Ngrok-HTTPS liefert dieselbe JSON-Antwort wie lokal.
14. Es werden keine echten Unternehmens-, Lieferanten- oder Verbrauchsdaten verwendet.

## Testfälle

| Testfall | Eingabe | Erwartung |
|---|---|---|
| T1 Happy Path | Formal korrekte Excel-Datei, PRD2 sendet `success` an PRD3 | PRD3 erzeugt Monitoring-Fälle mit Status `Importiert` |
| T2 Falscher Dateityp | PRD1 erhält PDF oder CSV | Datei wird abgelehnt, PRD2 und PRD3 werden nicht aufgerufen |
| T3 Formaler Importfehler | Pflichtfeld fehlt oder Kosten sind negativ | PRD2 setzt `failed`, PRD3 wird nicht aufgerufen |
| T4 Fachlicher Ausreisser | Datei ist formal korrekt, aber Menge oder Kosten sind auffällig | PRD2 sendet `success`, PRD3 erzeugt Fall; fachliche Prüfung erfolgt später |
| T5 Doppelte Übergabe | Gleicher `import_id` wird zweimal gesendet | Keine doppelten Monitoring-Fälle |
| T6 Ungültiger Status | PRD3 erhält `partial_error` oder `failed` | HTTP `400`, keine Fälle |
| T7 Schemafehler | Pflichtfeld `period` oder `consumption_reports` fehlt | HTTP `400`, verständliche Fehlerdetails |
| T8 Ngrok-Test | Derselbe Request über Ngrok-URL | Gleiche Antwort wie lokal |
