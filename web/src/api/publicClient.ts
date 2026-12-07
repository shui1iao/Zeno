import type { ApiLatencyResponse, ApiStateResponse, NodeLatencyData, NodeStateData } from './apiTypes'
import { subscribeLiveWebSocket, type LiveWebSocketStatus } from './summaryClient'
import { normalizeNodeLatency, normalizeNodeState } from './nodeDetailNormalizers'
import { nodeDetailPrefetchKey, nodeLatencyPrefetches, optionalAdminHeaders, prefetchNodeDetail, fetchLatencyPayload, touchNodeDetailPrefetch, type NodeDetailPrefetch } from './nodeHistoryPrefetch'
export type { ApiLatencyResponse, ApiStateResponse, ApiSummaryResponse, NodeLatencyData, NodeStateData, SummaryData } from './apiTypes'
export { normalizeSettings, normalizeSummary } from './publicNormalizers'
export { nodeLatencySnapshotKey, normalizeNodeLatency, normalizeNodeState } from './nodeDetailNormalizers'
export { fetchPublicSettings, fetchSummary, subscribeSummary, type LiveWebSocketStatus } from './summaryClient'

const nodeStatePrefetches = new Map<string, NodeDetailPrefetch<NodeStateData>>()

export function subscribeNodeLatency(nodeId: string, range: string, onLatency: (latency: NodeLatencyData) => void, onError?: (error: Error) => void, onStatus?: (status: LiveWebSocketStatus) => void): (() => void) | null {
  return subscribeLiveWebSocket(`/api/public/v1/nodes/${encodeURIComponent(nodeId)}/latency/ws?range=${encodeURIComponent(range)}`, (payload) => normalizeNodeLatency(payload as ApiLatencyResponse), onLatency, onError, onStatus)
}

export function subscribeNodeState(nodeId: string, range: string, onState: (state: NodeStateData) => void, onError?: (error: Error) => void, onStatus?: (status: LiveWebSocketStatus) => void): (() => void) | null {
  return subscribeLiveWebSocket(`/api/public/v1/nodes/${encodeURIComponent(nodeId)}/state/ws?range=${encodeURIComponent(range)}`, (payload) => normalizeNodeState(payload as ApiStateResponse), onState, onError, onStatus)
}

function awaitPrefetchedNodeDetail<T>(prefetch: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return prefetch
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'))
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'))
    signal.addEventListener('abort', abort, { once: true })
    prefetch.then(
      (data) => {
        signal.removeEventListener('abort', abort)
        resolve(data)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', abort)
        reject(error)
      },
    )
  })
}

function peekPrefetchedNodeDetail<T>(entries: Map<string, NodeDetailPrefetch<T>>, key: string): T | null {
  const entry = entries.get(key)
  if (!entry?.data) return null
  touchNodeDetailPrefetch(entries, key, entry)
  return entry.data
}

function consumePrefetchedNodeDetail<T>(entries: Map<string, NodeDetailPrefetch<T>>, key: string): Promise<T> | null {
  const prefetched = entries.get(key)
  if (prefetched && !prefetched.consumed) {
    prefetched.consumed = true
    touchNodeDetailPrefetch(entries, key, prefetched)
    return prefetched.promise
  }
  return null
}

async function requestNodeLatency(nodeId: string, range: string, adminToken?: string, signal?: AbortSignal): Promise<NodeLatencyData> {
  return normalizeNodeLatency(await fetchLatencyPayload(nodeId, range, adminToken, signal))
}

export function prefetchNodeLatency(nodeId: string, range = '1d', adminToken?: string): Promise<NodeLatencyData> {
  return prefetchNodeDetail(nodeLatencyPrefetches, nodeDetailPrefetchKey(nodeId, range, adminToken), (signal) => requestNodeLatency(nodeId, range, adminToken, signal))
}

export function peekPrefetchedNodeLatency(nodeId: string, range = '1d', adminToken?: string): NodeLatencyData | null {
  return peekPrefetchedNodeDetail(nodeLatencyPrefetches, nodeDetailPrefetchKey(nodeId, range, adminToken))
}

export async function fetchNodeLatency(nodeId: string, range = '1h', adminToken?: string, signal?: AbortSignal): Promise<NodeLatencyData> {
  const prefetched = consumePrefetchedNodeDetail(nodeLatencyPrefetches, nodeDetailPrefetchKey(nodeId, range, adminToken))
  if (prefetched) return awaitPrefetchedNodeDetail(prefetched, signal)
  return requestNodeLatency(nodeId, range, adminToken, signal)
}

async function requestNodeState(nodeId: string, range = '1h', adminToken?: string, signal?: AbortSignal): Promise<NodeStateData> {
  const response = await fetch(`/api/public/v1/nodes/${encodeURIComponent(nodeId)}/state?range=${encodeURIComponent(range)}`, { signal, headers: optionalAdminHeaders(adminToken) })
  if (!response.ok) {
    throw new Error(`state request failed: ${response.status}`)
  }
  return normalizeNodeState(await response.json() as ApiStateResponse)
}

export function prefetchNodeState(nodeId: string, range: string, adminToken?: string): Promise<NodeStateData> {
  const key = nodeDetailPrefetchKey(nodeId, range, adminToken)
  return prefetchNodeDetail(nodeStatePrefetches, key, (signal) => requestNodeState(nodeId, range, adminToken, signal))
}

export function peekPrefetchedNodeState(nodeId: string, range: string, adminToken?: string): NodeStateData | null {
  return peekPrefetchedNodeDetail(nodeStatePrefetches, nodeDetailPrefetchKey(nodeId, range, adminToken))
}

export async function fetchNodeState(nodeId: string, range = '1h', adminToken?: string, signal?: AbortSignal): Promise<NodeStateData> {
  const prefetched = consumePrefetchedNodeDetail(nodeStatePrefetches, nodeDetailPrefetchKey(nodeId, range, adminToken))
  if (prefetched) return awaitPrefetchedNodeDetail(prefetched, signal)
  return requestNodeState(nodeId, range, adminToken, signal)
}
