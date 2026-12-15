import { Injectable } from '@nestjs/common'

import { CursorPage } from '@/common/pagination/cursor'
import { ProductNotFoundException } from '@/modules/product/product.exception'
import { ProductRepository } from '@/modules/product/product.repository'
import {
  Product,
  ProductMatch,
  ProductSearch
} from '@/modules/product/product.types'

/**
 * Consultas de produtos e API pública do ProductModule. `getByCode` lança
 * `ProductNotFoundException`; `find*` retorna uma página ou um mapa,
 * possivelmente vazios, e nunca lança.
 */
@Injectable()
export class ProductService {
  constructor(private readonly productRepository: ProductRepository) {}

  /** Código de barras ou, na falta dele, código interno (`produto.id`) */
  async getByCode(code: string): Promise<ProductMatch> {
    const match = (await this.productRepository.findManyByCodes([code])).get(
      code
    )
    if (!match) {
      throw new ProductNotFoundException()
    }
    return match
  }

  /** Mapa código -> produto; os códigos sem produto ficam fora */
  async findManyByCodes(codes: string[]): Promise<Map<string, ProductMatch>> {
    return this.productRepository.findManyByCodes(codes)
  }

  async findPage(search: ProductSearch): Promise<CursorPage<Product>> {
    return this.productRepository.findPage(search)
  }
}
