import { useLayoutEffect, useRef, useState } from 'react'
import { slidingSelectorGeometry, slidingSelectorStyle, type SlidingSelectorGeometry } from '../lib/slidingSelector'
import { ChoiceGroup, type ChoiceGroupProps } from './ChoiceGroup'

export type { ChoiceOption as SlidingSelectorOption } from './ChoiceGroup'

export function SlidingSelector<T extends string>({
  maxColumns, className = '', ...group
}: ChoiceGroupProps<T> & { maxColumns?: number }) {
  const { options, value } = group
  const activeIndex = Math.max(0, options.findIndex((option) => option.value === value))
  // Reordering keyed buttons can move the thumb without resizing any element.
  const optionOrder = JSON.stringify(options.map(option => option.value))
  const selectorRef = useRef<HTMLElement | null>(null)
  const [geometry, setGeometry] = useState<SlidingSelectorGeometry | null>(null)

  useLayoutEffect(() => {
    const selector = selectorRef.current
    const option = selector?.children[activeIndex]
    if (!selector || !option) return undefined

    const measure = () => setGeometry(slidingSelectorGeometry(
      selector.getBoundingClientRect(), option.getBoundingClientRect(),
    ))
    measure()
    // The thumb is absolute: measuring it neither resizes nor reflows the
    // buttons. Observe siblings too, as their text can move the active item.
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(selector)
    for (const button of selector.children) observer.observe(button)
    return () => observer.disconnect()
  }, [activeIndex, maxColumns, optionOrder])

  return (
    <ChoiceGroup
      {...group}
      ref={element => { selectorRef.current = element }}
      className={`sliding-selector${className ? ` ${className}` : ''}`}
      value={options[activeIndex]?.value ?? value}
      style={{ ...slidingSelectorStyle(options.length, activeIndex, maxColumns), ...geometry }}
    />
  )
}
