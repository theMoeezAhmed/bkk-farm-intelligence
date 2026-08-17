import { Injectable, Logger } from '@nestjs/common'
import OpenAI, { toFile } from 'openai'
import * as dotenv from 'dotenv'

dotenv.config()

const groqClient = new OpenAI({
  baseURL: 'https://api.groq.com/openai/v1',
  apiKey: process.env.GROQ_API_KEY,
})

@Injectable()
export class TranscriptionService {
  private readonly logger = new Logger(TranscriptionService.name)

  private readonly PHONETIC_URDU_TO_ENGLISH: Record<string, string> = {
    'رائس': 'rice',
    'ڈیزیز': 'disease',
    'ڈیزیزز': 'diseases',
    'وہیٹ': 'wheat',
    'فرٹیلائزر': 'fertilizer',
    'پیسٹ': 'pest',
    'پیسٹس': 'pests',
    'ٹریٹمنٹ': 'treatment',
    'ایریگیشن': 'irrigation',
    'ہارویسٹ': 'harvest',
    'سوائل': 'soil',
    'کراپ': 'crop',
    'کراپس': 'crops',
    'یوریا': 'urea',
    'ڈی اے پی': 'DAP',
  }

  private readonly WHISPER_CORRECTIONS: Record<string, string> = {
    'we\'d': 'wheat',
    'heat': 'wheat',
    'week': 'wheat',
    'lease': 'disease',
    'the seas': 'diseases',
    'rice ease': 'rice disease',
    'fertilize her': 'fertilizer',
  }

  private readonly AGRI_TERMS = [
    'wheat', 'rice', 'cotton', 'sugarcane', 'mango', 'garlic', 'potato',
    'onion', 'maize', 'fertilizer', 'disease', 'pest', 'spray', 'crop',
    'irrigation', 'harvest', 'sowing', 'soil', 'urea', 'dap', 'mop',
    'fungicide', 'pesticide', 'herbicide', 'armyworm', 'aphid', 'termite',
  ]

  private fixPhoneticUrdu(text: string): string {
    let result = text
    for (const [urduPhonetic, english] of Object.entries(this.PHONETIC_URDU_TO_ENGLISH)) {
      result = result.replace(new RegExp(urduPhonetic, 'g'), english)
    }
    return result
  }

  private correctTranscription(text: string): string {
    let corrected = text
    for (const [mistake, fix] of Object.entries(this.WHISPER_CORRECTIONS)) {
      const regex = new RegExp(`\\b${mistake}\\b`, 'gi')
      corrected = corrected.replace(regex, fix)
    }
    return corrected
  }

  private normalizeTranscription(raw: string): string {
    const fixed = this.fixPhoneticUrdu(raw)
    const remainingUrdu = /[\u0600-\u06FF]/.test(fixed)
    if (!remainingUrdu) return fixed
    return fixed
  }

  private containsAgriTerms(text: string): boolean {
    const lower = text.toLowerCase()
    return this.AGRI_TERMS.some(term => lower.includes(term))
  }

  private looksHallucinated(text: string): boolean {
    const hasUrduScript = /[\u0600-\u06FF]/.test(text)
    const hasLatinScript = /[a-zA-Z]{3,}/.test(text)
    const wordCount = text.trim().split(/\s+/).length

    // Hallucination signals:
    // - No Urdu script (unexpected for Urdu speaker)
    // - Short unrelated English phrase
    // - Doesn't contain any known agricultural terms
    return (
      !hasUrduScript &&
      hasLatinScript &&
      wordCount < 8 &&
      !this.containsAgriTerms(text)
    )
  }

