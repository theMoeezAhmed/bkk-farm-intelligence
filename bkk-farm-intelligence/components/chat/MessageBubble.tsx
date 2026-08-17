'use client'

import { useState, useCallback, useMemo } from 'react'
import { ChatMessage } from '@/lib/types'
import { cn } from '@/lib/utils'
import Image from 'next/image'
import ReactMarkdown from 'react-markdown'
import { playTTSWithCallbacks, pauseTTS, resumeTTS, stopTTS } from '@/lib/tts'

interface MessageBubbleProps {
  message: ChatMessage
  userName?: string
}

type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused'

// Strip markdown syntax before passing to TTS
// Bold markers, bullets, and headings sound wrong when read aloud
function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')   // **bold** → bold
    .replace(/^#{1,6}\s+/gm, '')        // # headings
    .replace(/^[•\-\*]\s+/gm, '')       // bullets
    .replace(/\n{2,}/g, '. ')           // double newlines → pause
    .replace(/\n/g, ' ')                // single newlines → space
    .trim()
}

export default function MessageBubble({ message, userName }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const initial = userName ? userName.charAt(0).toUpperCase() : 'U'
  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle')
  const [noVoiceError, setNoVoiceError] = useState(false)
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(-1)

  const isUrduScript = /[\u0600-\u06FF]/.test(message.content)
  
  const { segments, cleanSegments } = useMemo(() => {
    if (!message.content) return { segments: [], cleanSegments: [] };
    
    // Split by double newline or before bullets/dashes
    const rawSegments = message.content.split(/(?=\n[•\-\*]\s|\n\n)/).map(s => s.trim()).filter(Boolean);
    const cleans = rawSegments.map(seg => stripMarkdown(seg));
    
    return { segments: rawSegments, cleanSegments: cleans };
  }, [message.content]);

  const handlePlay = useCallback(async () => {
    setNoVoiceError(false)
    setPlaybackState('loading')

    const started = await playTTSWithCallbacks(
      cleanSegments,
      isUrduScript,
      () => {
        setPlaybackState('idle')
        setActiveSegmentIndex(-1)
      },
      () => {
        setPlaybackState('idle')
        setNoVoiceError(true)
        setActiveSegmentIndex(-1)
      },
      (segmentIndex) => {
        setActiveSegmentIndex(segmentIndex)
      }
    )

    if (started) {
      setPlaybackState('playing')
    } else {
      setPlaybackState('idle')
      setNoVoiceError(true)
    }
  }, [cleanSegments, isUrduScript])

  const handlePause = useCallback(() => {
    pauseTTS()
    setPlaybackState('paused')
  }, [])

  const handleResume = useCallback(() => {
    resumeTTS()
    setPlaybackState('playing')
  }, [])

  const handleStop = useCallback(() => {
    stopTTS()
    setPlaybackState('idle')
    setActiveSegmentIndex(-1)
  }, [])

  return (
    <div
      className={cn(
        'flex w-full mb-4 min-w-0',
        isUser ? 'justify-end' : 'justify-start'
      )}
    >
      {!isUser && (
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center me-3 mt-1 overflow-hidden">
          <Image src="/bkk-logo.png" alt="BKK" width={28} height={28} className="object-contain" />
        </div>
      )}

      <div className="flex flex-col max-w-[75%] min-w-0 gap-1">
        {message.content && (
          <div
            dir="auto"
            className={cn(
              'rounded-2xl px-4 py-3 text-sm leading-relaxed break-words transition-all duration-300',
              isUser
                ? 'bg-bkk-green-600 text-white rounded-br-sm'
                : 'bg-gray-100 text-gray-800 rounded-bl-sm',
            )}
          >
            {isUser ? (
              message.content
            ) : (
              <>
                {segments.map((segment, idx) => (
                  <div 
                    key={idx}
                    className={cn(
                      "transition-colors duration-200 rounded px-1 -mx-1",
                      (playbackState === 'playing' || playbackState === 'paused') && idx === activeSegmentIndex 
                        ? "bg-bkk-green-100 text-bkk-green-800" 
                        : ""
                    )}
                  >
                    <ReactMarkdown
                      components={{
                        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                        strong: ({ children }) => <strong className="font-semibold text-gray-900">{children}</strong>,
                        ul: ({ children }) => <ul className="mt-1 mb-2 space-y-1 last:mb-0">{children}</ul>,
                        li: ({ children }) => (
                          <li className="flex gap-2">
                            <span className="mt-1 flex-shrink-0 w-1.5 h-1.5 rounded-full bg-bkk-green-600 inline-block" />
                            <span>{children}</span>
                          </li>
                        ),
                        ol: ({ children }) => <ol className="mt-1 mb-2 space-y-1 list-decimal list-inside last:mb-0">{children}</ol>,
                        h3: ({ children }) => <h3 className="font-semibold text-gray-900 mt-2 mb-1">{children}</h3>,
                      }}
                    >
                      {segment}
                    </ReactMarkdown>
                  </div>
                ))}

                {/* Playback controls */}
                <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-200">
                  {playbackState === 'idle' && (
                    <button
                      onClick={handlePlay}
                      className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-bkk-green-600 transition-colors"
                      aria-label="Listen to this message"
                    >
                      {/* Play icon */}
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                      </svg>
                      Listen
                    </button>
                  )}

                  {playbackState === 'loading' && (
                    <span className="flex items-center gap-1.5 text-xs text-gray-400">
                      <svg className="w-4 h-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      Loading...
                    </span>
                  )}

                  {playbackState === 'playing' && (
                    <>
                      <button
                        onClick={handlePause}
                        className="flex items-center gap-1.5 text-xs text-bkk-green-600 hover:text-bkk-green-700 transition-colors"
                        aria-label="Pause"
                      >
                        {/* Pause icon */}
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                          <path d="M5.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75A.75.75 0 007.25 3h-1.5zM12.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75h-1.5z" />
                        </svg>
                        Pause
                      </button>
                      <button
                        onClick={handleStop}
                        className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-500 transition-colors"
                        aria-label="Stop"
                      >
                        {/* Stop icon */}
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                          <path d="M5.25 3A2.25 2.25 0 003 5.25v9.5A2.25 2.25 0 005.25 17h9.5A2.25 2.25 0 0017 14.75v-9.5A2.25 2.25 0 0014.75 3h-9.5z" />
                        </svg>
                        Stop
                      </button>
                    </>
                  )}

                  {playbackState === 'paused' && (
                    <>
                      <button
                        onClick={handleResume}
                        className="flex items-center gap-1.5 text-xs text-bkk-green-600 hover:text-bkk-green-700 transition-colors"
                        aria-label="Resume"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                          <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                        </svg>
                        Resume
                      </button>
                      <button
                        onClick={handleStop}
                        className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-500 transition-colors"
                        aria-label="Stop"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                          <path d="M5.25 3A2.25 2.25 0 003 5.25v9.5A2.25 2.25 0 005.25 17h9.5A2.25 2.25 0 0017 14.75v-9.5A2.25 2.25 0 0014.75 3h-9.5z" />
                        </svg>
                        Stop
                      </button>
                    </>
                  )}

                  {noVoiceError && (
                    <span className="text-xs text-red-400">
                      {isUrduScript
                        ? 'Voice not available in Urdu on this device'
                        : 'Voice playback unavailable'}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        <span className={cn('text-[10px] text-gray-400', isUser ? 'text-end' : 'text-start')}>
          {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {isUser && (
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-bkk-yellow-500 flex items-center justify-center ms-3 mt-1">
          <span className="text-white text-xs font-bold">{initial}</span>
        </div>
      )}
    </div>
  )
}
