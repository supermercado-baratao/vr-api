import { ApiProperty } from '@nestjs/swagger'

export class ErrorResponseDto {
  @ApiProperty({ description: 'The HTTP status code', example: 404 })
  public statusCode: number

  @ApiProperty({
    description: 'A message or the list of validation errors',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Product not found'
  })
  public message: string | string[]

  @ApiProperty({ description: 'The HTTP error name', example: 'Not Found' })
  public error: string
}
