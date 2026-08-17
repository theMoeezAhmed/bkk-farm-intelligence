import 'dotenv/config'
import { defineConfig } from 'prisma/config'

const isBkk = process.argv.some(arg => arg.includes('prisma-bkk'));

export default defineConfig({
  schema: isBkk ? 'prisma-bkk/schema.prisma' : 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: isBkk ? process.env.BKK_DATABASE_URL : process.env.DATABASE_URL,
  },
})
