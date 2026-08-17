import { BackendMessage, BackendSession, ChatMessage, ChatSession } from './types'

export function mapBackendMessage(msg: BackendMessage): ChatMessage {
  return {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    timestamp: msg.createdAt,
    sources: msg.sources,
  }
}

export function mapBackendSession(session: BackendSession): ChatSession {
  return {
    id: session.id,
    title: session.title,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    messages: session.messages.map(mapBackendMessage),
  }
}
