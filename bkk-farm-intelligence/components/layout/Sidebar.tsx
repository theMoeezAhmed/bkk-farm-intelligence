'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { ChatSession } from '@/lib/types'
import { fetchAllSessions, deleteRemoteSession } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'

interface SidebarProps {
  locale: string
  currentSessionId: string
  onNewChat: () => void
  onSelectSession: (sessionId: string) => void
  isOpen: boolean
  onClose: () => void
  refreshTrigger: number
  token?: string
}

export default function Sidebar({
  locale,
  currentSessionId,
  onNewChat,
  onSelectSession,
  isOpen,
  onClose,
  refreshTrigger,
  token,
}: SidebarProps) {
  const { logout } = useAuth()
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setIsLoading(true)
      const data = await fetchAllSessions(token)
      if (!cancelled) {
        setSessions(data)
        setIsLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [refreshTrigger, token])

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    const success = await deleteRemoteSession(id, token)
    if (success) {
      setSessions(prev => prev.filter(s => s.id !== id))
      if (id === currentSessionId) onNewChat()
    }
  }

  const formatDate = (iso: string) => {
    const date = new Date(iso)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))
    if (days === 0) return 'Today'
    if (days === 1) return 'Yesterday'
    if (days < 7) return `${days} days ago`
    return date.toLocaleDateString()
  }

  const grouped = sessions.reduce<Record<string, ChatSession[]>>(
    (acc, session) => {
      const label = formatDate(session.updatedAt)
      if (!acc[label]) acc[label] = []
      acc[label].push(session)
      return acc
    },
    {}
  )

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 bg-black/30 z-20" onClick={onClose} />
      )}

      <aside
        className={cn(
          'fixed top-0 left-0 z-30',
          'h-full w-64',
          'bg-gray-50 border-r border-gray-200',
          'flex flex-col',
          'transition-transform duration-200 ease-in-out',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between px-4 h-14 border-b border-gray-200 flex-shrink-0">
          <a href={`/${locale}`} className="hover:opacity-80 transition-opacity" aria-label="Go to home">
            <Image src="/bkk-logo.png" alt="BKK" width={72} height={36} className="object-contain" priority />
          </a>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-200 transition-colors" aria-label="Close sidebar">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 text-gray-500">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-3 flex-shrink-0">
          <button
            onClick={() => { onNewChat(); onClose() }}
            className={cn(
              'w-full flex items-center gap-2 px-3 py-2.5 rounded-lg',
              'bg-bkk-green-600 hover:bg-bkk-green-700',
              'text-white text-sm font-medium',
              'transition-colors duration-150'
            )}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {isLoading ? (
            <p className="text-xs text-gray-400 text-center mt-8 px-4">Loading...</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-gray-400 text-center mt-8 px-4">
              Your conversations will appear here
            </p>
          ) : (
            Object.entries(grouped).map(([label, groupSessions]) => (
              <div key={label} className="mb-4">
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider px-2 py-1">
                  {label}
                </p>
                {groupSessions.map(session => (
                  <button
                    key={session.id}
                    onClick={() => { onSelectSession(session.id); onClose() }}
                    className={cn(
                      'w-full text-start px-3 py-2 rounded-lg mb-0.5',
                      'text-sm text-gray-700 hover:bg-gray-200',
                      'transition-colors duration-100 group',
                      'flex items-center justify-between gap-2',
                      currentSessionId === session.id ? 'bg-gray-200 font-medium' : ''
                    )}
                  >
                    <span className="truncate flex-1">{session.title}</span>
                    <span
                      onClick={(e) => handleDelete(e, session.id)}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-red-500 transition-opacity flex-shrink-0"
                      role="button"
                      aria-label="Delete chat"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3.5 h-3.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="p-4 border-t border-gray-200 flex-shrink-0 space-y-2">
          {token && (
            <button
              onClick={() => {
                logout()
                window.location.href = '/en/auth'
              }}
              className="w-full text-xs text-gray-500 hover:text-red-500 transition-colors text-center py-1"
            >
              Sign Out
            </button>
          )}
          <p className="text-[10px] text-gray-400 text-center">BKK Farm Intelligence</p>
        </div>
      </aside>
    </>
  )
}
