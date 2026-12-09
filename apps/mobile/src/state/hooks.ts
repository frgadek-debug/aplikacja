import { useMemo } from 'react';
import type { Slot } from '@terminai/core';
import { slotsForCase } from './scheduling';
import { useApp } from './store';
import type { PendingCase } from './types';

/** Slots for a case, recomputed whenever the calendar or the rules change. */
export function useCaseSlots(c: PendingCase | undefined): Slot[] {
  const events = useApp((s) => s.events);
  const settings = useApp((s) => s.settings);
  const clock = useApp((s) => s.clock);
  const business = useApp((s) => s.business);
  return useMemo(() => (c ? slotsForCase(c, events, settings, clock, business) : []), [c, events, settings, clock, business]);
}

/** Trades wording ("oględziny", "zlecenia") or the general one for other industries. */
export function useTradesWording(): boolean {
  return useApp((s) => s.business.profile.industry === 'trades');
}

export function useConversation(id: string | undefined) {
  return useApp((s) => s.conversations.find((c) => c.id === id));
}
