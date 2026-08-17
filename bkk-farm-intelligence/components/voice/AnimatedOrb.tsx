'use client'

import { cn } from '@/lib/utils'

interface AnimatedOrbProps {
  state: 'idle' | 'listening' | 'processing' | 'speaking'
  amplitude: number // 0-1, from VAD AnalyserNode
}

export default function AnimatedOrb({ state, amplitude }: AnimatedOrbProps) {
  // Map amplitude to a scale factor for the listening state
  // Clamp between 0.85 and 1.4 for a natural feel
  const listenScale = 0.85 + amplitude * 1.8
  const clampedScale = Math.min(Math.max(listenScale, 0.85), 1.4)

  return (
    <div className="relative flex items-center justify-center">
      {/* Outer glow rings */}
      <div
        className={cn(
          'absolute rounded-full transition-all duration-300',
          state === 'idle' && 'w-44 h-44 bg-bkk-green-500/10 orb-breathing',
          state === 'listening' && 'w-48 h-48 bg-bkk-green-500/15',
          state === 'processing' && 'w-44 h-44 bg-bkk-green-500/10 orb-rotate',
          state === 'speaking' && 'w-44 h-44 bg-bkk-green-500/15 orb-speaking',
        )}
        style={state === 'listening' ? { transform: `scale(${clampedScale * 1.1})` } : undefined}
      />

      {/* Middle glow ring */}
      <div
        className={cn(
          'absolute rounded-full transition-all duration-200',
          state === 'idle' && 'w-36 h-36 bg-bkk-green-500/20 orb-breathing',
          state === 'listening' && 'w-40 h-40 bg-bkk-green-500/25',
          state === 'processing' && 'w-36 h-36 orb-processing-ring',
          state === 'speaking' && 'w-36 h-36 bg-bkk-green-500/25 orb-speaking',
        )}
        style={
          state === 'listening'
            ? { transform: `scale(${clampedScale})`, transition: 'transform 100ms ease-out' }
            : undefined
        }
      />

      {/* Core orb */}
      <div
        className={cn(
          'relative rounded-full flex items-center justify-center transition-all duration-200',
          state === 'idle' && 'w-28 h-28 bg-gradient-to-br from-bkk-green-500 to-bkk-green-700 shadow-lg shadow-bkk-green-500/40 orb-breathing',
          state === 'listening' && 'w-28 h-28 bg-gradient-to-br from-bkk-green-500 to-bkk-green-600 shadow-xl shadow-bkk-green-500/50',
          state === 'processing' && 'w-28 h-28 bg-gradient-to-br from-bkk-green-600 to-bkk-green-800 shadow-lg shadow-bkk-green-500/30',
          state === 'speaking' && 'w-28 h-28 bg-gradient-to-br from-bkk-green-500 to-bkk-green-700 shadow-xl shadow-bkk-green-500/50 orb-speaking',
        )}
        style={
          state === 'listening'
            ? { transform: `scale(${clampedScale})`, transition: 'transform 100ms ease-out' }
            : undefined
        }
      >
        {/* Icon inside the orb */}
        {state === 'idle' && (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-10 h-10 text-white">
            <path d="M8.25 4.5a3.75 3.75 0 117.5 0v8.25a3.75 3.75 0 11-7.5 0V4.5z" />
            <path d="M6 10.5a.75.75 0 01.75.75v1.5a5.25 5.25 0 1010.5 0v-1.5a.75.75 0 011.5 0v1.5a6.751 6.751 0 01-6 6.709v2.291h3a.75.75 0 010 1.5h-7.5a.75.75 0 010-1.5h3v-2.291a6.751 6.751 0 01-6-6.709v-1.5A.75.75 0 016 10.5z" />
          </svg>
        )}

        {state === 'listening' && (
          <div className="flex items-end gap-1 h-10">
            <div className="w-1 bg-white rounded-full orb-bar" style={{ animationDelay: '0ms' }} />
            <div className="w-1 bg-white rounded-full orb-bar" style={{ animationDelay: '150ms' }} />
            <div className="w-1 bg-white rounded-full orb-bar" style={{ animationDelay: '300ms' }} />
            <div className="w-1 bg-white rounded-full orb-bar" style={{ animationDelay: '450ms' }} />
            <div className="w-1 bg-white rounded-full orb-bar" style={{ animationDelay: '200ms' }} />
          </div>
        )}

        {state === 'processing' && (
          <svg className="w-10 h-10 text-white animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
        )}

        {state === 'speaking' && (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-10 h-10 text-white">
            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 01-1.06-1.06 8.25 8.25 0 000-11.668.75.75 0 010-1.06z" />
            <path d="M15.932 7.757a.75.75 0 011.061 0 6 6 0 010 8.486.75.75 0 01-1.06-1.061 4.5 4.5 0 000-6.364.75.75 0 010-1.06z" />
          </svg>
        )}
      </div>
    </div>
  )
}
