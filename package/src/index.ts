// The status bar's style and visibility in NitroUI apps: view-controller based
// on iOS, `WindowInsetsControllerCompat` on Android. Modelled on
// expo-status-bar, with a `<StatusBar />` component and imperative setters.
//
// The app has one status bar, so every request is merged here and the result
// is sent to native. Each mounted `<StatusBar />` is a request; for each field
// (style, hidden, animation) the most recently mounted component that sets it
// wins, so a pushed screen's component wins and the one below is restored
// when it unmounts. With none mounted, the platform's default applies.
//
// The setters (`setStatusBarStyle`, `setStatusBarHidden`) apply at once and
// sit over the components until the next change of any component, then under
// them, as React Native's static `StatusBar` methods do.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Appearance, type ColorSchemeName } from 'nitro-ui-renderer'
import { StatusBar as NativeStatusBar, type StatusBarContent } from './StatusBar.nitro'

// Types

/**
 * The status bar content's color (clock, battery, signal).
 * - `auto`: follows the color scheme, live: dark content in light mode, light content in dark mode.
 * - `inverted`: the opposite of `auto`.
 * - `light`: light content, for a dark background.
 * - `dark`: dark content, for a light background.
 */
export type StatusBarStyle = 'auto' | 'inverted' | 'light' | 'dark'

/**
 * How the status bar shows and hides, and whether a style change fades
 * (any value but `none`). iOS only: Android always uses its own transition,
 * and iPhones with a Dynamic Island draw `slide` as a fade.
 */
export type StatusBarAnimation = 'none' | 'fade' | 'slide'

/** What the native status bar was last given. */
export interface StatusBarAppearance {
  /** The content color actually applied, `auto`/`inverted` already resolved. */
  content: StatusBarContent
  hidden: boolean
}

/** Props of {@linkcode StatusBar}. Unset props defer to earlier components and the setters. */
export interface StatusBarProps {
  /** The content's color. Defaults to `auto` when no other request sets it. */
  style?: StatusBarStyle
  /** Hides the status bar while this is the latest component that sets it. Defaults to false. */
  hidden?: boolean
  /** Whether a change of `style` fades. Shorthand for `hideTransitionAnimation: 'fade'` when that isn't set. */
  animated?: boolean
  /** iOS: the transition for showing and hiding. Defaults to `fade` when `animated`, else `none`. */
  hideTransitionAnimation?: StatusBarAnimation
  /** Called when native fails to apply the status bar. By default the failure is logged with `console.warn`. */
  onError?: (error: StatusBarError) => void
}

// Errors

/**
 * - `UNKNOWN`: the native module threw. Neither platform throws for a missing
 *   window or Activity: iOS applies to the windows that exist, and Android
 *   applies the request when an Activity attaches.
 */
export type StatusBarErrorCode = 'UNKNOWN'

/** Every failure from this package. `message` is the native reason. */
export class StatusBarError extends Error {
  readonly code: StatusBarErrorCode

  constructor(code: StatusBarErrorCode, message: string) {
    super(message)
    this.name = 'StatusBarError'
    this.code = code
  }
}

// State

interface Request {
  style?: StatusBarStyle
  hidden?: boolean
  animation?: StatusBarAnimation
}

let native: NativeStatusBar | undefined
// Constructed on the first request, which resets what a previous JS session left.
const getNative = (): NativeStatusBar => (native ??= new NativeStatusBar())

// The mounted components' requests, in mount order: a Map keeps insertion order.
const mounted = new Map<symbol, Request>()
// From the setters: `pending` applies over the components until they next
// change, then folds into `fallback`, which sits under them.
let fallback: Request = {}
let pending: Request | undefined
let componentsChanged = false
// What native was last given, to send only changes. Undefined after a reset.
let applied: StatusBarAppearance | undefined
let colorSchemeSubscription: { remove(): void } | undefined

const merge = (requests: ReadonlyArray<Request>): Request => {
  const result: Request = {}
  for (const request of requests) {
    if (request.style !== undefined) result.style = request.style
    if (request.hidden !== undefined) result.hidden = request.hidden
    if (request.animation !== undefined) result.animation = request.animation
  }
  return result
}

const colorScheme = (): ColorSchemeName => {
  try {
    return Appearance.getColorScheme()
  } catch {
    // iOS throws before the first window exists.
    return 'light'
  }
}

/** The content color `style` asks for in `scheme`. */
export function resolveStatusBarStyle(style: StatusBarStyle, scheme: ColorSchemeName): StatusBarContent {
  switch (style) {
    case 'auto':
      return scheme === 'dark' ? 'light' : 'dark'
    case 'inverted':
      return scheme === 'dark' ? 'dark' : 'light'
    default:
      return style
  }
}

/**
 * The native error's own message. Nitro prefixes it with the method
 * (`StatusBar.apply(...): `) on iOS, and on Android it's the exception's
 * whole description, its class name and stack trace included.
 */
const nativeReason = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error)
  const firstLine = message.split('\n')[0] ?? message
  return firstLine.replace(/^StatusBar\.\w+\(\.\.\.\):\s*/, '').replace(/^[\w.$]+(Exception|Error):\s*/, '')
}

const toError = (error: unknown): StatusBarError => {
  if (error instanceof StatusBarError) return error
  return new StatusBarError('UNKNOWN', nativeReason(error))
}

// NitroUI's TypeScript config has no DOM lib, so `console` is reached through globalThis.
const warn = (message: string): void =>
  (globalThis as { console?: { warn: (message: string) => void } }).console?.warn(message)

