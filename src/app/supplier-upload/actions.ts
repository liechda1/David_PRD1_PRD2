'use server'

import type { SupplierUploadState } from '@/app/supplier-upload/upload-state'
import { importSupplierWorkbook } from '@/lib/supplier-import'
import { validateSupplierUploadFile } from '@/lib/supplier-upload'
import { buildMonitoringImportPayload, sendMonitoringImport } from '@/lib/monitoring-import'

export async function submitSupplierUpload(
  _previousState: SupplierUploadState,
  formData: FormData
): Promise<SupplierUploadState> {
  try {
    const fileEntry = formData.get('file')
    const file = fileEntry instanceof File ? fileEntry : null

    const validationResult = validateSupplierUploadFile(
      file
        ? {
            name: file.name,
            size: file.size,
            type: file.type,
          }
        : null
    )

    if (!validationResult.ok) {
      return {
        status: 'failed',
        message: validationResult.message,
      }
    }

    const validFile = file
    if (!validFile) {
      return {
        status: 'failed',
        message: 'Bitte waehlen Sie eine Excel-Datei im Format .xlsx aus.',
      }
    }

    const fileBytes = await validFile.arrayBuffer()
    const importResult = importSupplierWorkbook(validFile.name, fileBytes)
    let monitoringMessage: string | undefined
    let monitoringResponse: SupplierUploadState['monitoringResponse']

    const monitoringPayload = buildMonitoringImportPayload(importResult)

    if (importResult.status === 'success' && monitoringPayload) {
      const monitoringResult = await sendMonitoringImport(monitoringPayload)
      if (monitoringResult.ok) {
        monitoringResponse = monitoringResult.response
        monitoringMessage = `Monitoring-Faelle erstellt: ${monitoringResult.response.created}.`
      } else {
        monitoringMessage = `Monitoring-Uebergabe fehlgeschlagen: ${monitoringResult.message}`
      }
    }

    const statusMessage =
      importResult.status === 'success'
        ? `Import erfolgreich: ${validFile.name} wurde formal geprueft und uebernommen.`
        : 'Import fehlgeschlagen: Die Datei enthaelt formale Fehler.'

    return {
      status: importResult.status,
      message: statusMessage,
      fileName: validFile.name,
      summary: importResult.summary,
      consumptionReports: importResult.consumption_reports,
      errors: importResult.errors,
      monitoringMessage,
      monitoringResponse,
    }
  } catch (error) {
    console.error('Supplier-Upload fehlgeschlagen:', error)
    return {
      status: 'failed',
      message: 'Der Demo-Upload konnte nicht verarbeitet werden. Bitte versuchen Sie es erneut.',
    }
  }
}
