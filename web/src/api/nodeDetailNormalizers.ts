import type { LatencyPoint, StatePoint } from '../types'
import { finiteOrNull } from '../lib/number'
import type { ApiLatencyResponse, ApiLatencySeries, ApiStatePoint, ApiStateResponse, NodeLatencyData, NodeStateData } from './apiTypes'
import { normalizeLatencyPoint } from './publicNormalizers'

export function normalizeNodeLatency(input: ApiLatencyResponse): NodeLatencyData {
  return {
    nodeId: input.node_id,
    range: input.range,
    points: normalizeNodeLatencyPoints(input),
    snapshotKey: nodeLatencySnapshotKey(input),
  }
}

type SnapshotHash = { first: number; second: number }

const snapshotNumberBuffer = new ArrayBuffer(8)
const snapshotNumberView = new DataView(snapshotNumberBuffer)

function mixSnapshotHash(hash: SnapshotHash, value: number): void {
  const part = value | 0
  hash.first = Math.imul(hash.first ^ part, 16_777_619)
  hash.second = Math.imul(hash.second ^ part, 2_246_822_519)
}

function mixSnapshotString(hash: SnapshotHash, value: string): void {
  mixSnapshotHash(hash, value.length)
  for (let index = 0; index < value.length; index += 1) mixSnapshotHash(hash, value.charCodeAt(index))
}

function mixSnapshotNumber(hash: SnapshotHash, value: number | null | undefined): void {
  if (value === null || value === undefined) {
    mixSnapshotHash(hash, 0x6d2b79f5)
    return
  }
  if (!Number.isFinite(value)) {
    mixSnapshotHash(hash, 0x1b873593)
    return
  }
  snapshotNumberView.setFloat64(0, value === 0 ? 0 : value)
  mixSnapshotHash(hash, snapshotNumberView.getUint32(0))
  mixSnapshotHash(hash, snapshotNumberView.getUint32(4))
}

function mixSnapshotNumbers(hash: SnapshotHash, values: Array<number | null> | null | undefined): void {
  mixSnapshotHash(hash, values?.length ?? 0)
  for (const value of values ?? []) mixSnapshotNumber(hash, value)
}

export function nodeLatencySnapshotKey(input: ApiLatencyResponse): string {
  const hash: SnapshotHash = { first: 0x811c9dc5, second: 0x9e3779b9 }
  mixSnapshotString(hash, input.node_id)
  mixSnapshotString(hash, input.range)
  if (input.points) {
    for (const point of input.points) {
      mixSnapshotString(hash, point.ts)
      mixSnapshotString(hash, point.target_id)
      mixSnapshotString(hash, point.target_name)
      mixSnapshotNumber(hash, point.median_ms)
      mixSnapshotNumber(hash, point.avg_ms)
      mixSnapshotNumber(hash, point.loss_percent)
    }
  } else {
    mixSnapshotNumbers(hash, input.created_at)
    for (const series of input.series ?? []) {
      mixSnapshotString(hash, series.target_id)
      mixSnapshotString(hash, series.target_name)
      mixSnapshotNumbers(hash, series.created_at)
      mixSnapshotNumbers(hash, series.median_ms)
      mixSnapshotNumbers(hash, series.avg_ms)
      mixSnapshotNumbers(hash, series.loss_percent)
    }
  }
  return `${(hash.first >>> 0).toString(36)}:${(hash.second >>> 0).toString(36)}`
}

export function normalizeNodeState(input: ApiStateResponse): NodeStateData {
  return {
    nodeId: input.node_id,
    range: input.range,
    points: normalizeNodeStatePoints(input),
  }
}

export function normalizeNodeLatencyPoints(input: ApiLatencyResponse): LatencyPoint[] {
  if (input.points) return input.points.map(normalizeLatencyPoint)
  return normalizeLatencySeries(input.series, input.created_at ?? [], (series) => ({
    targetId: series.target_id,
    targetName: series.target_name,
  }))
}

type ApiLatencySeriesValues = Pick<ApiLatencySeries, 'created_at' | 'median_ms' | 'avg_ms' | 'loss_percent'>

