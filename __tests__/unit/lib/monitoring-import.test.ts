import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildMonitoringImportPayload, sendMonitoringImport } from '@/lib/monitoring-import'
import type { SupplierImportResult } from '@/lib/supplier-import'

const mockFetch = vi.fn()

function createImportResult(
  overrides: Partial<SupplierImportResult> = {}
): SupplierImportResult {
  return {
    import_id: 'IMP-2026-Q1-001',
    source_file: 'lieferantenblatt.xlsx',
    vendor: 'Muster Components AG',
    period: '2026-Q1',
    uploaded_at: '2026-06-10T10:30:00.000Z',
    status: 'success',
    summary: {
      file_name: 'lieferantenblatt.xlsx',
      sheet_name: 'Consumption',
      total_rows: 3,
      valid_rows: 3,
      invalid_rows: 0,
      error_count: 0,
    },
    consumption_reports: [
      {
        report_id: 'VR-001',
        original_row_number: 2,
        reporting_date: '2026-03-31',
        vendor: 'Muster Components AG',
        period: '2026-Q1',
        asset_id: 'ASSET-1001',
        spare_part_number: 'SP-4711',
        spare_part_description: 'Filtereinsatz',
        quantity: 4,
        unit_cost: 120.5,
        total_cost: 482,
        production_line: 'LINE-A',
        supplier_comment: '',
      },
    ],
    errors: [],
    ...overrides,
  }
}

