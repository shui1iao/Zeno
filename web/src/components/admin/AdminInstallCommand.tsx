import { type CSSProperties, type ReactNode, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDismissibleAnchoredPopover } from '../../hooks/useDismissibleAnchoredPopover'
import { useOverlayOwnerActive } from '../../hooks/useOverlayPresence'
import type { AdminNodeInstallCommand } from '../../types'
import { OverlaySurface } from '../OverlaySurface'
import { calculateAnchoredPopoverStyle, measureAnchoredPopoverHeight, type RectLike, type ViewportSize } from '../../lib/anchoredPopover'
import { useWindowPopoverPosition } from '../../hooks/useAnchoredPopoverPosition'
import { AdminFormSection, adminErrorText } from './AdminPrimitives'

export const AdminInstallSurfaceActive = createContext(true)

export type AgentInstallPlatform = 'linux' | 'macos' | 'windows'

export type InstallCommandState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; command: string; commands: Partial<Record<AgentInstallPlatform, string>>; platform: AgentInstallPlatform | null }
  | { kind: 'error'; message: string }

type InstallNoticeState =
  | { kind: 'idle' }
  | { kind: 'ready'; message: string }
  | { kind: 'warning'; message: string }
  | { kind: 'error'; message: string }

const agentInstallPlatforms: Array<{ value: AgentInstallPlatform; label: string }> = [
  { value: 'linux', label: 'Linux' },
  { value: 'macos', label: 'macOS' },
  { value: 'windows', label: 'Windows' },
]

export function installCommandForPlatform(state: InstallCommandState, platform: AgentInstallPlatform): string {
  if (state.kind !== 'ready') return ''
  return state.commands[platform] || state.command
}

export function installCommandReady(result: AdminNodeInstallCommand): InstallCommandState {
  return {
    kind: 'ready',
    command: result.command,
    commands: { linux: result.command, ...result.commands },
    platform: null,
  }
}

export function installCommandButtonDisabled(blocked: boolean, state: InstallCommandState): boolean {
  return blocked || state.kind === 'loading'
}

export function isCurrentInstallCommandRequest(requestSequence: number, currentSequence: number, requestNodeId: string, currentNodeId: string): boolean {
  return requestSequence === currentSequence && requestNodeId === currentNodeId
}

export function shouldOpenInstallPlatformPicker(requested: boolean, blocked: boolean, state: InstallCommandState): boolean {
  return requested && !blocked && state.kind === 'ready'
}

export function calculateInstallPlatformMenuStyle(trigger: RectLike, viewport: ViewportSize, height = 124): CSSProperties {
  return calculateAnchoredPopoverStyle(trigger, viewport, { width: 184, height })
}

function installMenuPosition(rect: RectLike, viewport: ViewportSize, menu: HTMLDivElement | null) {
  return calculateInstallPlatformMenuStyle(rect, viewport, measureAnchoredPopoverHeight(menu, 124))
}

function AdminInstallPlatformPopover({ state, style, popoverRef, onSelect }: {
  state: InstallCommandState
  style: CSSProperties
  popoverRef: React.RefObject<HTMLDivElement | null>
  onSelect: (platform: AgentInstallPlatform) => void
}) {
  if (state.kind !== 'ready') return null
  const popover = (
    <OverlaySurface ref={popoverRef} className="admin-install-platforms" style={style} role="group" aria-label="选择 Agent 安装系统">
      {agentInstallPlatforms.map((platform) => (
        <button key={platform.value} type="button" data-active={state.platform === platform.value} onClick={() => onSelect(platform.value)}>{platform.label}</button>
      ))}
    </OverlaySurface>
  )
  return typeof document === 'undefined' ? popover : createPortal(popover, document.body)
}