function normalizeLatencySeries<T extends ApiLatencySeriesValues>(
  seriesList: T[] | null | undefined,
  sharedCreatedAt: number[],
  identity: (series: T) => Pick<LatencyPoint, 'targetId' | 'targetName'>,
): LatencyPoint[] {
  return (seriesList ?? []).flatMap((series) => {
    const medianValues = series.median_ms ?? []
    const avgValues = series.avg_ms ?? []
    const lossValues = series.loss_percent ?? []
    const target = identity(series)
    return (series.created_at ?? sharedCreatedAt).map((createdAt, index) => {
      const medianMs = medianValues[index] ?? null
      const tsMs = normalizeSeriesTimestampValue(createdAt)
      return {
        ts: new Date(tsMs).toISOString(),
        tsMs,
        ...target,
        medianMs,
        avgMs: avgValues[index] ?? null,
        lossPercent: lossValues[index] ?? 0,
      }
    })
  })
}

function normalizeSeriesTimestampValue(value: number): number {
  const timestamp = new Date(value).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

export function normalizeSeriesTimestamp(value: number): string {
  return new Date(normalizeSeriesTimestampValue(value)).toISOString()
}

export function normalizeStatePoint(point: ApiStatePoint): StatePoint {
  return {
    ts: point.ts,
    cpuPercent: point.cpu_percent,
    load1: point.load1 ?? null,
    load5: point.load5 ?? null,
    load15: point.load15 ?? null,
    memoryUsedBytes: point.memory_used_bytes,
    memoryTotalBytes: point.memory_total_bytes,
    swapUsedBytes: point.swap_used_bytes ?? null,
    swapTotalBytes: point.swap_total_bytes ?? null,
    diskUsedBytes: point.disk_used_bytes,
    diskTotalBytes: point.disk_total_bytes,
    netInTotalBytes: point.net_in_total_bytes,
    netOutTotalBytes: point.net_out_total_bytes,
    netInSpeedBps: point.net_in_speed_bps,
    netOutSpeedBps: point.net_out_speed_bps,
    processCount: point.process_count ?? null,
    tcpConnectionCount: point.tcp_connection_count ?? null,
    udpConnectionCount: point.udp_connection_count ?? null,
    uptimeSeconds: point.uptime_seconds,
  }
}

export function normalizeNodeStatePoints(input: ApiStateResponse): StatePoint[] {
  if (input.points) return input.points.map(normalizeStatePoint)
  const timestamps = input.created_at ?? []
  const series = input.series ?? {}
  return timestamps.map((createdAt, index) => ({
    ts: normalizeSeriesTimestamp(createdAt),
    cpuPercent: stateSeriesValue(series.cpu_percent, index),
    load1: stateSeriesValue(series.load1, index),
    load5: stateSeriesValue(series.load5, index),
    load15: stateSeriesValue(series.load15, index),
    memoryUsedBytes: stateSeriesValue(series.memory_used_bytes, index),
    memoryTotalBytes: stateSeriesValue(series.memory_total_bytes, index),
    swapUsedBytes: stateSeriesValue(series.swap_used_bytes, index),
    swapTotalBytes: stateSeriesValue(series.swap_total_bytes, index),
    diskUsedBytes: stateSeriesValue(series.disk_used_bytes, index),
    diskTotalBytes: stateSeriesValue(series.disk_total_bytes, index),
    netInTotalBytes: stateSeriesValue(series.net_in_total_bytes, index),
    netOutTotalBytes: stateSeriesValue(series.net_out_total_bytes, index),
    netInSpeedBps: stateSeriesValue(series.net_in_speed_bps, index),
    netOutSpeedBps: stateSeriesValue(series.net_out_speed_bps, index),
    processCount: stateSeriesValue(series.process_count, index),
    tcpConnectionCount: stateSeriesValue(series.tcp_connection_count, index),
    udpConnectionCount: stateSeriesValue(series.udp_connection_count, index),
    uptimeSeconds: stateSeriesValue(series.uptime_seconds, index),
  }))
}

export function stateSeriesValue(values: Array<number | null> | null | undefined, index: number): number | null {
  if (!values || index < 0 || index >= values.length) return null
  return finiteOrNull(values[index])
}
