import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { OverlayOwnerContext } from '../../hooks/useOverlayPresence'
import {
  AdminInstallCommand,
  AdminInstallSurfaceActive,
  calculateInstallPlatformMenuStyle,
  copyTextToClipboard,
  installCommandButtonDisabled,
  installCommandForPlatform,
  installCommandReady,
  isCurrentInstallCommandRequest,
  shouldOpenInstallPlatformPicker,
} from './AdminInstallCommand'

describe('AdminInstallCommand state', () => {
  it('normalizes per-platform commands with Linux as the fallback', () => {
    const state = installCommandReady({
      nodeId: 'node-1',
      command: 'install-linux',
      commands: { windows: 'install-windows' },
    })

    expect(installCommandForPlatform(state, 'linux')).toBe('install-linux')
    expect(installCommandForPlatform(state, 'macos')).toBe('install-linux')
    expect(installCommandForPlatform(state, 'windows')).toBe('install-windows')
  })

  it('disables generation while blocked or loading', () => {
    expect(installCommandButtonDisabled(true, { kind: 'idle' })).toBe(true)
    expect(installCommandButtonDisabled(false, { kind: 'loading' })).toBe(true)
    expect(installCommandButtonDisabled(false, { kind: 'idle' })).toBe(false)
  })

  it('requires a live picker request, not just a late or cached command', () => {
    const ready = installCommandReady({ nodeId: 'node-1', command: 'install-linux', commands: {} })
    expect(shouldOpenInstallPlatformPicker(true, false, { kind: 'loading' })).toBe(false)
    expect(shouldOpenInstallPlatformPicker(true, false, ready)).toBe(true)
    expect(shouldOpenInstallPlatformPicker(true, true, ready)).toBe(false)
    expect(shouldOpenInstallPlatformPicker(false, false, ready)).toBe(false)
  })

  it('uses the native clipboard and falls back cleanly when unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    await expect(copyTextToClipboard('install-command', { writeText })).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('install-command')

    await expect(copyTextToClipboard('install-command', {
      writeText: vi.fn().mockRejectedValue(new Error('clipboard denied')),
    })).resolves.toBe(false)
    await expect(copyTextToClipboard('install-command', undefined)).resolves.toBe(false)
  })

  it('accepts only the latest response for the active node', () => {
    expect(isCurrentInstallCommandRequest(3, 3, 'node-1', 'node-1')).toBe(true)
    expect(isCurrentInstallCommandRequest(2, 3, 'node-1', 'node-1')).toBe(false)
    expect(isCurrentInstallCommandRequest(3, 3, 'node-1', 'node-2')).toBe(false)
  })

  it('uses the rendered touch height when choosing a side near the viewport bottom', () => {
    const trigger = { top: 654, right: 200, bottom: 698, left: 20, width: 180, height: 44 }
    const measuredHeight = 154
    const style = calculateInstallPlatformMenuStyle(trigger, { width: 390, height: 844 }, measuredHeight)
    expect(style.top).toBe(trigger.top - measuredHeight - 8)
    expect(Number(style.top) + measuredHeight).toBeLessThanOrEqual(844 - 12)
  })

  it('keeps the platform picker inside a tiny viewport', () => {
    expect(calculateInstallPlatformMenuStyle(
      { top: 70, right: 150, bottom: 94, left: 120, width: 30, height: 24 },
      { width: 160, height: 100 },
    )).toEqual({
      position: 'fixed',
      top: 12,
      left: 12,
      width: 136,
      maxHeight: 76,
      overflowY: 'auto',
    })
  })
})

describe('AdminInstallCommand', () => {
  it('uses the same Agent access section for create and edit flows', () => {
    const html = renderToStaticMarkup(
      <AdminInstallCommand
        nodeId="node-1"
        initialMessage="已添加：Alpha"
        onInstallCommand={vi.fn()}
      />,
    )

    expect(html).toContain('aria-label="Agent 接入"')
    expect(html).toContain('复制安装命令')
    expect(html).toContain('已添加：Alpha')
  })

  it.each(['icon', 'section'] as const)('blocks the %s picker on a retained hidden dashboard, even inside an active dialog', (variant) => {
    const render = (surfaceActive: boolean, dialogActive: boolean) => renderToStaticMarkup(
      <AdminInstallSurfaceActive value={surfaceActive}>
        <OverlayOwnerContext value={dialogActive}>
          <AdminInstallCommand nodeId="node-1" variant={variant} onInstallCommand={vi.fn()} />
        </OverlayOwnerContext>
      </AdminInstallSurfaceActive>,
    )
    expect(render(true, true)).not.toContain('disabled=""')
    expect(render(false, true)).toContain('disabled=""')
    expect(render(false, true)).toContain('aria-expanded="false"')
    expect(render(true, false)).toContain('disabled=""')
  })

  it('exposes blocked state through the actual button disabled attribute', () => {
    const html = renderToStaticMarkup(
      <AdminInstallCommand nodeId="node-1" blocked onInstallCommand={vi.fn()} />,
    )
    expect(html).toContain('disabled=""')
    expect(html).toContain('aria-expanded="false"')
  })
})
