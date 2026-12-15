import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Pool, QueryResultRow } from 'pg'

import type { AppConfigService } from '@/config/env.validation'

/**
 * Acesso somente leitura ao banco do VR (PostgreSQL). O banco é o mesmo usado
 * pelos PDVs da loja, então o pool é pequeno, cada sessão é aberta como
 * somente leitura e toda query tem tempo máximo.
 *
 * Use sempre parâmetros (`$1`, `$2`, ...) e nunca concatene valores no SQL.
 */
@Injectable()
export class Database implements OnModuleDestroy {
  private readonly pool: Pool

  constructor(@Inject(ConfigService) appConfig: AppConfigService) {
    this.pool = new Pool({
      connectionString: appConfig.get('VR_DATABASE_URL', { infer: true }),
      max: appConfig.get('VR_DATABASE_POOL_MAX', { infer: true }),
      application_name: 'vr-api',
      // Defesa em profundidade: mesmo com um role que pode escrever, nenhuma
      // transação aberta pela API consegue alterar o banco do VR
      // O banco tem outros schemas com tabelas de mesmo nome (`atacarejo`, `van`)
      options: '-c default_transaction_read_only=on -c search_path=public',
      statement_timeout: appConfig.get('VR_STATEMENT_TIMEOUT', { infer: true }),
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000
    })
  }

  async query<Row extends QueryResultRow>(
    text: string,
    values: unknown[] = []
  ): Promise<Row[]> {
    const { rows } = await this.pool.query<Row>(text, values)
    return rows
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end()
  }
}
