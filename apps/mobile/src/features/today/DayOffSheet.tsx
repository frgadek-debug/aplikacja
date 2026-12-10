import { formatTime } from '@terminai/core';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { range, relativeDay, shortDay } from '../../i18n/format';
import { Sheet } from '../../overlay/Sheet';
import { SheetHeader } from '../../overlay/SheetHeader';
import { planDayOff, type DayOffItem } from '../../state/dayOff';
import { useApp } from '../../state/store';
import { useUi } from '../../state/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { GUTTER, radius } from '../../theme/tokens';
import { Bubble } from '../../ui/Bubble';
import { Button } from '../../ui/Button';
import { GroutList } from '../../ui/Grout';
import { LinkButton } from '../../ui/LinkButton';
import { Text } from '../../ui/Text';

/** "Wypadło mi": every client of today gets an apology and two new times; the owner sends it all at once. */
export function DayOffSheet() {
  const { t: tr } = useTranslation();
  const close = useUi((s) => s.closeSheet);
  const toast = useUi((s) => s.showToast);
  const takeDayOff = useApp((s) => s.takeDayOff);
  const events = useApp((s) => s.events);
  const business = useApp((s) => s.business);
  const settings = useApp((s) => s.settings);
  const clock = useApp((s) => s.clock);
  const plan = useMemo(() => planDayOff(clock.date, events, business, settings, clock), [events, business, settings, clock]);
  const titleId = 'day-off-title';

  const send = () => {
    const n = takeDayOff(clock.date);
    close();
    if (n) toast(tr('dayOff.done', { count: n }), true);
  };

  return (
    <Sheet
      onClose={close}
      labelledBy={titleId}
      header={<SheetHeader title={tr('dayOff.title')} titleId={titleId} iconLabel={tr('hub.back')} onIcon={close} />}
      footer={
        plan.length ? (
          <View style={{ gap: 8 }}>
            <Button kind="primary" large icon="send" label={tr('dayOff.send', { count: plan.length })} onPress={send} />
            <Button kind="ghost" label={tr('dayOff.cancel')} onPress={close} />
          </View>
        ) : undefined
      }
    >
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
        <Text tone="muted" style={{ fontSize: 15.5 }}>
          {plan.length ? tr('dayOff.sub') : tr('dayOff.none')}
        </Text>
        {plan.length > 0 && (
          <GroutList>
            {plan.map((item) => (
              <ItemRow key={item.event.id} item={item} />
            ))}
          </GroutList>
        )}
      </ScrollView>
    </Sheet>
  );
}

function ItemRow({ item }: { item: DayOffItem }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const clock = useApp((s) => s.clock);
  const [open, setOpen] = useState(false);
  const e = item.event;
  return (
    <View style={styles.row}>
      <View style={{ gap: 2 }}>
        <Text variant="strong">{e.client?.name}</Text>
        <Text variant="small" tone="muted">
          {`${e.title}. ${tr('dayOff.was', { when: `${relativeDay(e.date, clock.date)} ${range(e.start, e.end)}` })}`}
        </Text>
      </View>
      {item.slots.length ? (
        <View style={{ gap: 8 }}>
          <Text variant="label" tone="muted">
            {tr('dayOff.offered')}
          </Text>
          <View style={styles.slots}>
            {item.slots.map((s) => (
              <View key={`${s.date}-${s.start}`} style={[styles.slot, { borderColor: t.cobalt }]}>
                <Text variant="strong" tone="cobalt" tabular style={{ fontSize: 15 }}>
                  {`${shortDay(s.date)}, ${formatTime(s.start)}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <Text variant="small" tone="chalk">
          {tr('dayOff.noSlots')}
        </Text>
      )}
      <View style={{ alignItems: 'flex-start' }}>
        <LinkButton label={tr(open ? 'dayOff.hideMessage' : 'dayOff.showMessage')} onPress={() => setOpen(!open)} />
      </View>
      {open && <Bubble kind="owner" text={item.text} />}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: GUTTER, paddingTop: 4, gap: 18 },
  row: { paddingVertical: 14, paddingHorizontal: 14, gap: 12 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { minHeight: 44, borderRadius: radius.sm, borderWidth: 1.5, borderStyle: 'dashed', paddingHorizontal: 12, justifyContent: 'center' },
});
