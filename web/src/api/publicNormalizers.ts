import { isHomeView, type AdminSettings, type HomeCardNode, type LatencyPoint, type ServiceTarget } from '../types'
import { normalizeCurrencyRates } from '../lib/currency'
import type { ApiLatencyPoint, ApiLatencySummary, ApiNode, ApiServiceTarget, ApiSettings, ApiSummaryResponse, SummaryData } from './apiTypes'

export function normalizeSettings(input: ApiSettings): AdminSettings {
  const logoUrl = input.logo_url
  const desktopBackgroundUrl = input.desktop_background_url ?? input.background_url
  return {
    siteTitle: input.site_title,
    logoUrl,
    theme: input.theme ?? 'system',
    agentControllerUrl: input.agent_controller_url ?? '',
    backgroundUrl: desktopBackgroundUrl,
    desktopBackgroundUrl,
    mobileBackgroundUrl: input.mobile_background_url ?? '',
    appearancePreset: input.appearance_preset ?? 'default',
    cardOpacity: input.card_opacity ?? 0.7,
    cardBlur: input.card_blur ?? 0,
    cardRadius: input.card_radius ?? 20,
    borderStrength: input.border_strength ?? 0.3,
    shadowStrength: input.shadow_strength ?? 0.2,
    backgroundOverlay: input.background_overlay ?? 0,
    themeColor: input.theme_color ?? '#2563eb',
    homeView: isHomeView(input.home_view) ? input.home_view : 'card',
    customCode: input.custom_code ?? '',
    revision: Number.isSafeInteger(input.revision) && (input.revision ?? -1) >= 0 ? input.revision! : 0,
    updatedAt: input.updated_at,
  }
}

export function normalizeSummary(input: ApiSummaryResponse): SummaryData {
  return {
    nodes: (input.nodes ?? []).map(normalizeNode),
    services: (input.services ?? []).map(normalizeServiceTarget),
    latencyPoints: (input.latency_points ?? []).map(normalizeLatencyPoint),
    exchangeRates: normalizeCurrencyRates(input.exchange_rates),
  }
}

export function normalizeNode(node: ApiNode): HomeCardNode {
  return {
    id: node.id,
    displayName: node.display_name,
    status: node.status,
    os: node.os,
    osVersion: node.os_version,
    kernel: node.kernel,
    arch: node.arch,
    virtualization: node.virtualization,
    cpuModel: node.cpu_model,
    countryCode: node.country_code,
    subtitle: node.subtitle,
    cpuCores: node.cpu_cores ?? null,
    expiryLabel: node.expiry_label,
    renewalAmount: node.renewal_amount ?? null,
    renewalCurrency: node.renewal_currency,
    billingCycle: node.billing_cycle,
    monthlyCostCny: node.monthly_cost_cny ?? null,
    cpuPercent: node.cpu_percent,
    memoryUsedBytes: node.memory_used_bytes,
    memoryTotalBytes: node.memory_total_bytes,
    diskUsedBytes: node.disk_used_bytes,
    diskTotalBytes: node.disk_total_bytes,
    bootTime: node.boot_time ?? undefined,
    load1: node.load1 ?? null,
    load5: node.load5 ?? null,
    load15: node.load15 ?? null,
    uptimeSeconds: node.uptime_seconds ?? null,
    netInSpeedBps: node.net_in_speed_bps,
    netOutSpeedBps: node.net_out_speed_bps,
    netInTotalBytes: node.net_in_total_bytes,
    netOutTotalBytes: node.net_out_total_bytes,
    netInLifetimeBytes: node.net_in_lifetime_bytes,
    netOutLifetimeBytes: node.net_out_lifetime_bytes,
    billingMode: node.billing_mode,
    monthlyResetDay: node.monthly_reset_day,
    monthlyPeriodStart: node.monthly_period_start,
    monthlyPeriodEnd: node.monthly_period_end,
    monthlyBillableBytes: node.monthly_billable_bytes,
    monthlyQuotaBytes: node.monthly_quota_bytes,
    latencySummary: node.latency_summary ? normalizeLatencySummary(node.latency_summary) : undefined,
    latencySummaries: (node.latency_summaries ?? []).map(normalizeLatencySummary),
  }
}

export function normalizeLatencySummary(summary: ApiLatencySummary) {
  return {
    targetId: summary.target_id,
    targetName: summary.target_name,
    medianMs: summary.median_ms,
    avgMs: summary.avg_ms ?? null,
    lossPercent: summary.loss_percent,
    updatedAt: summary.updated_at,
    hourlyHistory: (summary.hourly_history ?? []).map((point) => ({
      startedAt: point.started_at,
      latencyMs: point.latency_ms,
      lossPercent: point.loss_percent,
    })),
  }
}

export function normalizeLatencyPoint(point: ApiLatencyPoint): LatencyPoint {
  const parsedTimestamp = Date.parse(point.ts)
  return {
    ts: point.ts,
    tsMs: Number.isFinite(parsedTimestamp) ? parsedTimestamp : 0,
    targetId: point.target_id,
    targetName: point.target_name,
    medianMs: point.median_ms,
    avgMs: point.avg_ms ?? null,
    lossPercent: point.loss_percent,
  }
}

export function normalizeServiceTarget(target: ApiServiceTarget): ServiceTarget {
  return {
    id: target.id,
    name: target.name,
    type: target.type,
    assignedNodeCount: target.assigned_node_count,
    reportingNodeCount: target.reporting_node_count,
    medianMs: target.median_ms,
    avgMs: target.avg_ms ?? null,
    lossPercent: target.loss_percent,
    updatedAt: target.updated_at,
  }
}
