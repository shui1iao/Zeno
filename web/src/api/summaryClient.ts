import type { AdminSettings } from '../types'
import { normalizeSettings, normalizeSummary } from './publicNormalizers'
import type { ApiSettings, ApiSummaryResponse, SummaryData } from './apiTypes'
export type { SummaryData } from './apiTypes'

export type LiveWebSocketStatus = 'connecting' | 'open' | 'reconnecting' | 'closed'

export async function fetchPublicSettings(): Promise<AdminSettings> {
  const response = await fetch('/api/public/v1/settings', { headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new Error(`settings request failed: ${response.status}`)
  }
  return normalizeSettings(await response.json() as ApiSettings)
}

export async function fetchSummary(signal?: AbortSignal): Promise<SummaryData> {
  const response = await fetch('/api/public/v1/summary', { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new Error(`summary request failed: ${response.status}`)
  }
  return normalizeSummary(await response.json() as ApiSummaryResponse)
}

function liveWebSocketURL(path: string): string {
  const baseURL = typeof window === 'undefined' ? 'http://localhost/' : window.location.href
  const url = new URL(path, baseURL)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.toString()
}

export function subscribeLiveWebSocket<T>(path: string, normalize: (payload: unknown) => T, onData: (data: T) => void, onError?: (error: Error) => void, onStatus?: (status: LiveWebSocketStatus) => void): (() => void) | null {
  if (typeof WebSocket === 'undefined') return null
  let closedByClient = false
  let socket: WebSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectAttempts = 0

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  const connect = () => {
    if (closedByClient) return
    onStatus?.(reconnectAttempts > 0 ? 'reconnecting' : 'connecting')
    socket = new WebSocket(liveWebSocketURL(path))
    socket.onopen = () => {
      onStatus?.('open')
    }
    socket.onmessage = (event) => {
      try {
        if (typeof event.data !== 'string') throw new Error('live websocket message must be text')
        reconnectAttempts = 0
        onData(normalize(JSON.parse(event.data) as unknown))
      } catch (error) {
        onError?.(error instanceof Error ? error : new Error('live websocket parse failed'))
      }
    }
    socket.onerror = () => {
      socket?.close()
    }
    socket.onclose = () => {
      if (closedByClient) return
      reconnectAttempts += 1
      onStatus?.('reconnecting')
      clearReconnectTimer()
      reconnectTimer = setTimeout(connect, Math.min(1000 + reconnectAttempts * 250, 30_000))
    }
  }

  connect()
  return () => {
    closedByClient = true
    clearReconnectTimer()
    socket?.close()
    socket = null
  }
}

export function subscribeSummary(onSummary: (summary: SummaryData) => void, onError?: (error: Error) => void, onStatus?: (status: LiveWebSocketStatus) => void): (() => void) | null {
  return subscribeLiveWebSocket('/api/public/v1/summary/ws', (payload) => normalizeSummary(payload as ApiSummaryResponse), onSummary, onError, onStatus)
}
