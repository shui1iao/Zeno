// @ts-nocheck — Node-side stylesheet contract, matching styles.test.ts.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
const system = readFileSync(new URL('./styles/system.css', import.meta.url), 'utf8')

describe('bright semantic metric palette', () => {
  it('keeps vivid light metric colours and lifts them for dark mode', () => {
    expect(css).toContain('--metric-blue: var(--blue);')
    for (const [name, light, dark] of [
      ['purple', '#8b5cf6', '#a78bfa'],
      ['red', '#ef4444', '#f87171'],
      ['gold', '#ca8a04', '#facc15'],
      ['green', '#10b981', '#34d399'],
      ['orange', '#f97316', '#fb923c'],
    ]) expect(css).toContain(`--metric-${name}: light-dark(${light}, ${dark});`)
  })

  it('keeps the resource icon accents and usage-driven meter colours', () => {
    expect(css).toContain('--glyph-color: light-dark(#0ea5e9, #38bdf8);')
    expect(css).toContain('--glyph-color: var(--metric-green);')
    expect(css).toContain('--glyph-color: var(--metric-purple);')
    expect(system).toContain('--z-good: #22c55e;')
    expect(system).toContain('--z-warn: #f59e0b;')
    expect(system).toContain('--z-bad: #ef4444;')
    expect(system).toContain('.usage-fill.is-good { --z-meter: var(--z-good); }')
    expect(system).toContain('.usage-fill.is-warning { --z-meter: var(--z-warn); }')
    expect(system).toContain('.usage-fill.is-danger { --z-meter: var(--z-bad); }')
  })
})
