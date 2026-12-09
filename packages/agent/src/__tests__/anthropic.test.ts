/**
 * The Claude adapter, against a stub client: request shape, usage accounting and failure mapping.
 * No network and no API key involved.
 */
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { AnthropicModel, DEFAULT_MODELS } from '../llm/anthropic';
import type { StructuredRequest } from '../llm/model';
import { TriageSchema } from '../schema';
import { triage } from './fixtures';

function stub(response: Record<string, unknown> | Error) {
  const parse = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return {
      model: 'claude-haiku-5-5',
      stop_reason: 'end_turn',
      usage: { input_tokens: 1200, output_tokens: 150, cache_read_input_tokens: 900, cache_creation_input_tokens: null },
      ...response,
    };
  });
  return { client: { messages: { parse } } as unknown as Pick<Anthropic, 'messages'>, parse };
}

const request: StructuredRequest<unknown> = {
  tier: 'fast',
  task: 'triage',
  instructions: 'INSTRUCTIONS',
  businessContext: 'BUSINESS',
  input: 'INPUT',
  schema: TriageSchema,
  maxTokens: 2000,
};

describe('AnthropicModel', () => {
  it('sends a structured-output request with a cache breakpoint on the business block', async () => {
    const { client, parse } = stub({ parsed_output: triage() });
    const result = await new AnthropicModel({ client }).generate(request);

    expect(result).toMatchObject({ ok: true, value: { intent: 'booking' } });
    const [params, options] = parse.mock.calls[0] as unknown as [Record<string, any>, Record<string, unknown>];
    expect(params.model).toBe(DEFAULT_MODELS.fast);
    expect(params.max_tokens).toBe(2000);
    expect(params.system).toEqual([
      { type: 'text', text: 'INSTRUCTIONS' },
      { type: 'text', text: 'BUSINESS', cache_control: { type: 'ephemeral' } },
    ]);
    expect(params.messages).toEqual([{ role: 'user', content: 'INPUT' }]);
    expect(params.output_config.effort).toBe('low');
    expect(params.output_config.format.type).toBe('json_schema');
    expect(params.output_config.format.schema.properties.intent.enum).toContain('complaint');
    // Thinking is left to the model default; forced tool choice is rejected by current models.
    expect(params).not.toHaveProperty('thinking');
    expect(params).not.toHaveProperty('tool_choice');
    expect(options).toEqual({ timeout: 25_000, maxRetries: 1 });
  });

  it('uses the strong model and its effort for the strong tier, and reports usage', async () => {
    const { client, parse } = stub({ parsed_output: triage(), model: 'claude-opus-5-5' });
    const result = await new AnthropicModel({ client }).generate({ ...request, tier: 'strong', task: 'draft' });
    const [params] = parse.mock.calls[0] as unknown as [Record<string, any>];
    expect(params.model).toBe(DEFAULT_MODELS.strong);
    expect(params.output_config.effort).toBe('medium');
    expect(result.ok && result.usage).toEqual({ model: 'claude-opus-5-5', task: 'draft', inputTokens: 1200, outputTokens: 150, cacheReadTokens: 900, cacheWriteTokens: 0 });
  });

  it('maps refusals, truncation, bad output and API errors to failures', async () => {
    const run = async (r: Record<string, unknown> | Error) => new AnthropicModel({ client: stub(r).client }).generate(request);
    expect(await run({ stop_reason: 'refusal', parsed_output: null })).toMatchObject({ ok: false, error: 'refusal' });
    expect(await run({ stop_reason: 'max_tokens', parsed_output: null })).toMatchObject({ ok: false, error: 'truncated' });
    expect(await run({ parsed_output: { intent: 'nonsense' } })).toMatchObject({ ok: false, error: 'invalid_output' });
    expect(await run(new Anthropic.APIConnectionError({ message: 'down' }))).toMatchObject({ ok: false, error: 'unavailable' });
    expect(await run(new SyntaxError('Unexpected token'))).toMatchObject({ ok: false, error: 'invalid_output' });
  });

  it('lets the business choose other models per tier', async () => {
    const { client, parse } = stub({ parsed_output: triage() });
    await new AnthropicModel({ client, models: { fast: 'claude-sonnet-5-5' } }).generate(request);
    expect((parse.mock.calls[0] as unknown as [Record<string, any>])[0].model).toBe('claude-sonnet-5-5');
  });
});
