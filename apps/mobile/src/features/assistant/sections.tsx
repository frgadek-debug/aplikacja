import type { TFunction } from 'i18next';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { formatTime } from '@terminai/core';
import { priceLabel, relativeDay } from '../../i18n/format';
import { slugify } from '../../state/booking';
import { upcomingMessages, reminderText } from '../../state/reminders';
import { useApp } from '../../state/store';
import { CHANNELS, RULES, type Autonomy, type BusinessInfo, type CalendarEvent, type ChannelMode, type RuleId, type StyleSettings } from '../../state/types';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { Bubble } from '../../ui/Bubble';
import { Button } from '../../ui/Button';
import { Segmented, Switch } from '../../ui/Controls';
import { Field } from '../../ui/Field';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { ChannelModePicker } from './ChannelModePicker';

/**
 * The Asystent settings, each shown in its own sheet from the list on the Asystent screen.
 */

interface Level {
  short: string;
  name: string;
  body: string;
}

export function ChannelList() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const settings = useApp((s) => s.settings);
  const setMode = useApp((s) => s.setChannelMode);
  const levels = tr('assistant.levels', { returnObjects: true }) as Level[];
  return (
    <GroutList>
      {CHANNELS.map((ch) => {
        const mode = settings.channelModes[ch];
        return (
          <View key={ch} style={styles.li}>
            <View style={[styles.chIcon, { backgroundColor: t.tile2 }]}>
              <Icon name={ch} size={20} color={t.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="strong">{tr(`channels.${ch}`)}</Text>
              <Text variant="small" tone="muted">
                {mode === 'inherit' ? levels[settings.autonomy]!.short : tr('assistant.channelModes.custom')}
              </Text>
            </View>
            <ChannelModePicker
              label={tr(`channels.${ch}`)}
              value={mode}
              options={[['inherit', tr('assistant.channelModes.inherit')], ...levels.map((l, i) => [i as Autonomy, l.short] as [ChannelMode, string])]}
              onChange={(m) => setMode(ch, m)}
            />
          </View>
        );
      })}
    </GroutList>
  );
}

/** The public booking page (doc 5.9): on or off, instant or held for the owner, and the link. */
export function BookingPageSettings() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const page = useApp((s) => s.settings.bookingPage);
  const set = useApp((s) => s.setBookingPage);
  const name = useApp((s) => s.business.profile.name);
  const quote = useApp((s) => s.business.profile.industry === 'trades');
  return (
    <GroutList>
      <View style={styles.li}>
        <View style={{ flex: 1 }}>
          <Text variant="strong">{tr(quote ? 'booking.settingsOnQuote' : 'booking.settingsOn')}</Text>
          <Text variant="small" tone="muted">
            {tr(quote ? 'booking.settingsQuoteBody' : 'booking.settingsOnBody')}
          </Text>
        </View>
        <Switch label={tr(quote ? 'booking.settingsOnQuote' : 'booking.settingsOn')} value={page.enabled} onChange={(enabled) => set({ enabled })} />
      </View>
      {page.enabled && !quote && (
        <View style={styles.li}>
          <View style={{ flex: 1 }}>
            <Text variant="strong">{tr('booking.settingsInstant')}</Text>
            <Text variant="small" tone="muted">
              {tr('booking.settingsInstantBody')}
            </Text>
          </View>
          <Switch label={tr('booking.settingsInstant')} value={page.instant} onChange={(instant) => set({ instant })} />
        </View>
      )}
      {page.enabled && (
        <View style={[styles.li, { flexWrap: 'wrap' }]}>
          <Text selectable variant="strong" style={{ flex: 1, minWidth: 160, color: t.cobalt }}>
            {tr('booking.link', { slug: slugify(name) })}
          </Text>
          <Button label={tr('booking.open')} onPress={() => router.push('/book')} />
        </View>
      )}
    </GroutList>
  );
}

export function RuleList() {
  const { t: tr } = useTranslation();
  const rules = useApp((s) => s.settings.rules);
  const toggle = useApp((s) => s.toggleRule);
  // Inspection windows only exist for trades; elsewhere the price rule has no inspection to offer.
  const inspections = useApp((s) => !!s.business.booking.windowsByTag.inspection);
  const body = (id: RuleId) => (id === 'price_ranges' && !inspections ? tr('assistant.rules.price_ranges.bodyGeneric') : tr(`assistant.rules.${id}.body`));
  return (
    <GroutList>
      {RULES.filter((r) => r.id !== 'inspection_windows' || inspections).map((r) => (
        <View key={r.id} style={styles.li}>
          <View style={{ flex: 1 }}>
            <Text variant="strong">{tr(`assistant.rules.${r.id}.title`)}</Text>
            <Text variant="small" tone="muted">
              {body(r.id)}
            </Text>
          </View>
          <Switch label={tr(`assistant.rules.${r.id}.title`)} value={rules[r.id]} disabled={r.locked} onChange={() => toggle(r.id)} />
        </View>
      ))}
    </GroutList>
  );
}

