import { OfferStatus } from '@/modules/offer/offer.types'
import {
  buildOfferValidation,
  getOfferStatus,
  getOneDigitVariants,
  isCheckDigitValid
} from '@/modules/offer/offer-validation'
import {
  ProductMatch,
  ProductMatchType,
  ProductStore
} from '@/modules/product/product.types'

const createMatch = (
  store: Partial<ProductStore> | null,
  code = '7891000315507'
): ProductMatch => ({
  matchedBy: ProductMatchType.Barcode,
  matchedCode: { code, unit: 'UN', quantity: 1 },
  product: {
    id: 1,
    description: 'PRODUTO',
    shortDescription: null,
    unit: 'UN',
    codes: [{ code, unit: 'UN', quantity: 1 }],
    store: store && {
      active: true,
      priceInCents: 1000,
      nextDayPriceInCents: 1000,
      costInCents: 500,
      ...store
    }
  }
})

describe('isCheckDigitValid', () => {
  it('Checks EAN-13, EAN-8, UPC-A and GTIN-14', () => {
    for (const code of [
      '7891000315507',
      '7896004000855',
      '96385074',
      '036000291452',
      '17890000000038'
    ]) {
      expect({ code, valid: isCheckDigitValid(code) }).toEqual({
        code,
        valid: true
      })
    }
    for (const code of ['7891000315508', '96385075', '036000291453']) {
      expect({ code, valid: isCheckDigitValid(code) }).toEqual({
        code,
        valid: false
      })
    }
  })

  it('Accepts codes of other lengths, which have no check digit', () => {
    for (const code of ['1', '38', '1234567', '123456789', '12345678901']) {
      expect(isCheckDigitValid(code)).toBe(true)
    }
  })
})

describe('getOneDigitVariants', () => {
  it('Is empty for a valid code', () => {
    expect(getOneDigitVariants('7891000315507')).toEqual([])
  })

  it('Lists only valid codes one digit away', () => {
    const variants = getOneDigitVariants('7891000315508')
    expect(variants).toContain('7891000315507')
    expect(variants.length).toBeGreaterThan(1)
    for (const variant of variants) {
      expect(isCheckDigitValid(variant)).toBe(true)
      const differences = [...variant].filter(
        (digit, index) => digit !== '7891000315508'[index]
      )
      expect(differences).toHaveLength(1)
    }
  })
})

describe('getOfferStatus', () => {
  it('Follows the order of the statuses', () => {
    expect(getOfferStatus(1000, null)).toBe(OfferStatus.NotFound)
    expect(getOfferStatus(1000, createMatch(null))).toBe(OfferStatus.NotInStore)
    expect(
      getOfferStatus(999, createMatch({ active: false, priceInCents: 1 }))
    ).toBe(OfferStatus.Inactive)
    expect(getOfferStatus(999, createMatch({}))).toBe(OfferStatus.PriceMismatch)
    expect(
      getOfferStatus(1000, createMatch({ nextDayPriceInCents: 900 }))
    ).toBe(OfferStatus.NextDayPriceDiffers)
    expect(getOfferStatus(1000, createMatch({ costInCents: 1001 }))).toBe(
      OfferStatus.BelowCost
    )
    expect(getOfferStatus(1000, createMatch({ costInCents: 1000 }))).toBe(
      OfferStatus.Ok
    )
  })

  it('Ignores missing next day price and cost', () => {
    expect(
      getOfferStatus(
        1000,
        createMatch({ nextDayPriceInCents: null, costInCents: null })
      )
    ).toBe(OfferStatus.Ok)
  })
})

describe('buildOfferValidation', () => {
  it('Counts the items by their worst status', () => {
    const matches = new Map([
      ['7891000315507', createMatch({})],
      ['7896004000855', createMatch({ priceInCents: 900 }, '7896004000855')]
    ])

    const { summary, items } = buildOfferValidation(
      [
        { codes: ['7891000315507', '7896004000855'], priceInCents: 1000 },
        { codes: ['7891000315507'], priceInCents: 1000 },
        { codes: ['1'], priceInCents: 1000 }
      ],
      matches,
      new Map()
    )

    expect(items.map(({ status }) => status)).toEqual([
      OfferStatus.PriceMismatch,
      OfferStatus.Ok,
      OfferStatus.NotFound
    ])
    expect(summary).toEqual({
      not_found: 1,
      not_in_store: 0,
      inactive: 0,
      price_mismatch: 1,
      next_day_price_differs: 0,
      below_cost: 0,
      ok: 1
    })
  })
})
