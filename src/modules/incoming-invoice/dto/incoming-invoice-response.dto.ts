import { ApiProperty } from '@nestjs/swagger'

import {
  Address,
  IncomingInvoiceDetail,
  IncomingInvoiceSummary,
  InvoiceAuthorization,
  InvoiceBilling,
  InvoiceDirection,
  InvoiceDocument,
  InvoiceEntry,
  InvoiceEvent,
  InvoiceInstallment,
  InvoiceItem,
  InvoiceParty,
  InvoicePayment,
  InvoicePurpose,
  InvoiceSupplier,
  InvoiceTotals,
  InvoiceTransport,
  InvoiceVolume,
  ManifestationStatus,
  PendingInvoices
} from '@/modules/incoming-invoice/incoming-invoice.types'

const MANIFESTATION_DESCRIPTION = [
  '`none`: no event sent',
  '`acknowledged`: only the awareness event (210210), which the ERP sends by itself to download the XML. Not conclusive',
  '`confirmed` (210200), `unknown` (210220) and `not_performed` (210240): conclusive',
  '`delivery_failed`, `delivery_failure_cancelled`'
].join('; ')

const CENTS = { type: 'integer' } as const
const NULLABLE_STRING = { type: String, nullable: true } as const

export class InvoiceSupplierResponseDto implements InvoiceSupplier {
  @ApiProperty({ description: 'Supplier id in the ERP', example: 412 })
  public id: number

  @ApiProperty({
    description: 'CNPJ or CPF, digits only',
    example: '16843604000210'
  })
  public document: string

  @ApiProperty({ example: 'VALE BAHIA INDUSTRIA E COMERCIO DE ALIMENTOS' })
  public name: string

  @ApiProperty({ ...NULLABLE_STRING, example: 'VALE BAHIA' })
  public tradeName: string | null
}

export class IncomingInvoiceSummaryResponseDto implements IncomingInvoiceSummary {
  @ApiProperty({ example: '29261216843604000210550010000856171062141043' })
  public accessKey: string

  @ApiProperty({ example: 85617 })
  public number: number

  @ApiProperty({ example: '1' })
  public series: string

  @ApiProperty({
    description: 'Issue date and time, with the issuer time zone (`dhEmi`)',
    example: '2026-12-01T09:35:37-03:00'
  })
  public issuedAt: string

  @ApiProperty({
    ...NULLABLE_STRING,
    description: 'When the ERP downloaded the XML, in the store time zone',
    example: '2026-12-01T10:02:11'
  })
  public receivedAt: string | null

  @ApiProperty({
    description: 'Days since the issue date, by the ERP clock',
    example: 21
  })
  public ageInDays: number

  @ApiProperty({
    description:
      'Still pending more than `urgentAfterDays` days after the issue date: check it urgently'
  })
  public urgent: boolean

  @ApiProperty({
    description: 'Nature of the operation (`natOp`)',
    example: 'VENDA DE MERCADORIA'
  })
  public operation: string

  @ApiProperty({
    enum: InvoiceDirection,
    enumName: 'InvoiceDirection',
    description:
      '`tpNF`, from the issuer point of view: `exit` is a sale to the store'
  })
  public direction: InvoiceDirection

  @ApiProperty({
    enum: InvoicePurpose,
    enumName: 'InvoicePurpose',
    description: '`finNFe`'
  })
  public purpose: InvoicePurpose

  @ApiProperty({ type: InvoiceSupplierResponseDto })
  public supplier: InvoiceSupplierResponseDto

  @ApiProperty({ ...CENTS, example: 124500 })
  public totalInCents: number

  @ApiProperty({
    enum: ManifestationStatus,
    enumName: 'ManifestationStatus',
    description: MANIFESTATION_DESCRIPTION
  })
  public manifestation: ManifestationStatus
}

class PendingInvoicesSummaryResponseDto {
  @ApiProperty({ example: 112 })
  public total: number

  @ApiProperty({ example: 2 })
  public urgent: number

  @ApiProperty({ ...CENTS, example: 107512345 })
  public totalInCents: number
}

export class PendingInvoicesResponseDto implements PendingInvoices {
  @ApiProperty({ example: '2026-01-01' })
  public since: string

