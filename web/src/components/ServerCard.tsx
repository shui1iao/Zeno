import { memo, useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { HomeCardNode, HourlyLatencyPoint } from '../types'
import { byteUnits, formatCalendarDate, formatLatency, scaleBytes } from '../lib/format'
import { convertCurrencyAmount, formatCycleAmount, normalizeCurrencyCode, normalizeCurrencyRates, type CurrencyCode, type CurrencyRates } from '../lib/currency'
import { isFiniteNumber, isPositiveFinite } from '../lib/number'
import { ServerFlag } from './ServerFlag'
import { packetLossTone } from './icons'
import { expiryBadge, isOfflineStatus, nodeStatusLabels, nodeVisualStatus } from '../lib/nodeHealth'

// Re-exported so the lazy list/detail chunks reach these through the entry chunk.
export { expiryBadge, formatLatency, nodeStatusLabels, nodeVisualStatus, ServerFlag }

export interface ServerCardProps {
  node: HomeCardNode
  displayCurrency?: CurrencyCode
  exchangeRates?: CurrencyRates
  onOpen?: (nodeId: string) => void
  onIntent?: (nodeId: string) => void
}

const osAsset: Record<string, string> = {
  debian: '/assets/logo/os-debian.svg',
  ubuntu: '/assets/logo/os-ubuntu.svg',
  windows: '/assets/logo/os-windows.svg',
  darwin: '/assets/logo/os-macos.svg',
  centos: '/assets/logo/linux.svg',
  alpine: '/assets/logo/linux.svg',
  linux: '/assets/logo/linux.svg',
  unknown: '/assets/logo/linux.svg',
}

export function osKindFor(os: string | undefined): string {
  const value = os?.trim().toLowerCase() ?? ''
  if (value.includes('darwin') || value.includes('macos') || value.includes('mac os')) return 'darwin'
  for (const kind of ['windows', 'debian', 'ubuntu', 'centos', 'alpine', 'linux']) {
    if (value.includes(kind)) return kind
  }
  return 'unknown'
}

export function osAssetFor(os: string | undefined): string {
  return osAsset[osKindFor(os)]
}

function ratio(used: number | null | undefined, total: number | null | undefined): number | null {
  if (used === null || used === undefined || total === null || total === undefined || total <= 0) return null
  return (used / total) * 100
}

function clampPercent(value: number | null | undefined): number {
  return isFiniteNumber(value) ? Math.max(0, Math.min(100, value)) : 0
}

function barTone(value: number | null | undefined): 'good' | 'warning' | 'danger' | 'empty' {
  if (value === null || value === undefined) return 'empty'
  if (value > 90) return 'danger'
  if (value > 60) return 'warning'
  return 'good'
}

function formatKulinBytes(value: number | null | undefined, options: { total?: boolean } = {}): string {
  if (value === null || value === undefined) return '--'
  if (value === 0) return '0 B'
  const { size, power } = scaleBytes(Math.abs(value))
  const signed = value < 0 ? -size : size
  const amount = signed.toFixed(power === 0 ? 0 : 2)
  // Configured totals (quota, memory, disk) are usually whole numbers: 50 TB, not 50.00 TB.
  return `${options.total ? amount.replace(/\.00$/, '') : amount} ${byteUnits[power]}`
}

/** "1.20 GB / 4 GB": the configured total drops a trailing ".00". */
function formatUsedOfTotal(used: number | null | undefined, total: number | null | undefined): string {
  return `${formatKulinBytes(used)} / ${formatKulinBytes(total, { total: true })}`
}

export function formatRate(value: number | null | undefined): string {
  if (value === null || value === undefined) return '--'
  return `${formatKulinBytes(value)}/s`
}

const plainCoreLabel = { singular: 'Core', plural: 'Cores' }

/** "2 Cores", "1 Core", "1.5 Cores"; the detail page passes Virtual/Physical labels. */
export function formatCoreCount(value: number | null | undefined, label: { singular: string; plural: string } = plainCoreLabel): string {
  if (value === null || value === undefined) return `-- ${label.plural}`
  return `${value.toFixed(Number.isInteger(value) ? 0 : 1)} ${value === 1 ? label.singular : label.plural}`
}

export function formatUsagePercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '--%'
  return `${value.toFixed(2)}%`
}

export function formatOnlineDays(uptimeSeconds: number | null | undefined): string {
  if (uptimeSeconds === null || uptimeSeconds === undefined || !Number.isFinite(uptimeSeconds) || uptimeSeconds < 0) return '在线 -- 天'
  return `在线 ${Math.floor(uptimeSeconds / 86400)} 天`
}

function normalizeLoss(value: number | null | undefined): string {
  if (value === null || value === undefined) return '--'
  return `${value.toFixed(2)}%`
}

