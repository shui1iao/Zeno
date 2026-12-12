import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { HomeCardNode, LatencyPoint, StatePoint } from '../types'
import { summarizeLatencyTargets } from '../lib/latencyTargets'
import { formatPlatform, LatencyDetail, resolveLatencySelection } from './LatencyDetail'

const node = {
  id: 'example-node-a',
  displayName: 'Example Node A',
  status: 'online',
  os: 'debian',
  arch: 'aarch64',
  osVersion: '13',
  kernel: '6.12.0',
  virtualization: 'kvm',
  cpuModel: 'AMD EPYC 7B13',
  countryCode: 'HK',
  bootTime: '2026-07-02T01:00:00Z',
  cpuCores: 2,
  cpuPercent: 12,
  memoryUsedBytes: 1024,
  memoryTotalBytes: 4096,
  diskUsedBytes: 2048,
  diskTotalBytes: 8192,
  load1: 0.11,
  load5: 0.12,
  load15: 0.13,
  uptimeSeconds: 120,
  netInSpeedBps: 128,
  netOutSpeedBps: 256,
  netInTotalBytes: 1024,
  netOutTotalBytes: 2048,
  monthlyBillableBytes: 3072,
  monthlyQuotaBytes: null,
} as HomeCardNode

const statePoints: StatePoint[] = [
  {
    ts: '2026-07-02T12:01:00Z',
    cpuPercent: 18.75,
    load1: 0.42,
    load5: 0.35,
    load15: 0.28,
    memoryUsedBytes: 2048,
    memoryTotalBytes: 4096,
    swapUsedBytes: 512,
    swapTotalBytes: 2048,
    diskUsedBytes: 4096,
    diskTotalBytes: 8192,
    netInTotalBytes: 12 * 1024,
    netOutTotalBytes: 24 * 1024,
    netInSpeedBps: 64 * 1024,
    netOutSpeedBps: 512 * 1024,
    processCount: 88,
    tcpConnectionCount: 34,
    udpConnectionCount: 12,
    uptimeSeconds: 3660,
  },
]

const latencyPoints: LatencyPoint[] = [
  { ts: '2026-07-02T12:01:00Z', targetId: 'telegram', targetName: 'Telegram', medianMs: 32.5, avgMs: 33.1, lossPercent: 0 },
]

describe('resolveLatencySelection', () => {
  const emptyBucket: LatencyPoint = { ts: '2026-07-02T12:01:00Z', targetId: 'google', targetName: 'Google', medianMs: null, avgMs: null, lossPercent: 0 }
  const targets = summarizeLatencyTargets([emptyBucket, ...latencyPoints])

  it('keeps the selected target when its buckets are empty and ignores unselected samples', () => {
    expect(resolveLatencySelection(targets, ['google'])).toEqual({ activeTargetIds: ['google'], hasLatencySamples: false })
  })

  it('shows the chart if any selected target has samples', () => {
    expect(resolveLatencySelection(targets, ['google', 'telegram'])).toEqual({ activeTargetIds: ['google', 'telegram'], hasLatencySamples: true })
  })

  it('falls back to all targets when none of the chosen IDs are in range', () => {
    expect(resolveLatencySelection(targets, ['absent'])).toEqual({ activeTargetIds: [], hasLatencySamples: true })
  })

  it('counts real packet loss even without a reported delay', () => {
    const loss = summarizeLatencyTargets([{ ...emptyBucket, lossPercent: 100 }])
    expect(resolveLatencySelection(loss, ['google']).hasLatencySamples).toBe(true)
  })
})

