import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/prisma'
import { monitoringImportRequestSchema } from '@/lib/schemas/monitoring-import'
import { NextResponse } from 'next/server'

const INVALID_PAYLOAD_RESPONSE = {
  message: 'Importdaten konnten nicht verarbeitet werden.',
  error_code: 'INVALID_PAYLOAD',
} as const

const INVALID_STATUS_RESPONSE = {
  message: 'Importdaten konnten nicht verarbeitet werden.',
  error_code: 'INVALID_STATUS',
} as const

export async function POST(request: Request) {
  try {
    const rawBody = await readJsonBody(request)
    if (rawBody === null) {
      return NextResponse.json(INVALID_PAYLOAD_RESPONSE, { status: 400 })
    }

    const parsedPayload = monitoringImportRequestSchema.safeParse(rawBody)
    if (!parsedPayload.success) {
      return NextResponse.json(INVALID_PAYLOAD_RESPONSE, { status: 400 })
    }

    const payload = parsedPayload.data
    if (payload.status !== 'success') {
      return NextResponse.json(INVALID_STATUS_RESPONSE, { status: 400 })
    }

    if (payload.consumption_reports.length === 0) {
      return NextResponse.json(
        {
          message: 'Mindestens ein consumption_report ist erforderlich.',
          error_code: 'EMPTY_CONSUMPTION_REPORTS',
        },
        { status: 400 }
      )
    }

    const createdCases = await prisma.$transaction(
      payload.consumption_reports.map((report) =>
        prisma.monitoringCase.create({
          data: {
            importId: payload.import_id,
            sourceFile: payload.source_file,
            vendor: payload.vendor,
            period: payload.period,
            importStatus: payload.status,
            status: 'IMPORTIERT',
            reportId: report.report_id,
            originalRowNumber: report.original_row_number,
            reportingDate: report.reporting_date,
            assetId: report.asset_id,
            sparePartNumber: report.spare_part_number,
            sparePartDescription: report.spare_part_description,
            quantity: report.quantity,
            unitCost: report.unit_cost,
            totalCost: report.total_cost,
            productionLine: report.production_line,
            supplierComment: report.supplier_comment,
          },
        })
      )
    )

    return NextResponse.json(
      {
        message: 'Monitoring-Faelle erstellt.',
        created: createdCases.length,
        ids: createdCases.map((createdCase) => createdCase.id),
      },
      { status: 201 }
    )
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      console.error('Monitoring-Import DB-Fehler:', error.code, error.message)
      return NextResponse.json(
        {
          message: 'Importdaten konnten nicht verarbeitet werden.',
          error_code: 'DATABASE_ERROR',
        },
        { status: 500 }
      )
    }

    console.error('Monitoring-Import fehlgeschlagen:', error)
    return NextResponse.json(
      {
        message: 'Importdaten konnten nicht verarbeitet werden.',
        error_code: 'INTERNAL_ERROR',
      },
      { status: 500 }
    )
  }
}

async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json()
  } catch {
    return null
  }
}
