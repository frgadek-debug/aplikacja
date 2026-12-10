import { formatTime } from '@terminai/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { relativeDay } from '../../i18n/format';
import { useApp } from '../../state/store';
import type { CalendarEvent } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../../ui/Button';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Inset, SectionHeader } from '../../ui/Screen';
import { Text } from '../../ui/Text';

/** Clients who got a reminder and have not confirmed (doc 5.8): remind once more, or mark it confirmed after a call. */
export function UnconfirmedList({ events }: { events: CalendarEvent[] }) {
  const { t: tr } = useTranslation();
  return (
    <Inset style={{ gap: 14 }}>
      <SectionHeader title={tr('reminders.unconfirmedTitle')} />
      <GroutList>
        {events.map((e) => (
          <Row key={e.id} e={e} />
        ))}
      </GroutList>
    </Inset>
  );
}

function Row({ e }: { e: CalendarEvent }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const clock = useApp((s) => s.clock);
  const remindAgain = useApp((s) => s.remindAgain);
  const markConfirmed = useApp((s) => s.markConfirmed);
  const openSheet = useUi((s) => s.openSheet);
  const toast = useUi((s) => s.showToast);
  const name = e.client?.name ?? e.title;
  const conversationId = e.client?.conversationId;
  const head = (
    <>
      <View style={[styles.mark, { backgroundColor: t.chalkSoft }]}>
        <Icon name="clock" size={18} color={t.chalk} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="strong">{name}</Text>
        <Text variant="small" tone="muted">
          {`${e.title}, ${relativeDay(e.date, clock.date)} ${formatTime(e.start)}`}
        </Text>
      </View>
    </>
  );
  return (
    <View style={styles.row}>
      {conversationId ? (
        <Press accessibilityRole="button" onPress={() => openSheet({ type: 'conversation', id: conversationId })} style={styles.head}>
          {head}
        </Press>
      ) : (
        <View style={styles.head}>{head}</View>
      )}
      <View style={styles.actions}>
        {e.reminder === 'sent' ? (
          <Button
            kind="primary"
            icon="send"
            label={tr('reminders.remindAgain')}
            style={{ flex: 1 }}
            onPress={() => {
              remindAgain(e.id);
              toast(tr('reminders.resentToast', { name }), true);
            }}
          />
        ) : (
          <View style={[styles.done, { borderColor: t.grout }]}>
            <Icon name="check" size={16} color={t.muted} strokeWidth={2.4} />
            <Text variant="label" tone="muted">
              {tr('reminders.remindedAgain')}
            </Text>
          </View>
        )}
        <Button
          label={tr('reminders.markConfirmed')}
          accessibilityHint={tr('reminders.markConfirmedA11y', { name })}
          style={{ flex: 1 }}
          onPress={() => {
            markConfirmed(e.id);
            toast(tr('reminders.confirmedToast', { name }), true);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, paddingHorizontal: 14, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  mark: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8 },
  done: { flex: 1, minHeight: 50, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
