/**
 * Availability engine (context doc, section 9.3).
 *
 * Free slots are computed by plain code, never by the language model:
 *
 *   free = working hours − holidays − busy blocks (with buffers) − unexpired holds
 *        − travel time to and from on-site visits
 *        − booking rules (lead time, days ahead, allowed windows, daily limits)
 *   → split into slots of the service length on a fixed step
 *   → ranked by client preferences and by how well each slot fills a gap
 *
 * The database still has the final say on double booking (EXCLUDE constraint), this engine only
 * decides what to offer.
 */
import { intersectIntervals, mergeIntervals, subtractIntervals } from './intervals';
import { addDays, daysBetween, weekdayOf, type Interval, type LocalDate, type Minutes, type Weekday } from './time';

/** Where a block or a visit happens. `null` means no travel is involved (e.g. at the workshop). */
export type PlaceId = string | null;

export type BusyKind = 'job' | 'visit' | 'block' | 'hold' | 'external' | 'time_off';

export interface BusyBlock {
  id: string;
  date: LocalDate;
  start: Minutes;
  end: Minutes;
  kind: BusyKind;
  title: string;
  place?: PlaceId;
  /** Extra time kept free before/after (e.g. cleanup). */
  bufferBefore?: Minutes;
  bufferAfter?: Minutes;
  /** Holds stop blocking once they expire (epoch ms). */
  holdExpiresAt?: number;
  /**
   * The owner is nominally busy but short visits can still be booked, e.g. a drying day between
   * two stages of a bathroom job. Reported as slot context instead of blocking time.
   */
  transparent?: boolean;
  /** Free-form tag used by daily limits, e.g. "inspection". */
  tag?: string;
}

export type WorkingHours = Partial<Record<Weekday, Interval[]>>;

export interface ServiceSpec {
  durationMin: Minutes;
  bufferBefore?: Minutes;
  bufferAfter?: Minutes;
  /** On-site services need travel time from the previous place and to the next one. */
  onSite: boolean;
  tag?: string;
}

export interface BookingRules {
  /** Minimum time between now and the slot start. */
  minLeadMin: Minutes;
  /** How far ahead slots may be offered (in days, today = 0). */
  maxDaysAhead: number;
  /** Slot start alignment, e.g. 15 for :00/:15/:30/:45. */
  stepMin: Minutes;
  /** When set, a slot must lie fully inside one of the windows for its weekday. */
  windows?: WorkingHours;
  /** At most this many blocks with the service tag per day. */
  maxPerDay?: number;
}

/** Minutes needed to drive from one place to another. */
export type TravelEstimator = (from: PlaceId, to: PlaceId) => Minutes;

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';

export interface ClientPreferences {
  weekdays?: Weekday[];
  timeOfDay?: TimeOfDay[];
  notBefore?: LocalDate;
}

export interface AvailabilityQuery {
  /** First date to search (usually today). */
  from: LocalDate;
  /** Number of days to search, starting at `from`. */
  days: number;
  now: { date: LocalDate; minutes: Minutes; epochMs: number };
  workingHours: WorkingHours;
  holidays?: readonly LocalDate[];
  busy: readonly BusyBlock[];
  service: ServiceSpec;
  rules: BookingRules;
  destination?: PlaceId;
  travel?: TravelEstimator;
  preferences?: ClientPreferences;
  /** Maximum slots to return. */
  limit?: number;
  /** Maximum slots per day in the result. */
  perDay?: number;
}

/** Why a slot is a good fit; the UI turns this into a short sentence. */
export type SlotContext =
  | { kind: 'after'; title: string; travelMin: Minutes }
  | { kind: 'before'; title: string; travelMin: Minutes }
  | { kind: 'while'; title: string }
  | { kind: 'free_day' }
  | { kind: 'open' };

export interface Slot {
  date: LocalDate;
  start: Minutes;
  end: Minutes;
  /** Lower is better. */
  score: number;
  context: SlotContext;
}

interface DayPlan {
  date: LocalDate;
  blockers: BusyBlock[];
  transparent: BusyBlock[];
}

const NO_TRAVEL: TravelEstimator = () => 0;

function isActive(block: BusyBlock, nowMs: number): boolean {
  if (block.kind === 'hold' && block.holdExpiresAt !== undefined) return block.holdExpiresAt > nowMs;
  return true;
}

function paddedInterval(b: BusyBlock): Interval {
  return { start: b.start - (b.bufferBefore ?? 0), end: b.end + (b.bufferAfter ?? 0) };
}

function timeOfDay(start: Minutes): TimeOfDay {
  if (start < 12 * 60) return 'morning';
  if (start < 17 * 60) return 'afternoon';
  return 'evening';
}

function alignUp(m: Minutes, step: Minutes): Minutes {
  return Math.ceil(m / step) * step;
}

/** Free intervals for one day before travel is taken into account. */
export function freeIntervalsForDay(
  date: LocalDate,
  q: Pick<AvailabilityQuery, 'workingHours' | 'holidays' | 'busy' | 'now' | 'service'> & { rules?: Pick<BookingRules, 'windows'> },
): Interval[] {
  if (q.holidays?.includes(date)) return [];
  const wd = weekdayOf(date);
  let free = mergeIntervals(q.workingHours[wd] ?? []);
  if (q.rules?.windows) free = intersectIntervals(free, q.rules.windows[wd] ?? []);
  const busy = q.busy
    .filter((b) => b.date === date && !b.transparent && isActive(b, q.now.epochMs))
    .map(paddedInterval);
  return subtractIntervals(free, busy);
}

