import {
  PRICE_AUDIT_STATUS_SEVERITY,
  PRICE_AUDIT_THRESHOLDS,
  PriceAssessment,
  PriceAuditReason,
  PriceAuditStatus
} from '@/modules/price-audit/price-audit.types'

const {
  NEAR_ZERO_PRICE_IN_CENTS,
  SHARP_DROP_PERCENT,
  SHARP_RAISE_PERCENT,
  DROP_PERCENT,
  RAISE_PERCENT
} = PRICE_AUDIT_THRESHOLDS

const CRITICAL_REASONS = new Set([
  PriceAuditReason.NearZeroPrice,
  PriceAuditReason.SharpDrop,
  PriceAuditReason.SharpRaise
])

const roundOneDecimal = (value: number) => Math.round(value * 10) / 10

/**
 * Confere uma troca de preço, em centavos. `fromInCents` nulo ou zero é um
 * produto sem preço anterior: só o preço novo e o custo são conferidos.
 * `costInCents` nulo ou zero é produto sem custo cadastrado.
 *
 * O custo nunca deixa um reajuste crítico: ele não é confiável o bastante.
 */
export const assessPriceChange = (
  fromInCents: number | null,
  toInCents: number,
  costInCents: number | null
): PriceAssessment => {
  const reasons: PriceAuditReason[] = []

  const variationPercent = fromInCents
    ? roundOneDecimal((toInCents / fromInCents - 1) * 100)
    : null
  const hasCost = costInCents !== null && costInCents > 0
  const marginPercent =
    hasCost && toInCents > 0
      ? roundOneDecimal(((toInCents - costInCents) / toInCents) * 100)
      : null

  if (toInCents < NEAR_ZERO_PRICE_IN_CENTS) {
    reasons.push(PriceAuditReason.NearZeroPrice)
  }
  if (variationPercent !== null) {
    if (variationPercent <= SHARP_DROP_PERCENT) {
      reasons.push(PriceAuditReason.SharpDrop)
    } else if (variationPercent <= DROP_PERCENT) {
      reasons.push(PriceAuditReason.Drop)
    } else if (variationPercent >= SHARP_RAISE_PERCENT) {
      reasons.push(PriceAuditReason.SharpRaise)
    } else if (variationPercent >= RAISE_PERCENT) {
      reasons.push(PriceAuditReason.Raise)
    }
  }
  if (hasCost && toInCents < costInCents) {
    reasons.push(PriceAuditReason.BelowCost)
  }

  const status = reasons.some((reason) => CRITICAL_REASONS.has(reason))
    ? PriceAuditStatus.Critical
    : reasons.length > 0
      ? PriceAuditStatus.Warning
      : PriceAuditStatus.Ok

  return { status, reasons, variationPercent, marginPercent }
}

/** Do mais grave ao menos grave, sem alterar a ordem dentro de cada status */
export const sortBySeverity = <T extends { status: PriceAuditStatus }>(
  items: T[]
): T[] =>
  PRICE_AUDIT_STATUS_SEVERITY.flatMap((status) =>
    items.filter((item) => item.status === status)
  )

export const countByStatus = (
  items: { status: PriceAuditStatus }[]
): Record<PriceAuditStatus, number> =>
  Object.fromEntries(
    PRICE_AUDIT_STATUS_SEVERITY.map((status) => [
      status,
      items.filter((item) => item.status === status).length
    ])
  ) as Record<PriceAuditStatus, number>
