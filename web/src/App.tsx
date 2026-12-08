import { Activity, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, startTransition } from 'react'
import { ServerCard } from './components/ServerCard'
import { applyCustomCode } from './lib/customCode'
import { availableCurrencyOptions, billingCycleMonths, convertCurrencyAmount, normalizeCurrencyRates, rememberHomeCurrency, storedHomeCurrency, type CurrencyCode, type CurrencyRates } from './lib/currency'
import type { AdminSettings, AdminTheme, HomeCardNode } from './types'
import { DashboardHeader } from './components/DashboardHeader'
import { AdminDashboardLoadError, AdminModuleErrorBoundary } from './components/admin/AdminDashboardBoundary'
import { applyDocumentBranding, settingsForChrome, shellStyleForSettings, storedBackgroundEnabled, storedThemeOverride, useDocumentTheme } from './lib/appearance'
import { useAdminAccess } from './hooks/useAdminAccess'
import { usePublicSettings } from './hooks/usePublicSettings'
import { useDashboardRouter } from './hooks/useDashboardRouter'
import { homeRealtimeSnapshotForNodes, useSummaryController } from './hooks/useSummaryController'
import { HomeRegionFilter, HomeTopPanel, rememberHomeView, storedHomeView, type HomeView } from './components/HomeOverviewPanel'
import type { AdminDashboardContainerProps } from './components/admin/AdminDashboard'
import type { NodeDetailRouteProps } from './components/NodeDetailRoute'
import type { DashboardRoute } from './lib/route'
import { primeNodeLatency } from './api/nodeHistoryPrefetch'
import { BackIcon } from './components/icons'
import { sumValues } from './lib/number'
import { pinWallpaperHeight } from './lib/wallpaperHeight'

export { applyCustomCode, extractSafeCustomCSS } from './lib/customCode'
export { availableHistoryRanges, coerceHistoryRange, rangeRequiresAdmin } from './lib/historyRange'
export { loadStoredSummary, rememberSummary } from './lib/summaryCache'
export { adminTokenMaxAgeMs } from './lib/adminToken'
export { applyDocumentBranding, documentBrandingForSettings, shellStyleForSettings } from './lib/appearance'
export { isAdminUnauthorizedError } from './lib/adminSettings'
export { shouldRefreshHomeRealtimeSnapshot } from './hooks/useSummaryController'
export { HomeOverviewPanel, HomeRegionFilter, HomeTopPanel } from './components/HomeOverviewPanel'

const loadAdminDashboardModule = () => import('./components/admin/AdminDashboard')
const loadAdminDashboard = () => loadAdminDashboardModule().then((module) => ({ default: module.AdminDashboardContainer }))
const loadNodeDetailRouteModule = () => import('./components/NodeDetailRoute')
const LazyAdminDashboard = lazy(loadAdminDashboard)
const loadServerListModule = () => import('./components/ServerList')
const LazyServerListView = lazy<typeof import('./components/ServerList').default>(() => loadServerListModule().catch(() => ({ default: ServerListLoadError })))
function ServerListLoadError() {
  return <div className="route-state-card is-error" role="alert">列表加载失败。<button className="z-btn z-btn--sm" type="button" onClick={() => window.location.reload()}>刷新重试</button></div>
}
const LazyNodeDetailRoute = lazy(() => loadNodeDetailRouteModule().then((module) => ({ default: module.NodeDetailRoute })))
let preloadedAdminDashboard: ComponentType<AdminDashboardContainerProps> | null = null
let preloadedNodeDetailRoute: ComponentType<NodeDetailRouteProps> | null = null
let adminRoutePreload: Promise<void> | null = null
let nodeDetailRoutePreload: ReturnType<typeof loadNodeDetailRouteModule> | null = null

export async function preloadAdminRoute(): Promise<void> {
  if (adminRoutePreload === null) {
    adminRoutePreload = loadAdminDashboardModule()
      .then((adminModule) => { preloadedAdminDashboard = adminModule.AdminDashboardContainer })
      .catch((error: unknown) => {
        adminRoutePreload = null
        throw error
      })
  }
  return adminRoutePreload
}

