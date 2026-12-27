import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { HomeCardNode, HourlyLatencyPoint } from '../types'
import { ServerCard, UsageTrack, historyTone, sameServerCardProps } from './ServerCard'
import ServerListView from './ServerList'

const hourlyHistory: HourlyLatencyPoint[] = [0, 50, 99.99, 100, 150, 199.99, 200, 250, -1, null, 75, 175].map((latencyMs, index) => ({
  startedAt: new Date(2026, 6, 29, index).toISOString(),
  latencyMs,
  lossPercent: [0, 0.1, 0.5, 0.9, 1, 2, 4.9, 5, 10, 25, null, 0][index],
}))

const baseNode: HomeCardNode = {
  id: 'example-node-a',
  displayName: 'Example Node A',
  status: 'online',
  os: 'debian',
  osVersion: '13',
  kernel: '6.12.0',
  arch: 'x86_64',
  cpuModel: 'AMD EPYC',
  countryCode: 'HK',
  cpuCores: 2,
  expiryLabel: '永 久',
  cpuPercent: 12.5,
  memoryUsedBytes: 1024,
  memoryTotalBytes: 4096,
  diskUsedBytes: 2048,
  diskTotalBytes: 8192,
  netInSpeedBps: 128,
  netOutSpeedBps: 256,
  netInTotalBytes: 1024,
  netOutTotalBytes: 2048,
  uptimeSeconds: 262800,
  monthlyBillableBytes: 1024,
  monthlyQuotaBytes: 4096,
  latencySummary: {
    targetId: 'google',
    targetName: 'Google',
    medianMs: 70,
    avgMs: 72,
    lossPercent: 1.25,
    updatedAt: '2026-07-29T12:00:00Z',
    hourlyHistory,
  },
}

describe('UsageTrack', () => {
  it.each([0, 0.25, 1, 2.8, 50, 100])('renders the actual fill at %s%%', percent => {
    const html = renderToStaticMarkup(<UsageTrack label="CPU" percent={percent} />)
    expect(html).toContain(`aria-valuenow="${percent}"`)
    expect(html).toContain(`translateX(-${100 - percent}%)`)
  })
})

