import { memo, useEffect, useRef, type KeyboardEvent } from 'react'
import type { HomeCardNode, HourlyLatencyPoint } from '../types'
import { byteUnits, formatCalendarDate, formatLatency, rateParts, scaleBytes } from '../lib/format'
import { convertCurrencyAmount, formatCycleAmount, normalizeCurrencyCode, normalizeCurrencyRates, type CurrencyCode, type CurrencyRates } from '../lib/currency'
import { isFiniteNumber, isPositiveFinite } from '../lib/number'
import { ServerFlag } from './ServerFlag'
import { packetLossTone } from './icons'
import { expiryBadge, isOfflineStatus, nodeStatusLabels, nodeVisualStatus } from '../lib/nodeHealth'

// Re-exported so the lazy list/detail chunks reach these through the entry chunk.
export { expiryBadge, formatLatency, nodeStatusLabels, nodeVisualStatus, ServerFlag }

export interface ServerCardProps {
  node: HomeCardNode
  /** Resource area style: usage rings (default) or full-width bars. */
  variant?: 'rings' | 'bars'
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
  if (value === 0) return '0\u202fB'
  const { size, power } = scaleBytes(Math.abs(value))
  const signed = value < 0 ? -size : size
  const amount = signed.toFixed(power === 0 ? 0 : 2)
  // Configured totals (quota, memory, disk) are usually whole numbers: 50 TB, not 50.00 TB.
  return `${options.total ? amount.replace(/\.00$/, '') : amount}\u202f${byteUnits[power]}`
}

/** "1.20 GB / 4 GB": the configured total drops a trailing ".00". */
function formatUsedOfTotal(used: number | null | undefined, total: number | null | undefined): string {
  return `${formatKulinBytes(used)}\u2009/\u2009${formatKulinBytes(total, { total: true })}`
}

const plainCoreLabel = { singular: 'Core', plural: 'Cores' }

/** "2 Cores", "1 Core", "1.5 Cores"; the detail page passes Virtual/Physical labels. */
export function formatCoreCount(value: number | null | undefined, label: { singular: string; plural: string } = plainCoreLabel): string {
  if (value === null || value === undefined) return `-- ${label.plural}`
  return `${value.toFixed(Number.isInteger(value) ? 0 : 1)} ${value === 1 ? label.singular : label.plural}`
}

/** The ring styles its unit separately. Bars and list rows keep the unit with the number. */
function cardPercentNumber(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return '--'
  if (value < 0.05) return '0'
  return value < 10 ? value.toFixed(1) : Math.round(value).toString()
}

export function formatCardPercent(value: number | null | undefined): string {
  const number = cardPercentNumber(value)
  return number === '--' ? number : `${number}\u202f%`
}

export function formatOnlineDays(uptimeSeconds: number | null | undefined): string {
  if (uptimeSeconds === null || uptimeSeconds === undefined || !Number.isFinite(uptimeSeconds) || uptimeSeconds < 0) return '在线 -- 天'
  if (uptimeSeconds >= 86400) return `在线 ${Math.floor(uptimeSeconds / 86400)} 天`
  if (uptimeSeconds >= 3600) return `在线 ${Math.floor(uptimeSeconds / 3600)} 小时`
  return `在线 ${Math.max(1, Math.floor(uptimeSeconds / 60))} 分钟`
}

/** "0%" when there is no loss; otherwise two decimals so small losses still show. */
function normalizeLoss(value: number | null | undefined): string {
  if (value === null || value === undefined) return '--'
  return `${value === 0 ? '0' : value.toFixed(2)}\u202f%`
}

type HistoryKind = 'latency' | 'loss'
type HistoryTone = 'good' | 'warning' | 'danger' | 'empty'

