import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { jobs } from '../../data/demo';
import { capitalize, longDay } from '../../i18n/format';
import { useApp } from '../../state/store';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { LinkButton } from '../../ui/LinkButton';
import { Press } from '../../ui/Pressable';
import { COLUMN, Header, Inset, Screen, SectionHeader } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { Timeline } from '../calendar/Timeline';
import { CaseDeck } from './CaseDeck';
import { JobProgress } from './JobProgress';
import { formatTime } from '@terminai/core';

export function TodayScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const clock = useApp((s) => s.clock);
  const cases = useApp((s) => s.cases);
  const events = useApp((s) => s.events);
  const conversations = useApp((s) => s.conversations);
  const openSheet = useUi((s) => s.openSheet);

  const handled = conversations.filter((c) => c.aiDid);
  const replied = handled.filter((c) => c.status === 'ai_replied').length;
  const skipped = handled.length - replied;
  const n = cases.length;
  const nextToday = events.filter((e) => e.date === clock.date && e.start > clock.minutes).sort((a, b) => a.start - b.start)[0];
  const job = jobs.find((j) => j.days.includes(clock.date));

  return (
    <Screen>
      <Header
        kicker={capitalize(longDay(clock.date))}
        title={n ? tr('today.waiting', { count: n }) : tr('today.allDone')}
        sub={tr('today.overnight', { total: conversations.length, replied, skipped })}
      />

      {n ? (
        <CaseDeck cases={cases} width={Math.min(width, COLUMN)} />
      ) : (
        <Inset>
          <View style={[styles.clear, { backgroundColor: t.tile, borderColor: t.grout }]}>
            <Icon name="check" size={28} color={t.cobalt} strokeWidth={2.2} />
            <Text variant="body" style={{ flex: 1 }}>
              {nextToday ? tr('today.clear', { time: formatTime(nextToday.start) }) : tr('today.clearNoTime')}
            </Text>
          </View>
        </Inset>
      )}

      <Inset style={{ gap: 14 }}>
        <SectionHeader title={tr('today.plan')} action={<LinkButton label={tr('today.wholeWeek')} onPress={() => router.navigate('/calendar')} />} />
        {job && <JobProgress job={job} today={clock.date} />}
        <Timeline date={clock.date} events={events} now={clock.minutes} />
      </Inset>

      <Inset style={{ gap: 14 }}>
        <SectionHeader title={tr('today.doneByAi')} action={<LinkButton label={tr('today.openInbox')} onPress={() => router.navigate('/inbox')} />} />
        <GroutList>
          {handled.map((c) => (
            <Press key={c.id} accessibilityRole="button" onPress={() => openSheet({ type: 'conversation', id: c.id })} style={styles.row}>
              <View style={[styles.mark, { backgroundColor: c.status === 'skipped' ? t.tile2 : t.cobaltSoft }]}>
                <Icon name={c.status === 'skipped' ? 'skip' : 'check'} size={16} color={c.status === 'skipped' ? t.muted : t.cobalt} strokeWidth={2.4} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="strong">{c.clientName}</Text>
                <Text variant="small" tone="muted">
                  {c.aiDid}
                </Text>
              </View>
            </Press>
          ))}
        </GroutList>
      </Inset>

      <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
        {tr('today.demo')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  clear: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, borderRadius: radius.xl, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 58 },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
