import { Controller, Get, Query } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import {
  ApiAuthenticated,
  ApiCommonResponses
} from '@/common/decorators/api-docs.decorator'
import {
  NewProductsResponseDto,
  PriceAuditQueryDto,
  PriceAuditResponseDto
} from '@/modules/price-audit/dto'
import { PriceAuditService } from '@/modules/price-audit/price-audit.service'

@ApiTags('price-audit')
@ApiAuthenticated()
@ApiCommonResponses()
@Controller('price-audit')
export class PriceAuditController {
  constructor(private readonly priceAuditService: PriceAuditService) {}

  @Get()
  @ApiOperation({
    summary: 'Audit the price changes of a day',
    description:
      'Read-only: flags the price changes of the day (and the prices scheduled for the next day) whose variation suggests a typo. The cost is shown, but never makes a change critical'
  })
  @ApiOkResponse({
    description: 'The price changes have been audited',
    type: PriceAuditResponseDto
  })
  async audit(
    @Query() query: PriceAuditQueryDto
  ): Promise<PriceAuditResponseDto> {
    const audit = await this.priceAuditService.audit(query.date)
    return new PriceAuditResponseDto(audit)
  }

  @Get('new-products')
  @ApiOperation({
    summary: 'Audit the products registered on a day',
    description:
      'Read-only: lists the products registered on the day that are in the store, and flags the ones whose price now suggests a typo (or no price at all). The cost is shown, but never makes a product critical'
  })
  @ApiOkResponse({
    description: 'The new products have been audited',
    type: NewProductsResponseDto
  })
  async auditNewProducts(
    @Query() query: PriceAuditQueryDto
  ): Promise<NewProductsResponseDto> {
    const audit = await this.priceAuditService.auditNewProducts(query.date)
    return new NewProductsResponseDto(audit)
  }
}
