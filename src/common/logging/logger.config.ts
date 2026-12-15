import { IncomingMessage } from 'node:http'

import { RequestMethod } from '@nestjs/common'
import { Params } from 'nestjs-pino'

import { AppConfigService, Environment } from '@/config/env.validation'

/** Dados sensíveis nunca chegam aos logs */
const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]'
]

/** Rotas sem log de requisição (chamadas com alta frequência por orquestradores) */
const IGNORED_ROUTES = new Set(['/health'])

/**
 * Log estruturado em JSON (pino). Em development usa pino-pretty; em test o
 * nível vem do `.env.test` (`silent`). Cada linha logada durante uma
 * requisição carrega o `requestId` (correlation id).
 */
export const createLoggerParams = (config: AppConfigService): Params => {
  const isDevelopment =
    config.get('NODE_ENV', { infer: true }) === Environment.Development

  return {
    // O `client` atribuído pelo ApiKeyGuard (`PinoLogger.assign`) também
    // aparece no log de conclusão da requisição
    assignResponse: true,
    // O padrão do nestjs-pino (`{/*splat}`) não casa com o @fastify/middie
    // usado pelo Nest 12: sem isto, o middleware não roda em nenhuma rota
    forRoutes: [{ path: '{*splat}', method: RequestMethod.ALL }],
    pinoHttp: {
      // Nos logs feitos durante a requisição, só o `requestId` é anexado;
      // o `req` completo fica no log de conclusão
      quietReqLogger: true,
      customAttributeKeys: { reqId: 'requestId' },
      level: config.get('LOG_LEVEL', { infer: true }),
      transport: isDevelopment
        ? { target: 'pino-pretty', options: { singleLine: true } }
        : undefined,
      redact: { paths: REDACTED_PATHS, censor: '[Redacted]' },
      customLogLevel: (_req, res, error) => {
        if (error || res.statusCode >= 500) return 'error'
        if (res.statusCode >= 400) return 'warn'
        return 'info'
      },
      // O middie reescreve `req.url` relativo à rota do middleware; a URL
      // original fica em `originalUrl`
      autoLogging: {
        ignore: (req: IncomingMessage & { originalUrl?: string }) =>
          IGNORED_ROUTES.has((req.originalUrl ?? req.url ?? '').split('?')[0])
      },
      // Os headers da resposta (segurança, rate limit) só repetiriam ruído
      serializers: {
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode })
      }
    }
  }
}
