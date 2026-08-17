import { Global, Module } from '@nestjs/common'
import { PrismaService } from './prisma.service'
import { BkkPrismaService } from './bkk-prisma.service'

@Global()
@Module({
  providers: [PrismaService, BkkPrismaService],
  exports: [PrismaService, BkkPrismaService],
})
export class PrismaModule {}
