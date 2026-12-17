import { useCallback, useEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import './styles.css'
import './app.css'

const overviewPrompt = 'Give me a concise overview of this PDF, including its main topic and key points.'
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const HIDDEN_PDFS_STORAGE_PREFIX = 'aigenta-hidden-pdfs:'
const MIN_SIDEBAR_WIDTH = 200
const MAX_SIDEBAR_WIDTH = 420
const apiUrl = (path) => `${API_BASE_URL}${path}`

function hiddenPdfStorageKey(userId) {
  return `${HIDDEN_PDFS_STORAGE_PREFIX}${userId}`
}

function readHiddenPdfNames(userId) {
  if (!userId) return []
  const stored = localStorage.getItem(hiddenPdfStorageKey(userId))
  if (!stored) return []

  const names = JSON.parse(stored)
  if (!Array.isArray(names) || names.some((name) => typeof name !== 'string')) {
    throw new Error('Saved hidden-PDF list is invalid.')
  }
  return names
}

function visiblePdfFiles(files, userId) {
  const hiddenNames = new Set(readHiddenPdfNames(userId))
  return [...new Set((files || []).filter((name) => typeof name === 'string' && name && !hiddenNames.has(name)))]
}

function Icon({ children, viewBox = '0 0 24 24', className = '' }) {
  return (
    <svg className={className} viewBox={viewBox} fill="none" aria-hidden="true">
      {children}
    </svg>
  )
}

function FileIcon({ className = '' }) {
  return (
    <Icon className={className}>
      <path d="M7 3.75h7.1L19 8.6v11.65H7a2 2 0 0 1-2-2V5.75a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M14 4v5h5M9 13h6M9 16.5h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </Icon>
  )
}

function UploadIcon() {
  return (
    <Icon>
      <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4.25A1.75 1.75 0 0 0 6.75 20h10.5A1.75 1.75 0 0 0 19 18.25V14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </Icon>
  )
}

function AssistantIcon() {
  return (
    <Icon>
      <path d="M12 3.5 14 9l5.5 2-5.5 2-2 5.5-2-5.5L4.5 11 10 9l2-5.5Z" fill="currentColor" />
      <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" fill="currentColor" />
    </Icon>
  )
}

function CloseIcon() {
  return <Icon><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></Icon>
}

function ChevronIcon() {
  return <Icon><path d="m9 18 6-6-6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></Icon>
}

function LogoutIcon() {
  return (
    <Icon>
      <path d="M10 17l5-5-5-5m5 5H3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 3h7v18h-7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </Icon>
  )
}

function CopyIcon() {
  return (
    <Icon>
      <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </Icon>
  )
}

function CheckIcon() {
  return <Icon><path d="m5 12 4 4L19 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></Icon>
}

function parseErrorMessage(body, fallback) {
  try {
    const data = JSON.parse(body)
    if (typeof data.message === 'string') return data.message
  } catch {
    if (body && body.trim()) return body.trim()
  }
  return fallback
}

function requestError(error, fallback) {
  if (error instanceof TypeError) {
    return 'Could not reach the backend. Start the server and open Aigenta from its address.'
  }
  return error.message || fallback
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function MessageContent({ content, onCopyCode }) {
  const [copiedCodeIndex, setCopiedCodeIndex] = useState(null)
  const sanitizedHtml = DOMPurify.sanitize(marked.parse(content, { breaks: true }), { FORBID_TAGS: ['img'] })
  let codeBlockIndex = 0
  const html = sanitizedHtml.replace(/(<pre(?:\s[^>]*)?>)([\s\S]*?)<\/pre>/g, (_match, openingTag, codeHtml) => {
    const index = codeBlockIndex++
    const label = copiedCodeIndex === index ? 'Copied' : 'Copy code'
    return `<div class="code-block"><button type="button" class="code-copy-button" data-copy-code="${index}" aria-label="Copy code block">${label}</button>${openingTag}${codeHtml}</pre></div>`
  })

  async function handleCodeCopy(event) {
    const button = event.target instanceof Element ? event.target.closest('[data-copy-code]') : null
    if (!button || !event.currentTarget.contains(button)) return

    const code = button.parentElement?.querySelector('pre code')?.textContent
    const index = Number(button.getAttribute('data-copy-code'))
    if (code === undefined || !Number.isInteger(index)) return
    if (!await onCopyCode(code)) return

    setCopiedCodeIndex(index)
    window.setTimeout(() => {
      setCopiedCodeIndex((current) => current === index ? null : current)
    }, 1500)
  }

  return <div className="message-content markdown-content" onClick={handleCodeCopy} dangerouslySetInnerHTML={{ __html: html }} />
}

function ThinkingMessage({ pending }) {
  if (!pending) return null
  const steps = Array.isArray(pending.steps) ? pending.steps : []
  return (
    <article className="message assistant">
      <span className="message-avatar"><AssistantIcon /></span>
      <div className="message-body">
        <p className="message-label">Aigenta</p>
        {pending.type === 'chat'
          ? <div className="typing-indicator" role="status" aria-label="Aigenta is responding"><span /><span /><span /></div>
          : <div className="thinking-card" role="status" aria-live="polite">
              <div className="thinking-head"><span className="thinking-orb" /><span>{pending.title}</span></div>
              {steps.map((step, index) => (
                <div className={`thinking-step${index === 0 ? ' active' : ''}`} key={step}>
                  <span className="step-indicator" />
                  <span>{step}</span>
                </div>
              ))}
              <div className="thinking-progress" aria-hidden="true" />
            </div>}
      </div>
    </article>
  )
}

function MessageItem({ message, index, copied, onCopy, onCopyCode }) {
  const isAssistant = message.role === 'assistant'
  return (
    <article className={`message ${message.role}`}>
      {isAssistant && <span className="message-avatar"><AssistantIcon /></span>}
      <div className="message-body">
        <p className="message-label">
          {isAssistant ? 'Aigenta' : 'You'}
          {isAssistant && message.fileName && (
            <span className="message-source">Based on {message.fileName}</span>
          )}
        </p>
        {isAssistant
          ? <MessageContent content={message.content} onCopyCode={onCopyCode} />
          : <div className="message-content">{message.content}</div>}
        {isAssistant && (
          <button
            className="copy-response-button"
            type="button"
            onClick={() => void onCopy(message.content, index)}
            aria-label={copied ? 'Response copied' : 'Copy response'}
            title={copied ? 'Copied' : 'Copy response'}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </button>
        )}
      </div>
    </article>
  )
}

function AuthDialog({
  mode,
  theme,
  setMode,
  onClose,
  onSubmit,
  error,
  busy
}) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const isRegister = mode === 'register'

  function submit(event) {
    event.preventDefault()
    onSubmit({ name, phone, email: email.trim(), password })
  }

  return (
    <div className="auth-overlay" data-theme={theme} role="dialog" aria-modal="true" aria-labelledby="authTitle" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <form className="auth-card" onSubmit={submit}>
        <button className="auth-close icon-button" type="button" onClick={onClose} aria-label="Close sign in">
          <CloseIcon />
        </button>
        <div className="auth-mark"><FileIcon /></div>
        <p className="eyebrow">{isRegister ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK'}</p>
        <h2 id="authTitle">{isRegister ? 'Create your account' : 'Sign in to Aigenta'}</h2>
        <p className="auth-description">
          {isRegister
            ? 'Create an account to start a private conversation with your PDFs.'
            : 'Sign in to upload a PDF and start a private conversation with it.'}
        </p>
        {isRegister && (
          <>
            <label htmlFor="nameInput">Full name</label>
            <input id="nameInput" name="name" type="text" autoComplete="name" placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} required />
            <label htmlFor="phoneInput">Phone number</label>
            <input id="phoneInput" name="phone" type="tel" autoComplete="tel" placeholder="Your phone number" value={phone} onChange={(event) => setPhone(event.target.value)} required />
          </>
        )}
        <label htmlFor="emailInput">Email address</label>
        <input id="emailInput" name="email" type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <label htmlFor="passwordInput">Password</label>
        <input id="passwordInput" name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder="Your password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>
          <span>{busy ? (isRegister ? 'Creating account…' : 'Signing in…') : (isRegister ? 'Create account' : 'Sign in')}</span>
          <span aria-hidden="true">→</span>
        </button>
        <p className="auth-switch-prompt">
          {isRegister ? 'Already have an account?' : 'New to Aigenta?'}{' '}
          <button type="button" onClick={() => setMode(isRegister ? 'login' : 'register')} disabled={busy}>
            {isRegister ? 'Sign in' : 'Create account'}
          </button>
        </p>
        <p className="auth-footnote">Your account keeps this document workspace private.</p>
      </form>
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('aigenta-theme') || 'dark')
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [accountName, setAccountName] = useState('Sign in')
  const [authenticated, setAuthenticated] = useState(false)
  const [currentUserId, setCurrentUserId] = useState('')
  const [pdfFiles, setPdfFiles] = useState([])
  const [selectedPdf, setSelectedPdf] = useState('')
  const [openPdfMenu, setOpenPdfMenu] = useState(null)
  const [messages, setMessages] = useState([])
  const [copiedMessageIndex, setCopiedMessageIndex] = useState(null)
  const [messageText, setMessageText] = useState('')
  const [pending, setPending] = useState(null)
  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [creatingConversation, setCreatingConversation] = useState(false)
  const [toast, setToast] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(264)
  const [isSidebarResizing, setIsSidebarResizing] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const sidebarWidthBeforeResizeRef = useRef(264)
  const resizeWidthRef = useRef(264)
  const fileInputRef = useRef(null)
  const messageInputRef = useRef(null)
  const conversationRef = useRef(null)
  const isBusy = Boolean(pending)

  const showToast = useCallback((message) => setToast(message), [])

  async function copyMessage(content, index) {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedMessageIndex(index)
      window.setTimeout(() => {
        setCopiedMessageIndex((current) => current === index ? null : current)
      }, 1500)
    } catch (error) {
      showToast(error instanceof Error
        ? `Could not copy response: ${error.message}`
        : 'Could not copy response.')
    }
  }

  async function copyCode(code) {
    try {
      await navigator.clipboard.writeText(code)
      return true
    } catch (error) {
      showToast(error instanceof Error
        ? `Could not copy code: ${error.message}`
        : 'Could not copy code.')
      return false
    }
  }

  function startSidebarResize(event) {
    if (event.button !== 0) return
    event.preventDefault()
    sidebarWidthBeforeResizeRef.current = sidebarWidth
    resizeWidthRef.current = sidebarWidth
    setIsSidebarResizing(true)
  }

  useEffect(() => {
    if (!isSidebarResizing) return undefined

    function handleMouseMove(event) {
      const width = Math.min(MAX_SIDEBAR_WIDTH, Math.max(0, event.clientX))
      resizeWidthRef.current = width
      setSidebarWidth(width)
    }

    function handleMouseUp() {
      if (resizeWidthRef.current < MIN_SIDEBAR_WIDTH) {
        setSidebarWidth(sidebarWidthBeforeResizeRef.current)
        setSidebarCollapsed(true)
      }
      setIsSidebarResizing(false)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isSidebarResizing])

  useEffect(() => {
    localStorage.setItem('aigenta-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (conversationRef.current) {
      conversationRef.current.scrollTop = conversationRef.current.scrollHeight
    }
  }, [messages, pending])

  const openAuth = useCallback(() => {
    setAuthError('')
    setAuthOpen(true)
  }, [])

  const handleUnauthorized = useCallback(() => {
    setAuthenticated(false)
    setCurrentUserId('')
    setOpenPdfMenu(null)
    openAuth()
  }, [openAuth])

  const loadPdfFiles = useCallback(async (preferredFile = selectedPdf, userId = currentUserId) => {
    const response = await fetch(apiUrl('/pdfs'), { credentials: 'include' })
    if (response.status === 401) {
      handleUnauthorized()
      return []
    }
    const body = await response.text()
    if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not load your PDFs.'))
    const data = JSON.parse(body)
    const files = visiblePdfFiles(data.pdfFiles, userId)
    setPdfFiles(files)
    setSelectedPdf(files.includes(preferredFile) ? preferredFile : '')
    return files
  }, [currentUserId, handleUnauthorized, selectedPdf])

  async function loadConversations() {
    const response = await fetch(apiUrl('/conversations'), { credentials: 'include' })
    if (response.status === 401) {
      handleUnauthorized()
      return
    }
    const body = await response.text()
    if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not load conversations.'))
    const data = JSON.parse(body)
    const loadedConversations = data.conversations || []
    setConversations(loadedConversations)
    return loadedConversations
  }

  useEffect(() => {
    let active = true
    async function checkAuthentication() {
      try {
        const response = await fetch(apiUrl('/pdfs'), { credentials: 'include' })
        if (!active) return
        if (response.status === 401) {
          setAuthenticated(false)
          setAuthOpen(true)
          return
        }
        const body = await response.text()
        if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not verify your session.'))
        const data = JSON.parse(body)
        if (!active) return
        const sessionResponse = await fetch(apiUrl('/auth/session'), { credentials: 'include' })
        if (!active) return
        if (sessionResponse.status === 401) {
          setAuthenticated(false)
          setAuthOpen(true)
          return
        }
        const sessionBody = await sessionResponse.text()
        if (!sessionResponse.ok) throw new Error(parseErrorMessage(sessionBody, 'Could not load your account.'))
        const session = JSON.parse(sessionBody)
        if (typeof session.userId !== 'string') throw new Error('The server did not return your account ID.')
        const userId = session.userId
        const files = visiblePdfFiles(data.pdfFiles, userId)
        setCurrentUserId(userId)
        setPdfFiles(files)
        setAuthenticated(true)
        setAccountName('Signed in')
        try {
          const loadedConversations = await loadConversations()
          if (loadedConversations.length) {
            await openConversation(loadedConversations[0]._id, files)
          }
        } catch (error) {
          showToast(requestError(error, 'Could not load conversations.'))
        }
      } catch (error) {
        if (active) showToast(requestError(error, 'Could not verify your session.'))
      }
    }
    void checkAuthentication()
    return () => { active = false }
  }, [showToast])

  async function handleAuthSubmit(credentials) {
    setAuthBusy(true)
    setAuthError('')
    const isRegister = authMode === 'register'
    try {
      const response = await fetch(apiUrl(`/auth/user/${isRegister ? 'register' : 'login'}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(isRegister
          ? credentials
          : { email: credentials.email, password: credentials.password })
      })
      const body = await response.text()
      if (!response.ok) {
        const fallback = isRegister
          ? 'Account creation failed. Check your details and try again.'
          : 'Sign in failed. Check your details and try again.'
        throw new Error(parseErrorMessage(body, fallback))
      }
      const sessionResponse = await fetch(apiUrl('/auth/session'), { credentials: 'include' })
      if (sessionResponse.status === 401) throw new Error('Sign in again to continue.')
      const sessionBody = await sessionResponse.text()
      if (!sessionResponse.ok) throw new Error(parseErrorMessage(sessionBody, 'Could not load your account.'))
      const session = JSON.parse(sessionBody)
      if (typeof session.userId !== 'string') throw new Error('The server did not return your account ID.')
      const userId = session.userId
      setCurrentUserId(userId)
      setAuthenticated(true)
      setAccountName(isRegister ? credentials.name : credentials.email)
      setAuthOpen(false)
      setToast(isRegister ? 'Your account is ready.' : 'You’re signed in and ready to go.')
      const files = await loadPdfFiles('', userId)
      try {
        const loadedConversations = await loadConversations()
        if (loadedConversations.length) {
          await openConversation(loadedConversations[0]._id, files)
        }
      } catch (error) {
        showToast(requestError(error, 'Could not load conversations.'))
      }
    } catch (error) {
      setAuthError(requestError(error, 'Could not sign in. Please try again.'))
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleLogout() {
    if (!authenticated || authBusy || isBusy) return
    setAuthBusy(true)
    try {
      const response = await fetch(apiUrl('/auth/user/logout'), {
        method: 'POST',
        credentials: 'include'
      })
      const body = await response.text()
      if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not log out.'))
      setAuthenticated(false)
      setAccountName('Sign in')
      setAuthOpen(false)
      setAuthMode('login')
      setAuthError('')
      setPdfFiles([])
      setSelectedPdf('')
      setOpenPdfMenu(null)
      setCurrentUserId('')
      setConversations([])
      setCopiedMessageIndex(null)
      setMobileSidebarOpen(false)
      resetConversation()
      setToast('You’re signed out.')
    } catch (error) {
      showToast(requestError(error, 'Could not log out.'))
    } finally {
      setAuthBusy(false)
    }
  }

  function resetConversation() {
    setMessages([])
    setMessageText('')
    setActiveConversationId(null)
    if (messageInputRef.current) messageInputRef.current.style.height = 'auto'
  }

  async function requestNewConversation() {
    const response = await fetch(apiUrl('/conversations'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({})
    })
    if (response.status === 401) {
      handleUnauthorized()
      throw new Error('Sign in to create a conversation.')
    }
    const body = await response.text()
    if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not create a new conversation.'))
    const data = JSON.parse(body)
    if (!data.conversation?._id) throw new Error('The server did not return a conversation ID.')
    return data.conversation
  }

  function addConversation(conversation) {
    setConversations((current) => [
      conversation,
      ...current.filter((item) => item._id !== conversation._id)
    ])
  }

  async function createNewConversation() {
    if (creatingConversation || isBusy) return
    setCreatingConversation(true)
    try {
      const conversation = await requestNewConversation()
      resetConversation()
      setActiveConversationId(conversation._id)
      addConversation(conversation)
      setMobileSidebarOpen(false)
    } catch (error) {
      showToast(requestError(error, 'Could not create a new conversation.'))
    } finally {
      setCreatingConversation(false)
    }
  }

  function selectPdf(name) {
    setSelectedPdf(name)
    setOpenPdfMenu(null)
  }

  function removePdfFromList(name) {
    if (!window.confirm(`Remove "${name}" from your list in this browser? The server copy will not be deleted.`)) {
      setOpenPdfMenu(null)
      return
    }

    try {
      const hiddenNames = new Set(readHiddenPdfNames(currentUserId))
      hiddenNames.add(name)
      localStorage.setItem(hiddenPdfStorageKey(currentUserId), JSON.stringify([...hiddenNames]))
      setPdfFiles((current) => current.filter((fileName) => fileName !== name))
      setSelectedPdf((current) => current === name ? '' : current)
      setOpenPdfMenu(null)
      showToast('Removed from your list. The server copy was not deleted.')
    } catch (error) {
      showToast(error instanceof Error
        ? `Could not update your local PDF list: ${error.message}`
        : 'Could not update your local PDF list.')
    }
  }

  function restorePdfToList(name) {
    try {
      const hiddenNames = readHiddenPdfNames(currentUserId)
      if (!hiddenNames.includes(name)) return
      localStorage.setItem(
        hiddenPdfStorageKey(currentUserId),
        JSON.stringify(hiddenNames.filter((fileName) => fileName !== name))
      )
    } catch (error) {
      showToast(error instanceof Error
        ? `The PDF was uploaded, but your local list could not be updated: ${error.message}`
        : 'The PDF was uploaded, but your local list could not be updated.')
    }
  }

  async function generateOverview(fileName, conversationId) {
    setActiveConversationId(conversationId)
    setPending({
      type: 'document',
      title: 'Reading your PDF',
      steps: ['Finding the document’s main topic', 'Identifying the key points', 'Writing a concise overview']
    })
    try {
      const response = await fetch(apiUrl('/user-query'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message: overviewPrompt, fileName, conversationId })
      })
      const body = await response.text()
      if (response.status === 401) {
        handleUnauthorized()
        throw new Error('Sign in again to generate an overview.')
      }
      if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not generate an overview.'))
      setMessages([{
        role: 'assistant',
        content: body || 'I could not generate an overview for this PDF.',
        fileName
      }])
      try {
        await loadConversations()
      } catch (error) {
        showToast(requestError(error, 'Could not load conversations.'))
      }
    } catch (error) {
      setMessages([{
        role: 'assistant',
        content: `The PDF was uploaded, but I could not generate its overview. ${requestError(error, 'Please try again.')}`
      }])
    } finally {
      setPending(null)
    }
  }

  async function handleUpload(file) {
    if (!file || isBusy || creatingConversation) return
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      showToast('Choose a PDF file to upload.')
      return
    }
    setPending({
      type: 'upload',
      title: 'Getting your PDF ready',
      steps: ['Uploading your document', 'Extracting and preparing its text', 'Creating searchable document vectors']
    })
    const formData = new FormData()
    formData.append('pdf', file)
    try {
      const response = await fetch(apiUrl('/upload-pdf'), {
        method: 'POST',
        credentials: 'include',
        body: formData
      })
      const body = await response.text()
      if (response.status === 401) {
        handleUnauthorized()
        return
      }
      if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not upload this PDF.'))
      restorePdfToList(file.name)
      let conversationId = activeConversationId
      if (!conversationId || messages.length) {
        const conversation = await requestNewConversation()
        conversationId = conversation._id
        addConversation(conversation)
      }
      resetConversation()
      setActiveConversationId(conversationId)
      setPdfFiles((current) => [...new Set([...current, file.name])])
      setSelectedPdf(file.name)
      setToast(`${file.name} uploaded · ${formatBytes(file.size)}`)
      void loadPdfFiles(file.name).catch((error) => showToast(requestError(error, 'Could not refresh the PDF list.')))
      await generateOverview(file.name, conversationId)
    } catch (error) {
      setMessages([{ role: 'assistant', content: requestError(error, 'Could not upload this PDF. Please try again.') }])
      showToast(requestError(error, 'Could not upload this PDF. Please try again.'))
    } finally {
      setPending(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function sendMessage(text = messageText) {
    const message = text.trim()
    if (!message || isBusy || creatingConversation) return
    let conversationId = activeConversationId
    if (!conversationId) {
      try {
        const conversation = await requestNewConversation()
        conversationId = conversation._id
        setActiveConversationId(conversationId)
        addConversation(conversation)
      } catch (error) {
        showToast(requestError(error, 'Could not create a new conversation.'))
        return
      }
    }
    setActiveConversationId(conversationId)
    setMessages((current) => [...current, { role: 'user', content: message }])
    setMessageText('')
    if (messageInputRef.current) messageInputRef.current.style.height = 'auto'
    setPending(selectedPdf
      ? {
          type: 'document',
          title: 'Looking through your document',
          steps: ['Finding relevant passages', 'Connecting details from your PDF', 'Writing a grounded answer']
        }
      : { type: 'chat' })
    try {
      const response = await fetch(apiUrl('/user-query'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message, fileName: selectedPdf, conversationId })
      })
      const body = await response.text()
      if (response.status === 401) {
        handleUnauthorized()
        throw new Error('Your session has expired. Sign in again to continue.')
      }
      if (!response.ok) throw new Error(parseErrorMessage(body, 'I could not answer that right now.'))

      let data = null
      try {
        data = body ? JSON.parse(body) : null
      } catch {
        data = null
      }

      const answer = typeof data?.message === 'string' ? data.message : body
      setMessages((current) => [...current, {
        role: 'assistant',
        content: answer || 'I could not find a response for that question.',
        fileName: selectedPdf
      }])
      try {
        await loadConversations()
      } catch (error) {
        showToast(requestError(error, 'Could not load conversations.'))
      }
    } catch (error) {
      setMessages((current) => [...current, {
        role: 'assistant',
        content: requestError(error, 'Something went wrong while getting an answer. Please try again.')
      }])
    } finally {
      setPending(null)
      messageInputRef.current?.focus()
    }
  }

  async function openConversation(conversationId, availablePdfFiles = pdfFiles) {
    try {
      const response = await fetch(apiUrl(`/conversations/${encodeURIComponent(conversationId)}/messages`), {
        credentials: 'include'
      })
      if (response.status === 401) {
        handleUnauthorized()
        return
      }
      const body = await response.text()
      if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not load this conversation.'))
      const data = JSON.parse(body)
      const threadFile = [...(data.messages || [])].reverse().find((item) => item.fileName)?.fileName
      const restoredMessages = (data.messages || [])
        .filter((item) => item.content !== overviewPrompt)
        .map((item) => ({ role: item.role, content: item.content, fileName: item.fileName }))

      setSelectedPdf(typeof threadFile === 'string' && availablePdfFiles.includes(threadFile) ? threadFile : '')
      setMessages(restoredMessages)
      setActiveConversationId(conversationId)
      setMobileSidebarOpen(false)
    } catch (error) {
      showToast(requestError(error, 'Could not load this conversation.'))
    }
  }

  async function editConversation(conversationId, currentTitle) {
    const title = window.prompt('Rename conversation', currentTitle)
    if (title === null) return
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      showToast('Conversation name cannot be empty.')
      return
    }
    try {
      const response = await fetch(apiUrl(`/conversations/${encodeURIComponent(conversationId)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title: trimmedTitle })
      })
      const body = await response.text()
      if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not rename this conversation.'))
      await loadConversations()
    } catch (error) {
      showToast(requestError(error, 'Could not rename this conversation.'))
    }
  }

  async function deleteConversation(conversationId) {
    if (!window.confirm('Delete this conversation and all its messages?')) return
    try {
      const response = await fetch(apiUrl(`/conversations/${encodeURIComponent(conversationId)}`), {
        method: 'DELETE',
        credentials: 'include'
      })
      const body = await response.text()
      if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not delete this conversation.'))
      if (activeConversationId === conversationId) resetConversation()
      await loadConversations()
    } catch (error) {
      showToast(requestError(error, 'Could not delete this conversation.'))
    }
  }

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        void createNewConversation()
        messageInputRef.current?.focus()
      }
      if (event.key === 'Escape') {
        setAuthOpen(false)
        setMobileSidebarOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  const showWelcome = messages.length === 0 && !pending
  const visibleMessages = messages

  return (
    <>
      <div
        className={`app-shell${isSidebarResizing ? ' resizing-sidebar' : ''}`}
        data-theme={theme}
        style={{ '--sidebar-width': `${sidebarWidth}px` }}
      >
        <aside className={`sidebar${sidebarCollapsed ? ' collapsed' : ''}${mobileSidebarOpen ? ' open' : ''}`} id="sidebar">
          <div className="sidebar-top">
            <a className="brand" href="/" aria-label="Aigenta home">
              <span className="brand-mark"><FileIcon /></span><span>Aigenta</span>
            </a>
            <button
              className="icon-button sidebar-close-button"
              type="button"
              onClick={() => {
                if (window.matchMedia('(max-width: 760px)').matches) setMobileSidebarOpen(false)
                else setSidebarCollapsed(true)
              }}
              aria-label="Close navigation"
              title="Close navigation"
            >
              <CloseIcon />
            </button>
          </div>

          <button className="new-chat-button" type="button" onClick={() => void createNewConversation()} disabled={creatingConversation || isBusy}>
            <Icon><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></Icon>
            <span>New conversation</span><kbd>⌘ K</kbd>
          </button>
          <div className="sidebar-section uploaded-documents">
            <p className="section-label">UPLOADED DOCUMENTS</p>
            {pdfFiles.length
              ? <div className="uploaded-pdf-list">
                  {pdfFiles.map((name) => (
                    <div className={`uploaded-pdf-item${selectedPdf === name ? ' selected' : ''}`} key={name}>
                      <button
                        className="uploaded-pdf-select"
                        type="button"
                        onClick={() => selectPdf(name)}
                        aria-pressed={selectedPdf === name}
                        title={`Select ${name}`}
                      >
                        <span className="pdf-icon">PDF</span>
                        <span className="sidebar-document-name" title={name}>{name}</span>
                      </button>
                      <div className="uploaded-pdf-options">
                        <button
                          className="uploaded-pdf-options-trigger"
                          type="button"
                          onClick={() => setOpenPdfMenu((current) => current === name ? null : name)}
                          aria-label={`Options for ${name}`}
                          aria-haspopup="menu"
                          aria-expanded={openPdfMenu === name}
                          title="Document options"
                        >
                          <Icon><circle cx="5" cy="12" r="1.5" fill="currentColor" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><circle cx="19" cy="12" r="1.5" fill="currentColor" /></Icon>
                        </button>
                        {openPdfMenu === name && (
                          <div className="uploaded-pdf-menu" role="menu">
                            <button type="button" role="menuitem" onClick={() => removePdfFromList(name)}>
                              Remove from my list
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              : <div className="document-empty">
                  <span className="document-empty-icon"><FileIcon /></span>
                  <span>No uploaded PDFs</span>
                </div>}
          </div>

          <div className="sidebar-section conversation-section">
            <p className="section-label">MY CONVERSATIONS</p>
            <div className="conversation-list">
              {conversations.map((item) => (
                <div className={`conversation-item${item._id === activeConversationId ? ' active' : ''}`} key={item._id}>
                  <button className="conversation-select" type="button" title={item.title} onClick={() => void openConversation(item._id)} disabled={isBusy}>
                    {item.title}
                  </button>
                  <span className="conversation-actions">
                    <button className="conversation-action" type="button" title="Edit conversation name" aria-label={`Edit ${item.title}`} onClick={() => void editConversation(item._id, item.title)}>
                      <Icon><path d="M13.5 6.5 17.5 10.5M5 19l3.8-.8L18.7 8.3a2.1 2.1 0 0 0-3-3L5.8 15.2 5 19Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></Icon>
                    </button>
                    <button className="conversation-action delete" type="button" title="Delete conversation" aria-label={`Delete ${item.title}`} onClick={() => void deleteConversation(item._id)}>
                      <Icon><path d="M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5M14 11v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></Icon>
                    </button>
                  </span>
                </div>
              ))}
            </div>
            {!conversations.length && <p className="conversation-empty">No conversations yet</p>}
          </div>

          <div className="sidebar-bottom">
            <div className="privacy-note">
              <span className="privacy-icon"><Icon><path d="M12 21s7-3.5 7-9V5l-7-2-7 2v7c0 5.5 7 9 7 9Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="m9 12 2 2 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></Icon></span>
              <span><strong>Your workspace</strong><small>Private document chat</small></span>
            </div>
            <button
              className="account-button"
              type="button"
              onClick={authenticated ? () => void handleLogout() : openAuth}
              aria-label={authenticated ? 'Log out' : 'Sign in or create an account'}
              disabled={authBusy || isBusy}
            >
              <span className="avatar">{accountName.trim().charAt(0).toUpperCase() || '?'}</span>
              <span className="account-copy"><strong>{accountName}</strong><small>{authenticated ? 'Log out' : 'Connect your account'}</small></span>
              {authenticated
                ? <LogoutIcon />
                : <Icon className="account-chevron"><path d="m9 18 6-6-6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></Icon>}
            </button>
          </div>
        </aside>

        {(!sidebarCollapsed || isSidebarResizing) && (
          <div
            className="sidebar-resize-handle"
            role="separator"
            aria-label="Resize sidebar"
            aria-orientation="vertical"
            aria-valuemin={MIN_SIDEBAR_WIDTH}
            aria-valuemax={MAX_SIDEBAR_WIDTH}
            aria-valuenow={sidebarWidth}
            tabIndex={0}
            title="Drag to resize sidebar"
            onMouseDown={startSidebarResize}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') {
                event.preventDefault()
                setSidebarWidth((width) => Math.max(MIN_SIDEBAR_WIDTH, width - 16))
              } else if (event.key === 'ArrowRight') {
                event.preventDefault()
                setSidebarWidth((width) => Math.min(MAX_SIDEBAR_WIDTH, width + 16))
              }
            }}
          />
        )}

        <div className={`mobile-backdrop${mobileSidebarOpen ? '' : ' hidden'}`} onClick={() => setMobileSidebarOpen(false)} />
        <main
          className="main-panel"
          onDragEnter={(event) => {
            if (!Array.from(event.dataTransfer.types).includes('Files')) return
            event.preventDefault()
            setIsDraggingFile(true)
          }}
          onDragOver={(event) => {
            if (!Array.from(event.dataTransfer.types).includes('Files')) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsDraggingFile(false)
          }}
          onDrop={(event) => {
            if (!Array.from(event.dataTransfer.types).includes('Files')) return
            event.preventDefault()
            setIsDraggingFile(false)
            void handleUpload(event.dataTransfer.files[0])
          }}
        >
          <header className="topbar">
            <div className="topbar-left">
              <button
                className="icon-button sidebar-toggle"
                type="button"
                onClick={() => {
                  if (window.matchMedia('(max-width: 760px)').matches) setMobileSidebarOpen((open) => !open)
                  else setSidebarCollapsed((collapsed) => !collapsed)
                }}
                aria-label={sidebarCollapsed ? 'Show left navigation' : 'Hide left navigation'}
                aria-controls="sidebar"
                aria-expanded={!sidebarCollapsed}
                title="Toggle navigation"
              >
                <Icon><rect x="3.5" y="4" width="17" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" /><path d="M9 4v16" stroke="currentColor" strokeWidth="1.6" /></Icon>
              </button>
              <span className="topbar-title">Document chat</span>
              <span className="topbar-divider" />
              <span className="topbar-subtitle">AI-powered reading</span>
            </div>
            <div className="topbar-right">
              <button
                className="theme-toggle icon-button"
                type="button"
                onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {theme === 'dark'
                  ? <Icon><circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.7" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></Icon>
                  : <Icon><path d="M20.3 15.2A8.4 8.4 0 0 1 8.8 3.7 8.5 8.5 0 1 0 20.3 15.2Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></Icon>}
              </button>
              <span className="model-indicator"><span className="status-dot" /> Ready to read</span>
              <button className="topbar-upload" type="button" onClick={() => fileInputRef.current?.click()} disabled={isBusy}>
                <UploadIcon /><span>Add PDF</span>
              </button>
            </div>
          </header>

          {isDraggingFile && (
            <div className="file-drop-overlay" aria-live="polite">
              <div className="file-drop-prompt">
                <UploadIcon />
                <strong>Drop your PDF here</strong>
                <span>It will be added to this chat.</span>
              </div>
            </div>
          )}

          <section className="conversation" aria-live="polite" ref={conversationRef}>
            {showWelcome && (
              <div className="welcome">
                <div className="welcome-icon"><Icon viewBox="0 0 48 48"><rect x="7" y="5" width="27" height="35" rx="5" stroke="currentColor" strokeWidth="2" /><path d="M17 16h9M17 22h13M17 28h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="m33 29 2.2 4.8L40 36l-4.8 2.2L33 43l-2.2-4.8L26 36l4.8-2.2L33 29Z" fill="currentColor" /></Icon></div>
                <p className="eyebrow">YOUR DOCUMENT, UNDERSTOOD</p>
                <h1>Stop scrolling.<br /><span>Start asking.</span></h1>
                <p className="welcome-description">Upload your PDF and ask what you want to know. Every answer comes straight from your own document.</p>
                <button
                  className="upload-dropzone"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isBusy}
                >
                  <span className="dropzone-icon"><UploadIcon /></span>
                  <span className="dropzone-copy"><strong>Choose a PDF to get started</strong><small>or drag and drop it here</small></span>
                  <span className="browse-label">Browse files</span>
                </button>
                <div className="suggestion-area">
                  <p className="suggestion-label">A few things you can ask</p>
                  <div className="suggestion-grid">
                    {[
                      ['lavender', '✳', 'Summarize it', 'Get the key ideas at a glance', 'Give me a concise summary of this document.'],
                      ['peach', '↗', 'Find key takeaways', 'Surface the important details', 'What are the most important takeaways from this document?'],
                      ['mint', '⌁', 'Explain something', 'Make a tricky topic feel simple', 'Explain the main topic of this document in simple terms.'],
                      ['blue', '?', 'Explore further', 'Discover what you might have missed', 'What questions should I ask about this document?']
                    ].map(([color, symbol, title, caption, prompt]) => (
                      <button className="suggestion-card" type="button" key={title} onClick={() => void sendMessage(prompt)} disabled={isBusy}>
                        <span className={`suggestion-symbol ${color}`}>{symbol}</span>
                        <span><strong>{title}</strong><small>{caption}</small></span>
                        <ChevronIcon />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {(visibleMessages.length > 0 || pending) && (
              <div className="messages">
                {visibleMessages.map((message, index) => (
                  <MessageItem
                    key={`${index}-${message.role}`}
                    message={message}
                    index={index}
                    copied={copiedMessageIndex === index}
                    onCopy={copyMessage}
                    onCopyCode={copyCode}
                  />
                ))}
                <ThinkingMessage pending={pending} />
              </div>
            )}
          </section>

          <footer className="composer-wrap">
            <div className="composer">
              <textarea
                ref={messageInputRef}
                rows="1"
                placeholder="Ask anything about your document…"
                aria-label="Message"
                value={messageText}
                disabled={isBusy}
                onChange={(event) => {
                  setMessageText(event.target.value)
                  event.target.style.height = 'auto'
                  event.target.style.height = `${Math.min(event.target.scrollHeight, 150)}px`
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void sendMessage()
                  }
                }}
              />
              <div className="composer-bottom">
                <div className="composer-tools">
                  <select className="pdf-select" aria-label="Select a PDF" value={selectedPdf} onChange={(event) => selectPdf(event.target.value)} disabled={isBusy}>
                    <option value="">No PDF selected</option>
                    {pdfFiles.map((name) => <option value={name} key={name}>{name}</option>)}
                  </select>
                  <button className={`composer-tool${selectedPdf ? ' document-attached' : ''}`} type="button" onClick={() => fileInputRef.current?.click()} aria-label="Attach a PDF" title="Attach a PDF" disabled={isBusy}>
                    <Icon><path d="m20.5 11.5-8.8 8.8a5.25 5.25 0 0 1-7.4-7.4l9.1-9.1a3.5 3.5 0 0 1 5 5l-9.2 9.2a1.75 1.75 0 0 1-2.5-2.5l8.4-8.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></Icon>
                    <span>{selectedPdf || 'Attach PDF'}</span>
                  </button>
                </div>
                <div className="composer-actions">
                  <span className="enter-hint">Enter to send · Shift + Enter for a new line</span>
                  <button className="send-button" type="button" aria-label="Send message" onClick={() => void sendMessage()} disabled={isBusy || messageText.trim().length === 0}>
                    <Icon><path d="M12 19V5m0 0L6 11m6-6 6 6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></Icon>
                  </button>
                </div>
              </div>
            </div>
            <p className="disclaimer">Aigenta can make mistakes. Check important details against your document.</p>
          </footer>
        </main>
      </div>

      <input ref={fileInputRef} className="sr-only" type="file" accept="application/pdf,.pdf" onChange={(event) => void handleUpload(event.target.files[0])} />
      {authOpen && (
        <AuthDialog
          mode={authMode}
          theme={theme}
          setMode={(mode) => { setAuthMode(mode); setAuthError('') }}
          onClose={() => setAuthOpen(false)}
          onSubmit={(credentials) => void handleAuthSubmit(credentials)}
          error={authError}
          busy={authBusy}
        />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  )
}
