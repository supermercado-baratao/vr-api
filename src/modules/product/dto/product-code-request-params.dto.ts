import { ApiProperty } from '@nestjs/swagger'

import { IsProductCode } from '@/common/validators/is-product-code.validator'

export class ProductCodeRequestParamsDto {
  @ApiProperty({
    description: 'Barcode or internal code (product id), digits only',
    example: '7891234567895'
  })
  @IsProductCode()
  public code: string
}
