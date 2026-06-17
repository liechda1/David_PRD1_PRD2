import type { SupplierImportResult } from '@/lib/supplier-import'
import {
  monitoringImportErrorResponseSchema,
  monitoringImportSuccessResponseSchema,
  type MonitoringImportRequest,
  type MonitoringImportSuccessResponse,
} from '@/lib/schemas/monitoring-import'

type MonitoringImportDeliverySuccess = {
  ok: true
  response: MonitoringImportSuccessResponse
  status: number
}

type MonitoringImportDeliveryError = {
  ok: false
  message: string
  status?: number
  errorCode?: string
}

export type MonitoringImportDeliveryResult =
  | MonitoringImportDeliverySuccess
  | MonitoringImportDeliveryError

export function buildMonitoringImportPayload(
  importResult: SupplierImportResult
): MonitoringImportRequest | null {
  if (importResult.status !== 'success' || importResult.consumption_reports.length === 0) {
    return null
  }

  return {
    import_id: importResult.import_id,
    source_file: importResult.source_file,
    vendor: importResult.vendor,
    period: importResult.period,
    uploaded_at: importResult.uploaded_at,
    status: 'success',
    summary: {
      file_name: importResult.summary.file_name,
      sheet_name: importResult.summary.sheet_name,
      rows_total: importResult.summary.total_rows,
      rows_valid: importResult.summary.valid_rows,
      rows_invalid: importResult.summary.invalid_rows,
    },
    consumption_reports: importResult.consumption_reports,
    errors: importResult.errors,
  }
}

export async function sendMonitoringImport(
  payload: MonitoringImportRequest,
  options?: {
    baseUrl?: string
    fetchImpl?: typeof fetch
    timeoutMs?: number
  }
): Promise<MonitoringImportDeliveryResult> {
  const directUrl = (options?.baseUrl ?? process.env.MONITORING_IMPORT_URL ?? '').trim()
  const legacyBaseUrl = process.env.MONITORING_API_BASE_URL?.trim() ?? ''
  const configuredUrl = directUrl || legacyBaseUrl

  if (!configuredUrl) {
    return {
      ok: false,
      message: 'Die Monitoring-Import-URL ist nicht konfiguriert.',
    }
  }

  let url: URL
  try {
    url = directUrl
      ? new URL(directUrl)
      : new URL('/api/monitoring/imports', legacyBaseUrl.endsWith('/') ? legacyBaseUrl : `${legacyBaseUrl}/`)
  } catch {
    return {
      ok: false,
      message: 'Die Monitoring-Import-URL ist ungueltig.',
    }
  }

  const timeoutMs = options?.timeoutMs ?? 5000
  const fetchImpl = options?.fetchImpl ?? fetch
  const controller = new AbortController()
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    const rawBody = await safeParseJson(response)

    if (!response.ok) {
      const errorBody = monitoringImportErrorResponseSchema.safeParse(rawBody)
      return {
        ok: false,
        status: response.status,
        errorCode: errorBody.success ? errorBody.data.error_code : undefined,
        message: errorBody.success
          ? errorBody.data.message
          : 'Die Monitoring-API hat den Import abgelehnt.',
      }
    }

    const parsedResponse = monitoringImportSuccessResponseSchema.safeParse(rawBody)
    if (!parsedResponse.success) {
      return {
        ok: false,
        status: response.status,
        message: 'Die Monitoring-API hat eine unerwartete Antwort geliefert.',
      }
    }

    return {
      ok: true,
      status: response.status,
      response: parsedResponse.data,
    }
  } catch (error) {
    if (isAbortError(error)) {
      return {
        ok: false,
        message: 'Die Monitoring-API hat nicht rechtzeitig geantwortet.',
      }
    }

    return {
      ok: false,
      message: 'Die Monitoring-API ist nicht erreichbar.',
    }
  } finally {
    clearTimeout(timeoutHandle)
  }
}

async function safeParseJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && error.name === 'AbortError'
}
