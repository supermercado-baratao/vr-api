import { Controller, Get } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService
} from '@nestjs/terminus'
import { SkipThrottle } from '@nestjs/throttler'

import { Public } from '@/common/decorators/public.decorator'
import { VrDatabaseHealthIndicator } from '@/modules/health/vr-database.health'

/** Público e fora do rate limit: consultado pelo Docker e por orquestradores */
@ApiTags('health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly vrDatabase: VrDatabaseHealthIndicator
  ) {}

  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Check the health of the API and the VR database' })
  check(): Promise<HealthCheckResult> {
    return this.health.check([() => this.vrDatabase.pingCheck('vr')])
  }
}
