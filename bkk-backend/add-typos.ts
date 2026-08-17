import { PrismaClient } from './src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import * as dotenv from 'dotenv'

dotenv.config()

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL } as any)
  const prisma = new PrismaClient({ adapter })
  
  const terms = ['بھیسوں', 'بھیسوں']
  for (const term of terms) {
    await prisma.dictionaryTerm.upsert({
      where: { term },
      update: { english: 'buffalo' },
      create: { term, english: 'buffalo' },
    })
  }

  console.log('Added more buffalo typos to DB!')
  await prisma.$disconnect()
}

main().catch(console.error)
