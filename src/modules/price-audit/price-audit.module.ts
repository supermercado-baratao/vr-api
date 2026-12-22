import { Module } from '@nestjs/common'

import { PriceAuditController } from '@/modules/price-audit/price-audit.controller'
import { PriceAuditRepository } from '@/modules/price-audit/price-audit.repository'
import { PriceAuditService } from '@/modules/price-audit/price-audit.service'

@Module({
  controllers: [PriceAuditController],
  providers: [PriceAuditService, PriceAuditRepository]
})
export class PriceAuditModule {}
