import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'

@Injectable()
export class QueryPreprocessorService implements OnModuleInit {
  private readonly logger = new Logger(QueryPreprocessorService.name)

  // Loaded from the dictionary_terms table in Postgres
  private TERM_MAP: Record<string, string> = {}

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.loadDictionary()
  }

  async loadDictionary() {
    try {
      const terms = await this.prisma.dictionaryTerm.findMany()
      const newMap: Record<string, string> = {
        'rust': 'کنگی',
        'kangi': 'rust',
        'کنگی': 'rust',
        'رست': 'rust',
        'rati': 'rust',
        'رتی': 'rust',
      }
      for (const term of terms) {
        newMap[term.term] = term.english
      }
      this.TERM_MAP = newMap
      this.logger.log(`Loaded ${Object.keys(this.TERM_MAP).length} terms from dictionary_terms table.`)
    } catch (e) {
      this.logger.error('Failed to load dictionary terms', e)
    }
  }

  getUrduTermsFor(query: string): string[] {
    const lowerQuery = query.toLowerCase()
    const found: string[] = []

    for (const [key, value] of Object.entries(this.TERM_MAP)) {
      const keyIsUrdu = /[\u0600-\u06FF]/.test(key)
      const valueIsUrdu = /[\u0600-\u06FF]/.test(value)

      if (keyIsUrdu && lowerQuery.includes(key)) {
        // Key is Urdu term, found in query — value should be English
        // We want to return the Urdu key itself for text matching
        found.push(key)
      } else if (!keyIsUrdu && lowerQuery.includes(key.toLowerCase())) {
        // Key is English/Roman, found in query — value is Urdu
        // Return the Urdu value for text matching
        if (valueIsUrdu) found.push(value)
      }
    }

    // After building found[], resolve one more hop
    // e.g. رست → rust → کنگی
    const secondHop: string[] = []
    for (const urduTerm of found) {
      const english = this.TERM_MAP[urduTerm]
      if (english && !/[\u0600-\u06FF]/.test(english)) {
        // English term found — look up its Urdu equivalent
        // Note: TERM_MAP maps urdu/roman to english, AND english to urdu.
        // Wait, TERM_MAP has english keys mapping to urdu?
        // 'rust': 'کنگی' means key='rust', value='کنگی'. So this.TERM_MAP['rust'] returns 'کنگی'.
        const urduEquivalent = this.TERM_MAP[english]
        if (urduEquivalent && /[\u0600-\u06FF]/.test(urduEquivalent)) {
          secondHop.push(urduEquivalent)
        }
      }
    }

    return [...new Set([...found, ...secondHop])] // deduplicate
  }

  preprocess(query: string): {
    original: string
    normalized: string
    detectedScript: 'english' | 'urdu' | 'roman-urdu' | 'mixed'
  } {
    const trimmed = query.trim()
    const detectedScript = this.detectScript(trimmed)

    let normalized = trimmed

    // For Urdu script, map known terms to English equivalents
    // so the LLM tool call produces a searchable English query
    if (detectedScript === 'urdu') {
      for (const [urdu, english] of Object.entries(this.TERM_MAP)) {
        normalized = normalized.replace(new RegExp(urdu, 'g'), english)
      }
    }

    // For Roman Urdu, same mapping
    if (detectedScript === 'roman-urdu') {
      const lower = normalized.toLowerCase()
      for (const [roman, english] of Object.entries(this.TERM_MAP)) {
        if (lower.includes(roman)) {
          normalized = normalized.replace(
            new RegExp(roman, 'gi'), english
          )
        }
      }
    }
    if (normalized !== trimmed) {
      this.logger.log(`Query normalized: "${trimmed}" → "${normalized}"`)
    }

    return { original: trimmed, normalized, detectedScript }
  }

  private readonly ROMAN_URDU_TERMS = [
    // Crop names in Roman Urdu only — not English words
    'gandum', 'chawal', 'aloo', 'lahsun', 'lehsan', 'pyaz',
    'makki', 'kinola', 'tamatar', 'kamad', 'ganna', 'kapas',
    // Disease/pest terms in Roman Urdu
    'bimari', 'keera', 'kangi', 'zang', 'deemak', 'tela',
    'jhulsao', 'phpoondi',
    // Agricultural action terms
    'khad', 'paani', 'beej', 'fasal', 'spray', 'kren',
  ]

  private detectScript(text: string): 'english' | 'urdu' | 'roman-urdu' | 'mixed' {
    const urduRange = /[\u0600-\u06FF]/
    const latinRange = /[a-zA-Z]/

    const hasUrdu = urduRange.test(text)
    const hasLatin = latinRange.test(text)

    if (hasUrdu && hasLatin) return 'mixed'
    if (hasUrdu) return 'urdu'

    const lowerText = text.toLowerCase()

    // Check explicit Roman Urdu agricultural terms
    const hasAgriTerm = this.ROMAN_URDU_TERMS.some(term =>
      lowerText.includes(term.toLowerCase())
    )
    if (hasAgriTerm) return 'roman-urdu'

    // Check common Roman Urdu grammar words
    const romanUrduGrammar = [
      'ky', 'ki', 'ka', 'ko', 'ke', 'mein', 'se', 'par', 'lia', 'liye',
      'kia', 'kya', 'hai', 'hain', 'tha', 'thi', 'ho', 'ga', 'gi',
      'behtreen', 'behtar', 'konsi', 'kon', 'koun', 'kab', 'kahan',
      'kaise', 'kitna', 'wala', 'wali', 'aur', 'ya', 'nahi', 'nhi',
      'ap', 'aap', 'hum', 'tum', 'yeh', 'woh', 'kuch', 'sab',
      'hay', 'hein', 'hy', 'hen', 'kren', 'karo', 'dain', 'len',
      'batao', 'batain', 'chahiye', 'chahye', 'zaruri', 'achha',
    ]

    const hasGrammarWord = romanUrduGrammar.some(word => {
      const regex = new RegExp(`\\b${word}\\b`, 'i')
      return regex.test(lowerText)
    })

    return hasGrammarWord ? 'roman-urdu' : 'english'
  }
}
// trigger reload
