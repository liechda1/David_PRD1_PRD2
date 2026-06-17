import * as XLSX from 'xlsx'

export const REQUIRED_SUPPLIER_COLUMNS = [
  'reporting_date',
  'vendor',
  'period',
  'asset_id',
  'spare_part_number',
  'quantity',
  'unit_cost',
  'total_cost',
  'production_line',
] as const

export const OPTIONAL_SUPPLIER_COLUMNS = [
  'report_id',
  'spare_part_description',
  'supplier_comment',
] as const

export const TEMPLATE_REQUIRED_SUPPLIER_COLUMNS = [
  'Verbrauchsdatum',
  'Abrechnungszeitraum',
  'Produktionslinie',
  'Supplier Asset ID',
  'Ersatzteil Nummer',
  'Menge (Stk)',
  'Gesamtkosten Position (CHF)',
] as const

type LegacySupplierColumnName =
  | (typeof REQUIRED_SUPPLIER_COLUMNS)[number]
  | (typeof OPTIONAL_SUPPLIER_COLUMNS)[number]

type TemplateSupplierColumnName = (typeof TEMPLATE_REQUIRED_SUPPLIER_COLUMNS)[number]

export type SupplierColumnName = LegacySupplierColumnName | TemplateSupplierColumnName

export type SupplierConsumptionReport = {
  report_id: string
  original_row_number: number
  reporting_date: string
  vendor: string
  period: string
  asset_id: string
  spare_part_number: string
  spare_part_description: string
  quantity: number
  unit_cost: number
  total_cost: number
  production_line: string
  supplier_comment: string
}

export type SupplierImportError = {
  row: number
  field: SupplierColumnName | 'file' | string
  reason: string
  value?: string
}

export type SupplierImportSummary = {
  file_name: string
  sheet_name: string
  total_rows: number
  valid_rows: number
  invalid_rows: number
  error_count: number
}

export type SupplierImportStatus = 'success' | 'failed'

export type SupplierImportResult = {
  import_id: string
  source_file: string
  vendor: string
  period: string
  uploaded_at: string
  status: SupplierImportStatus
  summary: SupplierImportSummary
  consumption_reports: SupplierConsumptionReport[]
  errors: SupplierImportError[]
}

type RawRow = Record<string, unknown>

type CanonicalRow = {
  reporting_date: unknown
  vendor: unknown
  period: unknown
  asset_id: unknown
  spare_part_number: unknown
  spare_part_description: unknown
  quantity: unknown
  unit_cost: unknown
  total_cost: unknown
  production_line: unknown
  supplier_comment: unknown
}

type ImportFormat = {
  kind: 'template' | 'legacy'
  requiredColumns: readonly string[]
  mapRow: (row: unknown[], headerIndexMap: Record<string, number>, fileName: string) => CanonicalRow
}

const LEGACY_PERIOD_PATTERN = /^\d{4}-Q[1-4]$/
const TEMPLATE_PERIOD_PATTERN = /^Q([1-4])\/(\d{2}|\d{4})$/i
const NUMERIC_FIELDS = ['quantity', 'total_cost'] as const
const TEXT_FIELDS = ['vendor', 'period', 'asset_id', 'spare_part_number', 'production_line'] as const

const LEGACY_FORMAT: ImportFormat = {
  kind: 'legacy',
  requiredColumns: REQUIRED_SUPPLIER_COLUMNS,
  mapRow: (row, headerIndexMap) => ({
    reporting_date: row[headerIndexMap.reporting_date] ?? '',
    vendor: row[headerIndexMap.vendor] ?? '',
    period: row[headerIndexMap.period] ?? '',
    asset_id: row[headerIndexMap.asset_id] ?? '',
    spare_part_number: row[headerIndexMap.spare_part_number] ?? '',
    spare_part_description: row[headerIndexMap.spare_part_description] ?? '',
    quantity: row[headerIndexMap.quantity] ?? '',
    unit_cost: row[headerIndexMap.unit_cost] ?? '',
    total_cost: row[headerIndexMap.total_cost] ?? '',
    production_line: row[headerIndexMap.production_line] ?? '',
    supplier_comment: row[headerIndexMap.supplier_comment] ?? '',
  }),
}

const TEMPLATE_FORMAT: ImportFormat = {
  kind: 'template',
  requiredColumns: TEMPLATE_REQUIRED_SUPPLIER_COLUMNS,
  mapRow: (row, headerIndexMap, fileName) => ({
    reporting_date: row[headerIndexMap['Verbrauchsdatum']] ?? '',
    vendor: deriveVendorFromFileName(fileName),
    period: row[headerIndexMap['Abrechnungszeitraum']] ?? '',
    asset_id: row[headerIndexMap['Supplier Asset ID']] ?? '',
    spare_part_number: row[headerIndexMap['Ersatzteil Nummer']] ?? '',
    spare_part_description: '',
    quantity: row[headerIndexMap['Menge (Stk)']] ?? '',
    unit_cost: '',
    total_cost: row[headerIndexMap['Gesamtkosten Position (CHF)']] ?? '',
    production_line: row[headerIndexMap.Produktionslinie] ?? '',
    supplier_comment: '',
  }),
}

