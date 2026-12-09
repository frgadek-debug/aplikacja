import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { stampShort } from '../../i18n/format';
import { useApp } from '../../state/store';
import type { Conversation, ConversationStatus } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { GUTTER, radius } from '../../theme/tokens';
import { Avatar } from '../../ui/Avatar';
import { Chip } from '../../ui/Controls';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Header, Inset, Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';

type Filter = 'all' | 'needs_owner' | 'ai_replied' | 'skipped';
const GROUPS: ConversationStatus[] = ['needs_owner', 'owner_replied', 'ai_replied', 'skipped'];

export function InboxScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const conversations = useApp((s) => s.conversations);
  const [filter, setFilter] = useState<Filter>('all');
  const count = (k: ConversationStatus) => conversations.filter((c) => c.status === k).length;
  const filters: [Filter, number][] = [
    ['all', conversations.length],
    ['needs_owner', count('needs_owner')],
    ['ai_replied', count('ai_replied')],
    ['skipped', count('skipped')],
  ];
  const groups = GROUPS.filter((g) => filter === 'all' || filter === g)
    .map((g) => [g, conversations.filter((c) => c.status === g)] as const)
    .filter(([, list]) => list.length);

  return (
    <Screen>
      <Header title={tr('inbox.title')} sub={tr('inbox.subtitle')} />
      {conversations.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={tr('inbox.filter')}
          contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 8 }}
          style={{ marginTop: -8 }}
        >
          {filters.map(([k, n]) => (
            <Chip key={k} label={tr(`inbox.filters.${k}`)} count={n} selected={filter === k} onPress={() => setFilter(k)} />
          ))}
        </ScrollView>
      )}
      {groups.length ? (
        groups.map(([g, list]) => (
          <Inset key={g} style={{ gap: 8 }}>
            <View style={styles.groupHead}>
              {g === 'needs_owner' && <View style={[styles.dot, { backgroundColor: t.chalk }]} />}
              <Text variant="label" tone="muted" style={{ fontSize: 15 }} accessibilityRole="header">
                {tr(`inbox.groups.${g}`)}
              </Text>
            </View>
            <GroutList>
              {list.map((c) => (
                <InboxRow key={c.id} c={c} />
              ))}
            </GroutList>
          </Inset>
        ))
      ) : (
        <Inset>
          <View style={[styles.empty, { backgroundColor: t.tile, borderColor: t.grout }]}>
            <Text tone="muted">{tr(conversations.length ? 'inbox.empty' : 'inbox.emptyNew')}</Text>
          </View>
        </Inset>
      )}
    </Screen>
  );
}

function InboxRow({ c }: { c: Conversation }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const today = useApp((s) => s.clock.date);
  const open = useUi((s) => s.openSheet);
  const last = c.messages[c.messages.length - 1]!;
  const prefix = last.author === 'client' ? '' : last.author === 'ai' ? tr('inbox.prefixAi') : tr('inbox.prefixYou');
  const waiting = c.status === 'needs_owner';
  const statusText = waiting ? tr(`intents.${c.intent}`) : c.status === 'owner_replied' ? tr('inbox.youReplied') : c.aiDid;
  const statusColor = waiting ? t.chalk : c.status === 'skipped' ? t.muted : t.cobalt;

  return (
    <Press accessibilityRole="button" onPress={() => open({ type: 'conversation', id: c.id })} style={styles.row}>
      <Avatar initials={c.initials} channel={c.channel} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.line1}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <Text variant="strong" numberOfLines={1} style={{ flexShrink: 1 }}>
              {c.clientName}
            </Text>
            {waiting && <View style={[styles.dot, { backgroundColor: t.chalk }]} accessibilityLabel={tr('inbox.groups.needs_owner')} />}
          </View>
          <Text variant="caption" tone="muted" tabular style={{ fontSize: 13.5 }}>
            {stampShort(last.at, today)}
          </Text>
        </View>
        <Text variant="small" tone="muted" numberOfLines={2} style={{ fontSize: 14.5 }}>
          {prefix}
          {last.text.split('\n')[0]}
        </Text>
        <View style={styles.status}>
          {(c.status === 'ai_replied' || c.status === 'owner_replied') && <Icon name="check" size={15} color={statusColor} strokeWidth={2.6} />}
          {c.status === 'skipped' && <Icon name="skip" size={15} color={statusColor} strokeWidth={2.2} />}
          <Text variant="label" style={{ fontSize: 13.5, color: statusColor, flexShrink: 1 }}>
            {statusText}
          </Text>
        </View>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 13, paddingHorizontal: 14, alignItems: 'flex-start' },
  line1: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4 },
  empty: { padding: 18, borderRadius: radius.lg, borderWidth: 1 },
});
