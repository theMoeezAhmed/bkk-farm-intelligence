'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { v4 as uuidv4 } from 'uuid'
import { ChatSession } from '@/lib/types'
import { fetchSession } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import Header from './Header'
import Sidebar from './Sidebar'
import ChatWindow from '../chat/ChatWindow'

interface AppShellProps {
  locale: string
  sessionId: string
}

function createEmptySession(id: string): ChatSession {
  const now = new Date().toISOString()
  return { id, title: 'New Chat', messages: [], createdAt: now, updatedAt: now }
}

export default function AppShell({ locale, sessionId }: AppShellProps) {
  const router = useRouter()
  const { token, user } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [currentSession, setCurrentSession] = useState<ChatSession>(
    () => createEmptySession(sessionId)
  )
  const [sidebarRefresh, setSidebarRefresh] = useState(0)
  const [isLoadingSession, setIsLoadingSession] = useState(true)

  // Redirect to a fresh UUID on mount if sessionId is "new"
  // This handles the post-login redirect landing on /chat/new
  useEffect(() => {
    if (sessionId === 'new') {
      router.replace(`/${locale}/chat/${uuidv4()}`)
    }
  }, [sessionId, locale, router])

  useEffect(() => {
    if (sessionId === 'new') return

    let cancelled = false

    async function load() {
      setIsLoadingSession(true)
      const existing = await fetchSession(sessionId, token ?? undefined)
      if (!cancelled) {
        setCurrentSession(existing ?? createEmptySession(sessionId))
        setIsLoadingSession(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [sessionId, token])

  useEffect(() => {
    document.title = currentSession.title === 'New Chat'
      ? 'BKK Farm Intelligence'
      : `${currentSession.title} | BKK Farm Intelligence`
  }, [currentSession.title])

  const handleNewChat = useCallback(() => {
    router.push(`/${locale}/chat/${uuidv4()}`)
  }, [locale, router])

  const handleSelectSession = useCallback((id: string) => {
    router.push(`/${locale}/chat/${id}`)
  }, [locale, router])

  const handleSessionUpdate = useCallback((updated: ChatSession) => {
    setCurrentSession(updated)
    setSidebarRefresh(n => n + 1)
  }, [])

  if (sessionId === 'new' || isLoadingSession) {
    return (
      <div className="flex items-center justify-center h-screen w-full bg-white">
        <p className="text-sm text-gray-400">Loading...</p>
      </div>
    )
  }

  return (
    <div className="relative flex flex-col h-screen w-full overflow-hidden bg-white">
      <Header
        locale={locale}
        onToggleSidebar={() => setSidebarOpen(prev => !prev)}
        isSidebarOpen={sidebarOpen}
      />

      <div className="flex-1 overflow-hidden">
        <ChatWindow
          key={currentSession.id}
          locale={locale}
          session={currentSession}
          onSessionUpdate={handleSessionUpdate}
          token={token ?? undefined}
          userId={user?.id ?? undefined}
          userName={user?.name ?? undefined}
        />
      </div>

      <Sidebar
        locale={locale}
        currentSessionId={currentSession.id}
        onNewChat={handleNewChat}
        onSelectSession={handleSelectSession}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        refreshTrigger={sidebarRefresh}
        token={token ?? undefined}
      />
    </div>
  )
}
