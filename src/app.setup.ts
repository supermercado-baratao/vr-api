import { ConfigService } from '@nestjs/config'
import {
  FastifyAdapter,
  NestFastifyApplication
} from '@nestjs/platform-fastify'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { Logger } from 'nestjs-pino'

import {
  generateRequestId,
  REQUEST_ID_HEADER
} from '@/common/logging/request-id'
import { AppConfigService, Environment } from '@/config/env.validation'

/**
 * O correlation id é gerado pelo Fastify (`genReqId`), antes de qualquer
 * middleware, e reaproveitado pelo pino-http nos logs
 */
export const createFastifyAdapter = () =>
  new FastifyAdapter({ genReqId: generateRequestId })

/**
 * Configurações da aplicação compartilhadas entre o bootstrap (main.ts)
 * e os testes e2e, garantindo que os testes reflitam a aplicação real.
 */
export const setupApp = (app: NestFastifyApplication) => {
  const config = app.get<AppConfigService>(ConfigService)

  app.useLogger(app.get(Logger))
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (request, reply, done) => {
      void reply.header(REQUEST_ID_HEADER, request.id)
      done()
    })

  app.useSecurityHeaders()
  app.enableShutdownHooks()

  const corsOrigin = config.get('CORS_ORIGIN', { infer: true })
  if (corsOrigin) {
    app.enableCors({
      origin: corsOrigin.split(',').map((origin) => origin.trim())
    })
  }

  if (config.get('NODE_ENV', { infer: true }) !== Environment.Production) {
    const document = new DocumentBuilder()
      .setTitle('VR API')
      .setDescription(
        'Read-only API over the VR Software ERP database. Authenticate with `Authorization: Bearer <API key>`'
      )
      .addBearerAuth({ type: 'http', scheme: 'bearer' })
      .setVersion('0.1')
      .build()
    SwaggerModule.setup('/', app, () =>
      SwaggerModule.createDocument(app, document)
    )
  }

  return app
}
