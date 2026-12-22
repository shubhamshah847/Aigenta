const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export async function requestDeepgramToken({ signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/deepgram/token`, {
    credentials: 'include',
    signal
  })

  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('The server returned an invalid Deepgram token response.')
  }

  if (!response.ok) {
    throw new Error(typeof data?.message === 'string' ? data.message : 'Could not get a Deepgram token.')
  }

  if (typeof data?.key !== 'string' || !data.key) {
    throw new Error('The server did not return a Deepgram token.')
  }

  return data.key
}

export async function createDeepgramClient(accessToken) {
  const { DeepgramClient } = await import('@deepgram/sdk')
  return new DeepgramClient({ accessToken })
}