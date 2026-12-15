import { FastifyRequest } from 'fastify'

/** Requisição já autenticada pelo `ApiKeyGuard`: `client` é o nome do app */
export type AuthenticatedRequest = FastifyRequest & {
  client: string
}
