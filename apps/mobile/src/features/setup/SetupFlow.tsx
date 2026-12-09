import type { Industry } from '@terminai/agent';
import { formatTime, type Weekday } from '@terminai/core';
import { INDUSTRY_ORDER, TEMPLATES } from '@terminai/templates';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { durationLabel, priceLabel } from '../../i18n/format';
import { useApp } from '../../state/store';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, GUTTER, radius } from '../../theme/tokens';
import { Bubble } from '../../ui/Bubble';
import { Button } from '../../ui/Button';
import { Switch } from '../../ui/Controls';
import { Field } from '../../ui/Field';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { COLUMN } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import {
  canNudge,
  emptyDraft,
  groupRange,
  nudge,
  setGroupRange,
  signatureFor,
  stepProblem,
  STEPS,
  toggleDay,
  toggleService,
  toSetup,
  WEEK,
  WEEKEND,
  withIndustry,
  WORKWEEK,
  type SetupDraft,
} from './draft';
import { TileWall } from './TileWall';

interface Level {
  short: string;
  name: string;
  body: string;
}

/** First launch: welcome, then five short steps that turn an industry template into the owner's business. */
export function SetupFlow() {
  const router = useRouter();
  const { t: tr } = useTranslation();
  const startDemo = useApp((s) => s.startDemo);
  const startOwnBusiness = useApp((s) => s.startOwnBusiness);
  const toast = useUi((s) => s.showToast);
  // -1 is the welcome screen; 0.. are the steps.
  const [step, setStep] = useState(-1);
  const [draft, setDraft] = useState<SetupDraft>(emptyDraft);
  const [problem, setProblem] = useState<string | null>(null);

  const go = (next: number) => {
    setProblem(null);
    setStep(next);
  };

  if (step < 0) {
    return (
      <Welcome
        onStart={() => go(0)}
        onDemo={() => {
          startDemo();
          router.replace('/');
        }}
      />
    );
  }

  const current = STEPS[step]!;
  const last = step === STEPS.length - 1;
  const next = () => {
    const p = stepProblem(current, draft);
    if (p) return setProblem(tr(p));
    if (!last) return go(step + 1);
    const setup = toSetup(draft);
    startOwnBusiness(setup, draft.autonomy);
    router.replace('/');
    toast(tr('setup.done', { name: setup.profile.name }));
  };

  return (
    <StepFrame
      step={step}
      onBack={() => go(step - 1)}
      onNext={next}
      nextLabel={last ? tr('setup.finish') : tr('setup.next')}
      canGoOn={current !== 'industry' || draft.industry !== null}
      problem={problem}
    >
      {current === 'industry' && <IndustryStep draft={draft} onPick={(i) => setDraft((d) => withIndustry(d, i))} />}
      {current === 'business' && <BusinessStep draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />}
      {current === 'hours' && <HoursStep draft={draft} onChange={(hours) => setDraft((d) => ({ ...d, hours }))} />}
      {current === 'services' && <ServicesStep draft={draft} onToggle={(id) => setDraft((d) => toggleService(d, id))} />}
      {current === 'ai' && <AiStep draft={draft} onPick={(autonomy) => setDraft((d) => ({ ...d, autonomy }))} />}
    </StepFrame>
  );
}

function Welcome({ onStart, onDemo }: { onStart: () => void; onDemo: () => void }) {
  const { t: tr } = useTranslation();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.ground }}
      contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}
    >
      <View style={[styles.column, { gap: 26 }]}>
        <View style={{ gap: 10 }}>
          <TileWall label={tr('setup.heroA11y')} />
          <Text variant="small" tone="muted">
            {tr('setup.heroLegend')}
          </Text>
        </View>
        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={[styles.hero, { color: t.ink }]}>
            {tr('setup.heroTitle')}
          </Text>
          <Text variant="bodyLg" tone="muted">
            {tr('setup.heroSub')}
          </Text>
        </View>
        <View style={{ gap: 10 }}>
          <Button kind="primary" large label={tr('setup.start')} accessibilityHint={tr('setup.startHint')} onPress={onStart} />
          <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>
            {tr('setup.startHint')}
          </Text>
        </View>
        <View style={{ gap: 10 }}>
          <Button kind="ghost" label={tr('setup.demo')} accessibilityHint={tr('setup.demoHint')} onPress={onDemo} />
          <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>
            {tr('setup.demoHint')}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