describe('LatencyDetail', () => {
  it('includes the agent state history panel without removing the latency monitor', () => {
    const html = renderToStaticMarkup(
      <LatencyDetail
        node={node}
        points={latencyPoints}
        statePoints={statePoints}
        stateLoading={false}
        range="1d"
        onBack={vi.fn()}
        onRangeChange={vi.fn()}
      />,
    )

    expect(html).toContain('detail-hero')
    expect(html).toContain('detail-status-pill')
    expect(html).toContain('detail-fact-strip')
    expect(html).not.toMatch(/hidden="" class="detail-fact-strip/)
    expect(html).toMatch(/class="latency-target-grid"[\s\S]*?class="latency-chart"/)
    expect(html).toContain('Example Node A')
    expect(html).toContain('AMD EPYC 7B13')
    expect(html).toContain('2 Virtual Cores')
    expect(html).not.toContain('2 Cores')
    expect(html).toContain('平台')
    expect(html).toContain('>KVM<')
    expect(html).not.toContain('Standard PC')
    expect(html).toContain('运行时间')
    // Boot time and uptime are one fact now.
    expect(html).toContain('1 小时 1 分钟 ·')
    expect(html).toContain('07/02 09:00 起')
    expect(html).not.toContain('开机时间')
    expect(html).not.toContain('本月流量')
    expect(html).not.toContain('is-emphasis')
    expect(html.match(/is-adaptive/g)).toHaveLength(1)
    expect(html).toContain('0.42 / 0.35 / 0.28')
    expect(html).toContain('debian 13')
    expect(html).toContain('6.12.0')
    expect(html).not.toContain('debian 13 · aarch64 · 6.12.0 · HK')
    expect(html).not.toContain('12.0% · AMD EPYC 7B13')
    // Memory, disk and load are no longer repeated in the header facts.
    expect(html).not.toContain('2.00 KB / 4 KB')
    expect(html).not.toContain('4.00 KB / 8 KB')
    expect(html).not.toContain('<p>负载</p>')
    expect(html).not.toContain('<p>内存</p>')
    expect(html).not.toContain('<p>磁盘</p>')
    expect(html).toContain('18.8%')
    expect(html).not.toContain('CPU 使用')
    expect(html).not.toContain('规格')
    expect(html).not.toContain('↑256 B/s ↓128 B/s')
    expect(html).toContain('detail-fact--traffic')
    expect(html).toContain('detail-traffic-values')
    expect(html).toContain('detail-traffic-value')
    expect(html).toContain('总流量: ↑ 2.00 KB  ↓ 1.00 KB')
    expect(html).not.toContain('detail-info-card')
    expect(html).toContain('<h3>系统资源</h3>')
    expect(html).not.toContain('实时 · 1 个状态采样')
    expect(html).not.toContain('个状态采样')
    expect(html).not.toContain('Example Node A 网络延迟')
    expect(html).toContain('<h3>网络延迟</h3>')
    expect(html).not.toContain('1 天 · 0 个监控服务')
    expect(html).toContain('monitor services')
    expect(html).toContain('latency-target-name')
    expect(html).toContain('latency-target-color')
    expect(html).toContain('data-desktop-corners="top-left bottom-left"')
    expect(html).toContain('data-mobile-corners="top-left bottom-left"')
    expect(html).not.toContain('data-desktop-first-column')
    expect(html).not.toContain('data-desktop-first-row')
    expect(html).not.toContain('data-mobile-first-column')
    expect(html).not.toContain('data-mobile-first-row')
    expect(html).not.toContain('latency-legend')
    expect(html).not.toContain('latency-target-toolbar')
  })

  it('assigns corners only to cells that reach the responsive grid edges', () => {
    const cases = [
      { count: 1, desktopFirst: 'top-left bottom-left', desktopLast: 'top-left bottom-left', mobileFirst: 'top-left bottom-left', mobileLast: 'top-left bottom-left' },
      { count: 2, desktopFirst: 'top-left bottom-left', desktopLast: '', mobileFirst: 'top-left bottom-left', mobileLast: '' },
      { count: 7, desktopFirst: 'top-left bottom-left', desktopLast: 'top-right bottom-right', mobileFirst: 'top-left', mobileLast: 'bottom-left' },
      { count: 8, desktopFirst: 'top-left', desktopLast: 'bottom-left', mobileFirst: 'top-left', mobileLast: '' },
      { count: 17, desktopFirst: 'top-left', desktopLast: '', mobileFirst: 'top-left', mobileLast: '' },
    ]

    for (const testCase of cases) {
      const html = renderToStaticMarkup(
        <LatencyDetail
          node={node}
          points={Array.from({ length: testCase.count }, (_, index) => ({
            ts: `2026-07-02T12:${String(index + 1).padStart(2, '0')}:00Z`,
            targetId: `target-${index}`,
            targetName: `Target ${index}`,
            medianMs: 20 + index,
            avgMs: 21 + index,
            lossPercent: 0,
          }))}
          range="1d"
          onBack={vi.fn()}
          onRangeChange={vi.fn()}
        />,
      )
      const buttons = [...html.matchAll(/<button[^>]+data-desktop-corners="([^"]*)"[^>]+data-mobile-corners="([^"]*)"/g)]
      expect(buttons).toHaveLength(testCase.count)
      expect(buttons[0]?.[1]).toBe(testCase.desktopFirst)
      expect(buttons[testCase.count - 1]?.[1]).toBe(testCase.desktopLast)
      expect(buttons[0]?.[2]).toBe(testCase.mobileFirst)
      expect(buttons[testCase.count - 1]?.[2]).toBe(testCase.mobileLast)
    }
  })

  it('labels detail CPU cores as physical when the host does not look virtualized', () => {
    const html = renderToStaticMarkup(
      <LatencyDetail
        node={{ ...node, virtualization: 'PowerEdge R740' }}
        points={latencyPoints}
        statePoints={statePoints}
        stateLoading={false}
        range="1d"
        onBack={vi.fn()}
        onRangeChange={vi.fn()}
      />,
    )

    expect(html).toContain('2 Physical Cores')
  })

  it('keeps a neutral core label when virtualization is unknown', () => {
    const html = renderToStaticMarkup(
      <LatencyDetail
        node={{ ...node, virtualization: '' }}
        points={latencyPoints}
        statePoints={statePoints}
        stateLoading={false}
        range="1d"
        onBack={vi.fn()}
        onRangeChange={vi.fn()}
      />,
    )

    expect(html).toContain('2 Cores')
  })

  it('keeps detail facts and latency area reserved while live data is loading', () => {
    const html = renderToStaticMarkup(
      <LatencyDetail
        node={node}
        points={[]}
        loading
        statePoints={[]}
        stateLoading
        range="1d"
        onBack={vi.fn()}
        onRangeChange={vi.fn()}
      />,
    )

    expect(html).toContain('运行时间')
    expect(html).toContain('2 分钟')
    expect(html).toContain('总流量')
    expect(html).not.toContain('本月流量')
    expect(html).toContain('latency-target-grid is-loading')
    expect(html).toContain('latency-panel-skeleton')
    expect(html).toContain('class="sr-only" role="status" data-state="loading" aria-live="polite">正在读取网络延迟…</div>')
  })

  it('shows the reported platform with conventional spelling', () => {
    expect(formatPlatform('kvm')).toBe('KVM')
    expect(formatPlatform('CloudStack KVM Hypervisor')).toBe('CloudStack KVM Hypervisor')
    expect(formatPlatform('')).toBe('--')
  })

  it('keeps warning detail status distinct from offline', () => {
    const html = renderToStaticMarkup(
      <LatencyDetail
        node={{ ...node, status: 'warning' }}
        points={[]}
        range="1d"
        onBack={vi.fn()}
        onRangeChange={vi.fn()}
      />
    )

    expect(html).toContain('detail-status-pill status-warning')
    expect(html).toContain('异常')
    expect(html).not.toContain('detail-status-pill status-offline')
    expect(html).not.toContain('>离线</span>')
  })

  it('includes range controls with the latency chart actions', () => {
    const html = renderToStaticMarkup(
      <LatencyDetail
        node={node}
        points={[]}
        range="1d"
        onBack={vi.fn()}
        onRangeChange={vi.fn()}
      />,
    )

    expect(html).toContain('monitor-heading-actions')
    expect(html).toContain('monitor-title-row')
    const latencyRangeMarkup = html.match(/aria-label="latency range selector"[\s\S]*?<\/div>/)?.[0] ?? ''
    expect(latencyRangeMarkup).toContain('实时')
    expect(latencyRangeMarkup).toContain('1 天')
    expect(latencyRangeMarkup).not.toContain('7 天')
    expect(latencyRangeMarkup).not.toContain('30 天')
    expect(html).toContain('平')
    expect(html).not.toContain('削峰')
  })

  it('does not synthesize growing uptime or fake 0.00% packet loss for offline nodes with empty buckets', () => {
    const html = renderToStaticMarkup(
      <LatencyDetail
        node={{ ...node, status: 'offline', uptimeSeconds: null, bootTime: '2026-07-02T01:00:00Z' }}
        points={[{ ts: '2026-07-02T12:00:00Z', targetId: 'google', targetName: 'Google', medianMs: null, avgMs: null, lossPercent: 0 }]}
        statePoints={[]}
        range="1d"
        onBack={vi.fn()}
        onRangeChange={vi.fn()}
      />,
    )

    expect(html).toContain('detail-status-pill status-offline')
    expect(html).toContain('离线 · 上次启动')
    expect(html).not.toContain('天 ')
    expect(html).toContain('丢包 --')
    expect(html).not.toContain('丢包 0.00%')
    expect(html).toContain('暂无网络延迟历史')
  })
})
