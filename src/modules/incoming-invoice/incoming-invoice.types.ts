/**
 * Situação da manifestação do destinatário, como o VR guarda em
 * `situacaomanifestacaonfe` (o `id` é a posição no enum)
 */
export enum ManifestationStatus {
  /** Nenhum evento enviado */
  None = 'none',
  /** Confirmação da operação (210200): conclusivo */
  Confirmed = 'confirmed',
  /**
   * Ciência da operação (210210): não é conclusivo. O VR Gerenciador XML a
   * envia sozinho para baixar o XML completo
   */
  Acknowledged = 'acknowledged',
  /** Desconhecimento da operação (210220): conclusivo */
  Unknown = 'unknown',
  /** Operação não realizada (210240): conclusivo */
  NotPerformed = 'not_performed',
  DeliveryFailed = 'delivery_failed',
  DeliveryFailureCancelled = 'delivery_failure_cancelled'
}

/** `situacaomanifestacaonfe.id` → status, na ordem do VR */
export const MANIFESTATION_BY_ERP_ID: ManifestationStatus[] =
  Object.values(ManifestationStatus)

/**
 * Situações em que a nota ainda espera um manifesto conclusivo. A confirmação
 * fica de fora: ela já é um manifesto, mesmo sem o lançamento no VR
 */
export const PENDING_MANIFESTATIONS: ManifestationStatus[] = [
  ManifestationStatus.None,
  ManifestationStatus.Acknowledged
]

/** `tpNF`: entrada (0) ou saída (1) para quem emitiu */
export enum InvoiceDirection {
  Entry = 'entry',
  Exit = 'exit'
}

/** `finNFe`: 1 normal, 2 complementar, 3 de ajuste, 4 devolução */
export enum InvoicePurpose {
  Normal = 'normal',
  Complementary = 'complementary',
  Adjustment = 'adjustment',
  Return = 'return'
}

export const INVOICE_DIRECTION_BY_CODE: Record<string, InvoiceDirection> = {
  '0': InvoiceDirection.Entry,
  '1': InvoiceDirection.Exit
}

export const INVOICE_PURPOSE_BY_CODE: Record<string, InvoicePurpose> = {
  '1': InvoicePurpose.Normal,
  '2': InvoicePurpose.Complementary,
  '3': InvoicePurpose.Adjustment,
  '4': InvoicePurpose.Return
}

export const INCOMING_INVOICE_RULES = {
  /**
   * Notas emitidas há mais dias que isso, ainda sem lançamento nem manifesto
   * conclusivo, precisam ser averiguadas com urgência
   */
  URGENT_AFTER_DAYS: 30,
  /**
   * Notas emitidas antes disso são ignoradas por padrão: as anteriores à
   * migração do Sambanet para o VR foram lançadas no sistema antigo
   */
  DEFAULT_SINCE: '2026-01-01',
  /**
   * Prazo do manifesto conclusivo (confirmação, desconhecimento ou operação
   * não realizada), contado da autorização da NF-e. Era 180 dias e passou a
   * 90 em 01/06/2026 (Ajuste SINIEF 14/2026, NT 2020.001 v1.60). Depois dele
   * a operação pode ser presumida confirmada
   */
  MANIFESTATION_DEADLINE_DAYS: 90,
  /**
   * Diferença entre o custo unitário da nota e o custo do VR a partir da qual
   * o item é apontado. Só referência: o custo do VR nem sempre está certo
   */
  ITEM_COST_TOLERANCE_PERCENT: 25
} as const

export type Address = {
  street: string | null
  number: string | null
  complement: string | null
  district: string | null
  city: string | null
  /** Código IBGE do município */
  cityCode: string | null
  state: string | null
  zipCode: string | null
  phone: string | null
}

export type InvoiceParty = {
  /** CNPJ (14 dígitos) ou CPF (11), só dígitos; `null` para estrangeiros */
  document: string | null
  name: string
  tradeName: string | null
  stateRegistration: string | null
  /** IE do substituto tributário (`IEST`), só do emitente */
  stateRegistrationSt: string | null
  address: Address | null
  email: string | null
}

