import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { NestFastifyApplication } from '@nestjs/platform-fastify'

import { AppModule } from '@/app.module'
import { createFastifyAdapter, setupApp } from '@/app.setup'
import { AppConfigService } from '@/config/env.validation'

const bootstrap = async () => {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createFastifyAdapter(),
    // Os logs da inicialização esperam o logger do pino (app.useLogger)
    { bufferLogs: true }
  )
  setupApp(app)

  const port = app
    .get<AppConfigService>(ConfigService)
    .get('PORT', { infer: true })

  await app.listen(port, '0.0.0.0')
  Logger.log(`🚀 Server is running on: ${await app.getUrl()}`, 'Bootstrap')
}

void bootstrap()
