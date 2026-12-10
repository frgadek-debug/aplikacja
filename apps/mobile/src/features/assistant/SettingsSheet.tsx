import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';
import { Sheet } from '../../overlay/Sheet';
import { SheetHeader } from '../../overlay/SheetHeader';
import { useUi, type SettingsSection } from '../../state/ui';
import { GUTTER } from '../../theme/tokens';
import { BookingPageSettings, ChannelList, QuickRepliesEditor, RemindersSettings, RuleList, StyleEditor } from './sections';
import { sectionTitle } from './SettingsHub';

const BODY: Record<SettingsSection, () => React.JSX.Element> = {
  channels: ChannelList,
  booking: BookingPageSettings,
  reminders: RemindersSettings,
  quickReplies: QuickRepliesEditor,
  rules: RuleList,
  style: StyleEditor,
};

/** One group of Asystent settings in a sheet, so the Asystent screen stays a short list. */
export function SettingsSheet({ section }: { section: SettingsSection }) {
  const { t: tr } = useTranslation();
  const close = useUi((s) => s.closeSheet);
  const Body = BODY[section];
  const titleId = `settings-${section}-title`;
  return (
    <Sheet onClose={close} labelledBy={titleId} header={<SheetHeader title={sectionTitle(section, tr)} titleId={titleId} iconLabel={tr('hub.back')} onIcon={close} />}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Body />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: GUTTER, paddingTop: 4, paddingBottom: 32 },
});
