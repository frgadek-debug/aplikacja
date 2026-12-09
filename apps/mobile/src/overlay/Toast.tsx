import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useApp } from '../state/store';
import { useUi } from '../state/ui';
import { useIsDark, useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { Press } from '../ui/Pressable';
import { COLUMN } from '../ui/Screen';
import { Text } from '../ui/Text';

/**
 * Confirmation after an action. Sends can be undone for a few seconds (doc 5.3.9): the real
 * backend holds outgoing messages for this window before handing them to the channel.
 */
export function Toast({ bottom }: { bottom: number }) {
  const t = useTheme();
  const dark = useIsDark();
  const { t: tr } = useTranslation();
  const toast = useUi((s) => s.toast);
  const hide = useUi((s) => s.hideToast);
  const show = useUi((s) => s.showToast);
  const undo = useApp((s) => s.undo);
  const clearUndo = useApp((s) => s.clearUndo);
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!toast) return;
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
    const timer = setTimeout(
      () => {
        hide();
        if (toast.undoable) clearUndo();
      },
      toast.undoable ? 7000 : 3400,
    );
    return () => clearTimeout(timer);
  }, [toast, anim, hide, clearUndo]);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        role="status"
        style={[
          styles.toast,
          { backgroundColor: t.ink, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
        ]}
      >
        <Text style={{ flex: 1, color: t.ground, fontSize: 15, lineHeight: 20 }}>{toast.message}</Text>
        {toast.undoable && (
          <Press
            accessibilityRole="button"
            onPress={() => {
              if (undo()) show(tr('toast.undone'));
              else hide();
            }}
            style={styles.undo}
          >
            <Text style={{ color: dark ? '#1E3FC0' : '#A9BBFF', fontFamily: fonts.bold }}>{tr('toast.undo')}</Text>
          </Press>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  toast: {
    width: '100%',
    maxWidth: COLUMN,
    minHeight: 54,
    borderRadius: 14,
    paddingVertical: 6,
    paddingRight: 6,
    paddingLeft: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  undo: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
});
