import { decodeCursor, encodeCursor } from '@/common/pagination/cursor'

const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url')

describe('cursor', () => {
  it('Decodes what it encodes', () => {
    expect(decodeCursor(encodeCursor(10263))).toBe(10263)
  })

  it('Rejects anything but a positive integer id', () => {
    for (const cursor of [
      'invalid',
      encode('not an object'),
      encode({ id: '1' }),
      encode({ id: 0 }),
      encode({ id: 1.5 }),
      encode({ id: 2_147_483_648 }),
      encode({ other: 1 })
    ]) {
      expect(decodeCursor(cursor)).toBeNull()
    }
  })
})