function loadNodeDetail() {
  if (nodeDetailRoutePreload === null) {
    nodeDetailRoutePreload = loadNodeDetailRouteModule()
      .then((detailModule) => {
        preloadedNodeDetailRoute = detailModule.NodeDetailRoute
        return detailModule
      })
      .catch((error: unknown) => {
        nodeDetailRoutePreload = null
        throw error
      })
  }
  return nodeDetailRoutePreload
}

export async function preloadNodeDetailRoute(): Promise<void> {
  await loadNodeDetail()
}

function preloadNodeIntent(nodeId: string) {
  const detail = loadNodeDetail()
  void detail.catch(() => {})
  void primeNodeLatency(nodeId, async (input) => (await detail).normalizeNodeLatency(input)).catch(() => {})
}

export function DashboardRouteState({
  settings,
  message,
  isError = false,
  isAdmin = false,
  onHome,
  onAdmin,
  onThemeChange,
  onBackgroundToggle,
  backgroundEnabled,
  notFound = false,
  skeleton = false,
}: {
  settings: AdminSettings
  message: string
  isError?: boolean
  isAdmin?: boolean
  onHome: () => void
  onAdmin: () => void
  onThemeChange: (theme: AdminTheme) => void
  onBackgroundToggle?: () => void
  backgroundEnabled: boolean
  /** Not-found pages offer the same back control as the detail pages. */
  notFound?: boolean
  /** Home first load: render the overview well with placeholders so the card does not resize. */
  skeleton?: boolean
}) {
  return (
    <div className={skeleton ? 'kulin-container' : 'kulin-container route-state-container'}>
      <section className={skeleton ? 'home-top-card home-overview-card' : `home-top-card route-state-panel${isAdmin ? ' is-admin' : ''}`} aria-busy={skeleton || undefined}>
        <DashboardHeader
          settings={settings}
          onHome={onHome}
          onAdmin={isAdmin ? onHome : onAdmin}
          adminLabel={isAdmin ? '前台' : undefined}
          onThemeChange={onThemeChange}
          onBackgroundToggle={onBackgroundToggle}
          backgroundEnabled={backgroundEnabled}
        />
        {notFound && (
          <div className="route-state-back">
            <button className="route-state-back-button" type="button" onClick={onHome}>
              <BackIcon />
              <span>返回首页</span>
            </button>
          </div>
        )}
        {skeleton ? <HomeSummarySkeleton label={message} /> : message !== '' && <div className={`route-state-card${isError ? ' is-error' : ''}`}>{message}</div>}
      </section>
    </div>
  )
}

const skeletonMetrics = [
  ['status', '在线节点'], ['cost', '月均消费'], ['total home-summary__metric--upload', '累计发送'],
  ['total home-summary__metric--download', '累计接收'], ['rate home-summary__metric--upload', '上传'], ['rate home-summary__metric--download', '下载'],
] as const

function HomeSummarySkeleton({ label }: { label: string }) {
  return (
    <section className="home-summary z-well is-skeleton" aria-label={label}>
      {skeletonMetrics.map(([kind, text]) => (
        <div key={text} className={`home-summary__metric home-summary__metric--${kind}`}>
          <div className="home-summary__metric-label"><span className="home-summary__metric-icon" aria-hidden="true" /><span>{text}</span></div>
          <div className="home-summary__metric-value"><strong>--</strong></div>
        </div>
      ))}
    </section>
  )
}

export function pageTitleForRoute(route: DashboardRoute, nodeName?: string): string | undefined {
  if (route.kind === 'admin') return '后台'
  if (route.kind === 'node') return nodeName ?? '未找到'
  return undefined
}

export function homeTrafficTotalsForNodes(nodes: HomeCardNode[]): { totalUp: number; totalDown: number } {
  return {
    totalUp: sumValues(nodes.map((node) => node.netOutLifetimeBytes ?? node.netOutTotalBytes)),
    totalDown: sumValues(nodes.map((node) => node.netInLifetimeBytes ?? node.netInTotalBytes)),
  }
}