function StepFrame({
  step,
  onBack,
  onNext,
  nextLabel,
  canGoOn,
  problem,
  children,
}: {
  step: number;
  onBack: () => void;
  onNext: () => void;
  nextLabel: string;
  canGoOn: boolean;
  problem: string | null;
  children: ReactNode;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <View style={[styles.column, styles.topRow]}>
          <Press accessibilityRole="button" accessibilityLabel={tr('setup.back')} onPress={onBack} style={styles.back} hitSlop={4}>
            <Icon name="left" color={t.ink} />
          </Press>
          <Progress step={step} />
        </View>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.scroll, { paddingTop: 12, paddingBottom: 24 }]} keyboardShouldPersistTaps="handled">
        <View style={[styles.column, { gap: 24 }]}>{children}</View>
      </ScrollView>
      <View
        style={[
          styles.footer,
          {
            paddingBottom: insets.bottom + 14,
            borderTopColor: t.grout,
            backgroundColor: t.ground,
          },
        ]}
      >
        <View style={[styles.column, { gap: 10 }]}>
          {problem ? (
            <View style={styles.problem} accessibilityLiveRegion="assertive" accessibilityRole="alert">
              <Icon name="alert" size={20} color={t.chalk} />
              <Text variant="strong" style={{ color: t.chalk, flex: 1, fontSize: 15 }}>
                {problem}
              </Text>
            </View>
          ) : null}
          {canGoOn && <Button kind="primary" large label={nextLabel} onPress={onNext} />}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Steps as a course of small tiles: laid, being laid, still to lay. */
function Progress({ step }: { step: number }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <View
      style={[styles.progress, { backgroundColor: t.grout }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={tr('setup.progressA11y', {
        step: step + 1,
        total: STEPS.length,
      })}
      accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}
    >
      {STEPS.map((s, i) => (
        <View
          key={s}
          style={[
            styles.progressTile,
            {
              backgroundColor: i < step ? t.cobalt : i === step ? t.ink : t.tile,
            },
          ]}
        />
      ))}
    </View>
  );
}

function StepHead({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="h1" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body" tone="muted" style={{ fontSize: 15.5 }}>
        {sub}
      </Text>
    </View>
  );
}

