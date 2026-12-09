import type { Slot } from '@terminai/core';
import { formatTime } from '@terminai/core';
import i18n from '../../i18n';

/** Short reason under a slot chip, e.g. "12 min od: Kuchnia Lisów". */
export function slotNote(slot: Slot): string {
  const c = slot.context;
  switch (c.kind) {
    case 'after':
      return c.travelMin ? i18n.t('case.context.after', { travel: c.travelMin, title: shortTitle(c.title) }) : i18n.t('case.context.afterNoTravel', { title: shortTitle(c.title) });
    case 'before':
      return i18n.t('case.context.before', { title: shortTitle(c.title) });
    case 'while':
      return i18n.t('case.context.while', { title: shortTitle(c.title) });
    default:
      return i18n.t(`case.context.${c.kind}`);
  }
}

/** One sentence explaining why the engine picked this slot. */
export function slotExplanation(slot: Slot, prevEnd?: number): string {
  const c = slot.context;
  switch (c.kind) {
    case 'after':
      return c.travelMin
        ? i18n.t('case.explain.after', { title: shortTitle(c.title), end: prevEnd !== undefined ? formatTime(prevEnd) : '', travel: c.travelMin })
        : i18n.t('case.explain.afterNoTravel', { title: shortTitle(c.title), end: prevEnd !== undefined ? formatTime(prevEnd) : '' });
    case 'before':
    case 'while':
      return i18n.t(`case.explain.${c.kind}`, { title: shortTitle(c.title) });
    default:
      return i18n.t(`case.explain.${c.kind}`);
  }
}

/** "Kuchnia Lisów: płytki nad blatem" -> "Kuchnia Lisów" */
export function shortTitle(title: string): string {
  return title.split(':')[0]!.trim();
}
