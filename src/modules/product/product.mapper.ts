import { Product, ProductCode } from '@/modules/product/product.types'

/** Linha da query de produtos (`PRODUCT_SELECT` em product.repository.ts) */
export type ProductRow = {
  id: number
  description: string
  short_description: string | null
  unit: string | null
  codes: ProductCode[]
  in_store: boolean
  active: boolean | null
  price_in_cents: number | null
  next_day_price_in_cents: number | null
  cost_in_cents: number | null
}

/** Os textos do VR vêm com espaços à direita (colunas `char`) e às vezes vazios */
const toText = (value: string | null): string | null => value?.trim() || null

export const mapProduct = (row: ProductRow): Product => ({
  id: row.id,
  description: row.description.trim(),
  shortDescription: toText(row.short_description),
  unit: toText(row.unit),
  codes: row.codes.map((code) => ({ ...code, unit: toText(code.unit) })),
  store: row.in_store
    ? {
        active: row.active === true,
        priceInCents: row.price_in_cents,
        nextDayPriceInCents: row.next_day_price_in_cents,
        costInCents: row.cost_in_cents
      }
    : null
})
