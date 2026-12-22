/** Gravidade de um reajuste, da mais grave à menos grave */
export enum PriceAuditStatus {
  /** Quase certamente um erro de digitação: confira antes que chegue ao caixa */
  Critical = 'critical',
  /** Fora do comum, mas pode ser legítimo (fim de oferta, custo errado) */
  Warning = 'warning',
  Ok = 'ok'
}

export const PRICE_AUDIT_STATUS_SEVERITY: PriceAuditStatus[] =
  Object.values(PriceAuditStatus)

/** Por que um reajuste foi marcado. Um reajuste pode ter mais de um motivo */
export enum PriceAuditReason {
  /** Preço novo abaixo de `NEAR_ZERO_PRICE_IN_CENTS` (ex.: 0,03 no lugar de 8,98) */
  NearZeroPrice = 'near_zero_price',
  /** Queda de `SHARP_DROP_PERCENT` ou mais */
  SharpDrop = 'sharp_drop',
  /** Alta de `SHARP_RAISE_PERCENT` ou mais */
  SharpRaise = 'sharp_raise',
  /** Queda de `DROP_PERCENT` ou mais */
  Drop = 'drop',
  /** Alta de `RAISE_PERCENT` ou mais */
  Raise = 'raise',
  /**
   * Preço abaixo do custo com imposto. Só aviso: o custo do VR muitas vezes
   * está errado (ex.: custo da caixa num produto vendido por unidade)
   */
  BelowCost = 'below_cost'
}

/**
 * Limites das regras. Calibrados com 180 dias de reajustes da loja: ±30%
 * marcaria ~5 reajustes por dia, a maioria legítimos; os erros reais (9,75 →
 * 0,03, 648,00 → 6,48, 19,90 → 0,00) passam de -70%
 */
export const PRICE_AUDIT_THRESHOLDS = {
  NEAR_ZERO_PRICE_IN_CENTS: 10,
  SHARP_DROP_PERCENT: -70,
  SHARP_RAISE_PERCENT: 200,
  DROP_PERCENT: -30,
  RAISE_PERCENT: 100
} as const

/** Resultado das regras para uma troca de preço (`from` → `to`) */
export type PriceAssessment = {
  status: PriceAuditStatus
  reasons: PriceAuditReason[]
  /** Variação de `from` para `to`, com uma casa; `null` sem preço anterior */
  variationPercent: number | null
  /** Margem sobre o preço, `(to - custo) / to`, com uma casa; `null` sem custo */
  marginPercent: number | null
}

export type PriceAuditUser = {
  id: number
  login: string
  name: string
}

export type PriceAuditProduct = {
  /** `produto.id`, o código interno do VR */
  id: number
  description: string
  /** Sigla do tipo de embalagem de venda (`UN`, `KG`, ...) */
  unit: string | null
}

/** Preço atual do produto na loja, para saber se o reajuste já foi corrigido */
export type PriceAuditCurrentPrice = {
  priceInCents: number
  nextDayPriceInCents: number | null
  costInCents: number
}

/** Uma alteração de preço registrada pelo VR (`logpreco`) */
export type PriceChange = PriceAssessment & {
  /** `logpreco.id` */
  id: number
  /** Data e hora da alteração, no horário da loja (`YYYY-MM-DDTHH:mm:ss`) */
  changedAt: string
  /** `true` vale na hora; `false` é o preço agendado para o dia seguinte */
  immediate: boolean
  /** Origem no VR: `ADMINISTRACAO PRECO`, `CADASTRO PRODUTO`, ... */
  origin: string | null
  user: PriceAuditUser
  product: PriceAuditProduct
  /** `null` quando não havia preço (produto recém-cadastrado) */
  previousPriceInCents: number | null
  priceInCents: number
  /** Custo com imposto no momento da alteração; `null` quando não há custo */
  costInCents: number | null
  /** `null` quando o produto não tem mais cadastro na loja */
  current: PriceAuditCurrentPrice | null
}

/** Produto com um preço agendado para o dia seguinte diferente do atual */
export type ScheduledPrice = PriceAssessment & {
  product: PriceAuditProduct
  priceInCents: number
  nextDayPriceInCents: number
  costInCents: number | null
}

/**
 * Produto cadastrado no VR (`produto.datacadastro`) que tem cadastro na loja,
 * conferido pelo preço de agora, como um preço sem preço anterior
 */
export type NewProduct = PriceAssessment & {
  product: PriceAuditProduct
  /** Data e hora do cadastro, no horário da loja (`YYYY-MM-DDTHH:mm:ss`) */
  registeredAt: string
  /**
   * Quem deu o primeiro preço ao produto na loja, no dia do cadastro
   * (`logpreco` sem preço anterior); `null` quando o VR não registrou
   */
  registeredBy: PriceAuditUser | null
  /** Cadastro ativo na loja (`id_situacaocadastro = 1`) */
  active: boolean
  /** Preço de venda de agora; `0` é produto cadastrado sem preço */
  priceInCents: number
  /** Preço agendado para o dia seguinte; `null` quando não há agendamento */
  nextDayPriceInCents: number | null
  /** Custo com imposto de agora; `null` quando não há custo */
  costInCents: number | null
}

export type NewProductsAudit = {
  /** Dia do cadastro (`YYYY-MM-DD`) */
  date: string
  /** Produtos cadastrados no dia por status */
  summary: Record<PriceAuditStatus, number>
  /** Do mais grave ao menos grave e, em cada status, do cadastro mais recente */
  products: NewProduct[]
}

export type PriceAudit = {
  /** Dia auditado (`YYYY-MM-DD`, data de movimento do VR) */
  date: string
  /** Alterações do dia por status */
  summary: Record<PriceAuditStatus, number>
  /** Alterações do dia, das mais graves às menos graves e, em cada status, da mais recente à mais antiga */
  changes: PriceChange[]
  /** Preços agendados para o dia seguinte que diferem do atual, agora (não depende de `date`) */
  scheduled: ScheduledPrice[]
}