  @ApiProperty({ description: 'Today by the ERP clock', example: '2026-12-22' })
  public today: string

  @ApiProperty({ example: 30 })
  public urgentAfterDays: number

  @ApiProperty({ type: PendingInvoicesSummaryResponseDto })
  public summary: PendingInvoicesSummaryResponseDto

  @ApiProperty({
    type: IncomingInvoiceSummaryResponseDto,
    isArray: true,
    description: 'From the oldest issue date to the newest'
  })
  public invoices: IncomingInvoiceSummaryResponseDto[]

  constructor(pending: PendingInvoices) {
    this.since = pending.since
    this.today = pending.today
    this.urgentAfterDays = pending.urgentAfterDays
    this.summary = pending.summary
    this.invoices = pending.invoices
  }
}

class AddressResponseDto implements Address {
  @ApiProperty(NULLABLE_STRING) public street: string | null
  @ApiProperty(NULLABLE_STRING) public number: string | null
  @ApiProperty(NULLABLE_STRING) public complement: string | null
  @ApiProperty(NULLABLE_STRING) public district: string | null
  @ApiProperty(NULLABLE_STRING) public city: string | null
  @ApiProperty({ ...NULLABLE_STRING, description: 'IBGE city code' })
  public cityCode: string | null
  @ApiProperty(NULLABLE_STRING) public state: string | null
  @ApiProperty(NULLABLE_STRING) public zipCode: string | null
  @ApiProperty(NULLABLE_STRING) public phone: string | null
}

class InvoicePartyResponseDto implements InvoiceParty {
  @ApiProperty({ ...NULLABLE_STRING, description: 'CNPJ or CPF, digits only' })
  public document: string | null
  @ApiProperty() public name: string
  @ApiProperty(NULLABLE_STRING) public tradeName: string | null
  @ApiProperty(NULLABLE_STRING) public stateRegistration: string | null
  @ApiProperty({
    ...NULLABLE_STRING,
    description: 'IE of the tax substitute (`IEST`)'
  })
  public stateRegistrationSt: string | null
  @ApiProperty({ type: AddressResponseDto, nullable: true })
  public address: AddressResponseDto | null
  @ApiProperty(NULLABLE_STRING) public email: string | null
}

class InvoiceItemResponseDto implements InvoiceItem {
  @ApiProperty({ description: '`nItem`', example: 1 }) public number: number
  @ApiProperty({ description: 'Product code at the supplier (`cProd`)' })
  public code: string
  @ApiProperty({
    ...NULLABLE_STRING,
    description: 'GTIN; `null` for `SEM GTIN`'
  })
  public ean: string | null
  @ApiProperty() public description: string
  @ApiProperty(NULLABLE_STRING) public ncm: string | null
  @ApiProperty(NULLABLE_STRING) public cest: string | null
  @ApiProperty() public cfop: string
  @ApiProperty() public unit: string
  @ApiProperty() public quantity: number
  @ApiProperty({ description: '`vUnCom`, with the XML decimals' })
  public unitPrice: number
  @ApiProperty(CENTS) public totalInCents: number
  @ApiProperty(CENTS) public discountInCents: number
  @ApiProperty(CENTS) public freightInCents: number
  @ApiProperty(CENTS) public insuranceInCents: number
  @ApiProperty(CENTS) public otherInCents: number
  @ApiProperty({
    ...NULLABLE_STRING,
    description: '`orig` + `CST` (or `CSOSN` in Simples Nacional)',
    example: '000'
  })
  public taxCode: string | null
  @ApiProperty(CENTS) public icmsBaseInCents: number
  @ApiProperty() public icmsRate: number
  @ApiProperty(CENTS) public icmsInCents: number
  @ApiProperty(CENTS) public icmsStBaseInCents: number
  @ApiProperty(CENTS) public icmsStInCents: number
  @ApiProperty() public ipiRate: number
  @ApiProperty(CENTS) public ipiInCents: number
  @ApiProperty(NULLABLE_STRING) public additionalInfo: string | null
}

