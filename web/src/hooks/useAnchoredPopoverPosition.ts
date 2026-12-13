import { type CSSProperties, useLayoutEffect, useState } from 'react'
import { calculateAnchoredPopoverStyle, measureAnchoredPopoverHeight, type RectLike } from '../lib/anchoredPopover'
import { trackAnchor, type Anchor } from './useWindowPopoverPosition'

type Alignment = 'start' | 'center' | 'end'
export function useAnchoredPopoverPosition({ open, triggerRef, popoverRef, width, fallbackHeight, margin = 12, gap = 8, align = 'start', refreshKey = '' }: Anchor & {
  width: (rect: RectLike, viewportWidth: number) => number
  fallbackHeight: number
  margin?: number
  gap?: number
  align?: Alignment | ((viewportWidth: number) => Alignment)
  refreshKey?: string
}) {
  const [position, setPosition] = useState<{ style: CSSProperties; side: 'top' | 'bottom' }>({ style: {}, side: 'bottom' })
  useLayoutEffect(() => {
    if (!open) return
    const update = () => {
      const trigger = triggerRef.current
      const popover = popoverRef.current
      if (!trigger || !popover) return
      const rect = trigger.getBoundingClientRect()
      const viewport = window.visualViewport
      const viewportWidth = Math.min(window.innerWidth, document.documentElement.clientWidth || window.innerWidth, viewport?.width ?? Infinity)
      const viewportHeight = Math.min(window.innerHeight, viewport?.height ?? Infinity)
      const offsetLeft = viewport?.offsetLeft ?? 0
      const offsetTop = viewport?.offsetTop ?? 0
      const localRect = { ...rect.toJSON(), top: rect.top - offsetTop, bottom: rect.bottom - offsetTop, left: rect.left - offsetLeft, right: rect.right - offsetLeft, width: rect.width, height: rect.height }
      const style = calculateAnchoredPopoverStyle(localRect, { width: viewportWidth, height: viewportHeight }, { width: width(rect, viewportWidth), height: measureAnchoredPopoverHeight(popover, fallbackHeight) }, margin, gap, typeof align === 'function' ? align(viewportWidth) : align)
      const side = Number(style.top) < localRect.top ? 'top' : 'bottom'
      style.top = Number(style.top) + offsetTop
      style.left = Number(style.left) + offsetLeft
      style.transformOrigin = side === 'top' ? 'center bottom' : 'center top'
      setPosition({ style, side })
    }
    const stop = trackAnchor(update)
    const observer = new ResizeObserver(update)
    if (popoverRef.current) observer.observe(popoverRef.current)
    if (triggerRef.current) observer.observe(triggerRef.current)
    window.visualViewport?.addEventListener('resize', update)
    window.visualViewport?.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      stop()
      window.visualViewport?.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('scroll', update)
    }
  }, [open, triggerRef, popoverRef, width, fallbackHeight, margin, gap, align, refreshKey])
  return position
}