describe('ServerCard', () => {
  it('keeps warning cards active without the offline watermark', () => {
    const html = renderToStaticMarkup(
      <ServerCard node={{ ...baseNode, status: 'warning' }} onOpen={vi.fn()} />,
    )

    expect(html).toContain('class="kulin-node-card"')
    expect(html).not.toContain('class="kulin-node-card is-offline"')
    expect(html).not.toContain('node-offline-watermark')
    expect(html).not.toContain('>离线</span>')
    expect(html).toContain('is-warning">异常 · 在线 3 天')
  })

  it('renders offline nodes with the watermark as well', () => {
    const html = renderToStaticMarkup(
      <ServerCard node={{ ...baseNode, status: 'offline' }} onOpen={vi.fn()} />,
    )

    expect(html).toContain('class="kulin-node-card is-offline"')
    expect(html).toContain('node-offline-watermark')
    expect(html).toContain('class="z-pill node-uptime is-offline">离线</span>')
    expect(html).not.toContain('在线 3 天')
  })

  it.each(['offline', 'no_data'] as const)('never shows online uptime for %s nodes', status => {
    for (const uptimeSeconds of [null, 262800]) {
      const html = renderToStaticMarkup(
        <ServerCard node={{ ...baseNode, status, uptimeSeconds }} />,
      )
      expect(html).toContain('class="z-pill node-uptime is-offline">离线</span>')
      expect(html).not.toMatch(/在线 (?:3|--) 天/)
      expect(html).toContain('node-offline-watermark')
    }
  })

  it.each([[262800, '3 天'], [86400, '1 天'], [86399, '23 小时'], [3600, '1 小时'], [3599, '59 分钟'], [5, '1 分钟']] as const)('shows an uptime of %i seconds as %s', (uptimeSeconds, text) => {
    expect(renderToStaticMarkup(<ServerCard node={{ ...baseNode, status: 'online', uptimeSeconds }} />)).toContain(`>在线 ${text}</span>`)
  })

  it('marks packet loss below the line and on the loss reading, never as a latency dot', () => {
    const render = (latencyMs: number, lossPercent: number) => renderToStaticMarkup(<ServerCard node={{ ...baseNode, latencySummary: {
      ...baseNode.latencySummary!,
      hourlyHistory: Array.from({ length: 12 }, (_, index) => ({ startedAt: `2026-07-29T${String(index).padStart(2, '0')}:00:00Z`, latencyMs: index === 11 ? latencyMs : 34, lossPercent: index === 11 ? lossPercent : 0 })),
    } }} />)
    const loss = render(34, 2)
    expect(loss.match(/spark-tick is-warning/g)).toHaveLength(1)
    expect(loss).not.toContain('spark-dot')
    expect(loss).toContain('node-health-row__loss is-warning')
    const slow = render(150, 0)
    expect(slow.match(/spark-dot is-warning/g)).toHaveLength(1)
    expect(slow).not.toContain('spark-tick')
    expect(slow).toContain('node-health-row__loss is-good')
  })

  it('keeps online cards clean without offline overlay markup', () => {
    const html = renderToStaticMarkup(<ServerCard node={{ ...baseNode, uptimeSeconds: null }} onOpen={vi.fn()} />)

    expect(html).toContain('class="kulin-node-card"')
    expect(html).toContain('class="z-pill node-uptime is-online">在线 -- 天</span>')
    expect(html).not.toContain('is-offline')
    expect(html).not.toContain('node-offline-watermark')
    expect(html).not.toContain('node-status-dot')
    expect(html).not.toContain('>离线</span>')
  })

  it.each(['rings', 'bars'] as const)('pairs all four %s meters with the right values and captions', variant => {
    const html = renderToStaticMarkup(<ServerCard node={baseNode} variant={variant} />)
    const ring = variant === 'rings'
    const meters = html.split(`class="usage-${ring ? 'ring usage-ring' : 'bar usage-bar'}--`).slice(1)
    expect(meters).toHaveLength(4)
    const expected = [
      ['cpu', 'CPU', '12.5', '2 核'],
      ['memory', '内存', '25', ring ? '1 / 4 K' : '1.00 KB / 4 KB'],
      ['disk', '存储', '25', ring ? '2 / 8 K' : '2.00 KB / 8 KB'],
      ['traffic', '流量', '25', ring ? '1 / 4 K' : '1.00 KB / 4 KB'],
    ]
    meters.forEach((markup, i) => {
      const [tone, label, value, caption] = expected[i]
      expect(markup.startsWith(`${tone}"`)).toBe(true)
      expect(markup).toContain(`aria-valuenow="${value}"`)
      expect(markup.replace(/\s/g, ' ')).toContain(`>${caption}</span>`)
      expect(markup).toContain(`>${label}</span>`)
      expect(markup).toContain(ring ? `>${Math.round(Number(value))}<small>%` : `>${Math.round(Number(value))}\u202f%`)
      if (ring) expect(markup.indexOf('usage-ring__label')).toBeLessThan(markup.indexOf('usage-ring__dial'))
    })
    expect(html).not.toContain('node-specs')
    expect(html).not.toContain('node-due-dot')
    expect(sameServerCardProps({ node: baseNode, variant }, { node: baseNode, variant: ring ? 'bars' : 'rings' })).toBe(false)
  })

  it.each(['rings', 'bars'] as const)('keeps the shared %s footer in network, bill, history order', variant => {
    const node = { ...baseNode, renewalAmount: 20, renewalCurrency: 'USD', billingCycle: '年' }
    const html = renderToStaticMarkup(<ServerCard variant={variant} node={node} displayCurrency="CNY" exchangeRates={{ CNY: 1, USD: 8 }} />)
    expect(html).toMatch(/node-head.*node-usage-grid.*node-readouts z-well.*node-speed.*node-bill.*node-health-row.*node-spark/)
    expect(html).toContain('>¥\u202f160\u202f/\u202f年</span>')
    expect(html).toContain('上传 256\u202fB\u202f/\u202fs')
    expect(html).toContain('下载 128\u202fB\u202f/\u202fs')
  })

  it('shows twelve hourly titles, threshold colours, gaps, loss-only markers and real zeroes', () => {
    const html = renderToStaticMarkup(<ServerCard node={baseNode} />)
    expect(html.match(/<title>/g)).toHaveLength(12)
    expect(html.match(/class="spark-line"/g)).toHaveLength(2)
    // One tick per lossy hour, including the hour that is also slow.
    expect(html.match(/class="spark-tick is-danger"/g)).toHaveLength(3)
    expect(html).toContain('spark-dot is-warning')
    expect(html).toContain('spark-dot is-danger')
    expect(html).toContain('>72.0 ms</strong>')
    expect(html).toContain('丢包 1.25\u202f%')
    const text = html.replace(/\s/g, ' ')
    expect(text).toContain('2026-07-29 00:00 · 延迟 0.00 ms · 丢包 0.00 %')
    expect(text).toContain('2026-07-29 08:00 · 延迟 -- · 丢包 10.00 %')
    expect([0, 99.99, 100, 199.99, 200, -1, null].map(v => historyTone('latency', v))).toEqual(['good', 'good', 'warning', 'warning', 'danger', 'empty', 'empty'])
    expect([0, .99, 1, 4.99, 5, null].map(v => historyTone('loss', v))).toEqual(['good', 'good', 'warning', 'warning', 'danger', 'empty'])
  })

  it('does not plot complete packet loss as 0 ms in either presentation', () => {
    const node = { ...baseNode, latencySummary: { ...baseNode.latencySummary!, hourlyHistory: [{ ...hourlyHistory[0], lossPercent: 100 }] } }
    const card = renderToStaticMarkup(<ServerCard node={node} />)
    const list = renderToStaticMarkup(<ServerListView nodes={[node]} />)
    for (const html of [card, list]) {
      expect(html).toContain('延迟 -- · 丢包 100.00\u202f%')
      expect(html).not.toContain('延迟 0.00\u202fms')
    }
    expect(card).toContain('spark-tick is-danger')
    expect(card).not.toContain('spark-line')
    expect(list.match(/history-cell is-empty/g)).toHaveLength(11)
    expect(list.match(/history-cell is-danger/g)).toHaveLength(1)
  })

  it('keeps missing history distinct from real zeroes', () => {
    const html = renderToStaticMarkup(<ServerCard node={{ ...baseNode, latencySummary: undefined, cpuPercent: null }} />)
    expect(html).toMatch(/node-readouts.*node-health-row is-empty.*暂无数据/)
    expect(html).not.toContain('node-spark')
    expect(html).toContain('usage-ring__num">--</strong>')
    const current = renderToStaticMarkup(<ServerCard node={{ ...baseNode, cpuPercent: 0, latencySummary: { ...baseNode.latencySummary!, avgMs: 0, lossPercent: 0, hourlyHistory: [] } }} />)
    expect(current).toContain('>0.0 ms</strong>')
    expect(current).toContain('丢包 0\u202f%')
    expect(current).not.toContain('node-spark')
    expect(current).not.toContain('暂无数据')
  })

  it('does not invent a price or duplicate a missing placeholder', () => {
    const html = renderToStaticMarkup(<ServerCard node={{ ...baseNode, expiryLabel: '', renewalAmount: null }} />)
    expect(html).toMatch(/node-bill.*账单<\/span><span class="node-col__value node-col__pair"><span>--<\/span><\/span>/)
    expect(renderToStaticMarkup(<ServerCard node={baseNode} />)).toContain('<span>永久</span>')
  })

  it.each([['余 7 天', '余 7 天', true], ['今天到期', '余 0 天', true], ['余 8 天', '余 8 天', false]] as const)('marks only the remaining time for %s', (expiryLabel, text, due) => {
    const node = { ...baseNode, expiryLabel }
    const card = renderToStaticMarkup(<ServerCard node={node} />)
    expect(card).toContain(`>${text}</span>`)
    expect(card).not.toContain('node-due-dot')
    expect(card.includes('class="is-due"')).toBe(due)
    const list = renderToStaticMarkup(<ServerListView nodes={[node]} />)
    expect(list.includes('class="is-due"')).toBe(due)
  })

  it('updates the renewal amount when a non-default display currency is selected', () => {
    const node = { ...baseNode, renewalAmount: 20, renewalCurrency: 'USD', billingCycle: '年' }
    const html = renderToStaticMarkup(<ServerCard node={node} displayCurrency="EUR" exchangeRates={{ CNY: 1, USD: 8, EUR: 10 }} />)
    expect(html).toContain('>€\u202f16\u202f/\u202f年</span>')
  })

  it('maps macOS / darwin nodes to the dedicated Apple icon', () => {
    const html = renderToStaticMarkup(<ServerCard node={{ ...baseNode, os: 'darwin' }} onOpen={vi.fn()} />)

    expect(html).toContain('data-os="darwin"')
    expect(html).toContain('src="/assets/logo/os-macos.svg"')
  })
})
