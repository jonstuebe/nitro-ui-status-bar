// One screen that exercises all of nitro-ui-status-bar: this screen's
// `<StatusBar />` built from its state (style, hidden, transition), a second
// component mounted after it that wins for the style while it's mounted, the
// imperative setters and reset, and the appearance native was last given.
import { type ReactNode, useMemo, useRef, useState } from 'react'
import {
  getStatusBarAppearance,
  resetStatusBar,
  resolveStatusBarStyle,
  setStatusBarHidden,
  setStatusBarStyle,
  StatusBar,
  type StatusBarAnimation,
  type StatusBarAppearance,
  StatusBarError,
  type StatusBarStyle
} from 'nitro-ui-status-bar'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'

const styles: StatusBarStyle[] = ['auto', 'inverted', 'light', 'dark']
const animations: StatusBarAnimation[] = ['none', 'fade', 'slide']

const title = (word: string) => word[0]!.toUpperCase() + word.slice(1)

const describeError = (error: unknown): string =>
  error instanceof StatusBarError ? `${error.code}: ${error.message}` : `Unexpected: ${String(error)}`

const describeAppearance = (appearance: StatusBarAppearance | null): string =>
  appearance === null
    ? 'the platform default'
    : `${appearance.content} content, ${appearance.hidden ? 'hidden' : 'shown'}`

// UI pieces

function Button({ label, onPress, selected = false }: { label: string; onPress: () => void; selected?: boolean }) {
  const onPressRef = useRef(onPress)
  onPressRef.current = onPress
  const gestures = useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = () => onPressRef.current()
    return [gesture]
  }, [])
  return (
    <View
      layout={{ flex: 1, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)' }}
      gestureRecognizers={gestures}
    >
      <Text fontSize={16} color="#0a84ff">
        {selected ? `✓ ${label}` : label}
      </Text>
    </View>
  )
}

function Row({ children }: { children: ReactNode }) {
  return <View layout={{ flexDirection: 'row', gap: 8 }}>{children}</View>
}

function Section({ title }: { title: string }) {
  return (
    <Text fontSize={13} color={0x8e8e93ff} layout={{ marginTop: 12 }}>
      {title}
    </Text>
  )
}

function Line({ text }: { text: string }) {
  const colorScheme = useColorScheme()
  return (
    <Text fontSize={15} color={colorScheme === 'dark' ? 'white' : 'black'}>
      {text}
    </Text>
  )
}

