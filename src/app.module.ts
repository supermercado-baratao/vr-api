import { Module, ValidationPipe } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'

import { DatabaseModule } from '@/common/database/database.module'
import { AllExceptionsFilter } from '@/common/filters/all-exceptions.filter'
import { createLoggerParams } from '@/common/logging/logger.config'
import { AppConfigService, validateEnv } from '@/config/env.validation'
import { ApiKeyGuard } from '@/modules/auth/api-key.guard'
import { HealthModule } from '@/modules/health/health.module'
import { IncomingInvoiceModule } from '@/modules/incoming-invoice/incoming-invoice.module'
import { OfferModule } from '@/modules/offer/offer.module'
import { PriceAuditModule } from '@/modules/price-audit/price-audit.module'
import { ProductModule } from '@/modules/product/product.module'

const environment = process.env.NODE_ENV ?? 'development'

@Module({
  imports: [
    ConfigModule.forRoot({
      // O `.local` (fora do git) tem precedência: é onde fica a conexão real
      // com o VR e as chaves de verdade
      envFilePath: [`.env.${environment}.local`, `.env.${environment}`],
      isGlobal: true,
      validate: validateEnv
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createLoggerParams
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => [
        {
          ttl: config.get('THROTTLE_TTL', { infer: true }),
          limit: config.get('THROTTLE_LIMIT', { infer: true })
        }
      ]
    }),
    DatabaseModule,
    HealthModule,
    ProductModule,
    OfferModule,
    PriceAuditModule,
    IncomingInvoiceModule
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter
    },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true
      })
    },
    // Os guards globais ficam juntos para garantir a ordem:
    // o rate limit é aplicado antes da autenticação
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard
    },
    {
      provide: APP_GUARD,
      useClass: ApiKeyGuard
    }
  ]
})
export class AppModule {}
