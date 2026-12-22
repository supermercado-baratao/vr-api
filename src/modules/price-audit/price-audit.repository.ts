import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Database } from '@/common/database/database'
import type { AppConfigService } from '@/config/env.validation'

/** Linha de `findChanges`: valores em centavos */
export type PriceChangeRow = {
  id: number
  changed_at: string
  immediate: boolean
  origin: string | null
  user_id: number
  user_login: string
  user_name: string
  product_id: number
  description: string
  unit: string | null
  previous_price_in_cents: number
  price_in_cents: number
  cost_in_cents: number
  in_store: boolean
  current_price_in_cents: number | null
  current_next_day_price_in_cents: number | null
  current_cost_in_cents: number | null
}

/** Linha de `findScheduled`: valores em centavos */
export type ScheduledPriceRow = {
  product_id: number
  description: string
  unit: string | null
  price_in_cents: number
  next_day_price_in_cents: number
  cost_in_cents: number
}

/** Linha de `findNewProducts`: valores em centavos */
export type NewProductRow = {
  product_id: number
  description: string
  unit: string | null
  registered_at: string
  active: boolean
  price_in_cents: number
  next_day_price_in_cents: number | null
  cost_in_cents: number
  user_id: number | null
  user_login: string | null
  user_name: string | null
}

/**
 * Alterações de preço registradas pelo VR (`logpreco`), preços agendados
 * para o dia seguinte (`produtocomplemento`) e produtos cadastrados
 * (`produto.datacadastro`), da loja de `VR_STORE_ID`. Somente leitura.
 */
@Injectable()
export class PriceAuditRepository {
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
   * Alterações cuja data de movimento é `date` (`YYYY-MM-DD`), da mais recente
   * à mais antiga. Usa o índice `(datamovimento, id_loja, id_produto)`.
   */
  async findChanges(date: string): Promise<PriceChangeRow[]> {
    return this.database.query<PriceChangeRow>(
      `
SELECT l.id,
       to_char(l.datahora, 'YYYY-MM-DD"T"HH24:MI:SS') AS changed_at,
       l.imediato AS immediate,
       nullif(trim(l.observacao), '') AS origin,
       u.id AS user_id,
       trim(u.login) AS user_login,
       trim(u.nome) AS user_name,
       p.id AS product_id,
       trim(p.descricaocompleta) AS description,
       nullif(trim(te.descricao), '') AS unit,
       round(l.precovendaanterior * 100)::int AS previous_price_in_cents,
       round(l.precovenda * 100)::int AS price_in_cents,
       round(l.custocomimposto * 100)::int AS cost_in_cents,
       pc.id IS NOT NULL AS in_store,
       round(pc.precovenda * 100)::int AS current_price_in_cents,
       round(pc.precodiaseguinte * 100)::int AS current_next_day_price_in_cents,
       round(pc.custocomimposto * 100)::int AS current_cost_in_cents
FROM logpreco l
JOIN produto p ON p.id = l.id_produto
JOIN usuario u ON u.id = l.id_usuario
LEFT JOIN tipoembalagem te ON te.id = p.id_tipoembalagem
LEFT JOIN produtocomplemento pc ON pc.id_produto = l.id_produto AND pc.id_loja = l.id_loja
WHERE l.datamovimento = $1::date
  AND l.id_loja = $2
ORDER BY l.datahora DESC, l.id DESC`,
      [date, this.storeId]
    )
  }

  /**
   * Produtos ativos cujo preço agendado para o dia seguinte difere do atual,
   * em centavos. Na loja quase sempre são iguais, então a lista é curta.
   */
  async findScheduled(): Promise<ScheduledPriceRow[]> {
    return this.database.query<ScheduledPriceRow>(
      `
SELECT p.id AS product_id,
       trim(p.descricaocompleta) AS description,
       nullif(trim(te.descricao), '') AS unit,
       round(pc.precovenda * 100)::int AS price_in_cents,
       round(pc.precodiaseguinte * 100)::int AS next_day_price_in_cents,
       round(pc.custocomimposto * 100)::int AS cost_in_cents
FROM produtocomplemento pc
JOIN produto p ON p.id = pc.id_produto
LEFT JOIN tipoembalagem te ON te.id = p.id_tipoembalagem
WHERE pc.id_loja = $1
  AND pc.id_situacaocadastro = 1
  AND pc.precodiaseguinte IS NOT NULL
  AND round(pc.precodiaseguinte * 100) <> round(pc.precovenda * 100)
ORDER BY p.id`,
      [this.storeId]
    )
  }

  /**
   * Produtos cadastrados em `date` (`YYYY-MM-DD`) que têm cadastro na loja,
   * do cadastro mais recente ao mais antigo. Quem cadastrou vem do primeiro
   * preço do produto no dia (`logpreco` sem preço anterior), pelo índice
   * `(datamovimento, id_loja, id_produto)`.
   */
  async findNewProducts(date: string): Promise<NewProductRow[]> {
    return this.database.query<NewProductRow>(
      `
SELECT p.id AS product_id,
       trim(p.descricaocompleta) AS description,
       nullif(trim(te.descricao), '') AS unit,
       to_char(p.datacadastro, 'YYYY-MM-DD"T"HH24:MI:SS') AS registered_at,
       pc.id_situacaocadastro = 1 AS active,
       round(pc.precovenda * 100)::int AS price_in_cents,
       round(pc.precodiaseguinte * 100)::int AS next_day_price_in_cents,
       round(pc.custocomimposto * 100)::int AS cost_in_cents,
       u.id AS user_id,
       trim(u.login) AS user_login,
       trim(u.nome) AS user_name
FROM produto p
JOIN produtocomplemento pc ON pc.id_produto = p.id AND pc.id_loja = $2
LEFT JOIN tipoembalagem te ON te.id = p.id_tipoembalagem
LEFT JOIN LATERAL (
  SELECT l.id_usuario
  FROM logpreco l
  WHERE l.datamovimento = p.datacadastro::date
    AND l.id_loja = $2
    AND l.id_produto = p.id
    AND l.precovendaanterior = 0
  ORDER BY l.datahora, l.id
  LIMIT 1
) first_price ON true
LEFT JOIN usuario u ON u.id = first_price.id_usuario
WHERE p.datacadastro >= $1::date
  AND p.datacadastro < $1::date + 1
ORDER BY p.datacadastro DESC, p.id DESC`,
      [date, this.storeId]
    )
  }
}
