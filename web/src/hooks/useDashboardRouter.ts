import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { nodePath, parseDashboardRoute, type DashboardRoute } from '../lib/route'

function blurActiveElement() {
  if (typeof document === 'undefined') return
  const activeElement = document.activeElement
  if (activeElement instanceof HTMLElement || activeElement instanceof SVGElement) activeElement.blur()
}

export function useDashboardRouter(onNavigateNode?: () => void) {
  const [route, setRoute] = useState<DashboardRoute>(() => parseDashboardRoute(window.location.pathname))
  const onNavigateNodeRef = useRef(onNavigateNode)
  onNavigateNodeRef.current = onNavigateNode
  const routeKindRef = useRef(route.kind)
  routeKindRef.current = route.kind
  // Where the reader was on the home page; coming back returns there.
  const homeScrollRef = useRef(0)
  const rememberHomeScroll = useCallback(() => {
    if (routeKindRef.current === 'home') homeScrollRef.current = window.scrollY
  }, [])

  // The app restores scroll itself. Left to the browser, Safari first paints the
  // home page at the top and only then jumps back to the saved position, so the
  // overview card and region bar flash on screen when returning from a detail page.
  useEffect(() => {
    if (!('scrollRestoration' in window.history)) return undefined
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => { window.history.scrollRestoration = previous }
  }, [])

  useEffect(() => {
    const normalizeUnknownHomePath = () => {
      const pathname = window.location.pathname
      if (parseDashboardRoute(pathname).kind === 'home' && pathname !== '/' && pathname !== '/index.html') {
        window.history.replaceState(null, '', '/')
      }
    }
    normalizeUnknownHomePath()
    const handlePopState = () => {
      blurActiveElement()
      rememberHomeScroll()
      normalizeUnknownHomePath()
      setRoute(parseDashboardRoute(window.location.pathname))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [rememberHomeScroll])

  useLayoutEffect(() => {
    const top = route.kind === 'home' ? homeScrollRef.current : 0
    document.documentElement.scrollTop = top
    document.body.scrollTop = top
    window.scrollTo({ left: 0, top, behavior: 'auto' })
  }, [route.kind, route.kind === 'node' ? route.nodeId : ''])

  const navigateHome = useCallback(() => {
    blurActiveElement()
    window.history.pushState(null, '', '/')
    setRoute({ kind: 'home' })
  }, [])
  const navigateAdmin = useCallback(() => {
    blurActiveElement()
    rememberHomeScroll()
    window.history.pushState(null, '', '/dashboard')
    setRoute({ kind: 'admin' })
  }, [rememberHomeScroll])
  const navigateNode = useCallback((nodeId: string) => {
    blurActiveElement()
    rememberHomeScroll()
    window.history.pushState(null, '', nodePath(nodeId))
    onNavigateNodeRef.current?.()
    setRoute({ kind: 'node', nodeId })
  }, [rememberHomeScroll])

  return { route, navigateHome, navigateAdmin, navigateNode }
}