class InvoiceTotalsResponseDto implements InvoiceTotals {
  @ApiProperty(CENTS) public icmsBaseInCents: number
  @ApiProperty(CENTS) public icmsInCents: number
  @ApiProperty(CENTS) public icmsStBaseInCents: number
  @ApiProperty(CENTS) public icmsStInCents: number
  @ApiProperty(CENTS) public fcpInCents: number
  @ApiProperty(CENTS) public fcpStInCents: number
  @ApiProperty(CENTS) public productsInCents: number
  @ApiProperty(CENTS) public freightInCents: number
  @ApiProperty(CENTS) public insuranceInCents: number
  @ApiProperty(CENTS) public discountInCents: number
  @ApiProperty(CENTS) public otherInCents: number
  @ApiProperty(CENTS) public ipiInCents: number
  @ApiProperty(CENTS) public pisInCents: number
  @ApiProperty(CENTS) public cofinsInCents: number
  @ApiProperty({ ...CENTS, description: '`vTotTrib`' })
  public approximateTaxesInCents: number
  @ApiProperty({ ...CENTS, description: '`vNF`' }) public totalInCents: number
}

class InvoiceCarrierResponseDto {
  @ApiProperty(NULLABLE_STRING) public document: string | null
  @ApiProperty(NULLABLE_STRING) public name: string | null
  @ApiProperty(NULLABLE_STRING) public stateRegistration: string | null
  @ApiProperty(NULLABLE_STRING) public address: string | null
  @ApiProperty(NULLABLE_STRING) public city: string | null
  @ApiProperty(NULLABLE_STRING) public state: string | null
}

class InvoiceVehicleResponseDto {
  @ApiProperty() public plate: string
  @ApiProperty(NULLABLE_STRING) public state: string | null
  @ApiProperty(NULLABLE_STRING) public rntc: string | null
}

class InvoiceVolumeResponseDto implements InvoiceVolume {
  @ApiProperty({ type: Number, nullable: true }) public quantity: number | null
  @ApiProperty(NULLABLE_STRING) public species: string | null
  @ApiProperty(NULLABLE_STRING) public brand: string | null
  @ApiProperty(NULLABLE_STRING) public numbering: string | null
  @ApiProperty({ type: Number, nullable: true }) public netWeight: number | null
  @ApiProperty({ type: Number, nullable: true })
  public grossWeight: number | null
}

class InvoiceTransportResponseDto implements InvoiceTransport {
  @ApiProperty({
    description:
      '`modFrete`: 0 issuer, 1 recipient, 2 third party, 3/4 own, 9 none',
    example: '0'
  })
  public freightMode: string
  @ApiProperty({ type: InvoiceCarrierResponseDto, nullable: true })
  public carrier: InvoiceCarrierResponseDto | null
  @ApiProperty({ type: InvoiceVehicleResponseDto, nullable: true })
  public vehicle: InvoiceVehicleResponseDto | null
  @ApiProperty({ type: InvoiceVolumeResponseDto, isArray: true })
  public volumes: InvoiceVolumeResponseDto[]
}

class InvoiceFatResponseDto {
  @ApiProperty(NULLABLE_STRING) public number: string | null
  @ApiProperty(CENTS) public originalInCents: number
  @ApiProperty(CENTS) public discountInCents: number
  @ApiProperty(CENTS) public netInCents: number
}

class InvoiceInstallmentResponseDto implements InvoiceInstallment {
  @ApiProperty(NULLABLE_STRING) public number: string | null
  @ApiProperty({ ...NULLABLE_STRING, example: '2027-01-15' })
  public dueDate: string | null
  @ApiProperty(CENTS) public amountInCents: number
}

class InvoiceBillingResponseDto implements InvoiceBilling {
  @ApiProperty({ type: InvoiceFatResponseDto, nullable: true })
  public invoice: InvoiceFatResponseDto | null
  @ApiProperty({ type: InvoiceInstallmentResponseDto, isArray: true })
  public installments: InvoiceInstallmentResponseDto[]
}

class InvoicePaymentResponseDto implements InvoicePayment {
  @ApiProperty({
    description: '`tPag` (01 cash, 15 bank slip, 90 none, ...)',
    example: '15'
  })
  public method: string
  @ApiProperty(CENTS) public amountInCents: number
}

