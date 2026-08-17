'use client'

import { useState, KeyboardEvent, useRef, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { transcribeAudio } from '@/lib/api'

interface InputBarProps {
  onSend: (message: string, isVoiceQuery?: boolean) => void
  disabled?: boolean
  token?: string
}

export default function InputBar({ onSend, disabled, token }: InputBarProps) {
  const [value, setValue] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [isVoiceInput, setIsVoiceInput] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`
  }, [value])

  const handleSend = () => {
    const trimmed = value.trim()
    if (!trimmed || disabled || isTranscribing) return
    onSend(trimmed, isVoiceInput)
    setValue('')
    setIsVoiceInput(false)
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const startRecording = async () => {
    try {
      window.speechSynthesis?.cancel() // Stop bot from talking
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
        }
      })
      
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm') 
          ? 'audio/webm' 
          : 'audio/mp4'

      const mediaRecorder = new MediaRecorder(stream, { 
        mimeType,
        audioBitsPerSecond: 128000,
      })
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType })
        setIsTranscribing(true)
        
        try {
          const { text } = await transcribeAudio(audioBlob, token)
          if (text && text.trim().length > 0) {
            setValue(prev => (prev ? prev + ' ' + text.trim() : text.trim()))
            setIsVoiceInput(true)
          } else {
            alert('No speech detected. Please try again.')
          }
        } catch (error) {
          console.error('Transcription failed:', error)
          alert('Failed to transcribe audio. Please try again.')
        } finally {
          setIsTranscribing(false)
          // Stop all audio tracks
          stream.getTracks().forEach(track => track.stop())
        }
      }

      mediaRecorder.start()
      setIsRecording(true)
    } catch (error) {
      console.error('Microphone access denied:', error)
      alert('Microphone access is required to use the voice feature.')
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording()
    } else {
      startRecording()
    }
  }

  return (
    <div className="border-t border-gray-200 bg-white px-4 py-3">
      <div className="flex items-end gap-2 max-w-3xl mx-auto">
        <button
          onClick={toggleRecording}
          disabled={disabled || isTranscribing}
          aria-label={isRecording ? 'Stop recording' : 'Start recording'}
          className={cn(
            'flex-shrink-0 h-11 w-11 rounded-xl flex items-center justify-center transition-all duration-200',
            isRecording 
              ? 'bg-red-100 text-red-600 animate-pulse border border-red-300' 
              : 'bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-gray-700',
            'disabled:opacity-40 disabled:cursor-not-allowed'
          )}
        >
          {isTranscribing ? (
            <svg className="animate-spin h-5 w-5 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M8.25 4.5a3.75 3.75 0 117.5 0v8.25a3.75 3.75 0 11-7.5 0V4.5z" />
              <path d="M6 10.5a.75.75 0 01.75.75v1.5a5.25 5.25 0 1010.5 0v-1.5a.75.75 0 011.5 0v1.5a6.751 6.751 0 01-6 6.709v2.291h3a.75.75 0 010 1.5h-7.5a.75.75 0 010-1.5h3v-2.291a6.751 6.751 0 01-6-6.709v-1.5A.75.75 0 016 10.5z" />
            </svg>
          )}
        </button>

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => {
            window.speechSynthesis?.cancel() // Stop bot from talking when user types
            setValue(e.target.value)
            setIsVoiceInput(false)
          }}
          onKeyDown={handleKeyDown}
          placeholder={isRecording ? 'Listening...' : isTranscribing ? 'Transcribing...' : 'Ask about crops, livestock, diseases...'}
          disabled={disabled || isRecording || isTranscribing}
          rows={1}
          className={cn(
            'flex-1 resize-none rounded-xl border border-gray-200 px-4 py-3',
            'text-sm text-gray-800 placeholder:text-gray-400',
            'focus:outline-none focus:ring-2 focus:ring-bkk-green-500',
            'disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-50',
            'overflow-y-auto leading-relaxed no-scrollbar'
          )}
        />
        
        <button
          onClick={handleSend}
          disabled={disabled || !value.trim() || isTranscribing}
          aria-label="Send"
          className={cn(
            'flex-shrink-0 h-11 w-11 rounded-xl',
            'bg-bkk-green-600 hover:bg-bkk-green-700',
            'flex items-center justify-center',
            'transition-colors duration-150',
            'disabled:opacity-40 disabled:cursor-not-allowed'
          )}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-5 h-5 text-white rtl:-scale-x-100"
          >
            <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
          </svg>
        </button>
      </div>
    </div>
  )
}
