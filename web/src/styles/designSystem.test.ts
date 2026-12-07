// @ts-nocheck — Node-side contract for the shared design system.
import postcss from 'postcss'
import { describe, expect, it, vi } from 'vitest'

const { readFileSync } = await vi.importActual<{ readFileSync(path: URL, encoding: 'utf8'): string }>('node:fs')
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

const system = read('./system.css')
const pages = {
  'styles.css': read('../styles.css'),
  'detail.css': read('./detail.css'),
  'admin.css': read('./admin.css'),
  'admin-shell.css': read('./admin-shell.css'),
  'touch.css': read('./touch.css'),
}

function rulesFor(source: string, selector: string) {
  const values: Record<string, string> = {}
  postcss.parse(source).walkRules((rule) => {
    if (rule.parent?.type !== 'root' || !rule.selectors.includes(selector)) return
    rule.walkDecls((decl) => { values[decl.prop] = decl.value })
  })
  return values
}

describe('one shared design system', () => {
  it('defines motion once: page stylesheets never hard-code durations', () => {
    for (const token of ['--z-ease:', '--z-ease-spring:', '--z-dur-1:', '--z-dur-2:', '--z-dur-3:', '--z-dur-4:', '--z-transition-control:']) {
      expect(system).toContain(token)
    }
    for (const [file, css] of Object.entries(pages)) {
      expect(css.match(/\b\d+ms\b/g) ?? [], file).toEqual([])
    }
  })

  it('honours reduced motion for every animation and transition', () => {
    expect(system).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*animation-duration: 1ms !important;[\s\S]*transition-duration: 1ms !important;/)
  })

  it('derives elevation from tokens scaled by the admin shadow slider', () => {
    for (const token of ['--z-elev-1:', '--z-elev-2:', '--z-elev-3:']) expect(system).toContain(token)
    expect(system).toMatch(/--z-elev-1:[^;]*calc\([^)]*var\(--z-shadow-k\)\)/)
    expect(pages['styles.css']).not.toContain('--zeno-node-shadow')
    expect(Object.values(pages).join('\n')).not.toContain('--zeno-card-shadow')
  })

  it('paints the outer card material in one place and lets cards only choose a radius', () => {
    const surfaceSelector = /:is\(\.z-surface, \.home-top-card, \.region-filter-bar, \.state-panel, \.kulin-node-card, \.monitor-panel\)::after/
    expect(system).toMatch(surfaceSelector)
    for (const [file, css] of Object.entries(pages)) {
      expect(css, file).not.toMatch(/\.(home-top-card|kulin-node-card|monitor-panel|region-filter-bar|state-panel)::(before|after)/)
    }
    expect(system).toContain('-webkit-filter: var(--zeno-card-filter, blur(var(--zeno-card-blur)));')
    expect(system).toContain('box-shadow: inset 0 0 0 100vmax var(--zeno-background-overlay-color);')
    expect(system).toContain('background: var(--page-surface);')
  })

  it('keeps controls transparent at rest; only hover and selection add accent', () => {
    expect(rulesFor(system, '.z-btn').background).toBe('transparent')
    expect(rulesFor(system, '.z-chip').background).toBe('transparent')
    expect(rulesFor(system, '.sliding-selector').background).toBe('transparent')
    expect(rulesFor(system, '.z-field').background).toBe('transparent')
    expect(system).toMatch(/\.z-chip:is\(\[aria-pressed='true'\][^)]*\)\s*\{[^}]*background: var\(--z-accent-soft\);/)
  })

  it('keeps meters flat and coloured by usage', () => {
    expect(rulesFor(system, '.usage-fill').background).toBe('var(--z-meter)')
    expect(rulesFor(system, '.usage-fill')['box-shadow']).toBeUndefined()
    expect(system).toContain('@keyframes z-meter-in')
  })

  it('paints controls, meters and cells flat: no bevels, sheens or inner highlights', () => {
    for (const [file, css] of Object.entries({ system, ...pages })) {
      expect(css, file).not.toMatch(/inset 0 1px 0 rgba\(255, 255, 255, \.[1-9]/)
      expect(css, file).not.toContain('--z-well-shade')
    }
    expect(system).toContain('--z-accent-fill: var(--blue);')
  })

  it('uses no radial glows', () => {
    for (const [file, css] of Object.entries({ system, ...pages })) {
      expect(css, file).not.toContain('radial-gradient')
    }
  })
})

describe('components reuse the shared primitives', () => {
  const source = (path: string) => read(`../components/${path}`)

  it('renders header, detail and admin actions with the one button class', () => {
    expect(source('DashboardHeader.tsx')).toContain('className="z-btn z-btn--icon nav-icon-button"')
    expect(source('DashboardHeader.tsx')).toContain('className="z-btn z-btn--pill login-link"')
    expect(source('HomeOverviewPanel.tsx')).toContain('className="z-btn z-btn--pill home-currency-select"')
    expect(source('LatencyDetail.tsx')).toContain('className="z-btn z-btn--sm detail-empty-action"')
    const primitives = source('admin/AdminPrimitives.tsx')
    expect(primitives).toContain('className="z-btn z-btn--icon admin-modal-close"')
    expect(primitives).toContain('className="z-btn z-btn--primary admin-primary-action"')
    expect(primitives).toContain('className="z-btn z-btn--icon z-btn--sm z-btn--danger admin-row-action is-icon is-danger"')
    expect(primitives).toContain('className="z-btn z-btn--danger z-btn--solid is-danger"')
  })

  it('shares status dots, pills and wells across home, detail and admin', () => {
    expect(source('ServerCard.tsx')).toContain('z-pill node-uptime')
    expect(source('ServerCard.tsx')).toContain('className="node-footer-grid z-well"')
    expect(source('LatencyDetail.tsx')).toContain('z-pill detail-status-pill')
    expect(source('ServerList.tsx')).toContain('z-dot server-list-dot')
    expect(source('admin/AdminNodeWorkspace.tsx')).toContain('z-dot admin-node-live-dot')
    expect(source('admin/AdminNotificationsWorkspace.tsx')).toContain('z-dot admin-status-dot')
    expect(source('HomeOverviewPanel.tsx')).toContain('className="home-summary z-well"')
  })
})
