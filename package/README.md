# nitro-ui-status-bar

Status bar style and visibility for NitroUI apps on iOS and Android: a `<StatusBar />` component and imperative setters.

Modelled on [`expo-status-bar`](https://docs.expo.dev/versions/latest/sdk/status-bar/), with the same component props and setter names, plus Promise-based errors.

## Platforms

| Platform | Minimum | Built on |
| --- | --- | --- |
| iOS | 16.0 | View-controller-based status bar appearance (`preferredStatusBarStyle`, `prefersStatusBarHidden`) |
| Android | 8.0 (API 26) | `WindowInsetsControllerCompat` on the Activity's window and on every sheet's dialog window |

Requires NitroUI 0.3 (`nitro-ui-renderer` >= 0.3.0), `nitro-core` 1.0 alpha and React 19.

## Install

```sh
bun add nitro-ui-status-bar
# or
npm install nitro-ui-status-bar
```

Then link the native module and rebuild the app:

```sh
bun run nitro-ui prepare
bun run nitro-ui ios      # or: bun run nitro-ui android
```

## Native setup

### iOS

The status bar must be view-controller based. That is UIKit's default, and the only mode the iOS 27 SDK keeps, so most apps need nothing. If your `Info.plist` sets `UIViewControllerBasedStatusBarAppearance`, it must be `true`:

```xml
<key>UIViewControllerBasedStatusBarAppearance</key>
<true/>
```

With `false`, UIKit asks the app-level `UIApplication.statusBarStyle` instead and this package has no effect.

No entitlements, permissions, or app/scene delegate changes are needed.

### Android

Nothing to add: no permissions, manifest entries or activity initializer. The Kotlin uses NitroUI's `AndroidHost` and AndroidX (`core`, `fragment`), which NitroUI already ships.

NitroUI's activity calls `enableEdgeToEdge()`, so the status bar is always transparent over your content; the style only picks the icons' color. When a dark mode change or a rotation recreates the Activity, the package applies its appearance again as soon as NitroUI attaches the new one.

## Usage

Put a `<StatusBar />` in a screen. While it's mounted the status bar follows its props:

```tsx
import { StatusBar } from 'nitro-ui-status-bar'

function PhotoViewer({ fullScreen }: { fullScreen: boolean }) {
  return (
    <View layout={{ flex: 1 }} style={{ background: 'black' }}>
      <StatusBar style="light" hidden={fullScreen} hideTransitionAnimation="fade" />
      {/* … */}
    </View>
  )
}
```

Several can be mounted at once. For each prop (`style`, `hidden`, the transition), the most recently mounted `<StatusBar />` that sets it wins, so a pushed screen's component wins and the screen below gets its own back when it unmounts. With none mounted, the platform's default applies: shown, following the color scheme.

For the rare imperative case:

```ts
import { setStatusBarHidden, setStatusBarStyle, StatusBarError } from 'nitro-ui-status-bar'

await setStatusBarStyle('dark', true) // fades on iOS
await setStatusBarHidden(true, 'slide')
```

The setters apply at once and stay over the mounted components until the next change of any component (a mount, an unmount, or a prop change); from then on they sit under the components, as React Native's static `StatusBar` methods do. `resetStatusBar()` drops what the setters asked for.

## API

### `<StatusBar />`

```ts
function StatusBar(props: StatusBarProps): null
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `style` | `StatusBarStyle` | `'auto'` | The content's color. |
| `hidden` | `boolean` | `false` | Hides the status bar. |
| `animated` | `boolean` | `false` | A style change fades (iOS). Shorthand for `hideTransitionAnimation: 'fade'` when that isn't set. |
| `hideTransitionAnimation` | `StatusBarAnimation` | `'fade'` if `animated`, else `'none'` | iOS: how the bar shows and hides. |
| `onError` | `(error: StatusBarError) => void` | logs with `console.warn` | Native failed to apply the change. |

Unset props defer to earlier components and the setters. The component renders nothing.

### `setStatusBarStyle(style, animated?)`

```ts
function setStatusBarStyle(style: StatusBarStyle, animated?: boolean): Promise<void>
```

Sets the style now. With `animated` (default `false`), the change fades on iOS. Rejects with a `StatusBarError`; a rejected call changes nothing.

### `setStatusBarHidden(hidden, animation?)`

```ts
function setStatusBarHidden(hidden: boolean, animation?: StatusBarAnimation): Promise<void>
```

Hides or shows the status bar now, with `animation` on iOS (default `'none'`). Rejects with a `StatusBarError`; a rejected call changes nothing.

### `resetStatusBar(animation?)`

```ts
function resetStatusBar(animation?: StatusBarAnimation): Promise<void>
```

Forgets what the setters asked for and gives the status bar back to the mounted components, or with none mounted to the platform's default. Not in `expo-status-bar`.

### `getStatusBarAppearance()`

```ts
function getStatusBarAppearance(): StatusBarAppearance | null
```

What the native status bar was last given (`auto` and `inverted` already resolved), or `null` while it follows the platform's default. It's the merge of every request, not read back from the platform. Not in `expo-status-bar`.

### `resolveStatusBarStyle(style, colorScheme)`

```ts
function resolveStatusBarStyle(style: StatusBarStyle, colorScheme: 'light' | 'dark'): StatusBarContent
```

The content color a style means in a color scheme: `auto` is `dark` in light mode and `light` in dark mode, `inverted` the opposite.

### Types

```ts
/** auto follows the color scheme, live; inverted is its opposite; light/dark are the content's color. */
type StatusBarStyle = 'auto' | 'inverted' | 'light' | 'dark'

/** iOS only; Android always uses its own transition. iPhones with a Dynamic Island draw slide as a fade. */
type StatusBarAnimation = 'none' | 'fade' | 'slide'

/** light: light content for a dark background; dark: dark content for a light one. */
type StatusBarContent = 'light' | 'dark'

interface StatusBarAppearance {
  content: StatusBarContent
  hidden: boolean
}

interface StatusBarProps {
  style?: StatusBarStyle
  hidden?: boolean
  animated?: boolean
  hideTransitionAnimation?: StatusBarAnimation
  onError?: (error: StatusBarError) => void
}

type StatusBarErrorCode = 'UNKNOWN'

class StatusBarError extends Error {
  readonly code: StatusBarErrorCode
}
```

## Platform differences and limitations

- **Transitions are iOS only.** `hideTransitionAnimation`, `animated` and the setters' animation arguments only change iOS. Android picks its own show/hide transition and changes the icon color at once.
- **Hiding on Android** uses the immersive behavior: a swipe from the top edge shows the bar for a moment, as in full-screen apps. Hiding changes the window insets, which NitroUI's safe area follows.
- **Sheets on Android** are dialogs with their own window. The appearance is applied to every open sheet's window and to each new one as it starts.
- **`auto` and `inverted` follow the color scheme live.** The package listens to NitroUI's `Appearance` while the merged style depends on it.
- **No background color, translucency or network activity indicator.** `expo-status-bar`'s `backgroundColor`, `translucent` and `networkActivityIndicatorVisible` (all deprecated or no-ops on current platforms) aren't supported: NitroUI is edge-to-edge on Android, and iOS has no network indicator since iOS 13.
- **One appearance per app.** NitroUI apps own one window, so the status bar is app-wide. On iPad with several scenes, every scene gets the same appearance.
- **How it works on iOS.** UIKit asks the window's root view controller (or a full-screen presented one) for the style, and NitroUI's controllers can't be subclassed, so the package swizzles `preferredStatusBarStyle`, `preferredStatusBarUpdateAnimation` and `prefersStatusBarHidden` on the controller classes in the hierarchy while an appearance is set, falling back to the original getters when it isn't. Your own controllers' overrides still win while no appearance is set.
- **JS reloads.** A reload starts with the platform's status bar again: the first request of the new session resets what the previous one left.
- Not yet tested on physical devices; built and checked on simulator SDKs only.

## Expo equivalent

[`expo-status-bar`](https://docs.expo.dev/versions/latest/sdk/status-bar/). The component and `setStatusBarStyle` / `setStatusBarHidden` keep Expo's names and arguments; the setters return Promises here and reject with a `StatusBarError`. `resetStatusBar`, `getStatusBarAppearance` and `resolveStatusBarStyle` are additions; `setStatusBarBackgroundColor`, `setStatusBarTranslucent` and `setStatusBarNetworkActivityIndicatorVisible` are left out.

## Example

[`example/`](./example) is a NitroUI app with one screen that uses the whole API.

## License

MIT © 2026 Jon Stuebe