export function AdminInstallCommand({ nodeId, initialMessage, blocked: actionBlocked = false, onInstallCommand, variant = 'section', nodeName }: {
  nodeId: string
  initialMessage?: ReactNode
  blocked?: boolean
  onInstallCommand: (nodeId: string) => Promise<AdminNodeInstallCommand>
  /** `icon` renders only a row action button with the same platform picker. */
  variant?: 'section' | 'icon'
  nodeName?: string
}) {
  const surfaceActive = useContext(AdminInstallSurfaceActive)
  const ownerActive = useOverlayOwnerActive()
  const blocked = actionBlocked || !surfaceActive || !ownerActive
  const [installCommandState, setInstallCommandState] = useState<InstallCommandState>({ kind: 'idle' })
  const [installCommandNodeId, setInstallCommandNodeId] = useState(nodeId)
  const [installCopyState, setInstallCopyState] = useState<InstallNoticeState>({ kind: 'idle' })
  const [pickerRequested, setPickerRequested] = useState(false)
  const installCopyButtonRef = useRef<HTMLButtonElement>(null)
  const installPlatformPopoverRef = useRef<HTMLDivElement>(null)
  const dismissInstallPlatformPicker = useCallback(() => setPickerRequested(false), [])
  const requestSequenceRef = useRef(0)
  const copySequenceRef = useRef(0)
  const activeNodeIdRef = useRef(nodeId)
  const blockedRef = useRef(blocked)
  activeNodeIdRef.current = nodeId
  blockedRef.current = blocked

  const currentInstallCommandState: InstallCommandState = installCommandNodeId === nodeId ? installCommandState : { kind: 'idle' }
  const installPlatformPickerVisible = shouldOpenInstallPlatformPicker(pickerRequested, blocked, currentInstallCommandState)
  useDismissibleAnchoredPopover(installPlatformPickerVisible, installCopyButtonRef, installPlatformPopoverRef, dismissInstallPlatformPicker)
  const installPlatformMenuStyle = useWindowPopoverPosition({
    open: installPlatformPickerVisible,
    triggerRef: installCopyButtonRef,
    popoverRef: installPlatformPopoverRef,
    position: installMenuPosition,
    settleMs: 80,
  })

  useEffect(() => {
    requestSequenceRef.current += 1
    copySequenceRef.current += 1
    setInstallCommandNodeId(nodeId)
    setInstallCommandState({ kind: 'idle' })
    setInstallCopyState({ kind: 'idle' })
    setPickerRequested(false)
  }, [nodeId])

  useEffect(() => () => {
    requestSequenceRef.current += 1
    copySequenceRef.current += 1
  }, [])

  useLayoutEffect(() => {
    if (blocked) {
      copySequenceRef.current += 1
      setPickerRequested(false)
    }
  }, [blocked])

  // The row icon has no room for an inline note; its confirmation fades back.
  useEffect(() => {
    if (variant !== 'icon' || installCopyState.kind === 'idle') return undefined
    const timer = window.setTimeout(() => setInstallCopyState({ kind: 'idle' }), 2400)
    return () => window.clearTimeout(timer)
  }, [variant, installCopyState])

  const requestInstallCommand = () => {
    const requestNodeId = nodeId
    const requestSequence = requestSequenceRef.current + 1
    requestSequenceRef.current = requestSequence
    setInstallCommandNodeId(requestNodeId)
    setInstallCommandState({ kind: 'loading' })
    void onInstallCommand(requestNodeId)
      .then((result) => {
        if (!isCurrentInstallCommandRequest(requestSequence, requestSequenceRef.current, requestNodeId, activeNodeIdRef.current)) return
        if (result.nodeId !== requestNodeId) {
          setInstallCommandState({ kind: 'error', message: '返回的安装命令与当前服务器不匹配' })
          return
        }
        setInstallCommandState(installCommandReady(result))
      })
      .catch((error: unknown) => {
        if (!isCurrentInstallCommandRequest(requestSequence, requestSequenceRef.current, requestNodeId, activeNodeIdRef.current)) return
        setInstallCommandState({ kind: 'error', message: adminErrorText(error, 'unknown error') })
      })
  }

  const handleCopyInstallCommand = () => {
    if (installCommandButtonDisabled(blocked, currentInstallCommandState)) return
    // Only a click requests the picker. A late result can populate the cache,
    // but must not restore an intent cleared when the dashboard was hidden.
    if (currentInstallCommandState.kind !== 'ready') requestInstallCommand()
    setPickerRequested(true)
    setInstallCopyState({ kind: 'idle' })
  }

  const handleCopyInstallPlatform = (platform: AgentInstallPlatform) => {
    const command = installCommandForPlatform(currentInstallCommandState, platform)
    if (!command) return
    const copyNodeId = nodeId
    const copySequence = copySequenceRef.current + 1
    copySequenceRef.current = copySequence
    const copyStillCurrent = () => (
      isCurrentInstallCommandRequest(copySequence, copySequenceRef.current, copyNodeId, activeNodeIdRef.current)
      && !blockedRef.current
    )
    const offerManualCopy = () => {
      if (!copyStillCurrent()) return
      const manualCopy = window.prompt('自动复制失败，请手动复制以下安装命令：', command)
      if (!copyStillCurrent()) return
      setPickerRequested(false)
      setInstallCopyState(manualCopy === null
        ? { kind: 'error', message: '复制未完成，请重试。' }
        : { kind: 'warning', message: '已显示安装命令，请完成手动复制。' })
    }
    void copyTextToClipboard(command)
      .then((copied) => {
        if (!copyStillCurrent()) return
        if (!copied) {
          offerManualCopy()
          return
        }
        setInstallCommandState((current) => current.kind === 'ready' ? { ...current, platform } : current)
        setPickerRequested(false)
        setInstallCopyState({ kind: 'ready', message: '安装命令已复制。' })
      })
      .catch(offerManualCopy)
  }

  if (variant === 'icon') {
    const noteKind = installCopyState.kind
    const noteText = noteKind === 'idle' ? '' : installCopyState.message
    const errorText = currentInstallCommandState.kind === 'error' ? `安装命令生成失败：${currentInstallCommandState.message}` : ''
    const label = `复制 ${nodeName ?? ''} 安装命令`.replace('  ', ' ')
    return (
      <div className="admin-install-copy-menu is-icon">
        <button
          ref={installCopyButtonRef}
          className={`z-btn z-btn--icon z-btn--sm admin-row-action is-icon admin-install-icon-button${noteKind === 'ready' ? ' is-copied' : ''}${errorText || noteKind === 'error' ? ' is-error' : ''}`}
          type="button"
          aria-haspopup="menu"
          aria-expanded={installPlatformPickerVisible}
          aria-label={label}
          title={errorText || noteText || '复制安装命令'}
          onClick={handleCopyInstallCommand}
          disabled={installCommandButtonDisabled(blocked, currentInstallCommandState)}
        >
          {noteKind === 'ready' ? <InstallCopiedIcon /> : <InstallTerminalIcon />}
          <span className="sr-only">{noteText || '复制安装命令'}</span>
        </button>
        {installPlatformPickerVisible && (
          <AdminInstallPlatformPopover
            state={currentInstallCommandState}
            style={installPlatformMenuStyle}
            popoverRef={installPlatformPopoverRef}
            onSelect={handleCopyInstallPlatform}
          />
        )}
      </div>
    )
  }

  return (
    <AdminFormSection title="Agent 接入">
      <div className="admin-inline-actions admin-install-copy-row">
        <div className="admin-install-copy-menu">
          <button
            ref={installCopyButtonRef}
            className="z-btn admin-install-copy-button"
            type="button"
            aria-haspopup="menu"
            aria-expanded={installPlatformPickerVisible}
            onClick={handleCopyInstallCommand}
            disabled={installCommandButtonDisabled(blocked, currentInstallCommandState)}
          >
            {currentInstallCommandState.kind === 'loading' ? '生成中…' : '复制安装命令'}
          </button>
          {installPlatformPickerVisible && (
            <AdminInstallPlatformPopover
              state={currentInstallCommandState}
              style={installPlatformMenuStyle}
              popoverRef={installPlatformPopoverRef}
              onSelect={handleCopyInstallPlatform}
            />
          )}
        </div>
        {installCopyState.kind === 'idle' && initialMessage && <span className="admin-inline-note is-success">{initialMessage}</span>}
        {installCopyState.kind !== 'idle' && <span className={`admin-inline-note${installCopyState.kind === 'ready' ? ' is-success' : installCopyState.kind === 'warning' ? ' is-warning' : ' is-error'}`}>{installCopyState.message}</span>}
      </div>
      {currentInstallCommandState.kind === 'error' && <div className="admin-install-error">安装命令生成失败：{currentInstallCommandState.message}</div>}
    </AdminFormSection>
  )
}

function InstallTerminalIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="m7 9.5 3 2.5-3 2.5M12.5 15H17" />
    </svg>
  )
}

function InstallCopiedIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

interface ClipboardWriter {
  writeText: (text: string) => Promise<void>
}

export async function copyTextToClipboard(
  text: string,
  clipboard: ClipboardWriter | undefined = typeof navigator === 'undefined' ? undefined : navigator.clipboard,
): Promise<boolean> {
  if (!clipboard || typeof clipboard.writeText !== 'function') return false
  try {
    await clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
