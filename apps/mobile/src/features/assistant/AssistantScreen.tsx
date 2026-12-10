import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { inspectionTrackRecord } from '../../data/demo';
import { weekSavings } from '../../state/stats';
import { useApp } from '../../state/store';
import type { Autonomy } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, radius } from '../../theme/tokens';
import { Button } from '../../ui/Button';
import { Press } from '../../ui/Pressable';
import { Header, Inset, Screen, SectionHeader } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { SettingsHub } from './SettingsHub';

interface Level {
  short: string;
  name: string;
  body: string;
}

export function AssistantScreen() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const settings = useApp((s) => s.settings);
  const demo = useApp((s) => s.business.demo);
  const resetDemo = useApp((s) => s.resetDemo);
  const restart = useApp((s) => s.restart);
  const toast = useUi((s) => s.showToast);

  return (
    <Screen>
      <Header title={tr('assistant.title')} sub={tr('assistant.subtitle')} />
      {demo && !settings.trustAsked && <TrustAsk />}
      <AutonomyTrack />
      <SavingsCard />
      <SettingsHub />
      <Inset style={{ gap: 10 }}>
        {demo && (
          <Button
            kind="ghost"
            label={tr('assistant.reset')}
            onPress={() => {
              resetDemo();
              toast(tr('toast.reset'));
            }}
          />
        )}
        <Button
          kind="ghost"
          label={tr('assistant.restart')}
          accessibilityHint={tr('assistant.restartHint')}
          onPress={() => {
            restart();
            router.replace('/start');
          }}
        />
      </Inset>
    </Screen>
  );
}

