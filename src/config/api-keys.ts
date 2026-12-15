const NAME = '[a-z0-9][a-z0-9-]{0,63}'
const KEY = '[A-Za-z0-9_-]{32,256}'
const ENTRY = `${NAME}:${KEY}`

/** `nome:chave` separados por vírgula, com espaços opcionais entre os itens */
export const API_KEYS_PATTERN = new RegExp(
  `^\\s*${ENTRY}(\\s*,\\s*${ENTRY})*\\s*$`
)

/** Chave de API de um app cliente; `name` identifica o cliente nos logs */
export type ApiKey = { name: string; key: string }

/**
 * Lê `API_KEYS` (já validada por `API_KEYS_PATTERN`). Nomes ou chaves
 * repetidos lançam erro: cada app tem a sua chave, para poder revogá-la
 * sozinha.
 */
export const parseApiKeys = (value: string): ApiKey[] => {
  const apiKeys = value.split(',').map((entry) => {
    const [name, key] = entry.trim().split(':')
    return { name, key }
  })
  const names = new Set(apiKeys.map(({ name }) => name))
  const keys = new Set(apiKeys.map(({ key }) => key))
  if (names.size !== apiKeys.length || keys.size !== apiKeys.length) {
    throw new Error('API_KEYS must not repeat names or keys')
  }
  return apiKeys
}
