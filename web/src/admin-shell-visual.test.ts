// @ts-nocheck
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const sourceDirectory = dirname(fileURLToPath(import.meta.url))
const adminShellStyles = readFileSync(join(sourceDirectory, 'styles/admin-shell.css'), 'utf8')

describe('admin login surface and top-card alignment', () => {
  it('keeps login inputs transparent with the shared inset field shade and focus ring', () => {
    expect(adminShellStyles).toMatch(/\.admin-login-card input\s*\{[^}]*background-color: transparent;[^}]*background-image: none;[^}]*box-shadow: inset 0 1px 1\.5px var\(--z-well-shade\);[^}]*\}/)
    expect(adminShellStyles).toMatch(/\.admin-login-card input:focus-visible\s*\{[^}]*box-shadow: var\(--z-focus-ring\);[^}]*\}/)
    expect(adminShellStyles).toMatch(/\.admin-login-card input:-webkit-autofill,[\s\S]*?\.admin-login-card input:-webkit-autofill:active\s*\{[^}]*background-color: transparent !important;[^}]*background-image: none !important;[^}]*\}/)
  })

  it('keeps the overview height stable while letting the unified admin card grow with its workspace', () => {
    expect(adminShellStyles).toContain('.home-overview-card { min-height: 126px; }')
    expect(adminShellStyles).toMatch(/@media \(min-width: 768px\) and \(max-width: 1023px\)\s*\{\s*\.home-overview-card \{ min-height: 0; \}/)
    expect(adminShellStyles).toMatch(/\.admin-content-card\s*\{[^}]*min-height: 360px;[^}]*\}/)
    expect(adminShellStyles).toMatch(/@media \(max-width: 767px\)\s*\{[\s\S]*?\.home-overview-card \{ min-height: 0; \}[\s\S]*?\.admin-chrome-card \{ height: auto; min-height: 0; \}/)
  })

  it('keeps the phone admin navigation on one five-column row', () => {
    expect(adminShellStyles).toMatch(/\.admin-chrome-card \.admin-section-nav\s*\{[^}]*width: 100%;[^}]*grid-template-columns: repeat\(var\(--slider-columns\), minmax\(0, 1fr\)\);[^}]*\}/)
    expect(adminShellStyles).toMatch(/@media \(max-width: 767px\)\s*\{[\s\S]*?\.admin-chrome-card \.admin-section-nav button\s*\{[^}]*height: var\(--selector-height\);[^}]*padding: 0 3px;[^}]*\}/)
  })

  it('uses a compact left-aligned section switcher under one hairline', () => {
    expect(adminShellStyles).toMatch(/\.admin-chrome-card \.admin-toolbar\s*\{[^}]*justify-content: flex-start;[^}]*border-top: 1px solid var\(--z-hairline\);[^}]*\}/)
    expect(adminShellStyles).toMatch(/\.admin-chrome-card \.admin-section-nav\s*\{[^}]*width: auto;[^}]*--selector-height: 36px;[^}]*grid-template-columns: repeat\(var\(--slider-columns\), minmax\(92px, auto\)\);[^}]*\}/)
  })
})