/** What the AI took off the owner's hands this week (doc 7.3, item 19). An estimate, and it says so. */
function SavingsCard() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const conversations = useApp((s) => s.conversations);
  const demo = useApp((s) => s.business.demo);
  const v = weekSavings(conversations, demo);
  const hours = Math.floor(v.minutes / 60);
  const minutes = v.minutes % 60;
  const stats: [number, string][] = [
    [v.replied, tr('savings.replied')],
    [v.booked, tr('savings.booked')],
    ...(v.outsideHours ? [[v.outsideHours, tr('savings.outsideHours')] as [number, string]] : []),
  ];
  return (
    <Inset style={{ gap: 14 }}>
      <SectionHeader title={tr('savings.title')} />
      <View style={[styles.savings, { backgroundColor: t.tile, borderColor: t.grout }]}>
        {v.minutes ? (
          <>
            <View style={{ gap: 4 }}>
              <Text variant="h1" tabular>
                {hours ? tr('savings.hours', { hours, minutes }) : tr('savings.minutesOnly', { minutes })}
              </Text>
              <Text tone="muted">{tr('savings.body')}</Text>
            </View>
            <View style={[styles.statRow, { borderTopColor: t.grout }]}>
              {stats.map(([n, label]) => (
                <View key={label} style={{ flex: 1, gap: 2 }}>
                  <Text variant="h2" tone="cobalt" tabular>
                    {n}
                  </Text>
                  <Text variant="small" tone="muted">
                    {label}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text tone="muted">{tr('savings.empty')}</Text>
        )}
      </View>
    </Inset>
  );
}

/** The 40 most recent inspection proposals as tiles: how often the owner approved them unchanged. */
function TrustAsk() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const answer = useApp((s) => s.answerTrust);
  const toast = useUi((s) => s.showToast);
  const { approved, edited } = inspectionTrackRecord;
  const total = approved + edited;
  const editedAt = new Set([13, 31]);
  return (
    <Inset>
      <View style={[styles.ask, { backgroundColor: t.tile, borderColor: t.grout }]}>
        <Text variant="h2" accessibilityRole="header">
          {tr('assistant.trustQuestion')}
        </Text>
        <View style={[styles.forty, { backgroundColor: t.grout }]} accessibilityRole="image" accessibilityLabel={tr('assistant.trustA11y', { ok: approved, total })}>
          {[0, 1].map((row) => (
            <View key={row} style={styles.fortyRow}>
              {Array.from({ length: total / 2 }, (_, col) => {
                const i = row * (total / 2) + col;
                return <View key={i} style={[styles.fortyCell, { backgroundColor: editedAt.has(i) ? t.chalk : t.cobalt }]} />;
              })}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <View style={styles.legendItem}>
            <View style={[styles.legendSq, { backgroundColor: t.cobalt }]} />
            <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
              {tr('assistant.trustOk', { count: approved })}
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSq, { backgroundColor: t.chalk }]} />
            <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
              {tr('assistant.trustEdited', { count: edited })}
            </Text>
          </View>
        </View>
        <Text>{tr('assistant.trustBody')}</Text>
        <View style={styles.row2}>
          <Button
            kind="primary"
            label={tr('assistant.trustYes')}
            style={{ flex: 1 }}
            onPress={() => {
              answer(true);
              toast(tr('toast.trustYes'));
            }}
          />
          <Button
            kind="ghost"
            label={tr('assistant.trustNo')}
            style={{ flex: 1 }}
            onPress={() => {
              answer(false);
              toast(tr('toast.trustNo'));
            }}
          />
        </View>
      </View>
    </Inset>
  );
}

function AutonomyTrack() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const level = useApp((s) => s.settings.autonomy);
  const setLevel = useApp((s) => s.setAutonomy);
  const levels = tr('assistant.levels', { returnObjects: true }) as Level[];
  const current = levels[level]!;
  return (
    <Inset style={{ gap: 12 }}>
      <SectionHeader title={tr('assistant.levelTitle')} />
      <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel={tr('assistant.levelTitle')}>
        <View style={[styles.rail, { backgroundColor: t.grout }]} />
        <View style={[styles.fill, { backgroundColor: t.cobalt, width: `${level * 25}%` }]} />
        {levels.map((l, i) => {
          const on = i <= level;
          const selected = i === level;
          return (
            <Press
              key={l.short}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={l.name}
              onPress={() => setLevel(i as Autonomy)}
              style={styles.stop}
            >
              <View
                style={[
                  styles.stopSq,
                  on ? { backgroundColor: t.cobalt } : { backgroundColor: t.tile, borderWidth: 2, borderColor: t.grout },
                  selected && styles.stopSelected,
                  selected && { borderColor: t.cobaltSoft },
                ]}
              />
              <Text variant="caption" style={{ fontSize: 13.5, fontFamily: selected ? fonts.semibold : fonts.medium, color: selected ? t.ink : t.muted }}>
                {l.short}
              </Text>
            </Press>
          );
        })}
      </View>
      <View style={[styles.levelBox, { backgroundColor: t.tile, borderColor: t.grout }]} accessibilityLiveRegion="polite">
        <Text variant="strong" style={{ marginBottom: 2 }}>
          {current.name}
        </Text>
        <Text style={{ fontSize: 15.5 }}>{current.body}</Text>
      </View>
    </Inset>
  );
}

const styles = StyleSheet.create({
  savings: { borderRadius: radius.xl, borderWidth: 1, padding: 18, gap: 16 },
  statRow: { flexDirection: 'row', gap: 12, borderTopWidth: 1, paddingTop: 14 },
  ask: { borderRadius: radius.xl, borderWidth: 1, padding: 18, gap: 14 },
  forty: { gap: 2, padding: 2, borderRadius: 5 },
  fortyRow: { flexDirection: 'row', gap: 2 },
  fortyCell: { flex: 1, aspectRatio: 1, borderRadius: 1.5 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSq: { width: 9, height: 9, borderRadius: 2 },
  row2: { flexDirection: 'row', gap: 8 },
  track: { flexDirection: 'row' },
  rail: { position: 'absolute', left: '12.5%', right: '12.5%', top: 21, height: 4, borderRadius: 2 },
  fill: { position: 'absolute', left: '12.5%', top: 21, height: 4, borderRadius: 2 },
  stop: { flex: 1, alignItems: 'center', gap: 8, paddingTop: 10, paddingBottom: 4, minHeight: 64 },
  stopSq: { width: 26, height: 26, borderRadius: 8 },
  stopSelected: { width: 34, height: 34, borderRadius: 11, borderWidth: 4, marginVertical: -4 },
  levelBox: { borderRadius: 16, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 16 },
  li: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 58 },
  chIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  fld: { gap: 8, padding: 14 },
});
