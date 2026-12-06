import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { SPRING_PANEL } from '@/constants/motion';
import { haptics } from '@/lib/haptics';

/*
 * Hook's toast: small dark pills that stack like notifications.
 *  - New toasts drop in from the top; older ones wait behind the newest, peeking out.
 *  - Tap the stack to spread it into a list, tap again to fold it.
 *  - Swipe a toast up or sideways to dismiss it. Pulling down resists.
 *  - Timers hold while a finger is down or the stack is spread out.
 *  - Loading toasts stay until updated; toast.promise() turns one into success or error.
 */

// ─── Public API ──────────────────────────────────────────────────────────────

export type ToastVariant = 'info' | 'success' | 'error' | 'loading';

export interface ToastConfig {
  message: string;
  subtitle?: string;
  variant?: ToastVariant;
  /** Milliseconds on screen. 0 keeps it up. Loading toasts stay up until updated. */
  duration?: number;
  /** A small secondary action shown inside the pill, e.g. Undo or View. */
  action?: { label: string; onPress: () => void };
  /** Pass the id of a toast on screen to replace it in place. */
  id?: string | number;
  /** Set false to stop a swipe from dismissing it. */
  dismissible?: boolean;
}

interface ToastEntry extends ToastConfig {
  id: string | number;
  variant: ToastVariant;
  /** Bumps on every change, so a status change restarts the timer. */
  revision: number;
  /** Asked to leave; the pill plays its exit and then removes itself. */
  leaving?: boolean;
}

type ToastId = string | number;

// ─── Store ───────────────────────────────────────────────────────────────────
// A tiny singleton so any file can call toast.show() without prop-drilling.

const MAX_KEPT = 5;
const MAX_VISIBLE = 3;
const listeners = new Set<() => void>();
let entries: ToastEntry[] = [];
let sequence = 0;

const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => entries;

function feel(variant: ToastVariant) {
  // Confirm outcomes by feel as well as by sight.
  if (variant === 'success') haptics.success();
  else if (variant === 'error') haptics.error();
}

function announce(entry: ToastEntry) {
  AccessibilityInfo.announceForAccessibility([entry.message, entry.subtitle].filter(Boolean).join('. '));
}

function show(config: ToastConfig): ToastId {
  const variant = config.variant ?? 'info';
  const id = config.id ?? ++sequence;
  const existing = entries.find((entry) => entry.id === id);
  const next: ToastEntry = { ...config, id, variant, revision: (existing?.revision ?? 0) + 1 };

  if (existing) {
    entries = entries.map((entry) => (entry.id === id ? next : entry));
  } else {
    entries = [next, ...entries];
    // Keep a short list: the oldest simply leave.
    entries = entries.map((entry, index) => (index >= MAX_KEPT ? { ...entry, leaving: true } : entry));
  }
  feel(variant);
  announce(next);
  emit();
  return id;
}

function update(id: ToastId, patch: Partial<Omit<ToastConfig, 'id'>>) {
  const current = entries.find((entry) => entry.id === id);
  if (!current) return;
  const variant = patch.variant ?? current.variant;
  const changedStatus = variant !== current.variant;
  const next: ToastEntry = { ...current, ...patch, variant, revision: current.revision + 1 };
  entries = entries.map((entry) => (entry.id === id ? next : entry));
  if (changedStatus) {
    feel(variant);
    announce(next);
  }
  emit();
}

function dismiss(id?: ToastId) {
  entries = entries.map((entry) => (id === undefined || entry.id === id ? { ...entry, leaving: true } : entry));
  emit();
}

function remove(id: ToastId) {
  entries = entries.filter((entry) => entry.id !== id);
  emit();
}

type PromiseText<T> = string | ((value: T) => string);

export const toast = {
  show,
  update,
  dismiss,
  info(message: string, subtitle?: string) {
    return show({ message, subtitle, variant: 'info' });
  },
  success(message: string, subtitle?: string) {
    return show({ message, subtitle, variant: 'success' });
  },
  error(message: string, subtitle?: string) {
    return show({ message, subtitle, variant: 'error' });
  },
  loading(message: string, subtitle?: string) {
    return show({ message, subtitle, variant: 'loading' });
  },
  /** One toast that turns from loading into success or error. Resolves with the task's own result. */
  async promise<T>(
    task: Promise<T>,
    text: { loading: string; success: PromiseText<T>; error: PromiseText<unknown> },
  ): Promise<T> {
    const id = show({ message: text.loading, variant: 'loading' });
    try {
      const value = await task;
      update(id, { message: typeof text.success === 'function' ? text.success(value) : text.success, variant: 'success' });
      return value;
    } catch (error) {
      update(id, { message: typeof text.error === 'function' ? text.error(error) : text.error, variant: 'error' });
      throw error;
    }
  },
};

// ─── Look ────────────────────────────────────────────────────────────────────

