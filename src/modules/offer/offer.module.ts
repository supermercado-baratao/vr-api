import { Module } from '@nestjs/common'

import { OfferController } from '@/modules/offer/offer.controller'
import { OfferService } from '@/modules/offer/offer.service'
import { ProductModule } from '@/modules/product/product.module'

@Module({
  imports: [ProductModule],
  controllers: [OfferController],
  providers: [OfferService]
})
export class OfferModule {}
