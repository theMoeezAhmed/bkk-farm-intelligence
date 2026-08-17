/**
 * Voice Activity Detection (VAD) using Web Audio API.
 * Monitors mic input for silence to auto-stop recording.
 */

export interface VADConfig {
  /** RMS amplitude below this = silence (0-1, default 0.01) */
  silenceThreshold?: number
  /** Milliseconds of continuous silence before triggering stop (default 1500) */
  silenceDuration?: number
  /** Called when sustained silence is detected */
  onSilenceDetected: () => void
  /** Called every animation frame with current amplitude (0-1) */
  onAmplitudeChange: (amplitude: number) => void
}

export interface VADHandle {
  start: () => void
  stop: () => void
  cleanup: () => void
}

export function createVAD(stream: MediaStream, config: VADConfig): VADHandle {
  const threshold = config.silenceThreshold ?? 0.01
  const duration = config.silenceDuration ?? 1500

  const audioContext = new AudioContext()
  const source = audioContext.createMediaStreamSource(stream)
  const analyser = audioContext.createAnalyser()
  analyser.fftSize = 256
  source.connect(analyser)

  const dataArray = new Uint8Array(analyser.frequencyBinCount)
  let silenceStart: number | null = null
  let animFrameId: number | null = null
  let hasFiredSilence = false
  let isRunning = false

  function tick() {
    if (!isRunning) return

    analyser.getByteFrequencyData(dataArray)

    // Calculate RMS (root mean square) as normalized 0-1 amplitude
    let sum = 0
    for (let i = 0; i < dataArray.length; i++) {
      const normalized = dataArray[i] / 255
      sum += normalized * normalized
    }
    const rms = Math.sqrt(sum / dataArray.length)

    config.onAmplitudeChange(rms)

    if (rms < threshold) {
      // Silence detected
      if (silenceStart === null) {
        silenceStart = Date.now()
      } else if (!hasFiredSilence && Date.now() - silenceStart >= duration) {
        hasFiredSilence = true
        config.onSilenceDetected()
        return // Stop the loop after firing
      }
    } else {
      // Voice detected — reset silence timer
      silenceStart = null
      hasFiredSilence = false
    }

    animFrameId = requestAnimationFrame(tick)
  }

  return {
    start() {
      isRunning = true
      silenceStart = null
      hasFiredSilence = false
      // Small delay so initial silence doesn't immediately trigger
      setTimeout(() => {
        if (isRunning) tick()
      }, 500)
    },
    stop() {
      isRunning = false
      if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId)
        animFrameId = null
      }
    },
    cleanup() {
      isRunning = false
      if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId)
        animFrameId = null
      }
      source.disconnect()
      audioContext.close().catch(() => {})
    },
  }
}
