import { type CSSProperties, useLayoutEffect, useSyncExternalStore } from 'react'
import type { AdminSettings, AdminTheme, AppearancePreset } from '../types'

export type AppearanceValues = Pick<AdminSettings, 'appearancePreset' | 'cardOpacity' | 'cardBlur' | 'cardRadius' | 'borderStrength' | 'shadowStrength' | 'backgroundOverlay' | 'themeColor'>

const defaultAppearancePreset: AppearanceValues = {
  appearancePreset: 'default',
  cardOpacity: 0.7,
  cardBlur: 0,
  cardRadius: 20,
  borderStrength: 0.3,
  shadowStrength: 0.2,
  backgroundOverlay: 0,
  themeColor: '#2563eb',
}

export const defaultSettings: AdminSettings = {
  siteTitle: 'Zeno',
  logoUrl: '/assets/logo/id.png',
  theme: 'system',
  agentControllerUrl: '',
  backgroundUrl: '',
  desktopBackgroundUrl: '',
  mobileBackgroundUrl: '',
  serverCardTheme: 'classic',
  ...defaultAppearancePreset,
  customCode: '',
  revision: 0,
}

export const appearancePresets: Record<AppearancePreset, AppearanceValues> = {
  default: defaultAppearancePreset,
  gaussian_blur: {
    ...defaultAppearancePreset,
    appearancePreset: 'gaussian_blur',
    cardOpacity: 0.8,
    cardBlur: 20,
    borderStrength: 0.08,
    shadowStrength: 0.08,
    backgroundOverlay: 0.08,
    themeColor: '#0071e3',
  },
}

export const appearancePresetOptions: Array<{ value: AppearancePreset; label: string }> = [
  { value: 'default', label: '默认主题' },
  { value: 'gaussian_blur', label: '高斯模糊主题' },
]

function backgroundImageValue(url: string): string {
  return `url("${url.replaceAll('"', '%22')}")`
}

function clampNumber(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min
}

export function appearanceValuesForSettings(settings: AdminSettings): AppearanceValues {
  const preset = settings.appearancePreset === 'gaussian_blur' ? 'gaussian_blur' : 'default'
  const fallback = appearancePresets[preset]
  return {
    appearancePreset: preset,
    cardOpacity: clampNumber(settings.cardOpacity ?? fallback.cardOpacity, 0.2, 1),
    cardBlur: clampNumber(settings.cardBlur ?? fallback.cardBlur, 0, 40),
    cardRadius: clampNumber(settings.cardRadius ?? fallback.cardRadius, 8, 36),
    borderStrength: clampNumber(settings.borderStrength ?? fallback.borderStrength, 0, 1),
    shadowStrength: clampNumber(settings.shadowStrength ?? fallback.shadowStrength, 0, 1),
    backgroundOverlay: clampNumber(settings.backgroundOverlay ?? fallback.backgroundOverlay, 0, 0.8),
    themeColor: /^#[0-9a-fA-F]{6}$/.test(settings.themeColor ?? '') ? settings.themeColor : fallback.themeColor,
  }
}

function hexToRgb(value: string): { r: number; g: number; b: number } {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(value) ? value.slice(1) : '2563eb'
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  }
}

function rgbaFromHex(value: string, alpha: number): string {
  const { r, g, b } = hexToRgb(value)
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
}

export function storedThemeOverride(): AdminTheme | null {
  if (typeof window === 'undefined') return null
  const value = window.localStorage.getItem('zeno_theme_override')
  return value === 'system' || value === 'light' || value === 'dark' ? value : null
}

export function storedBackgroundEnabled(): boolean {
  if (typeof window === 'undefined') return false
  return window.localStorage.getItem('zeno_background_enabled') === 'true'
}

function systemTheme(): Exclude<AdminTheme, 'system'> {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark'
  return 'light'
}

export function resolvedTheme(theme: AdminTheme): Exclude<AdminTheme, 'system'> {
  return theme === 'system' ? systemTheme() : theme
}

export function settingsForChrome(settings: AdminSettings, themeOverride: AdminTheme | null, backgroundEnabled: boolean): AdminSettings {
  const nextSettings = { ...settings, theme: themeOverride ?? settings.theme }
  if (backgroundEnabled) return nextSettings
  return { ...nextSettings, backgroundUrl: '', desktopBackgroundUrl: '', mobileBackgroundUrl: '' }
}

