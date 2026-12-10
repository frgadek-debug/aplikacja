import type { AgentService, PriceSpec } from '@terminai/agent';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { durationLabel, priceLabel } from '../../i18n/format';
import { useApp } from '../../state/store';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { Button } from '../../ui/Button';
import { Chip, Switch } from '../../ui/Controls';
import { Field } from '../../ui/Field';
import { GroutList } from '../../ui/Grout';
import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { TimeStepper } from '../../ui/TimeStepper';
import { HoursEditor } from '../setup/HoursEditor';

/**
 * What the AI knows about the business (doc 5.10): profile and hours, the price list and the
 * answers to common questions. The AI quotes only from here and asks the owner about the rest.
 */

/** Name, phone, area and working hours. The name is saved when the field is left, so the signatures change once. */
export function BusinessProfileSettings() {
  const { t: tr } = useTranslation();
  const profile = useApp((s) => s.business.profile);
  const hours = useApp((s) => s.business.workingHours);
  const update = useApp((s) => s.updateProfile);
  const setHours = useApp((s) => s.setWorkingHours);
  const [name, setName] = useState(profile.name);
  // The sheet can close with the keyboard still up (no blur on Android), so a typed name is also saved on the way out.
  const typed = useRef<string | null>(null);
  const commitName = () => {
    const value = typed.current;
    typed.current = null;
    if (value === null) return;
    if (value.trim().length >= 2) update({ name: value });
    else setName(profile.name);
  };
  const commitOnClose = useRef(commitName);
  useEffect(() => {
    commitOnClose.current = commitName;
  });
  useEffect(() => () => commitOnClose.current(), []);
  return (
    <View style={{ gap: 26 }}>
      <View style={{ gap: 16 }}>
        <Field
          label={tr('business.name')}
          hint={tr('business.signature', { signature: profile.ownerSignature })}
          value={name}
          onChangeText={(value) => {
            typed.current = value;
            setName(value);
          }}
          onBlur={commitName}
          autoCapitalize="words"
          maxLength={60}
        />
        <Field
          label={tr('business.phone')}
          hint={tr('business.phoneHint')}
          placeholder={tr('business.phonePlaceholder')}
          value={profile.phone ?? ''}
          onChangeText={(phone) => update({ phone })}
          onBlur={() => update({ phone: profile.phone?.trim() ?? '' })}
          keyboardType="phone-pad"
          autoComplete="tel"
          maxLength={20}
        />
        <Field
          label={tr('business.address')}
          placeholder={tr('business.addressPlaceholder')}
          value={profile.address ?? ''}
          onChangeText={(address) => update({ address })}
          onBlur={() => update({ address: profile.address?.trim() ?? '' })}
          maxLength={80}
        />
      </View>
      <View style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <Text variant="strong">{tr('business.hours')}</Text>
          <Text variant="small" tone="muted">
            {tr('business.hoursHint')}
          </Text>
        </View>
        <HoursEditor hours={hours} onChange={setHours} />
      </View>
    </View>
  );
}

