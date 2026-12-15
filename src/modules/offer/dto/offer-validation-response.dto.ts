import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

import {
  OfferCodeResult,
  OfferCodeSuggestion,
  OfferItemResult,
  OfferStatus,
  OfferValidation
} from '@/modules/offer/offer.types'
import {
  ProductMatchResponseDto,
  ProductResponseDto
} from '@/modules/product/dto'

const STATUS_DESCRIPTION = [
  '`not_found`: no product has the code',
  '`not_in_store`: the product is not registered in the store',
  '`inactive`: the product is inactive in the store',
  '`price_mismatch`: the current price differs from the offer',
  '`next_day_price_differs`: right today, but the price scheduled for tomorrow differs',
  '`below_cost`: right price, but below the cost with taxes',
  '`ok`'
].join('; ')

export class OfferCodeSuggestionResponseDto {
  @ApiProperty({
    description: 'Registered barcode one digit away from the code',
    example: '7891234567895'
  })
  public code: string

  @ApiProperty({ type: ProductResponseDto })
  public product: ProductResponseDto

  constructor(suggestion: OfferCodeSuggestion) {
    this.code = suggestion.code
    this.product = new ProductResponseDto(suggestion.product)
  }
}

export class OfferCodeResultResponseDto {
  @ApiProperty({ example: '7891234567895' })
  public code: string

  @ApiProperty({
    enum: OfferStatus,
    enumName: 'OfferStatus',
    description: STATUS_DESCRIPTION
  })
  public status: OfferStatus

  @ApiProperty({
    description:
      'Whether the GTIN check digit is right. Codes that are not GTINs (internal, scale) are always valid',
    example: true
  })
  public checkDigitValid: boolean

  @ApiProperty({
    type: ProductMatchResponseDto,
    nullable: true,
    description: 'The product found. `null` when `not_found`'
  })
  public match: ProductMatchResponseDto | null

  @ApiProperty({
    type: [OfferCodeSuggestionResponseDto],
    description:
      'Registered barcodes one digit away, only for codes not found with a wrong check digit'
  })
  public suggestions: OfferCodeSuggestionResponseDto[]

  constructor(result: OfferCodeResult) {
    this.code = result.code
    this.status = result.status
    this.checkDigitValid = result.checkDigitValid
    this.match = result.match ? new ProductMatchResponseDto(result.match) : null
    this.suggestions = result.suggestions.map(
      (suggestion) => new OfferCodeSuggestionResponseDto(suggestion)
    )
  }
}

export class OfferItemResultResponseDto {
  @ApiPropertyOptional({ example: 'Arroz tipo 1 5kg' })
  public description?: string

  @ApiProperty({ example: ['7891234567895'] })
  public codes: string[]

  @ApiProperty({ type: 'integer', example: 2490 })
  public priceInCents: number

  @ApiProperty({
    enum: OfferStatus,
    enumName: 'OfferStatus',
    description: 'The worst status among the codes of the item'
  })
  public status: OfferStatus

  @ApiProperty({
    type: [OfferCodeResultResponseDto],
    description: 'One result per code, in the order sent'
  })
  public results: OfferCodeResultResponseDto[]

  constructor(item: OfferItemResult) {
    this.description = item.description
    this.codes = item.codes
    this.priceInCents = item.priceInCents
    this.status = item.status
    this.results = item.results.map(
      (result) => new OfferCodeResultResponseDto(result)
    )
  }
}

export class OfferValidationResponseDto {
  @ApiProperty({
    description: 'Number of items per status',
    example: Object.fromEntries(
      Object.values(OfferStatus).map((status) => [status, 0])
    )
  })
  public summary: Record<OfferStatus, number>

  @ApiProperty({
    type: [OfferItemResultResponseDto],
    description: 'One result per item, in the order sent'
  })
  public items: OfferItemResultResponseDto[]

  constructor(validation: OfferValidation) {
    this.summary = validation.summary
    this.items = validation.items.map(
      (item) => new OfferItemResultResponseDto(item)
    )
  }
}
