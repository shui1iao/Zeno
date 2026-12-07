// @ts-nocheck
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

const stylesDirectory = dirname(fileURLToPath(import.meta.url))
const baseStyles = readFileSync(join(stylesDirectory, 'styles.css'), 'utf8')
const detailStyles = readFileSync(join(stylesDirectory, 'styles/detail.css'), 'utf8')
const adminShellStyles = readFileSync(join(stylesDirectory, 'styles/admin-shell.css'), 'utf8')
const adminStyles = readFileSync(join(stylesDirectory, 'styles/admin.css'), 'utf8')
const adminNotificationsSource = readFileSync(join(stylesDirectory, 'components/admin/AdminNotificationsWorkspace.tsx'), 'utf8')
const styles = [baseStyles, detailStyles, adminShellStyles, adminStyles].join('\n')
const nonPreviewStyles = [baseStyles, detailStyles, adminShellStyles].join('\n')

function duplicateSelectors(source: string, from: string): string[] {
  const occurrences = new Map<string, number[]>()
  postcss.parse(source, { from }).walkRules((rule) => {
    const context: string[] = []
    for (let parent = rule.parent; parent && parent.type !== 'root'; parent = parent.parent) {
      if (parent.type === 'atrule') context.unshift(`@${parent.name} ${parent.params}`.trim())
    }
    const selector = rule.selector.replace(/\s+/g, ' ').trim()
    const key = `${context.join(' > ')} :: ${selector}`
    const lines = occurrences.get(key) ?? []
    lines.push(rule.source?.start?.line ?? 0)
    occurrences.set(key, lines)
  })
  return [...occurrences]
    .filter(([, lines]) => lines.length > 1)
    .map(([selector, lines]) => `${from}:${lines.join(',')} ${selector}`)
}

function gradientSelectors(source: string, from: string): string[] {
  const selectors = new Set<string>()
  postcss.parse(source, { from }).walkDecls((declaration) => {
    if (!/(?:linear|radial)-gradient\(/.test(declaration.value)) return
    if (declaration.parent?.type === 'rule') selectors.add(declaration.parent.selector.replace(/\s+/g, ' ').trim())
  })
  return [...selectors].sort()
}

describe('stylesheet structure', () => {
  it('keeps selectors unique within the same at-rule scope', () => {
    expect([
      ...duplicateSelectors(baseStyles, 'styles.css'),
      ...duplicateSelectors(detailStyles, 'styles/detail.css'),
      ...duplicateSelectors(adminShellStyles, 'styles/admin-shell.css'),
      ...duplicateSelectors(adminStyles, 'styles/admin.css'),
    ]).toEqual([])
  })

})

describe('notification type modal visual contract', () => {
  it('uses a stable content-height card and a title without the rule-name subtitle', () => {
    expect(adminNotificationsSource).toMatch(/<AdminFormModal\s+title="编辑通知类型"\s+modalClassName="admin-alert-rule-modal"/)
    expect(adminNotificationsSource).not.toContain('编辑通知类型 ·')
    expect(adminStyles).toMatch(/\.admin-modal\.admin-notification-channel-modal,\s*\.admin-modal\.admin-alert-rule-modal\s*\{[^}]*height: auto;[^}]*min-height: 0;[^}]*max-height: calc\(100dvh - 16px\);[^}]*\}/)
  })

  it('routes notification deletions through the shared async error-aware modal', () => {
    expect(adminNotificationsSource).not.toContain('window.confirm')
    // Every admin list routes deletion through the shared useAdminDeleteConfirm -> AdminDeleteConfirmModal.
    expect(adminNotificationsSource).toContain("useAdminDeleteConfirm<AdminAlertRule>({ entityLabel: '通知类型'")
    expect(adminNotificationsSource).toContain("hint: '删除后可重新添加。'")
    expect(adminNotificationsSource).toContain('onConfirm: (rule) => onUpdate(rule.id, { enabled: false })')
    expect(adminNotificationsSource).toContain("useAdminDeleteConfirm<AdminNotificationChannel>({ entityLabel: '通知渠道'")
    expect(adminNotificationsSource).toContain('onConfirm: (channel) => onDelete(channel.id)')
  })
})