type HistoryKind = 'latency' | 'loss'
type HistoryTone = 'good' | 'warning' | 'danger' | 'empty'

function normalizeHourlyHistory(history: HourlyLatencyPoint[] | null | undefined): HourlyLatencyPoint[] {
  const values = (history ?? []).slice(-12)
  return [
    ...Array.from({ length: Math.max(0, 12 - values.length) }, () => ({ startedAt: '', latencyMs: null, lossPercent: null })),
    ...values,
  ]
}

export function historyTone(kind: HistoryKind, value: number | null | undefined): HistoryTone {
  if (kind === 'loss') return packetLossTone(value)
  if (!isFiniteNumber(value) || value < 0) return 'empty'
  if (value >= 200) return 'danger'
  if (value >= 100) return 'warning'
  return 'good'
}

function historyTimestamp(value: string): string {
  const parsed = new Date(value)
  if (value.trim() === '' || Number.isNaN(parsed.getTime())) return '暂无数据'
  return `${formatCalendarDate(parsed)} ${String(parsed.getHours()).padStart(2, '0')}:00`
}

export function historyTitle(kind: HistoryKind, point: HourlyLatencyPoint): string {
  const value = kind === 'latency' ? point.latencyMs : point.lossPercent
  const label = kind === 'latency' ? '延迟' : '丢包'
  const suffix = kind === 'latency' ? 'ms' : '%'
  if (value === null || value === undefined) return `${historyTimestamp(point.startedAt)} · ${label} --`
  const separator = kind === 'latency' ? ' ' : ''
  return `${historyTimestamp(point.startedAt)} · ${label} ${value.toFixed(2)}${separator}${suffix}`
}

export function historyStripSummary(kind: HistoryKind, label: string, points: HourlyLatencyPoint[]): string {
  const values = points.map((point) => kind === 'latency' ? point.latencyMs : point.lossPercent)
  const counts = { good: 0, warning: 0, danger: 0, empty: 0 }
  values.forEach((value) => { counts[historyTone(kind, value)] += 1 })
  return `${label}近 12 小时：正常 ${counts.good} 小时，偏高 ${counts.warning} 小时，严重 ${counts.danger} 小时，无数据 ${counts.empty} 小时`
}

function expiryMetricValue(expiry: ReturnType<typeof expiryBadge>): string {
  if (!expiry) return '--'
  return expiry.text.replace(/^余\s*/, '')
}

function formatRenewalCost(amount: number | null | undefined, currency: string | null | undefined, cycle: string | null | undefined, displayCurrency: CurrencyCode, exchangeRates: CurrencyRates): string | null {
  if (!isPositiveFinite(amount)) return null
  const sourceCurrency = normalizeCurrencyCode(currency)
  const converted = convertCurrencyAmount(amount, sourceCurrency, displayCurrency, exchangeRates)
  return formatCycleAmount(converted ?? amount, converted === null ? sourceCurrency : displayCurrency, cycle)
}

/** Readings the home card and the list row both derive from one node. */
export function nodeCardReadings(node: HomeCardNode, displayCurrency: CurrencyCode, inputExchangeRates: CurrencyRates) {
  const latency = node.latencySummary
  return {
    memoryPercent: ratio(node.memoryUsedBytes, node.memoryTotalBytes),
    diskPercent: ratio(node.diskUsedBytes, node.diskTotalBytes),
    trafficPercent: ratio(node.monthlyBillableBytes, node.monthlyQuotaBytes),
    trafficText: formatUsedOfTotal(node.monthlyBillableBytes, node.monthlyQuotaBytes),
    latency,
    lossText: latency ? normalizeLoss(latency.lossPercent) : '--',
    hourlyHistory: normalizeHourlyHistory(latency?.hourlyHistory),
    expiryText: expiryMetricValue(expiryBadge(node.expiryLabel)),
    billingText: formatRenewalCost(node.renewalAmount, node.renewalCurrency, node.billingCycle, displayCurrency, normalizeCurrencyRates(inputExchangeRates)) ?? '--',
    offline: isOfflineStatus(node.status),
  }
}

function sameHourlyHistory(left?: HourlyLatencyPoint[], right?: HourlyLatencyPoint[]): boolean {
  if (left === right) return true
  if (!left || !right || left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    if (left[i].startedAt !== right[i].startedAt || left[i].latencyMs !== right[i].latencyMs || left[i].lossPercent !== right[i].lossPercent) {
      return false
    }
  }
  return true
}

function sameCurrencyRates(left?: CurrencyRates, right?: CurrencyRates): boolean {
  if (left === right) return true
  if (!left || !right) return false
  const keys = Object.keys(left) as CurrencyCode[]
  if (keys.length !== Object.keys(right).length) return false
  return keys.every((key) => left[key] === right[key])
}

