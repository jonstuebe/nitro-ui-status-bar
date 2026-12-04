# Changelog

## 0.1.0 — initial release

- `<StatusBar style hidden animated hideTransitionAnimation onError />`: a React component that sets the status bar while it's mounted. Several can be mounted; for each prop the most recently mounted one that sets it wins.
- `setStatusBarStyle(style, animated?)` and `setStatusBarHidden(hidden, animation?)`: imperative setters, as in `expo-status-bar`, returning Promises.
- `resetStatusBar(animation?)`: drops what the setters asked for.
- `getStatusBarAppearance()`: what native was last given. `resolveStatusBarStyle(style, colorScheme)`: what `auto` and `inverted` mean in a color scheme.
- Styles `auto` (follows the color scheme, live), `inverted`, `light` and `dark`; transitions `none`, `fade` and `slide` (iOS).
- Typed failures: every rejection is a `StatusBarError` with a `code`.
- iOS 16+ (view-controller-based appearance; works with the iOS 27 SDK) and Android 8.0 / API 26+ (`WindowInsetsControllerCompat`, sheets' dialog windows included).
