import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'

import { importSupplierWorkbook } from '@/lib/supplier-import'

const TEMPLATE_FILE_NAME = 'Lieferant_L001_Sammelabrechnung_Q2_26.xlsx'

function createTemplateWorkbookBuffer(
  rows: Array<Record<string, unknown>>,
  sheetName = 'Sammelabrechnung Q2-2026'
): ArrayBuffer {
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  const buffer = XLSX.write(workbook, {
    type: 'array',
    bookType: 'xlsx',
  })

  return buffer as ArrayBuffer
}

function createLegacyWorkbookBuffer(rows: Array<Record<string, unknown>>): ArrayBuffer {
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Consumption')
  const buffer = XLSX.write(workbook, {
    type: 'array',
    bookType: 'xlsx',
  })

  return buffer as ArrayBuffer
}

function createTemplateRow(overrides: Record<string, unknown> = {}) {
  return {
    Verbrauchsdatum: '2026-06-30',
    Abrechnungszeitraum: 'Q2/26',
    Produktionslinie: 'LINE-A',
    'Supplier Asset ID': 'ASSET-1001',
    'Ersatzteil Nummer': 'SP-4711',
    'Menge (Stk)': 4,
    'Gesamtkosten Position (CHF)': 482,
    ...overrides,
  }
}

function createLegacyRow(overrides: Record<string, unknown> = {}) {
  return {
    reporting_date: '2026-06-01',
    vendor: 'ACME AG',
    period: '2026-Q2',
    asset_id: 'ASSET-100',
    spare_part_number: 'SP-77',
    spare_part_description: 'Filtereinsatz',
    quantity: 4,
    unit_cost: 12.5,
    total_cost: 50,
    production_line: 'Line-A',
    supplier_comment: '',
    ...overrides,
  }
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
}

