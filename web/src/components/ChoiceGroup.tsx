import type { AriaRole, CSSProperties, ReactNode, RefCallback } from 'react'

export interface ChoiceOption<T extends string> {
  value: T
  content: ReactNode
  ariaLabel?: string
  title?: string
  className?: string
}

export interface ChoiceGroupProps<T extends string> {
  ariaLabel: string
  options: ReadonlyArray<ChoiceOption<T>>
  value: T
  onChange: (value: T) => void
  className?: string
  as?: 'div' | 'nav'
  role?: AriaRole
  selectionMode?: 'pressed' | 'current'
}

/** Plain, icon-only and sliding choices share their button and accessibility contract. */
export function ChoiceGroup<T extends string>({
  as: Tag = 'div', role, ariaLabel, className, options, value, onChange,
  selectionMode = 'pressed', style, ref,
}: ChoiceGroupProps<T> & { style?: CSSProperties; ref?: RefCallback<HTMLElement> }) {
  return (
    <Tag ref={ref} className={className} aria-label={ariaLabel} role={role} style={style}>
      {options.map(option => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            className={option.className}
            data-active={active}
            data-value={option.value}
            aria-label={option.ariaLabel}
            aria-pressed={selectionMode === 'pressed' ? active : undefined}
            aria-current={selectionMode === 'current' && active ? 'page' : undefined}
            title={option.title}
            onClick={() => onChange(option.value)}
          >
            {option.content}
          </button>
        )
      })}
    </Tag>
  )
}
