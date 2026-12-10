import { formatTime } from '@terminai/core';
import type { TFunction } from 'i18next';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { shortDay, stampLong } from '../../i18n/format';
import { Sheet } from '../../overlay/Sheet';
import { SheetHeader } from '../../overlay/SheetHeader';
import { caseDecision, ownerChecks, type CaseInput } from '../../state/agent';
import { useCaseSlots, useConversation } from '../../state/hooks';
import { draftText, useApp } from '../../state/store';
import type { PendingCase } from '../../state/types';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts, radius } from '../../theme/tokens';
import { Bubble } from '../../ui/Bubble';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { LinkButton } from '../../ui/LinkButton';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { DayRuler } from './DayRuler';
import { slotExplanation, slotNote } from './slotText';

const REJECT_REASONS = ['time', 'tone', 'not_my_work', 'too_long', 'other'] as const;
const VISIBLE_SLOTS = 2;

/** Approval card (doc 5.4): what the client wants, the proposed time and the reply, one tap to send. */
export function CaseSheet({ caseId }: { caseId: string }) {
  const c = useApp((s) => s.cases.find((x) => x.id === caseId));
  const close = useUi((s) => s.closeSheet);
  // The case disappears after approval or rejection; the sheet closes with it.
  if (!c) return null;
  return <CaseSheetBody c={c} onClose={close} />;
}