export function homeMonthlyCostForNodes(nodes: HomeCardNode[], displayCurrency: CurrencyCode, inputExchangeRates: CurrencyRates): number {
  const exchangeRates = normalizeCurrencyRates(inputExchangeRates)
  return sumValues(nodes.map((node) => {
    if (node.monthlyCostCny === null || node.monthlyCostCny === undefined) return 0
    const cycleMonths = billingCycleMonths(node.billingCycle)
    const convertedRenewal = cycleMonths > 0
      ? convertCurrencyAmount(node.renewalAmount, node.renewalCurrency, displayCurrency, exchangeRates)
      : null
    if (convertedRenewal !== null) return convertedRenewal / cycleMonths
    return convertCurrencyAmount(node.monthlyCostCny, 'CNY', displayCurrency, exchangeRates) ?? 0
  }))
}

export function orderHomeNodes(nodes: HomeCardNode[]): HomeCardNode[] {
  return nodes.map((node, index) => ({ node, index }))
    .sort((left, right) => {
      const leftOffline = left.node.status === 'online' ? 0 : 1
      const rightOffline = right.node.status === 'online' ? 0 : 1
      if (leftOffline !== rightOffline) return leftOffline - rightOffline
      return left.index - right.index
    })
    .map((entry) => entry.node)
}

function normalizeHomeRegion(countryCode: string | undefined): string {
  const code = (countryCode ?? '').trim().toUpperCase()
  if (code === 'TW') return 'CN'
  return /^[A-Z]{2}$/.test(code) ? code : ''
}

export function homeRegionOptions(nodes: HomeCardNode[]): string[] {
  const seen = new Set<string>()
  const regions: string[] = []
  nodes.forEach((node) => {
    const region = normalizeHomeRegion(node.countryCode)
    if (region === '' || seen.has(region)) return
    seen.add(region)
    regions.push(region)
  })
  return regions
}

export function homeRegionCounts(nodes: HomeCardNode[]): Record<string, number> {
  const counts: Record<string, number> = { ALL: nodes.length }
  nodes.forEach((node) => {
    const region = normalizeHomeRegion(node.countryCode)
    if (region !== '') counts[region] = (counts[region] ?? 0) + 1
  })
  return counts
}

export function filterHomeNodesByRegion(nodes: HomeCardNode[], region: string): HomeCardNode[] {
  if (region === 'ALL') return nodes
  return nodes.filter((node) => normalizeHomeRegion(node.countryCode) === region)
}

export function shouldPreloadAdminRoute(routeKind: DashboardRoute['kind'], summaryReady: boolean, adminToken: string): boolean {
  return routeKind === 'home' && summaryReady && adminToken !== ''
}

export function shouldPreloadNodeDetailRoute(routeKind: DashboardRoute['kind'], _summaryReady: boolean): boolean {
  return routeKind === 'home'
}

