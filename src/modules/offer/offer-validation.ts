import {
  OFFER_STATUS_SEVERITY,
  OfferCodeResult,
  OfferCodeSuggestion,
  OfferItem,
  OfferItemResult,
  OfferStatus,
  OfferValidation
} from '@/modules/offer/offer.types'
import { ProductMatch } from '@/modules/product/product.types'

const GTIN_LENGTHS = new Set([8, 12, 13, 14])

/**
 * Confere o dígito verificador de um GTIN (EAN-8, UPC-A, EAN-13, GTIN-14).
 * Códigos de outros tamanhos não têm verificador e retornam `true`.
 */
export const isCheckDigitValid = (code: string): boolean => {
  if (!GTIN_LENGTHS.has(code.length)) {
    return true
  }
  const digits = [...code].map(Number)
  const checkDigit = digits.pop()
  const sum = digits
    .reverse()
    .reduce((total, digit, index) => total + digit * (index % 2 ? 1 : 3), 0)
  return (10 - (sum % 10)) % 10 === checkDigit
}

/**
 * GTINs válidos que diferem do código em exatamente um dígito: os candidatos
 * para um erro de digitação. Vazio quando o código já é válido.
 */
export const getOneDigitVariants = (code: string): string[] => {
  if (isCheckDigitValid(code)) {
    return []
  }
  const variants: string[] = []
  for (let index = 0; index < code.length; index++) {
    for (const digit of '0123456789') {
      if (digit === code[index]) {
        continue
      }
      const variant = code.slice(0, index) + digit + code.slice(index + 1)
      if (isCheckDigitValid(variant)) {
        variants.push(variant)
      }
    }
  }
  return variants
}

/** Compara o preço da oferta com o cadastro da loja, na ordem de `OfferStatus` */
export const getOfferStatus = (
  priceInCents: number,
  match: ProductMatch | null
): OfferStatus => {
  const store = match?.product.store
  if (!match) return OfferStatus.NotFound
  if (!store) return OfferStatus.NotInStore
  if (!store.active) return OfferStatus.Inactive
  if (store.priceInCents !== priceInCents) return OfferStatus.PriceMismatch
  if (
    store.nextDayPriceInCents !== null &&
    store.nextDayPriceInCents !== priceInCents
  ) {
    return OfferStatus.NextDayPriceDiffers
  }
  if (store.costInCents !== null && store.costInCents > priceInCents) {
    return OfferStatus.BelowCost
  }
  return OfferStatus.Ok
}

const getWorstStatus = (statuses: OfferStatus[]): OfferStatus =>
  OFFER_STATUS_SEVERITY.find((status) => statuses.includes(status)) ??
  OfferStatus.Ok

/**
 * Monta a conferência da oferta. `matches` tem os produtos dos códigos da
 * oferta e `variantMatches`, os dos códigos de `getOneDigitVariants`; os dois
 * vêm de `ProductService.findManyByCodes`.
 */
export const buildOfferValidation = (
  items: OfferItem[],
  matches: Map<string, ProductMatch>,
  variantMatches: Map<string, ProductMatch>
): OfferValidation => {
  const getSuggestions = (code: string): OfferCodeSuggestion[] =>
    getOneDigitVariants(code).flatMap((variant) => {
      const match = variantMatches.get(variant)
      // Só códigos de barras: um id parecido não é um erro de digitação do EAN
      return match?.matchedCode
        ? [{ code: variant, product: match.product }]
        : []
    })

  const itemResults = items.map((item): OfferItemResult => {
    const results = item.codes.map((code): OfferCodeResult => {
      const match = matches.get(code) ?? null
      const checkDigitValid = isCheckDigitValid(code)
      return {
        code,
        status: getOfferStatus(item.priceInCents, match),
        checkDigitValid,
        match,
        suggestions: !match && !checkDigitValid ? getSuggestions(code) : []
      }
    })
    return {
      ...item,
      status: getWorstStatus(results.map(({ status }) => status)),
      results
    }
  })

  const summary = Object.fromEntries(
    OFFER_STATUS_SEVERITY.map((status) => [
      status,
      itemResults.filter((item) => item.status === status).length
    ])
  ) as Record<OfferStatus, number>

  return { summary, items: itemResults }
}
