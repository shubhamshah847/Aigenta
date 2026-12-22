function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="8.5" y="3" width="7" height="12" rx="3.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function SpeechRecorder({ isListening, onToggle, disabled = false }) {
  return (
    <button
      className={`mic-button${isListening ? ' is-listening' : ''}`}
      type="button"
      aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
      title={isListening ? 'Stop voice input' : 'Use microphone'}
      aria-pressed={isListening}
      onClick={onToggle}
      disabled={disabled}
    >
      <MicIcon />
    </button>
  )
}
