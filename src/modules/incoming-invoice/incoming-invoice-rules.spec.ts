import {
  EntryIssue,
  InvoiceItem,
  ItemCheckStatus,
  ItemMatchType,
  ManifestationStatus
} from '@/modules/incoming-invoice/incoming-invoice.types'
import {
  checkItem,
  daysSince,
  entryIssues,
  isOverdue,
  isPending,
  isUrgent,
  manifestationDeadline,
  sortByDeadline,
  sortByIssue,
  toManifestation
} from '@/modules/incoming-invoice/incoming-invoice-rules'

describe('Incoming invoice rules', () => {
  it('Counts the days by the calendar date of the issue', () => {
    expect(daysSince('2026-12-22T23:59:00-03:00', '2026-12-22')).toBe(0)
    expect(daysSince('2026-11-22T00:01:00-03:00', '2026-12-22')).toBe(30)
    expect(daysSince('2026-02-28T10:00:00-03:00', '2026-03-01')).toBe(1)
  })

  it('Is urgent after 30 days', () => {
    expect(isUrgent(30)).toBe(false)
    expect(isUrgent(31)).toBe(true)
  })

  it('Maps the ERP manifestation ids, with null as none', () => {
    expect(toManifestation(null)).toBe(ManifestationStatus.None)
    expect(toManifestation(0)).toBe(ManifestationStatus.None)
    expect(toManifestation(1)).toBe(ManifestationStatus.Confirmed)
    expect(toManifestation(2)).toBe(ManifestationStatus.Acknowledged)
    expect(toManifestation(3)).toBe(ManifestationStatus.Unknown)
    expect(toManifestation(4)).toBe(ManifestationStatus.NotPerformed)
    expect(toManifestation(99)).toBe(ManifestationStatus.None)
  })

  it('Is pending only without entry and without a conclusive manifestation', () => {
    expect(isPending(ManifestationStatus.Acknowledged, false)).toBe(true)
    expect(isPending(ManifestationStatus.None, false)).toBe(true)
    expect(isPending(ManifestationStatus.Acknowledged, true)).toBe(false)
    expect(isPending(ManifestationStatus.Confirmed, false)).toBe(false)
    expect(isPending(ManifestationStatus.Unknown, false)).toBe(false)
    expect(isPending(ManifestationStatus.NotPerformed, false)).toBe(false)
  })

  it('Sorts from the oldest issue, comparing the instants across time zones', () => {
    const sorted = sortByIssue([
      { accessKey: 'c', issuedAt: '2026-12-10T10:00:00-03:00' },
      { accessKey: 'b', issuedAt: '2026-12-10T12:30:00-01:00' },
      { accessKey: 'a', issuedAt: '2026-11-01T08:00:00-03:00' },
      { accessKey: 'd', issuedAt: '2026-12-10T10:00:00-03:00' }
    ])

    expect(sorted.map((invoice) => invoice.accessKey)).toEqual([
      'a',
      'c',
      'd',
      'b'
    ])
  })

  it('Counts the 90-day manifestation deadline from the authorization', () => {
    expect(
      manifestationDeadline(
        '2026-12-01T09:40:00-03:00',
        '2026-11-30T23:00:00-03:00'
      )
    ).toBe('2027-03-01')
    expect(manifestationDeadline(null, '2026-12-01T09:35:37-03:00')).toBe(
      '2027-03-01'
    )
  })

  it('Sorts by the closest deadline', () => {
    const sorted = sortByDeadline([
      { accessKey: 'b', manifestationDeadline: '2027-01-10' },
      { accessKey: 'a', manifestationDeadline: '2026-12-31' }
    ])
    expect(sorted.map((invoice) => invoice.accessKey)).toEqual(['a', 'b'])
  })

  it('Tells an installment is overdue', () => {
    expect(isOverdue('2026-12-21', '2026-12-22')).toBe(true)
    expect(isOverdue('2026-12-22', '2026-12-22')).toBe(false)
    expect(isOverdue(null, '2026-12-22')).toBe(false)
  })

  it('Points out an entry not finalized or with another total', () => {
    expect(entryIssues({ finalized: true, totalInCents: 1000 }, 1001)).toEqual(
      []
    )
    expect(entryIssues({ finalized: false, totalInCents: 900 }, 1000)).toEqual([
      EntryIssue.NotFinalized,
      EntryIssue.TotalMismatch
    ])
  })

  describe('checkItem', () => {
    const item = {
      quantity: 2,
      totalInCents: 9600,
      discountInCents: 600,
      freightInCents: 0,
      insuranceInCents: 0,
      otherInCents: 0,
      icmsStInCents: 1200,
      ipiInCents: 0
    } as InvoiceItem
    const match = {
      productId: 7,
      description: 'LEITE EXEMPLO 1L',
      matchedBy: ItemMatchType.SupplierCode,
      packageQuantity: 12,
      costInCents: 425
    }

    it('Divides the item cost by the VR units of each package', () => {
      // (9600 - 600 + 1200) / (2 × 12) = 425
      expect(checkItem(item, match)).toEqual({
        status: ItemCheckStatus.Ok,
        product: {
          id: 7,
          description: 'LEITE EXEMPLO 1L',
          matchedBy: ItemMatchType.SupplierCode,
          packageQuantity: 12,
          costInCents: 425
        },
        invoiceUnitCostInCents: 425,
        costVariationPercent: 0
      })
    })

    it('Flags a cost 25% away from VR, either way', () => {
      expect(checkItem(item, { ...match, costInCents: 340 })).toMatchObject({
        status: ItemCheckStatus.CostDiverges,
        costVariationPercent: 25
      })
      expect(checkItem(item, { ...match, costInCents: 567 }).status).toBe(
        ItemCheckStatus.CostDiverges
      )
      expect(checkItem(item, { ...match, costInCents: 500 }).status).toBe(
        ItemCheckStatus.Ok
      )
    })

    it('Has nothing to compare without a VR cost or a product', () => {
      expect(checkItem(item, { ...match, costInCents: 0 }).status).toBe(
        ItemCheckStatus.NoCost
      )
      expect(checkItem(item, null)).toEqual({
        status: ItemCheckStatus.NotRegistered,
        product: null,
        invoiceUnitCostInCents: null,
        costVariationPercent: null
      })
    })
  })
})
