import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Database } from '@/common/database/database'
import type { AppConfigService } from '@/config/env.validation'

/**
 * Colunas do resumo de uma nota. Os campos do XML são lidos pelo próprio
 * banco, sem trazer o XML inteiro (ele tem em média 15 KB e chega a 250 KB);
 * todas as notas do VR têm `dhEmi`, `natOp` e `tpNF`. O lançamento vem do
 * `LATERAL` `ne` de `FROM_INVOICES`
 */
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
       substring(n.xml from '<dhEmi>([^<]+)</dhEmi>') AS issued_at,
       substring(n.xml from '<dhRecbto>([^<]+)</dhRecbto>') AS authorized_at,
       substring(n.xml from '<natOp>([^<]*)</natOp>') AS operation,
       substring(n.xml from '<tpNF>([01])</tpNF>') AS direction,
       substring(n.xml from '<finNFe>([1-4])</finNFe>') AS purpose,
       (SELECT min(m[1]) FROM regexp_matches(n.xml, '<dVenc>([0-9]{4}-[0-9]{2}-[0-9]{2})</dVenc>', 'g') AS m) AS first_due_date,
       ne.id AS entry_id,
       ne.dataentrada::text AS entry_date,
       ne.id_situacaonotaentrada = 1 AS entry_finalized,
       round(ne.valortotal * 100)::bigint AS entry_total_in_cents`

/**
 * As notas com o fornecedor e o lançamento mais recente com a mesma chave na
 * mesma loja. `notaentrada` não tem índice em `chavenfe`: um `LATERAL` faria
 * uma varredura por nota, enquanto o `DISTINCT ON` vira um único hash join
 */
const FROM_INVOICES = `
FROM notaentradanfe n
JOIN fornecedor f ON f.id = n.id_fornecedor
LEFT JOIN (
  SELECT DISTINCT ON (chavenfe, id_loja)
         id, chavenfe, id_loja, dataentrada, id_situacaonotaentrada, valortotal
  FROM notaentrada
  WHERE chavenfe <> ''
  ORDER BY chavenfe, id_loja, id DESC
) ne ON ne.chavenfe = n.chavenfe AND ne.id_loja = n.id_loja`

/** Linha do resumo de uma nota; `bigint` chega como texto pelo `pg` */
export type InvoiceSummaryRow = {
  id: number
  access_key: string
  number: number
  series: string
  received_at: string | null
  total_in_cents: string
  manifestation_id: number | null
  supplier_id: number
  supplier_document: string
  supplier_name: string
  supplier_trade_name: string | null
  issued_at: string
  authorized_at: string | null
  operation: string
  direction: string
  purpose: string | null
  first_due_date: string | null
  entry_id: number | null
  entry_date: string | null
  entry_finalized: boolean | null
  entry_total_in_cents: string | null
}

/** Linha de `findByAccessKey`: o resumo e o XML */
export type InvoiceDetailRow = InvoiceSummaryRow & {
  supplier_id: number
  xml: string
}

export type InvoiceEventRow = {
  code: number
  description: string | null
  protocol: string | null
  occurred_at: string | null
}

/** Item da nota a procurar no cadastro do VR */
export type ItemLookup = {
  /** `nItem` */
  item: number
  /** `cProd` */
  code: string
  /** `cEAN` e `cEANTrib`, nessa ordem */
  eans: string[]
}

export type ItemProductRow = {
  item: number
  product_id: number
  description: string
  matched_by: 'supplier_code' | 'barcode'
  package_quantity: number
  cost_in_cents: number | null
}

/**
 * Notas recebidas da SEFAZ pelo VR Gerenciador XML (`notaentradanfe`, com o
 * XML completo) e o lançamento delas no VR (`notaentrada`, pela chave), da
 * loja de `VR_STORE_ID`. Somente leitura.
 *
 * O `dataentrada` do VR fica de 3 dias antes a até 3 meses depois da emissão:
 * as listas o usam para restringir as linhas antes de ler o XML.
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
   * Notas emitidas a partir de `since` (`YYYY-MM-DD`) sem lançamento no VR e
   * com a manifestação em `manifestationIds`
   */
  async findPending(
    since: string,
    manifestationIds: number[]
  ): Promise<InvoiceSummaryRow[]> {
    return this.database.query<InvoiceSummaryRow>(
      `
SELECT * FROM (
${SUMMARY_COLUMNS}
${FROM_INVOICES}
WHERE n.id_loja = $1
  AND n.dataentrada >= $2::date - 3
  AND coalesce(n.id_situacaomanifestacaonfe, 0) = ANY($3::int[])
  AND ne.id IS NULL
) invoices
WHERE substring(issued_at from 1 for 10)::date >= $2::date`,
      [this.storeId, since, manifestationIds]
    )
  }

  /**
   * Notas lançadas no VR com a manifestação em `manifestationIds` e
   * autorizadas a partir de `authorizedSince` (`YYYY-MM-DD`)
   */
  async findEnteredWithManifestation(
    authorizedSince: string,
    manifestationIds: number[]
  ): Promise<InvoiceSummaryRow[]> {
    return this.database.query<InvoiceSummaryRow>(
      `
