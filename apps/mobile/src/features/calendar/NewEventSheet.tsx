import { addDays, dayOfMonth, formatTime, weekdayOf, type Interval, type LocalDate, type Minutes } from '@terminai/core';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { durationLabel, shortDay, weekdayShort } from '../../i18n/format';
import { Sheet } from '../../overlay/Sheet';
import { SheetHeader } from '../../overlay/SheetHeader';
import { blockEvent, conflicts, startTimes, suggestBlock, visitEvent, WHOLE_DAY } from '../../state/booking';
import { HOLIDAYS } from '../../state/scheduling';
import { useApp } from '../../state/store';
import type { BusinessInfo, CalendarEvent } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, GUTTER, radius } from '../../theme/tokens';
import { Button } from '../../ui/Button';
import { Chip, Switch } from '../../ui/Controls';
import { Field } from '../../ui/Field';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { TimeStepper } from '../../ui/TimeStepper';

/** Days offered in the day strip, today first. */
const DAYS_AHEAD = 21;

const isDayOff = (business: BusinessInfo, date: LocalDate) => HOLIDAYS.includes(date) || !business.workingHours[weekdayOf(date)]?.length;

/** Adding a visit or blocking time by hand, from the + button. */
export function NewEventSheet({ mode }: { mode: 'visit' | 'block' }) {
  const { t: tr } = useTranslation();
  const close = useUi((s) => s.closeSheet);
  const titleId = `new-${mode}-title`;
  return mode === 'visit' ? <VisitForm onClose={close} titleId={titleId} /> : <BlockForm onClose={close} titleId={titleId} label={tr('newEvent.blockTitle')} />;
}

function VisitForm({ onClose, titleId }: { onClose: () => void; titleId: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const business = useApp((s) => s.business);
  const events = useApp((s) => s.events);
  const clock = useApp((s) => s.clock);
  const addEvent = useApp((s) => s.addEvent);
  const toast = useUi((s) => s.showToast);
  const services = business.profile.services;

  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const service = services.find((s) => s.id === serviceId) ?? services[0];
  const duration = service?.durationMin ?? 60;
  const [outside, setOutside] = useState(false);
  // Start on the first day that still has room, so the owner rarely has to hunt.
  const [date, setDate] = useState(() => {
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = addDays(clock.date, i);
      if (startTimes(d, duration, events, business, clock).length) return d;
    }
    return clock.date;
  });
  const [start, setStart] = useState<Minutes | null>(null);
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const times = useMemo(() => startTimes(date, duration, events, business, clock, outside), [date, duration, events, business, clock, outside]);
  const chosen = start !== null && times.includes(start) ? start : null;

  const save = () => {
    if (!service || chosen === null || clientName.trim().length < 2) return setProblem(tr('newEvent.missing'));
    const event = visitEvent({ date, start: chosen, service, clientName, phone, address: service.onSite ? address : undefined, phoneLabel: tr('newEvent.phoneLabel') });
    const clash = addEvent(event);
    if (clash.length) return setProblem(tr('newEvent.conflict', { titles: clash.map((e) => e.title).join(', ') }));
    onClose();
    toast(tr('newEvent.added', { when: `${shortDay(date)}, ${formatTime(chosen)}`, service: service.name }), true);
  };

  return (
    <Sheet
      onClose={onClose}
      labelledBy={titleId}
      header={<SheetHeader title={tr('newEvent.visitTitle')} titleId={titleId} iconLabel={tr('newEvent.close')} onIcon={onClose} />}
      footer={
        <>
          <Problem text={problem} />
          <Button kind="primary" large label={tr('newEvent.save')} onPress={save} />
        </>
      }
    >
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Field
          label={tr('newEvent.clientName')}
          placeholder={tr('newEvent.clientNamePlaceholder')}
          value={clientName}
          onChangeText={(v) => {
            setClientName(v);
            setProblem(null);
          }}
          autoCapitalize="words"
          maxLength={60}
        />
        <Field label={tr('newEvent.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={20} />

        <Section title={tr('newEvent.service')}>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {services.map((s) => (
              <Chip key={s.id} label={`${s.name}, ${durationLabel(s.durationMin)}`} selected={s.id === service?.id} onPress={() => setServiceId(s.id)} />
            ))}
          </View>
        </Section>

        <Section title={tr('newEvent.day')}>
          <DayStrip value={date} onChange={setDate} />
        </Section>

        <Section title={tr('newEvent.time')}>
          {times.length ? (
            <View style={styles.wrap} accessibilityRole="radiogroup">
              {times.map((m) => {
                const on = m === chosen;
                return (
                  <Press
                    key={m}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      setStart(m);
                      setProblem(null);
                    }}
                    style={[styles.timeChip, on ? { backgroundColor: t.cobalt, borderColor: t.cobalt } : { backgroundColor: t.tile, borderColor: t.grout }]}
                  >
                    <Text tabular style={{ fontFamily: fonts.semibold, fontSize: 16, color: on ? t.cobaltInk : t.ink }}>
                      {formatTime(m)}
                    </Text>
                  </Press>
                );
              })}
            </View>
          ) : (
            <Text tone="muted">{tr('newEvent.noTimes')}</Text>
          )}
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text variant="strong" style={{ fontSize: 15 }}>
                {tr('newEvent.outsideHours')}
              </Text>
              <Text variant="small" tone="muted">
                {tr('newEvent.outsideHoursHint')}
              </Text>
            </View>
            <Switch label={tr('newEvent.outsideHours')} value={outside} onChange={setOutside} />
          </View>
        </Section>

        {service?.onSite && (
          <Field label={tr('newEvent.address')} placeholder={tr('newEvent.addressPlaceholder')} value={address} onChangeText={setAddress} autoComplete="street-address" maxLength={80} />
        )}
      </ScrollView>
    </Sheet>
  );
}