export function importSupplierWorkbook(
  fileName: string,
  fileBytes: ArrayBuffer
): SupplierImportResult {
  try {
    const workbook = XLSX.read(fileBytes, {
      type: 'array',
      cellDates: true,
    })

    const firstSheetName = workbook.SheetNames[0]
    if (!firstSheetName) {
      return createFailedResult(fileName, '', '', '', [
        createFileError('Keine Tabelle in der Excel-Datei gefunden.'),
      ])
    }

    const worksheet = workbook.Sheets[firstSheetName]
    const rows = XLSX.utils.sheet_to_json<(string | number | Date)[]>(worksheet, {
      header: 1,
      raw: true,
      defval: '',
    })

    if (rows.length === 0) {
      return createFailedResult(fileName, '', '', '', [
        createFileError('Die Excel-Datei ist leer.'),
      ])
    }

    const headerRow = rows[0] ?? []
    const normalizedHeaders = headerRow.map((value) => String(value).trim())
    const importFormat = detectImportFormat(normalizedHeaders)

    if (!importFormat) {
      return createFailedResult(fileName, '', '', '', [
        createFileError(
          'Die Excel-Datei hat nicht die erwartete Spaltenstruktur der Demo-Vorlage.'
        ),
      ])
    }

    const missingColumns = importFormat.requiredColumns.filter(
      (column) => !normalizedHeaders.includes(column)
    )

    if (missingColumns.length > 0) {
      return createFailedResult(
        fileName,
        '',
        '',
        '',
        missingColumns.map((column) => ({
          row: 1,
          field: column,
          reason: 'Pflichtspalte fehlt in der Kopfzeile.',
        }))
      )
    }

    const headerIndexMap = Object.fromEntries(
      normalizedHeaders.map((header, index) => [header, index])
    ) as Record<string, number>

    const dataRows = rows.slice(1)
    const consumptionReports: SupplierConsumptionReport[] = []
    const errors: SupplierImportError[] = []
    let vendorForImport = ''
    let periodForImport = ''

    dataRows.forEach((row, rowIndex) => {
      const originalRowNumber = rowIndex + 2

      if (isRowCompletelyEmpty(row)) {
        return
      }

      const rawRow = importFormat.mapRow(row, headerIndexMap, fileName)
      const rowResult = validateSupplierDataRow(rawRow, originalRowNumber, importFormat.kind)

      if (rowResult.errors.length > 0) {
        errors.push(...rowResult.errors)
        return
      }

      vendorForImport = vendorForImport || rowResult.report.vendor
      periodForImport = periodForImport || rowResult.report.period
      consumptionReports.push(rowResult.report)
    })

    if (consumptionReports.length === 0) {
      return createFailedResult(
        fileName,
        vendorForImport,
        periodForImport,
        '',
        [
          createFileError('Die Excel-Datei enthaelt keine gueltigen Datenzeilen.'),
          ...errors,
        ],
        {
          totalRows: dataRows.filter((row) => !isRowCompletelyEmpty(row)).length,
          validRows: 0,
          invalidRows: new Set(errors.map((error) => error.row)).size,
        }
      )
    }

    const totalRows = dataRows.filter((row) => !isRowCompletelyEmpty(row)).length
    const invalidRows = new Set(errors.map((error) => error.row)).size
    const validRows = consumptionReports.length
    const uploadedAt = new Date().toISOString()

    return {
      import_id: buildImportId(periodForImport || 'UNKNOWN', uploadedAt, fileName),
      source_file: fileName,
      vendor: vendorForImport || deriveVendorFromFileName(fileName),
      period: periodForImport || 'UNKNOWN',
      uploaded_at: uploadedAt,
      status: errors.length === 0 ? 'success' : 'failed',
      summary: buildSummary(
        fileName,
        firstSheetName,
        totalRows,
        validRows,
        invalidRows,
        errors.length
      ),
      consumption_reports: consumptionReports,
      errors,
    }
  } catch (error) {
    console.error('Supplier-Import fehlgeschlagen:', error)
    return createFailedResult(
      fileName,
      '',
      '',
      '',
      [
        createFileError(
          'Die Excel-Datei konnte nicht gelesen werden. Bitte pruefen Sie, ob die Datei gueltig ist.'
        ),
      ],
      { totalRows: 0, validRows: 0, invalidRows: 1 }
    )
  }
}