function normalizeHourlyHistory(history: HourlyLatencyPoint[] | null | undefined): HourlyLatencyPoint[] {
  const values = (history ?? []).slice(-12).map(point => {
    const { latencyMs, lossPercent } = point
    // A failed hour must not become a zero-ms sample in the line, title or summary.
    return isFiniteNumber(latencyMs) && latencyMs >= 0 && (lossPercent ?? 0) < 100
      ? point : { ...point, latencyMs: null }
  })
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

export function historyTitle(point: HourlyLatencyPoint): string {
  const latency = point.latencyMs == null ? '--' : `${point.latencyMs.toFixed(2)}\u202fms`
  const loss = point.lossPercent == null ? '--' : `${point.lossPercent.toFixed(2)}\u202f%`
  return `${historyTimestamp(point.startedAt)} · 延迟 ${latency} · 丢包 ${loss}`
}

export function hourlyTone(point: HourlyLatencyPoint): HistoryTone {
  const latency = historyTone('latency', point.latencyMs)
  const loss = historyTone('loss', point.lossPercent)
  return toneRank[loss] > toneRank[latency] ? loss : latency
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
  return formatCycleAmount(converted ?? amount, converted === null ? sourceCurrency : displayCurrency, cycle).replaceAll(' ', '\u202f')
}

/** Readings the home card and the list row both derive from one node. */
export function nodeCardReadings(node: HomeCardNode, displayCurrency: CurrencyCode, inputExchangeRates: CurrencyRates) {
  const latency = node.latencySummary
  const hourlyHistory = normalizeHourlyHistory(latency?.hourlyHistory)
  const expiry = expiryBadge(node.expiryLabel)
  const status = nodeVisualStatus(node.status)
  const offline = isOfflineStatus(node.status)
  return {
    status,
    statusText: offline ? '离线' : `${status === 'warning' ? '异常 · ' : ''}${formatOnlineDays(node.uptimeSeconds)}`,
    expiry,
    expiryDue: expiry?.days != null && expiry.days <= 7,
    memoryPercent: ratio(node.memoryUsedBytes, node.memoryTotalBytes),
    diskPercent: ratio(node.diskUsedBytes, node.diskTotalBytes),
    trafficPercent: ratio(node.monthlyBillableBytes, node.monthlyQuotaBytes),
    trafficText: formatUsedOfTotal(node.monthlyBillableBytes, node.monthlyQuotaBytes),
    latency,
    lossText: latency ? normalizeLoss(latency.lossPercent) : '--',
    hourlyHistory,
    hasHistory: hourlyHistory.some(point => point.latencyMs != null || point.lossPercent != null),
    expiryText: expiryMetricValue(expiry),
    billingText: formatRenewalCost(node.renewalAmount, node.renewalCurrency, node.billingCycle, displayCurrency, normalizeCurrencyRates(inputExchangeRates)) ?? '--',
    offline,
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
  if (prev.displayCurrency !== next.displayCurrency || prev.variant !== next.variant || prev.onOpen !== next.onOpen || prev.onIntent !== next.onIntent) {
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

export const ServerCard = memo(function ServerCard({ node, variant = 'rings', displayCurrency = 'CNY', exchangeRates: inputExchangeRates = { CNY: 1 }, onOpen, onIntent }: ServerCardProps) {
  const {
    memoryPercent, diskPercent, trafficPercent, trafficText, latency, lossText, hourlyHistory,
    billingText, offline: isOfflineCard, status, statusText, expiry, expiryDue, hasHistory,
  } = nodeCardReadings(node, displayCurrency, inputExchangeRates)
  const openHandlers = useNodeOpenHandlers(node.id, onOpen, onIntent)
  const lossMark = worstLossTone(hourlyHistory)
  const hasHealth = hasHistory || latency?.avgMs != null || latency?.lossPercent != null
  const bars = variant === 'bars'
  const Meter = bars ? BarMeter : RingMeter
  const capacity = bars ? formatUsedOfTotal : compactUsedOfTotal
  const resources = (
    <div className={`node-usage-grid${bars ? ' node-usage-grid--bars' : ''}`}>
      <Meter tone="cpu" label="CPU" percent={node.cpuPercent} detail={formatCoreCount(node.cpuCores, { singular: '核', plural: '核' })} />
      <Meter tone="memory" label="内存" percent={memoryPercent} detail={capacity(node.memoryUsedBytes, node.memoryTotalBytes)} />
      <Meter tone="disk" label="存储" percent={diskPercent} detail={capacity(node.diskUsedBytes, node.diskTotalBytes)} />
      <Meter tone="traffic" label="流量" percent={trafficPercent} detail={bars ? trafficText : compactUsedOfTotal(node.monthlyBillableBytes, node.monthlyQuotaBytes)} title={trafficText} />
    </div>
  )
  const footer = (
    <div className="node-readouts z-well">
      <div className="node-pairs">
        <div className="node-speed node-col">
          <span className="node-col__head node-col__head--net">网络</span>
          <span className="node-col__value node-col__pair">
            <NetworkRates node={node} />
          </span>
        </div>
        <div className="node-bill node-col">
          <span className="node-col__head node-col__head--bill"><WalletIcon />账单</span>
          <span className="node-col__value node-col__pair">
            {billingText !== '--' && <span>{billingText}</span>}
            {(expiry || billingText === '--') && <span className={expiryDue ? 'is-due' : undefined}>{expiry?.text ?? '--'}</span>}
          </span>
        </div>
      </div>
      <div className={`node-health node-health-row${hasHealth ? '' : ' is-empty'}`}>
        <div className="node-col" title="延迟：最近一次探测；丢包：近 24 小时平均；折线：近 12 小时，下方短线为丢包">
          <span className="node-col__head node-col__head--latency">延迟</span>
          {hasHealth ? (
            <div className="node-health-row__readings">
              <strong className="node-health-row__value">{formatLatency(latency?.avgMs)}</strong>
              <span className={`node-health-row__loss is-${lossMark}`}>丢包 {lossText}</span>
            </div>
          ) : <span className="node-health-row__empty">暂无数据</span>}
        </div>
        {hasHistory && <LatencySparkline points={hourlyHistory} />}
      </div>
    </div>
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
          {statusText}
        </span>
      </section>

      {isOfflineCard && (
        <span className="node-offline-watermark" aria-label={`${node.displayName} 离线`}>
          离线
        </span>
      )}

      <section className="node-usage" aria-label={`${node.displayName} usage`}>
        {resources}
        {footer}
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

interface MeterProps {
  tone: 'cpu' | 'memory' | 'disk' | 'traffic'
  label: string
  percent: number | null | undefined
  detail: string
  title?: string
}

/** Usage progress bar shared by the home card rows and the list meters. */
export function UsageTrack({ label, percent }: { label: string; percent: number | null | undefined }) {
  const value = clampPercent(percent)
  return (
    <div className="usage-track" role="progressbar" aria-label={`${label} usage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div className={`usage-fill is-${barTone(percent)}`} style={{ transform: `translateX(-${100 - value}%)` }} />
    </div>
  )
}

/** Compact ring caption: both values share the total's unit. */
function compactUsedOfTotal(used: number | null | undefined, total: number | null | undefined): string {
  if (!isFiniteNumber(used)) return '--'
  const short = (power: number) => (power === 0 ? 'B' : byteUnits[power].charAt(0))
  const digits = (value: number) => (value >= 100 ? 0 : value >= 10 ? 1 : 2)
  const trim = (text: string) => text.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
  if (!isPositiveFinite(total)) {
    const { size, power } = scaleBytes(Math.abs(used))
    return `${trim(size.toFixed(digits(size)))}\u202f${short(power)}`
  }
  const { size: totalSize, power } = scaleBytes(total)
  const usedSize = used / 1024 ** power
  return `${trim(usedSize.toFixed(digits(usedSize)))}\u202f/\u202f${trim(totalSize.toFixed(digits(totalSize)))}\u202f${short(power)}`
}

const RING_SIZE = 58
const RING_STROKE = 5

/** Label above the ring, percentage inside, capacity below. */
function RingMeter({ tone, label, percent, detail, title }: MeterProps) {
  const value = clampPercent(percent)
  const radius = (RING_SIZE - RING_STROKE) / 2
  const circumference = 2 * Math.PI * radius
  const number = cardPercentNumber(percent)
  const center = RING_SIZE / 2
  return (
    <div className={`usage-ring usage-ring--${tone}`} title={title}>
      <span className="usage-ring__label">{label}</span>
      <div className="usage-ring__dial" role="progressbar" aria-label={`${label} usage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
        <svg viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden="true">
          <circle className="usage-ring__track" cx={center} cy={center} r={radius} strokeWidth={RING_STROKE} />
          {value > 0 && (
            <circle
              className={`usage-ring__arc is-${barTone(percent)}`}
              cx={center} cy={center} r={radius} strokeWidth={RING_STROKE}
              strokeDasharray={circumference.toFixed(2)}
              strokeDashoffset={(circumference * (1 - value / 100)).toFixed(2)}
              transform={`rotate(-90 ${center} ${center})`}
            />
          )}
        </svg>
        <strong className="usage-ring__num">{number}{number !== '--' && <small>%</small>}</strong>
      </div>
      <span className="usage-ring__detail">{detail}</span>
    </div>
  )
}

/** Bar-card meter: coloured glyph + label, amounts, percentage, then a full-width bar. */
function BarMeter({ tone, label, percent, detail }: MeterProps) {
  return (
    <div className={`usage-bar usage-bar--${tone}`}>
      <span className="usage-bar__label">{label}</span>
      <span className="usage-bar__detail">{detail}</span>
      <strong className="usage-bar__num">{formatCardPercent(percent)}</strong>
      <UsageTrack label={label} percent={percent} />
    </div>
  )
}

const toneRank: Record<HistoryTone, number> = { empty: 0, good: 1, warning: 2, danger: 3 }

/** Worst hourly loss: the loss reading carries the same mark as the ticks under the line. */
function worstLossTone(points: HourlyLatencyPoint[]): HistoryTone {
  return points.reduce<HistoryTone>((worst, point) => {
    const tone = historyTone('loss', point.lossPercent)
    return toneRank[tone] > toneRank[worst] ? tone : worst
  }, 'empty')
}

/** The latency tone most measured hours share; ties go to the calmer tone. */
function sparkBaseTone(samples: (number | null)[]): HistoryTone {
  const counts: Record<HistoryTone, number> = { empty: 0, good: 0, warning: 0, danger: 0 }
  samples.forEach(value => { if (value !== null) counts[historyTone('latency', value)] += 1 })
  return (['good', 'warning', 'danger'] as const).reduce<HistoryTone>((best, tone) => (counts[tone] > counts[best] ? tone : best), 'good')
}

/** Preserve hourly gaps. The line and its dots speak for latency only; packet loss
    is a separate tick below the line, never a dot and never a zero-ms reading. */
function LatencySparkline({ points }: { points: HourlyLatencyPoint[] }) {
  const samples = points.map(point => point.latencyMs ?? null)
  const values = samples.filter(value => value !== null)
  // Scale to this node's own range so steady lines sit mid-height and small
  // swings stay visible; a minimum span keeps 1 ms jitter from looking dramatic.
  const min = values.length ? Math.min(...values) : 0
  const max = values.length ? Math.max(...values) : 0
  const mean = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
  const span = Math.max(max - min, mean * 0.12, 4) * 1.3
  const low = (min + max) / 2 - span / 2
  // The line takes the usual tone, so a steadily far node is one orange line;
  // dots only mark hours worse than that.
  const baseTone = sparkBaseTone(samples)
  const lossTones = points.map(point => historyTone('loss', point.lossPercent))
  const hasLoss = lossTones.some(tone => toneRank[tone] > toneRank.good)
  // Loss ticks get their own lane, so the line moves up only when there are any.
  const base = hasLoss ? 20 : 27
  const height = base - 3
  const segments: string[][] = []
  const markers = samples.map((value, index) => {
    const x = index * 10
    if (value === null) return null
    const tone = historyTone('latency', value)
    const y = base - (value - low) / span * height
    const start = samples[index - 1] == null
    if (start) segments.push([])
    segments[segments.length - 1].push(`${x},${y.toFixed(2)}`)
    const isolated = start && samples[index + 1] == null
    if (toneRank[tone] <= toneRank[baseTone] && !isolated) return null
    return <path key={index} className={`spark-dot is-${tone}`} d={`M${x} ${y}h0`} />
  })
  const label = `${historyStripSummary('latency', '延迟', points)}；${historyStripSummary('loss', '丢包', points)}`
  return (
    <svg className={`node-spark${baseTone === 'good' ? '' : ` is-${baseTone}`}`} viewBox="-2 0 114 30" preserveAspectRatio="none" role="img" aria-label={label}>
      {segments.map((segment, index) => {
        if (segment.length < 2) return null
        const line = `M${segment.join(' L')}`
        return (
          <g key={index}>
            <path className="spark-area" d={`${line} V30 h-${(segment.length - 1) * 10} Z`} />
            <path className="spark-line" d={line} />
          </g>
        )
      })}
      {markers}
      {lossTones.map((tone, index) => toneRank[tone] > toneRank.good
        ? <path key={index} className={`spark-tick is-${tone}`} d={`M${index * 10} 25v3`} /> : null)}
      {points.map((point, index) => (
        <rect key={index} x={index * 10 - 5} y="0" width="10" height="30" fill="transparent">
          <title>{historyTitle(point)}</title>
        </rect>
      ))}
    </svg>
  )
}

/** Fixed number and unit slots keep the arrows and numbers in place. */
function RateValue({ direction, value }: { direction: 'up' | 'down'; value: number | null | undefined }) {
  const { number, unit } = rateParts(value)
  const text = unit ? `${number}\u202f${unit}` : number
  return (
    <span className="node-rate" aria-label={`${direction === 'up' ? '上传' : '下载'} ${text}`}>
      <svg className={`node-col__arrow is-${direction}`} viewBox="0 0 24 24" aria-hidden="true">
        <path d={direction === 'up' ? 'M12 19V5m-6 6 6-6 6 6' : 'M12 5v14m6-6-6 6-6-6'} />
      </svg>
      <span className="node-rate__num">{number}</span>
      <span className="node-rate__unit">{unit}</span>
    </span>
  )
}

export function NetworkRates({ node }: { node: Pick<HomeCardNode, 'netOutSpeedBps' | 'netInSpeedBps'> }) {
  return (
    <>
      <RateValue direction="up" value={node.netOutSpeedBps} />
      <RateValue direction="down" value={node.netInSpeedBps} />
    </>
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