export function shellStyleForSettings(settings: AdminSettings): CSSProperties | undefined {
  const desktopBackgroundUrl = (settings.desktopBackgroundUrl || settings.backgroundUrl).trim()
  const mobileBackgroundUrl = settings.mobileBackgroundUrl.trim()
  const hasDedicatedMobileBackground = mobileBackgroundUrl !== ''
  const hasBackgroundImage = desktopBackgroundUrl !== '' || mobileBackgroundUrl !== ''
  const appearance = appearanceValuesForSettings(settings)
  const resolved = resolvedTheme(settings.theme)
  const gaussian = appearance.appearancePreset === 'gaussian_blur'
  // Restore the original dark preset accent while respecting custom colors.
  const themeColor = resolved === 'dark' && gaussian && appearance.themeColor === appearancePresets.gaussian_blur.themeColor
    ? defaultAppearancePreset.themeColor : appearance.themeColor
  const themeRgb = hexToRgb(themeColor)
  const cardOpacity = appearance.cardOpacity
  const foreground = resolved === 'dark' ? '#f1f5f9' : gaussian ? '#1d1d1f' : '#0f172a'
  const muted = resolved === 'dark' ? (gaussian ? '#bcc7d5' : '#a3b1c4') : gaussian ? '#4c515c' : '#4f5d72'
  const surfaceBase = resolved === 'dark' ? '17, 26, 44' : '255, 255, 255'
  // Layered elevation keeps a visible floor; the admin slider scales it.
  // Zero on either slider still means none.
  const shadowScale = appearance.shadowStrength > 0 ? (0.5 + appearance.shadowStrength * 2.5) * (resolved === 'dark' ? 2.2 : 1) : 0
  const border = resolved === 'dark'
    ? `rgba(148, 163, 184, ${(appearance.borderStrength > 0 ? Math.min(0.6, 0.14 + appearance.borderStrength * 0.4) : 0).toFixed(3)})`
    : gaussian ? `rgba(15, 23, 42, ${appearance.borderStrength.toFixed(3)})` : rgbaFromHex(themeColor, appearance.borderStrength)
  // Anchor the slider at the approved preset appearance; 0 removes the ring,
  // 1 reaches full strength, including above the much lighter Gaussian preset.
  const presetStrength = appearancePresets[appearance.appearancePreset].borderStrength
  const ringBase = resolved === 'dark' ? 0.14 : 0.055
  const ringOpacity = appearance.borderStrength <= presetStrength
    ? ringBase * appearance.borderStrength / presetStrength
    : ringBase + (1 - ringBase) * (appearance.borderStrength - presetStrength) / (1 - presetStrength)
  const backgroundOverlayBase = resolved === 'dark' ? '0, 0, 0' : '255, 255, 255'
  const pageSurface = hasBackgroundImage ? `rgba(${surfaceBase}, ${cardOpacity.toFixed(3)})` : `rgb(${surfaceBase})`
  const gaussianOverlay = appearance.appearancePreset === 'gaussian_blur'
  const overlayOpacity = Math.min(0.84, Math.max(0.62, cardOpacity + (gaussianOverlay ? 0.14 : 0.1)))
  const overlayFilter = appearance.cardBlur > 0 ? `blur(${appearance.cardBlur}px) saturate(1.08)` : 'none'
  const gaussianFilter = appearance.cardBlur > 0 ? `blur(${appearance.cardBlur}px) saturate(1.2)` : 'none'
  return {
    '--zeno-desktop-background-image': desktopBackgroundUrl === '' ? 'none' : backgroundImageValue(desktopBackgroundUrl),
    '--zeno-mobile-background-image': hasDedicatedMobileBackground ? backgroundImageValue(mobileBackgroundUrl) : (desktopBackgroundUrl === '' ? 'none' : backgroundImageValue(desktopBackgroundUrl)),
    '--blue': themeColor,
    '--foreground': foreground,
    '--muted': muted,
    '--border': border,
    '--z-card-ring': rgbaFromHex(resolved === 'dark' ? '#94a3b8' : '#0f172a', ringOpacity),
    '--page-surface': pageSurface,
    '--admin-secondary-surface': `rgb(${surfaceBase})`,
    '--surface-strong': 'transparent',
    '--surface': 'transparent',
    '--surface-soft': 'transparent',
    '--secondary': 'transparent',
    '--metric-bg': 'transparent',
    '--field-bg': 'transparent',
    '--control-bg': 'transparent',
    '--usage-track-bg': resolved === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.13)',
    '--zeno-overlay-surface': `rgba(${surfaceBase}, ${overlayOpacity.toFixed(3)})`,
    '--zeno-overlay-filter': overlayFilter,
    '--radius-panel': `${appearance.cardRadius}px`,
    '--radius-card': `${Math.max(10, appearance.cardRadius - 4)}px`,
    '--radius-field': `${Math.max(8, appearance.cardRadius - 8)}px`,
    '--zeno-card-blur': `${appearance.cardBlur}px`,
    '--z-shadow-k': shadowScale.toFixed(3),
    // Keep default CSS fallbacks intact; mirror opt-in tokens to body portals below.
    // Cards and overlays blur the wallpaper behind them through this one filter.
    ...(gaussian || appearance.cardBlur > 0 ? { '--zeno-card-filter': gaussianFilter } : {}),
    ...(gaussian ? {
      '--zeno-modal-filter': 'none',
      '--zeno-modal-backdrop-filter': gaussianFilter,
    } : {}),
    '--zeno-background-overlay-color': `rgba(${backgroundOverlayBase}, ${appearance.backgroundOverlay.toFixed(3)})`,
    '--zeno-theme-rgb': `${themeRgb.r}, ${themeRgb.g}, ${themeRgb.b}`,
    backgroundSize: 'cover',
    backgroundAttachment: 'fixed',
  } as CSSProperties
}