SELECT * FROM (
${SUMMARY_COLUMNS}
${FROM_INVOICES}
WHERE n.id_loja = $1
  AND n.dataentrada >= $2::date - 3
  AND coalesce(n.id_situacaomanifestacaonfe, 0) = ANY($3::int[])
  AND ne.id IS NOT NULL
) invoices
WHERE substring(coalesce(authorized_at, issued_at) from 1 for 10)::date >= $2::date`,
      [this.storeId, authorizedSince, manifestationIds]
    )
  }

  /**
   * Notas emitidas a partir de `since` cujo lançamento no VR não foi
   * finalizado ou tem outro valor total
   */
  async findEntryIssues(since: string): Promise<InvoiceSummaryRow[]> {
    return this.database.query<InvoiceSummaryRow>(
      `
SELECT * FROM (
${SUMMARY_COLUMNS}
${FROM_INVOICES}
WHERE n.id_loja = $1
  AND n.dataentrada >= $2::date - 3
  AND (ne.id_situacaonotaentrada <> 1 OR abs(ne.valortotal - n.valortotal) > 0.01)
) invoices
WHERE substring(issued_at from 1 for 10)::date >= $2::date`,
      [this.storeId, since]
    )
  }

  /** A nota pela chave de acesso, com o XML. `null` se o VR não tem a nota */
  async findByAccessKey(accessKey: string): Promise<InvoiceDetailRow | null> {
    const [row] = await this.database.query<InvoiceDetailRow>(
      `
${SUMMARY_COLUMNS},
       n.xml
${FROM_INVOICES}
WHERE n.chavenfe = $1
  AND n.id_loja = $2
ORDER BY n.id DESC
LIMIT 1`,
      [accessKey, this.storeId]
    )
    return row ?? null
  }

  /** Só o XML, sem ler os campos do resumo */
  async findXml(accessKey: string): Promise<string | null> {
    const [row] = await this.database.query<{ xml: string }>(
      `SELECT xml FROM notaentradanfe WHERE chavenfe = $1 AND id_loja = $2 ORDER BY id DESC LIMIT 1`,
      [accessKey, this.storeId]
    )
    return row?.xml ?? null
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

  /**
   * O produto do VR de cada item, como o VR importa a nota: primeiro pelo
   * código do produto no fornecedor (`produtofornecedor` e os códigos extras
   * de `produtofornecedorcodigoexterno`), com a embalagem cadastrada ali;
   * depois pelo GTIN em `produtoautomacao`, na ordem de `eans`. Os itens sem
   * produto ficam fora
   */
  async findItemProducts(
    supplierId: number,
    items: ItemLookup[]
  ): Promise<ItemProductRow[]> {
    if (items.length === 0) return []
    return this.database.query<ItemProductRow>(
      `
WITH input AS (
  SELECT * FROM unnest($1::int[], $2::text[], $3::text[]) AS i(item, code, eans)
)
SELECT i.item,
       m.product_id,
       trim(p.descricaocompleta) AS description,
       m.matched_by,
       m.package_quantity,
       round(pc.custocomimposto * 100)::int AS cost_in_cents
FROM input i
JOIN LATERAL (
  SELECT * FROM (
    SELECT pf.id_produto AS product_id,
           'supplier_code' AS matched_by,
           greatest(coalesce(pfc.qtdembalagem, pf.qtdembalagem), 1) AS package_quantity,
           1 AS rank
    FROM produtofornecedor pf
    LEFT JOIN produtofornecedorcodigoexterno pfc
      ON pfc.id_produtofornecedor = pf.id AND trim(pfc.codigoexterno) = i.code
    WHERE pf.id_fornecedor = $4
      AND (trim(pf.codigoexterno) = i.code OR pfc.id IS NOT NULL)
    UNION ALL
    -- O cEAN antes do cEANTrib: a quantidade da nota (qCom) é a da unidade do cEAN
    SELECT pa.id_produto, 'barcode', greatest(pa.qtdembalagem, 1),
           1 + array_position(string_to_array(i.eans, ',')::numeric[], pa.codigobarras)
    FROM produtoautomacao pa
    WHERE pa.codigobarras = ANY(string_to_array(i.eans, ',')::numeric[])
  ) candidates
  ORDER BY rank
  LIMIT 1
) m ON true
JOIN produto p ON p.id = m.product_id
LEFT JOIN produtocomplemento pc ON pc.id_produto = m.product_id AND pc.id_loja = $5`,
      [
        items.map(({ item }) => item),
        items.map(({ code }) => code),
        items.map(({ eans }) => eans.join(',')),
        supplierId,
        this.storeId
      ]
    )
  }
}