const PRICE_TYPES: PriceSpec['type'][] = ['fixed', 'from', 'range', 'quote', 'free'];
const DURATION_STEP = 15;
const digits = (v: string) => {
  const n = parseInt(v.replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : undefined;
};

/** The price list; each service opens in place. Changes are saved as the owner types. */
export function PriceListEditor() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const services = useApp((s) => s.business.profile.services);
  const trades = useApp((s) => s.business.profile.industry === 'trades');
  const save = useApp((s) => s.saveService);
  const [open, setOpen] = useState<string | null>(null);
  const add = () => {
    const service: AgentService = { id: `svc-${Date.now().toString(36)}`, name: tr('prices.newName'), durationMin: 60, onSite: trades, price: { type: 'fixed', min: 100 } };
    save(service);
    setOpen(service.id);
  };
  return (
    <View style={{ gap: 18 }}>
      <Text tone="muted" style={{ fontSize: 15.5 }}>
        {tr('prices.body')}
      </Text>
      <GroutList>
        {services.map((s) =>
          open === s.id ? (
            <ServiceForm key={s.id} service={s} last={services.length === 1} onDone={() => setOpen(null)} />
          ) : (
            <Press key={s.id} accessibilityRole="button" accessibilityLabel={tr('prices.edit', { name: s.name })} onPress={() => setOpen(s.id)} style={styles.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="strong">{s.name}</Text>
                <Text variant="small" tone="muted">
                  {`${durationLabel(s.durationMin)}, ${priceLabel(s.price)}`}
                </Text>
              </View>
              <Icon name="right" size={20} color={t.muted} />
            </Press>
          ),
        )}
      </GroutList>
      <Button icon="plus" label={tr('prices.add')} onPress={add} />
    </View>
  );
}

function ServiceForm({ service, last, onDone }: { service: AgentService; last: boolean; onDone: () => void }) {
  const { t: tr } = useTranslation();
  const save = useApp((s) => s.saveService);
  const remove = useApp((s) => s.removeService);
  const set = (patch: Partial<AgentService>) => save({ ...service, ...patch });
  const setPrice = (patch: Partial<PriceSpec>) => set({ price: { ...service.price, ...patch } });
  const p = service.price;
  const amount = (v: number | undefined) => (v === undefined ? '' : String(v));
  const priced = p.type === 'fixed' || p.type === 'from' || p.type === 'range';
  return (
    <View style={styles.form}>
      <Field label={tr('prices.name')} value={service.name} onChangeText={(name) => set({ name })} maxLength={60} />
      <TimeStepper
        label={tr('prices.durationA11y', { name: service.name })}
        caption={tr('prices.duration')}
        value={durationLabel(service.durationMin)}
        canDown={service.durationMin > DURATION_STEP}
        canUp={service.durationMin < 12 * 60}
        onStep={(dir) => set({ durationMin: Math.min(12 * 60, Math.max(DURATION_STEP, service.durationMin + dir * DURATION_STEP)) })}
      />
      <View style={{ gap: 10 }}>
        <Text variant="label" tone="muted">
          {tr('prices.priceType')}
        </Text>
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {PRICE_TYPES.map((type) => (
            <Chip key={type} label={tr(`prices.types.${type}`)} selected={p.type === type} onPress={() => setPrice({ type, min: p.min ?? 100, max: type === 'range' ? (p.max ?? (p.min ?? 100) * 2) : p.max })} />
          ))}
        </View>
      </View>
      {priced && (
        <View style={styles.pair}>
          <View style={{ flex: 1 }}>
            <Field label={tr(p.type === 'range' ? 'prices.min' : 'prices.amount')} value={amount(p.min)} onChangeText={(v) => setPrice({ min: digits(v) })} keyboardType="number-pad" maxLength={6} />
          </View>
          {p.type === 'range' && (
            <View style={{ flex: 1 }}>
              <Field label={tr('prices.max')} value={amount(p.max)} onChangeText={(v) => setPrice({ max: digits(v) })} keyboardType="number-pad" maxLength={6} />
            </View>
          )}
        </View>
      )}
      {priced && <Field label={tr('prices.unit')} placeholder={tr('prices.unitPlaceholder')} value={p.unit ?? ''} onChangeText={(unit) => setPrice({ unit: unit.trim() ? unit : undefined })} maxLength={8} />}
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text variant="strong">{tr('prices.onSite')}</Text>
          <Text variant="small" tone="muted">
            {tr('prices.onSiteBody')}
          </Text>
        </View>
        <Switch label={tr('prices.onSite')} value={service.onSite} onChange={(onSite) => set({ onSite })} />
      </View>
      <Field
        label={tr('prices.aiNotes')}
        placeholder={tr('prices.aiNotesPlaceholder')}
        value={service.aiNotes ?? ''}
        onChangeText={(aiNotes) => set({ aiNotes: aiNotes.trim() ? aiNotes : undefined })}
        maxLength={200}
      />
      {last ? (
        <Text variant="small" tone="muted">
          {tr('prices.lastOne')}
        </Text>
      ) : null}
      <View style={styles.pair}>
        <Button kind="primary" label={tr('prices.done')} style={{ flex: 1 }} onPress={onDone} />
        {!last && <Button kind="ghost" label={tr('prices.remove')} style={{ flex: 1 }} onPress={() => remove(service.id)} />}
      </View>
    </View>
  );
}

/** Answers to common questions; the AI uses only these and asks the owner about anything else. */
export function KnowledgeEditor() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const faq = useApp((s) => s.business.profile.faq);
  const setFaq = useApp((s) => s.setFaq);
  const [open, setOpen] = useState<number | null>(null);
  const edit = (i: number, patch: Partial<{ question: string; answer: string }>) => setFaq(faq.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const done = () => {
    // An entry left empty is dropped rather than kept as a blank answer.
    setFaq(faq.filter((f) => f.question.trim() || f.answer.trim()));
    setOpen(null);
  };
  return (
    <View style={{ gap: 18 }}>
      <Text tone="muted" style={{ fontSize: 15.5 }}>
        {tr('knowledge.body')}
      </Text>
      {faq.length ? (
        <GroutList>
          {faq.map((f, i) =>
            open === i ? (
              <View key={i} style={styles.form}>
                <Field label={tr('knowledge.question')} placeholder={tr('knowledge.questionPlaceholder')} value={f.question} onChangeText={(question) => edit(i, { question })} maxLength={120} />
                <Field label={tr('knowledge.answer')} placeholder={tr('knowledge.answerPlaceholder')} value={f.answer} onChangeText={(answer) => edit(i, { answer })} multiline maxLength={400} />
                <View style={styles.pair}>
                  <Button kind="primary" label={tr('knowledge.done')} style={{ flex: 1 }} onPress={done} />
                  <Button
                    kind="ghost"
                    label={tr('knowledge.remove')}
                    style={{ flex: 1 }}
                    onPress={() => {
                      setFaq(faq.filter((_, j) => j !== i));
                      setOpen(null);
                    }}
                  />
                </View>
              </View>
            ) : (
              <Press key={i} accessibilityRole="button" accessibilityLabel={tr('knowledge.edit', { question: f.question })} onPress={() => setOpen(i)} style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="strong">{f.question}</Text>
                  <Text variant="small" tone="muted">
                    {f.answer}
                  </Text>
                </View>
                <Icon name="right" size={20} color={t.muted} />
              </Press>
            ),
          )}
        </GroutList>
      ) : (
        <Text variant="small" tone="muted">
          {tr('knowledge.empty')}
        </Text>
      )}
      <Button
        icon="plus"
        label={tr('knowledge.add')}
        onPress={() => {
          setFaq([...faq, { question: '', answer: '' }]);
          setOpen(faq.length);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 64 },
  form: { padding: 14, gap: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderRadius: radius.md },
});
