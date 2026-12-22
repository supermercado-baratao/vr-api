import { Injectable } from '@nestjs/common'

import { IncomingInvoiceNotFoundException } from '@/modules/incoming-invoice/incoming-invoice.exception'
import {
  IncomingInvoiceRepository,
  InvoiceEventRow,
  InvoiceSummaryRow,
  ItemProductRow
} from '@/modules/incoming-invoice/incoming-invoice.repository'
import {
  EntryIssues,
  INCOMING_INVOICE_RULES,
  IncomingInvoiceDetail,
  IncomingInvoiceSummary,
  INVOICE_DIRECTION_BY_CODE,
  INVOICE_PURPOSE_BY_CODE,
  InvoiceDirection,
  InvoiceEvent,
  InvoicePurpose,
  ItemMatchType,
  MANIFESTATION_BY_ERP_ID,
  PENDING_MANIFESTATIONS,
  PendingInvoices,
  UnconfirmedInvoices
} from '@/modules/incoming-invoice/incoming-invoice.types'
import {
  addDays,
  checkItem,
  daysSince,
  entryIssues,
  isOverdue,
  isPending,
  isUrgent,
  manifestationDeadline,
  sortByDeadline,
  sortByIssue,
  summarize,
  toManifestation
} from '@/modules/incoming-invoice/incoming-invoice-rules'
import { parseNfeXml } from '@/modules/incoming-invoice/nfe-parser'

const PENDING_ERP_IDS = PENDING_MANIFESTATIONS.map((status) =>
  MANIFESTATION_BY_ERP_ID.indexOf(status)
)

/**
 * `urgent` só vale para a nota pendente: a lançada ou manifestada já foi
 * vista, por mais antiga que seja
 */
const toSummary = (
  row: InvoiceSummaryRow,
  today: string
): IncomingInvoiceSummary => {
  const ageInDays = daysSince(row.issued_at, today)
  const manifestation = toManifestation(row.manifestation_id)
  const entry =
    row.entry_id === null
      ? null
      : {
          id: row.entry_id,
          entryDate: row.entry_date!,
          finalized: row.entry_finalized ?? false,
          totalInCents: Number(row.entry_total_in_cents)
        }
  const deadline = manifestationDeadline(row.authorized_at, row.issued_at)
  return {
    accessKey: row.access_key,
    number: row.number,
    series: row.series,
    issuedAt: row.issued_at,
    receivedAt: row.received_at,
    ageInDays,
    urgent: isPending(manifestation, entry !== null) && isUrgent(ageInDays),
    operation: row.operation.trim(),
    direction:
      INVOICE_DIRECTION_BY_CODE[row.direction] ?? InvoiceDirection.Exit,
    purpose:
      INVOICE_PURPOSE_BY_CODE[row.purpose ?? '1'] ?? InvoicePurpose.Normal,
    supplier: {
      id: row.supplier_id,
      document: row.supplier_document,
      name: row.supplier_name,
      tradeName: row.supplier_trade_name
    },
    totalInCents: Number(row.total_in_cents),
    manifestation,
    authorizedAt: row.authorized_at,
    manifestationDeadline: deadline,
    daysToDeadline: -daysSince(deadline, today),
    firstDueDate: row.first_due_date,
    overdue: isOverdue(row.first_due_date, today),
    entry
  }
}

const toEvent = (row: InvoiceEventRow): InvoiceEvent => ({
  code: row.code,
  description: row.description ?? String(row.code),
  protocol: row.protocol,
  occurredAt: row.occurred_at
})

const toProductMatch = (row: ItemProductRow) => ({
  productId: row.product_id,
  description: row.description,
  matchedBy:
    row.matched_by === 'supplier_code'
      ? ItemMatchType.SupplierCode
      : ItemMatchType.Barcode,
  packageQuantity: row.package_quantity,
  costInCents: row.cost_in_cents
})

/**
 * Notas fiscais de compra recebidas da SEFAZ pelo VR Gerenciador XML. Só
 * aponta: o manifesto e o lançamento são feitos no próprio VR.
 */
