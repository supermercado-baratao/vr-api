import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Database } from '@/common/database/database'
import type { AppConfigService } from '@/config/env.validation'

/**
 * Campos lidos do XML pelo próprio banco, sem trazer o XML inteiro (ele tem
 * em média 15 KB e chega a 250 KB). Todas as notas do VR têm esses campos
 */
const XML_FIELDS = `
       substring(n.xml from '<dhEmi>([^<]+)</dhEmi>') AS issued_at,
       substring(n.xml from '<natOp>([^<]*)</natOp>') AS operation,
       substring(n.xml from '<tpNF>([01])</tpNF>') AS direction,
       substring(n.xml from '<finNFe>([1-4])</finNFe>') AS purpose`

const SUMMARY_COLUMNS = `
SELECT n.id,
       n.chavenfe AS access_key,
       n.numeronota AS number,
       coalesce(nullif(trim(n.serie), ''), substring(n.chavenfe from 23 for 3)::int::text) AS series,
       CASE WHEN n.datahorarecebimento > '1900-01-01'
            THEN to_char(n.datahorarecebimento, 'YYYY-MM-DD"T"HH24:MI:SS') END AS received_at,
       round(n.valortotal * 100)::bigint AS total_in_cents,
       n.id_situacaomanifestacaonfe AS manifestation_id,
       f.id AS supplier_id,
       lpad(f.cnpj::text, CASE WHEN f.cnpj < 100000000000 THEN 11 ELSE 14 END, '0') AS supplier_document,
       trim(f.razaosocial) AS supplier_name,
       nullif(trim(f.nomefantasia), '') AS supplier_trade_name,
       ${XML_FIELDS}`

/** Linha de `findPending` */
export type InvoiceSummaryRow = {
  id: number
  access_key: string
  number: number
  series: string
  received_at: string | null
  /** `bigint` chega como texto pelo `pg` */
  total_in_cents: string
  manifestation_id: number | null
  supplier_id: number
  supplier_document: string
  supplier_name: string
  supplier_trade_name: string | null
  issued_at: string
  operation: string
  direction: string
  purpose: string | null
}

/** Linha de `findByAccessKey`: o resumo, o XML e o lançamento no VR */
export type InvoiceDetailRow = InvoiceSummaryRow & {
  xml: string
  entry_id: number | null
  entry_date: string | null
  entry_finalized: boolean | null
}

export type InvoiceEventRow = {
  code: number
  description: string | null
  protocol: string | null
  occurred_at: string | null
}

/**
 * Notas recebidas da SEFAZ pelo VR Gerenciador XML (`notaentradanfe`, com o
 * XML completo) e o lançamento delas no VR (`notaentrada`, pela chave), da
 * loja de `VR_STORE_ID`. Somente leitura.
 */
@Injectable()
export class IncomingInvoiceRepository {
  private readonly storeId: number

  constructor(
    private readonly database: Database,
    @Inject(ConfigService) config: AppConfigService
  ) {
    this.storeId = config.get('VR_STORE_ID', { infer: true })
  }

  /** O dia de hoje no relógio do VR, que fica no horário da loja */
  async findToday(): Promise<string> {
    const [{ today }] = await this.database.query<{ today: string }>(
      `SELECT current_date::text AS today`
    )
    return today
  }

  /**
   * Notas emitidas a partir de `since` (`YYYY-MM-DD`) que não foram lançadas
   * no VR e cuja manifestação está em `manifestationIds`. O `dataentrada` do
   * VR fica de 3 dias antes a até 3 meses depois da emissão, então ele
   * restringe as linhas antes de ler a data de emissão do XML
   */
  async findPending(
    since: string,
    manifestationIds: number[]
  ): Promise<InvoiceSummaryRow[]> {
    return this.database.query<InvoiceSummaryRow>(
      `
SELECT * FROM (
${SUMMARY_COLUMNS}
FROM notaentradanfe n
JOIN fornecedor f ON f.id = n.id_fornecedor
WHERE n.id_loja = $1
  AND n.dataentrada >= $2::date - 3
  AND coalesce(n.id_situacaomanifestacaonfe, 0) = ANY($3::int[])
  AND NOT EXISTS (SELECT 1 FROM notaentrada ne WHERE ne.chavenfe = n.chavenfe AND ne.id_loja = n.id_loja)
) pending
WHERE substring(issued_at from 1 for 10)::date >= $2::date`,
      [this.storeId, since, manifestationIds]
    )
  }

  /**
   * A nota pela chave de acesso, com o XML e o lançamento no VR mais recente
   * com a mesma chave. `null` se o VR não tem a nota
   */
  async findByAccessKey(accessKey: string): Promise<InvoiceDetailRow | null> {
    const [row] = await this.database.query<InvoiceDetailRow>(
      `
${SUMMARY_COLUMNS},
       n.xml,
       ne.id AS entry_id,
       ne.dataentrada::text AS entry_date,
       ne.id_situacaonotaentrada = 1 AS entry_finalized
FROM notaentradanfe n
JOIN fornecedor f ON f.id = n.id_fornecedor
LEFT JOIN LATERAL (
  SELECT id, dataentrada, id_situacaonotaentrada
  FROM notaentrada
  WHERE chavenfe = n.chavenfe AND id_loja = n.id_loja
  ORDER BY id DESC
  LIMIT 1
) ne ON true
WHERE n.chavenfe = $1
  AND n.id_loja = $2
ORDER BY n.id DESC
LIMIT 1`,
      [accessKey, this.storeId]
    )
    return row ?? null
  }

  /** Eventos da nota registrados pelo VR, do mais antigo ao mais recente */
  async findEvents(invoiceId: number): Promise<InvoiceEventRow[]> {
    return this.database.query<InvoiceEventRow>(
      `
SELECT e.id_tipoevento AS code,
       trim(t.descricao) AS description,
       nullif(trim(e.numeroprotocolo), '') AS protocol,
       to_char(e.datahoraevento, 'YYYY-MM-DD"T"HH24:MI:SS') AS occurred_at
FROM notaentradanfeevento e
LEFT JOIN notaentradanfetipoevento t ON t.id = e.id_tipoevento
WHERE e.id_notaentradanfe = $1
ORDER BY e.datahoraevento NULLS FIRST, e.id`,
      [invoiceId]
    )
  }
}
