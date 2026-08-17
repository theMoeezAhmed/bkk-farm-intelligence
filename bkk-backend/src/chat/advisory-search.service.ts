import { Injectable, Logger } from '@nestjs/common'
import { BkkPrismaService } from '../prisma/bkk-prisma.service'
import { PrismaService } from '../prisma/prisma.service'
import { EmbeddingService } from './embedding.service'
import { QueryPreprocessorService } from './query-preprocessor.service'

export interface AdvisoryResult {
  id: string
  text: string
  titleEng: string | null
  titleUrdu: string | null
  cropTitle: string | null
  score?: number
}

interface RawVectorResult {
  id: string
  text: string
  crop_title: string | null
  similarity: number
}

@Injectable()
export class AdvisorySearchService {
  private readonly logger = new Logger(AdvisorySearchService.name)
  private readonly FETCH_POOL_SIZE = 20


  constructor(
    private readonly bkkPrisma: BkkPrismaService,
    private readonly ownPrisma: PrismaService,
    private readonly embedding: EmbeddingService,
    private readonly preprocessor: QueryPreprocessorService,
  ) { }

  async search(query: string, limit = 3): Promise<AdvisoryResult[]> {
    const trimmed = query.trim()
    if (!trimmed) return []

    try {
      const vectorResults = await this.vectorSearch(trimmed, limit)
      if (vectorResults.length > 0) {
        this.logger.log(`Vector search: ${vectorResults.length} results for "${trimmed}"`)
        return vectorResults
      }
      this.logger.log(`Vector search empty, falling back to keyword for "${trimmed}"`)
    } catch (error) {
      this.logger.warn(`Vector search failed, falling back to keyword: ${(error as any)?.message}`)
    }

    return await this.keywordSearch(trimmed, limit)
  }

  private async vectorSearch(query: string, limit: number): Promise<AdvisoryResult[]> {
    const queryVector = await this.embedding.embed(query)

    // No similarity threshold in SQL — fetch a fixed pool ordered by
    // similarity and let the re-ranker decide relevance.
    // A hard threshold in SQL is wrong here because:
    // (a) correct content can score below the threshold (wheat aphid: 0.578)
    // (b) wrong content can score above it (garlic thrips: 0.635 for wheat query)
    // The re-ranker has better signal (keyword presence) than cosine distance alone.
    const POOL_SIZE = 60

    const rows = await this.ownPrisma.$queryRaw<RawVectorResult[]>`
      SELECT
        "bkkAdvisoryId" as id,
        text,
        "cropTitle" as crop_title,
        1 - (embedding <=> ${JSON.stringify(queryVector)}::vector) as similarity
      FROM advisory_embeddings
      WHERE embedding IS NOT NULL
      ORDER BY similarity DESC
      LIMIT ${POOL_SIZE}
    `

    if (rows.length === 0) return []

    const reranked = this.rerankByKeyword(rows, query)

    // After re-ranking, apply a floor only to non-keyword-matched results.
    // Keyword-matched rows pass through regardless of vector score —
    // keyword presence is stronger evidence than cosine distance.
    // Non-keyword rows need a minimum sco
    // re to avoid pure noise.
    const urduTerms = this.preprocessor.getUrduTermsFor(query)
    const hasKeywordStrategy = urduTerms.length > 0

    // Count keyword matches in the pool
    const keywordMatchCount = reranked.filter(r =>
      urduTerms.some(term => r.text.includes(term))
    ).length

    // If we have strong keyword coverage (>30% of pool matched),
    // raise the floor for non-keyword results significantly
    // This prevents stray low-relevance chunks from slipping through
    const KEYWORD_MATCHED_FLOOR = 0.0
    const VECTOR_ONLY_FLOOR = hasKeywordStrategy
      ? (keywordMatchCount > 10 ? 0.75 : 0.65)  // strong coverage → strict floor
      : 0.62                                       // no keyword strategy → normal floor

    const filtered = reranked.filter(r => {
      const hasKeyword = urduTerms.some(term => r.text.includes(term))
      if (hasKeyword) return r.similarity >= KEYWORD_MATCHED_FLOOR
      return r.similarity >= VECTOR_ONLY_FLOOR
    })

    if (filtered.length === 0) return []

    const topScore = filtered[0].similarity

    // After deduplication, before returning results:
    // Check if top result is genuinely relevant
    // If best score is below 0.65 and no keyword match fired,
    // log a warning — LLM may hallucinate from low-relevance context
    if (filtered.length > 0 && filtered[0].similarity < 0.65) {
      const hasAnyKeywordMatch = filtered.some(r =>
        urduTerms.some(term => r.text.includes(term))
      )
      if (!hasAnyKeywordMatch) {
        const warning = `[LOW_RELEVANCE] query: "${query}" | top score: ${filtered[0].similarity.toFixed(4)} | no keyword match | results may not answer the question`
        this.logger.warn(warning)
      }
    }

    return this.deduplicate(filtered, limit).map(r => ({
      id: r.id,
      text: r.text,
      titleEng: null,
      titleUrdu: null,
      cropTitle: r.crop_title,
      score: r.similarity,
    }))
  }

