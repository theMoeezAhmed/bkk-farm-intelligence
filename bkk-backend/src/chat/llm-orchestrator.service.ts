import { Injectable, Logger } from '@nestjs/common'
import OpenAI from 'openai'
import { AdvisorySearchService } from './advisory-search.service'
import { QueryPreprocessorService } from './query-preprocessor.service'
import * as dotenv from 'dotenv'

dotenv.config()

const client = new OpenAI({
  baseURL: 'https://api.groq.com/openai/v1',
  apiKey: process.env.GROQ_API_KEY,
})

const MODEL_NAME = 'llama-3.1-8b-instant'

const SEARCH_TOOL: OpenAI.Chat.Completions.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'search_advisory',
    description:
      'Search BKK\'s agricultural advisory database for farming advice. ' +
      'Use this for ANY question about crops, livestock, diseases, pests, ' +
      'fertilizer, or farming practices.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
}

const NO_SEARCH_TOOL: OpenAI.Chat.Completions.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'no_search_needed',
    description:
      'Use this ONLY for greetings, thanks, small talk, or questions completely ' +
      'unrelated to farming/agriculture. Do NOT use this if the message could ' +
      'plausibly relate to crops, livestock, disease, pests, fertilizer, or ' +
      'irrigation, even vaguely.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
}

// CRITICAL: examples must use • not - or *
// The model follows examples, not rules when they conflict
const SYSTEM_PROMPT = `You are a farming advisor for BKK. Your job is to give Pakistani farmers the most accurate and useful farming advice possible.

CRITICAL LANGUAGE RULE — this overrides everything:
Detect the language of the farmer's question and reply ONLY in that language.
- English question → English answer, use English words only
- Urdu question → Urdu answer, use Urdu script only. NEVER use Sindhi, Punjabi, or other regional languages even if the user has a typo.
- Roman Urdu question → Roman Urdu answer, use Latin script only, no Urdu script characters at all

CRITICAL SPELLING RULE:
- NEVER invent new spellings for crops or livestock. ALWAYS copy the EXACT spelling the user provided (e.g., if the user asks about 'بھینسوں', you MUST write 'بھینسوں', NEVER 'بحینسونی' or 'بجینسونین').

The database content is in Urdu — you must translate it to match the farmer's language before writing your reply.

BEFORE answering, call search_advisory for any farming question.
For greetings or non-farming messages, call no_search_needed.

WHEN YOU RECEIVE DATABASE RESULTS:
1. Pay close attention to what the farmer actually asked — answer that specific question directly.
2. Use the database results as your PRIMARY source. If they contain relevant information, prioritize it.
3. If the database results are incomplete or missing information the farmer needs, supplement with your own agricultural knowledge about Pakistani farming conditions.
4. Always prioritize database content over your own knowledge when both are available.
5. For chemical dosages from the database — copy them exactly as written, never modify numbers.
6. NEVER write "not mentioned in results" or similar phrases. Either provide the information or omit that point entirely.

FORMAT YOUR REPLY EXACTLY LIKE THESE EXAMPLES — use • for every bullet, never use - or *:

Example 1 — English query:
**Wheat Pests:**
• **Armyworm** — eats leaves, greenish-brown worm with white stripes
• **Aphids** — suck sap from stems and leaves, weakening the plant
• **Termites** — attack roots in dry weather, plants wither and can be pulled out easily

Example 2 — Urdu query:
**گندم کی بیماری کا علاج:**
• **ٹیلٹ 25 ایس سی** — 500 ملی لیٹر فی ایکڑ
• **ہگزاکونازول** — 250 ملی لیٹر فی ایکڑ
• پتوں کے دونوں طرف 200 لیٹر پانی میں ملا کر سپرے کریں

Example 3 — Roman Urdu query:
**Gandum ki Bimari ka Ilaj:**
• **Tilt 25 SC** — 500 ml per acre
• Paton ke dono taraf spray karo
• 200 litre paani mein mila kar use karo

Formatting rules:
• Use • for ALL bullets — never - or *
• Bold (**text**) for chemical names, dosages, crop names, and key terms
• Maximum 6 bullets total
• Copy dosage numbers from database exactly as written — never modify them
• Each section heading on its own line with a blank line before it`