const STATUS: Record<Exclude<ToastVariant, 'loading'>, { icon: keyof typeof Ionicons.glyphMap; tint: string; ink: string }> = {
  info: { icon: 'information', tint: 'rgba(255,200,9,0.18)', ink: '#FFC809' },
  success: { icon: 'checkmark', tint: 'rgba(18,183,106,0.2)', ink: '#2FD68B' },
  error: { icon: 'alert', tint: 'rgba(239,68,68,0.22)', ink: '#FF6B6B' },
};

const PEEK = 8; // how far each older toast shows below the newest when folded
const GAP = 8; // space between toasts when spread out
const SIDE_MARGIN = 14;
const FLOW = 220; // ms for the stack to reflow

/** The status circle. It fades in whenever the status changes. */
function StatusIcon({ variant }: { variant: ToastVariant }) {
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
  }, [fade]);

  const tint = variant === 'loading' ? 'rgba(255,200,9,0.18)' : STATUS[variant].tint;
  return (
    <View style={[styles.circle, { backgroundColor: tint }]}>
      <Animated.View style={{ opacity: fade }}>
        {variant === 'loading' ? (
          <ActivityIndicator size="small" color="#FFC809" />
        ) : (
          <Ionicons name={STATUS[variant].icon} size={17} color={STATUS[variant].ink} />
        )}
      </Animated.View>
    </View>
  );
}

// ─── One toast ───────────────────────────────────────────────────────────────

interface PillProps {
  entry: ToastEntry;
  /** Position in the stack, 0 is the newest. -1 while leaving. */
  index: number;
  expanded: boolean;
  /** Where it sits: folded offset, or the spread-out offset. */
  offset: number;
  reduceMotion: boolean;
  onMeasure: (id: ToastId, height: number) => void;
  onToggle: () => void;
  onRemove: (id: ToastId) => void;
}

