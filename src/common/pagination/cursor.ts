/** Página de uma listagem por cursor; `nextCursor` é `null` na última página */
export type CursorPage<T> = {
  data: T[]
  nextCursor: string | null
}

/** Parâmetros de paginação já validados (ver `CursorPaginationQueryDto`) */
export type CursorPagination = {
  limit: number
  cursor?: string
}

type CursorPayload = { id: number }

/**
 * O cursor é opaco para o cliente: um JSON em base64url com a posição do último
 * item da página. O formato pode evoluir (ex.: outros campos de ordenação) sem
 * quebrar o contrato da API.
 */
export const encodeCursor = (id: number): string =>
  Buffer.from(JSON.stringify({ id } satisfies CursorPayload)).toString(
    'base64url'
  )

/** Retorna o id (inteiro positivo) codificado no cursor, ou `null` se o cursor for inválido */
export const decodeCursor = (cursor: string): number | null => {
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8')
    )
    const id =
      typeof payload === 'object' && payload !== null && 'id' in payload
        ? payload.id
        : null
    return typeof id === 'number' &&
      Number.isSafeInteger(id) &&
      id > 0 &&
      id <= 2_147_483_647
      ? id
      : null
  } catch {
    return null
  }
}
