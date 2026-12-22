import { ManifestationStatus } from '@/modules/incoming-invoice/incoming-invoice.types'
import {
  daysSince,
  isPending,
  isUrgent,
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
})