export type InvoiceItem = {
  /** `nItem`, a partir de 1 */
  number: number
  /** Código do produto no fornecedor (`cProd`) */
  code: string
  /** GTIN; `null` quando a nota traz `SEM GTIN` */
  ean: string | null
  /** GTIN da unidade tributável (`cEANTrib`), muitas vezes o da caixa */
  taxableEan: string | null
  description: string
  ncm: string | null
  cest: string | null
  cfop: string
  unit: string
  quantity: number
  unitPrice: number
  totalInCents: number
  discountInCents: number
  freightInCents: number
  insuranceInCents: number
  otherInCents: number
  /** `orig` + `CST`, ou `orig` + `CSOSN` no Simples Nacional (ex.: `000`, `0102`) */
  taxCode: string | null
  icmsBaseInCents: number
  icmsRate: number
  icmsInCents: number
  icmsStBaseInCents: number
  icmsStInCents: number
  ipiRate: number
  ipiInCents: number
  additionalInfo: string | null
}

export type InvoiceTotals = {
  icmsBaseInCents: number
  icmsInCents: number
  icmsStBaseInCents: number
  icmsStInCents: number
  fcpInCents: number
  fcpStInCents: number
  productsInCents: number
  freightInCents: number
  insuranceInCents: number
  discountInCents: number
  otherInCents: number
  ipiInCents: number
  pisInCents: number
  cofinsInCents: number
  /** `vTotTrib`: tributos aproximados (Lei da Transparência) */
  approximateTaxesInCents: number
  /** `vNF` */
  totalInCents: number
}

export type InvoiceVolume = {
  quantity: number | null
  species: string | null
  brand: string | null
  numbering: string | null
  netWeight: number | null
  grossWeight: number | null
}

export type InvoiceTransport = {
  /** `modFrete`: 0 emitente, 1 destinatário, 2 terceiros, 3/4 próprio, 9 sem frete */
  freightMode: string
  carrier: {
    document: string | null
    name: string | null
    stateRegistration: string | null
    address: string | null
    city: string | null
    state: string | null
  } | null
  vehicle: { plate: string; state: string | null; rntc: string | null } | null
  volumes: InvoiceVolume[]
}

export type InvoiceInstallment = {
  number: string | null
  /** `YYYY-MM-DD` */
  dueDate: string | null
  amountInCents: number
}

export type InvoiceBilling = {
  invoice: {
    number: string | null
    originalInCents: number
    discountInCents: number
    netInCents: number
  } | null
  installments: InvoiceInstallment[]
}

export type InvoicePayment = {
  /** `tPag` (01 dinheiro, 15 boleto, 90 sem pagamento, ...) */
  method: string
  amountInCents: number
}

export type InvoiceAuthorization = {
  protocol: string | null
  /** Data e hora com o fuso da SEFAZ (ISO 8601) */
  authorizedAt: string | null
  statusCode: string | null
  reason: string | null
}

/** O documento fiscal lido do XML (`nfeProc`) */
export type InvoiceDocument = {
  accessKey: string
  model: string
  series: string
  number: number
  /** Data e hora com o fuso do emitente (ISO 8601) */
  issuedAt: string
  departureAt: string | null
  operation: string
  direction: InvoiceDirection
  purpose: InvoicePurpose
  /** `tpAmb`: 1 produção, 2 homologação */
  production: boolean
  issuer: InvoiceParty
  recipient: InvoiceParty | null
  items: InvoiceItem[]
  totals: InvoiceTotals
  transport: InvoiceTransport
  billing: InvoiceBilling
  payments: InvoicePayment[]
  authorization: InvoiceAuthorization | null
  /** Chaves de NF-e referenciadas (`NFref/refNFe`) */
  referencedKeys: string[]
  additionalInfo: { taxpayer: string | null; fiscal: string | null }
}

export type InvoiceSupplier = {
  /** `fornecedor.id` no VR */
  id: number
  document: string
  name: string
  tradeName: string | null
}

/** Lançamento da nota no VR (`notaentrada`) */
export type InvoiceEntry = {
  id: number
  /** `YYYY-MM-DD` */
  entryDate: string
  finalized: boolean
  /** Valor total lançado no VR */
  totalInCents: number
}

