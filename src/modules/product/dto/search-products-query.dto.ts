import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsOptional, IsString, MaxLength } from 'class-validator'

import { CursorPaginationQueryDto } from '@/common/dto'
import { trim } from '@/common/transforms/string.transforms'

export class SearchProductsQueryDto extends CursorPaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Words that must all appear in the description, in any order (case-insensitive)',
    example: 'arroz 5kg'
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  public search?: string
}
