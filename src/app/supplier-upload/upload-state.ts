import type {
  SupplierConsumptionReport,
  SupplierImportError,
  SupplierImportStatus,
  SupplierImportSummary,
} from '@/lib/supplier-import'
import type { MonitoringImportSuccessResponse } from '@/lib/schemas/monitoring-import'

export type SupplierUploadState = {
  status: 'idle' | SupplierImportStatus
  message: string
  fileName?: string
  summary?: SupplierImportSummary
  consumptionReports?: SupplierConsumptionReport[]
  errors?: SupplierImportError[]
  monitoringMessage?: string
  monitoringResponse?: MonitoringImportSuccessResponse
}

export const initialSupplierUploadState: SupplierUploadState = {
  status: 'idle',
  message: '',
}
