/**
 * Mobile browsers resize the viewport while their toolbars collapse and expand
 * on scroll; a wallpaper sized from the viewport (100vh/lvh, cover) is then
 * rescaled mid-scroll. Pin the wallpaper height to a fixed pixel value that is
 * at least the full screen height, and only recompute it when the orientation
 * actually changes.
 */
export function pinWallpaperHeight(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const root = document.documentElement
  const portrait = window.matchMedia('(orientation: portrait)')
  let lastPortrait: boolean | null = null
  let settleTimer: number | undefined

  const apply = (force = false) => {
    const isPortrait = portrait.matches
    if (!force && isPortrait === lastPortrait) return
    lastPortrait = isPortrait
    const { width, height } = window.screen
    const screenHeight = isPortrait ? Math.max(width, height) : Math.min(width, height)
    const pinned = Math.ceil(Math.max(screenHeight || 0, window.innerHeight, root.clientHeight))
    if (pinned > 0) root.style.setProperty('--zeno-wall-h', `${pinned}px`)
  }

  apply(true)
  const onOrientation = () => {
    // Let the browser settle on the new orientation before measuring.
    window.clearTimeout(settleTimer)
    settleTimer = window.setTimeout(() => apply(), 250)
  }
  portrait.addEventListener('change', onOrientation)
  return () => {
    window.clearTimeout(settleTimer)
    portrait.removeEventListener('change', onOrientation)
    root.style.removeProperty('--zeno-wall-h')
  }
}
