import { type CSSProperties, type RefObject, useLayoutEffect, useState } from 'react'
import { type RectLike, type ViewportSize } from '../lib/popoverBounds'

/** All portaled menus track the same ancestor scroll and window resize events. */
export function trackAnchor(update: () => void) {
  update()
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  return () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('scroll', update, true)
  }
}

export interface Anchor {
  open: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  popoverRef: RefObject<HTMLDivElement | null>
}

/** Header and install menus are anchored to the layout viewport. */
export function useWindowPopoverPosition({ open, triggerRef, popoverRef, position, settleMs }: Anchor & {
  position: (rect: RectLike, viewport: ViewportSize, element: HTMLDivElement | null) => CSSProperties
  settleMs?: number
}) {
  const [style, setStyle] = useState<CSSProperties>({})
  useLayoutEffect(() => {
    if (!open) return
    const update = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect) setStyle(position(rect, { width: window.innerWidth, height: window.innerHeight }, popoverRef.current))
    }
    const stop = trackAnchor(update)
    if (!settleMs) return stop
    const frame = window.requestAnimationFrame(update)
    const timer = window.setTimeout(update, settleMs)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      stop()
    }
  }, [open, triggerRef, popoverRef, position, settleMs])
  return style
}
