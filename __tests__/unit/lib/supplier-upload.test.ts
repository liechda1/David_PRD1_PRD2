import { describe, expect, it } from 'vitest'

import { SUPPLIER_UPLOAD_MAX_SIZE_BYTES, validateSupplierUploadFile } from '@/lib/supplier-upload'

describe('validateSupplierUploadFile', () => {
  it('lehnt fehlende Dateien ab', () => {
    expect(validateSupplierUploadFile(null)).toEqual({
      ok: false,
      message: 'Bitte waehlen Sie eine Excel-Datei im Format .xlsx aus.',
    })
  })

  it('lehnt PDF-Dateien mit klarer Meldung ab', () => {
    expect(
      validateSupplierUploadFile({
        name: 'lieferantenblatt.pdf',
        size: 1024,
        type: 'application/pdf',
      })
    ).toEqual({
      ok: false,
      message: 'PDF-Dateien werden nicht unterstuetzt. Bitte laden Sie eine .xlsx-Datei hoch.',
    })
  })

  it('lehnt CSV-Dateien mit klarer Meldung ab', () => {
    expect(
      validateSupplierUploadFile({
        name: 'lieferantenblatt.csv',
        size: 1024,
        type: 'text/csv',
      })
    ).toEqual({
      ok: false,
      message: 'CSV-Dateien werden nicht unterstuetzt. Bitte verwenden Sie die Excel-Vorlage im Format .xlsx.',
    })
  })

  it('lehnt sonstige Endungen ab', () => {
    expect(
      validateSupplierUploadFile({
        name: 'lieferantenblatt.xls',
        size: 1024,
        type: 'application/vnd.ms-excel',
      })
    ).toEqual({
      ok: false,
      message:
        'Nur Excel-Dateien im Format .xlsx sind fuer diesen Demo-Upload erlaubt. Bitte verwenden Sie die bereitgestellte Sammelabrechnungs-Vorlage.',
    })
  })

  it('lehnt zu grosse Dateien ab', () => {
    expect(
      validateSupplierUploadFile({
        name: 'lieferantenblatt.xlsx',
        size: SUPPLIER_UPLOAD_MAX_SIZE_BYTES + 1,
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    ).toEqual({
      ok: false,
      message: 'Die Datei ist zu gross. Bitte laden Sie eine .xlsx-Datei mit maximal 10 MB hoch.',
    })
  })

  it('akzeptiert gueltige XLSX-Dateien', () => {
    expect(
      validateSupplierUploadFile({
        name: 'lieferantenblatt.xlsx',
        size: 2048,
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    ).toEqual({ ok: true })
  })

  it('akzeptiert gueltige XLSX-Dateien auch ohne Browser-MIME-Type', () => {
    expect(
      validateSupplierUploadFile({
        name: 'lieferantenblatt.xlsx',
        size: 2048,
        type: '',
      })
    ).toEqual({ ok: true })
  })
})
