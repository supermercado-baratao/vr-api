import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Database } from '@/common/database/database'
import { escapeLike } from '@/common/database/sql'
import {
  CursorPage,
  decodeCursor,
  encodeCursor
} from '@/common/pagination/cursor'
import type { AppConfigService } from '@/config/env.validation'
import { mapProduct, ProductRow } from '@/modules/product/product.mapper'
import {
  Product,
  ProductMatch,
  ProductMatchType,
  ProductSearch
} from '@/modules/product/product.types'

/**
 * Produto com os códigos de barras e os dados da loja (`$1`). Valores em
 * centavos, arredondados das 4 casas decimais do VR.
 */
const PRODUCT_SELECT = `
SELECT p.id,
       p.descricaocompleta AS description,
       p.descricaoreduzida AS short_description,
       te.descricao AS unit,
       coalesce(c.codes, '[]'::json) AS codes,
       pc.id IS NOT NULL AS in_store,
       pc.id_situacaocadastro = 1 AS active,
       round(pc.precovenda * 100)::int AS price_in_cents,
       round(pc.precodiaseguinte * 100)::int AS next_day_price_in_cents,
       round(pc.custocomimposto * 100)::int AS cost_in_cents
FROM produto p
LEFT JOIN tipoembalagem te ON te.id = p.id_tipoembalagem
LEFT JOIN produtocomplemento pc ON pc.id_produto = p.id AND pc.id_loja = $1
LEFT JOIN LATERAL (
  SELECT json_agg(
           json_build_object(
             'code', pa.codigobarras::text,
             'unit', tpa.descricao,
             'quantity', pa.qtdembalagem
           )
           ORDER BY pa.qtdembalagem, pa.codigobarras
         ) AS codes
  FROM produtoautomacao pa
  LEFT JOIN tipoembalagem tpa ON tpa.id = pa.id_tipoembalagem
  WHERE pa.id_produto = p.id
) c ON true`

/** `produto.id` é `integer`: códigos maiores nunca são um id */
const MAX_ID_LENGTH = 9

type CodeMatchRow = {
  code: string
  product_id: number | null
  matched_barcode: string | null
}

/**
 * Consultas de produtos no VR (somente leitura). Não lança erro quando o
 * produto não existe: `find*` retorna `null`, uma lista ou um mapa vazios.
 */
@Injectable()
export class ProductRepository {
  private readonly storeId: number

  constructor(
    private readonly database: Database,
    @Inject(ConfigService) config: AppConfigService
  ) {
    this.storeId = config.get('VR_STORE_ID', { infer: true })
  }

  async findManyByIds(ids: number[]): Promise<Product[]> {
    if (ids.length === 0) {
      return []
    }
    const rows = await this.database.query<ProductRow>(
      `${PRODUCT_SELECT} WHERE p.id = ANY($2::int[]) ORDER BY p.id`,
      [this.storeId, ids]
    )
    return rows.map(mapProduct)
  }

  /**
   * Procura cada código (só dígitos) primeiro como código de barras e, se não
   * houver, como `produto.id`. Os códigos sem produto ficam fora do mapa.
   */
  async findManyByCodes(codes: string[]): Promise<Map<string, ProductMatch>> {
    const matches = new Map<string, ProductMatch>()
    if (codes.length === 0) {
      return matches
    }

    const rows = await this.database.query<CodeMatchRow>(
      `
WITH input AS (SELECT DISTINCT unnest($1::text[]) AS code)
SELECT i.code,
       coalesce(pa.id_produto, p.id) AS product_id,
       pa.codigobarras::text AS matched_barcode
FROM input i
LEFT JOIN produtoautomacao pa ON pa.codigobarras = i.code::numeric
LEFT JOIN produto p ON pa.id IS NULL
  AND p.id = CASE WHEN length(i.code) <= ${MAX_ID_LENGTH} THEN i.code::int END`,
      [codes]
    )

    const productIds = [
      ...new Set(
        rows.flatMap(({ product_id }) => (product_id ? [product_id] : []))
      )
    ]
    const products = new Map(
      (await this.findManyByIds(productIds)).map((product) => [
        product.id,
        product
      ])
    )

    for (const row of rows) {
      const product = row.product_id ? products.get(row.product_id) : undefined
      if (!product) {
        continue
      }
      matches.set(row.code, {
        matchedBy: row.matched_barcode
          ? ProductMatchType.Barcode
          : ProductMatchType.Id,
        matchedCode:
          product.codes.find(({ code }) => code === row.matched_barcode) ??
          null,
        product
      })
    }
    return matches
  }

  /**
   * Paginação keyset por `produto.id` crescente. Cada palavra de `search`
   * precisa aparecer na descrição completa (sem diferenciar maiúsculas).
   * Busca um item a mais para saber se existe próxima página.
   */
  async findPage({
    search,
    limit,
    cursor
  }: ProductSearch): Promise<CursorPage<Product>> {
    const terms = (search ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((term) => `%${escapeLike(term)}%`)
    const afterId = cursor ? decodeCursor(cursor) : null

    const rows = await this.database.query<ProductRow>(
      `${PRODUCT_SELECT}
WHERE p.descricaocompleta ILIKE ALL($2::text[])
  AND ($3::int IS NULL OR p.id > $3)
ORDER BY p.id
LIMIT $4`,
      [this.storeId, terms, afterId, limit + 1]
    )

    const hasNextPage = rows.length > limit
    const data = rows.slice(0, limit).map(mapProduct)
    return {
      data,
      nextCursor: hasNextPage ? encodeCursor(data[data.length - 1].id) : null
    }
  }
}
