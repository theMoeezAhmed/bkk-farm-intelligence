'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { transcribeAudio, sendChatMessage } from '@/lib/api'
import { playTTSWithCallbacks, stopTTS } from '@/lib/tts'
import { createVAD, VADHandle } from '@/lib/vad'
import { Locale } from '@/lib/types'
import AnimatedOrb from './AnimatedOrb'

type VoiceState = 'idle' | 'listening' | 'processing' | 'speaking'

interface VoiceModeProps {
  isOpen: boolean
  onClose: () => void
  onSend: (message: string, response: string, sources?: string[]) => void
  locale: string
  token?: string
  sessionId: string
  userId?: string
}

// Strip markdown for TTS (same logic as MessageBubble)
function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[•\-\*]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .trim()
}

export default function VoiceMode({
  isOpen,
  onClose,
  onSend,
  locale,
  token,
  sessionId,
  userId,
}: VoiceModeProps) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [amplitude, setAmplitude] = useState(0)
  const [statusText, setStatusText] = useState('')
  const [errorText, setErrorText] = useState<string | null>(null)
  const [lastTranscript, setLastTranscript] = useState<string | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const vadRef = useRef<VADHandle | null>(null)

  // Cleanup everything on close
  useEffect(() => {
    if (!isOpen) {
      cleanupAll()
      setVoiceState('idle')
      setAmplitude(0)
      setStatusText('')
      setErrorText(null)
      setLastTranscript(null)
    } else {
      // Auto-start listening when voice mode opens
      startListening()
    }
  }, [isOpen])

  // Cleanup on unmount
  useEffect(() => {
    return () => cleanupAll()
  }, [])

  const cleanupAll = useCallback(() => {
    vadRef.current?.cleanup()
    vadRef.current = null
    mediaRecorderRef.current?.stop()
    mediaRecorderRef.current = null
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    stopTTS()
  }, [])

  const startListening = useCallback(async () => {
    setErrorText(null)
    setLastTranscript(null)

    try {
      // Reuse existing stream or create new one
      if (!streamRef.current || streamRef.current.getTracks().every(t => t.readyState === 'ended')) {
        streamRef.current = await navigator.mediaDevices.getUserMedia({
          audio: {
            sampleRate: 16000,
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false,
          },
        })
      }

      const stream = streamRef.current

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
        await processAudio(audioBlob)
      }

      // Set up VAD for auto-stop on silence
      vadRef.current?.cleanup()
      const vad = createVAD(stream, {
        silenceThreshold: 0.01,
        silenceDuration: 1500,
        onSilenceDetected: () => {
          // Auto-stop recording when silence is detected
          if (mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop()
            vadRef.current?.stop()
            setVoiceState('processing')
            setStatusText('Thinking...')
            setAmplitude(0)
          }
        },
        onAmplitudeChange: (amp) => {
          setAmplitude(amp)
        },
      })
      vadRef.current = vad

      mediaRecorder.start()
      vad.start()

      setVoiceState('listening')
      setStatusText('Listening...')
    } catch (err) {
      console.error('Microphone access denied:', err)
      setErrorText('Microphone access is required.')
      setStatusText('Speak again...')
      setTimeout(() => startListening(), 2000)
    }
  }, [])

  const processAudio = useCallback(async (audioBlob: Blob) => {
    setVoiceState('processing')
    setStatusText('Thinking...')

    try {
      // Step 1: Transcribe
      const { text } = await transcribeAudio(audioBlob, token)

      if (!text || text.trim().length === 0) {
        setErrorText('No speech detected. Try again.')
        // Auto-restart listening
        setTimeout(() => startListening(), 1500)
        return
      }

      setLastTranscript(text.trim())

      // Step 2: Send to LLM
      const response = await sendChatMessage(
        {
          message: text.trim(),
          sessionId,
          locale: locale as Locale,
          userId: userId ?? undefined,
        },
        token ?? undefined,
      )

      // Step 3: Save to chat history
      onSend(text.trim(), response.reply, response.sources)

      // Step 4: Speak the response
      setVoiceState('speaking')
      setStatusText('Speaking...')

      const isUrduScript = /[\u0600-\u06FF]/.test(response.reply)

      // Split into segments for TTS (same approach as MessageBubble)
      const segments = response.reply
        .split(/(?=\n[•\-\*]\s|\n\n)/)
        .map(s => s.trim())
        .filter(Boolean)
        .map(s => stripMarkdown(s))

      const started = await playTTSWithCallbacks(
        segments,
        isUrduScript,
        () => {
          // TTS finished — auto-listen for next question after a short delay
          setTimeout(() => {
            if (voiceState === 'speaking' || true) {
              startListening()
            }
          }, 800)
        },
        () => {
          setErrorText('Voice playback failed.')
          // Auto-restart listening even on TTS failure
          setTimeout(() => startListening(), 1500)
        },
      )

      if (!started) {
        // TTS not available — still go back to listening
        setTimeout(() => startListening(), 1500)
      }
    } catch (err) {
      console.error('Voice pipeline error:', err)
      setErrorText('Something went wrong. Please try again.')
      setStatusText('Speak again...')
      setTimeout(() => startListening(), 2000)
    }
  }, [token, sessionId, locale, userId, onSend, startListening])

  const handleOrbTap = useCallback(() => {
    if (voiceState === 'idle') {
      startListening()
    } else if (voiceState === 'listening') {
      // Manual stop
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop()
        vadRef.current?.stop()
        setVoiceState('processing')
        setStatusText('Thinking...')
        setAmplitude(0)
      }
    } else if (voiceState === 'speaking') {
      stopTTS()
      setStatusText('Speak again...')
      setTimeout(() => startListening(), 2000)
    }
  }, [voiceState, startListening])

  const handleClose = useCallback(() => {
    cleanupAll()
    onClose()
  }, [cleanupAll, onClose])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 bg-gray-950/95 flex flex-col items-center justify-center select-none">
      {/* Close button */}
      <button
        onClick={handleClose}
        className="absolute top-6 right-6 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
        aria-label="Exit voice mode"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 text-white">
          <path fillRule="evenodd" d="M5.47 5.47a.75.75 0 011.06 0L12 10.94l5.47-5.47a.75.75 0 111.06 1.06L13.06 12l5.47 5.47a.75.75 0 11-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 01-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 010-1.06z" clipRule="evenodd" />
        </svg>
      </button>

      {/* Transcript display */}
      {lastTranscript && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 max-w-md text-center">
          <p className="text-white/60 text-sm" dir="auto">
            &ldquo;{lastTranscript}&rdquo;
          </p>
        </div>
      )}

      {/* The Orb */}
      <button
        onClick={handleOrbTap}
        className="focus:outline-none cursor-pointer"
        aria-label={
          voiceState === 'idle'
            ? 'Start listening'
            : voiceState === 'listening'
              ? 'Stop and process'
              : voiceState === 'speaking'
                ? 'Stop speaking'
                : 'Processing...'
        }
        disabled={voiceState === 'processing'}
      >
        <AnimatedOrb state={voiceState} amplitude={amplitude} />
      </button>

      {/* Status text */}
      <p className="mt-8 text-white/80 text-lg font-medium tracking-wide">
        {statusText}
      </p>

      {/* Error toast */}
      {errorText && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 bg-red-500/90 text-white px-5 py-2.5 rounded-xl text-sm font-medium shadow-lg">
          {errorText}
        </div>
      )}

      {/* Hint text */}
      <p className="absolute bottom-8 text-white/30 text-xs">
        {voiceState === 'listening'
          ? 'Speaking will auto-detect when you stop'
          : voiceState === 'speaking'
            ? 'Tap the orb to stop'
            : 'Tap the orb or press X to exit'
        }
      </p>
    </div>
  )
}
