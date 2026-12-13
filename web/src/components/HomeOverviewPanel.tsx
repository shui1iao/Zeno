import { memo, useCallback, useId, useRef, useState, type ReactNode } from 'react'
import { DashboardHeader } from './DashboardHeader'
import { ServerFlag } from './ServerFlag'
import { SlidingSelector } from './SlidingSelector'
import HomeStatusMatrix from './HomeStatusMatrix'
import { availableCurrencyOptions, formatCurrencyAmount, normalizeCurrencyCode, normalizeCurrencyRates, type CurrencyCode, type CurrencyRates } from '../lib/currency'
import { defaultSettings } from '../lib/appearance'
import { byteUnits, scaleBytes } from '../lib/format'
import type { AdminSettings, AdminTheme, HomeCardNode, HomeView } from '../types'
import { useRouteMenuOpen } from './routeMenu'

// Rates trim trailing zeros (1.5 MB / s); cumulative totals always show two
// decimals so that the two counters line up.
function byteParts(value: number, trimZeros: boolean): { value: string; unit: string } {
  if (!Number.isFinite(value) || value <= 0) return { value: '0', unit: 'B' }
  const { size, power } = scaleBytes(value)
  const fixed = size.toFixed(power === 0 ? 0 : 2)
  return { value: trimZeros && power > 0 ? fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') : fixed, unit: byteUnits[power] }
}

function compactRateParts(value: number): { value: string; unit: string } {
  const parts = byteParts(value, true)
  return { value: parts.value, unit: `${parts.unit}\u202f/\u202fs` }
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

export type { HomeView } from '../types'
export { homeViewStorageKey, rememberHomeView, storedHomeView } from '../lib/homeView'

const homeViewOptions = [
  { value: 'card' as const, ariaLabel: '环形卡片', title: '环形卡片', content: <ViewRingsIcon /> },
  { value: 'bars' as const, ariaLabel: '横条卡片', title: '横条卡片', content: <ViewBarsIcon /> },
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

function ViewRingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.6 17.5a8.5 8.5 0 1 1 14.8 0" />
      <path d="m12 13 3.6-3.6" />
    </svg>
  )
}

function ViewBarsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M4 12h10M4 17h13" />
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

function HomeTrafficSummary({ direction, speed, bytes }: { direction: 'upload' | 'download'; speed: number; bytes: number }) {
  const isUpload = direction === 'upload'
  const rate = compactRateParts(speed)
  const total = totalBytesParts(bytes)
  return (
    <div className="home-summary__group">
      <div className={`home-summary__metric home-summary__metric--rate home-summary__metric--${direction}`} aria-label={isUpload ? 'upload rate' : 'download rate'}>
        <div className="home-summary__metric-label">
          <span className="home-summary__metric-icon"><HomeTrafficDirectionIcon direction={direction} /></span>
          <span className="home-summary__wide">{isUpload ? '上传' : '下载'}</span>
        </div>
        <div className="home-summary__metric-value home-summary__metric-value--rate">
          <strong>{rate.value}</strong>
          <span>{rate.unit}</span>
        </div>
      </div>
      <div className={`home-summary__metric home-summary__metric--total home-summary__metric--${direction}`} aria-label={isUpload ? 'total sent' : 'total received'}>
        <span className="home-summary__wide">{isUpload ? '累计发送' : '累计接收'}</span>
        <span className="home-summary__compact">{isUpload ? '已发' : '已收'}</span>
        <span className="home-summary__metric-value">{total.value}&#8239;{total.unit}</span>
      </div>
    </div>
  )
}

export interface HomeCurrencyMenuProps {
  value: CurrencyCode
  options: ReadonlyArray<{ value: CurrencyCode; label: string; shortLabel: string; flagCode: string }>
  onChange?: (currency: CurrencyCode) => void
}

// The closed currency button needs no overlay positioning or listbox handlers.
const loadCurrencyPopover = () => import('./HomeCurrencyPopover')

function HomeCurrencyMenu({ value, options, onChange }: HomeCurrencyMenuProps) {
  const [open, setOpen] = useRouteMenuOpen()
  const menuId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const [Popover, setPopover] = useState<typeof import('./HomeCurrencyPopover').default | null>(null)
  const [failed, setFailed] = useState(false)
  const prepare = () => {
    if (Popover) return
    void loadCurrencyPopover().then(module => setPopover(() => module.default), () => setFailed(true))
  }
  const selectedOption = options.find(option => option.value === value) ?? options[0]

  const dismiss = useCallback(() => setOpen(false), [])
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
        onPointerEnter={prepare}
        onFocus={prepare}
        onBlur={Popover ? undefined : dismiss}
        onClick={() => { prepare(); setOpen(current => !current) }}
        onKeyDown={(event) => {
          if (!Popover && event.key === 'Escape') dismiss()
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          prepare()
          setOpen(true)
        }}
      >
        <span className="home-currency-select__value">{selectedOption?.shortLabel ?? value}</span>
      </button>
      {Popover ? (
        <Popover open={open} dismiss={dismiss} triggerRef={triggerRef} menuId={menuId} options={options} value={value} onChange={onChange} />
      ) : open && failed && <span role="alert">币种加载失败，请刷新重试</span>}
    </div>
  )
}

export const HomeOverviewPanel = memo(function HomeOverviewPanel({ totalCount, onlineCount, monthlyCost, displayCurrency = 'CNY', totalUp, totalDown, upSpeed, downSpeed, nodes, onOpenNode }: HomeOverviewPanelProps) {
  const activeCurrency = normalizeCurrencyCode(displayCurrency)
  const monthlyCostText = formatCurrencyAmount(monthlyCost, activeCurrency, { fixed: true, spaced: true }).replace(' ', '\u202f')
  return (
    <section className="home-summary z-well" aria-label="server overview">
      <div className="home-summary__group">
        <div className="home-summary__metric home-summary__metric--status" aria-label="服务器在线摘要">
          <div className="home-summary__metric-label">
            <span className="home-summary__status-dot" aria-hidden="true"><i className={`z-dot ${onlineCount > 0 ? 'is-online' : 'is-offline'}`} /></span>
            <span className="home-summary__wide">在线节点</span>
          </div>
          <div className="home-summary__metric-value home-summary__metric-value--status">
            <strong>{onlineCount}</strong>
            <span>/&#8239;{totalCount}</span>
            {nodes && <HomeStatusMatrix nodes={nodes} onOpenNode={onOpenNode} />}
          </div>
        </div>
        <div className="home-summary__metric home-summary__metric--cost" aria-label="月均消费">
          <span className="home-summary__wide">月均消费</span>
          <span className="home-summary__compact">月均</span>
          <span className="home-summary__metric-value">{monthlyCostText}</span>
        </div>
      </div>
      <HomeTrafficSummary direction="upload" speed={upSpeed} bytes={totalUp} />
      <HomeTrafficSummary direction="download" speed={downSpeed} bytes={totalDown} />
    </section>
  )
})
