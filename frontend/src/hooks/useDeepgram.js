import { useCallback, useEffect, useRef, useState } from 'react'
import { createDeepgramClient, requestDeepgramToken } from '../services/speech.service.js'

export default function useDeepgram({ onTranscript, onError }) {
  const [isListening, setIsListening] = useState(false)
  const onTranscriptRef = useRef(onTranscript)
  const onErrorRef = useRef(onError)
  const startupRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const connectionRef = useRef(null)
  const connectionCloseTimerRef = useRef(null)
  const finalTranscriptRef = useRef('')
  const initialTextRef = useRef('')
  const closingConnectionRef = useRef(false)

  onTranscriptRef.current = onTranscript
  onErrorRef.current = onError

  const releaseMedia = useCallback(() => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
    mediaStreamRef.current = null
    mediaRecorderRef.current = null
  }, [])

  const stopListening = useCallback(() => {
    if (startupRef.current) {
      startupRef.current.abort()
      startupRef.current = null
      releaseMedia()
      connectionRef.current?.close()
      connectionRef.current = null
      setIsListening(false)
      return
    }

    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop()
    } else {
      releaseMedia()
      connectionRef.current?.close()
      connectionRef.current = null
    }
    setIsListening(false)
  }, [releaseMedia])

  const startListening = useCallback(async (initialText = '') => {
    if (isListening || startupRef.current) return

    const startup = new AbortController()
    startupRef.current = startup
    initialTextRef.current = initialText.trimEnd()
    finalTranscriptRef.current = ''
    closingConnectionRef.current = false
    setIsListening(true)

    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error('Live microphone input is not supported by this browser.')
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (startup.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      mediaStreamRef.current = stream

      const token = await requestDeepgramToken({ signal: startup.signal })
      if (startup.signal.aborted) return

      const client = await createDeepgramClient(token)
      const connection = await client.listen.v1.connect({
        model: 'nova-3',
        language: 'en-US',
        smart_format: 'true',
        interim_results: 'true',
        reconnectAttempts: 0
      })
      if (startup.signal.aborted) {
        connection.close()
        return
      }
      connectionRef.current = connection

      connection.on('message', (event) => {
        if (event.type !== 'Results') return

        const transcript = event.channel.alternatives[0]?.transcript?.trim()
        if (!transcript) return

        if (event.is_final) {
          finalTranscriptRef.current = `${finalTranscriptRef.current}${finalTranscriptRef.current ? ' ' : ''}${transcript}`
        }

        const currentTranscript = [finalTranscriptRef.current, event.is_final ? '' : transcript]
          .filter(Boolean)
          .join(' ')
        const nextText = `${initialTextRef.current}${initialTextRef.current && currentTranscript ? ' ' : ''}${currentTranscript}`
        onTranscriptRef.current(nextText)
      })
      connection.on('error', (error) => {
        onErrorRef.current(error.message || 'Deepgram could not transcribe your audio.')
        stopListening()
      })
      connection.on('close', () => {
        if (connectionRef.current !== connection || closingConnectionRef.current) return
        onErrorRef.current('The live transcription connection closed unexpectedly.')
        releaseMedia()
        connectionRef.current = null
        setIsListening(false)
      })

      connection.connect()
      await connection.waitForOpen()
      if (startup.signal.aborted) {
        connection.close()
        return
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      recorder.ondataavailable = (event) => {
        if (!event.data.size || connection.readyState !== WebSocket.OPEN) return
        try {
          connection.sendMedia(event.data)
        } catch (error) {
          onErrorRef.current(error instanceof Error ? error.message : 'Could not send microphone audio.')
          stopListening()
        }
      }
      recorder.onerror = () => {
        onErrorRef.current('The browser could not record microphone audio.')
        stopListening()
      }
      recorder.onstop = () => {
        releaseMedia()
        closingConnectionRef.current = true
        try {
          connection.sendCloseStream({ type: 'CloseStream' })
        } catch {
          connection.close()
          connectionRef.current = null
          return
        }

        connectionCloseTimerRef.current = window.setTimeout(() => {
          if (connectionRef.current === connection) {
            connectionRef.current = null
            connection.close()
          }
          closingConnectionRef.current = false
        }, 800)
      }
      recorder.start(250)
      startupRef.current = null
    } catch (error) {
      const wasAborted = startup.signal.aborted
      if (startupRef.current === startup) startupRef.current = null
      releaseMedia()
      connectionRef.current?.close()
      connectionRef.current = null
      setIsListening(false)

      if (!wasAborted) {
        const message = error instanceof Error ? error.message : 'Could not start voice input.'
        onErrorRef.current(error?.name === 'NotAllowedError' || message.includes('Permission') || message.includes('NotAllowed')
          ? 'Microphone access was blocked. Allow microphone permission and try again.'
          : message)
      }
    }
  }, [isListening, releaseMedia, stopListening])

  useEffect(() => {
    return () => {
      startupRef.current?.abort()
      if (connectionCloseTimerRef.current) window.clearTimeout(connectionCloseTimerRef.current)
      const recorder = mediaRecorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      releaseMedia()
      connectionRef.current?.close()
    }
  }, [releaseMedia])

  return { isListening, startListening, stopListening }
}
