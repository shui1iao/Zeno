import { useLayoutEffect, useState } from 'react'
import { nodePath, parseDashboardRoute, type DashboardRoute } from '../lib/route'

function blurActiveElement() {
  if (typeof document === 'undefined') return
  const activeElement = document.activeElement
  if (activeElement instanceof HTMLElement || activeElement instanceof SVGElement) activeElement.blur()
}

function readRoute() {
  return parseDashboardRoute(window.location.pathname)
}

// popstate runs after history.state changes: keep the outgoing entry's index
// separately. Truncate discarded forward entries on push, just like the browser.
export function createDashboardNavigation(initial: DashboardRoute, show: (screen: { route: DashboardRoute; top: number }) => void) {
  const { history } = window
  const positions: number[] = []
  let index: number = history.state?.zenoIndex ?? 0
  let lastHome = history.state?.zenoHomeY ?? 0
  let home = initial.kind === 'home'

  function change(path?: string) {
    if (home) {
      positions[index] = lastHome = Math.max(0, window.scrollY)
      // Keep the entry usable if the detail page is reloaded before Back.
      if (path) history.replaceState({ ...history.state, zenoHomeY: lastHome }, '')
    }
    blurActiveElement()
    if (path) {
      positions.length = ++index
      history.pushState({ zenoIndex: index, zenoHomeY: lastHome }, '', path)
    } else {
      index = history.state?.zenoIndex ?? 0
    }
    const route = readRoute()
    home = route.kind === 'home'
    lastHome = (home ? positions[index] : undefined) ?? history.state?.zenoHomeY ?? 0
    show({ route, top: home ? lastHome : 0 })
  }

  return {
    pop: () => change(),
    navigateHome: () => change('/'),
    navigateAdmin: () => change('/dashboard'),
    navigateNode: (id: string) => change(nodePath(id)),
  }
}

function restore(top: number) {
  window.scrollTo({ left: 0, top, behavior: 'instant' })
}

// A fresh document may still be loading the summary or the lazy list chunk.
// Restore nonzero offsets only once the full-height home DOM is committed.
export function RestoreHomePosition({ top }: { top: number }) {
  useLayoutEffect(() => restore(top), [top])
  return null
}

export function useDashboardRouter() {
  const [screen, show] = useState(() => ({ route: readRoute(), top: 0 }))
  const [navigation] = useState(() => createDashboardNavigation(screen.route, show))
  useLayoutEffect(() => {
    const { history, location } = window
    const previous = history.scrollRestoration
    if (previous) history.scrollRestoration = 'manual'
    function normalize() {
      if (readRoute().kind === 'home' && location.pathname !== '/' && location.pathname !== '/index.html') history.replaceState(history.state, '', '/')
    }
    normalize()
    const pop = () => { normalize(); navigation.pop() }
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('popstate', pop)
      if (previous) history.scrollRestoration = previous
    }
  }, [navigation])

  useLayoutEffect(() => {
    if (!screen.top) restore(0)
  }, [screen])
  return { ...screen, ...navigation }
}
