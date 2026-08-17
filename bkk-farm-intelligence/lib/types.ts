export type Locale = 'en' | 'ur' | 'roman-ur'

export type MessageRole = 'user' | 'assistant'

// Shape returned directly by the backend
export interface BackendMessage {
  id: string
  role: MessageRole
  content: string
  sources: string[]
  sessionId: string
  createdAt: string
}

export interface BackendSession {
  id: string
  title: string
  locale: string
  createdAt: string
  updatedAt: string
  messages: BackendMessage[]
}

// Shape used internally by frontend components
export interface ChatMessage {
  id: string
  role: MessageRole
  content: string
  timestamp: string
  sources?: string[]
}

export interface ChatSession {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: string
  updatedAt: string
}

export interface ChatRequest {
  message: string
  sessionId: string
  locale: Locale
  userId?: string
}

export interface ChatResponse {
  reply: string
  sessionId: string
  sources?: string[]
}