  private pickBetterTranscription(urduText: string, autoText: string): string {
    const hasUrduScript = (t: string) => /[\u0600-\u06FF]/.test(t)
    const hasLatinScript = (t: string) => /[a-zA-Z]{3,}/.test(t)

    // Auto result hallucinated — use Urdu forced result
    if (this.looksHallucinated(autoText) && hasUrduScript(urduText)) {
      this.logger.log(`STT picker: auto-detect hallucinated ("${autoText}"), using Urdu result`)
      return urduText
    }

    // Auto result contains meaningful English agricultural content
    if (hasLatinScript(autoText) && this.containsAgriTerms(autoText)) {
      this.logger.log(`STT picker: using auto-detect (English agricultural content)`)
      return autoText
    }

    // Auto result correctly detected Urdu script
    if (hasUrduScript(autoText)) {
      this.logger.log(`STT picker: using auto-detect (Urdu script)`)
      return autoText
    }

    // Default to Urdu forced result
    this.logger.log(`STT picker: defaulting to Urdu forced result`)
    return urduText
  }

  private async fixDevanagari(text: string): Promise<string> {
    const devanagariRegex = /[\u0900-\u097F]/
    if (!devanagariRegex.test(text)) return text

    this.logger.log('Devanagari detected — transliterating to Urdu script')
    const transliteration = await groqClient.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      messages: [
        {
          role: 'system',
          content: 'You are a script converter. Convert the following Hindi (Devanagari) text into Urdu script (Nastaliq). Do NOT translate the meaning, just transliterate the sounds. Output ONLY the Urdu text, no other words or punctuation.',
        },
        { role: 'user', content: text },
      ],
      temperature: 0,
    })
    const result = transliteration.choices[0]?.message?.content?.trim() || text
    this.logger.log(`Transliteration complete: "${result}"`)
    return result
  }

  async transcribeAudio(fileBuffer: Buffer, filename: string): Promise<{ text: string }> {
    try {
      this.logger.log(`Transcribing: ${filename}`)

      if (fileBuffer.length < 32000) {
        this.logger.warn('Audio clip too short — likely to produce gibberish')
        throw new Error('Audio too short. Please hold the microphone and speak clearly.')
      }

      // Two parallel calls:
      // Call 1 — forced Urdu: perfect for Urdu speakers, phonetic for English
      // Call 2 — auto-detect with bilingual prompt: better for English speakers
      // Picker selects the better result based on content analysis
      const [urduResult, autoResult] = await Promise.all([
        groqClient.audio.transcriptions.create({
          file: await toFile(fileBuffer, filename),
          model: 'whisper-large-v3',
          language: 'ur',
          temperature: 0,
          prompt: 'گندم، چاول، کپاس، کماد، آم، کھاد، یوریا، بیماری، سپرے، فصل، بھینس، گائے، لہسن، آلو، پیاز، مکئی، کنگی، تیلہ، دیمک',
        }),
        groqClient.audio.transcriptions.create({
          file: await toFile(fileBuffer, filename),
          model: 'whisper-large-v3-turbo',
          temperature: 0,
          // Pure English prompt — primes for English transcription
          prompt: 'wheat, rice, garlic, potato, onion, maize, cotton, sugarcane, mango, fertilizer, urea, DAP, MOP, pesticide, fungicide, irrigation, disease, rust, aphid, termite, armyworm, sowing, harvest, crop, soil, spray',
        }),
      ])

      let urduText = urduResult.text
      let autoText = autoResult.text

      this.logger.log(`STT urdu-forced: "${urduText}"`)
      this.logger.log(`STT auto-detect: "${autoText}"`)

      // Fix Devanagari in both results (Whisper sometimes outputs Hindi script)
      urduText = await this.fixDevanagari(urduText)
      autoText = await this.fixDevanagari(autoText)

      // Pick the better result
      let text = this.pickBetterTranscription(urduText, autoText)

      // Apply corrections
      text = this.correctTranscription(text)
      text = this.normalizeTranscription(text)

      this.logger.log(`STT final: "${text}"`)
      return { text }
    } catch (error) {
      this.logger.error('Audio transcription failed', error)
      throw new Error('Failed to transcribe audio')
    }
  }
}