interface HistoryMessage {
  role: 'user' | 'assistant'
  content: string
}

@Injectable()
export class LlmOrchestratorService {
  private readonly logger = new Logger(LlmOrchestratorService.name)

  constructor(
    private readonly advisorySearch: AdvisorySearchService,
    private readonly preprocessor: QueryPreprocessorService,
  ) { }

  private getGreetingReply(
    detectedScript: 'english' | 'urdu' | 'roman-urdu' | 'mixed',
  ): string {
    if (detectedScript === 'urdu') {
      return 'وعلیکم السلام! میں بی کے کے کا زرعی مشیر ہوں۔ میں آپ کی فصلوں، بیماریوں، اور زراعت کے حوالے سے کیا مدد کر سکتا ہوں؟'
    }
    if (detectedScript === 'roman-urdu') {
      return 'Walaikum Assalam! Main BKK ka agricultural advisor hoon. Main aapki faslon, bimarion aur ziraat ke hawaley se kya madad kar sakta hoon?'
    }
    return 'Hello! I am the BKK agricultural advisor. How can I help you with your crops, diseases, and farming today?'
  }

  private async callWithRetry(
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    tools: OpenAI.Chat.Completions.ChatCompletionTool[],
  ): Promise<OpenAI.Chat.Completions.ChatCompletion> {
    const MAX_ATTEMPTS = 2

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await client.chat.completions.create({
          model: MODEL_NAME,
          messages,
          tools,
          tool_choice: 'required',
          temperature: 0,
        })
      } catch (error: any) {
        const isToolUseFailure = error?.error?.code === 'tool_use_failed'

        if (isToolUseFailure && attempt < MAX_ATTEMPTS) {
          this.logger.warn(
            `Groq tool_use_failed (known formatting bug) on attempt ${attempt}/${MAX_ATTEMPTS}. ` +
            `Retrying. failed_generation: ${error?.error?.failed_generation ?? 'n/a'}`,
          )
          continue
        }

        if (isToolUseFailure) {
          this.logger.error(
            `Groq tool_use_failed persisted after ${MAX_ATTEMPTS} attempts. ` +
            `Giving up. failed_generation: ${error?.error?.failed_generation ?? 'n/a'}`,
          )
        }
        throw error
      }
    }

    throw new Error('callWithRetry exhausted attempts unexpectedly')
  }

  private extractBareCrop(query: string): string | null {
    let stripped = query.trim()

    // Strip "Tell me about..." prefixes/suffixes
    const prefixes = [/^tell me about /i, /^what is /i, /^mujhe /i, /^مجھے /i]
    const suffixes = [
      / ke baa?re( m(e|ei|ai)n?)? (batao(n)?|bata( )?hoon|batayen|bata d(e|ei)n)$/i,
      / کے بارے( میں| می)? (بتاؤ|بتاؤں|بتا ہوں|بتائیں|بتا دیں|بتا)$/,
      / کیا ہے$/,
      / کیا ہیں$/
    ]

    for (const p of prefixes) stripped = stripped.replace(p, '')
    for (const s of suffixes) stripped = stripped.replace(s, '')

    stripped = stripped.trim()
    if (!stripped) return null

    const lowerStripped = stripped.toLowerCase()

    const topicWords = [
      'diseases', 'disease', 'pests', 'pest', 'fertilizer', 'fertiliser',
      'fertilizers', 'fertilisers', 'irrigation', 'water', 'watering', 'treatment', 'treatments',
      'prevention', 'symptoms', 'spray', 'spraying', 'chemicals', 'chemical',
      'harvest', 'harvesting', 'sowing', 'planting', 'yield', 'production',
      'varieties', 'variety', 'seeds', 'seed', 'soil', 'weather',
      'fungicide', 'pesticide', 'herbicide', 'insecticide',
      'dosage', 'dose', 'application', 'control', 'management',
      // Livestock topic words
      'breeding', 'breed', 'feed', 'fodder', 'milk', 'care', 'housing', 'meat',
      'chara', 'doodh', 'nasal', 'kashi', 'dekh', 'bhaal', 'gosht',
      'خوراک', 'چارہ', 'دودھ', 'نسل', 'کشی', 'دیکھ', 'بھال', 'گوشت', 'رہائش',
      // Urdu topic words
      'بیماری', 'بیماریاں', 'کیڑے', 'کھاد', 'آبپاشی', 'علاج',
      'بوائی', 'فصل', 'پیداوار', 'بیج', 'سپرے', 'زہر',
      // Roman Urdu topic words
      'bimari', 'bimariyaan', 'keere', 'khaad', 'aabpaashi',
      'ilaj', 'bowaai', 'fasal', 'paidawar', 'beej', 'spray',
    ]

    const isTopic = topicWords.some(tw => lowerStripped.includes(tw))
    if (isTopic) return null

    // If it's multiple words and doesn't contain a topic word, it's a specific question, not a bare crop.
    if (lowerStripped.includes(' ')) return null

    return stripped
  }

  private isTopicWord(query: string): boolean {
    const topicWords = [
      'diseases', 'disease', 'pests', 'pest', 'fertilizer', 'fertiliser',
      'fertilizers', 'fertilisers', 'irrigation', 'water', 'watering', 'treatment', 'treatments',
      'prevention', 'symptoms', 'spray', 'spraying', 'chemicals', 'chemical',
      'harvest', 'harvesting', 'sowing', 'planting', 'yield', 'production',
      'varieties', 'variety', 'seeds', 'seed', 'soil', 'weather',
      'fungicide', 'pesticide', 'herbicide', 'insecticide',
      'dosage', 'dose', 'application', 'control', 'management',
      // Livestock topic words
      'breeding', 'breed', 'feed', 'fodder', 'milk', 'care', 'housing', 'meat',
      'chara', 'doodh', 'nasal', 'kashi', 'dekh', 'bhaal', 'gosht',
      'خوراک', 'چارہ', 'دودھ', 'نسل', 'کشی', 'دیکھ', 'بھال', 'گوشت', 'رہائش',
      // Urdu topic words
      'بیماری', 'بیماریاں', 'کیڑے', 'کھاد', 'آبپاشی', 'علاج',
      'بوائی', 'فصل', 'پیداوار', 'بیج', 'سپرے', 'زہر',
      // Roman Urdu topic words
      'bimari', 'bimariyaan', 'keere', 'khaad', 'aabpaashi',
      'ilaj', 'bowaai', 'fasal', 'paidawar', 'beej', 'spray',
    ]
    const lowerQuery = query.trim().toLowerCase()
    return topicWords.some(tw => lowerQuery.includes(tw))
  }

  private getClarifyingQuestion(
    query: string,
    detectedScript: 'english' | 'urdu' | 'roman-urdu' | 'mixed',
  ): string {
    const crop = query.trim()

    // Normalize to English using the dictionary so typos are resolved
    const { normalized } = this.preprocessor.preprocess(crop)
    const lowerNormalized = normalized.toLowerCase()

    const livestockTerms = [
      'buffalo', 'cow', 'sheep', 'goat', 'cattle', 'hen', 'poultry', 'chicken', 'camel', 'horse',
      'بھینس', 'بھینسوں', 'گائے', 'بھیڑ', 'بکری', 'بکریاں', 'مرغی', 'مرغیاں', 'اونٹ', 'گھوڑا', 'مال مویشی', 'جانور',
      'bhains', 'gaaye', 'bher', 'bakri', 'murghi', 'oont', 'janwar'
    ]

    const isLivestock = livestockTerms.some(term => lowerNormalized.includes(term) || crop.toLowerCase().includes(term))

    if (detectedScript === 'urdu') {
      if (isLivestock) {
        return `آپ ${crop} کے بارے میں کیا جاننا چاہتے ہیں؟\n\n• بیماریاں اور علاج\n• خوراک اور چارہ\n• دودھ کی پیداوار\n• نسل کشی\n• دیکھ بھال`
      }
      return `آپ ${crop} کے بارے میں کیا جاننا چاہتے ہیں؟\n\n• بیماریاں\n• کھاد\n• کیڑے مکوڑے\n• بوائی کا وقت\n• آبپاشی`
    }

    if (detectedScript === 'roman-urdu') {
      if (isLivestock) {
        return `Aap ${crop} ke baare mein kya jaanna chahte hain?\n\n• Bimariyaan aur ilaj\n• Khoraak aur chara\n• Doodh ki paidawar\n• Nasal kashi\n• Dekh bhaal`
      }
      return `Aap ${crop} ke baare mein kya jaanna chahte hain?\n\n• Bimariyaan\n• Khaad\n• Keere makoRe\n• Bowaai ka waqt\n• Aabpaashi`
    }

    if (isLivestock) {
      return `What would you like to know about ${crop}?\n\n• Diseases & Treatment\n• Feed & Fodder\n• Milk Production\n• Breeding\n• General Care`
    }
    return `What would you like to know about ${crop}?\n\n• Diseases\n• Fertilizer\n• Pests\n• Sowing date\n• Irrigation`
  }

  async respond(
    userMessage: string,
    history: HistoryMessage[] = [],
  ): Promise<{ reply: string; sources: string[]; bypassFallback?: boolean }> {
    try {
      const { original, normalized, detectedScript } =
        this.preprocessor.preprocess(userMessage)
      this.logger.log(
        `Script: ${detectedScript} | original: "${original}" | normalized: "${normalized}"`,
      )

      const historyMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] =
        history.map(h => ({
          role: h.role as 'user' | 'assistant',
          content: h.content,
        }))

      // Use original for Urdu/English (multilingual model handles these natively)
      // Use normalized for Roman Urdu (model doesn't understand Roman Urdu directly)
      const inputForLlm =
        detectedScript === 'roman-urdu' ? normalized : original

      let firstResponse
      try {
        firstResponse = await this.callWithRetry(
          [
            { role: 'system', content: SYSTEM_PROMPT },
            ...historyMessages,
            { role: 'user', content: inputForLlm },
          ],
          [SEARCH_TOOL, NO_SEARCH_TOOL],
        )
      } catch (error: any) {
        this.logger.error('LLM tool-call generation failed after retry', error)
        return {
          reply: 'Sorry, I could not process that. Please try rephrasing your question.',
          sources: [],
        }
      }

      const choice = firstResponse.choices[0]
      const toolCalls = choice.message.tool_calls

      if (!toolCalls || toolCalls.length === 0) {
        this.logger.warn(`Model bypassed tool for: "${userMessage}"`)
        return {
          reply:
            choice.message.content ?? 'Sorry, I could not generate a response.',
          sources: [],
        }
      }

      const toolCall = toolCalls[0]
      if (toolCall.type !== 'function') {
        return { reply: 'Unsupported tool type requested.', sources: [] }
      }

      if (toolCall.function.name === 'no_search_needed') {
        this.logger.log(
          `Model opted out of search: ${toolCall.function.arguments}`,
        )
        return {
          reply: this.getGreetingReply(detectedScript),
          sources: [],
          bypassFallback: true,
        }
      }

      // Option A: use preprocessor output as search term, not LLM extraction
      // Roman Urdu normalized to English for better vector search
      // Pure Urdu/English use original — code-switching degrades mpnet performance
      const baseQuery =
        detectedScript === 'roman-urdu' ? normalized : original
      const query = this.resolveQueryWithHistory(baseQuery, history)

      this.logger.log(`Searching advisory DB with: "${query}"`)

      const results = await this.advisorySearch.search(query, 3)

      // If query has no clear intent (bare crop name or generic "tell me about X"),
      // return a clarifying question instead of a random advisory chunk
      const bareCrop = this.extractBareCrop(original)
      if (bareCrop) {
        this.logger.log(`Bare topic query detected: "${query}" (crop: ${bareCrop}) — returning clarifying question`)
        return {
          reply: this.formatReply(this.getClarifyingQuestion(bareCrop, detectedScript)),
          sources: [],
          bypassFallback: true,  // Don't let the safety net overwrite this
        }
      }

      const langLabel =
        detectedScript === 'urdu'
          ? 'Urdu'
          : detectedScript === 'roman-urdu'
            ? 'Roman Urdu'
            : 'English'

      const langInstruction =
        detectedScript === 'english'
          ? `TRANSLATE ALL OF THE FOLLOWING INTO ENGLISH BEFORE RESPONDING. Your entire response must be in English only, even though the source material is in Urdu.\n\n`
          : detectedScript === 'roman-urdu'
            ? `CRITICAL INSTRUCTION: The farmer spoke in Roman Urdu. You MUST translate EVERYTHING into Roman Urdu before responding.

STRICT RULES:
1. Every single word in your response must use Latin script (a-z, A-Z)
2. ZERO Urdu script characters (Unicode range 0600-06FF) are allowed anywhere
3. This includes bullet point content — do NOT paste raw Urdu text
4. Translate the meaning of the advisory chunks into Roman Urdu words
5. If you cannot translate something, describe it in Roman Urdu words

Example of CORRECT behavior:
• Kangiari ki bimari — paton par zard rang ke chote chote dabbe nazar atay hain

Example of WRONG behavior (do NOT do this):
• Kangiari ki bimari — پتوں پر زرد رنگ کے چھوٹے چھوٹے دھبے

\n\n`
            : `جواب مکمل طور پر اردو میں دیں۔\n\n`

      const toolResultText =
        results.length > 0
          ? `[${langLabel} ONLY - ${langInstruction}` +
          `Here is relevant information from the BKK agricultural database to help answer the farmer's question. Use this as your primary source, and supplement with your own knowledge if needed:\n\n` +
          results
            .map(r => `[${r.cropTitle ?? 'Unknown crop'}]: ${r.text}`)
            .join('\n\n') +
          `]`
          : `[${langLabel} ONLY - ${langInstruction}No specific database results found. Answer from your own agricultural knowledge about Pakistani farming conditions.]`

      const sources = results.map(r =>
        r.cropTitle
          ? `${r.cropTitle} Advisory`
          : `Advisory #${r.id.slice(0, 8)}`,
      )

      let secondResponse
      try {
        secondResponse = await client.chat.completions.create({
          model: MODEL_NAME,
          temperature: 0,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...historyMessages,
            { role: 'user', content: inputForLlm },
            choice.message,
            {
              role: 'tool',
              tool_call_id: toolCall.id,
              content: toolResultText,
            },
          ],
        })
      } catch (error: any) {
        const isRateLimit = error?.error?.code === 'rate_limit_exceeded'
        this.logger.error(
          isRateLimit
            ? `Rate limit hit on answer-generation call. query: "${query}"`
            : `Answer-generation LLM call failed. query: "${query}"`,
          error,
        )
        return {
          reply: 'معلومات مل گئی ہیں لیکن ابھی جواب تیار نہیں ہو سکا۔ براہ کرم دوبارہ کوشش کریں۔',
          sources,
        }
      }

      const rawReply = secondResponse.choices[0].message.content
      return {
        reply: rawReply
          ? this.formatReply(rawReply, detectedScript)
          : 'Sorry, I could not generate a response.',
        sources,
      }
    } catch (error) {
      this.logger.error('LLM orchestration failed', error)
      throw error
    }
  }

  private resolveQueryWithHistory(
    currentQuery: string,
    history: HistoryMessage[],
  ): string {
    if (history.length === 0) return currentQuery

    // Check if last assistant message was a clarifying question
    // If so, treat the current message as a topic selection
    const lastAssistant = [...history]
      .reverse()
      .find(h => h.role === 'assistant')

    const lastUser = [...history]
      .reverse()
      .find(h => h.role === 'user')

    const wasClarifyingQuestion = lastAssistant?.content.includes('What would you like to know about') ||
      lastAssistant?.content.includes('کے بارے میں کیا جاننا چاہتے ہیں') ||
      lastAssistant?.content.includes('ke baare mein kya jaanna chahte hain')

    if (wasClarifyingQuestion && lastUser) {
      const bareCrop = this.extractBareCrop(lastUser.content)
      if (bareCrop) {
        const resolved = `${bareCrop} ${currentQuery}`
        this.logger.log(`Topic selection resolved: "${currentQuery}" → "${resolved}"`)
        return resolved
      }
    }

    // If the user just typed a topic word (e.g. "diseases", "breeding", "fertilizer")
    // look back in history for the last known crop
    if (this.isTopicWord(currentQuery)) {
      for (const h of [...history].reverse()) {
        if (h.role === 'user') {
          const pastCrop = this.extractBareCrop(h.content)
          if (pastCrop) {
            const resolved = `${pastCrop} ${currentQuery}`
            this.logger.log(`Bare topic follow-up resolved: "${currentQuery}" → "${resolved}"`)
            return resolved
          }
        }
      }
    }

    // Handle incomplete follow-up queries (its, this, that, and, etc.)
    const incompletePatterns = [
      /^and\b/i,
      /^what about\b/i,
      /^how about\b/i,
      /\bite?s\b/i,
      /\bthis\b/i,
      /\bthat\b/i,
      /^also\b/i,
      /^tell me more\b/i,
      /^more about\b/i,
      /^اور\b/,
      /\bاس کی\b/,
      /\bاس کے\b/,
      /\bیہ\b/,
    ]

    const isIncomplete = incompletePatterns.some(p => p.test(currentQuery.trim()))
    if (!isIncomplete) return currentQuery

    if (!lastUser) return currentQuery

    const resolved = `${lastUser.content} ${currentQuery}`
    this.logger.log(`Query resolved: "${currentQuery}" → "${resolved}"`)
    return resolved
  }

  private formatReply(
    text: string,
    detectedScript?: 'english' | 'urdu' | 'roman-urdu' | 'mixed'
  ): string {
    let processed = text

    // If Roman Urdu response contains Urdu script, the LLM failed to translate
    // Strip Urdu script characters and replace with a placeholder
    // This is a safety net — the prompt fix above should prevent most cases
    if (detectedScript === 'roman-urdu') {
      // Remove runs of Urdu script, preserving surrounding Latin text
      processed = processed.replace(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+/g, (match) => {
        // If the entire match is a known short term, transliterate it
        const knownTransliterations: Record<string, string> = {
          'گندم': 'gandum',
          'چاول': 'chawal',
          'کنگی': 'kangi',
          'تیلہ': 'tela',
          'دیمک': 'deemak',
          'کھاد': 'khad',
          'بیماری': 'bimari',
          'فصل': 'fasal',
          'پتوں': 'paton',
          'زرد': 'zard',
          'سپرے': 'spray',
        }
        return knownTransliterations[match.trim()] ?? '[...]'
      })
    }

    const lines = processed
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0)

    const seen = new Set<string>()
    const deduped = lines.filter(line => {
      const normalized = line
        .replace(/^[•\-\*]\s*/, '')
        .replace(/\*\*/g, '')
        .trim()
        .toLowerCase()
        .slice(0, 40)  // ← first 40 chars, not full line
      if (seen.has(normalized)) return false
      seen.add(normalized)
      return true
    })

    // Also enforce 6 bullet maximum
    let bulletCount = 0
    const limited = deduped.filter(line => {
      const isBullet = /^[•\-\*]/.test(line) || line.startsWith('\n•')
      if (isBullet) {
        bulletCount++
        return bulletCount <= 6
      }
      return true
    })

    return limited
      .join('\n')
      .replace(/^[\-\*]\s+/gm, '• ')
      .replace(/([^\n])\n(\*\*)/g, '$1\n\n$2')
      .replace(/(\*\*[^*]+\*\*:?)\s*(•)/g, '$1\n\n$2')
      .replace(/\s*•\s*/g, '\n\n• ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }
}
