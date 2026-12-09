/**
 * The JSON the model must return (doc 9.4: structured outputs). Answers that do not match are
 * rejected and retried. Optional fields are nullable rather than missing, because strict JSON
 * schemas require every property.
 */
import { z } from 'zod';
import { INTENTS } from './types';

const urgency = z.enum(['low', 'normal', 'high']);

export const TriageSchema = z.object({
  intent: z.enum(INTENTS).describe('What the client wants, judged from the latest client message in the context of the conversation.'),
  urgency: urgency.describe('high only for real emergencies (flooding, no heating in winter, an animal in danger) or threats.'),
  language: z.string().describe('ISO 639-1 code of the language the client writes in, e.g. "pl".'),
  service_id: z.string().nullable().describe('Id of the matching service from the service list, or null.'),
  appointment_id: z.string().nullable().describe("Id of the client's own upcoming appointment the message is about, or null."),
  preference: z.object({
    date_from: z.string().nullable().describe('Earliest date the client mentions, YYYY-MM-DD, or null.'),
    date_to: z.string().nullable().describe('Latest date the client mentions, YYYY-MM-DD, or null.'),
    weekdays: z.array(z.number().int()).describe('Weekdays the client prefers, 0 = Sunday … 6 = Saturday. Empty when not mentioned.'),
    time_of_day: z.array(z.enum(['morning', 'afternoon', 'evening'])).describe('Empty when not mentioned.'),
  }),
  missing_info: z.array(z.string()).describe('Facts still needed before a booking or quote, in Polish, e.g. "metraż łazienki".'),
  automated_sender: z.boolean().describe('True when the sender looks like another bot or an automatic system.'),
  summary: z.string().describe('One short sentence in Polish for the owner.'),
  confidence: z.number().describe('0–1: how sure you are about the intent.'),
});
export type Triage = z.infer<typeof TriageSchema>;

const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('propose_booking'), slot_id: z.string() }),
  z.object({ type: z.literal('propose_reschedule'), appointment_id: z.string(), slot_id: z.string() }),
  z.object({ type: z.literal('propose_cancellation'), appointment_id: z.string() }),
  z.object({ type: z.literal('add_to_waitlist'), note: z.string() }),
  z.object({ type: z.literal('create_quote_request'), details: z.string() }),
  z.object({ type: z.literal('escalate'), reason: z.string(), urgency }),
  z.object({ type: z.literal('add_client_note'), text: z.string() }),
]);

export const DraftSchema = z.object({
  reply: z.string().describe('The message to the client, in their language, without any signature.'),
  offered_slot_ids: z.array(z.string()).describe('Ids of the slots the reply offers, e.g. ["S1", "S3"]. Only ids from the slot list.'),
  actions: z.array(ActionSchema).describe('Proposals for the owner. Nothing here is executed without the rules allowing it.'),
  confidence: z.number().describe('0–1: how sure you are that this reply is right and complete.'),
  rationale: z.string().describe('One or two sentences in Polish for the owner: why this reply.'),
});
export type Draft = z.infer<typeof DraftSchema>;
