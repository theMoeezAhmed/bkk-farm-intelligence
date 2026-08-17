import { ChatRequest, ChatResponse, ChatSession, BackendSession } from './types'
import { mapBackendSession } from './mappers'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api'

export async function sendChatMessage(
  payload: ChatRequest,
  token?: string
): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE}/chat/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`Chat API error: ${res.status}`)
  return res.json()
}

export async function transcribeAudio(
  audioBlob: Blob,
  token?: string
): Promise<{ text: string }> {
  const formData = new FormData()
  // Add an extension so Multer/NestJS can process it properly
  formData.append('audio', audioBlob, 'recording.webm')

  const res = await fetch(`${API_BASE}/chat/transcribe`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  })

  if (!res.ok) {
    throw new Error(`Transcription failed: ${res.statusText}`)
  }

  return res.json()
}

export async function fetchSession(
  sessionId: string,
  token?: string
): Promise<ChatSession | null> {
  const res = await fetch(`${API_BASE}/chat/session/${sessionId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) return null
  const text = await res.text()
  if (!text) return null
  try {
    const data: BackendSession | null = JSON.parse(text)
    if (!data) return null
    return mapBackendSession(data)
  } catch {
    return null
  }
}

export async function fetchAllSessions(token?: string): Promise<ChatSession[]> {
  const res = await fetch(`${API_BASE}/chat/sessions`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) return []
  const data: BackendSession[] = await res.json()
  return data.map(mapBackendSession)
}

export async function deleteRemoteSession(
  sessionId: string,
  token?: string
): Promise<boolean> {
  const res = await fetch(`${API_BASE}/chat/session/${sessionId}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  return res.ok
}

export async function registerUser(email: string, password: string, name?: string) {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.message ?? 'Registration failed')
  }
  return res.json() as Promise<{ token: string; user: { id: string; email: string; name?: string } }>
}

export async function loginUser(email: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.message ?? 'Login failed')
  }
  return res.json() as Promise<{ token: string; user: { id: string; email: string; name?: string } }>
}

export async function getMe(token: string) {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Not authenticated')
  return res.json()
}
