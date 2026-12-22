import { Injectable } from '@nestjs/common'

import {
  NewProductRow,
  PriceAuditRepository,
  PriceChangeRow,
  ScheduledPriceRow
} from '@/modules/price-audit/price-audit.repository'
import {
  NewProduct,
  NewProductsAudit,
  PriceAudit,
  PriceChange,
  ScheduledPrice
} from '@/modules/price-audit/price-audit.types'
import {
  assessPriceChange,
  countByStatus,
  sortBySeverity
} from '@/modules/price-audit/price-audit-rules'

/** Custo zero no VR é produto sem custo cadastrado */
const toCost = (costInCents: number | null) => costInCents || null

const toChange = (row: PriceChangeRow): PriceChange => {
  const previousPriceInCents = row.previous_price_in_cents || null
  const costInCents = toCost(row.cost_in_cents)
  return {
    id: row.id,
    changedAt: row.changed_at,
    immediate: row.immediate,
    origin: row.origin,
    user: { id: row.user_id, login: row.user_login, name: row.user_name },
    product: {
      id: row.product_id,
      description: row.description,
      unit: row.unit
    },
    previousPriceInCents,
    priceInCents: row.price_in_cents,
    costInCents,
    ...assessPriceChange(previousPriceInCents, row.price_in_cents, costInCents),
    current: row.in_store
      ? {
          priceInCents: row.current_price_in_cents!,
          nextDayPriceInCents: row.current_next_day_price_in_cents,
          costInCents: row.current_cost_in_cents!
        }
      : null
  }
}

const toScheduled = (row: ScheduledPriceRow): ScheduledPrice => {
  const costInCents = toCost(row.cost_in_cents)
  return {
    product: {
      id: row.product_id,
      description: row.description,
      unit: row.unit
    },
    priceInCents: row.price_in_cents,
    nextDayPriceInCents: row.next_day_price_in_cents,
    costInCents,
    ...assessPriceChange(
      row.price_in_cents,
      row.next_day_price_in_cents,
      costInCents
    )
  }
}

const toNewProduct = (row: NewProductRow): NewProduct => {
  const costInCents = toCost(row.cost_in_cents)
  return {
    product: {
      id: row.product_id,
      description: row.description,
      unit: row.unit
    },
    registeredAt: row.registered_at,
    registeredBy:
      row.user_id === null
        ? null
        : { id: row.user_id, login: row.user_login!, name: row.user_name! },
    active: row.active,
    priceInCents: row.price_in_cents,
    nextDayPriceInCents: row.next_day_price_in_cents,
    costInCents,
    ...assessPriceChange(null, row.price_in_cents, costInCents)
  }
}

/**
 * Auditoria dos reajustes de preço e dos produtos cadastrados. Só aponta: a correção é feita no próprio
 * VR.
 */
@Injectable()
export class PriceAuditService {
  constructor(private readonly repository: PriceAuditRepository) {}

  /** `date` (`YYYY-MM-DD`) padrão: hoje no relógio do VR */
  async audit(date?: string): Promise<PriceAudit> {
    const auditedDate = date ?? (await this.repository.findToday())
    const [changeRows, scheduledRows] = await Promise.all([
      this.repository.findChanges(auditedDate),
      this.repository.findScheduled()
    ])
    const changes = changeRows.map(toChange)
    return {
      date: auditedDate,
      summary: countByStatus(changes),
      changes: sortBySeverity(changes),
      scheduled: sortBySeverity(scheduledRows.map(toScheduled))
    }
  }

  /** `date` (`YYYY-MM-DD`) padrão: hoje no relógio do VR */
  async auditNewProducts(date?: string): Promise<NewProductsAudit> {
    const auditedDate = date ?? (await this.repository.findToday())
    const products = (await this.repository.findNewProducts(auditedDate)).map(
      toNewProduct
    )
    return {
      date: auditedDate,
      summary: countByStatus(products),
      products: sortBySeverity(products)
    }
  }
}
