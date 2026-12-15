import { Injectable } from '@nestjs/common'
import { HealthIndicatorService } from '@nestjs/terminus'

import { Database } from '@/common/database/database'

const PING_TIMEOUT_MS = 1500

/** `SELECT 1` no banco do VR: `down` quando ele não responde a tempo */
@Injectable()
export class VrDatabaseHealthIndicator {
  constructor(
    private readonly database: Database,
    private readonly healthIndicatorService: HealthIndicatorService
  ) {}

  pingCheck(key: string) {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        await this.database.query('SELECT 1')
      })
      .withTimeout(PING_TIMEOUT_MS)
  }
}
