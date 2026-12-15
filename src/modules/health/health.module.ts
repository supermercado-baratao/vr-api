import { Module } from '@nestjs/common'
import { TerminusModule } from '@nestjs/terminus'

import { HealthController } from '@/modules/health/health.controller'
import { VrDatabaseHealthIndicator } from '@/modules/health/vr-database.health'

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
  providers: [VrDatabaseHealthIndicator]
})
export class HealthModule {}
