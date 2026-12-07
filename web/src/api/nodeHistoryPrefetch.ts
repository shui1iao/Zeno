import { adminCookieSessionMarker, captureAdminTokenIdentity } from '../lib/adminToken'
import type { ApiLatencyResponse, NodeLatencyData } from './apiTypes'

export function optionalAdminHeaders(adminToken?: string): HeadersInit {
  return adminToken && adminToken !== adminCookieSessionMarker ? { Accept: 'application/json', 'X-Admin-Token': adminToken } : { Accept: 'application/json' }
}

const nodeDetailPrefetchRetentionMs = 60 * 1000
const nodeDetailPrefetchTimeoutMs = 10_000
const nodeDetailPrefetchMaxEntries = 4
export interface NodeDetailPrefetch<T> {
  promise: Promise<T>
  consumed: boolean
  data?: T
}
export const nodeLatencyPrefetches = new Map<string, NodeDetailPrefetch<NodeLatencyData>>()

export function nodeDetailPrefetchKey(nodeId: string, range: string, adminToken?: string): string {
  const credential = adminToken === adminCookieSessionMarker
    ? `cookie:${captureAdminTokenIdentity(adminToken).generation}`
    : adminToken ?? null
  return JSON.stringify([nodeId, range, credential])
}

export function touchNodeDetailPrefetch<T>(entries: Map<string, NodeDetailPrefetch<T>>, key: string, entry: NodeDetailPrefetch<T>): void {
  entries.delete(key)
  entries.set(key, entry)
}

function pruneNodeDetailPrefetches<T>(entries: Map<string, NodeDetailPrefetch<T>>): void {
  while (entries.size > nodeDetailPrefetchMaxEntries) {
    const oldestKey = entries.keys().next().value as string | undefined
    if (oldestKey === undefined) break
    entries.delete(oldestKey)
  }
}

export async function fetchLatencyPayload(nodeId: string, range: string, adminToken?: string, signal?: AbortSignal): Promise<ApiLatencyResponse> {
  const response = await fetch(`/api/public/v1/nodes/${encodeURIComponent(nodeId)}/latency?range=${encodeURIComponent(range)}`, { signal, headers: optionalAdminHeaders(adminToken) })
  if (!response.ok) {
    throw new Error(`latency request failed: ${response.status}`)
  }
  return response.json() as Promise<ApiLatencyResponse>
}

export function prefetchNodeDetail<T>(entries: Map<string, NodeDetailPrefetch<T>>, key: string, load: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const existing = entries.get(key)
  if (existing) {
    touchNodeDetailPrefetch(entries, key, existing)
    return existing.promise
  }

  const controller = new AbortController()
  const request = load(controller.signal)
  const entry: NodeDetailPrefetch<T> = { promise: request, consumed: false }
  const timeoutId = setTimeout(() => controller.abort(), nodeDetailPrefetchTimeoutMs)
  entries.set(key, entry)
  pruneNodeDetailPrefetches(entries)
  request.then(
    (data) => {
      clearTimeout(timeoutId)
      entry.data = data
      setTimeout(() => {
        if (entries.get(key) === entry) entries.delete(key)
      }, nodeDetailPrefetchRetentionMs)
    },
    () => {
      clearTimeout(timeoutId)
      if (entries.get(key) === entry) entries.delete(key)
    },
  )
  return request
}

// Start the intent request now. The detail route, loaded in parallel, owns its parser.
export function primeNodeLatency(nodeId: string, normalize: (input: ApiLatencyResponse) => Promise<NodeLatencyData>) {
  return prefetchNodeDetail(nodeLatencyPrefetches, nodeDetailPrefetchKey(nodeId, '1d'), (signal) =>
    fetchLatencyPayload(nodeId, '1d', undefined, signal).then(normalize))
}
