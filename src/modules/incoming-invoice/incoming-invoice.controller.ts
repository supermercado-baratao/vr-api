import { Controller, Get, Header, Param, Query } from '@nestjs/common'
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags
} from '@nestjs/swagger'

import {
  ApiAuthenticated,
  ApiCommonResponses
} from '@/common/decorators/api-docs.decorator'
import { ErrorResponseDto } from '@/common/dto'
import {
  AccessKeyRequestParamsDto,
  EntryIssuesResponseDto,
  IncomingInvoiceDetailResponseDto,
  PendingInvoicesQueryDto,
  PendingInvoicesResponseDto,
  UnconfirmedInvoicesResponseDto
} from '@/modules/incoming-invoice/dto'
import { IncomingInvoiceService } from '@/modules/incoming-invoice/incoming-invoice.service'

@ApiTags('incoming-invoices')
@ApiAuthenticated()
@ApiCommonResponses()
@Controller('incoming-invoices')
export class IncomingInvoiceController {
  constructor(
    private readonly incomingInvoiceService: IncomingInvoiceService
  ) {}

  @Get('pending')
  @ApiOperation({
    summary: 'List the purchase invoices still pending',
    description:
      'Read-only: NF-e downloaded from SEFAZ by the ERP that were not entered in the ERP and have no conclusive manifestation (only awareness, or nothing), oldest first. Those pending for more than `urgentAfterDays` days are `urgent`'
  })
  @ApiOkResponse({
    description: 'The pending invoices have been listed',
    type: PendingInvoicesResponseDto
  })
  async getPending(
    @Query() query: PendingInvoicesQueryDto
  ): Promise<PendingInvoicesResponseDto> {
    const pending = await this.incomingInvoiceService.getPending(query.since)
    return new PendingInvoicesResponseDto(pending)
  }

  @Get('unconfirmed')
  @ApiOperation({
    summary: 'List the entered invoices still awaiting the confirmation',
    description:
      'Read-only: invoices entered in the ERP with no conclusive manifestation (only awareness, or nothing) whose manifestation deadline has not passed yet, closest deadline first. After the deadline the operation may be presumed confirmed'
  })
  @ApiOkResponse({
    description: 'The unconfirmed invoices have been listed',
    type: UnconfirmedInvoicesResponseDto
  })
  async getUnconfirmed(): Promise<UnconfirmedInvoicesResponseDto> {
    const unconfirmed = await this.incomingInvoiceService.getUnconfirmed()
    return new UnconfirmedInvoicesResponseDto(unconfirmed)
  }

  @Get('entry-issues')
  @ApiOperation({
    summary: 'List the invoices with a problem in their ERP entry',
    description:
      'Read-only: invoices issued since `since` whose entry in the ERP was not finalized or has a total different from the XML, oldest first'
  })
  @ApiOkResponse({
    description: 'The invoices with entry issues have been listed',
    type: EntryIssuesResponseDto
  })
  async getEntryIssues(
    @Query() query: PendingInvoicesQueryDto
  ): Promise<EntryIssuesResponseDto> {
    const issues = await this.incomingInvoiceService.getEntryIssues(query.since)
    return new EntryIssuesResponseDto(issues)
  }

  @Get(':accessKey')
  @ApiOperation({
    summary: 'Get an incoming invoice by access key',
    description:
      'Any invoice downloaded by the ERP, pending or not, with the NF-e read from its XML, its entry in the ERP and its events'
  })
  @ApiNotFoundResponse({
    description: 'The ERP has no invoice with this access key',
    type: ErrorResponseDto
  })
  @ApiOkResponse({
    description: 'The invoice has been retrieved',
    type: IncomingInvoiceDetailResponseDto
  })
  async getByAccessKey(
    @Param() params: AccessKeyRequestParamsDto
  ): Promise<IncomingInvoiceDetailResponseDto> {
    const detail = await this.incomingInvoiceService.getByAccessKey(
      params.accessKey
    )
    return new IncomingInvoiceDetailResponseDto(detail)
  }

  @Get(':accessKey/xml')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @ApiOperation({
    summary: 'Get the XML of an incoming invoice',
    description: 'The XML exactly as the ERP stored it (`nfeProc`)'
  })
  @ApiProduces('application/xml')
  @ApiNotFoundResponse({
    description: 'The ERP has no invoice with this access key',
    type: ErrorResponseDto
  })
  @ApiOkResponse({ description: 'The XML of the invoice', type: String })
  async getXml(@Param() params: AccessKeyRequestParamsDto): Promise<string> {
    return this.incomingInvoiceService.getXml(params.accessKey)
  }
}