const usesColorScheme = (request: Request): boolean =>
  request.style === undefined || request.style === 'auto' || request.style === 'inverted'

/** Follows the color scheme while the merged style depends on it. */
const watchColorScheme = (watch: boolean): void => {
  if (watch && colorSchemeSubscription === undefined) {
    colorSchemeSubscription = Appearance.addOnColorSchemeChangedListener(() => {
      try {
        sync()
      } catch (error) {
        warn(`[nitro-ui-status-bar] ${toError(error).message}`)
      }
    })
  } else if (!watch && colorSchemeSubscription !== undefined) {
    colorSchemeSubscription.remove()
    colorSchemeSubscription = undefined
  }
}

/** Sends the merged requests to native when they changed. Throws native failures. */
const sync = (animationOverride?: StatusBarAnimation): void => {
  if (componentsChanged && pending !== undefined) {
    fallback = merge([fallback, pending])
    pending = undefined
  }
  componentsChanged = false
  const wanted = merge([fallback, ...mounted.values(), ...(pending === undefined ? [] : [pending])])
  const animation = animationOverride ?? wanted.animation ?? 'none'
  const empty = wanted.style === undefined && wanted.hidden === undefined
  watchColorScheme(!empty && usesColorScheme(wanted))
  if (empty) {
    if (applied === undefined && native !== undefined) return
    applied = undefined
    getNative().reset(animation)
    return
  }
  const next: StatusBarAppearance = {
    content: resolveStatusBarStyle(wanted.style ?? 'auto', colorScheme()),
    hidden: wanted.hidden ?? false
  }
  if (applied !== undefined && applied.content === next.content && applied.hidden === next.hidden) return
  getNative().apply(next.content, next.hidden, animation)
  applied = next
}

const setNow = async (request: Request): Promise<void> => {
  const before = { fallback, pending, componentsChanged }
  pending = merge([pending ?? {}, request])
  try {
    sync()
  } catch (error) {
    // Drop the rejected request, so it doesn't fail every later call.
    fallback = before.fallback
    pending = before.pending
    componentsChanged = before.componentsChanged
    throw toError(error)
  }
}

// API

/**
 * Sets the status bar's style now, as Expo's `setStatusBarStyle`. With
 * `animated`, the change fades (iOS). Mounted components win again from
 * their next change on. Rejects with a {@linkcode StatusBarError}, and a rejected
 * call changes nothing.
 */
export function setStatusBarStyle(style: StatusBarStyle, animated = false): Promise<void> {
  return setNow({ style, animation: animated ? 'fade' : 'none' })
}

/**
 * Hides or shows the status bar now, as Expo's `setStatusBarHidden`, with
 * `animation` (iOS; default `none`). Mounted components win again from their
 * next change on. Rejects with a {@linkcode StatusBarError}, and a rejected
 * call changes nothing.
 */
export function setStatusBarHidden(hidden: boolean, animation: StatusBarAnimation = 'none'): Promise<void> {
  return setNow({ hidden, animation })
}

/**
 * Forgets what the setters asked for and gives the status bar back to the
 * mounted components, or with none mounted to the platform's default (shown,
 * following the color scheme). Rejects with a {@linkcode StatusBarError}.
 */
export async function resetStatusBar(animation: StatusBarAnimation = 'none'): Promise<void> {
  fallback = {}
  pending = undefined
  try {
    sync(animation)
  } catch (error) {
    throw toError(error)
  }
}

/**
 * What the native status bar was last given, or null when it follows the
 * platform's default. It is the merge of every request, not read back from
 * the platform.
 */
export function getStatusBarAppearance(): StatusBarAppearance | null {
  return applied === undefined ? null : { ...applied }
}

/**
 * The status bar, as part of the view, like Expo's `<StatusBar />`. It renders
 * nothing; while it's mounted the status bar follows its props. Several can be
 * mounted at once: for each prop, the most recently mounted one that sets it
 * wins.
 *
 * ```tsx
 * <StatusBar style="light" hidden={fullScreen} hideTransitionAnimation="fade" />
 * ```
 */
export function StatusBar(props: StatusBarProps): null {
  const { style, hidden, animated, hideTransitionAnimation, onError } = props
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  const key = useRef<symbol | undefined>(undefined)
  key.current ??= Symbol('StatusBar')

  const report = (error: unknown): void => {
    const failure = toError(error)
    if (onErrorRef.current) onErrorRef.current(failure)
    else warn(`[nitro-ui-status-bar] ${failure.message}`)
  }

  // Mounted in commit order, so a child's request (mounted after its parent's) wins.
  useLayoutEffect(() => {
    const id = key.current!
    mounted.set(id, {})
    return () => {
      mounted.delete(id)
      componentsChanged = true
      try {
        sync()
      } catch (error) {
        report(error)
      }
    }
  }, [])

  useEffect(() => {
    const id = key.current!
    if (!mounted.has(id)) return
    const animation = hideTransitionAnimation ?? (animated ? 'fade' : undefined)
    const request: Request = {}
    if (style !== undefined) request.style = style
    if (hidden !== undefined) request.hidden = hidden
    if (animation !== undefined) request.animation = animation
    mounted.set(id, request)
    componentsChanged = true
    try {
      sync()
    } catch (error) {
      report(error)
    }
  }, [style, hidden, animated, hideTransitionAnimation])

  return null
}

export type { StatusBarContent }
