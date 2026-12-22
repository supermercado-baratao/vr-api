import {
  INCOMING_INVOICE_RULES,
  MANIFESTATION_BY_ERP_ID,
  ManifestationStatus,
  PENDING_MANIFESTATIONS
} from '@/modules/incoming-invoice/incoming-invoice.types'

const DAY_IN_MS = 24 * 60 * 60 * 1000

/**
 * Dias entre a data de emissão e `today` (`YYYY-MM-DD`), pela data do
 * calendário: a hora e o fuso de `issuedAt` não mudam o dia da emissão
 */
export const daysSince = (issuedAt: string, today: string): number =>
  Math.round(
    (Date.parse(`${today}T00:00:00Z`) -
      Date.parse(`${issuedAt.slice(0, 10)}T00:00:00Z`)) /
      DAY_IN_MS
  )

/** Pendente há mais de `URGENT_AFTER_DAYS` dias da emissão */
export const isUrgent = (ageInDays: number): boolean =>
  ageInDays > INCOMING_INVOICE_RULES.URGENT_AFTER_DAYS

/** `situacaomanifestacaonfe.id` → status; `null` (nota antiga) é nenhum */
export const toManifestation = (erpId: number | null): ManifestationStatus =>
  MANIFESTATION_BY_ERP_ID[erpId ?? 0] ?? ManifestationStatus.None

/** Ainda espera manifesto conclusivo e não foi lançada no VR */
export const isPending = (
  manifestation: ManifestationStatus,
  entered: boolean
): boolean => !entered && PENDING_MANIFESTATIONS.includes(manifestation)

/** Da emissão mais antiga para a mais recente; empate pela chave */
export const sortByIssue = <T extends { issuedAt: string; accessKey: string }>(
  invoices: T[]
): T[] =>
  [...invoices].sort(
    (a, b) =>
      Date.parse(a.issuedAt) - Date.parse(b.issuedAt) ||
      a.accessKey.localeCompare(b.accessKey)
  )