@Injectable()
export class IncomingInvoiceService {
  constructor(private readonly repository: IncomingInvoiceRepository) {}

  /**
   * Notas sem lançamento no VR e sem manifesto conclusivo, emitidas a partir
   * de `since` (`YYYY-MM-DD`, padrão `DEFAULT_SINCE`), da mais antiga para a
   * mais recente
   */
  async getPending(
    since: string = INCOMING_INVOICE_RULES.DEFAULT_SINCE
  ): Promise<PendingInvoices> {
    const [today, rows] = await Promise.all([
      this.repository.findToday(),
      this.repository.findPending(since, PENDING_ERP_IDS)
    ])
    const invoices = sortByIssue(rows.map((row) => toSummary(row, today)))
    return {
      since,
      today,
      urgentAfterDays: INCOMING_INVOICE_RULES.URGENT_AFTER_DAYS,
      summary: summarize(invoices),
      invoices
    }
  }

  /**
   * Notas lançadas no VR ainda sem manifesto conclusivo e dentro do prazo
   * dele, do prazo mais próximo para o mais distante. Depois do prazo a
   * operação pode ser presumida confirmada, então só essas ainda pedem a
   * confirmação
   */
  async getUnconfirmed(): Promise<UnconfirmedInvoices> {
    const today = await this.repository.findToday()
    const deadlineDays = INCOMING_INVOICE_RULES.MANIFESTATION_DEADLINE_DAYS
    const rows = await this.repository.findEnteredWithManifestation(
      addDays(today, -deadlineDays),
      PENDING_ERP_IDS
    )
    const invoices = sortByDeadline(
      rows
        .map((row) => toSummary(row, today))
        .filter((invoice) => invoice.daysToDeadline >= 0)
    )
    return { today, deadlineDays, summary: summarize(invoices), invoices }
  }

  /**
   * Notas emitidas a partir de `since` cujo lançamento no VR não foi
   * finalizado ou tem outro valor, da mais antiga para a mais recente
   */
  async getEntryIssues(
    since: string = INCOMING_INVOICE_RULES.DEFAULT_SINCE
  ): Promise<EntryIssues> {
    const [today, rows] = await Promise.all([
      this.repository.findToday(),
      this.repository.findEntryIssues(since)
    ])
    const invoices = sortByIssue(
      rows.map((row) => {
        const summary = toSummary(row, today)
        return {
          ...summary,
          issues: entryIssues(summary.entry!, summary.totalInCents)
        }
      })
    )
    return { since, today, invoices }
  }

  /**
   * Qualquer nota recebida pelo VR, pendente ou não, com o XML lido e cada
   * item conferido com o cadastro do VR. Lança
   * `IncomingInvoiceNotFoundException` se o VR não tem a chave
   */
  async getByAccessKey(accessKey: string): Promise<IncomingInvoiceDetail> {
    const [row, today] = await Promise.all([
      this.repository.findByAccessKey(accessKey),
      this.repository.findToday()
    ])
    if (!row) throw new IncomingInvoiceNotFoundException()

    const document = parseNfeXml(row.xml)
    const [events, productRows] = await Promise.all([
      this.repository.findEvents(row.id),
      this.repository.findItemProducts(
        row.supplier_id,
        document.items.map((item) => ({
          item: item.number,
          code: item.code,
          eans: [item.ean, item.taxableEan].filter(
            (ean): ean is string => ean !== null
          )
        }))
      )
    ])
    const products = new Map(
      productRows.map((product) => [product.item, product])
    )
    const summary = toSummary(row, today)

    return {
      ...summary,
      pending: isPending(summary.manifestation, summary.entry !== null),
      events: events.map(toEvent),
      document,
      itemChecks: document.items.map((item) => {
        const product = products.get(item.number)
        return checkItem(item, product ? toProductMatch(product) : null)
      })
    }
  }

  /** O XML como o VR guardou. Lança `IncomingInvoiceNotFoundException` */
  async getXml(accessKey: string): Promise<string> {
    const xml = await this.repository.findXml(accessKey)
    if (xml === null) throw new IncomingInvoiceNotFoundException()
    return xml
  }
}
