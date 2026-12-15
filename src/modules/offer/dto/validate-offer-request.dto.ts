import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested
} from 'class-validator'

import { trim } from '@/common/transforms/string.transforms'
import { IsProductCode } from '@/common/validators/is-product-code.validator'

export const MAX_OFFER_ITEMS = 500

export const MAX_OFFER_ITEM_CODES = 50

export class OfferItemRequestDto {
  @ApiPropertyOptional({
    description:
      'Description shown in the offer, returned as is to compare with the ERP',
    example: 'Arroz tipo 1 5kg'
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  public description?: string

  @ApiProperty({
    description:
      'Barcodes or internal codes sold at this price (e.g. every flavor), digits only',
    example: ['7891234567895'],
    maxItems: MAX_OFFER_ITEM_CODES
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_OFFER_ITEM_CODES)
  @IsProductCode({ each: true })
  public codes: string[]

  @ApiProperty({
    type: 'integer',
    description: 'Offer price, in cents',
    example: 2490,
    minimum: 0
  })
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  public priceInCents: number
}

export class ValidateOfferRequestDto {
  @ApiProperty({ type: [OfferItemRequestDto], maxItems: MAX_OFFER_ITEMS })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_OFFER_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => OfferItemRequestDto)
  public items: OfferItemRequestDto[]
}
