export const SUPPLIER_UPLOAD_MAX_SIZE_BYTES = 10 * 1024 * 1024

const XLSX_MIME_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
])

type UploadCandidate = {
  name: string
  size: number
  type: string
}

export type SupplierUploadValidationResult =
  | { ok: true }
  | { ok: false; message: string }

export function validateSupplierUploadFile(
  file: UploadCandidate | null
): SupplierUploadValidationResult {
  if (!file) {
    return {
      ok: false,
      message: 'Bitte waehlen Sie eine Excel-Datei im Format .xlsx aus.',
    }
  }

  const normalizedName = file.name.toLowerCase()

  if (normalizedName.endsWith('.pdf')) {
    return {
      ok: false,
      message: 'PDF-Dateien werden nicht unterstuetzt. Bitte laden Sie eine .xlsx-Datei hoch.',
    }
  }

  if (normalizedName.endsWith('.csv')) {
    return {
      ok: false,
      message: 'CSV-Dateien werden nicht unterstuetzt. Bitte verwenden Sie die Excel-Vorlage im Format .xlsx.',
    }
  }

  if (!normalizedName.endsWith('.xlsx')) {
    return {
      ok: false,
      message:
        'Nur Excel-Dateien im Format .xlsx sind fuer diesen Demo-Upload erlaubt. Bitte verwenden Sie die bereitgestellte Sammelabrechnungs-Vorlage.',
    }
  }

  if (file.type && !XLSX_MIME_TYPES.has(file.type)) {
    return {
      ok: false,
      message: 'Die Datei sieht nicht wie eine gueltige .xlsx-Datei aus. Bitte pruefen Sie das Dateiformat.',
    }
  }

  if (file.size > SUPPLIER_UPLOAD_MAX_SIZE_BYTES) {
    return {
      ok: false,
      message: 'Die Datei ist zu gross. Bitte laden Sie eine .xlsx-Datei mit maximal 10 MB hoch.',
    }
  }

  return { ok: true }
}
