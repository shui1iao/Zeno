import { memo, useCallback, useId, useRef, type ReactNode } from 'react'
import { DashboardHeader } from './DashboardHeader'
import { ServerFlag } from './ServerFlag'
import { SlidingSelector } from './SlidingSelector'
import HomeStatusMatrix from './HomeStatusMatrix'
import { availableCurrencyOptions, formatCurrencyAmount, normalizeCurrencyCode, normalizeCurrencyRates, type CurrencyCode, type CurrencyRates } from '../lib/currency'
import { defaultSettings } from '../lib/appearance'
import { byteUnits, scaleBytes } from '../lib/format'
import type { AdminSettings, AdminTheme, HomeCardNode } from '../types'
import { OverlaySurface } from './OverlaySurface'
import { routeMenuPortal, useRouteMenuOpen } from './routeMenu'
import { useAnchoredPopover } from '../hooks/useAnchoredPopover'
import { useAnchoredPopoverPosition } from '../hooks/useAnchoredPopoverPosition'

// Rates trim trailing zeros (1.5 MB/s); cumulative totals always show two
// decimals so that the two counters line up.
function byteParts(value: number, trimZeros: boolean): { value: string; unit: string } {
  if (!Number.isFinite(value) || value <= 0) return { value: '0', unit: 'B' }
  const { size, power } = scaleBytes(value)
  const fixed = size.toFixed(power === 0 ? 0 : 2)
  return { value: trimZeros && power > 0 ? fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') : fixed, unit: byteUnits[power] }
}

function compactRateParts(value: number): { value: string; unit: string } {
  const parts = byteParts(value, true)
  return { value: parts.value, unit: `${parts.unit}/s` }
}

function totalBytesParts(value: number): { value: string; unit: string } {
  return byteParts(value, false)
}

interface HomeOverviewPanelProps {
  settings?: AdminSettings
  totalCount: number
  onlineCount: number
  monthlyCost: number
  displayCurrency?: CurrencyCode
  exchangeRates?: CurrencyRates
  currencyOptions?: ReadonlyArray<{ value: CurrencyCode; label: string; shortLabel: string; flagCode: string }>
  onCurrencyChange?: (currency: CurrencyCode) => void
  totalUp: number
  totalDown: number
  upSpeed: number
  downSpeed: number
  /** Ordered home nodes for the status matrix and the attention summary. */
  nodes?: ReadonlyArray<HomeCardNode>
  onOpenNode?: (nodeId: string) => void
}

interface HomeTopPanelProps extends HomeOverviewPanelProps {
  children?: ReactNode
  onHome: () => void
  onAdmin: () => void
  onAdminIntent?: () => void
  onThemeChange?: (theme: AdminTheme) => void
  onBackgroundToggle?: () => void
  backgroundEnabled?: boolean
}

export function HomeTopPanel({ settings = defaultSettings, onHome, onAdmin, onAdminIntent, onThemeChange, onBackgroundToggle, backgroundEnabled = false, children, ...overview }: HomeTopPanelProps) {
  const headerCurrency = normalizeCurrencyCode(overview.displayCurrency ?? 'CNY')
  const headerExchangeRates = normalizeCurrencyRates(overview.exchangeRates ?? { CNY: 1 })
  const headerCurrencyOptions = overview.currencyOptions ?? availableCurrencyOptions(headerExchangeRates)
  return (
    <section className="home-top-card home-overview-card" aria-label="homepage control panel">
      <DashboardHeader
        settings={settings}
        onHome={onHome}
        onAdmin={onAdmin}
        onAdminIntent={onAdminIntent}
        leadingAction={<HomeCurrencyMenu value={headerCurrency} options={headerCurrencyOptions} onChange={overview.onCurrencyChange} />}
        onThemeChange={onThemeChange}
        onBackgroundToggle={onBackgroundToggle}
        backgroundEnabled={backgroundEnabled}
      />
      <HomeOverviewPanel settings={settings} {...overview} />
      {children}
    </section>
  )
}

export type HomeView = 'card' | 'list'

export const homeViewStorageKey = 'zeno_home_view'

export function storedHomeView(): HomeView {
  // No window (SSR/tests) or blocked storage both land in the catch.
  try {
    return localStorage.getItem(homeViewStorageKey) === 'list' ? 'list' : 'card'
  } catch {
    return 'card'
  }
}

export function rememberHomeView(view: HomeView): void {
  try { localStorage.setItem(homeViewStorageKey, view) } catch { /* storage unavailable */ }
}

const homeViewOptions = [
  { value: 'card' as const, ariaLabel: '卡片视图', title: '卡片视图', content: <ViewGridIcon /> },
  { value: 'list' as const, ariaLabel: '列表视图', title: '列表视图', content: <ViewListIcon /> },
]

const regionNames = typeof Intl.DisplayNames === 'function'
  ? new Intl.DisplayNames('zh-CN', { type: 'region', style: 'short', fallback: 'none' })
  : undefined

interface HomeRegionFilterProps {
  activeRegion: string
  onChange: (region: string) => void
  /** Server count per region code plus `ALL`. */
  counts: Readonly<Record<string, number>>
  view?: HomeView
  onViewChange?: (view: HomeView) => void
}

export const HomeRegionFilter = memo(function HomeRegionFilter({ activeRegion, onChange, counts, view, onViewChange }: HomeRegionFilterProps) {
  const options = Object.keys(counts).map(region => {
    const all = region === 'ALL'
    const label = all ? '全部' : regionNames?.of(region) ?? region
    return {
      value: region,
      className: all ? 'region-filter-all' : undefined,
      ariaLabel: all ? label : `筛选 ${label} 地区`,
      title: all ? undefined : region,
      content: (
        <>
          {all ? <span className="region-all-text">{label}</span> : <ServerFlag countryCode={region} />}
          <span className="region-count">{counts[region]}</span>
        </>
      ),
    }
  })
  return (
    <nav className="region-filter-bar" aria-label="服务器地区筛选">
      <SlidingSelector className="region-filter-buttons" role="group" ariaLabel="服务器地区" options={options} value={activeRegion} onChange={onChange} />
      {view && onViewChange && (
        <div className="home-view-slot">
          <SlidingSelector className="home-view-toggle" role="group" ariaLabel="首页视图" options={homeViewOptions} value={view} onChange={onViewChange} />
        </div>
      )}
    </nav>
  )
})

function ViewGridIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="4" width="7" height="7" rx="1.6" />
      <rect x="13" y="4" width="7" height="7" rx="1.6" />
      <rect x="4" y="13" width="7" height="7" rx="1.6" />
      <rect x="13" y="13" width="7" height="7" rx="1.6" />
    </svg>
  )
}

function ViewListIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
    </svg>
  )
}

function HomeTrafficDirectionIcon({ direction }: { direction: 'upload' | 'download' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={direction === 'upload' ? 'M12 16V4' : 'M12 4v12'} />
      <path d={direction === 'upload' ? 'm7 9 5-5 5 5' : 'm7 11 5 5 5-5'} />
      <path d="M5 20h14" />
    </svg>
  )
}

function HomeMonthlyCostIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M7 9h.01M17 15h.01" />
    </svg>
  )
}

function HomeTrafficTotalIcon({ direction }: { direction: 'upload' | 'download' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
      <path d="M7 17h.01M10 17h.01" />
      <path d={direction === 'upload' ? 'M12 12V3' : 'M12 3v9'} />
      <path d={direction === 'upload' ? 'm8.5 6.5 3.5-3.5 3.5 3.5' : 'm8.5 8.5 3.5 3.5 3.5-3.5'} />
    </svg>
  )
}

interface HomeTrafficSummaryProps {
  direction: 'upload' | 'download'
  kind: 'rate' | 'total'
  rate: ReturnType<typeof compactRateParts>
  total: ReturnType<typeof totalBytesParts>
}

function HomeTrafficSummary({ direction, kind, rate, total }: HomeTrafficSummaryProps) {
  const isUpload = direction === 'upload'
  if (kind === 'rate') {
    return (
      <div className={`home-summary__metric home-summary__metric--rate home-summary__metric--${direction}`} aria-label={isUpload ? 'upload rate' : 'download rate'}>
        <div className="home-summary__metric-label">
          <span className="home-summary__metric-icon"><HomeTrafficDirectionIcon direction={direction} /></span>
          <span>{isUpload ? '上传' : '下载'}</span>
        </div>
        <div className="home-summary__metric-value home-summary__metric-value--rate">
          <strong>{rate.value}</strong>
          <span>{rate.unit}</span>
        </div>
      </div>
    )
  }
  return (
    <div className={`home-summary__metric home-summary__metric--total home-summary__metric--${direction}`} aria-label={isUpload ? 'total sent' : 'total received'}>
      <div className="home-summary__metric-label">
        <span className="home-summary__metric-icon home-summary__metric-icon--total"><HomeTrafficTotalIcon direction={direction} /></span>
        <span>{isUpload ? '累计发送' : '累计接收'}</span>
      </div>
      <div className="home-summary__metric-value home-summary__metric-value--total">
        <strong>{total.value}</strong>
        <span>{total.unit}</span>
      </div>
    </div>
  )
}

