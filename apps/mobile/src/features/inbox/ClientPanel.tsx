import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '../../state/store';
import type { Conversation } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../../ui/Button';
import { Switch } from '../../ui/Controls';
import { Field } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';

/**
 * A quiet strip under the conversation header: what the AI should know about this client (doc 7.2, item 10)
 * and the switch that marks a private contact. Collapsed it is one line; tapped it opens the note editor.
 */
export function ClientPanel({ conversation: c }: { conversation: Conversation }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const setNote = useApp((s) => s.setClientNote);
  const setPrivate = useApp((s) => s.setPrivate);
  const toast = useUi((s) => s.showToast);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(c.aiNote ?? '');
  const isPrivate = c.intent === 'private';

  const toggle = () => {
    if (!open) setDraft(c.aiNote ?? '');
    setOpen(!open);
  };
  const save = () => {
    setNote(c.id, draft);
    setOpen(false);
    if (draft.trim() !== (c.aiNote ?? '')) toast(tr('client.noteSaved'));
  };

  return (
    <View style={[styles.wrap, { borderTopColor: t.grout, backgroundColor: open ? t.tile2 : 'transparent' }]}>
      <Press
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={c.aiNote ? `${tr('client.noteLabel')}: ${c.aiNote}` : tr('client.noteEmpty')}
        onPress={toggle}
        style={styles.strip}
      >
        <Icon name={isPrivate ? 'lock' : 'book'} size={18} color={isPrivate ? t.muted : t.cobalt} />
        <Text variant="small" numberOfLines={1} style={{ flex: 1 }}>
          {isPrivate ? (
            <Text variant="small" tone="muted">
              {tr('client.private')}
              {c.aiNote ? `. ${c.aiNote}` : ''}
            </Text>
          ) : open ? (
            <Text variant="small" tone="cobalt" weight="semibold">
              {tr('client.noteLabel')}
            </Text>
          ) : c.aiNote ? (
            <>
              <Text variant="small" tone="cobalt" weight="semibold">
                {tr('client.noteLabel')}:{' '}
              </Text>
              <Text variant="small">{c.aiNote}</Text>
            </>
          ) : (
            <Text variant="small" tone="muted">
              {tr('client.noteEmpty')}
            </Text>
          )}
        </Text>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="right" size={18} color={t.muted} />
        </View>
      </Press>
      {open && (
        <View style={styles.body}>
          <Field
            label={tr('client.noteField')}
            hint={tr('client.noteHint')}
            placeholder={tr('client.notePlaceholder')}
            value={draft}
            onChangeText={setDraft}
            multiline
            maxLength={300}
          />
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="strong">{tr('client.private')}</Text>
              <Text variant="small" tone="muted">
                {tr('client.privateBody')}
              </Text>
            </View>
            <Switch
              label={tr('client.private')}
              value={isPrivate}
              onChange={(on) => {
                setPrivate(c.id, on);
                toast(tr(on ? 'client.privateOn' : 'client.privateOff'), true);
              }}
            />
          </View>
          <Button kind="primary" label={tr('client.noteSave')} onPress={save} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 18 },
  body: { paddingHorizontal: 18, paddingBottom: 16, paddingTop: 4, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
