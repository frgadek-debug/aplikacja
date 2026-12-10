import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { hoursText } from '../../i18n/format';
import { slugify } from '../../state/booking';
import { useApp } from '../../state/store';
import { CHANNELS, RULES } from '../../state/types';
import { useUi, type SettingsSection } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { GroutList } from '../../ui/Grout';
import { Icon, type IconName } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Inset, SectionHeader } from '../../ui/Screen';
import { Text } from '../../ui/Text';

const SECTIONS: { id: SettingsSection; icon: IconName }[] = [
  { id: 'business', icon: 'shop' },
  { id: 'prices', icon: 'tag' },
  { id: 'knowledge', icon: 'book' },
  { id: 'reminders', icon: 'clock' },
  { id: 'quickReplies', icon: 'send' },
  { id: 'channels', icon: 'inbox' },
  { id: 'booking', icon: 'web_form' },
  { id: 'rules', icon: 'lock' },
  { id: 'style', icon: 'tune' },
];

export function sectionTitle(section: SettingsSection, tr: TFunction): string {
  switch (section) {
    case 'business':
      return tr('business.title');
    case 'prices':
      return tr('prices.title');
    case 'knowledge':
      return tr('knowledge.title');
    case 'channels':
      return tr('hub.channels');
    case 'booking':
      return tr('booking.settingsTitle');
    case 'reminders':
      return tr('reminders.settingsTitle');
    case 'quickReplies':
      return tr('quickReplies.title');
    case 'rules':
      return tr('hub.rules');
    case 'style':
      return tr('hub.style');
  }
}

/** Current value of each group in a few words, so the owner sees the setup without opening anything. */
function useSummaries(): Record<SettingsSection, string> {
  const { t: tr } = useTranslation();
  const settings = useApp((s) => s.settings);
  const inspections = useApp((s) => !!s.business.booking.windowsByTag.inspection);
  const profile = useApp((s) => s.business.profile);
  const hours = useApp((s) => s.business.workingHours);
  const own = CHANNELS.filter((c) => settings.channelModes[c] !== 'inherit').length;
  const rules = RULES.filter((r) => r.id !== 'inspection_windows' || inspections);
  return {
    business: hoursText(hours) || tr('business.summary'),
    prices: tr('prices.summary', { count: profile.services.length }),
    knowledge: tr('knowledge.summary', { count: profile.faq.length }),
    channels: own ? tr('hub.channelsOwn', { count: own }) : tr('hub.channelsSame'),
    booking: settings.bookingPage.enabled ? tr('booking.link', { slug: slugify(profile.name) }) : tr('hub.bookingOff'),
    reminders: settings.reminders.dayBefore ? tr('reminders.summaryOn') : tr('reminders.summaryOff'),
    quickReplies: tr('quickReplies.summary', { count: settings.quickReplies.length }),
    rules: tr('hub.rulesSummary', { on: rules.filter((r) => settings.rules[r.id]).length, total: rules.length }),
    style: tr('hub.styleSummary', { form: tr(`assistant.forms.${settings.style.form}`), length: tr(`assistant.lengths.${settings.style.length}`).toLocaleLowerCase('pl') }),
  };
}

/** The Asystent settings as a short list; each group opens in a sheet. */
export function SettingsHub() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const openSheet = useUi((s) => s.openSheet);
  const summaries = useSummaries();
  return (
    <Inset style={{ gap: 14 }}>
      <SectionHeader title={tr('hub.title')} />
      <GroutList>
        {SECTIONS.map(({ id, icon }) => (
          <Press key={id} accessibilityRole="button" onPress={() => openSheet({ type: 'settings', section: id })} style={styles.row}>
            <View style={[styles.icon, { backgroundColor: t.tile2 }]}>
              <Icon name={icon} size={20} color={t.ink} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text variant="strong">{sectionTitle(id, tr)}</Text>
              <Text variant="small" tone="muted" numberOfLines={1}>
                {summaries[id]}
              </Text>
            </View>
            <Icon name="right" size={20} color={t.muted} />
          </Press>
        ))}
      </GroutList>
    </Inset>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 64 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
