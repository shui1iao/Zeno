import { afterEach, expect, it, vi } from 'vitest'
import { pinWallpaperHeight } from './wallpaperHeight'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('does nothing without browser layout APIs', () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('document', {})
  expect(() => pinWallpaperHeight()()).not.toThrow()
})

it('pins screen pixels through toolbar resize, repins after rotation, and cancels a pending repin on teardown', () => {
  vi.useFakeTimers()
  const media = Object.assign(new EventTarget(), { matches: true })
  const style = { setProperty: vi.fn(), removeProperty: vi.fn() }
  const mockWindow = { matchMedia: () => media, screen: { width: 390, height: 844 }, innerHeight: 760, setTimeout, clearTimeout }
  vi.stubGlobal('window', mockWindow)
  vi.stubGlobal('document', { documentElement: { style, clientHeight: 0 } })
  const cleanup = pinWallpaperHeight()
  expect(style.setProperty).toHaveBeenLastCalledWith('--zeno-wall-h', '844px')
  mockWindow.innerHeight = 800
  media.dispatchEvent(new Event('change'))
  vi.advanceTimersByTime(250)
  expect(style.setProperty).toHaveBeenCalledTimes(1)
  media.matches = false
  mockWindow.innerHeight = 360
  media.dispatchEvent(new Event('change'))
  vi.advanceTimersByTime(250)
  expect(style.setProperty).toHaveBeenLastCalledWith('--zeno-wall-h', '390px')
  media.matches = true
  media.dispatchEvent(new Event('change'))
  cleanup()
  media.dispatchEvent(new Event('change'))
  vi.runAllTimers()
  expect(style.setProperty).toHaveBeenCalledTimes(2)
  expect(style.removeProperty).toHaveBeenCalledWith('--zeno-wall-h')
})
