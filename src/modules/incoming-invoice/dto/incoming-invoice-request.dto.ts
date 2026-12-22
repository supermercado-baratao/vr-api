import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, Matches } from 'class-validator'

import { INCOMING_INVOICE_RULES } from '@/modules/incoming-invoice/incoming-invoice.types'

export class PendingInvoicesQueryDto {
  @ApiPropertyOptional({
    description: `Only invoices issued on or after this day (\`YYYY-MM-DD\`). Defaults to ${INCOMING_INVOICE_RULES.DEFAULT_SINCE}, when the store moved to this ERP`,
    example: INCOMING_INVOICE_RULES.DEFAULT_SINCE
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'since must be YYYY-MM-DD' })
  @IsDateString({ strict: true }, { message: 'since must be a valid date' })
  public since?: string
}

export class AccessKeyRequestParamsDto {
  @ApiProperty({
    description: 'NF-e access key, 44 digits',
    example: '29261216843604000210550010000856171062141043'
  })
  @Matches(/^\d{44}$/, { message: 'accessKey must have 44 digits' })
  public accessKey: string
}
