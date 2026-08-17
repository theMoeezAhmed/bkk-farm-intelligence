import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { LlmOrchestratorService } from './llm-orchestrator.service'
import { CreateMessageDto } from './dto/chat.dto'

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly llmOrchestrator: LlmOrchestratorService,
  ) {}

  async handleMessage(dto: CreateMessageDto) {
    const { message, sessionId, locale = 'en' } = dto

    let session = await this.prisma.chatSession.findUnique({
      where: { id: sessionId },
    })

    if (!session) {
      session = await this.prisma.chatSession.create({
        data: {
          id: sessionId,
          title: this.generateTitle(message),
          locale,
          userId: dto.userId ?? null,
        },
      })
    }

    // Fetch last 6 messages (3 exchanges) for context window
    // Ordered ascending so the conversation flows correctly
    const recentMessages = await this.prisma.chatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: 'desc' },
      take: 6,
    })
    const history = recentMessages.reverse()

    await this.prisma.chatMessage.create({
      data: {
        role: 'user',
        content: message,
        sessionId: session.id,
      },
    })

    const raw = await this.llmOrchestrator.respond(message, history)

    const { reply, sources, bypassFallback } = raw

    await this.prisma.chatMessage.create({
      data: {
        role: 'assistant',
        content: reply,
        sources,
        sessionId: session.id,
      },
    })

    return {
      reply,
      sessionId: session.id,
      sources,
    }
  }

  async getSession(sessionId: string) {
    return this.prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    })
  }

  async getAllSessions() {
    return this.prisma.chatSession.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: 'asc' },
        },
      },
    })
  }

  async getUserSessions(userId: string) {
    return this.prisma.chatSession.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: 'asc' },
        },
      },
    })
  }

  async deleteSession(sessionId: string) {
    return this.prisma.chatSession.delete({
      where: { id: sessionId },
    })
  }

  private generateTitle(message: string): string {
    return message.length > 40
      ? message.slice(0, 40).trimEnd() + '...'
      : message
  }
}
