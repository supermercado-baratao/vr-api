import { Injectable } from '@nestjs/common'

import { IncomingInvoiceNotFoundException } from '@/modules/incoming-invoice/incoming-invoice.exception'
import {
  IncomingInvoiceRepository,
  InvoiceEventRow,
  InvoiceSummaryRow
} from '@/modules/incoming-invoice/incoming-invoice.repository'
import {
  INCOMING_INVOICE_RULES,
  IncomingInvoiceDetail,
  IncomingInvoiceSummary,
  INVOICE_DIRECTION_BY_CODE,
  INVOICE_PURPOSE_BY_CODE,
  InvoiceDirection,
  InvoiceEvent,
  InvoicePurpose,
  MANIFESTATION_BY_ERP_ID,
  PENDING_MANIFESTATIONS,
  PendingInvoices
} from '@/modules/incoming-invoice/incoming-invoice.types'
import {
  daysSince,
  isPending,
  isUrgent,
  sortByIssue,
  toManifestation
} from '@/modules/incoming-invoice/incoming-invoice-rules'
import { parseNfeXml } from '@/modules/incoming-invoice/nfe-parser'

const PENDING_ERP_IDS = PENDING_MANIFESTATIONS.map((status) =>
  MANIFESTATION_BY_ERP_ID.indexOf(status)
)

const toSummary = (
  row: InvoiceSummaryRow,
  today: string
): IncomingInvoiceSummary => {
  const ageInDays = daysSince(row.issued_at, today)
  return {
    accessKey: row.access_key,
    number: row.number,
    series: row.series,
    issuedAt: row.issued_at,
    receivedAt: row.received_at,
    ageInDays,
    urgent: isUrgent(ageInDays),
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
    manifestation: toManifestation(row.manifestation_id)
  }
}

const toEvent = (row: InvoiceEventRow): InvoiceEvent => ({
  code: row.code,
  description: row.description ?? String(row.code),
  protocol: row.protocol,
  occurredAt: row.occurred_at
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
      summary: {
        total: invoices.length,
        urgent: invoices.filter((invoice) => invoice.urgent).length,
        totalInCents: invoices.reduce(
          (sum, invoice) => sum + invoice.totalInCents,
          0
        )
      },
      invoices
    }
  }

  /**
   * Qualquer nota recebida pelo VR, pendente ou não, com o XML lido. Lança
   * `IncomingInvoiceNotFoundException` se o VR não tem a chave
   */
  async getByAccessKey(accessKey: string): Promise<IncomingInvoiceDetail> {
    const [row, today] = await Promise.all([
      this.repository.findByAccessKey(accessKey),
      this.repository.findToday()
    ])
    if (!row) throw new IncomingInvoiceNotFoundException()

    const events = await this.repository.findEvents(row.id)
    const summary = toSummary(row, today)
    const entry =
      row.entry_id === null
        ? null
        : {
            id: row.entry_id,
            entryDate: row.entry_date!,
            finalized: row.entry_finalized ?? false
          }
    const pending = isPending(summary.manifestation, entry !== null)
    return {
      ...summary,
      // Só a nota pendente fica urgente: a lançada ou manifestada já foi vista
      urgent: pending && summary.urgent,
      entry,
      pending,
      events: events.map(toEvent),
      document: parseNfeXml(row.xml)
    }
  }

  /** O XML como o VR guardou. Lança `IncomingInvoiceNotFoundException` */
  async getXml(accessKey: string): Promise<string> {
    const row = await this.repository.findByAccessKey(accessKey)
    if (!row) throw new IncomingInvoiceNotFoundException()
    return row.xml
  }
}
