import { CursorPageResponseDto } from '@/common/dto'
import { CursorPage } from '@/common/pagination/cursor'
import { Product } from '@/modules/product/product.types'

import { ProductResponseDto } from './product-response.dto'

export class ProductPageResponseDto extends CursorPageResponseDto(
  ProductResponseDto
) {
  constructor(page: CursorPage<Product>) {
    super()
    this.data = page.data.map((product) => new ProductResponseDto(product))
    this.nextCursor = page.nextCursor
  }
}
