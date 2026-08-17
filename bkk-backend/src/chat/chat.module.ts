import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { ChatController } from './chat.controller'
import { ChatService } from './chat.service'
import { AdvisorySearchService } from './advisory-search.service'
import { LlmOrchestratorService } from './llm-orchestrator.service'
import { QueryPreprocessorService } from './query-preprocessor.service'
import { EmbeddingService } from './embedding.service'
import { TranscriptionService } from './transcription.service'

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'bkk-dev-secret-change-in-production',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [ChatController],
  providers: [
    ChatService,
    LlmOrchestratorService,
    AdvisorySearchService,
    QueryPreprocessorService,
    EmbeddingService,
    TranscriptionService,
  ],
  exports: [EmbeddingService, TranscriptionService],
})
export class ChatModule {}
