export const loadVoices = (): Promise<SpeechSynthesisVoice[]> => {
  return new Promise(resolve => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      resolve([])
      return
    }

    const voices = window.speechSynthesis.getVoices()
    if (voices.length > 0) {
      resolve(voices)
      return
    }

    // Wait for voices to load
    window.speechSynthesis.onvoiceschanged = () => {
      resolve(window.speechSynthesis.getVoices())
    }

    // iOS Safari fallback — onvoiceschanged may never fire
    setTimeout(() => {
      resolve(window.speechSynthesis.getVoices())
    }, 1000)
  })
}

export const getUrduVoice = async (): Promise<SpeechSynthesisVoice | null> => {
  const voices = await loadVoices()
  return (
    voices.find(v => v.voiceURI.includes('UzmaNeural')) ??
    voices.find(v => v.voiceURI.includes('AsadNeural')) ??
    voices.find(v => v.lang === 'ur-PK') ??
    voices.find(v => v.lang.startsWith('ur')) ??
    null
  )
}

export const getEnglishVoice = async (): Promise<SpeechSynthesisVoice | null> => {
  const voices = await loadVoices()
  // Just grab a generic English voice
  return (
    voices.find(v => v.lang === 'en-US' || v.lang === 'en-GB') ??
    voices.find(v => v.lang.startsWith('en')) ??
    null
  )
}

export const playTTS = async (text: string, isUrduScript: boolean): Promise<boolean> => {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    console.warn('Speech synthesis not supported on this device')
    return false
  }

  // Cancel any ongoing speech so they don't queue up
  window.speechSynthesis.cancel()

  const utterance = new SpeechSynthesisUtterance(text)
  
  if (isUrduScript) {
    const urduVoice = await getUrduVoice()
    if (!urduVoice) {
      console.warn('Urdu voice pack missing on this device.')
      return false
    }
    utterance.voice = urduVoice
    utterance.lang = 'ur-PK'
  } else {
    const englishVoice = await getEnglishVoice()
    if (englishVoice) {
      utterance.voice = englishVoice
      utterance.lang = englishVoice.lang
    }
  }

  // Set standard prosody
  utterance.rate = 1.0
  utterance.pitch = 1.0

  window.speechSynthesis.speak(utterance)
  return true
}

export const pauseTTS = (): void => {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.pause()
  }
}

export const resumeTTS = (): void => {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.resume()
  }
}

export const stopTTS = (): void => {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
}

export const isTTSSpeaking = (): boolean => {
  if (typeof window === 'undefined' || !window.speechSynthesis) return false
  return window.speechSynthesis.speaking
}

// Extended version of playTTS that accepts callbacks for state tracking
export const playTTSWithCallbacks = async (
  texts: string | string[],
  isUrduScript: boolean,
  onEnd: () => void,
  onError: () => void,
  onSegmentStart?: (segmentIndex: number) => void,
): Promise<boolean> => {
  if (typeof window === 'undefined' || !window.speechSynthesis) return false

  window.speechSynthesis.cancel()

  const segments = Array.isArray(texts) ? texts : [texts]
  if (segments.length === 0) return false

  let voice: SpeechSynthesisVoice | null = null
  if (isUrduScript) {
    voice = await getUrduVoice()
    if (!voice) {
      onError()
      return false
    }
  } else {
    voice = await getEnglishVoice()
  }

  let completedCount = 0
  let hasError = false

  segments.forEach((text, index) => {
    // Only queue non-empty segments
    if (!text.trim()) {
      completedCount++
      if (completedCount === segments.length && !hasError) onEnd()
      return
    }

    const utterance = new SpeechSynthesisUtterance(text)
    if (voice) {
      utterance.voice = voice
      utterance.lang = voice.lang
    }
    
    utterance.rate = 1.0
    utterance.pitch = 1.0
    
    utterance.onstart = () => {
      if (onSegmentStart) onSegmentStart(index)
    }
    
    utterance.onend = () => {
      completedCount++
      if (completedCount === segments.length && !hasError) {
        onEnd()
      }
    }
    
    utterance.onerror = (e) => {
      if (e.error === 'canceled' || e.error === 'interrupted') {
        if (!hasError) {
          hasError = true
          onEnd()
        }
      } else {
        if (!hasError) {
          hasError = true
          onError()
        }
      }
    }

    window.speechSynthesis.speak(utterance)
  })

  return true
}
// Global visibility handler to prevent garbled playback if the app goes to the background
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
  })
}