export function StyleEditor() {
  const { t: tr } = useTranslation();
  const style = useApp((s) => s.settings.style);
  const autonomy = useApp((s) => s.settings.autonomy);
  const setStyle = useApp((s) => s.setStyle);
  const disclosure = useApp((s) => s.settings.draftDisclosure);
  const business = useApp((s) => s.business);
  const setDisclosure = useApp((s) => s.setDraftDisclosure);
  const aiSends = autonomy >= 2;
  const aiSigned = aiSends || disclosure;
  const field = <K extends keyof StyleSettings>(key: K, label: string, options: [StyleSettings[K], string][]) => (
    <View style={styles.fld}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <Segmented value={style[key]} options={options} onChange={(v) => setStyle({ [key]: v } as Partial<StyleSettings>)} />
    </View>
  );
  return (
    <GroutList>
      {field('form', tr('assistant.form'), [
        ['formal', tr('assistant.forms.formal')],
        ['informal', tr('assistant.forms.informal')],
        ['mirror', tr('assistant.forms.mirror')],
      ])}
      {field('length', tr('assistant.length'), [
        ['short', tr('assistant.lengths.short')],
        ['normal', tr('assistant.lengths.normal')],
        ['detailed', tr('assistant.lengths.detailed')],
      ])}
      {field('emoji', tr('assistant.emoji'), [
        ['never', tr('assistant.emojis.never')],
        ['sparingly', tr('assistant.emojis.sparingly')],
      ])}
      <View style={styles.fld}>
        <Text variant="label" tone="muted">
          {tr(business.demo ? 'assistant.previewLabel' : 'assistant.previewLabelGeneric')}
        </Text>
        <Bubble kind={aiSends ? 'ai' : 'owner'} text={stylePreview(style, aiSigned, business, tr)} />
        <Text variant="small" tone="muted">
          {tr(aiSends ? 'assistant.aiSignsHint' : 'assistant.ownerSignsHint')}
          {style.form === 'mirror' ? tr('assistant.mirrorHint') : ''}
        </Text>
      </View>
      <View style={styles.li}>
        <View style={{ flex: 1 }}>
          <Text variant="strong">{tr('assistant.disclosureTitle')}</Text>
          <Text variant="small" tone="muted">
            {aiSends ? tr('assistant.disclosureLocked') : disclosure ? tr('assistant.disclosureOn', { signature: business.profile.aiSignature }) : tr('assistant.disclosureOff')}
          </Text>
        </View>
        <Switch label={tr('assistant.disclosureTitle')} value={aiSigned} disabled={aiSends} onChange={setDisclosure} />
      </View>
    </GroutList>
  );
}

/**
 * Preview of a typical answer in the chosen style. The real text comes from the AI using the style
 * guide. The demo tiler gets his own wording; other businesses get one built from their price list.
 */
function stylePreview(style: StyleSettings, aiSigned: boolean, business: BusinessInfo, tr: TFunction): string {
  const informal = style.form === 'informal';
  const signature = aiSigned ? business.profile.aiSignature : business.profile.ownerSignature;
  let text: string;
  if (business.demo) {
    text = tr(informal ? 'assistant.preview.informalOpen' : 'assistant.preview.formalOpen') + tr('assistant.preview.core');
    if (style.length !== 'short') text += tr(informal ? 'assistant.preview.informalMore' : 'assistant.preview.formalMore');
    if (style.length === 'detailed') text += tr('assistant.preview.detail');
  } else {
    const services = business.profile.services;
    const priced = services.find((s) => s.price.type !== 'free' && s.price.type !== 'quote') ?? services[0];
    text = tr(informal ? 'assistant.previewGeneric.informalOpen' : 'assistant.previewGeneric.formalOpen');
    if (priced) text += tr('assistant.previewGeneric.core', { service: priced.name, price: priceLabel(priced.price) });
    if (style.length !== 'short') text += tr('assistant.previewGeneric.more');
    if (style.length === 'detailed') text += tr('assistant.previewGeneric.detail');
  }
  if (style.emoji === 'sparingly') text += tr('assistant.preview.emoji');
  return `${text}\n\n${signature}`;
}


