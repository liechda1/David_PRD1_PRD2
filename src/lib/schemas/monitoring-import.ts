import { z } from 'zod'

const monitoringTimestampSchema = z
  .string()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Ungueltiger Zeitstempel')

const monitoringDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum muss im Format YYYY-MM-DD vorliegen')

export const monitoringImportStatusSchema = z.enum(['success', 'failed'])

export const monitoringConsumptionReportSchema = z.object({
  report_id: z.string().min(1),
  original_row_number: z.number().int().positive(),
  reporting_date: monitoringDateSchema,
  vendor: z.string().min(1),
  period: z.string().min(1),
  asset_id: z.string().min(1),
  spare_part_number: z.string().min(1),
  spare_part_description: z.string().default(''),
  quantity: z.number().finite(),
  unit_cost: z.number().finite(),
  total_cost: z.number().finite(),
  production_line: z.string().min(1),
  supplier_comment: z.string().default(''),
})

export const monitoringImportErrorSchema = z.object({
  row: z.number().int().nonnegative(),
  field: z.string().min(1),
  reason: z.string().min(1),
  value: z.string().optional(),
})

export const monitoringImportSummarySchema = z.object({
  file_name: z.string().optional().default(''),
  sheet_name: z.string().optional().default(''),
  rows_total: z.number().int().nonnegative(),
  rows_valid: z.number().int().nonnegative(),
  rows_invalid: z.number().int().nonnegative(),
})

export const monitoringImportRequestSchema = z.object({
  import_id: z.string().min(1),
  source_file: z.string().min(1),
  vendor: z.string().min(1),
  period: z.string().min(1),
  uploaded_at: monitoringTimestampSchema,
  status: monitoringImportStatusSchema,
  summary: monitoringImportSummarySchema,
  consumption_reports: z.array(monitoringConsumptionReportSchema),
  errors: z.array(monitoringImportErrorSchema).default([]),
})

export const monitoringImportSuccessResponseSchema = z.object({
  message: z.string().min(1),
  created: z.number().int().nonnegative(),
  ids: z.array(z.string().min(1)).min(1),
})

export const monitoringImportErrorResponseSchema = z.object({
  message: z.string().min(1),
  error_code: z.string().min(1),
})

export type MonitoringImportStatus = z.infer<typeof monitoringImportStatusSchema>
export type MonitoringConsumptionReport = z.infer<
  typeof monitoringConsumptionReportSchema
>
export type MonitoringImportError = z.infer<typeof monitoringImportErrorSchema>
export type MonitoringImportSummary = z.infer<typeof monitoringImportSummarySchema>
export type MonitoringImportRequest = z.infer<typeof monitoringImportRequestSchema>
export type MonitoringImportSuccessResponse = z.infer<
  typeof monitoringImportSuccessResponseSchema
>
export type MonitoringImportErrorResponse = z.infer<
  typeof monitoringImportErrorResponseSchema
>
