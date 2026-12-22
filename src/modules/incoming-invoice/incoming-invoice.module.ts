import { Module } from '@nestjs/common'

import { IncomingInvoiceController } from '@/modules/incoming-invoice/incoming-invoice.controller'
import { IncomingInvoiceRepository } from '@/modules/incoming-invoice/incoming-invoice.repository'
import { IncomingInvoiceService } from '@/modules/incoming-invoice/incoming-invoice.service'

@Module({
  controllers: [IncomingInvoiceController],
  providers: [IncomingInvoiceService, IncomingInvoiceRepository]
})
export class IncomingInvoiceModule {}
