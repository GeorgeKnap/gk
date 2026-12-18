import { createOpenAiLlm } from './openai-llm';

describe('createOpenAiLlm', () => {
  it('requires an API key', () => {
    expect(() => createOpenAiLlm({})).toThrow('LLM_API_KEY must be set');
  });

  it('requires a model when an API key is configured', () => {
    expect(() => createOpenAiLlm({ LLM_API_KEY: 'test-key' })).toThrow('LLM_MODEL must be set');
  });
});