/**
 * Finds bookable slots for a service, ranked best first.
 * At most one slot per free gap is returned so the owner sees real alternatives, not 15-minute shifts.
 */
export function findSlots(q: AvailabilityQuery): Slot[] {
  const travel = q.travel ?? NO_TRAVEL;
  const dest = q.destination ?? null;
  const { service, rules } = q;
  const needBefore = service.bufferBefore ?? 0;
  const needAfter = service.bufferAfter ?? 0;
  const slots: Slot[] = [];

  for (let i = 0; i < q.days; i++) {
    const date = addDays(q.from, i);
    const ahead = daysBetween(q.now.date, date);
    if (ahead < 0 || ahead > rules.maxDaysAhead) continue;
    if (q.preferences?.notBefore && date < q.preferences.notBefore) continue;

    const plan = planDay(date, q);
    if (rules.maxPerDay !== undefined && service.tag) {
      const count = plan.blockers.filter((b) => b.tag === service.tag).length;
      if (count >= rules.maxPerDay) continue;
    }

    const free = freeIntervalsForDay(date, q);
    const earliestToday = ahead === 0 ? q.now.minutes + rules.minLeadMin : -Infinity;

    for (const gap of free) {
      const prev = latestEndingBy(plan.blockers, gap.start);
      const next = earliestStartingFrom(plan.blockers, gap.end);
      const travelIn = service.onSite && prev ? travel(prev.place ?? null, dest) : 0;
      const travelOut = service.onSite && next ? travel(dest, next.place ?? null) : 0;

      const start = alignUp(Math.max(gap.start + travelIn + needBefore, earliestToday), rules.stepMin);
      const end = start + service.durationMin;
      if (end + needAfter + travelOut > gap.end) continue;

      const context = describe(plan, start, end, prev, next, travelIn, travelOut);
      slots.push({ date, start, end, context, score: score(q, date, ahead, start, context) });
    }
  }

  const perDay = q.perDay ?? 2;
  const counted = new Map<LocalDate, number>();
  return slots
    .sort((a, b) => a.score - b.score || a.date.localeCompare(b.date) || a.start - b.start)
    .filter((s) => {
      const n = counted.get(s.date) ?? 0;
      if (n >= perDay) return false;
      counted.set(s.date, n + 1);
      return true;
    })
    .slice(0, q.limit ?? 6);
}

function planDay(date: LocalDate, q: AvailabilityQuery): DayPlan {
  const blocks = q.busy.filter((b) => b.date === date && isActive(b, q.now.epochMs));
  return {
    date,
    blockers: blocks.filter((b) => !b.transparent).sort((a, b) => a.start - b.start),
    transparent: blocks.filter((b) => b.transparent),
  };
}

function latestEndingBy(blocks: BusyBlock[], t: Minutes): BusyBlock | undefined {
  let best: BusyBlock | undefined;
  for (const b of blocks) if (b.end + (b.bufferAfter ?? 0) <= t && (!best || b.end > best.end)) best = b;
  return best;
}

function earliestStartingFrom(blocks: BusyBlock[], t: Minutes): BusyBlock | undefined {
  let best: BusyBlock | undefined;
  for (const b of blocks) if (b.start - (b.bufferBefore ?? 0) >= t && (!best || b.start < best.start)) best = b;
  return best;
}

/** A slot counts as "right after" a block when the owner would otherwise wait less than this. */
const ADJACENT_SLACK_MIN = 45;

function describe(
  plan: DayPlan,
  start: Minutes,
  end: Minutes,
  prev: BusyBlock | undefined,
  next: BusyBlock | undefined,
  travelIn: Minutes,
  travelOut: Minutes,
): SlotContext {
  const during = plan.transparent.find((b) => b.start < end && start < b.end);
  if (during) return { kind: 'while', title: during.title };
  if (prev && start - prev.end - travelIn <= ADJACENT_SLACK_MIN) return { kind: 'after', title: prev.title, travelMin: travelIn };
  if (next && next.start - end - travelOut <= ADJACENT_SLACK_MIN) return { kind: 'before', title: next.title, travelMin: travelOut };
  if (plan.blockers.length === 0) return { kind: 'free_day' };
  return { kind: 'open' };
}

function score(q: AvailabilityQuery, date: LocalDate, ahead: number, start: Minutes, ctx: SlotContext): number {
  let s = ahead * 10; // sooner is better
  if (ctx.kind === 'after' || ctx.kind === 'before') s -= 12; // fills a gap next to existing work
  if (ctx.kind === 'while') s -= 8; // uses otherwise dead time
  const prefs = q.preferences;
  if (prefs?.weekdays?.length && !prefs.weekdays.includes(weekdayOf(date))) s += 80; // a stated preference outweighs most of a week
  if (prefs?.timeOfDay?.length && !prefs.timeOfDay.includes(timeOfDay(start))) s += 40;
  return s;
}
