import { ApiProperty } from '@nestjs/swagger'

import {
  NewProduct,
  NewProductsAudit,
  PRICE_AUDIT_THRESHOLDS,
  PriceAudit,
  PriceAuditCurrentPrice,
  PriceAuditProduct,
  PriceAuditReason,
  PriceAuditStatus,
  PriceAuditUser,
  PriceChange,
  ScheduledPrice
} from '@/modules/price-audit/price-audit.types'

const {
  NEAR_ZERO_PRICE_IN_CENTS,
  SHARP_DROP_PERCENT,
  SHARP_RAISE_PERCENT,
  DROP_PERCENT,
  RAISE_PERCENT
} = PRICE_AUDIT_THRESHOLDS

const STATUS_DESCRIPTION = [
  '`critical`: almost certainly a typo (any of `near_zero_price`, `sharp_drop`, `sharp_raise`)',
  '`warning`: unusual, but may be right (`drop`, `raise`, `below_cost`)',
  '`ok`'
].join('; ')

const REASONS_DESCRIPTION = [
  `\`near_zero_price\`: new price below ${NEAR_ZERO_PRICE_IN_CENTS} cents`,
  `\`sharp_drop\`: ${SHARP_DROP_PERCENT}% or less`,
  `\`sharp_raise\`: +${SHARP_RAISE_PERCENT}% or more`,
  `\`drop\`: ${DROP_PERCENT}% or less`,
  `\`raise\`: +${RAISE_PERCENT}% or more`,
  '`below_cost`: below the cost with taxes. Only a warning, since the ERP cost is often wrong'
].join('; ')

export class PriceAuditUserResponseDto implements PriceAuditUser {
  @ApiProperty({ description: 'ERP user id', example: 3 })
  public id: number

  @ApiProperty({ example: 'CARLOS' })
  public login: string

  @ApiProperty({ example: 'CARLOS LIMA' })
  public name: string
}

export class PriceAuditProductResponseDto implements PriceAuditProduct {
  @ApiProperty({
    description: 'Product id in the ERP, also used as internal code',
    example: 845
  })
  public id: number

  @ApiProperty({ example: 'CAFE LOSANGO 250G ALMOFADA TORRADO MOIDO' })
  public description: string

  @ApiProperty({ type: String, nullable: true, example: 'UN' })
  public unit: string | null
}

export class PriceAuditCurrentPriceResponseDto implements PriceAuditCurrentPrice {
  @ApiProperty({ type: 'integer', example: 898 })
  public priceInCents: number

  @ApiProperty({ type: 'integer', nullable: true, example: 898 })
  public nextDayPriceInCents: number | null

  @ApiProperty({ type: 'integer', example: 800 })
  public costInCents: number
}

class PriceAssessmentResponseDto {
  @ApiProperty({
    enum: PriceAuditStatus,
    enumName: 'PriceAuditStatus',
    description: STATUS_DESCRIPTION
  })
  public status: PriceAuditStatus

  @ApiProperty({
    enum: PriceAuditReason,
    enumName: 'PriceAuditReason',
    isArray: true,
    description: REASONS_DESCRIPTION
  })
  public reasons: PriceAuditReason[]

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Change from the previous to the new price, in percent with one decimal. `null` without a previous price',
    example: -99.7
  })
  public variationPercent: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Margin over the new price, `(price - cost) / price`, in percent with one decimal. `null` without a cost or a price',
    example: 10.9
  })
  public marginPercent: number | null
}

