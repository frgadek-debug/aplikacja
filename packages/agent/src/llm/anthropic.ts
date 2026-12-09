/**
 * Claude adapter for the model interface.
 *
 * Uses structured outputs (`output_config.format`), so the API itself constrains the answer to the
 * schema; the result is validated again with the same schema because the SDK drops constraints the
 * API does not support. The business context block carries a cache breakpoint: instructions and
 * price list repeat on every message of a business, the conversation does not (doc 9.4).
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { LanguageModel, ModelTier, ModelUsage, StructuredRequest, StructuredResult } from './model';

type Effort = 'low' | 'medium' | 'high';

export interface AnthropicModelOptions {
  /** Defaults to a client that reads ANTHROPIC_API_KEY from the environment. */
  client?: Pick<Anthropic, 'messages'>;
  models?: Partial<Record<ModelTier, string>>;
  effort?: Partial<Record<ModelTier, Effort>>;
  /** Per-request timeout; the whole draft must be ready within 30 s (doc 9.6). */
  timeoutMs?: number;
}

export const DEFAULT_MODELS: Record<ModelTier, string> = {
  fast: 'claude-haiku-5-5',
  strong: 'claude-opus-5-5',
};

const DEFAULT_EFFORT: Record<ModelTier, Effort> = { fast: 'low', strong: 'medium' };

export class AnthropicModel implements LanguageModel {
  private readonly client: Pick<Anthropic, 'messages'>;
  private readonly models: Record<ModelTier, string>;
  private readonly effort: Record<ModelTier, Effort>;
  private readonly timeoutMs: number;

  constructor(options: AnthropicModelOptions = {}) {
    this.client = options.client ?? new Anthropic();
    this.models = { ...DEFAULT_MODELS, ...options.models };
    this.effort = { ...DEFAULT_EFFORT, ...options.effort };
    this.timeoutMs = options.timeoutMs ?? 25_000;
  }

  async generate<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    const model = this.models[req.tier];
    let response;
    try {
      response = await this.client.messages.parse(
        {
          model,
          max_tokens: req.maxTokens,
          system: [
            { type: 'text', text: req.instructions },
            { type: 'text', text: req.businessContext, cache_control: { type: 'ephemeral' } },
          ],
          messages: [{ role: 'user', content: req.input }],
          output_config: { format: zodOutputFormat(req.schema), effort: this.effort[req.tier] },
        },
        { timeout: this.timeoutMs, maxRetries: 1 },
      );
    } catch (error) {
      if (error instanceof Anthropic.APIError) {
        return { ok: false, error: 'unavailable', detail: `${error.status ?? 'connection'}` };
      }
      // The SDK could not parse the answer against the schema.
      return { ok: false, error: 'invalid_output', detail: error instanceof Error ? error.message : String(error) };
    }

    const usage: ModelUsage = {
      model: response.model,
      task: req.task,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
    };
    if (response.stop_reason === 'refusal') return { ok: false, error: 'refusal', usage };
    if (response.stop_reason === 'max_tokens') return { ok: false, error: 'truncated', usage };
    const parsed = req.schema.safeParse(response.parsed_output);
    if (!parsed.success) return { ok: false, error: 'invalid_output', usage, detail: parsed.error.message };
    return { ok: true, value: parsed.data, usage };
  }
}
