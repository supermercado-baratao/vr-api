import { Module } from '@nestjs/common'

import { ProductController } from '@/modules/product/product.controller'
import { ProductRepository } from '@/modules/product/product.repository'
import { ProductService } from '@/modules/product/product.service'

@Module({
  controllers: [ProductController],
  providers: [ProductService, ProductRepository],
  // O repository é privado: outros módulos usam só o service
  exports: [ProductService]
})
export class ProductModule {}
