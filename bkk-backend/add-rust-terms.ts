import { PrismaClient } from './src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import * as dotenv from 'dotenv'

dotenv.config()

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
} as any)

const prisma = new PrismaClient({ adapter })

async function main() {
  const terms = [
    { term: 'رست', english: 'rust' },
    { term: 'رتی', english: 'rust' },
  ]

  let added = 0
  for (const t of terms) {
    const exists = await prisma.dictionaryTerm.findUnique({ where: { term: t.term } })
    if (!exists) {
      await prisma.dictionaryTerm.create({ data: t })
      added++
      console.log(`Added: ${t.term} -> ${t.english}`)
    } else {
      console.log(`Skipped (exists): ${t.term}`)
    }
  }
  console.log(`Added ${added} new terms.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