  private rerankByKeyword(
    rows: { id: string; text: string; crop_title: string | null; similarity: number }[],
    query: string,
  ): typeof rows {
    const urduTerms = this.preprocessor.getUrduTermsFor(query)

    // TERM_MAP has no coverage for this query at all —
    // this is the most important gap to track, since the re-ranker
    // is completely blind and vector similarity is the only signal.
    // Every occurrence of this log line is a candidate for TERM_MAP expansion.
    if (urduTerms.length === 0) {
      this.logger.warn(
        `[TERM_MAP_GAP] No Urdu terms found for query: "${query}" — ` +
        `vector-only retrieval, precision unverified. ` +
        `Add to TERM_MAP if this crop/topic is common.`
      )
      return rows
    }

    const matched: typeof rows = []
    const unmatched: typeof rows = []

    for (const row of rows) {
      const hasKeywordMatch = urduTerms.some(term => row.text.includes(term))
      if (hasKeywordMatch) {
        matched.push(row)
      } else {
        unmatched.push(row)
      }
    }

    if (matched.length > 0) {
      this.logger.log(
        `[TERM_MAP_HIT] query: "${query}" | ` +
        `terms: [${urduTerms.join(', ')}] | ` +
        `matched: ${matched.length}/${rows.length} chunks`
      )
    } else {
      // TERM_MAP has coverage but none of the retrieved chunks contained
      // the expected Urdu term — either wrong translation in TERM_MAP,
      // or the correct content wasn't retrieved by vector search.
      // Both cases need investigation.
      this.logger.warn(
        `[TERM_MAP_MISS] query: "${query}" | ` +
        `terms: [${urduTerms.join(', ')}] | ` +
        `0/${rows.length} chunks matched — wrong translation or content not in pool`
      )
    }

    return [...matched, ...unmatched]
  }

  private async keywordSearch(query: string, limit: number): Promise<AdvisoryResult[]> {
    const words = query.split(/\s+/).filter(w => w.length > 1)
    const searchTerms = words.length > 0 ? words : [query]

    const cropMatches = await this.bkkPrisma.advisory.findMany({
      where: {
        active: 1,
        text: { not: null },
        crop_calender: {
          is: {
            active: 1,
            OR: searchTerms.map(term => ({
              title: { contains: term, mode: 'insensitive' as const },
            })),
          },
        },
      },
      select: {
        id: true,
        text: true,
        title_eng: true,
        title_urdu: true,
        crop_calender: { select: { title: true } },
      },
      take: this.FETCH_POOL_SIZE,
      orderBy: { update_dt: 'desc' },
    })

    if (cropMatches.length > 0) {
      return this.deduplicate(
        cropMatches.map(r => ({
          id: r.id,
          text: r.text ?? '',
          crop_title: r.crop_calender?.title ?? null,
          similarity: 0,
        })),
        limit
      ).map(r => ({
        id: r.id,
        text: r.text,
        titleEng: null,
        titleUrdu: null,
        cropTitle: r.crop_title,
      }))
    }

    // Final fallback — direct text search
    const contentMatches = await this.bkkPrisma.advisory.findMany({
      where: {
        active: 1,
        text: { not: null },
        OR: searchTerms.flatMap(term => [
          { text: { contains: term, mode: 'insensitive' as const } },
          { title_eng: { contains: term, mode: 'insensitive' as const } },
          { title_urdu: { contains: term, mode: 'insensitive' as const } },
        ]),
      },
      select: {
        id: true,
        text: true,
        title_eng: true,
        title_urdu: true,
        crop_calender: { select: { title: true } },
      },
      take: limit,
      orderBy: { update_dt: 'desc' },
    })

    return contentMatches.map(r => ({
      id: r.id,
      text: r.text ?? '',
      titleEng: r.title_eng,
      titleUrdu: r.title_urdu,
      cropTitle: r.crop_calender?.title ?? null,
    }))
  }

  private deduplicate(
    rows: { id: string; text: string; crop_title: string | null; similarity: number }[],
    limit: number
  ): typeof rows {
    const seen = new Set<string>()
    const result: typeof rows = []

    for (const row of rows) {
      const fingerprint = (row.text ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80)

      if (!fingerprint || seen.has(fingerprint)) continue
      seen.add(fingerprint)
      result.push(row)
      if (result.length >= limit) break
    }

    return result
  }
}
