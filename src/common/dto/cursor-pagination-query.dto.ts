import { ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, Max, Min, ValidateBy } from 'class-validator'

import { decodeCursor } from '@/common/pagination/cursor'

export const DEFAULT_PAGE_LIMIT = 20

export const MAX_PAGE_LIMIT = 100

const IsCursor = () =>
  ValidateBy({
    name: 'isCursor',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && decodeCursor(value) !== null,
      defaultMessage: () => 'cursor must be a valid cursor'
    }
  })

/** Query genérica de paginação por cursor (keyset) */
export class CursorPaginationQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    description: 'Maximum number of items per page',
    minimum: 1,
    maximum: MAX_PAGE_LIMIT,
    default: DEFAULT_PAGE_LIMIT
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_LIMIT)
  public limit: number = DEFAULT_PAGE_LIMIT

  @ApiPropertyOptional({
    description:
      'Opaque cursor returned as `nextCursor` by the previous page. Omit it to get the first page',
    example: 'eyJpZCI6MTAyNjN9'
  })
  @IsOptional()
  @IsCursor()
  public cursor?: string
}