/** Uma nota recebida pelo VR Gerenciador XML (`notaentradanfe`) */
export type IncomingInvoiceSummary = {
  accessKey: string
  number: number
  series: string
  /** Data e hora de emissão, com o fuso do emitente (ISO 8601) */
  issuedAt: string
  /** Quando o VR baixou o XML, no horário da loja */
  receivedAt: string | null
  /** Dias desde a emissão, no relógio do VR */
  ageInDays: number
  /** Pendente há mais de `URGENT_AFTER_DAYS` dias */
  urgent: boolean
  operation: string
  direction: InvoiceDirection
  purpose: InvoicePurpose
  supplier: InvoiceSupplier
  totalInCents: number
  manifestation: ManifestationStatus
  /** Autorização na SEFAZ (`dhRecbto`), com o fuso dela (ISO 8601) */
  authorizedAt: string | null
  /** Último dia (`YYYY-MM-DD`) para o manifesto conclusivo */
  manifestationDeadline: string
  /** Dias até o prazo do manifesto; negativo quando já passou */
  daysToDeadline: number
  /** Vencimento mais próximo das duplicatas (`YYYY-MM-DD`) */
  firstDueDate: string | null
  /** Alguma duplicata já venceu */
  overdue: boolean
  /** `null` quando a nota ainda não foi lançada no VR */
  entry: InvoiceEntry | null
}

/** Uma lista de notas com o resumo dela */
export type InvoiceListSummary = {
  total: number
  urgent: number
  overdue: number
  totalInCents: number
}

export type PendingInvoices = {
  /** Emitidas a partir deste dia (`YYYY-MM-DD`) */
  since: string
  today: string
  urgentAfterDays: number
  summary: InvoiceListSummary
  /** Da emissão mais antiga para a mais recente */
  invoices: IncomingInvoiceSummary[]
}

/** Notas lançadas no VR que ainda esperam a confirmação da operação */
export type UnconfirmedInvoices = {
  today: string
  deadlineDays: number
  summary: InvoiceListSummary
  /** Do prazo mais próximo para o mais distante */
  invoices: IncomingInvoiceSummary[]
}

/** Problema no lançamento de uma nota no VR */
export enum EntryIssue {
  /** O lançamento foi aberto e não foi finalizado */
  NotFinalized = 'not_finalized',
  /** O valor lançado difere do total do XML */
  TotalMismatch = 'total_mismatch'
}

export type InvoiceWithEntryIssues = IncomingInvoiceSummary & {
  issues: EntryIssue[]
}

export type EntryIssues = {
  since: string
  today: string
  invoices: InvoiceWithEntryIssues[]
}

/** Como o item da nota chegou ao produto do VR */
export enum ItemMatchType {
  /** Código do produto no fornecedor (`produtofornecedor`), como o VR importa */
  SupplierCode = 'supplier_code',
  /** GTIN da nota em `produtoautomacao` */
  Barcode = 'barcode'
}

export enum ItemCheckStatus {
  Ok = 'ok',
  /** Nenhum produto do VR com o código do fornecedor nem com o EAN */
  NotRegistered = 'not_registered',
  /** Produto sem custo na loja: não há com o que comparar */
  NoCost = 'no_cost',
  /** Custo unitário da nota fora de `ITEM_COST_TOLERANCE_PERCENT` do VR */
  CostDiverges = 'cost_diverges'
}

/** O item da nota conferido com o cadastro do VR */
export type ItemCheck = {
  status: ItemCheckStatus
  product: {
    id: number
    description: string
    matchedBy: ItemMatchType
    /** Unidades do VR em cada unidade da nota (`qtdembalagem`) */
    packageQuantity: number
    /** Custo com imposto no VR, por unidade do VR */
    costInCents: number | null
  } | null
  /**
   * Custo da nota por unidade do VR: valor do item com desconto, frete,
   * seguro, outras despesas, ICMS ST e IPI, dividido pelas unidades
   */
  invoiceUnitCostInCents: number | null
  /** Variação do custo do VR para o da nota, com uma casa */
  costVariationPercent: number | null
}

export type InvoiceEvent = {
  /** Código do evento na SEFAZ (100, 210200, 210210, ...) */
  code: number
  description: string
  protocol: string | null
  /** No horário da loja */
  occurredAt: string | null
}

export type IncomingInvoiceDetail = IncomingInvoiceSummary & {
  /** Pendente: sem lançamento e sem manifesto conclusivo */
  pending: boolean
  events: InvoiceEvent[]
  document: InvoiceDocument
  /** Conferência de cada item com o VR, na ordem de `document.items` */
  itemChecks: ItemCheck[]
}
