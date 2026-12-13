export type RectLike = Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left' | 'width' | 'height'>
export type ViewportSize = { width: number; height: number }

/** Shared horizontal bounds; a header menu stays below its trigger, while
 * lists and calendars are also allowed to switch sides vertically. */
export function anchoredLeft(trigger: RectLike, viewportWidth: number, width: number, margin: number, align: 'start' | 'center' | 'end') {
  const preferred = align === 'end' ? trigger.right - width : align === 'center' ? trigger.left + (trigger.width - width) / 2 : trigger.left
  return Math.max(margin, Math.min(viewportWidth - margin - width, preferred))
}
