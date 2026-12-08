import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseDashboardRoute } from '../lib/route'
import { createDashboardNavigation } from './useDashboardRouter'

// History updates location/state before dispatching popstate. Keep the old DOM's
// scrollY until the router commits its chosen destination, as in the browser.
function browser(start = '/') {
  const entries = [{ path: start, state: null as unknown }]
  let index = 0
  const win = {
    scrollY: 0, location: { pathname: start },
    history: {
      get state() { return entries[index].state },
      replaceState(state: unknown) { entries[index].state = state },
      pushState(state: unknown, _: string, path: string) {
        entries.splice(++index, Infinity, { path, state }); win.location.pathname = path
      },
    },
  }
  vi.stubGlobal('window', win)
  const mount = () => createDashboardNavigation(parseDashboardRoute(win.location.pathname), screen => { win.scrollY = screen.top })
  let nav = mount()
  return {
    get nav() { return nav }, win,
    travel(by: number) { index += by; win.location.pathname = entries[index].path; nav.pop(); return win.scrollY },
    reload() { win.scrollY = 0; nav = mount() },
  }
}

afterEach(() => vi.unstubAllGlobals())
describe('dashboard history scroll', () => {
  it('keeps each home entry separate, including positions changed before a browser traversal', () => {
    const b = browser()
    b.win.scrollY = 1500; b.nav.navigateNode('a')
    expect(b.win.scrollY).toBe(0)
    b.nav.navigateHome(); expect(b.win.scrollY).toBe(1500)
    b.win.scrollY = 300; b.nav.navigateAdmin(); expect(b.win.scrollY).toBe(0)
    expect(b.travel(-1)).toBe(300)
    b.win.scrollY = 400
    expect(b.travel(-1)).toBe(0)
    expect(b.travel(-1)).toBe(1500)
    expect(b.travel(1)).toBe(0)
    expect(b.travel(1)).toBe(400)
    b.travel(-1); b.nav.navigateHome() // old forward entry is discarded
    expect(b.win.scrollY).toBe(1500)
  })

  it('recovers the originating home entry after a detail reload but not on a fresh deep link', () => {
    const b = browser(); b.win.scrollY = 730; b.nav.navigateNode('a'); b.reload()
    expect(b.travel(-1)).toBe(730)
    const fresh = browser('/server/b'); fresh.win.scrollY = 500; fresh.nav.navigateHome()
    expect(fresh.win.scrollY).toBe(0)
  })
})
