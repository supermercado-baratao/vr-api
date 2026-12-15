import { Type } from '@nestjs/common'
import { ApiProperty } from '@nestjs/swagger'

/**
 * Base da resposta paginada por cursor. Estenda com uma classe nomeada para que
 * o Swagger gere um schema por recurso:
 * `class ProductPageResponseDto extends CursorPageResponseDto(ProductResponseDto) {}`
 */
export const CursorPageResponseDto = <T>(item: Type<T>) => {
  abstract class CursorPageResponse {
    @ApiProperty({ type: [item], description: 'The items of the page' })
    public data: T[]

    @ApiProperty({
      type: String,
      nullable: true,
      description:
        'Cursor of the next page, to be sent as `cursor`. `null` on the last page',
      example: 'eyJpZCI6MTAyNjN9'
    })
    public nextCursor: string | null
  }
  return CursorPageResponse
}
