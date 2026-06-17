'use client'

import { useActionState, useEffect, useRef } from 'react'
import { FileSpreadsheet, Info, ShieldCheck } from 'lucide-react'

import { submitSupplierUpload } from '@/app/supplier-upload/actions'
import { initialSupplierUploadState } from '@/app/supplier-upload/upload-state'
import { UploadSubmitButton } from '@/components/supplier-upload/upload-submit-button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const SUPPLIER_TEMPLATE_PATH =
  '/templates/Lieferant_L001_Sammelabrechnung_Q2_26.xlsx'

export function SupplierUploadForm() {
  const [state, formAction] = useActionState(
    submitSupplierUpload,
    initialSupplierUploadState
  )
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (state.status !== 'idle' && fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [state.status])

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="overflow-hidden rounded-[2rem] border border-border/70 bg-linear-to-br from-sky-50 via-white to-cyan-50 shadow-sm">
        <div className="grid gap-8 px-6 py-8 lg:grid-cols-[1.3fr_0.9fr] lg:px-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/80 px-3 py-1 text-xs font-medium text-sky-700">
              <FileSpreadsheet className="size-3.5" />
              Lieferantenportal Demo
            </div>
            <div className="space-y-3">
              <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                XLSX-Upload fuer 1st-Tier-Lieferanten
              </h1>
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
                Demo-Prototyp: Kein produktives Lieferantenportal, keine echten Roche- oder Lieferantendaten.
                Die Komponente nimmt ausschliesslich Demo-Dateien an, prueft den Dateityp und
                uebergibt die Datei anschliessend an die PRD2-Importlogik.
              </p>
            </div>
          </div>

          <div className="grid gap-3 rounded-2xl border border-sky-100 bg-white/90 p-5 text-sm shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-4 text-sky-700" />
              <p>Kein Login, keine SAP-Anbindung und keine produktive Ablage.</p>
            </div>
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 size-4 text-sky-700" />
              <p>
                Erwartet wird die Demo-Vorlage{' '}
                <span className="font-medium">Lieferant_L001_Sammelabrechnung_Q2_26.xlsx</span>.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 size-4 text-sky-700" />
              <p>PDF- und CSV-Dateien werden mit einer klaren Rueckmeldung abgelehnt.</p>
            </div>
          </div>
        </div>
      </div>

      <Card className="border-border/80 shadow-sm">
        <CardHeader>
          <CardTitle>Datei bereitstellen</CardTitle>
          <CardDescription>
            Bitte laden Sie Ihre ausgefuellte Sammelabrechnung als .xlsx hoch. Fuer die Demo
            wird genau die bereitgestellte Excel-Vorlage erwartet.
          </CardDescription>
        </CardHeader>
        <form action={formAction}>
          <CardContent className="space-y-5">
            <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 text-sm text-sky-950">
              <p className="font-medium text-sky-900">Vorlage fuer den Upload</p>
              <p className="mt-2">
                Laden Sie die verbindliche Demo-Vorlage herunter, fuellen Sie sie aus und laden
                Sie anschliessend dieselbe Datei-Struktur wieder hoch.
              </p>
              <a
                href={SUPPLIER_TEMPLATE_PATH}
                download
                className="mt-3 inline-flex rounded-full border border-sky-300 bg-white px-4 py-2 text-sm font-medium text-sky-900 transition hover:bg-sky-100"
              >
                Excel-Vorlage Sammelabrechnung herunterladen
              </a>
            </div>

            <div className="space-y-2">
              <Label htmlFor="supplier-file">Excel-Datei</Label>
              <Input
                ref={fileInputRef}
                id="supplier-file"
                name="file"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                required
                className="h-auto min-h-12 py-3"
              />
              <p className="text-xs text-muted-foreground">
                Erlaubt: <span className="font-medium">.xlsx</span>, maximal 10 MB. Erwartete
                Tabellenstruktur: Verbrauchsdatum, Abrechnungszeitraum, Produktionslinie,
                Supplier Asset ID, Ersatzteil Nummer, Menge (Stk), Gesamtkosten Position (CHF).
              </p>
            </div>

            {state.status !== 'idle' ? (
              <div
                className={cn(
                  'rounded-xl border px-4 py-3 text-sm',
                  state.status === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                )}
              >
                <p className="font-medium">{state.message}</p>
                {state.summary ? (
                  <div className="mt-2 space-y-1 text-xs sm:text-sm">
                    <p>Datei: {state.fileName || state.summary.file_name || 'Unbekannt'}</p>
                    <p>Tabelle: {state.summary.sheet_name || 'Unbekannt'}</p>
                    <p>Importstatus: {state.status === 'success' ? 'Erfolgreich' : 'Fehlgeschlagen'}</p>
                    <p>Anzahl gelesene Zeilen: {state.summary.total_rows}</p>
                    <p>Anzahl gueltige Zeilen: {state.summary.valid_rows}</p>
                    <p>Anzahl fehlerhafte Zeilen: {state.summary.invalid_rows}</p>
                    <p>Fehlermeldungen: {state.summary.error_count}</p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {state.consumptionReports && state.consumptionReports.length > 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="text-sm font-medium text-emerald-900">
                  Importresultat: {state.consumptionReports.length} strukturierte Datensaetze
                </p>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-white/80 p-3 text-xs text-emerald-950">
                  {JSON.stringify(state.consumptionReports.slice(0, 3), null, 2)}
                </pre>
              </div>
            ) : null}

            {state.errors && state.errors.length > 0 ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4">
                <p className="text-sm font-medium text-rose-900">
                  Formale Fehler im Import
                </p>
                <div className="mt-3 space-y-2 text-xs text-rose-950 sm:text-sm">
                  {state.errors.slice(0, 5).map(error => (
                    <p key={`${error.row}-${error.field}-${error.reason}`}>
                      Zeile {error.row || '-'} | Feld {error.field}: {error.reason}
                      {error.value ? ` (Wert: ${error.value})` : ''}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}

            {state.monitoringMessage ? (
              <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4">
                <p className="text-sm font-medium text-sky-900">
                  Monitoring-Uebergabe
                </p>
                <p className="mt-2 text-sm text-sky-900">{state.monitoringMessage}</p>
                {state.monitoringResponse ? (
                  <div className="mt-3 space-y-1 text-xs text-sky-950 sm:text-sm">
                    <p>Erstellt: {state.monitoringResponse.created}</p>
                    <p>IDs: {state.monitoringResponse.ids.join(', ')}</p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
          <CardFooter className="justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Demo-Modus: Die Datei wird formal geprueft und in ein JSON-kompatibles Importresultat ueberfuehrt.
            </p>
            <UploadSubmitButton />
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