function detectImportFormat(headers: string[]): ImportFormat | null {
  if (TEMPLATE_FORMAT.requiredColumns.every((column) => headers.includes(column))) {
    return TEMPLATE_FORMAT
  }

  if (LEGACY_FORMAT.requiredColumns.every((column) => headers.includes(column))) {
    return LEGACY_FORMAT
  }

  const templateHeaderMatches = TEMPLATE_FORMAT.requiredColumns.filter((column) =>
    headers.includes(column)
  ).length
  if (templateHeaderMatches > 0) {
    return TEMPLATE_FORMAT
  }

  const legacyHeaderMatches = LEGACY_FORMAT.requiredColumns.filter((column) =>
    headers.includes(column)
  ).length
  if (legacyHeaderMatches > 0) {
    return LEGACY_FORMAT
  }

  return null
}

function validateSupplierDataRow(
  rawRow: CanonicalRow,
  rowNumber: number,
  formatKind: ImportFormat['kind']
): { report: SupplierConsumptionReport; errors: SupplierImportError[] } {
  const errors: SupplierImportError[] = []

  for (const field of TEXT_FIELDS) {
    if (isBlank(rawRow[field])) {
      errors.push(createFieldError(rowNumber, field, 'Pflichtfeld ist leer.', rawRow[field]))
    }
  }

  if (isBlank(rawRow.reporting_date)) {
    errors.push(
      createFieldError(rowNumber, 'reporting_date', 'Pflichtfeld ist leer.', rawRow.reporting_date)
    )
  }

  const reportingDate = parseReportingDate(rawRow.reporting_date)
  if (!reportingDate) {
    errors.push(
      createFieldError(
        rowNumber,
        formatKind === 'template' ? 'Verbrauchsdatum' : 'reporting_date',
        'Datum ist nicht interpretierbar.',
        rawRow.reporting_date
      )
    )
  }

  const normalizedPeriod = normalizePeriod(rawRow.period)
  if (!normalizedPeriod) {
    errors.push(
      createFieldError(
        rowNumber,
        formatKind === 'template' ? 'Abrechnungszeitraum' : 'period',
        'Format muss YYYY-QX oder QX/YY sein, zum Beispiel 2026-Q2 oder Q2/26.',
        rawRow.period
      )
    )
  }

  const quantity = parseNonNegativeNumber(rawRow.quantity)
  const totalCost = parseNonNegativeNumber(rawRow.total_cost)

  const numericValues = {
    quantity,
    total_cost: totalCost,
  } as const

  for (const field of NUMERIC_FIELDS) {
    if (numericValues[field] === null) {
      errors.push(
        createFieldError(
          rowNumber,
          field === 'quantity'
            ? formatKind === 'template'
              ? 'Menge (Stk)'
              : 'quantity'
            : formatKind === 'template'
              ? 'Gesamtkosten Position (CHF)'
              : 'total_cost',
          'Wert muss numerisch und groesser oder gleich 0 sein.',
          rawRow[field]
        )
      )
    }
  }

  const legacyUnitCost = parseNonNegativeNumber(rawRow.unit_cost)
  const unitCost =
    quantity === null || totalCost === null
      ? null
      : quantity === 0
        ? 0
        : formatKind === 'template'
          ? totalCost / quantity
          : legacyUnitCost

  if (formatKind === 'legacy' && legacyUnitCost === null) {
    errors.push(
      createFieldError(
        rowNumber,
        'unit_cost',
        'Wert muss numerisch und groesser oder gleich 0 sein.',
        rawRow.unit_cost
      )
    )
  }

  if (
    formatKind === 'legacy' &&
    quantity !== null &&
    legacyUnitCost !== null &&
    totalCost !== null &&
    !numbersMatch(totalCost, quantity * legacyUnitCost)
  ) {
    errors.push(
      createFieldError(
        rowNumber,
        'total_cost',
        'Muss quantity x unit_cost entsprechen.',
        rawRow.total_cost
      )
    )
  }

  if (
    errors.length > 0 ||
    !reportingDate ||
    !normalizedPeriod ||
    quantity === null ||
    totalCost === null ||
    unitCost === null
  ) {
    return {
      report: emptySupplierConsumptionReport(rowNumber),
      errors,
    }
  }

  return {
    report: {
      report_id: buildReportId(rowNumber),
      original_row_number: rowNumber,
      reporting_date: reportingDate,
      vendor: stringifyValue(rawRow.vendor),
      period: normalizedPeriod,
      asset_id: stringifyValue(rawRow.asset_id),
      spare_part_number: stringifyValue(rawRow.spare_part_number),
      spare_part_description: stringifyValue(rawRow.spare_part_description),
      quantity,
      unit_cost: unitCost,
      total_cost: totalCost,
      production_line: stringifyValue(rawRow.production_line),
      supplier_comment: stringifyValue(rawRow.supplier_comment),
    },
    errors: [],
  }
}

