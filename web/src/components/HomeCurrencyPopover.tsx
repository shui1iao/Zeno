import { useRef, type RefObject } from 'react'
import { OverlaySurface } from './OverlaySurface'
import { routeMenuPortal } from './routeMenu'
import { ServerFlag } from './ServerFlag'
import { useAnchoredPopover } from '../hooks/useAnchoredPopover'
import { useAnchoredPopoverPosition } from '../hooks/useAnchoredPopoverPosition'
import type { HomeCurrencyMenuProps } from './HomeOverviewPanel'

const currencyPopoverWidth = () => 248
const currencyPopoverAlign = (width: number) => width <= 767 ? 'center' as const : 'end' as const

interface PopoverProps extends HomeCurrencyMenuProps {
  open: boolean
  dismiss: () => void
  triggerRef: RefObject<HTMLButtonElement | null>
  menuId: string
}

export default function HomeCurrencyPopover({ open, dismiss, triggerRef, menuId, options, value, onChange }: PopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const layer = useAnchoredPopover(open, triggerRef, popoverRef, dismiss, 'listbox')
  const position = useAnchoredPopoverPosition({ open: layer.active, triggerRef, popoverRef, width: currencyPopoverWidth, fallbackHeight: Math.ceil(options.length / 2) * 38 + 14, margin: 8, gap: 7, align: currencyPopoverAlign })
  const selectCurrency = (currency: HomeCurrencyMenuProps['value']) => {
    onChange?.(currency)
    dismiss()
  }

  return layer.present ? routeMenuPortal(
    <OverlaySurface ref={popoverRef} id={menuId} className="home-currency-popover" role="listbox" aria-label="金额单位" style={position.style} tabIndex={-1} data-anchored-overlay="" data-side={position.side} data-overlay-state={layer.state} onAnimationEnd={event => { if (event.target === event.currentTarget && layer.state === 'closed') layer.finishExit() }} inert={!layer.active} aria-hidden={!layer.active || undefined}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={option.value === value}
          data-active={option.value === value}
          onClick={() => selectCurrency(option.value)}
        >
          <ServerFlag countryCode={option.flagCode} className="home-currency-option__flag" />
          <span className="home-currency-option__name">{option.label.replace(` ${option.value}`, '')}</span>
          <span className="home-currency-option__code">{option.shortLabel}</span>
        </button>
      ))}
    </OverlaySurface>,
    triggerRef.current,
  ) : null
}
