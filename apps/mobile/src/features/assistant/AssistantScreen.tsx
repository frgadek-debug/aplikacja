import type { TFunction } from 'i18next';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { inspectionTrackRecord } from '../../data/demo';
import { priceLabel } from '../../i18n/format';
import { slugify } from '../../state/booking';
import { useApp } from '../../state/store';
import { CHANNELS, RULES, type Autonomy, type BusinessInfo, type ChannelMode, type RuleId, type StyleSettings } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, radius } from '../../theme/tokens';
import { Bubble } from '../../ui/Bubble';
import { Button } from '../../ui/Button';
import { Segmented, Switch } from '../../ui/Controls';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Header, Inset, Screen, SectionHeader } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { ChannelModePicker } from './ChannelModePicker';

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
      <Inset style={{ gap: 14 }}>
        <SectionHeader title={tr('assistant.channelsTitle')} />
        <ChannelList />
      </Inset>
      <Inset style={{ gap: 14 }}>
        <SectionHeader title={tr('booking.settingsTitle')} />
        <BookingPageSettings />
      </Inset>
      <Inset style={{ gap: 14 }}>
        <SectionHeader title={tr('assistant.rulesTitle')} />
        <RuleList />
      </Inset>
      <Inset style={{ gap: 14 }}>
        <SectionHeader title={tr('assistant.styleTitle')} />
        <StyleEditor />
      </Inset>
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

function ChannelList() {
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
function BookingPageSettings() {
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

function RuleList() {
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

function StyleEditor() {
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

const styles = StyleSheet.create({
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
