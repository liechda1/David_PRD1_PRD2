import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockValidateSupplierUploadFile = vi.fn()
const mockImportSupplierWorkbook = vi.fn()
const mockBuildMonitoringImportPayload = vi.fn()
const mockSendMonitoringImport = vi.fn()

vi.mock('@/lib/supplier-upload', () => ({
  validateSupplierUploadFile: (...args: unknown[]) => mockValidateSupplierUploadFile(...args),
}))

vi.mock('@/lib/supplier-import', () => ({
  importSupplierWorkbook: (...args: unknown[]) => mockImportSupplierWorkbook(...args),
}))

vi.mock('@/lib/monitoring-import', () => ({
  buildMonitoringImportPayload: (...args: unknown[]) => mockBuildMonitoringImportPayload(...args),
  sendMonitoringImport: (...args: unknown[]) => mockSendMonitoringImport(...args),
}))

import { submitSupplierUpload } from '@/app/supplier-upload/actions'

function createFormData(file: File | null): FormData {
  const formData = new FormData()
  if (file) {
    formData.set('file', file)
  }
  return formData
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('submitSupplierUpload', () => {
  it('sendet nur bei success an PRD3', async () => {
    const file = new File(['demo'], 'lieferantenblatt.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    mockValidateSupplierUploadFile.mockReturnValue({ ok: true })
    mockImportSupplierWorkbook.mockReturnValue({
      import_id: 'IMP-2026-Q2-123',
      source_file: 'lieferantenblatt.xlsx',
      vendor: 'ACME AG',
      period: '2026-Q2',
      uploaded_at: '2026-06-10T10:30:00.000Z',
      status: 'success',
      summary: {
        file_name: 'lieferantenblatt.xlsx',
        sheet_name: 'Consumption',
        total_rows: 1,
        valid_rows: 1,
        invalid_rows: 0,
        error_count: 0,
      },
      consumption_reports: [],
      errors: [],
    })
    mockBuildMonitoringImportPayload.mockReturnValue({
      import_id: 'IMP-2026-Q2-123',
      source_file: 'lieferantenblatt.xlsx',
      vendor: 'ACME AG',
      period: '2026-Q2',
      uploaded_at: '2026-06-10T10:30:00.000Z',
      status: 'success',
      summary: {
        rows_total: 1,
        rows_valid: 1,
        rows_invalid: 0,
      },
      consumption_reports: [],
      errors: [],
    })
    mockSendMonitoringImport.mockResolvedValue({
      ok: true,
      status: 201,
      response: {
        message: 'Monitoring-Faelle erstellt.',
        created: 0,
        ids: [],
      },
    })

    const result = await submitSupplierUpload({}, createFormData(file))

    expect(result.status).toBe('success')
    expect(mockSendMonitoringImport).toHaveBeenCalledTimes(1)
  })

  it('sendet bei failed nicht an PRD3', async () => {
    const file = new File(['demo'], 'lieferantenblatt.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    mockValidateSupplierUploadFile.mockReturnValue({ ok: true })
    mockImportSupplierWorkbook.mockReturnValue({
      import_id: 'IMP-2026-Q2-123',
      source_file: 'lieferantenblatt.xlsx',
      vendor: 'ACME AG',
      period: '2026-Q2',
      uploaded_at: '2026-06-10T10:30:00.000Z',
      status: 'failed',
      summary: {
        file_name: 'lieferantenblatt.xlsx',
        sheet_name: 'Consumption',
        total_rows: 1,
        valid_rows: 0,
        invalid_rows: 1,
        error_count: 1,
      },
      consumption_reports: [],
      errors: [
        {
          row: 2,
          field: 'vendor',
          reason: 'Pflichtfeld ist leer.',
        },
      ],
    })

    const result = await submitSupplierUpload({}, createFormData(file))

    expect(result.status).toBe('failed')
    expect(mockSendMonitoringImport).not.toHaveBeenCalled()
    expect(result.message).toContain('formal')
  })
})
