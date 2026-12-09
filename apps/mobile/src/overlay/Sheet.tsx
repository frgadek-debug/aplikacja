import { useEffect, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';
import { COLUMN } from '../ui/Screen';

/**
 * Bottom sheet over the current screen. Closes on scrim tap, Android back and Escape (web).
 * The slide-up answers the owner's tap; nothing else in the app animates on its own.
 */
export function Sheet({
  onClose,
  header,
  footer,
  children,
  labelledBy,
  animate = true,
}: {
  onClose: () => void;
  header: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  labelledBy?: string;
  animate?: boolean;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(animate ? 0 : 1));

  useEffect(() => {
    if (!animate) return;
    Animated.timing(progress, { toValue: 1, duration: 320, easing: Easing.bezier(0.2, 0.85, 0.25, 1), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [animate, progress]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [800, 0] });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim, opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityElementsHidden importantForAccessibility="no" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={styles.kav} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          aria-modal
          role="dialog"
          aria-labelledby={labelledBy}
          style={[
            styles.sheet,
            { backgroundColor: t.ground, marginTop: insets.top + 12, transform: [{ translateY }] },
          ]}
        >
          <View style={[styles.grab, { backgroundColor: t.grout }]} />
          {header}
          {children}
          {footer ? (
            <View style={[styles.footer, { backgroundColor: t.ground, borderTopColor: t.grout, paddingBottom: insets.bottom + 16 }]}>{footer}</View>
          ) : (
            <View style={{ height: insets.bottom }} />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  kav: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    flex: 1,
    width: '100%',
    maxWidth: COLUMN + 40,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -8 },
    elevation: 24,
  },
  grab: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 8 },
  footer: { paddingTop: 12, paddingHorizontal: 18, gap: 8, borderTopWidth: 1 },
});
