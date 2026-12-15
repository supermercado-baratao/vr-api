import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import {
  ApiAuthenticated,
  ApiCommonResponses
} from '@/common/decorators/api-docs.decorator'
import {
  OfferValidationResponseDto,
  ValidateOfferRequestDto
} from '@/modules/offer/dto'
import { OfferService } from '@/modules/offer/offer.service'

@ApiTags('offers')
@ApiAuthenticated()
@ApiCommonResponses()
@Controller('offers')
export class OfferController {
  constructor(private readonly offerService: OfferService) {}

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check the offer prices against the ERP',
    description:
      'Read-only: compares each code with the current sale price, the price scheduled for the next day, the cost and the status in the store. Nothing is saved'
  })
  @ApiOkResponse({
    description: 'The offer has been checked',
    type: OfferValidationResponseDto
  })
  async validate(
    @Body() body: ValidateOfferRequestDto
  ): Promise<OfferValidationResponseDto> {
    const validation = await this.offerService.validate(body.items)
    return new OfferValidationResponseDto(validation)
  }
}