export function sameServerCardProps(prev: ServerCardProps, next: ServerCardProps): boolean {
  if (prev.displayCurrency !== next.displayCurrency || prev.onOpen !== next.onOpen || prev.onIntent !== next.onIntent) {
    return false
  }
  if (!sameCurrencyRates(prev.exchangeRates, next.exchangeRates)) return false
  const a = prev.node
  const b = next.node
  if (a === b) return true
  return (
    a.id === b.id &&
    a.displayName === b.displayName &&
    a.status === b.status &&
    a.os === b.os &&
    a.countryCode === b.countryCode &&
    a.cpuCores === b.cpuCores &&
    a.cpuPercent === b.cpuPercent &&
    a.memoryUsedBytes === b.memoryUsedBytes &&
    a.memoryTotalBytes === b.memoryTotalBytes &&
    a.diskUsedBytes === b.diskUsedBytes &&
    a.diskTotalBytes === b.diskTotalBytes &&
    a.monthlyBillableBytes === b.monthlyBillableBytes &&
    a.monthlyQuotaBytes === b.monthlyQuotaBytes &&
    a.netInSpeedBps === b.netInSpeedBps &&
    a.netOutSpeedBps === b.netOutSpeedBps &&
    a.uptimeSeconds === b.uptimeSeconds &&
    a.expiryLabel === b.expiryLabel &&
    a.renewalAmount === b.renewalAmount &&
    a.renewalCurrency === b.renewalCurrency &&
    a.billingCycle === b.billingCycle &&
    a.latencySummary?.avgMs === b.latencySummary?.avgMs &&
    a.latencySummary?.lossPercent === b.latencySummary?.lossPercent &&
    sameHourlyHistory(a.latencySummary?.hourlyHistory, b.latencySummary?.hourlyHistory)
  )
}

export const ServerCard = memo(function ServerCard({ node, displayCurrency = 'CNY', exchangeRates: inputExchangeRates = { CNY: 1 }, onOpen, onIntent }: ServerCardProps) {
  const { memoryPercent, diskPercent, trafficPercent, trafficText, latency, lossText, hourlyHistory, expiryText, billingText, offline: isOfflineCard } = nodeCardReadings(node, displayCurrency, inputExchangeRates)
  const status = nodeVisualStatus(node.status)
  const hasHistory = hourlyHistory.some(point => point.latencyMs != null || point.lossPercent != null)
  const openHandlers = useNodeOpenHandlers(node.id, onOpen, onIntent)

  const health = hasHistory || latency?.avgMs != null || latency?.lossPercent != null ? (
    <div className="node-health">
      <HealthHistoryRow kind="latency" label="延迟" value={formatLatency(latency?.avgMs)} points={hourlyHistory} showStrip={hasHistory} />
      <HealthHistoryRow kind="loss" label="丢包率" value={lossText} points={hourlyHistory} showStrip={hasHistory} />
    </div>
  ) : <div className="node-health-empty">暂无延迟和丢包数据</div>
  const speed = (
    <div className="node-speed">
      <Metric tone="up" icon={<UploadIcon />} label="上传" value={formatRate(node.netOutSpeedBps)} />
      <Metric tone="down" icon={<DownloadIcon />} label="下载" value={formatRate(node.netInSpeedBps)} />
    </div>
  )
  const resources = (
    <div className="node-usage-grid">
      <UsageBar tone="cpu" label="CPU" valueText={formatUsagePercent(node.cpuPercent)} percent={node.cpuPercent} detail={formatCoreCount(node.cpuCores, { singular: '核', plural: '核' })} />
      <UsageBar tone="memory" label="内存" valueText={formatUsagePercent(memoryPercent)} percent={memoryPercent} detail={formatKulinBytes(node.memoryTotalBytes, { total: true })} />
      <UsageBar tone="disk" label="存储" valueText={formatUsagePercent(diskPercent)} percent={diskPercent} detail={formatKulinBytes(node.diskTotalBytes, { total: true })} />
      <UsageBar tone="traffic" label="流量" valueText={trafficPercent === null ? '--' : `${trafficPercent.toFixed(1)}%`} percent={trafficPercent} detail={trafficText} />
    </div>
  )
  const billing = (
    <section className="node-footer-grid z-well" aria-label={`${node.displayName} billing`}>
      <Metric tone="expiry" icon={<CalendarIcon />} label="剩余" value={expiryText} />
      <Metric tone="billing" icon={<WalletIcon />} label="账单" value={billingText} />
    </section>
  )

  return (
    <div
      className={`kulin-node-card${isOfflineCard ? ' is-offline' : ''}`}
      {...openHandlers}
    >
      <section className="node-head">
        <div className="node-title-line">
          <ServerFlag countryCode={node.countryCode} className="node-flag" />
          <p title={node.displayName}>{node.displayName}</p>
        </div>
        <img alt={node.os || 'linux'} className="node-os" data-os={osKindFor(node.os)} src={osAssetFor(node.os)} />
        <span className={`z-pill node-uptime is-${status}`}>
          {isOfflineCard ? '离线' : `${status === 'warning' ? '异常 · ' : ''}${formatOnlineDays(node.uptimeSeconds)}`}
        </span>
      </section>

      {isOfflineCard && (
        <span className="node-offline-watermark" aria-label={`${node.displayName} 离线`}>
          离线
        </span>
      )}

      <section className="node-usage" aria-label={`${node.displayName} usage`}>
        {resources}
        <div className="node-readouts">
          {billing}
          {speed}
          {health}
        </div>
      </section>
    </div>
  )
}, sameServerCardProps)


