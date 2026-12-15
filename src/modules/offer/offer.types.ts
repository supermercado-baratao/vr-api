import { Product, ProductMatch } from '@/modules/product/product.types'

/** Um produto da oferta: um ou mais códigos (ex.: sabores) com o mesmo preço */
export type OfferItem = {
  description?: string
  codes: string[]
  priceInCents: number
}

/**
 * Resultado da conferência de um código contra o VR, do mais grave ao menos
 * grave. A ordem é a de `OFFER_STATUS_SEVERITY`.
 */
export enum OfferStatus {
  /** Nenhum produto com esse código de barras nem com esse id */
  NotFound = 'not_found',
  /** O produto existe, mas não tem cadastro na loja */
  NotInStore = 'not_in_store',
  Inactive = 'inactive',
  /** O preço de venda atual é diferente do preço da oferta */
  PriceMismatch = 'price_mismatch',
  /** Preço certo hoje, mas o preço agendado para amanhã é outro */
  NextDayPriceDiffers = 'next_day_price_differs',
  /** Preço certo, mas abaixo do custo com imposto */
  BelowCost = 'below_cost',
  Ok = 'ok'
}

export const OFFER_STATUS_SEVERITY: OfferStatus[] = Object.values(OfferStatus)

/** Produto cadastrado com um código a um dígito de distância do código informado */
export type OfferCodeSuggestion = {
  code: string
  product: Product
}

export type OfferCodeResult = {
  code: string
  status: OfferStatus
  /**
   * Dígito verificador do GTIN (8, 12, 13 ou 14 dígitos). Códigos de outros
   * tamanhos (internos, balança) não têm verificador e são sempre válidos
   */
  checkDigitValid: boolean
  /** `null` quando o código não foi encontrado */
  match: ProductMatch | null
  /** Só para códigos não encontrados com dígito verificador inválido */
  suggestions: OfferCodeSuggestion[]
}

export type OfferItemResult = OfferItem & {
  /** O status mais grave entre os códigos do item */
  status: OfferStatus
  codes: string[]
  results: OfferCodeResult[]
}

export type OfferValidation = {
  /** Quantidade de itens por status (o status do item é o pior dos seus códigos) */
  summary: Record<OfferStatus, number>
  items: OfferItemResult[]
}
