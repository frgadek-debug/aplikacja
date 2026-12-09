/**
 * The setup form as plain data: what the owner picked on each step, and how it turns into a
 * business (doc section 6: the industry template fills the app, the owner adjusts).
 */
import type { Industry } from '@terminai/agent';
import type { Interval, Weekday, WorkingHours } from '@terminai/core';
import { setupFromTemplate, TEMPLATES, toWorkingHours, type BusinessSetup } from '@terminai/templates';

export const STEPS = ['industry', 'business', 'hours', 'services', 'ai'] as const;
export type Step = (typeof STEPS)[number];

/** Day groups that share one time range in the form. Monday first, as in Polish calendars. */
export const WORKWEEK: Weekday[] = [1, 2, 3, 4, 5];
export const WEEKEND: Weekday[] = [6, 0];
export const WEEK: Weekday[] = [...WORKWEEK, ...WEEKEND];

export interface SetupDraft {
  industry: Industry | null;
  businessName: string;
  ownerName: string;
  phone: string;
  /** Working hours per day; a missing day is a day off. */
  hours: WorkingHours;
  serviceIds: string[];
  /** New businesses start without sending anything alone: 0 (sort only) or 1 (drafts). */
  autonomy: 0 | 1;
}

export const emptyDraft = (): SetupDraft => ({
  industry: null,
  businessName: '',
  ownerName: '',
  phone: '',
  hours: {},
  serviceIds: [],
  autonomy: 1,
});

/** Picking an industry loads its hours and services; the names already typed stay. */
export function withIndustry(draft: SetupDraft, industry: Industry): SetupDraft {
  if (draft.industry === industry) return draft;
  const t = TEMPLATES[industry];
  return {
    ...draft,
    industry,
    hours: toWorkingHours(t.hours),
    serviceIds: t.services.map((s) => s.id),
  };
}

const STEP_MIN = 30;
const EARLIEST = 5 * 60;
const LATEST = 23 * 60;
const SHORTEST = 60;
const FALLBACK: Interval = { start: 9 * 60, end: 17 * 60 };

/** First start to last end of a day (a lunch break, if any, is kept until the owner edits it). */
const span = (ranges: Interval[]): Interval => ({
  start: ranges[0]!.start,
  end: ranges[ranges.length - 1]!.end,
});

/** The range shown for a group: the most common one among its working days. */
export function groupRange(hours: WorkingHours, group: Weekday[]): Interval | null {
  const counts = new Map<string, { range: Interval; n: number }>();
  for (const d of group) {
    const ranges = hours[d];
    if (!ranges?.length) continue;
    const r = span(ranges);
    const key = `${r.start}-${r.end}`;
    const entry = counts.get(key) ?? { range: r, n: 0 };
    entry.n += 1;
    counts.set(key, entry);
  }
  let best: { range: Interval; n: number } | null = null;
  for (const e of counts.values()) if (!best || e.n > best.n) best = e;
  return best?.range ?? null;
}

export function setGroupRange(hours: WorkingHours, group: Weekday[], range: Interval): WorkingHours {
  const next = { ...hours };
  for (const d of group) if (next[d]?.length) next[d] = [{ ...range }];
  return next;
}

export function toggleDay(hours: WorkingHours, day: Weekday): WorkingHours {
  const next = { ...hours };
  if (next[day]?.length) {
    delete next[day];
    return next;
  }
  const group = WORKWEEK.includes(day) ? WORKWEEK : WEEKEND;
  const range = groupRange(hours, group) ?? groupRange(hours, WEEK) ?? FALLBACK;
  next[day] = [{ ...range }];
  return next;
}

/** Moves one edge by half an hour, keeping the day between 5:00 and 23:00 and at least an hour long. */
export function nudge(range: Interval, edge: 'start' | 'end', direction: -1 | 1): Interval {
  const value = range[edge] + direction * STEP_MIN;
  if (edge === 'start') return value < EARLIEST || range.end - value < SHORTEST ? range : { ...range, start: value };
  return value > LATEST || value - range.start < SHORTEST ? range : { ...range, end: value };
}

export const canNudge = (range: Interval, edge: 'start' | 'end', direction: -1 | 1): boolean => nudge(range, edge, direction) !== range;

export function toggleService(draft: SetupDraft, id: string): SetupDraft {
  const on = draft.serviceIds.includes(id);
  return {
    ...draft,
    serviceIds: on ? draft.serviceIds.filter((s) => s !== id) : [...draft.serviceIds, id],
  };
}

/** Why the owner cannot go past a step yet, as an i18n key; null when the step is complete. */
export function stepProblem(step: Step, d: SetupDraft): 'setup.nameMissing' | 'setup.noDays' | 'setup.noServices' | null {
  switch (step) {
    case 'industry':
      return null; // an industry is always selected before "Next" shows
    case 'business':
      return d.businessName.trim().length < 2 || d.ownerName.trim().length < 2 ? 'setup.nameMissing' : null;
    case 'hours':
      return WEEK.some((day) => d.hours[day]?.length) ? null : 'setup.noDays';
    case 'services':
      return d.serviceIds.length ? null : 'setup.noServices';
    case 'ai':
      return null;
  }
}

/** The finished business. Services keep the template's order. */
export function toSetup(d: SetupDraft): BusinessSetup {
  if (!d.industry) throw new Error('Setup needs an industry');
  const phone = d.phone.trim();
  return setupFromTemplate(TEMPLATES[d.industry], {
    businessName: d.businessName,
    ownerName: d.ownerName,
    phone: phone || undefined,
    serviceIds: d.serviceIds,
    hours: d.hours,
  });
}

/** The AI's signature for the name typed so far (or a placeholder while the field is empty). */
export function signatureFor(industry: Industry, businessName: string, placeholder: string): string {
  return TEMPLATES[industry].aiSignature.replace('{{business}}', businessName.trim() || placeholder);
}
