import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, Matches } from 'class-validator'

export class PriceAuditQueryDto {
  @ApiPropertyOptional({
    description:
      'Day to audit (`YYYY-MM-DD`): the ERP movement date of the price changes, or the day the products were registered. Defaults to today in the store time zone',
    example: '2026-12-21'
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsDateString({ strict: true }, { message: 'date must be a valid date' })
  public date?: string
}