class InvoiceAuthorizationResponseDto implements InvoiceAuthorization {
  @ApiProperty(NULLABLE_STRING) public protocol: string | null
  @ApiProperty(NULLABLE_STRING) public authorizedAt: string | null
  @ApiProperty({ ...NULLABLE_STRING, example: '100' })
  public statusCode: string | null
  @ApiProperty(NULLABLE_STRING) public reason: string | null
}

class InvoiceAdditionalInfoResponseDto {
  @ApiProperty({ ...NULLABLE_STRING, description: '`infCpl`' })
  public taxpayer: string | null
  @ApiProperty({ ...NULLABLE_STRING, description: '`infAdFisco`' })
  public fiscal: string | null
}

class InvoiceDocumentResponseDto implements InvoiceDocument {
  @ApiProperty() public accessKey: string
  @ApiProperty({ example: '55' }) public model: string
  @ApiProperty() public series: string
  @ApiProperty() public number: number
  @ApiProperty() public issuedAt: string
  @ApiProperty(NULLABLE_STRING) public departureAt: string | null
  @ApiProperty() public operation: string
  @ApiProperty({ enum: InvoiceDirection, enumName: 'InvoiceDirection' })
  public direction: InvoiceDirection
  @ApiProperty({ enum: InvoicePurpose, enumName: 'InvoicePurpose' })
  public purpose: InvoicePurpose
  @ApiProperty({ description: '`tpAmb = 1`' }) public production: boolean
  @ApiProperty({ type: InvoicePartyResponseDto })
  public issuer: InvoicePartyResponseDto
  @ApiProperty({ type: InvoicePartyResponseDto, nullable: true })
  public recipient: InvoicePartyResponseDto | null
  @ApiProperty({ type: InvoiceItemResponseDto, isArray: true })
  public items: InvoiceItemResponseDto[]
  @ApiProperty({ type: InvoiceTotalsResponseDto })
  public totals: InvoiceTotalsResponseDto
  @ApiProperty({ type: InvoiceTransportResponseDto })
  public transport: InvoiceTransportResponseDto
  @ApiProperty({ type: InvoiceBillingResponseDto })
  public billing: InvoiceBillingResponseDto
  @ApiProperty({ type: InvoicePaymentResponseDto, isArray: true })
  public payments: InvoicePaymentResponseDto[]
  @ApiProperty({ type: InvoiceAuthorizationResponseDto, nullable: true })
  public authorization: InvoiceAuthorizationResponseDto | null
  @ApiProperty({ type: String, isArray: true, description: '`NFref/refNFe`' })
  public referencedKeys: string[]
  @ApiProperty({ type: InvoiceAdditionalInfoResponseDto })
  public additionalInfo: InvoiceAdditionalInfoResponseDto
}

class InvoiceEntryResponseDto implements InvoiceEntry {
  @ApiProperty({ description: 'Entry id in the ERP (`notaentrada`)' })
  public id: number
  @ApiProperty({ example: '2026-12-02' }) public entryDate: string
  @ApiProperty() public finalized: boolean
}

class InvoiceEventResponseDto implements InvoiceEvent {
  @ApiProperty({ description: 'SEFAZ event code', example: 210210 })
  public code: number
  @ApiProperty({ example: 'CIÊNCIA DA EMISSÃO' }) public description: string
  @ApiProperty(NULLABLE_STRING) public protocol: string | null
  @ApiProperty({ ...NULLABLE_STRING, description: 'In the store time zone' })
  public occurredAt: string | null
}

export class IncomingInvoiceDetailResponseDto
  extends IncomingInvoiceSummaryResponseDto
  implements IncomingInvoiceDetail
{
  @ApiProperty({
    type: InvoiceEntryResponseDto,
    nullable: true,
    description:
      'The entry of the invoice in the ERP; `null` when not entered yet'
  })
  public entry: InvoiceEntryResponseDto | null

  @ApiProperty({
    description: 'Not entered and without a conclusive manifestation'
  })
  public pending: boolean

  @ApiProperty({ type: InvoiceEventResponseDto, isArray: true })
  public events: InvoiceEventResponseDto[]

  @ApiProperty({
    type: InvoiceDocumentResponseDto,
    description: 'The NF-e read from the XML'
  })
  public document: InvoiceDocumentResponseDto

  constructor(detail: IncomingInvoiceDetail) {
    super()
    Object.assign(this, detail)
  }
}
