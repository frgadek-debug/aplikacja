import { addDays, formatTime, type LocalDate, type Minutes } from '@terminai/core';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { durationLabel, priceLabel, slotPhrase } from '../../i18n/format';
import { publicStartTimes, slugify } from '../../state/booking';
import { useApp } from '../../state/store';
import { QUOTE_TIMINGS, type QuoteTiming } from '../../state/types';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, GUTTER, radius } from '../../theme/tokens';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Controls';
import { DayStrip } from '../../ui/DayStrip';
import { Field } from '../../ui/Field';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { LinkButton } from '../../ui/LinkButton';
import { Press } from '../../ui/Pressable';
import { COLUMN } from '../../ui/Screen';
import { Text } from '../../ui/Text';

/** Days a client can scroll through. */
const DAYS_SHOWN = 21;
const TIME_COLUMNS = 4;

const rowsOf = <T,>(items: T[], n: number): T[][] => Array.from({ length: Math.ceil(items.length / n) }, (_, r) => items.slice(r * n, r * n + n));

type Done = { kind: 'requested' | 'booked'; summary: string; contact: string } | { kind: 'quote'; contact: string };

/**
 * The business's public page (doc 5.9): a client picks a service and a free time, or, for trades,
 * asks for a quote. Built to WCAG 2.1 AA from the start (doc 11). In this build it runs inside the
 * owner's app, so a bar on top leads back.
 */