describe('route stylesheet boundaries', () => {
  it('keeps heavyweight admin workspace styles out of the public entry stylesheet', () => {
    expect(baseStyles).not.toContain('.admin-modal-backdrop')
    expect(baseStyles).not.toContain('.admin-inline-sort-row')
    expect(adminShellStyles).toContain('.admin-login-card')
    expect(adminShellStyles).toContain('.admin-state-card')
    expect(adminShellStyles).not.toContain('.admin-modal-backdrop')
    expect(adminShellStyles).not.toContain('.admin-inline-sort-row')
    expect(adminStyles).toContain('.admin-modal-backdrop')
    expect(adminStyles).toContain('.admin-inline-sort-row')
    expect(adminStyles).not.toContain('.admin-login-card')
    expect(adminStyles).not.toContain('.admin-section-nav')
    expect(adminStyles).not.toContain('.admin-state-card')
    expect(adminStyles).toContain('@media (max-width: 767px)')
  })
})

describe('homepage and admin shell layout', () => {
  it('keeps homepage chrome and overview inside one shared card shell', () => {
    expect(styles).toContain('.home-top-card')
    expect(styles).toContain('.home-top-card .kulin-nav')
    expect(styles).toContain('.home-top-card .home-summary')
  })

  it('keeps destructive confirmations compact, stable, and touch-friendly', () => {
    expect(styles).toContain('.admin-modal.admin-delete-modal')
    expect(styles).toContain('width: min(480px, 100%)')
    expect(styles).toContain('.admin-delete-confirm__lead')
    expect(styles).toContain('.admin-delete-confirm__hint')
    expect(styles).not.toContain('.admin-delete-subject')
    expect(styles).not.toContain('.admin-delete-impact')
    expect(styles).toContain('.admin-delete-feedback')
    expect(styles).toContain('min-height: 38px')
    expect(styles).toContain('max-height: 72px')
    expect(styles).toContain('.admin-delete-feedback.is-error')
    expect(styles).toContain('.admin-modal.admin-delete-modal { height: auto; max-height: calc(100dvh - 16px); }')
    expect(styles).toContain('.admin-delete-modal .admin-modal-close { width: 44px; height: 44px; flex: 0 0 44px; }')
    expect(styles).toContain('grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr)')
    expect(styles).toContain('min-height: 46px')
  })

  it('lets admin lists size to content without internal scroll containers', () => {
    expect(styles).toContain('.admin-workspace-panel .admin-list')
    expect(styles).toContain('max-height: none')
    expect(styles).toContain('overflow: visible')
    expect(styles).toContain('scrollbar-gutter: auto')
    expect(styles).toContain('padding: 10px 12px')
    expect(styles).toContain('min-height: 60px')
    expect(styles).toContain('.admin-ip-stack')
    expect(styles).toContain('height: 34px')
    expect(styles).toContain('repeat(auto-fit, minmax(96px, 1fr))')
    expect(styles).toContain('.admin-node-section .admin-list-row,')
    expect(styles).toContain('.admin-target-list .admin-list-row,')
    expect(styles).toContain('overflow-wrap: anywhere')
    expect(styles).not.toContain('max-height: calc(100dvh - 300px)')
    expect(styles).not.toContain('max-height: calc(100dvh - 260px)')
    expect(styles).not.toContain('.overview-card')
    expect(styles).not.toContain('.server-overview')
  })

})

describe('state history layout', () => {
  it('renders resource history as metric tiles above one latency-style chart', () => {
    // One big chart under the metric tiles, drawn with the latency chart's own classes.
    expect(baseStyles).toMatch(/@media \(min-width: 768px\)\s*\{\s*\.latency-target-grid\.resource-metric-grid\s*\{[^}]*repeat\(6, minmax\(0, 1fr\)\)/)
    expect(styles).not.toContain('.resource-chart-area')
    expect(styles).not.toContain('.resource-strip')
    expect(baseStyles).not.toContain('.resource-history-grid')
    expect(detailStyles).not.toContain('.detail-range-bar')
  })

  it('keeps only the server status as a compact pill in the top server card', () => {
    expect(styles).toContain('.detail-hero__badges')
    expect(styles).toContain('border-radius: var(--radius-pill)')
  })

})

describe('visual weight polish', () => {
  it('avoids heavy UI font weights in the Nezha-like shell', () => {
    expect(styles).not.toContain('font-weight: 650')
    expect(styles).not.toContain('font-weight: 700')
    expect(styles).not.toContain('font-weight: 750')
    expect(styles).not.toContain('font-weight: 760')
    expect(styles).not.toContain('font-weight: 780')
  })

})
