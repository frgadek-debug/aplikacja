import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { stampLong } from '../../i18n/format';
import { Sheet } from '../../overlay/Sheet';
import { SheetHeader } from '../../overlay/SheetHeader';
import { useConversation } from '../../state/hooks';
import { useApp } from '../../state/store';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/tokens';
import { Avatar } from '../../ui/Avatar';
import { Bubble } from '../../ui/Bubble';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';

export function ConversationSheet({ id, focusComposer }: { id: string; focusComposer?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const v = useConversation(id);
  const today = useApp((s) => s.clock.date);
  const pending = useApp((s) => s.cases.find((c) => c.conversationId === id));
  const send = useApp((s) => s.sendOwnerMessage);
  const close = useUi((s) => s.closeSheet);
  const openSheet = useUi((s) => s.openSheet);
  const toast = useUi((s) => s.showToast);
  const [draft, setDraft] = useState('');
  const input = useRef<TextInputInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  if (!v) return null;
  const channel = tr(`channels.${v.channel}`);
  const isSpam = v.intent === 'spam';

  const submit = () => {
    const text = draft.trim();
    if (!text) {
      input.current?.focus();
      return;
    }
    send(v.id, text);
    setDraft('');
    toast(tr('toast.sentPlain', { channel }), true);
  };

  return (
    <Sheet
      onClose={close}
      labelledBy="conv-title"
      header={
        <SheetHeader
          titleId="conv-title"
          iconLabel={tr('case.close')}
          onIcon={close}
          avatar={<Avatar initials={v.initials} channel={v.channel} />}
          title={v.clientName}
          sub={`${channel}, ${v.clientNote.toLowerCase()}`}
        />
      }
      footer={
        isSpam ? undefined : (
          <View style={styles.composer}>
            <TextInput
              ref={input}
              accessibilityLabel={tr('conversation.yourReply')}
              placeholder={v.channel === 'web_form' ? tr('conversation.placeholderForm') : tr('conversation.placeholder', { channel })}
              placeholderTextColor={t.muted}
              value={draft}
              onChangeText={setDraft}
              multiline
              autoFocus={focusComposer}
              style={[styles.input, { borderColor: t.grout, color: t.ink, backgroundColor: t.tile }]}
            />
            <Press accessibilityRole="button" accessibilityLabel={tr('conversation.send')} onPress={submit} style={[styles.send, { backgroundColor: t.cobalt }]}>
              <Icon name="send" size={20} color={t.cobaltInk} strokeWidth={2} />
            </Press>
          </View>
        )
      }
    >
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled"
      >
        {v.messages.map((m, i) => {
          const when = stampLong(m.at, today);
          const meta = m.author === 'ai' ? tr('conversation.sentByAi', { time: when }) : m.author === 'owner' ? tr('conversation.you', { time: when }) : when;
          return <Bubble key={i} kind={m.author} text={m.text} meta={meta} />;
        })}
        {v.status === 'skipped' && (
          <View style={[styles.note, { borderLeftColor: t.grout }]}>
            <Text>{tr(isSpam ? 'conversation.spam' : 'conversation.private')}</Text>
          </View>
        )}
        {pending && (
          <Button kind="primary" label={tr('conversation.seeProposal')} style={{ marginTop: 12 }} onPress={() => openSheet({ type: 'case', id: pending.id })} />
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 6, paddingHorizontal: 18, paddingBottom: 24, gap: 10 },
  note: { marginTop: 10, paddingLeft: 14, borderLeftWidth: 3 },
  composer: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  input: { flex: 1, minHeight: 48, maxHeight: 140, borderWidth: 1.5, borderRadius: 24, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 12, fontSize: 15.5, fontFamily: fonts.regular },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
