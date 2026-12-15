import { API_KEYS_PATTERN, parseApiKeys } from '@/config/api-keys'

const KEY_A = 'a'.repeat(32)
const KEY_B = 'B_-9'.repeat(8)

describe('API_KEYS_PATTERN', () => {
  it('Accepts name:key pairs separated by commas', () => {
    for (const value of [
      `sb-instagram:${KEY_A}`,
      `sb-instagram:${KEY_A},cotacoes:${KEY_B}`,
      ` sb-instagram:${KEY_A} , cotacoes:${KEY_B} `
    ]) {
      expect(API_KEYS_PATTERN.test(value)).toBe(true)
    }
  })

  it('Rejects short keys, invalid names and empty entries', () => {
    for (const value of [
      '',
      KEY_A,
      `app:${'a'.repeat(31)}`,
      `App:${KEY_A}`,
      `app name:${KEY_A}`,
      `app:${KEY_A},`,
      `app:${KEY_A}:extra`,
      `app:${KEY_A.slice(1)}!`
    ]) {
      expect({ value, valid: API_KEYS_PATTERN.test(value) }).toEqual({
        value,
        valid: false
      })
    }
  })
})

describe('parseApiKeys', () => {
  it('Returns one key per client', () => {
    expect(parseApiKeys(` sb-instagram:${KEY_A} , cotacoes:${KEY_B}`)).toEqual([
      { name: 'sb-instagram', key: KEY_A },
      { name: 'cotacoes', key: KEY_B }
    ])
  })

  it('Rejects repeated names or keys', () => {
    expect(() => parseApiKeys(`app:${KEY_A},app:${KEY_B}`)).toThrow()
    expect(() => parseApiKeys(`app:${KEY_A},other:${KEY_A}`)).toThrow()
  })
})
