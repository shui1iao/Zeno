import { useEffect, useRef, useState } from 'react'
import { fetchSummary, subscribeSummary, type SummaryData } from '../api/summaryClient'
import { detailHttpFallbackDelayMs } from '../lib/detailTiming'
import { flushScheduledSummaryWrite, loadStoredSummary, scheduleRememberSummary } from '../lib/summaryCache'
import { startResilientLiveData } from '../lib/resilientLive'

export type SummaryLoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; data: SummaryData }
  | { kind: 'error'; message: string }

const homeRealtimeSnapshotIntervalMs = 2000
const homeRealtimeSnapshotFrameToleranceMs = 150
const homeRealtimeStartupSyncMs = 1000

export function shouldRefreshHomeRealtimeSnapshot(lastUpdatedAt: number | null, now: number, mountedAt = now): boolean {
  return lastUpdatedAt === null || now - mountedAt <= homeRealtimeStartupSyncMs || now - lastUpdatedAt >= homeRealtimeSnapshotIntervalMs - homeRealtimeSnapshotFrameToleranceMs
}

function monotonicNowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

export function useSummaryController() {
  const [state, setState] = useState<SummaryLoadState>(() => {
    const stored = loadStoredSummary()
    return stored ? { kind: 'ready', data: stored.data } : { kind: 'loading' }
  })
  const summaryRef = useRef<SummaryData | null>(state.kind === 'ready' ? state.data : null)
  const homeRealtimeMountedAtRef = useRef(monotonicNowMs())
  const homeRealtimeLastUpdatedAtRef = useRef<number | null>(null)
  const [homeRealtimeNodes, setHomeRealtimeNodes] = useState(state.kind === 'ready' ? state.data.nodes : null)

  useEffect(() => {
    let cancelled = false
    const applySummaryData = (data: SummaryData) => {
      scheduleRememberSummary(data, Date.now())
      summaryRef.current = data
      if (cancelled) return
      const now = monotonicNowMs()
      if (shouldRefreshHomeRealtimeSnapshot(homeRealtimeLastUpdatedAtRef.current, now, homeRealtimeMountedAtRef.current)) {
        homeRealtimeLastUpdatedAtRef.current = now
        setHomeRealtimeNodes(data.nodes)
      }
      setState({ kind: 'ready', data })
    }
    const stopLiveSummary = startResilientLiveData<SummaryData>({
      subscribe: subscribeSummary,
      fetch: fetchSummary,
      applyData: applySummaryData,
      initialFallbackDelayMs: detailHttpFallbackDelayMs,
      onError: (error) => {
        if (cancelled) return
        const message = error instanceof Error ? error.message : 'summary request failed'
        setState((current) => current.kind === 'ready' ? current : { kind: 'error', message })
      },
    })
    return () => {
      cancelled = true
      stopLiveSummary()
      flushScheduledSummaryWrite()
    }
  }, [])

  return { state, summaryRef, homeRealtimeNodes }
}