function CaseSheetBody({ c, onClose }: { c: PendingCase; onClose: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const v = useConversation(c.conversationId);
  const today = useApp((s) => s.clock.date);
  const events = useApp((s) => s.events);
  const conversations = useApp((s) => s.conversations);
  const settings = useApp((s) => s.settings);
  const business = useApp((s) => s.business);
  const selectSlot = useApp((s) => s.selectSlot);
  const setDraftText = useApp((s) => s.setDraftText);
  const approve = useApp((s) => s.approveCase);
  const reject = useApp((s) => s.rejectCase);
  const openSheet = useUi((s) => s.openSheet);
  const toast = useUi((s) => s.showToast);
  const slots = useCaseSlots(c);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);

  if (!v) return null;
  const channel = tr(`channels.${v.channel}`);
  const complaint = c.intent === 'complaint';
  const slot = slots[c.selected] ?? slots[0];
  const text = draftText(c, slot, settings.draftDisclosure, business);
  const caseInput: CaseInput = { business, c, conversation: v, conversations, settings, slots, selected: slot, text };
  const waits = waitingLine(caseInput, tr);
  const issues = ownerChecks({ ...caseInput, text: editing ? editValue : text });
  const lastClient = [...v.messages].reverse().find((m) => m.author === 'client');
  const shown = showAll ? slots : slots.slice(0, VISIBLE_SLOTS);
  const prevEnd = slot ? events.filter((e) => e.date === slot.date && e.end <= slot.start).sort((a, b) => b.end - a.end)[0]?.end : undefined;

  if (rejecting) {
    return (
      <Sheet
        animate={false}
        onClose={onClose}
        labelledBy="case-title"
        header={<SheetHeader titleId="case-title" icon="back" iconLabel={tr('case.back')} onIcon={() => setRejecting(false)} title={tr('case.rejectTitle')} sub={tr('case.rejectSub')} />}
      >
        <View style={styles.body}>
          <View style={styles.reasons}>
            {REJECT_REASONS.map((r) => (
              <Chip
                key={r}
                label={tr(`case.rejectReasons.${r}`)}
                onPress={() => {
                  reject(c.id, r);
                  onClose();
                  toast(tr('toast.rejected', { reason: tr(`case.rejectReasons.${r}`).toLowerCase() }), true);
                }}
              />
            ))}
          </View>
          <Text variant="small" tone="muted">
            {tr('case.rejectHint')}
          </Text>
        </View>
      </Sheet>
    );
  }

  const saveEdit = () => {
    const next = editValue.trim();
    setDraftText(c.id, next && next !== draftText({ ...c, editedText: null }, slot, settings.draftDisclosure, business).trim() ? editValue : null);
    setEditing(false);
  };

  return (
    <Sheet
      onClose={onClose}
      labelledBy="case-title"
      header={
        <SheetHeader
          titleId="case-title"
          iconLabel={tr('case.close')}
          onIcon={onClose}
          title={v.clientName}
          sub={[channel, v.clientNote.toLowerCase()].filter(Boolean).join(', ')}
        />
      }
      footer={
        editing ? (
          <Button kind="primary" large label={tr('case.saveText')} onPress={saveEdit} />
        ) : (
          <>
            <Button
              kind="primary"
              large
              icon="send"
              label={tr('case.send', { channel })}
              onPress={() => {
                if (!slot) return;
                approve(c.id, slot);
                if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onClose();
                toast(tr('toast.sent', { channel, name: v.clientName }), true);
              }}
              style={!slot && { opacity: 0.4 }}
            />
            <View style={styles.row2}>
              <Button kind="ghost" label={tr('case.reject')} style={{ flex: 1 }} onPress={() => setRejecting(true)} />
              <Button kind="ghost" label={tr('case.replySelf')} style={{ flex: 1 }} onPress={() => openSheet({ type: 'conversation', id: v.id, focusComposer: true })} />
            </View>
          </>
        )
      }
    >
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {lastClient && <Bubble kind="client" text={lastClient.text} meta={stampLong(lastClient.at, today)} />}

        <View style={[styles.read, { borderLeftColor: complaint ? t.chalk : t.cobalt }]}>
          <Text variant="label" tone={complaint ? 'chalk' : 'cobalt'}>
            {tr(`intents.${c.intent}`)}
          </Text>
          <Text>{c.summary}</Text>
          <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
            {tr(`confidence.${c.confidence}`)}
          </Text>
          {waits && (
            <Text variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
              {waits}
            </Text>
          )}
        </View>

        {complaint && (
          <View style={[styles.warn, { backgroundColor: t.chalkSoft }]}>
            <Icon name="alert" size={20} color={t.chalk} />
            <Text style={{ flex: 1, fontSize: 15 }}>{tr('case.complaintWarn')}</Text>
          </View>
        )}

        <View style={styles.blk}>
          <Text variant="label" tone="muted" style={{ fontSize: 15 }} accessibilityRole="header">
            {tr(`case.slotTitle.${c.proposal.kind}`)}
          </Text>
          {slot ? (
            <>
              <DayRuler slot={slot} events={events} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}
                style={{ marginHorizontal: -18 }}
                accessibilityRole="radiogroup"
                accessibilityLabel={tr('case.slotGroup')}
              >
                {shown.map((s, i) => {
                  const on = slots[c.selected] === s || (i === 0 && !slots[c.selected]);
                  return (
                    <Press
                      key={`${s.date}-${s.start}`}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => selectSlot(c.id, slots.indexOf(s))}
                      style={[styles.slot, on ? { backgroundColor: t.cobaltSoft, borderColor: t.cobalt, borderWidth: 2 } : { backgroundColor: t.tile, borderColor: t.grout }]}
                    >
                      <Text tabular style={{ fontFamily: fonts.semibold, fontSize: 15 }}>
                        {shortDay(s.date)}, {formatTime(s.start)}–{formatTime(s.end)}
                      </Text>
                      <Text variant="caption" tone="muted" numberOfLines={1}>
                        {slotNote(s)}
                      </Text>
                    </Press>
                  );
                })}
                {slots.length > VISIBLE_SLOTS && (
                  <Press accessibilityRole="button" onPress={() => setShowAll(!showAll)} style={[styles.slot, { borderColor: t.grout, justifyContent: 'center' }]}>
                    <Text variant="label" tone="cobalt">
                      {showAll ? tr('case.fewerSlots') : tr('case.moreSlots', { count: slots.length - VISIBLE_SLOTS })}
                    </Text>
                  </Press>
                )}
              </ScrollView>
            </>
          ) : (
            <View style={[styles.warn, { backgroundColor: t.tile2 }]}>
              <Text style={{ flex: 1, fontSize: 15 }}>{tr('case.noSlots')}</Text>
            </View>
          )}
        </View>

        <View style={styles.blk}>
          <View style={styles.hrow}>
            <Text variant="label" tone="muted" style={{ fontSize: 15 }} accessibilityRole="header">
              {tr('case.replyTitle')}
            </Text>
            {!editing && (
              <LinkButton
                label={tr('case.edit')}
                onPress={() => {
                  setEditValue(text);
                  setEditing(true);
                }}
              />
            )}
          </View>
          {editing ? (
            <TextInput
              accessibilityLabel={tr('case.draftLabel')}
              value={editValue}
              onChangeText={setEditValue}
              multiline
              autoFocus
              textAlignVertical="top"
              style={[styles.input, { backgroundColor: t.tile, borderColor: t.cobalt, color: t.ink }]}
            />
          ) : (
            <Bubble kind="owner" text={text} />
          )}
          {c.editedText !== null && !editing && (
            <Text variant="small" tone="muted">
              {tr('case.editedHint')}
            </Text>
          )}
          {issues.length > 0 && (
            <View style={[styles.warn, { backgroundColor: t.chalkSoft }]} accessibilityLiveRegion="polite">
              <Icon name="alert" size={20} color={t.chalk} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="strong" style={{ fontSize: 15 }}>
                  {tr('case.checkTitle')}
                </Text>
                {issues.map((i, n) => (
                  <Text key={`${i.code}-${n}`} style={{ fontSize: 15 }}>
                    {tr(`case.checks.${i.code}`, { detail: i.detail })}
                  </Text>
                ))}
              </View>
            </View>
          )}
        </View>

        <View style={[styles.details, { backgroundColor: t.tile2 }]}>
          <Press accessibilityRole="button" accessibilityState={{ expanded: whyOpen }} onPress={() => setWhyOpen(!whyOpen)} style={styles.summary}>
            <Text variant="strong">{tr('case.why')}</Text>
            <Text style={{ fontSize: 20, color: t.muted }}>{whyOpen ? '–' : '+'}</Text>
          </Press>
          {whyOpen && (
            <Text tone="muted" style={{ fontSize: 15, paddingBottom: 14 }}>
              {slot ? `${slotExplanation(slot, prevEnd)} ` : ''}
              {c.rationale}
            </Text>
          )}
        </View>
      </ScrollView>
    </Sheet>
  );
}

