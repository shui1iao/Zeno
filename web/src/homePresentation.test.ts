// @ts-expect-error Node APIs are available in Vitest, not the browser tsconfig.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import postcss from 'postcss'

const root = postcss.parse(readFileSync(new URL('./styles.css', import.meta.url), 'utf8'))
function declarations(selector: string, media?: string) {
  const values: Record<string, string> = {}
  root.walkRules(selector, rule => {
    const parent = rule.parent
    const condition = parent?.type === 'atrule' ? parent.params : undefined
    if (condition !== media) return
    rule.walkDecls(decl => { values[decl.prop] = decl.value })
  })
  return values
}

describe('homepage presentation', () => {
  it('keeps the left-aligned card header with a single-line server name', () => {
    expect(declarations('.node-title-line')['justify-content']).toBe('flex-start')
    expect(declarations('.kulin-node-card')['font-size']).toBe('var(--z-fs-xs)')
    expect(declarations('.node-title-line p')['font-size']).toBe('var(--z-fs-num)')
    expect(declarations('.node-title-line p')['font-weight']).toBe('var(--z-fw-name)')
    expect(declarations('.node-title-line p')['white-space']).toBe('nowrap')
    expect(declarations('.node-title-line p')['text-overflow']).toBe('ellipsis')
  })

  it('stacks the overview label over an enlarged tabular reading, six columns or three on smaller screens', () => {
    expect(declarations('.home-summary__metric')['flex-direction']).toBe('column')
    expect(declarations('.home-summary__metric')['font-variant-numeric']).toBe('tabular-nums')
    expect(declarations('.home-summary__metric-value strong')['font-size']).toBe('var(--z-fs-xl)')
    expect(declarations('.home-summary__metric-value strong', '(max-width: 767px)')['font-size']).toBe('var(--z-fs-lg)')
    expect(declarations('.home-summary__metric-value strong')['font-weight']).toBe('var(--z-fw-strong)')
    expect(declarations('.home-summary__metric-value > span').color).toBe('var(--foreground)')
    expect(declarations('.home-top-card .home-summary')['grid-template-columns']).toBe('repeat(6, minmax(0, 1fr))')
    expect(declarations('.home-top-card .home-summary', '(min-width: 768px) and (max-width: 1023px)')['grid-template-columns']).toBe('repeat(3, minmax(0, 1fr))')
    expect(declarations('.home-top-card .home-summary', '(max-width: 767px)')['grid-template-columns']).toBe('repeat(3, minmax(0, 1fr))')
  })

  it('keeps readings on the foreground colour and colour on the icons', () => {
    for (const selector of ['.home-summary__metric-value strong', '.node-metric strong', '.health-history-heading strong', '.usage-row__meta strong']) {
      expect(declarations(selector).color, selector).toBe('var(--foreground)')
    }
    expect(declarations('.home-summary__metric-icon').color).toBe('var(--summary-accent, var(--orange))')
    expect(declarations('.health-history-heading').color).toBe('var(--foreground)')
    expect(declarations('.node-metric').color).toBe('var(--metric-accent)')
  })

  it('dims offline cards without grayscale and keeps the watermark', () => {
    let dimmed = ''
    root.walkRules(rule => { if (rule.selectors.includes('.kulin-node-card.is-offline .node-usage-grid')) rule.walkDecls('opacity', decl => { dimmed = decl.value }) })
    expect(dimmed).toBe('.56')
    expect(JSON.stringify(root.toJSON())).not.toContain('grayscale')
    expect(declarations('.kulin-node-card .node-offline-watermark').transform).toBe('rotate(-24deg)')
  })

  it('lifts cards on hover by top, not transform, so the blurred wallpaper stays still', () => {
    expect(declarations('.kulin-node-card:hover', '(hover: hover) and (pointer: fine)').top).toBe('-4px')
    expect(declarations('.kulin-node-card:hover', '(hover: hover) and (pointer: fine)').transform).toBeUndefined()
    expect(declarations('.kulin-node-card:hover', '(hover: hover) and (pointer: fine)')['box-shadow']).toBe('var(--z-elev-2)')
  })
})