interface HomeCurrencyMenuProps {
  value: CurrencyCode
  options: ReadonlyArray<{ value: CurrencyCode; label: string; shortLabel: string; flagCode: string }>
  onChange?: (currency: CurrencyCode) => void
}

const currencyPopoverWidth = () => 248
const currencyPopoverAlign = (width: number) => width <= 767 ? 'center' as const : 'end' as const

function HomeCurrencyMenu({ value, options, onChange }: HomeCurrencyMenuProps) {
  const [open, setOpen] = useRouteMenuOpen()
  const menuId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))
  const selectedOption = options[selectedIndex]

  const dismiss = useCallback(() => setOpen(false), [])
  const layer = useAnchoredPopover(open, triggerRef, popoverRef, dismiss, 'listbox')
  const position = useAnchoredPopoverPosition({ open: layer.active, triggerRef, popoverRef, width: currencyPopoverWidth, fallbackHeight: Math.ceil(options.length / 2) * 38 + 14, margin: 8, gap: 7, align: currencyPopoverAlign })
  const selectCurrency = (currency: CurrencyCode) => {
    onChange?.(currency)
    setOpen(false)
  }

  return (
    <div className="home-currency-menu">
      <button
        ref={triggerRef}
        className="z-btn z-btn--pill home-currency-select"
        type="button"
        title="切换首页金额单位"
        aria-label={`金额单位：${selectedOption?.label ?? value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(current => !current)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          setOpen(true)
        }}
      >
        <span className="home-currency-select__value">{selectedOption?.shortLabel ?? value}</span>
      </button>
      {layer.present && routeMenuPortal(
        <OverlaySurface ref={popoverRef} id={menuId} className="home-currency-popover" role="listbox" aria-label="金额单位" style={position.style} tabIndex={-1} data-anchored-overlay="" data-side={position.side} data-overlay-state={layer.state} onAnimationEnd={event => { if (event.target === event.currentTarget && layer.state === 'closed') layer.finishExit() }} inert={!layer.active} aria-hidden={!layer.active || undefined}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={option.value === value}
              data-active={option.value === value}
              onClick={() => selectCurrency(option.value)}
            >
              <ServerFlag countryCode={option.flagCode} className="home-currency-option__flag" />
              <span className="home-currency-option__name">{option.label.replace(` ${option.value}`, '')}</span>
              <span className="home-currency-option__code">{option.shortLabel}</span>
            </button>
          ))}
        </OverlaySurface>,
        triggerRef.current,
      )}
    </div>
  )
}

export const HomeOverviewPanel = memo(function HomeOverviewPanel({ totalCount, onlineCount, monthlyCost, displayCurrency = 'CNY', totalUp, totalDown, upSpeed, downSpeed, nodes, onOpenNode }: HomeOverviewPanelProps) {
  const uploadRate = compactRateParts(upSpeed)
  const downloadRate = compactRateParts(downSpeed)
  const activeCurrency = normalizeCurrencyCode(displayCurrency)
  const monthlyCostText = formatCurrencyAmount(monthlyCost, activeCurrency, { fixed: true, spaced: true })
  return (
    <section className="home-summary z-well" aria-label="server overview">
      <div className="home-summary__metric home-summary__metric--status" aria-label="服务器在线摘要">
        <div className="home-summary__metric-label">
          <span className="home-summary__status-dot" aria-hidden="true"><i className={`z-dot ${onlineCount > 0 ? 'is-online' : 'is-offline'}`} /></span>
          <span>在线节点</span>
        </div>
        <div className="home-summary__metric-value home-summary__metric-value--status">
          <strong>{onlineCount}</strong>
          <span>/ {totalCount}</span>
          {nodes && <HomeStatusMatrix nodes={nodes} onOpenNode={onOpenNode} />}
        </div>
      </div>
      <HomeTrafficSummary direction="upload" kind="rate" rate={uploadRate} total={totalBytesParts(totalUp)} />
      <HomeTrafficSummary direction="download" kind="rate" rate={downloadRate} total={totalBytesParts(totalDown)} />
      <div className="home-summary__metric home-summary__metric--cost" aria-label="月均消费">
        <div className="home-summary__metric-label">
          <span className="home-summary__metric-icon"><HomeMonthlyCostIcon /></span>
          <span>月均消费</span>
        </div>
        <div className="home-summary__metric-value home-summary__metric-value--cost">
          <strong>{monthlyCostText}</strong>
        </div>
      </div>
      <HomeTrafficSummary direction="upload" kind="total" rate={uploadRate} total={totalBytesParts(totalUp)} />
      <HomeTrafficSummary direction="download" kind="total" rate={downloadRate} total={totalBytesParts(totalDown)} />
    </section>
  )
})
