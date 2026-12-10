import { formatTime } from '@terminai/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useCaseSlots, useConversation } from '../../state/hooks';
import { useApp } from '../../state/store';
import type { PendingCase } from '../../state/types';
import { useUi } from '../../state/ui';
import { relativeDay, stampShort } from '../../i18n/format';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { Avatar } from '../../ui/Avatar';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';

export function CaseCard({ c, width }: { c: PendingCase; width: number }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const v = useConversation(c.conversationId);
  const today = useApp((s) => s.clock.date);
  const slots = useCaseSlots(c);
  const open = useUi((s) => s.openSheet);
  if (!v) return null;
  const slot = slots[c.selected] ?? slots[0];
  const complaint = c.intent === 'complaint';
  const last = v.messages[v.messages.length - 1]!;

  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={tr('today.openCaseA11y', { name: v.clientName, intent: tr(`intents.${c.intent}`) })}
      onPress={() => open({ type: 'case', id: c.id })}
      style={[styles.card, { width, backgroundColor: t.tile, borderColor: t.grout }]}
    >
      <View style={styles.who}>
        <Avatar initials={v.initials} channel={v.channel} />
        <View style={{ flex: 1 }}>
          <Text variant="strong">{v.clientName}</Text>
          <Text variant="small" tone="muted">
            {[tr(`channels.${v.channel}`), v.clientNote.toLowerCase()].filter(Boolean).join(', ')}
          </Text>
        </View>
        <Text variant="small" tone="muted" tabular style={{ paddingTop: 2 }}>
          {stampShort(last.at, today)}
        </Text>
      </View>

      <View style={{ gap: 4 }}>
        <Text variant="label" tone={complaint ? 'chalk' : 'cobalt'}>
          {tr(`intents.${c.intent}`)}
        </Text>
        <Text variant="bodyLg">{c.summary}</Text>
      </View>

      {slot && (
        <View style={[styles.prop, { backgroundColor: t.tile2 }]}>
          <Icon name={c.proposal.kind === 'reschedule' ? 'clock' : 'visit'} size={20} color={t.cobalt} />
          <Text variant="body" style={{ fontSize: 15 }}>
            {tr(`today.proposal.${c.proposal.kind}`)}:{' '}
            <Text variant="strong" style={{ fontSize: 15 }}>
              {relativeDay(slot.date, today)}, {formatTime(slot.start)}
            </Text>
          </Text>
        </View>
      )}

      <View style={[styles.cta, { backgroundColor: t.cobalt }]}>
        <Text variant="strong" tone="onCobalt">
          {tr('today.openCase')}
        </Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, borderWidth: 1, padding: 16, paddingBottom: 14, gap: 14 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prop: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 12 },
  cta: { minHeight: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: 'auto' },
});
