import { ApiProperty } from '@nestjs/swagger'

import {
  Product,
  ProductCode,
  ProductMatch,
  ProductMatchType,
  ProductStore
} from '@/modules/product/product.types'

export class ProductCodeResponseDto implements ProductCode {
  @ApiProperty({
    description: 'Barcode (EAN, DUN or scale code)',
    example: '7891234567895'
  })
  public code: string

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Packaging type of the code',
    example: 'UN'
  })
  public unit: string | null

  @ApiProperty({
    description: 'Units sold each time the code is scanned (e.g. 12 for a box)',
    example: 1
  })
  public quantity: number
}

export class ProductStoreResponseDto implements ProductStore {
  @ApiProperty({
    description: 'Whether the product is active in the store',
    example: true
  })
  public active: boolean

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Current sale price, in cents',
    example: 2490
  })
  public priceInCents: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Sale price scheduled for the next day, in cents. Equal to the current price when nothing is scheduled',
    example: 2490
  })
  public nextDayPriceInCents: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Cost with taxes, in cents. `0` usually means the cost was never registered',
    example: 1830
  })
  public costInCents: number | null
}

export class ProductResponseDto {
  @ApiProperty({
    description: 'Product id in the ERP, also used as internal code',
    example: 10263
  })
  public id: number

  @ApiProperty({
    description: 'Full description',
    example: 'ARROZ TIPO 1 5KG'
  })
  public description: string

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Short description (receipt)',
    example: 'ARROZ T1 5KG'
  })
  public shortDescription: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Sale packaging type',
    example: 'UN'
  })
  public unit: string | null

  @ApiProperty({
    type: [ProductCodeResponseDto],
    description: 'Barcodes, from the smallest to the largest packaging'
  })
  public codes: ProductCodeResponseDto[]

  @ApiProperty({
    type: ProductStoreResponseDto,
    nullable: true,
    description: 'Prices and status in the store. `null` when not registered'
  })
  public store: ProductStoreResponseDto | null

  constructor(product: Product) {
    Object.assign<ProductResponseDto, Product>(this, product)
  }
}

export class ProductMatchResponseDto {
  @ApiProperty({
    enum: ProductMatchType,
    enumName: 'ProductMatchType',
    description:
      '`barcode` when the code is one of the product barcodes, `id` when it is the product id'
  })
  public matchedBy: ProductMatchType

  @ApiProperty({
    type: ProductCodeResponseDto,
    nullable: true,
    description:
      'The barcode that matched, with its packaging. `null` when matched by id'
  })
  public matchedCode: ProductCodeResponseDto | null

  @ApiProperty({ type: ProductResponseDto })
  public product: ProductResponseDto

  constructor(match: ProductMatch) {
    this.matchedBy = match.matchedBy
    this.matchedCode = match.matchedCode
    this.product = new ProductResponseDto(match.product)
  }
}