describe('monitoring-import', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it('gibt fuer ein erfolgreiches Importresultat das Payload unveraendert zurueck', () => {
    const payload = buildMonitoringImportPayload(createImportResult())

    expect(payload).not.toBeNull()
    expect(payload).toEqual({
      import_id: 'IMP-2026-Q1-001',
      source_file: 'lieferantenblatt.xlsx',
      vendor: 'Muster Components AG',
      period: '2026-Q1',
      uploaded_at: '2026-06-10T10:30:00.000Z',
      status: 'success',
      summary: {
        file_name: 'lieferantenblatt.xlsx',
        sheet_name: 'Consumption',
        rows_total: 3,
        rows_valid: 3,
        rows_invalid: 0,
      },
      consumption_reports: createImportResult().consumption_reports,
      errors: [],
    })
  })

  it('baut ein stabiles report_id und uebergibt original_row_number', () => {
    const payload = buildMonitoringImportPayload(createImportResult())

    expect(payload).not.toBeNull()
    expect(payload?.consumption_reports[0]).toEqual(
      expect.objectContaining({
        report_id: 'VR-001',
        original_row_number: 2,
      })
    )

    const secondPayload = buildMonitoringImportPayload(createImportResult())
    expect(secondPayload?.consumption_reports[0].report_id).toBe(
      payload?.consumption_reports[0].report_id
    )
  })

  it('sendet korrektes JSON an die Monitoring-API', async () => {
    const payload = buildMonitoringImportPayload(createImportResult())

    if (!payload) {
      throw new Error('Payload wurde unerwartet nicht erstellt')
    }

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: 'Monitoring-Faelle erstellt.',
          created: 1,
          ids: ['mc_1'],
        }),
        {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    )

    const result = await sendMonitoringImport(payload, {
      baseUrl: 'http://monitoring.local/api/monitoring/imports',
      fetchImpl: mockFetch as unknown as typeof fetch,
    })

    expect(result).toEqual({
      ok: true,
      status: 201,
      response: {
        message: 'Monitoring-Faelle erstellt.',
        created: 1,
        ids: ['mc_1'],
      },
    })
    expect(String(mockFetch.mock.calls[0][0])).toBe(
      'http://monitoring.local/api/monitoring/imports'
    )

    const fetchOptions = mockFetch.mock.calls[0][1] as RequestInit
    expect(fetchOptions).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
    expect(JSON.parse(String(fetchOptions.body))).toEqual({
      import_id: 'IMP-2026-Q1-001',
      source_file: 'lieferantenblatt.xlsx',
      vendor: 'Muster Components AG',
      period: '2026-Q1',
      uploaded_at: '2026-06-10T10:30:00.000Z',
      status: 'success',
      summary: {
        file_name: 'lieferantenblatt.xlsx',
        sheet_name: 'Consumption',
        rows_total: 3,
        rows_valid: 3,
        rows_invalid: 0,
      },
      consumption_reports: createImportResult().consumption_reports,
      errors: [],
    })
  })

  it('gibt bei Nicht-Erreichbarkeit eine verstaendliche Fehlermeldung zurueck', async () => {
    mockFetch.mockRejectedValueOnce(new Error('network down'))

    const payload = buildMonitoringImportPayload(createImportResult())
    if (!payload) {
      throw new Error('Payload wurde unerwartet nicht erstellt')
    }

    const result = await sendMonitoringImport(payload, {
      baseUrl: 'http://monitoring.local/api/monitoring/imports',
      fetchImpl: mockFetch as unknown as typeof fetch,
    })

    expect(result).toEqual({
      ok: false,
      message: 'Die Monitoring-API ist nicht erreichbar.',
    })
  })

  it('bricht bei Timeout mit einer verstaendlichen Fehlermeldung ab', async () => {
    vi.useFakeTimers()

    mockFetch.mockImplementation((_url, init) => {
      return new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
        })
      })
    })

    const payload = buildMonitoringImportPayload(createImportResult())
    if (!payload) {
      throw new Error('Payload wurde unerwartet nicht erstellt')
    }

    const promise = sendMonitoringImport(payload, {
      baseUrl: 'http://monitoring.local/api/monitoring/imports',
      fetchImpl: mockFetch as unknown as typeof fetch,
      timeoutMs: 1,
    })

    await vi.advanceTimersByTimeAsync(1)
    await expect(promise).resolves.toEqual({
      ok: false,
      message: 'Die Monitoring-API hat nicht rechtzeitig geantwortet.',
    })
  })

  it('gibt fuer failed-Importe kein Monitoring-Payload zurueck', () => {
    const payload = buildMonitoringImportPayload(
      createImportResult({
        status: 'failed',
        errors: [
          {
            row: 2,
            field: 'vendor',
            reason: 'Pflichtfeld ist leer.',
          },
        ],
      })
    )

    expect(payload).toBeNull()
  })

  it('liest die Monitoring-URL aus MONITORING_IMPORT_URL', async () => {
    const previousUrl = process.env.MONITORING_IMPORT_URL
    process.env.MONITORING_IMPORT_URL = 'https://monitoring.example.test/api/monitoring/imports'

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: 'Monitoring-Faelle erstellt.',
          created: 1,
          ids: ['mc_1'],
        }),
        {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    )

    const payload = buildMonitoringImportPayload(createImportResult())
    if (!payload) {
      throw new Error('Payload wurde unerwartet nicht erstellt')
    }

    await sendMonitoringImport(payload, {
      fetchImpl: mockFetch as unknown as typeof fetch,
    })

    expect(String(mockFetch.mock.calls[0][0])).toBe(
      'https://monitoring.example.test/api/monitoring/imports'
    )

    if (previousUrl === undefined) {
      delete process.env.MONITORING_IMPORT_URL
    } else {
      process.env.MONITORING_IMPORT_URL = previousUrl
    }
  })

  it('liefert kontrolliertes Verhalten bei fehlender Monitoring-URL', async () => {
    const previousImportUrl = process.env.MONITORING_IMPORT_URL
    const previousApiBaseUrl = process.env.MONITORING_API_BASE_URL
    delete process.env.MONITORING_IMPORT_URL
    delete process.env.MONITORING_API_BASE_URL

    const payload = buildMonitoringImportPayload(createImportResult())
    if (!payload) {
      throw new Error('Payload wurde unerwartet nicht erstellt')
    }

    const result = await sendMonitoringImport(payload, {
      fetchImpl: mockFetch as unknown as typeof fetch,
    })

    expect(result).toEqual({
      ok: false,
      message: 'Die Monitoring-Import-URL ist nicht konfiguriert.',
    })
    expect(mockFetch).not.toHaveBeenCalled()

    if (previousImportUrl === undefined) {
      delete process.env.MONITORING_IMPORT_URL
    } else {
      process.env.MONITORING_IMPORT_URL = previousImportUrl
    }

    if (previousApiBaseUrl === undefined) {
      delete process.env.MONITORING_API_BASE_URL
    } else {
      process.env.MONITORING_API_BASE_URL = previousApiBaseUrl
    }
  })
})
