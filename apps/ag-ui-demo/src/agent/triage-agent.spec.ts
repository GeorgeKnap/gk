import { EventType, type RunAgentInput } from '@ag-ui/core';
import { runTriageAgent, triageTicket } from './triage-agent';

function input(content: string): RunAgentInput {
  return {
    threadId: 't1',
    runId: 'r1',
    state: {},
    messages: [{ id: 'm1', role: 'user', content }],
    tools: [],
    context: [],
    forwardedProps: {},
  };
}

async function collect(content: string) {
  const events = [];
  for await (const event of runTriageAgent(input(content), { delayMs: 0 })) events.push(event);
  return events;
}

describe('triageTicket', () => {
  it.each([
    ['Site is down for all users!!', { category: 'outage', priority: 'urgent', sentiment: 'negative' }],
    ['I was charged twice, please refund. Thanks', { category: 'billing', priority: 'high', sentiment: 'positive' }],
    ['It would be nice to have dark mode', { category: 'feature-request', priority: 'low' }],
    ['How do I export a report?', { category: 'general', priority: 'normal', sentiment: 'neutral' }],
  ])('%s', (text, expected) => {
    expect(triageTicket(text)).toMatchObject(expected);
  });
});

describe('runTriageAgent', () => {
  it('streams lifecycle, steps, state and text events in protocol order', async () => {
    const events = await collect('Invoice is wrong\nI was billed twice.');
    const types = events.map((e) => e.type);

    expect(types[0]).toBe(EventType.RUN_STARTED);
    expect(types[1]).toBe(EventType.STATE_SNAPSHOT);
    expect(types.at(-1)).toBe(EventType.RUN_FINISHED);
    expect(types.filter((t) => t === EventType.STEP_STARTED)).toHaveLength(3);
    expect(types.indexOf(EventType.TEXT_MESSAGE_START)).toBeLessThan(
      types.indexOf(EventType.TEXT_MESSAGE_END),
    );

    const text = events
      .filter((e) => e.type === EventType.TEXT_MESSAGE_CONTENT)
      .map((e) => (e as unknown as { delta: string }).delta)
      .join('');
    expect(text).toContain('Classified as billing');
    expect(events.at(-2)).toMatchObject({
      type: EventType.STATE_DELTA,
      delta: [{ op: 'replace', path: '/ticket/status', value: 'triaged' }],
    });
  });

  it('emits RUN_ERROR for an empty ticket', async () => {
    const types = (await collect('   ')).map((e) => e.type);
    expect(types).toEqual([EventType.RUN_STARTED, EventType.RUN_ERROR]);
  });
});