/** Shared open/prefetch behaviour for home cards and list rows. */
export function useNodeOpenHandlers(nodeId: string, onOpen?: (nodeId: string) => void, onIntent?: (nodeId: string) => void) {
  const intentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearIntentTimer = () => {
    if (intentTimerRef.current === null) return
    clearTimeout(intentTimerRef.current)
    intentTimerRef.current = null
  }
  useEffect(() => clearIntentTimer, [])
  const open = () => onOpen?.(nodeId)
  const runIntent = () => {
    clearIntentTimer()
    onIntent?.(nodeId)
  }
  return {
    role: onOpen ? 'link' : undefined,
    tabIndex: onOpen ? 0 : undefined,
    onPointerEnter: () => {
      if (!onIntent || intentTimerRef.current !== null) return
      intentTimerRef.current = setTimeout(() => {
        intentTimerRef.current = null
        onIntent(nodeId)
      }, 120)
    },
    onPointerLeave: clearIntentTimer,
    onPointerDown: runIntent,
    onFocus: runIntent,
    onBlur: clearIntentTimer,
    onClick: open,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (!onOpen) return
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        open()
      }
    },
  }
}

type ResourceTone = 'cpu' | 'memory' | 'disk' | 'traffic'

/** Usage progress bar shared by the home card rows and the list meters. */
export function UsageTrack({ label, percent }: { label: string; percent: number | null | undefined }) {
  const value = clampPercent(percent)
  return (
    <div className="usage-track" role="progressbar" aria-label={`${label} usage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div className={`usage-fill is-${barTone(percent)}`} style={{ transform: `translateX(-${100 - value}%)` }} />
    </div>
  )
}

function UsageBar({ tone, label, valueText, percent, detail }: { tone: ResourceTone; label: string; valueText: string; percent: number | null | undefined; detail: string }) {
  return (
    <div className={`usage-row usage-row--${tone}`}>
      <div className="usage-row__meta">
        <span className="usage-row__label">
          <span>{label}</span>
        </span>
        <strong>{valueText}</strong>
      </div>
      <UsageTrack label={label} percent={percent} />
      <span className="usage-row__detail">{detail}</span>
    </div>
  )
}

type MetricTone = 'up' | 'down' | 'expiry' | 'billing'

function MetricHeading({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="metric-heading">
      <span className="metric-icon">{icon}</span>
      <span className="metric-label">{label}</span>
    </span>
  )
}

function HealthHistoryRow({ kind, label, value, points, showStrip }: { kind: HistoryKind; label: string; value: string; points: HourlyLatencyPoint[]; showStrip: boolean }) {
  return (
    <div className={`node-health-metric health-${kind}`}>
      <div className="health-history-heading">
        <span className="metric-label">{label}</span>
        <strong>{value}</strong>
      </div>
      {showStrip && <div className="health-history-strip" role="img" aria-label={historyStripSummary(kind, label, points)}>
        {points.map((point, index) => {
          const metricValue = kind === 'latency' ? point.latencyMs : point.lossPercent
          return (
            <span
              key={`${point.startedAt || 'empty'}-${index}`}
              className={`history-cell history-${kind} is-${historyTone(kind, metricValue)}`}
              title={historyTitle(kind, point)}
            />
          )
        })}
      </div>}
    </div>
  )
}

function Metric({ tone, icon, label, value }: { tone: MetricTone; icon: ReactNode; label: string; value: string }) {
  return (
    <div className={`node-metric metric-${tone}`}>
      <MetricHeading icon={icon} label={label} />
      <strong>{value}</strong>
    </div>
  )
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m17 8-5-5-5 5" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 15V3" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
    </svg>
  )
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 2v4M16 2v4M3 9h18" />
      <rect x="3" y="4" width="18" height="17" rx="2" />
    </svg>
  )
}

function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 7V6a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v10H5a3 3 0 0 1-3-3V7" />
      <path d="M16 14h4" />
    </svg>
  )
}