const STEP = 30;

function BlockForm({ onClose, titleId, label }: { onClose: () => void; titleId: string; label: string }) {
  const { t: tr } = useTranslation();
  const events = useApp((s) => s.events);
  const clock = useApp((s) => s.clock);
  const addEvent = useApp((s) => s.addEvent);
  const toast = useUi((s) => s.showToast);

  const business = useApp((s) => s.business);
  const [date, setDate] = useState(clock.date);
  const [allDay, setAllDay] = useState(false);
  const [range, setRange] = useState<Interval>(() => suggestBlock(clock.date, events, business, clock));
  const pickDay = (d: LocalDate) => {
    setDate(d);
    setRange(suggestBlock(d, events, business, clock));
    setProblem(null);
  };
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const span = allDay ? WHOLE_DAY : range;
  const clash: CalendarEvent[] = conflicts(events, date, span);
  const shown = clash.length ? tr('newEvent.conflict', { titles: clash.map((e) => e.title).join(', ') }) : problem;

  const nudge = (edge: 'start' | 'end', dir: -1 | 1) => {
    const value = range[edge] + dir * STEP;
    const next = { ...range, [edge]: value };
    if (next.start < 0 || next.end > 24 * 60 || next.end - next.start < STEP) return;
    setRange(next);
  };
  const can = (edge: 'start' | 'end', dir: -1 | 1) => {
    const value = range[edge] + dir * STEP;
    const next = { ...range, [edge]: value };
    return next.start >= 0 && next.end <= 24 * 60 && next.end - next.start >= STEP;
  };

  const save = () => {
    const note = reason.trim();
    const event = blockEvent(date, span, note || tr('newEvent.blockDefault'), tr('newEvent.blockSub'));
    const again = addEvent(event);
    if (again.length) return setProblem(tr('newEvent.conflict', { titles: again.map((e) => e.title).join(', ') }));
    onClose();
    const when = allDay ? shortDay(date) : `${shortDay(date)}, ${formatTime(span.start)}–${formatTime(span.end)}`;
    toast(tr('newEvent.blocked', { when }), true);
  };

  return (
    <Sheet
      onClose={onClose}
      labelledBy={titleId}
      header={<SheetHeader title={label} sub={tr('newEvent.blockSub')} titleId={titleId} iconLabel={tr('newEvent.close')} onIcon={onClose} />}
      footer={
        <>
          <Problem text={shown} />
          {!clash.length && <Button kind="primary" large label={tr('newEvent.blockSave')} onPress={save} />}
        </>
      }
    >
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Section title={tr('newEvent.day')}>
          <DayStrip value={date} onChange={pickDay} />
        </Section>
        <GroutList>
          <View style={styles.switchRow}>
            <Text variant="strong" style={{ flex: 1 }}>
              {tr('newEvent.allDay')}
            </Text>
            <Switch label={tr('newEvent.allDay')} value={allDay} onChange={setAllDay} />
          </View>
          {!allDay && (
            <TimeStepper
              label={tr('newEvent.from')}
              caption={tr('newEvent.from')}
              value={formatTime(range.start)}
              canDown={can('start', -1)}
              canUp={can('start', 1)}
              onStep={(d) => nudge('start', d)}
            />
          )}
          {!allDay && (
            <TimeStepper
              label={tr('newEvent.to')}
              caption={tr('newEvent.to')}
              value={formatTime(range.end)}
              canDown={can('end', -1)}
              canUp={can('end', 1)}
              onStep={(d) => nudge('end', d)}
            />
          )}
        </GroutList>
        <Field label={tr('newEvent.reason')} placeholder={tr('newEvent.reasonPlaceholder')} value={reason} onChangeText={setReason} maxLength={60} />
      </ScrollView>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Problem({ text }: { text: string | null }) {
  const t = useTheme();
  if (!text) return null;
  return (
    <View style={styles.problem} accessibilityLiveRegion="assertive" accessibilityRole="alert">
      <Icon name="alert" size={20} color={t.chalk} />
      <Text variant="strong" style={{ color: t.chalk, flex: 1, fontSize: 15 }}>
        {text}
      </Text>
    </View>
  );
}

/** The next three weeks as a row of tiles; days off are marked but can still be picked. */
function DayStrip({ value, onChange }: { value: LocalDate; onChange: (d: LocalDate) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const clock = useApp((s) => s.clock);
  const business = useApp((s) => s.business);
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(clock.date, i));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={{ marginHorizontal: -GUTTER }} accessibilityRole="radiogroup">
      {days.map((d) => {
        const on = d === value;
        const off = isDayOff(business, d);
        return (
          <Press
            key={d}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${shortDay(d)}${off ? `, ${tr('newEvent.dayOff')}` : ''}`}
            onPress={() => onChange(d)}
            style={[styles.day, on ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: off ? t.tile2 : t.tile, borderColor: t.grout }]}
          >
            <Text variant="caption" style={{ color: on ? t.ground : t.muted, fontFamily: fonts.medium }}>
              {weekdayShort(d)}
            </Text>
            <Text tabular style={{ fontFamily: fonts.semibold, fontSize: 19, color: on ? t.ground : off ? t.muted : t.ink }}>
              {dayOfMonth(d)}
            </Text>
            {off && (
              <Text variant="caption" style={{ fontSize: 11, color: on ? t.ground : t.muted }}>
                {tr('newEvent.dayOff')}
              </Text>
            )}
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: GUTTER, paddingTop: 4, gap: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeChip: { minWidth: 76, minHeight: 48, borderRadius: radius.sm, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8, paddingHorizontal: 14 },
  problem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  strip: { paddingHorizontal: GUTTER, gap: 6 },
  day: { width: 58, minHeight: 72, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 1 },
});