describe('importSupplierWorkbook', () => {
  it('importiert die verbindliche Demo-Vorlage erfolgreich', () => {
    const templatePath = path.join(
      process.cwd(),
      'public',
      'templates',
      TEMPLATE_FILE_NAME
    )
    const templateWorkbook = XLSX.read(readFileSync(templatePath), {
      type: 'buffer',
      cellDates: true,
    })
    const workbookBuffer = XLSX.write(templateWorkbook, {
      type: 'array',
      bookType: 'xlsx',
    }) as ArrayBuffer

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('success')
    expect(result.summary.sheet_name).toBe('Sammelabrechnung Q2-2026')
    expect(result.summary.total_rows).toBe(3)
    expect(result.summary.valid_rows).toBe(3)
    expect(result.summary.invalid_rows).toBe(0)
    expect(result.vendor).toBe('Lieferant L001')
    expect(result.period).toBe('2026-Q2')
    expect(result.import_id).toMatch(/^IMP-2026-Q2-/)
    expect(result.consumption_reports[0]).toEqual(
      expect.objectContaining({
        report_id: 'VR-001',
        original_row_number: 2,
        reporting_date: '2026-06-30',
        vendor: 'Lieferant L001',
        period: '2026-Q2',
        asset_id: 'ASSET-1001',
        spare_part_number: 'SP-4711',
        spare_part_description: '',
        quantity: 4,
        unit_cost: 120.5,
        total_cost: 482,
        production_line: 'LINE-A',
        supplier_comment: '',
      })
    )
    expect(result.errors).toEqual([])
  })

  it('mappt die neuen deutschen Spaltennamen auf das interne Datenmodell', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([createTemplateRow()])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('success')
    expect(result.consumption_reports[0]).toEqual(
      expect.objectContaining({
        reporting_date: '2026-06-30',
        period: '2026-Q2',
        production_line: 'LINE-A',
        asset_id: 'ASSET-1001',
        spare_part_number: 'SP-4711',
        quantity: 4,
        total_cost: 482,
        unit_cost: 120.5,
        vendor: 'Lieferant L001',
      })
    )
  })

  it('bleibt bei gleichem Input bei report_id stabil', () => {
    const workbookBufferA = createTemplateWorkbookBuffer([createTemplateRow()])
    const workbookBufferB = createTemplateWorkbookBuffer([createTemplateRow()])

    const resultA = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBufferA)
    const resultB = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBufferB)

    expect(resultA.consumption_reports[0].report_id).toBe(resultB.consumption_reports[0].report_id)
  })

  it('lehnt fehlende Pflichtspalten mit failed ab', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      {
        Verbrauchsdatum: '2026-06-30',
        Abrechnungszeitraum: 'Q2/26',
        Produktionslinie: 'LINE-A',
        'Supplier Asset ID': 'ASSET-1001',
        'Menge (Stk)': 4,
        'Gesamtkosten Position (CHF)': 482,
      },
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('failed')
    expect(result.consumption_reports).toEqual([])
    expect(result.errors).toEqual([
      {
        row: 1,
        field: 'Ersatzteil Nummer',
        reason: 'Pflichtspalte fehlt in der Kopfzeile.',
      },
    ])
  })

  it('lehnt ungueltige Datumswerte mit failed ab', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      createTemplateRow({ Verbrauchsdatum: 'not-a-date' }),
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('failed')
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          row: 2,
          field: 'Verbrauchsdatum',
          reason: 'Datum ist nicht interpretierbar.',
          value: 'not-a-date',
        }),
      ])
    )
  })

  it('lehnt ungueltige Mengen mit failed ab', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      createTemplateRow({ 'Menge (Stk)': 'foo' }),
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('failed')
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          row: 2,
          field: 'Menge (Stk)',
          reason: 'Wert muss numerisch und groesser oder gleich 0 sein.',
          value: 'foo',
        }),
      ])
    )
  })

  it('lehnt negative Mengen mit failed ab', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      createTemplateRow({ 'Menge (Stk)': -1 }),
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('failed')
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          row: 2,
          field: 'Menge (Stk)',
          reason: 'Wert muss numerisch und groesser oder gleich 0 sein.',
          value: '-1',
        }),
      ])
    )
  })

  it('lehnt negative Gesamtkosten mit failed ab', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      createTemplateRow({ 'Gesamtkosten Position (CHF)': -10 }),
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('failed')
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          row: 2,
          field: 'Gesamtkosten Position (CHF)',
          reason: 'Wert muss numerisch und groesser oder gleich 0 sein.',
          value: '-10',
        }),
      ])
    )
  })

  it('behandelt quantity = 0 sauber und setzt unit_cost auf 0', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      createTemplateRow({
        'Menge (Stk)': 0,
        'Gesamtkosten Position (CHF)': 0,
      }),
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('success')
    expect(result.consumption_reports[0]).toEqual(
      expect.objectContaining({
        quantity: 0,
        unit_cost: 0,
        total_cost: 0,
      })
    )
  })

  it('berechnet unit_cost aus total_cost / quantity', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      createTemplateRow({
        'Menge (Stk)': 5,
        'Gesamtkosten Position (CHF)': 250,
      }),
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('success')
    expect(result.consumption_reports[0].unit_cost).toBe(50)
  })

  it('akzeptiert weiterhin das alte Legacy-Format als Fallback', () => {
    const workbookBuffer = createLegacyWorkbookBuffer([createLegacyRow()])

    const result = importSupplierWorkbook('legacy-import.xlsx', workbookBuffer)

    expect(result.status).toBe('success')
    expect(result.vendor).toBe('ACME AG')
    expect(result.period).toBe('2026-Q2')
    expect(result.consumption_reports[0]).toEqual(
      expect.objectContaining({
        vendor: 'ACME AG',
        period: '2026-Q2',
        unit_cost: 12.5,
        total_cost: 50,
      })
    )
  })

  it('importiert fachlich auffaellige aber formal gueltige Werte', () => {
    const workbookBuffer = createTemplateWorkbookBuffer([
      createTemplateRow({
        'Menge (Stk)': 999999,
        'Gesamtkosten Position (CHF)': 120499879.5,
      }),
    ])

    const result = importSupplierWorkbook(TEMPLATE_FILE_NAME, workbookBuffer)

    expect(result.status).toBe('success')
    expect(result.errors).toEqual([])
    expect(result.consumption_reports[0]).toEqual(
      expect.objectContaining({
        quantity: 999999,
        total_cost: 120499879.5,
      })
    )
  })
})