export class PriceChangeResponseDto
  extends PriceAssessmentResponseDto
  implements PriceChange
{
  @ApiProperty({ description: 'ERP price log id', example: 46569 })
  public id: number

  @ApiProperty({
    description: 'When the price was changed, in the store time zone',
    example: '2026-12-21T10:38:05'
  })
  public changedAt: string

  @ApiProperty({
    description:
      '`true` takes effect at once; `false` is the price scheduled for the next day',
    example: true
  })
  public immediate: boolean

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Where in the ERP the price was changed',
    example: 'ADMINISTRACAO PRECO'
  })
  public origin: string | null

  @ApiProperty({ type: PriceAuditUserResponseDto })
  public user: PriceAuditUserResponseDto

  @ApiProperty({ type: PriceAuditProductResponseDto })
  public product: PriceAuditProductResponseDto

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: '`null` when there was no price (new product)',
    example: 975
  })
  public previousPriceInCents: number | null

  @ApiProperty({ type: 'integer', example: 3 })
  public priceInCents: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Cost with taxes at the time of the change. `null` when not registered',
    example: 800
  })
  public costInCents: number | null

  @ApiProperty({
    type: PriceAuditCurrentPriceResponseDto,
    nullable: true,
    description:
      'Prices now, to tell whether the change was already fixed. `null` when the product left the store'
  })
  public current: PriceAuditCurrentPriceResponseDto | null
}

export class ScheduledPriceResponseDto
  extends PriceAssessmentResponseDto
  implements ScheduledPrice
{
  @ApiProperty({ type: PriceAuditProductResponseDto })
  public product: PriceAuditProductResponseDto

  @ApiProperty({ type: 'integer', example: 898 })
  public priceInCents: number

  @ApiProperty({ type: 'integer', example: 30 })
  public nextDayPriceInCents: number

  @ApiProperty({ type: 'integer', nullable: true, example: 800 })
  public costInCents: number | null
}

export class NewProductResponseDto
  extends PriceAssessmentResponseDto
  implements NewProduct
{
  @ApiProperty({ type: PriceAuditProductResponseDto })
  public product: PriceAuditProductResponseDto

  @ApiProperty({
    description: 'When the product was registered, in the store time zone',
    example: '2026-12-21T09:12:40'
  })
  public registeredAt: string

  @ApiProperty({
    type: PriceAuditUserResponseDto,
    nullable: true,
    description:
      'Who gave the product its first price in the store, on the day it was registered. `null` when the ERP did not log it'
  })
  public registeredBy: PriceAuditUserResponseDto | null

  @ApiProperty({
    description: 'Whether the product is active in the store',
    example: true
  })
  public active: boolean

  @ApiProperty({
    type: 'integer',
    description:
      'Sale price now, in cents. `0` is a product registered without a price',
    example: 2490
  })
  public priceInCents: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Sale price scheduled for the next day, in cents',
    example: 2490
  })
  public nextDayPriceInCents: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Cost with taxes now, in cents. `null` when not registered',
    example: 1830
  })
  public costInCents: number | null
}

export class NewProductsResponseDto implements NewProductsAudit {
  @ApiProperty({
    description: 'Day the products were registered',
    example: '2026-12-21'
  })
  public date: string

  @ApiProperty({
    description: 'Number of products registered on the day per status',
    example: { critical: 1, warning: 0, ok: 4 }
  })
  public summary: Record<PriceAuditStatus, number>

  @ApiProperty({
    type: [NewProductResponseDto],
    description:
      'Products registered on the day that are in the store, from the most to the least severe and, within each status, from the latest'
  })
  public products: NewProductResponseDto[]

  constructor(audit: NewProductsAudit) {
    this.date = audit.date
    this.summary = audit.summary
    this.products = audit.products
  }
}

export class PriceAuditResponseDto implements PriceAudit {
  @ApiProperty({
    description: 'Audited day (ERP movement date)',
    example: '2026-12-21'
  })
  public date: string

  @ApiProperty({
    description: 'Number of changes of the day per status',
    example: { critical: 1, warning: 3, ok: 27 }
  })
  public summary: Record<PriceAuditStatus, number>

  @ApiProperty({
    type: [PriceChangeResponseDto],
    description:
      'Price changes of the day, from the most to the least severe and, within each status, from the latest'
  })
  public changes: PriceChangeResponseDto[]

  @ApiProperty({
    type: [ScheduledPriceResponseDto],
    description:
      'Active products whose price for the next day differs from the current one, now (not tied to `date`), from the most severe'
  })
  public scheduled: ScheduledPriceResponseDto[]

  constructor(audit: PriceAudit) {
    this.date = audit.date
    this.summary = audit.summary
    this.changes = audit.changes
    this.scheduled = audit.scheduled
  }
}