/**
 * "Czeka na ciebie, bo …": the decision engine's reasons with the current settings. Complaints
 * already have their own warning, so that reason is not repeated.
 */
function waitingLine(input: CaseInput, tr: TFunction): string | null {
  const { route } = caseDecision(input);
  if (route.kind === 'auto_send') return tr('case.autoNow');
  if (route.kind !== 'approval') return null;
  const reasons = route.reasons.filter((r) => r !== 'complaint_locked');
  if (reasons.length === 0) return null;
  const sentences = reasons.map((r, i) => {
    const sentence = tr(`case.holdReasons.${r}`);
    return i === 0 ? sentence : sentence.charAt(0).toUpperCase() + sentence.slice(1);
  });
  return `${tr('case.waitsTitle')} ${sentences.join(' ')}`;
}

const styles = StyleSheet.create({
  body: { paddingTop: 6, paddingHorizontal: 18, paddingBottom: 24, gap: 22 },
  read: { gap: 6, paddingLeft: 14, paddingVertical: 2, borderLeftWidth: 3 },
  warn: { flexDirection: 'row', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.md },
  blk: { gap: 10 },
  hrow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  slot: { borderRadius: radius.md, borderWidth: 1.5, paddingVertical: 10, paddingHorizontal: 14, minHeight: 56, maxWidth: 300 },
  input: { minHeight: 210, borderRadius: 16, borderWidth: 2, paddingVertical: 14, paddingHorizontal: 16, fontSize: 15.5, lineHeight: 23, fontFamily: fonts.regular },
  details: { borderRadius: radius.md, paddingHorizontal: 14 },
  summary: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row2: { flexDirection: 'row', gap: 8 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
