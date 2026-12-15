import { randomUUID } from 'node:crypto'
import { IncomingMessage } from 'node:http'

/** Header do correlation id, aceito na requisição e devolvido na resposta */
export const REQUEST_ID_HEADER = 'x-request-id'

// Restringe o id recebido para evitar log injection e valores gigantes
const VALID_REQUEST_ID = /^[\w.-]{1,128}$/

/**
 * Reaproveita o `X-Request-Id` de quem chamou (ex.: gateway, outro serviço)
 * quando válido; caso contrário gera um UUID. Usado como `genReqId` do Fastify,
 * que repassa o id ao pino-http.
 */
export const generateRequestId = (request: IncomingMessage): string => {
  const header = request.headers[REQUEST_ID_HEADER]
  const requestId = Array.isArray(header) ? header[0] : header
  return requestId && VALID_REQUEST_ID.test(requestId)
    ? requestId
    : randomUUID()
}
