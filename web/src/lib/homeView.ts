import { isHomeView, type HomeView } from '../types'

export const homeViewStorageKey = 'zeno_home_view'

/** This browser's own home layout pick, or null to follow the site default. */
export function storedHomeView(): HomeView | null {
  // No window (SSR/tests) or blocked storage both land in the catch.
  try {
    const value = localStorage.getItem(homeViewStorageKey)
    return isHomeView(value) ? value : null
  } catch {
    return null
  }
}

export function rememberHomeView(view: HomeView): void {
  try { localStorage.setItem(homeViewStorageKey, view) } catch { /* storage unavailable */ }
}

export function forgetHomeView(): void {
  try { localStorage.removeItem(homeViewStorageKey) } catch { /* storage unavailable */ }
}
