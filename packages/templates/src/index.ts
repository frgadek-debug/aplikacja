/**
 * Industry templates (doc section 6). Picking an industry at sign-up fills the app with starting
 * data: services with durations and price ranges, opening hours, booking rules, a knowledge base,
 * what the AI should ask, and which words always mean an emergency. Each template is a JSON file,
 * so a new industry needs no code changes; this module only checks and converts them.
 */
import { DEFAULT_SETTINGS, type AgentService, type AgentSettings, type BusinessProfile, type Industry } from '@terminai/agent';
import { parseTime, type Interval, type Weekday, type WorkingHours } from '@terminai/core';
import { z } from 'zod';
import beauty from './templates/beauty.json';
import general from './templates/general.json';
import trades from './templates/trades.json';
import vet from './templates/vet.json';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const range = z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/);
const week = z.partialRecord(z.enum(DAYS), z.array(range));

const PriceSchema = z
  .object({
    type: z.enum(['fixed', 'from', 'range', 'quote', 'free']),
    min: z.number().positive().optional(),
    max: z.number().positive().optional(),
    unit: z.string().optional(),
  })
  .refine((p) => (p.type === 'quote' || p.type === 'free' ? p.min === undefined && p.max === undefined : p.min !== undefined), {
    message: 'fixed, from and range need min; quote and free have no amounts',
  })
  .refine((p) => (p.type === 'range' ? p.max !== undefined && p.max > p.min! : p.max === undefined), { message: 'only range has max, above min' });

const ServiceSchema = z.object({
  id: z.string().regex(/^[a-z_]+$/),
  name: z.string().min(2),
  durationMin: z.number().int().positive(),
  onSite: z.boolean(),
  price: PriceSchema,
  tag: z.string().optional(),
  requiresApproval: z.boolean().optional(),
  aiNotes: z.string().optional(),
});

export const TemplateSchema = z.object({
  id: z.string(),
  industry: z.enum(['beauty', 'trades', 'vet', 'general']),
  /** "{{business}}" is replaced with the business name; must say AI (doc 11.2). */
  aiSignature: z.string().regex(/AI/).includes('{{business}}'),
  hours: week,
  booking: z.object({
    minLeadHours: z.number().nonnegative(),
    maxDaysAhead: z.number().int().positive(),
    stepMin: z.number().int().positive(),
    windowsByTag: z.record(z.string(), week),
    maxPerDayByTag: z.record(z.string(), z.number().int().positive()),
  }),
  services: z.array(ServiceSchema).min(1),
  faq: z.array(z.object({ question: z.string(), answer: z.string() })),
  questionsToAsk: z.array(z.string()),
  urgentKeywords: z.array(z.string()),
  clinicalKeywords: z.array(z.string()),
  clientFields: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      kind: z.enum(['text', 'number', 'photos']),
      /** Health data (GDPR art. 9): stored only with the client's consent. */
      sensitive: z.boolean().optional(),
    }),
  ),
});
export type IndustryTemplate = z.infer<typeof TemplateSchema>;
export type ClientField = IndustryTemplate['clientFields'][number];

export const TEMPLATES: Record<Industry, IndustryTemplate> = {
  trades: TemplateSchema.parse(trades),
  beauty: TemplateSchema.parse(beauty),
  vet: TemplateSchema.parse(vet),
  general: TemplateSchema.parse(general),
};

/** Order shown at sign-up: the start segment first (doc 18.2). */
export const INDUSTRY_ORDER: Industry[] = ['trades', 'beauty', 'vet', 'general'];

export function toWorkingHours(w: z.infer<typeof week>): WorkingHours {
  const out: WorkingHours = {};
  DAYS.forEach((day, i) => {
    const ranges = w[day];
    if (!ranges?.length) return;
    out[i as Weekday] = ranges.map((r): Interval => {
      const [start, end] = r.split('-') as [string, string];
      return { start: parseTime(start), end: parseTime(end) };
    });
  });
  return out;
}

export interface SetupAnswers {
  businessName: string;
  ownerName: string;
  phone?: string;
  address?: string;
  /** Services the owner kept; all when missing. */
  serviceIds?: string[];
  /** Hours the owner set; the template's when missing. */
  hours?: WorkingHours;
}

export interface BusinessSetup {
  profile: BusinessProfile;
  settings: AgentSettings;
  workingHours: WorkingHours;
  booking: {
    minLeadMin: number;
    maxDaysAhead: number;
    stepMin: number;
    windowsByTag: Record<string, WorkingHours>;
    maxPerDayByTag: Record<string, number>;
  };
  clientFields: ClientField[];
}

/** Everything a new business starts with. The AI starts at level 1 (drafts), as the doc advises. */
export function setupFromTemplate(t: IndustryTemplate, a: SetupAnswers): BusinessSetup {
  const name = a.businessName.trim();
  const keep = a.serviceIds ? new Set(a.serviceIds) : null;
  const services: AgentService[] = t.services.filter((s) => !keep || keep.has(s.id));
  const windowsByTag = Object.fromEntries(Object.entries(t.booking.windowsByTag).map(([tag, w]) => [tag, toWorkingHours(w)]));
  return {
    profile: {
      id: 'new',
      name,
      industry: t.industry,
      ownerSignature: `${a.ownerName.trim()}, ${name}`,
      aiSignature: t.aiSignature.replace('{{business}}', name),
      address: a.address,
      phone: a.phone,
      services,
      faq: t.faq,
      style: { form: 'formal', length: 'normal', emoji: 'never', forbiddenPhrases: [], examples: [] },
      urgentKeywords: t.urgentKeywords,
      clinicalKeywords: t.clinicalKeywords,
      questionsToAsk: t.questionsToAsk,
    },
    settings: { ...DEFAULT_SETTINGS, autonomy: 1, minLeadMin: Math.round(t.booking.minLeadHours * 60) },
    workingHours: a.hours ?? toWorkingHours(t.hours),
    booking: {
      minLeadMin: Math.round(t.booking.minLeadHours * 60),
      maxDaysAhead: t.booking.maxDaysAhead,
      stepMin: t.booking.stepMin,
      windowsByTag,
      maxPerDayByTag: t.booking.maxPerDayByTag,
    },
    clientFields: t.clientFields,
  };
}