function StatusBarDemo() {
  const insets = useSafeAreaInsets()
  const colorScheme = useColorScheme()
  const [style, setStyle] = useState<StatusBarStyle>('auto')
  const [hidden, setHidden] = useState(false)
  const [animation, setAnimation] = useState<StatusBarAnimation>('fade')
  const [inner, setInner] = useState(false)
  const [outer, setOuter] = useState(true)
  const [invalid, setInvalid] = useState(false)
  const [result, setResult] = useState('No setter called yet.')
  const [appearance, setAppearance] = useState<StatusBarAppearance | null>(null)

  const run = (label: string, action: () => Promise<void>) => {
    action().then(
      () => {
        setResult(`${label}: done.`)
        setAppearance(getStatusBarAppearance())
      },
      (error) => setResult(`${label} failed: ${describeError(error)}`)
    )
  }

  const asked = !outer
    ? inner
      ? 'shown, light content from the inner component only'
      : 'nothing (no component mounted)'
    : hidden
    ? `hidden (${animation})`
    : `shown, ${resolveStatusBarStyle(inner ? 'light' : style, colorScheme)} content${inner ? ' from the inner component' : ''}`

  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: colorScheme === 'dark' ? 'black' : 'white' }}>
      <ScrollViewContent
        layout={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 20, gap: 10 }}
      >
        {/* This screen's request: being mounted is what applies it. */}
        {outer ? (
          <StatusBar
            style={style}
            hidden={hidden}
            hideTransitionAnimation={animation}
            onError={(error) => setResult(`<StatusBar /> failed: ${describeError(error)}`)}
          />
        ) : null}
        {/* Mounted later, so it wins for the prop it sets (style) while it's here. */}
        {inner ? <StatusBar style="light" animated /> : null}
        {/* Invalid input from untyped JS: native rejects it and onError reports it. */}
        {invalid ? (
          <StatusBar
            style={'sideways' as StatusBarStyle}
            onError={(error) => setResult(`Invalid <StatusBar /> onError: ${describeError(error)}`)}
          />
        ) : null}

        <Text fontSize={28} color={0x0a84ffff}>
          nitro-ui-status-bar
        </Text>
        <Line text="The status bar follows the <StatusBar /> components in the view; the setters apply at once until the next component change." />

        <Section title="STYLE" />
        <Row>
          {styles.map((s) => (
            <Button key={s} label={title(s)} selected={style === s} onPress={() => setStyle(s)} />
          ))}
        </Row>

        <Section title="SHOW/HIDE TRANSITION (iOS; Android uses its own)" />
        <Row>
          {animations.map((a) => (
            <Button key={a} label={title(a)} selected={animation === a} onPress={() => setAnimation(a)} />
          ))}
        </Row>

        <Section title="VISIBILITY" />
        <Row>
          <Button label={hidden ? 'Show' : 'Hide'} onPress={() => setHidden((h) => !h)} />
        </Row>

        <Section title="A SECOND COMPONENT, MOUNTED AFTER THIS SCREEN'S" />
        <Row>
          <Button label={inner ? 'Unmount inner (light)' : 'Mount inner (light)'} onPress={() => setInner((i) => !i)} />
        </Row>

        <Section title="THIS SCREEN'S COMPONENT" />
        <Row>
          <Button label={outer ? 'Unmount screen component' : 'Mount screen component'} onPress={() => setOuter((o) => !o)} />
        </Row>

        <Section title="SETTERS: APPLY NOW, UNTIL THE NEXT COMPONENT CHANGE" />
        <Row>
          <Button label="Dark now" onPress={() => run("setStatusBarStyle('dark', true)", () => setStatusBarStyle('dark', true))} />
          <Button label="Light now" onPress={() => run("setStatusBarStyle('light')", () => setStatusBarStyle('light'))} />
        </Row>
        <Row>
          <Button
            label="Hide now"
            onPress={() => run(`setStatusBarHidden(true, '${animation}')`, () => setStatusBarHidden(true, animation))}
          />
          <Button
            label="Show now"
            onPress={() => run(`setStatusBarHidden(false, '${animation}')`, () => setStatusBarHidden(false, animation))}
          />
        </Row>
        <Row>
          <Button label="Reset setters" onPress={() => run(`resetStatusBar('${animation}')`, () => resetStatusBar(animation))} />
          <Button label="Read appearance" onPress={() => setAppearance(getStatusBarAppearance())} />
        </Row>

        <Section title="INVALID INPUT (UNTYPED JS)" />
        <Row>
          <Button
            label="Bad style"
            onPress={() => run("setStatusBarStyle('sideways')", () => setStatusBarStyle('sideways' as StatusBarStyle))}
          />
          <Button
            label="Bad animation"
            onPress={() =>
              run("setStatusBarHidden(true, 'spin')", () => setStatusBarHidden(true, 'spin' as StatusBarAnimation))
            }
          />
        </Row>
        <Row>
          <Button
            label={invalid ? 'Unmount invalid component' : 'Mount invalid component'}
            onPress={() => setInvalid((i) => !i)}
          />
        </Row>

        <Section title="STATE" />
        <Line text={`Components ask for: ${asked}.`} />
        <Line text={`Native was last given: ${describeAppearance(appearance)}.`} />
        <Line text={`Color scheme: ${colorScheme}.`} />
        <Line text={result} />

        <Section title="resolveStatusBarStyle(style, scheme)" />
        {styles.map((s) => (
          <Line
            key={s}
            text={`${s}: light→${resolveStatusBarStyle(s, 'light')}, dark→${resolveStatusBarStyle(s, 'dark')}`}
          />
        ))}
      </ScrollViewContent>
    </ScrollView>
  )
}

export function App() {
  return <StatusBarDemo />
}
