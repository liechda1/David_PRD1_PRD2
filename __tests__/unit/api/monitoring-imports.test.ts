import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockMonitoringCaseCreate = vi.fn()
const mockTransaction = vi.fn()

vi.mock('@/lib/prisma', () => ({
  prisma: {
    monitoringCase: {
      create: (...args: unknown[]) => mockMonitoringCaseCreate(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}))

import { POST } from '@/app/api/monitoring/imports/route'

function createRequest(body: unknown): Request {
  return new globalThis.Request('http://localhost/api/monitoring/imports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

function createValidPayload(overrides: Record<string, unknown> = {}) {
  return {
    import_id: 'IMP-2026-Q1-001',
    source_file: 'ersatzteilverbraeuche_muster_components_2026_Q1.xlsx',
    vendor: 'Muster Components AG',
    period: '2026-Q1',
    uploaded_at: '2026-06-10T10:30:00.000Z',
    status: 'success',
    summary: {
      rows_total: 3,
      rows_valid: 3,
      rows_invalid: 0,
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
      {
        report_id: 'VR-002',
        original_row_number: 3,
        reporting_date: '2026-03-31',
        vendor: 'Muster Components AG',
        period: '2026-Q1',
        asset_id: 'ASSET-1002',
        spare_part_number: 'SP-4712',
        spare_part_description: 'Dichtung',
        quantity: 2,
        unit_cost: 10,
        total_cost: 20,
        production_line: 'LINE-B',
        supplier_comment: 'Eilbedarf',
      },
      {
        report_id: 'VR-003',
        original_row_number: 4,
        reporting_date: '2026-03-31',
        vendor: 'Muster Components AG',
        period: '2026-Q1',
        asset_id: 'ASSET-1003',
        spare_part_number: 'SP-4713',
        spare_part_description: 'Schraubensatz',
        quantity: 1,
        unit_cost: 5,
        total_cost: 5,
        production_line: 'LINE-C',
        supplier_comment: '',
      },
    ],
    errors: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  let counter = 0
  mockMonitoringCaseCreate.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
    Promise.resolve({
      id: `mc_${++counter}`,
      ...data,
    })
  )
  mockTransaction.mockImplementation(async (operations: Promise<unknown>[]) => Promise.all(operations))
})

describe('POST /api/monitoring/imports', () => {
  it('erstellt pro consumption_report genau einen Monitoring-Fall', async () => {
    const response = await POST(createRequest(createValidPayload()))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body).toEqual({
      message: 'Monitoring-Faelle erstellt.',
      created: 3,
      ids: ['mc_1', 'mc_2', 'mc_3'],
    })
    expect(mockMonitoringCaseCreate).toHaveBeenCalledTimes(3)
    expect(mockMonitoringCaseCreate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          importId: 'IMP-2026-Q1-001',
          sourceFile: 'ersatzteilverbraeuche_muster_components_2026_Q1.xlsx',
          status: 'IMPORTIERT',
          importStatus: 'success',
          reportId: 'VR-001',
          originalRowNumber: 2,
        }),
      })
    )
  })

  it('lehnt failed-Status ab', async () => {
    const response = await POST(
      createRequest(createValidPayload({ status: 'failed' }))
    )

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      message: 'Importdaten konnten nicht verarbeitet werden.',
      error_code: 'INVALID_STATUS',
    })
    expect(mockMonitoringCaseCreate).not.toHaveBeenCalled()
  })

  it('lehnt leere consumption_reports ab', async () => {
    const response = await POST(createRequest(createValidPayload({ consumption_reports: [] })))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      message: 'Mindestens ein consumption_report ist erforderlich.',
      error_code: 'EMPTY_CONSUMPTION_REPORTS',
    })
  })

  it('lehnt ungultiges JSON ab', async () => {
    const response = await POST(createRequest('kein-json{'))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      message: 'Importdaten konnten nicht verarbeitet werden.',
      error_code: 'INVALID_PAYLOAD',
    })
  })

  it('liefert bei DB-Fehlern einen sauberen Fehlerzustand', async () => {
    mockMonitoringCaseCreate.mockRejectedValueOnce(new Error('database down'))

    const response = await POST(createRequest(createValidPayload()))

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({
      message: 'Importdaten konnten nicht verarbeitet werden.',
      error_code: 'INTERNAL_ERROR',
    })
  })
})
