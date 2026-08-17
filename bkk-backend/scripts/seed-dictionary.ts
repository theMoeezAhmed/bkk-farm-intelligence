import { PrismaClient } from '../src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import * as dotenv from 'dotenv'

dotenv.config()

async function main() {
  console.log('Seeding dictionary terms...')

  // The new proper way to instantiate Prisma Client in v5+
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  } as any)
  
  const prisma = new PrismaClient({ adapter })
  
  const TERM_MAP: Record<string, string> = {
    // Original Roman Urdu → English
    'gandum': 'wheat',
    'chawal': 'rice',
    'aloo': 'potato',
    'lahsun': 'garlic',
    'pyaz': 'onion',
    'makki': 'maize',
    'kinola': 'canola',
    'lehsan': 'garlic',
    'tamatar': 'tomato',
    'bimari': 'disease',
    'keera': 'pest',
    'khad': 'fertilizer',
    'paani': 'irrigation',
    'beej': 'seed',
    'fasal': 'crop',
    
    // Original Urdu script → English
    'گندم': 'wheat',
    'چاول': 'rice',
    'آلو': 'potato',
    'لہسن': 'garlic',
    'پیاز': 'onion',
    'مکئی': 'maize',
    'ٹماٹر': 'tomato',
    'بیماری': 'disease',
    'کیڑے': 'pest',
    'کھاد': 'fertilizer',

    // Disease/symptom terms
    'rust': 'کنگی',
    'kangi': 'rust',
    'کنگی': 'rust',
    'zang': 'rust',
    'زنگ': 'rust',

    // Sugarcane
    'sugarcane': 'کماد',
    'kamad': 'sugarcane',
    'ganna': 'sugarcane',
    'کماد': 'sugarcane',

    // Cotton  
    'kapas': 'cotton',
    'کپاس': 'cotton',

    // Mango
    'aam': 'mango',
    'آم': 'mango',

    // Stem borer
    'stem borer': 'تنے کی سنڈی',
    'sundi': 'pest',
    'سنڈی': 'pest',

    // Blast disease
    'blast': 'جھلساؤ',
    'powdery mildew': 'سفوفی پھپھوندی',
    'mildew': 'پھپھوندی',
    'phpoondi': 'mildew',
    'پھپھوندی': 'mildew',

    'termite': 'دیمک',
    'deemak': 'termite',
    'دیمک': 'termite',

    'aphid': 'تیلہ',
    'tela': 'aphid',
    'تیلہ': 'aphid',

    'blight': 'جھلساؤ',
    'jhulsao': 'blight',
    'جھلساؤ': 'blight',

    // NEW ADDITIONS: Buffalo, Sheep, Goat, Cow
    'bhains': 'buffalo',
    'bhainsoun': 'buffalo',
    'bhainsain': 'buffalo',
    'بھینس': 'buffalo',
    'بھینسوں': 'buffalo',
    'بھینسیں': 'buffalo',
    'بہنسوں': 'buffalo',
    'بھینساؤں': 'buffalo',
    
    'bher': 'sheep',
    'bherain': 'sheep',
    'بھیڑ': 'sheep',
    'بھیڑیں': 'sheep',
    
    'bakri': 'goat',
    'bakrian': 'goat',
    'بکری': 'goat',
    'بکریاں': 'goat',
    
    'gaye': 'cow',
    'gaaye': 'cow',
    'گائے': 'cow'
  }

  let count = 0
  for (const [term, english] of Object.entries(TERM_MAP)) {
    await prisma.dictionaryTerm.upsert({
      where: { term },
      update: { english },
      create: { term, english },
    })
    count++
  }

  console.log(`Successfully seeded ${count} terms into dictionary_terms table!`)
  await prisma.$disconnect()
}

main().catch(async (e) => {
  console.error(e)
  process.exit(1)
})
