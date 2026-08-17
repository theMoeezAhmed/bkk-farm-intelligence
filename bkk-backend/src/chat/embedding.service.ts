import { Injectable, Logger, OnModuleInit } from '@nestjs/common'

// Dynamically imported to avoid issues with NestJS module loading
// @xenova/transformers uses ES module internals
let pipeline: any = null

@Injectable()
export class EmbeddingService implements OnModuleInit {
  private readonly logger = new Logger(EmbeddingService.name)
  private extractor: any = null

  async onModuleInit() {
    await this.loadModel()
  }

  private async loadModel() {
    if (this.extractor) return

    this.logger.log('Loading local embedding model (first run downloads ~420MB)...')

    const { pipeline: createPipeline } = await import('@xenova/transformers')

    this.extractor = await createPipeline(
      'feature-extraction',
      'Xenova/paraphrase-multilingual-mpnet-base-v2',
    )

    this.logger.log('Embedding model loaded and ready.')
  }

  async embed(text: string): Promise<number[]> {
    if (!this.extractor) await this.loadModel()

    const output = await this.extractor(text, {
      pooling: 'mean',
      normalize: true,
    })

    // output.data is a Float32Array — convert to plain number[]
    return Array.from(output.data as Float32Array)
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    // Process sequentially — the model handles one at a time cleanly
    // Parallel calls on CPU don't help and can cause memory pressure
    const results: number[][] = []
    for (const text of texts) {
      results.push(await this.embed(text))
    }
    return results
  }
}
