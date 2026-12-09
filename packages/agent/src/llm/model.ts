/**
 * Provider-neutral model interface (doc 9.1: "warstwa niezależna od dostawcy").
 *
 * The pipeline only ever asks for one structured answer at a time: a prompt in, JSON matching a
 * schema out. No tool loop, no free text, no access to anything but the prompt.
 */
import type { z } from 'zod';

/** Cheap and fast for classification and simple replies; stronger for hard conversations (doc 9.4). */
export type ModelTier = 'fast' | 'strong';

export interface StructuredRequest<T> {
  tier: ModelTier;
  task: 'triage' | 'draft';
  /** Fixed instructions, the same for every business. */
  instructions: string;
  /** The business profile, price list and knowledge base: stable per business, worth caching. */
  businessContext: string;
  /** This conversation and the facts the code looked up for it. */
  input: string;
  schema: z.ZodType<T>;
  maxTokens: number;
}

export interface ModelUsage {
  model: string;
  task: StructuredRequest<unknown>['task'];
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export type ModelFailure = 'refusal' | 'invalid_output' | 'truncated' | 'unavailable';

export type StructuredResult<T> =
  | { ok: true; value: T; usage: ModelUsage }
  | { ok: false; error: ModelFailure; usage?: ModelUsage; detail?: string };

export interface LanguageModel {
  generate<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>>;
}
