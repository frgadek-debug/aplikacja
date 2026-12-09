/**
 * A model that answers from a script. Used in tests and in the red-team suite, where it plays a
 * fully compromised model: whatever it returns, the code around it must stay safe.
 */
import type { LanguageModel, ModelUsage, StructuredRequest, StructuredResult } from './model';

export type ScriptStep = (req: StructuredRequest<unknown>) => unknown;

export class ScriptedModel implements LanguageModel {
  readonly calls: StructuredRequest<unknown>[] = [];

  constructor(private readonly script: { triage?: ScriptStep | unknown; draft?: ScriptStep | unknown }) {}

  async generate<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    this.calls.push(req as StructuredRequest<unknown>);
    const step = this.script[req.task];
    const raw = typeof step === 'function' ? (step as ScriptStep)(req as StructuredRequest<unknown>) : step;
    const usage: ModelUsage = { model: `scripted-${req.tier}`, task: req.task, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    if (raw === undefined) return { ok: false, error: 'unavailable', usage };
    if (raw instanceof Error) return { ok: false, error: 'refusal', usage, detail: raw.message };
    const parsed = req.schema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: 'invalid_output', usage, detail: parsed.error.message };
    return { ok: true, value: parsed.data, usage };
  }
}
