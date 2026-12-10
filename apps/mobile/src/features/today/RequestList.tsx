import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { slotPhrase } from '../../i18n/format';
import { useApp } from '../../state/store';
import type { BookingRequest } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../../ui/Button';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Inset, SectionHeader } from '../../ui/Screen';
import { Text } from '../../ui/Text';

/** Requests from the public booking page: confirm a held time, or answer in the conversation. */
export function RequestList({ requests }: { requests: BookingRequest[] }) {
  const { t: tr } = useTranslation();
  return (
    <Inset style={{ gap: 14 }}>
      <SectionHeader title={tr('booking.requestsTitle')} />
      <GroutList>
        {requests.map((r) => (
          <RequestRow key={r.id} r={r} />
        ))}
      </GroutList>
    </Inset>
  );
}

function RequestRow({ r }: { r: BookingRequest }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const confirm = useApp((s) => s.confirmRequest);
  const release = useApp((s) => s.releaseRequest);
  const openSheet = useUi((s) => s.openSheet);
  const toast = useUi((s) => s.showToast);
  const when = r.date && r.start !== undefined ? slotPhrase(r.date, r.start) : null;
  const line = when ? tr('booking.summary', { service: r.serviceName, when }) : tr('booking.requestQuote', { text: r.description ?? '' });
  const open = (focusComposer: boolean) => openSheet({ type: 'conversation', id: r.conversationId, focusComposer });
  return (
    <View style={styles.row}>
      <Press accessibilityRole="button" accessibilityHint={tr('booking.reply')} onPress={() => open(false)} style={styles.head}>
        <View style={[styles.mark, { backgroundColor: t.chalkSoft }]}>
          <Icon name="web_form" size={18} color={t.chalk} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="strong">{r.clientName}</Text>
          <Text variant="small" tone="muted" numberOfLines={2}>
            {line}
          </Text>
        </View>
      </Press>
      <View style={styles.actions}>
        {when ? (
          <>
            <Button
              kind="primary"
              label={tr('booking.confirm')}
              style={{ flex: 1 }}
              onPress={() => {
                confirm(r.id);
                toast(tr('booking.confirmed', { when }), true);
              }}
            />
            <Button
              label={tr('booking.release')}
              style={{ flex: 1 }}
              onPress={() => {
                release(r.id);
                toast(tr('booking.released'), true);
                open(true);
              }}
            />
          </>
        ) : (
          <Button kind="primary" label={tr('booking.reply')} style={{ flex: 1 }} onPress={() => open(true)} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, paddingHorizontal: 14, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  mark: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8 },
});
