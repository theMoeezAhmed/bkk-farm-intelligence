'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { v4 as uuidv4 } from 'uuid'
import Image from 'next/image'
import { sendChatMessage } from '@/lib/api'
import { playTTS } from '@/lib/tts'
import { ChatMessage, ChatSession, Locale } from '@/lib/types'
import InputBar from './InputBar'
import MessageBubble from './MessageBubble'
import TypingIndicator from './TypingIndicator'
import VoiceMode from '../voice/VoiceMode'

interface ChatWindowProps {
  locale: string
  session: ChatSession
  onSessionUpdate: (session: ChatSession) => void
  token?: string
  userId?: string
  userName?: string  // ← add
}

export default function ChatWindow({
  locale,
  session,
  onSessionUpdate,
  token,
  userId,
  userName,
}: ChatWindowProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(session.messages)
  const [isLoading, setIsLoading] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [isVoiceMode, setIsVoiceMode] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMessages(session.messages ?? [])
    setIsLoading(false)
  }, [session.id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  const handleSend = async (content: string, isVoiceQuery?: boolean) => {
    const userMessage: ChatMessage = {
      id: uuidv4(),
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    }

    const updatedMessages = [...messages, userMessage]
    setMessages(updatedMessages)
    setIsLoading(true)

    try {
      const response = await sendChatMessage(
        {
          message: content,
          sessionId: session.id,
          locale: locale as Locale,
          userId: userId ?? undefined,
        },
        token ?? undefined
      )

      const assistantMessage: ChatMessage = {
        id: uuidv4(),
        role: 'assistant',
        content: response.reply,
        timestamp: new Date().toISOString(),
        sources: response.sources,
      }

      const finalMessages = [...updatedMessages, assistantMessage]
      setMessages(finalMessages)

      const title = messages.length === 0
        ? (content.length > 40 ? content.slice(0, 40).trimEnd() + '...' : content)
        : session.title

      onSessionUpdate({
        ...session,
        title,
        messages: finalMessages,
        updatedAt: new Date().toISOString(),
      })

      if (isVoiceQuery) {
        // Detect if the response contains Urdu script (Nastaliq/Arabic block)
        // Roman Urdu will return false and fall back to English, which is acceptable for now.
        const isUrduScript = /[\u0600-\u06FF]/.test(response.reply)
        
        try {
          const success = await playTTS(response.reply, isUrduScript)
          if (!success) {
            setToastMessage('Voice readout not available in your language on this device.')
            setTimeout(() => setToastMessage(null), 4000)
          }
        } catch (audioError) {
          console.error('Failed to generate or play audio:', audioError)
        }
      }
    } catch {
      const errorMessage: ChatMessage = {
        id: uuidv4(),
        role: 'assistant',
        content: 'Something went wrong. Please try again.',
        timestamp: new Date().toISOString(),
      }
      setMessages([...updatedMessages, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  // Extract first name for a cleaner greeting
  const firstName = userName?.split(' ')[0]

  // Callback for VoiceMode: receives completed user+assistant message pair
  const handleVoiceSend = useCallback((userText: string, assistantReply: string, sources?: string[]) => {
    const userMessage: ChatMessage = {
      id: uuidv4(),
      role: 'user',
      content: userText,
      timestamp: new Date().toISOString(),
    }
    const assistantMessage: ChatMessage = {
      id: uuidv4(),
      role: 'assistant',
      content: assistantReply,
      timestamp: new Date().toISOString(),
      sources,
    }

    setMessages(prev => {
      const updated = [...prev, userMessage, assistantMessage]

      const title = prev.length === 0
        ? (userText.length > 40 ? userText.slice(0, 40).trimEnd() + '...' : userText)
        : session.title

      onSessionUpdate({
        ...session,
        title,
        messages: updated,
        updatedAt: new Date().toISOString(),
      })

      return updated
    })
  }, [session, onSessionUpdate])

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-6">
        <div className="max-w-3xl mx-auto">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center gap-2 px-4">
              <Image
                src="/bkk-logo.png"
                alt="BKK"
                width={90}
                height={90}
                className="object-contain mb-2"
                priority
              />
              <h2 className="text-xl font-semibold text-gray-800">
                {firstName
                  ? `Welcome, ${firstName}!`
                  : 'Welcome to BKK Farm Intelligence'
                }
              </h2>
              <p className="text-sm text-gray-500 max-w-sm">
                Ask anything about farming, crops, livestock, or diseases.
              </p>
            </div>
          )}

          {messages.map(message => (
            <MessageBubble
              key={message.id}
              message={message}
              userName={userName}
            />
          ))}

          {isLoading && <TypingIndicator />}
          <div ref={bottomRef} />
        </div>
      </div>

      <InputBar onSend={handleSend} disabled={isLoading} token={token} />

      {/* Floating Voice Mode button */}
      <button
        onClick={() => setIsVoiceMode(true)}
        className="fixed bottom-24 right-6 w-14 h-14 rounded-full bg-bkk-green-600 hover:bg-bkk-green-700 text-white shadow-lg shadow-bkk-green-600/30 flex items-center justify-center transition-all duration-200 hover:scale-105 z-40"
        aria-label="Enter voice mode"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
          <path d="M8.25 4.5a3.75 3.75 0 117.5 0v8.25a3.75 3.75 0 11-7.5 0V4.5z" />
          <path d="M6 10.5a.75.75 0 01.75.75v1.5a5.25 5.25 0 1010.5 0v-1.5a.75.75 0 011.5 0v1.5a6.751 6.751 0 01-6 6.709v2.291h3a.75.75 0 010 1.5h-7.5a.75.75 0 010-1.5h3v-2.291a6.751 6.751 0 01-6-6.709v-1.5A.75.75 0 016 10.5z" />
        </svg>
      </button>

      {/* Voice Mode Overlay */}
      <VoiceMode
        isOpen={isVoiceMode}
        onClose={() => setIsVoiceMode(false)}
        onSend={handleVoiceSend}
        locale={locale}
        token={token}
        sessionId={session.id}
        userId={userId}
      />

      {toastMessage && (
        <div className="absolute bottom-24 left-1/2 transform -translate-x-1/2 bg-gray-800 text-white px-4 py-2 rounded-lg shadow-lg text-sm z-50">
          {toastMessage}
        </div>
      )}
    </div>
  )
}
