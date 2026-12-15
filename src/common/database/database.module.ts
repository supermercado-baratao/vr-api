import { Global, Module } from '@nestjs/common'

import { Database } from '@/common/database/database'

/** Pool único de conexões com o VR, disponível para os repositories */
@Global()
@Module({
  providers: [Database],
  exports: [Database]
})
export class DatabaseModule {}