/** Reminders, confirmations and thank-you notes (doc 5.8), with what goes out next. */
export function RemindersSettings() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const r = useApp((s) => s.settings.reminders);
  const set = useApp((s) => s.setReminders);
  const events = useApp((s) => s.events);
  const clock = useApp((s) => s.clock);
  const business = useApp((s) => s.business);
  const planned = upcomingMessages(events, r, clock);
  const sample: CalendarEvent = {
    id: 'sample',
    date: clock.date,
    start: 15 * 60,
    end: 15 * 60 + 30,
    kind: 'visit',
    title: business.profile.services[0]?.name ?? tr('reminders.previewSample'),
    detail: '',
    place: null,
  };
  const row = (title: string, body: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={styles.li}>
      <View style={{ flex: 1 }}>
        <Text variant="strong">{title}</Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </View>
      <Switch label={title} value={value} onChange={onChange} />
    </View>
  );
  return (
    <View style={{ gap: 22 }}>
      <GroutList>
        {row(tr('reminders.dayBefore'), tr('reminders.dayBeforeBody'), r.dayBefore, (dayBefore) => set({ dayBefore }))}
        {row(tr('reminders.twoHours'), tr('reminders.twoHoursBody'), r.twoHours, (twoHours) => set({ twoHours }))}
        {row(tr('reminders.afterVisit'), tr('reminders.afterVisitBody'), r.afterVisit, (afterVisit) => set({ afterVisit }))}
        {r.afterVisit && (
          <View style={styles.fld}>
            <Field
              label={tr('reminders.reviewLink')}
              hint={tr('reminders.reviewLinkHint')}
              value={r.reviewLink}
              onChangeText={(reviewLink) => set({ reviewLink })}
              autoCapitalize="none"
              keyboardType="url"
              maxLength={120}
            />
          </View>
        )}
      </GroutList>
      {r.dayBefore && (
        <View style={{ gap: 10 }}>
          <Text variant="label" tone="muted">
            {tr('reminders.preview')}
          </Text>
          <Bubble kind="ai" text={reminderText(sample, business)} />
        </View>
      )}
      <View style={{ gap: 10 }}>
        <Text variant="label" tone="muted">
          {tr('reminders.planned')}
        </Text>
        {planned.length ? (
          <GroutList>
            {planned.map((m) => (
              <View key={`${m.eventId}-${m.kind}`} style={styles.li}>
                <View style={[styles.chIcon, { backgroundColor: t.cobaltSoft }]}>
                  <Icon name={m.kind === 'thanks' ? 'check' : 'clock'} size={18} color={t.cobalt} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="strong">{tr('reminders.plannedItem', { kind: tr(`reminders.kinds.${m.kind}`), name: m.clientName })}</Text>
                  <Text variant="small" tone="muted">
                    {`${relativeDay(m.at.date, clock.date)}, ${formatTime(m.at.minutes)}. ${m.title}`}
                  </Text>
                </View>
              </View>
            ))}
          </GroutList>
        ) : (
          <Text variant="small" tone="muted">
            {tr('reminders.plannedEmpty')}
          </Text>
        )}
      </View>
    </View>
  );
}

/** The owner's ready answers: shown under the reply box in every conversation. */
export function QuickRepliesEditor() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const list = useApp((s) => s.settings.quickReplies);
  const set = useApp((s) => s.setQuickReplies);
  const [draft, setDraft] = useState('');
  const add = () => {
    const text = draft.trim();
    if (!text || list.includes(text)) return;
    set([...list, text]);
    setDraft('');
  };
  return (
    <View style={{ gap: 18 }}>
      <Text tone="muted" style={{ fontSize: 15.5 }}>
        {tr('quickReplies.body')}
      </Text>
      {list.length > 0 && (
        <GroutList>
          {list.map((text) => (
            <View key={text} style={styles.li}>
              <Text style={{ flex: 1 }}>{text}</Text>
              <Press
                accessibilityRole="button"
                accessibilityLabel={tr('quickReplies.remove', { text })}
                onPress={() => set(list.filter((x) => x !== text))}
                style={[styles.remove, { backgroundColor: t.tile2 }]}
              >
                <Icon name="close" size={18} color={t.ink} />
              </Press>
            </View>
          ))}
        </GroutList>
      )}
      <View style={{ gap: 10 }}>
        <Field label={tr('quickReplies.newLabel')} placeholder={tr('quickReplies.newPlaceholder')} value={draft} onChangeText={setDraft} onSubmitEditing={add} maxLength={200} />
        <Button icon="plus" label={tr('quickReplies.add')} onPress={add} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  li: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 58 },
  chIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  fld: { gap: 8, padding: 14 },
  remove: { width: 48, height: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
