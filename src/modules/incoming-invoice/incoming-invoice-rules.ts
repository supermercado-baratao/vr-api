import {
  EntryIssue,
  INCOMING_INVOICE_RULES,
  InvoiceItem,
  InvoiceListSummary,
  ItemCheck,
  ItemCheckStatus,
  ItemMatchType,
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

/** `YYYY-MM-DD` somado de `days` dias */
export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) + days * DAY_IN_MS)
    .toISOString()
    .slice(0, 10)

/**
 * Último dia do manifesto conclusivo: `MANIFESTATION_DEADLINE_DAYS` depois da
 * autorização, ou da emissão quando o XML não traz o protocolo
 */
export const manifestationDeadline = (
  authorizedAt: string | null,
  issuedAt: string
): string =>
  addDays(
    authorizedAt ?? issuedAt,
    INCOMING_INVOICE_RULES.MANIFESTATION_DEADLINE_DAYS
  )

/** Alguma duplicata venceu antes de `today` */
export const isOverdue = (
  firstDueDate: string | null,
  today: string
): boolean => firstDueDate !== null && firstDueDate < today

export const summarize = (
  invoices: { urgent: boolean; overdue: boolean; totalInCents: number }[]
): InvoiceListSummary => ({
  total: invoices.length,
  urgent: invoices.filter((invoice) => invoice.urgent).length,
  overdue: invoices.filter((invoice) => invoice.overdue).length,
  totalInCents: invoices.reduce((sum, invoice) => sum + invoice.totalInCents, 0)
})

/** Do prazo de manifesto mais próximo para o mais distante */
export const sortByDeadline = <
  T extends { manifestationDeadline: string; accessKey: string }
>(
  invoices: T[]
): T[] =>
  [...invoices].sort(
    (a, b) =>
      a.manifestationDeadline.localeCompare(b.manifestationDeadline) ||
      a.accessKey.localeCompare(b.accessKey)
  )

export const entryIssues = (
  entry: {
    finalized: boolean
    totalInCents: number
  },
  invoiceTotalInCents: number
): EntryIssue[] => {
  const issues: EntryIssue[] = []
  if (!entry.finalized) issues.push(EntryIssue.NotFinalized)
  if (Math.abs(entry.totalInCents - invoiceTotalInCents) > 1) {
    issues.push(EntryIssue.TotalMismatch)
  }
  return issues
}

/** O produto do VR em que o item caiu, como o repository encontra */
export type ItemProductMatch = {
  productId: number
  description: string
  matchedBy: ItemMatchType
  packageQuantity: number
  costInCents: number | null
}

/**
 * Confere o item com o produto do VR. O custo da nota por unidade do VR soma
 * ao valor do item o que entra no custo (frete, seguro, outras despesas, ICMS
 * ST e IPI) e tira o desconto, e divide pela quantidade vezes a embalagem
 */
export const checkItem = (
  item: InvoiceItem,
  match: ItemProductMatch | null
): ItemCheck => {
  if (!match) {
    return {
      status: ItemCheckStatus.NotRegistered,
      product: null,
      invoiceUnitCostInCents: null,
      costVariationPercent: null
    }
  }
  const units = item.quantity * Math.max(match.packageQuantity, 1)
  const itemCost =
    item.totalInCents -
    item.discountInCents +
    item.freightInCents +
    item.insuranceInCents +
    item.otherInCents +
    item.icmsStInCents +
    item.ipiInCents
  const invoiceUnitCostInCents = units > 0 ? Math.round(itemCost / units) : null
  const cost = match.costInCents || null
  const costVariationPercent =
    cost !== null && invoiceUnitCostInCents !== null
      ? Math.round(((invoiceUnitCostInCents - cost) / cost) * 1000) / 10
      : null

  let status = ItemCheckStatus.Ok
  if (costVariationPercent === null) status = ItemCheckStatus.NoCost
  else if (
    Math.abs(costVariationPercent) >=
    INCOMING_INVOICE_RULES.ITEM_COST_TOLERANCE_PERCENT
  ) {
    status = ItemCheckStatus.CostDiverges
  }

  return {
    status,
    product: {
      id: match.productId,
      description: match.description,
      matchedBy: match.matchedBy,
      packageQuantity: match.packageQuantity,
      costInCents: cost
    },
    invoiceUnitCostInCents,
    costVariationPercent
  }
}