function ToastPill({ entry, index, expanded, offset, reduceMotion, onMeasure, onToggle, onRemove }: PillProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const behind = !expanded && index > 0;
  const visible = index >= 0 && index < MAX_VISIBLE;

  const targetY = offset;
  const targetScale = expanded ? 1 : Math.max(0.8, 1 - index * 0.05);
  const targetOpacity = visible || expanded ? 1 : 0;

  // New toasts start above their place, a little small and invisible, and settle into it.
  const y = useRef(new Animated.Value(reduceMotion ? targetY : targetY - 56)).current;
  const scale = useRef(new Animated.Value(reduceMotion ? targetScale : 0.9)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const content = useRef(new Animated.Value(1)).current;
  const dragX = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const [touching, setTouching] = useState(false);
  const leavingRef = useRef(false);
  const remaining = useRef(0);

  const duration = entry.variant === 'loading' ? 0 : (entry.duration ?? (entry.action ? 5200 : 3000));
  const dismissible = entry.dismissible !== false;

  // Move to its place whenever the stack changes.
  useEffect(() => {
    const config = { duration: FLOW, easing: Easing.out(Easing.cubic), useNativeDriver: true };
    Animated.parallel([
      Animated.timing(y, { toValue: targetY, ...config }),
      Animated.timing(scale, { toValue: targetScale, ...config }),
      Animated.timing(opacity, { toValue: targetOpacity, ...config }),
      // Toasts waiting behind the newest hide their words so only their edges show.
      Animated.timing(content, { toValue: behind ? 0 : 1, duration: 140, useNativeDriver: true }),
    ]).start();
  }, [y, scale, opacity, content, targetY, targetScale, targetOpacity, behind]);

  const finish = useCallback(
    (direction: 'up' | 'left' | 'right') => {
      if (leavingRef.current) return;
      leavingRef.current = true;
      const toX = direction === 'left' ? -width : direction === 'right' ? width : 0;
      const toY = direction === 'up' ? -(insets.top + 140) : 0;
      Animated.parallel([
        Animated.timing(dragX, { toValue: reduceMotion ? 0 : toX, duration: 190, useNativeDriver: true }),
        Animated.timing(dragY, { toValue: reduceMotion ? 0 : toY, duration: 190, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 170, useNativeDriver: true }),
      ]).start(() => onRemove(entry.id));
    },
    [dragX, dragY, entry.id, insets.top, onRemove, opacity, reduceMotion, width],
  );

  // The store asked it to leave (toast.dismiss, or too many on screen).
  useEffect(() => {
    if (entry.leaving) finish('up');
  }, [entry.leaving, finish]);

  // Timer. A change to the toast (new status, new text) starts it over; it holds while spread out or touched.
  useEffect(() => {
    remaining.current = duration;
  }, [entry.revision, duration]);
  const paused = expanded || touching;
  useEffect(() => {
    if (duration <= 0 || paused || entry.leaving) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => finish('up'), Math.max(remaining.current, 0));
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [duration, paused, entry.revision, entry.leaving, finish]);

  const settle = useCallback(() => {
    const spring = { damping: SPRING_PANEL.damping, stiffness: SPRING_PANEL.stiffness, mass: SPRING_PANEL.mass, useNativeDriver: true };
    Animated.parallel([
      Animated.spring(dragX, { toValue: 0, ...spring }),
      Animated.spring(dragY, { toValue: 0, ...spring }),
    ]).start();
    setTouching(false);
  }, [dragX, dragY]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => dismissible && (Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8),
        // The pill's own tap target would otherwise keep the touch, so a swipe has to be claimed first.
        onMoveShouldSetPanResponderCapture: (_, g) => dismissible && (Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8),
        onPanResponderGrant: () => setTouching(true),
        onPanResponderMove: (_, g) => {
          const horizontal = Math.abs(g.dx) >= Math.abs(g.dy);
          dragX.setValue(horizontal ? g.dx : g.dx * 0.2);
          // Up follows the finger; down resists.
          dragY.setValue(horizontal ? g.dy * 0.15 : g.dy < 0 ? g.dy : g.dy * 0.15);
        },
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 80 || g.vx > 0.9 || g.vx < -0.9) finish(g.dx < 0 ? 'left' : 'right');
          else if (g.dy < -40 || g.vy < -0.8) finish('up');
          else settle();
        },
        onPanResponderTerminate: settle,
      }),
    [dismissible, dragX, dragY, finish, settle],
  );

  return (
    <Animated.View
      {...pan.panHandlers}
      onLayout={(event) => onMeasure(entry.id, event.nativeEvent.layout.height)}
      pointerEvents={behind ? 'none' : 'auto'}
      accessible
      accessibilityRole={entry.variant === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion={entry.variant === 'error' ? 'assertive' : 'polite'}
      accessibilityHint={dismissible ? 'Swipe up or sideways to dismiss' : undefined}
      style={[
        styles.slot,
        {
          opacity,
          zIndex: 100 - Math.max(index, 0),
          transform: [{ translateX: dragX }, { translateY: Animated.add(y, dragY) }, { scale }],
        },
      ]}>
      <Pressable
        onPress={onToggle}
        disabled={behind}
        style={[styles.pill, { maxWidth: width - SIDE_MARGIN * 2 }]}>
        <StatusIcon key={entry.variant} variant={entry.variant} />
        <Animated.View style={[styles.text, { opacity: content }]}>
          <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">
            {entry.message}
          </Text>
          {entry.subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2} ellipsizeMode="tail">
              {entry.subtitle}
            </Text>
          ) : null}
        </Animated.View>
        {entry.action ? (
          <Animated.View style={{ opacity: content }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={entry.action.label}
              hitSlop={8}
              onPress={() => {
                entry.action?.onPress();
                finish('up');
              }}
              style={styles.action}>
              <Text style={styles.actionText}>{entry.action.label}</Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

// ─── Provider ────────────────────────────────────────────────────────────────
// Mount once at the root. Every toast renders here.

export function ToastProvider() {
  const insets = useSafeAreaInsets();
  const all = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [expandedRaw, setExpanded] = useState(false);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  // Those leaving no longer count towards the layout, so the rest close the gap at once.
  const live = all.filter((entry) => !entry.leaving);
  const expanded = expandedRaw && live.length > 1;

  const onMeasure = useCallback((id: ToastId, height: number) => {
    setHeights((current) => (current[String(id)] === height ? current : { ...current, [String(id)]: height }));
  }, []);
  const onToggle = useCallback(() => setExpanded((value) => !value), []);

  if (all.length === 0) return null;

  // Where each live toast sits: stacked closely when folded, one under another when spread out.
  const offsets: Record<string, number> = {};
  let running = 0;
  live.forEach((entry, index) => {
    offsets[String(entry.id)] = expanded ? running : index * PEEK;
    running += (heights[String(entry.id)] ?? 46) + GAP;
  });

  const layer = (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 8 }]}>
        {all.map((entry) => (
          <ToastPill
            key={entry.id}
            entry={entry}
            index={live.indexOf(entry)}
            expanded={expanded}
            offset={offsets[String(entry.id)] ?? 0}
            reduceMotion={reduceMotion}
            onMeasure={onMeasure}
            onToggle={onToggle}
            onRemove={remove}
          />
        ))}
      </View>
    </View>
  );

  // On iOS, draw above native modals and tab bars; touches outside a toast pass through.
  return Platform.OS === 'ios' ? <FullWindowOverlay>{layer}</FullWindowOverlay> : layer;
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  slot: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  pill: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingLeft: 7,
    paddingRight: 16,
    borderRadius: 23,
    backgroundColor: '#14141A',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#0B0B10',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 10,
  },
  circle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  text: { flexShrink: 1 },
  title: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: '#FFFFFF' },
  subtitle: { fontSize: 11, lineHeight: 15, color: 'rgba(255,255,255,0.62)' },
  action: { backgroundColor: '#232631', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  actionText: { fontSize: 12, fontWeight: '700', color: '#FFC809' },
});
