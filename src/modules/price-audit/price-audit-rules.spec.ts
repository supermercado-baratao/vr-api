import {
  PriceAuditReason,
  PriceAuditStatus
} from '@/modules/price-audit/price-audit.types'
import {
  assessPriceChange,
  countByStatus,
  sortBySeverity
} from '@/modules/price-audit/price-audit-rules'

describe('assessPriceChange', () => {
  it('Flags the coffee typed as 0,03 instead of 8,98 as critical', () => {
    expect(assessPriceChange(975, 3, 800)).toEqual({
      status: PriceAuditStatus.Critical,
      reasons: [
        PriceAuditReason.NearZeroPrice,
        PriceAuditReason.SharpDrop,
        PriceAuditReason.BelowCost
      ],
      variationPercent: -99.7,
      marginPercent: -26566.7
    })
  })

  it('Flags a misplaced decimal point either way', () => {
    expect(assessPriceChange(64800, 648, null).reasons).toEqual([
      PriceAuditReason.SharpDrop
    ])
    expect(assessPriceChange(98, 980, null).reasons).toEqual([
      PriceAuditReason.SharpRaise
    ])
  })

  it('Warns on large but plausible changes', () => {
    // Fim de oferta: 14,98 → 8,98 é -40%
    expect(assessPriceChange(1498, 898, 700)).toMatchObject({
      status: PriceAuditStatus.Warning,
      reasons: [PriceAuditReason.Drop]
    })
    expect(assessPriceChange(1098, 3298, null)).toMatchObject({
      status: PriceAuditStatus.Critical,
      reasons: [PriceAuditReason.SharpRaise]
    })
    expect(assessPriceChange(1000, 2000, null)).toMatchObject({
      status: PriceAuditStatus.Warning,
      reasons: [PriceAuditReason.Raise]
    })
  })

  it('Uses the thresholds inclusively', () => {
    expect(assessPriceChange(1000, 300, null).reasons).toEqual([
      PriceAuditReason.SharpDrop
    ])
    expect(assessPriceChange(1000, 700, null).reasons).toEqual([
      PriceAuditReason.Drop
    ])
    expect(assessPriceChange(1000, 701, null).status).toBe(PriceAuditStatus.Ok)
    expect(assessPriceChange(1000, 1999, null).status).toBe(PriceAuditStatus.Ok)
    expect(assessPriceChange(100, 10, null).reasons).toEqual([
      PriceAuditReason.SharpDrop
    ])
  })

  it('Never makes a change critical because of the cost alone', () => {
    // Custo da caixa num produto vendido por unidade
    expect(assessPriceChange(1098, 1148, 8765)).toEqual({
      status: PriceAuditStatus.Warning,
      reasons: [PriceAuditReason.BelowCost],
      variationPercent: 4.6,
      marginPercent: -663.5
    })
  })

  it('Ignores a missing cost', () => {
    expect(assessPriceChange(898, 898, 0)).toEqual({
      status: PriceAuditStatus.Ok,
      reasons: [],
      variationPercent: 0,
      marginPercent: null
    })
    expect(assessPriceChange(898, 898, null).marginPercent).toBeNull()
  })

  it('Checks only the new price and the cost of a new product', () => {
    expect(assessPriceChange(0, 1548, 0)).toEqual({
      status: PriceAuditStatus.Ok,
      reasons: [],
      variationPercent: null,
      marginPercent: null
    })
    expect(assessPriceChange(null, 0, 500)).toMatchObject({
      status: PriceAuditStatus.Critical,
      reasons: [PriceAuditReason.NearZeroPrice, PriceAuditReason.BelowCost],
      marginPercent: null
    })
  })
})

describe('sortBySeverity and countByStatus', () => {
  const items = [
    { id: 1, status: PriceAuditStatus.Ok },
    { id: 2, status: PriceAuditStatus.Critical },
    { id: 3, status: PriceAuditStatus.Warning },
    { id: 4, status: PriceAuditStatus.Critical }
  ]

  it('Sorts from the most to the least severe, keeping the order', () => {
    expect(sortBySeverity(items).map(({ id }) => id)).toEqual([2, 4, 3, 1])
  })

  it('Counts every status', () => {
    expect(countByStatus(items)).toEqual({ critical: 2, warning: 1, ok: 1 })
    expect(countByStatus([])).toEqual({ critical: 0, warning: 0, ok: 0 })
  })
})