export function App() {
  const { state, summaryRef, homeRealtimeSnapshot } = useSummaryController()
  const [homeRegion, setHomeRegion] = useState('ALL')
  const [homeCurrency, setHomeCurrency] = useState<CurrencyCode>(storedHomeCurrency)
  const [homeView, setHomeView] = useState<HomeView>(storedHomeView)
  const { route, navigateHome, navigateAdmin, navigateNode } = useDashboardRouter()
  const { settings, settingsReady, setSettings } = usePublicSettings()
  const { adminToken, setAdminToken, expireAdminSession } = useAdminAccess()
  const [AdminDashboardRoute, setAdminDashboardRoute] = useState<ComponentType<AdminDashboardContainerProps>>(() => preloadedAdminDashboard ?? LazyAdminDashboard)
  const [NodeDetailRouteComponent, setNodeDetailRouteComponent] = useState<ComponentType<NodeDetailRouteProps>>(() => preloadedNodeDetailRoute ?? LazyNodeDetailRoute)
  const [adminSurfaceMounted, setAdminSurfaceMounted] = useState(route.kind === 'admin')
  const [adminSurfaceReady, setAdminSurfaceReady] = useState(false)
  const adminSurfaceReadyRef = useRef(false)
  const adminNavigationPendingRef = useRef(false)
  const navigateAdminRef = useRef(navigateAdmin)
  navigateAdminRef.current = navigateAdmin
  const [backgroundAssetsReady, setBackgroundAssetsReady] = useState(false)
  const [themeOverride, setThemeOverride] = useState<AdminTheme | null>(() => storedThemeOverride())
  const [backgroundEnabled, setBackgroundEnabled] = useState(() => storedBackgroundEnabled())
  const backgroundEnabledRef = useRef(backgroundEnabled)
  const effectiveSettings = useMemo(
    () => settingsForChrome(settings, themeOverride, backgroundEnabled),
    [settings, themeOverride, backgroundEnabled],
  )
  const activeTheme = useDocumentTheme(effectiveSettings)
  const shellStyle = useMemo(() => shellStyleForSettings(effectiveSettings), [effectiveSettings, activeTheme])
  const nodeRouteId = route.kind === 'node' ? route.nodeId : null

  const adoptPreloadedNodeDetailRoute = useCallback(() => {
    if (preloadedNodeDetailRoute) setNodeDetailRouteComponent(() => preloadedNodeDetailRoute as ComponentType<NodeDetailRouteProps>)
  }, [])

  useEffect(() => {
    if (nodeRouteId === null) return
    // Start both the detail surface and its initial chart request as soon as the
    // route is known. The controller reuses this request without changing data.
    preloadNodeIntent(nodeRouteId)
  }, [nodeRouteId])

  useEffect(() => {
    if (!shouldPreloadNodeDetailRoute(route.kind, state.kind === 'ready')) return undefined
    let active = true
    let timeoutId: number | null = null
    let idleId: number | null = null
    const preload = () => {
      void preloadNodeDetailRoute()
        .then(() => { if (active) adoptPreloadedNodeDetailRoute() })
        .catch(() => {})
    }
    if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(preload, { timeout: 1_000 })
    else timeoutId = window.setTimeout(preload, 0)
    return () => {
      active = false
      if (idleId !== null) window.cancelIdleCallback(idleId)
      if (timeoutId !== null) window.clearTimeout(timeoutId)
    }
  }, [route.kind, state.kind, adoptPreloadedNodeDetailRoute])

  const routeNodeName = route.kind === 'node' && state.kind === 'ready' ? state.data.nodes.find((node) => node.id === route.nodeId)?.displayName : undefined
  const loadingRoute = state.kind !== 'ready' && route.kind === 'node'
  const pageTitle = loadingRoute ? undefined : pageTitleForRoute(route, routeNodeName)
  useEffect(() => {
    applyDocumentBranding(settings, pageTitle)
  }, [settings.siteTitle, settings.logoUrl, pageTitle])

  useEffect(() => {
    applyCustomCode(settings)
  }, [settings.customCode])

  useEffect(() => {
    if (!shouldPreloadAdminRoute(route.kind, state.kind === 'ready', adminToken)) return undefined
    let active = true
    void preloadAdminRoute()
      .then(() => {
        if (!active || !preloadedAdminDashboard) return
        setAdminDashboardRoute(() => preloadedAdminDashboard as ComponentType<AdminDashboardContainerProps>)
        setAdminSurfaceMounted(true)
      })
      .catch(() => {})
    return () => { active = false }
  }, [route.kind, state.kind, adminToken])

  useEffect(() => {
    if (!settingsReady || typeof Image === 'undefined') return undefined
    const urls = [...new Set([settings.desktopBackgroundUrl || settings.backgroundUrl, settings.mobileBackgroundUrl].map((value) => value.trim()).filter(Boolean))]
    if (urls.length === 0) {
      setBackgroundAssetsReady(true)
      return undefined
    }
    let active = true
    let remaining = urls.length
    const timers: number[] = []
    setBackgroundAssetsReady(false)
    const images = urls.map((url) => {
      const image = new Image()
      image.decoding = 'async'
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        window.clearTimeout(timeoutID)
        remaining -= 1
        if (active && remaining === 0) setBackgroundAssetsReady(true)
      }
      const timeoutID = window.setTimeout(finish, 8000)
      timers.push(timeoutID)
      image.onload = finish
      image.onerror = finish
      image.src = url
      if (image.complete) queueMicrotask(finish)
      return image
    })
    return () => {
      active = false
      timers.forEach((timerID) => window.clearTimeout(timerID))
      images.forEach((image) => {
        image.onload = null
        image.onerror = null
      })
    }
  }, [settingsReady, settings.backgroundUrl, settings.desktopBackgroundUrl, settings.mobileBackgroundUrl])

  const setThemeMode = useCallback((nextTheme: AdminTheme) => {
    window.localStorage.setItem('zeno_theme_override', nextTheme)
    setThemeOverride(nextTheme)
  }, [])

  const toggleBackground = useCallback(() => {
    const nextValue = !backgroundEnabledRef.current
    backgroundEnabledRef.current = nextValue
    window.localStorage.setItem('zeno_background_enabled', String(nextValue))
    setBackgroundEnabled(nextValue)
  }, [])

  const backgroundConfigured = (settings.desktopBackgroundUrl || settings.backgroundUrl || settings.mobileBackgroundUrl).trim() !== ''
  const backgroundToggle = settingsReady && backgroundConfigured && (!backgroundEnabled || backgroundAssetsReady) ? toggleBackground : undefined
  const nodes = state.kind === 'ready' ? state.data.nodes : []
  const rawExchangeRates = state.kind === 'ready' ? state.data.exchangeRates : null
  const servicesKey = state.kind === 'ready' ? state.data.services.map((service) => service.id).join('\n') : ''
  const targetOrder = useMemo(
    () => (servicesKey === '' ? undefined : servicesKey.split('\n')),
    [servicesKey],
  )
  const homeRealtimeNodes = homeRealtimeSnapshot?.nodes ?? nodes
  const homeNodes = useMemo(() => orderHomeNodes(homeRealtimeNodes), [homeRealtimeNodes])
  const homeRegions = useMemo(() => homeRegionOptions(homeNodes), [homeNodes])
  const homeRegionCountMap = useMemo(() => homeRegionCounts(homeNodes), [homeNodes])
  const activeHomeRegion = homeRegion === 'ALL' || homeRegions.includes(homeRegion) ? homeRegion : 'ALL'
  const visibleHomeNodes = useMemo(() => filterHomeNodesByRegion(homeNodes, activeHomeRegion), [homeNodes, activeHomeRegion])
  const exchangeRates = useMemo(() => normalizeCurrencyRates(rawExchangeRates), [rawExchangeRates])
  const homeCurrencyOptions = useMemo(() => availableCurrencyOptions(exchangeRates), [exchangeRates])
  const activeHomeCurrency = homeCurrencyOptions.some((option) => option.value === homeCurrency) ? homeCurrency : 'CNY'
  const selectedNode = route.kind === 'node' ? nodes.find((node) => node.id === route.nodeId) : undefined
  // Once the home page has been shown it stays mounted (hidden) behind other routes,
  // so coming back reveals the same DOM instead of rebuilding and repainting it.
  const [homeVisited, setHomeVisited] = useState(route.kind === 'home')
  if (route.kind === 'home' && !homeVisited) setHomeVisited(true)
  const totalCount = homeRealtimeNodes.length
  const onlineCount = useMemo(() => homeRealtimeNodes.filter((node) => node.status === 'online').length, [homeRealtimeNodes])
  const offlineCount = useMemo(() => homeRealtimeNodes.filter((node) => node.status === 'offline').length, [homeRealtimeNodes])
  const { totalUp, totalDown } = useMemo(() => homeTrafficTotalsForNodes(homeRealtimeNodes), [homeRealtimeNodes])
  const monthlyCost = useMemo(() => homeMonthlyCostForNodes(homeRealtimeNodes, activeHomeCurrency, exchangeRates), [homeRealtimeNodes, activeHomeCurrency, exchangeRates])
  const currentRealtimeSnapshot = homeRealtimeSnapshot ?? homeRealtimeSnapshotForNodes(homeRealtimeNodes)
  const upSpeed = currentRealtimeSnapshot.upSpeed
  const downSpeed = currentRealtimeSnapshot.downSpeed
  const hasBackgroundImage = (effectiveSettings.desktopBackgroundUrl || effectiveSettings.backgroundUrl || effectiveSettings.mobileBackgroundUrl).trim() !== ''
  useEffect(() => (hasBackgroundImage ? pinWallpaperHeight() : undefined), [hasBackgroundImage])
  const changeHomeCurrency = useCallback((currency: CurrencyCode) => {
    rememberHomeCurrency(currency)
    setHomeCurrency(currency)
  }, [])
  const changeHomeView = useCallback((view: HomeView) => {
    rememberHomeView(view)
    // Keep the current view on screen until the other one is ready; never blank the page.
    startTransition(() => setHomeView(view))
  }, [])
  // Fetch the list-view chunk while idle so the first switch is instant.
  useEffect(() => {
    if (route.kind !== 'home' || state.kind !== 'ready' || homeView === 'list') return undefined
    const preload = () => { void loadServerListModule().catch(() => {}) }
    if (typeof window.requestIdleCallback === 'function' && typeof window.cancelIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 3000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(preload, 1500)
    return () => window.clearTimeout(id)
  }, [route.kind, state.kind, homeView])
  const preloadAdmin = useCallback(() => {
    return preloadAdminRoute()
      .then(() => {
        if (!preloadedAdminDashboard) return
        setAdminDashboardRoute(() => preloadedAdminDashboard as ComponentType<AdminDashboardContainerProps>)
        setAdminSurfaceMounted(true)
      })
  }, [])
  const navigateAdminSmoothly = useCallback(() => {
    adminNavigationPendingRef.current = true
    void preloadAdmin()
      .then(() => {
        if (!adminSurfaceReadyRef.current) return
        adminNavigationPendingRef.current = false
        navigateAdminRef.current()
      })
      .catch(() => {
        adminNavigationPendingRef.current = false
        setAdminSurfaceMounted(true)
        navigateAdminRef.current()
      })
  }, [preloadAdmin])
  const preloadAdminIntent = useCallback(() => { void preloadAdmin().catch(() => {}) }, [preloadAdmin])
  const handleAdminReadyStateChange = useCallback((ready: boolean) => {
    adminSurfaceReadyRef.current = ready
    setAdminSurfaceReady(ready)
    if (ready) setAdminSurfaceMounted(true)
    if (!ready || !adminNavigationPendingRef.current) return
    adminNavigationPendingRef.current = false
    navigateAdminRef.current()
  }, [])
  const routeStateProps = {
    settings: effectiveSettings,
    onHome: navigateHome,
    onAdmin: navigateAdminSmoothly,
    onThemeChange: setThemeMode,
    onBackgroundToggle: backgroundToggle,
    backgroundEnabled: hasBackgroundImage,
  }
  const siteTitle = effectiveSettings.siteTitle || 'Zeno'
  const pageHeading = route.kind === 'admin' ? `后台 · ${siteTitle}` : pageTitle ? `${pageTitle} · ${siteTitle}` : siteTitle
  const publicHeader = (
    <DashboardHeader settings={effectiveSettings} onHome={navigateHome} onAdmin={navigateAdminSmoothly} onAdminIntent={preloadAdminIntent} onThemeChange={setThemeMode} onBackgroundToggle={backgroundToggle} backgroundEnabled={hasBackgroundImage} />
  )

  return (
    <main className="kulin-shell" data-theme={activeTheme} data-appearance={effectiveSettings.appearancePreset} data-background={hasBackgroundImage ? 'on' : 'off'} style={shellStyle}>
      <h1 className="sr-only page-heading">{pageHeading}</h1>
      {hasBackgroundImage && (
        <div className="kulin-wall" aria-hidden="true">
          <div className="kulin-wall__track"><div className="kulin-wall__image" /></div>
        </div>
      )}
      {(adminSurfaceMounted || route.kind === 'admin') && (
        <div hidden={route.kind !== 'admin'} aria-hidden={route.kind !== 'admin'} data-admin-ready={adminSurfaceReady}>
          <AdminModuleErrorBoundary fallback={<AdminDashboardLoadError />}>
            <Suspense fallback={route.kind === 'admin' ? <DashboardRouteState {...routeStateProps} isAdmin message="" /> : null}>
              <AdminDashboardRoute
                onHome={navigateHome}
                settings={settings}
                chromeSettings={effectiveSettings}
                onAdminTokenChange={setAdminToken}
                onSettingsChange={setSettings}
                onReadyStateChange={handleAdminReadyStateChange}
                onThemeChange={setThemeMode}
                onBackgroundToggle={backgroundToggle}
                backgroundEnabled={hasBackgroundImage}
              />
            </Suspense>
          </AdminModuleErrorBoundary>
        </div>
      )}

      {route.kind !== 'admin' && state.kind === 'loading' && <DashboardRouteState {...routeStateProps} skeleton={route.kind === 'home'} message="正在读取 Controller API…" />}
      {route.kind !== 'admin' && state.kind === 'error' && <DashboardRouteState {...routeStateProps} isError message={`API 读取失败：${state.message}`} />}

      {state.kind === 'ready' && route.kind === 'node' && selectedNode && (
        <Suspense fallback={<DashboardRouteState {...routeStateProps} message="加载中…" />}>
          <NodeDetailRouteComponent
            node={selectedNode}
            summary={summaryRef.current}
            adminToken={adminToken}
            expireAdminSession={expireAdminSession}
            onBack={navigateHome}
            topHeader={publicHeader}
            targetOrderOverride={targetOrder}
            onAdmin={navigateAdminSmoothly}
          />
        </Suspense>
      )}

      {state.kind === 'ready' && route.kind === 'node' && !selectedNode && (
        <DashboardRouteState {...routeStateProps} isError notFound message={`没有找到这台服务器：${route.nodeId}`} />
      )}

      {state.kind === 'ready' && homeVisited && (
        <Activity mode={route.kind === 'home' ? 'visible' : 'hidden'}>
        <div className="kulin-container">
          <HomeTopPanel
            settings={effectiveSettings}
            totalCount={totalCount}
            onlineCount={onlineCount}
            offlineCount={offlineCount}
            monthlyCost={monthlyCost}
            displayCurrency={activeHomeCurrency}
            exchangeRates={exchangeRates}
            currencyOptions={homeCurrencyOptions}
            onCurrencyChange={changeHomeCurrency}
            totalUp={totalUp}
            totalDown={totalDown}
            upSpeed={upSpeed}
            downSpeed={downSpeed}
            onHome={navigateHome}
            onAdmin={navigateAdminSmoothly}
            onAdminIntent={preloadAdminIntent}
            onThemeChange={setThemeMode}
            onBackgroundToggle={backgroundToggle}
            backgroundEnabled={hasBackgroundImage}
            nodes={homeNodes}
            onOpenNode={navigateNode}
          />

          <HomeRegionFilter regions={homeRegions} activeRegion={activeHomeRegion} onChange={setHomeRegion} counts={homeRegionCountMap} view={homeView} onViewChange={changeHomeView} />

          {/* One always-mounted boundary: switching views inside a transition keeps the
              current view on screen until the other one has loaded. */}
          <Suspense fallback={<div className="route-state-card" role="status">正在加载服务器列表…</div>}>
            {homeView === 'list' ? (
              <LazyServerListView nodes={visibleHomeNodes} displayCurrency={activeHomeCurrency} exchangeRates={exchangeRates} onOpen={navigateNode} onIntent={preloadNodeIntent} />
            ) : (
              <section className="server-card-list" aria-label="server cards">
                {visibleHomeNodes.map((node) => <ServerCard key={node.id} node={node} serverCardTheme={effectiveSettings.serverCardTheme} displayCurrency={activeHomeCurrency} exchangeRates={exchangeRates} onOpen={navigateNode} onIntent={preloadNodeIntent} />)}
              </section>
            )}
          </Suspense>
        </div>
        </Activity>
      )}
    </main>
  )
}
