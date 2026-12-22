import { Controller, Get, Query } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import {
  ApiAuthenticated,
  ApiCommonResponses
} from '@/common/decorators/api-docs.decorator'
import {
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
}
