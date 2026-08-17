import * as pg from 'pg'
import * as dotenv from 'dotenv'

dotenv.config()

const ownPool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const bkkPool = new pg.Pool({ connectionString: process.env.BKK_DATABASE_URL })

const BATCH_SIZE = 32  // Local model can handle larger batches than API

async function loadModel() {
  console.log('Loading embedding model...')
  const { pipeline } = await import('@xenova/transformers')
  const extractor = await pipeline(
    'feature-extraction',
    'Xenova/paraphrase-multilingual-mpnet-base-v2',
  )
  console.log('Model ready.\n')
  return extractor
}

async function embed(extractor: any, text: string): Promise<number[]> {
  const output = await extractor(text, { pooling: 'mean', normalize: true })
  return Array.from(output.data as Float32Array)
}

async function fetchBkkAdvisories() {
  const result = await bkkPool.query(`
    SELECT a.id, a.text, cc.title as crop_title
    FROM advisory a
    LEFT JOIN crop_calender cc ON cc.id = a.crop_calender_id
    WHERE a.active = 1
      AND a.text IS NOT NULL
      AND trim(a.text) != ''
    ORDER BY a.id
  `)
  return result.rows as { id: string; text: string; crop_title: string | null }[]
}

async function upsertEmbedding(
  advisoryId: string,
  cropTitle: string | null,
  text: string,
  embedding: number[],
) {
  await ownPool.query(`
    INSERT INTO advisory_embeddings
      (id, "bkkAdvisoryId", "cropTitle", text, embedding, "createdAt")
    VALUES
      (gen_random_uuid(), $1, $2, $3, $4::vector, now())
    ON CONFLICT ("bkkAdvisoryId")
    DO UPDATE SET
      embedding   = EXCLUDED.embedding,
      text        = EXCLUDED.text,
      "cropTitle" = EXCLUDED."cropTitle"
  `, [advisoryId, cropTitle, text, JSON.stringify(embedding)])
}

async function main() {
  const extractor = await loadModel()

  console.log('Fetching advisories from BKK database...')
  const advisories = await fetchBkkAdvisories()
  console.log(`Found ${advisories.length} total advisories.\n`)

  const existingRes = await ownPool.query(`SELECT "bkkAdvisoryId" FROM advisory_embeddings`)
  const existingSet = new Set(existingRes.rows.map((r: any) => r.bkkAdvisoryId))

  const toProcess = advisories.filter(a => !existingSet.has(a.id))
  
  console.log(`Already embedded: ${existingSet.size}`)
  console.log(`To process: ${toProcess.length}\n`)

  let processed = 0
  let failed = 0

  for (let i = 0; i < toProcess.length; i += BATCH_SIZE) {
    const batch = toProcess.slice(i, i + BATCH_SIZE)

    try {
      for (const row of batch) {
        const vector = await embed(extractor, row.text)
        await upsertEmbedding(row.id, row.crop_title, row.text, vector)
        processed++
      }

      const pct = ((processed / toProcess.length) * 100).toFixed(1)
      console.log(`Progress: ${processed}/${toProcess.length} (${pct}%) | Failed: ${failed}`)
    } catch (error) {
      failed += batch.length
      console.error(`Batch failed at index ${i}:`, error)
    }
  }

  console.log(`\n✓ Done. Embedded: ${processed} | Failed: ${failed}`)

  await ownPool.end()
  await bkkPool.end()
}

main().catch(err => {
  console.error('Fatal:', err)
  process.exit(1)
})