function emptySupplierConsumptionReport(rowNumber: number): SupplierConsumptionReport {
  return {
    report_id: '',
    original_row_number: rowNumber,
    reporting_date: '',
    vendor: '',
    period: '',
    asset_id: '',
    spare_part_number: '',
    spare_part_description: '',
    quantity: 0,
    unit_cost: 0,
    total_cost: 0,
    production_line: '',
    supplier_comment: '',
  }
}

function createFailedResult(
  fileName: string,
  vendor: string,
  period: string,
  uploadedAt: string,
  errors: SupplierImportError[],
  summaryOverride?: {
    totalRows: number
    validRows: number
    invalidRows: number
  }
): SupplierImportResult {
  const timestamp = uploadedAt || new Date().toISOString()
  const invalidRows = summaryOverride?.invalidRows ?? new Set(errors.map((error) => error.row)).size
  const totalRows = summaryOverride?.totalRows ?? 0
  const validRows = summaryOverride?.validRows ?? 0
  return {
    import_id: buildImportId(period || 'UNKNOWN', timestamp, fileName),
    source_file: fileName,
    vendor: vendor || deriveVendorFromFileName(fileName),
    period: period || 'UNKNOWN',
    uploaded_at: timestamp,
    status: 'failed',
    summary: buildSummary(fileName, '', totalRows, validRows, invalidRows, errors.length),
    consumption_reports: [],
    errors,
  }
}

function createFileError(reason: string): SupplierImportError {
  return {
    row: 0,
    field: 'file',
    reason,
  }
}

function buildSummary(
  fileName: string,
  sheetName: string,
  totalRows: number,
  validRows: number,
  invalidRows: number,
  errorCount: number
): SupplierImportSummary {
  return {
    file_name: fileName,
    sheet_name: sheetName,
    total_rows: totalRows,
    valid_rows: validRows,
    invalid_rows: invalidRows,
    error_count: errorCount,
  }
}

function createFieldError(
  row: number,
  field: SupplierColumnName | string,
  reason: string,
  value: unknown
): SupplierImportError {
  const normalizedValue = stringifyValue(value)

  return {
    row,
    field,
    reason,
    value: normalizedValue || undefined,
  }
}

function parseReportingDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }

  if (typeof value === 'number') {
    const parsedDate = XLSX.SSF.parse_date_code(value)
    if (!parsedDate) {
      return null
    }

    const normalizedMonth = String(parsedDate.m).padStart(2, '0')
    const normalizedDay = String(parsedDate.d).padStart(2, '0')
    return `${parsedDate.y}-${normalizedMonth}-${normalizedDay}`
  }

  const normalized = stringifyValue(value)
  if (!normalized) {
    return null
  }

  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) {
    return null
  }

  return date.toISOString().slice(0, 10)
}

function normalizePeriod(value: unknown): string | null {
  const normalized = stringifyValue(value)
  if (!normalized) {
    return null
  }

  if (LEGACY_PERIOD_PATTERN.test(normalized)) {
    return normalized
  }

  const templateMatch = normalized.match(TEMPLATE_PERIOD_PATTERN)
  if (!templateMatch) {
    return null
  }

  const quarter = templateMatch[1]
  const yearPart = templateMatch[2]
  const year = yearPart.length === 2 ? `20${yearPart}` : yearPart

  return `${year}-Q${quarter}`
}

function parseNonNegativeNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return value >= 0 ? value : null
  }

  const normalized = stringifyValue(value)
    .replace(/\s+/g, '')
    .replace("'", '')
    .replace(',', '.')

  if (!normalized) {
    return null
  }

  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null
  }

  return parsed
}

function stringifyValue(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10)
  }

  return String(value ?? '').trim()
}

function isBlank(value: unknown): boolean {
  return stringifyValue(value) === ''
}

function isRowCompletelyEmpty(row: unknown[]): boolean {
  return row.every((cell) => stringifyValue(cell) === '')
}

function numbersMatch(left: number, right: number): boolean {
  return Math.abs(left - right) < 0.000001
}

function deriveVendorFromFileName(fileName: string): string {
  const match = fileName.match(/Lieferant[_-]?([A-Za-z0-9]+)/i)
  if (match?.[1]) {
    return `Lieferant ${match[1].toUpperCase()}`
  }

  return 'Lieferant L001'
}

function buildImportId(period: string, uploadedAt: string, fileName: string): string {
  const timestamp = uploadedAt.replace(/[-:.TZ]/g, '').slice(0, 14) || '00000000000000'
  const filePart = fileName
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20)
    .toLowerCase()

  return `IMP-${period}-${timestamp}-${filePart || 'upload'}`
}

function buildReportId(rowNumber: number): string {
  return `VR-${String(rowNumber - 1).padStart(3, '0')}`
}