function IndustryStep({ draft, onPick }: { draft: SetupDraft; onPick: (i: Industry) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <>
      <StepHead title={tr('setup.industryTitle')} sub={tr('setup.industrySub')} />
      <View style={[styles.grid, { backgroundColor: t.grout, borderColor: t.grout }]} accessibilityRole="radiogroup">
        {[INDUSTRY_ORDER.slice(0, 2), INDUSTRY_ORDER.slice(2, 4)].map((row, r) => (
          <View key={r} style={styles.gridRow}>
            {row.map((id) => {
              const on = draft.industry === id;
              return (
                <Press
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${tr(`setup.industries.${id}.name`)}. ${tr(`setup.industries.${id}.example`)}`}
                  onPress={() => onPick(id)}
                  style={[styles.industry, { backgroundColor: on ? t.cobalt : t.tile }]}
                >
                  <View style={[styles.check, on ? { backgroundColor: t.cobaltInk } : { borderWidth: 2, borderColor: t.grout }]}>
                    {on && <Icon name="check" size={15} color={t.cobalt} strokeWidth={2.8} />}
                  </View>
                  <View style={{ gap: 4 }}>
                    <Text variant="h2" style={{ color: on ? t.cobaltInk : t.ink }}>
                      {tr(`setup.industries.${id}.name`)}
                    </Text>
                    <Text
                      variant="small"
                      style={{
                        color: on ? t.cobaltInk : t.muted,
                        opacity: on ? 0.86 : 1,
                      }}
                    >
                      {tr(`setup.industries.${id}.example`)}
                    </Text>
                  </View>
                </Press>
              );
            })}
          </View>
        ))}
      </View>
    </>
  );
}

function BusinessStep({ draft, onChange }: { draft: SetupDraft; onChange: (patch: Partial<SetupDraft>) => void }) {
  const { t: tr } = useTranslation();
  const placeholder = tr('setup.businessNamePlaceholder').replace(/^Np\.\s*/, '');
  const signature = signatureFor(draft.industry ?? 'general', draft.businessName, placeholder);
  return (
    <>
      <StepHead title={tr('setup.businessTitle')} sub={tr('setup.businessSub')} />
      <View style={{ gap: 18 }}>
        <Field
          label={tr('setup.businessName')}
          placeholder={tr('setup.businessNamePlaceholder')}
          value={draft.businessName}
          onChangeText={(businessName) => onChange({ businessName })}
          autoCapitalize="words"
          autoComplete="organization"
          returnKeyType="next"
          maxLength={60}
        />
        <Field
          label={tr('setup.ownerName')}
          placeholder={tr('setup.ownerNamePlaceholder')}
          value={draft.ownerName}
          onChangeText={(ownerName) => onChange({ ownerName })}
          autoCapitalize="words"
          autoComplete="given-name"
          returnKeyType="next"
          maxLength={40}
        />
        <Field
          label={tr('setup.phone')}
          hint={tr('setup.phoneHint')}
          value={draft.phone}
          onChangeText={(phone) => onChange({ phone })}
          keyboardType="phone-pad"
          autoComplete="tel"
          maxLength={20}
        />
      </View>
      <View style={{ gap: 10 }}>
        <Text variant="label" tone="muted">
          {tr('setup.previewLabel')}
        </Text>
        <Bubble kind="ai" text={`${tr('setup.previewText')}\n\n${signature}`} />
        <Text variant="small" tone="muted">
          {tr('setup.previewNote')}
        </Text>
      </View>
    </>
  );
}

function HoursStep({ draft, onChange }: { draft: SetupDraft; onChange: (hours: SetupDraft['hours']) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const names = tr('dates.weekdaysShort', { returnObjects: true }) as string[];
  const full = tr('dates.weekdays', { returnObjects: true }) as string[];
  const hasWorkweek = WORKWEEK.some((d) => draft.hours[d]?.length);
  const hasWeekend = WEEKEND.some((d) => draft.hours[d]?.length);
  return (
    <>
      <StepHead title={tr('setup.hoursTitle')} sub={tr('setup.hoursSub')} />
      <View style={{ gap: 10 }}>
        <Text variant="label" tone="muted">
          {tr('setup.daysLabel')}
        </Text>
        <View style={[styles.days, { backgroundColor: t.grout, borderColor: t.grout }]}>
          {WEEK.map((d: Weekday) => {
            const on = !!draft.hours[d]?.length;
            return (
              <Press
                key={d}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                accessibilityLabel={tr(on ? 'setup.dayOn' : 'setup.dayOff', {
                  day: full[d],
                })}
                onPress={() => onChange(toggleDay(draft.hours, d))}
                style={[styles.day, { backgroundColor: on ? t.cobalt : t.tile }]}
              >
                <Text
                  style={{
                    fontFamily: fonts.semibold,
                    fontSize: 15,
                    color: on ? t.cobaltInk : t.muted,
                  }}
                >
                  {names[d]}
                </Text>
              </Press>
            );
          })}
        </View>
      </View>
      {hasWorkweek && <RangeEditor title={tr('setup.weekdays')} group={WORKWEEK} draft={draft} onChange={onChange} />}
      {hasWeekend && <RangeEditor title={tr('setup.weekend')} group={WEEKEND} draft={draft} onChange={onChange} />}
    </>
  );
}

function RangeEditor({
  title,
  group,
  draft,
  onChange,
}: {
  title: string;
  group: Weekday[];
  draft: SetupDraft;
  onChange: (hours: SetupDraft['hours']) => void;
}) {
  const { t: tr } = useTranslation();
  const range = groupRange(draft.hours, group)!;
  const edge = (which: 'start' | 'end') => (
    <TimeStepper
      label={`${tr(which === 'start' ? 'setup.from' : 'setup.to')}, ${title}`}
      caption={tr(which === 'start' ? 'setup.from' : 'setup.to')}
      value={formatTime(range[which])}
      canDown={canNudge(range, which, -1)}
      canUp={canNudge(range, which, 1)}
      onStep={(dir) => onChange(setGroupRange(draft.hours, group, nudge(range, which, dir)))}
    />
  );
  return (
    <View style={{ gap: 10 }}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      <GroutList>
        {edge('start')}
        {edge('end')}
      </GroutList>
    </View>
  );
}

function TimeStepper({
  label,
  caption,
  value,
  canDown,
  canUp,
  onStep,
}: {
  label: string;
  caption: string;
  value: string;
  canDown: boolean;
  canUp: boolean;
  onStep: (dir: -1 | 1) => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const btn = (dir: -1 | 1, enabled: boolean) => (
    <Press
      accessibilityRole="button"
      accessibilityLabel={tr(dir < 0 ? 'setup.earlier' : 'setup.later', {
        label,
      })}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => onStep(dir)}
      style={[styles.stepBtn, { backgroundColor: t.tile2, opacity: enabled ? 1 : 0.35 }]}
    >
      <Icon name={dir < 0 ? 'left' : 'right'} color={t.ink} />
    </Press>
  );
  return (
    <View style={styles.stepper} accessibilityLabel={`${label}: ${value}`}>
      <Text variant="strong" style={{ flex: 1 }}>
        {caption}
      </Text>
      {btn(-1, canDown)}
      <Text tabular accessibilityLiveRegion="polite" style={[styles.time, { color: t.ink }]}>
        {value}
      </Text>
      {btn(1, canUp)}
    </View>
  );
}

function ServicesStep({ draft, onToggle }: { draft: SetupDraft; onToggle: (id: string) => void }) {
  const { t: tr } = useTranslation();
  const services = TEMPLATES[draft.industry ?? 'general'].services;
  return (
    <>
      <StepHead title={tr('setup.servicesTitle')} sub={tr('setup.servicesSub')} />
      <GroutList>
        {services.map((s) => {
          const on = draft.serviceIds.includes(s.id);
          return (
            <View key={s.id} style={styles.service}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="strong">{s.name}</Text>
                <Text variant="small" tone="muted">
                  {durationLabel(s.durationMin)}, {priceLabel(s.price)}
                </Text>
              </View>
              <Switch label={s.name} value={on} onChange={() => onToggle(s.id)} />
            </View>
          );
        })}
      </GroutList>
    </>
  );
}

function AiStep({ draft, onPick }: { draft: SetupDraft; onPick: (level: 0 | 1) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const levels = tr('assistant.levels', { returnObjects: true }) as Level[];
  return (
    <>
      <StepHead title={tr('setup.aiTitle')} sub={tr('setup.aiSub')} />
      <View style={{ gap: 12 }} accessibilityRole="radiogroup">
        {([1, 0] as const).map((level) => {
          const on = draft.autonomy === level;
          const l = levels[level]!;
          return (
            <Press
              key={level}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${l.name}${level === 1 ? `, ${tr('setup.recommended')}` : ''}. ${l.body}`}
              onPress={() => onPick(level)}
              style={[
                styles.level,
                {
                  backgroundColor: t.tile,
                  borderColor: on ? t.cobalt : t.grout,
                  borderWidth: on ? 2.5 : 1,
                },
              ]}
            >
              <View style={[styles.check, { marginTop: 2 }, on ? { backgroundColor: t.cobalt } : { borderWidth: 2, borderColor: t.grout }]}>
                {on && <Icon name="check" size={15} color={t.cobaltInk} strokeWidth={2.8} />}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <Text variant="h2">{l.name}</Text>
                  {level === 1 && (
                    <View style={[styles.badge, { backgroundColor: t.cobaltSoft }]}>
                      <Text variant="caption" style={{ color: t.cobalt, fontFamily: fonts.semibold }}>
                        {tr('setup.recommended')}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={{ fontSize: 15.5 }}>{l.body}</Text>
              </View>
            </Press>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, alignItems: 'center', paddingHorizontal: GUTTER },
  column: { width: '100%', maxWidth: COLUMN - GUTTER * 2 },
  hero: {
    fontFamily: fonts.displayBold,
    fontSize: 36,
    lineHeight: 39,
    letterSpacing: -0.9,
  },
  top: { alignItems: 'center', paddingHorizontal: GUTTER },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
  },
  back: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -12,
  },
  progress: {
    flex: 1,
    flexDirection: 'row',
    gap: 2,
    padding: 2,
    borderRadius: 7,
  },
  progressTile: { flex: 1, height: 10, borderRadius: 4 },
  footer: {
    alignItems: 'center',
    paddingHorizontal: GUTTER,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  problem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grid: {
    gap: 2,
    padding: 2,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  gridRow: { flexDirection: 'row', gap: 2 },
  industry: { flex: 1, minHeight: 148, padding: 16, gap: 22, borderRadius: radius.lg - 2 },
  check: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  days: {
    flexDirection: 'row',
    gap: 2,
    padding: 2,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  day: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: 64,
  },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  time: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    minWidth: 64,
    textAlign: 'center',
  },
  service: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 64,
  },
  level: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 18,
    borderRadius: radius.xl,
  },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
});
