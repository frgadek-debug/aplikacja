import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { PendingCase } from '../../state/types';
import { useTheme } from '../../theme/ThemeProvider';
import { GUTTER } from '../../theme/tokens';
import { CaseCard } from './CaseCard';

const GAP = 10;
/** How much of the next card peeks in, hinting that the deck scrolls. */
const PEEK = 26;

/** The day's open cases as a swipeable deck of tiles. */
export function CaseDeck({ cases, width }: { cases: PendingCase[]; width: number }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const [index, setIndex] = useState(0);
  const single = cases.length === 1;
  const cardW = single ? width - GUTTER * 2 : width - GUTTER * 2 - PEEK;
  const step = cardW + GAP;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / step);
    if (i !== index) setIndex(Math.max(0, Math.min(cases.length - 1, i)));
  };

  return (
    <View style={{ gap: 12 }}>
      <ScrollView
        horizontal
        accessibilityLabel={tr('today.casesLabel')}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={{ paddingHorizontal: GUTTER, gap: GAP, paddingVertical: 4, alignItems: 'stretch' }}
      >
        {cases.map((c) => (
          <CaseCard key={c.id} c={c} width={cardW} />
        ))}
      </ScrollView>
      {!single && (
        <View style={styles.pager} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {cases.map((c, i) => (
            <View key={c.id} style={[styles.dot, i === index ? { width: 18, backgroundColor: t.ink } : { backgroundColor: t.grout }]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pager: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 2 },
});
