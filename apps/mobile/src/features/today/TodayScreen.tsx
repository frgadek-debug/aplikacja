import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { capitalize, longDay } from '../../i18n/format';
import { slugify } from '../../state/booking';
import { briefing, greeting } from '../../state/briefing';
import { affectedBy } from '../../state/dayOff';
import { unconfirmed } from '../../state/reminders';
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
import { RequestList } from './RequestList';
import { UnconfirmedList } from './UnconfirmedList';
import { formatTime } from '@terminai/core';

export function TodayScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const clock = useApp((s) => s.clock);
  const cases = useApp((s) => s.cases);
  const requests = useApp((s) => s.requests);
  const events = useApp((s) => s.events);
  const conversations = useApp((s) => s.conversations);
  const jobs = useApp((s) => s.jobs);
  const demo = useApp((s) => s.business.demo);
  const openSheet = useUi((s) => s.openSheet);
  // A business that has not received anything yet gets first steps instead of an overnight summary.
  const fresh = conversations.length === 0 && cases.length === 0;

  const business = useApp((s) => s.business);
  const handled = conversations.filter((c) => c.aiDid);
  const n = cases.length + requests.length;
  const risky = unconfirmed(events, clock);
  const canTakeDayOff = affectedBy(clock.date, events, clock).length > 0;
  const nextToday = events.filter((e) => e.date === clock.date && e.start > clock.minutes).sort((a, b) => a.start - b.start)[0];
  const job = jobs.find((j) => j.days.includes(clock.date));

  return (
    <Screen>
      <Header
        kicker={capitalize(longDay(clock.date))}
        title={fresh ? tr('today.newTitle') : greeting(business, clock)}
        sub={fresh ? tr('today.newSub') : briefing({ waiting: n, events, conversations, clock, demo })}
      />

      {fresh ? (
        <FirstSteps />
      ) : cases.length ? (
        <CaseDeck cases={cases} width={Math.min(width, COLUMN)} />
      ) : requests.length ? null : (
        <Inset>
          <View style={[styles.clear, { backgroundColor: t.tile, borderColor: t.grout }]}>
            <Icon name="check" size={28} color={t.cobalt} strokeWidth={2.2} />
            <Text variant="body" style={{ flex: 1 }}>
              {nextToday ? tr('today.clear', { time: formatTime(nextToday.start) }) : tr('today.clearNoTime')}
            </Text>
          </View>
        </Inset>
      )}

      {requests.length > 0 && <RequestList requests={requests} />}

      {risky.length > 0 && <UnconfirmedList events={risky} />}

      <Inset style={{ gap: 14 }}>
        <SectionHeader title={tr('today.plan')} action={<LinkButton label={tr('today.wholeWeek')} onPress={() => router.navigate('/calendar')} />} />
        {job && <JobProgress job={job} today={clock.date} />}
        <Timeline date={clock.date} events={events} now={clock.minutes} />
        {canTakeDayOff && (
          <Press accessibilityRole="button" onPress={() => openSheet({ type: 'dayOff' })} style={[styles.dayOff, { borderColor: t.grout }]}>
            <Icon name="sick" size={22} color={t.ink} />
            <View style={{ flex: 1 }}>
              <Text variant="strong">{tr('dayOff.button')}</Text>
              <Text variant="small" tone="muted">
                {tr('dayOff.buttonBody')}
              </Text>
            </View>
            <Icon name="right" size={20} color={t.muted} />
          </Press>
        )}
      </Inset>

      {handled.length > 0 && (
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
      )}

      {demo && (
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
          {tr('today.demo')}
        </Text>
      )}
    </Screen>
  );
}

const FIRST_STEPS = ['booking', 'channels', 'calendar', 'assistant'] as const;

/** What a new business does first. A step that does not work yet says so instead of pretending. */
function FirstSteps() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const openSheet = useUi((s) => s.openSheet);
  const slug = useApp((s) => slugify(s.business.profile.name));
  const action: Record<(typeof FIRST_STEPS)[number], (() => void) | null> = {
    booking: () => router.push('/book'),
    channels: null,
    calendar: () => openSheet({ type: 'newEvent', mode: 'visit' }),
    assistant: () => router.navigate('/assistant'),
  };
  return (
    <Inset style={{ gap: 14 }}>
      <SectionHeader title={tr('today.firstSteps')} />
      <GroutList>
        {FIRST_STEPS.map((id, i) => {
          const onPress = action[id];
          const title = tr(`today.steps.${id}.title`);
          const label = tr('today.stepsA11y', { n: i + 1, title });
          const content = (
            <>
              <View style={[styles.num, { backgroundColor: onPress ? t.cobaltSoft : t.tile2 }]}>
                <Text variant="label" style={{ color: onPress ? t.cobalt : t.muted }}>
                  {i + 1}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="strong" style={{ color: onPress ? t.ink : t.muted }}>
                  {title}
                </Text>
                <Text variant="small" tone="muted">
                  {tr(`today.steps.${id}.body`, { slug })}
                </Text>
              </View>
              {onPress ? (
                <Icon name="right" size={20} color={t.muted} />
              ) : (
                <View style={[styles.soon, { borderColor: t.grout }]}>
                  <Text variant="caption" tone="muted">
                    {tr('today.soon')}
                  </Text>
                </View>
              )}
            </>
          );
          return onPress ? (
            <Press key={id} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.row}>
              {content}
            </Press>
          ) : (
            <View key={id} accessible accessibilityLabel={`${label}. ${tr('today.soon')}`} style={styles.row}>
              {content}
            </View>
          );
        })}
      </GroutList>
    </Inset>
  );
}

const styles = StyleSheet.create({
  clear: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, borderRadius: radius.xl, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 58 },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  num: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dayOff: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed' },
  soon: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
});