export function BookingPage() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const business = useApp((s) => s.business);
  const enabled = useApp((s) => s.settings.bookingPage.enabled);
  const [done, setDone] = useState<Done | null>(null);
  const quote = business.profile.industry === 'trades';
  const name = business.profile.name;

  return (
    <View style={{ flex: 1, backgroundColor: t.ground }}>
      <View style={[styles.preview, { paddingTop: insets.top + 6, backgroundColor: t.cobaltSoft }]}>
        <View style={[styles.column, styles.previewRow]}>
          <Text variant="small" style={{ flex: 1, color: t.ink }}>
            {tr('booking.previewBar')}
          </Text>
          <LinkButton label={tr('booking.previewBack')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
          <View style={[styles.column, { gap: 26 }]}>
            <View style={styles.brand}>
              <View style={[styles.monogram, { backgroundColor: t.ink }]}>
                <Text style={{ fontFamily: fonts.displayBold, fontSize: 22, color: t.ground }}>{name.trim()[0]?.toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="h2" accessibilityRole="header">
                  {name}
                </Text>
                <Text variant="small" tone="muted">
                  {[business.profile.address, business.profile.phone, tr('booking.link', { slug: slugify(name) })].filter(Boolean).join(', ')}
                </Text>
              </View>
            </View>
            {!enabled ? (
              <Text variant="bodyLg">{tr('booking.closed')}</Text>
            ) : done ? (
              <DoneView done={done} business={name} onAgain={() => setDone(null)} />
            ) : quote ? (
              <QuoteForm onDone={setDone} />
            ) : (
              <BookingForm onDone={setDone} />
            )}
            <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
              {tr('booking.poweredBy')}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function BookingForm({ onDone }: { onDone: (d: Done) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const business = useApp((s) => s.business);
  const settings = useApp((s) => s.settings);
  const events = useApp((s) => s.events);
  const clock = useApp((s) => s.clock);
  const submit = useApp((s) => s.submitBooking);
  const services = business.profile.services;
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const service = services.find((s) => s.id === serviceId) ?? services[0];

  const days = useMemo(
    () =>
      Array.from({ length: Math.min(DAYS_SHOWN, business.booking.maxDaysAhead + 1) }, (_, i) => addDays(clock.date, i)).map((date) => ({
        date,
        times: service ? publicStartTimes(date, service, events, business, settings, clock) : [],
      })),
    [business, settings, events, clock, service],
  );
  const [picked, setPicked] = useState<LocalDate | null>(null);
  const date = picked ?? days.find((d) => d.times.length)?.date ?? clock.date;
  const times = days.find((d) => d.date === date)?.times ?? [];
  const [start, setStart] = useState<Minutes | null>(null);
  const chosen = start !== null && times.includes(start) ? start : null;
  const [clientName, setClientName] = useState('');
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const send = () => {
    if (!service || chosen === null || clientName.trim().length < 2 || contact.trim().length < 5) return setProblem(tr('booking.missing'));
    const result = submit({ serviceId: service.id, date, start: chosen, clientName, contact, note });
    if (result === 'taken' || result === 'closed') return setProblem(tr('booking.taken'));
    onDone({ kind: result, summary: tr('booking.summary', { service: service.name, when: slotPhrase(date, chosen) }), contact: contact.trim() });
  };

  return (
    <>
      <Head title={tr('booking.title')} sub={tr('booking.sub')} />
      <Section title={tr('booking.service')}>
        <GroutList>
          {services.map((s) => {
            const on = s.id === service?.id;
            return (
              <Press
                key={s.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setServiceId(s.id);
                  setProblem(null);
                }}
                style={styles.serviceRow}
              >
                <View style={[styles.radio, on ? { backgroundColor: t.cobalt } : { borderWidth: 2, borderColor: t.grout }]}>
                  {on && <Icon name="check" size={14} color={t.cobaltInk} strokeWidth={2.8} />}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="strong">{s.name}</Text>
                  <Text variant="small" tone="muted">
                    {durationLabel(s.durationMin)}, {priceLabel(s.price)}
                  </Text>
                </View>
              </Press>
            );
          })}
        </GroutList>
      </Section>
      <Section title={tr('booking.day')}>
        <DayStrip
          days={days.map((d) => ({ date: d.date, disabled: !d.times.length }))}
          value={date}
          onChange={(d) => {
            setPicked(d);
            setProblem(null);
          }}
        />
      </Section>
      <Section title={tr('booking.time')}>
        {times.length ? (
          <View style={{ gap: 8 }} accessibilityRole="radiogroup">
            {rowsOf(times, TIME_COLUMNS).map((row) => (
              <View key={row[0]} style={styles.timeRow}>
                {row.map((m) => {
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
                {Array.from({ length: TIME_COLUMNS - row.length }, (_, i) => (
                  <View key={i} style={[styles.timeChip, styles.timePad]} />
                ))}
              </View>
            ))}
          </View>
        ) : (
          <Text tone="muted">{tr('booking.noTimes')}</Text>
        )}
      </Section>
      <Contact
        name={clientName}
        contact={contact}
        onName={(v) => {
          setClientName(v);
          setProblem(null);
        }}
        onContact={(v) => {
          setContact(v);
          setProblem(null);
        }}
      >
        <Field label={tr('booking.note')} value={note} onChangeText={setNote} maxLength={200} />
      </Contact>
      <Submit label={tr(settings.bookingPage.instant ? 'booking.submitInstant' : 'booking.submitRequest')} problem={problem} business={business.profile.name} onPress={send} />
    </>
  );
}

function QuoteForm({ onDone }: { onDone: (d: Done) => void }) {
  const { t: tr } = useTranslation();
  const business = useApp((s) => s.business);
  const submit = useApp((s) => s.submitQuote);
  const services = business.profile.services.filter((s) => s.price.type !== 'free');
  const [serviceId, setServiceId] = useState<string | undefined>(undefined);
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [when, setWhen] = useState<QuoteTiming>('flexible');
  const [clientName, setClientName] = useState('');
  const [contact, setContact] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const send = () => {
    if (description.trim().length < 5 || clientName.trim().length < 2 || contact.trim().length < 5) return setProblem(tr('booking.missingQuote'));
    if (submit({ serviceId, description, address, when, clientName, contact }) === 'closed') return setProblem(tr('booking.closed'));
    onDone({ kind: 'quote', contact: contact.trim() });
  };

  return (
    <>
      <Head title={tr('booking.quoteTitle')} sub={tr('booking.quoteSub')} />
      <Section title={tr('booking.service')}>
        <View style={styles.wrap}>
          {services.map((s) => (
            <Chip key={s.id} label={s.name} selected={s.id === serviceId} onPress={() => setServiceId(s.id === serviceId ? undefined : s.id)} />
          ))}
        </View>
      </Section>
      <Field
        label={tr('booking.description')}
        placeholder={tr('booking.descriptionPlaceholder')}
        value={description}
        onChangeText={(v) => {
          setDescription(v);
          setProblem(null);
        }}
        multiline
        maxLength={600}
      />
      <Field label={tr('booking.address')} value={address} onChangeText={setAddress} autoComplete="street-address" maxLength={80} />
      <Section title={tr('booking.when')}>
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {QUOTE_TIMINGS.map((w) => (
            <Chip key={w} label={tr(`booking.timings.${w}`)} selected={w === when} onPress={() => setWhen(w)} />
          ))}
        </View>
      </Section>
      <Contact
        name={clientName}
        contact={contact}
        onName={(v) => {
          setClientName(v);
          setProblem(null);
        }}
        onContact={(v) => {
          setContact(v);
          setProblem(null);
        }}
      />
      <Submit label={tr('booking.submitQuote')} problem={problem} business={business.profile.name} onPress={send} />
    </>
  );
}

function Contact({ name, contact, onName, onContact, children }: { name: string; contact: string; onName: (v: string) => void; onContact: (v: string) => void; children?: ReactNode }) {
  const { t: tr } = useTranslation();
  return (
    <View style={{ gap: 16 }}>
      <Field label={tr('booking.name')} value={name} onChangeText={onName} autoCapitalize="words" autoComplete="name" maxLength={60} />
      <Field label={tr('booking.contact')} hint={tr('booking.contactHint')} value={contact} onChangeText={onContact} maxLength={60} />
      {children}
    </View>
  );
}

function Submit({ label, problem, business, onPress }: { label: string; problem: string | null; business: string; onPress: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <View style={{ gap: 12 }}>
      {problem ? (
        <View style={styles.problem} accessibilityLiveRegion="assertive" accessibilityRole="alert">
          <Icon name="alert" size={20} color={t.chalk} />
          <Text variant="strong" style={{ color: t.chalk, flex: 1, fontSize: 15 }}>
            {problem}
          </Text>
        </View>
      ) : null}
      <Button kind="primary" large label={label} onPress={onPress} />
      <Text variant="small" tone="muted">
        {tr('booking.consent', { business })}
      </Text>
    </View>
  );
}

function DoneView({ done, business, onAgain }: { done: Done; business: string; onAgain: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const body =
    done.kind === 'quote'
      ? tr('booking.quoteSentBody', { business, contact: done.contact })
      : tr(done.kind === 'booked' ? 'booking.bookedBody' : 'booking.sentBody', { business, summary: done.summary, contact: done.contact });
  return (
    <View style={[styles.done, { backgroundColor: t.tile, borderColor: t.grout }]} accessibilityLiveRegion="polite">
      <View style={[styles.doneMark, { backgroundColor: t.cobalt }]}>
        <Icon name="check" size={30} color={t.cobaltInk} strokeWidth={2.6} />
      </View>
      <Text variant="h1" accessibilityRole="header">
        {tr(done.kind === 'booked' ? 'booking.bookedTitle' : 'booking.sentTitle')}
      </Text>
      <Text variant="bodyLg">{body}</Text>
      <Button kind="ghost" label={tr('booking.again')} onPress={onAgain} />
    </View>
  );
}

function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="h1" accessibilityRole="header">
        {title}
      </Text>
      <Text tone="muted" style={{ fontSize: 15.5 }}>
        {sub}
      </Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', paddingHorizontal: GUTTER, paddingBottom: 6 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  scroll: { flexGrow: 1, alignItems: 'center', paddingHorizontal: GUTTER, paddingTop: 22 },
  column: { width: '100%', maxWidth: COLUMN - GUTTER * 2 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  monogram: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 14, minHeight: 64 },
  radio: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeRow: { flexDirection: 'row', gap: 8 },
  timeChip: { flex: 1, minHeight: 48, borderRadius: radius.sm, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  timePad: { borderColor: 'transparent' }, // same box as a chip, so the last row lines up
  problem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  done: { borderRadius: radius.xl, borderWidth: 1, padding: 22, gap: 14 },
  doneMark: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