const documentThemeVariableNames = [
  '--zeno-desktop-background-image',
  '--zeno-mobile-background-image',
  '--zeno-background-overlay-color',
  '--blue',
  '--foreground',
  '--muted',
  '--border',
  '--z-card-ring',
  '--page-surface',
  '--admin-secondary-surface',
  '--surface-strong',
  '--surface',
  '--surface-soft',
  '--secondary',
  '--metric-bg',
  '--field-bg',
  '--control-bg',
  '--usage-track-bg',
  '--zeno-overlay-surface',
  '--zeno-overlay-filter',
  '--radius-panel',
  '--radius-card',
  '--radius-field',
  '--zeno-card-blur',
  '--zeno-card-filter',
  '--zeno-modal-filter',
  '--zeno-modal-backdrop-filter',
  '--z-shadow-k',
  '--zeno-theme-rgb',
] as const

function subscribeSystemTheme(onChange: () => void) {
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  media?.addEventListener?.('change', onChange)
  return () => media?.removeEventListener?.('change', onChange)
}

export function useDocumentTheme(settings: AdminSettings): Exclude<AdminTheme, 'system'> {
  // Re-render the owner as well as updating root variables: the shell paints inline tokens.
  const observedSystemTheme = useSyncExternalStore(subscribeSystemTheme, systemTheme, () => 'light' as const)
  const activeTheme: Exclude<AdminTheme, 'system'> = settings.theme === 'system' ? observedSystemTheme : settings.theme
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return undefined
    const root = document.documentElement
    const previousTheme = root.getAttribute('data-zeno-theme')
    const previousAppearance = root.getAttribute('data-zeno-appearance')
    const previousValues = new Map(documentThemeVariableNames.map((name) => [name, root.style.getPropertyValue(name)]))
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    const apply = () => {
      const theme = resolvedTheme(settings.theme)
      const themeStyle = shellStyleForSettings(settings) as Record<string, string | number> | undefined
      root.dataset.zenoTheme = theme
      root.dataset.zenoAppearance = settings.appearancePreset
      for (const name of documentThemeVariableNames) {
        const value = themeStyle?.[name]
        if (value === undefined || value === null || value === '') root.style.removeProperty(name)
        else root.style.setProperty(name, String(value))
      }
    }
    apply()
    if (settings.theme === 'system') media?.addEventListener?.('change', apply)
    return () => {
      if (settings.theme === 'system') media?.removeEventListener?.('change', apply)
      if (previousTheme === null) root.removeAttribute('data-zeno-theme')
      else root.setAttribute('data-zeno-theme', previousTheme)
      if (previousAppearance === null) root.removeAttribute('data-zeno-appearance')
      else root.setAttribute('data-zeno-appearance', previousAppearance)
      for (const [name, value] of previousValues) {
        if (value === '') root.style.removeProperty(name)
        else root.style.setProperty(name, value)
      }
    }
  }, [
    observedSystemTheme,
    settings.theme,
    settings.backgroundUrl,
    settings.desktopBackgroundUrl,
    settings.mobileBackgroundUrl,
    settings.appearancePreset,
    settings.cardOpacity,
    settings.cardBlur,
    settings.cardRadius,
    settings.borderStrength,
    settings.shadowStrength,
    settings.backgroundOverlay,
    settings.themeColor,
  ])
  return activeTheme
}

/** Browser tab title: "<page> · <site title>", or just the site title on the home page. */
export function documentBrandingForSettings(settings: AdminSettings, pageTitle?: string) {
  const siteTitle = (settings.siteTitle || defaultSettings.siteTitle).trim() || defaultSettings.siteTitle
  const logoUrl = (settings.logoUrl || defaultSettings.logoUrl).trim() || defaultSettings.logoUrl
  const page = pageTitle?.trim() ?? ''
  return { title: page === '' ? siteTitle : `${page} · ${siteTitle}`, iconHref: logoUrl }
}

export const themeOptions: Array<{ value: AdminTheme; label: string }> = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]


export function applyDocumentBranding(settings: AdminSettings, pageTitle?: string) {
  if (typeof document === 'undefined') return
  const branding = documentBrandingForSettings(settings, pageTitle)
  document.title = branding.title
  let icon = document.head.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!icon) {
    icon = document.createElement('link')
    icon.rel = 'icon'
    document.head.appendChild(icon)
  }
  icon.href = branding.iconHref
}
