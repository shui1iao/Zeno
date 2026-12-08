import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Escape the card's blur/stacking context, but not the retained route: a
// portal on document.body would stay visible when Activity hides its owner.
export function routeMenuPortal(children: ReactNode, anchor: HTMLElement | null) {
  const host = anchor?.closest('.kulin-container')
  return host ? createPortal(children, host) : null
}

export function useRouteMenuOpen() {
  const [open, setOpen] = useState(false)
  // Activity disconnects layout effects on hide. Do not reopen or refocus
  // a transient menu when the reader returns to the same home DOM.
  useLayoutEffect(() => () => setOpen(false), [])
  return [open, setOpen] as const
}
